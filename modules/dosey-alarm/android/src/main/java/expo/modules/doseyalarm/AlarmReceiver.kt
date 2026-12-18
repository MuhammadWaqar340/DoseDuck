package expo.modules.doseyalarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

/** The system wakes this at dose time. It arms the next ring and starts Dosey. */
class AlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != AlarmScheduler.ACTION_FIRE) return
    val id = intent.getStringExtra(AlarmScheduler.EXTRA_ENTRY_ID) ?: return
    val entry = AlarmStore.find(context, id) ?: return
    val now = System.currentTimeMillis()
    val scheduledFor = intent.getLongExtra(AlarmScheduler.EXTRA_SCHEDULED_FOR, entry.scheduledFor ?: now)

    if (entry.isOneOff) {
      AlarmStore.remove(context, entry.id)
    } else {
      // Arm tomorrow's (or the next weekday's) ring before anything else can fail.
      AlarmScheduler.schedule(context, entry, now + 60_000)
    }

    if (!entry.test && AlarmStore.isHandled(context, entry.medicineId, scheduledFor)) {
      Log.i("DoseyAlarm", "Dose already logged, not ringing")
      return
    }
    AlarmService.start(context, entry, scheduledFor)
    // If nobody answers, tell the family later (only for users who invited someone).
    Escalation.arm(context, entry, scheduledFor)
    // A good moment to retry reports that could not be sent earlier.
    Reporter.flushAsync(context)
  }
}
