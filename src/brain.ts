/**
 * El "cerebro" de la cibermascota: un modelo Qwen que se ejecuta 100% en el
 * móvil con llama.rn (el mismo motor que usa PocketPal AI).
 */
import * as RNFS from '@dr.pogodin/react-native-fs';
import { initLlama, LlamaContext } from 'llama.rn';
import { GeminiError, GeminiMessage, generate } from './gemini';
import { KIDS_RULES, deflection, isUnsafe } from './kidsafe';
import { PracticeLevel, langById, practiceRule } from './langs';
import { detectIntent, freeSearch } from './websearch';

export type Mood =
  | 'neutral'
  | 'happy'
  | 'sad'
  | 'surprised'
  | 'love'
  | 'sleepy'
  | 'angry'
  | 'thinking'
  | 'listening'
  | 'sick'
  | 'sleeping'
  | 'eating'
  | 'crying'
  | 'dizzy';

export type QwenModel = {
  id: string;
  name: string;
  size: string;
  note: string;
  url: string;
  file: string;
  /** familia: cambia los tokens de parada y cómo se le pide brevedad */
  family?: 'qwen' | 'gemma';
  /** tope de tokens por respuesta */
  maxTokens?: number;
};

export const MODELS: QwenModel[] = [
  {
    id: 'qwen3-0.6b',
    name: 'Qwen3 0.6B',
    size: '~640 MB',
    note: 'Muy rápido pero menos listo. Para móviles de 4 GB de RAM',
    url: 'https://huggingface.co/Qwen/Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q8_0.gguf',
    file: 'Qwen3-0.6B-Q8_0.gguf',
  },
  {
    id: 'qwen3-1.7b',
    name: 'Qwen3 1.7B',
    size: '~1.1 GB',
    note: '⭐ Recomendado: buen equilibrio. Móviles de 6 GB de RAM o más',
    url: 'https://huggingface.co/unsloth/Qwen3-1.7B-GGUF/resolve/main/Qwen3-1.7B-Q4_K_M.gguf',
    file: 'Qwen3-1.7B-Q4_K_M.gguf',
  },
  {
    id: 'qwen3-4b',
    name: 'Qwen3 4B',
    size: '~2.5 GB',
    note: 'El más listo. Móviles potentes con 8 GB de RAM o más',
    url: 'https://huggingface.co/unsloth/Qwen3-4B-GGUF/resolve/main/Qwen3-4B-Q4_K_M.gguf',
    file: 'Qwen3-4B-Q4_K_M.gguf',
  },
  {
    id: 'gemma4-e4b',
    name: 'Gemma 4 E4B',
    size: '~5 GB',
    note: 'De Google, muy buena en español. Solo móviles con 12 GB de RAM',
    url: 'https://huggingface.co/unsloth/gemma-4-E4B-it-GGUF/resolve/main/gemma-4-E4B-it-Q4_K_M.gguf',
    file: 'gemma-4-E4B-it-Q4_K_M.gguf',
    family: 'gemma',
    maxTokens: 110, // frases cortas
  },
];

/** Modelo local cargado ahora (para ajustar paradas y longitud). */
let current: QwenModel | null = null;
const localStops = () =>
  current?.family === 'gemma' ? [] : ['<|im_end|>', '<|endoftext|>'];
const SHORT_RULE =
  ' Responde SIEMPRE con 1 o 2 frases cortas (máximo 25 palabras), sin listas.';

const MODELS_DIR = `${RNFS.DocumentDirectoryPath}/models`;
export const modelPath = (m: QwenModel) => `${MODELS_DIR}/${m.file}`;

export async function isDownloaded(m: QwenModel): Promise<boolean> {
  return RNFS.exists(modelPath(m));
}

