package com.cyberpet

import android.Manifest
import android.content.pm.PackageManager
import android.os.Handler
import android.os.Looper
import android.util.Size
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.face.FaceDetection
import com.google.mlkit.vision.face.FaceDetector
import com.google.mlkit.vision.face.FaceDetectorOptions
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import kotlin.math.abs

/**
 * La mascota "te ve": cámara frontal + detección de caras de ML Kit.
 * Las imágenes se analizan en el momento y se tiran: no se guardan ni se
 * envían. Solo sale hacia JS:
 *   petFace { present, x, y, smile }   x/y en -1..1 (dónde estás), smile 0..1
 * Va atada al ciclo de vida de la pantalla: en segundo plano se apaga sola.
 */
class PetCameraModule(private val ctx: ReactApplicationContext) :
  ReactContextBaseJavaModule(ctx) {

  override fun getName() = "PetCamera"

  private val main = Handler(Looper.getMainLooper())
  private var executor: ExecutorService? = null
  private var analysis: ImageAnalysis? = null
  private var provider: ProcessCameraProvider? = null
  private var detector: FaceDetector? = null
  private var lastAt = 0L
  private var busy = false
  private var lastPresent = false
  private var lastX = 0f
  private var lastY = 0f
  private var lastSmile = 0f

  private fun emit(present: Boolean, x: Float, y: Float, smile: Float) {
    if (!ctx.hasActiveReactInstance()) return
    val m = Arguments.createMap()
    m.putBoolean("present", present)
    m.putDouble("x", x.toDouble())
    m.putDouble("y", y.toDouble())
    m.putDouble("smile", smile.toDouble())
    ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit("petFace", m)
  }

  @ReactMethod
  fun available(promise: Promise) {
    promise.resolve(ctx.packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_FRONT))
  }

  @ReactMethod
  fun start(promise: Promise) {
    if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.CAMERA) !=
      PackageManager.PERMISSION_GRANTED
    ) {
      promise.reject("perm", "sin permiso de cámara")
      return
    }
    val owner = ctx.currentActivity as? LifecycleOwner
    if (owner == null) {
      promise.reject("activity", "sin pantalla")
      return
    }
    main.post {
      try {
        if (analysis != null) {
          promise.resolve(true)
          return@post
        }
        val future = ProcessCameraProvider.getInstance(ctx)
        future.addListener({
          try {
            val p = future.get()
            provider = p
            if (executor == null) executor = Executors.newSingleThreadExecutor()
            if (detector == null) {
              detector = FaceDetection.getClient(
                FaceDetectorOptions.Builder()
                  .setPerformanceMode(FaceDetectorOptions.PERFORMANCE_MODE_FAST)
                  .setClassificationMode(FaceDetectorOptions.CLASSIFICATION_MODE_ALL)
                  .setMinFaceSize(0.15f)
                  .build(),
              )
            }
            val a = ImageAnalysis.Builder()
              .setResolutionSelector(
                ResolutionSelector.Builder()
                  .setResolutionStrategy(
                    ResolutionStrategy(
                      Size(480, 360),
                      ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER,
                    ),
                  )
                  .build(),
              )
              .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
              .build()
            a.setAnalyzer(executor!!) { img -> analyze(img) }
            p.unbind(*listOfNotNull(analysis).toTypedArray())
            p.bindToLifecycle(owner, CameraSelector.DEFAULT_FRONT_CAMERA, a)
            analysis = a
            promise.resolve(true)
          } catch (e: Exception) {
            promise.reject("camera", e.message ?: "no se pudo abrir la cámara", e)
          }
        }, ContextCompat.getMainExecutor(ctx))
      } catch (e: Exception) {
        promise.reject("camera", e.message ?: "no se pudo abrir la cámara", e)
      }
    }
  }

  @ReactMethod
  fun stop() {
    main.post {
      analysis?.let {
        it.clearAnalyzer()
        provider?.unbind(it)
      }
      analysis = null
      lastPresent = false
    }
  }

  @ReactMethod fun addListener(eventName: String) {}
  @ReactMethod fun removeListeners(count: Double) {}

  override fun invalidate() {
    stop()
    executor?.shutdown()
    executor = null
    detector?.close()
    detector = null
    super.invalidate()
  }

  @androidx.annotation.OptIn(androidx.camera.core.ExperimentalGetImage::class)
  private fun analyze(img: ImageProxy) {
    val now = System.currentTimeMillis()
    val media = img.image
    val det = detector
    // ~5 análisis por segundo: suficiente y gasta poca batería
    if (busy || media == null || det == null || now - lastAt < 200) {
      img.close()
      return
    }
    busy = true
    lastAt = now
    val rot = img.imageInfo.rotationDegrees
    val w = if (rot % 180 == 0) img.width else img.height
    val h = if (rot % 180 == 0) img.height else img.width
    det.process(InputImage.fromMediaImage(media, rot))
      .addOnSuccessListener { faces ->
        val f = faces.maxByOrNull { it.boundingBox.width() * it.boundingBox.height() }
        if (f == null) {
          if (lastPresent) {
            lastPresent = false
            emit(false, 0f, 0f, 0f)
          }
        } else {
          val b = f.boundingBox
          // la imagen de la cámara frontal no va en espejo: tu derecha sale a
          // la izquierda de la foto, y en pantalla queremos mirar hacia ti
          val x = (-(b.exactCenterX() / w * 2f - 1f)).coerceIn(-1f, 1f)
          val y = (b.exactCenterY() / h * 2f - 1f).coerceIn(-1f, 1f)
          val smile = f.smilingProbability ?: 0f
          if (!lastPresent || abs(x - lastX) > 0.05f || abs(y - lastY) > 0.05f ||
            abs(smile - lastSmile) > 0.1f
          ) {
            lastPresent = true
            lastX = x
            lastY = y
            lastSmile = smile
            emit(true, x, y, smile)
          }
        }
      }
      .addOnCompleteListener {
        busy = false
        img.close()
      }
  }
}
