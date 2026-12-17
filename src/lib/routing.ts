/**
 * Road route between two points through Geoapify Routing (same key and daily
 * quota as the address search: one request per route). Only draws the line on
 * the map; the price hint still uses the straight distance × 1.3.
 */
const ROUTING_URL = 'https://api.geoapify.com/v1/routing';
const API_KEY = process.env.EXPO_PUBLIC_GEOAPIFY_KEY;
const TIMEOUT_MS = 8000;

export type LatLng = { lat: number; lng: number };

export type RoadRoute = {
  /** The line along the roads, from the first point to the second. */
  points: LatLng[];
  distanceM: number;
  durationS: number;
};

type RoutingResponse = {
  features?: {
    // A MultiLineString: one line per leg, each point is [lon, lat].
    geometry?: { coordinates?: [number, number][][] };
    properties?: { distance?: number; time?: number };
  }[];
};

/** Rejects when there is no key, no road between the points or no network. */
export async function fetchRoadRoute(from: LatLng, to: LatLng, signal?: AbortSignal): Promise<RoadRoute> {
  if (!API_KEY) throw new Error('routing_no_key');

  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal?.addEventListener('abort', cancel);
  const timer = setTimeout(cancel, TIMEOUT_MS);

  try {
    const waypoints = `${from.lat},${from.lng}|${to.lat},${to.lng}`;
    const response = await fetch(
      `${ROUTING_URL}?waypoints=${encodeURIComponent(waypoints)}&mode=drive&apiKey=${API_KEY}`,
      { signal: controller.signal },
    );
    if (!response.ok) {
      if (__DEV__) console.warn('[routing] HTTP', response.status, await response.text().catch(() => ''));
      throw new Error('routing_failed');
    }
    const body = (await response.json()) as RoutingResponse;
    const feature = body.features?.[0];
    const points = (feature?.geometry?.coordinates ?? []).flat().map(([lng, lat]) => ({ lat, lng }));
    if (points.length < 2) throw new Error('routing_failed');
    return {
      points,
      distanceM: feature?.properties?.distance ?? 0,
      durationS: feature?.properties?.time ?? 0,
    };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}
