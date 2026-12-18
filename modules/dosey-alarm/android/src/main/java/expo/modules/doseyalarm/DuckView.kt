package expo.modules.doseyalarm

import android.animation.TimeAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.provider.Settings
import android.view.View
import androidx.core.graphics.PathParser
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

/**
 * Dosey floating in a little round pond, drawn on a canvas from the same shapes
 * as src/theme/dosey-art.json (the app icon, the splash screen and
 * src/components/reminder-dosey.tsx, whose moods and times this matches).
 *
 * While the dose waits Dosey is hopeful, then sad after a minute, then teary
 * after five. [react] plays the happy flap (Taken) or the sleepy nod (Snooze)
 * before the answer is sent. Movement stops when the phone's animations are off.
 * The capsule on the wing takes the medicine's colour.
 */
class DuckView(context: Context) : View(context) {
  private enum class Mood(val label: String) {
    HOPEFUL("looking hopefully at your pill"),
    SAD("sad that the dose is still waiting"),
    TEARY("crying because the dose is still waiting"),
    SLEEPY("going back to sleep"),
    HAPPY("flapping happily"),
  }

  /** The medicine's colour, painted on the right half of the capsule wing. */
  var pillColor: Int = BEAK
    set(value) { field = value; invalidate() }

  /** When the ringing dose was due; Dosey's sadness grows from here. Clears any reaction. */
  var scheduledFor: Long = System.currentTimeMillis()
    set(value) {
      field = value
      ending = null
      removeCallbacks(endTask)
      refreshMood()
    }

  private var ending: Mood? = null
  private var endTask: Runnable = Runnable {}
  private var mood = Mood.HOPEFUL
  private var moodSince = 0L // animator time when the mood started
  private var now = 0L // animator time, ms

