package app.mirror.nativemod

import android.Manifest
import android.annotation.SuppressLint
import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.media.AudioAttributes
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.PowerManager
import android.os.SystemClock
import android.os.VibrationEffect
import android.os.Vibrator
import android.provider.MediaStore
import android.telecom.TelecomManager
import android.util.Log

/**
 * Road safety: a strict warning when you look at the phone while walking on a road. Steps first; GPS runs only once you're
 * walking with an app open, and is checked against the road map on the phone (Roads.kt). Steps and positions stay in
 * memory; only today's number of warnings is kept, on this phone.
 * shortcut: riding isn't covered; it needs a speed rule and an "I'm a passenger" way out.
 */
class Road(private val c: Context, private val handler: Handler) : SensorEventListener {
  companion object {
    private const val STEADY = 20_000L
    /** Walking this long starts GPS, so a position is ready by the time it matters. */
    private const val STARTED = 8_000L
    private const val STOPPED = 5_000L
    private const val AGAIN = 30_000L
    const val CLOSE_AFTER = 10_000L

    fun on(c: Context) = WatchService.prefs(c).getBoolean("road", false)
    fun sensor(c: Context): Sensor? = c.getSystemService(SensorManager::class.java).getDefaultSensor(Sensor.TYPE_STEP_DETECTOR)
    private fun has(c: Context, p: String) = c.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED
    fun allowed(c: Context) = has(c, Manifest.permission.ACCESS_FINE_LOCATION) && (Build.VERSION.SDK_INT < 29 || has(c, Manifest.permission.ACTIVITY_RECOGNITION))
    /** Allowed, and GPS is on in Android. */
    fun ready(c: Context) = allowed(c) && c.getSystemService(LocationManager::class.java).let { LocationManager.GPS_PROVIDER in it.allProviders && it.isProviderEnabled(LocationManager.GPS_PROVIDER) }
    fun today(c: Context): Int = WatchService.prefs(c).let { if (it.getString("roadDay", "") == WatchService.dayKey(System.currentTimeMillis())) it.getInt("roadCount", 0) else 0 }

    /** Walking steadily for `ms`: at least a step a second, without a 5-second stop. */
    fun walking(steps: List<Long>, now: Long, ms: Long = STEADY): Boolean {
      if (steps.isEmpty() || now - steps.last() > STOPPED) return false
      var from = steps.last()
      for (t in steps.reversed()) { if (from - t > STOPPED) break; from = t }
      return now - from >= ms && steps.count { it >= now - ms } >= ms / 1000
    }
    fun due(goneAt: Long, now: Long) = now - goneAt >= AGAIN || goneAt == 0L
  }

  private val steps = ArrayDeque<Long>()
  private var listening = false
  /** When the last warning was still up. */
  private var goneAt = 0L

  override fun onSensorChanged(e: SensorEvent) {
    val now = SystemClock.elapsedRealtime()
    steps.addLast(now)
    while (steps.first() < now - STEADY - STOPPED) steps.removeFirst()
  }
  override fun onAccuracyChanged(s: Sensor?, a: Int) {}

  /** Every few seconds, from the watcher, on `handler`'s thread. */
  fun tick() {
    val want = on(c) && allowed(c) && c.getSystemService(PowerManager::class.java).isInteractive
    if (want && !listening) sensor(c)?.let { listening = c.getSystemService(SensorManager::class.java).registerListener(this, it, SensorManager.SENSOR_DELAY_NORMAL, handler) }
    if (!want) return stop()
    val now = SystemClock.elapsedRealtime()
    if (Card.showing == "road") {
      goneAt = now
      if (steps.isEmpty() || now - steps.last() > STOPPED || Roads.leftRoad(fixes.toList(), now, ::nearRoad) || excused()) Card.roadOver(c)
      return
    }
    if (!walking(steps.toList(), now, STARTED) || excused()) return gps(false)
    gps(true)
    // Another card already covers the app; a scrolling nudge gives way.
    if (Card.showing != null && Card.showing != "scroll") return
    if (!walking(steps.toList(), now) || !due(goneAt, now) || !Roads.walkingOnRoad(fixes.toList(), now, ::nearRoad)) return
    goneAt = now
    WatchService.prefs(c).edit().putInt("roadCount", today(c) + 1).putString("roadDay", WatchService.dayKey(System.currentTimeMillis())).apply()
    WatchService.road(c)
    buzz()
  }

