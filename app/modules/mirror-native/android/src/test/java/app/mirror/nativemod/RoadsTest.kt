package app.mirror.nativemod

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class RoadsTest {
  private val now = 1_000_000L
  private val m = 1 / 111_320.0 // a metre of latitude
  // An east-west road about 1.9 km long at 28.61 N.
  private val roads = Roads.parse("""{"elements":[{"type":"way","id":1,"geometry":[{"lat":28.61,"lon":77.20},{"lat":28.61,"lon":77.22}]}]}""")
  private fun at(north: Double, t: Long = now, lon: Double = 77.21) = Roads.Fix(t, 28.61 + north * m, lon)

  @Test fun nearIsMeasuredToTheRoadNotItsCorners() {
    assertEquals(true, Roads.near(roads, at(0.0)))
    assertEquals(true, Roads.near(roads, at(17.0)))
    assertEquals(false, Roads.near(roads, at(25.0)))
    assertEquals("past its end", false, Roads.near(roads, at(0.0, lon = 77.2204)))
    assertEquals("no roads here", false, Roads.near(emptyList(), at(0.0)))
  }
  /** A fix every 2 s for 20 s, `speed` m/s along the road, `north` metres off it. */
  private fun walk(speed: Double, north: Double = 5.0) = (10 downTo 0).map { at(north, now - it * 2_000L, 77.21 - it * 2 * speed * m / Math.cos(Math.toRadians(28.61))) }
  private val near = { f: Roads.Fix -> Roads.near(roads, f) }

  @Test fun warnsOnlyWhenGoingAlongARoad() {
    assertEquals(true, Roads.walkingOnRoad(walk(1.2), now, near))
    assertEquals("pacing a room beside the road", false, Roads.walkingOnRoad(walk(0.2), now, near))
    assertEquals("a park, 60 m from the road", false, Roads.walkingOnRoad(walk(1.2, 60.0), now, near))
    assertEquals("GPS lost", false, Roads.walkingOnRoad(walk(1.2), now + 15_000, near))
    assertEquals("no GPS indoors", false, Roads.walkingOnRoad(emptyList(), now, near))
  }
  @Test fun goesOnceYouLeaveTheRoad() {
    assertEquals(true, Roads.leftRoad(walk(1.2, 60.0), now, near))
    assertEquals(false, Roads.leftRoad(walk(1.2), now, near))
    assertEquals("GPS lost says nothing", false, Roads.leftRoad(emptyList(), now, near))
  }
  @Test fun onlyTheSquareIsAsked() {
    val a = Roads.square(28.6139, 77.2090)
    assertEquals(a, Roads.square(28.6401, 77.2499))
    assertEquals("28.5995,77.1995,28.6505,77.2505", a.box)
    assertEquals("south and west of zero", Roads.Square(-1, -1), Roads.square(-0.01, -0.01))
    assertEquals(false, Roads.query(a).contains("28.6139"))
  }
  @Test fun aCutOffAnswerIsNotAMap() {
    assertThrows(IllegalStateException::class.java) { Roads.parse("""{"elements":[],"remark":"runtime error: Query timed out"}""") }
  }
}
