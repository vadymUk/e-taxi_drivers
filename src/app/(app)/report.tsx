import { router, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { RadioList } from '@/components/ui/radio-list';
import { TextField } from '@/components/ui/text-field';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useUserProfile } from '@/features/ratings/api';
import { REPORT_REASONS, useBlockUser, useIsBlocked, useReportUser } from '@/features/safety/api';
import { useKeyboardShown } from '@/hooks/use-keyboard-shown';
import { useTheme } from '@/hooks/use-theme';
import { errorMessage } from '@/lib/errors';
import { personName } from '@/lib/names';
import type { OrderKind, ReportReason } from '@/types/database';

/**
 * Report a passenger to a moderator. `rideId` ties the report to a ride when
 * it comes from one; `kind` = parcel words it for a sender.
 */
export default function ReportScreen() {
  const { userId, rideId, kind } = useLocalSearchParams<{ userId: string; rideId?: string; kind?: string }>();
  const context: OrderKind = kind === 'parcel' ? 'parcel' : 'ride';
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const keyboardShown = useKeyboardShown();
  const profile = useUserProfile(userId);
  const blocked = useIsBlocked(userId).data;
  const report = useReportUser();
  const block = useBlockUser();

  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [error, setError] = useState<string | null>(null);

  const name = personName(t, profile.data?.full_name);
  const detailsRequired = reason === 'other';

  function sent() {
    const buttons: Parameters<typeof Alert.alert>[2] = [{ text: t('report.done'), onPress: () => router.back() }];
    if (!blocked) {
      buttons.unshift({
        text: t('report.sentBlock', { context }),
        style: 'destructive',
        onPress: () =>
          block.mutate(userId, {
            onSettled: () => router.back(),
            onError: (e) => Alert.alert(errorMessage(e)),
          }),
      });
    }
    Alert.alert(t('report.sentTitle'), t('report.sentText'), buttons, { cancelable: false });
  }

  function submit() {
    if (!reason) {
      setError(t('report.reasonRequired'));
      return;
    }
    if (detailsRequired && !details.trim()) {
      setError(t('report.detailsRequired'));
      return;
    }
    setError(null);
    report.mutate({ userId, reason, details, rideId }, { onSuccess: sent, onError: (e) => setError(errorMessage(e)) });
  }

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: theme.background }]}
      // Android is edge-to-edge: the window no longer resizes for the keyboard, so pad on both platforms.
      behavior="padding"
      keyboardVerticalOffset={headerHeight}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive">
        <View style={styles.header}>
          <ThemedText type="small" themeColor="textSecondary">
            {t('report.about', { context, name })}
          </ThemedText>
          <ThemedText type="subtitle" accessibilityRole="header">
            {t('report.question')}
          </ThemedText>
        </View>

        <RadioList
          options={REPORT_REASONS.map((value) => ({
            value,
            label: value === 'no_show' ? t('report.reason_no_show', { context }) : t(`report.reason_${value}`),
          }))}
          value={reason}
          onChange={setReason}
        />

        <TextField
          label={detailsRequired ? t('report.detailsRequiredLabel') : t('report.detailsLabel')}
          value={details}
          onChangeText={setDetails}
          multiline
          maxLength={1000}
          style={styles.multiline}
        />

        <ThemedText type="small" themeColor="textSecondary">
          {t('report.anonymous', { context })}
        </ThemedText>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: keyboardShown ? Spacing.two : insets.bottom + Spacing.three }]}>
        {error ? (
          <ThemedText type="small" themeColor="danger">
            {error}
          </ThemedText>
        ) : null}
        <Button title={t('report.submit')} loading={report.isPending} onPress={submit} />
        <Button title={t('common.cancel')} variant="plain" disabled={report.isPending} onPress={() => router.back()} />
      </View>
    </KeyboardAvoidingView>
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
  header: {
    gap: Spacing.one,
  },
  multiline: {
    minHeight: 88,
    paddingTop: Spacing.three,
    textAlignVertical: 'top',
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
