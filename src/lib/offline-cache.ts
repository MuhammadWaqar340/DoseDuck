import AsyncStorage from '@react-native-async-storage/async-storage';

import { fetchDoseLogs, isOfflineError } from '@/lib/api';
import type { DoseLog, FlockMember, MedicineWithSchedules, Profile } from '@/lib/database.types';

/**
 * The offline cache: the last data the phone saw from Supabase, kept in AsyncStorage per
 * account, so DoseDuck opens and shows medicines, today's doses, history and the flock
 * with no connection. Taps made offline live in the outbox (outbox.ts) and are laid over
 * this data until they reach Supabase.
 */

const PREFIX = 'doseduck.cache.v1';
const key = (userId: string, name: string) => `${PREFIX}.${userId}.${name}`;

/** Every write to one key goes through this chain, so two screens never overwrite each other. */
const chains = new Map<string, Promise<unknown>>();
function serial<T>(k: string, work: () => Promise<T>): Promise<T> {
  const run = (chains.get(k) ?? Promise.resolve()).then(work, work);
  chains.set(
    k,
    run.catch(() => {}),
  );
  return run;
}

export async function readCache<T>(userId: string, name: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key(userId, name));
    return raw ? (JSON.parse(raw) as T) : null;
  } catch (e) {
    console.warn('Could not read the offline cache', e);
    return null;
  }
}

export function writeCache<T>(userId: string, name: string, value: T): Promise<void> {
  const k = key(userId, name);
  return serial(k, () => AsyncStorage.setItem(k, JSON.stringify(value))).catch((e) =>
    console.warn('Could not save the offline cache', e),
  );
}

/** At sign-out: nothing about this account stays on the phone. */
export async function clearUserCache(userId: string): Promise<void> {
  const keys = await AsyncStorage.getAllKeys();
  const mine = keys.filter((k) => k.startsWith(`${PREFIX}.${userId}.`));
  if (mine.length) await AsyncStorage.multiRemove(mine);
}

// ---------------------------------------------------------------------------
// The main snapshot: what the Today, Medicines, Settings and Flock tabs need.
// ---------------------------------------------------------------------------

export type Snapshot = {
  profile: Profile | null;
  medicines: MedicineWithSchedules[];
  flock: FlockMember[];
  /** When this came from Supabase (ms). */
  savedAt: number;
};

export const readSnapshot = (userId: string) => readCache<Snapshot>(userId, 'snapshot');
export const writeSnapshot = (userId: string, snapshot: Snapshot) =>
  writeCache(userId, 'snapshot', snapshot);

// ---------------------------------------------------------------------------
// Dose logs: one archive for Today, History and the streak. Each fetch replaces the
// rows in its date range, so a log removed on the server (Undo) goes here too.
// ---------------------------------------------------------------------------

/** About two years of three doses a day, well inside AsyncStorage's limit for one value. */
const MAX_LOGS = 3000;
const LOGS = 'doseLogs';
/** The date ranges the saved logs cover, so a month never loaded isn't shown as all missed. */
const COVERAGE = 'doseLogsCoverage';
type Span = [number, number];

export function logsInRange(logs: DoseLog[], from: Date, to: Date): DoseLog[] {
  const a = from.getTime();
  const b = to.getTime();
  return logs.filter((l) => {
    const t = new Date(l.scheduled_for).getTime();
    return t >= a && t <= b;
  });
}

/** Merge spans that touch (a day ends at 23:59:59.999, the next starts at 00:00). */
function mergeSpans(spans: Span[]): Span[] {
  const sorted = [...spans].sort((x, y) => x[0] - y[0]);
  const out: Span[] = [];
  for (const [a, b] of sorted) {
    const last = out[out.length - 1];
    if (last && a <= last[1] + 1000) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

export type SavedLogs = { logs: DoseLog[]; complete: boolean };

/** Saved logs for a range, and whether the whole range was ever loaded on this phone. */
export async function readCachedLogs(userId: string, from: Date, to: Date): Promise<SavedLogs> {
  const [logs, spans] = await Promise.all([
    readCache<DoseLog[]>(userId, LOGS),
    readCache<Span[]>(userId, COVERAGE),
  ]);
  const a = from.getTime();
  const b = to.getTime();
  return {
    logs: logsInRange(logs ?? [], from, to),
    complete: (spans ?? []).some(([x, y]) => x <= a && y >= b),
  };
}

export function saveLogsForRange(userId: string, from: Date, to: Date, fresh: DoseLog[]): Promise<void> {
  const k = key(userId, LOGS);
  const ck = key(userId, COVERAGE);
  return serial(k, async () => {
    const [raw, rawSpans] = await Promise.all([AsyncStorage.getItem(k), AsyncStorage.getItem(ck)]);
    const old: DoseLog[] = raw ? JSON.parse(raw) : [];
    const a = from.getTime();
    const b = to.getTime();
    const kept = old.filter((l) => {
      const t = new Date(l.scheduled_for).getTime();
      return t < a || t > b;
    });
    const all = [...kept, ...fresh].sort(
      (x, y) => new Date(y.scheduled_for).getTime() - new Date(x.scheduled_for).getTime(),
    );
    const next = all.slice(0, MAX_LOGS);
    let spans = mergeSpans([...(rawSpans ? (JSON.parse(rawSpans) as Span[]) : []), [a, b]]);
    if (all.length > next.length) {
      // The oldest rows were dropped: the saved logs no longer cover before the oldest kept one.
      const oldest = new Date(next[next.length - 1].scheduled_for).getTime() + 1;
      spans = spans.filter(([, y]) => y >= oldest).map(([x, y]) => [Math.max(x, oldest), y] as Span);
    }
    await AsyncStorage.multiSet([
      [k, JSON.stringify(next)],
      [ck, JSON.stringify(spans)],
    ]);
  }).catch((e) => console.warn('Could not save dose logs offline', e));
}

export type Cached<T> = { data: T; fromCache: boolean };

/**
 * Dose logs from Supabase, saved for later; the saved copy when the phone is offline.
 * `complete` is false when offline and part of the range was never loaded on this phone.
 * Taps still waiting to sync are not included: lay them over with `withPendingOps`.
 */
export async function fetchDoseLogsCached(
  userId: string,
  from: Date,
  to: Date,
): Promise<Cached<DoseLog[]> & { complete: boolean }> {
  try {
    const logs = await fetchDoseLogs(userId, from, to);
    saveLogsForRange(userId, from, to, logs);
    return { data: logs, fromCache: false, complete: true };
  } catch (e) {
    if (!isOfflineError(e)) throw e;
    const saved = await readCachedLogs(userId, from, to);
    return { data: saved.logs, fromCache: true, complete: saved.complete };
  }
}

/**
 * Any read, saved under `name` when it works, and read back from the phone when offline.
 * Throws when offline with nothing saved, or on a real server error.
 */
export async function loadCached<T>(
  userId: string,
  name: string,
  load: () => Promise<T>,
): Promise<Cached<T>> {
  try {
    const data = await load();
    writeCache(userId, name, data);
    return { data, fromCache: false };
  } catch (e) {
    if (!isOfflineError(e)) throw e;
    const saved = await readCache<T>(userId, name);
    if (saved === null) throw e;
    return { data: saved, fromCache: true };
  }
}