  fun stop() {
    if (listening) c.getSystemService(SensorManager::class.java).unregisterListener(this)
    listening = false
    steps.clear()
    gps(false)
    if (Card.showing == "road") Card.roadOver(c)
  }

  // ---- Where you are: in memory, only while walking -------------------------------------------------
  private val fixes = ArrayDeque<Roads.Fix>()
  private var gpsOn = false
  private val where = object : LocationListener {
    override fun onLocationChanged(l: Location) {
      if (!l.hasAccuracy() || l.accuracy > 20) return
      val now = SystemClock.elapsedRealtime()
      fixes.addLast(Roads.Fix(now, l.latitude, l.longitude))
      while (fixes.first().t < now - 40_000) fixes.removeFirst()
      map(Roads.square(l.latitude, l.longitude))
    }
    // Abstract before Android 11.
    override fun onProviderEnabled(p: String) {}
    override fun onProviderDisabled(p: String) {}
    @Deprecated("Only called before Android 10") override fun onStatusChanged(p: String?, s: Int, e: Bundle?) {}
  }
  @SuppressLint("MissingPermission") // tick() checked it
  private fun gps(on: Boolean) {
    if (on == gpsOn || (on && !ready(c))) return
    val m = c.getSystemService(LocationManager::class.java)
    if (on) m.requestLocationUpdates(LocationManager.GPS_PROVIDER, 2_000, 0f, where, handler.looper) else { m.removeUpdates(where); fixes.clear() }
    gpsOn = on
  }

  /** The road map of the square you're in; null while it's still to come, and then nothing warns. */
  private var square: Roads.Square? = null
  private var roads: List<IntArray>? = null
  @Volatile private var loading = false
  @Volatile private var tryAt = 0L
  @Volatile private var fails = 0
  private fun map(s: Roads.Square) {
    if (s == square && roads != null) return
    square = s
    roads = Roads.load(c, s)
    if (roads != null || loading || SystemClock.elapsedRealtime() < tryAt) return
    loading = true
    Thread {
      try { Roads.save(c, s, Cloud.roadMap(s)); fails = 0 }
      catch (e: Exception) { Log.w("Mirror", "Road map failed: ${e.message}"); tryAt = SystemClock.elapsedRealtime() + (60_000L shl minOf(fails++, 5)) }
      finally { loading = false }
    }.start()
  }
  private fun nearRoad(f: Roads.Fix) = roads?.let { Roads.near(it, f) } ?: false

  /** Calls (ringing too), the lock screen, no app in front, or one you may need while walking. */
  private fun excused(): Boolean {
    if (c.getSystemService(AudioManager::class.java).mode != AudioManager.MODE_NORMAL) return true
    if (c.getSystemService(KeyguardManager::class.java).isKeyguardLocked || !Usage.allowed(c)) return true
    val now = System.currentTimeMillis()
    val front = Usage.spans(c, now - 60_000, now).lastOrNull()?.takeIf { it.end >= now - 2_000 }?.pkg ?: return true
    return front == c.packageName || needed(front)
  }

  private val known = HashMap<String, Boolean>()
  private fun needed(pkg: String) = known.getOrPut(pkg) {
    val pm = c.packageManager
    fun opens(i: Intent) = pm.queryIntentActivities(i.setPackage(pkg), 0).isNotEmpty()
    val info = try { pm.getApplicationInfo(pkg, 0) } catch (e: Exception) { null }
    val system = info != null && info.flags and ApplicationInfo.FLAG_SYSTEM != 0
    val kind = if (Build.VERSION.SDK_INT >= 26) info?.category else null
    kind == ApplicationInfo.CATEGORY_MAPS || kind == ApplicationInfo.CATEGORY_AUDIO ||
      pkg == c.getSystemService(TelecomManager::class.java)?.defaultDialerPackage ||
      opens(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)) ||
      opens(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_APP_MUSIC)) ||
      opens(Intent(Intent.ACTION_VIEW, Uri.parse("geo:0,0"))) ||
      // Only the phone's own camera: social apps answer this too.
      (system && opens(Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA)))
  }

  private fun buzz() {
    if (Build.VERSION.SDK_INT < 26) return
    // As an alarm, so silent mode doesn't mute a safety warning.
    try { @Suppress("DEPRECATION") c.getSystemService(Vibrator::class.java).vibrate(VibrationEffect.createWaveform(longArrayOf(0, 500, 200, 500, 200, 500), -1), AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build()) }
    catch (e: Exception) { Log.w("Mirror", "Vibration failed", e) }
  }
}
