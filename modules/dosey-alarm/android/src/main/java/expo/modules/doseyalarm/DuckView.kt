package expo.modules.doseyalarm

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.view.View
import android.view.animation.AccelerateDecelerateInterpolator
import androidx.core.graphics.PathParser

/**
 * Dosey drawn on a canvas from the same shapes as src/theme/dosey-art.json
 * (the app icon, the splash screen and src/components/dosey.tsx), in the
 * "reminding" mood: eyes open, bobbing quickly because a dose is due.
 * The capsule on the wing takes the medicine's colour.
 */
class DuckView(context: Context) : View(context) {
  /** The medicine's colour, painted on the right half of the capsule wing. */
  var pillColor: Int = BEAK
    set(value) { field = value; invalidate() }

  private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
  private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    style = Paint.Style.STROKE
    strokeCap = Paint.Cap.ROUND
    strokeJoin = Paint.Join.ROUND
  }
  private val oval = RectF()
  private var bob = 0f
  private val animator = ValueAnimator.ofFloat(0f, -1f).apply {
    duration = 280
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

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    val s = minOf(width, height) / 200f
    canvas.save()
    canvas.translate((width - 200f * s) / 2f, (height - 200f * s) / 2f + bob * 0.05f * 200f * s)
    canvas.scale(s, s)

    shape(canvas, BODY, YELLOW)
    shape(canvas, BELLY, SHADE, 0.55f)
    shape(canvas, TUFT, YELLOW)
    shape(canvas, HEAD, YELLOW)
    shape(canvas, BEAK_PATH, BEAK)
    line(canvas, MOUTH, 3f, BEAK_LINE)

    // Open eye with a shine.
    fill.alpha = 255
    fill.color = INK
    oval.set(134f - 7.5f, 62f - 9.5f, 134f + 7.5f, 62f + 9.5f)
    canvas.drawOval(oval, fill)
    fill.color = Color.WHITE
    canvas.drawCircle(136.6f, 58.2f, 2.8f, fill)
    fill.color = CHEEK
    fill.alpha = (0.55f * 255).toInt()
    oval.set(142f - 8f, 82f - 5f, 142f + 8f, 82f + 5f)
    canvas.drawOval(oval, fill)

    // Capsule wing: light left half, medicine-coloured right half.
    canvas.save()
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

    canvas.restore()
  }

  companion object {
    private val YELLOW = Color.parseColor("#FFC93C")
    private val SHADE = Color.parseColor("#F2A91A")
    private val BEAK = Color.parseColor("#FF8A3D")
    private val BEAK_LINE = Color.parseColor("#E0661C")
    private val INK = Color.parseColor("#17252C")
    private val CHEEK = Color.parseColor("#FF8C8C")
    private val CAPSULE_LIGHT = Color.parseColor("#FFF8E6")

    private fun p(d: String): Path = PathParser.createPathFromPathData(d)

    // Copied from src/theme/dosey-art.json (200 x 200 view box).
    private val BODY = p("M22 96 C36 106 56 110 80 106 L118 104 C150 103 178 112 180 138 C182 164 152 180 104 180 C58 180 28 162 24 134 C22 120 25 108 22 96 Z")
    private val BELLY = p("M32 150 C46 170 74 180 104 180 C148 180 176 166 180 144 C168 160 140 168 104 168 C72 168 46 162 32 150 Z")
    private val HEAD = p("M122 28 A42 42 0 1 1 121.9 28 Z")
    private val TUFT = p("M114 32 C110 20 118 12 128 14 C122 18 122 24 126 30 Z")
    private val BEAK_PATH = p("M156 66 C170 58 190 62 190 74 C190 86 170 90 154 84 C150 78 150 72 156 66 Z")
    private val MOUTH = p("M158 77 C168 79 178 78 188 75")
    private val CAPSULE = p("M58 132 A18 18 0 0 1 76 114 H116 A18 18 0 0 1 116 150 H76 A18 18 0 0 1 58 132 Z")
    private val CAPSULE_SHINE = p("M74 121 H120")
  }
}
