/**
 * Regresión: el micro solo funcionaba una vez porque la librería nativa
 * libera el grabador al parar y nunca se volvía a inicializar.
 */
const mockNative = {
  recorder: null as null | { released: boolean },
  inits: 0,
  starts: 0,
  listener: null as null | ((d: string) => void),
};

jest.mock('@fugood/react-native-audio-pcm-stream', () => ({
  __esModule: true,
  default: {
    init: jest.fn(async () => {
      mockNative.inits++;
      mockNative.recorder = { released: false };
    }),
    start: jest.fn(() => {
      // como en Java: si no hay grabador, no hace nada
      if (!mockNative.recorder) return;
      mockNative.starts++;
      // emite 1 s de audio (32000 bytes) en trozos
      // 4000 bytes de "voz": muestras de ±3000 alternas
      const chunk = (globalThis as any).btoa(
        String.fromCharCode(
          ...Array.from({ length: 1000 }, () => [
            0xb8, 0x0b, 0x48, 0xf4,
          ]).flat(),
        ),
      );
      for (let i = 0; i < 8; i++) mockNative.listener?.(chunk);
    }),
    stop: jest.fn(() => {
      // como en Java: el hilo libera el grabador y lo pone a null
      mockNative.recorder = null;
    }),
    on: jest.fn((_e: string, cb: (d: string) => void) => {
      mockNative.listener = cb;
    }),
  },
}));
jest.mock('@dr.pogodin/react-native-fs', () => ({
  DocumentDirectoryPath: '/docs',
  exists: jest.fn(async () => true),
}));
jest.mock('@pocketpalai/react-native-speech', () => ({
  __esModule: true,
  TTSEngine: { OS_NATIVE: 'os', SUPERTONIC: 'supertonic' },
  default: {
    initialize: jest.fn(async () => {}),
    stop: jest.fn(async () => {}),
  },
}));
const mockTranscribe = jest.fn((_buf: ArrayBuffer) => ({
  promise: Promise.resolve({ result: ' hola Pixi [Música] ' }),
}));
jest.mock('whisper.rn/index', () => ({
  initWhisper: jest.fn(async () => ({ transcribeData: mockTranscribe })),
}));

import * as voice from '../src/voice';

test('el micro funciona muchas veces seguidas', async () => {
  expect(await voice.loadWhisper()).toBe(true);
  for (let i = 0; i < 3; i++) {
    await voice.startListening();
    const heard = await voice.stopListening();
    expect(heard).toBe('hola Pixi');
  }
  expect(mockNative.inits).toBe(3);
  expect(mockNative.starts).toBe(3);
  // recibe el audio completo: 8 trozos de 4000 bytes
  const buf = mockTranscribe.mock.calls[2][0] as ArrayBuffer;
  expect(buf.byteLength).toBe(8 * 4000);
  // rápido: en español y sin reintentos que multiplican el tiempo
  const opts = (mockTranscribe.mock.calls[2] as any[])[1];
  expect(opts.language).toBe('es');
  expect(opts.temperatureInc).toBe(0);
}, 15000);

describe('soplar las velas 🎂', () => {
  test('hablar normal no apaga velas; soplar fuerte sí', () => {
    const { blowStep, NEW_BLOW } = require('../src/voice');
    let st = { ...NEW_BLOW };
    let puffs = 0;
    // ruido de fondo y voz normal
    for (const lv of [200, 300, 1500, 1800, 900, 2000, 400]) {
      const r = blowStep(st, lv);
      st = r.state;
      if (r.puff) puffs++;
    }
    expect(puffs).toBe(0);
    // soplido: muy fuerte y seguido (~0,8 s)
    for (let i = 0; i < 6; i++) {
      const r = blowStep(st, 12000);
      st = r.state;
      if (r.puff) puffs++;
    }
    expect(puffs).toBe(2);
  });
});
