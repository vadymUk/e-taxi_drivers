import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Linking, Platform, RefreshControl, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Segmented } from '@/components/ui/segmented';
import { SwitchRow } from '@/components/ui/switch-row';
import { TabScreen } from '@/components/ui/tab-screen';
import { Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/features/auth/auth-provider';
import { CarBanner } from '@/features/car/car-banner';
import {
  DEFAULT_RADIUS_KM,
  RADIUS_OPTIONS,
  takenKinds,
  useDriverSettings,
  useRequestAlwaysPermission,
  useSetOnline,
  useSetServices,
  useTrackedRide,
  useTrackingState,
} from '@/features/driver/api';
import { PushPromptCard } from '@/features/notifications/push-prompt-card';
import { openRidesKey, useOpenOrders } from '@/features/orders/api';
import { OrderCard } from '@/features/orders/order-card';
import { OrdersMap } from '@/features/orders/orders-map';
import { useTheme } from '@/hooks/use-theme';
import { useLanguage } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { formatKm } from '@/lib/format';
import type { OrderKind } from '@/types/database';

type ViewMode = 'list' | 'map';
const VIEW_MODE_KEY = 'orders.viewMode';

function savedViewMode(): ViewMode {
  return globalThis.localStorage?.getItem(VIEW_MODE_KEY) === 'map' ? 'map' : 'list';
}

const KIND_KEY = 'orders.kind';

function savedKind(): OrderKind {
  return globalThis.localStorage?.getItem(KIND_KEY) === 'parcel' ? 'parcel' : 'ride';
}

export default function OrdersScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { profile, session } = useAuth();
  const status = profile?.driver_status;
  const settings = useDriverSettings();
  const [viewMode, setViewMode] = useState<ViewMode>(savedViewMode);
  const [chosenKind, setChosenKind] = useState<OrderKind>(savedKind);
  // A driver who takes only one kind sees that one, without the switch.
  const taken = takenKinds(settings.data);
  const kind = taken.length === 1 ? taken[0] : chosenKind;
  const feed = useOpenOrders(kind);
  // A finger on the map: the page holds still so that the map gets the drag.
  const [mapTouched, setMapTouched] = useState(false);

  const changeViewMode = (mode: ViewMode) => {
    setViewMode(mode);
    globalThis.localStorage?.setItem(VIEW_MODE_KEY, mode);
  };

  const changeKind = (next: OrderKind) => {
    setChosenKind(next);
    globalThis.localStorage?.setItem(KIND_KEY, next);
  };

  const onRefresh = () => {
    void settings.refetch();
    void queryClient.invalidateQueries({ queryKey: openRidesKey(session?.user.id) });
  };

  return (
    <TabScreen
      title={t('orders.title')}
      scrollEnabled={!mapTouched}
      refreshControl={
        status === 'approved' ? (
          <RefreshControl
            refreshing={feed.isRefetching}
            onRefresh={onRefresh}
            enabled={!mapTouched}
            tintColor={theme.textSecondary}
          />
        ) : undefined
      }>
      {status === 'suspended' ? (
        <InfoCard title={t('orders.suspendedTitle')} text={t('orders.suspendedText')} />
      ) : status !== 'approved' ? (
        <InfoCard
          title={t('orders.setupTitle')}
          text={t('orders.setupText')}
          action={{ title: t('orders.setupAction'), onPress: () => router.push('/vehicle') }}
        />
      ) : (
        <>
          <CarBanner />
          <OnlineCard />
          {settings.data?.is_online ? <PushPromptCard /> : null}
          <OrdersList
            kind={kind}
            onKindChange={taken.length > 1 ? changeKind : null}
            viewMode={viewMode}
            onViewModeChange={changeViewMode}
            onMapTouching={setMapTouched}
          />
        </>
      )}
    </TabScreen>
  );
}

type OrdersListProps = {
  kind: OrderKind;
  /** Null: the driver takes only this kind, nothing to switch. */
  onKindChange: ((kind: OrderKind) => void) | null;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  onMapTouching: (touching: boolean) => void;
};

/** Rides or parcels nearby, with the switch between them when the driver takes both. */
function OrdersList({ onKindChange, ...props }: OrdersListProps) {
  const { t } = useTranslation();
  const isOnline = useDriverSettings().data?.is_online;

  return (
    <View style={styles.list}>
      {isOnline && onKindChange ? (
        <Segmented
          options={[
            { value: 'ride', label: t('orders.kindRide') },
            { value: 'parcel', label: t('orders.kindParcel') },
          ]}
          value={props.kind}
          onChange={onKindChange}
          accessibilityLabel={t('orders.kind')}
        />
      ) : null}
      <KindOrders {...props} />
    </View>
  );
}

