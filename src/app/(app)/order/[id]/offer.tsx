import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';
import { TextField } from '@/components/ui/text-field';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/features/auth/auth-provider';
import {
  DEFAULT_ETA_MIN,
  ETA_OPTIONS,
  formatEta,
  MAX_PRICE_EUR,
  MESSAGE_MAX_LENGTH,
  parseEta,
  PRICE_STEPS,
  parsePrice,
  useCounterOffer,
  useMakeOffer,
} from '@/features/offers/api';
import { orderPhase, useOrder, type Order } from '@/features/orders/api';
import { useKeyboardShown } from '@/hooks/use-keyboard-shown';
import { useTheme } from '@/hooks/use-theme';
import { useLanguage } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { formatPrice } from '@/lib/format';

type Mode = 'offer' | 'counter';

/**
 * `offer`: a new offer, or a change of the driver's own (price, arrival time,
 * message → make_offer). `counter`: another price in answer to the
 * passenger's (→ counter_offer).
 */
export default function OfferSheet() {
  const { id, mode: modeParam } = useLocalSearchParams<{ id: string; mode?: string }>();
  const { t } = useTranslation();
  const theme = useTheme();
  const { session } = useAuth();
  const order = useOrder(id);
  const mode: Mode = modeParam === 'counter' ? 'counter' : 'offer';

  if (order.isPending) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.textSecondary} />
      </View>
    );
  }

  const phase = order.data ? orderPhase(order.data, session?.user.id) : null;
  const allowed =
    mode === 'counter'
      ? phase === 'passengerCountered'
      : phase === 'open' || phase === 'waitingForPassenger' || phase === 'passengerCountered';

  if (!order.data || !allowed) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ThemedText themeColor="textSecondary" style={styles.centerText}>
          {order.isError ? errorMessage(order.error) : t('offer.notPossible')}
        </ThemedText>
        <Button title={t('common.back')} variant="secondary" onPress={() => router.back()} />
      </View>
    );
  }

  return <OfferForm order={order.data} mode={mode} />;
}

