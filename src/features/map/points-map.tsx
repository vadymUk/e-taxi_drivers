import { useImage } from 'expo-image';
import { AppleMaps, GoogleMaps } from 'expo-maps';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { LatLng } from '@/lib/routing';

import { fitCamera, type MapCamera } from './camera';

const ICONS = {
  order: require('@/assets/images/map/order.png'),
  orderSelected: require('@/assets/images/map/order-selected.png'),
  offer: require('@/assets/images/map/order-offer.png'),
  offerSelected: require('@/assets/images/map/order-offer-selected.png'),
  pickup: require('@/assets/images/map/pickup.png'),
  dropoff: require('@/assets/images/map/dropoff.png'),
  driver: require('@/assets/images/map/driver.png'),
};
const CENTER = { x: 0.5, y: 0.5 };
const DRIVER_ID = 'me';
const CAMERA_PADDING = 48;
// The circle: the app's yellow, faint enough to read the map through it.
const CIRCLE_FILL = 'rgba(245, 176, 0, 0.08)';
const CIRCLE_LINE = 'rgba(245, 176, 0, 0.6)';

type Size = { width: number; height: number };

export type MapPoint = {
  id: string;
  at: LatLng;
  title: string;
  /** Android draws our picture, iOS a balloon with an SF Symbol. */
  icon: Exclude<keyof typeof ICONS, 'driver'>;
  systemImage: string;
  tintColor: string;
  zIndex?: number;
};

type PointsMapProps = {
  points: MapPoint[];
  driver: LatLng | null;
  circle?: { center: LatLng; radiusM: number };
  /** What the camera keeps in view. */
  cameraPoints: LatLng[];
  /** The camera fits again when this changes, unless the driver has moved the map. */
  cameraKey: string;
  /** A point was tapped; null: the map beside them. */
  onSelect: (id: string | null) => void;
  /**
   * The map takes a finger: true while one is on it. The screen scrolls, so it
   * stops scrolling meanwhile, or a vertical drag would move the page instead.
   */
  onTouching: (touching: boolean) => void;
  accessibilityLabel: string;
};

const cameraFor = (points: LatLng[], size: Size) =>
  fitCamera(points, size, Platform.OS === 'ios' ? 'ios' : 'android', CAMERA_PADDING);

/**
 * A map with points to tap and the driver, for scrolling screens.
 *
 * The camera keeps every camera point in view as points come and go, until the
 * driver moves the map by hand; from then on it stays where they put it. "Show
 * all" fits everything again and goes back to following.
 */
