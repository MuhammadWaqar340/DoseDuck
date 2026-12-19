import { ActivityIndicator, Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { radius, spacing, touch, useTheme, type ColorName, type Shadows } from '@/theme';

import { Icon, type IconName } from './icon';
import { AppText } from './text';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'danger'
  | 'accent'
  | 'onPond'
  | 'outlineOnPond'
  | 'ghostOnPond';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'hero';

const VARIANTS: Record<
  ButtonVariant,
  { bg: ColorName | 'transparent' | 'glass'; pressed: ColorName | 'glass' | 'glassPressed' | 'transparent'; fg: ColorName; border?: ColorName | 'glassLine' }
> = {
  primary: { bg: 'primary', pressed: 'primaryPressed', fg: 'onPrimary' },
  secondary: { bg: 'surfaceAlt', pressed: 'surfaceSunken', fg: 'text', border: 'border' },
  ghost: { bg: 'transparent', pressed: 'transparent', fg: 'primary' },
  danger: { bg: 'dangerSoft', pressed: 'dangerSoft', fg: 'danger' },
  accent: { bg: 'accent', pressed: 'accentPressed', fg: 'onAccent' },
  onPond: { bg: 'glass', pressed: 'glassPressed', fg: 'onPond' },
  // Quiet bordered button on the pond, e.g. Snooze and Skip next to the yellow Taken button.
  outlineOnPond: { bg: 'transparent', pressed: 'glass', fg: 'onPond', border: 'glassLine' },
  ghostOnPond: { bg: 'transparent', pressed: 'transparent', fg: 'onPond' },
};

/**
 * Which shadow each variant casts. Filled buttons lift off the page (primary and
 * yellow ones with a soft glow of their own colour); see-through ones stay flat,
 * because a shadow would only show as a ring around them.
 */
const LIFT: Record<ButtonVariant, keyof Shadows | null> = {
  primary: 'button',
  accent: 'buttonAccent',
  secondary: 'buttonQuiet',
  danger: 'buttonQuiet',
  ghost: null,
  onPond: null,
  outlineOnPond: null,
  ghostOnPond: null,
};

const SIZES: Record<ButtonSize, { height: number; pad: number; icon: number; text: 'button' | 'buttonSmall' }> = {
  sm: { height: 44, pad: spacing.lg, icon: 20, text: 'buttonSmall' },
  md: { height: touch.min + 4, pad: spacing.xl, icon: 22, text: 'button' },
  lg: { height: touch.large, pad: spacing.xl, icon: 24, text: 'button' },
  hero: { height: touch.hero, pad: spacing.xl, icon: 30, text: 'button' },
};

export type ButtonProps = {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  /** Shrink the label a little instead of cutting it off when the button is narrow. */
  fit?: boolean;
};

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  loading,
  disabled,
  accessibilityLabel,
  style,
  fit,
}: ButtonProps) {
  const { colors, shadows } = useTheme();
  const v = VARIANTS[variant];
  const s = SIZES[size];
  const lift = LIFT[variant];
  // Pressing settles the button closer to the page; disabled buttons sit flat.
  const shadowFor = (pressed: boolean) =>
    !lift || disabled ? undefined : pressed ? shadows.buttonQuiet : shadows[lift];
  const fill = (key: (typeof v)['bg'] | (typeof v)['pressed']) =>
    key === 'transparent'
      ? 'transparent'
      : key === 'glass'
        ? 'rgba(255, 255, 255, 0.16)'
        : key === 'glassPressed'
          ? 'rgba(255, 255, 255, 0.26)'
          : colors[key];
  const fg = colors[v.fg];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        {
          minHeight: s.height,
          paddingHorizontal: variant === 'ghost' || variant === 'ghostOnPond' ? spacing.md : s.pad,
          borderRadius: radius.full,
          backgroundColor: fill(pressed ? v.pressed : v.bg),
          borderWidth: v.border === 'glassLine' ? 1.5 : v.border ? 1 : 0,
          borderColor: v.border === 'glassLine' ? 'rgba(255, 255, 255, 0.45)' : v.border ? colors[v.border] : undefined,
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: shadowFor(pressed),
          opacity: disabled ? 0.45 : pressed && (variant === 'ghost' || variant === 'ghostOnPond') ? 0.6 : 1,
          transform: [{ scale: pressed && !disabled ? 0.98 : 1 }],
        },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          {icon ? <Icon name={icon} size={s.icon} color={fg} /> : null}
          <AppText
            variant={size === 'hero' ? 'headline' : s.text}
            numberOfLines={1}
            adjustsFontSizeToFit={fit}
            minimumFontScale={fit ? 0.7 : undefined}
            style={{ color: fg, flexShrink: 1 }}>
            {title}
          </AppText>
        </View>
      )}
    </Pressable>
  );
}

/** Round icon-only button, e.g. play / delete in a list row. */
export function IconButton({
  icon,
  label,
  onPress,
  variant = 'secondary',
  disabled,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  variant?: 'secondary' | 'primary' | 'danger';
  disabled?: boolean;
}) {
  const { colors, shadows } = useTheme();
  const v = VARIANTS[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        borderRadius: radius.full,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors[(pressed ? v.pressed : v.bg) as ColorName],
        boxShadow: disabled || pressed ? undefined : shadows.buttonQuiet,
        opacity: disabled ? 0.45 : 1,
        transform: [{ scale: pressed && !disabled ? 0.96 : 1 }],
      })}>
      <Icon name={icon} size={22} color={colors[v.fg]} />
    </Pressable>
  );
}