/** The open requests of one kind, as a list or on a map, or why there are none. */
function KindOrders({ kind, viewMode, onViewModeChange, onMapTouching }: Omit<OrdersListProps, 'onKindChange'>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const language = useLanguage();
  const settings = useDriverSettings();
  const feed = useOpenOrders(kind);
  const context = kind;

  if (!settings.data?.is_online) {
    return (
      <EmptyState
        icon={{ ios: 'moon.zzz', android: 'bedtime', web: 'bedtime' }}
        title={t('orders.offlineTitle')}
        hint={t('orders.offlineListHint')}
      />
    );
  }
  if (feed.isPending) {
    return <ActivityIndicator color={theme.textSecondary} style={styles.loader} />;
  }
  if (feed.isError) {
    return (
      <View style={styles.group}>
        <ThemedText themeColor="danger">{errorMessage(feed.error)}</ThemedText>
        <Button title={t('common.retry')} variant="secondary" onPress={() => feed.refetch()} />
      </View>
    );
  }
  if (!feed.data.position) {
    // Online, but the first position has not reached the server yet (or
    // cannot: no permission, location off; the card above says what to do).
    return (
      <EmptyState
        icon={{ ios: 'location.slash', android: 'location_searching', web: 'location_searching' }}
        title={t('orders.noPositionTitle')}
        hint={t('orders.noPositionHint')}
      />
    );
  }
  const { position, radiusKm, orders } = feed.data;
  const km = formatKm(radiusKm * 1000, language);
  // The map needs a native view; on the web only the list is there.
  const canMap = Platform.OS === 'android' || Platform.OS === 'ios';
  const mode = canMap ? viewMode : 'list';

  const onWay = orders.filter((order) => order.on_the_way).length;

  let content: React.ReactNode;
  if (mode === 'map') {
    content = (
      <>
        <ThemedText type="small" themeColor="textSecondary">
          {orders.length > 0
            ? t('orders.foundMap', { context, count: orders.length, km })
            : t('orders.mapEmpty', { context, km })}
        </ThemedText>
        <OrdersMap position={position} radiusKm={radiusKm} rides={orders} onTouching={onMapTouching} />
      </>
    );
  } else if (orders.length === 0) {
    content = (
      <EmptyState
        icon={
          kind === 'parcel'
            ? { ios: 'shippingbox', android: 'package_2', web: 'package_2' }
            : { ios: 'car', android: 'local_taxi', web: 'local_taxi' }
        }
        title={t('orders.emptyTitle', { context })}
        hint={t('orders.emptyHint', { context, km })}
      />
    );
  } else {
    content = (
      <>
        <ThemedText type="small" themeColor="textSecondary">
          {onWay > 0
            ? `${t('orders.foundMap', { context, count: orders.length, km })}, ${t('orders.onWayFirst', { onWay })}`
            : t('orders.found', { context, count: orders.length, km })}
        </ThemedText>
        {orders.map((order) => (
          <OrderCard key={order.id} ride={order} />
        ))}
      </>
    );
  }

  return (
    <View style={styles.list}>
      {canMap ? (
        <Segmented
          options={[
            { value: 'list', label: t('orders.viewList') },
            { value: 'map', label: t('orders.viewMap') },
          ]}
          value={mode}
          onChange={onViewModeChange}
          accessibilityLabel={t('orders.view')}
        />
      ) : null}
      {content}
    </View>
  );
}

function OnlineCard() {
  const { t } = useTranslation();
  const settings = useDriverSettings();
  const setOnline = useSetOnline();
  const tracking = useTrackingState();
  const [error, setError] = useState<string | null>(null);

  const saved = settings.data ?? { is_online: false, radius_km: DEFAULT_RADIUS_KM };
  // While the switch is being saved, show where it is going.
  const pending = setOnline.isPending ? setOnline.variables : undefined;
  const online = pending?.online ?? saved.is_online;
  const radiusKm = pending?.radiusKm ?? saved.radius_km;

  function change(next: { online: boolean; radiusKm?: number }) {
    setError(null);
    setOnline.mutate(
      { online: next.online, radiusKm: next.radiusKm ?? radiusKm },
      { onError: (e) => setError(errorMessage(e)) },
    );
  }

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <SwitchRow
        label={t('orders.online')}
        value={online}
        onChange={(value) => {
          if (!setOnline.isPending) change({ online: value });
        }}
      />
      <View style={styles.group}>
        <ThemedText type="small" themeColor="textSecondary">
          {t('orders.radius')}
        </ThemedText>
        <Segmented
          options={RADIUS_OPTIONS.map((km) => ({ value: String(km), label: t('orders.km', { km }) }))}
          value={String(radiusKm)}
          onChange={(value) => {
            if (!setOnline.isPending) change({ online, radiusKm: Number(value) });
          }}
          accessibilityLabel={t('orders.radius')}
        />
      </View>

      <ServicesChoice />

      <TrackingStatus online={online && !setOnline.isPending} onRetry={() => change({ online: true })} />

      {error ? (
        <ThemedText type="small" themeColor="danger">
          {error}
        </ThemedText>
      ) : null}
      {tracking.isError ? (
        <ThemedText type="small" themeColor="danger">
          {errorMessage(tracking.error)}
        </ThemedText>
      ) : null}
    </ThemedView>
  );
}

