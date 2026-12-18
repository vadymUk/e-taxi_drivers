import type { QueryData } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/auth-provider';
import { orderPhase, type OrderPhase } from '@/features/orders/api';
import { useRealtimeRefresh } from '@/lib/realtime';
import { supabase } from '@/lib/supabase';

export const myRidesKey = (userId: string | undefined) => ['my-rides', userId] as const;

const MY_RIDES_LIMIT = 100;
/** A request can run out of time without any row changing. */
const REFRESH_MS = 60_000;

// `!inner` + the driver_id filter keep only requests the driver made an offer
// on. The account is shared with the passenger app, and RLS would otherwise
// also return the user's own rides as a passenger with other drivers' offers.
const MY_RIDES_SELECT = `id, status, driver_id, pickup_address, dropoff_address, scheduled_at, price_eur, final_price_eur, expires_at, created_at,
  passenger:profiles!rides_passenger_id_fkey(full_name),
  offers:ride_offers!ride_offers_ride_id_fkey!inner(id, status, price_eur, last_proposed_by)`;

function myRidesQuery(userId: string) {
  return supabase
    .from('rides')
    .select(MY_RIDES_SELECT)
    .eq('offers.driver_id', userId)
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
 * Every request the driver offered on, newest first, with where it stands for
 * the driver. Kept fresh through Realtime on the driver's rides and own offers
 * (a passenger's answer, cancellation or choice of another driver all touch
 * the driver's offer row).
 */
export function useMyRides() {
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
    queryKey: myRidesKey(userId),
    enabled: !!userId,
    refetchInterval: REFRESH_MS,
    queryFn: async (): Promise<MyRides> => {
      const { data, error } = await myRidesQuery(userId!);
      if (error) throw error;
      const now = Date.now();
      return groupMyRides(data.map((ride) => ({ ...ride, phase: orderPhase(ride, userId, now) })));
    },
  });
}
