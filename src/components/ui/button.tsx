import { ActivityIndicator, Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * - `secondary`: grey fill, for buttons on the page background.
 * - `outline`: page-coloured fill with a border, for buttons inside grey cards, where `secondary` would vanish.
 * - `danger`: red text for destructive actions; `emergency`: the filled red SOS button.
 */
type Variant = 'primary' | 'secondary' | 'outline' | 'plain' | 'danger' | 'emergency';

type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  title: string;
  variant?: Variant;
  /** `compact` is a smaller button that sizes to its label, e.g. a link under a card's title. */
  size?: 'regular' | 'compact';
  loading?: boolean;
  /** Layout of the button in its parent (flex, margins, alignSelf). */
  style?: StyleProp<ViewStyle>;
};

// Pressing sinks the button quickly; releasing springs it back with a slight bounce.
// Both follow the system "reduce motion" setting (Reanimated's default).
const PRESS_IN = { duration: 120, dampingRatio: 1 } as const;
const PRESS_OUT = { duration: 350, dampingRatio: 0.55 } as const;
const PRESSED_SCALE = 0.96;

export function Button({
  title,
  variant = 'primary',
  size = 'regular',
  loading,
  disabled,
  style,
  onPressIn,
  onPressOut,
  ...rest
}: ButtonProps) {
  const theme = useTheme();
  const isDisabled = disabled || loading;
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  const background = {
    primary: theme.tint,
    secondary: theme.backgroundElement,
    outline: theme.background,
    plain: 'transparent',
    danger: theme.backgroundElement,
    emergency: theme.danger,
  }[variant];
  const foreground = {
    primary: theme.onTint,
    secondary: theme.text,
    outline: theme.text,
    plain: theme.text,
    danger: theme.danger,
    // White on the light theme's red, black on the dark theme's lighter red: both keep contrast.
    emergency: theme.background,
  }[variant];

  return (
    <Animated.View style={[animatedStyle, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
        disabled={isDisabled}
        onPressIn={(event) => {
          scale.set(withSpring(PRESSED_SCALE, PRESS_IN));
          onPressIn?.(event);
        }}
        onPressOut={(event) => {
          scale.set(withSpring(1, PRESS_OUT));
          onPressOut?.(event);
        }}
        style={({ pressed }) => [
          styles.base,
          size === 'compact' && styles.compact,
          { backgroundColor: background },
          variant === 'outline' && [styles.outline, { borderColor: theme.border }],
          variant === 'plain' && styles.plain,
          pressed && styles.pressed,
          isDisabled && styles.disabled,
        ]}
        {...rest}>
        {loading ? (
          <ActivityIndicator color={foreground} />
        ) : (
          <ThemedText
            type="smallBold"
            style={[styles.label, size === 'compact' && styles.compactLabel, { color: foreground }]}>
            {title}
          </ThemedText>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 52,
    borderRadius: Radius.medium,
    paddingHorizontal: Spacing.four,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compact: {
    minHeight: 44,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
  },
  outline: {
    borderWidth: 1,
  },
  plain: {
    minHeight: 44,
  },
  label: {
    fontSize: 17,
  },
  compactLabel: {
    fontSize: 15,
  },
  pressed: {
    opacity: 0.8,
  },
  disabled: {
    opacity: 0.5,
  },
});
