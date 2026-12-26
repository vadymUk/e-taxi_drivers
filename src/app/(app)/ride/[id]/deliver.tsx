import { router, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Alert, KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui/button';
import { RadioList } from '@/components/ui/radio-list';
import { Segmented } from '@/components/ui/segmented';
import { TextField } from '@/components/ui/text-field';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useCallContact } from '@/features/chat/api';
import { useOrder, type Order } from '@/features/orders/api';
import {
  HANDOVER_METHODS,
  useCompleteParcel,
  useParcelRecipient,
  type Carrier,
  type Handover,
} from '@/features/parcels/api';
import { callPhone } from '@/features/parcels/recipient-section';
import { useKeyboardShown } from '@/hooks/use-keyboard-shown';
import { useTheme } from '@/hooks/use-theme';
import { useLanguage } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { formatPrice } from '@/lib/format';
import { isValidPhone, normalizePhone } from '@/lib/phone';
import type { ParcelHandover } from '@/types/database';

/** The last step of a delivery: how the parcel was handed over (→ complete_parcel). */
export default function DeliverScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const theme = useTheme();
  const order = useOrder(id);

  if (order.isPending) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.textSecondary} />
      </View>
    );
  }

  const ready =
    order.data?.kind === 'parcel' &&
    order.data.status === 'in_progress' &&
    order.data.offers[0]?.status === 'accepted';
  if (!order.data || !ready) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ThemedText themeColor="textSecondary" style={styles.centerText}>
          {order.isError ? errorMessage(order.error) : t('deliver.notPossible')}
        </ThemedText>
        <Button title={t('common.back')} variant="secondary" onPress={() => router.back()} />
      </View>
    );
  }

  return <DeliverForm order={order.data} />;
}

const EMPTY = { code: '', name: '', phone: '', relation: '', carrierName: '', tracking: '', place: '', reason: '' };
type Field = keyof typeof EMPTY;
type FieldErrors = Partial<Record<Field, string>>;

