import type { DoseLog, MedicineWithSchedules } from '@/lib/database.types';
import { doseUnits } from '@/lib/schedule';

/** One dose answer waiting in the outbox (outbox.ts). Pure code, so it can be tested alone. */
export type DoseOp = {
  id: string;
  kind: 'log' | 'undo';
  medicineId: string;
  scheduleId: string | null;
  /** The dose time, ISO. */
  scheduledFor: string;
  /** For kind "log". */
  status?: 'taken' | 'skipped';
  skipReason?: string | null;
  /** When the answer was given, ISO. Keeps answers from the lock screen in order. */
  at: string;
};

// ---------------------------------------------------------------------------
// Laying waiting answers over data from Supabase or the cache.
// ---------------------------------------------------------------------------

const sameDose = (l: DoseLog, medicineId: string, time: number) =>
  l.medicine_id === medicineId && new Date(l.scheduled_for).getTime() === time;

/**
 * The logs and pill counts as they will be once `ops` reach Supabase, mirroring what
 * `log_dose` does. With a range, only doses in it are added (the logs only cover it).
 */
export function withPendingOps(
  logs: DoseLog[],
  medicines: MedicineWithSchedules[],
  ops: DoseOp[],
  userId: string,
  range?: { from: Date; to: Date },
): { logs: DoseLog[]; medicines: MedicineWithSchedules[] } {
  if (ops.length === 0) return { logs, medicines };
  const nextLogs = [...logs];
  const pills = new Map<string, number | null>(medicines.map((m) => [m.id, m.pill_count]));
  const units = new Map<string, number>(medicines.map((m) => [m.id, doseUnits(m)]));
  for (const op of ops) {
    const time = new Date(op.scheduledFor).getTime();
    if (range && (time < range.from.getTime() || time > range.to.getTime())) continue;
    const index = nextLogs.findIndex((l) => sameDose(l, op.medicineId, time));
    const existing = index >= 0 ? nextLogs[index] : null;
    const previous = existing?.status ?? null;
    const status = op.kind === 'log' ? (op.status ?? 'taken') : null;

    const count = pills.get(op.medicineId);
    if (count != null) {
      const n = units.get(op.medicineId) ?? 1;
      if (status === 'taken' && previous !== 'taken') pills.set(op.medicineId, Math.max(count - n, 0));
      else if (previous === 'taken' && status !== 'taken') pills.set(op.medicineId, count + n);
    }

    if (op.kind === 'undo') {
      if (index >= 0) nextLogs.splice(index, 1);
      continue;
    }
    const log: DoseLog = {
      id: existing?.id ?? `local:${op.id}`,
      user_id: existing?.user_id ?? userId,
      medicine_id: op.medicineId,
      schedule_id: op.scheduleId ?? existing?.schedule_id ?? null,
      scheduled_for: existing?.scheduled_for ?? op.scheduledFor,
      status: status ?? 'taken',
      skip_reason: op.skipReason ?? null,
      logged_at: op.at,
    };
    if (index >= 0) nextLogs[index] = log;
    else nextLogs.push(log);
  }
  const nextMedicines = medicines.map((m) => {
    const count = pills.get(m.id);
    return count === m.pill_count ? m : { ...m, pill_count: count ?? null };
  });
  return { logs: nextLogs, medicines: nextMedicines };
}
