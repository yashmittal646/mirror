package app.mirror.nativemod

import android.content.Context
import org.json.JSONObject
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.File
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.hypot

/**
 * Where the roads are, checked on the phone. Maps come from OpenStreetMap in squares of about 5 km (Cloud.roadMap), so the
 * server learns only the square; your position stays in memory.
 * shortcut: squares are never refreshed and come from one free public server; host our own map if many people use this.
 */
object Roads {
  private const val SQUARE = 0.05
  /** From the middle of the road: half a road plus the footpath and the GPS error. */
  const val NEAR_M = 20.0
  private const val KEEP = 20
  private const val METRES = 111_320.0

  data class Square(val y: Int, val x: Int) {
    /** A little over the edge, so a road just across it counts. */
    val box get() = String.format(java.util.Locale.ROOT, "%.4f,%.4f,%.4f,%.4f", y * SQUARE - 0.0005, x * SQUARE - 0.0005, (y + 1) * SQUARE + 0.0005, (x + 1) * SQUARE + 0.0005)
  }
  data class Fix(val t: Long, val lat: Double, val lon: Double)

  fun square(lat: Double, lon: Double) = Square(floor(lat / SQUARE).toInt(), floor(lon / SQUARE).toInt())
  /** Roads with vehicles; no driveways, car-park lanes or tunnels. */
  fun query(s: Square) = "[out:json][timeout:90][bbox:${s.box}];" +
    "way[highway~\"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service)(_link)?$\"][service!~\"^(driveway|parking_aisle)$\"][tunnel!=yes];out skel geom;"

  /** Each road as lat, lon, lat, lon... in 1/100000 of a degree (about a metre). Throws on an incomplete answer. */
  fun parse(json: String): List<IntArray> {
    val j = JSONObject(json)
    if (j.has("remark")) throw IllegalStateException("Map server stopped early")
    val ways = j.getJSONArray("elements")
    return (0 until ways.length()).mapNotNull { w ->
      val g = ways.getJSONObject(w).optJSONArray("geometry") ?: return@mapNotNull null
      IntArray(g.length() * 2) { i -> Math.round(g.getJSONObject(i / 2).getDouble(if (i % 2 == 0) "lat" else "lon") * 1e5).toInt() }
    }
  }

  fun metres(a: Fix, b: Fix) = hypot((a.lat - b.lat) * METRES, (a.lon - b.lon) * METRES * cos(Math.toRadians(a.lat)))

  fun near(roads: List<IntArray>, f: Fix): Boolean {
    val kx = METRES * cos(Math.toRadians(f.lat)) / 1e5
    val ky = METRES / 1e5
    for (r in roads) for (i in 0 until r.size - 2 step 2) {
      // The road's two ends in metres from you, and the closest point between them.
      val ay = (r[i] - f.lat * 1e5) * ky; val ax = (r[i + 1] - f.lon * 1e5) * kx
      val dy = (r[i + 2] - r[i]) * ky; val dx = (r[i + 3] - r[i + 1]) * kx
      val len = dx * dx + dy * dy
      val t = if (len == 0.0) 0.0 else (-(ax * dx + ay * dy) / len).coerceIn(0.0, 1.0)
      if (hypot(ax + t * dx, ay + t * dy) <= NEAR_M) return true
    }
    return false
  }

  private fun recent(fixes: List<Fix>, now: Long) = fixes.takeLast(3).takeIf { it.size == 3 && now - it[0].t <= 12_000 }
  /** Really going somewhere (15 m in 12 to 30 seconds, not pacing a room), and the last three positions are at a road. */
  fun walkingOnRoad(fixes: List<Fix>, now: Long, near: (Fix) -> Boolean): Boolean {
    val last3 = recent(fixes, now) ?: return false
    return fixes.any { last3[2].t - it.t in 12_000..30_000 && metres(it, last3[2]) >= 15 } && last3.all(near)
  }
  fun leftRoad(fixes: List<Fix>, now: Long, near: (Fix) -> Boolean) = recent(fixes, now)?.none(near) ?: false

  private fun dir(c: Context) = File(c.filesDir, "roads")
  private fun file(c: Context, s: Square) = File(dir(c), "${s.y}_${s.x}")
  fun load(c: Context, s: Square): List<IntArray>? {
    val f = file(c, s)
    if (!f.exists()) return null
    return try { DataInputStream(f.inputStream().buffered()).use { d -> List(d.readInt()) { IntArray(d.readInt()) { d.readInt() } } } }
    catch (e: Exception) { f.delete(); null }
  }
  fun save(c: Context, s: Square, roads: List<IntArray>) {
    dir(c).mkdirs()
    val part = File(dir(c), "part")
    DataOutputStream(part.outputStream().buffered()).use { d -> d.writeInt(roads.size); for (r in roads) { d.writeInt(r.size); r.forEach(d::writeInt) } }
    part.renameTo(file(c, s))
    dir(c).listFiles()?.sortedByDescending { it.lastModified() }?.drop(KEEP)?.forEach { it.delete() }
  }
  fun forget(c: Context) { dir(c).deleteRecursively() }
}
