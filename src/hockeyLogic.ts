/**
 * Air hockey contra la mascota: física y "cerebro" del mazo de la mascota.
 * Coordenadas normalizadas: x de 0 a 1 (ancho de la mesa), y de 0 a A
 * (A = alto/ancho). La portería de la mascota está arriba (y = 0) y la tuya
 * abajo (y = A). Funciones puras para poder probarlas.
 */

export type Body = { x: number; y: number; vx: number; vy: number };

export type Hockey = {
  A: number;
  puck: Body;
  me: Body;
  pet: Body;
  /** 1 = normal; sube/baja un poco según el marcador (para que sea reñido) */
  petSkill: number;
};

export const R_MALLET = 0.085;
export const R_PUCK = 0.05;
export const GOAL_L = 0.3;
export const GOAL_R = 0.7;
export const MAX_PUCK = 3.2; // anchos de mesa por segundo
const MAX_ME = 7;
const PET_SPEED = 1.45;
/** fuerza máxima de sus tiros (la tuya es MAX_PUCK) */
const PET_SHOT = 2.6;
const BOUNCE = 0.9;
const FRICTION = 0.35;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function newHockey(A: number, serveTo: 'me' | 'pet' = 'me'): Hockey {
  return {
    A,
    puck: {
      x: 0.5,
      y: serveTo === 'me' ? A * 0.62 : A * 0.38,
      vx: 0,
      vy: 0,
    },
    me: { x: 0.5, y: A - 0.18, vx: 0, vy: 0 },
    pet: { x: 0.5, y: 0.18, vx: 0, vy: 0 },
    petSkill: 1,
  };
}

/** Saca la ficha del centro hacia quien ha recibido el gol. */
export function serve(h: Hockey, to: 'me' | 'pet'): Hockey {
  const n = newHockey(h.A, to);
  return { ...n, me: h.me, pet: { ...n.pet }, petSkill: h.petSkill };
}

/** Mueve tu mazo hacia donde está el dedo (solo en tu mitad). */
export function moveMe(h: Hockey, tx: number, ty: number, dt: number): Body {
  const x = clamp(tx, R_MALLET, 1 - R_MALLET);
  const y = clamp(ty, h.A / 2 + R_MALLET, h.A - R_MALLET);
  let dx = x - h.me.x;
  let dy = y - h.me.y;
  const d = Math.hypot(dx, dy);
  const max = MAX_ME * dt;
  if (d > max) {
    dx = (dx / d) * max;
    dy = (dy / d) * max;
  }
  return {
    x: h.me.x + dx,
    y: h.me.y + dy,
    vx: dt > 0 ? dx / dt : 0,
    vy: dt > 0 ? dy / dt : 0,
  };
}

/** Dónde quiere ir el mazo de la mascota. */
export function petTarget(h: Hockey): { x: number; y: number } {
  const { puck, pet, me, A } = h;
  const reach = R_MALLET + R_PUCK;
  if (puck.y < A / 2 + 0.02) {
    // la ficha está en su campo: ¡a por ella! Apunta al lado de tu
    // portería que dejas libre
    // si te has ido a un lado, tira al hueco; si defiendes en el centro,
    // tira al centro (y se le puede parar)
    const aimX =
      Math.abs(me.x - 0.5) < 0.12
        ? 0.5
        : me.x < 0.5
        ? GOAL_R - 0.06
        : GOAL_L + 0.06;
    const gx = aimX - puck.x;
    const gy = A - puck.y;
    const g = Math.hypot(gx, gy) || 1;
    const dx = gx / g;
    const dy = gy / g;
    // punto "detrás" de la ficha, en la línea del tiro
    const bx = puck.x - dx * (reach + 0.03);
    const by = puck.y - dy * (reach + 0.03);
    const mx = puck.x - pet.x;
    const my = puck.y - pet.y;
    const m = Math.hypot(mx, my) || 1;
    const aligned = (mx / m) * dx + (my / m) * dy;
    if (pet.y > puck.y - reach * 0.3) {
      // está por delante de la ficha: rodearla para no meterse gol
      const side = pet.x < puck.x ? -1 : 1;
      return { x: puck.x + side * reach * 1.1, y: puck.y - reach * 1.2 };
    }
    if (aligned > 0.93 || Math.hypot(pet.x - bx, pet.y - by) < 0.03) {
      // ¡golpe! a través de la ficha
      return { x: puck.x + dx * 0.1, y: puck.y + dy * 0.1 };
    }
    return { x: bx, y: by };
  }
  // la ficha está en tu campo: defender delante de su portería
  // (sigue la ficha a medias: deja huecos en las esquinas para que le
  // puedas marcar)
  const x = clamp(0.5 + (puck.x - 0.5) * 0.45, GOAL_L + 0.04, GOAL_R - 0.04);
  return { x, y: 0.16 };
}

