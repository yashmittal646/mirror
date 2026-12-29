package app.mirror.nativemod

import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import android.os.PowerManager
import org.json.JSONArray
import org.json.JSONObject

/**
 * Studying off-screen: the phone's copy of shared/src/offstudy.ts (checked by shared/offstudy-vectors.json), and the
 * phone's part. One session on all your devices; each device records only its own pauses (a time-waster in front,
 * another app for 2+ minutes, study on screen), and the device that started it credits the minutes once it ends.
 */
object OffStudy {
  const val OTHER = 120_000L; const val LONG = 1_200_000L; const val FIRST = 5_400_000L; const val EVERY = 3_600_000L
  const val ANSWER = 600_000L; const val STALE = 600_000L; const val MAX_GAPS = 40
  const val LATE_ASK = 10_800_000L; private const val DAY = 86_400_000L

  data class Gap(val from: Long, val to: Long?, val why: String)
  data class Session(val since: Long, val by: String, val auto: Boolean = false, val endedAt: Long? = null, val okAt: Long? = null)
  data class Note(val d: String, val s: Session, val gaps: List<Gap>, val at: Long)
  data class State(val s: Session, val running: Boolean, val paused: String?, val endAt: Long?, val why: String?, val min: Int, val askAt: Long?)

  fun merge(a: Session?, b: Session?): Session? {
    if (a == null || b == null) return a ?: b
    if (a.since != b.since) return if (a.since > b.since) a else b
    val ended = listOfNotNull(a.endedAt, b.endedAt).minOrNull()
    val ok = listOfNotNull(a.okAt, b.okAt).maxOrNull()
    return Session(a.since, a.by, a.auto || b.auto, ended, ok)
  }

  private fun dayEnd(t: Long): Long = java.util.Calendar.getInstance().apply {
    timeInMillis = t; if (get(java.util.Calendar.HOUR_OF_DAY) < 4) add(java.util.Calendar.DATE, -1)
    set(java.util.Calendar.HOUR_OF_DAY, 4); set(java.util.Calendar.MINUTE, 0); set(java.util.Calendar.SECOND, 0); set(java.util.Calendar.MILLISECOND, 0)
    add(java.util.Calendar.DATE, 1)
  }.timeInMillis

  private class Span(val from: Long, val to: Long, val why: String, val open: Boolean)
  private class Run(var from: Long, var to: Long)

  fun state(notes: List<Note>, breaks: List<Pair<Long, Long>>, now: Long): State? {
    val s = notes.fold(null as Session?) { a, n -> merge(a, n.s) } ?: return null
    val mine = notes.filter { it.s.since == s.since }
    val spans = mutableListOf<Span>()
    for (n in mine) for (g in n.gaps) {
      val end = g.to ?: if (now - n.at > STALE) n.at + STALE else now
      if (end > g.from) spans.add(Span(g.from, end, g.why, g.to == null && end == now))
    }
    for ((from, to) in breaks) if (to > s.since && from < now) spans.add(Span(from, minOf(to, now), "break", from <= now && now < to))
    spans.sortBy { it.from }
    fun mergeRuns(list: List<Span>): List<Run> {
      val out = mutableListOf<Run>()
      for (g in list) {
        val from = maxOf(g.from, s.since)
        if (g.to <= from) continue
        val last = out.lastOrNull()
        if (last != null && from <= last.to) last.to = maxOf(last.to, g.to) else out.add(Run(from, g.to))
      }
      return out
    }
    val merged = mergeRuns(spans)
    val long = mergeRuns(spans.filter { it.why != "break" && it.why != "measured" }).firstOrNull { it.to - it.from >= LONG }
    val ends = mutableListOf(Pair(dayEnd(s.since), "day"))
    if (s.endedAt != null) ends.add(Pair(maxOf(s.since, s.endedAt), "stopped"))
    if (long != null) ends.add(Pair(long.from, "paused"))
    var askAt: Long? = null
    if (s.auto) {
      mine.flatMap { it.gaps }.filter { it.why == "away" }.minByOrNull { it.from }?.let { ends.add(Pair(maxOf(s.since, it.from), "camera")) }
      val last = (listOf(s.since) + mine.filter { it.d == s.by }.map { it.at }).max()
      if (now - last > STALE) ends.add(Pair(last, "camera"))
    } else {
      askAt = if (s.okAt != null && s.okAt > s.since) s.okAt + EVERY else s.since + FIRST
      if (now >= askAt + ANSWER) ends.add(Pair(askAt, "unanswered"))
    }
    val first = ends.filter { it.first <= now }.minByOrNull { it.first }
    val until = first?.first ?: now
    var ms = maxOf(0L, until - s.since)
    for (m in merged) ms -= maxOf(0L, minOf(m.to, until) - maxOf(m.from, s.since))
    val running = first == null
    val cover = if (running) spans.filter { it.open || (it.from <= now && now < it.to) } else emptyList()
    val paused = listOf("waste", "other", "measured", "away", "break").firstOrNull { w -> cover.any { it.why == w } }
    return State(s, running, paused, first?.first, first?.second, (maxOf(0L, ms) / 60_000).toInt(), if (running) askAt else null)
  }

