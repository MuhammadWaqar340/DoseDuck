import * as Notifications from 'expo-notifications';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Dosey } from '@/components/dosey';
import { AppText, Button, Chip } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { logDose } from '@/lib/api';
import { FORMS, medicineLabel, reminderMessage } from '@/lib/dosey';
import { snoozeReminder } from '@/lib/reminders';
import { parseTime } from '@/lib/schedule';
import { useTheme } from '@/lib/use-theme';
import { hasOwnVoice, playOwnVoice, speakAsDosey, stopVoice } from '@/lib/voice';
import { useData } from '@/providers/data-provider';

const SKIP_REASONS = ['Felt sick', 'Ran out', 'Doctor said stop', 'Other'];

/** Full-screen reminder: big Dosey, the medicine, and Taken / Snooze / Skip. */
export default function Reminder() {
  const theme = useTheme();
  const params = useLocalSearchParams<{ medicineId: string; scheduleId?: string; scheduledFor: string }>();
  const { medicines, profile, refresh } = useData();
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
      await logDose({
        medicineId: medicine.id,
        scheduleId: params.scheduleId || null,
        scheduledFor,
        status,
        skipReason: reason ?? null,
      });
      await refresh();
      close();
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
      <SafeAreaView style={styles.center}>
        <AppText muted>This medicine is no longer in your list.</AppText>
        <Button title="Close" onPress={close} />
      </SafeAreaView>
    );
  }

  const form = FORMS.find((f) => f.value === medicine.form);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.pond }]}>
      <View style={styles.center}>
        <Dosey mood="reminding" size={220} color={medicine.color} />
        <AppText variant="title" style={styles.white}>
          {form?.emoji} {medicineLabel(medicine)}
        </AppText>
        <AppText style={[styles.white, { fontSize: 20, lineHeight: 28 }]}>{message}</AppText>
        <AppText style={styles.white}>
          Dose: {medicine.dose_amount} {form?.label.toLowerCase()}
        </AppText>
      </View>

      {askReason ? (
        <View style={styles.actions}>
          <AppText style={styles.white}>Why are you skipping?</AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
            {SKIP_REASONS.map((r) => (
              <Chip key={r} label={r} selected={false} onPress={() => act('skipped', r)} />
            ))}
          </View>
          <Button title="Back" variant="ghost" onPress={() => setAskReason(false)} />
        </View>
      ) : (
        <View style={styles.actions}>
          <Button title="Taken" icon="✅" onPress={() => act('taken')} loading={busy} big />
          <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button title={`Snooze ${profile?.snooze_minutes ?? 10} min`} icon="⏰" variant="secondary" onPress={snooze} />
            </View>
            <View style={{ flex: 1 }}>
              <Button title="Skip" variant="secondary" onPress={() => setAskReason(true)} />
            </View>
          </View>
          <Button
            title="Repeat"
            icon="🔊"
            variant="ghost"
            onPress={() => profile && speakAsDosey(message, profile.language)}
          />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: Spacing.lg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.md },
  white: { color: '#FFFFFF', textAlign: 'center' },
  actions: { gap: Spacing.sm, paddingBottom: Spacing.md },
});
