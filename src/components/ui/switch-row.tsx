import { Host, Switch } from '@expo/ui';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type SwitchRowProps = {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
};

/** A label with a native switch on the right. */
export function SwitchRow({ label, value, onChange }: SwitchRowProps) {
  const theme = useTheme();

  return (
    <View style={styles.row}>
      <ThemedText style={styles.label}>{label}</ThemedText>
      <Host matchContents seedColor={theme.tint}>
        <Switch value={value} onValueChange={onChange} testID={label} />
      </Host>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: 48,
  },
  label: {
    flex: 1,
  },
});
