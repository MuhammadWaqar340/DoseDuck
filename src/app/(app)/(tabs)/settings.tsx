import * as Notifications from 'expo-notifications';
import { useEffect, useState } from 'react';
import { Alert, Linking, Platform, View } from 'react-native';

import { AlarmSetupCard } from '@/components/alarm-setup';
import { Screen } from '@/components/screen';
import { AppText, Button, Card, Chip, Field, Section } from '@/components/ui';
import { DoseyAlarm, hasDoseyAlarm, testNativeAlarm } from '@/lib/alarm';
import type { VoiceMode } from '@/lib/database.types';
import { LANGUAGES, TONES } from '@/lib/dosey';
import {
  CATEGORY_ID,
  CHANNEL_ID,
  getNotificationPermission,
  requestNotificationPermission,
  scheduledReminderCount,
} from '@/lib/reminders';
import { supabase } from '@/lib/supabase';
import { useData } from '@/providers/data-provider';
import { useAuth } from '@/providers/auth-provider';

const VOICE_MODES: { value: VoiceMode; label: string; description: string }[] = [
  { value: 'dosey', label: 'Dosey speaks', description: 'Dosey reads each reminder aloud' },
  { value: 'own_first', label: 'My recordings first', description: 'Plays your recording when a medicine has one' },
  { value: 'silent', label: 'Quiet', description: 'Silent notifications, no voice' },
];

const TRIAL_DAYS = 14;

export default function Settings() {
  const { session } = useAuth();
  const { profile, updateProfile, medicines } = useData();
  const [editedName, setDuckName] = useState<string | null>(null);
  const duckName = editedName ?? profile?.duck_name ?? 'Dosey';
  const [notificationsOn, setNotificationsOn] = useState<boolean | null>(null);
  const [scheduledCount, setScheduledCount] = useState(0);

  useEffect(() => {
    getNotificationPermission().then(setNotificationsOn);
    scheduledReminderCount().then(setScheduledCount);
  }, [medicines, profile]);

  async function save(patch: Parameters<typeof updateProfile>[0]) {
    try {
      await updateProfile(patch);
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
    }
  }

  async function enableNotifications() {
    const granted = await requestNotificationPermission();
    setNotificationsOn(granted);
    if (granted) await save({});
    else Linking.openSettings();
  }

  async function testReminder() {
    const first = medicines[0];
    if (hasDoseyAlarm && profile) {
      await testNativeAlarm(first, profile, 10);
      Alert.alert(
        'Test scheduled',
        `Lock your phone. In 10 seconds ${profile.duck_name} will appear on the lock screen and speak. Nothing is recorded.`,
      );
      return;
    }
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `${profile?.duck_name ?? 'Dosey'} test 🦆`,
        body: first
          ? `Quack! This is how a reminder for ${first.name} will look.`
          : 'Quack! This is how reminders will look.',
        data: first
          ? {
              medicineId: first.id,
              scheduleId: first.schedules[0]?.id ?? null,
              hour: new Date().getHours(),
              minute: new Date().getMinutes(),
              scheduledFor: new Date().toISOString(),
            }
          : {},
        categoryIdentifier: CATEGORY_ID,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 10,
        channelId: CHANNEL_ID,
      },
    });
    Alert.alert('Test scheduled', 'Lock your phone. Dosey will remind you in 10 seconds.');
  }

  const trialEnds = profile
    ? new Date(new Date(profile.trial_started_at).getTime() + TRIAL_DAYS * 86400_000)
    : null;

  return (
    <Screen>
      <AppText variant="title">Settings</AppText>

      <Card>
        <AppText variant="heading">Reminders</AppText>
        {notificationsOn === false ? (
          <>
            <AppText>
              Notifications are off, so Dosey can&apos;t remind you. Turn them on to get your reminders.
            </AppText>
            <Button title="Turn on notifications" onPress={enableNotifications} />
          </>
        ) : (
          <AppText muted>
            {scheduledCount} reminder{scheduledCount === 1 ? '' : 's'} scheduled on this phone.
          </AppText>
        )}
        {Platform.OS === 'android' ? (
          <AppText variant="small" muted>
            On Xiaomi, Oppo, Vivo and some Samsung phones, allow DoseDuck to auto-start and turn off
            battery optimisation so reminders are never delayed.
          </AppText>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button title="Send a test" variant="secondary" onPress={testReminder} />
          </View>
          {Platform.OS === 'android' ? (
            <View style={{ flex: 1 }}>
              <Button title="Phone settings" variant="secondary" onPress={() => Linking.openSettings()} />
            </View>
          ) : null}
        </View>
      </Card>

      <AlarmSetupCard />

      <Section title="Your duck">
        <Field
          label="Duck name"
          value={duckName}
          onChangeText={setDuckName}
          onEndEditing={() => duckName.trim() && duckName !== profile?.duck_name && save({ duck_name: duckName.trim() })}
          maxLength={40}
        />
      </Section>

      <Section title="Language">
        <AppText variant="small" muted>
          The language Dosey speaks and writes reminders in. It can differ from your phone&apos;s
          language.
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {LANGUAGES.map((l) => (
            <Chip key={l.value} label={l.label} selected={profile?.language === l.value} onPress={() => save({ language: l.value })} />
          ))}
        </View>
      </Section>

      <Section title="Tone">
        {TONES.map((t) => (
          <Chip
            key={t.value}
            label={`${t.label}: ${t.description}`}
            selected={profile?.tone === t.value}
            onPress={() => save({ tone: t.value })}
          />
        ))}
      </Section>

      <Section title="Voice">
        {VOICE_MODES.map((v) => (
          <Chip
            key={v.value}
            label={`${v.label}: ${v.description}`}
            selected={profile?.voice_mode === v.value}
            onPress={() => save({ voice_mode: v.value })}
          />
        ))}
      </Section>

      <Section title="Snooze length">
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[5, 10, 15, 30].map((m) => (
            <Chip key={m} label={`${m} min`} selected={profile?.snooze_minutes === m} onPress={() => save({ snooze_minutes: m })} />
          ))}
        </View>
      </Section>

      <Card>
        <AppText variant="heading">DoseDuck</AppText>
        {profile?.purchased_at ? (
          <AppText>Thank you! You own DoseDuck for life.</AppText>
        ) : (
          <AppText muted>
            Free trial{trialEnds ? ` until ${trialEnds.toLocaleDateString()}` : ''}. One payment unlocks
            DoseDuck forever. No subscription.
          </AppText>
        )}
      </Card>

      <Card>
        <AppText muted>Signed in as {session?.user.email}</AppText>
        <Button title="Sign out" variant="secondary" onPress={async () => {
            await Notifications.cancelAllScheduledNotificationsAsync();
            await DoseyAlarm?.cancelAll();
            await supabase.auth.signOut();
          }} />
      </Card>
    </Screen>
  );
}
