import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { openBrowserAsync } from 'expo-web-browser';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui/button';
import { TabScreen } from '@/components/ui/tab-screen';
import { PRIVACY_POLICY_URL } from '@/constants/links';
import { Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/features/auth/auth-provider';
import { useMyVehicle } from '@/features/driver/api';
import { OnWayPushSettings } from '@/features/driver/on-way-push';
import { PushSettings } from '@/features/notifications/push-settings';
import { useMyDriverRating } from '@/features/ratings/api';
import { useBlockedUsers } from '@/features/safety/api';
import { useTheme } from '@/hooks/use-theme';
import { setLanguage, SUPPORTED_LANGUAGES, useLanguage, type Language } from '@/i18n';
import { supabase } from '@/lib/supabase';

const LANGUAGE_NAMES: Record<Language, string> = { uk: 'Українська', en: 'English' };

export default function ProfileScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { profile, session, signOut } = useAuth();
  // A hook, not currentLanguage(): the React Compiler caches a plain call, so the selection would never update.
  const language = useLanguage();

  // Fresh from the server (a new rating changes it); the profile loaded at sign-in until then.
  const fresh = useMyDriverRating().data;

  if (!profile) return null;
  const rating = fresh ?? profile;

  async function changeLanguage(next: Language) {
    if (next === language) return;
    await setLanguage(next);
    // Stored server-side so push notifications arrive in the same language.
    if (session) {
      await supabase.from('profile_private').update({ locale: next }).eq('id', session.user.id);
    }
  }

  function confirmSignOut() {
    Alert.alert(t('profile.signOutConfirm'), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('profile.signOut'), style: 'destructive', onPress: () => void signOut() },
    ]);
  }

  return (
    <TabScreen title={t('profile.title')}>
      <Pressable
        accessibilityRole="button"
        accessibilityHint={t('profile.ratingDetails')}
        onPress={() => router.push('/my-rating')}
        style={({ pressed }) => [styles.card, { backgroundColor: theme.backgroundElement }, pressed && styles.pressed]}>
        <ThemedText type="subtitle">{profile.full_name}</ThemedText>
        <View style={styles.ratingRow}>
          <SymbolView
            name={{ ios: 'star.fill', android: 'star', web: 'star' }}
            tintColor={theme.tint}
            size={18}
          />
          <ThemedText style={styles.linkLabel}>
            {rating.driver_rating_count > 0
              ? [
                  Number(rating.driver_rating_avg).toFixed(1),
                  t('profile.rides', { count: rating.driver_rides_completed }),
                  t('profile.parcels', { count: rating.driver_parcels_completed }),
                ].join(' · ')
              : t('profile.noRating')}
          </ThemedText>
          <SymbolView
            name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
            tintColor={theme.textSecondary}
            size={14}
          />
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {t('profile.ratingAsDriver')}
        </ThemedText>
      </Pressable>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <ThemedText type="smallBold" themeColor="textSecondary">
            {t('profile.personal')}
          </ThemedText>
          <Pressable accessibilityRole="button" onPress={() => router.push('/profile-edit')}>
            <ThemedText type="smallBold" style={{ color: theme.text }}>
              {t('profile.edit')}
            </ThemedText>
          </Pressable>
        </View>
        <ThemedView type="backgroundElement" style={styles.card}>
          <InfoRow label={t('profile.name')} value={profile.full_name} />
          <InfoRow label={t('profile.phone')} value={profile.phone ?? '—'} />
          <InfoRow label={t('profile.email')} value={profile.email ?? '—'} />
        </ThemedView>
        <ThemedText type="small" themeColor="textSecondary">
          {t('profile.sharedAccount')}
        </ThemedText>
      </View>

      <VehicleSection />

      <PushSettings />
      {profile.driver_status === 'approved' ? <OnWayPushSettings /> : null}

      <View style={styles.section}>
        <ThemedText type="smallBold" themeColor="textSecondary">
          {t('profile.language')}
        </ThemedText>
        <View style={styles.languageRow} accessibilityRole="radiogroup" accessibilityLabel={t('profile.language')}>
          {SUPPORTED_LANGUAGES.map((option) => {
            const selected = option === language;
            return (
              <Button
                key={option}
                title={LANGUAGE_NAMES[option]}
                size="compact"
                variant={selected ? 'primary' : 'secondary'}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => changeLanguage(option)}
                style={styles.languageButton}
              />
            );
          })}
        </View>
      </View>

      <AccountSection />

      <Button title={t('profile.signOut')} variant="danger" onPress={confirmSignOut} />
    </TabScreen>
  );
}

