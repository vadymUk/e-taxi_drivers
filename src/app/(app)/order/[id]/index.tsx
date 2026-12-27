import { router, useLocalSearchParams } from 'expo-router';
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
import { useAuth } from '@/features/auth/auth-provider';
import { seatsShortage, useCarNow } from '@/features/car/api';
import { useUnreadCounts } from '@/features/chat/api';
import { RouteMap } from '@/features/map/route-map';
import {
  DEFAULT_ETA_MIN,
  formatEta,
  useCounterOffer,
  useMakeOffer,
  useOfferEvents,
  useWithdrawOffer,
} from '@/features/offers/api';
import {
  orderPhase,
  useOpenOrders,
  useOrder,
  type ActiveRideStatus,
  type MyOffer,
  type Order,
  type OrderPhase,
} from '@/features/orders/api';
import { OnWayBadge, passengerRatingLabel, tripLabel, whenLabel } from '@/features/orders/order-card';
import { OrderDetailsSection } from '@/features/orders/order-details';
import { useTheme } from '@/hooks/use-theme';
import { useLanguage } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { formatKm, formatPrice, formatTime } from '@/lib/format';
import { straightDistanceM } from '@/lib/geo';
import { openRouteInGoogleMaps } from '@/lib/maps';
import { personName } from '@/lib/names';
import type { OrderKind } from '@/types/database';

export default function OrderScreen() {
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
    // RLS hides it: no longer open, and this driver never offered.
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

  return (
    <OrderDetails order={order.data} refreshing={order.isRefetching} onRefresh={() => void order.refetch()} />
  );
}

type OrderDetailsProps = {
  order: Order;
  refreshing: boolean;
  onRefresh: () => void;
};

