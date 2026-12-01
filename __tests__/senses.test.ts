/**
 * Sentidos nuevos: podómetro, cámara (reacciones) y arrastrar la comida.
 */
import { NO_STEPS, addSteps, rewardSteps } from '../src/steps';
import { NEW_FACE_MEMORY, faceReaction } from '../src/camera';
import { nearMouth } from '../src/DragFood';
import { newPet } from '../src/pet';

const hatched = () => ({
  ...newPet('cat' as any),
  hatchedAt: Date.now() - 1000,
  status: 'awake' as const,
  stats: { hunger: 60, happiness: 50, hygiene: 80, energy: 80, health: 70 },
});

describe('paseos 🚶', () => {
  const noon = new Date(2026, 11, 1, 12).getTime();

  test('la primera lectura solo fija la referencia', () => {
    const r = addSteps(NO_STEPS, 52_000, noon);
    expect(r.added).toBe(0);
    expect(r.steps.lastTotal).toBe(52_000);
  });

  test('cuenta los pasos nuevos y sobrevive a un reinicio del móvil', () => {
    let s = addSteps(NO_STEPS, 1000, noon).steps;
    s = addSteps(s, 1800, noon + 60_000).steps;
    expect(s.today).toBe(800);
    // reinicio: el contador vuelve a empezar
    s = addSteps(s, 300, noon + 120_000).steps;
    expect(s.today).toBe(1100);
  });

  test('al día siguiente empieza de cero', () => {
    let s = addSteps(NO_STEPS, 1000, noon).steps;
    s = addSteps(s, 4000, noon).steps;
    s = addSteps(s, 4500, noon + 24 * 3_600_000).steps;
    expect(s.today).toBe(500);
  });

  test('premia cada 500 pasos, una sola vez y con tope diario', () => {
    const pet = hatched();
    let s = { ...NO_STEPS, lastTotal: 0, day: 'x', today: 1200, rewarded: 0 };
    const r = rewardSteps(s, pet);
    expect(r.chunks).toBe(2);
    expect(r.coins).toBe(2);
    expect(r.pet.stats.health).toBe(76);
    expect(rewardSteps(r.steps, r.pet).chunks).toBe(0);
    s = { ...s, today: 50_000, rewarded: 0 };
    expect(rewardSteps(s, pet).chunks).toBe(20);
  });

  test('un huevo no gana nada', () => {
    const egg = { ...hatched(), hatchedAt: null };
    const s = { ...NO_STEPS, lastTotal: 0, today: 2000 };
    expect(rewardSteps(s, egg).chunks).toBe(0);
  });
});

describe('cámara 👀', () => {
  const face = (smile = 0) => ({ present: true, x: 0, y: 0, smile });
  const none = { present: false, x: 0, y: 0, smile: 0 };

  test('saluda al verte, celebra la sonrisa y te echa de menos', () => {
    let m = { ...NEW_FACE_MEMORY };
    let r = faceReaction(m, face(), 100_000);
    expect(r.react).toBe('hello');
    m = r.memory;
    r = faceReaction(m, face(0.9), 101_000);
    expect(r.react).toBe(null); // tiene que mantener la sonrisa un poco
    m = r.memory;
    r = faceReaction(m, face(0.9), 101_800);
    expect(r.react).toBe('smile');
    m = r.memory;
    r = faceReaction(m, face(0.95), 103_000);
    expect(r.react).toBe(null); // no repite enseguida
    m = r.memory;
    r = faceReaction(m, none, 104_000);
    m = r.memory;
    r = faceReaction(m, null, 120_000);
    expect(r.react).toBe(null);
    r = faceReaction(r.memory, null, 140_000);
    expect(r.react).toBe('miss');
    r = faceReaction(r.memory, null, 200_000);
    expect(r.react).toBe(null); // solo una vez
  });
});

describe('arrastrar la comida 🍎', () => {
  test('cerca de la boca sí, lejos no', () => {
    expect(nearMouth(200, 245, 400, 400)).toBe(true);
    expect(nearMouth(40, 360, 400, 400)).toBe(false);
  });
});