export async function downloadModel(
  m: QwenModel,
  onProgress: (fraction: number) => void,
): Promise<void> {
  if (!(await RNFS.exists(MODELS_DIR))) {
    await RNFS.mkdir(MODELS_DIR);
  }
  const tmp = `${modelPath(m)}.part`;
  if (await RNFS.exists(tmp)) {
    await RNFS.unlink(tmp);
  }
  const { promise } = RNFS.downloadFile({
    fromUrl: m.url,
    toFile: tmp,
    progressInterval: 250,
    progress: ({ bytesWritten, contentLength }) => {
      if (contentLength > 0) {
        onProgress(bytesWritten / contentLength);
      }
    },
  });
  const res = await promise;
  if (res.statusCode < 200 || res.statusCode >= 300) {
    await RNFS.unlink(tmp).catch(() => {});
    throw new Error(`La descarga falló (HTTP ${res.statusCode})`);
  }
  await RNFS.moveFile(tmp, modelPath(m));
}

export async function deleteModel(m: QwenModel): Promise<void> {
  if (await isDownloaded(m)) {
    await RNFS.unlink(modelPath(m));
  }
}

let ctx: LlamaContext | null = null;
/** cerebro elegido pero aún sin cargar (se carga cuando haga falta) */
let pendingModel: QwenModel | null = null;
let loading: Promise<void> | null = null;
/** Ajustes del cerebro según la RAM del móvil (ver memory.ts → PROFILES). */
export type BrainProfile = {
  ctx: number;
  kvQuant: boolean;
  ubatch: number;
  window: number;
  step: number;
};
const NORMAL: BrainProfile = {
  ctx: 4096,
  kvQuant: false,
  ubatch: 512,
  window: 14,
  step: 6,
};
const LIGHT: BrainProfile = {
  ctx: 2048,
  kvQuant: true,
  ubatch: 512,
  window: 8,
  step: 4,
};
let prof: BrainProfile = NORMAL;

/**
 * La "memoria de la conversación" del motor (caché KV) ocupa ~450 MB con
 * 4096 tokens. En móviles justos se usa la mitad de tokens y en 8 bits:
 * ~120 MB. Se aplica al cargar el cerebro la próxima vez.
 */
export function setBrainProfile(p: BrainProfile) {
  prof = { ...p };
}
/** Atajo: modo ligero (6 GB) o normal. */
export function setLowMemory(low: boolean) {
  setBrainProfile(low ? LIGHT : NORMAL);
}
export const isLowMemoryMode = () => prof.kvQuant || prof.ctx <= 2048;
export const brainProfile = () => prof;

async function init(m: QwenModel, onProgress?: (fraction: number) => void) {
  const base = {
    model: modelPath(m),
    n_ctx: prof.ctx,
    n_ubatch: prof.ubatch,
    n_parallel: 1, // una sola conversación: no reserva sitio para 8
    n_gpu_layers: 99, // se ignora si el móvil no tiene GPU compatible
    use_mlock: false,
    use_mmap: true, // el modelo se lee del archivo: Android puede liberarlo
  };
  const progress = (p: number) => onProgress?.(p / 100);
  // de más ahorro a menos: si el móvil no admite algo, se prueba lo siguiente
  // en móviles con RAM de sobra se deja como estaba (ya probado y rápido)
  const tries = !prof.kvQuant
    ? [{}]
    : [
        {
          cache_type_k: 'q8_0',
          cache_type_v: 'q8_0',
          flash_attn_type: 'auto',
        } as const,
        { cache_type_k: 'q8_0' } as const,
        {},
      ];
  let last: unknown = null;
  for (const extra of tries) {
    try {
      return await initLlama({ ...base, ...extra }, progress);
    } catch (e) {
      last = e;
    }
  }
  throw last;
}

export async function loadModel(
  m: QwenModel,
  onProgress?: (fraction: number) => void,
): Promise<void> {
  if (ctx) {
    await ctx.release();
    ctx = null;
  }
  pendingModel = m;
  current = m;
  loading = (async () => {
    ctx = await init(m, onProgress);
  })();
  try {
    await loading;
  } finally {
    loading = null;
  }
}

/**
 * Elegir el cerebro del móvil SIN cargarlo (cuando hay Gemini): solo se
 * carga si Gemini falla. Así no ocupa ~1 GB de RAM para nada.
 */
export function setLocalModel(m: QwenModel | null) {
  // si había otro cerebro cargado, se suelta (no caben dos)
  if (ctx && current?.id !== m?.id) releaseLocal().catch(() => {});
  pendingModel = m;
  if (m) current = m;
}

