import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { PointsMap, type MapPoint } from '@/features/map/points-map';
import { useTheme } from '@/hooks/use-theme';
import { useLanguage } from '@/i18n';
import { formatPrice } from '@/lib/format';
import type { LatLng } from '@/lib/routing';

import { myOfferState, type OpenOrder } from './api';
import { OrderCard } from './order-card';

const KM_PER_DEGREE = 111.32;
const SELECTED_TINT = '#1C1C1E';

type OrdersMapProps = {
  /** The driver's last shared position: the centre of the search. */
  position: LatLng;
  radiusKm: number;
  /** Open rides or parcels. */
  rides: OpenOrder[];
  /** True while a finger is on the map: see PointsMap. */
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

const pickupOf = (ride: OpenOrder): LatLng => ({ lat: ride.pickup_lat, lng: ride.pickup_lng });

/**
 * Open requests nearby on a map: a point at each pickup (yellow when the
 * driver has an offer on it), the driver and the search circle. Tapping a
 * point shows the request's card under the map; the card opens the request.
 */
export function OrdersMap({ position, radiusKm, rides, onTouching }: OrdersMapProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const language = useLanguage();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return null;

  // The selected request may be gone already (taken, cancelled, out of range).
  const selected = rides.find((ride) => ride.id === selectedId) ?? null;

  const points = rides.map((ride): MapPoint => {
    const mine = myOfferState(ride) !== null;
    const isSelected = ride.id === selected?.id;
    return {
      id: ride.id,
      at: pickupOf(ride),
      title: formatPrice(Number(ride.price_eur), language),
      icon: mine ? (isSelected ? 'offerSelected' : 'offer') : isSelected ? 'orderSelected' : 'order',
      systemImage: ride.kind === 'parcel' ? 'shippingbox.fill' : 'figure.wave',
      tintColor: isSelected ? SELECTED_TINT : mine ? theme.tint : theme.success,
      zIndex: isSelected ? 2 : mine ? 1 : 0,
    };
  });

  return (
    <View style={styles.container}>
      <PointsMap
        points={points}
        driver={position}
        circle={{ center: position, radiusM: radiusKm * 1000 }}
        cameraPoints={rides.length > 0 ? [position, ...rides.map(pickupOf)] : circleBounds(position, radiusKm)}
        cameraKey={rides
          .map((ride) => ride.id)
          .sort()
          .join(',')}
        onSelect={setSelectedId}
        onTouching={onTouching}
        accessibilityLabel={t('orders.mapLabel')}
      />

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
});
