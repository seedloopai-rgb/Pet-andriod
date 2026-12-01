const mockCompletion = jest.fn(async (..._a: any[]) => ({
  content: '[feliz] ¡Perdió 1-2!',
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
import {
  detectIntent,
  extractCity,
  freeSearch,
  parseRss,
  pickHeadlines,
  weatherText,
} from '../src/websearch';

const item = (title: string, date: string) =>
  `<item><title>${title}</title><link>x</link><pubDate>${date}</pubDate></item>`;
const RSS = `<rss><channel>${[
  item(
    'Real Madrid 5-1 PSV: resultado y goles - AS',
    'Wed, 26 Nov 2026 22:00:00 GMT',
  ),
  item(
    'El PP mejora el resultado en Madrid - El País',
    'Sat, 29 Nov 2026 10:00:00 GMT',
  ),
  item(
    'Real Madrid 1-2 Deportivo Alavés: resumen y goles - Cadena SER',
    'Fri, 28 Nov 2026 21:30:00 GMT',
  ),
  item(
    'Así quedó la tabla tras la derrota del Real Madrid ante el Alavés - Marca',
    'Fri, 28 Nov 2026 23:00:00 GMT',
  ),
].join('')}</channel></rss>`;

const mockFetch = jest.fn(async (url: string) => {
  const body = url.includes('news.google.com')
    ? RSS
    : url.includes('geocoding')
    ? JSON.stringify({
        results: [{ name: 'Sevilla', latitude: 37.4, longitude: -6 }],
      })
    : url.includes('api.open-meteo.com')
    ? JSON.stringify({
        current: { temperature_2m: 17.4, weather_code: 2 },
        daily: {
          weather_code: [2, 61],
          temperature_2m_max: [21.2, 18],
          temperature_2m_min: [9.6, 11],
          precipitation_probability_max: [5, 80],
        },
      })
    : url.includes('rest_v1/page/summary')
    ? JSON.stringify({
        type: 'standard',
        extract:
          'El ajolote es un anfibio de México. Puede regenerar sus patas. Otra frase.',
      })
    : '{}';
  return { ok: true, status: 200, text: async () => body } as any;
});
(globalThis as any).fetch = mockFetch;

describe('¿de qué va la pregunta?', () => {
  test.each([
    ['¿Cómo quedó el Real Madrid en el último partido?', 'news'],
    ['¿Va a llover mañana en Sevilla?', 'weather'],
    ['¿Qué tiempo hace hoy?', 'weather'],
    ['¿Quién fue Cervantes?', 'wiki'],
    ['¿Qué es un ajolote?', 'wiki'],
    ['¡Hola! ¿Jugamos?', null],
    ['¿Qué resultados ha tenido el Madrid?', 'news'],
    ['¿Ha ganado el Barça?', 'news'],
    ['¿Cuándo juega España?', 'news'],
    ['¿Quién ganó la carrera de Fórmula 1?', 'news'],
    ['Busca en internet cuántos goles lleva Mbappé', 'news'],
    ['Búscame qué ha pasado hoy', 'news'],
    ['¿Qué pasó ayer en el colegio de Marte?', 'news'],
    ['¿Echamos una partida?', null],
    ['¿Quieres jugar conmigo?', null],
    ['¿Tienes hambre?', null],
    ['Tengo mucho tiempo libre', null],
  ])('%s → %s', (q, intent) => expect(detectIntent(q)).toBe(intent));

  test('saca la ciudad de la pregunta', () => {
    expect(extractCity('¿Va a llover mañana en Sevilla?')).toBe('Sevilla');
    expect(extractCity('¿qué tiempo hace en casa?')).toBeNull();
    expect(weatherText(61)).toMatch(/lluvia/);
  });
});

describe('noticias', () => {
  test('lee el RSS de Google Noticias y separa la fuente', () => {
    const h = parseRss(RSS);
    expect(h).toHaveLength(4);
    expect(h[0]).toMatchObject({
      title: 'Real Madrid 5-1 PSV: resultado y goles',
      source: 'AS',
    });
  });
  test('descarta titulares que no hablan de lo preguntado', () => {
    const h = pickHeadlines('¿Cómo quedó el Real Madrid?', parseRss(RSS));
    expect(h.some(x => /PP/.test(x.title))).toBe(false);
  });
  test('elige el marcador del ÚLTIMO partido, no uno anterior', async () => {
    const r = await freeSearch(
      '¿Cómo quedó el Real Madrid en el último partido?',
      '',
    );
    expect(r?.direct).toMatch(/1-2 Deportivo Alavés/);
    expect(r?.facts).toMatch(/5-1 PSV/); // el resto, como contexto
  });
});

test('el tiempo de mañana en una ciudad', async () => {
  const r = await freeSearch('¿Va a llover mañana en Sevilla?', 'Madrid');
  expect(r?.direct).toMatch(/Mañana en Sevilla: con lluvia/);
  expect(r?.direct).toMatch(/80% de probabilidad de lluvia/);
});

test('Wikipedia: las dos primeras frases', async () => {
  const r = await freeSearch('¿Qué es un ajolote?', '');
  expect(r?.direct).toBe(
    '📚 El ajolote es un anfibio de México. Puede regenerar sus patas.',
  );
});

describe('el cerebro usa la búsqueda gratis', () => {
  const ctxInfo = {
    petName: 'Michi',
    feeling: 'bien',
    memory: [],
    events: [],
    ageDays: 0,
    persona: 'gatito',
    timeOfDay: 'las 12:00',
  };
  test('sin Gemini: Qwen recibe los titulares y no se gasta Gemini', async () => {
    await brain.loadModel(brain.MODELS[1]);
    brain.setOnline(null);
    brain.setSearch('free', '');
    const partials: string[] = [];
    const r = await brain.chat(
      ctxInfo,
      [{ role: 'user', content: '¿Cómo quedó el Real Madrid?' }],
      t => partials.push(t),
    );
    expect(partials[0]).toMatch(/Buscando en internet/);
    const prompt = (mockCompletion.mock.calls[0][0] as any).messages.at(
      -1,
    ).content;
    expect(prompt).toMatch(/1-2 Deportivo Alavés/);
    expect(r.text).toBe('¡Perdió 1-2!');
  });
  test('si la búsqueda está desactivada, no busca', async () => {
    mockFetch.mockClear();
    brain.setSearch('off', '');
    await brain.chat(
      ctxInfo,
      [{ role: 'user', content: '¿Cómo quedó el Real Madrid?' }],
      () => {},
    );
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
