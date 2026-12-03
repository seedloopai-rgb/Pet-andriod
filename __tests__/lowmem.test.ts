/**
 * Modo ligero (móviles de 4-6 GB): el cerebro del móvil solo se carga si
 * hace falta, caché pequeña, y qué se suelta cuando Android pide memoria.
 */
const mockGenerate = jest.fn();
jest.mock('../src/gemini', () => {
  const actual = jest.requireActual('../src/gemini');
  return { ...actual, generate: (...a: any[]) => mockGenerate(...a) };
});
const mockRelease = jest.fn(async () => {});
const mockInit = jest.fn(async (..._a: any[]) => ({
  completion: jest.fn(async () => ({ content: '[feliz] Soy Qwen' })),
  release: mockRelease,
}));
jest.mock('llama.rn', () => ({
  initLlama: (...a: any[]) => mockInit(...a),
}));
jest.mock('@dr.pogodin/react-native-fs', () => ({
  DocumentDirectoryPath: '/d',
}));

import * as brain from '../src/brain';
import { GeminiError } from '../src/gemini';
import { fits, isLowRam, ramGb, whatToFree, TRIM } from '../src/memory';

const ctxInfo = {
  petName: 'Michi',
  feeling: 'bien',
  memory: [],
  events: [],
  ageDays: 0,
  persona: 'gatito',
  timeOfDay: 'las 12:00',
};
const hist: brain.ChatMessage[] = [{ role: 'user', content: 'hola' }];

beforeEach(() => {
  mockGenerate.mockReset();
  mockInit.mockClear();
  mockRelease.mockClear();
});

describe('RAM del móvil', () => {
  test('un móvil de 4 GB (3,6 GB reales) va en modo ligero', () => {
    expect(ramGb(3700)).toBe(4);
    expect(isLowRam(3700)).toBe(true);
    expect(isLowRam(5600)).toBe(true); // 6 GB
    expect(isLowRam(7600)).toBe(false); // 8 GB
  });
  test('qué cerebros caben', () => {
    expect(fits('qwen3-0.6b', 3700)).toBe(true);
    expect(fits('qwen3-1.7b', 3700)).toBe(false);
    expect(fits('gemma4-e4b', 7600)).toBe(false);
    expect(fits('qwen3-4b', 7600)).toBe(true);
  });
  test('qué se suelta cuando Android pide memoria', () => {
    expect(whatToFree(TRIM.BACKGROUND, false)).toEqual({
      brain: true,
      ear: true,
      voice: true,
    });
    // a la vista nunca se suelta el cerebro
    expect(whatToFree(TRIM.RUNNING_CRITICAL, true).brain).toBe(false);
    expect(whatToFree(TRIM.RUNNING_CRITICAL, true).ear).toBe(true);
    expect(whatToFree(TRIM.RUNNING_MODERATE, true)).toEqual({
      brain: false,
      ear: false,
      voice: false,
    });
  });
});

describe('cerebro del móvil bajo demanda', () => {
  test('con Gemini funcionando no se carga nunca', async () => {
    brain.setLowMemory(true);
    brain.setLocalModel(brain.MODELS[0]);
    brain.setOnline({ enabled: true, key: 'K', model: 'gemini-2.5-flash' });
    mockGenerate.mockResolvedValue('[feliz] ¡Hola!');
    const r = await brain.chat(ctxInfo, hist, () => {});
    expect(r.brain).toBe('gemini');
    expect(mockInit).not.toHaveBeenCalled();
    expect(brain.localLoaded()).toBe(false);
    expect(brain.hasLocalBrain()).toBe(true);
  });

  test('si Gemini falla, se carga y contesta (con caché pequeña)', async () => {
    mockGenerate.mockRejectedValue(new GeminiError('sin internet', 'network'));
    const parts: string[] = [];
    const r = await brain.chat(ctxInfo, hist, t => parts.push(t));
    expect(r.brain).toBe('local');
    expect(parts[0]).toMatch(/Despertando/);
    expect(mockInit).toHaveBeenCalledTimes(1);
    const params = mockInit.mock.calls[0][0];
    expect(params.n_ctx).toBe(2048);
    expect(params.cache_type_k).toBe('q8_0');
    expect(brain.localLoaded()).toBe(true);
  });

  test('si el móvil no admite la caché comprimida, prueba sin ella', async () => {
    await brain.releaseLocal();
    mockInit
      .mockRejectedValueOnce(
        new Error('V cache quantization requires flash_attn'),
      )
      .mockRejectedValueOnce(new Error('nope'));
    expect(await brain.ensureLocal()).toBe(true);
    expect(mockInit).toHaveBeenCalledTimes(3);
    expect(mockInit.mock.calls[2][0].cache_type_k).toBeUndefined();
  });

  test('se puede soltar y vuelve a cargarse al necesitarlo', async () => {
    expect(await brain.releaseLocal()).toBe(true);
    expect(mockRelease).toHaveBeenCalled();
    expect(brain.localLoaded()).toBe(false);
    expect(await brain.ensureLocal()).toBe(true);
  });

  test('en modo ligero la conversación que se le pasa es más corta', () => {
    const h = Array.from({ length: 40 }, (_, i) => i);
    expect(brain.windowed(h).length).toBeLessThan(12);
    brain.setLowMemory(false);
    expect(brain.windowed(h).length).toBeGreaterThanOrEqual(14);
  });
});

describe('perfiles según la RAM', () => {
  const { tierFor, profileFor, PROFILES } = require('../src/memory');
  test('cada móvil cae en su perfil', () => {
    expect(tierFor(3700)).toBe('mini'); // 4 GB
    expect(tierFor(5600)).toBe('light'); // 6 GB
    expect(tierFor(7500)).toBe('normal'); // 8 GB
    expect(tierFor(11400)).toBe('power'); // 12 GB
    expect(tierFor(15500)).toBe('power'); // 16 GB
    expect(profileFor(null).tier).toBe('normal');
  });
  test('cuanta más RAM, más recuerda y menos suelta', () => {
    const order = ['mini', 'light', 'normal', 'power'].map(t => PROFILES[t]);
    for (let i = 1; i < order.length; i++) {
      expect(order[i].window).toBeGreaterThanOrEqual(order[i - 1].window);
      expect(order[i].ctx).toBeGreaterThanOrEqual(order[i - 1].ctx);
      expect(order[i].backgroundMs).toBeGreaterThan(order[i - 1].backgroundMs);
    }
    expect(PROFILES.mini.preloadEar).toBe(false);
    expect(PROFILES.power.standbyLocal).toBe(true);
  });
  test('el cerebro recomendado siempre cabe en su móvil', () => {
    const { fits } = require('../src/memory');
    expect(fits(PROFILES.mini.bestModel, 3700)).toBe(true);
    expect(fits(PROFILES.light.bestModel, 5600)).toBe(true);
    expect(fits(PROFILES.normal.bestModel, 7500)).toBe(true);
    expect(fits(PROFILES.power.bestModel, 11400)).toBe(true);
  });
  test('el perfil llega al cerebro: caché y trozos más pequeños en 4 GB', async () => {
    brain.setBrainProfile(PROFILES.mini);
    await brain.releaseLocal();
    mockInit.mockClear();
    await brain.ensureLocal();
    const p = mockInit.mock.calls[0][0];
    expect(p.n_ctx).toBe(2048);
    expect(p.n_ubatch).toBe(256);
    expect(p.n_parallel).toBe(1);
    expect(
      brain.windowed(Array.from({ length: 30 }, (_, i) => i)).length,
    ).toBeLessThanOrEqual(8);
  });
});
