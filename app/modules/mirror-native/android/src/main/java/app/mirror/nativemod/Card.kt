package app.mirror.nativemod

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.ColorDrawable
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.NumberPicker
import android.widget.TextView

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
   */
  private var focus: AudioFocusRequest? = null
  private fun quiet(c: Context) {
    if (focus != null) return
    val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
      .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
      .setOnAudioFocusChangeListener { }
      .build()
    if (c.getSystemService(AudioManager::class.java).requestAudioFocus(req) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED) focus = req
  }
  private fun unquiet(c: Context) {
    focus?.let { c.getSystemService(AudioManager::class.java).abandonAudioFocusRequest(it) }
    focus = null
  }

  /** `back` is the study app to return to, if there was one. `pause` is the button that quiets nudges ("I'm on a break"), and `onPause` does it. Returns false if not allowed. */
  /** `care`: a nudge about you (posture, eyes); it gets "Done" and "Not for an hour" (which calls `care`). */
  /** A button on a card with its own choices (asking how long you'll play, or time's up). */
  /** `waitMs`: how long before it can be pressed. */
  class Choice(val label: String, val main: Boolean, val leaves: Boolean, val waitMs: Long = 0, val act: () -> Unit)

  /** Each kind of nudge looks different, so you know what it's about before reading it. */
  private class Look(val bg: String, val edge: String, val tag: String)
  private val LOOKS = mapOf(
    "scroll" to Look("#FFD447", "#FF4A26", "SCROLLING"),
    "posture" to Look("#BFECCB", "#1E7A4A", "POSTURE"),
    "eyes" to Look("#D6DCFF", "#2536E8", "EYES"),
    "game" to Look("#E6D9FF", "#6B2FD9", "GAME TIME"),
    "break" to Look("#BFECCB", "#1E7A4A", "BREAK"),
    "timeup" to Look("#FFC4B5", "#B81F05", "TIME'S UP"),
    "road" to Look("#FF4A26", "#17101F", "ROAD SAFETY"),
    "report" to Look("#FFD447", "#17101F", "YOUR WEEK"),
  )

  /**
   * What a card is drawn with: the classic card below, or the eye (EyeCard.kt). What the buttons say and do is decided once,
   * in `show`, for both.
   */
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

  /** The classic card, kept as it was: a colour for each kind, an ink edge and a solid shadow. */
  private class Classic(private val c: Context, title: String, text: String, test: Boolean, look: String) : Face {
    private val ink = Color.parseColor("#17101F")
    private val style = LOOKS[look] ?: LOOKS["scroll"]!!
    private fun dp(v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), c.resources.displayMetrics).toInt()
    private val card = LinearLayout(c).apply {
      orientation = LinearLayout.VERTICAL
      // A solid block offset 12dp down and right, like the laptop cards' `box-shadow: 12px 12px 0`.
      val off = dp(12)
      setPadding(dp(24), dp(24), dp(24) + off, dp(22) + off)
      background = android.graphics.drawable.LayerDrawable(arrayOf(ColorDrawable(Color.parseColor(style.edge)), ColorDrawable(Color.parseColor(style.bg)))).apply {
        setLayerInset(0, off, off, 0, 0); setLayerInset(1, 0, 0, off, off)
      }
    }
    override val view = FrameLayout(c).apply {
      setBackgroundColor(Color.parseColor(if (look == "road") "#B81F05" else "#C717101F"))
      addView(card, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.CENTER).apply { setMargins(dp(20), 0, dp(20), 0) })
    }
    override val whole = false
    override val leaveMs = 0L
    private fun text(s: String, size: Float, bold: Boolean, bottom: Int) = TextView(c).apply {
      this.text = s; setTextColor(ink); setTextSize(TypedValue.COMPLEX_UNIT_SP, size)
      typeface = if (bold) Typeface.create("sans-serif-black", Typeface.BOLD) else Typeface.DEFAULT
      setPadding(0, 0, 0, dp(bottom))
    }
    private val top: Int
    init {
      card.addView(text("MIRROR · ${style.tag}${if (test) " (TEST)" else ""}", 12f, true, 10).apply { letterSpacing = 0.15f })
      card.addView(text(title.uppercase(), 34f, true, 10).apply { setLineSpacing(0f, 0.9f) })
      card.addView(text(text, 17f, false, 20))
      top = card.childCount
    }
    override fun button(label: String, main: Boolean, waitMs: Long, press: () -> Unit) {
      val b = Button(c).apply {
        this.text = label; isAllCaps = false; setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f); typeface = Typeface.DEFAULT_BOLD
        setTextColor(if (main) Color.WHITE else ink)
        background = GradientDrawable().apply { setColor(if (main) ink else Color.TRANSPARENT); setStroke(dp(3), ink) }
        setOnClickListener { press() }
        card.addView(this, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(54)).apply { topMargin = dp(10) })
      }
      if (waitMs > 0) {
        b.isEnabled = false; b.alpha = 0.6f; b.text = "$label (in ${waitMs / 1000} seconds)"
        Card.main.postDelayed({ b.isEnabled = true; b.alpha = 1f; b.text = label }, waitMs)
      }
    }
    override fun clear() { while (card.childCount > top) card.removeViewAt(top) }
    override fun wheel(max: Int) = NumberPicker(c).apply {
      if (Build.VERSION.SDK_INT >= 29) { textColor = ink; textSize = dp(30).toFloat() }
      card.addView(this, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(170)))
    }
    override fun enter() { card.scaleX = 0.7f; card.scaleY = 0.7f; card.alpha = 0f; card.animate().scaleX(1f).scaleY(1f).alpha(1f).setDuration(320).start() }
    override fun leave(gone: () -> Unit) = gone()
  }

  /** `mood` (the new look's colour when the kind doesn't say it: calm, close, over, rest, plain) and `hooked` (a feed has had you for a while) only change how the eye looks. */
  fun show(c: Context, title: String, text: String, back: String?, backName: String?, test: Boolean, care: (() -> Unit)? = null, choices: List<Choice>? = null, look: String = "scroll", fine: (() -> Unit)? = null, study: (() -> Unit)? = null, breakMax: Int = 0, breakNow: Int = 0, onBreak: (Int) -> Unit = {}, mood: String? = null, hooked: Boolean = false, onNotNow: () -> Unit): Boolean {
    // Nothing may push the road warning away: that nudge comes as a notification.
    if (!allowed(c) || (showing == "road" && look != "road")) return false
    // Drawn here, off the main thread: today goes into the iris.
    val eye = if (classic(c)) null else try { EyeLook.of(c, look, mood, hooked) } catch (e: Exception) { android.util.Log.w("Mirror", "The eye failed; the classic card instead", e); null }
    main.post {
      // Checked again: drawing the eye takes a moment, and a road warning may have come up meanwhile.
      if (showing == "road" && look != "road") return@post
      hide(c, now = true)
      quiet(c)
      val wm = c.getSystemService(WindowManager::class.java)
      // Checks made with the camera say so: "how does it know?" is the first thing people ask.
      val from = if (test) "Mirror (test)" else if (look == "posture" || look == "eyes") "Mirror's camera check" else "Mirror"
      val new = if (eye == null) null else EyeCard(c, plainly(title), plainly(text), from, eye)
      val face = new ?: Classic(c, title, text, test, look)
      // Leaving the app: give the sound back only once it is off screen, so its audio doesn't blip.
      // `stay`: the card stays up (the break wheel, and back from it). `backKey`: the phone's Back presses it too (new look).
      fun button(label: String, filled: Boolean, leaves: Boolean = true, stay: Boolean = false, waitMs: Long = 0, backKey: Boolean = false, act: () -> Unit) {
        val press = { if (stay) act() else if (leaves) { act(); hide(c, 1200) } else { hide(c); act() } }
        if (backKey) new?.onBack = press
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
          button(if (new == null) "Start break" else "Start the break", true, leaves = false) { onBreak(pick.value) }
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
