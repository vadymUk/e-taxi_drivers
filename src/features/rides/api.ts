import type { QueryData } from '@supabase/supabase-js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/auth-provider';
import { carKey, trackedRideKey, trackingKey } from '@/features/driver/api';
import { startDriverTracking, TRACKED_RIDE_STATUSES, type TrackingStartResult } from '@/features/driver/location-task';
import { orderKey, orderPhase, type ActiveRideStatus, type OrderPhase } from '@/features/orders/api';
import { useRealtimeRefresh } from '@/lib/realtime';
import { supabase } from '@/lib/supabase';
import type { OrderKind, RideStatus } from '@/types/database';

export const myRidesKey = (userId: string | undefined) => ['my-rides', userId] as const;

const MY_RIDES_LIMIT = 100;
/** A request can run out of time without any row changing. */
const REFRESH_MS = 60_000;

// `!inner` + the driver_id filter keep only requests the driver made an offer
// on. The account is shared with the passenger app, and RLS would otherwise
// also return the user's own rides as a passenger with other drivers' offers.
// `my_rating`: RLS returns only ratings the user gave, so it is empty until the driver rates.
const MY_RIDES_SELECT = `id, kind, status, driver_id, pickup_address, dropoff_address, scheduled_at, price_eur, final_price_eur, expires_at, created_at, completed_at,
  passenger:profiles!rides_passenger_id_fkey(full_name),
  parcel:parcel_details(description),
  my_rating:ratings(stars),
  offers:ride_offers!ride_offers_ride_id_fkey!inner(id, status, price_eur, last_proposed_by)`;

function myRidesQuery(userId: string, kind: OrderKind) {
  return supabase
    .from('rides')
    .select(MY_RIDES_SELECT)
    .eq('offers.driver_id', userId)
    .eq('kind', kind)
    .order('created_at', { ascending: false })
    .limit(MY_RIDES_LIMIT);
}

export type MyRide = QueryData<ReturnType<typeof myRidesQuery>>[number] & { phase: OrderPhase };

export type MyRides = {
  /** The passenger chose this driver and the ride is not over: soonest first. */
  assigned: MyRide[];
  /** Offers still waiting for an answer: the passenger's turn last. */
  offers: MyRide[];
  /** Completed, cancelled, rejected, withdrawn, taken by another driver. */
  history: MyRide[];
};

/** Rides without a time ("now") first, then by the agreed time. */
function startsAt(ride: MyRide) {
  return ride.scheduled_at ? new Date(ride.scheduled_at).getTime() : 0;
}

export function groupMyRides(rides: MyRide[]): MyRides {
  const groups: MyRides = { assigned: [], offers: [], history: [] };
  for (const ride of rides) {
    if (ride.phase === 'accepted') groups.assigned.push(ride);
    else if (ride.phase === 'waitingForPassenger' || ride.phase === 'passengerCountered') groups.offers.push(ride);
    else groups.history.push(ride);
  }
  groups.assigned.sort((a, b) => startsAt(a) - startsAt(b));
  // The passenger answered: the driver's move, so on top.
  groups.offers.sort(
    (a, b) => Number(b.phase === 'passengerCountered') - Number(a.phase === 'passengerCountered'),
  );
  return groups;
}

/**
 * Every ride or parcel the driver offered on, newest first, with where it stands for
 * the driver. Kept fresh through Realtime on the driver's rides and own offers
 * (a passenger's answer, cancellation or choice of another driver all touch
 * the driver's offer row).
 */
export function useMyRides(kind: OrderKind) {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const userId = session?.user.id;

  useRealtimeRefresh(
    [
      { table: 'rides', filter: `driver_id=eq.${userId}` },
      { table: 'ride_offers', filter: `driver_id=eq.${userId}` },
    ],
    () => void queryClient.invalidateQueries({ queryKey: myRidesKey(userId) }),
    !!userId,
  );

  return useQuery({
    queryKey: [...myRidesKey(userId), kind],
    enabled: !!userId,
    refetchInterval: REFRESH_MS,
    queryFn: async (): Promise<MyRides> => {
      const { data, error } = await myRidesQuery(userId!, kind);
      if (error) throw error;
      const now = Date.now();
      return groupMyRides(data.map((ride) => ({ ...ride, phase: orderPhase(ride, userId, now) })));
    },
  });
}

// ---------------------------------------------------------------------------
// The ride itself: status buttons and stepping back
// ---------------------------------------------------------------------------

/** The steps of an assigned ride, in order (the progress bar). */
export const PROGRESS_STEPS = [
  'assigned',
  'driver_en_route',
  'driver_arrived',
  'in_progress',
  'completed',
] as const satisfies readonly RideStatus[];

/**
 * What the main button moves the ride to: on the way → arrived → start → finish.
 * A parcel's last step is not a status change but complete_parcel (features/parcels).
 */
export const NEXT_STATUS = {
  assigned: 'driver_en_route',
  driver_en_route: 'driver_arrived',
  driver_arrived: 'in_progress',
  in_progress: 'completed',
} as const satisfies Record<ActiveRideStatus, RideStatus>;

/** The driver can still step back (cancel_ride): not once the passenger is in the car. */
export const DRIVER_CANCELLABLE_STATUSES = [
  'assigned',
  'driver_en_route',
  'driver_arrived',
] as const satisfies readonly RideStatus[];

export function isTrackedRideStatus(status: RideStatus) {
  return (TRACKED_RIDE_STATUSES as readonly RideStatus[]).includes(status);
}

export function useInvalidateRide(rideId: string) {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const userId = session?.user.id;
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: orderKey(rideId) }),
      queryClient.invalidateQueries({ queryKey: myRidesKey(userId) }),
      queryClient.invalidateQueries({ queryKey: trackedRideKey(userId) }),
      queryClient.invalidateQueries({ queryKey: carKey(userId) }),
      queryClient.invalidateQueries({ queryKey: trackingKey }),
    ]);
}

/**
 * Moves the ride one step on (advance_ride_status). From "on the way" the
 * passenger follows the driver: the location updates switch to the ride mode
 * right away, asking for the permission if needed. The result says whether
 * they run, so the screen can warn when the passenger cannot see the driver.
 */
export function useAdvanceRideStatus(rideId: string) {
  const invalidate = useInvalidateRide(rideId);

  return useMutation({
    mutationFn: async (status: RideStatus): Promise<TrackingStartResult | null> => {
      const { error } = await supabase.rpc('advance_ride_status', { p_ride_id: rideId, p_status: status });
      if (error) throw error;
      return isTrackedRideStatus(status) ? startDriverTracking({ prompt: true, mode: 'ride' }) : null;
    },
    onSettled: invalidate,
  });
}

/** The driver steps back with a reason: the request opens again for other drivers. */
export function useDriverCancelRide(rideId: string) {
  const invalidate = useInvalidateRide(rideId);

  return useMutation({
    mutationFn: async (reason: string) => {
      const { error } = await supabase.rpc('cancel_ride', { p_ride_id: rideId, p_reason: reason });
      if (error) throw error;
    },
    onSettled: invalidate,
  });
}
