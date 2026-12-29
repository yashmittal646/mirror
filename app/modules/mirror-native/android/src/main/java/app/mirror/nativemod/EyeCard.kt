package app.mirror.nativemod

import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.InsetDrawable
import android.graphics.drawable.LayerDrawable
import android.graphics.drawable.RippleDrawable
import android.graphics.text.LineBreaker
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.text.TextPaint
import android.util.TypedValue
import android.view.ContextThemeWrapper
import android.view.Gravity
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowManager
import android.view.accessibility.AccessibilityNodeInfo
import android.view.animation.PathInterpolator
import android.widget.Button
import android.widget.LinearLayout
import android.widget.NumberPicker
import android.widget.ScrollView
import android.widget.TextView
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min

/**
 * What the eye wears for one reminder, made off the main thread. `spins`: the picture turns (the spiral). `droop`: how far the
 * upper lid hangs, for tired eyes. `up`: it rolls its eye up, away from the phone.
 */
internal class EyeLook(val skin: Skin, val iris: Bitmap, val pupil: Float = EyeArt.PUPIL, val spins: Boolean = false, val droop: Float = 0f, val up: Boolean = false) {
  companion object {
    /** `mood`: the lids' colour when the kind of card doesn't say it. `hooked`: a feed has had you for a while. */
    fun of(c: Context, look: String, mood: String?, hooked: Boolean): EyeLook {
      val px = c.resources.displayMetrics.let { (min(it.widthPixels, it.heightPixels) * 0.86f).toInt().coerceIn(240, 1080) }
      // Always in full colour, and at once: no usage log to read first.
      if (look == "road") return EyeLook(Skin.of("over", false), EyeArt.stopPicture(px), EyeArt.R * 0.27f, up = true)
      // The day's threads are drawn only where the day is the point: scrolling, and the limit ("over").
      val day = if (look == "scroll" || mood == "over") try { EyeDay.of(c) } catch (e: Exception) { android.util.Log.w("Mirror", "No day in the eye", e); EyeDay.EMPTY } else EyeDay.EMPTY
      val m = mood ?: when (look) { "posture", "eyes" -> "calm"; "game", "break" -> "rest"; "timeup" -> "over"; "report" -> "plain"; else -> if (day.used >= 1) "over" else "close" }
      return EyeLook(Skin.of(m, night(c)), if (hooked) EyeArt.spiralPicture(px) else EyeArt.dayPicture(px, day), spins = hooked, droop = if (look == "eyes") 0.34f else 0f)
    }
  }
}

/**
 * A reminder: lids close over the app and open on an eye that looks at you, with today in its iris. The words and
 * buttons are on the lower lid. The same moves as the laptop's (extension/src/new/overlay.ts). `from`: who is speaking,
 * Mirror or its camera check.
 */
@SuppressLint("ViewConstructor")
internal class EyeCard(c: Context, private val title: String, private val text: String, from: String, private val eye: EyeLook) : ViewGroup(c), Card.Face {
  private val d = resources.displayMetrics.density
  private fun dp(v: Int) = (v * d).toInt()
  private val skin = eye.skin
  private val textColor = Color.parseColor(skin.text)
  private val lidColor = Color.parseColor(skin.lid)
  /** "Remove animations" is on. */
  private val still = Build.VERSION.SDK_INT >= 26 && !ValueAnimator.areAnimatorsEnabled()
  private val main = Handler(Looper.getMainLooper())

  override val view: View get() = this
  override val whole get() = true
  override val leaveMs get() = if (still) 0L else 520L

