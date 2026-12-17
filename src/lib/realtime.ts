import { useEffect, useEffectEvent } from 'react';

import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database';

export type RealtimeTable = keyof Database['public']['Tables'];

export type RealtimeSubscription = {
  table: RealtimeTable;
  /** Row filter such as `ride_id=eq.<uuid>`. RLS still limits what arrives. */
  filter?: string;
};

let channelSeq = 0;

/**
 * Calls `onChange` whenever a row in one of the tables changes, and once the
 * channel is (re)connected, so changes missed while offline are picked up too.
 * The payload is ignored on purpose: callers refetch through React Query,
 * which keeps one source of truth and re-applies RLS.
 */
export function useRealtimeRefresh(subscriptions: RealtimeSubscription[], onChange: () => void, enabled = true) {
  const spec = JSON.stringify(subscriptions);
  const handleChange = useEffectEvent(onChange);

  useEffect(() => {
    if (!enabled) return;
    const list = JSON.parse(spec) as RealtimeSubscription[];
    // Unique per hook instance: two screens may watch the same ride at once.
    const channel = supabase.channel(`refresh-${++channelSeq}`);
    for (const { table, filter } of list) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table, filter }, () => handleChange());
    }
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') handleChange();
    });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [spec, enabled]);
}