function OrderDetails({ order, refreshing, onRefresh }: OrderDetailsProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const language = useLanguage();
  const { session } = useAuth();
  // The driver's last shared position: the same one the list is searched from.
  const feed = useOpenOrders(order.kind).data;
  const position = feed?.position ?? null;
  const onTheWay = feed?.orders.find((nearby) => nearby.id === order.id)?.on_the_way ?? false;
  const car = useCarNow().data;
  const counter = useCounterOffer(order.id);
  const withdraw = useWithdrawOffer(order.id);
  const makeOffer = useMakeOffer(order.id);
  const unread = useUnreadCounts().data ?? {};
  const [actionError, setActionError] = useState<string | null>(null);

  const context = order.kind;
  const phase = orderPhase(order, session?.user.id);
  const offer = order.offers[0] as MyOffer | undefined;
  const agreed = phase === 'accepted' || phase === 'completed';
  // Chosen by the passenger: the ride screen has the status buttons, chat and call.
  const chosen = offer?.status === 'accepted';
  const unreadMessages = chosen ? (unread[offer.id] ?? 0) : 0;
  const pickup = { lat: order.pickup_lat, lng: order.pickup_lng };
  const dropoff = { lat: order.dropoff_lat, lng: order.dropoff_lng };
  const openRoute = () =>
    void openRouteInGoogleMaps(pickup, dropoff).catch((e: unknown) => Alert.alert(errorMessage(e)));
  const trip = tripLabel(t, order, language);
  const busy = counter.isPending || withdraw.isPending || makeOffer.isPending;
  const negotiating = phase === 'open' || phase === 'waitingForPassenger' || phase === 'passengerCountered';
  const live = negotiating || phase === 'accepted';
  // Too few seats: the server would refuse any offer, so say it before the driver makes one.
  const seats = negotiating ? seatsShortage(car, order) : null;
  const cannotOffer = busy || seats !== null;
  const passengerPrice = Number(order.price_eur);

  const openOfferSheet = (mode: 'offer' | 'counter') =>
    router.push({ pathname: '/order/[id]/offer', params: { id: order.id, mode } });

  function confirmAgree(price: number) {
    if (!offer) return;
    setActionError(null);
    const formatted = formatPrice(price, language);
    Alert.alert(t('offer.agreeTitle', { price: formatted }), t('offer.agreeMessage', { context }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('offer.agree', { price: formatted }),
        onPress: () =>
          counter.mutate({ offerId: offer.id, priceEur: price }, { onError: (e) => setActionError(errorMessage(e)) }),
      },
    ]);
  }

  /**
   * An offer at the passenger's own price in one tap, without the offer sheet.
   * A ride for now gets the sheet's default arrival time; a scheduled one none.
   */
  function confirmAgreeToRequest() {
    setActionError(null);
    const formatted = formatPrice(passengerPrice, language);
    const scheduled = order.scheduled_at !== null;
    Alert.alert(
      t('offer.agreeTitle', { price: formatted }),
      scheduled
        ? t('offer.agreeMessage', { context })
        : t('offer.agreeEtaMessage', { context, time: formatEta(DEFAULT_ETA_MIN, t) }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('offer.agree', { price: formatted }),
          onPress: () =>
            makeOffer.mutate(
              { priceEur: passengerPrice, etaMin: scheduled ? null : DEFAULT_ETA_MIN, message: '' },
              { onError: (e) => setActionError(errorMessage(e)) },
            ),
        },
      ],
    );
  }

  function confirmWithdraw() {
    if (!offer) return;
    setActionError(null);
    Alert.alert(t('offer.withdrawTitle'), t('offer.withdrawMessage', { context }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('offer.withdraw'),
        style: 'destructive',
        onPress: () => withdraw.mutate(offer.id, { onError: (e) => setActionError(errorMessage(e)) }),
      },
    ]);
  }

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.textSecondary} />}>
        <View style={styles.header}>
          {onTheWay && negotiating ? <OnWayBadge /> : null}
          <ThemedText type="title" style={styles.price}>
            {formatPrice(Number(agreed ? (order.final_price_eur ?? order.price_eur) : order.price_eur), language)}
          </ThemedText>
          <ThemedText themeColor="textSecondary">{agreed ? t('order.agreedPrice') : t('order.passengerPrice', { context })}</ThemedText>
        </View>

        <PhaseCard phase={phase} offer={offer} order={order} />
        {offer ? <PriceHistory offerId={offer.id} kind={order.kind} /> : null}

        {live ? (
          // The map itself takes no touches; a tap opens the route in Google Maps.
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('order.openRoute')}
            onPress={openRoute}
            style={({ pressed }) => pressed && styles.pressed}>
            <RouteMap pickup={pickup} dropoff={dropoff} driver={position} />
          </Pressable>
        ) : null}

        <Section title={t('order.route')}>
          <View style={styles.route}>
            <ThemedText type="small" themeColor="textSecondary">
              {t('order.from')}
            </ThemedText>
            <ThemedText selectable>{order.pickup_address}</ThemedText>
            {position && live ? (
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
            style={styles.profileLink}
            onPress={openRoute}
          />
        </Section>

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
            <Button
              title={t('order.passengerProfile', { context })}
              variant="outline"
              size="compact"
              style={styles.profileLink}
              onPress={() => router.push({ pathname: '/user/[id]', params: { id: order.passenger!.id } })}
            />
          </Section>
        ) : null}

        <OrderDetailsSection order={order} />
      </ScrollView>

      {negotiating || chosen || actionError ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.three }]}>
          {seats !== null ? (
            <ThemedText type="small" themeColor="danger">
              {t(order.scheduled_at ? 'order.noSeatsScheduledHint' : 'order.noSeatsHint', {
                seats,
                count: order.passengers_count,
              })}
            </ThemedText>
          ) : null}
          {actionError ? (
            <ThemedText type="small" themeColor="danger">
              {actionError}
            </ThemedText>
          ) : null}
          {chosen ? (
            <Button
              title={
                unreadMessages > 0
                  ? t('order.openRideUnread', { context, count: unreadMessages })
                  : t('order.openRide', { context })
              }
              onPress={() => router.replace({ pathname: '/ride/[id]', params: { id: order.id } })}
            />
          ) : null}
          {phase === 'open' ? (
            <>
              <Button
                title={t('offer.agree', { price: formatPrice(passengerPrice, language) })}
                loading={makeOffer.isPending}
                disabled={cannotOffer}
                onPress={confirmAgreeToRequest}
              />
              <Button
                title={offer ? t('offer.offerAgain') : t('order.makeOffer')}
                variant="outline"
                disabled={cannotOffer}
                onPress={() => openOfferSheet('offer')}
              />
            </>
          ) : null}
          {phase === 'passengerCountered' && offer ? (
            <>
              <Button
                title={t('offer.agree', { price: formatPrice(Number(offer.price_eur), language) })}
                loading={counter.isPending}
                disabled={cannotOffer}
                onPress={() => confirmAgree(Number(offer.price_eur))}
              />
              <Button
                title={t('offer.otherPrice')}
                variant="outline"
                disabled={cannotOffer}
                onPress={() => openOfferSheet('counter')}
              />
            </>
          ) : null}
          {phase === 'waitingForPassenger' ? (
            <Button
              title={t('offer.change')}
              variant="secondary"
              disabled={cannotOffer}
              onPress={() => openOfferSheet('offer')}
            />
          ) : null}
          {phase === 'waitingForPassenger' || phase === 'passengerCountered' ? (
            <Button
              title={t('offer.withdraw')}
              variant="danger"
              loading={withdraw.isPending}
              disabled={busy}
              onPress={confirmWithdraw}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** Where the negotiation stands, in one card. Nothing before the first offer. */
function PhaseCard({ phase, offer, order }: { phase: OrderPhase; offer: MyOffer | undefined; order: Order }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const language = useLanguage();
  const context = order.kind;
  const price = offer ? formatPrice(Number(offer.price_eur), language) : '';
  const agreedPrice = formatPrice(Number(order.final_price_eur ?? offer?.price_eur ?? order.price_eur), language);

  let title: string | null = null;
  let hint: string | null = null;
  let highlight = false;

  if (phase === 'open') {
    if (offer?.status === 'withdrawn') title = t('offer.withdrawn');
    else if (offer?.status === 'expired') title = t('offer.expired');
  } else if (phase === 'waitingForPassenger') {
    title = t('offer.yourOffer', { price });
    hint = [offer?.eta_min != null ? t('offer.eta', { time: formatEta(offer.eta_min, t) }) : null, t('offer.waitingForPassenger', { context })]
      .filter(Boolean)
      .join(' · ');
  } else if (phase === 'passengerCountered') {
    title = t('offer.passengerOffers', { context, price });
    hint = t('offer.passengerOffersHint');
    highlight = true;
  } else if (phase === 'rejected') {
    title = t('offer.rejected', { context });
  } else if (phase === 'accepted') {
    title = t('offer.accepted', { context, price: agreedPrice });
    hint = [t(`rideStatus.${order.status as ActiveRideStatus}`, { context }), order.scheduled_at ? whenLabel(t, order, language) : null]
      .filter(Boolean)
      .join(' · ');
    highlight = true;
  } else if (phase === 'completed') {
    title = t('offer.completed', { context, price: agreedPrice });
  } else {
    title = t(`offer.closed_${phase.closed}`, { context });
  }

  if (!title) return null;

  return (
    <ThemedView
      type="backgroundElement"
      style={[styles.phase, { borderColor: highlight ? theme.tint : 'transparent' }]}
      accessibilityLiveRegion="polite">
      <ThemedText type="subtitle">{title}</ThemedText>
      {offer?.message && (phase === 'waitingForPassenger' || phase === 'passengerCountered') ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t('offer.yourMessage', { message: offer.message })}
        </ThemedText>
      ) : null}
      {hint ? <ThemedText themeColor="textSecondary">{hint}</ThemedText> : null}
    </ThemedView>
  );
}

