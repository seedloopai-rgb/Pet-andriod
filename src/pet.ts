/**
 * Lógica tamagotchi: necesidades que bajan con el tiempo (también con la app
 * cerrada), acciones para cuidarla y hospital si se descuida.
 * Todo son funciones puras para poder probarlas fácilmente.
 */

import type { SpeciesId } from './species';

export type Stats = {
  hunger: number; // saciedad: 100 = llena, 0 = muerta de hambre
  happiness: number;
  hygiene: number;
  energy: number;
  health: number;
};

export type StatKey = keyof Stats;

export type PetState = {
  stats: Stats;
  status: 'awake' | 'sleeping' | 'hospital';
  hospitalUntil: number; // ms epoch
  lastTick: number; // ms epoch
  bornAt: number;
  lastPetAt: number; // último mimo (para limitar el spam)
  lastExerciseAt: number;
  hospitalVisits: number;
  species: SpeciesId | null;
  /** null = todavía es un huevo */
  hatchedAt: number | null;
  /** cuándo eclosiona el huevo (si se le dan toquecitos, antes) */
  hatchAt: number;
  /** media de lo bien cuidada que está (0..100): decide su forma adulta */
  care: number;
  /** cacas en el suelo (0..3) 💩 */
  poops: number;
  /** cuándo hará la próxima caca */
  nextPoopAt: number;
};

/** Cada cuánto hace caca (despierta); después de comer, antes. */
export const POOP_EVERY = 3 * 3_600_000;
export const POOP_AFTER_MEAL = 45 * 60_000;
export const MAX_POOPS = 3;

export const EGG_MS = 90_000; // el huevo tarda 1,5 min en eclosionar

export const HOSPITAL_MS = 3 * 60_000; // 3 minutos de recuperación

/** Puntos que pierde por hora despierta. */
const DECAY_AWAKE: Stats = {
  hunger: 6,
  happiness: 5,
  hygiene: 4,
  energy: 5,
  health: 0,
};

/** Durmiendo: casi no gasta y recupera energía. */
const DECAY_ASLEEP: Stats = {
  hunger: 3,
  happiness: 1,
  hygiene: 1,
  energy: -30,
  health: 0,
};

export const clamp = (n: number) => Math.max(0, Math.min(100, n));

export function newPet(
  now = Date.now(),
  species: SpeciesId | null = null,
): PetState {
  return {
    species,
    hatchedAt: null,
    hatchAt: now + EGG_MS,
    care: 70,
    poops: 0,
    nextPoopAt: now + POOP_EVERY,
    stats: { hunger: 80, happiness: 80, hygiene: 90, energy: 90, health: 100 },
    status: 'awake',
    hospitalUntil: 0,
    lastTick: now,
    bornAt: now,
    lastPetAt: 0,
    lastExerciseAt: 0,
    hospitalVisits: 0,
  };
}

const mapStats = (s: Stats, f: (v: number, k: StatKey) => number): Stats => ({
  hunger: clamp(f(s.hunger, 'hunger')),
  happiness: clamp(f(s.happiness, 'happiness')),
  hygiene: clamp(f(s.hygiene, 'hygiene')),
  energy: clamp(f(s.energy, 'energy')),
  health: clamp(f(s.health, 'health')),
});

/** ¿Debe ir al hospital? (hambre y felicidad muy bajas, o sin salud) */
export const needsHospital = (s: Stats) =>
  (s.hunger < 15 && s.happiness < 15) || s.health <= 0;

/** Avanza el tiempo. Se llama al abrir la app y cada pocos segundos. */
/** ¿Es de noche (22:00–7:00)? */
export const isNight = (now = Date.now()) => {
  const h = new Date(now).getHours();
  return h >= 22 || h < 7;
};

