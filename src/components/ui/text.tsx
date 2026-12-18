import { Text, type TextProps } from 'react-native';

import { fontFamily, type, useTheme, type ColorName, type TypeVariant } from '@/theme';

export type AppTextProps = TextProps & {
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
      maxFontSizeMultiplier={1.6}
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
