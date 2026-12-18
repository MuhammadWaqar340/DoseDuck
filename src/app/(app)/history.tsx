import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { OfflineBanner } from '@/components/offline-banner';
import { Screen } from '@/components/screen';
import { AppText, Banner, Card, Divider, Icon, IconButton, ListRow, SectionHeader, StatusPill, type StatusTone } from '@/components/ui';
import type { DoseLog } from '@/lib/database.types';
import { medicineLabel } from '@/lib/dosey';
import { dayResult, dosesForDay, loadDoseLogs, useStreak, type DayResult } from '@/lib/history';
import { formatScheduleTime, localDateString, startOfDay, type DoseState } from '@/lib/schedule';
import { useData } from '@/providers/data-provider';
import { radius, spacing, useTheme, type ColorName } from '@/theme';

const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const WEEK_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const RESULT_LABEL: Record<DayResult, string> = {
  all: 'all taken',
  some: 'some taken',
  missed: 'missed',
  none: 'nothing scheduled',
  open: 'still to come',
};

const CELL: Partial<Record<DayResult, { bg: ColorName; fg: ColorName }>> = {
  all: { bg: 'successSoft', fg: 'success' },
  some: { bg: 'warningSoft', fg: 'warning' },
  missed: { bg: 'dangerSoft', fg: 'danger' },
};

const PILL: Record<DoseState, { tone: StatusTone; label: string }> = {
  taken: { tone: 'taken', label: 'Taken' },
  skipped: { tone: 'skipped', label: 'Skipped' },
  missed: { tone: 'missed', label: 'Missed' },
  late: { tone: 'late', label: 'Late' },
  due: { tone: 'due', label: 'Due' },
  upcoming: { tone: 'upcoming', label: 'Later' },
};

const clock = (d: Date) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** Mondays first: 0 for Monday ... 6 for Sunday. */
const weekdayIndex = (d: Date) => (d.getDay() + 6) % 7;

