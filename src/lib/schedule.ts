import type { DoseLog, DoseStatus, MedicineWithSchedules, Schedule } from '@/lib/database.types';

/** "08:30:00" -> { hour: 8, minute: 30 } */
export function parseTime(time: string): { hour: number; minute: number } {
  const [h, m] = time.split(':');
  return { hour: Number(h), minute: Number(m) };
}

/** { 8, 30 } -> "08:30:00" (the Postgres `time` format) */
export function toTimeString(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00`;
}

export function formatTime(hour: number, minute: number): string {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function formatScheduleTime(time: string): string {
  const { hour, minute } = parseTime(time);
  return formatTime(hour, minute);
}

/** Weekdays use 1 = Sunday ... 7 = Saturday, matching expo-notifications. */
export const WEEKDAYS = [
  { value: 1, short: 'S', label: 'Sun' },
  { value: 2, short: 'M', label: 'Mon' },
  { value: 3, short: 'T', label: 'Tue' },
  { value: 4, short: 'W', label: 'Wed' },
  { value: 5, short: 'T', label: 'Thu' },
  { value: 6, short: 'F', label: 'Fri' },
  { value: 7, short: 'S', label: 'Sat' },
] as const;

export function describeWeekdays(weekdays: number[]): string {
  if (weekdays.length === 0 || weekdays.length === 7) return 'Every day';
  return [...weekdays]
    .sort()
    .map((d) => WEEKDAYS.find((w) => w.value === d)?.label)
    .join(', ');
}

export function localDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isMedicineActiveOn(medicine: MedicineWithSchedules, date: Date): boolean {
  if (!medicine.active) return false;
  const day = localDateString(date);
  if (day < medicine.start_date) return false;
  if (medicine.end_date && day > medicine.end_date) return false;
  return true;
}

/** A course with an end date whose last day has passed. */
export function isCourseOver(medicine: Pick<MedicineWithSchedules, 'end_date'>, now = new Date()): boolean {
  return Boolean(medicine.end_date && medicine.end_date < localDateString(now));
}

export function scheduleRunsOn(schedule: Schedule, date: Date): boolean {
  if (schedule.weekdays.length === 0) return true;
  return schedule.weekdays.includes(date.getDay() + 1);
}

export type DoseState = DoseStatus | 'due' | 'upcoming' | 'late';

export type TodayDose = {
  key: string;
  medicine: MedicineWithSchedules;
  schedule: Schedule;
  scheduledFor: Date;
  state: DoseState;
  log?: DoseLog;
};

/** A dose counts as missed once it is this late with nothing logged. */
export const MISSED_AFTER_MINUTES = 60;
/** A dose is "due" from this many minutes before its time. */
const DUE_WINDOW_MINUTES = 15;

export function buildDayDoses(
  medicines: MedicineWithSchedules[],
  logs: DoseLog[],
  day: Date,
  now: Date = new Date(),
): TodayDose[] {
  const doses: TodayDose[] = [];
  for (const medicine of medicines) {
    if (!isMedicineActiveOn(medicine, day)) continue;
    for (const schedule of medicine.schedules) {
      if (!scheduleRunsOn(schedule, day)) continue;
      const { hour, minute } = parseTime(schedule.time_of_day);
      const scheduledFor = new Date(day);
      scheduledFor.setHours(hour, minute, 0, 0);
      const log = logs.find(
        (l) =>
          l.medicine_id === medicine.id &&
          new Date(l.scheduled_for).getTime() === scheduledFor.getTime(),
      );
      const minutesLate = (now.getTime() - scheduledFor.getTime()) / 60000;
      let state: DoseState;
      if (log) state = log.status;
      else if (minutesLate >= MISSED_AFTER_MINUTES) state = 'missed';
      else if (minutesLate >= DUE_WINDOW_MINUTES) state = 'late';
      else if (minutesLate >= -DUE_WINDOW_MINUTES) state = 'due';
      else state = 'upcoming';
      doses.push({
        key: `${medicine.id}:${scheduledFor.toISOString()}`,
        medicine,
        schedule,
        scheduledFor,
        state,
        log,
      });
    }
  }
  return doses.sort((a, b) => a.scheduledFor.getTime() - b.scheduledFor.getTime());
}

/** Marking a dose more than this many minutes before its time asks first. */
export const EARLY_ANSWER_MINUTES = 60;

/**
 * True when a dose is still far enough ahead that Taken or Skip is probably a mis-tap:
 * answering it stops its reminder, so the real dose could be missed.
 */
export function isAnsweringEarly(scheduledFor: Date, now: Date = new Date()): boolean {
  return scheduledFor.getTime() - now.getTime() > EARLY_ANSWER_MINUTES * 60_000;
}

/** A reminder time as the editor holds it. */
export type ScheduleDraft = { time_of_day: string; weekdays: number[] };

/** "08:00" and "08:00:00" are the same time. */
const sameTime = (a: string, b: string) => a.slice(0, 5) === b.slice(0, 5);
const sameDays = (a: number[], b: number[]) => {
  const x = [...a].sort((m, n) => m - n);
  const y = [...b].sort((m, n) => m - n);
  return x.length === y.length && x.every((d, i) => d === y[i]);
};

/**
 * What to change in the database so a medicine's saved times match the edited list:
 * times that stay keep their row, only removed rows are deleted and only new times added.
 */
export function planScheduleChanges(
  existing: { id: string; time_of_day: string; weekdays: number[] }[],
  next: ScheduleDraft[],
): { update: { id: string; weekdays: number[] }[]; remove: string[]; add: ScheduleDraft[] } {
  const left = [...existing];
  const update: { id: string; weekdays: number[] }[] = [];
  const add: ScheduleDraft[] = [];
  for (const draft of next) {
    const i = left.findIndex((e) => sameTime(e.time_of_day, draft.time_of_day));
    if (i < 0) {
      add.push(draft);
      continue;
    }
    const [row] = left.splice(i, 1);
    if (!sameDays(row.weekdays, draft.weekdays)) update.push({ id: row.id, weekdays: draft.weekdays });
  }
  return { update, remove: left.map((e) => e.id), add };
}

export function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function endOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

/**
 * How many pills one dose uses: "2" tablets or capsules count down by 2. Other forms and
 * amounts that aren't a whole number count one per dose. Same rule as private.dose_units
 * in the database, which keeps the real count.
 */
export function doseUnits(medicine: Pick<MedicineWithSchedules, 'form' | 'dose_amount'>): number {
  const amount = (medicine.dose_amount ?? '').trim();
  if ((medicine.form === 'tablet' || medicine.form === 'capsule') && /^[0-9]{1,2}$/.test(amount)) {
    return Math.max(1, Math.min(20, Number(amount)));
  }
  return 1;
}

/** About `refill_threshold` days of pills left (a week by default). */
export function needsRefill(medicine: MedicineWithSchedules): boolean {
  if (medicine.pill_count == null) return false;
  const dosesPerDay = medicine.schedules.reduce(
    (sum, s) => sum + (s.weekdays.length === 0 ? 1 : s.weekdays.length / 7),
    0,
  );
  const perDay = Math.max(1, dosesPerDay * doseUnits(medicine));
  return medicine.pill_count / perDay <= medicine.refill_threshold;
}