function OfferForm({ order, mode }: { order: Order; mode: Mode }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const keyboardShown = useKeyboardShown();
  const language = useLanguage();
  const makeOffer = useMakeOffer(order.id);
  const counter = useCounterOffer(order.id);

  const offer = order.offers[0];
  // The quick buttons start from the passenger's latest word: their own
  // counter-offer when answering one, otherwise the price of the request.
  const basePrice = Number(mode === 'counter' && offer ? offer.price_eur : order.price_eur);
  const context = order.kind;
  const scheduled = order.scheduled_at !== null;
  const ownEta = offer?.eta_min ?? null;
  const ownEtaIsOption = ownEta !== null && (ETA_OPTIONS as readonly number[]).includes(ownEta);

  const [priceText, setPriceText] = useState(() =>
    mode === 'offer' && offer && offer.last_proposed_by === 'driver' ? priceInput(Number(offer.price_eur)) : priceInput(basePrice),
  );
  const [eta, setEta] = useState<string>(() =>
    ownEta === null ? String(DEFAULT_ETA_MIN) : ownEtaIsOption ? String(ownEta) : 'other',
  );
  // "Other": hours and minutes, either may stay empty.
  const [etaHours, setEtaHours] = useState(() =>
    ownEta !== null && !ownEtaIsOption && ownEta >= 60 ? String(Math.floor(ownEta / 60)) : '',
  );
  const [etaMinutes, setEtaMinutes] = useState(() =>
    ownEta !== null && !ownEtaIsOption && ownEta % 60 !== 0 ? String(ownEta % 60) : '',
  );
  const [message, setMessage] = useState(() => (mode === 'offer' ? (offer?.message ?? '') : ''));
  const [priceError, setPriceError] = useState<string | null>(null);
  const [etaError, setEtaError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const price = parsePrice(priceText);
  const customEta = parseEta(etaHours, etaMinutes);
  const pending = makeOffer.isPending || counter.isPending;

  const setPrice = (value: number) => {
    setPriceText(priceInput(value));
    setPriceError(null);
  };
  // Each tap adds the step to the price in the field: +5 twice = +10.
  const addStep = (step: number) => setPrice(Math.min((price ?? basePrice) + step, MAX_PRICE_EUR));
  const atPassengerPrice = price !== null && Math.abs(price - basePrice) < 0.005;

  function submit() {
    setError(null);
    if (price === null) {
      setPriceError(t('offer.priceInvalid'));
      return;
    }
    setPriceError(null);
    const onError = (e: unknown) => setError(errorMessage(e));
    const onSuccess = () => router.back();

    if (mode === 'counter') {
      if (!offer) return;
      counter.mutate({ offerId: offer.id, priceEur: price }, { onSuccess, onError });
      return;
    }

    let etaMin: number | null = null;
    if (!scheduled) {
      etaMin = eta === 'other' ? customEta : Number(eta);
      if (etaMin === null) {
        setEtaError(t('offer.etaInvalid'));
        return;
      }
    }
    setEtaError(null);
    makeOffer.mutate({ priceEur: price, etaMin, message }, { onSuccess, onError });
  }

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: theme.background }]}
      // Android is edge-to-edge: the window no longer resizes for the keyboard, so pad on both platforms.
      behavior="padding"
      keyboardVerticalOffset={headerHeight}>
      <Stack.Screen options={{ title: mode === 'counter' ? t('offer.otherPrice') : t('offer.title') }} />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive">
        <ThemedText themeColor="textSecondary">
          {mode === 'counter'
            ? t('offer.counterIntro', { context, price: formatPrice(basePrice, language) })
            : t('offer.intro', { context, price: formatPrice(Number(order.price_eur), language) })}
        </ThemedText>

        <View style={styles.group}>
          <TextField
            label={t('offer.yourPrice')}
            value={priceText}
            onChangeText={setPriceText}
            keyboardType="decimal-pad"
            maxLength={8}
            error={priceError}
          />
          <View style={styles.chips}>
            <Chip
              label={t('offer.passengerPriceChip', { context, price: formatPrice(basePrice, language) })}
              selected={atPassengerPrice}
              onPress={() => setPrice(basePrice)}
            />
            {PRICE_STEPS.map((step) => (
              <Chip
                key={step}
                label={t('offer.plus', { amount: formatPrice(step, language) })}
                accessibilityHint={t('offer.plusHint')}
                onPress={() => addStep(step)}
              />
            ))}
          </View>
        </View>

        {mode === 'offer' && !scheduled ? (
          <View style={styles.group}>
            <ThemedText type="small" themeColor="textSecondary">
              {t('offer.etaLabel', { context })}
            </ThemedText>
            <Segmented
              options={[
                ...ETA_OPTIONS.map((min) => ({ value: String(min), label: formatEta(min, t) })),
                { value: 'other', label: t('offer.etaOther') },
              ]}
              value={eta}
              onChange={(value) => {
                setEta(value);
                setEtaError(null);
              }}
              accessibilityLabel={t('offer.etaLabel', { context })}
            />
            {eta === 'other' ? (
              <View style={styles.etaFields}>
                <View style={styles.flex}>
                  <TextField
                    label={t('offer.etaHoursField')}
                    value={etaHours}
                    onChangeText={(text) => {
                      setEtaHours(text);
                      setEtaError(null);
                    }}
                    keyboardType="number-pad"
                    maxLength={2}
                    placeholder="0"
                  />
                </View>
                <View style={styles.flex}>
                  <TextField
                    label={t('offer.etaMinutesField')}
                    value={etaMinutes}
                    onChangeText={(text) => {
                      setEtaMinutes(text);
                      setEtaError(null);
                    }}
                    keyboardType="number-pad"
                    maxLength={3}
                    placeholder="0"
                  />
                </View>
              </View>
            ) : null}
            {etaError ? (
              <ThemedText type="small" themeColor="danger">
                {etaError}
              </ThemedText>
            ) : eta === 'other' && customEta !== null ? (
              <ThemedText type="small" themeColor="textSecondary">
                {t('offer.etaTotal', { time: formatEta(customEta, t) })}
              </ThemedText>
            ) : null}
          </View>
        ) : null}

        {mode === 'offer' ? (
          <TextField
              label={t('offer.messageLabel', { context })}
              value={message}
              onChangeText={setMessage}
              placeholder={t('offer.messagePlaceholder', { context })}
              maxLength={MESSAGE_MAX_LENGTH}
              multiline
              style={styles.message}
              hint={t('offer.messageHint', { count: MESSAGE_MAX_LENGTH - message.length })}
            />
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: keyboardShown ? Spacing.two : insets.bottom + Spacing.three }]}>
        {error ? (
          <ThemedText type="small" themeColor="danger">
            {error}
          </ThemedText>
        ) : null}
        <Button
          title={
            price === null
              ? t('offer.send')
              : t('offer.sendPrice', { price: formatPrice(price, language) })
          }
          loading={pending}
          disabled={pending}
          onPress={submit}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

type ChipProps = {
  label: string;
  selected?: boolean;
  accessibilityHint?: string;
  onPress: () => void;
};

function Chip({ label, selected = false, accessibilityHint, onPress }: ChipProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: selected ? theme.tint : theme.backgroundElement },
        pressed && styles.pressed,
      ]}>
      <ThemedText type="smallBold" style={selected ? { color: theme.onTint } : undefined}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

/** "15" or "15.5" as the driver would type it (the field takes "," too). */
function priceInput(eur: number) {
  return String(Math.round(eur * 100) / 100);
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
    gap: Spacing.four,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  group: {
    gap: Spacing.two,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  chip: {
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    minHeight: 44,
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
  etaFields: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  message: {
    minHeight: 88,
    textAlignVertical: 'top',
  },
  footer: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    gap: Spacing.two,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
});
