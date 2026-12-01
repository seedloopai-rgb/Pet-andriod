/**
 * Paseos de verdad: el podómetro del móvil cuenta los pasos (incluso con la
 * app cerrada) y, al volver, la mascota "ha caminado contigo".
 * Funciones puras para poder probarlas.
 */
import type { PetState } from './pet';
import { clamp } from './pet';
import { today } from './shop';

export type StepsState = {
  /** último valor del contador del sistema (cuenta desde que se encendió el móvil) */
  lastTotal: number | null;
  /** día (AAAA-MM-DD) de `today` */
  day: string;
  /** pasos contados hoy */
  today: number;
  /** pasos de hoy que ya se han premiado */
  rewarded: number;
};

export const NO_STEPS: StepsState = {
  lastTotal: null,
  day: '',
  today: 0,
  rewarded: 0,
};

/** Cada cuántos pasos hay premio, y el máximo que cuenta al día. */
export const STEP_CHUNK = 500;
export const STEP_DAILY_CAP = 10_000;

const dayOf = (now: number) => today(now);

/**
 * Nuevo valor del contador del sistema. Devuelve el estado nuevo y cuántos
 * pasos son nuevos desde la última lectura.
 */
export function addSteps(
  s: StepsState,
  total: number,
  now = Date.now(),
): { steps: StepsState; added: number } {
  const day = dayOf(now);
  let today = s.day === day ? s.today : 0;
  let rewarded = s.day === day ? s.rewarded : 0;
  let added = 0;
  if (s.lastTotal !== null && total >= 0) {
    // si el móvil se reinició, el contador vuelve a 0
    added = total >= s.lastTotal ? total - s.lastTotal : total;
    // lecturas absurdas (cambio de móvil, etc.): no se cuentan
    if (added > 60_000) added = 0;
  }
  today += added;
  return {
    steps: { lastTotal: total, day, today, rewarded },
    added,
  };
}

/**
 * Premio por los pasos aún no premiados (en bloques de 500, hasta 10.000 al
 * día): cada bloque da salud, felicidad y una moneda, y da algo de hambre.
 */
export function rewardSteps(
  s: StepsState,
  pet: PetState,
): { steps: StepsState; pet: PetState; chunks: number; coins: number } {
  const counted = Math.min(s.today, STEP_DAILY_CAP);
  const chunks = Math.max(0, Math.floor((counted - s.rewarded) / STEP_CHUNK));
  if (!chunks || pet.hatchedAt === null || pet.status === 'hospital') {
    return { steps: s, pet, chunks: 0, coins: 0 };
  }
  const st = pet.stats;
  return {
    steps: { ...s, rewarded: s.rewarded + chunks * STEP_CHUNK },
    pet: {
      ...pet,
      stats: {
        ...st,
        health: clamp(st.health + 3 * chunks),
        happiness: clamp(st.happiness + 3 * chunks),
        hunger: clamp(st.hunger - 2 * chunks),
        energy: clamp(st.energy - 1 * chunks),
      },
    },
    chunks,
    coins: chunks,
  };
}
