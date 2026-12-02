/**
 * Air hockey: física que no se atasca y una mascota que ataca, defiende…
 * y a la que se le puede ganar.
 */
import {
  GOAL_L,
  GOAL_R,
  Hockey,
  R_PUCK,
  hit,
  newHockey,
  serve,
  step,
} from '../src/hockeyLogic';

const A = 1.6;
const DT = 1 / 60;

/** Juega `secs` segundos; `player` decide dónde pone el dedo. */
function play(
  secs: number,
  player: (h: Hockey, t: number) => { x: number; y: number } | null,
  serveAfterPetGoal: 'me' | 'pet' = 'me',
) {
  let h = newHockey(A, 'pet');
  const goals = { me: 0, pet: 0 };
  let hitsPet = 0;
  for (let i = 0; i < secs * 60; i++) {
    const r = step(h, DT, player(h, i * DT));
    h = r.h;
    if (r.events.includes('hitPet')) hitsPet++;
    // la ficha nunca se sale por los lados
    expect(h.puck.x).toBeGreaterThanOrEqual(R_PUCK - 1e-9);
    expect(h.puck.x).toBeLessThanOrEqual(1 - R_PUCK + 1e-9);
    if (r.events.includes('goalMe')) {
      goals.me++;
      h = serve(h, 'pet');
    } else if (r.events.includes('goalPet')) {
      goals.pet++;
      h = serve(h, serveAfterPetGoal);
    }
  }
  return { goals, hitsPet };
}

test('una ficha lanzada recto a su portería vacía es gol', () => {
  let h = newHockey(A);
  h = {
    ...h,
    pet: { x: 0.12, y: 0.1, vx: 0, vy: 0 },
    puck: { x: 0.5, y: 0.3, vx: 0, vy: -3 },
  };
  let goal = false;
  for (let i = 0; i < 30 && !goal; i++) {
    const r = step(h, DT, null);
    goal = r.events.includes('goalMe');
    h = r.h;
  }
  expect(goal).toBe(true);
});

test('fuera de la portería la ficha rebota en el fondo', () => {
  let h = newHockey(A);
  h = {
    ...h,
    pet: { x: 0.9, y: 0.6, vx: 0, vy: 0 },
    puck: { x: 0.12, y: 0.2, vx: 0, vy: -2 },
  };
  for (let i = 0; i < 20; i++) {
    const r = step(h, DT, null);
    expect(r.events).not.toContain('goalMe');
    h = r.h;
  }
  expect(h.puck.vy).toBeGreaterThan(0);
  expect(GOAL_L).toBeLessThan(GOAL_R);
});

test('el golpe del mazo empuja la ficha y respeta la velocidad máxima', () => {
  const r = hit(
    { x: 0.5, y: 1.0, vx: 0, vy: 0 },
    { x: 0.5, y: 1.1, vx: 0, vy: -20 },
  );
  expect(r.hit).toBe(true);
  expect(r.puck.vy).toBeLessThan(0);
  expect(Math.hypot(r.puck.vx, r.puck.vy)).toBeLessThanOrEqual(3.2 + 1e-9);
});

test('si te quedas en un lado, la mascota tira al hueco y marca', () => {
  const { goals, hitsPet } = play(40, () => ({ x: 0.2, y: A - 0.12 }), 'pet');
  expect(hitsPet).toBeGreaterThan(0);
  expect(goals.pet).toBeGreaterThanOrEqual(2);
});

test('un jugador que ataca le gana goles (y el juego nunca se atasca)', () => {
  // jugador sencillo: se pone detrás de la ficha y la empuja hacia arriba
  const bot = (h: Hockey) => {
    const p = h.puck;
    if (p.y < A / 2) return { x: p.x, y: A - 0.2 };
    return { x: p.x + (p.x - 0.5) * 0.15, y: p.y + 0.02 };
  };
  const { goals } = play(120, bot);
  expect(goals.me).toBeGreaterThanOrEqual(1);
  expect(goals.me + goals.pet).toBeGreaterThanOrEqual(4);
});

test('si defiendes en el centro, tira al centro (y se le puede parar)', () => {
  const { goals } = play(40, () => ({ x: 0.5, y: A - 0.12 }), 'pet');
  expect(goals.pet).toBeLessThanOrEqual(1);
});

test('los niveles cambian lo rápida que es', () => {
  const { skillFor } = require('../src/hockeyLogic');
  expect(skillFor(0, 0, 'easy')).toBeLessThan(skillFor(0, 0, 'normal'));
  expect(skillFor(0, 0, 'hard')).toBeGreaterThan(skillFor(0, 0, 'normal'));
  // si va ganando de mucho, se relaja
  expect(skillFor(0, 3)).toBeLessThan(skillFor(0, 0));
});
