import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TFunction } from 'i18next';

import { useAuth } from '@/features/auth/auth-provider';
import { carKey } from '@/features/driver/api';
import { offerEventsKey, openRidesKey, orderKey } from '@/features/orders/api';
import { supabase } from '@/lib/supabase';

/** The highest price the server takes, €. */
export const MAX_PRICE_EUR = 10000;
/** The longest arrival time the server takes, minutes. */
export const MAX_ETA_MIN = 600;
export const MESSAGE_MAX_LENGTH = 300;
export const ETA_OPTIONS = [30, 60, 120] as const;
export const DEFAULT_ETA_MIN = 30;
/** Quick price buttons: the passenger's price plus this much, €. */
export const PRICE_STEPS = [1, 5, 10] as const;

/** Parses "12", "12.5" or "12,50"; returns null for anything the server would reject. */
export function parsePrice(text: string): number | null {
  const normalized = text.trim().replace(',', '.');
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(normalized)) return null;
  const value = Number(normalized);
  return value > 0 && value <= MAX_PRICE_EUR ? value : null;
}

/**
 * Arrival time from the "hours" and "minutes" fields, either may be empty.
 * Whole minutes, 1…600 in total; null for anything else.
 */
export function parseEta(hoursText: string, minutesText: string): number | null {
  const hours = hoursText.trim();
  const minutes = minutesText.trim();
  if (!hours && !minutes) return null;
  if ((hours && !/^\d{1,2}$/.test(hours)) || (minutes && !/^\d{1,3}$/.test(minutes))) return null;
  const value = Number(hours || 0) * 60 + Number(minutes || 0);
  return value >= 1 && value <= MAX_ETA_MIN ? value : null;
}

/** "45 хв", "2 год", "1 год 30 хв". */
export function formatEta(min: number, t: TFunction): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return t('offer.etaMin', { min: m });
  if (m === 0) return t('offer.etaHours', { h });
  return t('offer.etaHoursMin', { h, min: m });
}

/** Refreshes the request screen, the list and the price history after the driver acted. */
function useInvalidateOrder(rideId: string) {
  const queryClient = useQueryClient();
  const { session } = useAuth();

  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: orderKey(rideId) }),
      queryClient.invalidateQueries({ queryKey: offerEventsKey() }),
      queryClient.invalidateQueries({ queryKey: openRidesKey(session?.user.id) }),
      // Refused for want of seats: show how many there are now.
      queryClient.invalidateQueries({ queryKey: carKey(session?.user.id) }),
    ]);
}

/** Price negotiation history of one offer, oldest first. */
export function useOfferEvents(offerId: string | undefined) {
  return useQuery({
    queryKey: offerEventsKey(offerId),
    enabled: !!offerId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('offer_price_events')
        .select('id, proposed_by, price_eur, created_at')
        .eq('offer_id', offerId!)
        .order('id');
      if (error) throw error;
      return data;
    },
  });
}

export type NewOffer = {
  priceEur: number;
  /** null for a scheduled ride: the time is already agreed. */
  etaMin: number | null;
  message: string;
};

/**
 * Makes an offer, or replaces the driver's own one (price, arrival time,
 * message). Also re-opens an offer the driver withdrew. The server picks the
 * driver's active car.
 */
export function useMakeOffer(rideId: string) {
  const invalidate = useInvalidateOrder(rideId);

  return useMutation({
    mutationFn: async (offer: NewOffer) => {
      const { data, error } = await supabase.rpc('make_offer', {
        p_ride_id: rideId,
        p_price_eur: offer.priceEur,
        p_eta_min: offer.etaMin,
        p_message: offer.message.trim() || null,
      });
      if (error) throw error;
      return data;
    },
    onSettled: invalidate,
  });
}

/**
 * Answers the passenger with a price. With the passenger's own price this is
 * "agree": the passenger can then accept it.
 */
export function useCounterOffer(rideId: string) {
  const invalidate = useInvalidateOrder(rideId);

  return useMutation({
    mutationFn: async ({ offerId, priceEur }: { offerId: string; priceEur: number }) => {
      const { error } = await supabase.rpc('counter_offer', { p_offer_id: offerId, p_price_eur: priceEur });
      if (error) throw error;
    },
    onSettled: invalidate,
  });
}

export function useWithdrawOffer(rideId: string) {
  const invalidate = useInvalidateOrder(rideId);

  return useMutation({
    mutationFn: async (offerId: string) => {
      const { error } = await supabase.rpc('withdraw_offer', { p_offer_id: offerId });
      if (error) throw error;
    },
    onSettled: invalidate,
  });
}
