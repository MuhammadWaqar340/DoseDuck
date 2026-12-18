import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import type { IconName } from '@/components/ui/icon';
import type { DoseLog, MedicineWithSchedules } from '@/lib/database.types';
import { fetchDoseLogsCached, readCache, writeCache } from '@/lib/offline-cache';
import { readOps, withPendingOps } from '@/lib/outbox';
import { buildDayDoses, endOfDay, localDateString, startOfDay, type TodayDose } from '@/lib/schedule';
import { useData } from '@/providers/data-provider';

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

function addDays(date: Date, n: number): Date {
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

/**
 * Dose logs for a range, with answers still waiting to sync laid over them. Offline, the
 * copy saved on the phone; `complete` is false if part of the range was never loaded here.
 */
export async function loadDoseLogs(userId: string, from: Date, to: Date) {
  const [result, ops] = await Promise.all([fetchDoseLogsCached(userId, from, to), readOps(userId)]);
  const logs = withPendingOps(result.data, [], ops, userId, { from, to }).logs;
  return { logs, fromCache: result.fromCache, complete: result.complete };
}

/** Per account, so a second account on the same phone starts its own pond. */
const bestKey = (userId: string) => `doseduck.bestStreak.${userId}`;

/**
 * The streak, read from the last 90 days of dose logs. The best streak is also
 * kept on the phone, so Dosey's pond never loses what it has earned. Offline, the streak
 * comes from the saved logs, or from the last streak worked out if those don't reach back far enough.
 */
export function useStreak() {
  const { medicines, todayLogs, profile } = useData();
  const userId = profile?.id;
  const [logs, setLogs] = useState<DoseLog[] | null>(null);
  const [lastKnown, setLastKnown] = useState<StreakInfo | null>(null);
  const [savedBest, setSavedBest] = useState(0);

  const load = useCallback(async () => {
    if (!userId) return;
    const now = new Date();
    const from = addDays(startOfDay(now), -STREAK_LOOKBACK_DAYS);
    const [result, best, known] = await Promise.all([
      loadDoseLogs(userId, from, endOfDay(now)),
      AsyncStorage.getItem(bestKey(userId)),
      readCache<StreakInfo>(userId, 'streak'),
    ]);
    setLogs(result.complete ? result.logs : null);
    setLastKnown(known);
    setSavedBest(Number(best) || 0);
  }, [userId]);

  useEffect(() => {
    // load() sets state only after awaiting the network.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load().catch(() => {});
    // Reload whenever today's answers change.
  }, [load, todayLogs]);

  const streak = logs ? computeStreak(medicines, logs) : lastKnown;
  const best = Math.max(savedBest, streak?.best ?? 0);

  useEffect(() => {
    if (userId && streak && best > savedBest) AsyncStorage.setItem(bestKey(userId), String(best)).catch(() => {});
  }, [userId, streak, best, savedBest]);

  const current = streak?.current ?? 0;
  useEffect(() => {
    if (userId && logs) writeCache(userId, 'streak', { current, best });
  }, [userId, logs, current, best]);

  return { current, best, loaded: streak !== null, reload: load };
}

/** Dosey's pond: one reward for each streak milestone. */
export const POND_REWARDS = [
  { day: 3, title: 'A lily pad', icon: 'celebrate' },
  { day: 7, title: 'Ducklings join', icon: 'trophy' },
  { day: 14, title: 'A water lily', icon: 'medal' },
  { day: 30, title: 'Dosey\u2019s little house', icon: 'star' },
] as const satisfies readonly { day: number; title: string; icon: IconName }[];
