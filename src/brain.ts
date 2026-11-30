/**
 * El "cerebro" de la cibermascota: un modelo Qwen que se ejecuta 100% en el
 * móvil con llama.rn (el mismo motor que usa PocketPal AI).
 */
import * as RNFS from '@dr.pogodin/react-native-fs';
import { initLlama, LlamaContext } from 'llama.rn';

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
  | 'eating';

export type QwenModel = {
  id: string;
  name: string;
  size: string;
  note: string;
  url: string;
  file: string;
};

export const MODELS: QwenModel[] = [
  {
    id: 'qwen3-0.6b',
    name: 'Qwen3 0.6B',
    size: '~640 MB',
    note: 'Muy rápido pero poco listo. Para móviles modestos',
    url: 'https://huggingface.co/Qwen/Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q8_0.gguf',
    file: 'Qwen3-0.6B-Q8_0.gguf',
  },
  {
    id: 'qwen3-1.7b',
    name: 'Qwen3 1.7B',
    size: '~1.1 GB',
    note: '⭐ Recomendado: buen equilibrio. ~3 GB de RAM',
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
];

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

export async function loadModel(
  m: QwenModel,
  onProgress?: (fraction: number) => void,
): Promise<void> {
  if (ctx) {
    await ctx.release();
    ctx = null;
  }
  ctx = await initLlama(
    {
      model: modelPath(m),
      n_ctx: 4096,
      n_gpu_layers: 99, // se ignora si el móvil no tiene GPU compatible
      use_mlock: false,
    },
    p => onProgress?.(p / 100),
  );
}

export type ChatMessage = { role: 'user' | 'assistant'; content: string };

const MOOD_TAGS: Record<string, Mood> = {
  feliz: 'happy',
  contento: 'happy',
  contenta: 'happy',
  triste: 'sad',
  sorpresa: 'surprised',
  sorprendido: 'surprised',
  sorprendida: 'surprised',
  amor: 'love',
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

const systemPrompt = (c: ChatContext) =>
  `Te llamas ${c.petName} y eres una cibermascota diminuta y adorable que vive dentro de un móvil, ` +
  'con unos grandes ojos brillantes. ' +
  `${c.persona} ` +
  'Eres cariñosa, juguetona y lista. Tu humano te cuida: te da de comer, te baña, ' +
  'hace ejercicio y juega contigo y te acuesta. ' +
  `Tienes ${
    c.ageDays === 0 ? 'menos de un día' : `${c.ageDays} días`
  } de vida. ` +
  'Hablas en español, con 1 a 3 frases cortas, tono tierno, y a veces un sonidito ' +
  '("bip", "nyaa", "jiji"), pero sin abusar. Responde de verdad a lo que te dicen, ' +
  'haz preguntas sobre tu humano, usa lo que recuerdas de él y NO repitas frases ' +
  'que ya hayas dicho antes. Si tienes alguna necesidad (hambre, sueño, suciedad), ' +
  'puedes mencionarla de forma mona. ' +
  'Empieza SIEMPRE tu respuesta con UNA etiqueta de emoción entre corchetes, de esta ' +
  'lista: [feliz], [triste], [sorpresa], [amor], [sueño], [enfado], [neutral].' +
  (c.memory.length
    ? '\n\nLo que recuerdas de tu humano:\n' +
      c.memory.map(m => `- ${m}`).join('\n')
    : '');

/** Nota interna que se pega al último mensaje (así no se rompe la caché). */
const stateNote = (c: ChatContext) =>
  `(Nota interna, no la menciones literalmente: son ${c.timeOfDay}; ahora mismo ${c.feeling}.` +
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
  const cleaned = raw.replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trimStart();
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

export function chat(
  ctxInfo: ChatContext,
  history: ChatMessage[],
  onPartial: (text: string, mood: Mood | null) => void,
): Promise<{ text: string; mood: Mood }> {
  return exclusive(async () => {
    if (!ctx) {
      throw new Error('El modelo no está cargado');
    }
    const recent = history.slice(-14);
    const last = recent[recent.length - 1];
    const messages = [
      { role: 'system', content: systemPrompt(ctxInfo) },
      ...recent.slice(0, -1),
      { role: last.role, content: `${stateNote(ctxInfo)}\n${last.content}` },
    ];
    let acc = '';
    const result = await ctx.completion(
      {
        messages,
        jinja: true,
        enable_thinking: false, // Qwen3: respuesta directa, sin <think>
        n_predict: 180,
        ...SAMPLING,
        stop: ['<|im_end|>', '<|endoftext|>'],
      },
      data => {
        acc += data.token;
        const { mood, text } = parseReply(acc);
        onPartial(text, mood);
      },
    );
    const { mood, text } = parseReply(result.content || result.text || acc);
    return { text: text.trim(), mood: mood ?? 'neutral' };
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
    if (!ctx || recent.length === 0) return memory;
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
      'Conserva los datos antiguos que sigan siendo ciertos. No inventes nada.';
    try {
      const res = await ctx.completion({
        messages: [{ role: 'user', content: prompt }],
        jinja: true,
        enable_thinking: false,
        n_predict: 300,
        temperature: 0.2,
        stop: ['<|im_end|>', '<|endoftext|>'],
      });
      const lines = (res.content || res.text || '')
        .split('\n')
        .map(l => l.trim())
        .filter(l => l.startsWith('- '))
        .map(l => l.slice(2).trim())
        .filter(l => l.length > 2 && l.length < 140);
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
        stop: ['<|im_end|>', '<|endoftext|>'],
      });
      const j = JSON.parse(res.content || res.text || '{}');
      const question = String(j.adivinanza ?? '').trim();
      const answer = String(j.respuesta ?? '').trim();
      const ok =
        question.length > 10 &&
        answer.length > 1 &&
        !answer.includes(' ') &&
        !normalize(question).split(' ').includes(normalize(answer));
      return ok ? { question, answer } : randomRiddle();
    } catch {
      return randomRiddle();
    }
  });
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
