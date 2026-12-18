import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import type { Href } from 'expo-router';
import { Linking, Platform } from 'react-native';

import i18n from '@/i18n';
import { supabase } from '@/lib/supabase';

/**
 * Push notifications, client side (copied from the passenger app). The server
 * (the push_notifications and driver_push migrations and the send-push Edge
 * Function, all in ../MyFirstApp/supabase) decides who gets what; the app only
 * registers the device's Expo push token under app = 'drivers' and opens the
 * right screen when a notification is tapped.
 */

const TOKEN_KEY = 'etaxi.pushToken';
const PROMPT_DISMISSED_KEY = 'etaxi.pushPromptDismissed';

/**
 * Android channels, so the driver can mute one kind in the phone settings.
 * send-push puts requests nearby (new or open again) in `nearby`, chat
 * messages in `chat`, the rest (offers, rides, reminders) in `rides`.
 */
const CHANNELS = { nearby: 'nearby', rides: 'rides', chat: 'chat' } as const;

/** Why push cannot work in this build, or `ok`. */
export type PushSupport = 'ok' | 'expo_go' | 'simulator' | 'no_project' | 'web';

function projectId(): string | undefined {
  return Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
}

export function pushSupport(): PushSupport {
  if (Platform.OS === 'web') return 'web';
  // Remote push is not part of Expo Go: it needs a development or store build.
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return 'expo_go';
  if (!Device.isDevice) return 'simulator';
  if (!projectId()) return 'no_project';
  return 'ok';
}

// ---------------------------------------------------------------------------
// Opening the right screen
// ---------------------------------------------------------------------------
type PushData = { kind?: unknown; rideId?: unknown };

/** Notifications about a request the driver has not got (yet): its order screen shows it and the offer. */
const ORDER_KINDS = new Set(['ride_nearby', 'ride_reopened', 'passenger_counter', 'offer_rejected', 'offer_closed']);

/** The screen a notification belongs to, as a path and as an Expo Router href. */
export function notificationTarget(data: PushData | undefined): { path: string; href: Href } | null {
  const rideId = data?.rideId;
  if (typeof rideId !== 'string' || !/^[0-9a-f-]{36}$/i.test(rideId)) return null;
  if (data?.kind === 'message') {
    return { path: `/ride/${rideId}/chat`, href: { pathname: '/ride/[id]/chat', params: { id: rideId } } };
  }
  if (typeof data?.kind === 'string' && ORDER_KINDS.has(data.kind)) {
    return { path: `/order/${rideId}`, href: { pathname: '/order/[id]', params: { id: rideId } } };
  }
  // offer_accepted, passenger_cancelled, ride_reminder: the ride itself.
  return { path: `/ride/${rideId}`, href: { pathname: '/ride/[id]', params: { id: rideId } } };
}

// The screen on top right now, kept up to date by the root layout.
let currentPath: string | null = null;
export function setCurrentPath(path: string) {
  currentPath = path;
}

// While the app is open, a notification about the screen the driver is
// already looking at is dropped: that screen updates live anyway.
if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const target = notificationTarget(notification.request.content.data as PushData);
      const show = !target || target.path !== currentPath;
      return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: show, shouldSetBadge: false };
    },
  });
}

// ---------------------------------------------------------------------------
// Channels, permission, token
// ---------------------------------------------------------------------------

/** Android needs a channel before it shows the permission prompt or gives a token. */
async function ensureChannels() {
  if (Platform.OS !== 'android') return;
  await Promise.all([
    Notifications.setNotificationChannelAsync(CHANNELS.nearby, {
      name: i18n.t('notifications.channelNearby'),
      importance: AndroidImportance.HIGH,
    }),
    Notifications.setNotificationChannelAsync(CHANNELS.rides, {
      name: i18n.t('notifications.channelRides'),
      importance: AndroidImportance.HIGH,
    }),
    Notifications.setNotificationChannelAsync(CHANNELS.chat, {
      name: i18n.t('notifications.channelChat'),
      importance: AndroidImportance.HIGH,
    }),
  ]);
}

export type PushPermission = {
  granted: boolean;
  /** False once the system will no longer show the prompt: only the phone settings can change it. */
  canAskAgain: boolean;
};

function toPermission(status: Notifications.NotificationPermissionsStatus): PushPermission {
  const provisional = status.ios?.status === IosAuthorizationStatus.PROVISIONAL;
  return { granted: status.granted || provisional, canAskAgain: status.canAskAgain };
}

export const pushPermissionKey = ['push-permission'] as const;

/** Rechecked whenever the app comes back to the foreground: the user may have changed it in settings. */
export function usePushPermission() {
  return useQuery({
    queryKey: pushPermissionKey,
    enabled: pushSupport() === 'ok',
    staleTime: 0,
    queryFn: async () => toPermission(await Notifications.getPermissionsAsync()),
  });
}

// The device (FCM/APNs) token last saved for this user, and the registration under way.
let registeredDeviceToken: string | null = null;
let registration: Promise<void> | null = null;

async function register() {
  const { data } = await supabase.auth.getSession();
  if (!data.session) return;
  await ensureChannels();
  const devicePushToken = await Notifications.getDevicePushTokenAsync();
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: projectId(), devicePushToken });
  const { error } = await supabase.rpc('register_push_token', {
    p_token: token,
    p_platform: Platform.OS,
    p_app: 'drivers',
  });
  if (error) throw error;
  registeredDeviceToken = String(devicePushToken.data);
  globalThis.localStorage?.setItem(TOKEN_KEY, token);
}

/**
 * Saves this device's token for the signed-in user (re-assigns it if another user had it).
 * Calls made while one is under way share it.
 */
export function registerPushToken(): Promise<void> {
  if (pushSupport() !== 'ok') return Promise.resolve();
  registration ??= register().finally(() => {
    registration = null;
  });
  return registration;
}

/**
 * For addPushTokenListener. On Android, fetching the token also fires that
 * listener with the same token: re-registering on it would loop forever.
 */
export function onDevicePushTokenChanged(token: Notifications.DevicePushToken): Promise<void> {
  if (registration || String(token.data) === registeredDeviceToken) return Promise.resolve();
  return registerPushToken();
}

/** Before signing out: this device must stop getting the user's notifications. */
export async function unregisterPushToken() {
  // A registration finishing after the delete would put the token back.
  await registration?.catch(() => undefined);
  registeredDeviceToken = null;
  const token = globalThis.localStorage?.getItem(TOKEN_KEY);
  if (!token) return;
  const { error } = await supabase.from('push_tokens').delete().eq('token', token);
  if (error) throw error;
  globalThis.localStorage?.removeItem(TOKEN_KEY);
}

/**
 * Asks for permission (or opens the phone settings when the system no longer
 * asks) and registers the token. Resolves to whether notifications are on.
 */
export function useEnablePush() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<boolean> => {
      await ensureChannels();
      const current = toPermission(await Notifications.getPermissionsAsync());
      if (!current.granted && !current.canAskAgain) {
        await Linking.openSettings();
        return false;
      }
      const result = current.granted ? current : toPermission(await Notifications.requestPermissionsAsync());
      if (result.granted) await registerPushToken();
      return result.granted;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: pushPermissionKey }),
  });
}

// ---------------------------------------------------------------------------
// The "turn on notifications" card on the orders tab
// ---------------------------------------------------------------------------
export function isPushPromptDismissed(): boolean {
  return globalThis.localStorage?.getItem(PROMPT_DISMISSED_KEY) === '1';
}

export function dismissPushPrompt() {
  globalThis.localStorage?.setItem(PROMPT_DISMISSED_KEY, '1');
}