/** The driver's car, or an invitation to add one (which also makes them a driver). */
function VehicleSection() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { profile } = useAuth();
  const vehicle = useMyVehicle();
  const car = vehicle.data;

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <ThemedText type="smallBold" themeColor="textSecondary">
          {t('profile.vehicle')}
        </ThemedText>
        {car ? (
          <Pressable accessibilityRole="button" onPress={() => router.push('/vehicle')}>
            <ThemedText type="smallBold" style={{ color: theme.text }}>
              {t('profile.edit')}
            </ThemedText>
          </Pressable>
        ) : null}
      </View>
      <ThemedView type="backgroundElement" style={styles.card}>
        {car ? (
          <>
            <ThemedText type="subtitle">{`${car.make} ${car.model}`}</ThemedText>
            <ThemedText themeColor="textSecondary">
              {[car.color, car.plate, t(`vehicle.class_${car.class}`), t('vehicle.seatsCount', { count: car.seats })].join(' · ')}
            </ThemedText>
          </>
        ) : vehicle.isPending ? null : (
          <>
            <ThemedText themeColor="textSecondary">{t('profile.noVehicle')}</ThemedText>
            <Button title={t('orders.setupAction')} size="compact" onPress={() => router.push('/vehicle')} />
          </>
        )}
        {profile?.driver_status === 'suspended' ? (
          <ThemedText type="small" themeColor="danger">
            {t('orders.suspendedTitle')}
          </ThemedText>
        ) : null}
      </ThemedView>
    </View>
  );
}

/** Blocked passengers, the privacy policy and account deletion. */
function AccountSection() {
  const { t } = useTranslation();
  const blockedCount = useBlockedUsers().data?.length ?? 0;

  return (
    <View style={styles.section}>
      <ThemedText type="smallBold" themeColor="textSecondary" accessibilityRole="header">
        {t('profile.account')}
      </ThemedText>
      <ThemedView type="backgroundElement" style={styles.linkCard}>
        <LinkRow
          label={t('profile.blockedPassengers')}
          value={blockedCount > 0 ? String(blockedCount) : undefined}
          onPress={() => router.push('/blocked')}
        />
        <LinkRow label={t('profile.privacy')} onPress={() => void openBrowserAsync(PRIVACY_POLICY_URL)} />
        <LinkRow label={t('profile.deleteAccount')} danger onPress={() => router.push('/delete-account')} />
      </ThemedView>
    </View>
  );
}

function LinkRow({
  label,
  value,
  danger,
  onPress,
}: {
  label: string;
  value?: string;
  danger?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.linkRow, pressed && styles.pressed]}>
      <ThemedText style={[styles.linkLabel, danger && { color: theme.danger }]}>{label}</ThemedText>
      {value ? <ThemedText themeColor="textSecondary">{value}</ThemedText> : null}
      <SymbolView
        name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
        tintColor={theme.textSecondary}
        size={14}
      />
    </Pressable>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText selectable>{value}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.large,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  section: {
    gap: Spacing.two,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  languageRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  languageButton: {
    flex: 1,
  },
  linkCard: {
    borderRadius: Radius.large,
    paddingHorizontal: Spacing.three,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 52,
  },
  linkLabel: {
    flex: 1,
  },
  pressed: {
    opacity: 0.6,
  },
  infoRow: {
    gap: Spacing.half,
    paddingVertical: Spacing.one,
  },
});
