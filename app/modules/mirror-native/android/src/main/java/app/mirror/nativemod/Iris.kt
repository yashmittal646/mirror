package app.mirror.nativemod

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin

/**
 * The day drawn as an iris, for what Android draws itself: the reminders and the home-screen widget. The same
 * threads as shared/src/iris.ts and the same ten-minute pieces as dayPieces in shared/src/phone.ts, checked against
 * shared/iris-vectors.json. No Android classes here, so it is tested in plain JVM tests.
 */
object Iris {
  const val PIECES = 144
  private const val PIECE_MS = 10 * 60_000L

  /** Ten minutes: how many went to what. */
  class Piece(var study: Double = 0.0, var waste: Double = 0.0, var rest: Double = 0.0, var other: Double = 0.0)

  /** `kind`: what a span counts as ("study", "waste", or anything else). No app names come out. */
  fun pieces(spans: List<Span>, from: Long, to: Long, kind: (String) -> String): List<Piece> {
    val out = List(PIECES) { Piece() }
    for (s in spans) {
      val k = kind(s.pkg)
      var t = max(s.start, from)
      val end = min(s.end, to)
      while (t < end) {
        val i = ((t - from) / PIECE_MS).toInt()
        val p = out.getOrNull(i) ?: break // a 25-hour day, when the clocks change
        val stop = min(end, from + (i + 1) * PIECE_MS)
        val m = (stop - t) / 60_000.0
        when { k == "study" -> p.study += m; k == "waste" -> p.waste += m; s.pkg.endsWith("#break") -> p.rest += m; else -> p.other += m }
        t = stop
      }
    }
    return out
  }

  /** What draws a thread: an Android Path, or text in the tests. */
  interface Pen { fun to(x: Double, y: Double); fun line(x: Double, y: Double); fun curve(x1: Double, y1: Double, x: Double, y: Double); fun close() }
  class Threads<P : Pen>(pen: () -> P) { val under = pen(); val tones = List(3) { pen() } }
  class Eye<P : Pen>(pen: () -> P) { val study = Threads(pen); val waste = Threads(pen); val rest = Threads(pen); val other = Threads(pen); /** A round tip on every tuft of time-wasters. */ val tips = pen(); val idle = pen(); val ring = pen() }

  private const val SLOT = 2 * PI / PIECES
  /** Radians clockwise from the top for an hour of the day: noon up, midnight down. */
  fun angle(hour: Double) = (hour - 12) / 24 * 2 * PI
  /** The same day always draws the same eye: chance with a fixed start. */
  private fun chance(seed: Int): () -> Double {
    var s = seed
    return { s += 0x6d2b79f5; var t = (s xor (s ushr 15)) * (s or 1); t = t xor (t + (t xor (t ushr 7)) * (t or 61)); ((t xor (t ushr 14)).toLong() and 0xffffffffL) / 4294967296.0 }
  }
  private fun thread(pen: Pen, from: Double, to: Double, a: Double, wide: Double, bend: Double, twist: Double, span: Double) {
    fun x(r: Double, at: Double) = sin(at) * r
    fun y(r: Double, at: Double) = -cos(at) * r
    if (twist == 0.0) {
      val m = from + (to - from) * 0.68
      pen.to(x(from, a - wide * 0.28), y(from, a - wide * 0.28))
      pen.curve(x(m, a - wide * 0.75 + bend), y(m, a - wide * 0.75 + bend), x(to, a + bend * 0.6), y(to, a + bend * 0.6))
      pen.curve(x(m, a + wide * 0.75 + bend), y(m, a + wide * 0.75 + bend), x(from, a + wide * 0.28), y(from, a + wide * 0.28))
      return pen.close()
    }
    val r = DoubleArray(5)
    val h = DoubleArray(5)
    val c = DoubleArray(5)
    for (i in 0..4) {
      val t = i / 4.0
      r[i] = from + (to - from) * t
      h[i] = wide * (if (t < 0.65) 0.28 + t * 0.35 else (0.5 * (1 - t)) / 0.35 + 0.02)
      c[i] = a + twist * max(0.0, (r[i] - from) / span).pow(1.25)
    }
    for (i in 0..4) if (i == 0) pen.to(x(r[0], c[0] - h[0]), y(r[0], c[0] - h[0])) else pen.line(x(r[i], c[i] - h[i]), y(r[i], c[i] - h[i]))
    for (i in 4 downTo 0) pen.line(x(r[i], c[i] + h[i]), y(r[i], c[i] + h[i]))
    pen.close()
  }