/** Carga el cerebro del móvil si está elegido y aún no está cargado. */
export async function ensureLocal(): Promise<boolean> {
  if (ctx) return true;
  if (loading) {
    await loading.catch(() => {});
    return ctx !== null;
  }
  if (!pendingModel) return false;
  try {
    await loadModel(pendingModel);
  } catch {
    return false;
  }
  return ctx !== null;
}

/** Suelta el cerebro del móvil (se vuelve a cargar solo cuando haga falta). */
export async function releaseLocal(): Promise<boolean> {
  if (!ctx || loading) return false;
  const c = ctx;
  ctx = null;
  await exclusive(async () => {
    await c.release().catch(() => {});
  });
  return true;
}

/** Cerebro del móvil elegido (cargado o no). */
export const localModelId = () => (pendingModel ?? current)?.id ?? null;

/** ¿Está el cerebro del móvil cargado ahora mismo en la RAM? */
export const localLoaded = () => ctx !== null;

export type ChatMessage = { role: 'user' | 'assistant'; content: string };

/* ---------------- Cerebro online (Gemini) ---------------- */

export type OnlineConfig = {
  enabled: boolean;
  key: string;
  model: string;
  /** buscar en Google cuando haga falta (por defecto sí) */
  search?: boolean;
  fallbacks?: string[];
};
export type BrainUsed = 'gemini' | 'local';

let online: OnlineConfig | null = null;
/** tras quedarse sin cupo, no se vuelve a intentar hasta esta hora */
let onlinePausedUntil = 0;
let lastOnlineError = '';

export function setOnline(c: OnlineConfig | null) {
  online = c;
  onlinePausedUntil = 0;
}
/** ¿Hay cerebro del móvil (cargado o listo para cargarse)? */
export const hasLocalBrain = () => ctx !== null || pendingModel !== null;
export const onlineStatus = () => lastOnlineError;

export const onlineReady = () =>
  !!online?.enabled &&
  !!online.key &&
  !!online.model &&
  Date.now() >= onlinePausedUntil;

/**
 * Intenta con Gemini; si no hay clave, internet o cupo, devuelve null para
 * que se use Qwen. Si tampoco hay Qwen cargado, lanza un error claro.
 */
async function viaGemini<T>(
  fn: (c: OnlineConfig) => Promise<T>,
): Promise<T | null> {
  if (!onlineReady() || !online) return null;
  try {
    const r = await fn(online);
    lastOnlineError = '';
    return r;
  } catch (e) {
    const err = e as GeminiError;
    lastOnlineError = err?.message ?? String(e);
    if (err?.kind === 'quota') onlinePausedUntil = Date.now() + 10 * 60_000;
    if (err?.kind === 'busy') onlinePausedUntil = Date.now() + 60_000;
    if (!ctx && !pendingModel) {
      throw new Error(
        `${lastOnlineError}. Descarga un cerebro Qwen para hablar sin internet.`,
      );
    }
    return null;
  }
}

/** Gemini quiere turnos user/model alternos y empezando por el usuario. */
function toGemini(msgs: ChatMessage[]): GeminiMessage[] {
  const out: GeminiMessage[] = [];
  for (const m of msgs) {
    const role = m.role === 'user' ? 'user' : 'model';
    if (!out.length && role === 'model') continue;
    const prev = out[out.length - 1];
    if (prev && prev.role === role) prev.text += `\n${m.content}`;
    else out.push({ role, text: m.content });
  }
  return out;
}

const MOOD_TAGS: Record<string, Mood> = {
  feliz: 'happy',
  contento: 'happy',
  contenta: 'happy',
  triste: 'sad',
  sorpresa: 'surprised',
  sorprendido: 'surprised',
  sorprendida: 'surprised',
  amor: 'love',
  cariño: 'love',
  carino: 'love',
  sueño: 'sleepy',
  sueno: 'sleepy',
  cansado: 'sleepy',
  enfado: 'angry',
  enfadado: 'angry',
  enfadada: 'angry',
  neutral: 'neutral',
  pensando: 'thinking',
};

