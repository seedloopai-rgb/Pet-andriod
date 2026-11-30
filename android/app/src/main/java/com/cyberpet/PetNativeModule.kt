package com.cyberpet

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/**
 * Puente con Android para lo que JS no puede hacer solo:
 *  - programar avisos aunque la app esté cerrada (AlarmManager)
 *  - actualizar el widget de la pantalla de inicio
 */
class PetNativeModule(private val ctx: ReactApplicationContext) :
  ReactContextBaseJavaModule(ctx) {

  override fun getName() = "PetNative"

  private fun prefs() = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  private fun alarmIntent(id: Int, title: String?, body: String?): PendingIntent {
    val i = Intent(ctx, PetAlarmReceiver::class.java).apply {
      action = "com.cyberpet.PET_ALARM_$id"
      putExtra("id", id)
      if (title != null) putExtra("title", title)
      if (body != null) putExtra("body", body)
    }
    return PendingIntent.getBroadcast(
      ctx, id, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  /** Programa un aviso para la hora `atMillis` (aproximada, ahorra batería). */
  @ReactMethod
  fun scheduleNotification(id: Double, atMillis: Double, title: String, body: String) {
    val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val pi = alarmIntent(id.toInt(), title, body)
    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMillis.toLong(), pi)
    val ids = prefs().getStringSet(KEY_IDS, emptySet())!!.toMutableSet()
    ids.add(id.toInt().toString())
    prefs().edit().putStringSet(KEY_IDS, ids).apply()
  }

  /** Cancela todos los avisos pendientes. */
  @ReactMethod
  fun cancelAllNotifications() {
    val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val ids = prefs().getStringSet(KEY_IDS, emptySet())!!
    for (s in ids) {
      am.cancel(alarmIntent(s.toInt(), null, null))
    }
    prefs().edit().remove(KEY_IDS).apply()
  }

  /** Guarda el estado de la mascota (JSON) y redibuja los widgets. */
  @ReactMethod
  fun updateWidget(json: String) {
    prefs().edit().putString(KEY_WIDGET, json).apply()
    refreshWidgets(ctx)
  }

  companion object {
    const val PREFS = "cyberpet"
    const val KEY_IDS = "alarm_ids"
    const val KEY_WIDGET = "widget_state"

    fun refreshWidgets(context: Context) {
      val mgr = AppWidgetManager.getInstance(context)
      val ids = mgr.getAppWidgetIds(ComponentName(context, PetWidgetProvider::class.java))
      if (ids.isNotEmpty()) PetWidgetProvider.render(context, mgr, ids)
    }
  }
}