export function tick(p: PetState, now = Date.now()): PetState {
  // Si alguien cambió la hora hacia atrás, no hacemos nada raro
  const elapsedH = Math.max(0, now - p.lastTick) / 3_600_000;
  // Huevo: no gasta nada; eclosiona cuando le toca
  if (p.hatchedAt === null) {
    if (p.species && now >= p.hatchAt) {
      return { ...p, hatchedAt: now, lastTick: now };
    }
    return { ...p, lastTick: now };
  }
  if (p.status === 'hospital') {
    if (now >= p.hospitalUntil) {
      return {
        ...p,
        status: 'awake',
        lastTick: now,
        stats: {
          hunger: 70,
          happiness: 65,
          hygiene: 100,
          energy: 80,
          health: 100,
        },
      };
    }
    return { ...p, lastTick: now };
  }

  const rate = p.status === 'sleeping' ? DECAY_ASLEEP : DECAY_AWAKE;
  // despierta de noche se cansa más rápido
  const nightTired = p.status === 'awake' && isNight(now) ? 1.6 : 1;
  let stats = mapStats(
    p.stats,
    (v, k) => v - rate[k] * elapsedH * (k === 'energy' ? nightTired : 1),
  );

  // 💩 Cacas: aparecen mientras está despierta; dormida se aguanta
  let poops = p.poops ?? 0;
  let nextPoopAt = p.nextPoopAt ?? now + POOP_EVERY;
  if (p.status === 'awake') {
    while (now >= nextPoopAt && poops < MAX_POOPS) {
      poops += 1;
      nextPoopAt += POOP_EVERY;
    }
    if (poops >= MAX_POOPS && nextPoopAt < now) nextPoopAt = now + POOP_EVERY;
  } else if (now >= nextPoopAt) {
    nextPoopAt = now + 30 * 60_000;
  }
  // con cacas cerca se ensucia y se pone triste más rápido
  if (poops > 0) {
    stats = {
      ...stats,
      hygiene: clamp(stats.hygiene - 4 * poops * elapsedH),
      happiness: clamp(stats.happiness - 2 * poops * elapsedH),
    };
  }

  // La salud baja si sus necesidades están descuidadas, y sube si está bien
  const s = stats;
  const neglect =
    (s.hunger < 20 ? 1 : 0) +
    (s.happiness < 20 ? 1 : 0) +
    (s.hygiene < 15 ? 1 : 0) +
    (s.energy < 10 ? 1 : 0) +
    (poops >= MAX_POOPS ? 1 : 0);
  const healthDelta = neglect > 0 ? -6 * neglect : 2;
  stats = { ...stats, health: clamp(s.health + healthDelta * elapsedH) };

  // "Nota de cuidados": media móvil (~1 día) de cómo están sus barras
  const avg =
    (stats.hunger +
      stats.happiness +
      stats.hygiene +
      stats.energy +
      stats.health) /
    5;
  const care = clamp(p.care + (avg - p.care) * Math.min(1, elapsedH / 24));

  let status = p.status;
  // Se despierta sola cuando ha recargado
  if (status === 'sleeping' && stats.energy >= 100) status = 'awake';

  if (needsHospital(stats)) {
    return {
      ...p,
      stats,
      status: 'hospital',
      hospitalUntil: now + HOSPITAL_MS,
      hospitalVisits: p.hospitalVisits + 1,
      care: clamp(care - 15),
      poops: 0, // en el hospital se lo limpian todo
      nextPoopAt: now + POOP_EVERY,
      lastTick: now,
    };
  }
  return { ...p, stats, status, care, poops, nextPoopAt, lastTick: now };
}

/** Limpiar una caca 🧹 */
export function cleanPoop(p: PetState): PetState {
  if (!p.poops) return p;
  return { ...apply(p, { happiness: 3, hygiene: 2 }), poops: p.poops - 1 };
}

/** Progreso de recuperación en el hospital (0..1). */
export function hospitalProgress(p: PetState, now = Date.now()) {
  if (p.status !== 'hospital') return 1;
  return clamp(100 - ((p.hospitalUntil - now) / HOSPITAL_MS) * 100) / 100;
}

/* ---------------- Acciones ---------------- */

export type Food = {
  id: string;
  emoji: string;
  name: string;
  /** monedas (0 = gratis) */
  price: number;
  effect: Partial<Stats>;
};