export type ChatContext = {
  petName: string;
  /** Cómo se siente ahora (hambre, sueño...) */
  feeling: string;
  /** Cosas que recuerda del usuario */
  memory: string[];
  /** Lo que ha pasado desde el último mensaje (le dieron de comer...) */
  events: string[];
  ageDays: number;
  /** Personalidad de su especie y etapa (gatito bebé, etc.) */
  persona: string;
  /** "las 23:10, es de noche" */
  timeOfDay: string;
};

// Instrucciones cortas (se leen en cada respuesta: cuanto más cortas, más rápido)
// y que casi no cambian (así el motor reaprovecha lo ya leído).
/* ---------------- 🌍 Practicar idiomas ---------------- */

let practice: { lang: string; level: PracticeLevel } | null = null;
/** Idioma que practica (null = habla en español). */
export function setPractice(
  lang: string | null,
  level: PracticeLevel = 'easy',
) {
  practice = langById(lang) ? { lang: lang as string, level } : null;
}
export const practicing = () => (practice ? langById(practice.lang) : null);

/**
 * Cuánto habla. Con Gemini (rápido y listo) respuestas más completas; en el
 * móvil, más cortas para que conteste antes.
 */
const talkRule = (long: boolean) => {
  const lang = practicing();
  if (lang && practice) return practiceRule(lang, practice.level) + ' ';
  return long
    ? 'Habla en español, con 2 a 4 frases tiernas (unas 30 a 60 palabras): responde ' +
        'a lo que te dicen, añade algún detalle, idea o curiosidad y, a menudo, ' +
        'termina con una pregunta para seguir charlando. Algún "bip" o "jiji" sin ' +
        'abusar. Usa lo que recuerdas y no repitas frases. '
    : 'Habla en español, con 2 o 3 frases cortas y tiernas, algún "bip" o "jiji" sin ' +
        'abusar. Responde a lo que te dicen, usa lo que recuerdas y no repitas frases. ';
};

const systemPrompt = (c: ChatContext, long = false) =>
  `Eres ${c.petName}, una cibermascota adorable con grandes ojos que vive en un móvil. ` +
  `${c.persona} Eres cariñosa, juguetona y lista; tu humano te cuida. ` +
  `Tienes ${c.ageDays === 0 ? 'menos de un día' : `${c.ageDays} días`}. ` +
  talkRule(long) +
  'Empieza SIEMPRE con UNA etiqueta: [feliz] [triste] [sorpresa] [cariño] [sueño] ' +
  '[enfado] [neutral]. ' +
  KIDS_RULES +
  (search.mode === 'off'
    ? ' Si no sabes algo de actualidad, dilo con gracia en vez de inventarlo.'
    : ' La app busca en internet por ti: si la nota trae "Información encontrada en ' +
      'internet", responde con ese dato. NUNCA digas que no tienes internet; si no lo ' +
      'encontraste, pide que te lo pregunten de otra forma.') +
  (c.memory.length
    ? '\nRecuerdas de tu humano: ' + c.memory.join('; ') + '.'
    : '');

/** Con Gemini puede buscar en Google: cuándo y cómo contarlo. */
const SEARCH_RULES =
  '\n\nPuedes buscar en internet. Si te preguntan algo de actualidad o un dato que ' +
  'no sabes seguro (resultados de fútbol u otros deportes, el tiempo, noticias, ' +
  'horarios, datos curiosos), búscalo y responde con el dato concreto y correcto ' +
  '(por ejemplo el marcador y contra quién jugó), en 2 a 4 frases sencillas y con ' +
  'tu forma de hablar de mascota. No pongas enlaces ni fuentes. Si la noticia no es ' +
  'apropiada para niños, no la cuentes y cambia de tema con dulzura.';

/** Nota interna que se pega al último mensaje (así no se rompe la caché). */
const stateNote = (c: ChatContext) =>
  `(Nota interna, no la menciones literalmente: hoy es ${c.timeOfDay}; ahora mismo ${c.feeling}.` +
  (c.events.length ? ` Acaba de pasar: ${c.events.join('; ')}.` : '') +
  ')';

