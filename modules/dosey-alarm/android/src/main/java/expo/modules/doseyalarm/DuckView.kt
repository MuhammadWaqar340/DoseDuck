package expo.modules.doseyalarm

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.view.View
import android.view.animation.AccelerateDecelerateInterpolator

/**
 * Dosey drawn on a canvas, the same shapes as src/components/dosey.tsx,
 * bobbing urgently because a dose is due.
 */
class DuckView(context: Context) : View(context) {
  var bodyColor: Int = Color.parseColor("#F6C445")
    set(value) { field = value; invalidate() }

  private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
  private val textPaint = Paint(Paint.ANTI_ALIAS_FLAG)
  private var bob = 0f
  private val rect = RectF()
  private val animator = ValueAnimator.ofFloat(0f, -1f).apply {
    duration = 260
    repeatMode = ValueAnimator.REVERSE
    repeatCount = ValueAnimator.INFINITE
    interpolator = AccelerateDecelerateInterpolator()
    addUpdateListener { bob = it.animatedValue as Float; invalidate() }
  }

  init {
    contentDescription = "Dosey the duck"
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    animator.start()
  }

  override fun onDetachedFromWindow() {
    animator.cancel()
    super.onDetachedFromWindow()
  }

  private fun rr(c: Canvas, l: Float, t: Float, w: Float, h: Float, r: Float, color: Int, s: Float, dy: Float) {
    paint.color = color
    rect.set(l * s, t * s + dy, (l + w) * s, (t + h) * s + dy)
    c.drawRoundRect(rect, r * s, r * s, paint)
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    val s = minOf(width / 140f, height / 133f)
    val dy = bob * 8f * s
    rr(canvas, 18f, 62f, 110f, 64f, 40f, bodyColor, s, dy) // body
    rr(canvas, 58f, 78f, 50f, 30f, 20f, Color.argb(20, 0, 0, 0), s, dy) // wing
    rr(canvas, 14f, 18f, 60f, 60f, 30f, bodyColor, s, dy) // head
    rr(canvas, 0f, 46f, 30f, 14f, 8f, Color.parseColor("#F28C28"), s, dy) // beak
    rr(canvas, 32f, 34f, 10f, 12f, 6f, Color.parseColor("#1F2933"), s, dy) // eye
    rr(canvas, 44f, 50f, 12f, 7f, 4f, Color.argb(115, 242, 107, 107), s, dy) // cheek
    textPaint.textSize = 30f * s
    textPaint.textAlign = Paint.Align.RIGHT
    canvas.drawText("💊", width.toFloat(), 30f * s, textPaint)
  }
}
