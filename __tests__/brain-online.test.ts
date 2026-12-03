/* El cerebro usa Gemini si puede y, si falla, Qwen en el móvil. */
const mockGenerate = jest.fn();
jest.mock('../src/gemini', () => {
  const actual = jest.requireActual('../src/gemini');
  return { ...actual, generate: (...a: any[]) => mockGenerate(...a) };
});
const mockCompletion = jest.fn(async (..._a: any[]) => ({
  content: '[neutral] Soy Qwen',
}));
jest.mock('llama.rn', () => ({
  initLlama: jest.fn(async () => ({
    completion: mockCompletion,
    release: jest.fn(),
  })),
}));
jest.mock('@dr.pogodin/react-native-fs', () => ({
  DocumentDirectoryPath: '/d',
}));

import * as brain from '../src/brain';
import { GeminiError } from '../src/gemini';

const ctxInfo = {
  petName: 'Michi',
  feeling: 'bien',
  memory: [],
  events: [],
  ageDays: 0,
  persona: 'gatito',
  timeOfDay: 'las 12:00',
};
const hist: brain.ChatMessage[] = [
  { role: 'assistant', content: '¡Hola!' },
  { role: 'user', content: '¿qué tal?' },
];

beforeEach(() => {
  mockGenerate.mockReset();
  mockCompletion.mockClear();
});

test('sin clave y sin Qwen avisa de que falta cerebro', async () => {
  brain.setOnline(null);
  await expect(brain.chat(ctxInfo, hist, () => {})).rejects.toThrow(/cerebro/);
});

test('con Gemini configurado responde Gemini (y el historial empieza por el usuario)', async () => {
  brain.setOnline({ enabled: true, key: 'K', model: 'gemini-2.5-flash' });
  mockGenerate.mockResolvedValue('[amor] ¡Te quiero!');
  const r = await brain.chat(ctxInfo, hist, () => {});
  expect(r).toEqual({ text: '¡Te quiero!', mood: 'love', brain: 'gemini' });
  const msgs = mockGenerate.mock.calls[0][0].messages;
  expect(msgs[0].role).toBe('user');
  expect(msgs[0].text).toContain('¿qué tal?');
});

test('si Gemini falla (sin internet) y hay Qwen, contesta Qwen', async () => {
  await brain.loadModel(brain.MODELS[0]);
  brain.setOnline({ enabled: true, key: 'K', model: 'gemini-2.5-flash' });
  mockGenerate.mockRejectedValue(
    new GeminiError('Sin conexión con Gemini', 'network'),
  );
  const r = await brain.chat(ctxInfo, hist, () => {});
  expect(r.brain).toBe('local');
  expect(r.text).toBe('Soy Qwen');
  expect(brain.onlineStatus()).toMatch(/Sin conexión/);
});

test('tras agotar el cupo, deja Gemini en pausa y usa Qwen directamente', async () => {
  brain.setOnline({ enabled: true, key: 'K', model: 'gemini-2.5-flash' });
  mockGenerate.mockRejectedValueOnce(new GeminiError('cupo', 'quota', 429));
  await brain.chat(ctxInfo, hist, () => {});
  await brain.chat(ctxInfo, hist, () => {});
  expect(mockGenerate).toHaveBeenCalledTimes(1);
  expect(mockCompletion).toHaveBeenCalledTimes(2);
});

test('Gemini desactivado → siempre Qwen', async () => {
  brain.setOnline({ enabled: false, key: 'K', model: 'gemini-2.5-flash' });
  const r = await brain.chat(ctxInfo, hist, () => {});
  expect(r.brain).toBe('local');
  expect(mockGenerate).not.toHaveBeenCalled();
});

test('adivinanza de Gemini en JSON', async () => {
  brain.setOnline({ enabled: true, key: 'K', model: 'gemini-2.5-flash' });
  mockGenerate.mockResolvedValue(
    '{"adivinanza":"Tiene bigotes y dice miau, ¿quién es?","respuesta":"gato"}',
  );
  const r = await brain.makeRiddle();
  expect(r).toEqual({
    question: 'Tiene bigotes y dice miau, ¿quién es?',
    answer: 'gato',
  });
  expect(mockGenerate.mock.calls[0][0].jsonSchema).toBeDefined();
});

test('el chat con Gemini busca en internet (salvo que se desactive) y conoce la fecha', async () => {
  brain.setSearch('gemini', '');
  brain.setOnline({ enabled: true, key: 'K', model: 'gemini-2.5-flash' });
  mockGenerate.mockResolvedValue('[feliz] ¡Ganó 3-1!');
  await brain.chat(
    { ...ctxInfo, timeOfDay: 'lunes 1 de diciembre de 2026, las 9:43' },
    hist,
    () => {},
  );
  const opts = mockGenerate.mock.calls[0][0];
  expect(opts.search).toBe(true);
  expect(opts.system).toMatch(/Puedes buscar en internet/);
  expect(opts.messages[opts.messages.length - 1].text).toMatch(
    /1 de diciembre de 2026/,
  );
  mockGenerate.mockClear();
  brain.setSearch('off', '');
  brain.setOnline({ enabled: true, key: 'K', model: 'gemini-2.5-flash' });
  await brain.chat(ctxInfo, hist, () => {});
  expect(mockGenerate.mock.calls[0][0].search).toBe(false);
});

test('Gemma 4: sin pensamiento, frases cortas y sin marcas de "thought"', async () => {
  const gemma = brain.MODELS.find(m => m.id === 'gemma4-e4b')!;
  expect(gemma.url).toMatch(/gemma-4-E4B-it-Q4_K_M\.gguf$/);
  await brain.loadModel(gemma);
  brain.setOnline(null);
  let params: any;
  mockCompletion.mockImplementation(async (p: any) => {
    params = p;
    return { content: '<|channel>thought\n<channel|>[feliz] ¡Hola, amigo!' };
  });
  const r = await brain.chat(ctxInfo, hist, () => {});
  expect(r.text).toBe('¡Hola, amigo!');
  expect(params.enable_thinking).toBe(false);
  expect(params.n_predict).toBeLessThanOrEqual(120);
  expect(params.messages[0].content).toMatch(/1 o 2 frases cortas/);
  expect(params.stop).toEqual([]);
});

test('con Gemini contestando, no se precalienta el cerebro del móvil (no roba CPU al oído)', async () => {
  await brain.loadModel(brain.MODELS[0]);
  brain.setOnline({ enabled: true, key: 'K', model: 'gemini-2.5-flash' });
  mockCompletion.mockClear();
  await brain.warmup(ctxInfo, hist);
  expect(mockCompletion).not.toHaveBeenCalled();
  brain.setOnline(null);
  await brain.warmup(ctxInfo, hist);
  expect(mockCompletion).toHaveBeenCalledTimes(1);
});
