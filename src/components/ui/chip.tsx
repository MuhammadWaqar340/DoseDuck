import { Pressable, View } from 'react-native';

import { radius, spacing, useTheme, type ColorName } from '@/theme';

import { Icon, type IconName } from './icon';
import { AppText } from './text';

/** Single choice from a short set (language, form, snooze...). */
export function Chip({
  label,
  selected,
  onPress,
  icon,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: IconName;
}) {
  const { colors, shadows } = useTheme();
  const fg = selected ? colors.onPrimarySoft : colors.text;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected }}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 44,
        paddingHorizontal: spacing.lg,
        borderRadius: radius.full,
        borderWidth: 1.5,
        borderColor: selected ? colors.primary : colors.border,
        backgroundColor: selected ? colors.primarySoft : pressed ? colors.surfaceSunken : colors.surface,
        boxShadow: pressed ? undefined : shadows.soft,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.xs + 2,
      })}>
      {selected ? (
        <Icon name="check" size={18} color={colors.primary} />
      ) : icon ? (
        <Icon name={icon} size={18} color={colors.textMuted} />
      ) : null}
      <AppText variant="label" style={{ color: fg }}>
        {label}
      </AppText>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>{children}</View>;
}

/** Round weekday toggle (M T W ...). */
export function DayToggle({
  label,
  accessibilityLabel,
  selected,
  onPress,
}: {
  label: string;
  accessibilityLabel: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors, shadows } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      hitSlop={2}
      style={{
        width: 44,
        height: 44,
        borderRadius: radius.full,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: selected ? colors.primary : colors.surfaceSunken,
        boxShadow: selected ? shadows.buttonQuiet : undefined,
      }}>
      <AppText variant="label" style={{ color: selected ? colors.onPrimary : colors.textMuted }}>
        {label}
      </AppText>
    </Pressable>
  );
}

/** A row with a radio dot, a title and a description: for tone and voice choices. */
export function ChoiceRow({
  title,
  description,
  selected,
  onPress,
  icon,
}: {
  title: string;
  description?: string;
  selected: boolean;
  onPress: () => void;
  icon?: IconName;
}) {
  const { colors, shadows } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected }}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        padding: spacing.md,
        paddingHorizontal: spacing.lg,
        borderRadius: radius.lg,
        borderCurve: 'continuous',
        borderWidth: 1.5,
        borderColor: selected ? colors.primary : colors.border,
        backgroundColor: selected ? colors.primarySoft : pressed ? colors.surfaceSunken : colors.surface,
        boxShadow: pressed ? undefined : shadows.soft,
        transform: [{ scale: pressed ? 0.99 : 1 }],
      })}>
      {icon ? <Icon name={icon} size={24} color={selected ? colors.primary : colors.textMuted} /> : null}
      <View style={{ flex: 1 }}>
        <AppText variant="bodyStrong" style={{ color: selected ? colors.onPrimarySoft : colors.text }}>
          {title}
        </AppText>
        {description ? (
          <AppText variant="caption" muted>
            {description}
          </AppText>
        ) : null}
      </View>
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: 12,
          borderWidth: 2,
          borderColor: selected ? colors.primary : colors.borderStrong,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        {selected ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colors.primary }} /> : null}
      </View>
    </Pressable>
  );
}

export type StatusTone = 'taken' | 'due' | 'late' | 'missed' | 'upcoming' | 'skipped';
const STATUS: Record<StatusTone, { bg: ColorName; fg: ColorName; icon?: IconName }> = {
  taken: { bg: 'successSoft', fg: 'success', icon: 'check' },
  due: { bg: 'primarySoft', fg: 'onPrimarySoft', icon: 'bellRing' },
  late: { bg: 'warningSoft', fg: 'warning', icon: 'warning' },
  missed: { bg: 'dangerSoft', fg: 'danger' },
  upcoming: { bg: 'surfaceSunken', fg: 'textMuted' },
  skipped: { bg: 'surfaceSunken', fg: 'textMuted', icon: 'skip' },
};

/** Coloured state label; always text plus colour, never colour alone. */
export function StatusPill({ tone, label }: { tone: StatusTone; label: string }) {
  const { colors } = useTheme();
  const s = STATUS[tone];
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: spacing.sm + 2,
        paddingVertical: 4,
        borderRadius: radius.full,
        backgroundColor: colors[s.bg],
      }}>
      {s.icon ? <Icon name={s.icon} size={15} color={colors[s.fg]} /> : null}
      <AppText variant="caption" style={{ color: colors[s.fg], fontWeight: '800' }}>
        {label}
      </AppText>
    </View>
  );
}
