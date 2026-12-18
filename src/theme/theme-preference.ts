import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { Appearance, AppState } from 'react-native';

/**
 * Light, dark, or follow the phone. Kept on this phone only (not per account),
 * so it stays put across sign-outs and is ready before anyone signs in.
 */
export type ThemePreference = 'system' | 'light' | 'dark';

export const THEME_PREFERENCES: readonly ThemePreference[] = ['system', 'light', 'dark'];

const STORAGE_KEY = 'doseduck.theme-preference';

let current: ThemePreference = 'system';
let ready = false;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function isPreference(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}

/**
 * Hand the choice to React Native, which passes it to the OS (Android's night
 * mode, iOS's window style). That makes native pieces follow it too: date
 * pickers, alerts, @expo/ui controls and the system bars. Web has no override.
 */
function applyToNative(pref: ThemePreference) {
  if (typeof Appearance.setColorScheme !== 'function') return;
  try {
    Appearance.setColorScheme(pref === 'system' ? 'auto' : pref);
  } catch (e) {
    console.warn('Could not apply the theme to the phone', e);
  }
}

/** Reads the saved choice. Call once at start-up, before the splash screen hides. */
export function loadThemePreference(): Promise<void> {
  loading ??= AsyncStorage.getItem(STORAGE_KEY)
    .then((saved) => {
      if (isPreference(saved)) current = saved;
    })
    .catch((e) => console.warn('Could not read the theme choice', e))
    .finally(() => {
      ready = true;
      applyToNative(current);
      emit();
    });
  return loading;
}

/** Saves the choice and applies it to every screen straight away. */
export function setThemePreference(pref: ThemePreference) {
  if (pref === current) return;
  current = pref;
  applyToNative(pref);
  emit();
  AsyncStorage.setItem(STORAGE_KEY, pref).catch((e) => console.warn('Could not save the theme choice', e));
}

export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(subscribe, () => current, () => current);
}

/** True once the saved choice has been read, so the first frame has the right colours. */
export function useThemePreferenceReady(): boolean {
  return useSyncExternalStore(subscribe, () => ready, () => ready);
}

// Android resets night mode to "follow the phone" whenever the main screen is
// rebuilt (expo-system-ui does this from app.json). Put the choice back each
// time the app comes to the front so native pieces never drift from it.
AppState.addEventListener('change', (state) => {
  if (state === 'active' && ready && current !== 'system') applyToNative(current);
});
