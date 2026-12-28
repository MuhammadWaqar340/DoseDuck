import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';

import { AlarmSetupCard } from '@/components/alarm-setup';
import { Dosey } from '@/components/dosey';
import { OfflineBanner } from '@/components/offline-banner';
import { PondGradient } from '@/components/pond-gradient';
import { Screen } from '@/components/screen';
import {
  AppText,
  Banner,
  Button,
  Card,
  DoseyLoader,
  Icon,
  ProgressBar,
  SectionHeader,
  StatusPill,
  type StatusTone,
} from '@/components/ui';
import { doseDetail, medicineLabel, moodLine, type DuckMood } from '@/lib/dosey';
import { useStreak } from '@/lib/history';
import { useWelcomeOnce } from '@/lib/onboarding';
import { formatTrialEnd, hasFullAccess, isPurchased, trialDaysLeft } from '@/lib/plan';
import {
  buildDayDoses,
  isAnsweringEarly,
  isCourseOver,
  needsRefill,
  type DoseState,
  type TodayDose,
} from '@/lib/schedule';
import { useData } from '@/providers/data-provider';
import { radius, spacing, useTheme } from '@/theme';
import { showDialog } from '@/lib/dialog';

const STATE: Record<DoseState, { tone: StatusTone; label: string }> = {
  taken: { tone: 'taken', label: 'Taken' },
  skipped: { tone: 'skipped', label: 'Skipped' },
  missed: { tone: 'missed', label: 'Missed' },
  due: { tone: 'due', label: 'Due now' },
  late: { tone: 'late', label: 'Late' },
  upcoming: { tone: 'upcoming', label: 'Upcoming' },
};

function pickMood(doses: TodayDose[], lowStock: boolean): DuckMood {
  if (doses.some((d) => d.state === 'late')) return 'worried';
  if (doses.some((d) => d.state === 'due')) return 'reminding';
  if (lowStock) return 'concerned';
  if (doses.length > 0 && doses.every((d) => d.state === 'taken')) return 'proud';
  const hour = new Date().getHours();
  if (hour >= 22 || hour < 6) return 'sleepy';
  return doses.some((d) => d.state === 'upcoming') ? 'happy' : 'sleepy';
}

