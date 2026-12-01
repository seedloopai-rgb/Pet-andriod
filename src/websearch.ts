/**
 * Búsqueda gratis (sin Gemini ni claves): según la pregunta consulta
 *  - Google Noticias (RSS público) → fútbol, resultados, noticias
 *  - Open-Meteo → el tiempo
 *  - Wikipedia en español → quién es / qué es
 * y devuelve datos cortos para que el cerebro (Qwen/Gemma) responda.
 * Todo pasa por el filtro para niños.
 */
import { isUnsafe } from './kidsafe';

export type Intent = 'weather' | 'news' | 'wiki';

export type SearchResult = {
  intent: Intent;
  /** datos para dárselos al cerebro */
  facts: string;
  /** respuesta directa por si no hay cerebro local */
  direct: string;
};

const TIMEOUT = 9000;

/* ---------------- ¿De qué va la pregunta? ---------------- */

const norm = (t: string) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[¿?¡!.,;:"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const WEATHER =
  /\b(llov|lluev|lluvia|temperatura|grados|calor|frio|nieve|nevar|niev|soleado|nublado|clima|tormenta|que tiempo (hace|hara|va a hacer)|tiempo (hace|hara|va a hacer)|el tiempo (de|en|para) )/;
const NEWS =
  /\b(resultad|marcador|partid(o|os)\b|gan(o|aron|ado|ara)\b|perd(io|ieron|ido)\b|empat|qued(o|aron|ado)\b|jug(o|aron|ado|ara|ara)\b|juega|gol(es)?\b|liga\b|champions|mundial|copa\b|noticia|actualidad|ultima hora|que (ha )?pasado|que paso|clasificacion|fichaj|carrera|formula 1|\bf1\b|nba|tenis|futbol|baloncesto|motogp|real madrid|barca|barcelona|atletico|betis|sevilla fc|athletic|valencia cf|seleccion espanola|messi|mbappe|vinicius|alcaraz|nadal|alonso)/;
/** "busca en internet…", "mira en internet…" */
const ASK_WEB =
  /\b(busca(me|lo)?|buscar|mira en internet|en internet|googlea|investiga)\b/;
/** "¿… el último / hoy / ayer …?" sobre algo concreto */
const RECENT =
  /\b(ultim[oa]s?|hoy|ayer|anoche|esta semana|este (fin de semana|finde)|ahora mismo)\b/;
const WIKI =
  /^(quien (es|fue|era|invento|descubrio|escribio|pinto)|que (es|son|significa|era)|cuando (nacio|murio|fue|se invento)|donde (esta|vive|nacio)|cuantos? (anos|habitantes|patas|planetas)|por que)\b/;

export function detectIntent(text: string): Intent | null {
  const n = norm(text);
  if (WEATHER.test(n)) return 'weather';
  if (NEWS.test(n)) return 'news';
  if (WIKI.test(n)) return 'wiki';
  // pide buscar, o pregunta por algo reciente: noticias (y si no, Wikipedia)
  if (ASK_WEB.test(n) || (/\?/.test(text) && RECENT.test(n))) return 'news';
  return null;
}

/* ---------------- Utilidades ---------------- */

async function get(url: string): Promise<string> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      // Wikimedia pide identificar la app
      headers: { 'Api-User-Agent': 'CyberPet/1.0 (app educativa para niños)' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(t);
  }
}

const decodeXml = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();

const STOP = new Set(
  'el la los las un una de del al a en y o que como cual cuál quien es fue ha han hay me te le lo mi tu su por para con sobre ultimo ultima ultimos dime sabes puedes cuentame quiero saber busca buscame buscar mira internet googlea investiga ha han he has tenido tiene tienen tenia hecho hace sido son era estado esta estan va van ido como cuanto cuantos cuando donde se nos les eso algo ahora hoy ayer anoche pasado ese esa este esta resultado qué quién cómo'.split(
    ' ',
  ),
);

/** Palabras importantes de la pregunta para buscar. */
export function keywords(text: string, keep: string[] = []) {
  return norm(text)
    .split(' ')
    .filter(w => w.length > 1 && (!STOP.has(w) || keep.includes(w)))
    .join(' ');
}

