package com.cyberpet

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.widget.RemoteViews
import org.json.JSONObject
import kotlin.math.max
import kotlin.math.min

/**
 * Widget de pantalla de inicio: los ojos de tu mascota (según cómo esté)
 * y sus barras. Calcula cuánto han bajado las barras desde la última vez
 * que se abrió la app, igual que el juego.
 */
class PetWidgetProvider : AppWidgetProvider() {

  override fun onUpdate(context: Context, mgr: AppWidgetManager, ids: IntArray) {
    render(context, mgr, ids)
  }

  companion object {
    private const val BG = 0xFF0B0F1A.toInt()

    data class State(
      val name: String,
      val emoji: String,
      val status: String,
      val hunger: Float,
      val happiness: Float,
      val hygiene: Float,
      val energy: Float,
      val eye: Int,
    )

    /** Lee el JSON guardado por la app y aplica el paso del tiempo. */
    fun readState(context: Context): State? {
      val raw = context
        .getSharedPreferences(PetNativeModule.PREFS, Context.MODE_PRIVATE)
        .getString(PetNativeModule.KEY_WIDGET, null) ?: return null
      return try {
        val j = JSONObject(raw)
        val st = j.getJSONObject("stats")
        val status = j.optString("status", "awake")
        val hours = max(0.0, (System.currentTimeMillis() - j.optDouble("lastTick", 0.0)) / 3_600_000.0)
        val asleep = status == "sleeping"
        val frozen = status == "hospital" || status == "egg"
        fun decay(key: String, awake: Double, sleeping: Double): Float {
          val v = st.optDouble(key, 50.0)
          if (frozen) return v.toFloat()
          val r = if (asleep) sleeping else awake
          return min(100.0, max(0.0, v - r * hours)).toFloat()
        }
        State(
          name = j.optString("name", "Pixi"),
          emoji = j.optString("emoji", "🤖"),
          status = status,
          hunger = decay("hunger", 6.0, 3.0),
          happiness = decay("happiness", 5.0, 1.0),
          hygiene = decay("hygiene", 4.0, 1.0),
          energy = decay("energy", 5.0, -30.0),
          eye = Color.parseColor(j.optString("eye", "#5ef2ff")),
        )
      } catch (e: Exception) {
        null
      }
    }

    /** Fotos que guarda la app en files/widget/<emoción>.png */
    private fun facePicture(context: Context, mood: String): Bitmap? {
      val dir = java.io.File(context.filesDir, "widget")
      for (name in listOf(mood, if (mood == "sleepy") "sad" else "neutral", "neutral")) {
        val f = java.io.File(dir, "$name.png")
        if (f.exists()) {
          val b = BitmapFactory.decodeFile(f.absolutePath)
          if (b != null) return b
        }
      }
      return null
    }

    private fun moodOf(s: State): String = when {
      s.status == "hospital" -> "sick"
      s.status == "sleeping" -> "sleeping"
      s.status == "egg" -> "egg"
      min(s.hunger, s.happiness) < 25 -> "sad"
      s.energy < 20 -> "sleepy"
      s.happiness > 70 -> "happy"
      else -> "neutral"
    }

    /** Dibuja los ojos como en la app: rectángulos redondeados con párpados. */
    fun drawEyes(mood: String, eyeColor: Int): Bitmap {
      val w = 440
      val h = 200
      val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
      val c = Canvas(bmp)
      val p = Paint(Paint.ANTI_ALIAS_FLAG)
      if (mood == "egg") {
        p.color = Color.parseColor("#fff1cf")
        c.drawOval(RectF(160f, 10f, 280f, 190f), p)
        p.color = Color.parseColor("#e8b04a")
        c.drawCircle(200f, 70f, 14f, p)
        c.drawCircle(250f, 130f, 18f, p)
        return bmp
      }
      val ew = 120f
      val eh = 160f
      val gap = 50f
      val top = (h - eh) / 2
      val color = if (mood == "sick") Color.parseColor("#b5d96b") else eyeColor
      for (k in 0..1) {
        val left = (w - 2 * ew - gap) / 2 + k * (ew + gap)
        val r = RectF(left, top, left + ew, top + eh)
        val clip = Path().apply { addRoundRect(r, 54f, 54f, Path.Direction.CW) }
        c.save()
        c.clipPath(clip)
        p.color = color
        c.drawRect(r, p)
        p.color = Color.WHITE
        c.drawCircle(left + 34f, top + 38f, 15f, p)
        c.drawCircle(left + 68f, top + 70f, 7f, p)
        p.color = BG
        val cx = left + ew / 2
        val tilt = if (k == 0) -1f else 1f
        when (mood) {
          "happy" -> c.drawCircle(cx, top + eh * 0.5f + ew * 0.62f, ew * 0.62f, p)
          "sleeping" -> {
            c.drawRect(left, top, left + ew, top + eh * 0.6f, p)
            c.drawCircle(cx, top + eh * 0.64f + ew * 0.62f, ew * 0.62f, p)
          }
          "sleepy" -> c.drawRect(left, top, left + ew, top + eh * 0.5f, p)
          "sad", "sick" -> {
            c.save()
            c.rotate(18f * tilt, cx, top)
            c.drawRect(left - ew, top - eh, left + 2 * ew, top + eh * 0.36f, p)
            c.restore()
          }
        }
        c.restore()
      }
      return bmp
    }

    fun render(context: Context, mgr: AppWidgetManager, ids: IntArray) {
      val s = readState(context)
      for (id in ids) {
        val v = RemoteViews(context.packageName, R.layout.pet_widget)
        if (s == null) {
          v.setTextViewText(R.id.widget_name, "Abre la app 🥚")
          v.setImageViewBitmap(R.id.widget_eyes, drawEyes("egg", Color.WHITE))
        } else {
          val mood = moodOf(s)
          v.setTextViewText(R.id.widget_name, "${s.emoji} ${s.name}")
          v.setTextViewText(
            R.id.widget_status,
            when (mood) {
              "sick" -> "🏥 en el hospital"
              "sleeping" -> "💤 durmiendo"
              "egg" -> "🥚 a punto de nacer"
              "sad" -> "🥺 te necesita"
              "sleepy" -> "😪 tiene sueño"
              "happy" -> "💖 feliz"
              else -> "✨ bien"
            },
          )
          // foto de la cara anime hecha por la app (si existe) o dibujo sencillo
          val pic = facePicture(context, mood)
          v.setImageViewBitmap(R.id.widget_eyes, pic ?: drawEyes(mood, s.eye))
          v.setProgressBar(R.id.bar_hunger, 100, s.hunger.toInt(), false)
          v.setProgressBar(R.id.bar_happiness, 100, s.happiness.toInt(), false)
          v.setProgressBar(R.id.bar_hygiene, 100, s.hygiene.toInt(), false)
          v.setProgressBar(R.id.bar_energy, 100, s.energy.toInt(), false)
        }
        val open = context.packageManager.getLaunchIntentForPackage(context.packageName)
        val pi = PendingIntent.getActivity(
          context, 0, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        v.setOnClickPendingIntent(R.id.widget_root, pi)
        mgr.updateAppWidget(id, v)
      }
    }
  }
}
