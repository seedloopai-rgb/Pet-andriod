import * as P from '../src/pet';
import { predictReminders } from '../src/native';

const T0 = new Date(2026, 0, 10, 12, 0).getTime(); // mediodía
const born = () => ({ ...P.newPet(T0, 'cat'), hatchedAt: T0 });

test('avisa de hambre cuando la barra va a bajar de 25', () => {
  const p = born();
  p.stats = { ...p.stats, hunger: 40 };
  const r = predictReminders(p, 'Michi', T0);
  const hunger = r.find(x => x.title.includes('hambre'))!;
  expect(hunger).toBeDefined();
  // 40 → 25 a 6 puntos/hora ≈ 2,5 h (en pasos de 10 min)
  expect((hunger.at - T0) / 3_600_000).toBeCloseTo(2.5, 0);
});

test('avisa antes de ir al hospital', () => {
  const p = born();
  p.stats = { hunger: 20, happiness: 20, hygiene: 80, energy: 80, health: 80 };
  const r = predictReminders(p, 'Michi', T0);
  expect(r.some(x => x.title.includes('malita'))).toBe(true);
});

test('no avisa de nada inmediato ni si está en el hospital o es un huevo', () => {
  expect(predictReminders({ ...born(), status: 'hospital' }, 'M', T0)).toEqual(
    [],
  );
  expect(predictReminders(P.newPet(T0, 'cat'), 'M', T0)).toEqual([]);
  const r = predictReminders(born(), 'M', T0);
  expect(r.every(x => x.at - T0 >= 15 * 60_000)).toBe(true);
  expect(r.length).toBeLessThanOrEqual(5);
});
