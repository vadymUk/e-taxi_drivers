import { useTranslation } from 'react-i18next';
import { Alert, Linking, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui/button';
import { Radius, Spacing } from '@/constants/theme';
import { pushSupport, useEnablePush, usePushPermission, type PushSupport } from '@/features/notifications/push';
import { errorMessage } from '@/lib/errors';

const UNSUPPORTED_KEYS = {
  expo_go: 'notifications.unsupportedExpoGo',
  simulator: 'notifications.unsupportedSimulator',
  no_project: 'notifications.unsupportedNoProject',
  web: 'notifications.unsupportedWeb',
} as const satisfies Record<Exclude<PushSupport, 'ok'>, string>;

/** The "Notifications" block of the profile: whether they are on, and how to change that. */
export function PushSettings() {
  const { t } = useTranslation();
  const support = pushSupport();
  const permission = usePushPermission();
  const enable = useEnablePush();

  let status: string;
  let hint: string | null = null;
  let action: { title: string; onPress: () => void; loading?: boolean } | null = null;

  if (support !== 'ok') {
    status = t('notifications.off');
    hint = t(UNSUPPORTED_KEYS[support]);
  } else if (!permission.data) {
    return null;
  } else if (permission.data.granted) {
    status = t('notifications.on');
    hint = t('notifications.onHint');
    action = { title: t('notifications.openSettings'), onPress: () => void Linking.openSettings() };
  } else if (permission.data.canAskAgain) {
    status = t('notifications.off');
    hint = t('notifications.promptText');
    action = {
      title: t('notifications.enable'),
      loading: enable.isPending,
      onPress: () => enable.mutate(undefined, { onError: (error) => Alert.alert(errorMessage(error)) }),
    };
  } else {
    status = t('notifications.blocked');
    hint = t('notifications.blockedHint');
    action = { title: t('notifications.openSettings'), onPress: () => void Linking.openSettings() };
  }

  return (
    <View style={styles.section}>
      <ThemedText type="smallBold" themeColor="textSecondary" accessibilityRole="header">
        {t('notifications.title')}
      </ThemedText>
      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText>{status}</ThemedText>
        {hint ? (
          <ThemedText type="small" themeColor="textSecondary">
            {hint}
          </ThemedText>
        ) : null}
        {action ? (
          <Button
            title={action.title}
            variant="outline"
            size="compact"
            loading={action.loading}
            style={styles.action}
            onPress={action.onPress}
          />
        ) : null}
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
  action: {
    alignSelf: 'flex-start',
  },
});
