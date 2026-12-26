import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { OrderKind, RideStatus } from '@/types/database';

import { PROGRESS_STEPS } from './api';

/** Assigned → on the way → arrived → in progress → completed, with the current step marked. */
export function RideProgress({ status, kind }: { status: RideStatus; kind: OrderKind }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const current = (PROGRESS_STEPS as readonly RideStatus[]).indexOf(status);
  if (current < 0) return null;

  const last = PROGRESS_STEPS.length - 1;
  const color = (done: boolean) => (done ? theme.tint : theme.border);

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('progress.label', {
        step: current + 1,
        total: PROGRESS_STEPS.length,
        status: t(`rideStatus.${status}`, { context: kind }),
      })}
      accessibilityValue={{ min: 1, max: PROGRESS_STEPS.length, now: current + 1 }}
      style={styles.row}>
      {PROGRESS_STEPS.map((step, index) => (
        <View key={step} style={styles.step}>
          <View style={styles.track}>
            <View style={[styles.line, { backgroundColor: index === 0 ? 'transparent' : color(index <= current) }]} />
            <View
              style={[
                styles.dot,
                { backgroundColor: color(index <= current) },
                index === current && [styles.dotCurrent, { borderColor: theme.text }],
              ]}
            />
            <View style={[styles.line, { backgroundColor: index === last ? 'transparent' : color(index < current) }]} />
          </View>
          <ThemedText
            type={index === current ? 'smallBold' : 'small'}
            themeColor={index <= current ? 'text' : 'textSecondary'}
            numberOfLines={2}
            style={styles.label}>
            {t(`progress.${step}`, { context: kind })}
          </ThemedText>
        </View>
      ))}
    </View>
  );
}

const DOT = 12;

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
  },
  step: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.one,
  },
  track: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    height: DOT + 6,
  },
  line: {
    flex: 1,
    height: 2,
  },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
  },
  dotCurrent: {
    width: DOT + 6,
    height: DOT + 6,
    borderRadius: (DOT + 6) / 2,
    borderWidth: 2,
  },
  label: {
    textAlign: 'center',
    fontSize: 12,
    lineHeight: 16,
  },
});
