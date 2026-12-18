import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui/button';
import { Section } from '@/components/ui/section';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useRatingBreakdown, useUserProfile, useUserReviews } from '@/features/ratings/api';
import { Stars } from '@/features/ratings/stars';
import { useTheme } from '@/hooks/use-theme';
import { useLanguage } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { formatMonth } from '@/lib/format';
import { personName } from '@/lib/names';

/** A passenger's public profile: rating as a passenger, rides, how drivers rated them and anonymous reviews. */
export default function UserProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const profile = useUserProfile(id);
  const breakdown = useRatingBreakdown(id);
  const reviews = useUserReviews(id);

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
            <View style={styles.ratingRow}>
              <ThemedText type="title" style={styles.average}>
                {Number(user.passenger_rating_avg).toFixed(1)}
              </ThemedText>
              <View style={styles.ratingSide}>
                <Stars value={Math.round(Number(user.passenger_rating_avg))} size={18} />
                <ThemedText type="small" themeColor="textSecondary">
                  {t('passengerProfile.ratings', { count: user.passenger_rating_count })}
                </ThemedText>
              </View>
            </View>
          ) : (
            <ThemedText themeColor="textSecondary">{t('order.newPassenger')}</ThemedText>
          )}
          <ThemedText type="small" themeColor="textSecondary">
            {t('profile.rides', { count: user.passenger_rides_completed })}
          </ThemedText>
        </View>

        {rated && breakdown.data ? <Breakdown counts={breakdown.data} total={user.passenger_rating_count} /> : null}

        <View style={styles.block}>
          <ThemedText type="smallBold" themeColor="textSecondary" accessibilityRole="header">
            {t('passengerProfile.reviews')}
          </ThemedText>
          <ReviewList reviews={reviews} />
          <ThemedText type="small" themeColor="textSecondary">
            {t('passengerProfile.anonymous')}
          </ThemedText>
        </View>
      </ScrollView>
    </View>
  );
}

/** Bars for 5 ★ … 1 ★, each as wide as its share of all ratings. */
function Breakdown({ counts, total }: { counts: number[]; total: number }) {
  const { t } = useTranslation();
  const theme = useTheme();
  // The profile's count and the ratings table can briefly disagree right after a new rating.
  const sum = Math.max(total, counts.reduce((a, b) => a + b, 0), 1);

  return (
    <Section title={t('passengerProfile.breakdown')}>
      <View style={styles.breakdown}>
        {[5, 4, 3, 2, 1].map((star) => {
          const count = counts[star - 1];
          return (
            <View
              key={star}
              accessible
              accessibilityLabel={t('passengerProfile.breakdownRow', { stars: star, count })}
              style={styles.barRow}>
              <ThemedText type="small" style={styles.barLabel}>
                {`${star} ★`}
              </ThemedText>
              <View style={[styles.barTrack, { backgroundColor: theme.backgroundSelected }]}>
                <View style={[styles.barFill, { width: `${(count / sum) * 100}%`, backgroundColor: theme.tint }]} />
              </View>
              <ThemedText type="small" themeColor="textSecondary" style={styles.barCount}>
                {count}
              </ThemedText>
            </View>
          );
        })}
      </View>
    </Section>
  );
}

function ReviewList({ reviews }: { reviews: ReturnType<typeof useUserReviews> }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const language = useLanguage();

  if (reviews.isPending) return <ActivityIndicator color={theme.textSecondary} />;
  if (reviews.isError) {
    return (
      <ThemedText type="small" themeColor="danger">
        {errorMessage(reviews.error)}
      </ThemedText>
    );
  }

  const items = reviews.data.pages.flat();
  if (items.length === 0) {
    return <ThemedText themeColor="textSecondary">{t('passengerProfile.noReviews')}</ThemedText>;
  }

  return (
    <>
      {items.map((review, index) => (
        // Reviews carry no id on purpose (anonymous); the list only grows at the end.
        <ThemedView key={index} type="backgroundElement" style={styles.review}>
          <View style={styles.reviewHeader}>
            <Stars value={review.stars} size={14} />
            <ThemedText type="small" themeColor="textSecondary">
              {formatMonth(review.month, language)}
            </ThemedText>
          </View>
          <ThemedText>{review.comment}</ThemedText>
        </ThemedView>
      ))}
      {reviews.hasNextPage ? (
        <Button
          title={t('passengerProfile.more')}
          variant="secondary"
          loading={reviews.isFetchingNextPage}
          onPress={() => void reviews.fetchNextPage()}
        />
      ) : null}
    </>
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
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  average: {
    fontVariant: ['tabular-nums'],
  },
  ratingSide: {
    gap: Spacing.half,
  },
  breakdown: {
    paddingVertical: Spacing.three,
    gap: Spacing.two,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  barLabel: {
    width: 32,
  },
  barTrack: {
    flex: 1,
    height: 8,
    borderRadius: Radius.pill,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: Radius.pill,
  },
  barCount: {
    minWidth: 24,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  block: {
    gap: Spacing.two,
  },
  review: {
    borderRadius: Radius.large,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  reviewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
