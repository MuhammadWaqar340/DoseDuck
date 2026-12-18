package expo.modules.doseyalarm

import android.content.Context
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID

/**
 * Sends dose reports to Supabase while the app is closed, using the device key the app
 * registered (settings.report). Reports wait in a queue on the phone until they are sent,
 * so nothing is lost offline; the queue is retried at the next alarm, at boot and when the
 * app opens.
 *
 * Kinds: "taken" and "skipped" (answers on the lock screen) and "missed" (a dose still open
 * when the family alert is due).
 */
object Reporter {
  private const val TAG = "DoseyAlarm"
  private const val KEY_QUEUE = "pending_reports"
  private const val MAX_QUEUE = 100
  private const val MAX_AGE_MS = 3L * 24 * 3600_000

  data class Config(val url: String, val apiKey: String, val deviceKey: String, val alertMinutes: Int)

  fun config(context: Context): Config? {
    val o = AlarmStore.settings(context).optJSONObject("report") ?: return null
    val url = o.optString("url").trimEnd('/')
    val apiKey = o.optString("apiKey")
    val deviceKey = o.optString("deviceKey")
    if (!url.startsWith("https://") || apiKey.isEmpty() || deviceKey.length != 64) return null
    return Config(url, apiKey, deviceKey, o.optInt("alertMinutes", 0).coerceIn(0, 240))
  }

  /** Queue a report. Call [flush] (off the main thread) to send it. */
  fun enqueue(
    context: Context,
    kind: String,
    medicineId: String,
    scheduleId: String?,
    scheduledFor: Long,
    skipReason: String? = null,
  ) {
    if (config(context) == null) return
    AlarmStore.mutateQueue(context, KEY_QUEUE) { arr ->
      val out = JSONArray()
      val start = maxOf(0, arr.length() - (MAX_QUEUE - 1))
      for (i in start until arr.length()) out.put(arr.getJSONObject(i))
      out.put(
        JSONObject().apply {
          put("id", UUID.randomUUID().toString())
          put("kind", kind)
          put("medicineId", medicineId)
          put("scheduleId", scheduleId ?: JSONObject.NULL)
          put("scheduledFor", scheduledFor)
          put("skipReason", skipReason ?: JSONObject.NULL)
          put("queuedAt", System.currentTimeMillis())
        },
      )
      out
    }
  }

  /** Send everything queued. Blocking: call from a background thread. */
  @Synchronized
  fun flush(context: Context) {
    val cfg = config(context) ?: return
    val queue = AlarmStore.readQueue(context, KEY_QUEUE)
    if (queue.length() == 0) return
    val done = mutableSetOf<String>()
    val now = System.currentTimeMillis()
    for (i in 0 until queue.length()) {
      val item = queue.getJSONObject(i)
      val id = item.optString("id")
      if (now - item.optLong("queuedAt", now) > MAX_AGE_MS) {
        done.add(id)
        continue
      }
      when (send(cfg, item)) {
        Result.SENT, Result.REJECTED -> done.add(id)
        Result.RETRY -> break // offline or server trouble: keep the rest, in order
      }
    }
    if (done.isNotEmpty()) {
      AlarmStore.mutateQueue(context, KEY_QUEUE) { arr ->
        val keep = JSONArray()
        for (i in 0 until arr.length()) {
          val o = arr.getJSONObject(i)
          if (!done.contains(o.optString("id"))) keep.put(o)
        }
        keep
      }
    }
  }

  /** Flush on a background thread, keeping a receiver alive until it finishes. */
  fun flushAsync(context: Context, onDone: (() -> Unit)? = null) {
    val app = context.applicationContext
    Thread {
      try {
        flush(app)
      } catch (e: Exception) {
        Log.w(TAG, "Report flush failed", e)
      } finally {
        onDone?.invoke()
      }
    }.start()
  }

  fun clear(context: Context) {
    AlarmStore.mutateQueue(context, KEY_QUEUE) { JSONArray() }
  }

  private enum class Result { SENT, REJECTED, RETRY }

  private fun send(cfg: Config, item: JSONObject): Result {
    val body = JSONObject().apply {
      put("p_device_key", cfg.deviceKey)
      put("p_kind", item.optString("kind"))
      put("p_medicine_id", item.optString("medicineId"))
      put("p_schedule_id", if (item.isNull("scheduleId")) JSONObject.NULL else item.optString("scheduleId"))
      put("p_scheduled_for", iso(item.optLong("scheduledFor")))
      put("p_skip_reason", if (item.isNull("skipReason")) JSONObject.NULL else item.optString("skipReason"))
    }
    var conn: HttpURLConnection? = null
    return try {
      conn = (URL("${cfg.url}/rest/v1/rpc/device_report").openConnection() as HttpURLConnection).apply {
        requestMethod = "POST"
        connectTimeout = 8_000
        readTimeout = 8_000
        doOutput = true
        setRequestProperty("Content-Type", "application/json")
        setRequestProperty("apikey", cfg.apiKey)
      }
      conn.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
      val code = conn.responseCode
      when {
        code in 200..299 -> Result.SENT
        // A deleted medicine or a revoked key will never succeed: drop it.
        code in 400..499 && code != 408 && code != 429 -> {
          Log.w(TAG, "Report rejected ($code)")
          Result.REJECTED
        }
        else -> Result.RETRY
      }
    } catch (e: Exception) {
      Log.i(TAG, "Report not sent yet: ${e.message}")
      Result.RETRY
    } finally {
      conn?.disconnect()
    }
  }

  private fun iso(ms: Long): String {
    val f = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
    f.timeZone = TimeZone.getTimeZone("UTC")
    return f.format(Date(ms))
  }
}
