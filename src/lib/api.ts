import type {
  DoseLog,
  DoseStatus,
  Medicine,
  MedicineWithSchedules,
  Profile,
  Database,
} from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

type MedicineInsert = Database['public']['Tables']['medicines']['Insert'];
type ProfileUpdate = Database['public']['Tables']['profiles']['Update'];

export type ScheduleDraft = { time_of_day: string; weekdays: number[] };

function check<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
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
 * Create or update a medicine and replace its reminder times.
 * Schedules are replaced as a set because the user edits them as one list.
 */
export async function saveMedicine(
  medicine: MedicineInsert & { id?: string },
  schedules: ScheduleDraft[],
): Promise<Medicine> {
  const { id, ...fields } = medicine;
  const saved: Medicine = id
    ? check(await supabase.from('medicines').update(fields).eq('id', id).select('*').single())
    : check(await supabase.from('medicines').insert(fields).select('*').single());

  if (id) {
    check<null>(await supabase.from('schedules').delete().eq('medicine_id', id));
  }
  if (schedules.length > 0) {
    check(
      await supabase
        .from('schedules')
        .insert(schedules.map((s) => ({ ...s, medicine_id: saved.id }))),
    );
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