type Services = 'both' | OrderKind;

/** "What I take": passengers, parcels or both. Three options, so that "nothing" cannot be chosen. */
function ServicesChoice() {
  const { t } = useTranslation();
  const settings = useDriverSettings();
  const setServices = useSetServices();
  const pending = setServices.isPending ? setServices.variables : undefined;
  const taken = takenKinds(settings.data);
  const rides = pending?.rides ?? taken.includes('ride');
  const parcels = pending?.parcels ?? taken.includes('parcel');
  const value: Services = rides && parcels ? 'both' : parcels ? 'parcel' : 'ride';

  return (
    <View style={styles.group}>
      <ThemedText type="small" themeColor="textSecondary">
        {t('orders.services')}
      </ThemedText>
      <Segmented<Services>
        options={[
          { value: 'both', label: t('orders.servicesAll') },
          { value: 'ride', label: t('orders.kindRide') },
          { value: 'parcel', label: t('orders.kindParcel') },
        ]}
        value={value}
        onChange={(next) => {
          if (settings.data && !setServices.isPending && next !== value) {
            setServices.mutate({ rides: next !== 'parcel', parcels: next !== 'ride' });
          }
        }}
        accessibilityLabel={t('orders.services')}
      />
      <ThemedText type="small" themeColor={setServices.isError ? 'danger' : 'textSecondary'}>
        {setServices.isError ? errorMessage(setServices.error) : t('orders.servicesHint')}
      </ThemedText>
    </View>
  );
}

/** Whether the position is really being shared, and what to do if it is not. */
function TrackingStatus({ online, onRetry }: { online: boolean; onRetry: () => void }) {
  const { t } = useTranslation();
  const tracking = useTrackingState();
  const requestAlways = useRequestAlwaysPermission();
  const trackedRide = useTrackedRide().data;
  const state = tracking.data;

  if (!online) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        {trackedRide ? t('orders.offlineRideHint') : t('orders.offlineHint')}
      </ThemedText>
    );
  }
  if (!state) return null;

  if (!state.servicesEnabled) {
    return <Warning text={t('errors.location_off')} action={{ title: t('orders.openSettings'), onPress: () => void Linking.openSettings() }} />;
  }
  if (!state.foreground.granted) {
    return state.foreground.canAskAgain ? (
      <Warning text={t('orders.noPermission')} action={{ title: t('orders.allowLocation'), onPress: onRetry }} />
    ) : (
      <Warning text={t('orders.noPermission')} action={{ title: t('orders.openSettings'), onPress: () => void Linking.openSettings() }} />
    );
  }
  if (!state.started) {
    // Permission is there but the updates did not start (e.g. Android refused
    // to start the service): starting again while the app is open fixes it.
    return <Warning text={t('orders.notSharing')} action={{ title: t('common.retry'), onPress: onRetry }} />;
  }

  const needsAlways = Platform.OS === 'ios' && state.background !== null && !state.background.granted;

  return (
    <View style={styles.group}>
      <ThemedText type="small" themeColor="textSecondary">
        {t('orders.sharing')}
      </ThemedText>
      {needsAlways ? (
        <Warning
          text={t('orders.iosAlways')}
          action={
            state.background?.canAskAgain
              ? { title: t('orders.allowAlways'), onPress: () => requestAlways.mutate(), loading: requestAlways.isPending }
              : { title: t('orders.openSettings'), onPress: () => void Linking.openSettings() }
          }
        />
      ) : null}
    </View>
  );
}

function Warning({
  text,
  action,
}: {
  text: string;
  action: { title: string; onPress: () => void; loading?: boolean };
}) {
  return (
    <View style={styles.group}>
      <ThemedText type="small" themeColor="danger">
        {text}
      </ThemedText>
      <Button title={action.title} size="compact" variant="secondary" onPress={action.onPress} loading={action.loading} />
    </View>
  );
}

function InfoCard({
  title,
  text,
  action,
}: {
  title: string;
  text: string;
  action?: { title: string; onPress: () => void };
}) {
  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <ThemedText type="subtitle">{title}</ThemedText>
      <ThemedText themeColor="textSecondary">{text}</ThemedText>
      {action ? <Button title={action.title} onPress={action.onPress} /> : null}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.large,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  group: {
    gap: Spacing.two,
  },
  list: {
    gap: Spacing.three,
  },
  loader: {
    paddingVertical: Spacing.six,
  },
});
