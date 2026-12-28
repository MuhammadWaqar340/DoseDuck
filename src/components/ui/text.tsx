import type { ComponentRef, Ref } from 'react';
import { Text, type TextProps } from 'react-native';

import { fontFamily, type, useTheme, type ColorName, type TypeVariant } from '@/theme';

/**
 * How far text follows the phone's font size. Android offers up to 200%; iPhone's
 * accessibility sizes go further, and 2x keeps those readable without breaking layouts.
 */
export const MAX_FONT_SCALE = 2;

export type AppTextProps = TextProps & {
  /** Lets a screen move the screen reader's focus to this text. */
  ref?: Ref<ComponentRef<typeof Text>>;
  variant?: TypeVariant;
  /** A colour token. Defaults to `text`. */
  color?: ColorName;
  /** Shortcut for color="textMuted". */
  muted?: boolean;
  center?: boolean;
};

/** All text in the app goes through here so the type ramp stays in one place. */
export function AppText({ variant = 'body', color, muted, center, style, ...rest }: AppTextProps) {
  const { colors } = useTheme();
  const tone = color ?? (muted ? 'textMuted' : 'text');
  return (
    <Text
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      style={[
        { fontFamily, color: colors[tone] },
        type[variant],
        center && { textAlign: 'center' },
        style,
      ]}
      {...rest}
    />
  );
}

export function ErrorText({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return (
    <AppText variant="label" color="danger" accessibilityRole="alert">
      {message}
    </AppText>
  );
}
