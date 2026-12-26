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
import { fitCamera, type MapCamera } from '@/features/map/camera';
import { useTheme } from '@/hooks/use-theme';
import { useLanguage } from '@/i18n';
import { formatPrice } from '@/lib/format';
import type { LatLng } from '@/lib/routing';

import { myOfferState, type OpenOrder } from './api';
import { OrderCard } from './order-card';

const ICONS = {
  order: require('@/assets/images/map/order.png'),
  orderSelected: require('@/assets/images/map/order-selected.png'),
  offer: require('@/assets/images/map/order-offer.png'),
  offerSelected: require('@/assets/images/map/order-offer-selected.png'),
  driver: require('@/assets/images/map/driver.png'),
};
const CENTER = { x: 0.5, y: 0.5 };
const DRIVER_ID = 'me';
const CAMERA_PADDING = 48;
const KM_PER_DEGREE = 111.32;
// The search circle: the app's yellow, faint enough to read the map through it.
const RADIUS_FILL = 'rgba(245, 176, 0, 0.08)';
const RADIUS_LINE = 'rgba(245, 176, 0, 0.6)';
const SELECTED_TINT = '#1C1C1E';

type Size = { width: number; height: number };

type OrdersMapProps = {
  /** The driver's last shared position: the centre of the search. */
  position: LatLng;
  radiusKm: number;
  /** Open rides or parcels. */
  rides: OpenOrder[];
  /**
   * The map takes a finger: true while one is on it. The screen scrolls, so it
   * stops scrolling meanwhile, or a vertical drag would move the page instead.
   */
  onTouching: (touching: boolean) => void;
};

/** The edges of the search circle, so that an empty map still shows the whole radius. */
function circleBounds(center: LatLng, radiusKm: number): LatLng[] {
  const dLat = radiusKm / KM_PER_DEGREE;
  const dLng = radiusKm / (KM_PER_DEGREE * Math.max(0.01, Math.cos((center.lat * Math.PI) / 180)));
  return [
    { lat: center.lat + dLat, lng: center.lng },
    { lat: center.lat - dLat, lng: center.lng },
    { lat: center.lat, lng: center.lng + dLng },
    { lat: center.lat, lng: center.lng - dLng },
  ];
}

/** The driver and every request; with no requests, the whole search circle. */
function cameraFor(position: LatLng, radiusKm: number, rides: OpenOrder[], size: Size): MapCamera | undefined {
  const points =
    rides.length > 0
      ? [position, ...rides.map((ride) => ({ lat: ride.pickup_lat, lng: ride.pickup_lng }))]
      : circleBounds(position, radiusKm);
  return fitCamera(points, size, Platform.OS === 'ios' ? 'ios' : 'android', CAMERA_PADDING);
}

/**
 * Open requests nearby on a map: a point at each pickup (yellow when the
 * driver has an offer on it), the driver and the search circle. Tapping a
 * point shows the request's card under the map; the card opens the request.
 *
 * The camera keeps the driver and every request in view as requests come and
 * go, until the driver moves the map by hand; from then on it stays where they
 * put it. "Show all" fits everything again and goes back to following.
 */
