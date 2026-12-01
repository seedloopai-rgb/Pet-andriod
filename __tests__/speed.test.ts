const mockCompletion = jest.fn(async (..._a: any[]) => ({
  content: '[feliz] ¡Hola! ¿Jugamos?',
  timings: {
    prompt_n: 12,
    cache_n: 300,
    prompt_ms: 150,
    predicted_n: 9,
    predicted_per_second: 14,
  },
}));
jest.mock('llama.rn', () => ({
  initLlama: jest.fn(async () => ({
    completion: mockCompletion,
    release: jest.fn(),
    gpu: false,
    reasonNoGPU: 'sin OpenCL',
  })),
}));
jest.mock('@dr.pogodin/react-native-fs', () => ({
  DocumentDirectoryPath: '/d',
  exists: jest.fn(async () => true),
}));
const mockSpeak = jest.fn(async (..._a: any[]) => {});
jest.mock('@pocketpalai/react-native-speech', () => ({
  __esModule: true,
  TTSEngine: { OS_NATIVE: 'os', SUPERTONIC: 'supertonic' },
  default: {
    initialize: jest.fn(async () => {}),
    stop: jest.fn(async () => {}),
    speak: (...a: any[]) => mockSpeak(...a),
  },
}));
jest.mock('@fugood/react-native-audio-pcm-stream', () => ({
  __esModule: true,
  default: {},
}));
jest.mock('whisper.rn/index', () => ({ initWhisper: jest.fn() }));

import * as brain from '../src/brain';
import { quickReply } from '../src/quick';
import { streamSpeaker } from '../src/voice';

describe('respuestas instantáneas', () => {
  test.each([
    'Hola',
    'hola Michi!',
    '¡Gracias!',
    'adiós',
    'Buenas noches',
    'Te quiero mucho',
    'vale',
  ])('"%s" se contesta sin IA', t =>
    expect(quickReply(t, 'Michi')).not.toBeNull(),
  );
  test.each([
    'Hola, ¿cómo quedó el Madrid ayer?',
    '¿Qué es un ajolote?',
    'cuéntame un cuento',
  ])('"%s" va al cerebro', t => expect(quickReply(t, 'Michi')).toBeNull());
});

describe('ventana estable de conversación', () => {
  const h = (n: number) => Array.from({ length: n }, (_, i) => i);
  test('el principio no cambia en cada turno, solo a bloques', () => {
    const starts = [15, 16, 17, 18, 19, 20, 21].map(
      n => brain.windowed(h(n))[0],
    );
    expect(new Set(starts).size).toBeLessThanOrEqual(2);
    expect(brain.windowed(h(10))).toHaveLength(10);
    expect(brain.windowed(h(40)).length).toBeGreaterThanOrEqual(14);
  });
});

describe('precalentar y medir', () => {
  const ctxInfo = {
    petName: 'Michi',
    feeling: 'bien',
    memory: [],
    events: [],
    ageDays: 0,
    persona: 'gatito',
    timeOfDay: 'x',
  };
  const history: brain.ChatMessage[] = [
    { role: 'user', content: 'hola' },
    { role: 'assistant', content: '¡Hola!' },
  ];
  test('el precalentado deja leído el mismo principio que usará la respuesta', async () => {
    await brain.loadModel(brain.MODELS[1]);
    brain.setOnline(null);
    brain.setSearch('off', '');
    mockCompletion.mockClear();
    await brain.warmup(ctxInfo, history);
    await brain.chat(
      ctxInfo,
      [...history, { role: 'user', content: '¿jugamos?' }],
      () => {},
    );
    const warm = (mockCompletion.mock.calls[0][0] as any).messages;
    const real = (mockCompletion.mock.calls[1][0] as any).messages;
    expect(real.slice(0, warm.length)).toEqual(warm);
    const st = brain.getStats()!;
    expect(st).toMatchObject({
      brain: 'local',
      promptTokens: 12,
      cachedTokens: 300,
      tokensPerSecond: 14,
      gpu: false,
    });
  });
});

describe('hablar mientras escribe', () => {
  test('dice cada frase en cuanto está completa, sin repetir ni emojis', () => {
    mockSpeak.mockClear();
    const sp = streamSpeaker();
    sp.push('¡Hola');
    expect(mockSpeak).not.toHaveBeenCalled();
    sp.push('¡Hola! ¿Jug');
    expect(mockSpeak).toHaveBeenCalledTimes(1);
    expect(mockSpeak.mock.calls[0][0]).toBe('¡Hola!');
    sp.push('¡Hola! ¿Jugamos? 🎮 Me');
    sp.end('¡Hola! ¿Jugamos? 🎮 Me encanta');
    expect(mockSpeak.mock.calls.map(c => c[0])).toEqual([
      '¡Hola!',
      '¿Jugamos?',
      'Me encanta',
    ]);
  });
});
