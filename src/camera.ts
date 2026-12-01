/**
 * La mascota "te ve" con la cámara frontal (opcional, con permiso).
 * Módulo nativo: android/app/src/main/java/com/cyberpet/PetCameraModule.kt
 * Ninguna imagen sale del módulo nativo: solo dónde está tu cara y si sonríes.
 */
import {
  NativeEventEmitter,
  NativeModules,
  PermissionsAndroid,
  Platform,
} from 'react-native';

type CameraNative = {
  start(): Promise<boolean>;
  stop(): void;
  available(): Promise<boolean>;
};

const Native: CameraNative | undefined = NativeModules.PetCamera;

export type FaceEvent = {
  present: boolean;
  /** -1 (izquierda de la pantalla) .. 1 (derecha) */
  x: number;
  /** -1 (arriba) .. 1 (abajo) */
  y: number;
  /** 0..1 probabilidad de sonrisa */
  smile: number;
};

type Listener = (f: FaceEvent) => void;
const listeners = new Set<Listener>();
let sub: { remove(): void } | null = null;

/** Escucha la cara (no enciende la cámara: eso lo hace startCamera). */
export function onFace(l: Listener): () => void {
  listeners.add(l);
  if (Native && !sub) {
    const em = new NativeEventEmitter(NativeModules.PetCamera);
    sub = em.addListener('petFace', (d: any) => {
      const f: FaceEvent = {
        present: !!d?.present,
        x: Number(d?.x) || 0,
        y: Number(d?.y) || 0,
        smile: Number(d?.smile) || 0,
      };
      listeners.forEach(fn => fn(f));
    });
  }
  return () => {
    listeners.delete(l);
    if (!listeners.size) {
      sub?.remove();
      sub = null;
    }
  };
}

/** null si se puede usar; si no, el motivo para enseñárselo al usuario. */
export async function cameraCheck(): Promise<string | null> {
  if (Platform.OS !== 'android' || !Native)
    return 'La cámara no está disponible en este móvil 😕';
  try {
    if (!(await Native.available()))
      return 'Este móvil no tiene cámara frontal 😕';
    const r = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.CAMERA,
    );
    if (r !== PermissionsAndroid.RESULTS.GRANTED)
      return 'Necesito el permiso de «Cámara». Puedes darlo en Ajustes → Apps → Cyber Pet → Permisos.';
    return null;
  } catch {
    return 'No pude preparar la cámara 😕';
  }
}

export async function startCamera(): Promise<boolean> {
  try {
    if (!Native) return false;
    const ok = await PermissionsAndroid.check(
      PermissionsAndroid.PERMISSIONS.CAMERA,
    );
    if (!ok) return false;
    return !!(await Native.start());
  } catch {
    return false;
  }
}

export function stopCamera() {
  Native?.stop();
}

/**
 * Lógica de reacciones a la cara (pura, para probarla): decide si saludar,
 * celebrar una sonrisa o echarte de menos.
 */
export type FaceMemory = {
  seen: boolean;
  lastSeen: number;
  lastHello: number;
  lastSmile: number;
  smileSince: number;
  missed: boolean;
};

export const NEW_FACE_MEMORY: FaceMemory = {
  seen: false,
  lastSeen: 0,
  lastHello: 0,
  lastSmile: 0,
  smileSince: 0,
  missed: false,
};

export function faceReaction(
  m: FaceMemory,
  f: FaceEvent | null,
  now: number,
): { memory: FaceMemory; react: 'hello' | 'smile' | 'miss' | null } {
  const mem = { ...m };
  if (f && f.present) {
    let react: 'hello' | 'smile' | null = null;
    // vuelves tras un rato sin verte (o la primera vez)
    if (
      !mem.seen &&
      now - mem.lastSeen > 20_000 &&
      now - mem.lastHello > 60_000
    ) {
      react = 'hello';
      mem.lastHello = now;
    }
    mem.seen = true;
    mem.missed = false;
    mem.lastSeen = now;
    if (f.smile > 0.7) {
      if (!mem.smileSince) mem.smileSince = now;
      if (
        !react &&
        now - mem.smileSince > 600 &&
        now - mem.lastSmile > 20_000
      ) {
        react = 'smile';
        mem.lastSmile = now;
      }
    } else mem.smileSince = 0;
    return { memory: mem, react };
  }
  // sin cara
  if (f && !f.present) {
    mem.seen = false;
    mem.smileSince = 0;
    return { memory: mem, react: null };
  }
  // comprobación periódica (f = null): ¿hace mucho que no te ve?
  if (!mem.seen && mem.lastSeen && !mem.missed && now - mem.lastSeen > 25_000) {
    mem.missed = true;
    return { memory: mem, react: 'miss' };
  }
  return { memory: mem, react: null };
}
