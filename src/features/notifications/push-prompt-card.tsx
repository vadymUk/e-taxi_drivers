import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui/button';
import { Radius, Spacing } from '@/constants/theme';
import {
  dismissPushPrompt,
  isPushPromptDismissed,
  pushSupport,
  useEnablePush,
  usePushPermission,
} from '@/features/notifications/push';
import { errorMessage } from '@/lib/errors';

/**
 * Asks to turn on notifications where it obviously helps: on the orders tab
 * while the driver is online (requests nearby arrive as notifications).
 * Hidden once notifications are on, once the system no longer asks, or after
 * "Not now".
 */
export function PushPromptCard() {
  const { t } = useTranslation();
  const permission = usePushPermission();
  const enable = useEnablePush();
  const [dismissed, setDismissed] = useState(isPushPromptDismissed);

  if (dismissed || pushSupport() !== 'ok' || !permission.data) return null;
  if (permission.data.granted || !permission.data.canAskAgain) return null;

  const notNow = () => {
    dismissPushPrompt();
    setDismissed(true);
  };

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <ThemedText type="smallBold">{t('notifications.promptTitle')}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {t('notifications.promptText')}
      </ThemedText>
      <View style={styles.actions}>
        <Button
          title={t('notifications.enable')}
          size="compact"
          loading={enable.isPending}
          onPress={() => enable.mutate(undefined, { onError: (error) => Alert.alert(errorMessage(error)) })}
        />
        <Button title={t('notifications.notNow')} variant="plain" size="compact" onPress={notNow} />
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.medium,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
