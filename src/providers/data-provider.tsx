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
import { DoseyAlarm, hasDoseyAlarm, setNativeReporting, takePendingActions } from '@/lib/alarm';
import { ensureDeviceKey, fetchFlock, reportOverdueDoses } from '@/lib/flock';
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
};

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
  const [profile, setProfile] = useState<Profile | null>(null);
  const [medicines, setMedicines] = useState<MedicineWithSchedules[]>([]);
  const [todayLogs, setTodayLogs] = useState<DoseLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [flock, setFlock] = useState<FlockMember[]>([]);
  const [pushStatus, setPushStatus] = useState<PushStatus | null>(null);
  const latest = useRef({ profile, medicines, todayLogs });
  useEffect(() => {
    latest.current = { profile, medicines, todayLogs };
  }, [profile, medicines, todayLogs]);

  const refresh = useCallback(async () => {
    if (!userId) return;
    try {
      // Taken / Skip answers from the lock-screen alarm, given while the app was closed.
      await takePendingActions(async (a) => {
        await api.logDose({
          medicineId: a.medicineId,
          scheduleId: a.scheduleId,
          scheduledFor: new Date(a.scheduledFor),
          status: a.status,
          skipReason: a.skipReason,
        });
      });
      const now = new Date();
      const [p, meds, logs] = await Promise.all([
        api.fetchProfile(userId),
        api.fetchMedicines(userId),
        api.fetchDoseLogs(userId, startOfDay(now), endOfDay(now)),
      ]);
      const members = await fetchFlock().catch((e) => {
        console.warn('Could not load the flock', e);
        return [] as FlockMember[];
      });
      setProfile(p);
      setMedicines(meds);
      setTodayLogs(logs);
      setFlock(members);
      setError(null);
      if (p) {
        await prepareNativeReporting(p, members);
        await syncReminders(meds, p, logs);
        DoseyAlarm?.flushReports().catch(() => {});
        afterRefresh(userId, p, meds, logs, members, setProfile, setPushStatus);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  const resyncReminders = useCallback(async () => {
    const { profile: p, medicines: meds, todayLogs: logs } = latest.current;
    if (p) await syncReminders(meds, p, logs);
  }, []);

  const updateProfile = useCallback(
    async (patch: ProfileUpdate) => {
      if (!userId) return;
      const next = await api.updateProfile(userId, patch);
      setProfile(next);
      await syncReminders(latest.current.medicines, next, latest.current.todayLogs);
    },
    [userId],
  );

  const enableFamilyAlerts = useCallback(async () => {
    const status = await registerForFamilyAlerts(true);
    setPushStatus(status);
    return status;
  }, []);

  useEffect(() => {
    // refresh only sets state after awaiting the network, never synchronously.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
  }, [refresh]);

  // A purchase paid but never confirmed (app closed mid-way, or a pending payment that went
  // through later): check once per app session and unlock if Google Play has it.
  const needsRecovery = profile != null && !isPurchased(profile);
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
