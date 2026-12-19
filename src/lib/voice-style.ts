import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import type { IconName } from '@/components/ui/icon';

/**
 * How Dosey's text-to-speech voice is tuned. The duck voice raises the pitch and
 * speeds up a little so the phone's voice sounds like a small duck; the normal
 * voice is the phone's own voice, a touch slower for clarity.
 *
 * Kept on this phone only (like the theme), because the voice comes from this
 * phone's speech engine. The same numbers go to the lock-screen alarm, so Dosey
 * sounds the same in the app and over the lock screen. The user's own recordings
 * are never tuned.
 */
export type VoiceStyle = 'duck' | 'normal';

export type VoiceTuning = { pitch: number; rate: number };

export const VOICE_TUNING: Record<VoiceStyle, VoiceTuning> = {
  // High enough to sound like a duck, not so high that words get hard to follow.
  duck: { pitch: 1.6, rate: 1.05 },
  normal: { pitch: 1, rate: 0.95 },
};

export const VOICE_STYLES: { value: VoiceStyle; label: string; description: string; icon: IconName }[] = [
  { value: 'duck', label: 'Duck voice', description: 'Higher and a little quicker, like a small duck', icon: 'voice' },
  { value: 'normal', label: 'Normal voice', description: 'Your phone’s usual voice, a little slower', icon: 'speaker' },
];

const STORAGE_KEY = 'doseduck.voice-style';

let current: VoiceStyle = 'duck';
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Reads the saved choice once. Safe to await before arming alarms. */
export function loadVoiceStyle(): Promise<void> {
  loading ??= AsyncStorage.getItem(STORAGE_KEY)
    .then((saved) => {
      if (saved === 'duck' || saved === 'normal') current = saved;
    })
    .catch((e) => console.warn('Could not read the voice choice', e))
    .finally(() => listeners.forEach((l) => l()));
  return loading;
}

export function setVoiceStyle(style: VoiceStyle): void {
  if (style === current) return;
  current = style;
  listeners.forEach((l) => l());
  AsyncStorage.setItem(STORAGE_KEY, style).catch((e) => console.warn('Could not save the voice choice', e));
}

export function voiceTuning(style: VoiceStyle = current): VoiceTuning {
  return VOICE_TUNING[style];
}

export function useVoiceStyle(): VoiceStyle {
  return useSyncExternalStore(subscribe, () => current, () => current);
}
