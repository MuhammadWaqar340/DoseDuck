package expo.modules.doseyalarm

import android.animation.TimeAnimator
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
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
 * Dosey in a little round pond, from the same pictures as
 * src/components/reminder-dosey.tsx (res/drawable-nodpi/dosey_*.png), whose
 * moods and times this matches.
 *
 * While the dose waits Dosey is waiting hopefully, then sad after a minute,
 * then teary after five. [react] plays the happy bounce (Taken) or Dosey going
 * back to sleep (Snooze) before the answer is sent. Movement stops when the phone's
 * animations are off.
 */
class DuckView(context: Context) : View(context) {
  private enum class Mood(val label: String) {
    HOPEFUL("waiting hopefully for your dose"),
    SAD("sad that the dose is still waiting"),
    TEARY("crying because the dose is still waiting"),
    SLEEPY("going back to sleep"),
    HAPPY("bouncing happily"),
  }

  private val pictures = mutableMapOf<Int, Bitmap?>()

  /** Loaded once each, on first use. */
  private fun picture(res: Int): Bitmap? = pictures.getOrPut(res) {
    try { BitmapFactory.decodeResource(resources, res) } catch (e: Throwable) { null }
  }

  private val picturePaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
  private val pictureBox = RectF()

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

  /** 0 → -1 → 0 over [period] ms, eased like a sine. */
  private fun wave(t: Long, period: Long): Float = -(1f - cos(2.0 * PI * (t % period) / period).toFloat()) / 2f

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    val still = !ticker.isStarted
    val t = if (still) 0L else now - moodSince
    val sad = mood == Mood.SAD || mood == Mood.TEARY

    // The pond: a circle the size of the view.
    val box = minOf(width, height).toFloat()
    val left = (width - box) / 2f
    val top = (height - box) / 2f
    canvas.save()
    circle.reset()
    circle.addCircle(left + box / 2f, top + box / 2f, box / 2f, Path.Direction.CW)
    canvas.clipPath(circle)

    // Dosey takes 84% of the pond. Movement is in parts of Dosey's size.
    val d = box * 0.84f
    val duckLeft = left + (box - d) / 2f
    val duckTop = top + (box - d) / 2f
    val bobAmount = when (mood) { Mood.HAPPY -> 0.02f; Mood.HOPEFUL -> 0.03f; else -> 0.018f } * d
    val bobPeriod = when (mood) { Mood.HOPEFUL -> 1800L; Mood.HAPPY -> 520L; Mood.SLEEPY -> 3600L; else -> 3000L }
    val bob = if (still) 0f else wave(now, bobPeriod) * bobAmount
    val sink = if (sad || mood == Mood.SLEEPY) 0.02f * d else 0f
    val ramp = if (still) 1f else min(1f, t / 1200f)
    val rock = when (mood) {
      Mood.HOPEFUL -> if (still) 0f else 2f * sin(2.0 * PI * now / 3600.0).toFloat()
      Mood.SAD, Mood.TEARY -> -3f * ramp
      Mood.SLEEPY -> 3f * min(1f, ramp * 1.7f)
      Mood.HAPPY -> 0f
    }
    val hop = if (mood != Mood.HAPPY || still) 0f else when {
      t < 480 -> -0.1f * box * sin(PI * t / 480.0).toFloat()
      t < 860 -> -0.05f * box * sin(PI * (t - 480) / 380.0).toFloat()
      else -> 0f
    }
    // A little squash as Dosey lands each hop.
    val squash = if (mood != Mood.HAPPY || still) 1f else when (t) {
      in 470L..660L -> 1f - 0.06f * sin(PI * (t - 470) / 190.0).toFloat()
      in 860L..1030L -> 1f - 0.04f * sin(PI * (t - 860) / 170.0).toFloat()
      else -> 1f
    }

    val res = when (mood) {
      Mood.HAPPY -> R.drawable.dosey_happy
      Mood.SAD, Mood.TEARY -> R.drawable.dosey_sad
      Mood.HOPEFUL -> R.drawable.dosey_waiting
      Mood.SLEEPY -> R.drawable.dosey_napping
    }

    canvas.save()
    canvas.translate(duckLeft, duckTop + sink + bob + hop)
    canvas.rotate(rock, d / 2f, d * 0.95f)
    canvas.scale(1f, squash, d / 2f, d * 0.95f)
    picture(res)?.let { bmp ->
      pictureBox.set(0f, 0f, d, d)
      canvas.drawBitmap(bmp, null, pictureBox, picturePaint)
    }

    if (mood == Mood.TEARY) {
      // One tear at a time rolls down from under the eye, then a pause.
      val p = if (still) 0.35f else (now % 2400) / 1500f
      if (p <= 1f) {
        val eased = p * p
        val alpha = when {
          p < 0.1f -> p / 0.1f
          p > 0.8f -> (1f - p) / 0.2f
          else -> 1f
        }
        val tear = maxOf(8f * density, d * 0.07f) / 12f // the drop path is 12 units wide
        canvas.save()
        canvas.translate(TEAR_X * d, TEAR_Y * d + eased * TEAR_FALL * d + 8f * tear)
        canvas.scale(tear, tear)
        shape(canvas, DROP, SWEAT, alpha)
        canvas.restore()
      }
    }
    canvas.restore()

    // Water at Dosey's feet, drifting slowly.
    val waterTop = top + box * 0.86f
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

    private val SWEAT = Color.parseColor("#7FD3E6")

    /** Where the tear starts on the sad picture, as parts of its size, and how far it rolls. */
    private const val TEAR_X = 0.335f
    private const val TEAR_Y = 0.425f
    private const val TEAR_FALL = 0.08f

    /** Splash drops: sideways offset and height, as parts of the pond's size. */
    private val SPLASH = listOf(-0.36f to 0.16f, -0.26f to 0.24f, 0.24f to 0.22f, 0.34f to 0.14f)

    private fun p(d: String): Path = PathParser.createPathFromPathData(d)

    // Copied from src/theme/dosey-art.json.
    private val DROP = p("M0 -6 C-3 -1 -4 1 -4 3 A4 4 0 0 0 4 3 C4 1 3 -1 0 -6 Z")
    private val WATER = p("M0 12 Q25 4 50 12 T100 12 T150 12 T200 12 T250 12 T300 12 T350 12 T400 12 V40 H0 Z")
  }
}
