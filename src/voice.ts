/**
 * Oído y voz de la cibermascota.
 *  - Oído: Whisper (whisper.rn) transcribe el micrófono en local, sin internet.
 *  - Voz: el motor de texto a voz del sistema Android, con un tono agudo y mono.
 */
import * as RNFS from '@dr.pogodin/react-native-fs';
import LiveAudioStream from '@fugood/react-native-audio-pcm-stream';
import Speech, { TTSEngine } from '@pocketpalai/react-native-speech';
import { PermissionsAndroid, Platform } from 'react-native';
import { initWhisper, WhisperContext } from 'whisper.rn/index';
import { PracticeLang, foreignPart } from './langs';

/* ---- 🌍 Idioma que se practica (null = español) ---- */
let talkLang: PracticeLang | null = null;
/**
 * Las respuestas del chat se leen en este idioma (la traducción 🇪🇸 de
 * debajo no se lee) y el oído entiende cualquier idioma.
 */
export function setTalkLang(l: PracticeLang | null) {
  talkLang = l;
}

/* ---------------- Modelo Whisper ---------------- */

export type Ear = {
  id: string;
  name: string;
  size: string;
  note: string;
  url: string;
  file: string;
};

/** Modelos de "oído". Si está el small, se usa ese (entiende mucho mejor). */
export const EARS: Ear[] = [
  {
    id: 'small',
    name: 'Whisper small',
    size: '~190 MB',
    note: '⭐ Entiende mucho mejor el español',
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin',
    file: 'ggml-small-q5_1.bin',
  },
  {
    id: 'base',
    name: 'Whisper base',
    size: '~60 MB',
    note: 'Más ligero, para móviles modestos',
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base-q5_1.bin',
    file: 'ggml-base-q5_1.bin',
  },
];

const MODELS_DIR = `${RNFS.DocumentDirectoryPath}/models`;
const earPath = (e: Ear) => `${MODELS_DIR}/${e.file}`;

export const isEarDownloaded = (e: Ear) => RNFS.exists(earPath(e));

/** ¿Hay algún oído descargado? */
export async function isWhisperDownloaded() {
  for (const e of EARS) if (await isEarDownloaded(e)) return true;
  return false;
}

