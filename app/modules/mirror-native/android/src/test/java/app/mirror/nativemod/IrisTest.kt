package app.mirror.nativemod

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

/** The nudge and the widget must draw the same eye as the app and the laptop: shared/iris-vectors.json. */
class IrisTest {
  private val shared: File = generateSequence(File("").absoluteFile) { it.parentFile }.first { File(it, "shared/iris-vectors.json").exists() }.let { File(it, "shared") }
  private val vectors = JSONObject(File(shared, "iris-vectors.json").readText())

  /** Writes the same path text as shared/src/iris.ts. */
  private class Text : Iris.Pen {
    val out = StringBuilder()
    private fun n(v: Double): String { val r = Math.round(v * 10); return if (r % 10 == 0L) "${r / 10}" else "${if (r < 0) "-" else ""}${Math.abs(r) / 10}.${Math.abs(r) % 10}" }
    override fun to(x: Double, y: Double) { out.append("M${n(x)} ${n(y)}") }
    override fun line(x: Double, y: Double) { out.append("L${n(x)} ${n(y)}") }
    override fun curve(x1: Double, y1: Double, x: Double, y: Double) { out.append("Q${n(x1)} ${n(y1)} ${n(x)} ${n(y)}") }
    override fun close() { out.append("Z") }
  }
  private fun pieces(j: JSONObject) = List(Iris.PIECES) { i -> j.optJSONArray("$i")?.let { Iris.Piece(it.getDouble(0), it.getDouble(1), it.getDouble(2), it.getDouble(3)) } ?: Iris.Piece() }

  @Test fun theSameThreads() {
    val eyes = vectors.getJSONArray("eyes")
    for (i in 0 until eyes.length()) {
      val e = eyes.getJSONObject(i)
      val s = Iris.draw(pieces(e.getJSONObject("pieces")), e.getInt("upto"), e.getDouble("inner"), e.getDouble("outer"), e.getInt("every"), e.getInt("hairs"), e.getDouble("twist")) { Text() }
      val all = (listOf(s.study, s.waste, s.rest, s.other).flatMap { listOf(it.under) + it.tones } + s.tips + s.idle + s.ring).joinToString("|") { it.out }
      assertEquals("eye $i", e.getString("start"), all.take(160))
      assertEquals("eye $i", e.getInt("length"), all.length)
      var h = 0x811c9dc5.toInt()
      for (c in all) h = (h xor c.code) * 0x01000193
      assertEquals("eye $i", e.getInt("hash"), h)
    }
  }

  @Test fun theSameMinutes() {
    val phone = JSONObject(File(shared, "phone-apps.json").readText())
    val days = vectors.getJSONArray("days")
    for (i in 0 until days.length()) {
      val d = days.getJSONObject(i)
      val spans = d.getJSONArray("spans").let { a -> (0 until a.length()).map { a.getJSONObject(it) }.map { Span(it.getString("pkg"), it.getLong("start"), it.getLong("end")) } }
      val kinds = Apps(phone, JSONObject("""{"com.instagram.android":"social"}"""), d.getJSONObject("rules"))
      val got = Iris.pieces(spans, d.getLong("from"), d.getLong("to")) { kinds.kind(it, null).kind }
      pieces(d.getJSONObject("pieces")).forEachIndexed { k, p -> assertEquals("day $i, piece $k", listOf(p.study, p.waste, p.rest, p.other), listOf(got[k].study, got[k].waste, got[k].rest, got[k].other)) }
    }
  }

  @Test fun theSameColours() {
    val skins = vectors.getJSONObject("skins")
    for (mood in skins.keys()) for ((time, dark) in listOf(Pair("day", false), Pair("night", true))) {
      val want = skins.getJSONObject(mood).getJSONObject(time)
      val got = Skin.of(mood, dark)
      assertEquals("$mood $time", listOf("lid", "crease", "soft", "text", "dim", "white", "shade").map { want.getString(it) }, listOf(got.lid, got.crease, got.soft, got.text, got.dim, got.white, got.shade))
    }
    val moods = vectors.getJSONArray("moods")
    for (i in 0 until moods.length()) { val m = moods.getJSONArray(i); assertEquals(m.getString(2), Skin.mood(m.getDouble(0), m.getDouble(1))) }
  }
  @Test fun theSameWords() {
    val plain = vectors.getJSONArray("plainly")
    for (i in 0 until plain.length()) assertEquals(plain.getJSONArray(i).getString(1), plainly(plain.getJSONArray(i).getString(0)))
    val heads = vectors.getJSONArray("headlines")
    for (i in 0 until heads.length()) { val h = heads.getJSONArray(i); assertEquals("$h", h.getString(4), headline(h.getDouble(0), h.getDouble(1), h.getDouble(2), h.getInt(3))) }
  }
  @Test fun theSameTimes() {
    val said = vectors.getJSONArray("said")
    for (i in 0 until said.length()) assertEquals(said.getJSONArray(i).getString(1), said(said.getJSONArray(i).getString(0)))
    val buttons = vectors.getJSONArray("buttons")
    for (i in 0 until buttons.length()) assertEquals(buttons.getJSONArray(i).getString(1), buttonName(buttons.getJSONArray(i).getString(0)))
    val minutes = listOf(0.2, 1.0, 45.0, 59.7, 66.0, 120.0)
    assertEquals(listOf("0 minutes", "1 minute", "45 minutes", "1 hour", "1 hour 6 minutes", "2 hours"), minutes.map { EyeWidget.spoken(it) })
    assertEquals(listOf("0m", "1m", "45m", "1h", "1h 6m", "2h"), minutes.map { EyeWidget.hm(it) })
  }
}
