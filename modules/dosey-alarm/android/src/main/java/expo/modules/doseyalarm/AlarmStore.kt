package expo.modules.doseyalarm

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject

/**
 * Everything the alarms need while the app is closed lives here, so the
 * receivers can reschedule after a reboot and answers given on the lock
 * screen wait until the app can send them to Supabase.
 */
object AlarmStore {
  private const val PREFS = "dosey_alarm"
  private const val KEY_ENTRIES = "entries"
  private const val KEY_SETTINGS = "settings"
  private const val KEY_PENDING = "pending_actions"
  private const val KEY_HANDLED = "handled"

  private fun prefs(context: Context): SharedPreferences =
    context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  // Entries -------------------------------------------------------------------

  @Synchronized
  fun entries(context: Context): MutableList<AlarmEntry> {
    val raw = prefs(context).getString(KEY_ENTRIES, null) ?: return mutableListOf()
    return try {
      val arr = JSONArray(raw)
      (0 until arr.length()).mapNotNull {
        try { AlarmEntry.fromJson(arr.getJSONObject(it)) } catch (e: Exception) { null }
      }.toMutableList()
    } catch (e: Exception) {
      mutableListOf()
    }
  }

  @Synchronized
  fun saveEntries(context: Context, entries: List<AlarmEntry>) {
    val arr = JSONArray()
    entries.forEach { arr.put(it.toJson()) }
    prefs(context).edit().putString(KEY_ENTRIES, arr.toString()).apply()
  }

  @Synchronized
  fun upsert(context: Context, entry: AlarmEntry) {
    val list = entries(context).filter { it.id != entry.id }.toMutableList()
    list.add(entry)
    saveEntries(context, list)
  }

  @Synchronized
  fun remove(context: Context, id: String) {
    saveEntries(context, entries(context).filter { it.id != id })
  }

  @Synchronized
  fun find(context: Context, id: String): AlarmEntry? = entries(context).firstOrNull { it.id == id }

  // Settings ------------------------------------------------------------------

  fun saveSettings(context: Context, json: String) {
    prefs(context).edit().putString(KEY_SETTINGS, json).apply()
  }

  fun settings(context: Context): JSONObject =
    try { JSONObject(prefs(context).getString(KEY_SETTINGS, null) ?: "{}") } catch (e: Exception) { JSONObject() }

  fun snoozeMinutes(context: Context): Int = settings(context).optInt("snoozeMinutes", 10).coerceIn(1, 120)

  fun text(context: Context, key: String, fallback: String): String =
    settings(context).optJSONObject("labels")?.optString(key)?.takeIf { it.isNotEmpty() } ?: fallback

  // Doses already logged in the app: no need to ring for them -----------------

  fun saveHandled(context: Context, keys: List<String>) {
    prefs(context).edit().putStringSet(KEY_HANDLED, keys.toSet()).apply()
  }

  fun isHandled(context: Context, medicineId: String, scheduledFor: Long): Boolean =
    prefs(context).getStringSet(KEY_HANDLED, emptySet())?.contains("$medicineId@$scheduledFor") == true

  fun markHandled(context: Context, medicineId: String, scheduledFor: Long) {
    val p = prefs(context)
    val set = (p.getStringSet(KEY_HANDLED, emptySet()) ?: emptySet()).toMutableSet()
    set.add("$medicineId@$scheduledFor")
    p.edit().putStringSet(KEY_HANDLED, set).apply()
  }

  // Answers from the lock screen, waiting for the app -------------------------

  @Synchronized
  fun addPending(context: Context, action: JSONObject) {
    val arr = pendingArray(context)
    arr.put(action)
    prefs(context).edit().putString(KEY_PENDING, arr.toString()).apply()
  }

  @Synchronized
  fun pending(context: Context): String = pendingArray(context).toString()

  @Synchronized
  fun clearPending(context: Context, ids: List<String>) {
    val arr = pendingArray(context)
    val keep = JSONArray()
    for (i in 0 until arr.length()) {
      val o = arr.getJSONObject(i)
      if (!ids.contains(o.optString("id"))) keep.put(o)
    }
    prefs(context).edit().putString(KEY_PENDING, keep.toString()).apply()
  }

  // Generic JSON-array queues (reports to Supabase, missed-dose checks) --------

  @Synchronized
  fun readQueue(context: Context, key: String): JSONArray =
    try { JSONArray(prefs(context).getString(key, null) ?: "[]") } catch (e: Exception) { JSONArray() }

  /** Read, change and save a queue in one step. commit() so a receiver's process can die right after. */
  @Synchronized
  fun mutateQueue(context: Context, key: String, change: (JSONArray) -> JSONArray) {
    val next = change(readQueue(context, key))
    prefs(context).edit().putString(key, next.toString()).commit()
  }

  /** At sign-out: forget the reporting settings so nothing is sent for the old account. */
  fun clearSettings(context: Context) {
    prefs(context).edit().remove(KEY_SETTINGS).commit()
  }

  private fun pendingArray(context: Context): JSONArray =
    try { JSONArray(prefs(context).getString(KEY_PENDING, null) ?: "[]") } catch (e: Exception) { JSONArray() }
}