export const FOODS: Food[] = [
  {
    id: 'apple',
    emoji: '🍎',
    name: 'Manzana',
    price: 0,
    effect: { hunger: 15, health: 4 },
  },
  {
    id: 'rice',
    emoji: '🍙',
    name: 'Onigiri',
    price: 0,
    effect: { hunger: 30, energy: 5 },
  },
  {
    id: 'milk',
    emoji: '🥛',
    name: 'Leche',
    price: 0,
    effect: { hunger: 10, energy: 8, health: 3 },
  },
  {
    id: 'carrot',
    emoji: '🥕',
    name: 'Zanahoria',
    price: 0,
    effect: { hunger: 12, health: 5 },
  },
  {
    id: 'fish',
    emoji: '🐟',
    name: 'Pescado',
    price: 5,
    effect: { hunger: 30, health: 6 },
  },
  {
    id: 'bone',
    emoji: '🦴',
    name: 'Hueso',
    price: 5,
    effect: { hunger: 20, happiness: 10 },
  },
  {
    id: 'meat',
    emoji: '🍗',
    name: 'Muslito',
    price: 6,
    effect: { hunger: 35, energy: 5 },
  },
  {
    id: 'berries',
    emoji: '🫐',
    name: 'Bayas',
    price: 3,
    effect: { hunger: 12, health: 6, happiness: 4 },
  },
  {
    id: 'bamboo',
    emoji: '🎋',
    name: 'Bambú',
    price: 3,
    effect: { hunger: 20, health: 4 },
  },
  {
    id: 'battery',
    emoji: '🔋',
    name: 'Pila',
    price: 4,
    effect: { energy: 25, hunger: 10 },
  },
  {
    id: 'shrimp',
    emoji: '🦐',
    name: 'Gamba',
    price: 5,
    effect: { hunger: 22, health: 5 },
  },
  {
    id: 'pepper',
    emoji: '🌶️',
    name: 'Guindilla',
    price: 4,
    effect: { hunger: 10, energy: 12, happiness: 8 },
  },
  {
    id: 'icecream',
    emoji: '🍦',
    name: 'Helado',
    price: 6,
    effect: { hunger: 8, happiness: 15, health: -2 },
  },
  {
    id: 'pizza',
    emoji: '🍕',
    name: 'Pizza',
    price: 8,
    effect: { hunger: 40, happiness: 8, hygiene: -6, health: -3 },
  },
  {
    id: 'cake',
    emoji: '🍰',
    name: 'Pastel',
    price: 10,
    effect: { hunger: 15, happiness: 20, health: -5 },
  },
  {
    id: 'sushi',
    emoji: '🍣',
    name: 'Sushi',
    price: 15,
    effect: { hunger: 35, happiness: 10, health: 5 },
  },
];

/** Comida favorita de cada especie (da felicidad extra) */
export const FAVORITE: Record<SpeciesId, string> = {
  cat: 'fish',
  dog: 'bone',
  bunny: 'carrot',
  fox: 'berries',
  panda: 'bamboo',
  axolotl: 'shrimp',
  dragon: 'pepper',
  robot: 'battery',
};

export type ActionResult = {
  pet: PetState;
  ok: boolean;
  /** Lo que "dice" la mascota (se usa como pista para Qwen y como texto) */
  line: string;
  /** Emoji que sale volando en pantalla */
  fx?: string;
};

const apply = (p: PetState, eff: Partial<Stats>): PetState => ({
  ...p,
  stats: mapStats(p.stats, (v, k) => v + (eff[k] ?? 0)),
});

function blocked(p: PetState): ActionResult | null {
  if (p.hatchedAt === null) {
    return {
      pet: p,
      ok: false,
      line: 'Todavía es un huevo… ¡dale toquecitos! 🥚',
    };
  }
  if (p.status === 'hospital') {
    return { pet: p, ok: false, line: 'Está en el hospital recuperándose 🏥' };
  }
  if (p.status === 'sleeping') {
    return {
      pet: p,
      ok: false,
      line: 'Zzz… está dormida. Despiértala primero 💤',
    };
  }
  return null;
}

export function feed(p: PetState, food: Food): ActionResult {
  const b = blocked(p);
  if (b) return b;
  if (p.stats.hunger >= 95) {
    return {
      pet: apply(p, { happiness: -2 }),
      ok: false,
      line: '¡Estoy llenísima! No puedo más 🤢',
      fx: '🙅',
    };
  }
  const fav = p.species !== null && FAVORITE[p.species] === food.id;
  // después de comer, la siguiente caca llega antes
  const digest = {
    ...p,
    nextPoopAt: Math.min(
      p.nextPoopAt ?? Infinity,
      Date.now() + POOP_AFTER_MEAL,
    ),
  };
  return {
    pet: apply(
      digest,
      fav
        ? { ...food.effect, happiness: (food.effect.happiness ?? 0) + 12 }
        : food.effect,
    ),
    ok: true,
    line: fav
      ? `¡¡${food.name}!! ¡Mi comida favorita! 😍`
      : `¡Ñam ñam! ¡${food.name}!`,
    fx: food.emoji,
  };
}

