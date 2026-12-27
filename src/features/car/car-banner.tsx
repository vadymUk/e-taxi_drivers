import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { carOrders, useCarNow } from './api';

/** The way to "In the car now", on top of the tabs. Nothing while the driver has no current orders. */
export function CarBanner() {
  const { t } = useTranslation();
  const theme = useTheme();
  const car = useCarNow().data;
  const orders = car ? carOrders(car) : [];

  if (!car || orders.length === 0) return null;

  const passengers = orders.reduce((sum, order) => sum + (order.kind === 'ride' ? order.passengers_count : 0), 0);
  const parcels = orders.filter((order) => order.kind === 'parcel').length;
  const summary = [
    passengers > 0 ? t('order.passengersCount', { count: passengers }) : null,
    parcels > 0 ? t('order.parcelsCount', { count: parcels }) : null,
    t('car.seatsTaken', { taken: car.taken, seats: car.seats }),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push('/car')}
      style={({ pressed }) => [
        styles.banner,
        { backgroundColor: theme.backgroundElement, borderColor: theme.tint },
        pressed && styles.pressed,
      ]}>
      <View style={styles.text}>
        <ThemedText type="smallBold">{t('car.title')}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {summary}
        </ThemedText>
      </View>
      <SymbolView
        name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
        tintColor={theme.textSecondary}
        size={18}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Radius.large,
    borderWidth: 2,
    padding: Spacing.three,
  },
  text: {
    flex: 1,
    gap: Spacing.half,
  },
  pressed: {
    opacity: 0.75,
  },
});
