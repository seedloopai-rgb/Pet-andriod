/**
 * Gestos con el móvil (acelerómetro), vía nuestro módulo nativo
 * android/app/src/main/java/com/cyberpet/PetMotionModule.kt.
 *
 * Se usa un único sensor compartido: se enciende con el primer oyente y se
 * apaga con el último (y en segundo plano, para no gastar batería).
 */
import {
  AppState,
  NativeEventEmitter,
  NativeModules,
  PermissionsAndroid,
  Platform,
} from 'react-native';

type MotionNative = {
  start(): void;
  stop(): void;
  startSteps?(): void;
  stopSteps?(): void;
  hasStepCounter?(): Promise<boolean>;
};

const Native: MotionNative | undefined = NativeModules.PetMotion;

export type MotionEvent =
  | { type: 'shake'; power: number }
  | { type: 'tilt'; x: number; y: number }
  | { type: 'flip'; down: boolean }
  | { type: 'drop' }
  | { type: 'near'; near: boolean }
  | { type: 'light'; dark: boolean }
  | { type: 'steps'; total: number };

type Listener = (e: MotionEvent) => void;

const listeners = new Set<Listener>();
let subs: { remove(): void }[] = [];
let appSub: { remove(): void } | null = null;
let on = false;

const fire = (e: MotionEvent) => listeners.forEach(l => l(e));

function power(active: boolean) {
  if (!Native || active === on) return;
  on = active;
  if (active) Native.start();
  else Native.stop();
}

function attach() {
  if (!Native || subs.length) return;
  const em = new NativeEventEmitter(NativeModules.PetMotion);
  subs = [
    em.addListener('petShake', (d: any) =>
      fire({ type: 'shake', power: Number(d?.power) || 4 }),
    ),
    em.addListener('petTilt', (d: any) =>
      fire({ type: 'tilt', x: Number(d?.x) || 0, y: Number(d?.y) || 0 }),
    ),
    em.addListener('petFlip', (d: any) =>
      fire({ type: 'flip', down: !!d?.down }),
    ),
    em.addListener('petDrop', () => fire({ type: 'drop' })),
    em.addListener('petNear', (d: any) =>
      fire({ type: 'near', near: !!d?.near }),
    ),
    em.addListener('petLight', (d: any) =>
      fire({ type: 'light', dark: !!d?.dark }),
    ),
    em.addListener('petSteps', (d: any) =>
      fire({ type: 'steps', total: Number(d?.total) || 0 }),
    ),
  ];
  appSub = AppState.addEventListener('change', st =>
    power(st === 'active' && listeners.size > 0),
  );
  power(AppState.currentState !== 'background');
}

function detach() {
  power(false);
  subs.forEach(s => s.remove());
  subs = [];
  appSub?.remove();
  appSub = null;
}

export const motionAvailable = () => !!Native;

/** Escucha los gestos con el móvil. Devuelve la función para dejar de escuchar. */
export function onMotion(l: Listener): () => void {
  listeners.add(l);
  attach();
  return () => {
    listeners.delete(l);
    if (!listeners.size) detach();
  };
}

/** Cuánto se ha agitado (para la reacción): flojito, mucho, muchísimo. */
export function shakeLevel(power: number): 'soft' | 'strong' | 'crazy' {
  return power >= 8 ? 'crazy' : power >= 6 ? 'strong' : 'soft';
}

/* ---- Podómetro (opcional, pide permiso) ---- */

export async function hasStepCounter(): Promise<boolean> {
  try {
    return !!(await Native?.hasStepCounter?.());
  } catch {
    return false;
  }
}

/** Pide el permiso de "actividad física" (Android 10+). */
export async function requestStepsPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  if (Number(Platform.Version) < 29) return true;
  try {
    const r = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.ACTIVITY_RECOGNITION,
    );
    return r === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return false;
  }
}

export async function stepsAllowed(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  if (Number(Platform.Version) < 29) return true;
  try {
    return await PermissionsAndroid.check(
      PermissionsAndroid.PERMISSIONS.ACTIVITY_RECOGNITION,
    );
  } catch {
    return false;
  }
}

export function setStepsOn(on: boolean) {
  if (on) Native?.startSteps?.();
  else Native?.stopSteps?.();
}