export async function downloadEar(e: Ear, onProgress: (f: number) => void) {
  if (!(await RNFS.exists(MODELS_DIR))) {
    await RNFS.mkdir(MODELS_DIR);
  }
  const dest = earPath(e);
  const tmp = `${dest}.part`;
  const { promise } = RNFS.downloadFile({
    fromUrl: e.url,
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
  await RNFS.moveFile(tmp, dest);
}

export async function deleteEar(e: Ear) {
  if (loadedEar === e.id && whisper) {
    await whisper.release().catch(() => {});
    whisper = null;
    loadedEar = null;
  }
  if (await isEarDownloaded(e)) await RNFS.unlink(earPath(e));
}

let whisper: WhisperContext | null = null;
let loadedEar: string | null = null;

let earLight = false;
let earIdleMs = 0;
let earIdle: ReturnType<typeof setTimeout> | undefined;
let earLoading: Promise<boolean> | null = null;

/**
 * Modo ligero: prefiere el oído pequeño (base, ~100 MB de RAM en vez de
 * ~350) y lo suelta si no se usa en 2 minutos.
 */
export function setEarLight(light: boolean, idleMs = light ? 120_000 : 0) {
  earLight = light;
  earIdleMs = idleMs;
}

/** ¿Hay algún oído descargado? (no lo carga) */
export async function hasEar(): Promise<boolean> {
  for (const e of EARS) if (await isEarDownloaded(e)) return true;
  return false;
}

/** Carga el mejor oído descargado (el small si está; en modo ligero, el base). */
export function loadWhisper(): Promise<boolean> {
  if (earLoading) return earLoading;
  earLoading = (async () => {
    const order = earLight ? [...EARS].reverse() : EARS;
    for (const e of order) {
      if (!(await isEarDownloaded(e))) continue;
      if (whisper && loadedEar === e.id) return true;
      if (whisper) await whisper.release().catch(() => {});
      whisper = null;
      whisper = await initWhisper({ filePath: earPath(e) });
      loadedEar = e.id;
      return true;
    }
    return whisper !== null;
  })().finally(() => {
    earLoading = null;
  });
  return earLoading;
}

/** Suelta el oído de la RAM (se vuelve a cargar al usar el micro). */
export async function releaseWhisper(): Promise<boolean> {
  clearTimeout(earIdle);
  if (!whisper || transcribing || hf) return false;
  const w = whisper;
  whisper = null;
  loadedEar = null;
  await whisperQueue.catch(() => {});
  await w.release().catch(() => {});
  return true;
}

export const whisperLoaded = () => whisper !== null;

/** En móviles justos, soltar el oído tras un rato sin usarlo. */
function scheduleEarIdle() {
  clearTimeout(earIdle);
  if (!earIdleMs) return;
  earIdle = setTimeout(() => {
    releaseWhisper().catch(() => {});
  }, earIdleMs);
}

/* ---------------- Micrófono ---------------- */

const SAMPLE_RATE = 16000; // Whisper necesita PCM 16 kHz, mono, 16 bits

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_LOOKUP = new Uint8Array(128);
for (let i = 0; i < B64.length; i++) B64_LOOKUP[B64.charCodeAt(i)] = i;

/* eslint-disable no-bitwise */
function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = B64_LOOKUP[clean.charCodeAt(i)];
    const b = B64_LOOKUP[clean.charCodeAt(i + 1)];
    const c = B64_LOOKUP[clean.charCodeAt(i + 2)];
    const d = B64_LOOKUP[clean.charCodeAt(i + 3)];
    out[o++] = (a << 2) | (b >> 4);
    if (i + 2 < clean.length) out[o++] = ((b & 15) << 4) | (c >> 2);
    if (i + 3 < clean.length) out[o++] = ((c & 3) << 6) | d;
  }
  return out.subarray(0, o);
}
/* eslint-enable no-bitwise */

export async function requestMicPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const res = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
    {
      title: 'Micrófono',
      message: 'Tu cibermascota quiere oírte 🎤',
      buttonPositive: 'Vale',
    },
  );
  return res === PermissionsAndroid.RESULTS.GRANTED;
}

/*
 * Un único flujo de audio compartido por:
 *  - "mantén pulsado para hablar" (push-to-talk)
 *  - el modo manos libres ("¡Hola Pixi!"), que detecta cuándo hablas
 *
 * OJO: la librería nativa libera el grabador de Android cada vez que se
 * para, así que hay que llamar a init() antes de CADA arranque. Y su hilo
 * tarda ~130 ms en soltar el grabador viejo: si creáramos el nuevo antes,
 * ese hilo lo liberaría por error.
 */
let streamOn = false;
let listenerReady = false;
let stoppedAt = 0;
let pttChunks: Uint8Array[] = [];
let ptt = false;
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

/** Medidor de volumen (juego de soplar las velas) */
let levelCb: ((level: number) => void) | null = null;

function onChunk(data: string) {
  const bytes = base64ToBytes(data);
  if (levelCb) {
    levelCb(rms(bytes));
    return;
  }
  if (ptt) {
    pttChunks.push(bytes);
  } else if (hf) {
    vadChunk(bytes);
  }
}

let starting: Promise<void> | null = null;

/** Arranca el micro una sola vez aunque lo pidan dos a la vez. */
function ensureStream(): Promise<void> {
  if (streamOn) return Promise.resolve();
  if (!starting) {
    starting = startStream().finally(() => {
      starting = null;
      // si mientras arrancaba ya nadie lo quiere (soltó el botón), se apaga
      maybeStopStream();
    });
  }
  return starting;
}

async function startStream() {
  const since = Date.now() - stoppedAt;
  if (since < 300) await wait(300 - since);
  await LiveAudioStream.init({
    sampleRate: SAMPLE_RATE,
    channels: 1,
    bitsPerSample: 16,
    audioSource: 6, // VOICE_RECOGNITION
    bufferSize: 4096,
    wavFile: '',
  });
  if (!listenerReady) {
    LiveAudioStream.on('data', onChunk);
    listenerReady = true;
  }
  LiveAudioStream.start();
  streamOn = true;
}

