import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

import type { LatLng } from '@/lib/routing';

function coords(p: LatLng) {
  return `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;
}

/**
 * The passenger's route, pickup → destination, by car in Google Maps: the app
 * when it is installed (Android, iOS), the website otherwise. There the driver
 * can zoom, turn the map and see the streets.
 */
export function googleMapsRouteUrl(from: LatLng, to: LatLng) {
  return `https://www.google.com/maps/dir/?api=1&origin=${coords(from)}&destination=${coords(to)}&travelmode=driving`;
}

export async function openRouteInGoogleMaps(from: LatLng, to: LatLng) {
  try {
    await Linking.openURL(googleMapsRouteUrl(from, to));
  } catch {
    throw new Error('maps_failed');
  }
}

export type NavigationApp = 'google' | 'waze' | 'apple';

/** The apps the driver can navigate with on this phone: Apple Maps only on iOS. */
export const NAVIGATION_APPS: readonly NavigationApp[] =
  Platform.OS === 'ios' ? ['apple', 'google', 'waze'] : ['google', 'waze'];

/**
 * Turn-by-turn directions by car to `to`, from where the phone is. Universal
 * links: they open the app when it is installed, the website otherwise.
 */
export function navigationUrl(app: NavigationApp, to: LatLng) {
  const point = coords(to);
  switch (app) {
    case 'google':
      return `https://www.google.com/maps/dir/?api=1&destination=${point}&travelmode=driving&dir_action=navigate`;
    case 'waze':
      return `https://waze.com/ul?ll=${point}&navigate=yes`;
    case 'apple':
      return `https://maps.apple.com/?daddr=${point}&dirflg=d`;
  }
}

export async function openNavigation(app: NavigationApp, to: LatLng) {
  try {
    await Linking.openURL(navigationUrl(app, to));
  } catch {
    throw new Error('maps_failed');
  }
}
