import { router, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useDefaultServices, useDriverTrackingSync } from '@/features/driver/api';
import { usePushNotifications } from '@/features/notifications/use-push';

// The tabs are always the base of this stack, so screens opened directly
// (deep link, reload) still have a screen to go back to.
export const unstable_settings = {
  anchor: '(tabs)',
};

/** iOS modal sheets have no back button; swipe-down works, but a visible Close is clearer. */
function CloseButton() {
  const { t } = useTranslation();
  return (
    <Pressable accessibilityRole="button" hitSlop={12} onPress={() => router.back()}>
      <ThemedText>{t('common.close')}</ThemedText>
    </Pressable>
  );
}

const modalOptions = {
  presentation: 'modal',
  headerLeft: Platform.OS === 'ios' ? () => <CloseButton /> : undefined,
} as const;

export default function AppLayout() {
  const { t } = useTranslation();
  useDriverTrackingSync();
  useDefaultServices();
  usePushNotifications();

  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="profile-edit" options={{ presentation: 'modal', headerShown: false }} />
      <Stack.Screen name="vehicle" options={{ ...modalOptions, title: t('vehicle.title') }} />
      <Stack.Screen name="car" options={{ title: t('car.title') }} />
      <Stack.Screen name="order/[id]/index" options={{ title: t('order.title') }} />
      <Stack.Screen name="order/[id]/offer" options={{ ...modalOptions, title: t('offer.title') }} />
      <Stack.Screen name="user/[id]" options={{ ...modalOptions, title: t('passengerProfile.title') }} />
      <Stack.Screen name="ride/[id]/index" options={{ title: t('ride.title') }} />
      <Stack.Screen name="ride/[id]/chat" options={{ title: t('chat.title') }} />
      <Stack.Screen name="ride/[id]/cancel" options={{ ...modalOptions, title: t('stepBack.title') }} />
      <Stack.Screen name="ride/[id]/deliver" options={{ ...modalOptions, title: t('deliver.title') }} />
      <Stack.Screen name="ride/[id]/rate" options={{ ...modalOptions, title: t('rate.title') }} />
      <Stack.Screen name="my-rating" options={{ title: t('myRating.title') }} />
      {/* A modal too, so it opens on top of the passenger's profile. */}
      <Stack.Screen name="report" options={{ ...modalOptions, title: t('report.title') }} />
      <Stack.Screen name="blocked" options={{ title: t('block.listTitle') }} />
      <Stack.Screen name="delete-account" options={{ ...modalOptions, title: t('deleteAccount.title') }} />
    </Stack>
  );
}