function maybeStopStream() {
  if (!streamOn || ptt || hf || levelCb) return;
  LiveAudioStream.stop();
  streamOn = false;
  stoppedAt = Date.now();
}

const concat = (parts: Uint8Array[]) => {
  const total = parts.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of parts) {
    out.set(c, off);
    off += c.length;
  }
  return out;
};

/* ---- Calidad del audio ---- */

/** Volumen más alto entre trozos de ~128 ms (para saber si hubo voz). */
export function peakRms(pcm: Uint8Array) {
  const step = 4096;
  let max = 0;
  for (let i = 0; i < pcm.length; i += step) {
    max = Math.max(max, rms(pcm.subarray(i, i + step)));
  }
  return max;
}

/** Sube el volumen si hablaste bajito (máx. ×8), sin saturar. */
export function normalize(pcm: Uint8Array): Uint8Array {
  const n = Math.floor(pcm.length / 2);
  let peak = 1;
  for (let i = 0; i < n; i++) {
    // eslint-disable-next-line no-bitwise
    let v = pcm[2 * i] | (pcm[2 * i + 1] << 8);
    if (v >= 32768) v -= 65536;
    peak = Math.max(peak, Math.abs(v));
  }
  const gain = Math.min(8, (0.8 * 32767) / peak);
  if (gain <= 1.05) return pcm;
  const out = new Uint8Array(n * 2);
  for (let i = 0; i < n; i++) {
    // eslint-disable-next-line no-bitwise
    let v = pcm[2 * i] | (pcm[2 * i + 1] << 8);
    if (v >= 32768) v -= 65536;
    const w = Math.max(-32768, Math.min(32767, Math.round(v * gain)));
    const u = w < 0 ? w + 65536 : w;
    // eslint-disable-next-line no-bitwise
    out[2 * i] = u & 0xff;
    // eslint-disable-next-line no-bitwise
    out[2 * i + 1] = u >> 8;
  }
  return out;
}

/** Frases que Whisper "se inventa" cuando solo hay silencio o ruido. */
const HALLUCINATIONS = [
  /subt[ií]tulos/i,
  /amara\.org/i,
  /gracias por ver/i,
  /suscr[ií]bete/i,
  /^\W*(gracias|m[uú]sica|aplausos)\W*$/i,
];
export function cleanTranscript(t: string) {
  const out = t
    .replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*/g, '') // [Música], (risas)...
    .replace(/\s+/g, ' ')
    .trim();
  return HALLUCINATIONS.some(r => r.test(out)) ? '' : out;
}

let whisperHint = '';
let lastWhisperMs: number | null = null;
/** Lo que tardó la última transcripción del micro. */
export const getWhisperMs = () => lastWhisperMs;
/** Qué oído está cargado (small / base). */
export const getEarId = () => loadedEar;
/** El nombre de la mascota ayuda a Whisper a escribirlo bien. */
export function setWhisperHint(petName: string) {
  whisperHint = `Conversación en español con ${petName}, una cibermascota.`;
}

let transcribing = false;
let whisperQueue: Promise<unknown> = Promise.resolve();

async function transcribe(pcm: Uint8Array): Promise<string> {
  // menos de ~0,4 s de audio: seguramente fue un toque sin querer
  if (pcm.length < SAMPLE_RATE * 2 * 0.4) return '';
  // casi silencio: no hay nada que transcribir (y así Whisper no se inventa frases)
  if (peakRms(pcm) < 350) return '';
  // el oído se carga al usarlo (y se suelta si no se usa en un rato)
  if (!whisper) await loadWhisper().catch(() => false);
  if (!whisper) return '';
  scheduleEarIdle();
  const w = whisper;
  // una transcripción cada vez (botón y manos libres podrían coincidir)
  const run = whisperQueue.then(async () => {
    const t0 = Date.now();
    transcribing = true;
    try {
      const { promise } = w.transcribeData(
        normalize(pcm).buffer as ArrayBuffer,
        {
          // practicando idiomas puede hablarle en los dos
          language: talkLang ? 'auto' : 'es',
          maxLen: 0,
          // sin reintentos: si duda, Whisper repetía todo hasta 5 veces más
          // (con ruido de fondo, 20-30 s en vez de 2-4)
          temperature: 0,
          temperatureInc: 0,
          ...(whisperHint ? { prompt: whisperHint } : {}),
        },
      );
      const { result } = await promise;
      lastWhisperMs = Date.now() - t0;
      return cleanTranscript(result);
    } finally {
      transcribing = false;
    }
  });
  whisperQueue = run.catch(() => {});
  return run;
}

