import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type RadioListProps<T extends string> = {
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
};

/** One choice from a short list, as full-width rows with a radio circle. */
export function RadioList<T extends string>({ options, value, onChange }: RadioListProps<T>) {
  const theme = useTheme();

  return (
    <View accessibilityRole="radiogroup" style={styles.list}>
      {options.map((option) => {
        const selected = value === option.value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [
              styles.row,
              { backgroundColor: theme.backgroundElement, borderColor: selected ? theme.tint : 'transparent' },
              pressed && styles.pressed,
            ]}>
            <View style={[styles.radio, { borderColor: selected ? theme.tint : theme.border }]}>
              {selected ? <View style={[styles.dot, { backgroundColor: theme.tint }]} /> : null}
            </View>
            <ThemedText style={styles.label}>{option.label}</ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: 52,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.medium,
    borderWidth: 2,
  },
  pressed: {
    opacity: 0.75,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: Radius.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: Radius.pill,
  },
  label: {
    flex: 1,
  },
});
