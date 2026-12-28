import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { RefreshControl, Switch, View } from 'react-native';

import { OfflineBanner } from '@/components/offline-banner';
import { Screen } from '@/components/screen';
import {
  AppText,
  Banner,
  Button,
  Card,
  Divider,
  Field,
  ListRow,
  Section,
  StatusPill,
  type StatusTone,
} from '@/components/ui';
import type { DoseLog, MedicineWithSchedules, MissedDoseAlert } from '@/lib/database.types';
import { medicineLabel } from '@/lib/dosey';
import { fetchAlerts, fetchPatientDay, memberName, removeLink, setCaregiverPrefs } from '@/lib/flock';
import { loadCached } from '@/lib/offline-cache';
import { buildDayDoses, endOfDay, startOfDay, type DoseState } from '@/lib/schedule';
import { useData } from '@/providers/data-provider';
import { spacing, useTheme } from '@/theme';
import { showDialog } from '@/lib/dialog';

const STATE: Record<DoseState, { tone: StatusTone; label: string }> = {
  taken: { tone: 'taken', label: 'Taken' },
  skipped: { tone: 'skipped', label: 'Skipped' },
  missed: { tone: 'missed', label: 'Missed' },
  due: { tone: 'due', label: 'Due now' },
  late: { tone: 'late', label: 'Late' },
  upcoming: { tone: 'upcoming', label: 'Upcoming' },
};

