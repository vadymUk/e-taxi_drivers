import * as Linking from 'expo-linking';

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
