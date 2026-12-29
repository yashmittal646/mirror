package app.mirror.nativemod

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.RadialGradient
import android.graphics.Shader
import android.graphics.Typeface
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.sin

/** Today, as the eye shows it: this phone's ten-minute pieces, and the minutes on all your devices. Reads Android's usage log, so not for the main thread. */
internal class EyeDay(val pieces: List<Iris.Piece>, val upto: Int, val waste: Double, val study: Double, val limit: Double) {
  val used get() = waste / max(1.0, limit)

  companion object {
    /** An iris with nothing in it yet: for cards that aren't about today. */
    val EMPTY = EyeDay(List(Iris.PIECES) { Iris.Piece() }, Iris.PIECES, 0.0, 0.0, 60.0)
    fun of(c: Context): EyeDay {
      val now = System.currentTimeMillis()
      val today = WatchService.dayKey(now)
      val p = WatchService.prefs(c)
      val from = SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.ROOT).parse("$today 04:00")!!.time
      val upto = ((now - from) / 600_000L + 1).toInt().coerceIn(1, Iris.PIECES)
      val limit = try { JSONObject(p.getString("facts", "{}")!!).optDouble("goal", 60.0) } catch (e: Exception) { 60.0 }
      return try {
        val apps = WatchService.appsFrom(c)
        val kinds = HashMap<String, String>()
        val spans = if (apps != null && Usage.allowed(c)) Usage.sorted(c, from, now) else emptyList()
        val pieces = Iris.pieces(spans, from, now) { pkg -> kinds.getOrPut(pkg) { apps!!.kind(pkg, null).kind } }
        val others = JSONObject(p.getString("othersToday", "{}")!!).takeIf { it.optString("day") == today }
        EyeDay(pieces, upto, pieces.sumOf { it.waste } + (others?.optDouble("waste", 0.0) ?: 0.0), pieces.sumOf { it.study } + OffStudy.today(c) + (others?.optDouble("study", 0.0) ?: 0.0), limit)
      } catch (e: Exception) {
        android.util.Log.w("Mirror", "Today's eye failed", e)
        EyeDay(List(Iris.PIECES) { Iris.Piece() }, upto, 0.0, 0.0, limit)
      }
    }
  }
}

/** Night colours, as in the app: from 8 in the evening until 6, always, or never (You > Look). */
internal fun night(c: Context): Boolean = when (WatchService.prefs(c).getString("dim", null)) {
  "always" -> true
  "never" -> false
  else -> Calendar.getInstance().get(Calendar.HOUR_OF_DAY).let { it >= 20 || it < 6 }
}
/** The look chosen in the app; the new one until you go back. */
internal fun classic(c: Context) = WatchService.prefs(c).getString("look", null) == "classic"
/** A sentence both looks share, in the words of the one you chose. */
internal fun worded(c: Context, text: String) = if (classic(c)) text else plainly(text)

/** Mirror's letters: Anybody for the big words and numbers, Schibsted Grotesk for the rest. */
internal fun letters(c: Context, font: Int): Typeface =
  try { if (android.os.Build.VERSION.SDK_INT >= 26) c.resources.getFont(font) else Typeface.DEFAULT_BOLD } catch (e: Exception) { Typeface.DEFAULT_BOLD }

/** The eye's pictures. Drawn in a circle of radius 150 around 0,0, whatever size it ends up. */
internal object EyeArt {
  const val R = 150f
  /** The black middle: the same size all day, with room for the number (`pupilOf` in ui/iris.ts). */
  const val PUPIL = 69f
  private const val OUT = 142.5f
  private const val RIM = "#120b1f"
  /** Three shades of each colour, so a tuft looks like threads and not like a bar (Eye.tsx, ui/iris.ts). */
  private val STUDY = listOf("#6f7dff", "#8f9aff", "#b8c0ff")
  private val WASTE = listOf("#ff4a26", "#ff6b4d", "#ff9a7c")
  private val REST = listOf("#4fc98a", "#7fe0a8", "#b9f2d0")
  private val OTHER = listOf("#8a78a6", "#a08bb5", "#bfaed0")
  /** The round tips of time-wasters: light, so they show without any colour too. */
  private const val TIP = "#ffd9cc"