/** Empieza a grabar (mantener pulsado). */
export async function startListening() {
  pttChunks = [];
  ptt = true;
  // mientras hablas, se va cargando el oído (si estaba suelto)
  if (!whisper) loadWhisper().catch(() => {});
  await ensureStream();
}

/** Para de grabar y devuelve lo que ha entendido ('' si nada). */
export async function stopListening(): Promise<string> {
  // si aún estaba arrancando, espera a que arranque
  if (starting) await starting.catch(() => {});
  // deja entrar el último trocito de audio antes de cortar
  await wait(250);
  ptt = false;
  const pcm = concat(pttChunks);
  pttChunks = [];
  maybeStopStream();
  return transcribe(pcm);
}

/* ---------------- Manos libres ("¡Hola Pixi!") ---------------- */

type HandsFree = { onText: (text: string) => void; paused: boolean };
let hf: HandsFree | null = null;

// Detector de voz por volumen (cada trozo = 2048 muestras ≈ 128 ms)
let noise = 300;
let inSpeech = false;
let loud = 0;
let quiet = 0;
let seg: Uint8Array[] = [];
let preroll: Uint8Array[] = [];
const MAX_SEG_CHUNKS = 90; // ~11 s

/** Volumen (RMS) de un trozo PCM de 16 bits. */
export function rms(bytes: Uint8Array) {
  const n = Math.floor(bytes.length / 2);
  if (!n) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    // eslint-disable-next-line no-bitwise
    let v = bytes[2 * i] | (bytes[2 * i + 1] << 8);
    if (v >= 32768) v -= 65536;
    sum += v * v;
  }
  return Math.sqrt(sum / n);
}

function resetVad() {
  inSpeech = false;
  loud = 0;
  quiet = 0;
  seg = [];
  preroll = [];
}

function vadChunk(bytes: Uint8Array) {
  if (!hf || hf.paused) {
    resetVad();
    return;
  }
  const level = rms(bytes);
  const threshold = Math.max(600, noise * 3);
  if (!inSpeech) {
    preroll.push(bytes);
    if (preroll.length > 3) preroll.shift();
    if (level > threshold) {
      loud += 1;
      if (loud >= 2) {
        inSpeech = true;
        seg = [...preroll];
        quiet = 0;
      }
    } else {
      loud = 0;
      noise = noise * 0.95 + level * 0.05; // se adapta al ruido de fondo
    }
    return;
  }
  seg.push(bytes);
  quiet = level < threshold * 0.7 ? quiet + 1 : 0;
  if (quiet >= 6 || seg.length >= MAX_SEG_CHUNKS) {
    const pcm = concat(seg);
    const cb = hf.onText;
    resetVad();
    if (transcribing) return; // ya está procesando otra frase
    transcribe(pcm)
      .then(t => t && hf && !hf.paused && cb(t))
      .catch(() => {});
  }
}

/** Activa el modo manos libres: `onText` recibe cada frase que oiga. */
export async function startHandsFree(onText: (text: string) => void) {
  hf = { onText, paused: false };
  clearTimeout(earIdle);
  if (!whisper) loadWhisper().catch(() => {});
  resetVad();
  await ensureStream();
}

export function stopHandsFree() {
  hf = null;
  scheduleEarIdle();
  resetVad();
  maybeStopStream();
}

/** Pausa mientras ella habla o piensa (para no oírse a sí misma). */
export function pauseHandsFree(paused: boolean) {
  if (hf) hf.paused = paused;
}

