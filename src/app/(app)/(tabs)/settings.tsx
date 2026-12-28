import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import * as Updates from 'expo-updates';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Platform, View } from 'react-native';

import { AlarmSetupCard } from '@/components/alarm-setup';
import { Screen } from '@/components/screen';
import { Dosey } from '@/components/dosey';
import { MadeBy } from '@/components/made-by';
import {
  AppText,
  Banner,
  Button,
  Card,
  Chip,
  ChipRow,
  ChoiceRow,
  Divider,
  Field,
  type IconName,
  ListRow,
  Section,
} from '@/components/ui';
import { DoseyAlarm, hasDoseyAlarm, setNativeReporting, testNativeAlarm } from '@/lib/alarm';
import { forgetDeviceKey } from '@/lib/flock';
import { clearUserCache } from '@/lib/offline-cache';
import { flushOutbox } from '@/lib/outbox';
import { deleteOwnVoice, speakAsDosey } from '@/lib/voice';
import { setVoiceStyle, useVoiceStyle, VOICE_STYLES, type VoiceStyle } from '@/lib/voice-style';
import { unregisterFamilyAlerts } from '@/lib/push';
import { LANGUAGES, takenMessage, TONE_ICONS, TONES, VOICE_MODES } from '@/lib/dosey';
import { formatTrialEnd, hasFullAccess, isPurchased } from '@/lib/plan';
import {
  CATEGORY_ID,
  CHANNEL_ID,
  getNotificationPermission,
  requestNotificationPermission,
  scheduledReminderCount,
} from '@/lib/reminders';
import { SITE_HOST, SITE_PAGES, SUPPORT_EMAIL, supportMailto } from '@/lib/site';
import { supabase } from '@/lib/supabase';
import { useData } from '@/providers/data-provider';
import { useAuth } from '@/providers/auth-provider';
import { setThemePreference, spacing, useThemePreference, type ThemePreference } from '@/theme';
import { showDialog } from '@/lib/dialog';

const APPEARANCE: { value: ThemePreference; title: string; description: string; icon: IconName }[] = [
  { value: 'system', title: 'Automatic', description: 'Match your phone’s light or dark mode', icon: 'themeAuto' },
  { value: 'light', title: 'Light', description: 'Always light, even when your phone is dark', icon: 'themeLight' },
  { value: 'dark', title: 'Dark', description: 'Always dark, easier on the eyes at night', icon: 'themeDark' },
];

