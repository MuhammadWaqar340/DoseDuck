import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import type { IconName } from '@/components/ui/icon';
import type { DoseLog } from '@/lib/database.types';
import { fetchDoseLogsCached, readCache, writeCache } from '@/lib/offline-cache';
import { readOps, withPendingOps } from '@/lib/outbox';
import { endOfDay, startOfDay } from '@/lib/schedule';
import { addDays, computeStreak, STREAK_LOOKBACK_DAYS, type StreakInfo } from '@/lib/streak';
import { useData } from '@/providers/data-provider';

export { computeStreak, dayResult, dosesForDay, STREAK_LOOKBACK_DAYS, type DayResult, type StreakInfo } from '@/lib/streak';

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
