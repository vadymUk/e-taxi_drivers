import { useTranslation } from 'react-i18next';

import { Section } from '@/components/ui/section';
import { whenLabel } from '@/features/orders/order-card';
import { ParcelRows } from '@/features/parcels/parcel-info';
import { useLanguage } from '@/i18n';

import type { Order } from './api';
import { DetailRow } from './detail-row';

/** When, who and what was asked for, or what the parcel is: the same on the request and the ride screen. */
export function OrderDetailsSection({ order }: { order: Order }) {
  const { t } = useTranslation();
  const language = useLanguage();

  return (
    <Section title={t('order.details')}>
      <DetailRow label={t('order.when')} value={whenLabel(t, order, language)} />
      {order.kind === 'parcel' ? (
        order.parcel ? <ParcelRows parcel={order.parcel} /> : null
      ) : (
        <RideRows order={order} />
      )}
      <DetailRow label={t('order.payment')} value={t(`order.payment_${order.payment_method}`)} />
      {order.comment ? <DetailRow label={t('order.comment')} value={order.comment} /> : null}
    </Section>
  );
}

function RideRows({ order }: { order: Order }) {
  const { t } = useTranslation();
  const luggage =
    order.luggage_small + order.luggage_large > 0
      ? t('order.luggageValue', { small: order.luggage_small, large: order.luggage_large })
      : t('order.none');

  return (
    <>
      <DetailRow label={t('order.passengers')} value={String(order.passengers_count)} />
      {order.children_count > 0 ? (
        <DetailRow
          label={t('order.children')}
          value={
            order.child_seat_needed
              ? `${order.children_count}, ${t('order.childSeatNeeded')}`
              : String(order.children_count)
          }
        />
      ) : null}
      <DetailRow label={t('order.luggage')} value={luggage} />
      {order.has_pets ? <DetailRow label={t('order.pets')} value={order.pets_note ?? t('order.petsYes')} /> : null}
    </>
  );
}