export default function Settings() {
  const { session } = useAuth();
  const { profile, updateProfile, medicines, resyncReminders } = useData();
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editedName, setDuckName] = useState<string | null>(null);
  const duckName = editedName ?? profile?.duck_name ?? 'Dosey';
  const [editedUserName, setUserName] = useState<string | null>(null);
  const userName = editedUserName ?? profile?.display_name ?? '';
  const [notificationsOn, setNotificationsOn] = useState<boolean | null>(null);
  const [scheduledCount, setScheduledCount] = useState(0);
  const themePreference = useThemePreference();
  const voiceStyle = useVoiceStyle();

  useEffect(() => {
    getNotificationPermission().then(setNotificationsOn);
    scheduledReminderCount().then(setScheduledCount);
  }, [medicines, profile]);

  async function save(patch: Parameters<typeof updateProfile>[0]) {
    try {
      await updateProfile(patch);
    } catch (e) {
      showDialog('Could not save', e instanceof Error ? e.message : String(e));
    }
  }

  /** Switch Dosey's voice, re-arm the lock-screen alarms with it and let the user hear it. */
  function pickVoiceStyle(style: VoiceStyle) {
    if (style !== voiceStyle) {
      setVoiceStyle(style);
      resyncReminders().catch((e) => console.warn('Could not schedule reminders', e));
    }
    if (profile) {
      const line = takenMessage({ tone: profile.tone, language: profile.language, duckName: profile.duck_name, userName: profile.display_name });
      speakAsDosey(line, profile.language, style);
    }
  }

  async function enableNotifications() {
    const granted = await requestNotificationPermission();
    setNotificationsOn(granted);
    if (granted) await resyncReminders().catch((e) => console.warn('Could not schedule reminders', e));
    else Linking.openSettings();
  }

  async function testReminder() {
    const first = medicines[0];
    if (hasDoseyAlarm && profile) {
      await testNativeAlarm(first, profile, 10);
      showDialog(
        'Test scheduled',
        `Lock your phone. In 10 seconds ${profile.duck_name} will appear on the lock screen and speak. Nothing is recorded.`,
      );
      return;
    }
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `${profile?.duck_name ?? 'Dosey'} test`,
        body: first
          ? `Quack! This is how a reminder for ${first.name} will look.`
          : 'Quack! This is how reminders will look.',
        // A test: the reminder screen opens as usual, but Taken and Skip record nothing.
        data: first
          ? {
              medicineId: first.id,
              scheduleId: first.schedules[0]?.id ?? null,
              hour: new Date().getHours(),
              minute: new Date().getMinutes(),
              scheduledFor: new Date().toISOString(),
              test: true,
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
    showDialog('Test scheduled', 'Lock your phone. Dosey will remind you in 10 seconds.');
  }

  async function checkForUpdate() {
    if (!Updates.isEnabled) {
      showDialog('Updates', 'This copy of DoseDuck can’t download updates.');
      return;
    }
    setCheckingUpdate(true);
    try {
      const check = await Updates.checkForUpdateAsync();
      if (!check.isAvailable) {
        showDialog('You’re up to date', 'You have the newest version of DoseDuck.');
        return;
      }
      await Updates.fetchUpdateAsync();
      showDialog('Update ready', 'DoseDuck will restart to finish updating.', [
        { text: 'Later', style: 'cancel' },
        { text: 'Restart now', onPress: () => Updates.reloadAsync().catch(() => {}) },
      ]);
    } catch (e) {
      showDialog('Couldn’t check for updates', e instanceof Error ? e.message : String(e));
    } finally {
      setCheckingUpdate(false);
    }
  }

  /** Nothing about this account stays on the phone, except answers still waiting to sync. */
  async function cleanUpThisPhone(flush: boolean) {
    await Notifications.cancelAllScheduledNotificationsAsync();
    await DoseyAlarm?.cancelAll();
    setNativeReporting(null);
    // Stop this phone reporting doses or getting family alerts for this account.
    await Promise.all([forgetDeviceKey(), unregisterFamilyAlerts()]).catch((e) =>
      console.warn('Sign-out cleanup failed', e),
    );
    if (profile) {
      if (flush) await flushOutbox(profile.id).catch(() => {});
      await clearUserCache(profile.id).catch((e) => console.warn('Could not clear the offline cache', e));
    }
  }

  async function signOut() {
    await cleanUpThisPhone(true);
    const { error } = await supabase.auth.signOut();
    // Offline, the session can't be revoked on the server; sign out of this phone anyway.
    if (error) await supabase.auth.signOut({ scope: 'local' });
  }

  /** Signing out cancels every reminder on this phone, so it asks first. */
  function confirmSignOut() {
    const duck = profile?.duck_name ?? 'Dosey';
    showDialog(
      'Sign out?',
      `${duck} won’t remind you about any medicine on this phone until you sign in again. Doses you marked while offline are sent first.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign out', style: 'destructive', onPress: () => signOut().catch((e) => console.warn('Sign-out failed', e)) },
      ],
    );
  }

  function confirmDeleteAccount() {
    showDialog(
      'Delete your account?',
      'This removes your medicines, history, voice recordings and family links for good. It can’t be undone. If you bought DoseDuck, you can restore it later on a new account with the same Google account.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete account', style: 'destructive', onPress: deleteAccount },
      ],
    );
  }

  async function deleteAccount() {
    setDeleting(true);
    try {
      // Before the account goes: these calls need the session.
      await cleanUpThisPhone(false);
      const { error } = await supabase.rpc('delete_my_account');
      if (error) throw new Error(error.message);
      medicines.forEach((m) => deleteOwnVoice(m.id));
      await supabase.auth.signOut({ scope: 'local' });
    } catch (e) {
      // Put this phone's reminders back, since the account is still there.
      await resyncReminders().catch(() => {});
      showDialog('Could not delete your account', e instanceof Error ? e.message : String(e));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Screen>
      <AppText variant="title" accessibilityRole="header">
        Settings
      </AppText>

      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Dosey mood="happy" size={72} animate={false} />
        <View style={{ flex: 1, gap: spacing.md }}>
          <Field
            label="Duck name"
            value={duckName}
            onChangeText={setDuckName}
            onEndEditing={() => duckName.trim() && duckName !== profile?.duck_name && save({ duck_name: duckName.trim() })}
            maxLength={40}
          />
          <Field
            label="Your name"
            hint={`What ${profile?.duck_name ?? 'Dosey'} calls you in reminders`}
            placeholder="What should Dosey call you?"
            value={userName}
            onChangeText={setUserName}
            onEndEditing={() => {
              const next = userName.trim() || null;
              if (next !== (profile?.display_name ?? null)) save({ display_name: next });
            }}
            autoCapitalize="words"
            autoComplete="given-name"
            maxLength={40}
          />
        </View>
      </Card>

      <Section title="Language">
        <AppText variant="caption" muted>
          The language Dosey speaks and writes reminders in. It can differ from your phone&apos;s language.
        </AppText>
        <ChipRow>
          {LANGUAGES.map((l) => (
            <Chip key={l.value} label={l.label} selected={profile?.language === l.value} onPress={() => save({ language: l.value })} />
          ))}
        </ChipRow>
      </Section>

      <Section title="Tone">
        {TONES.map((t) => (
          <ChoiceRow
            key={t.value}
            icon={TONE_ICONS[t.value]}
            title={t.label}
            description={t.description}
            selected={profile?.tone === t.value}
            onPress={() => save({ tone: t.value })}
          />
        ))}
      </Section>

      <Section title="Voice">
        {VOICE_MODES.map((v) => (
          <ChoiceRow
            key={v.value}
            icon={v.icon}
            title={v.label}
            description={v.description}
            selected={profile?.voice_mode === v.value}
            onPress={() => save({ voice_mode: v.value })}
          />
        ))}
      </Section>

      {profile?.voice_mode !== 'silent' ? (
        <Section title={`How ${profile?.duck_name ?? 'Dosey'} sounds`}>
          <AppText variant="caption" muted>
            Tap one to hear it. Your own recordings always play as you recorded them.
          </AppText>
          {VOICE_STYLES.map((v) => (
            <ChoiceRow
              key={v.value}
              icon={v.icon}
              title={v.label}
              description={v.description}
              selected={voiceStyle === v.value}
              onPress={() => pickVoiceStyle(v.value)}
            />
          ))}
        </Section>
      ) : null}

      <Section title="Snooze length">
        <ChipRow>
          {[5, 10, 15, 30].map((m) => (
            <Chip key={m} label={`${m} min`} selected={profile?.snooze_minutes === m} onPress={() => save({ snooze_minutes: m })} />
          ))}
        </ChipRow>
      </Section>

      <Section title="Appearance">
        {APPEARANCE.map((a) => (
          <ChoiceRow
            key={a.value}
            icon={a.icon}
            title={a.title}
            description={a.description}
            selected={themePreference === a.value}
            onPress={() => setThemePreference(a.value)}
          />
        ))}
      </Section>

      <Section title="Reminders">
        {notificationsOn === false ? (
          <Banner
            tone="warning"
            title="Notifications are off"
            action={<Button title="Turn on notifications" size="sm" onPress={enableNotifications} />}>
            Dosey can&apos;t remind you until they are on.
          </Banner>
        ) : null}
        <Card style={{ paddingVertical: spacing.xs, gap: 0 }}>
          <ListRow
            icon="bellRing"
            title="Send a test"
            detail={`Dosey rings in 10 seconds. ${scheduledCount} reminder${scheduledCount === 1 ? '' : 's'} on this phone.`}
            onPress={testReminder}
          />
          {Platform.OS === 'android' ? (
            <>
              <Divider />
              <ListRow icon="settings" title="Phone settings" detail="Notifications, battery and auto-start" onPress={() => Linking.openSettings()} />
            </>
          ) : null}
        </Card>
        {Platform.OS === 'android' ? (
          <AppText variant="caption" muted>
            On Xiaomi, Oppo, Vivo and some Samsung phones, allow DoseDuck to auto-start and turn off battery
            optimisation so reminders are never delayed.
          </AppText>
        ) : null}
      </Section>

      <AlarmSetupCard />

      <Section title="DoseDuck">
        {profile && isPurchased(profile) ? (
          <Banner tone="success" icon="verified">
            Thank you! You own DoseDuck for life.
          </Banner>
        ) : profile ? (
          <Banner
            tone={hasFullAccess(profile) ? 'accent' : 'warning'}
            icon="star"
            action={<Button title="Unlock for life" size="sm" onPress={() => router.push('/unlock')} />}>
            {hasFullAccess(profile)
              ? `Free trial until ${formatTrialEnd(profile)}. One payment keeps everything. No subscription.`
              : `Your free trial ended on ${formatTrialEnd(profile)}. Reminders still come as normal notifications. Unlock to bring back Dosey’s alarm, voice and family alerts.`}
          </Banner>
        ) : null}
      </Section>

      <Section title="Account">
        <Card style={{ paddingVertical: spacing.xs, gap: 0 }}>
          <ListRow icon="account" title={session?.user.email ?? 'Signed in'} detail="Signed in" />
          <Divider />
          <ListRow icon="key" title="Change password" onPress={() => router.push('/update-password')} />
          <Divider />
          <ListRow icon="signOut" title="Sign out" destructive onPress={confirmSignOut} right={null} />
        </Card>
        <Button
          title="Delete account"
          icon="delete"
          variant="ghost"
          size="sm"
          loading={deleting}
          onPress={confirmDeleteAccount}
          style={{ alignSelf: 'flex-start' }}
        />
      </Section>

      <Section title="Help and support">
        <Card style={{ paddingVertical: spacing.xs, gap: 0 }}>
          <ListRow icon="mail" title="Email support" detail={SUPPORT_EMAIL} onPress={emailSupport} />
          <Divider />
          <ListRow icon="help" title="Help and questions" onPress={() => openPage(SITE_PAGES.help)} />
          <Divider />
          <ListRow icon="web" title="DoseDuck website" detail={SITE_HOST} onPress={() => openPage(SITE_PAGES.home)} />
          <Divider />
          <ListRow icon="terms" title="Terms of use" onPress={() => openPage(SITE_PAGES.terms)} />
          <Divider />
          <ListRow icon="deleteData" title="Delete my data" detail="How deleting your account works" onPress={() => openPage(SITE_PAGES.deleteData)} />
        </Card>
      </Section>

      <Section title="About">
        <Card style={{ paddingVertical: spacing.xs, gap: 0 }}>
          <ListRow
            icon="info"
            title={`DoseDuck ${Constants.expoConfig?.version ?? ''}`.trim()}
            detail={versionDetail()}
          />
          <Divider />
          <ListRow
            icon="replay"
            title={checkingUpdate ? 'Checking…' : 'Check for updates'}
            onPress={checkingUpdate ? undefined : checkForUpdate}
          />
          <Divider />
          <ListRow icon="lock" title="Privacy policy" onPress={openPrivacyPolicy} />
        </Card>
        <AppText variant="caption" muted>
          DoseDuck reminds and records. It does not give medical advice. Ask your doctor or pharmacist before
          changing any dose.
        </AppText>
      </Section>

      <MadeBy />
    </Screen>
  );
}

/** Opens the mail app with a message to support that already names the version. */
async function emailSupport() {
  const details = [
    `DoseDuck ${Constants.expoConfig?.version ?? ''}`.trim(),
    versionDetail(),
    `${Platform.OS === 'android' ? 'Android' : 'iOS'} ${Platform.Version}`,
  ].join(' · ');
  try {
    await Linking.openURL(supportMailto(details));
  } catch {
    showDialog('Email us', `No email app opened. Write to us at ${SUPPORT_EMAIL}.`);
  }
}

/** Opens a page of the DoseDuck website in the browser. */
async function openPage(url: string) {
  try {
    await Linking.openURL(url);
  } catch {
    showDialog('Couldn’t open the page', url);
  }
}

/** Opens the privacy policy on the website; the same text is built into the app if no browser opens. */
async function openPrivacyPolicy() {
  try {
    await Linking.openURL(SITE_PAGES.privacy);
  } catch {
    router.push('/privacy');
  }
}

/** Which update is running, so a bug report can say exactly what was installed. */
function versionDetail(): string {
  if (!Updates.isEnabled || Updates.isEmbeddedLaunch || !Updates.updateId) return 'Built-in version';
  const when = Updates.createdAt
    ? Updates.createdAt.toLocaleDateString([], { day: 'numeric', month: 'short' })
    : null;
  return `Update ${Updates.updateId.slice(0, 8)}${when ? ` from ${when}` : ''}`;
}
