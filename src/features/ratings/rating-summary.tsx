import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui/button';
import { Section } from '@/components/ui/section';
import { Radius, Spacing } from '@/constants/theme';
import type { useUserReviews } from '@/features/ratings/api';
import { Stars } from '@/features/ratings/stars';
import { useTheme } from '@/hooks/use-theme';
import { useLanguage } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { formatMonth } from '@/lib/format';

/** The big average with stars and the number of ratings. */
export function RatingHeadline({ average, count }: { average: number; count: number }) {
  const { t } = useTranslation();
  return (
    <View style={styles.ratingRow}>
      <ThemedText type="title" style={styles.average}>
        {average.toFixed(1)}
      </ThemedText>
      <View style={styles.ratingSide}>
        <Stars value={Math.round(average)} size={18} />
        <ThemedText type="small" themeColor="textSecondary">
          {t('ratings.count', { count })}
        </ThemedText>
      </View>
    </View>
  );
}

/** Bars for 5 ★ … 1 ★, each as wide as its share of all ratings. */
export function RatingBreakdown({ counts, total }: { counts: number[]; total: number }) {
  const { t } = useTranslation();
  const theme = useTheme();
  // The profile's count and the ratings table can briefly disagree right after a new rating.
  const sum = Math.max(total, counts.reduce((a, b) => a + b, 0), 1);

  return (
    <Section title={t('ratings.breakdown')}>
      <View style={styles.breakdown}>
        {[5, 4, 3, 2, 1].map((star) => {
          const count = counts[star - 1];
          return (
            <View
              key={star}
              accessible
              accessibilityLabel={t('ratings.breakdownRow', { stars: star, count })}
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

/** Anonymous reviews with a comment, with "Show more" while there are more pages. */
export function ReviewList({ reviews }: { reviews: ReturnType<typeof useUserReviews> }) {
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
    return <ThemedText themeColor="textSecondary">{t('ratings.noReviews')}</ThemedText>;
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
          title={t('ratings.more')}
          variant="secondary"
          loading={reviews.isFetchingNextPage}
          onPress={() => void reviews.fetchNextPage()}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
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
