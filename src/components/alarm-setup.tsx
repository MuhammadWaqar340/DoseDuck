import { useCallback, useEffect, useState } from 'react';
import { AppState, View } from 'react-native';

import { AppText, Button, Card, Icon, type IconName } from '@/components/ui';
import { DoseyAlarm, type AlarmPermissions } from '@/lib/alarm';
import { useData } from '@/providers/data-provider';
import { radius, spacing, useTheme } from '@/theme';

type Key = keyof AlarmPermissions;

const STEPS: {
  key: Key;
  title: string;
  why: string;
  icon: IconName;
  open: () => Promise<void> | undefined;
}[] = [
  {
    key: 'notifications',
    icon: 'bell',
    title: 'Notifications',
    why: 'Needed for any reminder.',
    open: () => DoseyAlarm?.openNotificationSettings(),
  },
  {
    key: 'exactAlarms',
    icon: 'alarm',
    title: 'Alarms & reminders',
    why: 'So Dosey rings on the minute, not a few minutes late.',
    open: () => DoseyAlarm?.openExactAlarmSettings(),
  },
  {
    key: 'fullScreen',
    icon: 'fullScreen',
    title: 'Full-screen alerts',
    why: 'So Dosey can appear over the lock screen.',
    open: () => DoseyAlarm?.openFullScreenSettings(),
  },
  {
    key: 'batteryUnrestricted',
    icon: 'battery',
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

  const allOn = missing.length === 0;

  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Tile icon={allOn ? 'check' : 'bellRing'} ok={allOn} />
        <AppText variant="headline" style={{ flex: 1 }}>
          {allOn ? `${duck} can wake your screen` : `Let ${duck} wake your screen`}
        </AppText>
      </View>
      {!allOn ? (
        <AppText variant="caption" muted>
          At dose time {duck} appears over the lock screen and says the reminder out loud, even when
          the app is closed. Turn these on so it never misses:
        </AppText>
      ) : null}
      {STEPS.filter((s) => !compact || !perms[s.key]).map((step) => {
        const on = perms[step.key];
        return (
          <View key={step.key} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <Tile icon={on ? 'check' : step.icon} ok={on} />
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="bodyStrong">{step.title}</AppText>
              <AppText variant="caption" muted>
                {on ? 'On' : step.why}
              </AppText>
            </View>
            {!on ? (
              <Button
                title="Turn on"
                size="sm"
                onPress={() => step.open()}
                accessibilityLabel={`Turn on ${step.title}`}
              />
            ) : null}
          </View>
        );
      })}
    </Card>
  );
}

function Tile({ icon, ok }: { icon: IconName; ok: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: 40,
        height: 40,
        borderRadius: radius.md,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: ok ? colors.successSoft : colors.warningSoft,
      }}>
      <Icon name={icon} size={22} color={ok ? colors.success : colors.warning} />
    </View>
  );
}
