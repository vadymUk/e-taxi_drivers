import { useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/auth-provider';
import { DEFAULT_RADIUS_KM, useDriverSettings } from '@/features/driver/api';
import type { LatLng } from '@/lib/routing';
import { useRealtimeRefresh } from '@/lib/realtime';
import { supabase } from '@/lib/supabase';
import type { OpenRideNearby } from '@/types/database';

export type { OpenRideNearby };

export const openRidesKey = (userId: string | undefined) => ['open-rides', userId] as const;

/** The driver drives on: the list follows the new position this often. */
const REFRESH_MS = 30_000;
/** Just went online: the first position is on its way. */
const WAITING_FOR_POSITION_MS = 5_000;

export type OpenRidesFeed = {
  /**
   * Where the search is made from: the driver's last shared position, the same
   * one the server uses for "new request nearby" pushes. Null until the first
   * position arrives.
   */
  position: (LatLng & { updatedAt: string }) | null;
  radiusKm: number;
  rides: OpenRideNearby[];
};

/**
 * Open ride requests within the driver's radius, nearest first. Runs only
 * while the driver is online; kept fresh by Realtime (new, changed or taken
 * rides, own offers) and by a timer, since the driver moves.
 */
export function useOpenRides() {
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
    queryKey: [...openRidesKey(userId), radiusKm],
    enabled,
    refetchInterval: (query) => (query.state.data && !query.state.data.position ? WAITING_FOR_POSITION_MS : REFRESH_MS),
    queryFn: async (): Promise<OpenRidesFeed> => {
      const { data: location, error: locationError } = await supabase
        .from('driver_locations')
        .select('lat, lng, updated_at')
        .eq('driver_id', userId!)
        .maybeSingle();
      if (locationError) throw locationError;
      if (!location) return { position: null, radiusKm, rides: [] };

      const { data, error } = await supabase.rpc('get_open_rides_nearby', {
        p_lat: location.lat,
        p_lng: location.lng,
        p_radius_km: radiusKm,
      });
      if (error) throw error;
      return {
        position: { lat: location.lat, lng: location.lng, updatedAt: location.updated_at },
        radiusKm,
        rides: data,
      };
    },
  });
}

/**
 * One request from the list. Undefined once it is no longer open to this
 * driver (taken, cancelled, expired, out of the radius).
 */
export function useOpenRide(id: string) {
  const feed = useOpenRides();
  return {
    feed,
    ride: feed.data?.rides.find((ride) => ride.id === id),
  };
}

/** What the card says about the driver's own offer, if one is still in play. */
export function myOfferState(ride: OpenRideNearby): 'mine' | 'passengerCountered' | null {
  if (ride.my_offer_status !== 'pending') return null;
  return ride.my_offer_last_proposed_by === 'passenger' ? 'passengerCountered' : 'mine';
}