function editDistance(a: string, b: string) {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (__, j) =>
      i === 0 ? j : j === 0 ? i : 0,
    ),
  );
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

/** ¿Han dicho su nombre? Devuelve lo que viene después ('' si solo la llamaron), o null. */
export function findWakeWord(text: string, name: string): string | null {
  const norm = (t: string) =>
    t
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zñ0-9 ]/g, ' ')
      .split(/\s+/)
      .filter(Boolean);
  const words = norm(text);
  const target = norm(name).join('');
  if (!target) return null;
  const close = (w: string) => {
    if (w === target) return true;
    // tolera una letra distinta (Pixi → Pixie, Pichi, Pixy)
    return target.length >= 4 && editDistance(w, target) <= 1;
  };
  const idx = words.findIndex(close);
  if (idx === -1) return null;
  return words.slice(idx + 1).join(' ');
}

/* ---------------- Voz ---------------- */

/*
 * Dos motores:
 *  - "os": la voz de Android (con tono y velocidad: la más "cute")
 *  - "neural": Supertonic 2, voz neuronal natural en español (~265 MB),
 *    el mismo motor que usa PocketPal AI
 */
export type VoiceEngine = 'os' | 'neural';
export type VoiceSettings = {
  engine: VoiceEngine;
  voiceId: string | null;
  neuralVoice: string;
  pitch: number;
  rate: number;
};

let voiceOn = true;
let cfg: VoiceSettings = {
  engine: 'os',
  voiceId: null,
  neuralVoice: 'F1',
  pitch: 1.8,
  rate: 1.1,
};
let ready: VoiceEngine | null = null;
let switching: Promise<void> = Promise.resolve();

export const isVoiceOn = () => voiceOn;
export function setVoiceOn(on: boolean) {
  voiceOn = on;
  if (!on) Speech.stop().catch(() => {});
}

/** Estilos de voz rápidos (tono agudo = más mono). */
export const VOICE_PRESETS = [
  { id: 'baby', label: '🍼 Bebé', pitch: 2.0, rate: 1.15 },
  { id: 'cute', label: '🐣 Cute', pitch: 1.8, rate: 1.1 },
  { id: 'sweet', label: '🌸 Dulce', pitch: 1.45, rate: 1.0 },
  { id: 'robot', label: '🤖 Robotito', pitch: 1.2, rate: 0.9 },
];

/* ----- Supertonic (voz neuronal) ----- */

const ST_BASE = 'https://huggingface.co/Supertone/supertonic-2/resolve/main/';
const ST_DIR = `${RNFS.DocumentDirectoryPath}/supertonic`;
const ST_ONNX = [
  'onnx/duration_predictor.onnx',
  'onnx/text_encoder.onnx',
  'onnx/vector_estimator.onnx',
  'onnx/vocoder.onnx',
  'onnx/unicode_indexer.json',
];
export const NEURAL_VOICES = [
  { id: 'F1', label: '👧 Chica 1' },
  { id: 'F2', label: '👧 Chica 2' },
  { id: 'F3', label: '👧 Chica 3' },
  { id: 'F4', label: '👧 Chica 4' },
  { id: 'F5', label: '👧 Chica 5' },
  { id: 'M1', label: '👦 Chico 1' },
  { id: 'M2', label: '👦 Chico 2' },
  { id: 'M3', label: '👦 Chico 3' },
  { id: 'M4', label: '👦 Chico 4' },
  { id: 'M5', label: '👦 Chico 5' },
];
const ST_FILES = [
  ...ST_ONNX,
  ...NEURAL_VOICES.map(v => `voice_styles/${v.id}.json`),
];
export const NEURAL_SIZE = '~265 MB';
const MANIFEST = `${ST_DIR}/voice_styles/voices-manifest.json`;

export const isNeuralDownloaded = () => RNFS.exists(MANIFEST);