/** Every price either side proposed, once there was more than one. */
function PriceHistory({ offerId, kind }: { offerId: string; kind: OrderKind }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const events = useOfferEvents(offerId);

  if (!events.data || events.data.length < 2) return null;

  return (
    <Section title={t('offer.history')}>
      {events.data.map((event) => (
        <View key={event.id} style={styles.row}>
          <ThemedText type="small" themeColor="textSecondary">
            {`${formatTime(new Date(event.created_at), language)} · ${
              event.proposed_by === 'driver' ? t('offer.historyYou') : t('offer.historyPassenger', { context: kind })
            }`}
          </ThemedText>
          <ThemedText type="smallBold">{formatPrice(Number(event.price_eur), language)}</ThemedText>
        </View>
      ))}
    </Section>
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
  phase: {
    borderRadius: Radius.large,
    borderWidth: 2,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  route: {
    gap: Spacing.half,
    paddingVertical: Spacing.two,
  },
  toLabel: {
    marginTop: Spacing.two,
  },
  pressed: {
    opacity: 0.8,
  },
  passenger: {
    gap: Spacing.half,
    paddingVertical: Spacing.two,
  },
  name: {
    fontSize: 17,
  },
  profileLink: {
    alignSelf: 'flex-start',
    marginBottom: Spacing.three,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.three,
    paddingVertical: Spacing.one,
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
