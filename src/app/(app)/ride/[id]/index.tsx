import { useQueryClient } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Section } from '@/components/ui/section';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useCallContact, useUnreadCounts } from '@/features/chat/api';
import { trackingKey, useMyPosition, useTrackingState } from '@/features/driver/api';
import { startDriverTracking } from '@/features/driver/location-task';
import { RouteMap } from '@/features/map/route-map';
import { isActiveRideStatus, useOrder, type MyOffer, type Order } from '@/features/orders/api';
import { passengerRatingLabel, tripLabel, whenLabel } from '@/features/orders/order-card';
import { OrderDetailsSection } from '@/features/orders/order-details';
import { DeliveryResult, parcelLabels } from '@/features/parcels/parcel-info';
import { RecipientSection } from '@/features/parcels/recipient-section';
import {
  DRIVER_CANCELLABLE_STATUSES,
  isTrackedRideStatus,
  NEXT_STATUS,
  useAdvanceRideStatus,
} from '@/features/rides/api';
import { canRate, RATE_WINDOW_DAYS, useMyRating } from '@/features/ratings/api';
import { Stars, StarsInput } from '@/features/ratings/stars';
import { RideProgress } from '@/features/rides/ride-progress';
import { useTheme } from '@/hooks/use-theme';
import { useLanguage } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { formatKm, formatPrice } from '@/lib/format';
import { straightDistanceM } from '@/lib/geo';
import { NAVIGATION_APPS, openNavigation, openRouteInGoogleMaps } from '@/lib/maps';
import { personName } from '@/lib/names';
import type { OrderKind, RideStatus } from '@/types/database';

export default function RideScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const theme = useTheme();
  const order = useOrder(id);

  if (order.isPending) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.textSecondary} />
      </View>
    );
  }

  if (order.isError) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ThemedText themeColor="danger" style={styles.centerText}>
          {errorMessage(order.error)}
        </ThemedText>
        <Button title={t('common.retry')} variant="secondary" onPress={() => order.refetch()} />
      </View>
    );
  }

  if (!order.data) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <EmptyState
          icon={{ ios: 'car.side', android: 'directions_car', web: 'directions_car' }}
          title={t('ride.unavailable')}
          hint={t('ride.unavailableHint')}
        />
        <Button title={t('common.back')} variant="secondary" onPress={() => router.back()} />
      </View>
    );
  }

  return <RideDetails order={order.data} refreshing={order.isRefetching} onRefresh={() => void order.refetch()} />;
}

type RideDetailsProps = {
  order: Order;
  refreshing: boolean;
  onRefresh: () => void;
};

