import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Section } from '@/components/ui/section';
import { Spacing } from '@/constants/theme';
import { whenLabel } from '@/features/orders/order-card';
import { useLanguage } from '@/i18n';

import type { Order } from './api';

/** When, who and what the passenger asked for: the same on the request and the ride screen. */
export function OrderDetailsSection({ order }: { order: Order }) {
  const { t } = useTranslation();
  const language = useLanguage();

  const luggage =
    order.luggage_small + order.luggage_large > 0
      ? t('order.luggageValue', { small: order.luggage_small, large: order.luggage_large })
      : t('order.none');

  return (
    <Section title={t('order.details')}>
      <DetailRow label={t('order.when')} value={whenLabel(t, order, language)} />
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
      <DetailRow label={t('order.payment')} value={t(`order.payment_${order.payment_method}`)} />
      {order.comment ? <DetailRow label={t('order.comment')} value={order.comment} /> : null}
    </Section>
  );
}

export function DetailRow({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <View style={styles.row}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type={bold ? 'smallBold' : 'small'} style={styles.value}>
        {value}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.three,
    paddingVertical: Spacing.one,
  },
  value: {
    flexShrink: 1,
    textAlign: 'right',
  },
});
