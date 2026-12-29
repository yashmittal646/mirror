package app.mirror.nativemod

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import java.util.Calendar
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

/**
 * The new look's home-screen widget: today's eye, with the time that's left in its middle, as on the app's Today. Drawn whole as
 * one picture, because a widget can't use Mirror's own letters. Wide ones add the day's two totals in the white of the eye.
 */
internal object EyeWidget {
  /** 45m, 1h 6m, 2h: `hm` in app/src/iris/theme.ts. */
  fun hm(min: Double): String { val r = min.roundToInt(); return if (r < 60) "${r}m" else if (r % 60 > 0) "${r / 60}h ${r % 60}m" else "${r / 60}h" }
  /** The same written out: `spoken` in app/src/iris/theme.ts. */
  fun spoken(min: Double): String { val all = min.roundToInt(); val h = all / 60; val r = all % 60; return listOfNotNull(if (h > 0) "$h hour${if (h == 1) "" else "s"}" else null, if (r > 0 || h == 0) "$r minute${if (r == 1) "" else "s"}" else null).joinToString(" ") }
  private fun title(day: EyeDay) = headline(day.waste, day.study, day.limit, Calendar.getInstance().get(Calendar.HOUR_OF_DAY))
  private fun clock(t: Long) = said(java.text.SimpleDateFormat("HH:mm", java.util.Locale.ROOT).format(t))
  /** What a screen reader says. `until`: when the break you're on ends, 0 when not on one. */
  fun words(day: EyeDay?, until: Long): String = when {
    day == null -> "Mirror. Open it to start."
    until > 0 -> "Mirror. On a break until ${clock(until)}."
    else -> "Mirror. ${title(day)}. ${spoken(abs(day.limit - day.waste))} ${if (day.waste >= day.limit) "over your limit of" else "left of"} ${spoken(day.limit)}. Today: ${spoken(day.waste)} on time-wasters, ${spoken(day.study)} studied."
  }

