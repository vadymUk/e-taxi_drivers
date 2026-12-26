import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/auth-provider';
import { earningsKey } from '@/features/earnings/api';
import { orderKey } from '@/features/orders/api';
import { myRidesKey } from '@/features/rides/api';
import { supabase } from '@/lib/supabase';
import type { Party, RideStatus } from '@/types/database';

/** `rate_ride` accepts a rating this many days after the ride, no later. */
export const RATE_WINDOW_DAYS = 7;

export const myRatingKey = (rideId: string) => ['my-rating', rideId] as const;
export const userProfileKey = (userId: string) => ['user-profile', userId] as const;
export const myDriverRatingKey = (userId: string | undefined) => ['my-driver-rating', userId] as const;
export const breakdownKey = (userId: string, role: Party) => ['rating-breakdown', userId, role] as const;
export const reviewsKey = (userId: string, role: Party) => ['reviews', userId, role] as const;

const REVIEWS_PAGE = 20;

/** Whether the ride is completed and still inside the rating window. */
export function canRate(ride: { status: RideStatus; completed_at: string | null }, now = Date.now()) {
  if (ride.status !== 'completed' || !ride.completed_at) return false;
  return now - new Date(ride.completed_at).getTime() < RATE_WINDOW_DAYS * 24 * 60 * 60 * 1000;
}

/** Whether a ride from a list still waits for the driver's rating. `my_rating` holds only own ratings (RLS). */
export function needsRating(ride: { status: RideStatus; completed_at: string | null; my_rating: unknown[] }) {
  return ride.my_rating.length === 0 && canRate(ride);
}

/** The rating the driver gave this ride, or null. RLS shows only one's own ratings. */
export function useMyRating(rideId: string, enabled = true) {
  const { session } = useAuth();
  const userId = session?.user.id;

  return useQuery({
    queryKey: myRatingKey(rideId),
    enabled: enabled && !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ratings')
        .select('stars, comment, created_at')
        .eq('ride_id', rideId)
        .eq('from_user', userId!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

/** The driver rates the passenger (rate_ride): it counts towards the passenger's rating as a passenger. */
export function useRateRide(rideId: string, passengerId: string | null) {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const userId = session?.user.id;

  return useMutation({
    mutationFn: async ({ stars, comment }: { stars: number; comment: string }) => {
      const { error } = await supabase.rpc('rate_ride', {
        p_ride_id: rideId,
        p_stars: stars,
        p_comment: comment.trim() || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: myRatingKey(rideId) });
      void queryClient.invalidateQueries({ queryKey: myRidesKey(userId) });
      void queryClient.invalidateQueries({ queryKey: earningsKey(userId) });
      // The passenger's average shows on the ride screen and in their profile.
      void queryClient.invalidateQueries({ queryKey: orderKey(rideId) });
      if (passengerId) {
        void queryClient.invalidateQueries({ queryKey: userProfileKey(passengerId) });
        void queryClient.invalidateQueries({ queryKey: breakdownKey(passengerId, 'passenger') });
        void queryClient.invalidateQueries({ queryKey: reviewsKey(passengerId, 'passenger') });
      }
    },
  });
}

/** A passenger's public profile: name and their rating as a passenger. */
export function useUserProfile(userId: string) {
  return useQuery({
    queryKey: userProfileKey(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, avatar_url, passenger_rating_avg, passenger_rating_count, passenger_rides_completed, passenger_parcels_completed, deleted_at')
        .eq('id', userId)
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('user_not_found');
      return data;
    },
  });
}

/** The signed-in driver's own rating as a driver, read fresh (the auth profile is loaded once). */
export function useMyDriverRating() {
  const { session } = useAuth();
  const userId = session?.user.id;

  return useQuery({
    queryKey: myDriverRatingKey(userId),
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('driver_rating_avg, driver_rating_count, driver_rides_completed, driver_parcels_completed')
        .eq('id', userId!)
        .single();
      if (error) throw error;
      return data;
    },
  });
}

/** How many 1…5 star ratings the user got in this role: index 0 = one star. */
export function useRatingBreakdown(userId: string | undefined, role: Party) {
  return useQuery({
    queryKey: breakdownKey(userId ?? '', role),
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_rating_breakdown', { p_user_id: userId!, p_role: role });
      if (error) throw error;
      const counts = [0, 0, 0, 0, 0];
      for (const row of data) counts[row.stars - 1] = row.count;
      return counts;
    },
  });
}

/** Anonymous reviews with a comment the user got in this role, newest first, a page at a time. */
export function useUserReviews(userId: string | undefined, role: Party) {
  return useInfiniteQuery({
    queryKey: reviewsKey(userId ?? '', role),
    enabled: !!userId,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await supabase.rpc('get_user_reviews', {
        p_user_id: userId!,
        p_offset: pageParam,
        p_limit: REVIEWS_PAGE,
        p_role: role,
      });
      if (error) throw error;
      return data;
    },
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length < REVIEWS_PAGE ? undefined : allPages.length * REVIEWS_PAGE,
  });
}
