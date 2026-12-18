import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Section } from '@/components/ui/section';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { RouteMap } from '@/features/map/route-map';
import { useOpenRide, type OpenRideNearby } from '@/features/orders/api';
import {
  myOfferLabel,
  passengerRatingLabel,
  tripLabel,
  whenLabel,
} from '@/features/orders/order-card';
import { useTheme } from '@/hooks/use-theme';
import { useLanguage } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { formatKm, formatPrice } from '@/lib/format';
import { personName } from '@/lib/names';

export default function OrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const theme = useTheme();
  const { feed, ride } = useOpenRide(id);

  if (feed.isPending && feed.fetchStatus !== 'idle') {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.textSecondary} />
      </View>
    );
  }

  if (feed.isError && !ride) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ThemedText themeColor="danger" style={styles.centerText}>
          {errorMessage(feed.error)}
        </ThemedText>
        <Button title={t('common.retry')} variant="secondary" onPress={() => feed.refetch()} />
      </View>
    );
  }

  if (!ride) {
    // Taken by another driver, cancelled, expired, out of the radius, or the driver went offline.
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <EmptyState
          icon={{ ios: 'car.side', android: 'directions_car', web: 'directions_car' }}
          title={t('order.unavailable')}
          hint={t('order.unavailableHint')}
        />
        <Button title={t('order.backToList')} variant="secondary" onPress={() => router.back()} />
      </View>
    );
  }

  return <OrderDetails ride={ride} driver={feed.data?.position ?? null} refreshing={feed.isRefetching} onRefresh={() => void feed.refetch()} />;
}

type OrderDetailsProps = {
  ride: OpenRideNearby;
  driver: { lat: number; lng: number } | null;
  refreshing: boolean;
  onRefresh: () => void;
};

function OrderDetails({ ride, driver, refreshing, onRefresh }: OrderDetailsProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const language = useLanguage();
  const trip = tripLabel(t, ride, language);
  const offer = myOfferLabel(t, ride, language);

  const luggage =
    ride.luggage_small + ride.luggage_large > 0
      ? t('order.luggageValue', { small: ride.luggage_small, large: ride.luggage_large })
      : t('order.none');

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.textSecondary} />}>
        <View style={styles.header}>
          <ThemedText type="title" style={styles.price}>
            {formatPrice(Number(ride.price_eur), language)}
          </ThemedText>
          <ThemedText themeColor="textSecondary">{t('order.passengerPrice')}</ThemedText>
        </View>

        {offer ? (
          <ThemedView type="backgroundElement" style={[styles.notice, { borderColor: theme.tint }]}>
            <ThemedText type="smallBold">{offer}</ThemedText>
          </ThemedView>
        ) : null}

        <RouteMap
          pickup={{ lat: ride.pickup_lat, lng: ride.pickup_lng }}
          dropoff={{ lat: ride.dropoff_lat, lng: ride.dropoff_lng }}
          driver={driver}
        />

        <Section title={t('order.route')}>
          <View style={styles.route}>
            <ThemedText>{ride.pickup_address}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {t('order.toPickupFull', { km: formatKm(ride.pickup_distance_m, language) })}
            </ThemedText>
            <ThemedText themeColor="textSecondary">↓</ThemedText>
            <ThemedText>{ride.dropoff_address}</ThemedText>
            {trip ? (
              <ThemedText type="small" themeColor="textSecondary">
                {trip}
              </ThemedText>
            ) : null}
          </View>
        </Section>

        <Section title={t('order.passenger')}>
          <View style={styles.passenger}>
            <ThemedText type="smallBold" style={styles.name}>
              {personName(t, ride.passenger_name)}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {passengerRatingLabel(t, ride)}
            </ThemedText>
          </View>
        </Section>

        <Section title={t('order.details')}>
          <Row label={t('order.when')} value={whenLabel(t, ride, language)} />
          <Row label={t('order.passengers')} value={String(ride.passengers_count)} />
          {ride.children_count > 0 ? (
            <Row
              label={t('order.children')}
              value={ride.child_seat_needed ? `${ride.children_count}, ${t('order.childSeatNeeded')}` : String(ride.children_count)}
            />
          ) : null}
          <Row label={t('order.luggage')} value={luggage} />
          {ride.has_pets ? <Row label={t('order.pets')} value={ride.pets_note ?? t('order.petsYes')} /> : null}
          <Row label={t('order.payment')} value={t(`order.payment_${ride.payment_method}`)} />
          {ride.comment ? <Row label={t('order.comment')} value={ride.comment} /> : null}
        </Section>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.three }]}>
        {/* Stage 5: the offer sheet (price, arrival time, message → make_offer). */}
        <Button title={t('order.makeOffer')} disabled />
        <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
          {t('common.comingSoon')}
        </ThemedText>
      </View>
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="small" style={styles.value}>
        {value}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    padding: Spacing.four,
  },
  centerText: {
    textAlign: 'center',
  },
  content: {
    padding: Spacing.three,
    gap: Spacing.four,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  header: {
    gap: Spacing.half,
  },
  price: {
    fontSize: 40,
    lineHeight: 48,
  },
  notice: {
    borderRadius: Radius.medium,
    borderWidth: 2,
    padding: Spacing.three,
  },
  route: {
    gap: Spacing.half,
    paddingVertical: Spacing.two,
  },
  passenger: {
    gap: Spacing.half,
    paddingVertical: Spacing.two,
  },
  name: {
    fontSize: 17,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.three,
    paddingVertical: Spacing.one,
  },
  value: {
    flexShrink: 1,
    textAlign: 'right',
  },
  footer: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    gap: Spacing.two,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
});
