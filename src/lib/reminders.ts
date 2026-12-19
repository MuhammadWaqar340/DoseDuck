/* eslint-disable import/namespace -- the Android enums are re-exported with `export *`, which this rule cannot follow */
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { DoseyAlarm, hasDoseyAlarm, setNativeAlarms, snoozeNative } from '@/lib/alarm';
import type { DoseLog, MedicineWithSchedules, Profile } from '@/lib/database.types';
import { reminderMessage, reminderTitle } from '@/lib/dosey';
import { hasFullAccess } from '@/lib/plan';
import { formatTime, isMedicineActiveOn, parseTime, scheduleRunsOn } from '@/lib/schedule';

export const CHANNEL_ID = 'dose-reminders';
/** Pushes to caregivers about a family member's missed dose (named in the push payload). */
export const FAMILY_CHANNEL_ID = 'family-alerts';
export const CATEGORY_ID = 'dose';

export const ACTION_TAKEN = 'taken';
export const ACTION_SNOOZE = 'snooze';
export const ACTION_SKIP = 'skip';

/** Medicines with a start or end date get one-off alarms this many days ahead. */
const DATED_LOOKAHEAD_DAYS = 14;

export type ReminderData = {
  medicineId: string;
  scheduleId: string | null;
  hour: number;
  minute: number;
  /** Set on snoozed reminders, which fire after the original time. */
  scheduledFor?: string;
  /** The Settings test: opens the reminder, but records nothing. */
  test?: boolean;
};

let configured = false;

export async function configureNotifications(): Promise<void> {
  if (configured) return;
  configured = true;

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Dose reminders',
      description: 'Dosey reminds you when a medicine is due',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 400, 200, 400],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      sound: 'default',
    });
    await Notifications.setNotificationChannelAsync(FAMILY_CHANNEL_ID, {
      name: 'Family alerts',
      description: 'When someone you look after misses a dose',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 600, 250, 600],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
      sound: 'default',
    });
  }

  await Notifications.setNotificationCategoryAsync(CATEGORY_ID, [
    { identifier: ACTION_TAKEN, buttonTitle: 'Taken', options: { opensAppToForeground: true } },
    { identifier: ACTION_SNOOZE, buttonTitle: 'Snooze', options: { opensAppToForeground: true } },
    {
      identifier: ACTION_SKIP,
      buttonTitle: 'Skip',
      options: { opensAppToForeground: true, isDestructive: true },
    },
  ]);
}

export async function getNotificationPermission(): Promise<boolean> {
  const { granted } = await Notifications.getPermissionsAsync();
  return granted;
}

export async function requestNotificationPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const { granted } = await Notifications.requestPermissionsAsync();
  return granted;
}

function buildContent(
  medicine: MedicineWithSchedules,
  profile: Profile,
  data: ReminderData,
): Notifications.NotificationContentInput {
  return {
    title: reminderTitle(profile.duck_name, profile.language),
    body: reminderMessage({
      medicine,
      time: formatTime(data.hour, data.minute),
      tone: profile.tone,
      language: profile.language,
      duckName: profile.duck_name,
      userName: profile.display_name,
      // Only snoozes carry the dose time: the dose is still waiting.
      stage: data.scheduledFor ? 'late' : 'due',
    }),
    data,
    categoryIdentifier: CATEGORY_ID,
    sound: profile.voice_mode === 'silent' ? false : 'default',
    priority: Notifications.AndroidNotificationPriority.MAX,
  };
}

/**
 * Rebuild every reminder on the phone from the current medicines.
 * Runs after any medicine change and each time the app opens, so reminders
 * always match the data and keep working offline.
 *
 * On Android builds with the Dosey alarm module, the full-screen alarm rings
 * instead of an expo-notifications reminder (never both). After the free trial,
 * without the one-time unlock, ordinary notifications are used instead.
 */
export async function syncReminders(
  medicines: MedicineWithSchedules[],
  profile: Profile,
  todayLogs: DoseLog[] = [],
): Promise<number> {
  await configureNotifications();
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (hasDoseyAlarm) {
    if (hasFullAccess(profile)) return setNativeAlarms(medicines, profile, todayLogs);
    await DoseyAlarm?.cancelAll(); // after the trial: ordinary notifications instead
  }
  if (!(await getNotificationPermission())) return 0;

  const today = new Date();
  let count = 0;

  for (const medicine of medicines) {
    if (!medicine.active) continue;
    const dated = Boolean(medicine.end_date) || !isMedicineActiveOn(medicine, today);

    for (const schedule of medicine.schedules) {
      const { hour, minute } = parseTime(schedule.time_of_day);
      const data: ReminderData = { medicineId: medicine.id, scheduleId: schedule.id, hour, minute };
      const content = buildContent(medicine, profile, data);

      if (dated) {
        // Courses with dates: one alarm per day so nothing fires after the end date.
        for (let i = 0; i < DATED_LOOKAHEAD_DAYS; i++) {
          const day = new Date(today);
          day.setDate(today.getDate() + i);
          day.setHours(hour, minute, 0, 0);
          if (day <= today) continue;
          if (!isMedicineActiveOn(medicine, day) || !scheduleRunsOn(schedule, day)) continue;
          await Notifications.scheduleNotificationAsync({
            content,
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.DATE,
              date: day,
              channelId: CHANNEL_ID,
              delivery: 'alarmClock',
            },
          });
          count++;
        }
      } else if (schedule.weekdays.length === 0) {
        await Notifications.scheduleNotificationAsync({
          content,
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DAILY,
            hour,
            minute,
            channelId: CHANNEL_ID,
            delivery: 'alarmClock',
          },
        });
        count++;
      } else {
        for (const weekday of schedule.weekdays) {
          await Notifications.scheduleNotificationAsync({
            content,
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
              weekday,
              hour,
              minute,
              channelId: CHANNEL_ID,
              delivery: 'alarmClock',
            },
          });
          count++;
        }
      }
    }
  }
  return count;
}

export async function snoozeReminder(
  medicine: MedicineWithSchedules,
  profile: Profile,
  data: ReminderData,
  scheduledFor: Date,
): Promise<void> {
  if (hasDoseyAlarm && hasFullAccess(profile)) return snoozeNative(medicine, profile, data.scheduleId, scheduledFor);
  await configureNotifications();
  await Notifications.scheduleNotificationAsync({
    content: buildContent(medicine, profile, { ...data, scheduledFor: scheduledFor.toISOString() }),
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: Date.now() + profile.snooze_minutes * 60_000,
      channelId: CHANNEL_ID,
      delivery: 'alarmClock',
    },
  });
}

/** How many reminders are waiting on this phone. */
export async function scheduledReminderCount(): Promise<number> {
  if (DoseyAlarm) return DoseyAlarm.getScheduledCount();
  return (await Notifications.getAllScheduledNotificationsAsync()).length;
}

/** The dose time a delivered reminder belongs to. */
export function scheduledForFromNotification(notification: Notifications.Notification): Date {
  const data = notification.request.content.data as unknown as ReminderData;
  if (data.scheduledFor) return new Date(data.scheduledFor);
  const at = new Date(notification.date);
  at.setHours(data.hour, data.minute, 0, 0);
  // A reminder delivered just after midnight can belong to the evening before.
  if (at.getTime() - notification.date > 12 * 3600_000) at.setDate(at.getDate() - 1);
  return at;
}

export function isReminderData(value: unknown): value is ReminderData {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as ReminderData).medicineId === 'string'
  );
}
