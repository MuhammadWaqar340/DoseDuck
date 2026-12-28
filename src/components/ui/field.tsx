import { useState } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';

import { fontFamily, radius, spacing, type, useTheme } from '@/theme';

import { AppText, MAX_FONT_SCALE } from './text';

export function Field({
  label,
  hint,
  error,
  style,
  onFocus,
  onBlur,
  ...rest
}: TextInputProps & { label: string; hint?: string; error?: string | null }) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.danger : focused ? colors.primary : colors.borderStrong;
  return (
    <View style={{ gap: spacing.xs + 2 }}>
      <AppText variant="label">{label}</AppText>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={hint}
        placeholderTextColor={colors.textMuted}
        selectionColor={colors.primary}
        cursorColor={colors.primary}
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          {
            ...type.body,
            fontFamily,
            minHeight: 56,
            borderRadius: radius.md,
            borderCurve: 'continuous',
            borderWidth: focused || error ? 2 : 1,
            // Keep text from jumping when the border thickens.
            paddingHorizontal: focused || error ? spacing.lg - 1 : spacing.lg,
            paddingVertical: spacing.md,
            borderColor,
            color: colors.text,
            backgroundColor: colors.surface,
          },
          style,
        ]}
        {...rest}
      />
      {error ? (
        <AppText variant="caption" color="danger">
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="caption" muted>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}
