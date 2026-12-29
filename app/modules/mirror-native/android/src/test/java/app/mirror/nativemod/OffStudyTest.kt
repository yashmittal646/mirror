package app.mirror.nativemod

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File
import java.util.TimeZone

/** The phone must judge off-screen study exactly like shared/src/offstudy.ts: the same cases, from shared/offstudy-vectors.json. */
class OffStudyTest {
  private fun shared(name: String): String {
    var d: File? = File("").absoluteFile
    while (d != null && !File(d, "shared/$name").exists()) d = d.parentFile
    return File(d, "shared/$name").readText()
  }

  @Test fun sameAsShared() {
    // The vectors were made in India's time (the day starts at 04:00 local).
    TimeZone.setDefault(TimeZone.getTimeZone("Asia/Kolkata"))
    val cases = JSONObject(shared("offstudy-vectors.json")).getJSONArray("cases")
    for (i in 0 until cases.length()) {
      val c = cases.getJSONObject(i)
      val notes = c.getJSONArray("notes").let { a -> (0 until a.length()).map { OffStudy.note(a.getJSONObject(it))!! } }
      val breaks = c.getJSONArray("breaks").let { a -> (0 until a.length()).map { a.getJSONArray(it).let { b -> Pair(b.getLong(0), b.getLong(1)) } } }
      val st = OffStudy.state(notes, breaks, c.getLong("now"))!!
      val e = c.getJSONObject("expect")
      val got = JSONObject().put("s", OffStudy.json(st.s)).put("running", st.running).put("paused", st.paused ?: JSONObject.NULL).put("endAt", st.endAt ?: JSONObject.NULL)
        .put("why", st.why ?: JSONObject.NULL).put("min", st.min).put("askAt", st.askAt ?: JSONObject.NULL)
      for (k in e.keys()) if (k == "s") { val es = e.getJSONObject("s"); val gs = got.getJSONObject("s"); assertEquals("case $i, s", es.keys().asSequence().toSet(), gs.keys().asSequence().toSet()); for (sk in es.keys()) assertEquals("case $i, s.$sk", es.get(sk).toString(), gs.get(sk).toString()) }
        else assertEquals("case $i, $k", e.get(k).toString(), got.get(k).toString())
    }
  }

  @Test fun ownPauses() {
    var g = OffStudy.track(emptyList(), "waste", 0, 0)
    g = OffStudy.track(g, "other", 60_000, 60_000)
    assertEquals(listOf(OffStudy.Gap(0, 60_000, "waste")), g)
    g = OffStudy.track(g, "other", 180_000, 60_000)
    assertEquals(OffStudy.Gap(60_000, null, "other"), g.last())
    assertEquals(true, OffStudy.track(g, null, 200_000, 0).all { it.to != null })
  }

  /** The same cases as offstudy.test.ts: minutes count at once, and are put right by what another device says later. */
  @Test fun minutesCountAtOnce() {
    TimeZone.setDefault(TimeZone.getTimeZone("Asia/Kolkata"))
    fun at(h: Int, m: Int = 0) = java.util.GregorianCalendar(2026, 11, 14, h, m).timeInMillis
    val s = OffStudy.Session(at(10), "phone")
    fun state(s: OffStudy.Session, now: Long, vararg more: OffStudy.Note) = OffStudy.state(listOf(OffStudy.Note("phone", s, emptyList(), now)) + more, emptyList(), now)!!
    val ended = state(s.copy(endedAt = at(11)), at(11))
    assertEquals(60, OffStudy.due(ended, null, at(11)))
    assertEquals(0, OffStudy.due(ended, OffStudy.Paid(at(10), 60), at(11, 5)))
    assertEquals(60, OffStudy.due(ended, OffStudy.Paid(at(9), 25), at(11)))
    val laptop = OffStudy.Note("browser", s, listOf(OffStudy.Gap(at(10, 20), at(10, 35), "waste")), at(11, 5))
    val paused = state(s.copy(endedAt = at(11)), at(11, 5), laptop)
    assertEquals(-15, OffStudy.due(paused, OffStudy.Paid(at(10), 60), at(11, 5)))
    assertEquals(0, OffStudy.due(paused, OffStudy.Paid(at(10), 60), at(11) + 25 * 3_600_000L))
    assertEquals(0, OffStudy.due(state(s, at(11)), null, at(11)))
    val late = state(s.copy(okAt = at(11, 45), endedAt = at(12, 30)), at(12, 30))
    assertEquals(90, OffStudy.due(state(s, at(11, 45)), null, at(11, 45)))
    assertEquals(60, OffStudy.due(late, OffStudy.Paid(at(10), 90), at(12, 30)))
    // "Still studying?": at its time, or in the hours after if the phone slept through it.
    assertEquals(null, OffStudy.askDue(state(s, at(11, 29)), at(11, 29)))
    assertEquals(at(11, 30), OffStudy.askDue(state(s, at(11, 31)), at(11, 31)))
    assertEquals(at(11, 30), OffStudy.askDue(state(s, at(12, 40)), at(12, 40)))
    assertEquals(null, OffStudy.askDue(state(s, at(14, 40)), at(14, 40)))
    assertEquals(null, OffStudy.askDue(state(s.copy(endedAt = at(12)), at(12)), at(12)))
    // What the laptop said about a round is kept when its note moves on to the next.
    val next = OffStudy.Note("browser", OffStudy.Session(at(11, 5), "browser"), emptyList(), at(11, 6))
    assertEquals(listOf(laptop), OffStudy.keep(listOf(laptop), listOf(next), at(10)))
    assertEquals(listOf(next), OffStudy.keep(listOf(laptop), listOf(next), at(11, 5)))
  }
}
