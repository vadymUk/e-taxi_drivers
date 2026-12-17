/**
 * Address search and reverse geocoding through Geoapify (OpenStreetMap data).
 *
 * The free plan allows 3,000 requests a day and requires the attribution
 * "Powered by Geoapify" next to the results. Everything that talks to the
 * geocoder lives in this file, so switching providers only touches it.
 */
import type { Language } from '@/i18n';

const GEOCODER_URL = 'https://api.geoapify.com/v1/geocode';
const API_KEY = process.env.EXPO_PUBLIC_GEOAPIFY_KEY;

/** Europe, Ukraine included: lon1,lat1,lon2,lat2. Keeps results out of other continents. */
const SEARCH_AREA = 'rect:-25,34,45,72';

/** A slow geocoder must not leave the passenger waiting on a spinner. */
const TIMEOUT_MS = 8000;

export type Place = {
  /** Full single-line address stored with the ride (max 300 chars in the DB). */
  address: string;
  lat: number;
  lng: number;
};

export type PlaceSuggestion = Place & {
  id: string;
  /** First line: name of the place or street and house number. */
  title: string;
  /** Second line: city, region, country. */
  subtitle: string;
};

type GeoapifyProperties = {
  place_id?: string;
  result_type?: string;
  rank?: { confidence?: number };
  lat?: number;
  lon?: number;
  formatted?: string;
  address_line1?: string;
  address_line2?: string;
};

type GeoapifyFeature = {
  geometry?: { coordinates?: [number, number] };
  properties?: GeoapifyProperties;
};

/** Parts of a settlement: listed after whole towns that match equally well. */
const AREA_TYPES = new Set(['suburb', 'district', 'county', 'state']);

/**
 * Geoapify weighs distance more than how well the name matches, so a similar
 * name nearby can come before the exact one. Re-sort: exact matches first,
 * then towns before parts of towns; otherwise keep Geoapify's order.
 */
function byMatchQuality(features: GeoapifyFeature[]): GeoapifyFeature[] {
  return features
    .map((feature, index) => ({ feature, index, p: feature.properties ?? {} }))
    .sort(
      (a, b) =>
        (b.p.rank?.confidence ?? 0) - (a.p.rank?.confidence ?? 0) ||
        Number(AREA_TYPES.has(a.p.result_type ?? '')) - Number(AREA_TYPES.has(b.p.result_type ?? '')) ||
        a.index - b.index,
    )
    .map(({ feature }) => feature);
}

function toPlace(feature: GeoapifyFeature): PlaceSuggestion | null {
  const p = feature.properties ?? {};
  const lat = p.lat ?? feature.geometry?.coordinates?.[1];
  const lng = p.lon ?? feature.geometry?.coordinates?.[0];
  const title = p.address_line1?.trim() || p.formatted?.trim();
  if (lat === undefined || lng === undefined || !title) return null;

  return {
    id: p.place_id ?? `${lat},${lng}`,
    title,
    subtitle: p.address_line2?.trim() ?? '',
    address: (p.formatted?.trim() || title).slice(0, 300),
    lat,
    lng,
  };
}

/**
 * Fetches with a timeout. Network failures, timeouts and bad responses all
 * become `geocoding_failed`, which `errorMessage` translates; a cancel from
 * React Query (the passenger kept typing) is passed through unchanged.
 */
async function request(path: string, params: Record<string, string | undefined>, signal?: AbortSignal) {
  if (!API_KEY) {
    if (__DEV__) console.warn('[geocoding] EXPO_PUBLIC_GEOAPIFY_KEY is missing in .env.local');
    throw new Error('geocoding_no_key');
  }

  const query = Object.entries({ ...params, apiKey: API_KEY })
    .filter((entry): entry is [string, string] => entry[1] !== undefined)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join('&');

  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal?.addEventListener('abort', cancel);
  const timer = setTimeout(cancel, TIMEOUT_MS);

  try {
    const response = await fetch(`${GEOCODER_URL}${path}?${query}`, { signal: controller.signal });
    if (!response.ok) {
      if (__DEV__) console.warn('[geocoding] HTTP', response.status, await response.text().catch(() => ''));
      throw new Error('geocoding_failed');
    }
    const body = (await response.json()) as { features?: GeoapifyFeature[] };
    const places = byMatchQuality(body.features ?? []).map(toPlace).filter((p): p is PlaceSuggestion => !!p);
    // The same address can come back twice (e.g. a building and an amenity in it).
    return places.filter((place, i) => places.findIndex((other) => other.address === place.address) === i);
  } catch (error) {
    if (signal?.aborted) throw error;
    if (error instanceof Error && error.message === 'geocoding_failed') throw error;
    if (__DEV__) console.warn('[geocoding]', error);
    throw new Error('geocoding_failed');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}

export function searchPlaces(
  text: string,
  options: { language: Language; near?: { lat: number; lng: number } | null; signal?: AbortSignal },
): Promise<PlaceSuggestion[]> {
  return request(
    '/autocomplete',
    {
      text: text.trim(),
      lang: options.language,
      limit: '8',
      filter: SEARCH_AREA,
      bias: options.near ? `proximity:${options.near.lng},${options.near.lat}` : undefined,
    },
    options.signal,
  );
}

export async function reverseGeocode(
  lat: number,
  lng: number,
  options: { language: Language; signal?: AbortSignal },
): Promise<PlaceSuggestion | null> {
  const places = await request(
    '/reverse',
    { lat: String(lat), lon: String(lng), lang: options.language, limit: '1' },
    options.signal,
  );
  return places[0] ?? null;
}
