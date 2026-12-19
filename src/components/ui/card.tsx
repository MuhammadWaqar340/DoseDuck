import type { ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';

import { radius, spacing, useTheme, type ColorName } from '@/theme';

import { Icon, type IconName } from './icon';
import { AppText } from './text';

/**
 * The one surface for grouped content: an elevated card. The shadow does the work
 * of separating it from the page, so the border is only a faint hairline.
 */
export function Card({ style, ...rest }: ViewProps) {
  const { colors, shadows } = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: colors.surface,
          borderRadius: radius.lg,
          borderCurve: 'continuous',
          borderWidth: 1,
          borderColor: shadows.edge,
          padding: spacing.lg,
          gap: spacing.md,
          boxShadow: shadows.card,
        },
        style,
      ]}
      {...rest}
    />
  );
}

/** Small uppercase label above a group, with an optional action on the right. */
export function SectionHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: spacing.xs,
        marginTop: spacing.sm,
      }}>
      <AppText variant="overline" muted accessibilityRole="header">
        {title}
      </AppText>
      {action}
    </View>
  );
}

export function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <View style={{ gap: spacing.sm }}>
      <SectionHeader title={title} action={action} />
      {children}
    </View>
  );
}

type Tone = 'info' | 'success' | 'warning' | 'danger' | 'accent';
const TONES: Record<Tone, { bg: ColorName; fg: ColorName; icon: IconName }> = {
  info: { bg: 'primarySoft', fg: 'onPrimarySoft', icon: 'info' },
  success: { bg: 'successSoft', fg: 'success', icon: 'verified' },
  warning: { bg: 'warningSoft', fg: 'warning', icon: 'warning' },
  danger: { bg: 'dangerSoft', fg: 'danger', icon: 'warning' },
  accent: { bg: 'accentSoft', fg: 'onAccentSoft', icon: 'star' },
};

/** Soft, borderless notice: low stock, setup needed, errors. */
export function Banner({
  tone = 'info',
  icon,
  title,
  children,
  action,
  style,
}: {
  tone?: Tone;
  icon?: IconName;
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, shadows } = useTheme();
  const t = TONES[tone];
  return (
    <View
      style={[
        {
          backgroundColor: colors[t.bg],
          borderRadius: radius.lg,
          borderCurve: 'continuous',
          padding: spacing.lg,
          flexDirection: 'row',
          gap: spacing.md,
          alignItems: 'flex-start',
          boxShadow: shadows.soft,
        },
        style,
      ]}>
      <Icon name={icon ?? t.icon} size={24} color={colors[t.fg]} style={{ marginTop: 1 }} />
      <View style={{ flex: 1, gap: spacing.xs }}>
        {title ? (
          <AppText variant="bodyStrong" color={t.fg}>
            {title}
          </AppText>
        ) : null}
        {typeof children === 'string' ? (
          <AppText variant="body" color={tone === 'info' || tone === 'accent' ? t.fg : 'text'}>
            {children}
          </AppText>
        ) : (
          children
        )}
        {action ? <View style={{ flexDirection: 'row', marginTop: spacing.xs }}>{action}</View> : null}
      </View>
    </View>
  );
}

/** A tappable settings-style row: icon, title, optional detail, chevron. */
export function ListRow({
  icon,
  title,
  detail,
  onPress,
  right,
  destructive,
}: {
  icon?: IconName;
  title: string;
  detail?: string;
  onPress?: () => void;
  right?: ReactNode;
  destructive?: boolean;
}) {
  const { colors } = useTheme();
  const fg = destructive ? colors.danger : colors.text;
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => ({
        minHeight: 56,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        opacity: pressed ? 0.6 : 1,
      })}>
      {icon ? (
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: radius.md,
            backgroundColor: destructive ? colors.dangerSoft : colors.primarySoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Icon name={icon} size={22} color={destructive ? colors.danger : colors.onPrimarySoft} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <AppText variant="bodyStrong" style={{ color: fg }}>
          {title}
        </AppText>
        {detail ? (
          <AppText variant="caption" muted>
            {detail}
          </AppText>
        ) : null}
      </View>
      {right !== undefined ? right : onPress ? <Icon name="chevron" size={22} color={colors.textMuted} /> : null}
    </Pressable>
  );
}

export function Divider() {
  const { colors } = useTheme();
  return <View style={{ height: 1, backgroundColor: colors.border }} />;
}

/** Yellow-on-translucent progress bar for the pond hero card. */
export function ProgressBar({ value, track, fill }: { value: number; track: string; fill: string }) {
  const pct = Math.max(0, Math.min(1, value));
  return (
    <View style={{ height: 10, borderRadius: radius.full, backgroundColor: track, overflow: 'hidden' }}>
      <View style={{ width: `${pct * 100}%`, height: '100%', borderRadius: radius.full, backgroundColor: fill }} />
    </View>
  );
}
