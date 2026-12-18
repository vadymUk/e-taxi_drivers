import * as Notifications from 'expo-notifications';
import { router, usePathname } from 'expo-router';
import { useEffect } from 'react';

import {
  notificationTarget,
  onDevicePushTokenChanged,
  pushSupport,
  registerPushToken,
  setCurrentPath,
  usePushPermission,
} from '@/features/notifications/push';

/** Tells the foreground handler which screen is open, so it can skip notifications about it. */
export function useTrackCurrentPath() {
  const pathname = usePathname();
  useEffect(() => {
    setCurrentPath(pathname);
  }, [pathname]);
}

/**
 * For the signed-in part of the app: keeps this device's token registered
 * while notifications are allowed, and opens the screen of a tapped
 * notification (also when the tap launched the app).
 */
export function usePushNotifications() {
  const supported = pushSupport() === 'ok';
  const granted = usePushPermission().data?.granted ?? false;

  useEffect(() => {
    if (!supported || !granted) return;
    // On every start: the token may have changed, or another user may have used this phone.
    registerPushToken().catch((error: unknown) => console.warn('Push token registration failed', error));
    const subscription = Notifications.addPushTokenListener((token) => {
      onDevicePushTokenChanged(token).catch((error: unknown) => console.warn('Push token registration failed', error));
    });
    return () => subscription.remove();
  }, [supported, granted]);

  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    Notifications.clearLastNotificationResponse();
    const target = notificationTarget(response.notification.request.content.data);
    if (target) router.push(target.href);
  }, [response]);
}
