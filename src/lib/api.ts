import type {
  DoseLog,
  DoseStatus,
  Medicine,
  MedicineWithSchedules,
  Profile,
  Database,
} from '@/lib/database.types';
import { planScheduleChanges, type ScheduleDraft } from '@/lib/schedule';
import { supabase } from '@/lib/supabase';

type MedicineInsert = Database['public']['Tables']['medicines']['Insert'];
type ProfileUpdate = Database['public']['Tables']['profiles']['Update'];

export type { ScheduleDraft } from '@/lib/schedule';

/** A failed Supabase call. `status` is 0 when the request never reached the server. */
export class ApiError extends Error {
  status: number;
  code: string;
  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

function check<T>(result: {
  data: T | null;
  error: { message: string; code?: string } | null;
  status?: number;
}): T {
  if (result.error) throw toApiError(result.error, result.status);
  return result.data as T;
}

export const OFFLINE_MESSAGE = 'You’re offline. Try again when you’re back online.';

/** Turn a Supabase error into an ApiError, with plain words when the phone is offline. */
export function toApiError(error: { message: string; code?: string }, status?: number): ApiError {
  // Supabase answers status 0 when the request never got a response.
  if (status === 0) return new ApiError(OFFLINE_MESSAGE, 0, error.code ?? '');
  return new ApiError(error.message, status ?? -1, error.code ?? '');
}

/** True when the phone could not reach Supabase (no connection, airplane mode, DNS). */
export function isOfflineError(e: unknown): boolean {
  if (e instanceof ApiError) return e.status === 0;
  const message = e instanceof Error ? e.message : String(e);
  return /network request failed|failed to fetch|network error|fetcherror|timed? ?out|offline/i.test(
    message,
  );
}

/**
 * Worth trying again later: offline, server trouble, rate limits, or a session that
 * could not be refreshed yet. Anything else (a deleted medicine, bad input) never will.
 */
export function isRetryableError(e: unknown): boolean {
  if (isOfflineError(e)) return true;
  if (!(e instanceof ApiError)) return false;
  return (
    e.status >= 500 ||
    e.status === 401 ||
    e.status === 403 ||
    e.status === 408 ||
    e.status === 429 ||
    e.code === '42501' ||
    e.code.startsWith('PGRST3')
  );
}

export async function fetchProfile(userId: string): Promise<Profile | null> {
  return check<Profile | null>(
    await supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
  );
}

export async function updateProfile(userId: string, patch: ProfileUpdate): Promise<Profile> {
  return check(
    await supabase.from('profiles').update(patch).eq('id', userId).select('*').single(),
  );
}

/**
 * A user's medicines. Always filtered by owner: caregivers with "full" sharing can also
 * read a patient's rows, and those must never be scheduled on the caregiver's phone.
 */
export async function fetchMedicines(userId: string): Promise<MedicineWithSchedules[]> {
  const rows = check(
    await supabase
      .from('medicines')
      .select('*, schedules(*)')
      .eq('user_id', userId)
      .order('created_at', { ascending: true }),
  );
  return rows.map((m) => ({
    ...m,
    schedules: [...m.schedules].sort((a, b) => a.time_of_day.localeCompare(b.time_of_day)),
  }));
}

/**
 * Create or update a medicine and its reminder times.
 * The user edits the times as one list. Times that stay keep their row (and so their link to
 * past doses); only removed times are deleted and only new times are added.
 */
export async function saveMedicine(
  medicine: MedicineInsert & { id?: string },
  schedules: ScheduleDraft[],
): Promise<Medicine> {
  const { id, ...fields } = medicine;
  const saved: Medicine = id
    ? check(await supabase.from('medicines').update(fields).eq('id', id).select('*').single())
    : check(await supabase.from('medicines').insert(fields).select('*').single());

  const plan = planScheduleChanges(
    id
      ? check(await supabase.from('schedules').select('id, time_of_day, weekdays').eq('medicine_id', id))
      : [],
    schedules,
  );
  for (const change of plan.update) {
    check(await supabase.from('schedules').update({ weekdays: change.weekdays }).eq('id', change.id));
  }
  if (plan.remove.length > 0) {
    check<null>(await supabase.from('schedules').delete().in('id', plan.remove));
  }
  if (plan.add.length > 0) {
    check(await supabase.from('schedules').insert(plan.add.map((s) => ({ ...s, medicine_id: saved.id }))));
  }
  return saved;
}

export async function deleteMedicine(id: string): Promise<void> {
  check(await supabase.from('medicines').delete().eq('id', id));
}

export async function fetchDoseLogs(userId: string, from: Date, to: Date): Promise<DoseLog[]> {
  return check(
    await supabase
      .from('dose_logs')
      .select('*')
      .eq('user_id', userId)
      .gte('scheduled_for', from.toISOString())
      .lte('scheduled_for', to.toISOString()),
  );
}

export async function logDose(params: {
  medicineId: string;
  scheduleId: string | null;
  scheduledFor: Date;
  status: DoseStatus;
  skipReason?: string | null;
}): Promise<DoseLog> {
  return check(
    await supabase.rpc('log_dose', {
      p_medicine_id: params.medicineId,
      p_schedule_id: params.scheduleId,
      p_scheduled_for: params.scheduledFor.toISOString(),
      p_status: params.status,
      p_skip_reason: params.skipReason ?? null,
    }),
  );
}

export async function undoDose(medicineId: string, scheduledFor: Date): Promise<void> {
  // Re-log as "missed" first so the pill count is given back, then remove the row.
  await logDose({ medicineId, scheduleId: null, scheduledFor, status: 'missed' });
  check(
    await supabase
      .from('dose_logs')
      .delete()
      .eq('medicine_id', medicineId)
      .eq('scheduled_for', scheduledFor.toISOString()),
  );
}