function RideDetails({ order, refreshing, onRefresh }: RideDetailsProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const language = useLanguage();
  const advance = useAdvanceRideStatus(order.id);
  const call = useCallContact(order.id);
  const [actionError, setActionError] = useState<string | null>(null);

  const offer = order.offers[0] as MyOffer | undefined;
  // Still this driver's ride: the passenger chose the driver and nobody stepped back.
  const mine = offer?.status === 'accepted';
  const status = order.status;
  const context = order.kind;
  const active = mine && isActiveRideStatus(status);
  const tracked = active && isTrackedRideStatus(status);
  const unread = useUnreadCounts().data?.[offer?.id ?? ''] ?? 0;
  const position = useMyPosition(active).data ?? null;

  const pickup = { lat: order.pickup_lat, lng: order.pickup_lng };
  const dropoff = { lat: order.dropoff_lat, lng: order.dropoff_lng };
  // Once the passenger is met, the next stop is the destination.
  const toDestination = status === 'driver_arrived' || status === 'in_progress';
  const target = toDestination ? dropoff : pickup;
  const focus = position ? [position, target] : undefined;
  const price = formatPrice(Number(order.final_price_eur ?? offer?.price_eur ?? order.price_eur), language);
  const payment = t(`order.payment_${order.payment_method}`);
  const trip = tripLabel(t, order, language);
  const canStepBack = mine && (DRIVER_CANCELLABLE_STATUSES as readonly RideStatus[]).includes(status);
  // A deleted account has no name left and can't be reported any more.
  const reportable = !!offer && !!order.passenger?.full_name;
  const navTitle = toDestination ? t('ride.navToDropoff', { context }) : t('ride.navToPickup', { context });

  const navigate = () =>
    Alert.alert(navTitle, t('ride.navChoose'), [
      ...NAVIGATION_APPS.map((app) => ({
        text: t(`ride.nav_${app}`),
        onPress: () => void openNavigation(app, target).catch((e: unknown) => Alert.alert(errorMessage(e))),
      })),
      { text: t('common.cancel'), style: 'cancel' as const },
    ]);

  function next() {
    if (!active) return;
    const to = NEXT_STATUS[status];
    setActionError(null);
    if (order.kind === 'parcel' && to === 'completed') {
      router.push({ pathname: '/ride/[id]/deliver', params: { id: order.id } });
      return;
    }
    const run = () => advance.mutate(to, { onError: (e) => setActionError(errorMessage(e)) });
    if (to !== 'completed') {
      run();
      return;
    }
    Alert.alert(t('ride.finishTitle'), t('ride.finishMessage', { price, payment }), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('ride.finish'), onPress: run },
    ]);
  }

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <Stack.Screen options={{ title: t('ride.title', { context }) }} />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.textSecondary} />}>
        <StatusBlock order={order} offer={offer} />
        {mine && status === 'completed' ? <RateBlock order={order} /> : null}
        {mine && order.delivery ? <DeliveryResult delivery={order.delivery} /> : null}
        {tracked ? <TrackingWarning kind={order.kind} /> : null}
        {status === 'driver_arrived' && mine ? <ArrivedCheck order={order} /> : null}

        {active ? (
          // The map itself takes no touches; a tap opens the navigation to the next stop.
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={navTitle}
            onPress={navigate}
            style={({ pressed }) => pressed && styles.pressed}>
            <RouteMap pickup={pickup} dropoff={dropoff} driver={position} focus={focus} />
          </Pressable>
        ) : null}

        <View style={styles.priceRow}>
          <ThemedText type="subtitle">{price}</ThemedText>
          <ThemedText themeColor="textSecondary">{t('ride.priceHint', { context, payment })}</ThemedText>
        </View>

        {active && order.kind === 'parcel' ? <RecipientSection rideId={order.id} /> : null}

        {order.passenger ? (
          <Section title={t('order.passenger', { context })}>
            <View style={styles.passenger}>
              <ThemedText type="smallBold" style={styles.name}>
                {personName(t, order.passenger.full_name)}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {passengerRatingLabel(t, order.passenger, order.kind)}
              </ThemedText>
            </View>
            {mine ? (
              <View style={styles.actions}>
                <Button
                  title={unread > 0 ? t('order.chatUnread', { count: unread }) : t('order.chat')}
                  variant={unread > 0 ? 'primary' : 'outline'}
                  style={styles.action}
                  onPress={() => router.push({ pathname: '/ride/[id]/chat', params: { id: order.id } })}
                />
                {active ? (
                  <Button
                    title={t('ride.call')}
                    variant="outline"
                    loading={call.isPending}
                    style={styles.action}
                    onPress={() => call.mutate(undefined, { onError: (e) => Alert.alert(errorMessage(e)) })}
                  />
                ) : null}
              </View>
            ) : null}
            <Button
              title={t('order.passengerProfile', { context })}
              variant="outline"
              size="compact"
              style={[styles.link, !reportable && styles.linkLast]}
              onPress={() => router.push({ pathname: '/user/[id]', params: { id: order.passenger!.id } })}
            />
            {reportable ? (
              <Button
                title={t('report.actionPassenger', { context })}
                variant="outline"
                size="compact"
                style={[styles.link, styles.linkLast]}
                onPress={() =>
                  router.push({
                    pathname: '/report',
                    params: { userId: order.passenger!.id, rideId: order.id, kind: order.kind },
                  })
                }
              />
            ) : null}
          </Section>
        ) : null}

        <Section title={t('order.route')}>
          <View style={styles.route}>
            <ThemedText type="small" themeColor="textSecondary">
              {t('order.from')}
            </ThemedText>
            <ThemedText selectable>{order.pickup_address}</ThemedText>
            {position && active && !toDestination ? (
              <ThemedText type="small" themeColor="textSecondary">
                {t('order.toPickupFull', { context, km: formatKm(straightDistanceM(position, pickup), language) })}
              </ThemedText>
            ) : null}
            <ThemedText type="small" themeColor="textSecondary" style={styles.toLabel}>
              {t('order.to')}
            </ThemedText>
            <ThemedText selectable>{order.dropoff_address}</ThemedText>
            {trip ? (
              <ThemedText type="small" themeColor="textSecondary">
                {trip}
              </ThemedText>
            ) : null}
            <ThemedText type="small" themeColor="textSecondary" style={styles.toLabel}>
              {t('order.copyHint')}
            </ThemedText>
          </View>
          <Button
            title={t('order.openRoute')}
            variant="outline"
            size="compact"
            style={[styles.link, styles.linkLast]}
            onPress={() =>
              void openRouteInGoogleMaps(pickup, dropoff).catch((e: unknown) => Alert.alert(errorMessage(e)))
            }
          />
        </Section>

        <OrderDetailsSection order={order} />
      </ScrollView>

      {active || actionError ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.three }]}>
          {actionError ? (
            <ThemedText type="small" themeColor="danger">
              {actionError}
            </ThemedText>
          ) : null}
          {active ? (
            <>
              <Button title={t(`ride.next_${status}`, { context })} loading={advance.isPending} onPress={next} />
              <Button
                title={navTitle}
                variant="secondary"
                onPress={navigate}
              />
              {canStepBack ? (
                <Button
                  title={t('ride.stepBack', { context })}
                  variant="plain"
                  disabled={advance.isPending}
                  onPress={() => router.push({ pathname: '/ride/[id]/cancel', params: { id: order.id } })}
                />
              ) : null}
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** Where the ride stands: the title, the progress bar and what to do next. */
function StatusBlock({ order, offer }: { order: Order; offer: MyOffer | undefined }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const status = order.status;
  const context = order.kind;
  const mine = offer?.status === 'accepted';
  // The newest step back on this driver's offer, by either side.
  const steppedBack = offer
    ? order.cancellations
        .filter((c) => c.offer_id === offer.id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))[0]
    : undefined;

  let title: string;
  let hint: string | null = null;

  if (!mine) {
    if (offer?.status === 'withdrawn') {
      title = t('ride.youSteppedBack', { context });
      hint = steppedBack ? t('ride.yourReason', { reason: steppedBack.reason }) : null;
    } else {
      title = t('ride.passengerDropped', { context });
      hint = steppedBack ? t('ride.passengerReason', { context, reason: steppedBack.reason }) : null;
    }
  } else if (status === 'completed') {
    title = t('ride.completedTitle', { context });
    hint = t('ride.completedHint', { context });
  } else if (status === 'cancelled') {
    title = t('offer.closed_cancelled', { context });
    hint = order.cancel_reason ? t('ride.passengerReason', { context, reason: order.cancel_reason }) : null;
  } else if (isActiveRideStatus(status)) {
    title = t(`rideStatus.${status}`, { context });
    if (status === 'assigned') {
      hint = order.scheduled_at
        ? t('ride.assignedScheduledHint', { context, when: whenLabel(t, order, language) })
        : t('ride.assignedHint', { context });
    } else if (status === 'driver_en_route') hint = t('ride.enRouteHint', { context });
    else if (status === 'in_progress') hint = t('ride.inProgressHint', { context });
  } else {
    title = t(`rideStatus.${status}`, { context });
  }

  return (
    <View style={styles.status} accessibilityLiveRegion="polite">
      <ThemedText type="subtitle" accessibilityRole="header">
        {title}
      </ThemedText>
      {mine ? <RideProgress status={status} kind={order.kind} /> : null}
      {hint ? <ThemedText themeColor="textSecondary">{hint}</ThemedText> : null}
    </View>
  );
}

/** After a completed ride: the driver's own rating of the passenger, or stars to rate while the window is open. */
function RateBlock({ order }: { order: Order }) {
  const { t } = useTranslation();
  const myRating = useMyRating(order.id);

  if (myRating.isPending || myRating.isError) return null;

  if (myRating.data) {
    return (
      <Section title={t('ride.yourRating', { context: order.kind })}>
        <View style={styles.rating}>
          <Stars value={myRating.data.stars} size={20} />
          {myRating.data.comment ? <ThemedText>{myRating.data.comment}</ThemedText> : null}
        </View>
      </Section>
    );
  }

  if (!canRate(order)) return null;

  return (
    <Section title={t('ride.rateTitle', { context: order.kind })}>
      <View style={[styles.rating, styles.rateNow]}>
        <StarsInput
          value={0}
          onChange={(stars) =>
            router.push({ pathname: '/ride/[id]/rate', params: { id: order.id, stars: String(stars) } })
          }
        />
        <ThemedText type="small" themeColor="textSecondary">
          {t('ride.rateHint', { count: RATE_WINDOW_DAYS })}
        </ThemedText>
      </View>
    </Section>
  );
}

/** At the pickup: count the people and the bags, or look at the parcel, before starting. */
function ArrivedCheck({ order }: { order: Order }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const language = useLanguage();

  if (order.kind === 'parcel') {
    if (!order.parcel) return null;
    return (
      <ThemedView type="backgroundElement" style={[styles.card, { borderColor: theme.tint }]}>
        <ThemedText type="smallBold">{t('parcel.arrivedCheck')}</ThemedText>
        <ThemedText>{[order.parcel.description, ...parcelLabels(t, order.parcel, language)].join(' · ')}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t('parcel.arrivedHint')}
        </ThemedText>
      </ThemedView>
    );
  }

  const lines = [
    t('order.passengersCount', { count: order.passengers_count }),
    order.children_count > 0
      ? t(order.child_seat_needed ? 'order.childrenSeat' : 'order.childrenCount', { count: order.children_count })
      : null,
    order.luggage_small + order.luggage_large > 0
      ? `${t('order.luggage')}: ${t('order.luggageValue', { small: order.luggage_small, large: order.luggage_large })}`
      : t('ride.noLuggage'),
    order.has_pets ? `${t('order.pets')}: ${order.pets_note ?? t('order.petsYes')}` : null,
  ].filter(Boolean);

  return (
    <ThemedView type="backgroundElement" style={[styles.card, { borderColor: theme.tint }]}>
      <ThemedText type="smallBold">{t('ride.arrivedCheck')}</ThemedText>
      <ThemedText>{lines.join(' · ')}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {t('ride.arrivedHint')}
      </ThemedText>
    </ThemedView>
  );
}

