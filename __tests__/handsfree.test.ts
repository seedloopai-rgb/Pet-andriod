/* eslint-disable no-bitwise */
declare const btoa: (s: string) => string;
const tick = () => new Promise<void>(r => setTimeout(r, 0));

const mockNative = { listener: null as null | ((d: string) => void), inits: 0 };
jest.mock('@fugood/react-native-audio-pcm-stream', () => ({
  __esModule: true,
  default: {
    init: jest.fn(async () => {
      mockNative.inits++;
    }),
    start: jest.fn(),
    stop: jest.fn(),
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
const mockTranscribe = jest.fn((_b: ArrayBuffer) => ({
  promise: Promise.resolve({ result: 'hola pixi qué tal' }),
}));
jest.mock('whisper.rn/index', () => ({
  initWhisper: jest.fn(async () => ({ transcribeData: mockTranscribe })),
}));

import * as voice from '../src/voice';

/** Trozo PCM de 2048 muestras con amplitud fija, en base64 */
function chunk(amp: number) {
  const bytes = new Uint8Array(4096);
  for (let i = 0; i < 2048; i++) {
    const v = (i % 2 ? amp : -amp) & 0xffff;
    bytes[2 * i] = v & 0xff;
    bytes[2 * i + 1] = v >> 8;
  }
  let bin = '';
  bytes.forEach(b => (bin += String.fromCharCode(b)));
  return btoa(bin);
}

describe('palabra de activación', () => {
  test('encuentra el nombre aunque Whisper lo escriba un poco distinto', () => {
    expect(voice.findWakeWord('Hola Pixi, ¿qué tal?', 'Pixi')).toBe('que tal');
    expect(voice.findWakeWord('oye pixie cuéntame algo', 'Pixi')).toBe(
      'cuentame algo',
    );
    expect(voice.findWakeWord('Michi!', 'Michi')).toBe('');
    expect(voice.findWakeWord('hola Bambú ven', 'Bambú')).toBe('ven');
    expect(voice.findWakeWord('qué día más bonito', 'Pixi')).toBeNull();
  });
  test('rms mide el volumen', () => {
    const b = new Uint8Array([0x10, 0x27, 0xf0, 0xd8]); // +10000, -10000
    expect(voice.rms(b)).toBeCloseTo(10000);
  });
});

describe('manos libres', () => {
  test('transcribe solo cuando hay voz y respeta la pausa', async () => {
    await voice.loadWhisper();
    const heard: string[] = [];
    await voice.startHandsFree(t => heard.push(t));
    const feed = (amp: number, n: number) => {
      for (let i = 0; i < n; i++) mockNative.listener!(chunk(amp));
    };
    feed(50, 20); // silencio: aprende el ruido de fondo
    expect(mockTranscribe).not.toHaveBeenCalled();
    feed(8000, 12); // alguien habla ~1,5 s
    feed(50, 8); // silencio → fin de frase
    await tick();
    expect(mockTranscribe).toHaveBeenCalledTimes(1);
    expect(heard).toEqual(['hola pixi qué tal']);

    voice.pauseHandsFree(true); // mientras ella habla no escucha
    feed(8000, 12);
    feed(50, 8);
    await tick();
    expect(mockTranscribe).toHaveBeenCalledTimes(1);
    voice.stopHandsFree();
  });

  test('pulsar para hablar sigue funcionando con manos libres activo', async () => {
    await voice.startHandsFree(() => {});
    const inits = mockNative.inits;
    await voice.startListening();
    for (let i = 0; i < 10; i++) mockNative.listener!(chunk(3000));
    const t = await voice.stopListening();
    expect(t).toBe('hola pixi qué tal');
    expect(mockNative.inits).toBe(inits); // no reinicia el micro
    voice.stopHandsFree();
  }, 10000);
});

describe('calidad del audio', () => {
  test('descarta las frases que Whisper se inventa con el silencio', () => {
    expect(
      voice.cleanTranscript(
        ' Subtítulos realizados por la comunidad de Amara.org ',
      ),
    ).toBe('');
    expect(voice.cleanTranscript('¡Gracias!')).toBe('');
    expect(voice.cleanTranscript('[Música] hola Pixi')).toBe('hola Pixi');
    expect(voice.cleanTranscript('gracias por la comida, Pixi')).toBe(
      'gracias por la comida, Pixi',
    );
  });
  test('sube el volumen si hablas bajito, sin saturar', () => {
    const quiet = new Uint8Array(4096);
    for (let i = 0; i < 2048; i++) {
      const v = (i % 2 ? 1000 : -1000) & 0xffff;
      quiet[2 * i] = v & 0xff;
      quiet[2 * i + 1] = v >> 8;
    }
    const loud = voice.normalize(quiet);
    expect(voice.rms(loud)).toBeGreaterThan(voice.rms(quiet) * 7);
    expect(voice.rms(loud)).toBeLessThanOrEqual(32767);
  });
  test('si solo hay silencio no llama a Whisper', async () => {
    mockTranscribe.mockClear();
    await voice.startListening();
    for (let i = 0; i < 10; i++) mockNative.listener!(chunk(20));
    expect(await voice.stopListening()).toBe('');
    expect(mockTranscribe).not.toHaveBeenCalled();
  });
  test('si sueltas el botón mientras arranca, el micro no se queda encendido', async () => {
    const stops = require('@fugood/react-native-audio-pcm-stream').default
      .stop as jest.Mock;
    stops.mockClear();
    const p = voice.startListening();
    const heard = voice.stopListening();
    await p;
    await heard;
    expect(stops).toHaveBeenCalled();
  });
});
