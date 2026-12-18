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
import type { Database, DoseLog, MedicineWithSchedules, Profile } from '@/lib/database.types';
import { syncReminders } from '@/lib/reminders';
import { endOfDay, startOfDay } from '@/lib/schedule';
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
};

const DataContext = createContext<DataState | null>(null);

export function DataProvider({ children }: PropsWithChildren) {
  const { session } = useAuth();
  const userId = session?.user.id;
  const [profile, setProfile] = useState<Profile | null>(null);
  const [medicines, setMedicines] = useState<MedicineWithSchedules[]>([]);
  const [todayLogs, setTodayLogs] = useState<DoseLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef({ profile, medicines });
  useEffect(() => {
    latest.current = { profile, medicines };
  }, [profile, medicines]);

  const refresh = useCallback(async () => {
    if (!userId) return;
    try {
      const now = new Date();
      const [p, meds, logs] = await Promise.all([
        api.fetchProfile(userId),
        api.fetchMedicines(),
        api.fetchDoseLogs(startOfDay(now), endOfDay(now)),
      ]);
      setProfile(p);
      setMedicines(meds);
      setTodayLogs(logs);
      setError(null);
      if (p) await syncReminders(meds, p);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  const resyncReminders = useCallback(async () => {
    const { profile: p, medicines: meds } = latest.current;
    if (p) await syncReminders(meds, p);
  }, []);

  const updateProfile = useCallback(
    async (patch: ProfileUpdate) => {
      if (!userId) return;
      const next = await api.updateProfile(userId, patch);
      setProfile(next);
      await syncReminders(latest.current.medicines, next);
    },
    [userId],
  );

  useEffect(() => {
    // refresh only sets state after awaiting the network, never synchronously.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
  }, [refresh]);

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
    }),
    [profile, medicines, todayLogs, isLoading, error, refresh, updateProfile, resyncReminders],
  );

  return <DataContext value={value}>{children}</DataContext>;
}

export function useData(): DataState {
  const ctx = use(DataContext);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
}