/** Streak, this month's taken rate, a colour-coded calendar and the doses for one day. */
export default function History() {
  const { colors } = useTheme();
  const { medicines, profile, todayLogs } = useData();
  const userId = profile?.id;
  const streak = useStreak();
  const today = startOfDay(new Date());
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selected, setSelected] = useState(today);
  const [logs, setLogs] = useState<DoseLog[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isThisMonth = month.getFullYear() === today.getFullYear() && month.getMonth() === today.getMonth();

  useEffect(() => {
    if (!userId) return;
    let live = true;
    const from = new Date(month.getFullYear(), month.getMonth(), 1);
    const to = new Date(month.getFullYear(), month.getMonth() + 1, 0, 23, 59, 59, 999);
    loadDoseLogs(userId, from, to)
      .then((result) => {
        if (!live) return;
        if (result.complete) {
          setLogs(result.logs);
          setError(null);
        } else {
          // Offline, and this month was never loaded on this phone: don't show it as missed.
          setLogs(null);
          setError('This month isn’t saved on this phone yet. It will show once you’re back online.');
        }
      })
      .catch((e) => live && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
    // todayLogs: reload after a dose is answered or synced.
  }, [month, userId, todayLogs]);

  const days = useMemo(() => {
    if (!logs) return [];
    const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const now = new Date();
    return Array.from({ length: count }, (_, i) => {
      const day = new Date(month.getFullYear(), month.getMonth(), i + 1);
      const { doses, extra } = dosesForDay(medicines, logs, day, now);
      return { day, doses, extra, result: dayResult(doses, extra, day, now) };
    });
  }, [logs, medicines, month]);

  const answeredStates = days.flatMap((d) => [...d.doses.map((x) => x.state), ...d.extra.map((l) => l.status)])
    .filter((s) => s === 'taken' || s === 'skipped' || s === 'missed');
  const taken = answeredStates.filter((s) => s === 'taken').length;
  const rate = answeredStates.length ? Math.round((taken / answeredStates.length) * 100) : null;

  const chosen = days.find((d) => localDateString(d.day) === localDateString(selected));
  const monthName = month.toLocaleDateString([], { month: 'long', year: isThisMonth ? undefined : 'numeric' });

  function shiftMonth(by: number) {
    const next = new Date(month.getFullYear(), month.getMonth() + by, 1);
    setMonth(next);
    setLogs(null);
    const sameMonthAsToday = next.getFullYear() === today.getFullYear() && next.getMonth() === today.getMonth();
    setSelected(sameMonthAsToday ? today : next);
  }

  return (
    <Screen edges={['bottom']}>
      <OfflineBanner />
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <Card style={{ flex: 1, gap: spacing.xxs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <Icon name="streak" size={24} color={colors.warning} />
            <AppText variant="title">{streak.loaded ? streak.current : '–'}</AppText>
          </View>
          <AppText variant="caption" muted>
            {streak.current === 1 ? 'day in a row' : 'days in a row'}
          </AppText>
        </Card>
        <Card style={{ flex: 1, gap: spacing.xxs }}>
          <AppText variant="title">{rate === null ? '–' : `${rate}%`}</AppText>
          <AppText variant="caption" muted>
            {isThisMonth ? 'taken this month' : `taken in ${month.toLocaleDateString([], { month: 'long' })}`}
          </AppText>
        </Card>
      </View>

      <Card style={{ paddingVertical: spacing.xs, gap: 0 }}>
        <ListRow
          icon="pond"
          title="Dosey's pond"
          detail={streak.best > 0 ? `Best streak ${streak.best} days` : 'Grows as your streak grows'}
          onPress={() => router.push('/pond')}
        />
      </Card>

      {error ? (
        <Banner tone="danger" icon="warning" title="Couldn't load your history">
          {error}
        </Banner>
      ) : null}

      <Card style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <AppText variant="subtitle">{monthName}</AppText>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <IconButton icon="back" label="Previous month" onPress={() => shiftMonth(-1)} />
            <IconButton icon="forward" label="Next month" onPress={() => shiftMonth(1)} disabled={isThisMonth} />
          </View>
        </View>
        <View style={{ flexDirection: 'row' }}>
          {WEEK.map((d, i) => (
            <AppText key={i} variant="caption" muted center style={{ flex: 1, fontWeight: '800' }}>
              {d}
            </AppText>
          ))}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.xs }}>
          {Array.from({ length: weekdayIndex(month) }, (_, i) => (
            <View key={`pad${i}`} style={{ width: `${100 / 7}%` }} />
          ))}
          {days.map(({ day, result }) => {
            const cell = CELL[result];
            const isSelected = localDateString(day) === localDateString(selected);
            const isToday = localDateString(day) === localDateString(today);
            const future = day.getTime() > today.getTime();
            return (
              <View key={day.getDate()} style={{ width: `${100 / 7}%`, paddingHorizontal: 2 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${day.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}, ${RESULT_LABEL[result]}`}
                  accessibilityState={{ selected: isSelected, disabled: future }}
                  disabled={future}
                  onPress={() => setSelected(day)}
                  style={{
                    height: 40,
                    borderRadius: radius.sm,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: cell ? colors[cell.bg] : 'transparent',
                    borderWidth: isSelected ? 2 : 0,
                    borderColor: colors.primary,
                  }}>
                  <AppText
                    variant="label"
                    style={{
                      color: cell ? colors[cell.fg] : future ? colors.textMuted : colors.text,
                      textDecorationLine: isToday ? 'underline' : 'none',
                    }}>
                    {day.getDate()}
                  </AppText>
                </Pressable>
              </View>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
          {(['all', 'some', 'missed'] as const).map((r) => (
            <View key={r} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors[CELL[r]!.fg] }} />
              <AppText variant="caption" muted>
                {r === 'all' ? 'All taken' : r === 'some' ? 'Some' : 'Missed'}
              </AppText>
            </View>
          ))}
        </View>
      </Card>

      {chosen ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader
            title={
              localDateString(chosen.day) === localDateString(today)
                ? 'Today'
                : `${WEEK_LONG[weekdayIndex(chosen.day)]} ${chosen.day.getDate()}`
            }
          />
          {chosen.doses.length + chosen.extra.length === 0 ? (
            <AppText muted>No doses were scheduled this day.</AppText>
          ) : (
            <Card style={{ paddingVertical: spacing.xs, gap: 0 }}>
              {chosen.doses.map((d, i) => (
                <View key={d.key}>
                  {i > 0 ? <Divider /> : null}
                  <ListRow
                    title={medicineLabel(d.medicine)}
                    detail={[
                      formatScheduleTime(d.schedule.time_of_day),
                      d.log?.status === 'taken' ? `taken ${clock(new Date(d.log.logged_at))}` : null,
                      d.log?.skip_reason ?? null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                    right={<StatusPill tone={PILL[d.state].tone} label={PILL[d.state].label} />}
                  />
                </View>
              ))}
              {chosen.extra.map((l, i) => {
                const med = medicines.find((m) => m.id === l.medicine_id);
                return (
                  <View key={l.id}>
                    {i + chosen.doses.length > 0 ? <Divider /> : null}
                    <ListRow
                      title={med ? medicineLabel(med) : 'A removed medicine'}
                      detail={clock(new Date(l.scheduled_for))}
                      right={<StatusPill tone={PILL[l.status].tone} label={PILL[l.status].label} />}
                    />
                  </View>
                );
              })}
            </Card>
          )}
        </View>
      ) : null}

      <AppText variant="caption" muted center>
        History follows each medicine&apos;s current reminder times.
      </AppText>
    </Screen>
  );
}
