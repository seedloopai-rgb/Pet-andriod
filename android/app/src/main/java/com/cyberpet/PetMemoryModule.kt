package com.cyberpet

import android.app.ActivityManager
import android.content.ComponentCallbacks2
import android.content.Context
import android.content.res.Configuration
import android.os.Debug
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule

/**
 * Memoria RAM: cuánta tiene el móvil, cuánta usa la app y avisos de Android
 * cuando le falta memoria (onTrimMemory) para soltar lo que no se use.
 *   petTrimMemory { level }
 */
class PetMemoryModule(private val ctx: ReactApplicationContext) :
  ReactContextBaseJavaModule(ctx) {

  override fun getName() = "PetMemory"

  private val callbacks = object : ComponentCallbacks2 {
    override fun onTrimMemory(level: Int) {
      if (!ctx.hasActiveReactInstance()) return
      val m = Arguments.createMap()
      m.putInt("level", level)
      ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit("petTrimMemory", m)
    }

    override fun onConfigurationChanged(newConfig: Configuration) {}

    @Deprecated("Deprecated in Java")
    override fun onLowMemory() = onTrimMemory(ComponentCallbacks2.TRIM_MEMORY_COMPLETE)
  }

  init {
    ctx.applicationContext.registerComponentCallbacks(callbacks)
  }

  override fun invalidate() {
    ctx.applicationContext.unregisterComponentCallbacks(callbacks)
    super.invalidate()
  }

  @ReactMethod
  fun getInfo(promise: Promise) {
    try {
      val am = ctx.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
      val mi = ActivityManager.MemoryInfo()
      am.getMemoryInfo(mi)
      val dmi = Debug.MemoryInfo()
      Debug.getMemoryInfo(dmi)
      val m = Arguments.createMap()
      m.putDouble("totalMb", mi.totalMem / 1048576.0)
      m.putDouble("availMb", mi.availMem / 1048576.0)
      m.putBoolean("lowMemory", mi.lowMemory)
      m.putBoolean("lowRamDevice", am.isLowRamDevice)
      // lo que ocupa la app de verdad (PSS), en MB
      m.putDouble("appMb", dmi.totalPss / 1024.0)
      m.putDouble("nativeMb", Debug.getNativeHeapAllocatedSize() / 1048576.0)
      promise.resolve(m)
    } catch (e: Exception) {
      promise.reject("mem", e.message, e)
    }
  }

  @ReactMethod fun addListener(eventName: String) {}
  @ReactMethod fun removeListeners(count: Double) {}
}
