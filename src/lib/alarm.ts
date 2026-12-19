import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

import type { DoseLog, DuckLanguage, MedicineWithSchedules, Profile } from '@/lib/database.types';
import { FORMS, LANGUAGES, medicineLabel, reminderMessage, reminderTitle, takenMessage, type ReminderStage } from '@/lib/dosey';
import { formatTime, parseTime } from '@/lib/schedule';
import { hasOwnVoice, voiceFile } from '@/lib/voice';
import { loadVoiceStyle, voiceTuning } from '@/lib/voice-style';

/**
 * The full-screen Dosey alarm (Android). A local native module in
 * modules/dosey-alarm rings with the app closed: exact alarms, a full-screen
 * screen over the lock screen and Dosey's voice. Answers given there are
 * queued on the phone and sent to Supabase by `takePendingActions`.
 *
 * It is null on iOS, on web and in Expo Go, where expo-notifications is used instead.
 */

type Permissions = {
  notifications: boolean;
  exactAlarms: boolean;
  fullScreen: boolean;
  batteryUnrestricted: boolean;
};

type DoseyAlarmNative = {
  setAlarms(entriesJson: string, settingsJson: string, handledKeys: string[]): Promise<number>;
  scheduleOnce(entryJson: string): Promise<void>;
  cancelAll(): Promise<void>;
  getScheduledCount(): Promise<number>;
  getPendingActions(): Promise<string>;
  clearPendingActions(ids: string[]): Promise<void>;
  dismiss(entryId: string, scheduledFor: number): Promise<void>;
  getPermissions(): Promise<Permissions>;
  openExactAlarmSettings(): Promise<void>;
  openFullScreenSettings(): Promise<void>;
  openBatterySettings(): Promise<void>;
  openNotificationSettings(): Promise<void>;
  /** Send Taken / Skip / missed reports waiting on the phone (runs in the background). */
  flushReports(): Promise<void>;
};

const native =
  Platform.OS === 'android' ? requireOptionalNativeModule<DoseyAlarmNative>('DoseyAlarm') : null;

export const DoseyAlarm = native;
export const hasDoseyAlarm = native != null;
export type AlarmPermissions = Permissions;

type AlarmEntry = {
  id: string;
  medicineId: string;
  scheduleId: string | null;
  hour: number;
  minute: number;
  weekdays: number[];
  startDate: string | null;
  endDate: string | null;
  title: string;
  message: string;
  fallbackMessage: string;
  speechLanguage: string;
  rtl: boolean;
  label: string;
  dose: string;
  color: string;
  voiceUri: string | null;
  silent: boolean;
  test: boolean;
  onceAt: number | null;
  scheduledFor: number | null;
  /** Said when the dose is still waiting: a snooze from the lock screen rings with this. */
  lateMessage: string;
  lateFallbackMessage: string;
  /** Dosey's thank-you after Taken on the lock screen. */
  takenMessage: string;
  takenFallbackMessage: string;
  /** Dosey's text-to-speech tuning (Settings > Dosey's voice). Recordings are never tuned. */
  voicePitch: number;
  voiceRate: number;
};

const LABELS: Record<DuckLanguage, Record<string, string>> = {
  en: { due: 'Time for your medicine', taken: 'Taken', snooze: 'Snooze', skip: 'Skip', skipWhy: 'Why are you skipping?', back: 'Back', more: '+%d more waiting' },
  ur: { due: 'دوا کا وقت', taken: 'لے لی', snooze: 'اسنوز', skip: 'چھوڑ دیں', skipWhy: 'کیوں چھوڑ رہے ہیں؟', back: 'واپس', more: '+%d اور باقی' },
  hi: { due: 'दवा का समय', taken: 'ले ली', snooze: 'स्नूज़', skip: 'छोड़ें', skipWhy: 'क्यों छोड़ रहे हैं?', back: 'वापस', more: '+%d और बाकी' },
  ar: { due: 'وقت دوائك', taken: 'تناولتها', snooze: 'غفوة', skip: 'تخطي', skipWhy: 'لماذا تتخطى؟', back: 'رجوع', more: '+%d بانتظارك' },
  es: { due: 'Hora de tu medicina', taken: 'Tomada', snooze: 'Posponer', skip: 'Omitir', skipWhy: '¿Por qué la omites?', back: 'Atrás', more: '+%d más esperando' },
};

/** Skip reasons are saved in English so history reads the same in every language. */
const SKIP_REASONS = ['Felt sick', 'Ran out', 'Doctor said stop', 'Other'];

function buildEntry(
  medicine: MedicineWithSchedules,
  profile: Profile,
  hour: number,
  minute: number,
  extra: Partial<AlarmEntry> & Pick<AlarmEntry, 'id' | 'scheduleId'>,
  stage: ReminderStage = 'due',
): AlarmEntry {
  const time = formatTime(hour, minute);
  const words = {
    medicine,
    time,
    tone: profile.tone,
    duckName: profile.duck_name,
    userName: profile.display_name,
    stage,
  };
  const lang = LANGUAGES.find((l) => l.value === profile.language) ?? LANGUAGES[0];
  const form = FORMS.find((f) => f.value === medicine.form);
  const ownVoice = profile.voice_mode === 'own_first' && hasOwnVoice(medicine.id);
  const late = { ...words, stage: 'late' as const };
  const thanks = { tone: profile.tone, duckName: profile.duck_name, userName: profile.display_name };
  const tuning = voiceTuning();
  return {
    medicineId: medicine.id,
    hour,
    minute,
    weekdays: [],
    startDate: medicine.start_date,
    endDate: medicine.end_date,
    title: reminderTitle(profile.duck_name, profile.language),
    message: reminderMessage({ ...words, language: profile.language }),
    fallbackMessage: reminderMessage({ ...words, language: 'en' }),
    speechLanguage: lang.speech,
    rtl: lang.rtl,
    label: medicineLabel(medicine),
    dose: `${medicine.dose_amount} ${form?.label.toLowerCase() ?? ''}`.trim(),
    color: medicine.color,
    voiceUri: ownVoice ? voiceFile(medicine.id).uri : null,
    silent: profile.voice_mode === 'silent',
    test: false,
    onceAt: null,
    scheduledFor: null,
    lateMessage: reminderMessage({ ...late, language: profile.language }),
    lateFallbackMessage: reminderMessage({ ...late, language: 'en' }),
    takenMessage: takenMessage({ ...thanks, language: profile.language }),
    takenFallbackMessage: takenMessage({ ...thanks, language: 'en' }),
    voicePitch: tuning.pitch,
    voiceRate: tuning.rate,
    ...extra,
  };
}

