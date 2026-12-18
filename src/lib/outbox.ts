import AsyncStorage from '@react-native-async-storage/async-storage';

import { takePendingActions } from '@/lib/alarm';
import { isRetryableError, logDose, undoDose } from '@/lib/api';
import type { DoseOp } from '@/lib/dose-ops';
import { supabase } from '@/lib/supabase';

export { withPendingOps, type DoseOp } from '@/lib/dose-ops';

/**
 * The outbox: dose answers (Taken, Skip, Undo) saved on the phone first and sent to
 * Supabase in the order they were given. Nothing is lost offline, and nothing is counted
 * twice: `log_dose` keeps one row per medicine and dose time and only changes the pill
 * count when a dose becomes, or stops being, "taken", so sending an answer again is harmless.
 *
 * Snooze needs no outbox: it only sets a reminder on the phone.
 */


const MAX_OPS = 500;
const outboxKey = (userId: string) => `doseduck.outbox.v1.${userId}`;

let chain: Promise<unknown> = Promise.resolve();
function serial<T>(work: () => Promise<T>): Promise<T> {
  const run = chain.then(work, work);
  chain = run.catch(() => {});
  return run;
}

async function load(userId: string): Promise<DoseOp[]> {
  try {
    const raw = await AsyncStorage.getItem(outboxKey(userId));
    return raw ? (JSON.parse(raw) as DoseOp[]) : [];
  } catch (e) {
    console.warn('Could not read the outbox', e);
    return [];
  }
}

async function save(userId: string, ops: DoseOp[]): Promise<void> {
  if (ops.length === 0) await AsyncStorage.removeItem(outboxKey(userId));
  else await AsyncStorage.setItem(outboxKey(userId), JSON.stringify(ops.slice(-MAX_OPS)));
}

export function readOps(userId: string): Promise<DoseOp[]> {
  return serial(() => load(userId));
}

export function newOpId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Add answers, in time order. An answer already in the outbox (same id) is not added again. */
export function enqueueOps(userId: string, add: DoseOp[]): Promise<DoseOp[]> {
  return serial(async () => {
    const ops = await load(userId);
    for (const op of add) {
      if (ops.some((o) => o.id === op.id)) continue;
      // After every answer given at the same time or earlier.
      let i = ops.length;
      while (i > 0 && ops[i - 1].at > op.at) i--;
      ops.splice(i, 0, op);
    }
    await save(userId, ops);
    return ops;
  });
}

function removeOps(userId: string, ids: string[]): Promise<DoseOp[]> {
  return serial(async () => {
    const ops = (await load(userId)).filter((o) => !ids.includes(o.id));
    await save(userId, ops);
    return ops;
  });
}

/**
 * Taken / Skip answers from the native lock-screen alarm, given while the app was closed.
 * They move into the outbox (so they show at once and sync with the rest) and only then
 * leave the native queue.
 */
export async function importNativeActions(userId: string): Promise<number> {
  return takePendingActions(async (a) => {
    await enqueueOps(userId, [
      {
        id: `alarm:${a.id}`,
        kind: 'log',
        medicineId: a.medicineId,
        scheduleId: a.scheduleId,
        scheduledFor: new Date(a.scheduledFor).toISOString(),
        status: a.status,
        skipReason: a.skipReason,
        at: a.at ? new Date(a.at).toISOString() : new Date().toISOString(),
      },
    ]);
  });
}

/** Whether Supabase calls would run as this user right now (signed in, token still good). */
export async function hasLiveSession(userId: string): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getSession();
    const s = data.session;
    return !!s && s.user.id === userId && (!s.expires_at || s.expires_at * 1000 > Date.now());
  } catch {
    return false;
  }
}

async function send(op: DoseOp): Promise<void> {
  const scheduledFor = new Date(op.scheduledFor);
  if (op.kind === 'undo') {
    await undoDose(op.medicineId, scheduledFor);
  } else {
    await logDose({
      medicineId: op.medicineId,
      scheduleId: op.scheduleId,
      scheduledFor,
      status: op.status ?? 'taken',
      skipReason: op.skipReason ?? null,
    });
  }
}

export type FlushResult = {
  /** Sent and saved by Supabase. */
  synced: DoseOp[];
  /** Refused for good (for example the medicine was deleted), with the reason. */
  rejected: { op: DoseOp; message: string }[];
  /** Still waiting: offline, or the server could not take them yet. */
  remaining: DoseOp[];
};

const running = new Map<string, Promise<FlushResult>>();

/** Send what is waiting, oldest first. Stops at the first answer that can't go yet. */
export function flushOutbox(userId: string): Promise<FlushResult> {
  const inFlight = running.get(userId);
  if (inFlight) return inFlight;
  const run = (async (): Promise<FlushResult> => {
    const synced: DoseOp[] = [];
    const rejected: FlushResult['rejected'] = [];
    const ops = await readOps(userId);
    if (ops.length === 0 || !(await hasLiveSession(userId))) {
      return { synced, rejected, remaining: ops };
    }
    for (const op of ops) {
      try {
        await send(op);
        synced.push(op);
      } catch (e) {
        if (isRetryableError(e)) break;
        console.warn('A dose answer was refused', e);
        rejected.push({ op, message: e instanceof Error ? e.message : String(e) });
      }
      await removeOps(userId, [op.id]);
    }
    return { synced, rejected, remaining: await readOps(userId) };
  })().finally(() => running.delete(userId));
  running.set(userId, run);
  return run;
}
