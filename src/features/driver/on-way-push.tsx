import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { SwitchRow } from '@/components/ui/switch-row';
import { Radius, Spacing } from '@/constants/theme';
import { errorMessage } from '@/lib/errors';

import { takenKinds, useDriverSettings, useSetOnWayPush } from './api';

/**
 * Whether to be notified about passengers and parcels on the way while carrying
 * someone. Only the kinds the driver takes: nothing arrives about the other.
 */
export function OnWayPushSettings() {
  const { t } = useTranslation();
  const settings = useDriverSettings().data;
  const setPush = useSetOnWayPush();

  if (!settings) return null;
  const taken = takenKinds(settings);

  return (
    <View style={styles.section}>
      <ThemedText type="smallBold" themeColor="textSecondary" accessibilityRole="header">
        {t('car.pushTitle')}
      </ThemedText>
      <ThemedView type="backgroundElement" style={styles.card}>
        {taken.includes('ride') ? (
          <SwitchRow
            label={t('car.pushRides')}
            value={settings.push_rides_on_way}
            onChange={(on) => setPush.mutate({ kind: 'ride', on })}
          />
        ) : null}
        {taken.includes('parcel') ? (
          <SwitchRow
            label={t('car.pushParcels')}
            value={settings.push_parcels_on_way}
            onChange={(on) => setPush.mutate({ kind: 'parcel', on })}
          />
        ) : null}
        <ThemedText type="small" themeColor={setPush.isError ? 'danger' : 'textSecondary'}>
          {setPush.isError ? errorMessage(setPush.error) : t('car.pushHint')}
        </ThemedText>
      </ThemedView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: Spacing.two,
  },
  card: {
    borderRadius: Radius.large,
    padding: Spacing.three,
    gap: Spacing.two,
  },
});
