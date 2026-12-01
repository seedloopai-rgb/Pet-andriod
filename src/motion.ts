/**
 * Gestos con el móvil (acelerómetro), vía nuestro módulo nativo
 * android/app/src/main/java/com/cyberpet/PetMotionModule.kt.
 *
 * Se usa un único sensor compartido: se enciende con el primer oyente y se
 * apaga con el último (y en segundo plano, para no gastar batería).
 */
import { AppState, NativeEventEmitter, NativeModules } from 'react-native';

type MotionNative = {
  start(): void;
  stop(): void;
};

const Native: MotionNative | undefined = NativeModules.PetMotion;

export type MotionEvent =
  | { type: 'shake'; power: number }
  | { type: 'tilt'; x: number; y: number }
  | { type: 'flip'; down: boolean }
  | { type: 'drop' };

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
