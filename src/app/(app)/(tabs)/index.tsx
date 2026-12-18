import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { AlarmSetupCard } from '@/components/alarm-setup';
import { Dosey } from '@/components/dosey';
import { Screen } from '@/components/screen';
import { AppText, Button, Card } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { logDose, undoDose } from '@/lib/api';
import { FORMS, medicineLabel, moodLine, type DuckMood } from '@/lib/dosey';
import { buildDayDoses, needsRefill, type DoseState, type TodayDose } from '@/lib/schedule';
import { useTheme } from '@/lib/use-theme';
import { useData } from '@/providers/data-provider';

const STATE_LABEL: Record<DoseState, string> = {
  taken: 'Taken',
  skipped: 'Skipped',
  missed: 'Missed',
  due: 'Due now',
  late: 'Late',
  upcoming: 'Upcoming',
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
  const theme = useTheme();
  const { profile, medicines, todayLogs, refresh, isLoading, error } = useData();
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
  const lowStock = medicines.filter((m) => m.active && needsRefill(m));
  const mood = pickMood(doses, lowStock.length > 0);
  const duckName = profile?.duck_name ?? 'Dosey';
  const takenCount = doses.filter((d) => d.state === 'taken').length;

  async function mark(dose: TodayDose, status: 'taken' | 'skipped') {
    setBusy(dose.key);
    try {
      await logDose({
        medicineId: dose.medicine.id,
        scheduleId: dose.schedule.id,
        scheduledFor: dose.scheduledFor,
        status,
      });
      await refresh();
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  async function undo(dose: TodayDose) {
    setBusy(dose.key);
    try {
      await undoDose(dose.medicine.id, dose.scheduledFor);
      await refresh();
    } finally {
      setBusy(null);
    }
  }

  const greeting = profile?.display_name ? `Hi ${profile.display_name}!` : 'Hi there!';

  return (
    <Screen refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refresh} />}>
      <View style={[styles.pond, { backgroundColor: theme.pond }]}>
        <Dosey mood={mood} size={130} />
        <View style={{ flex: 1, gap: 4 }}>
          <AppText variant="heading" style={{ color: '#FFFFFF' }}>
            {greeting}
          </AppText>
          <AppText style={{ color: '#FFFFFF' }}>
            {moodLine(mood, profile?.tone ?? 'cheerful', duckName)}
          </AppText>
          {doses.length > 0 ? (
            <AppText variant="small" style={{ color: '#EAF7FF' }}>
              {takenCount} of {doses.length} doses taken today
            </AppText>
          ) : null}
        </View>
      </View>

      {medicines.length > 0 ? <AlarmSetupCard compact /> : null}

      {error ? (
        <Card>
          <AppText style={{ color: theme.danger }}>Couldn&apos;t load your medicines: {error}</AppText>
          <Button title="Try again" variant="secondary" onPress={refresh} />
        </Card>
      ) : null}

      {lowStock.map((m) => (
        <Card key={m.id} style={{ borderColor: theme.primary }}>
          <AppText>
            📦 {medicineLabel(m)} is running low ({m.pill_count} left). Time to refill.
          </AppText>
        </Card>
      ))}

      <AppText variant="heading">Today</AppText>

      {!isLoading && medicines.length === 0 ? (
        <Card style={{ alignItems: 'center' }}>
          <AppText style={{ textAlign: 'center' }}>
            {duckName} has nothing to look after yet. Add your first medicine and {duckName} will
            remind you when it&apos;s time.
          </AppText>
          <Button title="Add a medicine" icon="➕" onPress={() => router.push('/medicine/new')} />
        </Card>
      ) : null}

      {!isLoading && medicines.length > 0 && doses.length === 0 ? (
        <Card>
          <AppText muted>No doses scheduled for today.</AppText>
        </Card>
      ) : null}

      {doses.map((dose) => {
        const done = dose.state === 'taken' || dose.state === 'skipped';
        const form = FORMS.find((f) => f.value === dose.medicine.form);
        const stateColor =
          dose.state === 'taken'
            ? theme.success
            : dose.state === 'missed' || dose.state === 'late'
              ? theme.danger
              : dose.state === 'due'
                ? theme.primary
                : theme.textSecondary;
        return (
          <Card key={dose.key} style={{ opacity: done ? 0.75 : 1 }}>
            <Pressable
              onPress={() => router.push(`/medicine/${dose.medicine.id}`)}
              style={styles.row}>
              <View style={[styles.time, { backgroundColor: theme.muted }]}>
                <AppText style={{ fontWeight: '700' }}>
                  {dose.scheduledFor.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                </AppText>
              </View>
              <View style={{ flex: 1 }}>
                <AppText style={{ fontWeight: '700' }}>
                  {form?.emoji} {medicineLabel(dose.medicine)}
                </AppText>
                <AppText variant="small" muted>
                  {dose.medicine.dose_amount} {form?.label.toLowerCase()}
                </AppText>
              </View>
              <AppText variant="small" style={{ color: stateColor, fontWeight: '700' }}>
                {STATE_LABEL[dose.state]}
              </AppText>
            </Pressable>
            {done ? (
              <Button title="Undo" variant="ghost" onPress={() => undo(dose)} loading={busy === dose.key} />
            ) : (
              <View style={styles.row}>
                <View style={{ flex: 2 }}>
                  <Button
                    title="Taken"
                    icon="✅"
                    onPress={() => mark(dose, 'taken')}
                    loading={busy === dose.key}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Button title="Skip" variant="secondary" onPress={() => mark(dose, 'skipped')} />
                </View>
              </View>
            )}
          </Card>
        );
      })}

      <AppText variant="small" muted style={{ textAlign: 'center' }}>
        DoseDuck reminds and records. Ask your doctor or pharmacist before changing any dose.
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pond: {
    borderRadius: Radius.lg,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  time: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: Radius.sm },
});
