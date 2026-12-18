import * as Notifications from 'expo-notifications';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Dosey } from '@/components/dosey';
import { AppText, Button } from '@/components/ui';
import { doseDetail, medicineLabel, reminderMessage } from '@/lib/dosey';
import { snoozeReminder } from '@/lib/reminders';
import { hasFullAccess } from '@/lib/plan';
import { parseTime } from '@/lib/schedule';
import { hasOwnVoice, playOwnVoice, speakAsDosey, stopVoice } from '@/lib/voice';
import { useData } from '@/providers/data-provider';
import { radius, spacing, useTheme } from '@/theme';

const SKIP_REASONS = ['Felt sick', 'Ran out', 'Doctor said stop', 'Other'];

/** Full-screen reminder: big Dosey, the medicine, and Taken / Snooze / Skip. */
export default function Reminder() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ medicineId: string; scheduleId?: string; scheduledFor: string }>();
  const { medicines, profile, recordDose } = useData();
  const medicine = medicines.find((m) => m.id === params.medicineId);
  const scheduledFor = new Date(params.scheduledFor);
  const [busy, setBusy] = useState(false);
  const [askReason, setAskReason] = useState(false);

  const message =
    medicine && profile
      ? reminderMessage({
          medicine,
          time: scheduledFor.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
          tone: profile.tone,
          language: profile.language,
          duckName: profile.duck_name,
        })
      : '';

  // Speak as soon as the screen opens: the user's own recording if they chose it, else Dosey.
  useEffect(() => {
    if (!medicine || !profile || profile.voice_mode === 'silent') return;
    if (!hasFullAccess(profile)) return; // Dosey's voice is part of the one-time unlock
    if (profile.voice_mode === 'own_first' && hasOwnVoice(medicine.id)) {
      playOwnVoice(medicine.id);
    } else {
      speakAsDosey(message, profile.language);
    }
    return () => stopVoice();
  }, [medicine, profile, message]);

  function close() {
    stopVoice();
    Notifications.dismissAllNotificationsAsync().catch(() => {});
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  async function act(status: 'taken' | 'skipped', reason?: string) {
    if (!medicine) return;
    setBusy(true);
    try {
      // Saved on the phone first (works offline) and synced when it can be.
      await recordDose({
        medicineId: medicine.id,
        scheduleId: params.scheduleId || null,
        scheduledFor,
        status,
        skipReason: reason ?? null,
      });
      if (status === 'taken') {
        stopVoice();
        Notifications.dismissAllNotificationsAsync().catch(() => {});
        router.replace({
          pathname: '/thanks',
          params: { medicineId: medicine.id, takenAt: new Date().toISOString() },
        });
      } else {
        close();
      }
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function snooze() {
    if (!medicine || !profile) return;
    const schedule = medicine.schedules.find((s) => s.id === params.scheduleId);
    const { hour, minute } = schedule
      ? parseTime(schedule.time_of_day)
      : { hour: scheduledFor.getHours(), minute: scheduledFor.getMinutes() };
    await snoozeReminder(
      medicine,
      profile,
      { medicineId: medicine.id, scheduleId: params.scheduleId || null, hour, minute },
      scheduledFor,
    );
    close();
  }

  if (!medicine) {
    return (
      <SafeAreaView
        style={{ flex: 1, backgroundColor: colors.pond, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.xl }}>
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
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md }}>
        <View
          style={{
            width: 216,
            height: 216,
            borderRadius: radius.full,
            backgroundColor: 'rgba(255,255,255,0.10)',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Dosey mood="reminding" size={172} pill={medicine.color} />
        </View>
        <AppText variant="overline" color="accent" center>
          {`Time for your medicine · ${time}`}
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
            <Button key={r} title={r} variant="onPond" size="lg" onPress={() => act('skipped', r)} disabled={busy} />
          ))}
          <Button title="Back" icon="back" variant="ghostOnPond" onPress={() => setAskReason(false)} />
        </View>
      ) : (
        <View style={{ gap: spacing.md, paddingBottom: spacing.xl }}>
          <Button title="Taken" icon="check" variant="accent" size="hero" onPress={() => act('taken')} loading={busy} />
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <Button
              title={`Snooze ${profile?.snooze_minutes ?? 10} min`}
              icon="snooze"
              variant="onPond"
              size="lg"
              onPress={snooze}
              style={{ flex: 1 }}
            />
            <Button title="Skip" icon="skip" variant="onPond" size="lg" onPress={() => setAskReason(true)} style={{ flex: 1 }} />
          </View>
          <Button
            title="Say it again"
            icon="speaker"
            variant="ghostOnPond"
            onPress={() => profile && speakAsDosey(message, profile.language)}
          />
        </View>
      )}
    </SafeAreaView>
  );
}
