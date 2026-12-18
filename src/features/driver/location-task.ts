import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { Colors } from '@/constants/theme';
import i18n from '@/i18n';
import { supabase } from '@/lib/supabase';

/**
 * Background location while the driver is online.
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

/** Online: at most every ~15 s or 50 m (plan, stage 3). */
const ONLINE_INTERVAL_MS = 15_000;
const ONLINE_DISTANCE_M = 50;

type LocationTaskData = { locations?: Location.LocationObject[] };

if (Platform.OS !== 'web') {
  TaskManager.defineTask<LocationTaskData>(DRIVER_LOCATION_TASK, async ({ data, error }) => {
    if (error) {
      console.warn('[driver-location]', error.message);
      return;
    }
    const latest = data?.locations?.at(-1);
    if (latest) await saveDriverLocation(latest);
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

export type TrackingStartResult = 'started' | 'permission_denied' | 'services_off' | 'unsupported';

/**
 * Starts the background location updates if they are not running yet.
 * `prompt`: ask for the location permission if it can still be asked; without
 * it (restoring after a restart) a missing permission just reports
 * `permission_denied`.
 */
export async function startDriverTracking({ prompt }: { prompt: boolean }): Promise<TrackingStartResult> {
  if (Platform.OS === 'web') return 'unsupported';
  if (!(await Location.hasServicesEnabledAsync())) return 'services_off';

  let permission = await Location.getForegroundPermissionsAsync();
  if (!permission.granted && prompt && permission.canAskAgain) {
    permission = await Location.requestForegroundPermissionsAsync();
  }
  if (!permission.granted) return 'permission_denied';

  if (!(await Location.hasStartedLocationUpdatesAsync(DRIVER_LOCATION_TASK))) {
    await Location.startLocationUpdatesAsync(DRIVER_LOCATION_TASK, {
      accuracy: Location.Accuracy.High,
      timeInterval: ONLINE_INTERVAL_MS,
      distanceInterval: ONLINE_DISTANCE_M,
      deferredUpdatesInterval: ONLINE_INTERVAL_MS,
      activityType: Location.ActivityType.AutomotiveNavigation,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: i18n.t('tracking.notificationTitle'),
        notificationBody: i18n.t('tracking.notificationBody'),
        notificationColor: Colors.light.tint,
        killServiceOnDestroy: false,
      },
    });
  }

  // Send a first position right away instead of waiting for the first update.
  Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })
    .then(saveDriverLocation)
    .catch((e: unknown) => console.warn('[driver-location] first position failed', e));

  return 'started';
}

export async function stopDriverTracking() {
  if (Platform.OS === 'web') return;
  if (await Location.hasStartedLocationUpdatesAsync(DRIVER_LOCATION_TASK)) {
    await Location.stopLocationUpdatesAsync(DRIVER_LOCATION_TASK);
  }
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
