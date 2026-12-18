import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState } from 'react-native';

import * as api from '@/lib/api';
import type {
  Database,
  DoseLog,
  FlockMember,
  MedicineWithSchedules,
  Profile,
} from '@/lib/database.types';
import { DoseyAlarm, hasDoseyAlarm, setNativeReporting } from '@/lib/alarm';
import { ensureDeviceKey, fetchFlock, reportOverdueDoses } from '@/lib/flock';
import { readCachedLogs, readSnapshot, saveLogsForRange, writeSnapshot } from '@/lib/offline-cache';
import {
  enqueueOps,
  flushOutbox,
  hasLiveSession,
  importNativeActions,
  newOpId,
  readOps,
  withPendingOps,
  type DoseOp,
  type FlushResult,
} from '@/lib/outbox';
import { hasFullAccess, isPurchased } from '@/lib/plan';
import { recoverPurchase } from '@/lib/purchase';
import { registerForFamilyAlerts, type PushStatus } from '@/lib/push';
import { syncReminders } from '@/lib/reminders';
import { endOfDay, startOfDay } from '@/lib/schedule';
import { supabaseKey, supabaseUrl } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

type ProfileUpdate = Database['public']['Tables']['profiles']['Update'];

type DataState = {
  profile: Profile | null;
  medicines: MedicineWithSchedules[];
  todayLogs: DoseLog[];
  isLoading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  updateProfile: (patch: ProfileUpdate) => Promise<void>;
  /** Re-schedule phone reminders from the latest data. */
  resyncReminders: () => Promise<void>;
  /** People who look after me and people I look after. */
  flock: FlockMember[];
  /** Whether family alerts can reach this phone (null until checked). */
  pushStatus: PushStatus | null;
  /** Ask for notification permission and register this phone for family alerts. */
  enableFamilyAlerts: () => Promise<PushStatus>;
  /** Taken or Skip for one dose. Saved on the phone at once and sent to Supabase when it can be. */
  recordDose: (dose: DoseAnswer) => Promise<void>;
  /** Undo an answer (the dose goes back to open). Queued like `recordDose`. */
  undoDose: (medicineId: string, scheduledFor: Date) => Promise<void>;
  /** True while Supabase can't be reached and the screens show what was saved on the phone. */
  isOffline: boolean;
  /** When the data on screen last came from Supabase (ms), or null if it never has. */
  savedAt: number | null;
  /** Dose answers waiting to reach Supabase. */
  pendingCount: number;
  /** Set when Supabase refused a saved answer for good (for example, its medicine was deleted). */
  syncProblem: string | null;
  dismissSyncProblem: () => void;
};

export type DoseAnswer = {
  medicineId: string;
  scheduleId: string | null;
  scheduledFor: Date;
  status: 'taken' | 'skipped';
  skipReason?: string | null;
};

type Base = {
  profile: Profile | null;
  medicines: MedicineWithSchedules[];
  todayLogs: DoseLog[];
  flock: FlockMember[];
};

const EMPTY: Base = { profile: null, medicines: [], todayLogs: [], flock: [] };

function todayRange(now = new Date()) {
  return { from: startOfDay(now), to: endOfDay(now) };
}

/** While answers wait or the phone is offline, try again this often (app open only). */
const RETRY_MS = 30_000;

function phoneTimeZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
  } catch {
    return null;
  }
}

/**
 * Tell the native alarm how to report to Supabase with the app closed. Only set up for
 * users who have invited someone, so other users' phones never send anything.
 */
async function prepareNativeReporting(profile: Profile, flock: FlockMember[]): Promise<void> {
  const isPatient = flock.some((m) => m.role === 'patient');
  // Family alerts are part of the one-time unlock (caregivers never pay).
  const hasCaregivers =
    hasFullAccess(profile) && flock.some((m) => m.role === 'patient' && m.accepted_at);
  if (!hasDoseyAlarm || !isPatient) {
    setNativeReporting(null);
    return;
  }
  try {
    setNativeReporting({
      url: supabaseUrl,
      apiKey: supabaseKey,
      deviceKey: await ensureDeviceKey(),
      alertMinutes: hasCaregivers ? profile.caregiver_alert_minutes : 0,
    });
  } catch (e) {
    console.warn('Could not set up alarm reporting', e);
    setNativeReporting(null);
  }
}