/** The passenger follows the driver on the map: say so when the position is not being sent. */
function TrackingWarning({ kind }: { kind: OrderKind }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const tracking = useTrackingState();
  const [busy, setBusy] = useState(false);

  if (!tracking.data || tracking.data.started) return null;
  const { servicesEnabled, foreground } = tracking.data;
  const canAsk = servicesEnabled && !foreground.granted && foreground.canAskAgain;

  async function fix() {
    if (!canAsk) {
      void Linking.openSettings();
      return;
    }
    setBusy(true);
    try {
      await startDriverTracking({ prompt: true, mode: 'ride' });
    } finally {
      setBusy(false);
      void queryClient.invalidateQueries({ queryKey: trackingKey });
    }
  }

  return (
    <ThemedView type="backgroundElement" style={[styles.card, { borderColor: theme.danger }]}>
      <ThemedText type="small" themeColor="danger">
        {servicesEnabled ? t('ride.notSharing', { context: kind }) : t('errors.location_off')}
      </ThemedText>
      <Button
        title={canAsk ? t('orders.allowLocation') : t('orders.openSettings')}
        size="compact"
        variant="outline"
        loading={busy}
        style={styles.link}
        onPress={() => void fix()}
      />
    </ThemedView>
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
  status: {
    gap: Spacing.two,
  },
  card: {
    borderRadius: Radius.large,
    borderWidth: 2,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  pressed: {
    opacity: 0.8,
  },
  rating: {
    gap: Spacing.two,
    paddingVertical: Spacing.three,
  },
  rateNow: {
    alignItems: 'center',
  },
  priceRow: {
    gap: Spacing.half,
  },
  passenger: {
    gap: Spacing.half,
    paddingVertical: Spacing.two,
  },
  name: {
    fontSize: 17,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.two,
    paddingBottom: Spacing.two,
  },
  action: {
    flex: 1,
  },
  link: {
    alignSelf: 'flex-start',
    marginTop: Spacing.one,
  },
  linkLast: {
    marginBottom: Spacing.three,
  },
  route: {
    gap: Spacing.half,
    paddingVertical: Spacing.two,
  },
  toLabel: {
    marginTop: Spacing.two,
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
