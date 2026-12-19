import type { DoseLog, MedicineWithSchedules } from '@/lib/database.types';
import { buildDayDoses, endOfDay, localDateString, startOfDay, type TodayDose } from '@/lib/schedule';

// Pure streak and calendar logic (no storage, no React), so it can be tested on its own.

/**
 * How a day went, for the history calendar.
 * - all: every dose taken (or skipped with a reason)
 * - some: at least one answered, at least one missed
 * - missed: nothing answered
 * - none: nothing scheduled
 * - open: today or later, still in progress
 */
export type DayResult = 'all' | 'some' | 'missed' | 'none' | 'open';

/** How far back we look for a streak. A longer streak shows as "90+". */
export const STREAK_LOOKBACK_DAYS = 90;

export function addDays(date: Date, n: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

/** The doses for one day, including logged doses of medicines that are now paused or deleted. */
export function dosesForDay(medicines: MedicineWithSchedules[], logs: DoseLog[], day: Date, now = new Date()) {
  const from = startOfDay(day).getTime();
  const to = endOfDay(day).getTime();
  const dayLogs = logs.filter((l) => {
    const t = new Date(l.scheduled_for).getTime();
    return t >= from && t <= to;
  });
  const doses = buildDayDoses(medicines, dayLogs, day, now);
  const extra = dayLogs.filter((l) => !doses.some((d) => d.log?.id === l.id));
  return { doses, extra };
}

export function dayResult(doses: TodayDose[], extra: DoseLog[], day: Date, now = new Date()): DayResult {
  if (startOfDay(day).getTime() > startOfDay(now).getTime()) return 'open';
  const states = [...doses.map((d) => d.state), ...extra.map((l) => l.status)];
  if (states.length === 0) return 'none';
  const pending = states.some((s) => s === 'due' || s === 'upcoming' || s === 'late');
  const answered = states.filter((s) => s === 'taken' || s === 'skipped').length;
  const missed = states.filter((s) => s === 'missed').length;
  if (localDateString(day) === localDateString(now) && (pending || missed === 0)) {
    return pending ? 'open' : 'all';
  }
  if (missed === 0) return 'all';
  return answered > 0 ? 'some' : 'missed';
}

export type StreakInfo = {
  /** Days in a row with every dose answered, counting today once it is complete. */
  current: number;
  /** Longest run seen in the lookback window. */
  best: number;
};

/**
 * A day "counts" when every dose was answered (taken, or skipped with a reason).
 * Days with nothing scheduled neither break nor add to a streak. Today only adds
 * once it is complete, and never breaks the streak while it is still going.
 */
export function computeStreak(medicines: MedicineWithSchedules[], logs: DoseLog[], now = new Date()): StreakInfo {
  let current = 0;
  let run = 0;
  let best = 0;
  let currentDone = false;
  for (let i = 0; i < STREAK_LOOKBACK_DAYS; i++) {
    const day = addDays(startOfDay(now), -i);
    const { doses, extra } = dosesForDay(medicines, logs, day, now);
    const result = dayResult(doses, extra, day, now);
    if (result === 'none' || (i === 0 && result === 'open')) continue;
    if (result === 'all') {
      run += 1;
      if (!currentDone) current = run;
    } else {
      currentDone = true;
      run = 0;
    }
    best = Math.max(best, run);
  }
  return { current, best: Math.max(best, current) };
}