export function wash(p: PetState): ActionResult {
  const b = blocked(p);
  if (b) return b;
  const happy = p.stats.hygiene < 50 ? 8 : 2;
  return {
    pet: apply(p, { hygiene: 100, happiness: happy }),
    ok: true,
    line:
      p.stats.hygiene < 50
        ? '¡Por fin! Burbujitas~ 🫧'
        : '¡Más limpia que nunca! ✨',
    fx: '🫧',
  };
}

/** Ejercicio: `score` = toques conseguidos en el minijuego (0..30+) */
export function exercise(
  p: PetState,
  score: number,
  now = Date.now(),
): ActionResult {
  const b = blocked(p);
  if (b) return b;
  if (p.stats.energy < 15) {
    return {
      pet: p,
      ok: false,
      line: 'Estoy agotada… necesito dormir 😪',
      fx: '💤',
    };
  }
  const k = Math.min(1, score / 25); // 25 toques = ejercicio perfecto
  return {
    pet: {
      ...apply(p, {
        energy: -20,
        hunger: -12,
        hygiene: -15,
        health: 6 + 10 * k,
        happiness: 5 + 15 * k,
      }),
      lastExerciseAt: now,
    },
    ok: true,
    line:
      k >= 1
        ? '¡Récord! ¡Soy una máquina! 💪'
        : k > 0.5
        ? '¡Uf, buen ejercicio! 💦'
        : 'Uff… algo es algo 😅',
    fx: '💪',
  };
}

export function sleep(p: PetState): ActionResult {
  if (p.status === 'hospital') return blocked(p)!;
  if (p.status === 'sleeping') {
    return {
      pet: { ...p, status: 'awake' },
      ok: true,
      line: '¡Buenos días! ☀️',
      fx: '☀️',
    };
  }
  if (p.stats.energy > 85) {
    return { pet: p, ok: false, line: '¡No tengo sueño! Quiero jugar 😝' };
  }
  return {
    pet: { ...p, status: 'sleeping' },
    ok: true,
    line: 'Buenas noches… 💤',
    fx: '💤',
  };
}

/** Toquecito al huevo: lo acerca a eclosionar. */
export function tapEgg(p: PetState, now = Date.now()): PetState {
  if (p.hatchedAt !== null) return p;
  return { ...p, hatchAt: Math.max(now, p.hatchAt - 6000) };
}

/** Progreso del huevo (0..1). */
export const eggProgress = (p: PetState, now = Date.now()) =>
  p.hatchedAt !== null
    ? 1
    : clamp(100 - ((p.hatchAt - now) / EGG_MS) * 100) / 100;

/** Mimos al tocarle los ojos (máx. un punto de felicidad cada 20 s). */
export function pet(p: PetState, now = Date.now()): PetState {
  if (p.status !== 'awake' || now - p.lastPetAt < 20_000) return p;
  return { ...apply(p, { happiness: 4 }), lastPetAt: now };
}

/** Hablar con ella también la hace un poco más feliz. */
export const chatted = (p: PetState) =>
  p.status === 'awake' ? apply(p, { happiness: 2 }) : p;

/** Lo más urgente que necesita ahora (o null si está bien). */
export function topNeed(s: Stats): StatKey | null {
  const order: StatKey[] = [
    'health',
    'hunger',
    'energy',
    'hygiene',
    'happiness',
  ];
  let worst: StatKey | null = null;
  for (const k of order) {
    if (s[k] < 35 && (worst === null || s[k] < s[worst])) worst = k;
  }
  return worst;
}

/** Descripción de su estado para que Qwen hable de ello. */
export function describeForAI(p: PetState): string {
  const s = p.stats;
  const lvl = (v: number, bad: string, mid: string, good: string) =>
    v < 30 ? bad : v < 65 ? mid : good;
  const parts = [
    lvl(
      s.hunger,
      'tienes MUCHA hambre',
      'tienes un poco de hambre',
      'estás bien alimentada',
    ),
    lvl(
      s.happiness,
      'estás triste y aburrida',
      'estás normal de ánimo',
      'estás muy feliz',
    ),
    lvl(
      s.hygiene,
      'estás sucia y quieres un baño',
      'estás un poco sucia',
      'estás limpita',
    ),
    lvl(
      s.energy,
      'tienes muchísimo sueño',
      'estás algo cansada',
      'tienes mucha energía',
    ),
    lvl(
      s.health,
      'te encuentras mal, malita',
      'no estás del todo bien',
      'estás sana',
    ),
  ];
  return parts.join(', ');
}

/** Edad en días (para que "crezca"). */
export const ageDays = (p: PetState, now = Date.now()) =>
  Math.floor((now - p.bornAt) / 86_400_000);
