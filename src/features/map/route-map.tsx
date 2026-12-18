import { useQuery } from '@tanstack/react-query';
import { useImage } from 'expo-image';
import { AppleMaps, GoogleMaps } from 'expo-maps';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';

import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { fetchRoadRoute, type LatLng } from '@/lib/routing';

import { fitCamera } from './camera';

const ROUTE_COLOR = '#2F6FED';
const ROUTE_WIDTH = 5;

// Same picture on both ends of the route on Android; iOS draws SF Symbol balloons.
const ICONS = {
  pickup: require('@/assets/images/map/pickup.png'),
  dropoff: require('@/assets/images/map/dropoff.png'),
  driver: require('@/assets/images/map/driver.png'),
};
const CENTER = { x: 0.5, y: 0.5 };

/** Rounded so that small GPS jitter does not ask for the route again. */
const key = (p: LatLng) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;

/**
 * The road route between two points. Cached for the session: the same pair
 * never costs a second Geoapify request.
 */
export function useRoadRoute(from: LatLng | null, to: LatLng | null) {
  return useQuery({
    queryKey: ['road-route', from && key(from), to && key(to)],
    queryFn: ({ signal }) => fetchRoadRoute(from!, to!, signal),
    enabled: !!from && !!to,
    staleTime: Infinity,
    gcTime: 60 * 60_000,
    retry: 1,
  });
}

type RouteMapProps = {
  pickup: LatLng | null;
  dropoff: LatLng | null;
  /** Live driver position, when there is one. */
  driver?: LatLng | null;
  /** Points the camera keeps in view; defaults to every point on the map. */
  focus?: LatLng[];
  style?: StyleProp<ViewStyle>;
};

/**
 * A picture of the route: pickup, destination, the road between them and the
 * driver. It does not take touches (it sits in scrolling screens); the camera
 * follows the points instead.
 */
export function RouteMap({ pickup, dropoff, driver, focus, style }: RouteMapProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const route = useRoadRoute(pickup, dropoff);
  const pickupIcon = useImage(ICONS.pickup);
  const dropoffIcon = useImage(ICONS.dropoff);
  const driverIcon = useImage(ICONS.driver);

  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return null;

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (!size || size.width !== width || size.height !== height) setSize({ width, height });
  };

  // Until the road route arrives nothing is drawn; if it fails, a straight line.
  const line = route.data?.points ?? (route.isError && pickup && dropoff ? [pickup, dropoff] : null);
  const all = [pickup, dropoff, driver].filter((p): p is LatLng => !!p);
  const camera = size ? fitCamera(focus?.length ? focus : all, size, Platform.OS) : undefined;
  const toCoordinates = (p: LatLng) => ({ latitude: p.lat, longitude: p.lng });
  const polylines = line ? [{ id: 'route', coordinates: line.map(toCoordinates), color: ROUTE_COLOR, width: ROUTE_WIDTH }] : [];

  let map: React.ReactNode = null;
  if (camera && Platform.OS === 'android') {
    const markers: GoogleMaps.Marker[] = [];
    if (pickup) markers.push({ id: 'pickup', coordinates: toCoordinates(pickup), icon: pickupIcon ?? undefined, anchor: CENTER });
    if (dropoff) markers.push({ id: 'dropoff', coordinates: toCoordinates(dropoff), icon: dropoffIcon ?? undefined, anchor: CENTER });
    if (driver) markers.push({ id: 'driver', coordinates: toCoordinates(driver), icon: driverIcon ?? undefined, anchor: CENTER, zIndex: 1 });
    map = (
      <GoogleMaps.View
        style={StyleSheet.absoluteFill}
        cameraPosition={camera}
        markers={markers}
        polylines={polylines}
        colorScheme={GoogleMaps.MapColorScheme.FOLLOW_SYSTEM}
        properties={{ isBuildingEnabled: false, isIndoorEnabled: false }}
        uiSettings={{
          compassEnabled: false,
          mapToolbarEnabled: false,
          myLocationButtonEnabled: false,
          zoomControlsEnabled: false,
          indoorLevelPickerEnabled: false,
        }}
      />
    );
  } else if (camera) {
    const markers: AppleMaps.Marker[] = [];
    if (pickup) markers.push({ id: 'pickup', coordinates: toCoordinates(pickup), systemImage: 'figure.wave', tintColor: theme.success });
    if (dropoff) markers.push({ id: 'dropoff', coordinates: toCoordinates(dropoff), systemImage: 'flag.checkered', tintColor: '#1C1C1E' });
    if (driver) markers.push({ id: 'driver', coordinates: toCoordinates(driver), systemImage: 'car.fill', tintColor: theme.tint });
    map = (
      <AppleMaps.View
        style={StyleSheet.absoluteFill}
        cameraPosition={camera}
        markers={markers}
        polylines={polylines}
        uiSettings={{ compassEnabled: false, myLocationButtonEnabled: false, scaleBarEnabled: false, togglePitchEnabled: false }}
      />
    );
  }

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('map.label')}
      onLayout={onLayout}
      style={[styles.box, { pointerEvents: 'none', backgroundColor: theme.backgroundElement, borderColor: theme.border }, style]}>
      {map}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    height: 220,
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
});
