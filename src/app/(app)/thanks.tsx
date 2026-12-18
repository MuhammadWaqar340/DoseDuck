import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Dosey } from '@/components/dosey';
import { AppText, Button, Icon } from '@/components/ui';
import { medicineLabel } from '@/lib/dosey';
import { useStreak } from '@/lib/history';
import { buildDayDoses } from '@/lib/schedule';
import { useData } from '@/providers/data-provider';
import { radius, spacing, useTheme } from '@/theme';

/** How long the thank-you stays before it closes by itself. */
const AUTO_CLOSE_MS = 4000;

const clock = (d: Date) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** A short thank-you after Taken: the time recorded, the next dose and the streak. */
export default function Thanks() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ medicineId: string; takenAt?: string }>();
  const { medicines, todayLogs } = useData();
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

  const detail = [
    medicine ? `${medicineLabel(medicine)} taken at ${clock(takenAt)}.` : `Taken at ${clock(takenAt)}.`,
    next ? `Next: ${next.medicine.name} at ${clock(next.scheduledFor)}.` : 'That\u2019s everything for today.',
  ].join(' ');

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.pond, paddingHorizontal: spacing.xl }}>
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
