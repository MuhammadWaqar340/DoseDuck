package expo.modules.doseyalarm

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.util.Log

/** Puts entries on the system AlarmManager. One alarm per entry: its next ring. */
object AlarmScheduler {
  private const val TAG = "DoseyAlarm"
  const val ACTION_FIRE = "expo.modules.doseyalarm.FIRE"
  const val EXTRA_ENTRY_ID = "entryId"
  const val EXTRA_SCHEDULED_FOR = "scheduledFor"

  private fun alarmManager(context: Context) =
    context.getSystemService(Context.ALARM_SERVICE) as AlarmManager

  fun canScheduleExact(context: Context): Boolean =
    Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarmManager(context).canScheduleExactAlarms()

  private fun fireIntent(context: Context, entryId: String, scheduledFor: Long?): PendingIntent {
    val intent = Intent(context, AlarmReceiver::class.java).apply {
      action = ACTION_FIRE
      // A distinct data URI keeps one PendingIntent per entry, whatever its hash.
      data = Uri.parse("doseyalarm://entry/" + Uri.encode(entryId))
      putExtra(EXTRA_ENTRY_ID, entryId)
      if (scheduledFor != null) putExtra(EXTRA_SCHEDULED_FOR, scheduledFor)
    }
    return PendingIntent.getBroadcast(
      context,
      entryId.hashCode(),
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  private fun showAppIntent(context: Context): PendingIntent? {
    val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return null
    return PendingIntent.getActivity(context, 0, launch, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
  }

  /** Schedule the next ring of [entry] after [after]. Returns false if it will never ring again. */
  fun schedule(context: Context, entry: AlarmEntry, after: Long = System.currentTimeMillis()): Boolean {
    val at = entry.nextTrigger(after) ?: return false
    val scheduledFor = entry.scheduledFor ?: at
    val pi = fireIntent(context, entry.id, scheduledFor)
    val am = alarmManager(context)
    try {
      if (canScheduleExact(context)) {
        // Alarm-clock alarms ring on time even in Doze, and show the alarm icon in the status bar.
        am.setAlarmClock(AlarmManager.AlarmClockInfo(at, showAppIntent(context)), pi)
      } else {
        // Without the exact-alarm permission Android may delay this by a few minutes.
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
      }
    } catch (e: SecurityException) {
      Log.w(TAG, "Exact alarm refused, using an inexact one", e)
      am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
    }
    return true
  }

  fun cancel(context: Context, entryId: String) {
    alarmManager(context).cancel(fireIntent(context, entryId, null))
  }

  /** Replace every recurring entry with [entries]. Snoozes already waiting are kept. */
  fun replaceAll(context: Context, entries: List<AlarmEntry>): Int {
    val old = AlarmStore.entries(context)
    old.filter { !it.isOneOff }.forEach { cancel(context, it.id) }
    val keptOneOffs = old.filter { it.isOneOff && it.nextTrigger(System.currentTimeMillis()) != null }
    val all = entries.filter { !it.isOneOff } + keptOneOffs
    AlarmStore.saveEntries(context, all)
    return rescheduleAll(context)
  }

  /** Re-arm every stored entry, for example after a reboot or a time-zone change. */
  fun rescheduleAll(context: Context): Int {
    val now = System.currentTimeMillis()
    var count = 0
    val keep = mutableListOf<AlarmEntry>()
    for (entry in AlarmStore.entries(context)) {
      if (schedule(context, entry, now)) {
        count++
        keep.add(entry)
      } else if (!entry.isOneOff) {
        keep.add(entry) // a finished course stays until the app removes it
      }
    }
    AlarmStore.saveEntries(context, keep)
    return count
  }

  fun cancelAll(context: Context) {
    AlarmStore.entries(context).forEach { cancel(context, it.id) }
    AlarmStore.saveEntries(context, emptyList())
  }

  fun scheduleOnce(context: Context, entry: AlarmEntry) {
    AlarmStore.upsert(context, entry)
    schedule(context, entry)
  }
}