  /** `width` and `height` in dp. `until` as in `words`: the time it ends, not what is left, which would be wrong again a minute later. `day` is null until Mirror may see the apps you use. */
  fun picture(c: Context, width: Float, height: Float, day: EyeDay?, until: Long): Bitmap {
    // Android refuses widgets with too many pixels, so a very large one is drawn a little softer.
    val d = c.resources.displayMetrics.density.let { it * min(1f, kotlin.math.sqrt(1_200_000f / (width * height * it * it))) }
    val out = Bitmap.createBitmap((width * d).toInt(), (height * d).toInt(), Bitmap.Config.ARGB_8888)
    val g = Canvas(out)
    g.scale(d, d) // dp from here on
    val rest = if (until > 0) max(1, ceil((until - System.currentTimeMillis()) / 60_000.0).toInt()) else 0
    val k = Skin.of(if (day == null || rest > 0) "rest" else Skin.mood(day.waste, day.limit), night(c))
    val head = letters(c, R.font.mirror_head)
    val num = letters(c, R.font.mirror_num)
    val bold = letters(c, R.font.mirror_bold)
    // Larger letters on the phone mean larger letters here, as far as a widget has room for them.
    val big = c.resources.configuration.fontScale.coerceIn(1f, 1.3f)
    fun ink(color: String) = Paint(Paint.ANTI_ALIAS_FLAG).apply { this.color = Color.parseColor(color) }
    fun wide(s: String, size: Float, font: android.graphics.Typeface) = Paint().apply { typeface = font; textSize = size }.measureText(s)
    /** One centred line, made smaller until it fits, but never too small to read. */
    fun say(s: String, x: Float, y: Float, size: Float, font: android.graphics.Typeface, color: String, room: Float) {
      val p = ink(color).apply { typeface = font; textAlign = Paint.Align.CENTER; textSize = size }
      while (p.measureText(s) > room && p.textSize > LEAST) p.textSize -= 0.5f
      g.drawText(s, x, y, p)
    }
    val across = width >= height * 1.5f
    val short = height < 128
    // One row high: the lids lie nearly flat, so the words stay on the white. Too narrow for words beside the eye: they go in it.
    val strip = across && short && width - height >= 128
    val arch = if (strip) 10f else min(width * 0.13f, 38f)
    val mid = width / 2
    /** A lid's edge whose middle is at `y`; `way` -1 for the upper lid, 1 for the lower. */
    fun edge(y: Float, way: Int) = Path().apply { moveTo(-8f, y - way * arch); quadTo(mid, y + way * arch, width + 8, y - way * arch) }
    fun lid(y: Float, way: Int, off: Float = 0f) = edge(y + off, way).apply { val far = if (way < 0) -10f else height + 10; lineTo(width + 8, far); lineTo(-8f, far); close() }

    if (day == null || rest > 0) {
      // Asleep: each lash is five minutes of break left.
      g.drawColor(Color.parseColor(k.lid))
      val y = height * (if (strip) 0.66f else if (across) 0.74f else 0.76f)
      g.drawPath(edge(y, 1), ink(k.text).apply { style = Paint.Style.STROKE; strokeWidth = 4f; strokeCap = Paint.Cap.ROUND })
      val n = if (day == null) (if (width < 150) 5 else 9) else ceil(rest / 5.0).toInt().coerceIn(1, 24)
      val lashes = Path()
      for (i in 0 until n) {
        val t = 0.14f + 0.72f * (i + 0.5f) / n
        val x = -8 + t * (width + 16)
        val top = y - arch + 4 * t * (1 - t) * arch
        val lean = (t - 0.5f) * 26
        val len = min(17f, height - top - 8) - abs(lean) * 0.2f
        lashes.moveTo(x, top); lashes.quadTo(x + lean * 0.2f, top + len * 0.6f, x + lean, top + len)
      }
      g.drawPath(lashes, ink(k.text).apply { style = Paint.Style.STROKE; strokeWidth = 3.2f; strokeCap = Paint.Cap.ROUND })
      if (strip) say(if (day == null) "Open Mirror to start" else "On a break until ${clock(until)}", mid, height * 0.42f, 22f * big, head, k.text, width - 32)
      else {
        val size = if (day == null) (if (across) 30f else 22f) * big else min(height * 0.3f, 54f)
        val y1 = height * 0.42f
        if (day == null) { say("Open Mirror", mid, y1, size, head, k.text, width - 28); say("to start", mid, y1 + 21 * big, 15f * big, bold, k.text, width - 28) }
        else if (short) { say("Break until", mid, height * 0.27f, 14f * big, bold, k.text, width - 36); say(clock(until), mid, height * 0.5f, size, head, k.text, width - 28) }
        else { say("On a break until", mid, y1 - size, 14f * big, bold, k.text, width - 28); say(clock(until), mid, y1, size, head, k.text, width - 28) }
      }
      round(g, width, height)
      return out
    }

    val over = day.waste >= day.limit
    val left = hm(abs(day.limit - day.waste))
    // The lids give their words only the room those need, so the eye stays as large as it can.
    val more = 20 * (big - 1)
    val up = if (strip) 7f else if (short) 12f else (if (across) 38f else 32f) + more
    val low = height - (if (strip) 7f else if (short) 12f else 28f + more)
    val size = min(low - up - (if (short) 6 else 8), width - 24)
    val cy = (up + low) / 2
    // A wider middle than in the app, for a number you can read at arm's length. On a strip the words stand beside the eye.
    val r = size / 2 * (if (strip) EyeArt.PUPIL / EyeArt.R else if (short) 0.68f else 0.58f)
    g.drawColor(Color.parseColor(k.white))

    // The day itself, with the clock's hand.
    val s = size / 2 / EyeArt.R
    g.save(); g.translate(mid, cy); g.scale(s, s)
    EyeArt.day(g, day, hairs = 4, pupil = r / s)
    g.drawCircle(0f, 0f, r / s, ink("#0b0712"))
    val now = Iris.angle(4 + (day.upto + 0.4) / 6)
    val sx = sin(now).toFloat()
    val sy = -cos(now).toFloat()
    val glint = 3.2f / s
    g.drawLine(sx * (r / s + glint), sy * (r / s + glint), sx * EyeArt.R * 0.97f, sy * EyeArt.R * 0.97f, ink("#ffffff").apply { strokeWidth = 1.2f / s; strokeCap = Paint.Cap.ROUND })
    g.drawCircle(sx * (r / s + glint), sy * (r / s + glint), glint, ink("#ffffff"))
    g.restore()
    /** The daily limit as a bar: red is used, white is left (`Left` in Eye.tsx). */
    fun bar(y: Float, w: Float, h: Float) {
      val used = day.used.toFloat().coerceIn(0f, 1f)
      val red = if (used >= 0.995f) 1f else if (used > 0) used.coerceIn(0.08f, 0.92f) else 0f
      val cut = mid - w / 2 + w * red
      if (red > 0) g.drawRoundRect(mid - w / 2, y, if (red < 1) cut - 1 else mid + w / 2, y + h, h / 2, h / 2, ink("#ff6b4d"))
      if (red < 1) g.drawRoundRect(if (red > 0) cut + 1 else mid - w / 2, y, mid + w / 2, y + h, h / 2, h / 2, ink("#ffffff"))
    }
    if (strip) bar(cy - 2.5f, r * 1.3f, 5f)
    else {
      val room = r * 1.72f
      val figure = min(r * 0.78f, 40f)
      val word = max(LEAST, min(r * 0.36f, 15f))
      // Too long for one line of a very small widget: hours above minutes.
      if (wide(left, LEAST, num) > room && ' ' in left) { val (h, m) = left.split(' '); say(h, mid, cy - 1.5f, r * 0.7f, num, "#ffffff", room); say(m, mid, cy + r * 0.62f, r * 0.7f, num, "#ffffff", room) }
      else {
        say(left, mid, cy + r * 0.02f, figure, num, "#ffffff", room)
        say(if (over) "over" else "left", mid, cy + r * 0.02f + word * 1.08f, word, bold, "#ffffff", room)
        bar(cy + r * 0.02f + word * 1.08f + r * 0.17f, r * 1.05f, max(4f, r * 0.13f))
      }
    }

    // Lids over it all, with the words on them.
    g.drawPath(lid(up, -1, 7f), ink(k.shade).apply { alpha = 128 })
    g.drawPath(lid(up, -1), ink(k.lid)); g.drawPath(edge(up, -1), ink(k.crease).apply { style = Paint.Style.STROKE; strokeWidth = 4f })
    g.drawPath(lid(low, 1), ink(k.lid)); g.drawPath(edge(low, 1), ink(k.crease).apply { style = Paint.Style.STROKE; strokeWidth = 3f })
    if (!short) {
      say(title(day), mid, (if (across) 27f else 22f) + more * 0.8f, (if (across) 21f else 16f) * big, head, k.text, width - 28)
      say("Limit ${hm(day.limit)}", mid, height - 10, 13.5f * big, bold, k.text, width - 40)
    }
    // Beside the eye, on its white: a colour there is dark enough to read, and bright at night.
    val space = mid - size / 2 - 18
    val at = (mid - size / 2) / 2 + 3
    val black = if (k.dark) "#ffffff" else "#17101f"
    fun beside(x: Float, figure: String, color: String, vararg words: String) {
      val name = words.firstOrNull { wide(it, LEAST, bold) <= space } ?: return
      say(figure, x, cy + 4, 26f * big, num, color, space); say(name, x, cy + 5 + 15 * big, 13.5f * big, bold, black, space)
    }
    if (strip) beside(at, left, black, if (over) "over your ${hm(day.limit)} limit" else "left of ${hm(day.limit)}", if (over) "over limit" else "left")
    else if (across) beside(at, hm(day.waste), if (k.dark) "#ff6b4d" else "#c22d0d", "on time-wasters", "time-wasters")
    if (across) beside(width - at, hm(day.study), if (k.dark) "#8f9aff" else "#2536e8", "studied")
    round(g, width, height)
    return out
  }
  /** The smallest letters, in dp. */
  private const val LEAST = 12f
  /** Smooth round corners: everything outside them is wiped. */
  private fun round(g: Canvas, w: Float, h: Float) = g.drawPath(Path().apply { fillType = Path.FillType.EVEN_ODD; addRect(-2f, -2f, w + 2, h + 2, Path.Direction.CW); addRoundRect(0f, 0f, w, h, 26f, 26f, Path.Direction.CW) }, Paint(Paint.ANTI_ALIAS_FLAG).apply { xfermode = PorterDuffXfermode(PorterDuff.Mode.CLEAR) })
}
