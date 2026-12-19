import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Alert, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useBlockedUsers, useUnblockUser, type BlockedUser } from '@/features/safety/api';
import { useTheme } from '@/hooks/use-theme';
import { useLanguage } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { formatDate } from '@/lib/format';
import { personName } from '@/lib/names';

/** Passengers I blocked, with a way to unblock each. */
export default function BlockedUsersScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const blocked = useBlockedUsers();

  if (blocked.isPending) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.textSecondary} />
      </View>
    );
  }

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.four }]}
      refreshControl={
        <RefreshControl
          refreshing={blocked.isRefetching}
          onRefresh={() => void blocked.refetch()}
          tintColor={theme.textSecondary}
        />
      }>
      {blocked.isError ? (
        <ThemedText themeColor="danger">{errorMessage(blocked.error)}</ThemedText>
      ) : blocked.data.length === 0 ? (
        <EmptyState
          icon={{ ios: 'hand.raised', android: 'block', web: 'block' }}
          title={t('block.empty')}
        />
      ) : (
        blocked.data.map((user) => <BlockedRow key={user.id} user={user} />)
      )}
    </ScrollView>
  );
}

function BlockedRow({ user }: { user: BlockedUser }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const unblock = useUnblockUser();
  const name = personName(t, user.fullName);

  const confirmUnblock = () =>
    Alert.alert(t('block.unblockTitle', { name }), t('block.unblockText'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('block.unblock'),
        onPress: () => unblock.mutate(user.id, { onError: (e) => Alert.alert(errorMessage(e)) }),
      },
    ]);

  return (
    <ThemedView type="backgroundElement" style={styles.row}>
      <View style={styles.rowText}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {name}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t('block.since', { date: formatDate(new Date(user.blockedAt), language) })}
        </ThemedText>
      </View>
      <Button
        title={t('block.unblock')}
        variant="outline"
        size="compact"
        loading={unblock.isPending}
        onPress={confirmUnblock}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: Spacing.three,
    gap: Spacing.two,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderRadius: Radius.large,
    padding: Spacing.three,
  },
  rowText: {
    flex: 1,
    gap: Spacing.half,
  },
});
