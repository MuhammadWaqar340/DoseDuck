import { View } from 'react-native';
import Svg, { Ellipse, Circle, Path, Rect } from 'react-native-svg';

import { Dosey } from '@/components/dosey';
import { Screen } from '@/components/screen';
import { AppText, Card, Divider, Icon } from '@/components/ui';
import { POND_REWARDS, useStreak } from '@/lib/history';
import { radius, spacing, useTheme } from '@/theme';

/**
 * Dosey's pond grows with the best streak so far. Nothing is ever taken away
 * after a missed day: the pond keeps what it has earned.
 */
export default function Pond() {
  const { colors, scheme, shadows } = useTheme();
  const dark = scheme === 'dark';
  const { current, best, loaded } = useStreak();
  const has = (day: number) => best >= day;
  const next = POND_REWARDS.find((r) => !has(r.day));
  const sky = dark ? '#16306E' : '#CFE0FF';

  return (
    <Screen edges={['bottom']}>
      <View style={{ borderRadius: radius.xl, borderCurve: 'continuous', backgroundColor: colors.pond, boxShadow: shadows.raised }}>
        <View
          style={{ height: 260, borderRadius: radius.xl, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.pond }}
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Dosey's pond. ${POND_REWARDS.filter((r) => has(r.day)).map((r) => r.title).join(', ') || 'Just Dosey for now'}.`}>
          <Svg width="100%" height="100%" viewBox="0 0 300 260" preserveAspectRatio="xMidYMid slice" style={{ position: 'absolute' }}>
            <Rect x={0} y={0} width={300} height={100} fill={sky} />
            {/* Banks and reeds */}
            <Ellipse cx={60} cy={100} rx={44} ry={16} fill="#22A559" />
            <Ellipse cx={252} cy={102} rx={50} ry={18} fill="#1E8E50" />
            <Rect x={36} y={64} width={6} height={36} rx={3} fill="#187A45" />
            <Ellipse cx={39} cy={62} rx={7} ry={13} fill="#8B5A2B" />
            <Rect x={52} y={74} width={5} height={28} rx={2.5} fill="#187A45" />
            <Ellipse cx={54.5} cy={72} rx={6} ry={11} fill="#8B5A2B" />
            {/* Ripples */}
            <Path d="M20 170 Q60 160 100 170" stroke="#FFFFFF" strokeOpacity={0.2} strokeWidth={6} fill="none" strokeLinecap="round" />
            <Path d="M190 224 Q230 214 270 224" stroke="#FFFFFF" strokeOpacity={0.2} strokeWidth={6} fill="none" strokeLinecap="round" />
            {has(3) ? <Ellipse cx={244} cy={176} rx={24} ry={8} fill="#22A559" /> : null}
            {has(14) ? (
              <>
                <Ellipse cx={70} cy={222} rx={20} ry={7} fill="#1E8E50" />
                <Circle cx={74} cy={216} r={6} fill="#E5527A" />
                <Circle cx={74} cy={216} r={2.5} fill="#FFC93C" />
              </>
            ) : null}
            {has(30) ? (
              <>
                <Rect x={232} y={66} width={36} height={28} rx={4} fill="#FFF3DA" />
                <Path d="M226 70 L250 48 L274 70 Z" fill="#E5527A" />
                <Rect x={245} y={78} width={10} height={16} rx={3} fill="#8B5A2B" />
              </>
            ) : null}
          </Svg>
          <View style={{ position: 'absolute', left: '50%', top: 92, marginLeft: -64 }}>
            <Dosey mood="happy" size={128} />
          </View>
          {has(7) ? (
            <>
              <View style={{ position: 'absolute', right: 34, top: 150 }}>
                <Dosey mood="happy" size={48} />
              </View>
              <View style={{ position: 'absolute', left: 26, top: 160 }}>
                <Dosey mood="sleepy" size={44} />
              </View>
            </>
          ) : null}
        </View>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }}>
        <AppText variant="headline" style={{ flex: 1 }}>
          {!loaded ? ' ' : current === 1 ? '1-day streak' : `${current}-day streak`}
        </AppText>
        {next ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.xs,
              backgroundColor: colors.accentSoft,
              borderRadius: radius.full,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.xs,
            }}>
            <Icon name="trophy" size={16} color={colors.onAccentSoft} />
            <AppText variant="label" color="onAccentSoft">{`Next: day ${next.day}`}</AppText>
          </View>
        ) : null}
      </View>

      <Card style={{ paddingVertical: spacing.xs, gap: 0 }}>
        {POND_REWARDS.map((r, i) => {
          const ok = has(r.day);
          return (
            <View key={r.day}>
              {i > 0 ? <Divider /> : null}
              <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56 }}
                accessible
                accessibilityLabel={`${r.title}, day ${r.day}, ${ok ? 'unlocked' : 'locked'}`}>
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: radius.md,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: ok ? colors.accentSoft : colors.surfaceSunken,
                  }}>
                  <Icon name={ok ? r.icon : 'lock'} size={20} color={ok ? colors.onAccentSoft : colors.textMuted} />
                </View>
                <AppText variant="bodyStrong" style={{ flex: 1, color: ok ? colors.text : colors.textMuted }}>
                  {r.title}
                </AppText>
                <AppText variant="caption" muted>{`Day ${r.day}`}</AppText>
              </View>
            </View>
          );
        })}
      </Card>

      <AppText variant="caption" muted center>
        Your best streak is {best} {best === 1 ? 'day' : 'days'}. A missed day never takes anything away from the pond.
      </AppText>
    </Screen>
  );
}
