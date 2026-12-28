package expo.modules.doseyalarm

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.StateListDrawable
import android.os.Build
import android.os.Bundle
import android.text.format.DateFormat
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.ImageView
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import java.util.Date

/**
 * Dosey over the lock screen: the duck, the medicine, and Taken / Snooze / Skip.
 * Pure Android views so it opens instantly without starting React Native.
 * Answers are queued and sent to Supabase the next time the app opens.
 */
class AlarmActivity : Activity() {
  private var alarm: ActiveAlarm? = null
  private var shownKey: String? = null
  private lateinit var duck: DuckView
  private lateinit var overline: TextView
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
    // Edge to edge on every Android version, as Android 15 and newer require: the pond
    // fills the screen behind the system bars, and buildLayout() pads the content by the
    // bars' real size so Taken and Skip never sit under the navigation bar.
    WindowCompat.setDecorFitsSystemWindows(window, false)
    @Suppress("DEPRECATION")
    window.statusBarColor = Color.TRANSPARENT
    @Suppress("DEPRECATION")
    window.navigationBarColor = Color.TRANSPARENT
    WindowCompat.getInsetsController(window, window.decorView).apply {
      // White status and navigation icons on the dark pond.
      isAppearanceLightStatusBars = false
      isAppearanceLightNavigationBars = false
    }
  }

  private fun dp(v: Int): Int =
    TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

  /** Nunito from the app's fonts when the build has it, else the system sans. */
  private val nunito: Typeface? by lazy {
    val id = resources.getIdentifier("xml_nunito", "font", packageName)
    if (id != 0 && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      try { resources.getFont(id) } catch (e: Exception) { null }
    } else {
      null
    }
  }

  private fun face(weight: Int): Typeface {
    val base = nunito ?: Typeface.SANS_SERIF
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      Typeface.create(base, weight, false)
    } else {
      Typeface.create(base, if (weight >= 700) Typeface.BOLD else Typeface.NORMAL)
    }
  }

  private fun text(size: Float, weight: Int = 500, color: Int = Color.WHITE): TextView = TextView(this).apply {
    setTextColor(color)
    setTextSize(TypedValue.COMPLEX_UNIT_SP, size)
    gravity = Gravity.CENTER
    typeface = face(weight)
    setPadding(0, dp(4), 0, dp(4))
  }

  private enum class Kind { HERO, OUTLINE, GHOST }

  /**
   * A button with its icon and label centred together, matching the app's Button:
   * HERO is the yellow Taken button, OUTLINE a quiet bordered button for Snooze, Skip
   * and the skip reasons, GHOST plain text for Back.
   */
  private fun button(label: String, kind: Kind, icon: Int = 0, onClick: () -> Unit): View {
    val fg = if (kind == Kind.HERO) INK else Color.WHITE
    val box = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER
      isClickable = true
      isFocusable = true
      contentDescription = label
      background = when (kind) {
        Kind.HERO -> pill(ACCENT, ACCENT_PRESSED)
        Kind.OUTLINE -> pill(Color.TRANSPARENT, Color.argb(36, 255, 255, 255), Color.argb(115, 255, 255, 255))
        Kind.GHOST -> pill(Color.TRANSPARENT, Color.argb(26, 255, 255, 255))
      }
      val h = dp(
        when (kind) {
          Kind.HERO -> 64
          Kind.OUTLINE -> 56
          Kind.GHOST -> 48
        },
      )
      minimumHeight = h
      val pad = dp(if (kind == Kind.OUTLINE) 12 else 20)
      setPadding(pad, 0, pad, 0)
      setOnClickListener { onClick() }
    }
    if (icon != 0) {
      val size = dp(if (kind == Kind.HERO) 24 else 20)
      val image = ImageView(this).apply {
        setImageDrawable(getDrawable(icon)?.mutate()?.apply { setTint(fg) })
        importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
      }
      box.addView(image, LinearLayout.LayoutParams(size, size).apply { marginEnd = dp(8) })
    }
    var size = if (kind == Kind.HERO) 20f else 17f
    val text = TextView(this).apply {
      this.text = label
      setTextColor(fg)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, size)
      typeface = face(if (kind == Kind.HERO) 800 else 700)
      maxLines = 1
      ellipsize = android.text.TextUtils.TruncateAt.END
      importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
      // Half-width buttons like "Snooze 10 min": shrink the text a little to keep it whole.
      addOnLayoutChangeListener { v, _, _, _, _, _, _, _, _ ->
        val t = v as TextView
        if ((t.layout?.getEllipsisCount(0) ?: 0) > 0 && size > 12.5f) {
          size -= 1f
          t.post { t.setTextSize(TypedValue.COMPLEX_UNIT_SP, size) }
        }
      }
    }
    box.addView(text, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT))
    return box
  }

  /** Rounded pill with a darker fill while pressed, and an optional thin border. */
  private fun pill(color: Int, pressed: Int, stroke: Int = 0): StateListDrawable {
    fun shape(c: Int) = GradientDrawable().apply {
      cornerRadius = dp(999).toFloat()
      setColor(c)
      if (stroke != 0) setStroke(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, 1.5f, resources.displayMetrics).toInt(), stroke)
    }
    return StateListDrawable().apply {
      addState(intArrayOf(android.R.attr.state_pressed), shape(pressed))
      addState(intArrayOf(), shape(color))
    }
  }

  private fun buildLayout() {
    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      // The royal pond: navy to royal blue, like the app's reminder screen.
      background = GradientDrawable(GradientDrawable.Orientation.TL_BR, intArrayOf(POND, POND_2))
      setPadding(dp(24), dp(32), dp(24), dp(24))
      gravity = Gravity.CENTER_HORIZONTAL
    }
    val top = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
    }
    // Dosey on a soft halo, like the app's reminder screen.
    val halo = FrameLayout(this).apply {
      background = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(Color.argb(26, 255, 255, 255))
      }
    }
    duck = DuckView(this)
    // Dosey draws the pond water and the splash inside the halo, so it fills it.
    halo.addView(duck, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
    top.addView(halo, LinearLayout.LayoutParams(dp(216), dp(216)).apply {
      gravity = Gravity.CENTER_HORIZONTAL
      bottomMargin = dp(12)
    })
    overline = text(13f, 800, ACCENT).apply {
      letterSpacing = 0.08f
      isAllCaps = true
    }
    title = text(34f, 800)
    dose = text(19f, 600, ON_POND_MUTED)
    message = text(19f, 500).apply {
      background = GradientDrawable().apply {
        cornerRadius = dp(20).toFloat()
        setColor(Color.argb(31, 255, 255, 255))
      }
      setPadding(dp(16), dp(12), dp(16), dp(12))
      setLineSpacing(0f, 1.15f)
    }
    more = text(15f, 700, ON_POND_MUTED)
    top.addView(overline)
    top.addView(title)
    top.addView(dose)
    top.addView(message, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
      topMargin = dp(12)
    })
    top.addView(more)
    val scroll = ScrollView(this).apply {
      isFillViewport = true
      addView(top, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
    }
    root.addView(scroll, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f))
    actions = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
    root.addView(actions, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
    setContentView(root)
    // Keep the usual margins inside the status bar, the navigation bar (gesture line or
    // three buttons) and any camera cutout.
    ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
      val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
      view.setPadding(dp(24) + bars.left, dp(32) + bars.top, dp(24) + bars.right, dp(24) + bars.bottom)
      WindowInsetsCompat.CONSUMED
    }
    ViewCompat.requestApplyInsets(root)
  }

  private fun render() {
    val a = alarm ?: return
    val e = a.entry
    window.decorView.layoutDirection = if (e.rtl) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
    if (shownKey != a.key) {
      shownKey = a.key
      duck.scheduledFor = a.scheduledFor
    }
    val time = DateFormat.getTimeFormat(this).format(Date(a.scheduledFor))
    overline.text = label("due", "Time for your medicine") + " \u00B7 " + time
    title.text = e.label
    message.text = e.message
    message.visibility = if (e.message.isEmpty()) View.GONE else View.VISIBLE
    dose.text = e.dose
    dose.visibility = if (e.dose.isEmpty()) View.GONE else View.VISIBLE
    val waiting = AlarmService.instance?.waitingCount ?: 0
    more.text = if (waiting > 0) label("more", "+%d more waiting").format(waiting) else ""
    more.visibility = if (waiting > 0) View.VISIBLE else View.GONE
    showMainActions()
  }

  private fun label(key: String, fallback: String) = AlarmStore.text(this, key, fallback)

  private fun spaced(v: View, top: Int = 12): View {
    v.layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
      topMargin = dp(top)
    }
    return v
  }

  private fun showMainActions() {
    actions.removeAllViews()
    actions.addView(spaced(button(label("taken", "Taken"), Kind.HERO, R.drawable.dosey_ic_check) { answerAfterDosey(AlarmActions.TAKEN) }, 0))
    // Not baseline-aligned: a label that wraps would push its button down and cut it off.
    val row = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      isBaselineAligned = false
    }
    val snoozeLabel = label("snooze", "Snooze") + " " + AlarmStore.snoozeMinutes(this) + " min"
    row.addView(button(snoozeLabel, Kind.OUTLINE, R.drawable.dosey_ic_snooze) { answerAfterDosey(AlarmActions.SNOOZE) },
      LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply { marginEnd = dp(12) })
    row.addView(button(label("skip", "Skip"), Kind.OUTLINE, R.drawable.dosey_ic_skip) { showSkipReasons() },
      LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
    actions.addView(spaced(row))
  }

  private fun showSkipReasons() {
    actions.removeAllViews()
    actions.addView(text(19f, 800).apply { text = label("skipWhy", "Why are you skipping?") })
    val reasons = AlarmStore.settings(this).optJSONArray("skipReasons")
    val list = if (reasons != null && reasons.length() > 0) {
      (0 until reasons.length()).map { reasons.getString(it) }
    } else {
      listOf("Felt sick", "Ran out", "Doctor said stop", "Other")
    }
    list.forEach { reason ->
      actions.addView(spaced(button(reason, Kind.OUTLINE) { answer(AlarmActions.SKIP, reason) }, 10))
    }
    val back = button(label("back", "Back"), Kind.GHOST, R.drawable.dosey_ic_back) { showMainActions() }
    actions.addView(spaced(back, 4))
  }

  /** Taken and Snooze: Dosey bounces happily or goes back to sleep first, then the answer is sent. */
  private fun answerAfterDosey(action: String) {
    val a = alarm ?: return
    val started = duck.react(happy = action == AlarmActions.TAKEN) {
      // Only if the same dose is still on screen.
      if (alarm?.key == a.key) answer(action)
    }
    if (started) {
      AlarmService.instance?.stopSpeech()
      // Taken: Dosey says thank you, as in the app (not for tests or quiet reminders).
      val e = a.entry
      if (action == AlarmActions.TAKEN && !e.silent && !e.test && e.takenMessage != null) {
        ThanksVoice.say(this, e.takenMessage, e.takenFallbackMessage ?: e.takenMessage, e.speechLanguage, e.voicePitch, e.voiceRate)
      }
    }
  }

  private fun answer(action: String, reason: String? = null) {
    val a = alarm ?: return
    AlarmActions.respond(this, a.entry, a.scheduledFor, action, reason)
    // The service either shows the next waiting dose (via the listener) or stops.
    if (AlarmService.instance?.current == null) finish()
  }

  companion object {
    // Same values as src/theme/colors.ts (Royal Gradient, light): pond, pond2, onPondMuted.
    private val POND = Color.parseColor("#11307F")
    private val POND_2 = Color.parseColor("#1B55D6")
    private val ON_POND_MUTED = Color.parseColor("#E2EAFF")
    private val ACCENT = Color.parseColor("#FFC93C")
    private val ACCENT_PRESSED = Color.parseColor("#F5B312")
    private val INK = Color.parseColor("#17252C")
  }
}
