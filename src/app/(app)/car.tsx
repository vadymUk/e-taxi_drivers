import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { carOrders, freeSeats, useCarNow, type CarNow, type CarOrder } from '@/features/car/api';
import { CarMap } from '@/features/car/car-map';
import { useUnreadCounts } from '@/features/chat/api';
import { useMyPosition } from '@/features/driver/api';
import { OnWayPushSettings } from '@/features/driver/on-way-push';
import type { ActiveRideStatus } from '@/features/orders/api';
import { RouteLines } from '@/features/orders/order-card';
import { useTheme } from '@/hooks/use-theme';
import { useLanguage } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { formatPrice } from '@/lib/format';
import { personName } from '@/lib/names';

const openRide = (id: string) => router.push({ pathname: '/ride/[id]', params: { id } });

/** Everyone and everything the driver has now, the seats and all the stops on one map. */
export default function CarScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const car = useCarNow();
  const hasOrders = !!car.data && carOrders(car.data).length > 0;
  const position = useMyPosition(hasOrders).data ?? null;
  // A finger on the map: the page holds still so that the map gets the drag.
  const [mapTouched, setMapTouched] = useState(false);

  let content: React.ReactNode;
  if (car.isPending) {
    content = <ActivityIndicator color={theme.textSecondary} style={styles.loader} />;
  } else if (!car.data) {
    content = (
      <View style={styles.section}>
        <ThemedText themeColor="danger">{errorMessage(car.error)}</ThemedText>
        <Button title={t('common.retry')} variant="secondary" onPress={() => car.refetch()} />
      </View>
    );
  } else if (!hasOrders) {
    content = (
      <EmptyState
        icon={{ ios: 'car.side', android: 'directions_car', web: 'directions_car' }}
        title={t('car.empty')}
        hint={t('car.emptyHint')}
      />
    );
  } else {
    content = (
      <>
        <SeatsCard car={car.data} />
        {Platform.OS === 'android' || Platform.OS === 'ios' ? (
          <View style={styles.section}>
            <CarMap car={car.data} position={position} onSelect={openRide} onTouching={setMapTouched} />
            <ThemedText type="small" themeColor="textSecondary">
              {t('car.mapHint')}
            </ThemedText>
          </View>
        ) : null}
        <Orders title={t('car.onBoard')} orders={car.data.onBoard} />
        <Orders title={t('car.toPickUp')} orders={car.data.toPickUp} />
      </>
    );
  }

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      scrollEnabled={!mapTouched}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.four }]}
      refreshControl={
        <RefreshControl
          refreshing={car.isRefetching}
          onRefresh={() => void car.refetch()}
          enabled={!mapTouched}
          tintColor={theme.textSecondary}
        />
      }>
      {content}
      <OnWayPushSettings />
    </ScrollView>
  );
}

function SeatsCard({ car }: { car: CarNow }) {
  const { t } = useTranslation();
  const free = freeSeats(car);
  const over = car.taken - car.seats;

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <ThemedText type="subtitle">{t('car.seatsTaken', { taken: car.taken, seats: car.seats })}</ThemedText>
      <ThemedText themeColor={over > 0 ? 'danger' : 'textSecondary'}>
        {over > 0 ? t('car.seatsOver', { over }) : free > 0 ? t('car.seatsFree', { count: free }) : t('car.seatsNone')}
      </ThemedText>
    </ThemedView>
  );
}

function Orders({ title, orders }: { title: string; orders: CarOrder[] }) {
  const unread = useUnreadCounts().data ?? {};
  if (orders.length === 0) return null;

  return (
    <View style={styles.section}>
      <ThemedText type="smallBold" themeColor="textSecondary" accessibilityRole="header">
        {title}
      </ThemedText>
      {orders.map((order) => (
        <CarOrderCard key={order.id} order={order} unreadMessages={unread[order.accepted_offer_id ?? ''] ?? 0} />
      ))}
    </View>
  );
}

function CarOrderCard({ order, unreadMessages }: { order: CarOrder; unreadMessages: number }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const language = useLanguage();
  const what = order.kind === 'parcel' ? order.parcel?.description : t('order.passengersCount', { count: order.passengers_count });

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => openRide(order.id)}
      style={({ pressed }) => [
        styles.card,
        styles.orderCard,
        { backgroundColor: theme.backgroundElement, borderColor: unreadMessages > 0 ? theme.tint : 'transparent' },
        pressed && styles.pressed,
      ]}>
      <View style={styles.cardHeader}>
        <ThemedText type="smallBold" style={styles.flex}>
          {t(`rideStatus.${order.status as ActiveRideStatus}`, { context: order.kind })}
        </ThemedText>
        <ThemedText type="smallBold">{formatPrice(Number(order.final_price_eur ?? order.price_eur), language)}</ThemedText>
      </View>
      <ThemedText>{[personName(t, order.passenger?.full_name), what].filter(Boolean).join(' · ')}</ThemedText>
      <RouteLines from={order.pickup_address} to={order.dropoff_address} />
      {unreadMessages > 0 ? (
        <View style={[styles.badge, { backgroundColor: theme.tint }]}>
          <ThemedText type="smallBold" style={{ color: theme.onTint }}>
            {t('rides.newMessages', { count: unreadMessages })}
          </ThemedText>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.three,
    gap: Spacing.four,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  loader: {
    paddingVertical: Spacing.six,
  },
  section: {
    gap: Spacing.two,
  },
  card: {
    borderRadius: Radius.large,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  orderCard: {
    borderWidth: 2,
  },
  pressed: {
    opacity: 0.75,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  flex: {
    flex: 1,
  },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    marginTop: Spacing.one,
  },
});
