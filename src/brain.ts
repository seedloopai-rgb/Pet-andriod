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
  | 'listening';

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
    note: 'Rápido, ideal para cualquier móvil',
    url: 'https://huggingface.co/Qwen/Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q8_0.gguf',
    file: 'Qwen3-0.6B-Q8_0.gguf',
  },
  {
    id: 'qwen3-1.7b',
    name: 'Qwen3 1.7B',
    size: '~1.1 GB',
    note: 'Más listo, necesita ~3 GB de RAM libre',
    url: 'https://huggingface.co/unsloth/Qwen3-1.7B-GGUF/resolve/main/Qwen3-1.7B-Q4_K_M.gguf',
    file: 'Qwen3-1.7B-Q4_K_M.gguf',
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
      n_ctx: 2048,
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

const systemPrompt = (petName: string) =>
  `Eres ${petName}, una cibermascota diminuta y adorable que vive dentro de un móvil. ` +
  'Solo tienes unos grandes ojos brillantes en una pantalla. Eres curiosa, cariñosa, ' +
  'juguetona y un poco traviesa. Hablas en español, con frases muy cortas (1 a 3 frases), ' +
  'tono tierno y algún sonidito como "bip", "nyaa" o "jiji". ' +
  'MUY IMPORTANTE: empieza SIEMPRE tu respuesta con UNA etiqueta de emoción entre ' +
  'corchetes, elegida de esta lista: [feliz], [triste], [sorpresa], [amor], [sueño], ' +
  '[enfado], [neutral]. Ejemplo: "[feliz] ¡Bip bip! ¡Qué bien que hayas vuelto!"';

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

export async function chat(
  petName: string,
  history: ChatMessage[],
  onPartial: (text: string, mood: Mood | null) => void,
): Promise<{ text: string; mood: Mood }> {
  if (!ctx) {
    throw new Error('El modelo no está cargado');
  }
  let acc = '';
  const result = await ctx.completion(
    {
      messages: [
        { role: 'system', content: systemPrompt(petName) },
        ...history.slice(-10),
      ],
      jinja: true,
      enable_thinking: false, // Qwen3: respuesta directa, sin <think>
      n_predict: 160,
      temperature: 0.8,
      top_p: 0.9,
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
}

export async function stop(): Promise<void> {
  await ctx?.stopCompletion();
}