  /** A round bead, as four curves. */
  private fun bead(pen: Pen, x: Double, y: Double, r: Double) { pen.to(x, y - r); pen.curve(x + r, y - r, x + r, y); pen.curve(x + r, y + r, x, y + r); pen.curve(x - r, y + r, x - r, y); pen.curve(x - r, y - r, x, y - r); pen.close() }

  /** `upto`: nothing after this many pieces. `every`: pieces per tuft. `twist`: degrees the tips are dragged round. */
  fun <P : Pen> draw(pieces: List<Piece>, upto: Int, inner: Double, outer: Double, every: Int = 1, hairs: Int = 7, twist: Double = 0.0, pen: () -> P): Eye<P> {
    val out = Eye(pen)
    val span = outer - inner
    val slot = SLOT * every
    val turn = twist * PI / 180
    val faint = if (every > 1) 1 else 3
    var i = 0
    while (i < min(upto, PIECES)) {
      val dice = chance(i * 97 + 11)
      val start = angle(4 + i / 6.0)
      val sum = Piece()
      for (x in pieces.subList(i, min(i + every, pieces.size))) { sum.study += x.study; sum.waste += x.waste; sum.rest += x.rest; sum.other += x.other }
      for (j in 0 until faint) { val to = inner + span * (0.6 + dice() * 0.38); val a = start + (slot * (j + dice())) / faint; thread(out.idle, inner, to, a, SLOT * (if (every > 1) 0.35 else 0.09), (dice() - 0.5) * 0.028, turn, span) }
      val used = sum.study + sum.waste + sum.rest + sum.other
      if (used >= 0.2) {
        val full = max(0.16, min(1.0, used / (10.0 * every)))
        val mix = ArrayList<Pair<Threads<P>, Int>>()
        listOf(Pair(out.other, sum.other), Pair(out.study, sum.study), Pair(out.waste, sum.waste), Pair(out.rest, sum.rest)).forEachIndexed { k, (threads, m) ->
          if (m > 0) repeat(max(1, floor(hairs * m / used + 0.5).toInt())) { mix.add(Pair(threads, k)) }
        }
        val w = slot / mix.size
        mix.forEachIndexed { j, (threads, k) ->
          val reach = span * min(1.0, full * (if (full > 0.95) 0.86 + dice() * 0.14 else 0.92 + dice() * 0.13))
          val a = start + w * (j + 0.5) + (dice() - 0.5) * w * 0.5
          val tone = threads.tones[floor(dice() * 2.999).toInt()]
          val wide = w * (1.15 + dice() * 0.6)
          thread(tone, inner, inner + reach, a, wide, (dice() - 0.5) * 0.02, turn, span)
          if (j == 0 || mix[j - 1].second != k) {
            val last = mix.indexOfLast { it.second == k }
            val mid = start + w * (j + last + 1) * 0.5
            thread(threads.under, inner, inner + span * full * 0.86, mid, w * (last - j + 1) * 1.05, 0.0, turn, span)
            if (threads === out.waste) { val r = inner + span * full * 0.94; val c = mid + turn * ((r - inner) / span).pow(1.25); bead(out.tips, sin(c) * r, -cos(c) * r, min(span * 0.034, slot * r * 0.4)) }
          }
        }
      }
      i += every
    }
    val dice = chance(7)
    val ring = if (every > 1) 54 else 132
    for (n in 0 until ring) { val to = inner + span * (0.03 + dice() * dice() * 0.17); val a = ((n + dice()) / ring) * 2 * PI; thread(out.ring, inner * 0.96, to, a, ((2 * PI) / ring) * (0.5 + dice() * 0.5), 0.0, turn * 0.15, span) }
    return out
  }
}

