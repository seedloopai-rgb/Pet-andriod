package com.cyberpet

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat

/** Muestra el aviso cuando llega la hora ("¡Michi tiene hambre!"). */
class PetAlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val title = intent.getStringExtra("title") ?: return
    val body = intent.getStringExtra("body") ?: ""
    val id = intent.getIntExtra("id", 1)

    // el widget también se actualiza (las barras han bajado)
    PetNativeModule.refreshWidgets(context)

    if (Build.VERSION.SDK_INT >= 33 &&
      ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) !=
      PackageManager.PERMISSION_GRANTED
    ) return

    ensureChannel(context)
    val open = context.packageManager.getLaunchIntentForPackage(context.packageName)
    val pi = PendingIntent.getActivity(
      context, 0, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    val n = NotificationCompat.Builder(context, CHANNEL)
      .setSmallIcon(R.drawable.ic_stat_pet)
      .setContentTitle(title)
      .setContentText(body)
      .setStyle(NotificationCompat.BigTextStyle().bigText(body))
      .setContentIntent(pi)
      .setAutoCancel(true)
      .setPriority(NotificationCompat.PRIORITY_DEFAULT)
      .build()
    NotificationManagerCompat.from(context).notify(id, n)
  }

  companion object {
    const val CHANNEL = "pet_needs"
    fun ensureChannel(context: Context) {
      if (Build.VERSION.SDK_INT < 26) return
      val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (nm.getNotificationChannel(CHANNEL) != null) return
      nm.createNotificationChannel(
        NotificationChannel(CHANNEL, "Tu mascota", NotificationManager.IMPORTANCE_DEFAULT).apply {
          description = "Avisos cuando tu cibermascota necesita algo"
        },
      )
    }
  }
}