/**
 * How the native alarm reaches Supabase with the app closed: it sends Taken / Skip right
 * away, and reports a dose still open `alertMinutes` after its time so the family is told.
 * alertMinutes 0 means nobody is looking after this user, so no missed-dose checks.
 */
export type NativeReporting = {
  url: string;
  apiKey: string;
  deviceKey: string;
  alertMinutes: number;
};

let reporting: NativeReporting | null = null;

/** Set before reminders are synced; read each time alarms are armed. */
export function setNativeReporting(next: NativeReporting | null): void {
  reporting = next;
}

function settingsJson(profile: Profile): string {
  return JSON.stringify({
    snoozeMinutes: profile.snooze_minutes,
    labels: LABELS[profile.language] ?? LABELS.en,
    skipReasons: SKIP_REASONS,
    report: reporting,
  });
}

/** Arm one alarm per reminder time. Doses already logged today will not ring. */
export async function setNativeAlarms(
  medicines: MedicineWithSchedules[],
  profile: Profile,
  logs: DoseLog[] = [],
): Promise<number> {
  if (!native) return 0;
  await loadVoiceStyle();
  const entries: AlarmEntry[] = [];
  for (const medicine of medicines) {
    if (!medicine.active) continue;
    for (const schedule of medicine.schedules) {
      const { hour, minute } = parseTime(schedule.time_of_day);
      entries.push(
        buildEntry(medicine, profile, hour, minute, {
          id: `${medicine.id}:${schedule.id}`,
          scheduleId: schedule.id,
          weekdays: schedule.weekdays,
        }),
      );
    }
  }
  const handled = logs.map((l) => `${l.medicine_id}@${new Date(l.scheduled_for).getTime()}`);
  return native.setAlarms(JSON.stringify(entries), settingsJson(profile), handled);
}

/** Ring again later for the dose at `scheduledFor`. Dosey says the dose is still waiting. */
export async function snoozeNative(
  medicine: MedicineWithSchedules,
  profile: Profile,
  scheduleId: string | null,
  scheduledFor: Date,
): Promise<void> {
  if (!native) return;
  await loadVoiceStyle();
  const entry = buildEntry(medicine, profile, scheduledFor.getHours(), scheduledFor.getMinutes(), {
    id: `snooze:${medicine.id}:${scheduledFor.getTime()}`,
    scheduleId,
    onceAt: Date.now() + profile.snooze_minutes * 60_000,
    scheduledFor: scheduledFor.getTime(),
  }, 'late');
  await native.scheduleOnce(JSON.stringify(entry));
}

/** The Settings test: the real alarm, in `seconds`, that records nothing. */
export async function testNativeAlarm(
  medicine: MedicineWithSchedules | undefined,
  profile: Profile,
  seconds = 10,
): Promise<void> {
  if (!native) return;
  await loadVoiceStyle();
  const now = new Date();
  const base: MedicineWithSchedules =
    medicine ??
    ({
      id: 'test',
      name: profile.language === 'en' ? 'test medicine' : '💊',
      strength: null,
      dose_amount: '1',
      form: 'tablet',
      instructions: [],
      color: '#F6C445',
      start_date: '2000-01-01',
      end_date: null,
      schedules: [],
    } as unknown as MedicineWithSchedules);
  const entry = buildEntry(base, profile, now.getHours(), now.getMinutes(), {
    id: `test:${now.getTime()}`,
    scheduleId: null,
    // With no medicine saved yet, the title says plainly that this is the test.
    ...(medicine ? {} : { label: profile.language === 'en' ? 'Test reminder' : '💊' }),
    test: true,
    onceAt: now.getTime() + seconds * 1000,
    scheduledFor: now.getTime(),
  });
  await native.scheduleOnce(JSON.stringify(entry));
}

export type PendingAction = {
  id: string;
  medicineId: string;
  scheduleId: string | null;
  scheduledFor: string;
  status: 'taken' | 'skipped';
  skipReason: string | null;
  /** When it was tapped (ISO). */
  at?: string;
};

/**
 * Hand over answers given on the lock screen. `save` is called for each, and
 * only the ones it saved are removed, so nothing is lost when offline.
 */
export async function takePendingActions(save: (a: PendingAction) => Promise<void>): Promise<number> {
  if (!native) return 0;
  const actions = JSON.parse(await native.getPendingActions()) as PendingAction[];
  const done: string[] = [];
  for (const action of actions) {
    try {
      await save(action);
      done.push(action.id);
    } catch (e) {
      console.warn('Could not save an answer from the alarm', e);
    }
  }
  if (done.length) await native.clearPendingActions(done);
  return done.length;
}