export async function downloadNeural(onProgress: (f: number) => void) {
  // tamaños aproximados (MB) para que la barra avance de forma realista
  const weight: Record<string, number> = {
    'onnx/duration_predictor.onnx': 1.5,
    'onnx/text_encoder.onnx': 27.4,
    'onnx/vector_estimator.onnx': 132.5,
    'onnx/vocoder.onnx': 101.4,
  };
  const w = (f: string) => weight[f] ?? 0.4;
  const total = ST_FILES.reduce((n, f) => n + w(f), 0);
  let done = 0;
  for (const dir of ['', '/onnx', '/voice_styles']) {
    if (!(await RNFS.exists(ST_DIR + dir))) await RNFS.mkdir(ST_DIR + dir);
  }
  for (const f of ST_FILES) {
    const dest = `${ST_DIR}/${f}`;
    if (!(await RNFS.exists(dest))) {
      const tmp = `${dest}.part`;
      const { promise } = RNFS.downloadFile({
        fromUrl: ST_BASE + f,
        toFile: tmp,
        progressInterval: 300,
        progress: ({ bytesWritten, contentLength }) => {
          if (contentLength > 0) {
            onProgress((done + (w(f) * bytesWritten) / contentLength) / total);
          }
        },
      });
      const res = await promise;
      if (res.statusCode < 200 || res.statusCode >= 300) {
        await RNFS.unlink(tmp).catch(() => {});
        throw new Error(`La descarga de la voz falló (HTTP ${res.statusCode})`);
      }
      await RNFS.moveFile(tmp, dest);
    }
    done += w(f);
    onProgress(done / total);
  }
  await RNFS.writeFile(
    MANIFEST,
    JSON.stringify({
      baseUrl: `file://${ST_DIR}/voice_styles/`,
      voices: NEURAL_VOICES.map(v => v.id),
    }),
    'utf8',
  );
}

export async function deleteNeural() {
  if (ready === 'neural') await switchEngine('os');
  if (await RNFS.exists(ST_DIR)) await RNFS.unlink(ST_DIR);
}

async function switchEngine(e: VoiceEngine) {
  if (ready === e) return;
  if (e === 'neural') {
    const f = (x: string) => `file://${ST_DIR}/${x}`;
    await Speech.initialize({
      engine: TTSEngine.SUPERTONIC,
      durationPredictorPath: f('onnx/duration_predictor.onnx'),
      textEncoderPath: f('onnx/text_encoder.onnx'),
      vectorEstimatorPath: f('onnx/vector_estimator.onnx'),
      vocoderPath: f('onnx/vocoder.onnx'),
      unicodeIndexerPath: f('onnx/unicode_indexer.json'),
      voicesPath: `file://${MANIFEST}`,
    });
  } else {
    await Speech.initialize({ engine: TTSEngine.OS_NATIVE });
  }
  ready = e;
}

/**
 * Aplica los ajustes de voz (y cambia de motor si hace falta).
 * `lazy`: la voz neuronal no se carga todavía (arranque más rápido en móviles
 * justos); se carga sola la primera vez que la mascota hable.
 */
export function applyVoice(
  v: VoiceSettings,
  opts: { lazy?: boolean } = {},
): Promise<void> {
  cfg = { ...v };
  switching = switching.then(async () => {
    let engine = cfg.engine;
    if (engine === 'neural' && !(await isNeuralDownloaded())) engine = 'os';
    if (engine === 'neural' && opts.lazy && ready !== 'neural') {
      voiceReleased = true;
      engine = 'os';
    }
    try {
      await switchEngine(engine);
    } catch {
      // si la voz neuronal no arranca (poca memoria…), usamos la del sistema
      cfg = { ...cfg, engine: 'os' };
      await switchEngine('os').catch(() => {});
    }
  });
  return switching;
}

/* ---- Soltar la voz neuronal (~265 MB) cuando no se usa ---- */

let voiceReleased = false;
let voiceIdle: ReturnType<typeof setTimeout> | undefined;
let voiceIdleMs = 0;

/** En móviles justos, la voz neuronal se suelta tras un rato callada (0 = nunca). */
export function setVoiceLight(light: boolean, idleMs = light ? 180_000 : 0) {
  voiceIdleMs = light ? idleMs : 0;
}

export async function releaseNeuralVoice(): Promise<boolean> {
  clearTimeout(voiceIdle);
  if (ready !== 'neural') return false;
  switching = switching.then(async () => {
    await Speech.release().catch(() => {});
    ready = null;
    await switchEngine('os').catch(() => {});
    voiceReleased = true;
  });
  await switching;
  return true;
}

