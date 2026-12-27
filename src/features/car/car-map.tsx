import { useTranslation } from 'react-i18next';

import { PointsMap, type MapPoint } from '@/features/map/points-map';
import { useTheme } from '@/hooks/use-theme';
import { personName } from '@/lib/names';
import type { LatLng } from '@/lib/routing';

import { carOrders, dropoffOf, pickupOf, type CarNow } from './api';

type CarMapProps = {
  car: CarNow;
  position: LatLng | null;
  onSelect: (rideId: string) => void;
  onTouching: (touching: boolean) => void;
};

/** Every stop ahead of the driver: pickups still to make and all destinations. */
export function CarMap({ car, position, onSelect, onTouching }: CarMapProps) {
  const { t } = useTranslation();
  const theme = useTheme();

  const points = carOrders(car).flatMap((order): MapPoint[] => {
    const title = order.parcel?.description ?? personName(t, order.passenger?.full_name);
    const dropoff: MapPoint = {
      id: `${order.id}:dropoff`,
      at: dropoffOf(order),
      title,
      icon: 'dropoff',
      systemImage: 'flag.checkered',
      tintColor: '#1C1C1E',
    };
    if (order.status === 'in_progress') return [dropoff];
    const pickup: MapPoint = {
      id: `${order.id}:pickup`,
      at: pickupOf(order),
      title,
      icon: 'pickup',
      systemImage: order.kind === 'parcel' ? 'shippingbox.fill' : 'figure.wave',
      tintColor: theme.success,
      zIndex: 1,
    };
    return [pickup, dropoff];
  });

  return (
    <PointsMap
      points={points}
      driver={position}
      cameraPoints={[...(position ? [position] : []), ...points.map((point) => point.at)]}
      // Also when the first position arrives; not on every move.
      cameraKey={[position ? 'me' : '', ...points.map((point) => point.id).sort()].join(',')}
      onSelect={(id) => {
        if (id) onSelect(id.split(':')[0]);
      }}
      onTouching={onTouching}
      accessibilityLabel={t('car.mapLabel')}
    />
  );
}
