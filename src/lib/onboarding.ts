import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect } from 'react';

import { useData } from '@/providers/data-provider';

const KEY = 'doseduck.welcomed';

export function markWelcomed(): Promise<void> {
  return AsyncStorage.setItem(KEY, '1');
}

/**
 * Opens the first-run setup once, for someone with no medicines yet.
 * People who already have medicines are marked as set up without seeing it.
 */
export function useWelcomeOnce() {
  const { profile, medicines, isLoading } = useData();
  const ready = !isLoading && profile !== null;
  const hasMedicines = medicines.length > 0;

  useEffect(() => {
    if (!ready) return;
    let live = true;
    AsyncStorage.getItem(KEY)
      .then((seen) => {
        if (!live || seen) return;
        if (hasMedicines) markWelcomed();
        else router.push('/welcome');
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [ready, hasMedicines]);
}