export const neuralLoaded = () => ready === 'neural';

/** Cargar ya la voz neuronal si estaba pendiente (sin esperar a que hable). */
export function preloadVoice(): Promise<void> {
  return ensureVoice().catch(() => {});
}

/** Si se soltó la voz neuronal, la vuelve a cargar antes de hablar. */
function ensureVoice(): Promise<void> {
  if (voiceReleased && cfg.engine === 'neural') {
    voiceReleased = false;
    return applyVoice(cfg);
  }
  return switching;
}

function scheduleVoiceIdle() {
  clearTimeout(voiceIdle);
  if (!voiceIdleMs || ready !== 'neural') return;
  voiceIdle = setTimeout(() => {
    releaseNeuralVoice().catch(() => {});
  }, voiceIdleMs);
}

/** Motor que está sonando de verdad ahora mismo. */
export const activeEngine = () => ready ?? 'os';

export type SpanishVoice = { id: string; label: string };

/** Voces en español instaladas en el móvil. */
export async function getSpanishVoices(): Promise<SpanishVoice[]> {
  try {
    const all = await Speech.getAvailableVoices();
    return all
      .filter(v => v.language?.toLowerCase().startsWith('es'))
      .sort((a, b) => a.language.localeCompare(b.language))
      .map(v => ({
        id: v.identifier,
        label: `${v.name}${v.quality === 'Enhanced' ? ' ✨' : ''}`,
      }));
  } catch {
    return [];
  }
}

/** Abre el instalador de voces del sistema (para bajar voces en español). */
export const installVoices = () =>
  Speech.openVoiceDataInstaller().catch(() => {});

const speakingListeners = new Set<(speaking: boolean) => void>();
const notify = (v: boolean) => speakingListeners.forEach(cb => cb(v));

export function onSpeakingChange(cb: (speaking: boolean) => void) {
  speakingListeners.add(cb);
  const subs = [
    Speech.onStart(() => cb(true)),
    Speech.onFinish(() => cb(false)),
    Speech.onStopped(() => cb(false)),
    Speech.onError(() => cb(false)),
  ];
  return () => {
    speakingListeners.delete(cb);
    subs.forEach(s => s.remove());
  };
}

let utterance = 0;

export async function say(text: string, force = false) {
  if (!voiceOn && !force) return;
  // fuera emojis y símbolos que el TTS leería en voz alta
  const clean = text
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}♥~*_]/gu, '')
    .replace(/🪙\s*\d+/gu, '')
    .trim();
  if (!clean) return;
  const my = ++utterance;
  await Speech.stop().catch(() => {});
  await ensureVoice();
  scheduleVoiceIdle();
  if (ready === 'neural') {
    // los motores neuronales no siempre avisan de inicio/fin: lo hacemos aquí
    notify(true);
    try {
      await Speech.speak(clean, cfg.neuralVoice, {
        language: 'es',
        speed: cfg.rate,
        inferenceSteps: 5,
      });
    } catch {
      // ignorado
    } finally {
      if (my === utterance) notify(false);
    }
  } else {
    Speech.speak(clean, cfg.voiceId ?? undefined, {
      language: 'es-ES',
      pitch: cfg.pitch,
      speed: cfg.rate,
    }).catch(() => {});
  }
}

/** Quita emojis y símbolos que el TTS leería en voz alta. */
const forTts = (text: string) =>
  text
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}♥~*_]/gu, '')
    .replace(/🪙\s*\d+/gu, '')
    .trim();

/**
 * Hablar MIENTRAS escribe: se le pasa el texto según va llegando y dice cada
 * frase en cuanto está completa (así se oye la respuesta mucho antes).
 */
