/**
 * Juegos de duelo: que la mascota sea buena rival… pero que se le pueda ganar.
 */
import {
  Board,
  DICE_GOAL,
  RACE_GOAL,
  petKeepsRolling,
  petRaceStep,
  petReflexMs,
  tttPetMove,
  tttWinner,
} from '../src/duelLogic';

const seq = (vals: number[]) => {
  let i = 0;
  return () => vals[i++ % vals.length];
};

describe('⭕ tres en raya', () => {
  const B = (s: string): Board =>
    s.split('').map(c => (c === 'X' ? 'X' : c === 'O' ? 'O' : null));

  test('detecta ganador y empate', () => {
    expect(tttWinner(B('XXX......'))).toBe('X');
    expect(tttWinner(B('O...O...O'))).toBe('O');
    expect(tttWinner(B('XOXXOOOXX'))).toBe('draw');
    expect(tttWinner(B('X........'))).toBe(null);
  });

  test('si puede ganar, gana', () => {
    expect(tttPetMove(B('OO.XX....'), seq([0.99]))).toBe(2);
  });

  test('normalmente te bloquea… pero a veces se despista', () => {
    expect(tttPetMove(B('XX..O....'), seq([0.9]))).toBe(2);
    expect(tttPetMove(B('XX..O....'), seq([0.1, 0.9, 0.5]), 0.25)).not.toBe(2);
  });

  test('siempre elige una casilla libre', () => {
    for (let k = 0; k < 200; k++) {
      const b: Board = Array.from({ length: 9 }, () =>
        Math.random() < 0.4 ? 'X' : null,
      );
      if (b.every(Boolean)) continue;
      expect(b[tttPetMove(b)]).toBeNull();
    }
  });
});

describe('🎲 dados', () => {
  test('se planta con 8 y no se pasa de la meta', () => {
    expect(petKeepsRolling(5, 0, 0)).toBe(true);
    expect(petKeepsRolling(9, 0, 0)).toBe(false);
    expect(petKeepsRolling(4, DICE_GOAL - 3, 0)).toBe(false);
  });
  test('arriesga más si va perdiendo', () => {
    expect(petKeepsRolling(10, 0, 15)).toBe(true);
  });
});

describe('⚡ reflejos y 🏁 carrera', () => {
  test('reacciona entre 0,3 y 0,9 s', () => {
    for (let k = 0; k < 500; k++) {
      const ms = petReflexMs();
      expect(ms).toBeGreaterThanOrEqual(300);
      expect(ms).toBeLessThanOrEqual(900);
    }
  });
  test('la carrera dura unos 6-8 s: se le puede ganar tocando rápido', () => {
    let total = 0;
    for (let run = 0; run < 50; run++) {
      let pos = 0;
      let ticks = 0;
      while (pos < RACE_GOAL) {
        pos = Math.max(0, pos + petRaceStep());
        ticks++;
      }
      total += ticks / 10;
    }
    const avg = total / 50;
    expect(avg).toBeGreaterThan(5.5);
    expect(avg).toBeLessThan(8.5);
  });
});