export default function Today() {
  const { colors, shadows } = useTheme();
  const { profile, medicines, todayLogs, refresh, isLoading, error, recordDose, undoDose } = useData();
  useWelcomeOnce();
  const [now, setNow] = useState(() => new Date());
  const [busy, setBusy] = useState<string | null>(null);

  // Keep due / late states fresh while the screen is open.
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  const doses = useMemo(
    () => buildDayDoses(medicines, todayLogs, now, now),
    [medicines, todayLogs, now],
  );
  const lowStock = medicines.filter((m) => m.active && !isCourseOver(m, now) && needsRefill(m));
  const mood = pickMood(doses, lowStock.length > 0);
  const duckName = profile?.duck_name ?? 'Dosey';
  const takenCount = doses.filter((d) => d.state === 'taken').length;

  /**
   * Taken or Skip on a dose that is still more than an hour away asks first: answering
   * it stops its reminder, so a tap on the wrong row could mean the real dose is missed.
   */
  function answer(dose: TodayDose, status: 'taken' | 'skipped') {
    if (!isAnsweringEarly(dose.scheduledFor)) {
      mark(dose, status);
      return;
    }
    const time = dose.scheduledFor.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const name = medicineLabel(dose.medicine);
    const taken = status === 'taken';
    showDialog(
      taken ? 'Mark as taken early?' : 'Skip this dose early?',
      `${name} is due at ${time}. If you ${taken ? 'mark it taken' : 'skip it'} now, ${duckName} won’t remind you at ${time}.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: taken ? 'Mark as taken' : 'Skip it', onPress: () => mark(dose, status) },
      ],
    );
  }

  async function mark(dose: TodayDose, status: 'taken' | 'skipped') {
    setBusy(dose.key);
    try {
      // Saved on the phone first, so this works offline too; it syncs when it can.
      await recordDose({
        medicineId: dose.medicine.id,
        scheduleId: dose.schedule.id,
        scheduledFor: dose.scheduledFor,
        status,
      });
    } catch (e) {
      showDialog('Could not save', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  async function undo(dose: TodayDose) {
    setBusy(dose.key);
    try {
      await undoDose(dose.medicine.id, dose.scheduledFor);
    } finally {
      setBusy(null);
    }
  }

  const greeting = profile?.display_name ? `Hi ${profile.display_name}!` : 'Hi there!';
  const today = now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <Screen refreshControl={<RefreshControl refreshing={isLoading && medicines.length > 0} onRefresh={refresh} colors={[colors.primary]} />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <AppText variant="overline" muted>
            {today}
          </AppText>
          <AppText variant="title" accessibilityRole="header">
            {greeting}
          </AppText>
        </View>
        {medicines.length > 0 ? <StreakChip /> : null}
      </View>

      {/* The shadow sits on an outer layer: the inner one clips the gradient to the round corners. */}
      <View style={{ borderRadius: radius.xl, borderCurve: 'continuous', backgroundColor: colors.pond, boxShadow: shadows.hero }}>
        <View
          style={{
            backgroundColor: colors.pond,
            borderRadius: radius.xl,
            borderCurve: 'continuous',
            overflow: 'hidden',
            padding: spacing.lg,
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
          }}>
          <PondGradient />
          <Dosey mood={mood} size={104} />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <AppText variant="subtitle" color="onPond">
              {moodLine(mood, profile?.tone ?? 'cheerful', duckName, profile?.display_name)}
            </AppText>
            {doses.length > 0 ? (
              <>
                <AppText variant="caption" color="onPondMuted">
                  {takenCount} of {doses.length} doses taken today
                </AppText>
                <View style={{ marginTop: spacing.xs }}>
                  <ProgressBar value={takenCount / doses.length} track="rgba(255, 255, 255, 0.2)" fill={colors.accent} />
                </View>
              </>
            ) : null}
          </View>
        </View>
      </View>

      {medicines.length > 0 ? <AlarmSetupCard compact /> : null}

      <OfflineBanner />

      {error ? (
        <Banner
          tone="danger"
          title="Couldn’t load your medicines"
          action={<Button title="Try again" size="sm" variant="secondary" onPress={refresh} />}>
          {error}
        </Banner>
      ) : null}

      {profile && !isPurchased(profile) && trialDaysLeft(profile) <= 3 ? (
        <Banner
          tone={hasFullAccess(profile) ? 'accent' : 'warning'}
          icon="star"
          action={<Button title="See unlock" size="sm" variant="secondary" onPress={() => router.push('/unlock')} />}>
          {hasFullAccess(profile)
            ? `Your free trial ends on ${formatTrialEnd(profile)}. One payment keeps Dosey’s alarm, voice and family alerts.`
            : 'Your free trial has ended. Reminders still come as normal notifications.'}
        </Banner>
      ) : null}

      {lowStock.map((m) => (
        <Banner key={m.id} tone="accent" icon="refill">
          {`${medicineLabel(m)} is running low: ${m.pill_count} left. Time to refill.`}
        </Banner>
      ))}

{isLoading && medicines.length === 0 ? (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <DoseyLoader variant="inline" label="Loading your medicines" />
          <AppText variant="label" style={{ flex: 1 }}>
            Loading your medicines
          </AppText>
        </Card>
      ) : null}

      {!isLoading && medicines.length === 0 ? (
        <Card style={{ alignItems: 'center', paddingVertical: spacing.xl }}>
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: radius.full,
              backgroundColor: colors.accentSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Icon name="tablet" size={34} color={colors.onAccentSoft} />
          </View>
          <AppText variant="headline" center>
            Add your first medicine
          </AppText>
          <AppText muted center>
            {duckName} will remind you when it&apos;s time, out loud.
          </AppText>
          <Button
            title="Add a medicine"
            icon="add"
            size="lg"
            style={{ alignSelf: 'stretch' }}
            onPress={() => router.push('/medicine/new')}
          />
        </Card>
      ) : null}

      {medicines.length > 0 ? <SectionHeader title="Today" /> : null}

      {!isLoading && medicines.length > 0 && doses.length === 0 ? (
        <Card>
          <AppText muted>No doses scheduled for today.</AppText>
        </Card>
      ) : null}

      {doses.map((dose) => (
        <DoseCard
          key={dose.key}
          dose={dose}
          busy={busy === dose.key}
          onTaken={() => answer(dose, 'taken')}
          onSkip={() => answer(dose, 'skipped')}
          onUndo={() => undo(dose)}
        />
      ))}

      <AppText variant="caption" muted center style={{ marginTop: spacing.sm }}>
        DoseDuck reminds and records. Ask your doctor or pharmacist before changing any dose.
      </AppText>
    </Screen>
  );
}

function DoseCard({
  dose,
  busy,
  onTaken,
  onSkip,
  onUndo,
}: {
  dose: TodayDose;
  busy: boolean;
  onTaken: () => void;
  onSkip: () => void;
  onUndo: () => void;
}) {
  const { colors } = useTheme();
  const done = dose.state === 'taken' || dose.state === 'skipped';
  const state = STATE[dose.state];
  const time = dose.scheduledFor.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return (
    <Card style={{ padding: spacing.md, opacity: done ? 0.8 : 1 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${medicineLabel(dose.medicine)} at ${time}, ${state.label}. Open medicine.`}
        onPress={() => router.push(`/medicine/${dose.medicine.id}`)}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.md, opacity: pressed ? 0.7 : 1 })}>
        <View
          style={{
            minWidth: 64,
            paddingHorizontal: spacing.sm,
            paddingVertical: spacing.sm,
            borderRadius: radius.md,
            backgroundColor: colors.surfaceAlt,
            alignItems: 'center',
          }}>
          <AppText variant="bodyStrong" style={{ fontWeight: '800' }}>
            {time}
          </AppText>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: dose.medicine.color }} />
            <AppText variant="subtitle" style={{ flexShrink: 1 }}>
              {medicineLabel(dose.medicine)}
            </AppText>
          </View>
          <AppText variant="caption" muted>
            {doseDetail(dose.medicine)}
          </AppText>
        </View>
        <StatusPill tone={state.tone} label={state.label} />
      </Pressable>
      {done ? (
        <View style={{ flexDirection: 'row' }}>
          <Button title="Undo" icon="undo" variant="ghost" size="sm" onPress={onUndo} loading={busy} />
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button title="Taken" icon="check" onPress={onTaken} loading={busy} style={{ flex: 2 }} />
          <Button title="Skip" variant="secondary" onPress={onSkip} disabled={busy} style={{ flex: 1 }} />
        </View>
      )}
    </Card>
  );
}

/** Streak count that opens History. Shows a calendar until there is a streak. */
function StreakChip() {
  const { colors, shadows } = useTheme();
  const { current } = useStreak();
  return (
    <Pressable
      onPress={() => router.push('/history')}
      accessibilityRole="button"
      accessibilityLabel={current > 0 ? `${current} days in a row. Open history` : 'Open history'}
      hitSlop={6}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.xs,
        minHeight: 44,
        paddingHorizontal: spacing.md,
        borderRadius: radius.full,
        backgroundColor: pressed ? colors.surfaceSunken : colors.surface,
        borderWidth: 1,
        borderColor: shadows.edge,
        boxShadow: pressed ? undefined : shadows.soft,
      })}>
      <Icon name={current > 0 ? 'streak' : 'calendar'} size={20} color={current > 0 ? colors.warning : colors.primary} />
      <AppText variant="label">{current > 0 ? current : 'History'}</AppText>
    </Pressable>
  );
}
