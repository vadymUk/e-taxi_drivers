import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

export const userProfileKey = (userId: string) => ['user-profile', userId] as const;
export const breakdownKey = (userId: string) => ['rating-breakdown', userId] as const;
export const reviewsKey = (userId: string) => ['reviews', userId] as const;

const REVIEWS_PAGE = 20;

/** A passenger's public profile: name and their rating as a passenger. */
export function useUserProfile(userId: string) {
  return useQuery({
    queryKey: userProfileKey(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, avatar_url, passenger_rating_avg, passenger_rating_count, passenger_rides_completed, deleted_at')
        .eq('id', userId)
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('user_not_found');
      return data;
    },
  });
}

/** How many 1…5 star ratings the user got as a passenger: index 0 = one star. */
export function useRatingBreakdown(userId: string) {
  return useQuery({
    queryKey: breakdownKey(userId),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_rating_breakdown', { p_user_id: userId, p_role: 'passenger' });
      if (error) throw error;
      const counts = [0, 0, 0, 0, 0];
      for (const row of data) counts[row.stars - 1] = row.count;
      return counts;
    },
  });
}

/** Anonymous reviews drivers left about the passenger, newest first, a page at a time. */
export function useUserReviews(userId: string) {
  return useInfiniteQuery({
    queryKey: reviewsKey(userId),
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await supabase.rpc('get_user_reviews', {
        p_user_id: userId,
        p_offset: pageParam,
        p_limit: REVIEWS_PAGE,
        p_role: 'passenger',
      });
      if (error) throw error;
      return data;
    },
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length < REVIEWS_PAGE ? undefined : allPages.length * REVIEWS_PAGE,
  });
}
