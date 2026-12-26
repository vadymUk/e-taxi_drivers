import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useInvalidateRide } from '@/features/rides/api';
import { supabase } from '@/lib/supabase';
import type { ParcelHandover } from '@/types/database';

const recipientKey = (rideId: string) => ['parcel-recipient', rideId] as const;

/** In the order the delivery screen lists them. */
export const HANDOVER_METHODS = [
  'recipient',
  'other_person',
  'post',
  'left_at_place',
  'returned',
] as const satisfies readonly ParcelHandover[];

/** Known postal services; anything else is stored as the name the driver typed. */
export const CARRIERS = ['nova_poshta', 'ukrposhta'] as const;
export type Carrier = (typeof CARRIERS)[number];

export function isKnownCarrier(carrier: string): carrier is Carrier {
  return (CARRIERS as readonly string[]).includes(carrier);
}

/** The recipient's name and phone. The server gives them only to the chosen driver, only while delivering. */
export function useParcelRecipient(rideId: string, enabled: boolean) {
  return useQuery({
    queryKey: recipientKey(rideId),
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_parcel_recipient', { p_ride_id: rideId });
      if (error) throw error;
      return data[0] ?? null;
    },
  });
}

/** What the driver fills in; the fields depend on the method. Texts are trimmed, the phone normalized. */
export type Handover =
  | { method: 'recipient'; code: string }
  | { method: 'other_person'; reason: string; name: string; phone: string; relation: string }
  | { method: 'post'; reason: string; carrier: string; tracking: string; place: string }
  | { method: 'left_at_place'; reason: string; place: string }
  | { method: 'returned'; reason: string };

export type CompleteResult = 'completed' | 'wrong_code' | 'code_locked';

/**
 * Finishes the delivery (complete_parcel). A wrong code is a result, not an
 * error: after 5 of them the server locks the code for 15 minutes.
 */
export function useCompleteParcel(rideId: string) {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateRide(rideId);

  return useMutation({
    mutationFn: async (handover: Handover) => {
      const { data, error } = await supabase.rpc('complete_parcel', {
        p_ride_id: rideId,
        p_method: handover.method,
        p_code: 'code' in handover ? handover.code : null,
        p_reason: 'reason' in handover ? handover.reason : null,
        p_receiver_name: 'name' in handover ? handover.name : null,
        p_receiver_phone: 'phone' in handover ? handover.phone : null,
        p_receiver_relation: 'relation' in handover ? handover.relation : null,
        p_carrier: 'carrier' in handover ? handover.carrier : null,
        p_tracking_number: 'tracking' in handover ? handover.tracking : null,
        p_place: 'place' in handover ? handover.place : null,
      });
      if (error) throw error;
      return data as CompleteResult;
    },
    onSuccess: async (result) => {
      if (result !== 'completed') return;
      // The recipient's contact is for the delivery only.
      queryClient.removeQueries({ queryKey: recipientKey(rideId) });
      await invalidate();
    },
    // E.g. the sender's side changed meanwhile: show where the order really stands.
    onError: invalidate,
  });
}
