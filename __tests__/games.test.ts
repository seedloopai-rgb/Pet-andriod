jest.mock('llama.rn', () => ({ initLlama: jest.fn() }));
jest.mock('@dr.pogodin/react-native-fs', () => ({
  DocumentDirectoryPath: '/d',
}));

import { checkAnswer, normalize, randomRiddle } from '../src/brain';
import { dayPhase, dim } from '../src/daynight';

describe('adivinanzas', () => {
  test('acepta la respuesta con artículos, tildes, mayúsculas y plurales', () => {
    expect(checkAnswer('Es el PLÁTANO!', 'plátano')).toBe(true);
    expect(checkAnswer('una pera', 'pera')).toBe(true);
    expect(checkAnswer('relojes', 'reloj')).toBe(true);
  });
  test('tolera una falta pequeña en palabras largas', () => {
    expect(checkAnswer('caracl', 'caracol')).toBe(true);
    expect(checkAnswer('arcoíris', 'arcoiris')).toBe(true);
  });
  test('rechaza respuestas incorrectas', () => {
    expect(checkAnswer('manzana', 'pera')).toBe(false);
    expect(checkAnswer('', 'luna')).toBe(false);
    expect(checkAnswer('ojo', 'ajo')).toBe(false);
  });
  test('normalize quita tildes y signos', () => {
    expect(normalize('¡Árbol, Niño!')).toBe('arbol nino');
  });
  test('las adivinanzas de reserva no contienen su respuesta', () => {
    for (let i = 0; i < 50; i++) {
      const r = randomRiddle();
      expect(normalize(r.question).split(' ')).not.toContain(
        normalize(r.answer),
      );
    }
  });
});

describe('día y noche', () => {
  const at = (h: number) => new Date(2026, 0, 10, h, 30).getTime();
  test('fases del día', () => {
    expect(dayPhase(at(8))).toBe('morning');
    expect(dayPhase(at(15))).toBe('day');
    expect(dayPhase(at(20))).toBe('evening');
    expect(dayPhase(at(23))).toBe('night');
    expect(dayPhase(at(3))).toBe('night');
  });
  test('dim oscurece de noche y no cambia de día', () => {
    expect(dim('#808080', 'day')).toBe('#808080');
    expect(dim('#808080', 'night')).toBe('#464646');
  });
});
