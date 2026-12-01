import * as P from '../src/pet';
import { adultForm, stageOf, TEEN_AT, ADULT_AT } from '../src/species';

const H = 3_600_000;
const T0 = 1_700_000_000_000;
/** Una mascota ya nacida (los huevos no gastan nada). */
const born = (now = T0) => ({ ...P.newPet(now, 'cat'), hatchedAt: now });

describe('tamagotchi', () => {
  test('las necesidades bajan con el tiempo despierta', () => {
    const p = P.tick(born(), T0 + 2 * H);
    expect(p.stats.hunger).toBeCloseTo(80 - 12);
    expect(p.stats.happiness).toBeCloseTo(80 - 10);
    expect(p.status).toBe('awake');
  });

  test('dormida casi no gasta y recupera energía', () => {
    const asleep = { ...born(), status: 'sleeping' as const };
    asleep.stats = { ...asleep.stats, energy: 20 };
    const p = P.tick(asleep, T0 + 2 * H);
    expect(p.stats.energy).toBeCloseTo(80);
    expect(p.stats.hunger).toBeCloseTo(74);
  });

  test('una noche durmiendo (8 h) no la manda al hospital', () => {
    const asleep = { ...born(), status: 'sleeping' as const };
    const p = P.tick(asleep, T0 + 8 * H);
    expect(p.status).not.toBe('hospital');
  });

  test('con hambre y felicidad muy bajas va al hospital y luego vuelve curada', () => {
    const sad = born();
    sad.stats = { ...sad.stats, hunger: 10, happiness: 10 };
    const inH = P.tick(sad, T0 + 1000);
    expect(inH.status).toBe('hospital');
    expect(inH.hospitalVisits).toBe(1);
    expect(P.hospitalProgress(inH, T0 + 1000 + P.HOSPITAL_MS / 2)).toBeCloseTo(
      0.5,
      1,
    );
    const still = P.tick(inH, T0 + 1000 + P.HOSPITAL_MS / 2);
    expect(still.status).toBe('hospital');
    const back = P.tick(still, T0 + 1000 + P.HOSPITAL_MS + 1);
    expect(back.status).toBe('awake');
    expect(back.stats.health).toBe(100);
    expect(back.stats.hunger).toBeGreaterThan(50);
  });

  test('abandonada muchos días acaba en el hospital', () => {
    const p = P.tick(born(), T0 + 3 * 24 * H);
    expect(p.status).toBe('hospital');
  });

  test('comer sube el hambre y no deja pasar de 100', () => {
    const p = born();
    p.stats.hunger = 50;
    const r = P.feed(p, P.FOODS.find(f => f.id === 'pizza')!);
    expect(r.ok).toBe(true);
    expect(r.pet.stats.hunger).toBe(90);
    const full = P.feed(
      { ...r.pet, stats: { ...r.pet.stats, hunger: 98 } },
      P.FOODS[0],
    );
    expect(full.ok).toBe(false);
  });

  test('lavar deja la higiene al 100', () => {
    const p = born();
    p.stats.hygiene = 10;
    expect(P.wash(p).pet.stats.hygiene).toBe(100);
  });

  test('el ejercicio cansa, da hambre y sube salud y felicidad según los toques', () => {
    const p = born();
    p.stats.health = 50;
    const good = P.exercise(p, 25, T0).pet.stats;
    const bad = P.exercise(p, 2, T0).pet.stats;
    expect(good.energy).toBe(70);
    expect(good.hunger).toBe(68);
    expect(good.health).toBeGreaterThan(bad.health);
    expect(good.happiness).toBeGreaterThan(bad.happiness);
    p.stats.energy = 10;
    expect(P.exercise(p, 25, T0).ok).toBe(false);
  });

  test('en el hospital o dormida no se pueden hacer acciones', () => {
    const p = { ...born(), status: 'hospital' as const };
    expect(P.feed(p, P.FOODS[0]).ok).toBe(false);
    expect(P.wash({ ...p, status: 'sleeping' }).ok).toBe(false);
  });

  test('topNeed devuelve la necesidad más urgente', () => {
    const s = {
      hunger: 30,
      happiness: 20,
      hygiene: 90,
      energy: 90,
      health: 90,
    };
    expect(P.topNeed(s)).toBe('happiness');
    expect(P.topNeed({ ...s, happiness: 80, hunger: 80 })).toBeNull();
  });

  test('los mimos tienen límite de frecuencia', () => {
    const p = born();
    p.stats.happiness = 50;
    const a = P.pet(p, T0);
    const b = P.pet(a, T0 + 1000);
    expect(a.stats.happiness).toBe(54);
    expect(b.stats.happiness).toBe(54);
  });
});

