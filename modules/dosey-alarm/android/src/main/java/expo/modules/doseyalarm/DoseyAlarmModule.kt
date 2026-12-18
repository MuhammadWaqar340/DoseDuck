package expo.modules.doseyalarm

import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONArray

class DoseyAlarmModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("DoseyAlarm")

    /** Replace all recurring alarms. Returns how many are armed. */
    AsyncFunction("setAlarms") { entriesJson: String, settingsJson: String, handledKeys: List<String> ->
      AlarmStore.saveSettings(context, settingsJson)
      AlarmStore.saveHandled(context, handledKeys)
      val arr = JSONArray(entriesJson)
      val entries = (0 until arr.length()).map { AlarmEntry.fromJson(arr.getJSONObject(it)) }
      AlarmScheduler.replaceAll(context, entries)
    }

    /** Ring once at entry.onceAt (snoozes and the Settings test). */
    AsyncFunction("scheduleOnce") { entryJson: String ->
      AlarmScheduler.scheduleOnce(context, AlarmEntry.fromJsonString(entryJson))
    }

    AsyncFunction("cancelAll") {
      AlarmScheduler.cancelAll(context)
      // Sign-out: stop family checks and forget the device key and anything unsent.
      Escalation.cancelAll(context)
      Reporter.clear(context)
      AlarmStore.clearSettings(context)
    }

    /** Send Taken / Skip / missed reports waiting on the phone, in the background. */
    AsyncFunction("flushReports") {
      Reporter.flushAsync(context)
    }

    AsyncFunction("getScheduledCount") {
      AlarmStore.entries(context).count { it.nextTrigger(System.currentTimeMillis()) != null }
    }

    /** Answers given on the lock screen while the app was closed, as a JSON array. */
    AsyncFunction("getPendingActions") {
      AlarmStore.pending(context)
    }

    AsyncFunction("clearPendingActions") { ids: List<String> ->
      AlarmStore.clearPending(context, ids)
    }

    /** Stop a ringing alarm for a dose that was answered inside the app. */
    AsyncFunction("dismiss") { entryId: String, scheduledFor: Double ->
      AlarmService.dismiss(context, entryId, scheduledFor.toLong())
    }

    AsyncFunction("getPermissions") {
      val ctx = context
      val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      val pm = ctx.getSystemService(Context.POWER_SERVICE) as PowerManager
      mapOf(
        "notifications" to nm.areNotificationsEnabled(),
        "exactAlarms" to AlarmScheduler.canScheduleExact(ctx),
        "fullScreen" to (Build.VERSION.SDK_INT < 34 || nm.canUseFullScreenIntent()),
        "batteryUnrestricted" to pm.isIgnoringBatteryOptimizations(ctx.packageName),
      )
    }

    AsyncFunction("openExactAlarmSettings") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        open(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, packageUri()))
      } else {
        openAppDetails()
      }
    }

    AsyncFunction("openFullScreenSettings") {
      if (Build.VERSION.SDK_INT >= 34) {
        open(Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, packageUri()))
      } else {
        openAppDetails()
      }
    }

    AsyncFunction("openBatterySettings") {
      open(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
    }

    AsyncFunction("openNotificationSettings") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        open(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName))
      } else {
        openAppDetails()
      }
    }
  }

  private fun packageUri(): Uri = Uri.parse("package:" + context.packageName)

  private fun openAppDetails() {
    open(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, packageUri()))
  }

  private fun open(intent: Intent) {
    val activity = appContext.currentActivity
    try {
      if (activity != null) {
        activity.startActivity(intent)
      } else {
        context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
    } catch (e: Exception) {
      // Some phones lack a page; fall back to the app's own settings page.
      val fallback = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, packageUri()).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(fallback)
    }
  }
}
