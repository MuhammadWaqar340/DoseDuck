import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, RefreshControl, Share, View } from 'react-native';

import { FlockAvatar } from '@/components/flock/avatar';
import { OfflineBanner } from '@/components/offline-banner';
import { Screen } from '@/components/screen';
import {
  AppText,
  Banner,
  Button,
  Card,
  Chip,
  ChipRow,
  Divider,
  Icon,
  Section,
  StatusPill,
} from '@/components/ui';
import type { FlockMember, FlockShare, MissedDoseAlert } from '@/lib/database.types';
import { createInvite, fetchAlerts, memberName, removeLink, setShare } from '@/lib/flock';
import { loadCached } from '@/lib/offline-cache';
import { startOfDay } from '@/lib/schedule';
import { useData } from '@/providers/data-provider';
import { fontFamily, spacing, useTheme } from '@/theme';
import { showDialog } from '@/lib/dialog';

const SHARE_OPTIONS: { value: FlockShare; label: string }[] = [
  { value: 'missed_only', label: 'Only missed doses' },
  { value: 'full', label: 'Everything' },
];

const ALERT_MINUTES = [30, 45, 60, 90];

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** "Valid 3 days", "Valid 5 hours": how long an invite code still works. */
function validFor(expiresAt: string | null): string {
  if (!expiresAt) return 'Waiting';
  const hours = Math.max(0, (new Date(expiresAt).getTime() - Date.now()) / 3_600_000);
  if (hours >= 24) {
    const days = Math.ceil(hours / 24);
    return `Valid ${days} ${days === 1 ? 'day' : 'days'}`;
  }
  const h = Math.max(1, Math.ceil(hours));
  return `Valid ${h} ${h === 1 ? 'hour' : 'hours'}`;
}