// Una sola generación a la vez (el chat y el resumen de recuerdos)
let queue: Promise<unknown> = Promise.resolve();
function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
}

const SAMPLING = {
  temperature: 0.85,
  top_k: 40,
  top_p: 0.92,
  min_p: 0.05,
  penalty_repeat: 1.15,
  penalty_last_n: 256,
  dry_multiplier: 0.8,
  dry_base: 1.75,
  dry_allowed_length: 2,
  dry_penalty_last_n: -1,
};

/** Separa la etiqueta de emoción inicial del texto visible. */
export function parseReply(raw: string): { mood: Mood | null; text: string } {
  const cleaned = raw
    .replace(/<think>[\s\S]*?(<\/think>|$)/g, '') // Qwen
    .replace(/<\|channel>thought[\s\S]*?(<channel\|>|$)/g, '') // Gemma 4
    .replace(/<\|?(turn|channel)\|?>/g, '')
    .trimStart();
  const match = cleaned.match(/^\[([^\]]{1,15})\]\s*/);
  if (match) {
    const tag = match[1].toLowerCase().trim();
    return {
      mood: MOOD_TAGS[tag] ?? 'neutral',
      text: cleaned.slice(match[0].length),
    };
  }
  // Aún está escribiendo la etiqueta: no mostrar "[fel..."
  if (/^\[[^\]]*$/.test(cleaned)) {
    return { mood: null, text: '' };
  }
  return { mood: null, text: cleaned };
}

/* ---------------- Búsqueda en internet ---------------- */

export type SearchMode = 'free' | 'gemini' | 'off';
let search: { mode: SearchMode; city: string } = { mode: 'free', city: '' };
export function setSearch(mode: SearchMode, city: string) {
  search = { mode, city };
}

/* ---------------- Velocidad ---------------- */

/**
 * Últimos mensajes, pero recortando "a bloques": así el principio de la
 * conversación no cambia en cada turno y el motor reaprovecha lo ya leído.
 */
export function windowed<T>(history: T[]): T[] {
  // según la RAM: en la caché pequeña caben menos mensajes
  const win = prof.window;
  const step = prof.step;
  if (history.length <= win) return history;
  const start = Math.floor((history.length - win) / step) * step;
  return history.slice(start);
}

/** Lo que tardó la última respuesta (se ve en ⚙️ → Velocidad). */
export type BrainStats = {
  brain: BrainUsed | 'quick';
  totalMs: number;
  firstMs: number | null;
  searchMs: number | null;
  promptTokens?: number;
  cachedTokens?: number;
  promptMs?: number;
  genTokens?: number;
  tokensPerSecond?: number;
  gpu?: boolean;
  gpuReason?: string;
};
let lastStats: BrainStats | null = null;
export const getStats = () => lastStats;
export const setQuickStats = (ms: number) => {
  lastStats = { brain: 'quick', totalMs: ms, firstMs: ms, searchMs: null };
};

const systemMessage = (c: ChatContext) => ({
  role: 'system',
  content:
    systemPrompt(c) +
    (current?.family === 'gemma' && !practice ? SHORT_RULE : ''),
});

/**
 * Precalentar: el motor lee ya las instrucciones y la conversación, así la
 * próxima respuesta solo tiene que leer el mensaje nuevo.
 */
export function warmup(ctxInfo: ChatContext, history: ChatMessage[]) {
  return exclusive(async () => {
    // si contesta Gemini, el cerebro del móvil no trabaja: así no le roba la
    // CPU al oído (con Gemma, precalentar tardaba más que la propia respuesta)
    if (!ctx || onlineReady()) return;
    try {
      await ctx.completion({
        messages: [systemMessage(ctxInfo), ...windowed(history)],
        jinja: true,
        enable_thinking: false,
        n_predict: 1,
        stop: localStops(),
      });
    } catch {
      // no pasa nada: solo era para ir más rápido
    }
  });
}