/** The lids' colours: the same table as skinFor in shared/src/iris.ts, by day and by night. */
class Skin(val dark: Boolean, val lid: String, val crease: String, val soft: String, val text: String, val dim: String, val white: String, val shade: String) {
  companion object {
    private const val INK = "#17101f"
    private fun day(lid: String, crease: String, soft: String, dim: String, shade: String = crease) = Skin(false, lid, crease, soft, INK, dim, "#ffffff", shade)
    private fun night(glow: String) = Skin(true, INK, glow, "#342846", glow, "#b9a9c9", "#2a2036", "#0b0710")
    /** Mood: calm, close, over, rest or plain. */
    fun of(mood: String, dark: Boolean): Skin = when (mood) {
      "calm" -> if (dark) night("#bfeccb") else day("#bfeccb", "#86d39d", "#dff6e5", "#3d4a45")
      "close" -> if (dark) night("#ffd447") else day("#ffd447", "#f0a93c", "#ffe68a", "#4a3a1f")
      "over" -> if (dark) night("#ff6b4d") else day("#ff4a26", "#d63614", "#ff7d61", "#3a1216", "#ff9c85")
      "rest" -> if (dark) night("#ffb0d0") else day("#ffb0d0", "#f0699f", "#ffd3e5", "#5a2a40")
      else -> if (dark) night("#ffb0d0") else day("#ffe1ec", "#ffb0d0", "#ffffff", "#5b4352")
    }
    /** How today is going against the limit. */
    fun mood(waste: Double, limit: Double) = if (waste >= limit) "over" else if (waste >= limit * 0.6) "close" else "calm"
  }
}

/** The day against its limit in a few words, the same on the widget as in the app and Chrome (`headline` in shared/src/iris.ts). `hour`: of the clock. */
internal fun headline(waste: Double, study: Double, limit: Double, hour: Int): String {
  val used = waste / max(1.0, limit)
  return when {
    used >= 1.5 -> "Far past your limit"
    used >= 1 -> "Past your limit"
    used >= 0.85 -> "Close to your limit"
    used >= 0.6 -> "Most of your limit used"
    waste < 1 -> if (study >= 30) "A clear day so far" else if (hour in 4..11) "Good morning" else "Nothing wasted yet"
    else -> if (study >= 30 && study > waste * 2) "A good day so far" else "Doing fine"
  }
}

