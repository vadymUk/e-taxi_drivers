import type { ReactElement, ReactNode } from 'react';
import { ScrollView, StyleSheet, type RefreshControlProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Scrollable screen with a large title, used for the top-level tabs. */
type TabScreenProps = {
  title: string;
  children: ReactNode;
  refreshControl?: ReactElement<RefreshControlProps>;
  /** False while a child takes the drags itself (a map under the finger). */
  scrollEnabled?: boolean;
};

export function TabScreen({ title, children, refreshControl, scrollEnabled = true }: TabScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <ScrollView
      refreshControl={refreshControl}
      scrollEnabled={scrollEnabled}
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + Spacing.three, paddingBottom: insets.bottom + BottomTabInset },
      ]}>
      <ThemedText type="title" accessibilityRole="header">
        {title}
      </ThemedText>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.four,
    gap: Spacing.four,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
});
