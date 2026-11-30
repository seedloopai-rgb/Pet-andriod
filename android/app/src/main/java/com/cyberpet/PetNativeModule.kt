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
import org.json.JSONArray
import org.json.JSONObject

/**
 * Puente con Android para lo que JS no puede hacer solo:
 *  - programar avisos aunque la app esté cerrada (AlarmManager)
 *  - actualizar el widget de la pantalla de inicio
 */
class PetNativeModule(private val ctx: ReactApplicationContext) :
  ReactContextBaseJavaModule(ctx) {

  override fun getName() = "PetNative"

  private fun prefs() = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  /** Programa un aviso para la hora `atMillis` (aproximada, ahorra batería). */
  @ReactMethod
  fun scheduleNotification(id: Double, atMillis: Double, title: String, body: String) {
    schedule(ctx, id.toInt(), atMillis.toLong(), title, body)
    // se guarda para volver a programarlo si se reinicia el móvil
    val pending = JSONArray(prefs().getString(KEY_PENDING, "[]"))
    pending.put(
      JSONObject()
        .put("id", id.toInt())
        .put("at", atMillis.toLong())
        .put("title", title)
        .put("body", body),
    )
    prefs().edit().putString(KEY_PENDING, pending.toString()).apply()
  }

  /** Cancela todos los avisos pendientes. */
  @ReactMethod
  fun cancelAllNotifications() {
    val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val ids = prefs().getStringSet(KEY_IDS, emptySet())!!
    for (s in ids) {
      am.cancel(alarmIntent(ctx, s.toInt(), null, null))
    }
    prefs().edit().remove(KEY_IDS).remove(KEY_PENDING).apply()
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
    const val KEY_PENDING = "pending_alarms"

    fun alarmIntent(ctx: Context, id: Int, title: String?, body: String?): PendingIntent {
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

    /** Alarma que suena aunque el móvil esté en reposo (Doze). */
    fun schedule(ctx: Context, id: Int, at: Long, title: String, body: String) {
      val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
      am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, alarmIntent(ctx, id, title, body))
      val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      val ids = p.getStringSet(KEY_IDS, emptySet())!!.toMutableSet()
      ids.add(id.toString())
      p.edit().putStringSet(KEY_IDS, ids).apply()
    }

    /** Tras reiniciar el móvil: vuelve a programar los avisos pendientes. */
    fun reschedulePending(ctx: Context) {
      val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      val arr = JSONArray(p.getString(KEY_PENDING, "[]"))
      val now = System.currentTimeMillis()
      for (i in 0 until arr.length()) {
        val o = arr.getJSONObject(i)
        // si ya pasó la hora mientras estaba apagado, avisa en un minuto
        val at = maxOf(o.getLong("at"), now + 60_000)
        schedule(ctx, o.getInt("id"), at, o.getString("title"), o.getString("body"))
      }
    }

    fun refreshWidgets(context: Context) {
      val mgr = AppWidgetManager.getInstance(context)
      val ids = mgr.getAppWidgetIds(ComponentName(context, PetWidgetProvider::class.java))
      if (ids.isNotEmpty()) PetWidgetProvider.render(context, mgr, ids)
    }
  }
}