  private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
  private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    style = Paint.Style.STROKE
    strokeCap = Paint.Cap.ROUND
    strokeJoin = Paint.Join.ROUND
  }
  private val oval = RectF()
  private val circle = Path()
  private val ticker = TimeAnimator().apply {
    setTimeListener { _, total, _ ->
      now = total
      refreshMood()
      invalidate()
    }
  }

  /** Wakes at the next mood change while animations are off, so nothing ticks in between. */
  private val moodCheck = Runnable { refreshMood(); invalidate(); scheduleMoodCheck() }

  init {
    contentDescription = "Dosey the duck, ${mood.label}"
  }

  private val moving: Boolean
    get() = Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) != 0f

  /**
   * Taken ([happy] true) or Snooze: Dosey reacts, then [done] runs. Returns false
   * if a reaction is already playing, so a second tap does nothing.
   */
  fun react(happy: Boolean, done: () -> Unit): Boolean {
    if (ending != null) return false
    ending = if (happy) Mood.HAPPY else Mood.SLEEPY
    refreshMood()
    invalidate()
    endTask = Runnable { done() }
    postDelayed(endTask, if (!moving) 300L else if (happy) HAPPY_MS else SLEEPY_MS)
    return true
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    if (moving) ticker.start() else scheduleMoodCheck()
  }

  override fun onDetachedFromWindow() {
    ticker.cancel()
    removeCallbacks(moodCheck)
    removeCallbacks(endTask)
    super.onDetachedFromWindow()
  }

  private fun waitingMood(): Mood {
    val minutes = (System.currentTimeMillis() - scheduledFor) / 60_000.0
    return when {
      minutes >= TEARY_AFTER_MIN -> Mood.TEARY
      minutes >= SAD_AFTER_MIN -> Mood.SAD
      else -> Mood.HOPEFUL
    }
  }

  private fun refreshMood() {
    val next = ending ?: waitingMood()
    if (next != mood) {
      mood = next
      moodSince = now
      contentDescription = "Dosey the duck, ${mood.label}"
    }
  }

  private fun scheduleMoodCheck() {
    removeCallbacks(moodCheck)
    val nowMs = System.currentTimeMillis()
    val next = listOf(SAD_AFTER_MIN, TEARY_AFTER_MIN).map { scheduledFor + it * 60_000L }.firstOrNull { it > nowMs }
    if (next != null) postDelayed(moodCheck, next - nowMs + 50)
  }

  private fun shape(c: Canvas, p: Path, color: Int, alpha: Float = 1f) {
    fill.color = color
    fill.alpha = (alpha * 255).toInt()
    c.drawPath(p, fill)
  }

  private fun line(c: Canvas, p: Path, width: Float, color: Int, alpha: Float = 1f) {
    stroke.color = color
    stroke.alpha = (alpha * 255).toInt()
    stroke.strokeWidth = width
    c.drawPath(p, stroke)
  }

  /** 0 → -1 → 0 over [period] ms, eased like a sine. */
  private fun wave(t: Long, period: Long): Float = -(1f - cos(2.0 * PI * (t % period) / period).toFloat()) / 2f

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    val still = !ticker.isStarted
    val t = if (still) 0L else now - moodSince
    val sad = mood == Mood.SAD || mood == Mood.TEARY

    // The pond: a circle the size of the view; Dosey takes 80% of it.
    val box = minOf(width, height).toFloat()
    val left = (width - box) / 2f
    val top = (height - box) / 2f
    canvas.save()
    circle.reset()
    circle.addCircle(left + box / 2f, top + box / 2f, box / 2f, Path.Direction.CW)
    canvas.clipPath(circle)

    val s = box * 0.8f / 200f
    val duckLeft = left + box * 0.1f
    val duckTop = top + box * 0.1f

    // Body movement in view-box units.
    val bobAmount = when (mood) { Mood.HAPPY -> 4f; Mood.HOPEFUL -> 6f; else -> 3.6f }
    val bobPeriod = when (mood) { Mood.HOPEFUL -> 1800L; Mood.HAPPY -> 520L; Mood.SLEEPY -> 3600L; else -> 3000L }
    val bob = if (still) 0f else wave(now, bobPeriod) * bobAmount
    val sink = if (sad || mood == Mood.SLEEPY) 5f else 0f
    val ramp = if (still) 1f else min(1f, t / 1200f)
    val rock = when (mood) {
      Mood.HOPEFUL -> if (still) 0f else 2f * sin(2.0 * PI * now / 3600.0).toFloat()
      Mood.SAD, Mood.TEARY -> 4f * ramp
      Mood.SLEEPY -> 5f * min(1f, ramp * 1.7f)
      Mood.HAPPY -> 0f
    }
    val hop = if (mood != Mood.HAPPY || still) 0f else when {
      t < 480 -> -27f * sin(PI * t / 480.0).toFloat()
      t < 860 -> -13f * sin(PI * (t - 480) / 380.0).toFloat()
      else -> 0f
    }

    canvas.save()
    canvas.translate(duckLeft, duckTop)
    canvas.scale(s, s)
    canvas.translate(0f, sink + bob + hop)
    canvas.rotate(rock, 100f, 180f)

    shape(canvas, BODY, YELLOW)
    shape(canvas, BELLY, SHADE, 0.55f)
    shape(canvas, TUFT, YELLOW)
    shape(canvas, HEAD, YELLOW)
    shape(canvas, BEAK_PATH, BEAK)
    line(canvas, if (sad) MOUTH_SAD else MOUTH, 3f, BEAK_LINE)
    fill.color = CHEEK
    fill.alpha = (0.55f * 255).toInt()
    oval.set(142f - 8f, 82f - 5f, 142f + 8f, 82f + 5f)
    canvas.drawOval(oval, fill)

    // Eye: looking at the pill (hopeful), down (sad), or closed.
    when (mood) {
      Mood.HOPEFUL, Mood.SAD, Mood.TEARY -> {
        val dx = if (mood == Mood.HOPEFUL) -2.5f else -1f
        val dy = if (mood == Mood.HOPEFUL) 2.5f else 2f
        // A quick blink every few seconds while hopeful.
        val phase = now % 3580
        val blink = if (mood == Mood.HOPEFUL && !still && phase > 3400) 0.1f + 0.9f * kotlin.math.abs(phase - 3490) / 90f else 1f
        val ry = 9.5f * blink.coerceIn(0.1f, 1f)
        fill.alpha = 255
        fill.color = INK
        oval.set(134f + dx - 7.5f, 62f + dy - ry, 134f + dx + 7.5f, 62f + dy + ry)
        canvas.drawOval(oval, fill)
        if (blink > 0.6f) {
          fill.color = Color.WHITE
          canvas.drawCircle(136.6f + dx, 58.2f + dy, 2.8f, fill)
        }
        if (sad) {
          shape(canvas, LID_SAD, YELLOW)
          line(canvas, LID_SAD_LINE, 3f, INK)
          line(canvas, BROW_SAD, 4f, INK)
        } else {
          line(canvas, BROW_HOPEFUL, 4f, INK)
        }
      }
      Mood.SLEEPY -> line(canvas, EYE_CLOSED, 5f, INK)
      Mood.HAPPY -> line(canvas, EYE_HAPPY, 5f, INK)
    }

    // Capsule wing: light left half, medicine-coloured right half. Flaps from the shoulder when happy.
    val flap = if (mood == Mood.HAPPY && !still && t < 1100) -24f * wave(t, 220L) else 0f
    canvas.save()
    canvas.rotate(flap, 118f, 128f)
    canvas.rotate(-14f, 96f, 132f)
    canvas.save()
    canvas.clipPath(CAPSULE)
    fill.alpha = 255
    fill.color = CAPSULE_LIGHT
    canvas.drawRect(50f, 108f, 96f, 156f, fill)
    fill.color = pillColor
    canvas.drawRect(96f, 108f, 146f, 156f, fill)
    canvas.restore()
    line(canvas, CAPSULE_SHINE, 5f, Color.WHITE, 0.55f)
    line(canvas, CAPSULE, 2f, INK, 0.12f)
    canvas.restore()

    if (mood == Mood.TEARY) {
      // One tear at a time rolls down, then a pause.
      val p = if (still) 0.35f else (now % 2400) / 1500f
      if (p <= 1f) {
        val eased = p * p
        val alpha = when {
          p < 0.1f -> p / 0.1f
          p > 0.8f -> (1f - p) / 0.2f
          else -> 1f
        }
        canvas.save()
        canvas.translate(0f, eased * 26f)
        shape(canvas, TEAR, SWEAT, alpha)
        canvas.restore()
      }
    }
    if (mood == Mood.SLEEPY) {
      val a = if (still) 1f else 0.35f + 0.65f * (1f + cos(2.0 * PI * t / 1800.0).toFloat()) / 2f
      line(canvas, Z_BIG, 4f, Color.WHITE, a)
      line(canvas, Z_SMALL, 3.5f, Color.WHITE, a)
    }
    canvas.restore()

    // Water in front of Dosey's tummy, drifting slowly.
    val waterTop = duckTop + 158f * s
    val waveUnit = box / 200f // the wave path repeats every 100 units
    val drift = if (still) 0f else ((now % (if (mood == Mood.SLEEPY) 5200L else 3200L)) /
      (if (mood == Mood.SLEEPY) 5200f else 3200f)) * 100f
    canvas.save()
    canvas.translate(left - drift * waveUnit, waterTop)
    canvas.scale(waveUnit, (top + box - waterTop) / 40f)
    shape(canvas, WATER, Color.WHITE, 0.16f)
    canvas.restore()

    // Splash when Taken.
    if (mood == Mood.HAPPY && !still && t in 420L..1170L) {
      val p = (t - 420) / 750f
      val eased = 1f - (1f - p) * (1f - p)
      val alpha = when {
        eased < 0.15f -> eased / 0.15f
        eased > 0.75f -> (1f - eased) / 0.25f
        else -> 1f
      }
      SPLASH.forEach { (dx, rise) ->
        canvas.save()
        val dir = if (dx < 0) -1f else 1f
        canvas.translate(left + box / 2f + dx * box + dir * 6f * eased * density, waterTop - 4f * rise * box * eased * (1f - eased))
        canvas.scale(density, density)
        shape(canvas, DROP, Color.WHITE, 0.85f * alpha)
        canvas.restore()
      }
    }

    canvas.restore()
  }

  private val density = resources.displayMetrics.density

  companion object {
    /** Same as src/components/reminder-dosey.tsx. */
    private const val SAD_AFTER_MIN = 1
    private const val TEARY_AFTER_MIN = 5
    private const val HAPPY_MS = 1300L
    private const val SLEEPY_MS = 900L

    private val YELLOW = Color.parseColor("#FFC93C")
    private val SHADE = Color.parseColor("#F2A91A")
    private val BEAK = Color.parseColor("#FF8A3D")
    private val BEAK_LINE = Color.parseColor("#E0661C")
    private val INK = Color.parseColor("#17252C")
    private val CHEEK = Color.parseColor("#FF8C8C")
    private val CAPSULE_LIGHT = Color.parseColor("#FFF8E6")
    private val SWEAT = Color.parseColor("#7FD3E6")

    /** Splash drops: sideways offset and height, as parts of the pond's size. */
    private val SPLASH = listOf(-0.36f to 0.16f, -0.26f to 0.24f, 0.24f to 0.22f, 0.34f to 0.14f)

    private fun p(d: String): Path = PathParser.createPathFromPathData(d)

    // Copied from src/theme/dosey-art.json (200 x 200 view box).
    private val BODY = p("M22 96 C36 106 56 110 80 106 L118 104 C150 103 178 112 180 138 C182 164 152 180 104 180 C58 180 28 162 24 134 C22 120 25 108 22 96 Z")
    private val BELLY = p("M32 150 C46 170 74 180 104 180 C148 180 176 166 180 144 C168 160 140 168 104 168 C72 168 46 162 32 150 Z")
    private val HEAD = p("M122 28 A42 42 0 1 1 121.9 28 Z")
    private val TUFT = p("M114 32 C110 20 118 12 128 14 C122 18 122 24 126 30 Z")
    private val BEAK_PATH = p("M156 66 C170 58 190 62 190 74 C190 86 170 90 154 84 C150 78 150 72 156 66 Z")
    private val MOUTH = p("M158 77 C168 79 178 78 188 75")
    private val MOUTH_SAD = p("M159 80 Q171 73 186 78")
    private val EYE_HAPPY = p("M126 64 Q134 54 142 64")
    private val EYE_CLOSED = p("M126 62 Q134 69 142 62")
    private val BROW_HOPEFUL = p("M126 46 Q134 40 142 44")
    private val BROW_SAD = p("M125 45 Q133 43.5 141 36")
    private val LID_SAD = p("M123 50 H145 V52.5 Q136 54 123 59 Z")
    private val LID_SAD_LINE = p("M124.5 58.5 Q136 54 143.5 52.5")
    private val TEAR = p("M130 72 C127 77 125 80 125 83 A5 5 0 0 0 135 83 C135 80 133 77 130 72 Z")
    private val Z_BIG = p("M156 12 H170 L156 28 H170")
    private val Z_SMALL = p("M176 30 H185 L176 40 H185")
    private val CAPSULE = p("M58 132 A18 18 0 0 1 76 114 H116 A18 18 0 0 1 116 150 H76 A18 18 0 0 1 58 132 Z")
    private val CAPSULE_SHINE = p("M74 121 H120")
    private val DROP = p("M0 -6 C-3 -1 -4 1 -4 3 A4 4 0 0 0 4 3 C4 1 3 -1 0 -6 Z")
    private val WATER = p("M0 12 Q25 4 50 12 T100 12 T150 12 T200 12 T250 12 T300 12 T350 12 T400 12 V40 H0 Z")
  }
}