function DeliverForm({ order }: { order: Order }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const keyboardShown = useKeyboardShown();
  const language = useLanguage();
  const complete = useCompleteParcel(order.id);

  const [method, setMethod] = useState<ParcelHandover>('recipient');
  const [carrier, setCarrier] = useState<Carrier | 'other'>('nova_poshta');
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const set = (field: Field) => (text: string) => {
    setValues((old) => ({ ...old, [field]: text }));
    setErrors((old) => ({ ...old, [field]: undefined }));
    setFormError(null);
  };
  /** Value, change handler and error of one text field. */
  const field = (name: Field) => ({ value: values[name], onChangeText: set(name), error: errors[name] });

  /** What to send, or null with the errors shown next to the fields. */
  function read(): Handover | null {
    const next: FieldErrors = {};
    const required = (name: Field) => {
      const text = values[name].trim();
      if (!text) next[name] = t('deliver.required');
      return text;
    };

    let handover: Handover;
    if (method === 'recipient') {
      const code = values.code.trim();
      if (!/^\d{4}$/.test(code)) next.code = t('deliver.codeInvalid');
      handover = { method, code };
    } else if (method === 'other_person') {
      const phone = normalizePhone(values.phone);
      if (!isValidPhone(phone)) next.phone = t('errors.invalid_phone');
      handover = { method, name: required('name'), phone, relation: required('relation'), reason: required('reason') };
    } else if (method === 'post') {
      handover = {
        method,
        carrier: carrier === 'other' ? required('carrierName') : carrier,
        tracking: required('tracking'),
        place: required('place'),
        reason: required('reason'),
      };
    } else if (method === 'left_at_place') {
      handover = { method, place: required('place'), reason: required('reason') };
    } else {
      handover = { method, reason: required('reason') };
    }

    setErrors(next);
    const valid = Object.keys(next).length === 0;
    setFormError(valid ? null : t('deliver.checkFields'));
    return valid ? handover : null;
  }

  function send(handover: Handover) {
    complete.mutate(handover, {
      onSuccess: (result) => {
        if (result === 'completed') router.back();
        else setErrors({ code: result === 'code_locked' ? t('deliver.codeLocked') : t('deliver.wrongCode') });
      },
      onError: (e) => setFormError(errorMessage(e)),
    });
  }

  function submit() {
    const handover = read();
    if (!handover) return;
    // The right code is a confirmation in itself.
    if (handover.method === 'recipient') {
      send(handover);
      return;
    }
    Alert.alert(
      t('deliver.confirmTitle'),
      t('deliver.confirmMessage', { method: t(`parcel.method_${handover.method}`) }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('deliver.confirm'), onPress: () => send(handover) },
      ],
    );
  }

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: theme.background }]}
      // Android is edge-to-edge: the window no longer resizes for the keyboard, so pad on both platforms.
      behavior="padding"
      keyboardVerticalOffset={headerHeight}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive">
        <ThemedText type="subtitle" accessibilityRole="header">
          {t('deliver.question')}
        </ThemedText>

        <RadioList
          options={HANDOVER_METHODS.map((value) => ({ value, label: t(`parcel.method_${value}`) }))}
          value={method}
          onChange={(value) => {
            setMethod(value);
            setErrors({});
            setFormError(null);
          }}
        />

        {method === 'recipient' ? (
          <TextField
            label={t('deliver.code')}
            hint={t('deliver.codeHint')}
            {...field('code')}
            keyboardType="number-pad"
            maxLength={4}
            autoComplete="off"
            style={styles.code}
          />
        ) : (
          <CallFirst rideId={order.id} />
        )}

        {method === 'other_person' ? (
          <>
            <TextField label={t('deliver.receiverName')} {...field('name')} maxLength={80} autoCapitalize="words" />
            <TextField
              label={t('deliver.receiverPhone')}
              placeholder={t('onboarding.phonePlaceholder')}
              {...field('phone')}
              keyboardType="phone-pad"
              autoComplete="off"
              maxLength={24}
            />
            <TextField
              label={t('deliver.receiverRelation')}
              placeholder={t('deliver.receiverRelationPlaceholder')}
              {...field('relation')}
              maxLength={100}
            />
          </>
        ) : null}

        {method === 'post' ? (
          <>
            <View style={styles.group}>
              <ThemedText type="small" themeColor="textSecondary">
                {t('parcel.carrier')}
              </ThemedText>
              <Segmented<Carrier | 'other'>
                options={[
                  { value: 'nova_poshta', label: t('parcel.carrier_nova_poshta') },
                  { value: 'ukrposhta', label: t('parcel.carrier_ukrposhta') },
                  { value: 'other', label: t('parcel.carrier_other') },
                ]}
                value={carrier}
                onChange={setCarrier}
                accessibilityLabel={t('parcel.carrier')}
              />
            </View>
            {carrier === 'other' ? (
              <TextField label={t('deliver.carrierName')} {...field('carrierName')} maxLength={80} />
            ) : null}
            <TextField
              label={t('parcel.tracking')}
              {...field('tracking')}
              maxLength={60}
              autoCapitalize="characters"
              autoCorrect={false}
            />
            <TextField
              label={t('parcel.postPlace')}
              placeholder={t('deliver.postPlacePlaceholder')}
              {...field('place')}
              maxLength={300}
            />
          </>
        ) : null}

        {method === 'left_at_place' ? (
          <TextField
            label={t('deliver.leftPlace')}
            placeholder={t('deliver.leftPlacePlaceholder')}
            {...field('place')}
            maxLength={300}
          />
        ) : null}

        {method !== 'recipient' ? (
          <TextField
            label={t('deliver.reason')}
            placeholder={t('deliver.reasonPlaceholder')}
            {...field('reason')}
            multiline
            maxLength={500}
            style={styles.multiline}
          />
        ) : null}

        <View style={styles.group}>
          <ThemedText type="small" themeColor="textSecondary">
            {t('deliver.price', {
              price: formatPrice(Number(order.final_price_eur ?? order.price_eur), language),
              payment: t(`order.payment_${order.payment_method}`),
            })}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {t('deliver.senderSees')}
          </ThemedText>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: keyboardShown ? Spacing.two : insets.bottom + Spacing.three }]}>
        {formError ? (
          <ThemedText type="small" themeColor="danger">
            {formError}
          </ThemedText>
        ) : null}
        <Button title={t('deliver.submit')} loading={complete.isPending} onPress={submit} />
      </View>
    </KeyboardAvoidingView>
  );
}

/** Without the code, the driver first calls the sender or the recipient. */
function CallFirst({ rideId }: { rideId: string }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const callSender = useCallContact(rideId);
  const phone = useParcelRecipient(rideId, true).data?.recipient_phone;

  return (
    <ThemedView type="backgroundElement" style={[styles.card, { borderColor: theme.tint }]}>
      <ThemedText type="smallBold">{t('deliver.callFirstTitle')}</ThemedText>
      <ThemedText type="small">{t('deliver.callFirstText')}</ThemedText>
      <Button
        title={t('parcel.callSender')}
        variant="outline"
        size="compact"
        loading={callSender.isPending}
        onPress={() => callSender.mutate(undefined, { onError: (e) => Alert.alert(errorMessage(e)) })}
      />
      {phone ? (
        <Button
          title={t('parcel.callRecipient')}
          variant="outline"
          size="compact"
          onPress={() => callPhone(phone)}
        />
      ) : null}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    padding: Spacing.four,
  },
  centerText: {
    textAlign: 'center',
  },
  content: {
    padding: Spacing.three,
    gap: Spacing.three,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  group: {
    gap: Spacing.two,
  },
  card: {
    borderRadius: Radius.large,
    borderWidth: 2,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  code: {
    fontSize: 28,
    letterSpacing: 8,
    textAlign: 'center',
  },
  multiline: {
    minHeight: 88,
    paddingTop: Spacing.three,
    textAlignVertical: 'top',
  },
  footer: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    gap: Spacing.one,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
});
