/**
 * 🧠 Memoria RAM: la app se ajusta a la potencia del móvil (4, 6, 8, 12+ GB).
 * Módulo nativo: android/app/src/main/java/com/cyberpet/PetMemoryModule.kt
 */
import { NativeEventEmitter, NativeModules } from 'react-native';

export type MemInfo = {
  totalMb: number;
  availMb: number;
  lowMemory: boolean;
  lowRamDevice: boolean;
  appMb: number;
  nativeMb: number;
};

const Native: { getInfo(): Promise<MemInfo> } | undefined =
  NativeModules.PetMemory;

export async function memInfo(): Promise<MemInfo | null> {
  try {
    return (await Native?.getInfo()) ?? null;
  } catch {
    return null;
  }
}

/** GB "de etiqueta" (un móvil de 4 GB dice ~3,6 GB de RAM total). */
export const ramGb = (totalMb: number) => Math.round(totalMb / 1024 + 0.4);

/* ---------------- Perfiles según la RAM del móvil ---------------- */

export type Tier = 'mini' | 'light' | 'normal' | 'power';

/**
 * Cómo se porta la app según la potencia del móvil. Idea: que la mascota
 * aparezca YA y lo pesado (oído, voz, cerebro) se cargue después, y que en
 * móviles justos se suelte lo que no se usa.
 */
export type Profile = {
  tier: Tier;
  label: string;
  /** cerebro del móvil: memoria de la conversación (tokens) */
  ctx: number;
  /** guardar esa memoria en 8 bits (la mitad de RAM) */
  kvQuant: boolean;
  /** trozo que lee de golpe (más pequeño = menos RAM, algo más lento) */
  ubatch: number;
  /** mensajes de la conversación que se le pasan, y de cuántos en cuántos se recorta */
  window: number;
  step: number;
  /** oído pequeño (base) aunque esté el grande descargado */
  smallEar: boolean;
  /** precargar oído / voz neuronal al despertar (en segundo plano) */
  preloadEar: boolean;
  preloadVoice: boolean;
  /** con Gemini, tener también el cerebro del móvil cargado de reserva */
  standbyLocal: boolean;
  /** soltar oído / voz tras este rato sin usarlos (0 = nunca) */
  earIdleMs: number;
  voiceIdleMs: number;
  /** soltarlo todo tras este rato en segundo plano */
  backgroundMs: number;
  /** el cerebro que mejor va en este móvil */
  bestModel: string;
};

const MIN = 60_000;

export const PROFILES: Record<Tier, Profile> = {
  // 4 GB o menos: lo justo y soltando todo enseguida
  mini: {
    tier: 'mini',
    label: '🪶 mínimo (4 GB)',
    ctx: 2048,
    kvQuant: true,
    ubatch: 256,
    window: 6,
    step: 3,
    smallEar: true,
    preloadEar: false,
    preloadVoice: false,
    standbyLocal: false,
    earIdleMs: 1 * MIN,
    voiceIdleMs: 1.5 * MIN,
    backgroundMs: 30_000,
    bestModel: 'qwen3-0.6b',
  },
  // 6 GB: ligero
  light: {
    tier: 'light',
    label: '🍃 ligero (6 GB)',
    ctx: 2048,
    kvQuant: true,
    ubatch: 512,
    window: 8,
    step: 4,
    smallEar: true,
    preloadEar: false,
    preloadVoice: true,
    standbyLocal: false,
    earIdleMs: 2 * MIN,
    voiceIdleMs: 3 * MIN,
    backgroundMs: 1 * MIN,
    bestModel: 'qwen3-1.7b',
  },
  // 8 GB: todo precargado, se suelta solo en segundo plano
  normal: {
    tier: 'normal',
    label: '🚀 normal (8 GB)',
    ctx: 4096,
    kvQuant: false,
    ubatch: 512,
    window: 14,
    step: 6,
    smallEar: false,
    preloadEar: true,
    preloadVoice: true,
    standbyLocal: false,
    earIdleMs: 0,
    voiceIdleMs: 0,
    backgroundMs: 5 * MIN,
    bestModel: 'qwen3-1.7b',
  },
  // 12 GB o más: todo listo siempre, y el cerebro del móvil de reserva
  power: {
    tier: 'power',
    label: '⚡ potente (12 GB o más)',
    ctx: 4096,
    kvQuant: false,
    ubatch: 512,
    window: 18,
    step: 6,
    smallEar: false,
    preloadEar: true,
    preloadVoice: true,
    standbyLocal: true,
    earIdleMs: 0,
    voiceIdleMs: 0,
    backgroundMs: 15 * MIN,
    bestModel: 'qwen3-4b',
  },
};

export function tierFor(totalMb: number): Tier {
  const gb = ramGb(totalMb);
  if (gb <= 4) return 'mini';
  if (gb <= 6) return 'light';
  if (gb <= 10) return 'normal';
  return 'power';
}

/** Perfil para este móvil (sin dato de RAM: normal). */
export const profileFor = (totalMb: number | null | undefined): Profile =>
  totalMb ? PROFILES[tierFor(totalMb)] : PROFILES.normal;

/** Modo ligero: móviles de 6 GB o menos. */
export const isLowRam = (totalMb: number) => ramGb(totalMb) <= 6;

/** RAM mínima recomendada (GB) para cada cerebro. */
export const MIN_RAM_GB: Record<string, number> = {
  'qwen3-0.6b': 3,
  'qwen3-1.7b': 6,
  'qwen3-4b': 8,
  'gemma4-e4b': 12,
};

/** ¿Cabe este cerebro en un móvil con esta RAM? */
export function fits(modelId: string, totalMb: number): boolean {
  return ramGb(totalMb) >= (MIN_RAM_GB[modelId] ?? 4);
}

/* Niveles de onTrimMemory de Android */
export const TRIM = {
  RUNNING_MODERATE: 5,
  RUNNING_LOW: 10,
  RUNNING_CRITICAL: 15,
  UI_HIDDEN: 20,
  BACKGROUND: 40,
  MODERATE: 60,
  COMPLETE: 80,
};

/** Android avisa de que le falta memoria. */
export function onTrimMemory(cb: (level: number) => void): () => void {
  if (!Native) return () => {};
  const em = new NativeEventEmitter(NativeModules.PetMemory);
  const sub = em.addListener('petTrimMemory', (d: any) =>
    cb(Number(d?.level) || 0),
  );
  return () => sub.remove();
}

/**
 * Qué soltar según el aviso de Android y si la app está a la vista:
 * - a la vista y memoria crítica → oído y voz neuronal (no el cerebro)
 * - en segundo plano → todo
 */
export function whatToFree(
  level: number,
  foreground: boolean,
): { brain: boolean; ear: boolean; voice: boolean } {
  if (!foreground && level >= TRIM.BACKGROUND)
    return { brain: true, ear: true, voice: true };
  if (level >= TRIM.UI_HIDDEN) return { brain: false, ear: true, voice: true };
  if (level >= TRIM.RUNNING_CRITICAL)
    return { brain: false, ear: true, voice: true };
  if (level >= TRIM.RUNNING_LOW)
    return { brain: false, ear: false, voice: true };
  return { brain: false, ear: false, voice: false };
}
