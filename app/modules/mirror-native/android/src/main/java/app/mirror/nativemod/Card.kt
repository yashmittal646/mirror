package app.mirror.nativemod

import android.content.Context
import android.content.Intent
import android.graphics.PixelFormat
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.View
import android.view.WindowManager
import android.widget.NumberPicker

/**
 * The nudge you cannot miss: a card drawn over whatever app is open, the phone version of the laptop card.
 * Needs "Display over other apps". It reads nothing from the app underneath.
 */
object Card {
  private var shown: Face? = null
  /** The kind of card on screen ("game", "timeup"...), or null. */
  @Volatile var showing: String? = null
    private set
  private val main = Handler(Looper.getMainLooper())

  fun allowed(c: Context) = Settings.canDrawOverlays(c)

  /**
   * While the card is up Mirror holds audio focus briefly, like a phone call does: whatever is actually playing
   * pauses, and resumes by itself when the card goes. It used to send play/pause keys, but Android gives those
   * to the last app with a media session, not the one on screen: Reels audio has none, so "on purpose" started
   * Spotify instead.
   * Asking once isn't enough: the next reel starts and takes the sound back, and some games never listen. So while a card
   * is up it asks again when something still plays, and then mutes the sound until the card goes.
   */
  private var focus: AudioFocusRequest? = null
  private var listening: Runnable? = null
  private fun quiet(c: Context) {
    listening?.let(main::removeCallbacks)
    val audio = c.getSystemService(AudioManager::class.java)
    if (focus == null && Build.VERSION.SDK_INT >= 26) focus = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
      .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
      .setOnAudioFocusChangeListener { }
      .build()
    var asked = 0
    listening = object : Runnable {
      override fun run() {
        if (asked == 0 || playing(audio)) {
          if (asked++ < 4) { if (Build.VERSION.SDK_INT >= 26) focus?.let(audio::requestAudioFocus) }
          else { WatchService.prefs(c).edit().putBoolean("soundOff", true).apply(); audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_MUTE, 0) }
        }
        main.postDelayed(this, 300)
      }
    }.also { it.run() }
  }
  /** An app can be heard. Not calls, directions or a screen reader (those must stay), and not when you have the sound off yourself. */
  private fun playing(a: AudioManager): Boolean = a.mode == AudioManager.MODE_NORMAL && a.isMusicActive && !a.isStreamMute(AudioManager.STREAM_MUSIC) && a.getStreamVolume(AudioManager.STREAM_MUSIC) > 0 &&
    (Build.VERSION.SDK_INT < 26 || a.activePlaybackConfigurations.none { it.audioAttributes.usage == AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE || it.audioAttributes.usage == AudioAttributes.USAGE_ASSISTANCE_ACCESSIBILITY })
  private fun unquiet(c: Context) {
    listening?.let(main::removeCallbacks)
    listening = null
    soundBack(c)
    if (Build.VERSION.SDK_INT >= 26) focus?.let { c.getSystemService(AudioManager::class.java).abandonAudioFocusRequest(it) }
    focus = null
  }
  /** Undoes the mute. Also when the watcher starts, in case Mirror was stopped with a card up. */
  fun soundBack(c: Context) {
    val p = WatchService.prefs(c)
    if (!p.getBoolean("soundOff", false)) return
    p.edit().remove("soundOff").apply()
    c.getSystemService(AudioManager::class.java).adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_UNMUTE, 0)
  }

  /** `back` is the study app to return to, if there was one. `pause` is the button that quiets nudges ("I'm on a break"), and `onPause` does it. Returns false if not allowed. */
  /** `care`: a nudge about you (posture, eyes); it gets "Done" and "Not for an hour" (which calls `care`). */
  /** A button on a card with its own choices (asking how long you'll play, or time's up). */
  /** `waitMs`: how long before it can be pressed. */
  class Choice(val label: String, val main: Boolean, val leaves: Boolean, val waitMs: Long = 0, val act: () -> Unit)

  /** What a card is drawn with: the eye (EyeCard.kt). What the buttons say and do is decided in `show`. */
  internal interface Face {
    val view: View
    /** It covers the whole screen, under the status and navigation bars too. */
    val whole: Boolean
    /** How long it takes to go, in ms. */
    val leaveMs: Long
    /** `waitMs`: how long before it can be pressed. */
    fun button(label: String, main: Boolean, waitMs: Long, press: () -> Unit)
    /** Back to the words alone, for another set of buttons. */
    fun clear()
    /** The break wheel, 1 to `max` minutes. */
    fun wheel(max: Int): NumberPicker
    fun enter()
    fun leave(gone: () -> Unit)
  }

  /** `mood` (the lids' colour when the kind doesn't say it: calm, close, over, rest, plain) and `hooked` (a feed has had you for a while) only change how the eye looks. */
  fun show(c: Context, title: String, text: String, back: String?, backName: String?, test: Boolean, care: (() -> Unit)? = null, choices: List<Choice>? = null, look: String = "scroll", fine: (() -> Unit)? = null, study: (() -> Unit)? = null, breakMax: Int = 0, breakNow: Int = 0, onBreak: (Int) -> Unit = {}, mood: String? = null, hooked: Boolean = false, onNotNow: () -> Unit): Boolean {
    // Nothing may push the road warning away: that nudge comes as a notification.
    if (!allowed(c) || (showing == "road" && look != "road")) return false
    // Drawn here, off the main thread: today goes into the iris.
    val eye = try { EyeLook.of(c, look, mood, hooked) } catch (e: Exception) { android.util.Log.w("Mirror", "The eye failed; a notification instead", e); return false }
    main.post {
      // Checked again: drawing the eye takes a moment, and a road warning may have come up meanwhile.
      if (showing == "road" && look != "road") return@post
      hide(c, now = true)
      quiet(c)
      val wm = c.getSystemService(WindowManager::class.java)
      // Checks made with the camera say so: "how does it know?" is the first thing people ask.
      val from = if (test) "Mirror (test)" else if (look == "posture" || look == "eyes") "Mirror's camera check" else "Mirror"
      val face = EyeCard(c, plainly(title), plainly(text), from, eye)
      // Leaving the app: give the sound back only once it is off screen, so its audio doesn't blip.
      // `stay`: the card stays up (the break wheel, and back from it). `backKey`: the phone's Back presses it too.
      fun button(label: String, filled: Boolean, leaves: Boolean = true, stay: Boolean = false, waitMs: Long = 0, backKey: Boolean = false, act: () -> Unit) {
        val press = { if (stay) act() else if (leaves) { act(); hide(c, 1200) } else { hide(c); act() } }
        if (backKey) face.onBack = press
        face.button(label, filled, waitMs, press)
      }
      val home = { c.startActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
      if (choices != null) {
        // A lone OK has no choice in it, so Back will do. The road warning's button makes you wait: not that one.
        for (ch in choices) button(ch.label, ch.main, leaves = ch.leaves, waitMs = ch.waitMs, backKey = choices.size == 1 && ch.waitMs == 0L) { ch.act() }
      } else if (care != null) {
        button("Done", true, leaves = false, backKey = true) { }
        // A wrong posture nudge: save the pose from that check as another good posture.
        if (fine != null) button("I'm sitting fine", false, leaves = false) { fine() }
        button("Not for an hour", false, leaves = false) { care() }
      } else {
        lateinit var choose: () -> Unit
        // "I'm on a break": how long is picked on a wheel, 1 to 30 minutes (longer ones in the app).
        val wheel = {
          face.clear()
          val pick = face.wheel(breakMax).apply {
            minValue = 1; maxValue = breakMax; displayedValues = Array(breakMax) { "${it + 1} min" }
            value = minOf(15, breakMax); wrapSelectorWheel = false
            descendantFocusability = NumberPicker.FOCUS_BLOCK_DESCENDANTS
            contentDescription = "Break length in minutes"
          }
          button("Start the break", true, leaves = false) { onBreak(pick.value) }
          button("Back", false, stay = true, backKey = true) { choose() }
        }
        choose = {
          face.clear()
          // Brings the study app back the way its icon does: to where you left it, not a fresh start.
          val open = back?.let { c.packageManager.getLaunchIntentForPackage(it) }
          if (open != null) button("Back to ${backName ?: "studying"}", true) { c.startActivity(open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED)) }
          button("Close this app", open == null) { home() }
          // On films a break starts at once, no wheel.
          if (breakNow > 0) button("I'm on a break ($breakNow min)", false, leaves = false) { onBreak(breakNow) }
          else if (breakMax > 0) button("I'm on a break", false, stay = true) { wheel() }
          // Mirror got it wrong: this is study, for this visit.
          if (study != null) button("This is study", false, leaves = false) { study() }
        }
        choose()
      }
      val params = WindowManager.LayoutParams(
        WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
        WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY, WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.TRANSLUCENT)
      if (face.whole) {
        if (Build.VERSION.SDK_INT >= 30) { params.fitInsetsTypes = 0; params.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS }
        else @Suppress("DEPRECATION") { face.view.systemUiVisibility = View.SYSTEM_UI_FLAG_LAYOUT_STABLE or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION }
      }
      wm.addView(face.view, params)
      face.enter()
      shown = face
      showing = look
    }
    return true
  }

  /** Home, once the card is up: Android only lets an app do this from the background while it shows something. */
  fun sendHome(c: Context) { main.postDelayed({ try { goHome(c) } catch (e: Exception) { android.util.Log.w("Mirror", "Going home failed", e) } }, 400) }
  fun goHome(c: Context) = c.startActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))

  /** Takes a scrolling nudge away (from any thread) once you've left the app it came up on. */
  fun leftApp(c: Context) = main.post { if (showing == "scroll") hide(c) }

  /** You stopped walking, or a call or maps came to the front. */
  fun roadOver(c: Context) = main.post { if (showing == "road") hide(c) }

  /** `now`: at once, for another card to take its place. */
  fun hide(c: Context, soundAfterMs: Long = 0, now: Boolean = false) {
    val face = shown
    val wait = if (face != null && !now) maxOf(soundAfterMs, face.leaveMs) else soundAfterMs
    if (wait > 0) main.postDelayed({ if (shown == null) unquiet(c) }, wait) else unquiet(c)
    shown = null
    showing = null
    if (face == null) return
    val remove = { try { c.getSystemService(WindowManager::class.java).removeView(face.view) } catch (_: Exception) {} }
    if (now) remove() else face.leave(remove)
  }
}
