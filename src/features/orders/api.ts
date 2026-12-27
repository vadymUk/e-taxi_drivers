import type { QueryData } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/auth-provider';
import { DEFAULT_RADIUS_KM, useDriverSettings } from '@/features/driver/api';
import type { LatLng } from '@/lib/routing';
import { useRealtimeRefresh } from '@/lib/realtime';
import { supabase } from '@/lib/supabase';
import type { Database, OpenRideNearby, OrderKind, RideStatus } from '@/types/database';

export type OpenParcelNearby = Database['public']['Functions']['get_open_parcels_nearby']['Returns'][number];
/** An open request from the driver's feed. A parcel's `passenger_*` fields are about its sender. */
export type OpenOrder = (OpenRideNearby & { kind: 'ride' }) | (OpenParcelNearby & { kind: 'parcel' });

/** Prefix of both feeds, rides and parcels. */
export const openRidesKey = (userId: string | undefined) => ['open-rides', userId] as const;

/** The driver drives on: the list follows the new position this often. */
const REFRESH_MS = 30_000;
/** Just went online: the first position is on its way. */
const WAITING_FOR_POSITION_MS = 5_000;

export type OpenOrdersFeed = {
  /**
   * Where the search is made from: the driver's last shared position, the same
   * one the server uses for "new request nearby" pushes. Null until the first
   * position arrives.
   */
  position: (LatLng & { updatedAt: string }) | null;
  radiusKm: number;
  orders: OpenOrder[];
};

/**
 * Open requests of one kind within the driver's radius: on the driver's way first,
 * then the nearest. Runs only
 * while the driver is online; kept fresh by Realtime (new, changed or taken
 * rides, own offers) and by a timer, since the driver moves.
 */
export function useOpenOrders(kind: OrderKind) {
  const { session, profile } = useAuth();
  const queryClient = useQueryClient();
  const settings = useDriverSettings();
  const userId = session?.user.id;
  const radiusKm = settings.data?.radius_km ?? DEFAULT_RADIUS_KM;
  const enabled = !!userId && profile?.driver_status === 'approved' && settings.data?.is_online === true;

  useRealtimeRefresh(
    // RLS sends only rides an approved driver may see and the driver's own offers.
    [{ table: 'rides' }, { table: 'ride_offers', filter: `driver_id=eq.${userId}` }],
    () => void queryClient.invalidateQueries({ queryKey: openRidesKey(userId) }),
    enabled,
  );

  return useQuery({
    queryKey: [...openRidesKey(userId), kind, radiusKm],
    enabled,
    refetchInterval: (query) => (query.state.data && !query.state.data.position ? WAITING_FOR_POSITION_MS : REFRESH_MS),
    queryFn: async (): Promise<OpenOrdersFeed> => {
      const { data: location, error: locationError } = await supabase
        .from('driver_locations')
        .select('lat, lng, updated_at')
        .eq('driver_id', userId!)
        .maybeSingle();
      if (locationError) throw locationError;
      if (!location) return { position: null, radiusKm, orders: [] };

      const position = { lat: location.lat, lng: location.lng, updatedAt: location.updated_at };
      const args = { p_lat: location.lat, p_lng: location.lng, p_radius_km: radiusKm };
      if (kind === 'parcel') {
        const { data, error } = await supabase.rpc('get_open_parcels_nearby', args);
        if (error) throw error;
        return { position, radiusKm, orders: data.map((parcel) => ({ ...parcel, kind })) };
      }
      const { data, error } = await supabase.rpc('get_open_rides_nearby', args);
      if (error) throw error;
      return { position, radiusKm, orders: data.map((ride) => ({ ...ride, kind })) };
    },
  });
}

/** What the card says about the driver's own offer, if one is still in play. */
export function myOfferState(ride: Pick<OpenOrder, 'my_offer_status' | 'my_offer_last_proposed_by'>) {
  if (ride.my_offer_status !== 'pending') return null;
  return ride.my_offer_last_proposed_by === 'passenger' ? 'passengerCountered' : 'mine';
}

// ---------------------------------------------------------------------------
// One request, with the driver's own offer
// ---------------------------------------------------------------------------

export const orderKey = (rideId: string) => ['order', rideId] as const;
export const offerEventsKey = (offerId?: string) =>
  offerId ? (['offer-events', offerId] as const) : (['offer-events'] as const);

