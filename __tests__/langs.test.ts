/** 🌍 Practicar idiomas y respuestas más largas con Gemini. */
const mockGenerate = jest.fn();
jest.mock('../src/gemini', () => {
  const actual = jest.requireActual('../src/gemini');
  return { ...actual, generate: (...a: any[]) => mockGenerate(...a) };
});
jest.mock('llama.rn', () => ({ initLlama: jest.fn() }));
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
import { LANGS, foreignPart, langById } from '../src/langs';
import { setTalkLang, streamSpeaker } from '../src/voice';

const ctxInfo = {
  petName: 'Michi',
  feeling: 'bien',
  memory: [],
  events: [],
  ageDays: 0,
  persona: 'gatito',
  timeOfDay: 'las 12:00',
};
const hist: brain.ChatMessage[] = [{ role: 'user', content: 'hello!' }];

beforeAll(() =>
  brain.setOnline({ enabled: true, key: 'K', model: 'gemini-2.5-flash' }),
);
beforeEach(() => {
  mockGenerate.mockReset();
  mockGenerate.mockResolvedValue('[feliz] Hi!');
  mockSpeak.mockClear();
});
afterEach(() => {
  brain.setPractice(null);
  setTalkLang(null);
});

const sentTo = () => mockGenerate.mock.calls[0][0];

describe('Gemini habla más', () => {
  test('pide 2 a 4 frases y deja sitio para ellas', async () => {
    await brain.chat(ctxInfo, hist, () => {});
    expect(sentTo().system).toMatch(/2 a 4 frases/);
    expect(sentTo().system).not.toMatch(/1 a 3 frases cortas/);
    expect(sentTo().maxTokens).toBeGreaterThanOrEqual(400);
  });
});

describe('practicar idiomas', () => {
  test('hay idiomas con voz neuronal y con voz del móvil', () => {
    expect(LANGS.filter(l => l.neural).map(l => l.id)).toEqual(
      expect.arrayContaining(['en', 'fr', 'pt']),
    );
    expect(langById('it')?.neural).toBe(false);
    expect(langById('xx')).toBeNull();
  });

  test('el cerebro habla en ese idioma, corrige y traduce', async () => {
    brain.setPractice('en', 'easy');
    await brain.chat(ctxInfo, hist, () => {});
    const sys: string = sentTo().system;
    expect(sys).toMatch(/PRÁCTICA DE INGLÉS/);
    expect(sys).toMatch(/A1/);
    expect(sys).toMatch(/✏️/);
    expect(sys).toMatch(/🇪🇸/);
    expect(sys).not.toMatch(/Habla en español/);
    expect(sentTo().maxTokens).toBeGreaterThan(450);
  });

  test('idioma desconocido = español', () => {
    brain.setPractice('xx');
    expect(brain.practicing()).toBeNull();
  });

  test('separa lo que se dice en el idioma de la traducción', () => {
    const r =
      'I love cookies! Do you like them?\n🇪🇸 ¡Me encantan las galletas!';
    expect(foreignPart(r)).toEqual({
      text: 'I love cookies! Do you like them?',
      done: true,
    });
    expect(foreignPart('I love')).toEqual({ text: 'I love', done: false });
    // si pone la corrección delante, se la salta
    expect(
      foreignPart('✏️ Se dice "I am".\nGreat job! 🇪🇸 ¡Bien hecho!').text,
    ).toBe('Great job!');
  });

  test('la voz lo lee en inglés y no lee la traducción', () => {
    setTalkLang(langById('en'));
    const sp = streamSpeaker();
    sp.push('Hello! How are');
    sp.push('Hello! How are you?\n🇪🇸 ¡Hola!');
    sp.end('Hello! How are you?\n🇪🇸 ¡Hola! ¿Cómo estás?');
    expect(mockSpeak.mock.calls.map(c => c[0])).toEqual([
      'Hello!',
      'How are you?',
    ]);
    expect(mockSpeak.mock.calls[0][2].language).toBe('en-US');
  });

  test('sin practicar, se lee todo en español', () => {
    const sp = streamSpeaker();
    sp.end('¡Hola! ¿Qué tal?');
    expect(mockSpeak.mock.calls[0][2].language).toBe('es-ES');
  });
});
