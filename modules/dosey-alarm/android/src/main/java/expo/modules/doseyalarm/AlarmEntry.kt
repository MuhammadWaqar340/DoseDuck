package expo.modules.doseyalarm

import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar

/**
 * One reminder Dosey rings for. Recurring entries repeat at hour:minute on
 * their weekdays (empty = every day) between startDate and endDate. One-off
 * entries (snoozes and tests) ring once at [onceAt].
 *
 * The JSON shape is written by src/lib/alarm.ts.
 */
data class AlarmEntry(
  val id: String,
  val medicineId: String,
  val scheduleId: String?,
  val hour: Int,
  val minute: Int,
  /** 1 = Sunday ... 7 = Saturday, same as Calendar.DAY_OF_WEEK. */
  val weekdays: List<Int>,
  /** yyyy-MM-dd, local. */
  val startDate: String?,
  val endDate: String?,
  val title: String,
  val message: String,
  /** English sentence, spoken when the phone has no voice for [speechLanguage]. */
  val fallbackMessage: String,
  val speechLanguage: String,
  val rtl: Boolean,
  val label: String,
  val dose: String,
  val color: String,
  val voiceUri: String?,
  val silent: Boolean,
  val test: Boolean,
  val onceAt: Long?,
  /** For one-off entries: the dose time it belongs to (epoch ms). */
  val scheduledFor: Long?,
  /** What Dosey says when the dose is still waiting (used for a snooze from the lock screen). */
  val lateMessage: String? = null,
  val lateFallbackMessage: String? = null,
  /** Dosey's thank-you after Taken on the lock screen. */
  val takenMessage: String? = null,
  val takenFallbackMessage: String? = null,
  /** Text-to-speech tuning from Settings (duck voice by default). Recordings are never tuned. */
  val voicePitch: Float = DUCK_PITCH,
  val voiceRate: Float = DUCK_RATE,
) {
  val isOneOff: Boolean get() = onceAt != null

  fun toJson(): JSONObject = JSONObject().apply {
    put("id", id)
    put("medicineId", medicineId)
    put("scheduleId", scheduleId ?: JSONObject.NULL)
    put("hour", hour)
    put("minute", minute)
    put("weekdays", JSONArray(weekdays))
    put("startDate", startDate ?: JSONObject.NULL)
    put("endDate", endDate ?: JSONObject.NULL)
    put("title", title)
    put("message", message)
    put("fallbackMessage", fallbackMessage)
    put("speechLanguage", speechLanguage)
    put("rtl", rtl)
    put("label", label)
    put("dose", dose)
    put("color", color)
    put("voiceUri", voiceUri ?: JSONObject.NULL)
    put("silent", silent)
    put("test", test)
    put("onceAt", onceAt ?: JSONObject.NULL)
    put("scheduledFor", scheduledFor ?: JSONObject.NULL)
    put("lateMessage", lateMessage ?: JSONObject.NULL)
    put("lateFallbackMessage", lateFallbackMessage ?: JSONObject.NULL)
    put("takenMessage", takenMessage ?: JSONObject.NULL)
    put("takenFallbackMessage", takenFallbackMessage ?: JSONObject.NULL)
    put("voicePitch", voicePitch.toDouble())
    put("voiceRate", voiceRate.toDouble())
  }

  /** The next time this entry should ring, strictly after [after], or null if it never will. */
  fun nextTrigger(after: Long): Long? {
    if (onceAt != null) return if (onceAt > after - 60_000) onceAt else null
    val cal = Calendar.getInstance()
    cal.timeInMillis = after
    cal.set(Calendar.SECOND, 0)
    cal.set(Calendar.MILLISECOND, 0)
    cal.set(Calendar.HOUR_OF_DAY, hour)
    cal.set(Calendar.MINUTE, minute)
    // Look a little over a year ahead; enough for any weekday pattern or future start date.
    repeat(400) {
      val day = dayString(cal)
      val inRange = (startDate == null || day >= startDate) && (endDate == null || day <= endDate)
      if (endDate != null && day > endDate) return null
      val weekdayOk = weekdays.isEmpty() || weekdays.contains(cal.get(Calendar.DAY_OF_WEEK))
      if (cal.timeInMillis > after && inRange && weekdayOk) return cal.timeInMillis
      cal.add(Calendar.DAY_OF_MONTH, 1)
      cal.set(Calendar.HOUR_OF_DAY, hour)
      cal.set(Calendar.MINUTE, minute)
    }
    return null
  }

  companion object {
    /** Dosey's duck voice; keep in step with VOICE_TUNING in src/lib/voice-style.ts. */
    const val DUCK_PITCH = 1.6f
    const val DUCK_RATE = 1.05f

    fun fromJson(o: JSONObject): AlarmEntry {
      val days = o.optJSONArray("weekdays") ?: JSONArray()
      return AlarmEntry(
        id = o.getString("id"),
        medicineId = o.getString("medicineId"),
        scheduleId = o.optStringOrNull("scheduleId"),
        hour = o.optInt("hour"),
        minute = o.optInt("minute"),
        weekdays = (0 until days.length()).map { days.getInt(it) },
        startDate = o.optStringOrNull("startDate"),
        endDate = o.optStringOrNull("endDate"),
        title = o.optString("title", "Dosey"),
        message = o.optString("message"),
        fallbackMessage = o.optString("fallbackMessage", o.optString("message")),
        speechLanguage = o.optString("speechLanguage", "en-US"),
        rtl = o.optBoolean("rtl", false),
        label = o.optString("label"),
        dose = o.optString("dose"),
        color = o.optString("color", "#F6C445"),
        voiceUri = o.optStringOrNull("voiceUri"),
        silent = o.optBoolean("silent", false),
        test = o.optBoolean("test", false),
        onceAt = if (o.isNull("onceAt")) null else o.optLong("onceAt"),
        scheduledFor = if (o.isNull("scheduledFor")) null else o.optLong("scheduledFor"),
        lateMessage = o.optStringOrNull("lateMessage"),
        lateFallbackMessage = o.optStringOrNull("lateFallbackMessage"),
        takenMessage = o.optStringOrNull("takenMessage"),
        takenFallbackMessage = o.optStringOrNull("takenFallbackMessage"),
        voicePitch = o.optDouble("voicePitch", DUCK_PITCH.toDouble()).toFloat().coerceIn(0.5f, 2f),
        voiceRate = o.optDouble("voiceRate", DUCK_RATE.toDouble()).toFloat().coerceIn(0.5f, 2f),
      )
    }

    fun fromJsonString(s: String): AlarmEntry = fromJson(JSONObject(s))

    fun dayString(cal: Calendar): String =
      String.format(
        java.util.Locale.US,
        "%04d-%02d-%02d",
        cal.get(Calendar.YEAR),
        cal.get(Calendar.MONTH) + 1,
        cal.get(Calendar.DAY_OF_MONTH),
      )
  }
}

internal fun JSONObject.optStringOrNull(key: String): String? =
  if (!has(key) || isNull(key)) null else optString(key).takeIf { it.isNotEmpty() }
