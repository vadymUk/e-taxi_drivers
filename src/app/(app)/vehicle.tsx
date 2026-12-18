import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { RadioList } from '@/components/ui/radio-list';
import { Section } from '@/components/ui/section';
import { Stepper } from '@/components/ui/stepper';
import { SwitchRow } from '@/components/ui/switch-row';
import { TextField } from '@/components/ui/text-field';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useAuth } from '@/features/auth/auth-provider';
import { useMyVehicle, useSaveVehicle, type VehicleInput } from '@/features/driver/api';
import { useTheme } from '@/hooks/use-theme';
import { errorMessage } from '@/lib/errors';
import type { Vehicle, VehicleClass } from '@/types/database';

const CLASSES: readonly VehicleClass[] = ['standard', 'comfort', 'minivan', 'wagon'];
const MIN_YEAR = 1980;

/** The driver's car. Saving it the first time also makes the person a driver. */
export default function VehicleScreen() {
  const theme = useTheme();
  const vehicle = useMyVehicle();

  if (vehicle.isPending) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.textSecondary} />
      </View>
    );
  }
  // Keyed, so the form starts from the saved car once it has loaded.
  return <VehicleForm key={vehicle.data?.id ?? 'new'} vehicle={vehicle.data ?? null} />;
}

type FieldErrors = Partial<Record<'make' | 'model' | 'color' | 'plate' | 'year' | 'form', string>>;

function VehicleForm({ vehicle }: { vehicle: Vehicle | null }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { profile } = useAuth();
  const save = useSaveVehicle();

  const [make, setMake] = useState(vehicle?.make ?? '');
  const [model, setModel] = useState(vehicle?.model ?? '');
  const [color, setColor] = useState(vehicle?.color ?? '');
  const [plate, setPlate] = useState(vehicle?.plate ?? '');
  const [year, setYear] = useState(vehicle?.year ? String(vehicle.year) : '');
  const [seats, setSeats] = useState(vehicle?.seats ?? 4);
  const [vehicleClass, setVehicleClass] = useState<VehicleClass>(vehicle?.class ?? 'standard');
  const [childSeat, setChildSeat] = useState(vehicle?.has_child_seat ?? false);
  const [pets, setPets] = useState(vehicle?.pets_allowed ?? false);
  const [errors, setErrors] = useState<FieldErrors>({});

  const becomesDriver = profile?.driver_status !== 'approved' && profile?.driver_status !== 'suspended';

  function submit() {
    const maxYear = new Date().getFullYear() + 1;
    const input: VehicleInput = {
      make: make.trim(),
      model: model.trim(),
      color: color.trim(),
      plate: plate.replace(/\s+/g, ' ').trim().toUpperCase(),
      year: year.trim() ? Number(year.trim()) : null,
      seats,
      class: vehicleClass,
      has_child_seat: childSeat,
      pets_allowed: pets,
    };
    const next: FieldErrors = {};
    if (!input.make) next.make = t('vehicle.required');
    if (!input.model) next.model = t('vehicle.required');
    if (!input.color) next.color = t('vehicle.required');
    if (input.plate.length < 2) next.plate = t('vehicle.plateInvalid');
    if (input.year !== null && (!Number.isInteger(input.year) || input.year < MIN_YEAR || input.year > maxYear)) {
      next.year = t('vehicle.yearInvalid', { min: MIN_YEAR, max: maxYear });
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    save.mutate(
      { id: vehicle?.id ?? null, input },
      {
        onSuccess: () => router.back(),
        onError: (e) => setErrors({ form: errorMessage(e) }),
      },
    );
  }

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets>
        {becomesDriver ? (
          <ThemedText themeColor="textSecondary">{t('vehicle.intro')}</ThemedText>
        ) : null}

        <TextField label={t('vehicle.make')} placeholder={t('vehicle.makePlaceholder')} value={make} onChangeText={setMake} error={errors.make} maxLength={40} autoCapitalize="words" />
        <TextField label={t('vehicle.model')} placeholder={t('vehicle.modelPlaceholder')} value={model} onChangeText={setModel} error={errors.model} maxLength={40} autoCapitalize="words" />
        <TextField label={t('vehicle.color')} placeholder={t('vehicle.colorPlaceholder')} value={color} onChangeText={setColor} error={errors.color} maxLength={30} />
        <TextField
          label={t('vehicle.plate')}
          placeholder={t('vehicle.platePlaceholder')}
          hint={t('vehicle.plateHint')}
          value={plate}
          onChangeText={setPlate}
          error={errors.plate}
          maxLength={15}
          autoCapitalize="characters"
          autoCorrect={false}
        />
        <TextField
          label={t('vehicle.year')}
          placeholder={String(new Date().getFullYear())}
          value={year}
          onChangeText={setYear}
          error={errors.year}
          keyboardType="number-pad"
          maxLength={4}
        />

        <Section>
          <Stepper label={t('vehicle.seats')} hint={t('vehicle.seatsHint')} value={seats} min={1} max={8} onChange={setSeats} />
          <SwitchRow label={t('vehicle.childSeat')} value={childSeat} onChange={setChildSeat} />
          <SwitchRow label={t('vehicle.pets')} value={pets} onChange={setPets} />
        </Section>

        <View style={styles.group}>
          <ThemedText type="smallBold" themeColor="textSecondary" accessibilityRole="header">
            {t('vehicle.class')}
          </ThemedText>
          <RadioList
            options={CLASSES.map((value) => ({ value, label: t(`vehicle.class_${value}`) }))}
            value={vehicleClass}
            onChange={setVehicleClass}
          />
        </View>

        <ThemedText type="small" themeColor="textSecondary">
          {t('vehicle.passengerSees')}
        </ThemedText>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.three }]}>
        {errors.form ? (
          <ThemedText type="small" themeColor="danger">
            {errors.form}
          </ThemedText>
        ) : null}
        <Button
          title={becomesDriver ? t('vehicle.saveAndStart') : t('common.save')}
          loading={save.isPending}
          onPress={submit}
        />
      </View>
    </View>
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
  footer: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    gap: Spacing.one,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
});