export function PointsMap({
  points,
  driver,
  circle,
  cameraPoints,
  cameraKey,
  onSelect,
  onTouching,
  accessibilityLabel,
}: PointsMapProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const window = useWindowDimensions();
  const [size, setSize] = useState<Size | null>(null);
  const [initialCamera, setInitialCamera] = useState<MapCamera | null>(null);
  const googleRef = useRef<GoogleMaps.MapView>(null);
  const appleRef = useRef<AppleMaps.MapView>(null);

  const icons = {
    order: useImage(ICONS.order),
    orderSelected: useImage(ICONS.orderSelected),
    offer: useImage(ICONS.offer),
    offerSelected: useImage(ICONS.offerSelected),
    pickup: useImage(ICONS.pickup),
    dropoff: useImage(ICONS.dropoff),
    driver: useImage(ICONS.driver),
  };

  // What "Show all" fits to: always the latest data.
  const latest = useRef({ cameraPoints, size });
  useEffect(() => {
    latest.current = { cameraPoints, size };
  });

  const fitAll = useCallback(() => {
    const { cameraPoints, size } = latest.current;
    if (!size) return;
    const camera = cameraFor(cameraPoints, size);
    if (!camera) return;
    // A move cut short by the next one rejects; nothing to do about it.
    if (Platform.OS === 'android') googleRef.current?.setCameraPosition({ ...camera, duration: 400 }).catch(() => {});
    else appleRef.current?.setCameraPosition(camera).catch(() => {});
  }, []);

  // Follow the points until the driver drags or zooms the map.
  const following = useRef(true);
  useEffect(() => {
    if (following.current) fitAll();
  }, [cameraKey, fitAll]);

  const showAll = () => {
    following.current = true;
    fitAll();
  };

  // Gone while a finger was on it (switched to the list, went offline): let the page scroll.
  useEffect(() => () => onTouching(false), [onTouching]);

  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return null;

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (size && size.width === width && size.height === height) return;
    setSize({ width, height });
    // The first camera; later moves go through fitAll, so the map is not rebuilt.
    if (!initialCamera) setInitialCamera(cameraFor(cameraPoints, { width, height }) ?? null);
  };

  const onTouchEnd = (event: GestureResponderEvent) => {
    if (event.nativeEvent.touches.length === 0) onTouching(false);
  };

  const select = (id: string | undefined) => onSelect(id && id !== DRIVER_ID ? id : null);
  const toCoordinates = (p: LatLng) => ({ latitude: p.lat, longitude: p.lng });
  const circles = circle
    ? [
        {
          id: 'circle',
          center: toCoordinates(circle.center),
          radius: circle.radiusM,
          color: CIRCLE_FILL,
          lineColor: CIRCLE_LINE,
          lineWidth: 2,
        },
      ]
    : [];

  let map: React.ReactNode = null;
  if (initialCamera && Platform.OS === 'android') {
    const markers: GoogleMaps.Marker[] = points.map((point) => ({
      id: point.id,
      coordinates: toCoordinates(point.at),
      title: point.title,
      showCallout: false,
      icon: icons[point.icon] ?? undefined,
      anchor: CENTER,
      zIndex: point.zIndex ?? 0,
    }));
    if (driver) {
      markers.push({
        id: DRIVER_ID,
        coordinates: toCoordinates(driver),
        showCallout: false,
        icon: icons.driver ?? undefined,
        anchor: CENTER,
        zIndex: 3,
      });
    }
    map = (
      <GoogleMaps.View
        ref={googleRef}
        style={StyleSheet.absoluteFill}
        cameraPosition={initialCamera}
        markers={markers}
        circles={circles}
        colorScheme={GoogleMaps.MapColorScheme.FOLLOW_SYSTEM}
        properties={{ isBuildingEnabled: false, isIndoorEnabled: false }}
        uiSettings={{
          compassEnabled: false,
          mapToolbarEnabled: false,
          myLocationButtonEnabled: false,
          zoomControlsEnabled: false,
          indoorLevelPickerEnabled: false,
          rotationGesturesEnabled: false,
          tiltGesturesEnabled: false,
        }}
        onMarkerClick={(marker) => select(marker.id)}
        onMapClick={() => onSelect(null)}
        // The circle covers most of the map and takes the taps inside it.
        onCircleClick={() => onSelect(null)}
      />
    );
  } else if (initialCamera) {
    const markers: AppleMaps.Marker[] = points.map((point) => ({
      id: point.id,
      coordinates: toCoordinates(point.at),
      title: point.title,
      systemImage: point.systemImage,
      tintColor: point.tintColor,
    }));
    if (driver) {
      markers.push({ id: DRIVER_ID, coordinates: toCoordinates(driver), systemImage: 'car.fill', tintColor: theme.tint });
    }
    map = (
      <AppleMaps.View
        ref={appleRef}
        style={StyleSheet.absoluteFill}
        cameraPosition={initialCamera}
        markers={markers}
        circles={circles}
        uiSettings={{ compassEnabled: false, myLocationButtonEnabled: false, scaleBarEnabled: false, togglePitchEnabled: false }}
        onMarkerClick={(marker) => select(marker.id)}
        onMapClick={() => onSelect(null)}
        // The circle covers most of the map and takes the taps inside it.
        onCircleClick={() => onSelect(null)}
      />
    );
  }

  return (
    <View
      onLayout={onLayout}
      onTouchStart={() => onTouching(true)}
      onTouchMove={() => {
        following.current = false;
      }}
      onTouchEnd={onTouchEnd}
      onTouchCancel={() => onTouching(false)}
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.map,
        {
          height: Math.round(Math.min(560, Math.max(320, window.height * 0.55))),
          backgroundColor: theme.backgroundElement,
          borderColor: theme.border,
        },
      ]}>
      {map}
      {map ? (
        <Pressable
          accessibilityRole="button"
          onPress={showAll}
          style={({ pressed }) => [
            styles.fitButton,
            { backgroundColor: theme.background, borderColor: theme.border },
            pressed && styles.pressed,
          ]}>
          <ThemedText type="smallBold">{t('orders.mapShowAll')}</ThemedText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  map: {
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  fitButton: {
    position: 'absolute',
    top: Spacing.two,
    right: Spacing.two,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  pressed: {
    opacity: 0.75,
  },
});