  private fun addGap(g: List<Gap>, from: Long, why: String) = if (g.any { it.to == null && it.why == why }) g else (g + Gap(from, null, why)).takeLast(MAX_GAPS)
  private fun closeGap(g: List<Gap>, at: Long, why: String) = g.map { if (it.to == null && it.why == why) it.copy(to = maxOf(it.from, at)) else it }
  fun closeAll(g: List<Gap>, at: Long) = g.map { if (it.to == null) it.copy(to = maxOf(it.from, at)) else it }
  /** Like offTrack: a time-waster pauses at once, study on screen is measured study, anything else pauses after 2 minutes. */
  fun track(gaps: List<Gap>, kind: String?, now: Long, otherSince: Long): List<Gap> {
    var g = gaps
    for ((k, why) in listOf("waste" to "waste", "study" to "measured", "other" to "other")) if (kind != k) g = closeGap(g, now, why)
    if (kind == "waste") g = addGap(g, now, "waste")
    if (kind == "study") g = addGap(g, now, "measured")
    if (kind == "other" && now - otherSince >= OTHER) g = addGap(g, otherSince, "other")
    return g
  }

  /** What the phone has added so far for a session it started. */
  data class Paid(val since: Long, val min: Int)
  /** Minutes to add now for an ended session, or to take back when another device's pause or stop arrived later (offDue in offstudy.ts). */
  fun due(st: State?, paid: Paid?, now: Long): Int {
    val end = st?.endAt ?: return 0
    if (paid?.since != st.s.since) return st.min
    return if (now < end + DAY) st.min - paid.min else 0
  }
  /** Running, or stopped only because nobody answered a question that can still be answered (offOpen in offstudy.ts). */
  fun open(st: State, now: Long): Boolean = st.running || (st.why == "unanswered" && st.s.endedAt == null && now - st.endAt!! < LATE_ASK)
  /** When "Still studying?" was due, or null: not yet, or too late to ask (offAsk in offstudy.ts). */
  fun askDue(st: State, now: Long): Long? = (if (st.running) st.askAt else st.endAt)?.takeIf { open(st, now) && now >= it }
  fun question(st: State): String = if (st.running) "Your off-screen study timer has run ${st.min} minutes. With no answer in 10 minutes it stops at this point."
    else "Your off-screen study timer stopped at ${st.min} minutes, because nobody answered. Press Still studying to count the time since."
  /** What the others last said about the session of `since`, heard now or kept from before (keepNotes in offstudy.ts). */
  fun keep(kept: List<Note>, heard: List<Note>, since: Long): List<Note> =
    (heard + kept.filter { k -> heard.none { it.d == k.d && it.s.since == since } }).filter { it.s.since == since }

  // ---- JSON, the same shape as the live notes' offStudy -------------------------------------------
  private fun JSONObject.long(k: String): Long? = if (has(k) && !isNull(k)) getLong(k) else null
  fun session(j: JSONObject?): Session? = j?.takeIf { it.has("since") && it.has("by") }?.let { Session(it.getLong("since"), it.getString("by"), it.optBoolean("auto"), it.long("endedAt"), it.long("okAt")) }
  fun json(s: Session): JSONObject = JSONObject().put("since", s.since).put("by", s.by).apply { if (s.auto) put("auto", true); s.endedAt?.let { put("endedAt", it) }; s.okAt?.let { put("okAt", it) } }
  fun gaps(a: JSONArray?): List<Gap> = if (a == null) emptyList() else (0 until a.length()).mapNotNull { a.optJSONArray(it) }.filter { it.length() == 3 && it.optString(2) in setOf("waste", "other", "measured", "away") }
    .map { Gap(it.getLong(0), if (it.isNull(1)) null else it.getLong(1), it.getString(2)) }
  fun gapsJson(g: List<Gap>) = JSONArray(g.map { JSONArray().put(it.from).put(it.to ?: JSONObject.NULL).put(it.why) })
  fun note(j: JSONObject?): Note? {
    val s = session(j?.optJSONObject("s")) ?: return null
    val d = j!!.optString("d").takeIf { it in setOf("browser", "desktop", "phone") } ?: return null
    return Note(d, s, gaps(j.optJSONArray("gaps")), j.optLong("at"))
  }
  fun noteJson(n: Note): JSONObject = JSONObject().put("d", n.d).put("s", json(n.s)).put("gaps", gapsJson(n.gaps)).put("at", n.at)