const DataContext = createContext<DataState | null>(null);

export function DataProvider({ children }: PropsWithChildren) {
  const { session } = useAuth();
  const userId = session?.user.id;
  // What Supabase (or the offline cache) last said. Answers still waiting in the outbox are
  // laid over it below, so the screens always show the user's latest taps.
  const [base, setBaseState] = useState<Base>(EMPTY);
  const baseRef = useRef<Base>(EMPTY);
  const [ops, setOps] = useState<DoseOp[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [syncProblem, setSyncProblem] = useState<string | null>(null);
  const [pushStatus, setPushStatus] = useState<PushStatus | null>(null);

  const setBase = useCallback((next: Base) => {
    baseRef.current = next;
    setBaseState(next);
  }, []);

  const view = useMemo(
    () =>
      userId
        ? withPendingOps(base.todayLogs, base.medicines, ops, userId, todayRange())
        : { logs: base.todayLogs, medicines: base.medicines },
    [base.todayLogs, base.medicines, ops, userId],
  );
  const { profile, flock } = base;
  const medicines = view.medicines;
  const todayLogs = view.logs;

  const latest = useRef({ profile, medicines, todayLogs });
  useEffect(() => {
    latest.current = { profile, medicines, todayLogs };
  }, [profile, medicines, todayLogs]);

  const hydratedFor = useRef<string | null>(null);
  const inFlight = useRef<Promise<void> | null>(null);
  const again = useRef(false);

  const refresh = useCallback(async () => {
    if (!userId) return;
    const uid = userId;

    /** Fold answers Supabase just saved into the base, so nothing flickers back. */
    const applyFlush = (result: FlushResult) => {
      if (result.synced.length) {
        const range = todayRange();
        const b = baseRef.current;
        const folded = withPendingOps(b.todayLogs, b.medicines, result.synced, uid, range);
        setBase({ ...b, todayLogs: folded.logs, medicines: folded.medicines });
        saveLogsForRange(uid, range.from, range.to, folded.logs);
      }
      if (result.rejected.length) {
        const n = result.rejected.length;
        setSyncProblem(
          `${n === 1 ? 'A dose answer' : `${n} dose answers`} couldn’t be saved: ${result.rejected[0].message}`,
        );
      }
      setOps(result.remaining);
    };

    /** Reminders from the latest view, so an answered dose doesn't ring again. */
    const rearm = async (p: Profile, meds: MedicineWithSchedules[], logs: DoseLog[]) => {
      try {
        await syncReminders(meds, p, logs);
      } catch (e) {
        console.warn('Could not schedule reminders', e);
      }
    };

    const once = async () => {
      const range = todayRange();

      // 1. First run for this account: show what was saved on the phone straight away.
      if (hydratedFor.current !== uid) {
        hydratedFor.current = uid;
        const [snapshot, { logs }, saved] = await Promise.all([
          readSnapshot(uid),
          readCachedLogs(uid, range.from, range.to),
          readOps(uid),
        ]);
        setOps(saved);
        if (snapshot) {
          setBase({ profile: snapshot.profile, medicines: snapshot.medicines, todayLogs: logs, flock: snapshot.flock });
          setSavedAt(snapshot.savedAt);
          setIsLoading(false);
        }
      }

      // 2. Taken / Skip answers from the lock-screen alarm join the outbox.
      await importNativeActions(uid).catch((e) => console.warn('Could not read alarm answers', e));

      // 3. Send waiting answers before reading, so the read includes them.
      applyFlush(await flushOutbox(uid));

      // 4. Read the latest from Supabase.
      try {
        if (!(await hasLiveSession(uid))) {
          // Signed in on this phone, but the session can't be refreshed yet (offline).
          throw new api.ApiError(api.OFFLINE_MESSAGE, 0, '');
        }
        const [p, meds, logs] = await Promise.all([
          api.fetchProfile(uid),
          api.fetchMedicines(uid),
          api.fetchDoseLogs(uid, range.from, range.to),
        ]);
        const members = await fetchFlock().catch((e) => {
          if (api.isRetryableError(e)) throw e;
          console.warn('Could not load the flock', e);
          return baseRef.current.flock;
        });
        const now = Date.now();
        setBase({ profile: p, medicines: meds, todayLogs: logs, flock: members });
        setSavedAt(now);
        setIsOffline(false);
        setError(null);
        writeSnapshot(uid, { profile: p, medicines: meds, flock: members, savedAt: now });
        saveLogsForRange(uid, range.from, range.to, logs);

        const waiting = await readOps(uid);
        setOps(waiting);
        const shown = withPendingOps(logs, meds, waiting, uid, range);
        if (p) {
          await prepareNativeReporting(p, members);
          await rearm(p, shown.medicines, shown.logs);
          DoseyAlarm?.flushReports().catch(() => {});
          afterRefresh(uid, p, shown.medicines, shown.logs, members, (next) => {
            setBase({ ...baseRef.current, profile: next });
          }, setPushStatus);
        }
      } catch (e) {
        if (!api.isRetryableError(e)) {
          setError(e instanceof Error ? e.message : String(e));
          return;
        }
        // Offline: keep showing the saved data. The day may have changed since it was
        // saved, so today's doses come from the saved logs for today.
        setIsOffline(true);
        const b = baseRef.current;
        const { logs } = await readCachedLogs(uid, range.from, range.to);
        setBase({ ...b, todayLogs: logs });
        if (b.profile) {
          const shown = withPendingOps(logs, b.medicines, await readOps(uid), uid, range);
          await rearm(b.profile, shown.medicines, shown.logs);
        }
      }
    };

    // One refresh at a time; a call during one runs once more after it.
    if (inFlight.current) {
      again.current = true;
      return inFlight.current;
    }
    const run = (async () => {
      try {
        do {
          again.current = false;
          await once();
        } while (again.current);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setIsLoading(false);
      }
    })().finally(() => {
      inFlight.current = null;
    });
    inFlight.current = run;
    return run;
  }, [userId, setBase]);

  const resyncReminders = useCallback(async () => {
    const { profile: p, medicines: meds, todayLogs: logs } = latest.current;
    if (p) await syncReminders(meds, p, logs);
  }, []);

  /** Save answers on the phone, show them at once, then try to send them. */
  const queue = useCallback(
    async (add: DoseOp[]) => {
      if (!userId) return;
      const all = await enqueueOps(userId, add);
      setOps(all);
      const p = baseRef.current.profile;
      if (p) {
        const b = baseRef.current;
        const shown = withPendingOps(b.todayLogs, b.medicines, all, userId, todayRange());
        syncReminders(shown.medicines, p, shown.logs).catch((e) =>
          console.warn('Could not schedule reminders', e),
        );
      }
      refresh();
    },
    [userId, refresh],
  );

  const recordDose = useCallback(
    (dose: DoseAnswer) =>
      queue([
        {
          id: newOpId(),
          kind: 'log',
          medicineId: dose.medicineId,
          scheduleId: dose.scheduleId,
          scheduledFor: dose.scheduledFor.toISOString(),
          status: dose.status,
          skipReason: dose.skipReason ?? null,
          at: new Date().toISOString(),
        },
      ]),
    [queue],
  );

  const undoDose = useCallback(
    (medicineId: string, scheduledFor: Date) =>
      queue([
        {
          id: newOpId(),
          kind: 'undo',
          medicineId,
          scheduleId: null,
          scheduledFor: scheduledFor.toISOString(),
          at: new Date().toISOString(),
        },
      ]),
    [queue],
  );

  const updateProfile = useCallback(
    async (patch: ProfileUpdate) => {
      if (!userId) return;
      const next = await api.updateProfile(userId, patch);
      const b = { ...baseRef.current, profile: next };
      setBase(b);
      if (savedAt) writeSnapshot(userId, { profile: next, medicines: b.medicines, flock: b.flock, savedAt });
      await syncReminders(latest.current.medicines, next, latest.current.todayLogs);
    },
    [userId, setBase, savedAt],
  );

  const enableFamilyAlerts = useCallback(async () => {
    const status = await registerForFamilyAlerts(true);
    setPushStatus(status);
    return status;
  }, []);

  const dismissSyncProblem = useCallback(() => setSyncProblem(null), []);

  useEffect(() => {
    // refresh only sets state after awaiting storage or the network, never synchronously.
    refresh();
  }, [refresh]);

  // A purchase paid but never confirmed (app closed mid-way, or a pending payment that went
  // through later): check once per app session and unlock if Google Play has it.
  const needsRecovery = profile != null && !isPurchased(profile) && !isOffline;
  useEffect(() => {
    if (!needsRecovery) return;
    recoverPurchase().then((unlocked) => {
      if (unlocked) refresh();
    });
  }, [needsRecovery, refresh]);

  // Refresh when the app comes back to the foreground (new day, logged doses).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  // Offline, or answers still waiting: keep trying while the app is open.
  const shouldRetry = isOffline || ops.length > 0;
  useEffect(() => {
    if (!shouldRetry) return;
    const id = setInterval(() => {
      if (AppState.currentState === 'active') refresh();
    }, RETRY_MS);
    return () => clearInterval(id);
  }, [shouldRetry, refresh]);

  const pendingCount = ops.length;
  const value = useMemo(
    () => ({
      profile,
      medicines,
      todayLogs,
      isLoading,
      error,
      refresh,
      updateProfile,
      resyncReminders,
      flock,
      pushStatus,
      enableFamilyAlerts,
      recordDose,
      undoDose,
      isOffline,
      savedAt,
      pendingCount,
      syncProblem,
      dismissSyncProblem,
    }),
    [
      profile,
      medicines,
      todayLogs,
      isLoading,
      error,
      refresh,
      updateProfile,
      resyncReminders,
      flock,
      pushStatus,
      enableFamilyAlerts,
      recordDose,
      undoDose,
      isOffline,
      savedAt,
      pendingCount,
      syncProblem,
      dismissSyncProblem,
    ],
  );

  return <DataContext value={value}>{children}</DataContext>;
}

/** Background work after a refresh; nothing here blocks the screen. */
function afterRefresh(
  userId: string,
  profile: Profile,
  medicines: MedicineWithSchedules[],
  logs: DoseLog[],
  flock: FlockMember[],
  setProfile: (p: Profile) => void,
  setPushStatus: (s: PushStatus) => void,
): void {
  // Alerts write the dose time in the patient's own time zone.
  const zone = phoneTimeZone();
  if (zone && zone !== profile.time_zone) {
    api
      .updateProfile(userId, { time_zone: zone })
      .then(setProfile)
      .catch((e) => console.warn('Could not save the time zone', e));
  }
  // Safety net for doses the alarm could not report (iOS, or alarms turned off).
  if (hasFullAccess(profile) && flock.some((m) => m.role === 'patient' && m.accepted_at)) {
    reportOverdueDoses(medicines, logs, profile.caregiver_alert_minutes).catch((e) =>
      console.warn('Could not report overdue doses', e),
    );
  }
  // Caregivers: keep this phone's push token current, without asking for permission here.
  if (flock.some((m) => m.role === 'caregiver')) {
    registerForFamilyAlerts(false)
      .then(setPushStatus)
      .catch((e) => console.warn('Could not register for family alerts', e));
  }
}

export function useData(): DataState {
  const ctx = use(DataContext);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
}