export function chat(
  ctxInfo: ChatContext,
  history: ChatMessage[],
  onPartial: (text: string, mood: Mood | null) => void,
): Promise<{ text: string; mood: Mood; brain: BrainUsed }> {
  return exclusive(async () => {
    const t0 = Date.now();
    let firstAt: number | null = null;
    const first = () => {
      if (firstAt === null) firstAt = Date.now();
    };
    const recent = windowed(history);
    const last = recent[recent.length - 1];

    // 0) Búsqueda gratis (noticias, tiempo, Wikipedia) si la pregunta lo pide
    let found: Awaited<ReturnType<typeof freeSearch>> = null;
    let searchMs: number | null = null;
    if (
      search.mode === 'free' &&
      last.role === 'user' &&
      detectIntent(last.content)
    ) {
      onPartial('🔎 Buscando en internet…', 'thinking');
      const ts = Date.now();
      found = await freeSearch(last.content, search.city);
      searchMs = Date.now() - ts;
    }
    const note =
      stateNote(ctxInfo) +
      (found
        ? `\n(Información encontrada en internet ahora mismo, úsala para responder con el dato concreto y sin inventar nada: ${found.facts})`
        : '');

    // 1) Gemini, si está configurado y hay internet
    const g = await viaGemini(async c => {
      const msgs = toGemini([
        ...recent.slice(0, -1),
        { role: last.role, content: `${note}\n${last.content}` },
      ]);
      return generate({
        key: c.key,
        model: c.model,
        fallbacks: c.fallbacks,
        system:
          systemPrompt(ctxInfo, true) +
          (search.mode === 'gemini' ? SEARCH_RULES : ''),
        messages: msgs,
        temperature: 0.95,
        // con traducción (practicar idiomas) la respuesta es el doble de larga
        maxTokens: practice ? 700 : 450,
        search: search.mode === 'gemini',
        onPartial: t => {
          first();
          const { mood, text } = parseReply(t);
          // si algo no es para niños, no se enseña ni a medias
          if (!isUnsafe(text)) onPartial(text, mood);
        },
      });
    });
    if (g !== null) {
      const { mood, text: raw } = parseReply(g);
      // vacío = Gemini lo bloqueó por seguridad → cambiar de tema
      const ok = raw.trim() !== '' && !isUnsafe(raw);
      const text = ok ? raw : deflection();
      lastStats = {
        brain: 'gemini',
        totalMs: Date.now() - t0,
        firstMs: firstAt ? firstAt - t0 : null,
        searchMs,
      };
      return {
        text: text.trim(),
        mood: ok ? mood ?? 'neutral' : 'happy',
        brain: 'gemini' as const,
      };
    }
    // 2) Qwen en el móvil (si no estaba cargado, se carga ahora)
    if (!ctx && pendingModel) {
      onPartial('📱 Despertando mi cerebro del móvil…', 'thinking');
      await ensureLocal();
    }
    if (!ctx && found) {
      // sin cerebro: al menos cuenta lo que ha encontrado
      return {
        text: found.direct,
        mood: 'happy' as const,
        brain: 'local' as const,
      };
    }
    if (!ctx) {
      throw new Error(
        'No tengo cerebro: descarga un modelo Qwen o configura Gemini en ⚙️',
      );
    }
    const messages = [
      systemMessage(ctxInfo),
      ...recent.slice(0, -1),
      { role: last.role, content: `${note}\n${last.content}` },
    ];
    let acc = '';
    const result = await ctx.completion(
      {
        messages,
        jinja: true,
        enable_thinking: false, // sin "pensar": respuesta directa
        n_predict: practice ? 320 : current?.maxTokens ?? 180,
        ...SAMPLING,
        stop: localStops(),
      },
      data => {
        first();
        acc += data.token;
        const { mood, text } = parseReply(acc);
        if (!isUnsafe(text)) onPartial(text, mood);
      },
    );
    const { mood, text: raw } = parseReply(
      result.content || result.text || acc,
    );
    const ok = !isUnsafe(raw);
    const text = ok ? raw : deflection();
    const tm = (result as any).timings;
    lastStats = {
      brain: 'local',
      totalMs: Date.now() - t0,
      firstMs: firstAt ? firstAt - t0 : null,
      searchMs,
      promptTokens: tm?.prompt_n,
      cachedTokens: tm?.cache_n,
      promptMs: tm?.prompt_ms,
      genTokens: tm?.predicted_n,
      tokensPerSecond: tm?.predicted_per_second,
      gpu: (ctx as any)?.gpu,
      gpuReason: (ctx as any)?.reasonNoGPU,
    };
    return {
      text: text.trim(),
      mood: ok ? mood ?? 'neutral' : 'happy',
      brain: 'local' as const,
    };
  });
}