function timeOf(date: Date): string {
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function dayOf(date: Date): string {
  return date.toLocaleDateString([], { weekday: 'short', day: 'numeric' });
}

/** A caregiver's view of one person they look after. */
export default function FlockMemberScreen() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { flock, refresh, profile } = useData();
  const userId = profile?.id;
  const member = flock.find((m) => m.link_id === id && m.role === 'caregiver');
  const patientId = member?.other_user_id ?? null;
  const full = member?.share === 'full';

  const [medicines, setMedicines] = useState<MedicineWithSchedules[]>([]);
  const [logs, setLogs] = useState<DoseLog[]>([]);
  const [alerts, setAlerts] = useState<MissedDoseAlert[]>([]);
  const [editedNickname, setNickname] = useState<string | null>(null);
  const nickname = editedNickname ?? member?.nickname ?? '';
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!patientId) return;
    let cancelled = false;
    const now = new Date();
    const weekAgo = startOfDay(new Date(now.getTime() - 6 * 86400_000));
    const load = async () => {
      const [day, recent] = await Promise.all([
        full ? fetchPatientDay(patientId, startOfDay(now), endOfDay(now)) : Promise.resolve(null),
        fetchAlerts([patientId], weekAgo),
      ]);
      return { day, recent };
    };
    // Saved on the phone, so the last view of this person still shows offline.
    (userId ? loadCached(userId, `flockMember.${patientId}.${full ? 'full' : 'missed'}`, load) : load().then((data) => ({ data })))
      .then(({ data }) => {
        if (cancelled) return;
        setMedicines(data.day?.medicines ?? []);
        setLogs(data.day?.logs ?? []);
        setAlerts(data.recent.filter((a) => new Date(a.scheduled_for) >= weekAgo));
      })
      .catch((e) => console.warn('Could not load family member', e));
    return () => {
      cancelled = true;
    };
  }, [patientId, full, reloadKey, userId]);

  const doses = useMemo(() => {
    const now = new Date();
    return buildDayDoses(medicines, logs, now, now);
  }, [medicines, logs]);

  if (!member) {
    return (
      <Screen edges={['bottom']}>
        <AppText muted>This person is no longer in your flock.</AppText>
        <Button title="Back" variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  const name = memberName(member);
  const today = startOfDay(new Date()).getTime();
  // Newest dose today that is still open after an alert went out.
  const openToday = alerts
    .filter((a) => !a.taken_at && new Date(a.scheduled_for).getTime() >= today)
    .sort((a, b) => b.scheduled_for.localeCompare(a.scheduled_for))[0];

  async function saveNickname() {
    if (!member || nickname.trim() === (member.nickname ?? '')) return;
    try {
      await setCaregiverPrefs(member.link_id, member.alerts_enabled, nickname.trim() || null);
      await refresh();
    } catch (e) {
      showDialog('Could not save', e instanceof Error ? e.message : String(e));
    }
  }

  async function toggleAlerts(on: boolean) {
    if (!member) return;
    setBusy(true);
    try {
      await setCaregiverPrefs(member.link_id, on, member.nickname);
      await refresh();
    } catch (e) {
      showDialog('Could not save', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  function confirmLeave() {
    if (!member) return;
    showDialog(`Stop looking after ${name}?`, 'You will stop getting their alerts.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Stop',
        style: 'destructive',
        onPress: async () => {
          try {
            await removeLink(member.link_id);
            await refresh();
            router.back();
          } catch (e) {
            showDialog('Could not remove', e instanceof Error ? e.message : String(e));
          }
        },
      },
    ]);
  }

  return (
    <Screen
      edges={['bottom']}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={colors.primary}
          onRefresh={async () => {
            setRefreshing(true);
            setReloadKey((k) => k + 1);
            await refresh().finally(() => setRefreshing(false));
          }}
        />
      }>
      <Stack.Screen options={{ title: name }} />
      <OfflineBanner />

      {openToday ? (
        <Banner tone="danger" title={`Missed: ${openToday.medicine_label} at ${timeOf(new Date(openToday.scheduled_for))}`}>
          Not taken {member.alert_minutes} minutes later. Maybe give {name} a call?
        </Banner>
      ) : null}

      <Section title="Today">
        {full ? (
          <Card style={{ paddingVertical: spacing.xs, paddingHorizontal: spacing.md, gap: 0 }}>
            {doses.length === 0 ? (
              <AppText muted style={{ paddingVertical: spacing.md }}>
                No doses today.
              </AppText>
            ) : null}
            {doses.map((d, i) => (
              <View key={d.key}>
                {i > 0 ? <Divider /> : null}
                <View style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                  <AppText variant="label" style={{ minWidth: 64 }}>
                    {timeOf(d.scheduledFor)}
                  </AppText>
                  <AppText variant="bodyStrong" style={{ flex: 1 }}>
                    {medicineLabel(d.medicine)}
                  </AppText>
                  <StatusPill tone={STATE[d.state].tone} label={STATE[d.state].label} />
                </View>
              </View>
            ))}
          </Card>
        ) : (
          <Card>
            <AppText muted>
              {name} shares only missed doses with you. They can choose to share everything from their Flock tab.
            </AppText>
          </Card>
        )}
        {full ? (
          <AppText variant="caption" muted style={{ paddingHorizontal: spacing.xs }}>
            Times are shown in your phone’s time zone.
          </AppText>
        ) : null}
      </Section>

      <Section title="Missed this week">
        <Card style={{ paddingVertical: spacing.xs, paddingHorizontal: spacing.md, gap: 0 }}>
          {alerts.length === 0 ? (
            <AppText muted style={{ paddingVertical: spacing.md }}>
              Nothing missed this week.
            </AppText>
          ) : null}
          {alerts.map((a, i) => {
            const at = new Date(a.scheduled_for);
            return (
              <View key={a.id}>
                {i > 0 ? <Divider /> : null}
                <View style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                  <AppText variant="caption" muted style={{ minWidth: 64 }}>
                    {dayOf(at)}
                  </AppText>
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyStrong">{a.medicine_label}</AppText>
                    {a.taken_at ? (
                      <AppText variant="caption" muted>
                        Taken later, at {timeOf(new Date(a.taken_at))}
                      </AppText>
                    ) : null}
                  </View>
                  <AppText variant="caption" muted>
                    {timeOf(at)}
                  </AppText>
                </View>
              </View>
            );
          })}
        </Card>
      </Section>

      <Section title="Your settings">
        <Field
          label="What you call them"
          value={nickname}
          onChangeText={setNickname}
          onEndEditing={saveNickname}
          maxLength={40}
          placeholder={member.other_name ?? 'Ammi'}
        />
        <Card style={{ paddingVertical: spacing.xs, gap: 0 }}>
          <ListRow
            icon="bell"
            title="Missed-dose alerts"
            detail={member.alerts_enabled ? 'On this phone' : 'Off'}
            right={
              <Switch
                value={member.alerts_enabled}
                disabled={busy}
                onValueChange={toggleAlerts}
                accessibilityLabel="Missed-dose alerts"
                trackColor={{ true: colors.primary, false: colors.borderStrong }}
                thumbColor="#FFFFFF"
              />
            }
          />
          <Divider />
          <ListRow icon="close" title={`Stop looking after ${name}`} destructive onPress={confirmLeave} right={null} />
        </Card>
      </Section>
    </Screen>
  );
}
