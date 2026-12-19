import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { AlarmSetupCard } from '@/components/alarm-setup';
import { Dosey } from '@/components/dosey';
import { Screen } from '@/components/screen';
import { AppText, Banner, Button, Chip, ChipRow, ChoiceRow, ErrorText, Field, Section } from '@/components/ui';
import { hasDoseyAlarm } from '@/lib/alarm';
import type { DoseyTone, DuckLanguage, VoiceMode } from '@/lib/database.types';
import { LANGUAGES, reminderMessage, TONE_ICONS, TONES, VOICE_MODES } from '@/lib/dosey';
import { markWelcomed } from '@/lib/onboarding';
import { getNotificationPermission, requestNotificationPermission } from '@/lib/reminders';
import { speakAsDosey, stopVoice } from '@/lib/voice';
import { useData } from '@/providers/data-provider';
import { radius, spacing, useTheme } from '@/theme';

const STEPS = 3;
/** First run offers the two simple choices; "My recordings first" lives in Settings. */
const FIRST_RUN_VOICES = VOICE_MODES.filter((v) => v.value !== 'own_first');

/** First-run setup: meet Dosey and pick a language, choose how Dosey sounds, then let it ring. */
export default function Welcome() {
  const { colors } = useTheme();
  const { profile, updateProfile } = useData();
  const [step, setStep] = useState(0);
  const [duckName, setDuckName] = useState(profile?.duck_name ?? 'Dosey');
  const [language, setLanguage] = useState<DuckLanguage>(profile?.language ?? 'en');
  const [tone, setTone] = useState<DoseyTone>(profile?.tone ?? 'cheerful');
  const [voice, setVoice] = useState<VoiceMode>(profile?.voice_mode === 'silent' ? 'silent' : 'dosey');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = duckName.trim() || 'Dosey';
  // Without the full-screen alarm (iPhone), reminders are notifications: ask for them here.
  const [notificationsOn, setNotificationsOn] = useState<boolean | null>(null);
  useEffect(() => {
    if (hasDoseyAlarm) return;
    getNotificationPermission()
      .then(setNotificationsOn)
      .catch(() => setNotificationsOn(false));
  }, []);

  async function allowNotifications() {
    setNotificationsOn(await requestNotificationPermission().catch(() => false));
  }

  function hearIt() {
    const time = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const sample = { name: 'Vitamin D', strength: null, dose_amount: '1', form: 'tablet' as const, instructions: ['with_food'] };
    speakAsDosey(
      reminderMessage({ medicine: sample, time, tone, language, duckName: name, userName: profile?.display_name }),
      language,
    );
  }

  async function saveChoices() {
    setError(null);
    setSaving(true);
    try {
      stopVoice();
      await updateProfile({ duck_name: name, language, tone, voice_mode: voice });
      setStep(2);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }

  async function finish(addMedicine: boolean) {
    await markWelcomed().catch(() => {});
    router.replace('/');
    if (addMedicine) router.push('/medicine/new');
  }

  const footer =
    step === 0 ? (
      <Button title="Next" size="lg" onPress={() => setStep(1)} />
    ) : step === 1 ? (
      <>
        <ErrorText message={error} />
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <Button title="Hear it" icon="speaker" variant="secondary" size="lg" onPress={hearIt} style={{ flex: 1 }} />
          <Button title="Next" size="lg" onPress={saveChoices} loading={saving} style={{ flex: 1 }} />
        </View>
      </>
    ) : (
      <>
        <Button title="Add my first medicine" icon="add" size="lg" onPress={() => finish(true)} />
        <Button title="I'll do it later" variant="ghost" onPress={() => finish(false)} />
      </>
    );

  return (
    <Screen edges={['top', 'bottom']} footer={footer}>
      <View
        style={{ flexDirection: 'row', gap: spacing.xs }}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={`Step ${step + 1} of ${STEPS}`}>
        {Array.from({ length: STEPS }, (_, i) => (
          <View
            key={i}
            style={{
              flex: 1,
              height: 6,
              borderRadius: radius.full,
              backgroundColor: i <= step ? colors.primary : colors.surfaceSunken,
            }}
          />
        ))}
      </View>

      {step === 0 ? (
        <>
          <View style={{ alignItems: 'center', gap: spacing.xs }}>
            <Dosey mood="happy" size={120} />
            <AppText variant="title" center accessibilityRole="header">
              {`Hi, I\u2019m ${name}!`}
            </AppText>
            <AppText muted center>
              I&apos;ll remind you about every dose, out loud. What should I be called?
            </AppText>
          </View>
          <Field label="Duck name" value={duckName} onChangeText={setDuckName} placeholder="Dosey" maxLength={24} />
          <Section title="I speak">
            <ChipRow>
              {LANGUAGES.map((l) => (
                <Chip key={l.value} label={l.label} selected={language === l.value} onPress={() => setLanguage(l.value)} />
              ))}
            </ChipRow>
          </Section>
        </>
      ) : null}

      {step === 1 ? (
        <>
          <AppText variant="title" accessibilityRole="header">
            {`How should ${name} sound?`}
          </AppText>
          <Section title="Tone">
            {TONES.map((t) => (
              <ChoiceRow
                key={t.value}
                icon={TONE_ICONS[t.value]}
                title={t.label}
                description={t.description}
                selected={tone === t.value}
                onPress={() => setTone(t.value)}
              />
            ))}
          </Section>
          <Section title="Voice">
            {FIRST_RUN_VOICES.map((v) => (
              <ChoiceRow
                key={v.value}
                icon={v.icon}
                title={v.label.replace('Dosey', name)}
                description={v.description.replace('Dosey', name)}
                selected={voice === v.value}
                onPress={() => setVoice(v.value)}
              />
            ))}
          </Section>
        </>
      ) : null}

      {step === 2 ? (
        <>
          <View style={{ gap: spacing.xs }}>
            <AppText variant="title" accessibilityRole="header">
              {`Let ${name} ring on time`}
            </AppText>
            <AppText muted>
              A few phone settings let {name} appear over the lock screen and speak, even when the app is closed.
            </AppText>
          </View>
          <AlarmSetupCard />
          {!hasDoseyAlarm && notificationsOn === false ? (
            <Banner
              tone="accent"
              icon="bell"
              title="Allow notifications"
              action={<Button title="Allow" size="sm" onPress={allowNotifications} />}>
              {`${name} reminds you with a notification at each dose time.`}
            </Banner>
          ) : null}
          {!hasDoseyAlarm && notificationsOn ? (
            <Banner tone="success" icon="check">
              {`Notifications are on. ${name} will remind you on time.`}
            </Banner>
          ) : null}
          <AppText variant="caption" muted>
            You can change all of this later in Settings.
          </AppText>
        </>
      ) : null}
    </Screen>
  );
}