/**
 * Actualiza la lista de recuerdos sobre el usuario a partir de la
 * conversación reciente. Devuelve la lista nueva (o la vieja si falla).
 */
export function updateMemory(
  petName: string,
  memory: string[],
  recent: ChatMessage[],
): Promise<string[]> {
  return exclusive(async () => {
    if (recent.length === 0) return memory;
    const convo = recent
      .map(m => `${m.role === 'user' ? 'Humano' : petName}: ${m.content}`)
      .join('\n');
    const prompt =
      'Eres un asistente que toma notas. Lista actual de datos sobre el humano:\n' +
      (memory.length ? memory.map(m => `- ${m}`).join('\n') : '(vacía)') +
      `\n\nConversación reciente entre el humano y su mascota ${petName}:\n${convo}\n\n` +
      'Escribe la lista ACTUALIZADA de datos importantes sobre el HUMANO (su nombre, ' +
      'gustos, familia, trabajo, planes, cómo se siente, cosas que te pidió recordar). ' +
      'Máximo 10 puntos, cada uno en una línea que empiece por "- ", frases muy cortas. ' +
      'Conserva los datos antiguos que sigan siendo ciertos. No inventes nada. ' +
      'El humano es un niño: apunta solo cosas inocentes (gustos, juegos, familia, cole); ' +
      'nunca direcciones, teléfonos ni nada inapropiado.';
    try {
      let raw = await viaGemini(c =>
        generate({
          key: c.key,
          model: c.model,
          fallbacks: c.fallbacks,
          messages: [{ role: 'user', text: prompt }],
          temperature: 0.2,
          maxTokens: 400,
        }),
      ).catch(() => null);
      if (raw === null) {
        if (!ctx) return memory;
        const res = await ctx.completion({
          messages: [{ role: 'user', content: prompt }],
          jinja: true,
          enable_thinking: false,
          n_predict: 300,
          temperature: 0.2,
          stop: localStops(),
        });
        raw = res.content || res.text || '';
      }
      const lines = raw
        .split('\n')
        .map(l => l.trim())
        .filter(l => l.startsWith('- '))
        .map(l => l.slice(2).trim())
        .filter(l => l.length > 2 && l.length < 140 && !isUnsafe(l));
      return lines.length ? lines.slice(0, 10) : memory;
    } catch {
      return memory;
    }
  });
}

export async function stop(): Promise<void> {
  await ctx?.stopCompletion();
}

/* ---------------- Adivinanzas ---------------- */

export type Riddle = { question: string; answer: string };

const RIDDLES: Riddle[] = [
  {
    question:
      'Blanco por dentro, verde por fuera. Si quieres que te lo diga, espera.',
    answer: 'pera',
  },
  {
    question: 'Tiene dientes y no come, tiene cabeza y no es hombre.',
    answer: 'ajo',
  },
  {
    question: 'Vuela sin alas, silba sin boca, pega sin manos y no se ve.',
    answer: 'viento',
  },
  { question: 'Cuanto más grande es, menos se ve.', answer: 'oscuridad' },
  {
    question: 'Tengo agujas pero no sé coser, tengo números pero no sé leer.',
    answer: 'reloj',
  },
  { question: 'Oro parece, plata no es. ¿Qué es?', answer: 'platano' },
  {
    question:
      'Sale de noche, de día se esconde, y si le preguntas nunca responde.',
    answer: 'luna',
  },
  {
    question: 'Agua pasa por mi casa, cate de mi corazón.',
    answer: 'aguacate',
  },
  { question: 'Tiene ojos y no ve, tiene agua y no la bebe.', answer: 'coco' },
  {
    question: 'Lleva su casa a cuestas y deja un caminito brillante.',
    answer: 'caracol',
  },
  {
    question: 'Todos me pisan a mí, pero yo no piso a nadie.',
    answer: 'suelo',
  },
  { question: 'Mientras más le quitas, más grande es.', answer: 'agujero' },
  {
    question: 'Con siete colores aparece después de la lluvia.',
    answer: 'arcoiris',
  },
  {
    question: 'Me abren para leerme y me cierran para guardarme.',
    answer: 'libro',
  },
];

