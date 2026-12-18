import { useCallback, useEffect, useState } from 'react';
import { AppState, View } from 'react-native';

import { AppText, Button, Card } from '@/components/ui';
import { DoseyAlarm, type AlarmPermissions } from '@/lib/alarm';
import { useData } from '@/providers/data-provider';

type Key = keyof AlarmPermissions;

const STEPS: { key: Key; title: string; why: string; open: () => Promise<void> | undefined }[] = [
  {
    key: 'notifications',
    title: 'Notifications',
    why: 'Needed for any reminder.',
    open: () => DoseyAlarm?.openNotificationSettings(),
  },
  {
    key: 'exactAlarms',
    title: 'Alarms & reminders',
    why: 'So Dosey rings on the minute, not a few minutes late.',
    open: () => DoseyAlarm?.openExactAlarmSettings(),
  },
  {
    key: 'fullScreen',
    title: 'Full-screen alerts',
    why: 'So Dosey can appear over the lock screen.',
    open: () => DoseyAlarm?.openFullScreenSettings(),
  },
  {
    key: 'batteryUnrestricted',
    title: 'No battery limits',
    why: 'Find DoseDuck and choose "Don\u2019t optimise" so the phone never silences Dosey.',
    open: () => DoseyAlarm?.openBatterySettings(),
  },
];

/** Live state of the phone settings the full-screen alarm needs. Null when the alarm is not available. */
export function useAlarmPermissions() {
  const [perms, setPerms] = useState<AlarmPermissions | null>(null);
  const check = useCallback(async () => {
    if (DoseyAlarm) setPerms(await DoseyAlarm.getPermissions());
  }, []);
  useEffect(() => {
    // check() only sets state after awaiting the native module.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    check();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') check();
    });
    return () => sub.remove();
  }, [check]);
  const missing = perms ? STEPS.filter((s) => !perms[s.key]) : [];
  return { perms, missing, check };
}

/**
 * Checklist that walks the user through letting Dosey wake the screen.
 * `compact` hides it once everything is on (used on the Today screen).
 */
export function AlarmSetupCard({ compact = false }: { compact?: boolean }) {
  const { perms, missing } = useAlarmPermissions();
  const { resyncReminders, profile } = useData();
  const duck = profile?.duck_name ?? 'Dosey';

  // Exact alarms just turned on: re-arm so the next ring is on the minute.
  const exact = perms?.exactAlarms;
  useEffect(() => {
    if (exact) resyncReminders().catch(() => {});
  }, [exact, resyncReminders]);

  if (!perms) return null;
  if (compact && missing.length === 0) return null;

  return (
    <Card>
      <AppText variant="heading">
        {missing.length === 0 ? `${duck} can wake your screen ✅` : `Let ${duck} wake your screen`}
      </AppText>
      {missing.length > 0 ? (
        <AppText variant="small" muted>
          At dose time {duck} appears over the lock screen and says the reminder out loud, even when
          the app is closed. Turn these on so it never misses:
        </AppText>
      ) : null}
      {STEPS.filter((s) => !compact || !perms[s.key]).map((step) => (
        <View key={step.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <AppText style={{ fontSize: 20 }}>{perms[step.key] ? '✅' : '⚠️'}</AppText>
          <View style={{ flex: 1 }}>
            <AppText style={{ fontWeight: '600' }}>{step.title}</AppText>
            {!perms[step.key] ? (
              <AppText variant="small" muted>
                {step.why}
              </AppText>
            ) : null}
          </View>
          {!perms[step.key] ? (
            <View style={{ width: 110 }}>
              <Button title="Turn on" variant="secondary" onPress={() => step.open()} />
            </View>
          ) : null}
        </View>
      ))}
    </Card>
  );
}
