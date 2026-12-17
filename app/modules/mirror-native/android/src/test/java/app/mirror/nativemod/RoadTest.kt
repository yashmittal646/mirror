package app.mirror.nativemod

import org.junit.Assert.assertEquals
import org.junit.Test

class RoadTest {
  private val now = 1_000_000L
  /** Steps every `every` ms over the last `sec` seconds. */
  private fun steps(sec: Int, every: Long) = (0..(sec * 1000L / every)).map { now - it * every }.reversed()

  @Test fun steadyWalkingFor20Seconds() {
    assertEquals(true, Road.walking(steps(22, 600), now))
    assertEquals("slow, looking at the phone", true, Road.walking(steps(22, 900), now))
    assertEquals("only just started", false, Road.walking(steps(15, 500), now))
    assertEquals("no steps", false, Road.walking(emptyList(), now))
  }
  @Test fun stoppingOrPotteringIsNotWalking() {
    assertEquals("stopped 6 s ago", false, Road.walking(steps(25, 600), now + 6_000))
    assertEquals("a step every 3 s", false, Road.walking(steps(60, 3_000), now))
    val pause = steps(60, 600).filter { it !in (now - 16_000)..(now - 8_000) }
    assertEquals("stood still 8 s ago", false, Road.walking(pause, now))
  }
  @Test fun comesBackEvery30Seconds() {
    assertEquals(true, Road.due(0, now))
    assertEquals(false, Road.due(now - 29_000, now))
    assertEquals(true, Road.due(now - 30_000, now))
  }
}
