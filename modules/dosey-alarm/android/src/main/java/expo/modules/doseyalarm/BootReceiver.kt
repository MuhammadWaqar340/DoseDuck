package expo.modules.doseyalarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Alarms are wiped on reboot and need re-arming after time changes or app updates. */
class BootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      Intent.ACTION_BOOT_COMPLETED,
      Intent.ACTION_MY_PACKAGE_REPLACED,
      Intent.ACTION_TIME_CHANGED,
      Intent.ACTION_TIMEZONE_CHANGED,
      "android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED" -> {
        val pending = goAsync()
        Thread {
          try {
            AlarmScheduler.rescheduleAll(context)
            Escalation.rearmAll(context)
            Reporter.flush(context)
          } catch (e: Exception) {
            android.util.Log.w("DoseyAlarm", "Re-arming after boot failed", e)
          } finally {
            pending.finish()
          }
        }.start()
      }
    }
  }
}