/* ---------------- Noticias (Google Noticias RSS) ---------------- */

export type Headline = { title: string; source: string; date: number };

export function parseRss(xml: string): Headline[] {
  const out: Headline[] = [];
  const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  for (const it of items) {
    const raw = decodeXml(it.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? '');
    if (!raw) continue;
    const date =
      Date.parse(it.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] ?? '') || 0;
    // "Titular - Fuente"
    const cut = raw.lastIndexOf(' - ');
    const title = cut > 20 ? raw.slice(0, cut) : raw;
    const source = cut > 20 ? raw.slice(cut + 3) : '';
    out.push({ title, source, date });
  }
  return out;
}

/** Apodos de equipos → nombre con el que salen en las noticias */
export function nicknames(q: string) {
  return q
    .replace(/\b(el )?madrid\b/, m => (/real/.test(q) ? m : 'real madrid'))
    .replace(/\b(barca|barsa|barcelona)\b/, 'fc barcelona')
    .replace(/\batleti\b/, 'atletico madrid');
}

/** Palabras genéricas que no sirven para saber de quién se habla. */
const GENERIC = new Set(
  'futbol partido partidos resultado resultados quedo gano perdio empato jugo juega goles gol liga champions noticias noticia ultima hora pasado clasificacion fichaje va tiempo'.split(
    ' ',
  ),
);

const NEWS_SPORT =
  /\b(resultad|marcador|partid(o|os)\b|gan(o|aron|ado)\b|perd(io|ieron|ido)\b|empat|qued(o|aron|ado)\b|jug(o|aron|ado)\b|gol(es)?\b)/;

/** Titular que cuenta un resultado (y no una previa o un horario). */
const RESULT_LIKE =
  /(\b\d{1,2}\s?-\s?\d{1,2}\b|derrota|victoria|goleada|golea|vence|remonta|triunfo|empate ante|empata (ante|con|en)|\bgana (a|al|ante|en|por)\b|\bgano (a|al|ante|en|por)\b|pierde (ante|contra|en|por)\b|perdio (ante|contra|en|por)\b|cae (ante|en|por)\b)/;
const PREVIEW =
  /(previa|donde ver|horario|a que hora|probables|todo lo que|como ver|en directo hoy|television|pronostico|apuesta|convocatoria|calendario|cuotas)/;

/** Titulares relevantes: que nombren lo que se pregunta (p. ej. "real madrid"). */
export function pickHeadlines(question: string, items: Headline[]): Headline[] {
  const entity = keywords(question)
    .split(' ')
    .filter(w => w && !GENERIC.has(w));
  // un apodo vale por el nombre ("Barça" = "Barcelona")
  const SYN: Record<string, string[]> = {
    barca: ['barca', 'barcelona'],
    barsa: ['barca', 'barcelona'],
    barcelona: ['barca', 'barcelona'],
    atleti: ['atleti', 'atletico de madrid', 'atletico madrid'],
    atletico: ['atleti', 'atletico de madrid', 'atletico madrid'],
  };
  const relevant = entity.length
    ? items.filter(h =>
        entity.every(w =>
          (SYN[w] ?? [w]).some(alt =>
            new RegExp(`\\b${alt}\\b`).test(norm(h.title)),
          ),
        ),
      )
    : items;
  return (relevant.length ? relevant : items).sort((a, b) => b.date - a.date);
}

