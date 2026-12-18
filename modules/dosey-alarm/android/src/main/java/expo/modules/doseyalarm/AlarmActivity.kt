package expo.modules.doseyalarm

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

/**
 * Dosey over the lock screen: the duck, the medicine, and Taken / Snooze / Skip.
 * Pure Android views so it opens instantly without starting React Native.
 * Answers are queued and sent to Supabase the next time the app opens.
 */
class AlarmActivity : Activity() {
  private var alarm: ActiveAlarm? = null
  private lateinit var duck: DuckView
  private lateinit var title: TextView
  private lateinit var message: TextView
  private lateinit var dose: TextView
  private lateinit var more: TextView
  private lateinit var actions: LinearLayout

  private val onQueueChange: () -> Unit = { runOnUiThread { syncWithService() } }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    showOverLockScreen()
    buildLayout()
    alarm = alarmFrom(intent)
    render()
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    alarmFrom(intent)?.let { alarm = it }
    render()
  }

  override fun onResume() {
    super.onResume()
    AlarmService.listener = onQueueChange
    syncWithService(closeIfIdle = false)
  }

  override fun onPause() {
    if (AlarmService.listener === onQueueChange) AlarmService.listener = null
    super.onPause()
  }

  private fun alarmFrom(intent: Intent?): ActiveAlarm? {
    val json = intent?.getStringExtra(AlarmService.EXTRA_ENTRY) ?: return null
    val entry = try { AlarmEntry.fromJsonString(json) } catch (e: Exception) { return null }
    return ActiveAlarm(entry, intent.getLongExtra(AlarmScheduler.EXTRA_SCHEDULED_FOR, System.currentTimeMillis()))
  }

  /** Follow the service: show the dose ringing now, or close when nothing is left. */
  private fun syncWithService(closeIfIdle: Boolean = true) {
    val service = AlarmService.instance
    val now = service?.current
    if (now != null) {
      alarm = now
      render()
    } else if (closeIfIdle) {
      finish()
    }
  }

  private fun showOverLockScreen() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      setShowWhenLocked(true)
      setTurnScreenOn(true)
    } else {
      @Suppress("DEPRECATION")
      window.addFlags(
        WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
          WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON or
          WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD,
      )
    }
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    window.statusBarColor = POND
    window.navigationBarColor = POND
  }

  private fun dp(v: Int): Int =
    TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

  private fun text(size: Float, bold: Boolean = false): TextView = TextView(this).apply {
    setTextColor(Color.WHITE)
    setTextSize(TypedValue.COMPLEX_UNIT_SP, size)
    gravity = Gravity.CENTER
    if (bold) setTypeface(typeface, Typeface.BOLD)
    setPadding(0, dp(6), 0, dp(6))
  }

  private fun button(label: String, primary: Boolean, onClick: () -> Unit): Button = Button(this).apply {
    text = label
    isAllCaps = false
    setTextSize(TypedValue.COMPLEX_UNIT_SP, if (primary) 22f else 17f)
    setTypeface(typeface, Typeface.BOLD)
    setTextColor(if (primary) Color.parseColor("#3B2A00") else Color.WHITE)
    background = GradientDrawable().apply {
      cornerRadius = dp(22).toFloat()
      setColor(if (primary) Color.parseColor("#F2A516") else Color.argb(60, 255, 255, 255))
    }
    stateListAnimator = null
    minHeight = dp(if (primary) 68 else 54)
    setOnClickListener { onClick() }
  }

  private fun buildLayout() {
    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setBackgroundColor(POND)
      setPadding(dp(24), dp(32), dp(24), dp(24))
      gravity = Gravity.CENTER_HORIZONTAL
    }
    val top = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
    }
    duck = DuckView(this)
    top.addView(duck, LinearLayout.LayoutParams(dp(220), dp(210)).apply { gravity = Gravity.CENTER_HORIZONTAL })
    title = text(28f, bold = true)
    message = text(20f)
    dose = text(17f)
    more = text(15f)
    top.addView(title)
    top.addView(message)
    top.addView(dose)
    top.addView(more)
    val scroll = ScrollView(this).apply {
      isFillViewport = true
      addView(top, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
    }
    root.addView(scroll, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f))
    actions = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
    root.addView(actions, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
    setContentView(root)
  }

  private fun render() {
    val a = alarm ?: return
    val e = a.entry
    window.decorView.layoutDirection = if (e.rtl) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
    duck.bodyColor = try { Color.parseColor(e.color) } catch (ex: Exception) { Color.parseColor("#F6C445") }
    title.text = e.label
    message.text = e.message
    dose.text = e.dose
    dose.visibility = if (e.dose.isEmpty()) View.GONE else View.VISIBLE
    val waiting = AlarmService.instance?.waitingCount ?: 0
    more.text = if (waiting > 0) label("more", "+%d more waiting").format(waiting) else ""
    more.visibility = if (waiting > 0) View.VISIBLE else View.GONE
    showMainActions()
  }

  private fun label(key: String, fallback: String) = AlarmStore.text(this, key, fallback)

  private fun spaced(v: View, top: Int = 8): View {
    v.layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
      topMargin = dp(top)
    }
    return v
  }

  private fun showMainActions() {
    actions.removeAllViews()
    actions.addView(spaced(button("✅  " + label("taken", "Taken"), primary = true) { answer(AlarmActions.TAKEN) }, 0))
    val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
    val snoozeLabel = label("snooze", "Snooze") + " " + AlarmStore.snoozeMinutes(this) + " min"
    row.addView(button("⏰  $snoozeLabel", primary = false) { answer(AlarmActions.SNOOZE) },
      LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply { marginEnd = dp(8) })
    row.addView(button(label("skip", "Skip"), primary = false) { showSkipReasons() },
      LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
    actions.addView(spaced(row))
    val repeat = button("🔊  " + label("repeat", "Repeat"), primary = false) { AlarmService.instance?.speak() }
    repeat.background = null
    actions.addView(spaced(repeat, 4))
  }

  private fun showSkipReasons() {
    actions.removeAllViews()
    actions.addView(text(17f).apply { text = label("skipWhy", "Why are you skipping?") })
    val reasons = AlarmStore.settings(this).optJSONArray("skipReasons")
    val list = if (reasons != null && reasons.length() > 0) {
      (0 until reasons.length()).map { reasons.getString(it) }
    } else {
      listOf("Felt sick", "Ran out", "Doctor said stop", "Other")
    }
    list.forEach { reason ->
      actions.addView(spaced(button(reason, primary = false) { answer(AlarmActions.SKIP, reason) }, 6))
    }
    val back = button(label("back", "Back"), primary = false) { showMainActions() }
    back.background = null
    actions.addView(spaced(back, 4))
  }

  private fun answer(action: String, reason: String? = null) {
    val a = alarm ?: return
    AlarmActions.respond(this, a.entry, a.scheduledFor, action, reason)
    // The service either shows the next waiting dose (via the listener) or stops.
    if (AlarmService.instance?.current == null) finish()
  }

  companion object {
    private val POND = Color.parseColor("#3A8DB5")
  }
}