export function streamSpeaker() {
  const my = ++utterance;
  const lang = talkLang;
  // la voz neuronal no sabe todos los idiomas: entonces, la del sistema
  const neuralOk = !lang || lang.neural;
  Speech.stop().catch(() => {});
  let spoken = 0;
  let finished = false;
  // si la voz neuronal estaba suelta, se recarga antes de la primera frase
  const reload = voiceOn && voiceReleased && cfg.engine === 'neural';
  let chain: Promise<void> = reload
    ? ensureVoice().catch(() => {})
    : Promise.resolve();
  scheduleVoiceIdle();
  const osSpeak = (clean: string) =>
    // la voz del sistema pone en cola las frases ella sola
    Speech.speak(clean, lang ? undefined : cfg.voiceId ?? undefined, {
      language: lang?.locale ?? 'es-ES',
      pitch: cfg.pitch,
      // practicando idiomas, un poco más despacio para entenderlo
      speed: lang ? Math.min(cfg.rate, 0.95) : cfg.rate,
    }).catch(() => {});
  const speakPart = (part: string) => {
    const clean = forTts(part);
    if (!clean || my !== utterance || !voiceOn) return;
    if (!reload && (ready !== 'neural' || !neuralOk)) {
      osSpeak(clean); // sin esperas: suena ya
      return;
    }
    chain = chain.then(async () => {
      if (my !== utterance) return;
      if (ready !== 'neural' || !neuralOk) {
        osSpeak(clean);
        return;
      }
      notify(true);
      try {
        await Speech.speak(clean, cfg.neuralVoice, {
          language: lang?.id ?? 'es',
          speed: lang ? Math.min(cfg.rate, 0.95) : cfg.rate,
          inferenceSteps: 5,
        });
      } catch {
        // ignorado
      }
    });
  };
  return {
    /** texto escrito hasta ahora */
    push(soFar: string) {
      if (finished) return;
      // practicando: solo se lee lo que va antes de la traducción 🇪🇸
      const f = lang ? foreignPart(soFar) : { text: soFar, done: false };
      const text = f.text;
      const re = /[.!?…。？！]+(?=\s|$)|\n/g;
      let end = -1;
      let m: RegExpExecArray | null;
      while ((m = re.exec(text))) end = m.index + m[0].length;
      if (f.done) end = text.length;
      if (end > spoken) {
        speakPart(text.slice(spoken, end));
        spoken = end;
      }
      if (f.done) finished = true;
    },
    /** respuesta final: dice lo que falte (o todo, si cambió) */
    end(final: string) {
      const text = lang ? foreignPart(final).text : final;
      if (!finished) {
        if (spoken === 0) speakPart(text);
        else if (text.length > spoken) speakPart(text.slice(spoken));
      }
      chain = chain.then(() => {
        if (my === utterance && ready === 'neural') notify(false);
      });
    },
  };
}

export async function shutUp() {
  utterance++;
  await Speech.stop().catch(() => {});
  notify(false);
}

/* ---- Soplar 🌬️ ---- */

/**
 * Escucha solo el volumen del micro (~8 veces por segundo). Mientras está
 * activo, el modo manos libres no oye nada.
 */
export async function startLevelMeter(cb: (level: number) => void) {
  levelCb = cb;
  try {
    await ensureStream();
  } catch (e) {
    levelCb = null;
    throw e;
  }
}

export function stopLevelMeter() {
  levelCb = null;
  maybeStopStream();
}

export type BlowState = { noise: number; streak: number; puffs: number };
export const NEW_BLOW: BlowState = { noise: 300, streak: 0, puffs: 0 };

/**
 * Detector de soplido: soplar al micro da un ruido muy fuerte y seguido.
 * Cada 3 trozos fuertes seguidos (~0,4 s) cuenta un "soplo".
 */
export function blowStep(
  s: BlowState,
  level: number,
): { state: BlowState; blowing: boolean; puff: boolean } {
  const threshold = Math.max(2500, s.noise * 6);
  const blowing = level > threshold;
  let { noise, streak, puffs } = s;
  if (!blowing) {
    noise = noise * 0.9 + Math.min(level, 2000) * 0.1;
    streak = 0;
    return { state: { noise, streak, puffs }, blowing, puff: false };
  }
  streak += 1;
  const puff = streak % 3 === 0;
  if (puff) puffs += 1;
  return { state: { noise, streak, puffs }, blowing, puff };
}
