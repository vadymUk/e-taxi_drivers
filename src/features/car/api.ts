import type { QueryData } from '@supabase/supabase-js';
import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/auth-provider';
import { carKey } from '@/features/driver/api';
import { ACTIVE_RIDE_STATUSES } from '@/features/orders/api';
import type { LatLng } from '@/lib/routing';
import { supabase } from '@/lib/supabase';
import type { OrderKind } from '@/types/database';

const CAR_SELECT = `id, kind, status, accepted_offer_id, pickup_address, pickup_lat, pickup_lng, dropoff_address, dropoff_lat, dropoff_lng,
  passengers_count, children_count, price_eur, final_price_eur, created_at,
  passenger:profiles!rides_passenger_id_fkey(full_name),
  parcel:parcel_details(description)`;

/**
 * What the driver has now, the same as driver_current_orders() on the server: every
 * order they have set off for, and the ones for "now". A scheduled order joins
 * once the driver sets off.
 */
function carOrdersQuery(userId: string) {
  return supabase
    .from('rides')
    .select(CAR_SELECT)
    .eq('driver_id', userId)
    .in('status', ACTIVE_RIDE_STATUSES)
    .or('status.neq.assigned,scheduled_at.is.null')
    .order('created_at');
}

export type CarOrder = QueryData<ReturnType<typeof carOrdersQuery>>[number];
export type Seats = { seats: number; taken: number };
export type CarNow = Seats & {
  /** On board. */
  onBoard: CarOrder[];
  /** Still to be picked up. */
  toPickUp: CarOrder[];
};

/**
 * Passengers and parcels the driver has now, and the seats they take. Live through
 * useTrackedRide, which the app layout keeps mounted: it watches the same rows.
 */
export function useCarNow() {
  const { session, profile } = useAuth();
  const userId = session?.user.id;

  return useQuery({
    queryKey: carKey(userId),
    enabled: !!userId && profile?.driver_status !== 'none',
    queryFn: async (): Promise<CarNow> => {
      const [orders, seats] = await Promise.all([carOrdersQuery(userId!), supabase.rpc('get_my_seats')]);
      if (orders.error) throw orders.error;
      if (seats.error) throw seats.error;
      const { seats: total, taken } = seats.data[0] ?? { seats: 0, taken: 0 };
      return {
        seats: total,
        taken,
        onBoard: orders.data.filter((order) => order.status === 'in_progress'),
        toPickUp: orders.data.filter((order) => order.status !== 'in_progress'),
      };
    },
  });
}

export function carOrders(car: CarNow): CarOrder[] {
  return [...car.onBoard, ...car.toPickUp];
}

/** Seats left; never below zero (setting off for a scheduled ride may overfill the car). */
export function freeSeats({ seats, taken }: Seats) {
  return Math.max(0, seats - taken);
}

/**
 * How many seats a request can count on when they are too few for it, or null when it
 * fits. Mirrors has_free_seats() on the server: a parcel needs none, a
 * scheduled ride only has to fit into the empty car.
 */
export function seatsShortage(
  car: Seats | undefined,
  order: { kind: OrderKind; scheduled_at: string | null; passengers_count?: number },
): number | null {
  if (!car || order.kind === 'parcel' || order.passengers_count === undefined) return null;
  const available = order.scheduled_at ? car.seats : car.seats - car.taken;
  return available >= order.passengers_count ? null : Math.max(0, available);
}

export const pickupOf = (order: CarOrder): LatLng => ({ lat: order.pickup_lat, lng: order.pickup_lng });
export const dropoffOf = (order: CarOrder): LatLng => ({ lat: order.dropoff_lat, lng: order.dropoff_lng });
