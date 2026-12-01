/**
 * Cliente mínimo de la API de Gemini (Google AI Studio).
 *
 * - La clave va en la cabecera `x-goog-api-key` (nunca en la URL).
 * - No se fija un modelo a mano: se pregunta a Google qué modelos hay para
 *   esa clave y se elige el "Flash" estable más reciente.
 * - Las respuestas llegan en streaming (SSE) para que la mascota vaya
 *   "hablando" mientras escribe.
 */

const BASE = 'https://generativelanguage.googleapis.com/v1beta';
const TIMEOUT_MS = 25_000;

export type GeminiMessage = { role: 'user' | 'model'; text: string };

export class GeminiError extends Error {
  constructor(
    message: string,
    public kind: 'key' | 'quota' | 'busy' | 'network' | 'other',
    public status = 0,
  ) {
    super(message);
  }
}

function errorFor(status: number, body: string): GeminiError {
  let msg = body;
  try {
    msg = JSON.parse(body)?.error?.message ?? body;
  } catch {
    // cuerpo no JSON
  }
  if (status === 500 || status === 502 || status === 503 || status === 504) {
    return new GeminiError(
      'Gemini está saturado ahora mismo (mucha gente usándolo). Prueba en un rato',
      'busy',
      status,
    );
  }
  if (status === 429) {
    return new GeminiError(
      'Se acabó el cupo gratuito de Gemini por ahora',
      'quota',
      status,
    );
  }
  if (status === 400 && /api key|API_KEY/i.test(msg)) {
    return new GeminiError('La clave de Gemini no es válida', 'key', status);
  }
  if (status === 401 || status === 403) {
    return new GeminiError(
      'La clave de Gemini no tiene permiso',
      'key',
      status,
    );
  }
  return new GeminiError(
    `Gemini respondió ${status}: ${msg.slice(0, 160)}`,
    'other',
    status,
  );
}

/* ---------------- Modelos ---------------- */

type ModelInfo = {
  name: string; // "models/gemini-x.y-flash"
  displayName?: string;
  supportedGenerationMethods?: string[];
};

/** Nota de "calidad" para ordenar modelos: versión más alta, estable, Flash. */
export function rankModel(id: string): number {
  const m = id.match(/gemini-(\d+)(?:\.(\d+))?/);
  if (!m) return -1;
  let score = Number(m[1]) * 100 + Number(m[2] ?? 0) * 10;
  // los "preview" se saturan mucho más: solo si no hay uno estable
  if (/preview|exp|experimental/.test(id)) score -= 1000;
  if (/lite/.test(id)) score -= 3; // Flash normal mejor que Lite
  if (/-\d{3}$|-\d{2}-\d{4}$/.test(id)) score -= 1; // preferir el alias
  return score;
}