  /** The white of the eye. */
  private val white = View(c).apply { setBackgroundColor(Color.parseColor(skin.white)) }
  private val ball = Ball(c)
  private val upper = Lid(c, true)
  private val lower = Lid(c, false)
  private fun words(s: String, size: Float, font: Int, color: Int) = TextView(context).apply {
    this.text = s; setTextColor(color); setTextSize(TypedValue.COMPLEX_UNIT_SP, size); typeface = letters(context, font); gravity = Gravity.CENTER_HORIZONTAL
    if (Build.VERSION.SDK_INT >= 29) breakStrategy = LineBreaker.BREAK_STRATEGY_BALANCED
  }
  private val heading = words(title, 44f, R.font.mirror_head, textColor).apply { includeFontPadding = false; setLineSpacing(0f, 1.02f); letterSpacing = -0.01f; if (Build.VERSION.SDK_INT >= 28) isAccessibilityHeading = true }
  private val speaker = words(from, 14f, R.font.mirror_bold, Color.parseColor(skin.dim))
  // Said out loud when it changes: the break wheel has its own words.
  private val body = words(text, 17f, R.font.mirror_body, textColor).apply { setLineSpacing(0f, 1.12f); accessibilityLiveRegion = ACCESSIBILITY_LIVE_REGION_POLITE }
  private val list = LinearLayout(c).apply { orientation = LinearLayout.VERTICAL }
  private val page = LinearLayout(c).apply {
    orientation = LinearLayout.VERTICAL
    val full = { top: Int -> LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(top) } }
    addView(speaker, full(0))
    addView(heading, full(6)); addView(body, full(8)); addView(list, full(10))
  }
  // Very large letters on a small phone: the page scrolls, and its edge fades so you can see that there is more.
  private val holder = ScrollView(c).apply { isVerticalScrollBarEnabled = false; overScrollMode = OVER_SCROLL_NEVER; isVerticalFadingEdgeEnabled = true; setFadingEdgeLength(dp(36)); addView(page) }

  init {
    for (v in listOf(white, ball, upper, lower, holder)) addView(v)
    for (v in listOf(white, ball, upper, lower)) v.importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
    if (Build.VERSION.SDK_INT >= 28) accessibilityPaneTitle = title
  }

  // ---- Buttons ---------------------------------------------------------------------------------------
  private val items = ArrayList<View>()
  private var arranged = false
  /** A small phone: everything moves closer, and two lesser buttons share a row. */
  private var tight = false
  private fun wear(b: Button, main: Boolean) {
    val word = if (main) lidColor else textColor
    b.setTextColor(word)
    val pill = GradientDrawable().apply { cornerRadius = 28 * d; setColor(if (main) textColor else Color.parseColor(skin.soft)) }
    // Where you are, for a keyboard or a switch: a finger never sees it.
    val ring = GradientDrawable().apply { cornerRadius = 24 * d; setStroke(if (b.isFocused) dp(3) else 0, word) }
    b.setOnFocusChangeListener { _, on -> ring.setStroke(if (on) dp(3) else 0, word) }
    b.background = RippleDrawable(ColorStateList.valueOf(word and 0x00ffffff or 0x33000000), LayerDrawable(arrayOf(pill, ring)).apply { setLayerInset(1, dp(4), dp(4), dp(4), dp(4)) }, null)
  }
  override fun button(label: String, main: Boolean, waitMs: Long, press: () -> Unit) {
    val label = buttonName(label)
    val b = Button(context).apply {
      this.text = label; isAllCaps = false; setTextSize(TypedValue.COMPLEX_UNIT_SP, 17f); typeface = letters(context, R.font.mirror_bold)
      stateListAnimator = null; minWidth = 0; minimumWidth = 0; setPadding(dp(14), dp(12), dp(14), dp(12))
      // Two short ones ("15 min", "30 min") share a row. On a small phone so do two that aren't the main one.
      tag = if (label.length <= 8) "short" else if (!main && label.length <= 16) "fair" else "long"
      setOnClickListener { press() }
    }
    wear(b, main)
    if (waitMs > 0) {
      b.isEnabled = false; wear(b, false)
      val from = SystemClock.uptimeMillis()
      val count = object : Runnable {
        override fun run() {
          val left = ((waitMs - (SystemClock.uptimeMillis() - from)) / 1000.0).let { Math.ceil(it).toInt() }
          if (left > 0) { b.text = "$label (in $left second${if (left == 1) "" else "s"})"; this@EyeCard.main.postDelayed(this, 250) } else { b.text = label; b.isEnabled = true; wear(b, main) }
        }
      }
      count.run()
    }
    items.add(b); arranged = false; requestLayout()
  }
  /** What Back does here, where it can't be a way past a reminder: see Card.kt. */
  var onBack: (() -> Unit)? = null
  /** Other buttons have come in place of the one you pressed: keys and TalkBack are taken along. */
  private var swapped = false
  override fun clear() { items.clear(); arranged = false; onBack = null; swapped = stage == Stage.OPEN; say(title, text); requestLayout() }
  private fun say(title: String, text: String) { if (heading.text.toString() != title) heading.text = title; if (body.text.toString() != text) body.text = text }
  override fun wheel(max: Int): NumberPicker = NumberPicker(ContextThemeWrapper(context, if (skin.dark) R.style.MirrorWheelNight else R.style.MirrorWheel)).apply {
    if (Build.VERSION.SDK_INT >= 29) { textColor = this@EyeCard.textColor; textSize = 30 * d; selectionDividerHeight = 0 }
    say("How long a break?", "Stop scrolling for 2 minutes and it ends early.${if (Breaks.lockOn(context)) " When the time is up, this app closes." else ""}")
    items.add(this); arranged = false; this@EyeCard.requestLayout()
  }
  /** The chosen time sits in a pill; the rest fades above and below it. */
  private fun pill(v: NumberPicker, height: Int) {
    val half = dp(if (tight) 22 else 27)
    v.background = InsetDrawable(GradientDrawable().apply { cornerRadius = half.toFloat(); setColor(Color.parseColor(skin.soft)) }, dp(40), height / 2 - half, dp(40), height / 2 - half)
    // A background's insets become padding, and the fading would start inside the pill.
    v.setPadding(0, 0, 0, 0)
  }
  /** Upright: buttons under each other, short ones in pairs. On its side: all in one row. */
  private fun arrange() {
    arranged = true
    for (v in items) (v.parent as? ViewGroup)?.removeView(v)
    list.removeAllViews()
    // On its side a phone has no room for the wheel and the name too.
    speaker.visibility = if (wide && items.any { it is NumberPicker }) GONE else VISIBLE
    var row: LinearLayout? = null
    for (v in items) {
      val pairs = v.tag == "short" || (tight && v.tag == "fair")
      if (v is NumberPicker) pill(v, dp(if (tight) 126 else if (wide) 150 else 168))
      if (v is NumberPicker && !wide) { list.addView(v, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(if (tight) 126 else 168))); row = null; continue }
      val old = row
      if (old == null || !(wide || (pairs && old.tag == v.tag && old.childCount == 1))) {
        row = LinearLayout(context).apply { orientation = LinearLayout.HORIZONTAL; tag = v.tag; gravity = Gravity.CENTER_VERTICAL }
        list.addView(row, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(if (tight) 7 else 10) })
      }
      if (v is Button) { v.minHeight = dp(if (wide || tight) 48 else 56); v.minimumHeight = v.minHeight; val side = dp(if (tight) 6 else 14); v.setPadding(side, dp(if (tight) 8 else 12), side, dp(if (tight) 8 else 12)) }
      row!!.addView(v, LinearLayout.LayoutParams(0, if (v is NumberPicker) dp(if (tight) 126 else 150) else LinearLayout.LayoutParams.WRAP_CONTENT, if (v is Button && wide) max(6, v.text.length).toFloat() else if (wide) 12f else 1f).apply { if (row!!.childCount > 0) marginStart = dp(10) })
    }
    val to = items.firstOrNull()
    if (swapped && to != null) { swapped = false; post { to.requestFocus(); (if (to is NumberPicker) heading else to).performAccessibilityAction(AccessibilityNodeInfo.ACTION_ACCESSIBILITY_FOCUS, null) } }
  }

  // ---- Where everything is -----------------------------------------------------------------------------
  private var bars = Rect()
  private var wide = false
  private var arch = 0f
  private var size = 0f
  private var middle = 0f
  /** Where the lids travel to: open round the eye, shut, a blink, and off the screen. */
  private var openUp = 0f
  private var shutUp = 0f
  private var blinkUp = 0f
  private var goneUp = 0f
  private var openLow = 0f
  private var goneLow = 0f

  override fun onApplyWindowInsets(i: WindowInsets): WindowInsets {
    bars = if (Build.VERSION.SDK_INT >= 30) i.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout()).let { Rect(it.left, it.top, it.right, it.bottom) }
      else @Suppress("DEPRECATION") Rect(i.systemWindowInsetLeft, i.systemWindowInsetTop, i.systemWindowInsetRight, i.systemWindowInsetBottom)
    requestLayout()
    return i
  }
  /** As big as it can be without breaking a word. */
  private fun fit(room: Int) {
    val title = heading.text.toString()
    var px = (if (title.length <= 14) 52f else if (title.length <= 26) 44f else 37f) * (if (wide) 0.66f else if (tight) 0.78f else 1f) * min(resources.configuration.fontScale, 1.2f) * d
    val p = TextPaint(heading.paint)
    while (px > 22 * d) { p.textSize = px; if (title.split(' ').all { p.measureText(it) <= room }) break; px -= d }
    if (heading.textSize != px) heading.setTextSize(TypedValue.COMPLEX_UNIT_PX, px)
  }
  override fun onMeasure(w: Int, h: Int) {
    val width = MeasureSpec.getSize(w)
    val height = MeasureSpec.getSize(h)
    setMeasuredDimension(width, height)
    wide = width > height && height < 560 * d
    val now = listOf(width, height, bars.top, bars.bottom, bars.left + bars.right)
    if (arranged && now == sized) return measurePage(width, height)
    sized = now; tight = false; arrange(); measurePage(width, height)
    if (page.measuredHeight > holder.measuredHeight) { tight = true; arrange(); measurePage(width, height) }
  }
  private var sized = emptyList<Int>()
  private fun measurePage(width: Int, height: Int) {
    val room = min(width - bars.left - bars.right, dp(if (wide) 780 else 480))
    page.setPadding(dp(24), dp(if (wide) 12 else if (tight) 14 else 22), dp(24), dp(if (wide || tight) 14 else 24) + bars.bottom)
    fit(room - dp(48))
    holder.measure(MeasureSpec.makeMeasureSpec(room, MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(max(dp(120), height - bars.top - dp(if (wide || tight) 110 else 170)), MeasureSpec.AT_MOST))
  }
  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
    val w = r - l
    val h = b - t
    val gap = (if (wide || tight) 13 else 24) * d
    arch = min((if (wide) 44 else 74) * d, w * 0.17f)
    val low = h - holder.measuredHeight.toFloat()
    size = min(min(w * 0.86f, 380 * d), low - bars.top - 2 * gap).coerceAtLeast(80 * d)
    val up = low - size - 2 * gap
    middle = (up + low) / 2 - (if (eye.up) size * 0.17f else 0f)
    val tall = h + 2 * arch
    val lip = tall - 12 * d - arch
    openUp = up + size * eye.droop - lip; blinkUp = low - lip; shutUp = blinkUp + arch * 0.4f; goneUp = -tall - 60 * d
    openLow = low - arch; goneLow = h + 8 * d
    white.layout(0, 0, w, h)
    upper.layout(0, 0, w, (tall + 40 * d).toInt()); lower.layout(0, 0, w, tall.toInt())
    val full = eye.iris.width
    ball.layout(0, 0, full, full)
    holder.layout((w - holder.measuredWidth) / 2, h - holder.measuredHeight, (w + holder.measuredWidth) / 2, h)
    if (stage == Stage.NEW) begin() else if (stage == Stage.OPEN) { seat(true); lids(openUp, openLow, 420, SPRING) }
  }

  // ---- Moves -------------------------------------------------------------------------------------------
  private enum class Stage { NEW, COMING, OPEN, LEAVING }
  private var stage = Stage.NEW
    set(v) { field = v; since = SystemClock.uptimeMillis() }
  private var since = 0L
  /** Open long enough to have been seen: a tap or a key meant for the app underneath presses nothing here. */
  private val ready get() = stage == Stage.OPEN && SystemClock.uptimeMillis() - since > 500
  private val shut = PathInterpolator(0.5f, 0f, 0.2f, 1f)
  private fun lids(up: Float, low: Float, ms: Long, how: android.animation.TimeInterpolator) {
    if (still) { upper.translationY = up; lower.translationY = low; return }
    upper.animate().translationY(up).setDuration(ms).setInterpolator(how).start()
    lower.animate().translationY(low).setDuration(ms).setInterpolator(how).start()
  }
  private var lookX = 0f
  private var lookY = 0f
  /** Puts the eye where the lids part. */
  private fun seat(move: Boolean) {
    val s = size / ball.width
    val x = (width - ball.width) / 2f + lookX
    val y = middle - ball.width / 2f + lookY
    if (still || !move) { ball.scaleX = s; ball.scaleY = s; ball.translationX = x; ball.translationY = y }
    else ball.animate().scaleX(s).scaleY(s).translationX(x).translationY(y).setDuration(260).setInterpolator(OUT).start()
  }
  private fun begin() {
    seat(false)
    if (still) { stage = Stage.OPEN; return lids(openUp, openLow, 0, OUT) }
    stage = Stage.COMING
    // The lids come together over the app, and open on an eye that looks at you.
    white.visibility = INVISIBLE; ball.visibility = INVISIBLE; holder.alpha = 0f
    upper.translationY = goneUp; lower.translationY = goneLow
    lids(shutUp, openLow, 270, shut)
    main.postDelayed({
      if (stage != Stage.COMING) return@postDelayed
      stage = Stage.OPEN
      white.visibility = VISIBLE; ball.visibility = VISIBLE
      holder.animate().alpha(1f).setStartDelay(60).setDuration(260).start()
      lids(openUp, openLow, 600, SPRING)
      ball.wake()
      // Two blinks, and then it holds still, so nothing keeps moving beside what you're reading. The spiral stares.
      if (!eye.spins) for (t in listOf(2300L, 4500L)) main.postDelayed(blink, t)
    }, 280)
  }
  override fun enter() {} // begins with the first layout, when the sizes are known
  override fun leave(gone: () -> Unit) {
    val was = stage
    stage = Stage.LEAVING
    main.removeCallbacks(blink)
    // Taps belong to the app again.
    try { (layoutParams as? WindowManager.LayoutParams)?.let { it.flags = it.flags or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE; context.getSystemService(WindowManager::class.java).updateViewLayout(this, it) } } catch (_: Exception) {}
    if (still || was == Stage.NEW) return gone()
    // One slow blink, and the app is back.
    holder.animate().alpha(0f).setStartDelay(0).setDuration(110).start()
    lids(shutUp, openLow, 240, shut)
    main.postDelayed({ white.visibility = INVISIBLE; ball.visibility = INVISIBLE; lids(goneUp, goneLow, 250, shut); main.postDelayed(gone, 265) }, 250)
  }
  private val blink = Runnable { if (stage == Stage.OPEN) upper.animate().translationY(blinkUp).setDuration(90).setInterpolator(shut).withEndAction { if (stage == Stage.OPEN) upper.animate().translationY(openUp).setDuration(190).setInterpolator(OUT).start() }.start() }
  override fun dispatchKeyEvent(e: KeyEvent): Boolean {
    if (e.keyCode == KeyEvent.KEYCODE_BACK) { if (e.action == KeyEvent.ACTION_UP && !e.isCanceled && ready) onBack?.invoke(); return true }
    return !ready || super.dispatchKeyEvent(e)
  }
  /** It watches your finger. */
  override fun dispatchTouchEvent(e: MotionEvent): Boolean {
    if (!ready) return true
    if ((e.action == MotionEvent.ACTION_DOWN || e.action == MotionEvent.ACTION_MOVE)) {
      val dx = e.x - width / 2f
      val dy = e.y - middle
      val far = hypot(dx, dy).coerceAtLeast(1f)
      val by = min(1f, far / (size * 0.7f)) * size * 0.05f
      lookX = dx / far * by; lookY = dy / far * by; seat(true)
    }
    return super.dispatchTouchEvent(e)
  }
  // Another card may take its place while the lids are still coming together: nothing may start after that.
  override fun onDetachedFromWindow() { super.onDetachedFromWindow(); stage = Stage.LEAVING; main.removeCallbacks(blink); ball.rest() }

  // ---- Drawing -----------------------------------------------------------------------------------------
  private inner class Ball(c: Context) : View(c) {
    private val box = RectF()
    private val smooth = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private val black = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.parseColor("#0b0712") }
    private val shine = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE }
    private var turn = 0f
    private var open = 1f
    private var spin: ValueAnimator? = null
    /** Out of the dark: the pupil is wide, and narrows on you. */
    fun wake() {
      ValueAnimator.ofFloat(1.3f, 1f).apply { duration = 900; interpolator = OUT; addUpdateListener { open = it.animatedValue as Float; invalidate() }; start() }
      // Five seconds, slowing to rest.
      if (eye.spins) spin = ValueAnimator.ofFloat(0f, 720f).apply { duration = 5000; interpolator = PathInterpolator(0.12f, 0.6f, 0.3f, 1f); addUpdateListener { turn = it.animatedValue as Float; invalidate() }; start() }
    }
    fun rest() { spin?.cancel(); spin = null }
    override fun onDraw(g: Canvas) {
      val w = width.toFloat()
      box.set(0f, 0f, w, w)
      g.save(); g.rotate(-turn, w / 2, w / 2); g.drawBitmap(eye.iris, null, box, smooth); g.restore()
      g.drawCircle(w / 2, w / 2, min(eye.pupil * open, EyeArt.R * 0.62f) * w / 2 / EyeArt.R, black)
      shine.alpha = 255; g.drawCircle(w * 0.635f, w * 0.355f, w * 0.045f, shine)
      shine.alpha = 216; g.drawCircle(w * 0.568f, w * 0.438f, w * 0.018f, shine)
    }
  }
  /** A tall piece of lid whose edge travels. */
  private inner class Lid(c: Context, private val top: Boolean) : View(c) {
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = lidColor }
    private val shade = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.parseColor(skin.shade); alpha = 128 }
    private val crease = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.parseColor(skin.crease); style = Paint.Style.STROKE; strokeWidth = (if (top) 10 else 7) * d }
    private fun edge(y: Float) = Path().apply { moveTo(-40 * d, y); quadTo(width / 2f, y + (if (top) -2 else 2) * arch, width + 40 * d, y) }
    private fun lid(y: Float) = edge(y).apply { val far = if (top) 0f else height.toFloat() + 40 * d; lineTo(width + 40 * d, far); lineTo(-40 * d, far); close() }
    override fun onDraw(g: Canvas) {
      val y = if (top) height - 52 * d else 8 * d
      if (top) g.drawPath(lid(y + 22 * d), shade)
      g.drawPath(lid(y), fill)
      g.drawPath(edge(y), crease)
    }
  }
  private companion object {
    val SPRING = PathInterpolator(0.22f, 1.2f, 0.36f, 1f)
    val OUT = PathInterpolator(0.16f, 1f, 0.3f, 1f)
  }
}