export function OrdersMap({ position, radiusKm, rides, onTouching }: OrdersMapProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const language = useLanguage();
  const window = useWindowDimensions();
  const [size, setSize] = useState<Size | null>(null);
  const [initialCamera, setInitialCamera] = useState<MapCamera | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const googleRef = useRef<GoogleMaps.MapView>(null);
  const appleRef = useRef<AppleMaps.MapView>(null);

  const icons = {
    order: useImage(ICONS.order),
    orderSelected: useImage(ICONS.orderSelected),
    offer: useImage(ICONS.offer),
    offerSelected: useImage(ICONS.offerSelected),
    driver: useImage(ICONS.driver),
  };

  // What "Show all" fits to: always the latest data.
  const latest = useRef({ position, radiusKm, rides, size });
  useEffect(() => {
    latest.current = { position, radiusKm, rides, size };
  });

  const fitAll = useCallback(() => {
    const { position, radiusKm, rides, size } = latest.current;
    if (!size) return;
    const camera = cameraFor(position, radiusKm, rides, size);
    if (!camera) return;
    // A move cut short by the next one rejects; nothing to do about it.
    if (Platform.OS === 'android') googleRef.current?.setCameraPosition({ ...camera, duration: 400 }).catch(() => {});
    else appleRef.current?.setCameraPosition(camera).catch(() => {});
  }, []);

  // Follow the requests until the driver drags or zooms the map.
  const following = useRef(true);
  const ridesKey = rides
    .map((ride) => ride.id)
    .sort()
    .join(',');
  useEffect(() => {
    if (following.current) fitAll();
  }, [ridesKey, fitAll]);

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
    if (!initialCamera) setInitialCamera(cameraFor(position, radiusKm, rides, { width, height }) ?? null);
  };

  const onTouchEnd = (event: GestureResponderEvent) => {
    if (event.nativeEvent.touches.length === 0) onTouching(false);
  };

  // The selected request may be gone already (taken, cancelled, out of range).
  const selected = rides.find((ride) => ride.id === selectedId) ?? null;
  const select = (id: string | undefined) => setSelectedId(id && id !== DRIVER_ID ? id : null);
  const toCoordinates = (p: LatLng) => ({ latitude: p.lat, longitude: p.lng });
  const circle = {
    id: 'radius',
    center: toCoordinates(position),
    radius: radiusKm * 1000,
    color: RADIUS_FILL,
    lineColor: RADIUS_LINE,
    lineWidth: 2,
  };

  let map: React.ReactNode = null;
  if (initialCamera && Platform.OS === 'android') {
    const markers: GoogleMaps.Marker[] = rides.map((ride) => {
      const mine = myOfferState(ride) !== null;
      const isSelected = ride.id === selected?.id;
      const icon = mine
        ? isSelected
          ? icons.offerSelected
          : icons.offer
        : isSelected
          ? icons.orderSelected
          : icons.order;
      return {
        id: ride.id,
        coordinates: toCoordinates({ lat: ride.pickup_lat, lng: ride.pickup_lng }),
        title: formatPrice(Number(ride.price_eur), language),
        showCallout: false,
        icon: icon ?? undefined,
        anchor: CENTER,
        zIndex: isSelected ? 2 : mine ? 1 : 0,
      };
    });
    markers.push({
      id: DRIVER_ID,
      coordinates: toCoordinates(position),
      showCallout: false,
      icon: icons.driver ?? undefined,
      anchor: CENTER,
      zIndex: 3,
    });
    map = (
      <GoogleMaps.View
        ref={googleRef}
        style={StyleSheet.absoluteFill}
        cameraPosition={initialCamera}
        markers={markers}
        circles={[circle]}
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
        onMapClick={() => setSelectedId(null)}
        // The search circle covers most of the map and takes the taps inside it.
        onCircleClick={() => setSelectedId(null)}
      />
    );
  } else if (initialCamera) {
    const markers: AppleMaps.Marker[] = rides.map((ride) => {
      const mine = myOfferState(ride) !== null;
      return {
        id: ride.id,
        coordinates: toCoordinates({ lat: ride.pickup_lat, lng: ride.pickup_lng }),
        title: formatPrice(Number(ride.price_eur), language),
        systemImage: ride.kind === 'parcel' ? 'shippingbox.fill' : 'figure.wave',
        tintColor: ride.id === selected?.id ? SELECTED_TINT : mine ? theme.tint : theme.success,
      };
    });
    markers.push({ id: DRIVER_ID, coordinates: toCoordinates(position), systemImage: 'car.fill', tintColor: theme.tint });
    map = (
      <AppleMaps.View
        ref={appleRef}
        style={StyleSheet.absoluteFill}
        cameraPosition={initialCamera}
        markers={markers}
        circles={[circle]}
        uiSettings={{ compassEnabled: false, myLocationButtonEnabled: false, scaleBarEnabled: false, togglePitchEnabled: false }}
        onMarkerClick={(marker) => select(marker.id)}
        onMapClick={() => setSelectedId(null)}
        // The search circle covers most of the map and takes the taps inside it.
        onCircleClick={() => setSelectedId(null)}
      />
    );
  }

  return (
    <View style={styles.container}>
      <View
        onLayout={onLayout}
        onTouchStart={() => onTouching(true)}
        onTouchMove={() => {
          following.current = false;
        }}
        onTouchEnd={onTouchEnd}
        onTouchCancel={() => onTouching(false)}
        accessibilityLabel={t('orders.mapLabel')}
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

      {selected ? (
        <OrderCard ride={selected} />
      ) : rides.length > 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t('orders.mapHint')}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.three,
  },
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
