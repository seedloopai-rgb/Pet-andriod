package com.cyberpet

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import kotlin.math.abs
import kotlin.math.sqrt

/**
 * Acelerómetro para los gestos con el móvil. La detección se hace aquí para
 * no mandar 50 lecturas por segundo a JS; solo salen eventos:
 *  - petShake  { power }      agitar el móvil (power = nº de sacudidas)
 *  - petTilt   { x, y }       inclinación (-1..1), como mucho 10 veces/s
 *  - petFlip   { down }       boca abajo sobre la mesa / vuelta a girar
 *  - petDrop   {}             caída libre (se le ha caído el móvil)
 *  - petNear   { near }       mano cerca del sensor de proximidad
 *  - petLight  { dark }       la habitación se queda a oscuras / vuelve la luz
 *  - petSteps  { total }      podómetro del sistema (pasos desde el arranque)
 */
class PetMotionModule(private val ctx: ReactApplicationContext) :
  ReactContextBaseJavaModule(ctx), SensorEventListener {

  override fun getName() = "PetMotion"

  private val sm by lazy { ctx.getSystemService(Context.SENSOR_SERVICE) as SensorManager }
  private var running = false
  private var stepsOn = false
  private var near = false
  private var dark: Boolean? = null
  private var lastSteps = -1f

  // gravedad filtrada (paso bajo) y aceleración "lineal" (paso alto)
  private val g = floatArrayOf(0f, 0f, 9.81f)
  private val peaks = ArrayDeque<Long>()
  private var lastShake = 0L
  private var lastTiltAt = 0L
  private var lastTx = 0f
  private var lastTy = 0f
  private var downSince = 0L
  private var faceDown = false
  private var freeSince = 0L
  private var lastDrop = 0L

  private fun emit(event: String, fill: (com.facebook.react.bridge.WritableMap) -> Unit) {
    if (!ctx.hasActiveReactInstance()) return
    val m = Arguments.createMap()
    fill(m)
    ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit(event, m)
  }

  @ReactMethod
  fun start() {
    if (running) return
    val acc = sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) ?: return
    running = sm.registerListener(this, acc, SensorManager.SENSOR_DELAY_GAME)
    sm.getDefaultSensor(Sensor.TYPE_PROXIMITY)?.let {
      sm.registerListener(this, it, SensorManager.SENSOR_DELAY_NORMAL)
    }
    sm.getDefaultSensor(Sensor.TYPE_LIGHT)?.let {
      sm.registerListener(this, it, SensorManager.SENSOR_DELAY_NORMAL)
    }
    dark = null
  }

  @ReactMethod
  fun stop() {
    if (!running) return
    sm.unregisterListener(this)
    running = false
    peaks.clear()
    // el podómetro va aparte; si estaba encendido, se vuelve a registrar
    if (stepsOn) {
      stepsOn = false
      startSteps()
    }
  }

  /** Podómetro (necesita el permiso ACTIVITY_RECOGNITION). */
  @ReactMethod
  fun startSteps() {
    if (stepsOn) return
    val st = sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) ?: return
    lastSteps = -1f
    stepsOn = sm.registerListener(this, st, SensorManager.SENSOR_DELAY_NORMAL)
  }

  @ReactMethod
  fun stopSteps() {
    if (!stepsOn) return
    sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER)?.let { sm.unregisterListener(this, it) }
    stepsOn = false
  }

  @ReactMethod
  fun hasStepCounter(promise: com.facebook.react.bridge.Promise) {
    promise.resolve(sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) != null)
  }

  @ReactMethod
  fun available(promise: com.facebook.react.bridge.Promise) {
    promise.resolve(sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) != null)
  }

  @ReactMethod fun addListener(eventName: String) {}
  @ReactMethod fun removeListeners(count: Double) {}

  override fun invalidate() {
    stopSteps()
    stop()
    super.invalidate()
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}

  override fun onSensorChanged(e: SensorEvent) {
    when (e.sensor.type) {
      Sensor.TYPE_ACCELEROMETER -> onAccel(e)
      Sensor.TYPE_PROXIMITY -> {
        val isNear = e.values[0] < minOf(e.sensor.maximumRange, 3f)
        if (isNear != near) {
          near = isNear
          emit("petNear") { it.putBoolean("near", isNear) }
        }
      }
      Sensor.TYPE_LIGHT -> {
        val lux = e.values[0]
        // con histéresis para que no parpadee
        val d = when {
          lux < 6f -> true
          lux > 25f -> false
          else -> dark
        }
        if (d != null && d != dark) {
          val first = dark == null
          dark = d
          if (!first) emit("petLight") { it.putBoolean("dark", d) }
        }
      }
      Sensor.TYPE_STEP_COUNTER -> {
        val total = e.values[0]
        if (total != lastSteps) {
          lastSteps = total
          emit("petSteps") { it.putDouble("total", total.toDouble()) }
        }
      }
    }
  }

  private fun onAccel(e: SensorEvent) {
    val now = System.currentTimeMillis()
    val (ax, ay, az) = Triple(e.values[0], e.values[1], e.values[2])
    val a = 0.85f
    g[0] = a * g[0] + (1 - a) * ax
    g[1] = a * g[1] + (1 - a) * ay
    g[2] = a * g[2] + (1 - a) * az
    val lx = ax - g[0]
    val ly = ay - g[1]
    val lz = az - g[2]
    val linear = sqrt(lx * lx + ly * ly + lz * lz)
    val total = sqrt(ax * ax + ay * ay + az * az)

    // --- agitar: varios picos fuertes en poco tiempo ---
    if (linear > 14f && (peaks.isEmpty() || now - peaks.last() > 90)) peaks.addLast(now)
    while (peaks.isNotEmpty() && now - peaks.first() > 900) peaks.removeFirst()
    if (peaks.size >= 4 && now - lastShake > 1500) {
      lastShake = now
      val n = peaks.size
      peaks.clear()
      emit("petShake") { it.putInt("power", n) }
    }

    // --- caída libre: casi 0 g durante >180 ms ---
    if (total < 2.5f) {
      if (freeSince == 0L) freeSince = now
      if (now - freeSince > 180 && now - lastDrop > 3000) {
        lastDrop = now
        emit("petDrop") {}
      }
    } else freeSince = 0L

    // --- boca abajo: la gravedad apunta hacia la pantalla ---
    if (!faceDown && g[2] < -8f) {
      if (downSince == 0L) downSince = now
      if (now - downSince > 800) {
        faceDown = true
        emit("petFlip") { it.putBoolean("down", true) }
      }
    } else if (g[2] >= -8f) downSince = 0L
    if (faceDown && g[2] > 3f) {
      faceDown = false
      emit("petFlip") { it.putBoolean("down", false) }
    }

    // --- inclinación (para que los ojos "rueden" hacia abajo) ---
    if (now - lastTiltAt > 100) {
      val tx = (-g[0] / 9.81f).coerceIn(-1f, 1f)
      val ty = ((g[1] - 6.9f) / 6f).coerceIn(-1f, 1f) // en vertical, ~0
      if (abs(tx - lastTx) > 0.04f || abs(ty - lastTy) > 0.04f) {
        lastTiltAt = now
        lastTx = tx
        lastTy = ty
        emit("petTilt") {
          it.putDouble("x", tx.toDouble())
          it.putDouble("y", ty.toDouble())
        }
      }
    }
  }
}
