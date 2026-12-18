import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useRatingBreakdown, useUserProfile, useUserReviews } from '@/features/ratings/api';
import { RatingBreakdown, RatingHeadline, ReviewList } from '@/features/ratings/rating-summary';
import { useTheme } from '@/hooks/use-theme';
import { errorMessage } from '@/lib/errors';
import { personName } from '@/lib/names';

/** A passenger's public profile: rating as a passenger, rides, how drivers rated them and anonymous reviews. */
export default function UserProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const profile = useUserProfile(id);
  const breakdown = useRatingBreakdown(id, 'passenger');
  const reviews = useUserReviews(id, 'passenger');

  if (profile.isPending) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.textSecondary} />
      </View>
    );
  }

  if (profile.isError) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ThemedText themeColor="danger" style={styles.centerText}>
          {errorMessage(profile.error)}
        </ThemedText>
        <Button title={t('common.back')} variant="secondary" onPress={() => router.back()} />
      </View>
    );
  }

  const user = profile.data;
  const name = personName(t, user.full_name);
  const rated = user.passenger_rating_count > 0;
  const refreshing = profile.isRefetching || breakdown.isRefetching || reviews.isRefetching;

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <Stack.Screen options={{ title: name }} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.four }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              void profile.refetch();
              void breakdown.refetch();
              void reviews.refetch();
            }}
            tintColor={theme.textSecondary}
          />
        }>
        <View style={styles.header}>
          <ThemedText type="subtitle" accessibilityRole="header">
            {name}
          </ThemedText>
          {rated ? (
            <RatingHeadline average={Number(user.passenger_rating_avg)} count={user.passenger_rating_count} />
          ) : (
            <ThemedText themeColor="textSecondary">{t('order.newPassenger')}</ThemedText>
          )}
          <ThemedText type="small" themeColor="textSecondary">
            {t('profile.rides', { count: user.passenger_rides_completed })}
          </ThemedText>
        </View>

        {rated && breakdown.data ? <RatingBreakdown counts={breakdown.data} total={user.passenger_rating_count} /> : null}

        <View style={styles.block}>
          <ThemedText type="smallBold" themeColor="textSecondary" accessibilityRole="header">
            {t('passengerProfile.reviews')}
          </ThemedText>
          <ReviewList reviews={reviews} />
          <ThemedText type="small" themeColor="textSecondary">
            {t('ratings.anonymous')}
          </ThemedText>
        </View>
      </ScrollView>
    </View>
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
    gap: Spacing.two,
  },
  block: {
    gap: Spacing.two,
  },
});
