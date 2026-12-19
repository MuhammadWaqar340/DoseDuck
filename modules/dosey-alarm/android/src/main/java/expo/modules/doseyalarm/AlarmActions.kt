package expo.modules.doseyalarm

import android.content.Context
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID

/** Taken / Snooze / Skip, from the lock-screen alarm or the notification buttons. */
object AlarmActions {
  const val TAKEN = "taken"
  const val SNOOZE = "snooze"
  const val SKIP = "skip"

  fun respond(context: Context, entry: AlarmEntry, scheduledFor: Long, action: String, skipReason: String? = null) {
    when (action) {
      TAKEN, SKIP -> {
        if (!entry.test) {
          AlarmStore.addPending(
            context,
            JSONObject().apply {
              put("id", UUID.randomUUID().toString())
              put("medicineId", entry.medicineId)
              put("scheduleId", entry.scheduleId ?: JSONObject.NULL)
              put("scheduledFor", iso(scheduledFor))
              put("status", if (action == TAKEN) "taken" else "skipped")
              put("skipReason", skipReason ?: if (action == SKIP) "Skipped from alarm" else JSONObject.NULL)
              put("at", iso(System.currentTimeMillis()))
            },
          )
          AlarmStore.markHandled(context, entry.medicineId, scheduledFor)
          // Send it to Supabase now (if this user has a flock), so the family sees it
          // without waiting for the app to open. The queue above still syncs it too.
          Escalation.cancel(context, entry.medicineId, scheduledFor)
          Reporter.enqueue(
            context,
            if (action == TAKEN) "taken" else "skipped",
            entry.medicineId,
            entry.scheduleId,
            scheduledFor,
            skipReason ?: if (action == SKIP) "Skipped from alarm" else null,
          )
          Reporter.flushAsync(context)
        }
      }
      SNOOZE -> {
        val minutes = AlarmStore.snoozeMinutes(context)
        // When it rings again the dose is late, so Dosey says the "still waiting" line.
        val snooze = entry.copy(
          id = "snooze:${entry.medicineId}:$scheduledFor",
          onceAt = System.currentTimeMillis() + minutes * 60_000L,
          scheduledFor = scheduledFor,
          message = entry.lateMessage ?: entry.message,
          fallbackMessage = entry.lateFallbackMessage ?: entry.fallbackMessage,
        )
        AlarmScheduler.scheduleOnce(context, snooze)
      }
    }
    AlarmService.dismiss(context, entry.id, scheduledFor)
  }

  private fun iso(ms: Long): String {
    val f = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
    f.timeZone = TimeZone.getTimeZone("UTC")
    return f.format(Date(ms))
  }
}