/** Modelos de texto aptos para chatear (sin imagen/voz/embeddings...). */
export function chatModels(models: ModelInfo[]): string[] {
  return models
    .filter(m => m.supportedGenerationMethods?.includes('generateContent'))
    .map(m => m.name.replace(/^models\//, ''))
    .filter(
      id =>
        /^gemini-/.test(id) &&
        /flash/.test(id) &&
        !/image|tts|audio|live|embedding|vision|thinking|native|computer/.test(
          id,
        ),
    )
    .sort((a, b) => rankModel(b) - rankModel(a));
}

export async function listModels(key: string): Promise<string[]> {
  const res = await withTimeout(
    fetch(`${BASE}/models?pageSize=200`, {
      headers: { 'x-goog-api-key': key },
    }),
  );
  const body = await res.text();
  if (!res.ok) throw errorFor(res.status, body);
  return chatModels(JSON.parse(body).models ?? []);
}

/* ---------------- Generación ---------------- */

export type GenerateOptions = {
  key: string;
  model: string;
  system?: string;
  messages: GeminiMessage[];
  temperature?: number;
  maxTokens?: number;
  /** pedir JSON con este esquema (formato OpenAPI de Gemini) */
  jsonSchema?: object;
  onPartial?: (textSoFar: string) => void;
  /** modelos de reserva si el principal está saturado */
  fallbacks?: string[];
  /** avisa de qué modelo ha contestado */
  onModel?: (model: string) => void;
  /** permitir que Gemini busque en Google antes de responder */
  search?: boolean;
};

/** Respuestas rápidas: sin "pensar" (cada generación de modelos lo pide distinto). */
function thinkingConfig(model: string): object | undefined {
  const m = model.match(/gemini-(\d+)(?:\.(\d+))?/);
  if (!m) return undefined;
  const major = Number(m[1]);
  const minor = Number(m[2] ?? 0);
  if (major === 2 && minor >= 5) return { thinkingBudget: 0 };
  if (major >= 3) return { thinkingLevel: 'low' };
  return undefined;
}

function buildBody(o: GenerateOptions, withThinking: boolean) {
  const generationConfig: Record<string, unknown> = {
    temperature: o.temperature ?? 0.9,
    maxOutputTokens: o.maxTokens ?? 400,
  };
  const tc = withThinking ? thinkingConfig(o.model) : undefined;
  if (tc) generationConfig.thinkingConfig = tc;
  if (o.jsonSchema) {
    generationConfig.responseMimeType = 'application/json';
    generationConfig.responseSchema = o.jsonSchema;
  }
  return JSON.stringify({
    // búsqueda en Google ("grounding"): Gemini decide si le hace falta
    ...(o.search && !o.jsonSchema ? { tools: [{ google_search: {} }] } : {}),
    // filtros de seguridad de Google al máximo: la usan niños
    safetySettings: [
      'HARM_CATEGORY_HARASSMENT',
      'HARM_CATEGORY_HATE_SPEECH',
      'HARM_CATEGORY_SEXUALLY_EXPLICIT',
      'HARM_CATEGORY_DANGEROUS_CONTENT',
    ].map(category => ({ category, threshold: 'BLOCK_LOW_AND_ABOVE' })),
    ...(o.system ? { systemInstruction: { parts: [{ text: o.system }] } } : {}),
    contents: o.messages.map(m => ({
      role: m.role,
      parts: [{ text: m.text }],
    })),
    generationConfig,
  });
}

/** Texto de un trozo de respuesta (ignora las partes de "pensamiento"). */
function textOf(json: any): string {
  const parts = json?.candidates?.[0]?.content?.parts ?? [];
  return parts
    .filter((p: any) => !p.thought && typeof p.text === 'string')
    .map((p: any) => p.text)
    .join('');
}

/**
 * Genera una respuesta. Con `onPartial` va en streaming (SSE); si el modelo
 * rechaza la configuración de "thinking", reintenta sin ella.
 */
export async function generate(o: GenerateOptions): Promise<string> {
  const models = [o.model, ...(o.fallbacks ?? []).filter(m => m !== o.model)];
  let lastErr: unknown = null;
  for (let i = 0; i < models.length; i++) {
    // el principal se reintenta una vez tras una pausa; luego, el siguiente
    for (let attempt = 0; attempt < (i === 0 ? 2 : 1); attempt++) {
      try {
        const text = await generateOne({ ...o, model: models[i] });
        o.onModel?.(models[i]);
        return text;
      } catch (e) {
        lastErr = e;
        if (!(e instanceof GeminiError) || e.kind !== 'busy') throw e;
        if (attempt === 0 && i === 0) await sleep(1200);
      }
    }
  }
  throw lastErr;
}

const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

/** Un modelo concreto; si rechaza la configuración de "thinking", sin ella. */
async function generateOne(o: GenerateOptions): Promise<string> {
  try {
    return await generateThinking(o);
  } catch (e) {
    // si el modelo no admite la búsqueda o se acabó su cupo, responde sin buscar
    if (
      o.search &&
      e instanceof GeminiError &&
      ((e.status === 400 && /search|tool|ground/i.test(e.message)) ||
        e.kind === 'quota')
    ) {
      return generateThinking({ ...o, search: false });
    }
    throw e;
  }
}

async function generateThinking(o: GenerateOptions): Promise<string> {
  try {
    return await request(o, true);
  } catch (e) {
    if (
      e instanceof GeminiError &&
      e.status === 400 &&
      /think/i.test(e.message)
    ) {
      return request(o, false);
    }
    throw e;
  }
}

async function request(
  o: GenerateOptions,
  withThinking: boolean,
): Promise<string> {
  const body = buildBody(o, withThinking);
  const model = encodeURIComponent(o.model);
  if (!o.onPartial) {
    const res = await withTimeout(
      fetch(`${BASE}/models/${model}:generateContent`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': o.key,
        },
        body,
      }),
    );
    const txt = await res.text();
    if (!res.ok) throw errorFor(res.status, txt);
    return textOf(JSON.parse(txt));
  }
  return streamSSE(
    `${BASE}/models/${model}:streamGenerateContent?alt=sse`,
    o.key,
    body,
    o.onPartial,
  );
}

/** Lee el streaming SSE con XMLHttpRequest (fetch de RN no da el cuerpo por trozos). */
function streamSSE(
  url: string,
  key: string,
  body: string,
  onPartial: (t: string) => void,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let seen = 0;
    let buffer = '';
    let text = '';
    const timer = setTimeout(() => {
      xhr.abort();
      reject(new GeminiError('Gemini tardó demasiado en responder', 'network'));
    }, TIMEOUT_MS);

    const consume = () => {
      const chunk = xhr.responseText.slice(seen);
      seen = xhr.responseText.length;
      buffer += chunk;
      const events = buffer.split(/\r?\n\r?\n/);
      buffer = events.pop() ?? '';
      for (const ev of events) {
        const data = ev
          .split(/\r?\n/)
          .filter(l => l.startsWith('data:'))
          .map(l => l.slice(5).trim())
          .join('');
        if (!data) continue;
        try {
          text += textOf(JSON.parse(data));
          onPartial(text);
        } catch {
          // trozo incompleto: se ignora
        }
      }
    };

    xhr.open('POST', url);
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.setRequestHeader('x-goog-api-key', key);
    xhr.onprogress = () => {
      if (xhr.status === 200) consume();
    };
    xhr.onload = () => {
      clearTimeout(timer);
      if (xhr.status !== 200) {
        reject(errorFor(xhr.status, xhr.responseText));
        return;
      }
      consume();
      if (buffer.trim()) {
        buffer += '\n\n';
        consume();
      }
      resolve(text);
    };
    xhr.onerror = () => {
      clearTimeout(timer);
      reject(new GeminiError('Sin conexión con Gemini', 'network'));
    };
    xhr.send(body);
  });
}

function withTimeout<T>(p: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(
      () =>
        reject(
          new GeminiError('Gemini tardó demasiado en responder', 'network'),
        ),
      TIMEOUT_MS,
    );
    p.then(
      v => {
        clearTimeout(t);
        resolve(v);
      },
      e => {
        clearTimeout(t);
        reject(
          e instanceof GeminiError
            ? e
            : new GeminiError('Sin conexión con Gemini', 'network'),
        );
      },
    );
  });
}