/** Mueve el mazo de la mascota (con velocidad limitada: se le puede ganar). */
export function movePet(h: Hockey, dt: number): Body {
  const t = petTarget(h);
  const tx = clamp(t.x, R_MALLET, 1 - R_MALLET);
  const ty = clamp(t.y, R_MALLET, h.A / 2 - R_MALLET);
  let dx = tx - h.pet.x;
  let dy = ty - h.pet.y;
  const d = Math.hypot(dx, dy);
  // atacando es rápida; volviendo a defender, algo más lenta
  const attacking = h.puck.y < h.A / 2 + 0.02;
  const max = PET_SPEED * h.petSkill * (attacking ? 1 : 0.6) * dt;
  if (d > max) {
    dx = (dx / d) * max;
    dy = (dy / d) * max;
  }
  return {
    x: h.pet.x + dx,
    y: h.pet.y + dy,
    vx: dt > 0 ? dx / dt : 0,
    vy: dt > 0 ? dy / dt : 0,
  };
}

/** Choque mazo-ficha. Devuelve la ficha nueva y si ha habido golpe. */
export function hit(puck: Body, m: Body): { puck: Body; hit: boolean } {
  const dx = puck.x - m.x;
  const dy = puck.y - m.y;
  const d = Math.hypot(dx, dy);
  const min = R_MALLET + R_PUCK;
  if (d >= min) return { puck, hit: false };
  const nx = d ? dx / d : 0;
  const ny = d ? dy / d : 1;
  const p = { ...puck, x: m.x + nx * min, y: m.y + ny * min };
  const rvx = p.vx - m.vx;
  const rvy = p.vy - m.vy;
  const vn = rvx * nx + rvy * ny;
  if (vn < 0) {
    p.vx -= (1 + BOUNCE) * vn * nx;
    p.vy -= (1 + BOUNCE) * vn * ny;
  }
  // un golpecito mínimo para que nunca se quede pegada
  if (Math.hypot(p.vx, p.vy) < 0.4) {
    p.vx += nx * 0.4;
    p.vy += ny * 0.4;
  }
  const sp = Math.hypot(p.vx, p.vy);
  if (sp > MAX_PUCK) {
    p.vx = (p.vx / sp) * MAX_PUCK;
    p.vy = (p.vy / sp) * MAX_PUCK;
  }
  return { puck: p, hit: true };
}

export type StepEvent = 'goalMe' | 'goalPet' | 'hitMe' | 'hitPet' | 'wall';

/**
 * Avanza la física `dt` segundos (en subpasos para que la ficha rápida no
 * atraviese los mazos). `finger` = dónde está tu dedo (o null).
 */
