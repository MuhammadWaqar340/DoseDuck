import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Dosey } from '@/components/dosey';
import { PondGradient } from '@/components/pond-gradient';
import { AppText, Button, Icon } from '@/components/ui';
import { LANGUAGES, medicineLabel, takenMessage } from '@/lib/dosey';
import { hasFullAccess } from '@/lib/plan';
import { speakAsDosey, stopVoice } from '@/lib/voice';
import { useStreak } from '@/lib/history';
import { buildDayDoses } from '@/lib/schedule';
import { useData } from '@/providers/data-provider';
import { radius, spacing, useTheme } from '@/theme';

/** How long the thank-you stays before it closes by itself. */
const AUTO_CLOSE_MS = 4000;

const clock = (d: Date) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/**
 * A short thank-you after Taken: Dosey feels better and says so, then the time recorded,
 * the next dose and the streak.
 */
export default function Thanks() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ medicineId: string; takenAt?: string }>();
  const { medicines, todayLogs, profile } = useData();
  // Picked once, so the line doesn't change while the screen is open.
  const [seed] = useState(() => Math.floor(Math.random() * 1000));
  const thankYou = profile
    ? takenMessage({
        tone: profile.tone,
        language: profile.language,
        duckName: profile.duck_name,
        userName: profile.display_name,
        seed,
      })
    : null;
  const rtl = LANGUAGES.find((l) => l.value === profile?.language)?.rtl ?? false;
  const { current, loaded } = useStreak();
  const medicine = medicines.find((m) => m.id === params.medicineId);
  const takenAt = params.takenAt ? new Date(params.takenAt) : new Date();

  const now = new Date();
  const next = buildDayDoses(medicines, todayLogs, now, now).find(
    (d) => d.state === 'upcoming' || d.state === 'due' || d.state === 'late',
  );

  function close() {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  useEffect(() => {
    const t = setTimeout(close, AUTO_CLOSE_MS);
    return () => clearTimeout(t);
  }, []);

  // Dosey says thank you out loud, unless reminders are set to quiet.
  const speak = Boolean(thankYou && profile && profile.voice_mode !== 'silent' && hasFullAccess(profile));
  useEffect(() => {
    if (speak && thankYou && profile) speakAsDosey(thankYou, profile.language);
    return () => stopVoice();
    // Only once, when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speak]);

  const detail = [
    medicine ? `${medicineLabel(medicine)} taken at ${clock(takenAt)}.` : `Taken at ${clock(takenAt)}.`,
    next ? `Next: ${next.medicine.name} at ${clock(next.scheduledFor)}.` : 'That\u2019s everything for today.',
  ].join(' ');

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.pond, paddingHorizontal: spacing.xl }}>
      <PondGradient />
      <View
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm }}
        accessible
        accessibilityLiveRegion="polite">
        <View
          style={{
            width: 200,
            height: 200,
            borderRadius: radius.full,
            backgroundColor: 'rgba(255, 201, 60, 0.14)',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: spacing.sm,
          }}>
          <Dosey mood="proud" size={172} pill={medicine?.color} />
        </View>
        <AppText variant="display" color="onPond" center>
          Well done!
        </AppText>
        {thankYou ? (
          <AppText color="onPond" center style={{ fontSize: 19, lineHeight: 27, writingDirection: rtl ? 'rtl' : 'ltr' }}>
            {thankYou}
          </AppText>
        ) : null}
        <AppText variant="subtitle" color="onPondMuted" center>
          {detail}
        </AppText>
        {loaded && current > 0 ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.xs,
              backgroundColor: 'rgba(255, 201, 60, 0.2)',
              borderRadius: radius.full,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.xs + 2,
              marginTop: spacing.sm,
            }}>
            <Icon name="streak" size={18} color={colors.accent} />
            <AppText variant="label" color="accent">
              {current === 1 ? '1 day in a row' : `${current} days in a row`}
            </AppText>
          </View>
        ) : null}
      </View>
      <View style={{ paddingBottom: spacing.xl }}>
        <Button title="Done" variant="onPond" size="lg" onPress={close} />
      </View>
    </SafeAreaView>
  );
}
