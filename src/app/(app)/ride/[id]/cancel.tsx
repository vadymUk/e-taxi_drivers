import { router, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { RadioList } from '@/components/ui/radio-list';
import { TextField } from '@/components/ui/text-field';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useOrder } from '@/features/orders/api';
import { useDriverCancelRide } from '@/features/rides/api';
import { useKeyboardShown } from '@/hooks/use-keyboard-shown';
import { useTheme } from '@/hooks/use-theme';
import { errorMessage } from '@/lib/errors';

const ON_THE_WAY_REASONS = ['cant_make_it', 'car_problem', 'passenger_asked', 'other'] as const;
// At the pickup the most common one: the passenger did not come out.
const ARRIVED_REASONS = ['no_show', 'passenger_asked', 'car_problem', 'other'] as const;
type Reason = (typeof ON_THE_WAY_REASONS)[number] | (typeof ARRIVED_REASONS)[number];

export default function StepBackScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const keyboardShown = useKeyboardShown();
  const order = useOrder(id);
  const cancelRide = useDriverCancelRide(id);

  const [reason, setReason] = useState<Reason | null>(null);
  const [otherText, setOtherText] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (order.isPending) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.textSecondary} />
      </View>
    );
  }

  const context = order.data?.kind;
  const reasons: readonly Reason[] = order.data?.status === 'driver_arrived' ? ARRIVED_REASONS : ON_THE_WAY_REASONS;

  function submit() {
    if (!reason) {
      setError(t('stepBack.reasonRequired'));
      return;
    }
    const text = reason === 'other' ? otherText.trim() : t(`stepBack.reason_${reason}`, { context });
    if (!text) {
      setError(t('stepBack.otherRequired'));
      return;
    }
    setError(null);
    cancelRide.mutate(text, { onSuccess: () => router.back(), onError: (e) => setError(errorMessage(e)) });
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
        <ThemedText type="subtitle" accessibilityRole="header">
          {t('stepBack.question')}
        </ThemedText>

        <RadioList
          options={reasons.map((value) => ({ value, label: t(`stepBack.reason_${value}`, { context }) }))}
          value={reason}
          onChange={setReason}
        />

        {reason === 'other' ? (
          <TextField
            label={t('stepBack.otherLabel')}
            value={otherText}
            onChangeText={setOtherText}
            multiline
            maxLength={500}
            style={styles.multiline}
          />
        ) : null}

        <ThemedText type="small" themeColor="textSecondary">
          {t('stepBack.note', { context })}
        </ThemedText>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: keyboardShown ? Spacing.two : insets.bottom + Spacing.three }]}>
        {error ? (
          <ThemedText type="small" themeColor="danger">
            {error}
          </ThemedText>
        ) : null}
        <Button title={t('stepBack.submit')} variant="danger" loading={cancelRide.isPending} onPress={submit} />
        <Button title={t('stepBack.keep', { context })} variant="plain" disabled={cancelRide.isPending} onPress={() => router.back()} />
      </View>
    </KeyboardAvoidingView>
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
  },
  content: {
    padding: Spacing.three,
    gap: Spacing.four,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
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