  // ---- The phone's part ------------------------------------------------------------------------
  private fun prefs(c: Context) = WatchService.prefs(c)
  private fun saved(c: Context) = JSONObject(prefs(c).getString("off", "{}")!!)
  private fun save(c: Context, j: JSONObject) = prefs(c).edit().putString("off", j.toString()).apply()
  private fun list(a: JSONArray?): List<Note> = if (a == null) emptyList() else (0 until a.length()).mapNotNull { note(a.optJSONObject(it)) }
  private fun list(n: List<Note>) = JSONArray(n.map { noteJson(it) })
  /** Whether the session was started on this phone: only then are its minutes added here. Before 0.3.0 it kept no note of that. */
  private fun mine(j: JSONObject, s: Session) = if (j.has("mine")) j.getBoolean("mine") else s.by == "phone"
  /** This phone's note, plus what the others last said about the session. */
  fun notes(c: Context, now: Long = System.currentTimeMillis()): List<Note> {
    val j = saved(c)
    val mine = session(j.optJSONObject("s"))?.let { Note("phone", it, gaps(j.optJSONArray("gaps")), now) }
    return listOfNotNull(mine) + list(j.optJSONArray("others"))
  }
  fun now(c: Context): State? = state(notes(c), Breaks.all(c), System.currentTimeMillis())
  /** When the timer ran, for the evening question: those times are counted already. */
  fun rounds(c: Context): List<Pair<Long, Long>> {
    val a = saved(c).optJSONArray("rounds") ?: JSONArray()
    val st = now(c)
    return (0 until a.length()).map { a.getJSONArray(it).let { r -> Pair(r.getLong(0), r.getLong(1)) } }.filter { it.first != st?.s?.since } +
      listOfNotNull(st?.let { Pair(it.s.since, it.endAt ?: System.currentTimeMillis()) })
  }
  /** For the live note. A stop stays in it for a day, so a laptop that was closed still hears of it. */
  fun liveJson(c: Context): JSONObject? {
    val now = System.currentTimeMillis()
    val n = notes(c, now).firstOrNull { it.d == "phone" } ?: return null
    return if (now - (n.s.endedAt ?: now) < DAY) noteJson(n) else null
  }
  @Synchronized fun start(c: Context) {
    val now = System.currentTimeMillis()
    stop(c, now) // starting again ends the round before
    save(c, saved(c).put("s", json(Session(now, "phone"))).put("gaps", JSONArray()).put("others", JSONArray()).put("mine", true).put("other", 0).put("asked", 0))
  }
  /** Ends the session, unless it had ended before `at`, and adds its minutes. */
  @Synchronized fun stop(c: Context, at: Long = System.currentTimeMillis()) {
    val j = saved(c)
    val s = session(j.optJSONObject("s")) ?: return
    save(c, j.put("s", json(s.copy(endedAt = minOf(s.endedAt ?: at, at)))).put("gaps", gapsJson(closeAll(gaps(j.optJSONArray("gaps")), at))))
    save(c, saved(c).put("rounds", JSONArray(rounds(c).takeLast(20).map { JSONArray(listOf(it.first, it.second)) })))
    credit(c)
  }
  /** "Still studying": the time since the question counts too. Hours later it can't: you're studying now, so a new round starts. */
  @Synchronized fun ok(c: Context) {
    val t = System.currentTimeMillis()
    if (now(c)?.let { open(it, t) } != true) return start(c)
    val j = saved(c)
    session(j.optJSONObject("s"))?.let { save(c, j.put("s", json(it.copy(okAt = t)))) }
  }
  /** From your other devices' live notes: their pauses, and the newest session. */
  @Synchronized fun learn(c: Context, live: List<JSONObject>) {
    val heard = live.filter { it.optString("device") != "phone" }.mapNotNull { note(it.optJSONObject("offStudy")) }
    val mine = session(saved(c).optJSONObject("s"))
    val m = heard.fold(mine) { a, n -> merge(a, n.s) } ?: return
    if (mine != null && m.since != mine.since) {
      // Started again on another device: the round before had ended by then, whether or not this phone heard of it.
      saved(c).let { save(c, it.put("others", list(keep(list(it.optJSONArray("others")), heard, mine.since)))) }
      stop(c, m.since)
    }
    val j = saved(c)
    if (m.since != mine?.since) j.put("gaps", JSONArray()).put("other", 0).put("asked", 0).put("mine", false)
    save(c, j.put("s", json(m)).put("others", list(keep(list(j.optJSONArray("others")), heard, m.since))))
    credit(c)
  }
  /** Every few seconds: what's in front on the phone (null: screen off). */
  @Synchronized fun step(c: Context, kind: String?) {
    val j = saved(c)
    val now = System.currentTimeMillis()
    if (state(notes(c, now), Breaks.all(c), now)?.let { open(it, now) } != true) return
    // Asleep, switched off or closed since the last look: what was in front then ended there, not now.
    val last = j.optLong("looked")
    val slept = last > 0 && now - last > 180_000
    val other = if (kind == "other") j.optLong("other").takeIf { it > 0 && !slept } ?: now else 0L
    val before = gaps(j.optJSONArray("gaps"))
    val after = track(if (slept) closeAll(before, last) else before, kind, now, other)
    j.put("other", other).put("looked", now)
    if (after != before) j.put("gaps", gapsJson(after))
    save(c, j)
  }
  /** Minutes credited per day on this phone, added to its study minutes (data.ts). */
  fun days(c: Context): JSONObject = saved(c).optJSONObject("days") ?: JSONObject()
  fun today(c: Context): Int = days(c).optInt(WatchService.dayKey(System.currentTimeMillis()))
  /** "+ Add off-screen study": 15-minute steps, at most 12 hours a day, never more than the day's time off the phone. */
  @Synchronized fun add(c: Context, yesterday: Boolean, min: Int, screenMin: Int): Int {
    val day = WatchService.dayKey(System.currentTimeMillis() - if (yesterday) 86_400_000L else 0L)
    val j = saved(c)
    val d = j.optJSONObject("days") ?: JSONObject()
    val already = d.optInt(day)
    val room = minOf(min, 720 - already, 1440 - screenMin - already)
    val add = maxOf(0, room / 15 * 15)
    if (add > 0) save(c, j.put("days", d.put(day, already + add)))
    return add
  }
  /**
   * Once the session has ended: adds its minutes to its day, or puts them right after news from another device (due). Called when it
   * ends, every minute by the watcher, and when the app counts, for a phone with reminders off.
   */
  @Synchronized fun credit(c: Context) {
    val j = saved(c)
    val s = session(j.optJSONObject("s")) ?: return
    val paid = j.optJSONObject("paid")?.let { Paid(it.getLong("since"), it.getInt("min")) }
    // Before 0.3.0: a list of the sessions already added.
    val before = j.optJSONArray("credited")?.let { a -> (0 until a.length()).any { a.getLong(it) == s.since } } ?: false
    if (!mine(j, s) || (paid == null && before)) return
    val now = System.currentTimeMillis()
    val st = state(notes(c, now), Breaks.all(c), now)
    if (st?.endAt == null) return
    val due = due(st, paid, now)
    if (due == 0 && paid?.since == s.since) return
    val day = WatchService.dayKey(s.since)
    val d = j.optJSONObject("days") ?: JSONObject()
    if (due != 0) j.put("days", d.put(day, maxOf(0, d.optInt(day) + due)))
    save(c, j.put("paid", JSONObject().put("since", s.since).put("min", st.min)))
  }
  /** Every minute: add an ended session, ask "Still studying?", and say when a long pause ended it. */
  @Synchronized fun minute(c: Context) {
    credit(c)
    val st = now(c) ?: return
    val j = saved(c)
    if (!mine(j, st.s)) return
    val now = System.currentTimeMillis()
    val due = askDue(st, now)
    if (due != null && j.optLong("asked") != due) {
      save(c, j.put("asked", due))
      ask(c, st)
    } else if (!st.running && st.why == "paused" && j.optLong("told") != st.s.since && now - st.endAt!! < 30 * 60_000) {
      save(c, j.put("told", st.s.since))
      tell(c, "Back to studying?", "Your off-screen study stopped after a 20-minute pause (${st.min} min counted). Start it again in Mirror when you're back.")
    }
  }
  private fun ask(c: Context, st: State) {
    val text = question(st)
    if (c.getSystemService(PowerManager::class.java).isInteractive && Card.show(c, "Still studying?", text, null, null, false,
        choices = listOf(Card.Choice("Still studying", true, false) { ok(c) }, Card.Choice(if (st.running) "Stop" else "Leave it", false, false) { stop(c) }), look = "break", mood = "calm") {}) return
    tell(c, "Still studying?", "$text Open Mirror to answer.")
  }
  private fun tell(c: Context, title: String, text: String) {
    val i = c.packageManager.getLaunchIntentForPackage(c.packageName)
    val open = android.app.PendingIntent.getActivity(c, 7, i, android.app.PendingIntent.FLAG_IMMUTABLE or android.app.PendingIntent.FLAG_UPDATE_CURRENT)
    val words = worded(c, text)
    c.getSystemService(NotificationManager::class.java).notify(7307, Notification.Builder(c, "nudge").setSmallIcon(R.drawable.mirror_eye).setContentTitle(worded(c, title)).setContentText(words)
      .setStyle(Notification.BigTextStyle().bigText(words)).setContentIntent(open).setAutoCancel(true).build())
  }
}
