package expo.modules.doseyalarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** The Taken / Snooze / Skip buttons on Dosey's notification. */
class ActionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val action = intent.getStringExtra(EXTRA_ACTION) ?: return
    val json = intent.getStringExtra(AlarmService.EXTRA_ENTRY) ?: return
    val entry = try { AlarmEntry.fromJsonString(json) } catch (e: Exception) { return }
    val scheduledFor = intent.getLongExtra(AlarmScheduler.EXTRA_SCHEDULED_FOR, System.currentTimeMillis())
    AlarmActions.respond(context, entry, scheduledFor, action)
  }

  companion object {
    const val EXTRA_ACTION = "action"
  }
}
