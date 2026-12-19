import * as Notifications from 'expo-notifications';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PondGradient } from '@/components/pond-gradient';
import { HAPPY_MS, ReminderDosey, SLEEPY_MS, useWaitingMood } from '@/components/reminder-dosey';
import { AppText, Button } from '@/components/ui';
import { doseDetail, medicineLabel, reminderMessage } from '@/lib/dosey';
import { snoozeReminder } from '@/lib/reminders';
import { hasFullAccess } from '@/lib/plan';
import { parseTime } from '@/lib/schedule';
import { hasOwnVoice, playOwnVoice, speakAsDosey, stopVoice } from '@/lib/voice';
import { useData } from '@/providers/data-provider';
import { radius, spacing, useTheme } from '@/theme';

const SKIP_REASONS = ['Felt sick', 'Ran out', 'Doctor said stop', 'Other'];

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Full-screen reminder: Dosey floating in the pond, the medicine, and Taken / Snooze / Skip.
 * Dosey grows sad while the dose waits, gets sleepy on Snooze and flaps happily on Taken.
 */
export default function Reminder() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ medicineId: string; scheduleId?: string; scheduledFor: string; test?: string }>();
  // The Settings test: everything looks and sounds real, but nothing is recorded or snoozed.
  const isTest = params.test === '1';
  const { medicines, profile, recordDose } = useData();
  const medicine = medicines.find((m) => m.id === params.medicineId);
  const scheduledFor = new Date(params.scheduledFor);
  const [busy, setBusy] = useState(false);
  const [askReason, setAskReason] = useState(false);
  const waitingMood = useWaitingMood(scheduledFor);
  // Set when Taken or Snooze is pressed: Dosey reacts before the screen moves on.
  const [ending, setEnding] = useState<'happy' | 'sleepy' | null>(null);
  const reduceMotion = useReducedMotion();

  // Once Dosey turns sad, the line changes too: Dosey is still sick and the dose still waits.
  const stage = waitingMood === 'hopeful' ? 'due' : 'late';
  const message =
    medicine && profile
      ? reminderMessage({
          medicine,
          time: scheduledFor.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
          tone: profile.tone,
          language: profile.language,
          duckName: profile.duck_name,
          userName: profile.display_name,
          stage,
          seed: Math.floor(scheduledFor.getTime() / 60_000),
        })
      : '';

  // Speak as soon as the screen opens, and again when Dosey starts feeling sicker:
  // the user's own recording if they chose it, else Dosey.
  useEffect(() => {
    if (ending || !medicine || !profile || profile.voice_mode === 'silent') return;
    if (!hasFullAccess(profile)) return; // Dosey's voice is part of the one-time unlock
    if (profile.voice_mode === 'own_first' && hasOwnVoice(medicine.id)) {
      playOwnVoice(medicine.id);
    } else {
      speakAsDosey(message, profile.language);
    }
    return () => stopVoice();
    // `ending` is left out on purpose: Taken and Snooze stop the voice themselves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [medicine, profile, message]);

  function close() {
    stopVoice();
    Notifications.dismissAllNotificationsAsync().catch(() => {});
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  async function act(status: 'taken' | 'skipped', reason?: string) {
    if (!medicine || ending) return;
    const taken = status === 'taken';
    if (taken) {
      stopVoice();
      setEnding('happy');
    } else {
      setBusy(true);
    }
    if (isTest) {
      await wait(taken ? (reduceMotion ? 300 : HAPPY_MS) : 0);
      close();
      Alert.alert('That was a test', 'Nothing was recorded. Real reminders look and sound just like this.');
      return;
    }
    try {
      // Saved on the phone first (works offline) and synced when it can be.
      // Dosey's happy flap plays meanwhile.
      await Promise.all([
        recordDose({
          medicineId: medicine.id,
          scheduleId: params.scheduleId || null,
          scheduledFor,
          status,
          skipReason: reason ?? null,
        }),
        taken ? wait(reduceMotion ? 300 : HAPPY_MS) : null,
      ]);
      if (taken) {
        Notifications.dismissAllNotificationsAsync().catch(() => {});
        router.replace({
          pathname: '/thanks',
          params: { medicineId: medicine.id, takenAt: new Date().toISOString() },
        });
      } else {
        close();
      }
    } catch (e) {
      setEnding(null);
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function snooze() {
    if (!medicine || !profile || ending) return;
    const schedule = medicine.schedules.find((s) => s.id === params.scheduleId);
    const { hour, minute } = schedule
      ? parseTime(schedule.time_of_day)
      : { hour: scheduledFor.getHours(), minute: scheduledFor.getMinutes() };
    stopVoice();
    setEnding('sleepy');
    if (isTest) {
      await wait(reduceMotion ? 300 : SLEEPY_MS);
      close();
      return;
    }
    try {
      await Promise.all([
        snoozeReminder(
          medicine,
          profile,
          { medicineId: medicine.id, scheduleId: params.scheduleId || null, hour, minute },
          scheduledFor,
        ),
        wait(reduceMotion ? 300 : SLEEPY_MS),
      ]);
      close();
    } catch (e) {
      setEnding(null);
      Alert.alert('Could not snooze', e instanceof Error ? e.message : String(e));
    }
  }

  if (!medicine) {
    return (
      <SafeAreaView
        style={{ flex: 1, backgroundColor: colors.pond, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.xl }}>
        <PondGradient />
        <AppText color="onPond" center>
          This medicine is no longer in your list.
        </AppText>
        <Button title="Close" variant="accent" onPress={close} />
      </SafeAreaView>
    );
  }

  const time = scheduledFor.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.pond, paddingHorizontal: spacing.xl }}>
      <PondGradient />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md }}>
        <ReminderDosey mood={ending ?? waitingMood} size={216} pill={medicine.color} />
        <AppText variant="overline" color="accent" center>
          {isTest ? `Test reminder · ${time}` : `Time for your medicine · ${time}`}
        </AppText>
        <AppText variant="display" color="onPond" center accessibilityRole="header">
          {medicineLabel(medicine)}
        </AppText>
        <AppText variant="subtitle" color="onPondMuted" center>
          {doseDetail(medicine)}
        </AppText>
        {message ? (
          <View
            style={{
              backgroundColor: 'rgba(255,255,255,0.12)',
              borderRadius: radius.lg,
              paddingHorizontal: spacing.lg,
              paddingVertical: spacing.md,
              marginTop: spacing.sm,
            }}>
            <AppText color="onPond" center style={{ fontSize: 19, lineHeight: 27 }}>
              {message}
            </AppText>
          </View>
        ) : null}
      </View>

      {askReason ? (
        <View style={{ gap: spacing.md, paddingBottom: spacing.xl }}>
          <AppText variant="headline" color="onPond" center>
            Why are you skipping?
          </AppText>
          {SKIP_REASONS.map((r) => (
            <Button key={r} title={r} variant="outlineOnPond" onPress={() => act('skipped', r)} disabled={busy} />
          ))}
          <Button title="Back" icon="back" variant="ghostOnPond" onPress={() => setAskReason(false)} />
        </View>
      ) : (
        <View style={{ gap: spacing.md, paddingBottom: spacing.xl }}>
          <Button title="Taken" icon="check" variant="accent" size="lg" onPress={() => act('taken')} disabled={ending === 'sleepy'} />
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <Button
              title={`Snooze ${profile?.snooze_minutes ?? 10} min`}
              icon="snooze"
              variant="outlineOnPond"
              onPress={snooze}
              disabled={!!ending}
              fit
              style={{ flex: 1, paddingHorizontal: spacing.md }}
            />
            <Button
              title="Skip"
              icon="skip"
              variant="outlineOnPond"
              onPress={() => setAskReason(true)}
              disabled={!!ending}
              fit
              style={{ flex: 1, paddingHorizontal: spacing.md }}
            />
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}
