import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Linking from 'expo-linking';

import { useAuth } from '@/features/auth/auth-provider';
import { useRealtimeRefresh } from '@/lib/realtime';
import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database';

export type ChatMessage = Database['public']['Tables']['messages']['Row'] & {
  /** Shown before the server confirmed the insert. */
  pending?: boolean;
};

export const chatKey = (offerId: string) => ['chat', offerId] as const;
export const unreadKey = (userId: string | undefined) => ['chat-unread', userId] as const;


/**
 * The chat of an accepted offer, oldest first. The chat belongs to the offer,
 * not the ride, so a driver who took over later never sees the earlier chat.
 * Both sides can write while the ride is active (`ACTIVE_RIDE_STATUSES`, see `can_chat`).
 */
export function useChat(offerId: string | null) {
  const queryClient = useQueryClient();
  const { session } = useAuth();

  useRealtimeRefresh(
    [{ table: 'messages', filter: `offer_id=eq.${offerId}` }],
    () => {
      void queryClient.invalidateQueries({ queryKey: chatKey(offerId!) });
      void queryClient.invalidateQueries({ queryKey: unreadKey(session?.user.id) });
    },
    !!offerId,
  );

  return useQuery({
    queryKey: chatKey(offerId ?? ''),
    enabled: !!offerId,
    queryFn: async (): Promise<ChatMessage[]> => {
      const { data, error } = await supabase
        .from('messages')
        .select('*')
        .eq('offer_id', offerId!)
        .order('created_at', { ascending: true })
        .limit(500);
      if (error) throw error;
      return data;
    },
  });
}

/** Sends a message; it shows up at once and is replaced by the stored row. */
export function useSendMessage(offerId: string) {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const key = chatKey(offerId);

  return useMutation({
    mutationFn: async (body: string) => {
      const { error } = await supabase.from('messages').insert({ offer_id: offerId, body });
      // RLS refuses the insert once the ride is no longer active.
      if (error?.code === '42501') throw new Error('chat_closed');
      if (error) throw error;
    },
    onMutate: async (body) => {
      await queryClient.cancelQueries({ queryKey: key });
      const temp: ChatMessage = {
        id: `pending-${Date.now()}`,
        offer_id: offerId,
        sender_id: session?.user.id ?? '',
        body,
        created_at: new Date().toISOString(),
        read_at: null,
        pending: true,
      };
      queryClient.setQueryData<ChatMessage[]>(key, (old = []) => [...old, temp]);
      return { tempId: temp.id };
    },
    onError: (_error, _body, result) => {
      queryClient.setQueryData<ChatMessage[]>(key, (old = []) => old.filter((m) => m.id !== result?.tempId));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}

/** Marks the other side's messages in this chat as read. */
export function useMarkChatRead(offerId: string | null) {
  const queryClient = useQueryClient();
  const { session } = useAuth();

  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('mark_chat_read', { p_offer_id: offerId! });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: unreadKey(session?.user.id) }),
  });
}

/** Unread messages from the other side, counted per offer, kept fresh through Realtime. */
export function useUnreadCounts() {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const userId = session?.user.id;

  // RLS lets through only messages of the user's own offers.
  useRealtimeRefresh(
    [{ table: 'messages' }],
    () => void queryClient.invalidateQueries({ queryKey: unreadKey(userId) }),
    !!userId,
  );

  return useQuery({
    queryKey: unreadKey(userId),
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('messages')
        .select('offer_id')
        .is('read_at', null)
        .neq('sender_id', userId!);
      if (error) throw error;
      const counts: Record<string, number> = {};
      for (const { offer_id } of data) counts[offer_id] = (counts[offer_id] ?? 0) + 1;
      return counts;
    },
  });
}

/**
 * Opens the phone dialer with the other side's number. The server hands the
 * number out only while the ride is active.
 */
export function useCallContact(rideId: string) {
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('get_ride_contact', { p_ride_id: rideId });
      if (error) throw error;
      if (!data) throw new Error('contact_unavailable');
      try {
        await Linking.openURL(`tel:${data}`);
      } catch {
        throw new Error('call_failed');
      }
    },
  });
}
