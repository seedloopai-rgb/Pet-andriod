package com.cyberpet

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.google.android.gms.nearby.Nearby
import com.google.android.gms.nearby.connection.AdvertisingOptions
import com.google.android.gms.nearby.connection.ConnectionInfo
import com.google.android.gms.nearby.connection.ConnectionLifecycleCallback
import com.google.android.gms.nearby.connection.ConnectionResolution
import com.google.android.gms.nearby.connection.ConnectionsStatusCodes
import com.google.android.gms.nearby.connection.DiscoveredEndpointInfo
import com.google.android.gms.nearby.connection.DiscoveryOptions
import com.google.android.gms.nearby.connection.EndpointDiscoveryCallback
import com.google.android.gms.nearby.connection.Payload
import com.google.android.gms.nearby.connection.PayloadCallback
import com.google.android.gms.nearby.connection.PayloadTransferUpdate
import com.google.android.gms.nearby.connection.Strategy

/**
 * Mascotas que se conocen: Nearby Connections de Google, que usa Bluetooth
 * para encontrarse y WiFi Direct (o Bluetooth) para hablar, sin internet.
 *
 * Eventos hacia JS: nearbyFound, nearbyLost, nearbyRequest, nearbyConnected,
 * nearbyDisconnected, nearbyMessage, nearbyError.
 */
class PetNearbyModule(private val ctx: ReactApplicationContext) :
  ReactContextBaseJavaModule(ctx) {

  override fun getName() = "PetNearby"

  private val client by lazy { Nearby.getConnectionsClient(ctx) }
  private val strategy = Strategy.P2P_CLUSTER
  private var myName = "Mascota"

  private fun emit(event: String, data: WritableMap) {
    ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit(event, data)
  }

  private fun map(vararg pairs: Pair<String, String>): WritableMap =
    Arguments.createMap().apply { pairs.forEach { putString(it.first, it.second) } }

  private val payloadCallback = object : PayloadCallback() {
    override fun onPayloadReceived(endpointId: String, payload: Payload) {
      val bytes = payload.asBytes() ?: return
      emit("nearbyMessage", map("id" to endpointId, "data" to String(bytes, Charsets.UTF_8)))
    }

    override fun onPayloadTransferUpdate(endpointId: String, update: PayloadTransferUpdate) {}
  }

  private val lifecycle = object : ConnectionLifecycleCallback() {
    override fun onConnectionInitiated(endpointId: String, info: ConnectionInfo) {
      // JS decide si se acepta (se pregunta al usuario cuando la otra
      // mascota es la que llama)
      emit(
        "nearbyRequest",
        map(
          "id" to endpointId,
          "name" to info.endpointName,
          "token" to info.authenticationDigits,
          "incoming" to info.isIncomingConnection.toString(),
        ),
      )
    }

    override fun onConnectionResult(endpointId: String, result: ConnectionResolution) {
      if (result.status.statusCode == ConnectionsStatusCodes.STATUS_OK) {
        emit("nearbyConnected", map("id" to endpointId))
      } else {
        emit("nearbyDisconnected", map("id" to endpointId, "reason" to "rejected"))
      }
    }

    override fun onDisconnected(endpointId: String) {
      emit("nearbyDisconnected", map("id" to endpointId, "reason" to "lost"))
    }
  }

  private val discovery = object : EndpointDiscoveryCallback() {
    override fun onEndpointFound(endpointId: String, info: DiscoveredEndpointInfo) {
      emit("nearbyFound", map("id" to endpointId, "name" to info.endpointName))
    }

    override fun onEndpointLost(endpointId: String) {
      emit("nearbyLost", map("id" to endpointId))
    }
  }

  /** Anunciarse y buscar a la vez. `name` = perfil corto en JSON. */
  @ReactMethod
  fun start(name: String, promise: Promise) {
    myName = name
    val serviceId = SERVICE_ID
    client.startAdvertising(
      myName, serviceId, lifecycle,
      AdvertisingOptions.Builder().setStrategy(strategy).build(),
    ).addOnFailureListener { e ->
      emit("nearbyError", map("where" to "advertise", "message" to (e.message ?: "")))
    }
    client.startDiscovery(
      serviceId, discovery,
      DiscoveryOptions.Builder().setStrategy(strategy).build(),
    ).addOnSuccessListener { promise.resolve(true) }
      .addOnFailureListener { e -> promise.reject("discovery", e.message ?: "discovery failed", e) }
  }

  @ReactMethod
  fun stop() {
    client.stopAdvertising()
    client.stopDiscovery()
    client.stopAllEndpoints()
  }

  @ReactMethod
  fun connect(endpointId: String, promise: Promise) {
    client.requestConnection(myName, endpointId, lifecycle)
      .addOnSuccessListener { promise.resolve(true) }
      .addOnFailureListener { e -> promise.reject("connect", e.message ?: "connect failed", e) }
  }

  @ReactMethod
  fun accept(endpointId: String) {
    client.acceptConnection(endpointId, payloadCallback)
  }

  @ReactMethod
  fun reject(endpointId: String) {
    client.rejectConnection(endpointId)
  }

  @ReactMethod
  fun send(endpointId: String, json: String) {
    client.sendPayload(endpointId, Payload.fromBytes(json.toByteArray(Charsets.UTF_8)))
  }

  @ReactMethod
  fun disconnect(endpointId: String) {
    client.disconnectFromEndpoint(endpointId)
  }

  // Necesarios para NativeEventEmitter en JS
  @ReactMethod
  fun addListener(eventName: String) {}

  @ReactMethod
  fun removeListeners(count: Double) {}

  companion object {
    const val SERVICE_ID = "com.cyberpet.friends"
  }
}
