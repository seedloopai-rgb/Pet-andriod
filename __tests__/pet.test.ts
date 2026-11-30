import * as P from '../src/pet';

const H = 3_600_000;
const T0 = 1_700_000_000_000;

describe('tamagotchi', () => {
  test('las necesidades bajan con el tiempo despierta', () => {
    const p = P.tick(P.newPet(T0), T0 + 2 * H);
    expect(p.stats.hunger).toBeCloseTo(80 - 12);
    expect(p.stats.happiness).toBeCloseTo(80 - 10);
    expect(p.status).toBe('awake');
  });

  test('dormida casi no gasta y recupera energía', () => {
    const asleep = { ...P.newPet(T0), status: 'sleeping' as const };
    asleep.stats = { ...asleep.stats, energy: 20 };
    const p = P.tick(asleep, T0 + 2 * H);
    expect(p.stats.energy).toBeCloseTo(80);
    expect(p.stats.hunger).toBeCloseTo(74);
  });

  test('una noche durmiendo (8 h) no la manda al hospital', () => {
    const asleep = { ...P.newPet(T0), status: 'sleeping' as const };
    const p = P.tick(asleep, T0 + 8 * H);
    expect(p.status).not.toBe('hospital');
  });

  test('con hambre y felicidad muy bajas va al hospital y luego vuelve curada', () => {
    const sad = P.newPet(T0);
    sad.stats = { ...sad.stats, hunger: 10, happiness: 10 };
    const inH = P.tick(sad, T0 + 1000);
    expect(inH.status).toBe('hospital');
    expect(inH.hospitalVisits).toBe(1);
    expect(P.hospitalProgress(inH, T0 + 1000 + P.HOSPITAL_MS / 2)).toBeCloseTo(0.5, 1);
    const still = P.tick(inH, T0 + 1000 + P.HOSPITAL_MS / 2);
    expect(still.status).toBe('hospital');
    const back = P.tick(still, T0 + 1000 + P.HOSPITAL_MS + 1);
    expect(back.status).toBe('awake');
    expect(back.stats.health).toBe(100);
    expect(back.stats.hunger).toBeGreaterThan(50);
  });

  test('abandonada muchos días acaba en el hospital', () => {
    const p = P.tick(P.newPet(T0), T0 + 3 * 24 * H);
    expect(p.status).toBe('hospital');
  });

  test('comer sube el hambre y no deja pasar de 100', () => {
    const p = P.newPet(T0);
    p.stats.hunger = 50;
    const r = P.feed(p, P.FOODS.find(f => f.id === 'pizza')!);
    expect(r.ok).toBe(true);
    expect(r.pet.stats.hunger).toBe(90);
    const full = P.feed({ ...r.pet, stats: { ...r.pet.stats, hunger: 98 } }, P.FOODS[0]);
    expect(full.ok).toBe(false);
  });

  test('lavar deja la higiene al 100', () => {
    const p = P.newPet(T0);
    p.stats.hygiene = 10;
    expect(P.wash(p).pet.stats.hygiene).toBe(100);
  });

  test('el ejercicio cansa, da hambre y sube salud y felicidad según los toques', () => {
    const p = P.newPet(T0);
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
    const p = { ...P.newPet(T0), status: 'hospital' as const };
    expect(P.feed(p, P.FOODS[0]).ok).toBe(false);
    expect(P.wash({ ...p, status: 'sleeping' }).ok).toBe(false);
  });

  test('topNeed devuelve la necesidad más urgente', () => {
    const s = { hunger: 30, happiness: 20, hygiene: 90, energy: 90, health: 90 };
    expect(P.topNeed(s)).toBe('happiness');
    expect(P.topNeed({ ...s, happiness: 80, hunger: 80 })).toBeNull();
  });

  test('los mimos tienen límite de frecuencia', () => {
    const p = P.newPet(T0);
    p.stats.happiness = 50;
    const a = P.pet(p, T0);
    const b = P.pet(a, T0 + 1000);
    expect(a.stats.happiness).toBe(54);
    expect(b.stats.happiness).toBe(54);
  });
});
