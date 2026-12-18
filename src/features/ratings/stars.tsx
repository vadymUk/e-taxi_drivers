import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const VALUES = [1, 2, 3, 4, 5] as const;

/** Read-only row of five stars, `value` of them filled. */
export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  const { t } = useTranslation();
  const theme = useTheme();

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('rate.outOfFive', { value })}
      style={styles.row}>
      {VALUES.map((star) => (
        <Text
          key={star}
          style={{ fontSize: size, lineHeight: size * 1.2, color: star <= value ? theme.tint : theme.border }}>
          ★
        </Text>
      ))}
    </View>
  );
}

type StarsInputProps = {
  value: number;
  onChange: (stars: number) => void;
  size?: number;
};

/** Five tappable stars; each is its own button so screen readers can pick a value. */
export function StarsInput({ value, onChange, size = 40 }: StarsInputProps) {
  const { t } = useTranslation();
  const theme = useTheme();

  return (
    <View accessibilityRole="radiogroup" style={[styles.row, styles.inputRow]}>
      {VALUES.map((star) => (
        <Pressable
          key={star}
          accessibilityRole="radio"
          accessibilityState={{ checked: star === value }}
          accessibilityLabel={t('rate.starsLabel', { count: star })}
          hitSlop={4}
          onPress={() => onChange(star)}
          style={({ pressed }) => [styles.star, pressed && styles.pressed]}>
          <Text style={{ fontSize: size, lineHeight: size * 1.2, color: star <= value ? theme.tint : theme.border }}>
            ★
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  inputRow: {
    gap: Spacing.one,
  },
  star: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
});
