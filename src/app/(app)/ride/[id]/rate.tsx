import { router, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useOrder } from '@/features/orders/api';
import { canRate, useMyRating, useRateRide } from '@/features/ratings/api';
import { StarsInput } from '@/features/ratings/stars';
import { useKeyboardShown } from '@/hooks/use-keyboard-shown';
import { useTheme } from '@/hooks/use-theme';
import { errorMessage } from '@/lib/errors';
import { personName } from '@/lib/names';

const STAR_LABELS = ['rate.star_1', 'rate.star_2', 'rate.star_3', 'rate.star_4', 'rate.star_5'] as const;

export default function RatePassengerScreen() {
  // `stars` comes from the star the driver tapped on the ride screen.
  const { id, stars: initialStars } = useLocalSearchParams<{ id: string; stars?: string }>();
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const keyboardShown = useKeyboardShown();
  const order = useOrder(id);
  const myRating = useMyRating(id);
  const passenger = order.data?.passenger ?? null;
  const rate = useRateRide(id, passenger?.id ?? null);

  const [stars, setStars] = useState(() => {
    const value = Number(initialStars);
    return Number.isInteger(value) && value >= 1 && value <= 5 ? value : 0;
  });
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (order.isPending || myRating.isPending) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.textSecondary} />
      </View>
    );
  }

  // The ride can't be loaded, is rated already or is past the window: nothing to fill in.
  let blocker: string | null = null;
  if (order.isError) blocker = errorMessage(order.error);
  else if (myRating.data) blocker = t('errors.already_rated');
  else if (!order.data || order.data.offers[0]?.status !== 'accepted' || !canRate(order.data)) {
    blocker = t('errors.cannot_rate');
  }
  if (blocker) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ThemedText themeColor="textSecondary" style={styles.centerText}>
          {blocker}
        </ThemedText>
        <Button title={t('common.back')} variant="secondary" onPress={() => router.back()} />
      </View>
    );
  }

  function submit() {
    if (stars === 0) {
      setError(t('rate.starsRequired'));
      return;
    }
    setError(null);
    rate.mutate({ stars, comment }, { onSuccess: () => router.back(), onError: (e) => setError(errorMessage(e)) });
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
          {passenger
            ? t('rate.question', { context: order.data?.kind, name: personName(t, passenger.full_name) })
            : t('rate.questionNoName', { context: order.data?.kind })}
        </ThemedText>

        <View style={styles.starsBlock}>
          <StarsInput
            value={stars}
            onChange={(value) => {
              setStars(value);
              setError(null);
            }}
          />
          <ThemedText themeColor="textSecondary">{stars > 0 ? t(STAR_LABELS[stars - 1]) : ' '}</ThemedText>
        </View>

        <TextField
          label={t('rate.commentLabel')}
          value={comment}
          onChangeText={setComment}
          multiline
          maxLength={500}
          style={styles.multiline}
        />
        <ThemedText type="small" themeColor="textSecondary">
          {t('rate.anonymousHint', { context: order.data?.kind })}
        </ThemedText>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: keyboardShown ? Spacing.two : insets.bottom + Spacing.three }]}>
        {error ? (
          <ThemedText type="small" themeColor="danger">
            {error}
          </ThemedText>
        ) : null}
        <Button title={t('rate.submit')} loading={rate.isPending} onPress={submit} />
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
  starsBlock: {
    alignItems: 'center',
    gap: Spacing.two,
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
