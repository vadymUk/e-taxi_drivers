import { router } from 'expo-router';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { seatsShortage, useCarNow } from '@/features/car/api';
import { parcelLabels } from '@/features/parcels/parcel-info';
import { useTheme } from '@/hooks/use-theme';
import { useLanguage, type Language } from '@/i18n';
import { formatDateTime, formatKm, formatPrice } from '@/lib/format';
import { personName } from '@/lib/names';
import type { OpenRideNearby, OrderKind } from '@/types/database';

import { myOfferState, type OpenOrder } from './api';

type RideNeeds = Pick<
  OpenRideNearby,
  | 'passengers_count'
  | 'children_count'
  | 'child_seat_needed'
  | 'luggage_small'
  | 'luggage_large'
  | 'has_pets'
  | 'payment_method'
>;
type PassengerRating = Pick<OpenRideNearby, 'passenger_rating_avg' | 'passenger_rating_count'> & {
  passenger_rides_completed?: number;
  passenger_parcels_completed?: number;
};

/** "Now" or the scheduled time. */
export function whenLabel(t: TFunction, ride: Pick<OpenRideNearby, 'scheduled_at'>, language: Language) {
  return ride.scheduled_at ? formatDateTime(new Date(ride.scheduled_at), language) : t('order.now');
}

/** "12 km · ≈ 18 min", or null when the passenger app did not know the route. */
export function tripLabel(
  t: TFunction,
  ride: Pick<OpenRideNearby, 'distance_m' | 'duration_s'> & { kind: OrderKind },
  language: Language,
) {
  if (ride.distance_m == null) return null;
  const km = t('order.tripKm', { context: ride.kind, km: formatKm(ride.distance_m, language) });
  return ride.duration_s ? `${km} · ${t('order.tripMin', { count: Math.max(1, Math.round(ride.duration_s / 60)) })}` : km;
}

/** Passengers, children, luggage, pets: what decides whether the car fits. */
export function needsLabels(t: TFunction, ride: RideNeeds) {
  return [
    t('order.passengersCount', { count: ride.passengers_count }),
    ride.children_count > 0
      ? ride.child_seat_needed
        ? t('order.childrenSeat', { count: ride.children_count })
        : t('order.childrenCount', { count: ride.children_count })
      : null,
    ride.luggage_small + ride.luggage_large > 0
      ? t('order.luggageShort', { small: ride.luggage_small, large: ride.luggage_large })
      : null,
    ride.has_pets ? t('order.pet') : null,
    t(`order.payment_${ride.payment_method}`),
  ].filter((label): label is string => !!label);
}

/** "★ 4.8 (12) · 5 rides" or "New passenger"; for a sender, their parcels are counted. */
export function passengerRatingLabel(t: TFunction, passenger: PassengerRating, kind: OrderKind) {
  const orders =
    kind === 'parcel'
      ? t('order.parcelsCount', { count: passenger.passenger_parcels_completed ?? 0 })
      : t('order.ridesCount', { count: passenger.passenger_rides_completed ?? 0 });
  return passenger.passenger_rating_count > 0
    ? `★ ${Number(passenger.passenger_rating_avg).toFixed(1)} (${passenger.passenger_rating_count}) · ${orders}`
    : `${t('order.newPassenger', { context: kind })} · ${orders}`;
}

/** The driver's own offer on this request, if it is still waiting. */
export function myOfferLabel(t: TFunction, ride: OpenOrder, language: Language) {
  const state = myOfferState(ride);
  if (!state || ride.my_offer_price_eur == null) return null;
  const price = formatPrice(Number(ride.my_offer_price_eur), language);
  return state === 'passengerCountered' ? t('order.passengerCountered', { context: ride.kind, price }) : t('order.myOffer', { price });
}

/** "On the way": taking this order hardly lengthens the driver's trip. */
export function OnWayBadge() {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View style={[styles.badge, { backgroundColor: theme.success }]}>
      <ThemedText type="smallBold" style={{ color: theme.background }}>
        {t('order.onTheWay')}
      </ThemedText>
    </View>
  );
}

/**
 * The passenger's route as they chose it, both addresses in full: the driver
 * decides from them whether the trip suits.
 */
export function RouteLines({ from, to }: { from: string; to: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.routeLines}>
      <ThemedText>
        <ThemedText type="smallBold" themeColor="textSecondary">{`${t('order.from')}: `}</ThemedText>
        {from}
      </ThemedText>
      <ThemedText>
        <ThemedText type="smallBold" themeColor="textSecondary">{`${t('order.to')}: `}</ThemedText>
        {to}
      </ThemedText>
    </View>
  );
}

export function OrderCard({ ride }: { ride: OpenOrder }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const language = useLanguage();
  const trip = tripLabel(t, ride, language);
  const offer = myOfferLabel(t, ride, language);
  const seats = seatsShortage(useCarNow().data, ride);

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/order/[id]', params: { id: ride.id } })}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: theme.backgroundElement, borderColor: offer ? theme.tint : 'transparent' },
        pressed && styles.pressed,
      ]}>
      {ride.on_the_way ? <OnWayBadge /> : null}
      <View style={styles.header}>
        <ThemedText type="smallBold">
          {t('order.toPickup', { context: ride.kind, km: formatKm(ride.pickup_distance_m, language) })}
        </ThemedText>
        <ThemedText type="subtitle" style={styles.price}>
          {formatPrice(Number(ride.price_eur), language)}
        </ThemedText>
      </View>

      <RouteLines from={ride.pickup_address} to={ride.dropoff_address} />

      <ThemedText type="small">
        {[whenLabel(t, ride, language), trip].filter(Boolean).join(' · ')}
      </ThemedText>
      {ride.kind === 'parcel' ? (
        <>
          <ThemedText type="smallBold" numberOfLines={2}>
            {ride.description}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {[...parcelLabels(t, ride, language), t(`order.payment_${ride.payment_method}`)].join(' · ')}
          </ThemedText>
        </>
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          {needsLabels(t, ride).join(' · ')}
        </ThemedText>
      )}
      {seats !== null ? (
        <ThemedText type="smallBold" themeColor="danger">
          {t('order.noSeats', { seats })}
        </ThemedText>
      ) : null}
      <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
        {`${personName(t, ride.passenger_name)} · ${passengerRatingLabel(t, ride, ride.kind)}`}
      </ThemedText>

      {offer ? (
        <View style={[styles.badge, { backgroundColor: theme.tint }]}>
          <ThemedText type="smallBold" style={{ color: theme.onTint }}>
            {offer}
          </ThemedText>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  routeLines: {
    gap: Spacing.half,
  },
  card: {
    borderRadius: Radius.large,
    borderWidth: 2,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  pressed: {
    opacity: 0.75,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.two,
  },
  price: {
    fontSize: 22,
    lineHeight: 28,
  },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    marginTop: Spacing.one,
  },
});