  private class PathPen : Iris.Pen {
    val path = Path()
    override fun to(x: Double, y: Double) = path.moveTo(x.toFloat(), y.toFloat())
    override fun line(x: Double, y: Double) = path.lineTo(x.toFloat(), y.toFloat())
    override fun curve(x1: Double, y1: Double, x: Double, y: Double) = path.quadTo(x1.toFloat(), y1.toFloat(), x.toFloat(), y.toFloat())
    override fun close() = path.close()
  }
  private fun fill(color: String, alpha: Float = 1f) = Paint(Paint.ANTI_ALIAS_FLAG).apply { this.color = Color.parseColor(color); this.alpha = (alpha * 255).toInt() }
  private fun picture(px: Int, draw: (Canvas) -> Unit): Bitmap = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888).also { val g = Canvas(it); g.translate(px / 2f, px / 2f); g.scale(px / 2f / R, px / 2f / R); draw(g) }

  /** The day in threads on dark glass, without the pupil. `pupil`: where they start, when it isn't the usual size. */
  fun day(g: Canvas, day: EyeDay, hairs: Int = 7, every: Int = 1, pupil: Float = PUPIL) {
    val e = Iris.draw(day.pieces, day.upto, pupil + R * 0.02, OUT.toDouble(), every, hairs) { PathPen() }
    g.drawCircle(0f, 0f, R, fill(RIM))
    g.drawCircle(0f, 0f, OUT, Paint(Paint.ANTI_ALIAS_FLAG).apply { shader = RadialGradient(0f, 0f, OUT, intArrayOf(Color.parseColor("#352a69"), Color.parseColor("#231a4a")), floatArrayOf(pupil / OUT, 1f), Shader.TileMode.CLAMP) })
    g.drawPath(e.idle.path, fill("#9d92d8", 0.42f))
    for ((threads, tones) in listOf(Pair(e.other, OTHER), Pair(e.rest, REST), Pair(e.study, STUDY), Pair(e.waste, WASTE))) {
      // Other use is the background of the day: there, but quiet.
      val layer = if (tones === OTHER) g.saveLayerAlpha(-R, -R, R, R, 128) else g.save()
      g.drawPath(threads.under.path, fill(tones[0], 0.45f))
      threads.tones.forEachIndexed { i, t -> g.drawPath(t.path, fill(tones[i])) }
      g.restoreToCount(layer)
    }
    g.drawPath(e.ring.path, fill("#d6ccf5", 0.62f))
    g.drawCircle(0f, 0f, OUT + 0.5f, Paint(Paint.ANTI_ALIAS_FLAG).apply { shader = RadialGradient(0f, 0f, OUT + 1, intArrayOf(0x00120b1f, 0x00120b1f, 0xd9120b1f.toInt()), floatArrayOf(0f, 0.84f, 1f), Shader.TileMode.CLAMP) })
    g.drawPath(e.tips.path, fill(TIP))
  }
  fun dayPicture(px: Int, day: EyeDay) = picture(px) { day(it, day) }

  /** The yellow and black spiral: Mirror's sign for a feed that has you. It turns, and comes to rest. */
  fun spiralPicture(px: Int) = picture(px) { g ->
    g.drawCircle(0f, 0f, R, fill(RIM))
    val disc = Paint(Paint.ANTI_ALIAS_FLAG)
    val layer = g.saveLayer(-R, -R, R, R, disc)
    g.drawCircle(0f, 0f, OUT, fill("#ffd447"))
    val d = Path()
    val far = OUT * 1.16f
    for (i in 0..340) { val a = i * 0.1; val q = i / 340f * far; val x = (cos(a) * q).toFloat(); val y = (sin(a) * q).toFloat(); if (i == 0) d.moveTo(x, y) else d.lineTo(x, y) }
    g.drawPath(d, fill("#17101f").apply { style = Paint.Style.STROKE; strokeWidth = OUT * 0.115f; strokeJoin = Paint.Join.ROUND; xfermode = PorterDuffXfermode(PorterDuff.Mode.SRC_ATOP) })
    g.restoreToCount(layer)
  }

  /** Road safety: a stop light where the iris would be. */
  fun stopPicture(px: Int) = picture(px) { g ->
    g.drawCircle(0f, 0f, R, fill(RIM))
    g.drawCircle(0f, 0f, OUT, Paint(Paint.ANTI_ALIAS_FLAG).apply { shader = RadialGradient(0f, -OUT * 0.2f, OUT * 1.15f, intArrayOf(Color.parseColor("#ff9a7c"), Color.parseColor("#ff2d0a"), Color.parseColor("#8f1200")), floatArrayOf(0f, 0.5f, 1f), Shader.TileMode.CLAMP) })
    // The lens of a real lamp: rings that catch the light.
    for (i in 1..6) g.drawCircle(0f, 0f, OUT * (0.36f + i * 0.1f), fill("#ffd0c0", 0.22f).apply { style = Paint.Style.STROKE; strokeWidth = 2.6f })
  }
}
