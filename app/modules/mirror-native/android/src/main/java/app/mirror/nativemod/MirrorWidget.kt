package app.mirror.nativemod

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.os.Build
import android.os.Bundle
import android.widget.RemoteViews
import org.json.JSONObject

/**
 * The home-screen widget: today's minutes on time-wasters and studying on all your devices, like the app's home: this
 * phone from Android's usage log (the same sorting as the app) plus off-screen study, the others from their live notes.
 * Refreshed by WatchService every few minutes; tapping it opens Mirror.
 */
class MirrorWidget : AppWidgetProvider() {
  // Recount, so the numbers are fresh even when the watcher is off.
  override fun onUpdate(c: Context, manager: AppWidgetManager, ids: IntArray) = refresh(c, force = true)
  // The eye is drawn for its size.
  override fun onAppWidgetOptionsChanged(c: Context, manager: AppWidgetManager, id: Int, options: Bundle?) = redraw(c)

  companion object {
    private var lastCount = 0L

    /** Today's totals from your laptop and computer (allToday in shared/src/live.ts). */
    fun learn(c: Context, notes: List<JSONObject>) {
      val today = WatchService.dayKey(System.currentTimeMillis())
      val mine = notes.filter { it.optString("device") != "phone" && WatchService.dayKey(it.optLong("at")) == today }
      WatchService.prefs(c).edit().putString("othersToday", JSONObject().put("day", today)
        .put("waste", mine.sumOf { it.optLong("wasteToday") }).put("study", mine.sumOf { it.optLong("studyToday") }).toString()).apply()
    }

    /** Counts and draws now, off the caller's thread. */
    fun redraw(c: Context) { val app = c.applicationContext; Thread { try { refresh(app, force = true) } catch (e: Exception) { android.util.Log.w("Mirror", "Widget failed", e) } }.start() }
    /** Android asks whether to put the widget on the home screen. False if this launcher can't. */
    fun pin(c: Context): Boolean {
      if (Build.VERSION.SDK_INT < 26) return false
      val manager = AppWidgetManager.getInstance(c)
      if (!manager.isRequestPinAppWidgetSupported) return false
      val me = ComponentName(c, MirrorWidget::class.java)
      // The question shows today's eye, not just Mirror's icon.
      try {
        val views = RemoteViews(c.packageName, R.layout.mirror_widget_eye)
        views.setImageViewBitmap(R.id.widget_eye, EyeWidget.picture(c, 160f, 170f, today(c), 0))
        return manager.requestPinAppWidget(me, Bundle().apply { putParcelable(AppWidgetManager.EXTRA_APPWIDGET_PREVIEW, views) }, null)
      } catch (e: Exception) { android.util.Log.w("Mirror", "No widget preview", e) }
      return manager.requestPinAppWidget(me, null, null)
    }
    /** Today for the eye, or null while Mirror may not see which apps are open. */
    private fun today(c: Context) = if (WatchService.appsFrom(c) != null && Usage.allowed(c)) EyeDay.of(c) else null

    /** Counts today and redraws every Mirror widget. At most once a minute; does nothing without widgets. */
    fun refresh(c: Context, force: Boolean = false) {
      val manager = AppWidgetManager.getInstance(c)
      val ids = manager.getAppWidgetIds(ComponentName(c, MirrorWidget::class.java))
      if (ids.isEmpty()) return
      val now = System.currentTimeMillis()
      if (!force && now - lastCount < 60_000) return
      lastCount = now
      // Today's eye, one picture for each widget's own size.
      val day = today(c)
      val until = Breaks.until(c)
      for (id in ids) try {
        val o = manager.getAppWidgetOptions(id)
        /** Its size from the launcher: narrow and tall while the phone is upright, wide and low on its side. */
        fun drawn(width: String, height: String) = RemoteViews(c.packageName, R.layout.mirror_widget_eye).also { views ->
          fun dp(key: String) = (o.getInt(key).takeIf { it > 0 } ?: 160).coerceAtLeast(80).toFloat()
          views.setImageViewBitmap(R.id.widget_eye, EyeWidget.picture(c, dp(width), dp(height), day, until))
          views.setContentDescription(R.id.widget_eye, EyeWidget.words(day, until))
          c.packageManager.getLaunchIntentForPackage(c.packageName)?.let { views.setOnClickPendingIntent(R.id.widget_eye, PendingIntent.getActivity(c, 7, it, PendingIntent.FLAG_IMMUTABLE)) }
        }
        manager.updateAppWidget(id, RemoteViews(drawn(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT), drawn(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT)))
      } catch (e: Exception) { android.util.Log.w("Mirror", "Widget eye failed", e) }
    }
  }
}