export async function searchNews(
  question: string,
): Promise<SearchResult | null> {
  const sporty = NEWS_SPORT.test(norm(question));
  const sportsWord =
    /\b(futbol|formula|f1|tenis|baloncesto|nba|acb|motogp|ciclismo|balonmano|golf|carrera)\b/.test(
      norm(question),
    );
  const base =
    nicknames(keywords(question, ['resultado']) || question) +
    // "¿Cómo quedó el Madrid?" es fútbol, no las elecciones de Madrid
    (sporty && !sportsWord ? ' futbol' : '');
  const rss = (q: string) =>
    get(
      `https://news.google.com/rss/search?q=${encodeURIComponent(
        q,
      )}&hl=es&gl=ES&ceid=ES:es`,
    ).then(parseRss, () => [] as Headline[]);
  // deportes: dos búsquedas a la vez (con y sin "resultado") y se juntan
  // deportes: tres búsquedas a la vez y se juntan; la más simple (equipo +
  // "resultado") suele traer el último partido
  const team = nicknames(
    keywords(question)
      .split(' ')
      .filter(w => w && !GENERIC.has(w))
      .join(' '),
  );
  const lists = await Promise.all(
    sporty
      ? [
          rss(base),
          rss(`${base} resultado`),
          ...(team ? [rss(`${team} resultado`)] : []),
        ]
      : [rss(base)],
  );
  const seen = new Set<string>();
  const all = lists.flat().filter(h => {
    const k = norm(h.title);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const relevantAll = pickHeadlines(
    question,
    all.filter(
      h =>
        !isUnsafe(h.title) &&
        // "el Barça" no es el Barcelona SC de Ecuador
        !(/barcelona/.test(base) && /barcelona sc\b/.test(norm(h.title))),
    ),
  );
  const items = relevantAll.slice(0, 8);
  if (!items.length) return null;
  // deportes: el marcador más reciente, pero solo si es del último partido
  // (si el titular más nuevo es de después, ese manda)
  const newest = items[0];
  // "¿cómo quedó…?": el titular más reciente que cuente un resultado y, de
  // ese mismo partido (mismo día), mejor uno que traiga el marcador "1-2"
  const DAY = 86_400_000;
  const recent10 = relevantAll.filter(
    h => !h.date || !newest.date || newest.date - h.date < 10 * DAY,
  );
  const results = sporty
    ? recent10.filter(
        h => RESULT_LIKE.test(norm(h.title)) && !PREVIEW.test(norm(h.title)),
      )
    : [];
  const first = results[0];
  const scored =
    first &&
    results.find(
      h =>
        /\b\d{1,2}\s?-\s?\d{1,2}\b/.test(h.title) &&
        (!first.date || first.date - h.date < DAY),
    );
  const best = scored || first || newest;
  const fecha = (d: number) =>
    d
      ? new Date(d).toLocaleDateString('es-ES', {
          day: 'numeric',
          month: 'long',
        })
      : '';
  return {
    intent: 'news',
    facts:
      'Titulares de noticias recientes (el primero es el más relevante):\n' +
      [best, ...items.filter(h => h !== best)]
        .slice(0, 5)
        .map(h => `- ${h.title}${h.date ? ` (${fecha(h.date)})` : ''}`)
        .join('\n'),
    direct: `📰 ${best.title}${best.date ? ` (${fecha(best.date)})` : ''}`,
  };
}

/* ---------------- El tiempo (Open-Meteo) ---------------- */

const WMO: Record<number, string> = {
  0: 'despejado ☀️',
  1: 'casi despejado 🌤️',
  2: 'algo nublado ⛅',
  3: 'nublado ☁️',
  45: 'con niebla 🌫️',
  48: 'con niebla 🌫️',
  51: 'con llovizna 🌦️',
  53: 'con llovizna 🌦️',
  55: 'con llovizna 🌦️',
  61: 'con lluvia 🌧️',
  63: 'con lluvia 🌧️',
  65: 'con mucha lluvia 🌧️',
  66: 'con lluvia helada 🧊',
  67: 'con lluvia helada 🧊',
  71: 'con nieve ❄️',
  73: 'con nieve ❄️',
  75: 'con mucha nieve ❄️',
  77: 'con nieve ❄️',
  80: 'con chubascos 🌦️',
  81: 'con chubascos 🌦️',
  82: 'con chubascos fuertes ⛈️',
  85: 'con nieve ❄️',
  86: 'con nieve ❄️',
  95: 'con tormenta ⛈️',
  96: 'con tormenta ⛈️',
  99: 'con tormenta ⛈️',
};
export const weatherText = (code: number) => WMO[code] ?? 'variable';

/** "¿Va a llover mañana en Sevilla?" → "Sevilla" */
export function extractCity(text: string): string | null {
  const m = text.match(
    /\ben\s+([A-ZÁÉÍÓÚÑa-záéíóúñü][\wáéíóúñü]+(?:\s+(?:de\s+)?[A-ZÁÉÍÓÚÑ][\wáéíóúñü]+)*)/,
  );
  if (!m) return null;
  const city = m[1].trim();
  return /^(casa|el|la|mi|tu|este|esta|serio|verdad)$/i.test(city)
    ? null
    : city;
}

export async function searchWeather(
  question: string,
  defaultCity: string,
): Promise<SearchResult | null> {
  const city = extractCity(question) ?? defaultCity;
  if (!city) {
    return {
      intent: 'weather',
      facts:
        'No sabes de qué ciudad te preguntan: pídele a tu humano que lo diga o que la ponga en ajustes.',
      direct: '¿De qué ciudad? 🏙️ Dímelo, o ponla en ⚙️',
    };
  }
  const geo = JSON.parse(
    await get(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        city,
      )}&count=1&language=es`,
    ),
  );
  const place = geo?.results?.[0];
  if (!place) return null;
  const w = JSON.parse(
    await get(
      `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}` +
        '&current=temperature_2m,weather_code' +
        '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max' +
        '&timezone=auto&forecast_days=2',
    ),
  );
  const tomorrow = /\bma[nñ]ana\b/i.test(question);
  const i = tomorrow ? 1 : 0;
  const d = w?.daily;
  if (!d?.weather_code) return null;
  const max = Math.round(d.temperature_2m_max[i]);
  const min = Math.round(d.temperature_2m_min[i]);
  const rain = d.precipitation_probability_max?.[i];
  const now = w.current;
  const dia = tomorrow ? 'Mañana' : 'Hoy';
  const direct =
    `${dia} en ${place.name}: ${weatherText(
      d.weather_code[i],
    )}, entre ${min} y ${max} °C` +
    (rain != null ? `, ${rain}% de probabilidad de lluvia` : '') +
    (!tomorrow && now
      ? `. Ahora hace ${Math.round(now.temperature_2m)} °C`
      : '');
  return {
    intent: 'weather',
    facts: `El tiempo: ${direct}.`,
    direct: `${direct} 🌡️`,
  };
}

/* ---------------- Wikipedia ---------------- */

const summary = async (title: string) =>
  JSON.parse(
    await get(
      `https://es.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
        title.replace(/ /g, '_'),
      )}`,
    ),
  );

export async function searchWiki(
  question: string,
): Promise<SearchResult | null> {
  const q = keywords(question) || question;
  // 1) directamente por título ("ajolote" → "Ajolote"): una sola petición
  let title = q.charAt(0).toUpperCase() + q.slice(1);
  let sum: any = null;
  try {
    sum = await summary(title);
    if (sum?.type === 'disambiguation' || !sum?.extract) sum = null;
  } catch {
    sum = null;
  }
  // 2) si no, buscando
  if (!sum) {
    const found = JSON.parse(
      await get(
        `https://es.wikipedia.org/w/api.php?action=query&list=search&srlimit=1&format=json&srsearch=${encodeURIComponent(
          q,
        )}`,
      ),
    )?.query?.search?.[0]?.title as string | undefined;
    if (!found) return null;
    title = found;
    sum = await summary(found);
  }
  const extract: string = sum?.extract ?? '';
  // primeras 2 frases
  const short = (extract.match(/[^.!?]+[.!?]+/g) ?? [extract])
    .slice(0, 2)
    .map(x => x.trim())
    .join(' ')
    .trim();
  if (!short || isUnsafe(short)) return null;
  return {
    intent: 'wiki',
    facts: `Según Wikipedia (${title}): ${short}`,
    direct: `📚 ${short}`,
  };
}

/** Busca lo que haga falta según la pregunta (null si no hace falta o falla). */
export async function freeSearch(
  question: string,
  defaultCity: string,
): Promise<SearchResult | null> {
  const intent = detectIntent(question);
  if (!intent) return null;
  try {
    if (intent === 'weather') {
      try {
        return await searchWeather(question, defaultCity);
      } catch {
        // si Open-Meteo falla, prueba con las noticias del tiempo
        return await searchNews(
          `tiempo ${extractCity(question) ?? defaultCity}`,
        );
      }
    }
    if (intent === 'news') {
      return (
        (await searchNews(question)) ??
        (await searchWiki(question).catch(() => null))
      );
    }
    return await searchWiki(question);
  } catch {
    return null;
  }
}
