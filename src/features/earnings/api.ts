import type { QueryData } from '@supabase/supabase-js';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/auth-provider';
import { useRealtimeRefresh } from '@/lib/realtime';
import { supabase } from '@/lib/supabase';

/** Prefix of every earnings query: the totals and the list of completed rides. */
export const earningsKey = (userId: string | undefined) => ['earnings', userId] as const;

export const EARNING_PERIODS = ['today', 'week', 'month'] as const;
export type EarningPeriod = (typeof EARNING_PERIODS)[number];
export type EarningTotal = { total: number; count: number };

const RIDES_PAGE = 20;

/** Local midnight today, the Monday of this week and the 1st of this month. */
export function periodStarts(now = new Date()): Record<EarningPeriod, Date> {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const week = new Date(today);
  week.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  return { today, week, month: new Date(now.getFullYear(), now.getMonth(), 1) };
}

/** Rides completed by the driver: the agreed price and the driver's own rating of the passenger. */
function completedRidesQuery(userId: string, offset: number) {
  return supabase
    .from('rides')
    .select(
      `id, kind, status, completed_at, price_eur, final_price_eur, pickup_address, dropoff_address, payment_method,
       passenger:profiles!rides_passenger_id_fkey(full_name),
       my_rating:ratings(stars)`,
    )
    .eq('driver_id', userId)
    .eq('status', 'completed')
    .order('completed_at', { ascending: false })
    .range(offset, offset + RIDES_PAGE - 1);
}

export type CompletedRide = QueryData<ReturnType<typeof completedRidesQuery>>[number];

/** A ride counts at the price agreed with the passenger (the same rule as get_driver_earnings). */
export function ridePrice(ride: { final_price_eur: number | null; price_eur: number }) {
  return Number(ride.final_price_eur ?? ride.price_eur);
}

/** Refetches the earnings whenever one of the driver's rides changes (one finished, one rated). */
function useEarningsRefresh(userId: string | undefined) {
  const queryClient = useQueryClient();
  useRealtimeRefresh(
    [{ table: 'rides', filter: `driver_id=eq.${userId}` }],
    () => void queryClient.invalidateQueries({ queryKey: earningsKey(userId) }),
    !!userId,
  );
}

/** Totals for today, this week and this month (get_driver_earnings, in the device's time zone). */
export function useEarningTotals() {
  const { session } = useAuth();
  const userId = session?.user.id;
  useEarningsRefresh(userId);
  const starts = periodStarts();

  return useQuery({
    // The day is part of the key: after midnight the totals start over.
    queryKey: [...earningsKey(userId), 'totals', starts.today.toISOString()],
    enabled: !!userId,
    queryFn: async (): Promise<Record<EarningPeriod, EarningTotal>> => {
      const until = new Date(starts.today);
      until.setDate(until.getDate() + 1);
      const results = await Promise.all(
        EARNING_PERIODS.map((period) =>
          supabase.rpc('get_driver_earnings', { p_from: starts[period].toISOString(), p_to: until.toISOString() }),
        ),
      );
      const totals = {} as Record<EarningPeriod, EarningTotal>;
      EARNING_PERIODS.forEach((period, index) => {
        const { data, error } = results[index];
        if (error) throw error;
        totals[period] = { total: Number(data[0]?.total_eur ?? 0), count: data[0]?.rides_count ?? 0 };
      });
      return totals;
    },
  });
}

/** Completed rides, newest first, a page at a time. */
export function useCompletedRides() {
  const { session } = useAuth();
  const userId = session?.user.id;

  return useInfiniteQuery({
    queryKey: [...earningsKey(userId), 'rides'],
    enabled: !!userId,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await completedRidesQuery(userId!, pageParam);
      if (error) throw error;
      return data;
    },
    getNextPageParam: (lastPage, allPages) => (lastPage.length < RIDES_PAGE ? undefined : allPages.length * RIDES_PAGE),
  });
}
