import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { Directory, File, Paths } from 'expo-file-system';
import * as Speech from 'expo-speech';

import type { DuckLanguage } from '@/lib/database.types';
import { LANGUAGES } from '@/lib/dosey';
import { voiceTuning, type VoiceStyle } from '@/lib/voice-style';

/**
 * Voice recordings stay on the phone (no upload, no storage cost).
 * One recording per medicine, saved as voices/<medicineId>.m4a.
 */
const voicesDir = new Directory(Paths.document, 'voices');

function ensureDir() {
  if (!voicesDir.exists) voicesDir.create({ intermediates: true, idempotent: true });
}

export function voiceFile(medicineId: string): File {
  return new File(voicesDir, `${medicineId}.m4a`);
}

export function hasOwnVoice(medicineId: string): boolean {
  return voiceFile(medicineId).exists;
}

/** Move a finished recording (temporary file) into the medicine's slot. */
export function saveRecording(tempUri: string, medicineId: string): void {
  ensureDir();
  const target = voiceFile(medicineId);
  if (target.exists) target.delete();
  new File(tempUri).moveSync(target);
}

export function deleteOwnVoice(medicineId: string): void {
  const file = voiceFile(medicineId);
  if (file.exists) file.delete();
}

let player: AudioPlayer | null = null;

export function stopVoice(): void {
  Speech.stop();
  if (player) {
    player.pause();
    player.remove();
    player = null;
  }
}

export async function playUri(uri: string): Promise<void> {
  stopVoice();
  await setAudioModeAsync({ playsInSilentMode: true });
  player = createAudioPlayer(uri);
  player.play();
}

export async function playOwnVoice(medicineId: string): Promise<boolean> {
  const file = voiceFile(medicineId);
  if (!file.exists) return false;
  await playUri(file.uri);
  return true;
}

/** Says `text` in Dosey's tuned voice (the duck voice unless Settings picked the normal one). */
export function speakAsDosey(text: string, language: DuckLanguage, style?: VoiceStyle): void {
  stopVoice();
  const speech = LANGUAGES.find((l) => l.value === language)?.speech ?? 'en-US';
  const { pitch, rate } = voiceTuning(style);
  Speech.speak(text, { language: speech, pitch, rate });
}
