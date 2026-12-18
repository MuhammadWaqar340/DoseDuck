import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View, type ScrollViewProps } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { spacing, useTheme } from '@/theme';

/**
 * The page every screen sits on: theme background, safe areas, scrolling and
 * the standard 20dp edge. `footer` stays pinned under the scroll area (e.g. Save).
 */
export function Screen({
  children,
  edges = ['top'],
  footer,
  contentContainerStyle,
  ...rest
}: ScrollViewProps & { children: ReactNode; edges?: Edge[]; footer?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={edges}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[
            { padding: spacing.screen, gap: spacing.lg, paddingBottom: footer ? spacing.xl : spacing.huge },
            contentContainerStyle,
          ]}
          {...rest}>
          {children}
        </ScrollView>
        {footer ? (
          <View
            style={{
              paddingHorizontal: spacing.screen,
              paddingTop: spacing.md,
              paddingBottom: spacing.lg,
              borderTopWidth: 1,
              borderTopColor: colors.border,
              backgroundColor: colors.background,
              gap: spacing.sm,
            }}>
            {footer}
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
