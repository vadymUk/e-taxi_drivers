import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import { ThemedText } from '@/components/themed-text';
import { Section } from '@/components/ui/section';
import { DetailRow } from '@/features/orders/detail-row';
import { useLanguage, type Language } from '@/i18n';
import { formatDateTime, formatKg } from '@/lib/format';
import type { ParcelDelivery, ParcelDetails } from '@/types/database';

import { isKnownCarrier } from './api';

export type ParcelFacts = Omit<ParcelDetails, 'ride_id'>;

function sizeLabel(t: TFunction, parcel: ParcelFacts) {
  if (parcel.length_cm == null) return null;
  return t('parcel.sizeValue', { length: parcel.length_cm, width: parcel.width_cm, height: parcel.height_cm });
}

/** Weight, size, fragile: what decides whether the parcel fits. */
export function parcelLabels(t: TFunction, parcel: ParcelFacts, language: Language) {
  return [
    t('parcel.weightValue', { kg: formatKg(Number(parcel.weight_kg), language) }),
    sizeLabel(t, parcel),
    parcel.is_fragile ? t('parcel.fragile') : null,
  ].filter((label): label is string => !!label);
}

/** The parcel's rows of the "Details" section. */
export function ParcelRows({ parcel }: { parcel: ParcelFacts }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const size = sizeLabel(t, parcel);

  return (
    <>
      <DetailRow label={t('parcel.what')} value={parcel.description} />
      <DetailRow
        label={t('parcel.weight')}
        value={t('parcel.weightValue', { kg: formatKg(Number(parcel.weight_kg), language) })}
      />
      {size ? <DetailRow label={t('parcel.size')} value={size} /> : null}
      {parcel.is_fragile ? <DetailRow label={t('parcel.fragile')} value={t('parcel.fragileYes')} bold /> : null}
    </>
  );
}

/** How the driver handed the parcel over: the same facts the sender sees. */
export function DeliveryResult({ delivery }: { delivery: ParcelDelivery }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { method, carrier } = delivery;

  return (
    <Section title={t('parcel.deliveryTitle')}>
      <DetailRow label={t('parcel.method')} value={t(`parcel.method_${method}`)} />
      {method === 'recipient' ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t('parcel.codeConfirmed')}
        </ThemedText>
      ) : null}
      {delivery.receiver_name ? <DetailRow label={t('parcel.receiver')} value={delivery.receiver_name} /> : null}
      {delivery.receiver_relation ? (
        <DetailRow label={t('parcel.relation')} value={delivery.receiver_relation} />
      ) : null}
      {delivery.receiver_phone ? (
        <DetailRow label={t('parcel.phone')} value={delivery.receiver_phone} selectable />
      ) : null}
      {carrier ? (
        <DetailRow label={t('parcel.carrier')} value={isKnownCarrier(carrier) ? t(`parcel.carrier_${carrier}`) : carrier} />
      ) : null}
      {delivery.tracking_number ? (
        <DetailRow label={t('parcel.tracking')} value={delivery.tracking_number} selectable />
      ) : null}
      {delivery.place ? (
        <DetailRow
          label={method === 'post' ? t('parcel.postPlace') : t('parcel.leftPlace')}
          value={delivery.place}
          selectable
        />
      ) : null}
      {delivery.reason ? <DetailRow label={t('parcel.reason')} value={delivery.reason} /> : null}
      <DetailRow label={t('parcel.time')} value={formatDateTime(new Date(delivery.created_at), language)} />
    </Section>
  );
}
