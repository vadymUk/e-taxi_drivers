import * as Linking from 'expo-linking';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Section } from '@/components/ui/section';
import { Spacing } from '@/constants/theme';
import { errorMessage } from '@/lib/errors';

import { useParcelRecipient } from './api';

export function callPhone(phone: string) {
  Linking.openURL(`tel:${phone}`).catch(() => Alert.alert(errorMessage(new Error('call_failed'))));
}

/** Who gets the parcel. Rendered only while the delivery is active: the server gives the contact no longer. */
export function RecipientSection({ rideId }: { rideId: string }) {
  const { t } = useTranslation();
  const recipient = useParcelRecipient(rideId, true);

  if (recipient.isPending) return null;
  if (recipient.isError) {
    return (
      <Section title={t('parcel.recipient')}>
        <View style={styles.content}>
          <ThemedText type="small" themeColor="danger">
            {errorMessage(recipient.error)}
          </ThemedText>
          <Button title={t('common.retry')} variant="outline" size="compact" onPress={() => void recipient.refetch()} />
        </View>
      </Section>
    );
  }
  if (!recipient.data) return null;
  const { recipient_name: name, recipient_phone: phone } = recipient.data;

  return (
    <Section title={t('parcel.recipient')}>
      <View style={styles.content}>
        <ThemedText type="smallBold" style={styles.name}>
          {name}
        </ThemedText>
        <ThemedText selectable>{phone}</ThemedText>
        <Button title={t('parcel.callRecipient')} variant="outline" onPress={() => callPhone(phone)} />
        <ThemedText type="small" themeColor="textSecondary">
          {t('parcel.recipientHint')}
        </ThemedText>
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: Spacing.two,
    paddingVertical: Spacing.two,
  },
  name: {
    fontSize: 17,
  },
});
