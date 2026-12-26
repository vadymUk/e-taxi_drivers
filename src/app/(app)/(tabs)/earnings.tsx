import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { TabScreen } from '@/components/ui/tab-screen';
import { Radius, Spacing } from '@/constants/theme';
import {
  EARNING_PERIODS,
  ridePrice,
  useCompletedRides,
  useEarningTotals,
  type CompletedRide,
} from '@/features/earnings/api';
import { RouteLines } from '@/features/orders/order-card';
import { needsRating } from '@/features/ratings/api';
import { Stars } from '@/features/ratings/stars';
import { useTheme } from '@/hooks/use-theme';
import { useLanguage } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { formatDateTime, formatPrice } from '@/lib/format';
import { personName } from '@/lib/names';

export default function EarningsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const totals = useEarningTotals();
  const rides = useCompletedRides();

  return (
    <TabScreen
      title={t('earnings.title')}
      refreshControl={
        <RefreshControl
          refreshing={totals.isRefetching || rides.isRefetching}
          onRefresh={() => {
            void totals.refetch();
            void rides.refetch();
          }}
          tintColor={theme.textSecondary}
        />
      }>
      <Totals totals={totals} />
      <RideList rides={rides} />
    </TabScreen>
  );
}

/** Today, this week, this month: the sum and the number of rides. */
function Totals({ totals }: { totals: ReturnType<typeof useEarningTotals> }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const language = useLanguage();

  if (totals.isPending) return <ActivityIndicator color={theme.textSecondary} style={styles.loader} />;
  if (totals.isError) {
    return (
      <View style={styles.error}>
        <ThemedText themeColor="danger">{errorMessage(totals.error)}</ThemedText>
        <Button title={t('common.retry')} variant="secondary" onPress={() => totals.refetch()} />
      </View>
    );
  }

  return (
    <View style={styles.block}>
      <View style={styles.tiles}>
        {EARNING_PERIODS.map((period) => {
          const { total, count } = totals.data[period];
          const sum = formatPrice(total, language);
          const rideCount = t('earnings.rides', { count });
          return (
            <ThemedView
              key={period}
              type="backgroundElement"
              style={styles.tile}
              accessible
              accessibilityLabel={`${t(`earnings.${period}`)}: ${sum}, ${rideCount}`}>
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                {t(`earnings.${period}`)}
              </ThemedText>
              <ThemedText type="subtitle" numberOfLines={1} adjustsFontSizeToFit style={styles.sum}>
                {sum}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                {rideCount}
              </ThemedText>
            </ThemedView>
          );
        })}
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {t('earnings.hint')}
      </ThemedText>
    </View>
  );
}

function RideList({ rides }: { rides: ReturnType<typeof useCompletedRides> }) {
  const { t } = useTranslation();
  const theme = useTheme();

  if (rides.isPending) return <ActivityIndicator color={theme.textSecondary} style={styles.loader} />;
  if (rides.isError) {
    return (
      <View style={styles.error}>
        <ThemedText themeColor="danger">{errorMessage(rides.error)}</ThemedText>
        <Button title={t('common.retry')} variant="secondary" onPress={() => rides.refetch()} />
      </View>
    );
  }

  const items = rides.data.pages.flat();
  if (items.length === 0) {
    return (
      <EmptyState
        icon={{ ios: 'eurosign.circle', android: 'payments', web: 'payments' }}
        title={t('earnings.empty')}
        hint={t('earnings.emptyHint')}
      />
    );
  }

  return (
    <View style={styles.block}>
      <ThemedText type="smallBold" themeColor="textSecondary" accessibilityRole="header">
        {t('earnings.completed')}
      </ThemedText>
      {items.map((ride) => (
        <RideRow key={ride.id} ride={ride} />
      ))}
      {rides.hasNextPage ? (
        <Button
          title={t('ratings.more')}
          variant="secondary"
          loading={rides.isFetchingNextPage}
          onPress={() => void rides.fetchNextPage()}
        />
      ) : null}
    </View>
  );
}

/** A completed ride: when, the price, the route, the passenger and the driver's rating of them. */
function RideRow({ ride }: { ride: CompletedRide }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const language = useLanguage();
  const myStars = ride.my_rating[0]?.stars;
  const rateNow = needsRating(ride);

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/ride/[id]', params: { id: ride.id } })}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: theme.backgroundElement, borderColor: rateNow ? theme.tint : 'transparent' },
        pressed && styles.pressed,
      ]}>
      <View style={styles.cardHeader}>
        <ThemedText type="smallBold" themeColor="textSecondary" style={styles.shrink}>
          {ride.completed_at ? formatDateTime(new Date(ride.completed_at), language) : ''}
        </ThemedText>
        <ThemedText type="smallBold">{formatPrice(ridePrice(ride), language)}</ThemedText>
      </View>
      <RouteLines from={ride.pickup_address} to={ride.dropoff_address} />
      <View style={styles.cardFooter}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.shrink}>
          {[ride.kind === 'parcel' ? t('earnings.parcel') : null, ride.passenger ? personName(t, ride.passenger.full_name) : null, t(`order.payment_${ride.payment_method}`)]
            .filter(Boolean)
            .join(' · ')}
        </ThemedText>
        {myStars ? (
          <View style={styles.myRating} accessible accessibilityLabel={t('earnings.yourRating', { stars: myStars })}>
            <Stars value={myStars} size={14} />
          </View>
        ) : null}
      </View>
      {rateNow ? (
        <View style={[styles.badge, { backgroundColor: theme.tint }]}>
          <ThemedText type="smallBold" style={{ color: theme.onTint }}>
            {t('rides.ratePassenger', { context: ride.kind })}
          </ThemedText>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  loader: {
    paddingVertical: Spacing.four,
  },
  error: {
    gap: Spacing.three,
    paddingVertical: Spacing.two,
  },
  block: {
    gap: Spacing.two,
  },
  tiles: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  tile: {
    flex: 1,
    borderRadius: Radius.large,
    padding: Spacing.three,
    gap: Spacing.half,
  },
  sum: {
    fontVariant: ['tabular-nums'],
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
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.two,
  },
  shrink: {
    flexShrink: 1,
  },
  myRating: {
    flexShrink: 0,
  },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    marginTop: Spacing.one,
  },
});
