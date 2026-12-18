import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';

import {
  ACTION_SKIP,
  ACTION_SNOOZE,
  ACTION_TAKEN,
  isReminderData,
  scheduledForFromNotification,
  snoozeReminder,
} from '@/lib/reminders';
import { useData } from '@/providers/data-provider';

/**
 * Handles taps on Dosey's notifications (Taken / Snooze / Skip or the body)
 * and shows the full-screen reminder when one arrives while the app is open.
 */
export function ReminderResponder() {
  const { medicines, profile, refresh, isLoading, recordDose } = useData();
  const response = Notifications.useLastNotificationResponse();
  const handled = useRef(new Set<string>());

  useEffect(() => {
    if (!response || isLoading || !profile) return;
    const { notification, actionIdentifier } = response;
    const key = `${notification.request.identifier}:${notification.date}:${actionIdentifier}`;
    if (handled.current.has(key)) return;
    handled.current.add(key);

    const data = notification.request.content.data;
    // A family alert about someone I look after: open their page.
    if (data?.type === 'missed_dose' || data?.type === 'dose_taken') {
      if (typeof data.linkId === 'string') {
        router.push({ pathname: '/flock/[id]', params: { id: data.linkId } });
      }
      return;
    }
    if (!isReminderData(data)) return;
    const scheduledFor = scheduledForFromNotification(notification);
    const medicine = medicines.find((m) => m.id === data.medicineId);
    // Taken and Skip only need the ids, so they are kept even before medicines load.
    const answer = actionIdentifier === ACTION_TAKEN || actionIdentifier === ACTION_SKIP;
    if (!medicine && !answer) return;

    Notifications.dismissNotificationAsync(notification.request.identifier).catch(() => {});

    const run = async () => {
      switch (actionIdentifier) {
        // Answers are saved on the phone first, so they work offline and sync later.
        case ACTION_TAKEN:
          await recordDose({
            medicineId: data.medicineId,
            scheduleId: data.scheduleId,
            scheduledFor,
            status: 'taken',
          });
          break;
        case ACTION_SKIP:
          await recordDose({
            medicineId: data.medicineId,
            scheduleId: data.scheduleId,
            scheduledFor,
            status: 'skipped',
            skipReason: 'Skipped from notification',
          });
          break;
        case ACTION_SNOOZE:
          if (medicine) await snoozeReminder(medicine, profile, data, scheduledFor);
          break;
        default:
          if (!medicine) return;
          router.push({
            pathname: '/reminder',
            params: {
              medicineId: medicine.id,
              scheduleId: data.scheduleId ?? '',
              scheduledFor: scheduledFor.toISOString(),
            },
          });
      }
    };
    run().catch((e) => console.warn('Could not handle reminder action', e));
  }, [response, isLoading, profile, medicines, recordDose]);

  // App open when the reminder fires: Dosey waddles straight onto the screen.
  useEffect(() => {
    const sub = Notifications.addNotificationReceivedListener((notification) => {
      const data = notification.request.content.data;
      if (!isReminderData(data)) {
        // A family alert while the app is open: show the latest missed doses.
        if (data?.type === 'missed_dose' || data?.type === 'dose_taken') refresh();
        return;
      }
      router.push({
        pathname: '/reminder',
        params: {
          medicineId: data.medicineId,
          scheduleId: data.scheduleId ?? '',
          scheduledFor: scheduledForFromNotification(notification).toISOString(),
        },
      });
    });
    return () => sub.remove();
  }, [refresh]);

  return null;
}
