import '@/i18n';
// Defines the background location task: it must exist as soon as the JS starts.
import '@/features/driver/location-task';

import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, useColorScheme, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Spacing } from '@/constants/theme';
import { AuthProvider, isProfileComplete, useAuth } from '@/features/auth/auth-provider';
import { useTrackCurrentPath } from '@/features/notifications/use-push';
import { useTheme } from '@/hooks/use-theme';
import { errorMessage } from '@/lib/errors';
import { queryClient } from '@/lib/query-client';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <AuthProvider>
          <RootNavigator />
        </AuthProvider>
        <StatusBar style="auto" />
      </ThemeProvider>
    </QueryClientProvider>
  );
}

// One account for both e-taxi apps: someone who already completed the profile
// in the passenger app goes straight to the tabs, without onboarding.
function RootNavigator() {
  const { session, profile, isLoading, profileError } = useAuth();
  useTrackCurrentPath();

  useEffect(() => {
    if (!isLoading) SplashScreen.hideAsync();
  }, [isLoading]);

  const signedIn = !!session;
  const ready = isProfileComplete(profile);

  return (
    <>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && !ready}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && ready}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
      </Stack>
      {signedIn && !profile && profileError ? <ProfileLoadError error={profileError} /> : null}
    </>
  );
}

function ProfileLoadError({ error }: { error: Error }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { refreshProfile, signOut } = useAuth();

  return (
    <View style={[StyleSheet.absoluteFill, styles.error, { backgroundColor: theme.background }]}>
      <ThemedText type="subtitle">{t('common.error')}</ThemedText>
      <ThemedText themeColor="textSecondary">{errorMessage(error)}</ThemedText>
      <Button title={t('common.retry')} onPress={() => refreshProfile()} />
      <Button title={t('profile.signOut')} variant="plain" onPress={() => void signOut()} />
    </View>
  );
}

const styles = StyleSheet.create({
  error: {
    justifyContent: 'center',
    padding: Spacing.four,
    gap: Spacing.three,
  },
});