// RLS returns only the driver's own offer (one per ride and driver), and the
// ride itself while it is open or while the driver has an offer on it.
// The parcel_* rows exist only for parcels; `delivery` appears once the parcel is handed over.
const ORDER_SELECT = `id, kind, status, driver_id, pickup_address, pickup_lat, pickup_lng, dropoff_address, dropoff_lat, dropoff_lng,
  distance_m, duration_s, scheduled_at, passengers_count, children_count, child_seat_needed, luggage_small, luggage_large,
  has_pets, pets_note, payment_method, comment, price_eur, final_price_eur, accepted_offer_id, expires_at,
  cancel_reason, cancelled_by, completed_at,
  passenger:profiles!rides_passenger_id_fkey(id, full_name, passenger_rating_avg, passenger_rating_count, passenger_rides_completed, passenger_parcels_completed),
  parcel:parcel_details(*),
  delivery:parcel_deliveries(*),
  offers:ride_offers!ride_offers_ride_id_fkey(id, price_eur, last_proposed_by, eta_min, message, status, updated_at),
  cancellations:ride_cancellations(id, offer_id, party, reason, reopened, created_at)`;

function orderQuery(rideId: string) {
  return supabase.from('rides').select(ORDER_SELECT).eq('id', rideId).maybeSingle();
}

export type Order = NonNullable<QueryData<ReturnType<typeof orderQuery>>>;
export type MyOffer = Order['offers'][number];

/**
 * Where the request stands for this driver:
 * - `open`: the driver can offer (no offer yet, or it was withdrawn / expired);
 * - `waitingForPassenger`: the driver's price is the last word;
 * - `passengerCountered`: the passenger proposed another price, the driver answers;
 * - `rejected`: the passenger turned the driver down;
 * - `accepted`: the passenger chose this driver and the ride is under way
 *   (assigned … in progress);
 * - `completed`: the driver took the passenger there or handed the parcel over;
 * - `closed`: cancelled, expired or given to another driver.
 */
export type OrderPhase =
  | 'open'
  | 'waitingForPassenger'
  | 'passengerCountered'
  | 'rejected'
  | 'accepted'
  | 'completed'
  | { closed: 'cancelled' | 'expired' | 'taken' };

/** The ride has a driver and is not over yet: chat and call work in these. */
export const ACTIVE_RIDE_STATUSES = ['assigned', 'driver_en_route', 'driver_arrived', 'in_progress'] as const satisfies readonly RideStatus[];
export type ActiveRideStatus = (typeof ACTIVE_RIDE_STATUSES)[number];

export function isActiveRideStatus(status: RideStatus): status is ActiveRideStatus {
  return (ACTIVE_RIDE_STATUSES as readonly RideStatus[]).includes(status);
}

/** What `orderPhase` needs: the ride and the driver's own offer (RLS returns only that one). */
export type PhaseInput = Pick<Order, 'status' | 'driver_id' | 'expires_at'> & {
  offers: Pick<MyOffer, 'status' | 'last_proposed_by'>[];
};

export function orderPhase(order: PhaseInput, userId: string | undefined, now = Date.now()): OrderPhase {
  const offer = order.offers[0];
  // An accepted offer stays "accepted" when the passenger later cancels for good,
  // so the ride status decides how it ended.
  if (offer?.status === 'accepted' || (!!userId && order.driver_id === userId)) {
    if (order.status === 'completed') return 'completed';
    if (order.status === 'cancelled') return { closed: 'cancelled' };
    if (isActiveRideStatus(order.status)) return 'accepted';
  }
  if (offer?.status === 'rejected') return 'rejected';
  if (order.status === 'cancelled') return { closed: 'cancelled' };
  if (order.status === 'expired' || (order.status === 'open' && new Date(order.expires_at).getTime() <= now)) {
    return { closed: 'expired' };
  }
  if (order.status !== 'open') return { closed: 'taken' };
  if (offer?.status === 'pending') {
    return offer.last_proposed_by === 'passenger' ? 'passengerCountered' : 'waitingForPassenger';
  }
  return 'open';
}

/**
 * One request and the driver's offer on it, live. Null when RLS hides it:
 * no longer open and the driver never offered.
 */
export function useOrder(rideId: string) {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const userId = session?.user.id;

  useRealtimeRefresh(
    [
      { table: 'rides', filter: `id=eq.${rideId}` },
      { table: 'ride_offers', filter: `ride_id=eq.${rideId}` },
    ],
    () => {
      void queryClient.invalidateQueries({ queryKey: orderKey(rideId) });
      // Every price change also updates the offer row, so this covers the history.
      void queryClient.invalidateQueries({ queryKey: offerEventsKey() });
      void queryClient.invalidateQueries({ queryKey: openRidesKey(userId) });
    },
    !!userId,
  );

  return useQuery({
    queryKey: orderKey(rideId),
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await orderQuery(rideId);
      if (error) throw error;
      return data;
    },
  });
}