/** The phone's and Chrome's words for sentences shared with the Windows app: the same list as PLAIN in shared/src/iris.ts. */
private val PLAIN = listOf(
  "^(?:Taking a break|Doom-scrolling)\\?$" to "Still scrolling?",
  "^You've been scrolling for a while\\.(?: Taking a break\\?)?$" to "You've been on this for a while. Close it here, or take a break on purpose.",
  "^Hunched and scrolling$" to "Time to stretch?",
  "^You've been hunched and scrolling\\. Quick reset\\?$" to "You've been slouching over a feed for a while. Sit back, or stop here?",
  "^Daily limit reached$" to "That's your limit for today",
  "^Still locked$" to "Still closed",
  "^1 day in a row$" to "Within your limit yesterday",
  "^Yesterday you stayed within your daily limit\\. Keep it going today\\.$" to "Keep it going today.",
  "^Welcome back$" to "While you were away",
  "^Welcome back\\. You spent (.+) while you were away\\.$" to "You spent $1. This would add to it.",
  "^Studied off-screen today\\?$" to "Did you study from books today?",
  "^Your off-screen study timer has run (\\d+) minutes\\. With no answer in 10 minutes it stops at this point\\." to "$1 minutes on the study timer so far. If you don't answer in 10 minutes it stops here, and those minutes are kept.",
  "^Your off-screen study timer stopped at (\\d+) minutes, because nobody answered\\. Press Still studying to count the time since\\." to "The study timer stopped at $1 minutes, because nobody answered. If you studied on, press “Still studying” and the time since counts too.",
  "^Your off-screen study stopped after a 20-minute pause \\((\\d+) min counted\\)\\. Start it again (?:in Mirror|from Mirror's button) when you're back\\.$" to "The study timer stopped after a 20-minute pause, with $1 min counted. Start it again in Mirror when you're back.",
  " Open Mirror → How are you sitting → Set my good posture again, or press \"I'm sitting fine\"\\.$" to " Open Mirror, then You, then How you're sitting. Or press “I'm sitting fine”.",
  "^(.+) is closed until (.+)\\. Time-wasters count again from now\\.$" to "Your break ran out with $1 open, so it's shut until $2. You can turn this off in Mirror, under Reminders.",
  "^(.+) is locked until (.+)\\. Please close it\\.$" to "Your break ran out with $1 open. Please close it, and leave it closed until $2. You can turn this off in Mirror, under Reminders.",
  "^(.+) opens again at (.+)\\.$" to "Your break ran out while $1 was open, so it stays shut until $2. You can turn this off in Mirror, under Reminders.",
  "^(.+) on time-wasters today across your devices: that's (?:over )?your daily limit of (.+)\\. Anything more is over it\\.$" to "$1 on time-wasters today, on all your devices. Your limit is $2. Nothing is locked: you decide.",
  "^(.+) on time-wasters today: that's (?:over )?your daily limit of (.+)\\. Anything more is over it\\.$" to "$1 on time-wasters today. Your limit is $2. Nothing is locked: you decide.",
  "^How long do you want to play\\? .+$" to "How long do you want to play? No reminders until then. When time's up, games stay shut for an hour.",
  ", or take 5 more minutes to finish up\\.$" to ", or take 5 more minutes to finish up. Either way, games then stay shut for an hour.",
  "\\bare locked until\\b" to "stay shut until",
  "\\bdoom-scrolling\\b" to "long scrolling",
  "\\bwas associated with\\b" to "was linked with",
  "\\bThat's an association, not proof\\b" to "That's a link, not proof",
  "\\bnudge" to "reminder",
  "\\bNudge" to "Reminder",
  "\\b0 ?h 0?(\\d+) ?m(?:in)?\\b" to "$1 min",
  "\\b(\\d+) ?h 00 ?m(?:in)?\\b" to "$1h",
  "\\b(\\d+) ?h 0?(\\d+) ?m(?:in)?\\b" to "$1h $2m",
  "\\b1 min\\b" to "1 minute",
  "\\b(\\d+) min\\b" to "$1 minutes",
).map { (from, to) -> Regex(from) to to }
/** Buttons the phone and Chrome name more plainly (BUTTONS in shared/src/iris.ts). */
private val BUTTONS = mapOf("This is study" to "I'm studying", "Not for an hour" to "Mute for an hour")
internal fun buttonName(label: String): String = BUTTONS[label] ?: label
internal fun plainly(text: String): String = said(PLAIN.fold(text) { t, (from, to) -> from.replace(t, to) })

/** "23:05" inside a sentence as the phone and Chrome write it: 11:05 pm (`said` in shared/src/iris.ts). */
internal fun said(text: String): String = Regex("\\b([01]\\d|2[0-3]):([0-5]\\d)\\b(?![ \u00a0]?[ap]m\\b)").replace(text) { m -> val h = m.groupValues[1].toInt(); val min = m.groupValues[2]; "${if (h % 12 == 0) 12 else h % 12}${if (min == "00") "" else ":$min"} ${if (h < 12) "am" else "pm"}" }
  .replace(Regex("(\\d) ([ap]m)\\b"), "$1\u00a0$2")
