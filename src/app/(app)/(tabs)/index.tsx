import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Segmented } from '@/components/ui/segmented';
import { SwitchRow } from '@/components/ui/switch-row';
import { TabScreen } from '@/components/ui/tab-screen';
import { Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/features/auth/auth-provider';
import {
  DEFAULT_RADIUS_KM,
  RADIUS_OPTIONS,
  useDriverSettings,
  useRequestAlwaysPermission,
  useSetOnline,
  useTrackingState,
} from '@/features/driver/api';
import { errorMessage } from '@/lib/errors';

export default function OrdersScreen() {
  const { t } = useTranslation();
  const { profile } = useAuth();
  const status = profile?.driver_status;

  return (
    <TabScreen title={t('orders.title')}>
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
          <OnlineCard />
          {/* Stage 4: the list of open rides nearby. */}
          <EmptyState
            icon={{ ios: 'car', android: 'local_taxi', web: 'local_taxi' }}
            title={t('common.comingSoon')}
            hint={t('orders.placeholder')}
          />
        </>
      )}
    </TabScreen>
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

/** Whether the position is really being shared, and what to do if it is not. */
function TrackingStatus({ online, onRetry }: { online: boolean; onRetry: () => void }) {
  const { t } = useTranslation();
  const tracking = useTrackingState();
  const requestAlways = useRequestAlwaysPermission();
  const state = tracking.data;

  if (!online) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        {t('orders.offlineHint')}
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
});
