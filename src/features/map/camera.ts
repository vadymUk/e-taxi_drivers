import type { LatLng } from '@/lib/routing';

export type MapCamera = { coordinates: { latitude: number; longitude: number }; zoom: number };

/** Zoom used for a single point: a few streets around it. */
const SINGLE_POINT_ZOOM = 15;
const MIN_ZOOM = 3;
const MAX_ZOOM = 16;

/** Web Mercator, as both Google Maps and Apple Maps draw the world: 0..1 on each axis. */
const toX = (lng: number) => (lng + 180) / 360;
function toY(lat: number) {
  const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
}
const fromX = (x: number) => x * 360 - 180;
const fromY = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

const round = (value: number, digits: number) => Number(value.toFixed(digits));

/**
 * The camera that shows every point with `padding` (dp) to spare. expo-maps
 * takes only a centre and a zoom, so the bounds are converted here.
 *
 * Google Maps: at zoom z the world is 256·2^z dp wide. Apple Maps (expo-maps
 * on iOS) turns zoom into a region 360/2^z degrees wide, whatever the view size.
 */
export function fitCamera(
  points: LatLng[],
  size: { width: number; height: number },
  platform: 'android' | 'ios',
  padding = 40,
): MapCamera | undefined {
  if (points.length === 0) return undefined;

  const xs = points.map((p) => toX(p.lng));
  const ys = points.map((p) => toY(p.lat));
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const center = { latitude: round(fromY((minY + maxY) / 2), 6), longitude: round(fromX((minX + maxX) / 2), 6) };

  const spanX = maxX - minX;
  const spanY = maxY - minY;
  if (spanX < 1e-7 && spanY < 1e-7) return { coordinates: center, zoom: SINGLE_POINT_ZOOM };

  let zoom: number;
  if (platform === 'android') {
    const width = Math.max(1, size.width - 2 * padding);
    const height = Math.max(1, size.height - 2 * padding);
    zoom = Math.log2(Math.min(width / (256 * Math.max(spanX, 1e-9)), height / (256 * Math.max(spanY, 1e-9))));
  } else {
    // MapKit fits the whole region into the view; leave about a third for padding.
    const lats = points.map((p) => p.lat);
    const spanDeg = Math.max(spanX * 360, Math.max(...lats) - Math.min(...lats)) * 1.35;
    zoom = Math.log2(360 / spanDeg);
  }

  return { coordinates: center, zoom: round(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom)), 2) };
}
