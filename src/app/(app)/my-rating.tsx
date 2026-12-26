import { useTranslation } from 'react-i18next';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useAuth } from '@/features/auth/auth-provider';
import { useMyDriverRating, useRatingBreakdown, useUserReviews } from '@/features/ratings/api';
import { RatingBreakdown, RatingHeadline, ReviewList } from '@/features/ratings/rating-summary';
import { useTheme } from '@/hooks/use-theme';
import { errorMessage } from '@/lib/errors';

/** The driver's own rating as a driver: average, how passengers rated them and their anonymous reviews. */
export default function MyRatingScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const userId = session?.user.id;
  const rating = useMyDriverRating();
  const breakdown = useRatingBreakdown(userId, 'driver');
  const reviews = useUserReviews(userId, 'driver');

  if (rating.isPending) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.textSecondary} />
      </View>
    );
  }

  if (rating.isError) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ThemedText themeColor="danger" style={styles.centerText}>
          {errorMessage(rating.error)}
        </ThemedText>
        <Button title={t('common.retry')} variant="secondary" onPress={() => rating.refetch()} />
      </View>
    );
  }

  const me = rating.data;
  const rated = me.driver_rating_count > 0;
  const refreshing = rating.isRefetching || breakdown.isRefetching || reviews.isRefetching;

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.four }]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            void rating.refetch();
            void breakdown.refetch();
            void reviews.refetch();
          }}
          tintColor={theme.textSecondary}
        />
      }>
      <View style={styles.header}>
        {rated ? (
          <RatingHeadline average={Number(me.driver_rating_avg)} count={me.driver_rating_count} />
        ) : (
          <ThemedText type="subtitle">{t('profile.noRating')}</ThemedText>
        )}
        <ThemedText type="small" themeColor="textSecondary">
          {`${t('profile.rides', { count: me.driver_rides_completed })} · ${t('profile.parcels', { count: me.driver_parcels_completed })}`}
        </ThemedText>
        <ThemedText themeColor="textSecondary">{t('myRating.hint')}</ThemedText>
      </View>

      {rated && breakdown.data ? <RatingBreakdown counts={breakdown.data} total={me.driver_rating_count} /> : null}

      <View style={styles.block}>
        <ThemedText type="smallBold" themeColor="textSecondary" accessibilityRole="header">
          {t('myRating.reviews')}
        </ThemedText>
        <ReviewList reviews={reviews} />
        <ThemedText type="small" themeColor="textSecondary">
          {t('myRating.anonymous')}
        </ThemedText>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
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
