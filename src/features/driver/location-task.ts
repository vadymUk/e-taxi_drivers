import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { AppState, Platform } from 'react-native';

import { Colors } from '@/constants/theme';
import i18n from '@/i18n';
import { supabase } from '@/lib/supabase';
import type { RideStatus } from '@/types/database';

/**
 * Background location while the driver is online or on a ride.
 *
 * Android runs it as a foreground service with a permanent notification, which
 * needs only the "while using the app" permission, as long as it is started
 * while the app is open. iOS keeps it running in the background with the
 * blue location indicator; with "Always" it can also resume after iOS closed
 * the app.
 *
 * This file must be imported from the root layout: the task has to be defined
 * when the JS starts, also when the OS wakes the app only to deliver locations.
 */
export const DRIVER_LOCATION_TASK = 'driver-location';

/**
 * Ride statuses in which the passenger sees the driver on the map (RLS), so
 * the position is sent more often, also when the driver is not online.
 */
export const TRACKED_RIDE_STATUSES = [
  'driver_en_route',
  'driver_arrived',
  'in_progress',
] as const satisfies readonly RideStatus[];

/** `online`: every ~15 s / 50 m (stage 3). `ride`: every ~5 s / 20 m (stage 7). */
export type TrackingMode = 'online' | 'ride';

const MODES = {
  online: { intervalMs: 15_000, distanceM: 50, accuracy: Location.Accuracy.High },
  ride: { intervalMs: 5_000, distanceM: 20, accuracy: Location.Accuracy.BestForNavigation },
} as const;

/** The mode the updates were last started with in this JS run; unknown after a restart. */
let currentMode: TrackingMode | null = null;

/** In the background: how often to ask the server whether the updates are still needed. */
const BACKGROUND_CHECK_MS = 60_000;
let lastBackgroundCheck = 0;

type LocationTaskData = { locations?: Location.LocationObject[] };

if (Platform.OS !== 'web') {
  TaskManager.defineTask<LocationTaskData>(DRIVER_LOCATION_TASK, async ({ data, error }) => {
    if (error) {
      console.warn('[driver-location]', error.message);
      return;
    }
    const latest = data?.locations?.at(-1);
    if (latest) await saveDriverLocation(latest);
    await stopIfNoLongerNeeded();
  });
}

/** Writes the driver's position to driver_locations (one row per driver). */
export async function saveDriverLocation(location: Location.LocationObject) {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) {
    // Signed out while the updates were still running: stop them.
    await stopDriverTracking();
    return;
  }
  const { latitude, longitude, heading, speed } = location.coords;
  const { error } = await supabase.from('driver_locations').upsert({
    driver_id: session.user.id,
    lat: latitude,
    lng: longitude,
    // The OS reports -1 / null when it does not know.
    heading: heading != null && heading >= 0 ? heading : null,
    speed: speed != null && speed >= 0 ? speed : null,
  });
  if (error) console.warn('[driver-location] save failed', error.message);
}

/**
 * While the app is in the background the screens cannot react: the passenger
 * may cancel the ride while the driver is in the navigator. Once a minute ask
 * the server; with no ride to track and the driver offline, stop and forget
 * the position. (Slowing down from `ride` to `online` waits until the app is
 * opened: Android may refuse to restart a foreground service from the background.)
 */
async function stopIfNoLongerNeeded() {
  if (AppState.currentState === 'active') return; // useDriverTrackingSync handles it
  const now = Date.now();
  if (now - lastBackgroundCheck < BACKGROUND_CHECK_MS) return;
  lastBackgroundCheck = now;

  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return;
  const userId = session.user.id;
  try {
    const [settings, ride] = await Promise.all([
      supabase.from('driver_settings').select('is_online').eq('driver_id', userId).maybeSingle(),
      fetchTrackedRide(userId),
    ]);
    if (settings.error) return; // no answer: keep going, try again in a minute
    if (!settings.data?.is_online && !ride) {
      await stopDriverTracking();
      await forgetDriverLocation(userId);
    }
  } catch {
    // Offline or the server did not answer: keep going, try again in a minute.
  }
}

/** The driver's ride in which the passenger follows the driver, if there is one (null = none, throws on error). */
export async function fetchTrackedRide(userId: string) {
  const { data, error } = await supabase
    .from('rides')
    .select('id, status')
    .eq('driver_id', userId)
    .in('status', TRACKED_RIDE_STATUSES)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** Deletes the driver's last position: nobody needs it once the driver is offline with no ride. */
export async function forgetDriverLocation(userId: string) {
  const { error } = await supabase.from('driver_locations').delete().eq('driver_id', userId);
  if (error) console.warn('[driver-location] delete failed', error.message);
}

export type TrackingStartResult = 'started' | 'permission_denied' | 'services_off' | 'unsupported';

/**
 * Starts the background location updates in the given mode, or switches the
 * running updates to it (calling start again updates the options).
 * `prompt`: ask for the location permission if it can still be asked; without
 * it (restoring after a restart) a missing permission just reports
 * `permission_denied`.
 */
export async function startDriverTracking({
  prompt,
  mode,
}: {
  prompt: boolean;
  mode: TrackingMode;
}): Promise<TrackingStartResult> {
  if (Platform.OS === 'web') return 'unsupported';
  if (!(await Location.hasServicesEnabledAsync())) return 'services_off';

  let permission = await Location.getForegroundPermissionsAsync();
  if (!permission.granted && prompt && permission.canAskAgain) {
    permission = await Location.requestForegroundPermissionsAsync();
  }
  if (!permission.granted) return 'permission_denied';

  const running = await Location.hasStartedLocationUpdatesAsync(DRIVER_LOCATION_TASK);
  if (!running || currentMode !== mode) {
    const { intervalMs, distanceM, accuracy } = MODES[mode];
    await Location.startLocationUpdatesAsync(DRIVER_LOCATION_TASK, {
      accuracy,
      timeInterval: intervalMs,
      distanceInterval: distanceM,
      deferredUpdatesInterval: intervalMs,
      activityType: Location.ActivityType.AutomotiveNavigation,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: i18n.t(mode === 'ride' ? 'tracking.rideTitle' : 'tracking.notificationTitle'),
        notificationBody: i18n.t(mode === 'ride' ? 'tracking.rideBody' : 'tracking.notificationBody'),
        notificationColor: Colors.light.tint,
        killServiceOnDestroy: false,
      },
    });
    currentMode = mode;
  }

  if (!running) {
    // Send a first position right away instead of waiting for the first update.
    Location.getCurrentPositionAsync({ accuracy: MODES[mode].accuracy })
      .then(saveDriverLocation)
      .catch((e: unknown) => console.warn('[driver-location] first position failed', e));
  }

  return 'started';
}

/** Stops the updates. Returns whether they were running. */
export async function stopDriverTracking(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  currentMode = null;
  if (await Location.hasStartedLocationUpdatesAsync(DRIVER_LOCATION_TASK)) {
    await Location.stopLocationUpdatesAsync(DRIVER_LOCATION_TASK);
    return true;
  }
  return false;
}

export async function isDriverTrackingStarted(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  return Location.hasStartedLocationUpdatesAsync(DRIVER_LOCATION_TASK);
}

/** Sign-out: stop sending the position and go offline while still signed in. */
export async function goOfflineBeforeSignOut() {
  await stopDriverTracking();
  const { error } = await supabase.rpc('set_driver_online', { p_online: false });
  if (error) throw error;
}
