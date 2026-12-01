import { chatModels, generate, GeminiError, rankModel } from '../src/gemini';

/* ---- XMLHttpRequest falso que entrega el SSE en dos trozos ---- */
type Reply = { status: number; chunks: string[] };
let replies: Reply[] = [];
let sentBodies: any[] = [];
let sentHeaders: Record<string, string>[] = [];

class FakeXHR {
  status = 0;
  responseText = '';
  headers: Record<string, string> = {};
  onprogress: null | (() => void) = null;
  onload: null | (() => void) = null;
  onerror: null | (() => void) = null;
  open() {}
  setRequestHeader(k: string, v: string) {
    this.headers[k] = v;
  }
  abort() {}
  send(body: string) {
    sentBodies.push(JSON.parse(body));
    sentHeaders.push(this.headers);
    const r = replies.shift()!;
    setTimeout(() => {
      this.status = r.status;
      for (const c of r.chunks) {
        this.responseText += c;
        this.onprogress?.();
      }
      this.onload?.();
    }, 0);
  }
}
(globalThis as any).XMLHttpRequest = FakeXHR;

const sse = (text: string) =>
  `data: ${JSON.stringify({
    candidates: [{ content: { parts: [{ text }] } }],
  })}\r\n\r\n`;

beforeEach(() => {
  replies = [];
  sentBodies = [];
  sentHeaders = [];
});

test('elige el Flash estable más nuevo y descarta modelos que no son de chat', () => {
  const models = [
    'gemini-2.0-flash',
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
    'gemini-3.0-flash-preview',
    'gemini-2.5-flash-image',
    'gemini-2.5-flash-preview-tts',
    'gemini-2.5-pro',
    'text-embedding-004',
  ].map(id => ({
    name: `models/${id}`,
    supportedGenerationMethods: ['generateContent'],
  }));
  const list = chatModels(models);
  expect(list[0]).toBe('gemini-2.5-flash');
  expect(list).toContain('gemini-2.5-flash');
  expect(list).not.toContain('gemini-2.5-flash-image');
  expect(list).not.toContain('gemini-2.5-pro');
  expect(list.indexOf('gemini-2.5-flash')).toBeLessThan(
    list.indexOf('gemini-2.5-flash-lite'),
  );
  expect(rankModel('gemini-2.5-flash')).toBeGreaterThan(
    rankModel('gemini-2.0-flash'),
  );
});

test('streaming: va entregando el texto y manda la clave en cabecera', async () => {
  replies.push({ status: 200, chunks: [sse('[feliz] ¡Ho'), sse('la!')] });
  const partials: string[] = [];
  const out = await generate({
    key: 'K',
    model: 'gemini-2.5-flash',
    system: 'Eres un gatito',
    messages: [{ role: 'user', text: 'hola' }],
    onPartial: t => partials.push(t),
  });
  expect(out).toBe('[feliz] ¡Hola!');
  expect(partials).toEqual(['[feliz] ¡Ho', '[feliz] ¡Hola!']);
  expect(sentHeaders[0]['x-goog-api-key']).toBe('K');
  const b = sentBodies[0];
  expect(b.systemInstruction.parts[0].text).toBe('Eres un gatito');
  expect(b.contents[0]).toEqual({ role: 'user', parts: [{ text: 'hola' }] });
  expect(b.generationConfig.thinkingConfig).toEqual({ thinkingBudget: 0 });
});

test('si el modelo no acepta la configuración de thinking, reintenta sin ella', async () => {
  replies.push({
    status: 400,
    chunks: [
      JSON.stringify({ error: { message: 'Unknown name "thinkingLevel"' } }),
    ],
  });
  replies.push({ status: 200, chunks: [sse('¡Bip!')] });
  const out = await generate({
    key: 'K',
    model: 'gemini-3.0-flash',
    messages: [{ role: 'user', text: 'hola' }],
    onPartial: () => {},
  });
  expect(out).toBe('¡Bip!');
  expect(sentBodies[0].generationConfig.thinkingConfig).toEqual({
    thinkingLevel: 'low',
  });
  expect(sentBodies[1].generationConfig.thinkingConfig).toBeUndefined();
});

test('errores claros: cupo agotado y clave inválida', async () => {
  replies.push({ status: 429, chunks: ['{"error":{"message":"quota"}}'] });
  await expect(
    generate({
      key: 'K',
      model: 'gemini-2.5-flash',
      messages: [{ role: 'user', text: 'x' }],
      onPartial: () => {},
    }),
  ).rejects.toMatchObject({ kind: 'quota' });
  replies.push({
    status: 400,
    chunks: ['{"error":{"message":"API key not valid"}}'],
  });
  const e = await generate({
    key: 'K',
    model: 'gemini-2.5-flash',
    messages: [{ role: 'user', text: 'x' }],
    onPartial: () => {},
  }).catch(x => x);
  expect(e).toBeInstanceOf(GeminiError);
  expect(e.kind).toBe('key');
});

test('si el modelo está saturado (503), reintenta y pasa al siguiente modelo', async () => {
  const busy = { status: 503, chunks: ['{"error":{"message":"high demand"}}'] };
  replies.push(busy, busy, { status: 200, chunks: [sse('¡Hola!')] });
  let used = '';
  const out = await generate({
    key: 'K',
    model: 'gemini-3.0-flash',
    fallbacks: ['gemini-2.5-flash'],
    messages: [{ role: 'user', text: 'x' }],
    onPartial: () => {},
    onModel: m => {
      used = m;
    },
  });
  expect(out).toBe('¡Hola!');
  expect(used).toBe('gemini-2.5-flash');
  expect(replies.length).toBe(0);
});

test('un modelo preview nunca gana a uno estable', () => {
  expect(rankModel('gemini-2.5-flash')).toBeGreaterThan(
    rankModel('gemini-3.0-flash-preview'),
  );
});

test('con búsqueda pide la herramienta de Google; si se agota su cupo, responde sin buscar', async () => {
  replies.push({
    status: 429,
    chunks: ['{"error":{"message":"grounding quota"}}'],
  });
  replies.push({ status: 200, chunks: [sse('El Madrid ganó 2-1')] });
  const out = await generate({
    key: 'K',
    model: 'gemini-2.5-flash',
    messages: [{ role: 'user', text: '¿cómo quedó el Real Madrid?' }],
    onPartial: () => {},
    search: true,
  });
  expect(out).toBe('El Madrid ganó 2-1');
  expect(sentBodies[0].tools).toEqual([{ google_search: {} }]);
  expect(sentBodies[1].tools).toBeUndefined();
});

test('sin búsqueda no manda herramientas', async () => {
  replies.push({ status: 200, chunks: [sse('hola')] });
  await generate({
    key: 'K',
    model: 'gemini-2.5-flash',
    messages: [{ role: 'user', text: 'x' }],
    onPartial: () => {},
  });
  expect(sentBodies[0].tools).toBeUndefined();
});
