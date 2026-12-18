import AsyncStorage from '@react-native-async-storage/async-storage';

import type {
  DoseLog,
  FlockMember,
  FlockShare,
  JoinResult,
  MedicineWithSchedules,
  MissedDoseAlert,
} from '@/lib/database.types';
import { toApiError } from '@/lib/api';
import { buildDayDoses } from '@/lib/schedule';
import { supabase } from '@/lib/supabase';

/**
 * The family "flock": a patient invites caregivers with a 6-letter code. Caregivers get a
 * push when a dose is still not taken `caregiver_alert_minutes` after its time.
 */

function fail(error: { message: string; code?: string } | null, status?: number): void {
  if (error) throw toApiError(error, status);
}

export async function fetchFlock(): Promise<FlockMember[]> {
  const { data, error, status } = await supabase.rpc('my_flock');
  fail(error, status);
  return (data ?? []) as FlockMember[];
}

export async function createInvite(share: FlockShare): Promise<string> {
  const { data, error, status } = await supabase.rpc('create_flock_invite', { p_share: share });
  fail(error, status);
  return data!.invite_code!;
}

export async function joinFlock(code: string, nickname: string | null): Promise<JoinResult> {
  const { data, error, status } = await supabase.rpc('join_flock', { p_code: code, p_nickname: nickname });
  fail(error, status);
  return data as JoinResult;
}

export const JOIN_MESSAGES: Record<Exclude<JoinResult, 'joined'>, string> = {
  not_found: 'That code doesn’t match an invite. Check the letters and try again.',
  expired: 'That invite has expired. Ask for a new code.',
  own_code: 'That’s your own invite. Send it to the person who will look after you.',
  already: 'You already look after this person.',
  too_many: 'Too many wrong codes. Try again in an hour.',
};

export async function setShare(linkId: string, share: FlockShare): Promise<void> {
  const { error, status } = await supabase.rpc('set_flock_share', { p_link_id: linkId, p_share: share });
  fail(error, status);
}

export async function setCaregiverPrefs(
  linkId: string,
  alertsEnabled: boolean,
  nickname: string | null,
): Promise<void> {
  const { error, status } = await supabase.rpc('set_flock_caregiver_prefs', {
    p_link_id: linkId,
    p_alerts_enabled: alertsEnabled,
    p_nickname: nickname,
  });
  fail(error, status);
}

export async function removeLink(linkId: string): Promise<void> {
  const { error, status } = await supabase.from('flock_links').delete().eq('id', linkId);
  fail(error, status);
}

/** Missed-dose alerts for the people I look after (or my own), newest first. */
export async function fetchAlerts(patientIds: string[], since: Date): Promise<MissedDoseAlert[]> {
  if (patientIds.length === 0) return [];
  const { data, error, status } = await supabase
    .from('missed_dose_alerts')
    .select('*')
    .in('patient_id', patientIds)
    .gte('scheduled_for', since.toISOString())
    .order('scheduled_for', { ascending: false });
  fail(error, status);
  return data ?? [];
}

/** A patient's medicines and doses, for caregivers with "full" sharing. */
export async function fetchPatientDay(
  patientId: string,
  from: Date,
  to: Date,
): Promise<{ medicines: MedicineWithSchedules[]; logs: DoseLog[] }> {
  const [meds, logs] = await Promise.all([
    supabase.from('medicines').select('*, schedules(*)').eq('user_id', patientId).order('created_at'),
    supabase
      .from('dose_logs')
      .select('*')
      .eq('user_id', patientId)
      .gte('scheduled_for', from.toISOString())
      .lte('scheduled_for', to.toISOString()),
  ]);
  fail(meds.error, meds.status);
  fail(logs.error, logs.status);
  return { medicines: (meds.data ?? []) as MedicineWithSchedules[], logs: logs.data ?? [] };
}

export function memberName(member: FlockMember): string {
  return member.nickname?.trim() || member.other_name?.trim() || 'Family member';
}

// ---------------------------------------------------------------------------
// Device key: lets the native alarm report Taken and missed doses with the app closed.
// ---------------------------------------------------------------------------

const DEVICE_KEY = 'doseduck.deviceKey';

export async function ensureDeviceKey(): Promise<string> {
  const existing = await AsyncStorage.getItem(DEVICE_KEY);
  if (existing) return existing;
  const { data, error } = await supabase.rpc('register_device_key');
  fail(error);
  await AsyncStorage.setItem(DEVICE_KEY, data!);
  return data!;
}

export async function forgetDeviceKey(): Promise<void> {
  const key = await AsyncStorage.getItem(DEVICE_KEY);
  if (!key) return;
  await supabase.rpc('revoke_device_key', { p_key: key });
  await AsyncStorage.removeItem(DEVICE_KEY);
}

// ---------------------------------------------------------------------------
// App-side safety net: when the app opens, report doses from the last 12 hours
// that are past the alert time with nothing logged. The server ignores repeats,
// doses already taken or skipped, and patients with no caregivers.
// ---------------------------------------------------------------------------

export async function reportOverdueDoses(
  medicines: MedicineWithSchedules[],
  logs: DoseLog[],
  alertMinutes: number,
  now: Date = new Date(),
): Promise<number> {
  const since = now.getTime() - 12 * 3600_000;
  const overdue = buildDayDoses(medicines, logs, now, now).filter((d) => {
    const at = d.scheduledFor.getTime();
    return !d.log && at >= since && now.getTime() - at >= alertMinutes * 60_000;
  });
  let sent = 0;
  for (const dose of overdue) {
    const { error } = await supabase.rpc('report_missed_dose', {
      p_medicine_id: dose.medicine.id,
      p_scheduled_for: dose.scheduledFor.toISOString(),
    });
    if (error) console.warn('Could not report a missed dose', error.message);
    else sent++;
  }
  return sent;
}
