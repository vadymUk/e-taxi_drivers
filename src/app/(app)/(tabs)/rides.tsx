import { router } from 'expo-router';
import { useState } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Segmented } from '@/components/ui/segmented';
import { TabScreen } from '@/components/ui/tab-screen';
import { Radius, Spacing } from '@/constants/theme';
import { CarBanner } from '@/features/car/car-banner';
import { useUnreadCounts } from '@/features/chat/api';
import { takenKinds, useDriverSettings } from '@/features/driver/api';
import type { ActiveRideStatus } from '@/features/orders/api';
import { RouteLines } from '@/features/orders/order-card';
import { needsRating } from '@/features/ratings/api';
import { useMyRides, type MyRide } from '@/features/rides/api';
import { useTheme } from '@/hooks/use-theme';
import { useLanguage } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { formatDateTime, formatPrice } from '@/lib/format';
import { personName } from '@/lib/names';
import type { OrderKind } from '@/types/database';

export default function RidesScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  // Until the driver picks: parcels first for a driver who takes only parcels.
  const [chosenKind, setChosenKind] = useState<OrderKind | null>(null);
  const taken = takenKinds(useDriverSettings().data);
  const kind = chosenKind ?? taken[0] ?? 'ride';
  const rides = useMyRides(kind);
  const unread = useUnreadCounts().data ?? {};

  const sections = rides.data
    ? ([
        ['assigned', rides.data.assigned],
        ['offers', rides.data.offers],
        ['history', rides.data.history],
      ] as const)
    : [];
  const empty = sections.every(([, list]) => list.length === 0);

  return (
    <TabScreen
      title={t('rides.title')}
      refreshControl={
        <RefreshControl refreshing={rides.isRefetching} onRefresh={() => void rides.refetch()} tintColor={theme.textSecondary} />
      }>
      <CarBanner />
      <Segmented
        options={[
          { value: 'ride', label: t('rides.kindRide') },
          { value: 'parcel', label: t('rides.kindParcel') },
        ]}
        value={kind}
        onChange={setChosenKind}
        accessibilityLabel={t('rides.kind')}
      />
      {rides.isPending ? (
        <ActivityIndicator color={theme.textSecondary} style={styles.loader} />
      ) : rides.isError ? (
        <View style={styles.error}>
          <ThemedText themeColor="danger">{errorMessage(rides.error)}</ThemedText>
          <Button title={t('common.retry')} variant="secondary" onPress={() => rides.refetch()} />
        </View>
      ) : empty ? (
        <EmptyState
          icon={{ ios: 'list.bullet.rectangle', android: 'receipt_long', web: 'receipt_long' }}
          title={t('rides.empty', { context: kind })}
          hint={t('rides.emptyHint', { context: kind })}
        />
      ) : (
        sections.map(([key, list]) =>
          list.length > 0 ? (
            <View key={key} style={styles.section}>
              <ThemedText type="smallBold" themeColor="textSecondary" accessibilityRole="header">
                {t(`rides.${key}`)}
              </ThemedText>
              {list.map((ride) => (
                <RideCard key={ride.id} ride={ride} unreadMessages={unread[ride.offers[0]?.id ?? ''] ?? 0} />
              ))}
            </View>
          ) : null,
        )
      )}
    </TabScreen>
  );
}

/** One short line about where the ride stands for the driver. */
function stateLabel(t: TFunction, ride: MyRide): string {
  const { phase, kind: context } = ride;
  if (phase === 'accepted') return t(`rideStatus.${ride.status as ActiveRideStatus}`, { context });
  if (phase === 'completed') return t('rides.state_completed');
  if (phase === 'waitingForPassenger') return t('rides.waiting', { context });
  if (phase === 'passengerCountered') return t('rides.yourTurn');
  if (phase === 'rejected') return t('rides.state_rejected', { context });
  if (phase === 'open') {
    return ride.offers[0]?.status === 'withdrawn' ? t('rides.state_withdrawn') : t('rides.state_offerExpired');
  }
  return t(`rides.state_${phase.closed}`, { context });
}

function RideCard({ ride, unreadMessages }: { ride: MyRide; unreadMessages: number }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const language = useLanguage();
  const offer = ride.offers[0];
  const active = ride.phase === 'accepted' || ride.phase === 'waitingForPassenger' || ride.phase === 'passengerCountered';
  // Agreed price once chosen, otherwise the last price on the table.
  const price = Number(ride.final_price_eur ?? offer?.price_eur ?? ride.price_eur);

  const badge =
    unreadMessages > 0
      ? t('rides.newMessages', { count: unreadMessages })
      : ride.phase === 'passengerCountered'
        ? t('rides.passengerOffers', { context: ride.kind, price: formatPrice(price, language) })
        : ride.phase === 'completed' && needsRating(ride)
          ? t('rides.ratePassenger', { context: ride.kind })
          : null;

  return (
    <Pressable
      accessibilityRole="button"
      // Once chosen, the ride screen; before that, the request and the offer.
      onPress={() =>
        router.push({ pathname: offer?.status === 'accepted' ? '/ride/[id]' : '/order/[id]', params: { id: ride.id } })
      }
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: theme.backgroundElement, borderColor: badge ? theme.tint : 'transparent' },
        pressed && styles.pressed,
      ]}>
      <View style={styles.cardHeader}>
        <ThemedText type="smallBold" style={[styles.state, { color: active ? theme.text : theme.textSecondary }]}>
          {stateLabel(t, ride)}
        </ThemedText>
        <ThemedText type="smallBold">{formatPrice(price, language)}</ThemedText>
      </View>
      {ride.parcel ? <ThemedText numberOfLines={1}>{ride.parcel.description}</ThemedText> : null}
      <RouteLines from={ride.pickup_address} to={ride.dropoff_address} />
      <ThemedText type="small" themeColor="textSecondary">
        {[
          ride.scheduled_at ? formatDateTime(new Date(ride.scheduled_at), language) : t('rides.asap'),
          ride.passenger ? personName(t, ride.passenger.full_name) : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </ThemedText>
      {badge ? (
        <View style={[styles.badge, { backgroundColor: theme.tint }]}>
          <ThemedText type="smallBold" style={{ color: theme.onTint }}>
            {badge}
          </ThemedText>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  loader: {
    paddingVertical: Spacing.six,
  },
  error: {
    gap: Spacing.three,
    paddingVertical: Spacing.four,
  },
  section: {
    gap: Spacing.two,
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
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  state: {
    flexShrink: 1,
  },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    marginTop: Spacing.one,
  },
});
