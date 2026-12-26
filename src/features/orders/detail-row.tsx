import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

type DetailRowProps = {
  label: string;
  value: string;
  bold?: boolean;
  /** Lets the driver press and hold the value to copy it. */
  selectable?: boolean;
};

/** A read-only "label … value" line inside a Section. */
export function DetailRow({ label, value, bold, selectable }: DetailRowProps) {
  return (
    <View style={styles.row}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type={bold ? 'smallBold' : 'small'} selectable={selectable} style={styles.value}>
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
