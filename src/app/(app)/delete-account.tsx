import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui/button';
import { Section } from '@/components/ui/section';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useDeleteAccount } from '@/features/safety/api';
import { useTheme } from '@/hooks/use-theme';
import { errorMessage } from '@/lib/errors';

const DELETED = ['deleted1', 'deleted2', 'deleted3', 'deleted4', 'deleted5'] as const;

/**
 * Says what is deleted and what stays, first of all that the account is
 * shared with the passenger app, then deletes it after a second confirmation.
 * Signing out afterwards takes the user to sign-in.
 */
export default function DeleteAccountScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const deleteAccount = useDeleteAccount();
  const [error, setError] = useState<string | null>(null);

  const confirm = () =>
    Alert.alert(t('deleteAccount.confirmTitle'), t('deleteAccount.confirmText'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('deleteAccount.confirm'),
        style: 'destructive',
        onPress: () => {
          setError(null);
          deleteAccount.mutate(undefined, { onError: (e) => setError(errorMessage(e)) });
        },
      },
    ]);

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <ThemedText type="subtitle" accessibilityRole="header">
          {t('deleteAccount.intro')}
        </ThemedText>

        <ThemedView type="backgroundElement" style={[styles.warning, { borderColor: theme.danger }]}>
          <ThemedText type="smallBold" themeColor="danger">
            {t('deleteAccount.sharedTitle')}
          </ThemedText>
          <ThemedText>{t('deleteAccount.sharedText')}</ThemedText>
        </ThemedView>

        <Section title={t('deleteAccount.deletedTitle')}>
          {DELETED.map((key) => (
            <ThemedText key={key} style={styles.item}>
              {`• ${t(`deleteAccount.${key}`)}`}
            </ThemedText>
          ))}
        </Section>

        <Section title={t('deleteAccount.keptTitle')}>
          <ThemedText style={styles.item}>{t('deleteAccount.kept')}</ThemedText>
        </Section>

        <ThemedText type="small" themeColor="textSecondary">
          {t('deleteAccount.activeRide')}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t('deleteAccount.again')}
        </ThemedText>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.three }]}>
        {error ? (
          <ThemedText type="small" themeColor="danger">
            {error}
          </ThemedText>
        ) : null}
        <Button
          title={t('deleteAccount.submit')}
          variant="emergency"
          loading={deleteAccount.isPending}
          onPress={confirm}
        />
        <Button
          title={t('deleteAccount.keep')}
          variant="plain"
          disabled={deleteAccount.isPending}
          onPress={() => router.back()}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    padding: Spacing.three,
    gap: Spacing.four,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  warning: {
    borderRadius: Radius.large,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  item: {
    paddingVertical: Spacing.one,
  },
  footer: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    gap: Spacing.one,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
});