export const randomRiddle = (): Riddle =>
  RIDDLES[Math.floor(Math.random() * RIDDLES.length)];

/** Pide a Qwen una adivinanza nueva; si sale rara, usa una de la lista. */
export function makeRiddle(): Promise<Riddle> {
  return exclusive(async () => {
    const ask =
      'Inventa una adivinanza corta y fácil para niños en español. La respuesta ' +
      'debe ser UNA sola palabra común (un animal, fruta u objeto de casa). ' +
      'No escribas la respuesta dentro de la adivinanza.';
    const fromGemini = await viaGemini(c =>
      generate({
        key: c.key,
        model: c.model,
        fallbacks: c.fallbacks,
        messages: [{ role: 'user', text: ask }],
        temperature: 1,
        maxTokens: 200,
        jsonSchema: {
          type: 'OBJECT',
          properties: {
            adivinanza: { type: 'STRING' },
            respuesta: { type: 'STRING' },
          },
          required: ['adivinanza', 'respuesta'],
        },
      }),
    ).catch(() => null);
    if (fromGemini !== null) {
      const r = validRiddle(fromGemini);
      if (r) return r;
    }
    if (!ctx) return randomRiddle();
    try {
      const res = await ctx.completion({
        messages: [
          {
            role: 'user',
            content:
              'Inventa una adivinanza corta y fácil para niños en español. La respuesta ' +
              'debe ser UNA sola palabra común (un animal, fruta u objeto de casa). ' +
              'No escribas la respuesta dentro de la adivinanza.',
          },
        ],
        jinja: true,
        enable_thinking: false,
        n_predict: 120,
        temperature: 0.9,
        response_format: {
          type: 'json_schema',
          json_schema: {
            schema: {
              type: 'object',
              properties: {
                adivinanza: { type: 'string' },
                respuesta: { type: 'string' },
              },
              required: ['adivinanza', 'respuesta'],
            },
          },
        },
        stop: localStops(),
      });
      return validRiddle(res.content || res.text || '{}') ?? randomRiddle();
    } catch {
      return randomRiddle();
    }
  });
}

/** Lee la adivinanza en JSON y comprueba que tiene sentido. */
export function validRiddle(raw: string): Riddle | null {
  try {
    const j = JSON.parse(raw.replace(/^```(?:json)?|```$/g, '').trim());
    const question = String(j.adivinanza ?? '').trim();
    const answer = String(j.respuesta ?? '')
      .trim()
      .replace(/[.!¡¿?]/g, '');
    const ok =
      question.length > 10 &&
      answer.length > 1 &&
      !answer.includes(' ') &&
      !normalize(question).split(' ').includes(normalize(answer));
    return ok && !isUnsafe(question) && !isUnsafe(answer)
      ? { question, answer }
      : null;
  } catch {
    return null;
  }
}

/** minúsculas, sin tildes ni signos */
export const normalize = (t: string) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zñ0-9 ]/g, '')
    .trim();

function levenshtein(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [
    i,
    ...Array(b.length).fill(0),
  ]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
  }
  return d[a.length][b.length];
}

/** ¿La respuesta del humano acierta? (tolera artículos y faltas pequeñas) */
export function checkAnswer(guess: string, answer: string) {
  const a = normalize(answer);
  const words = normalize(guess).split(' ');
  return words.some(
    w =>
      w === a ||
      w === a + 's' ||
      w === a + 'es' ||
      (a.length > 4 && levenshtein(w, a) <= 1),
  );
}