export default function Flock() {
  const { colors } = useTheme();
  const { profile, flock, refresh, updateProfile, pushStatus, enableFamilyAlerts } = useData();
  const userId = profile?.id;
  const [busy, setBusy] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [alerts, setAlerts] = useState<MissedDoseAlert[]>([]);
  const [reloadKey, setReloadKey] = useState(0);

  const caregivers = flock.filter((m) => m.role === 'patient' && m.accepted_at);
  const invites = flock.filter((m) => m.role === 'patient' && !m.accepted_at);
  const patients = flock.filter((m) => m.role === 'caregiver');
  const minutes = profile?.caregiver_alert_minutes ?? 45;
  const patientKey = patients.map((p) => p.other_user_id).join(',');

  // Today's missed doses of the people I look after.
  useEffect(() => {
    let cancelled = false;
    const ids = patientKey ? patientKey.split(',') : [];
    const since = startOfDay(new Date());
    const load = () => fetchAlerts(ids, since);
    // Saved on the phone, so the last alerts still show offline.
    (userId ? loadCached(userId, 'flockAlerts', load) : load().then((data) => ({ data })))
      .then(({ data }) => {
        if (!cancelled) setAlerts(data.filter((a) => new Date(a.scheduled_for) >= since));
      })
      .catch((e) => console.warn('Could not load alerts', e));
    return () => {
      cancelled = true;
    };
  }, [patientKey, reloadKey, userId]);

  async function run(key: string, task: () => Promise<void>) {
    setBusy(key);
    try {
      await task();
    } catch (e) {
      showDialog('Something went wrong', errorText(e));
    } finally {
      setBusy(null);
    }
  }

  async function onRefresh() {
    setRefreshing(true);
    try {
      setReloadKey((k) => k + 1);
      await refresh();
    } finally {
      setRefreshing(false);
    }
  }

  function shareCode(inviteCode: string) {
    Share.share({
      message:
        `I use DoseDuck for my medicines. If you install it too, you'll get an alert when I miss a dose. ` +
        `Open DoseDuck, tap Flock, then Join with a code, and enter: ${inviteCode}`,
    }).catch(() => {});
  }

  // New caregivers start on "Only missed doses"; the patient can widen it per person once they join.
  const invite = () =>
    run('invite', async () => {
      const newCode = await createInvite('missed_only');
      await refresh();
      shareCode(newCode);
    });

  const cancelInvite = (m: FlockMember) =>
    run(`remove:${m.link_id}`, async () => {
      await removeLink(m.link_id);
      await refresh();
    });

  const confirmRemove = (m: FlockMember) =>
    showDialog(`Remove ${memberName(m)}?`, 'They will stop getting alerts and lose access to your doses.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () =>
          run(`remove:${m.link_id}`, async () => {
            await removeLink(m.link_id);
            await refresh();
          }),
      },
    ]);

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}>
      <View style={{ gap: spacing.xs }}>
        <AppText variant="title" accessibilityRole="header">
          Flock
        </AppText>
        <AppText muted>Family who hear about it when a dose is missed.</AppText>
      </View>

      <OfflineBanner />

      <Section title="Looking after you">
        {caregivers.length === 0 && invites.length === 0 ? (
          <Card>
            <AppText muted>
              Nobody yet. Invite a son, daughter, partner or nurse. If a dose is still open {minutes} minutes after
              its time, they get an alert.
            </AppText>
          </Card>
        ) : null}

        {caregivers.map((m) => (
          <Card key={m.link_id} style={{ padding: spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <FlockAvatar name={memberName(m)} tone="caregiver" />
              <View style={{ flex: 1 }}>
                <AppText variant="bodyStrong">{memberName(m)}</AppText>
                <AppText variant="caption" muted>
                  Hears about missed doses after {minutes} min
                </AppText>
              </View>
              <StatusPill tone="taken" label="Joined" />
            </View>
            <ChipRow>
              {SHARE_OPTIONS.map((o) => (
                <Chip
                  key={o.value}
                  label={o.label}
                  selected={m.share === o.value}
                  onPress={() =>
                    m.share !== o.value &&
                    run(`share:${m.link_id}`, async () => {
                      await setShare(m.link_id, o.value);
                      await refresh();
                    })
                  }
                />
              ))}
            </ChipRow>
            {m.share === 'full' ? (
              <AppText variant="caption" muted>
                They can also see your medicines and today’s doses.
              </AppText>
            ) : null}
            {!m.other_has_push ? (
              <Banner tone="warning" icon="bell">
                Alerts can’t reach their phone yet. They need to open DoseDuck and allow notifications.
              </Banner>
            ) : null}
            <View style={{ flexDirection: 'row' }}>
              <Button
                title="Remove"
                variant="ghost"
                size="sm"
                loading={busy === `remove:${m.link_id}`}
                onPress={() => confirmRemove(m)}
              />
            </View>
          </Card>
        ))}

        {invites.map((m) => (
          <Card key={m.link_id} style={{ padding: spacing.md, gap: spacing.sm, backgroundColor: colors.surfaceAlt }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <AppText variant="bodyStrong" style={{ flex: 1 }}>
                Invite code
              </AppText>
              <StatusPill tone="upcoming" label={validFor(m.invite_expires_at)} />
            </View>
            <AppText
              selectable
              accessibilityLabel={`Invite code ${(m.invite_code ?? '').split('').join(' ')}`}
              style={{
                fontFamily,
                fontWeight: '800',
                fontSize: 32,
                lineHeight: 38,
                letterSpacing: 6,
                textAlign: 'center',
                paddingVertical: spacing.xs,
              }}>
              {m.invite_code}
            </AppText>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Button
                title="Send code"
                icon="share"
                size="sm"
                style={{ flex: 1 }}
                onPress={() => m.invite_code && shareCode(m.invite_code)}
              />
              <Button
                title="Cancel"
                variant="ghost"
                size="sm"
                loading={busy === `remove:${m.link_id}`}
                onPress={() => cancelInvite(m)}
              />
            </View>
          </Card>
        ))}

        <Button
          title="Invite someone"
          icon="personAdd"
          variant="secondary"
          loading={busy === 'invite'}
          onPress={invite}
        />
      </Section>

      {caregivers.length > 0 || invites.length > 0 ? (
        <Section title="When to tell them">
          <AppText variant="caption" muted>
            If a dose is still open this long after its time, the people looking after you get an alert.
          </AppText>
          <ChipRow>
            {ALERT_MINUTES.map((min) => (
              <Chip
                key={min}
                label={`${min} min`}
                selected={minutes === min}
                onPress={() => run('minutes', () => updateProfile({ caregiver_alert_minutes: min }))}
              />
            ))}
          </ChipRow>
          <AppText variant="caption" muted>
            Your phone sends the alert, so it needs to be switched on and online. Skipped doses never alert anyone.
          </AppText>
        </Section>
      ) : null}

      <Section title="You look after">
        {patients.length > 0 && pushStatus === 'denied' ? (
          <Banner
            tone="warning"
            title="Notifications are off"
            action={
              <Button
                title="Turn on alerts"
                size="sm"
                loading={busy === 'push'}
                onPress={() => run('push', async () => void (await enableFamilyAlerts()))}
              />
            }>
            Missed-dose alerts can’t reach you until they are on.
          </Banner>
        ) : null}
        {patients.length > 0 && pushStatus === 'needs-setup' ? (
          <Banner tone="info">This phone can’t receive family alerts yet. You can still see missed doses here.</Banner>
        ) : null}

        {patients.length > 0 ? (
          <Card style={{ paddingVertical: spacing.xs, paddingHorizontal: spacing.md, gap: 0 }}>
            {patients.map((m, i) => {
              const missed = alerts.filter((a) => a.patient_id === m.other_user_id && !a.taken_at).length;
              const name = memberName(m);
              return (
                <View key={m.link_id}>
                  {i > 0 ? <Divider /> : null}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${name}. ${missed ? `${missed} missed today` : 'Nothing missed today'}. Open.`}
                    onPress={() => router.push({ pathname: '/flock/[id]', params: { id: m.link_id } })}
                    style={({ pressed }) => ({
                      minHeight: 64,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing.md,
                      opacity: pressed ? 0.6 : 1,
                    })}>
                    <FlockAvatar name={name} tone="patient" size={38} />
                    <View style={{ flex: 1 }}>
                      <AppText variant="bodyStrong">{name}</AppText>
                      <AppText variant="caption" muted>
                        {m.alerts_enabled ? 'Alerts on' : 'Alerts off'}
                      </AppText>
                    </View>
                    {missed ? (
                      <StatusPill tone="missed" label={`${missed} missed today`} />
                    ) : (
                      <StatusPill tone="taken" label="All good" />
                    )}
                    <Icon name="chevron" size={22} color={colors.textMuted} />
                  </Pressable>
                </View>
              );
            })}
          </Card>
        ) : (
          <AppText variant="caption" muted style={{ paddingHorizontal: spacing.xs }}>
            Got a code from a family member? Join their flock to hear when they miss a dose.
          </AppText>
        )}

        <Button title="Join with a code" icon="flock" variant="ghost" onPress={() => router.push('/flock/join')} />
      </Section>
    </Screen>
  );
}
