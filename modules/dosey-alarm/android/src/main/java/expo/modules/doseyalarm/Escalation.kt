package expo.modules.doseyalarm

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject

/**
 * The last step of Dosey's escalation: when a dose rings, a check is armed for
 * `alertMinutes` later (settings.report.alertMinutes, 0 = nobody looking after this user).
 * If the dose is still not taken or skipped by then, a "missed" report goes to Supabase,
 * which pushes an alert to the family. Checks are stored so a reboot does not lose them.
 */
object Escalation {
  private const val TAG = "DoseyAlarm"
  private const val KEY_CHECKS = "missed_checks"
  const val ACTION_CHECK = "expo.modules.doseyalarm.CHECK"
  private const val EXTRA_MEDICINE = "medicineId"
  private const val EXTRA_SCHEDULE = "scheduleId"
  private const val EXTRA_SCHEDULED_FOR = "scheduledFor"

  private fun alarmManager(context: Context) =
    context.getSystemService(Context.ALARM_SERVICE) as AlarmManager

  private fun intent(context: Context, medicineId: String, scheduleId: String?, scheduledFor: Long): PendingIntent {
    val i = Intent(context, EscalationReceiver::class.java).apply {
      action = ACTION_CHECK
      data = Uri.parse("doseyalarm://check/" + Uri.encode(medicineId) + "/" + scheduledFor)
      putExtra(EXTRA_MEDICINE, medicineId)
      putExtra(EXTRA_SCHEDULE, scheduleId)
      putExtra(EXTRA_SCHEDULED_FOR, scheduledFor)
    }
    return PendingIntent.getBroadcast(
      context,
      ("check:$medicineId:$scheduledFor").hashCode(),
      i,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  /** Arm the family check for a dose that just rang. Safe to call again for the same dose. */
  fun arm(context: Context, entry: AlarmEntry, scheduledFor: Long) {
    if (entry.test) return
    val cfg = Reporter.config(context) ?: return
    if (cfg.alertMinutes <= 0) return
    val at = maxOf(scheduledFor + cfg.alertMinutes * 60_000L, System.currentTimeMillis() + 60_000L)
    AlarmStore.mutateQueue(context, KEY_CHECKS) { arr ->
      val out = JSONArray()
      for (i in 0 until arr.length()) {
        val o = arr.getJSONObject(i)
        if (!(o.optString("medicineId") == entry.medicineId && o.optLong("scheduledFor") == scheduledFor)) out.put(o)
      }
      out.put(
        JSONObject().apply {
          put("medicineId", entry.medicineId)
          put("scheduleId", entry.scheduleId ?: JSONObject.NULL)
          put("scheduledFor", scheduledFor)
          put("at", at)
        },
      )
      out
    }
    set(context, entry.medicineId, entry.scheduleId, scheduledFor, at)
  }

  private fun set(context: Context, medicineId: String, scheduleId: String?, scheduledFor: Long, at: Long) {
    val pi = intent(context, medicineId, scheduleId, scheduledFor)
    val am = alarmManager(context)
    try {
      if (AlarmScheduler.canScheduleExact(context)) {
        am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
      } else {
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
      }
    } catch (e: SecurityException) {
      Log.w(TAG, "Exact check refused, using an inexact one", e)
      am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
    }
  }

  /** The dose was answered: no family check needed. */
  fun cancel(context: Context, medicineId: String, scheduledFor: Long) {
    alarmManager(context).cancel(intent(context, medicineId, null, scheduledFor))
    forget(context, medicineId, scheduledFor)
  }

  private fun forget(context: Context, medicineId: String, scheduledFor: Long) {
    AlarmStore.mutateQueue(context, KEY_CHECKS) { arr ->
      val out = JSONArray()
      for (i in 0 until arr.length()) {
        val o = arr.getJSONObject(i)
        if (!(o.optString("medicineId") == medicineId && o.optLong("scheduledFor") == scheduledFor)) out.put(o)
      }
      out
    }
  }

  /** Runs when a check is due. Returns true if a report was queued. */
  fun onDue(context: Context, medicineId: String, scheduleId: String?, scheduledFor: Long): Boolean {
    forget(context, medicineId, scheduledFor)
    if (AlarmStore.isHandled(context, medicineId, scheduledFor)) return false
    Reporter.enqueue(context, "missed", medicineId, scheduleId, scheduledFor)
    return true
  }

  /** After a reboot: re-arm future checks and run the ones that came due while the phone was off. */
  fun rearmAll(context: Context) {
    val now = System.currentTimeMillis()
    val checks = AlarmStore.readQueue(context, KEY_CHECKS)
    for (i in 0 until checks.length()) {
      val o = checks.getJSONObject(i)
      val medicineId = o.optString("medicineId")
      val scheduleId = if (o.isNull("scheduleId")) null else o.optString("scheduleId")
      val scheduledFor = o.optLong("scheduledFor")
      val at = o.optLong("at")
      if (now - scheduledFor > 36L * 3600_000) {
        forget(context, medicineId, scheduledFor)
      } else if (at <= now) {
        onDue(context, medicineId, scheduleId, scheduledFor)
      } else {
        set(context, medicineId, scheduleId, scheduledFor, at)
      }
    }
  }

  fun cancelAll(context: Context) {
    val checks = AlarmStore.readQueue(context, KEY_CHECKS)
    for (i in 0 until checks.length()) {
      val o = checks.getJSONObject(i)
      alarmManager(context).cancel(intent(context, o.optString("medicineId"), null, o.optLong("scheduledFor")))
    }
    AlarmStore.mutateQueue(context, KEY_CHECKS) { JSONArray() }
  }

  internal fun fromIntent(intent: Intent): Triple<String, String?, Long>? {
    val medicineId = intent.getStringExtra(EXTRA_MEDICINE) ?: return null
    val scheduledFor = intent.getLongExtra(EXTRA_SCHEDULED_FOR, -1L).takeIf { it > 0 } ?: return null
    return Triple(medicineId, intent.getStringExtra(EXTRA_SCHEDULE), scheduledFor)
  }
}

/** Wakes when a family check is due. */
class EscalationReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Escalation.ACTION_CHECK) return
    val (medicineId, scheduleId, scheduledFor) = Escalation.fromIntent(intent) ?: return
    val pending = goAsync()
    Thread {
      try {
        if (Escalation.onDue(context, medicineId, scheduleId, scheduledFor)) Reporter.flush(context)
      } catch (e: Exception) {
        Log.w("DoseyAlarm", "Family check failed", e)
      } finally {
        pending.finish()
      }
    }.start()
  }
}
