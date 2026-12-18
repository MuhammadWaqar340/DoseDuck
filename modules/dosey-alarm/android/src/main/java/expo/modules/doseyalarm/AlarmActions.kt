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
        }
      }
      SNOOZE -> {
        val minutes = AlarmStore.snoozeMinutes(context)
        val snooze = entry.copy(
          id = "snooze:${entry.medicineId}:$scheduledFor",
          onceAt = System.currentTimeMillis() + minutes * 60_000L,
          scheduledFor = scheduledFor,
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