export function step(
  h: Hockey,
  dt: number,
  finger: { x: number; y: number } | null,
): { h: Hockey; events: StepEvent[] } {
  const events: StepEvent[] = [];
  const N = 4;
  const sdt = dt / N;
  let s = h;
  let touchedMe = false;
  let touchedPet = false;
  for (let i = 0; i < N; i++) {
    const me = finger
      ? moveMe(s, finger.x, finger.y, sdt)
      : { ...s.me, vx: 0, vy: 0 };
    const pet = movePet(s, sdt);
    let puck = { ...s.puck };
    const f = Math.exp(-FRICTION * sdt);
    puck.vx *= f;
    puck.vy *= f;
    puck.x += puck.vx * sdt;
    puck.y += puck.vy * sdt;

    // paredes laterales
    if (puck.x < R_PUCK) {
      puck.x = R_PUCK;
      puck.vx = Math.abs(puck.vx) * BOUNCE;
      events.push('wall');
    } else if (puck.x > 1 - R_PUCK) {
      puck.x = 1 - R_PUCK;
      puck.vx = -Math.abs(puck.vx) * BOUNCE;
      events.push('wall');
    }
    // fondos (con portería en medio)
    const inGoal = puck.x > GOAL_L && puck.x < GOAL_R;
    if (puck.y < R_PUCK && !inGoal) {
      puck.y = R_PUCK;
      puck.vy = Math.abs(puck.vy) * BOUNCE;
      events.push('wall');
    } else if (puck.y > s.A - R_PUCK && !inGoal) {
      puck.y = s.A - R_PUCK;
      puck.vy = -Math.abs(puck.vy) * BOUNCE;
      events.push('wall');
    }
    if (puck.y < -R_PUCK) {
      events.push('goalMe'); // ¡gol tuyo!
      return { h: { ...s, puck, me, pet }, events };
    }
    if (puck.y > s.A + R_PUCK) {
      events.push('goalPet');
      return { h: { ...s, puck, me, pet }, events };
    }

    const a = hit(puck, me);
    puck = a.puck;
    if (a.hit) events.push('hitMe');
    const b = hit(puck, pet);
    puck = b.puck;
    if (b.hit) {
      events.push('hitPet');
      // sus tiros son más flojos cuanto más fácil es el nivel
      const max = PET_SHOT * Math.min(1, s.petSkill);
      const sp = Math.hypot(puck.vx, puck.vy);
      if (sp > max)
        puck = { ...puck, vx: (puck.vx / sp) * max, vy: (puck.vy / sp) * max };
    }
    touchedMe ||= a.hit;
    touchedPet ||= b.hit;
    if (touchedMe && touchedPet) {
      touchedMe = touchedPet = false;
      // aplastada entre los dos mazos: sale disparada de lado (como en la
      // mesa de verdad) y se separa de ellos
      const side = puck.x >= 0.5 ? -1 : 1;
      puck = {
        ...puck,
        x: clamp(puck.x + side * 0.02, R_PUCK, 1 - R_PUCK),
        vx: side * 2.2,
        vy: puck.vy * 0.3,
      };
    }
    // un mazo pegado a la pared no puede sacar la ficha de la mesa
    if (puck.x < R_PUCK) puck = { ...puck, x: R_PUCK, vx: Math.abs(puck.vx) };
    else if (puck.x > 1 - R_PUCK)
      puck = { ...puck, x: 1 - R_PUCK, vx: -Math.abs(puck.vx) };
    s = { ...s, puck, me, pet };
  }
  return { h: s, events };
}

/** Si va ganando de mucho se relaja; si va perdiendo, se esfuerza más. */
export function skillFor(
  myGoals: number,
  petGoals: number,
  level: HockeyLevel = 'normal',
): number {
  const diff = petGoals - myGoals;
  const rubber = diff >= 2 ? 0.75 : diff <= -2 ? 1.12 : 1;
  return LEVELS[level] * rubber;
}

export type HockeyLevel = 'easy' | 'normal' | 'hard';
// (el "difícil" es lo que antes era el normal: se notaba demasiado difícil)
export const LEVELS: Record<HockeyLevel, number> = {
  easy: 0.5,
  normal: 0.72,
  hard: 1,
};

export const HOCKEY_GOALS = 5;
