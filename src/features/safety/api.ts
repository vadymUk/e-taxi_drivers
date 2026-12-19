import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/auth-provider';
import { stopDriverTracking } from '@/features/driver/location-task';
import { openRidesKey } from '@/features/orders/api';
import { myRidesKey } from '@/features/rides/api';
import { supabase } from '@/lib/supabase';
import type { ReportReason } from '@/types/database';

/**
 * In the order the report screen lists them. The reasons are shared with the
 * passenger app; the ones about driving and the car do not fit a passenger.
 */
export const REPORT_REASONS: readonly ReportReason[] = ['no_show', 'price_dispute', 'harassment', 'fraud', 'other'];

export const blockedUsersKey = (userId: string | undefined) => ['blocked-users', userId] as const;
export const sharedRideKey = (userId: string | undefined, otherId: string) => ['shared-ride', userId, otherId] as const;

/** Reports go to a moderator; the reported user never learns who sent one. */
export function useReportUser() {
  return useMutation({
    mutationFn: async (report: { userId: string; reason: ReportReason; details: string; rideId?: string }) => {
      const { error } = await supabase.rpc('report_user', {
        p_user_id: report.userId,
        p_reason: report.reason,
        p_details: report.details.trim() || null,
        p_ride_id: report.rideId ?? null,
      });
      if (error) throw error;
    },
  });
}

/**
 * Whether the driver has had anything to do with this passenger: an offer on
 * one of their rides (any status). The server accepts a report only then.
 * RLS shows the driver only rides they made an offer on, so one row is enough.
 */
export function useHasSharedRide(passengerId: string) {
  const { session } = useAuth();
  const userId = session?.user.id;

  return useQuery({
    queryKey: sharedRideKey(userId, passengerId),
    enabled: !!userId && !!passengerId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ride_offers')
        // rides also points back at ride_offers (accepted_offer), so name the foreign key.
        .select('id, rides!ride_offers_ride_id_fkey!inner(passenger_id)')
        .eq('driver_id', userId!)
        .eq('rides.passenger_id', passengerId)
        .limit(1);
      if (error) throw error;
      return data.length > 0;
    },
  });
}

export type BlockedUser = { id: string; fullName: string; blockedAt: string };

/** The users I blocked, newest first. RLS returns only my own blocks. */
export function useBlockedUsers() {
  const { session } = useAuth();
  const userId = session?.user.id;

  return useQuery({
    queryKey: blockedUsersKey(userId),
    enabled: !!userId,
    queryFn: async (): Promise<BlockedUser[]> => {
      const { data: blocks, error } = await supabase
        .from('blocks')
        .select('blocked_id, created_at')
        .order('created_at', { ascending: false });
      if (error) throw error;
      if (blocks.length === 0) return [];

      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('id, full_name')
        .in(
          'id',
          blocks.map((block) => block.blocked_id),
        );
      if (profilesError) throw profilesError;
      const names = new Map(profiles.map((profile) => [profile.id, profile.full_name]));
      return blocks.map((block) => ({
        id: block.blocked_id,
        fullName: names.get(block.blocked_id) ?? '',
        blockedAt: block.created_at,
      }));
    },
  });
}

/** Whether I blocked this user. */
export function useIsBlocked(userId: string) {
  const blocked = useBlockedUsers();
  return { ...blocked, data: blocked.data?.some((user) => user.id === userId) };
}

function useInvalidateAfterBlock() {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  return () => {
    const userId = session?.user.id;
    void queryClient.invalidateQueries({ queryKey: blockedUsersKey(userId) });
    // Blocking hides the passenger's rides and withdraws my pending offers on them.
    void queryClient.invalidateQueries({ queryKey: openRidesKey(userId) });
    void queryClient.invalidateQueries({ queryKey: myRidesKey(userId) });
    void queryClient.invalidateQueries({ queryKey: ['order'] });
  };
}

export function useBlockUser() {
  const invalidate = useInvalidateAfterBlock();
  return useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase.rpc('block_user', { p_user_id: userId });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export function useUnblockUser() {
  const invalidate = useInvalidateAfterBlock();
  return useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase.from('blocks').delete().eq('blocked_id', userId);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

/**
 * Deletes the account on the server (it also scrubs the passenger side of
 * the shared account), then stops the position updates and signs this
 * device out. The server refuses (`active_ride`) while a ride with a driver
 * or a passenger is under way, so the updates keep running until it agrees.
 */
export function useDeleteAccount() {
  const { signOut } = useAuth();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('delete_my_account');
      if (error) throw error;
      // The server already deleted the position, the driver settings and the
      // push tokens; signing out must not write the settings back.
      await stopDriverTracking().catch((e: unknown) => console.warn('Stopping the updates failed', e));
      await signOut({ accountDeleted: true });
    },
  });
}
