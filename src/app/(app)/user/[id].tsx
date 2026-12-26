import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Alert, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useRatingBreakdown, useUserProfile, useUserReviews } from '@/features/ratings/api';
import { RatingBreakdown, RatingHeadline, ReviewList } from '@/features/ratings/rating-summary';
import { useBlockUser, useHasSharedRide, useIsBlocked, useUnblockUser } from '@/features/safety/api';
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
            <ThemedText themeColor="textSecondary">{t('profile.noRating')}</ThemedText>
          )}
          <ThemedText type="small" themeColor="textSecondary">
            {`${t('profile.rides', { count: user.passenger_rides_completed })} · ${t('profile.parcels', { count: user.passenger_parcels_completed })}`}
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

        {/* A deleted account can't act any more: nothing to report or block. */}
        {user.deleted_at ? null : <SafetyActions userId={user.id} name={name} />}
      </ScrollView>
    </View>
  );
}

/**
 * Report the passenger (only once the driver has made an offer on one of
 * their rides: the server takes no report from strangers), block or unblock them.
 */
function SafetyActions({ userId, name }: { userId: string; name: string }) {
  const { t } = useTranslation();
  const blocked = useIsBlocked(userId);
  const shared = useHasSharedRide(userId).data;
  const block = useBlockUser();
  const unblock = useUnblockUser();

  const confirmBlock = () =>
    Alert.alert(t('block.confirmTitle', { name }), t('block.confirmText'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('block.action'),
        style: 'destructive',
        onPress: () => block.mutate(userId, { onError: (e) => Alert.alert(errorMessage(e)) }),
      },
    ]);

  const confirmUnblock = () =>
    Alert.alert(t('block.unblockTitle', { name }), t('block.unblockText'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('block.unblock'),
        onPress: () => unblock.mutate(userId, { onError: (e) => Alert.alert(errorMessage(e)) }),
      },
    ]);

  return (
    <View style={styles.block}>
      {blocked.data ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t('block.blockedNote')}
        </ThemedText>
      ) : null}
      <View style={styles.safetyActions}>
        {shared ? (
          <Button
            title={t('report.action')}
            variant="secondary"
            style={styles.safetyAction}
            onPress={() => router.push({ pathname: '/report', params: { userId } })}
          />
        ) : null}
        {blocked.data === undefined ? null : blocked.data ? (
          <Button
            title={t('block.unblock')}
            variant="secondary"
            loading={unblock.isPending}
            style={styles.safetyAction}
            onPress={confirmUnblock}
          />
        ) : (
          <Button
            title={t('block.action')}
            variant="danger"
            loading={block.isPending}
            style={styles.safetyAction}
            onPress={confirmBlock}
          />
        )}
      </View>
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
  safetyActions: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  safetyAction: {
    flex: 1,
  },
});
