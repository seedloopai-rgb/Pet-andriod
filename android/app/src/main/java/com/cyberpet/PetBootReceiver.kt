package com.cyberpet

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Al encender el móvil (o actualizar la app) vuelve a programar los avisos. */
class PetBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      Intent.ACTION_BOOT_COMPLETED,
      Intent.ACTION_MY_PACKAGE_REPLACED,
      -> {
        PetNativeModule.reschedulePending(context)
        PetNativeModule.refreshWidgets(context)
      }
    }
  }
}