describe('huevo y evolución', () => {
  test('el huevo no gasta y eclosiona a su hora', () => {
    const egg = P.newPet(T0, 'fox');
    const mid = P.tick(egg, T0 + 30_000);
    expect(mid.hatchedAt).toBeNull();
    expect(mid.stats).toEqual(egg.stats);
    const hatched = P.tick(mid, T0 + P.EGG_MS + 1);
    expect(hatched.hatchedAt).toBe(T0 + P.EGG_MS + 1);
  });

  test('los toquecitos adelantan la eclosión', () => {
    let egg = P.newPet(T0, 'cat');
    for (let i = 0; i < 5; i++) egg = P.tapEgg(egg, T0);
    expect(egg.hatchAt).toBe(T0 + P.EGG_MS - 30_000);
    expect(P.eggProgress(egg, T0)).toBeCloseTo(1 / 3, 2);
  });

  test('sin especie elegida el huevo no eclosiona', () => {
    expect(P.tick(P.newPet(T0), T0 + 10 * P.EGG_MS).hatchedAt).toBeNull();
  });

  test('la nota de cuidados baja si se descuida y el hospital la penaliza', () => {
    const p = born();
    p.stats = {
      hunger: 20,
      happiness: 20,
      hygiene: 20,
      energy: 20,
      health: 50,
    };
    const later = P.tick(p, T0 + 12 * 3_600_000);
    expect(later.care).toBeLessThan(p.care);
  });
});

describe('etapas', () => {
  test('bebé, joven y adulta según la edad desde que eclosionó', () => {
    const p = born();
    expect(stageOf(P.newPet(T0, 'cat'), T0)).toBe('egg');
    expect(stageOf(p, T0 + 1000)).toBe('baby');
    expect(stageOf(p, T0 + TEEN_AT + 1)).toBe('teen');
    expect(stageOf(p, T0 + ADULT_AT + 1)).toBe('adult');
  });
  test('la forma adulta depende de los cuidados', () => {
    expect(adultForm({ ...born(), care: 90 })).toBe('radiant');
    expect(adultForm({ ...born(), care: 55 })).toBe('normal');
    expect(adultForm({ ...born(), care: 10 })).toBe('naughty');
  });
});

describe('caca 💩', () => {
  test('hace caca cada 3 h despierta, como mucho 3, y se limpian una a una', () => {
    let p: P.PetState = born();
    p = P.tick(p, T0 + P.POOP_EVERY - 1000);
    expect(p.poops).toBe(0);
    p = P.tick(p, T0 + P.POOP_EVERY + 1000);
    expect(p.poops).toBe(1);
    // hora a hora, bien cuidada (así no acaba en el hospital)
    const full = {
      hunger: 100,
      happiness: 100,
      hygiene: 100,
      energy: 100,
      health: 100,
    };
    for (let h = 1; h <= 10; h++) {
      p = {
        ...P.tick(p, T0 + P.POOP_EVERY + h * 3_600_000),
        stats: { ...full },
      };
    }
    expect(p.poops).toBe(P.MAX_POOPS);
    p = { ...p, stats: { ...p.stats, happiness: 50 } };
    p = P.cleanPoop(p);
    expect(p.poops).toBe(P.MAX_POOPS - 1);
    expect(p.stats.happiness).toBe(53);
  });
  test('dormida no hace caca', () => {
    const p = P.tick(
      { ...born(), status: 'sleeping' as const },
      T0 + 2 * P.POOP_EVERY,
    );
    expect(p.poops).toBe(0);
  });
  test('las cacas ensucian más rápido', () => {
    const clean = P.tick(born(), T0 + 3_600_000);
    const dirty = P.tick(
      { ...born(), poops: 3, nextPoopAt: T0 + 99 * P.POOP_EVERY },
      T0 + 3_600_000,
    );
    expect(dirty.stats.hygiene).toBeLessThan(clean.stats.hygiene - 10);
  });
});
