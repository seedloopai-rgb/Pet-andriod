/**
 * Oído y voz de la cibermascota.
 *  - Oído: Whisper (whisper.rn) transcribe el micrófono en local, sin internet.
 *  - Voz: el motor de texto a voz del sistema Android, con un tono agudo y mono.
 */
import * as RNFS from '@dr.pogodin/react-native-fs';
import LiveAudioStream from '@fugood/react-native-audio-pcm-stream';
import Speech from '@mhpdev/react-native-speech';
import { PermissionsAndroid, Platform } from 'react-native';
import { initWhisper, WhisperContext } from 'whisper.rn/index';

/* ---------------- Modelo Whisper ---------------- */

export const WHISPER = {
  name: 'Whisper base',
  size: '~60 MB',
  url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base-q5_1.bin',
  file: 'ggml-base-q5_1.bin',
};

const MODELS_DIR = `${RNFS.DocumentDirectoryPath}/models`;
const whisperPath = `${MODELS_DIR}/${WHISPER.file}`;

export const isWhisperDownloaded = () => RNFS.exists(whisperPath);

export async function downloadWhisper(onProgress: (f: number) => void) {
  if (!(await RNFS.exists(MODELS_DIR))) {
    await RNFS.mkdir(MODELS_DIR);
  }
  const tmp = `${whisperPath}.part`;
  const { promise } = RNFS.downloadFile({
    fromUrl: WHISPER.url,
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
  await RNFS.moveFile(tmp, whisperPath);
}

export async function deleteWhisper() {
  if (await isWhisperDownloaded()) {
    await RNFS.unlink(whisperPath);
  }
}

let whisper: WhisperContext | null = null;

export async function loadWhisper(): Promise<boolean> {
  if (whisper) return true;
  if (!(await isWhisperDownloaded())) return false;
  whisper = await initWhisper({ filePath: whisperPath });
  return true;
}

/* ---------------- Micrófono ---------------- */

const SAMPLE_RATE = 16000; // Whisper necesita PCM 16 kHz, mono, 16 bits
let chunks: Uint8Array[] = [];
let recording = false;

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

let dataListenerReady = false;
let stoppedAt = 0;
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

/**
 * Empieza a grabar. OJO: la librería nativa libera el grabador de Android
 * (AudioRecord.release) cada vez que se para, así que hay que volver a
 * llamar a init() antes de CADA grabación; si no, solo funciona la primera.
 */
export async function startListening() {
  // el hilo nativo anterior tarda ~130 ms en soltar el grabador; si
  // creáramos el nuevo antes, ese hilo lo liberaría por error
  const since = Date.now() - stoppedAt;
  if (since < 500) await wait(500 - since);
  await LiveAudioStream.init({
    sampleRate: SAMPLE_RATE,
    channels: 1,
    bitsPerSample: 16,
    audioSource: 6, // VOICE_RECOGNITION
    bufferSize: 4096,
    wavFile: '',
  });
  if (!dataListenerReady) {
    LiveAudioStream.on('data', (data: string) => {
      if (recording) chunks.push(base64ToBytes(data));
    });
    dataListenerReady = true;
  }
  chunks = [];
  recording = true;
  LiveAudioStream.start();
}

/** Para de grabar y devuelve lo que ha entendido ('' si nada). */
export async function stopListening(): Promise<string> {
  // deja entrar el último trocito de audio antes de cortar
  await wait(250);
  recording = false;
  LiveAudioStream.stop();
  stoppedAt = Date.now();
  const total = chunks.reduce((n, c) => n + c.length, 0);
  // menos de ~0,4 s de audio: seguramente fue un toque sin querer
  if (!whisper || total < SAMPLE_RATE * 2 * 0.4) return '';
  const pcm = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    pcm.set(c, off);
    off += c.length;
  }
  chunks = [];
  const { promise } = whisper.transcribeData(pcm.buffer, {
    language: 'es',
    maxLen: 0,
  });
  const { result } = await promise;
  return result
    .replace(/\[[^\]]*\]|\([^)]*\)/g, '') // quita [Música], (risas)...
    .replace(/\s+/g, ' ')
    .trim();
}

/* ---------------- Voz ---------------- */

let voiceOn = true;
export const isVoiceOn = () => voiceOn;
export function setVoiceOn(on: boolean) {
  voiceOn = on;
  if (!on) Speech.stop().catch(() => {});
}

export type VoiceSettings = {
  voiceId: string | null;
  pitch: number;
  rate: number;
};

/** Estilos de voz rápidos (tono agudo = más mono). */
export const VOICE_PRESETS = [
  { id: 'baby', label: '🍼 Bebé', pitch: 2.0, rate: 1.15 },
  { id: 'cute', label: '🐣 Cute', pitch: 1.8, rate: 1.1 },
  { id: 'sweet', label: '🌸 Dulce', pitch: 1.45, rate: 1.0 },
  { id: 'robot', label: '🤖 Robotito', pitch: 1.2, rate: 0.9 },
];

export function applyVoice(v: VoiceSettings) {
  Speech.configure({
    language: 'es-ES',
    pitch: v.pitch,
    rate: v.rate,
    ...(v.voiceId ? { voice: v.voiceId } : {}),
  });
}

applyVoice({ voiceId: null, pitch: 1.8, rate: 1.1 });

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

export function onSpeakingChange(cb: (speaking: boolean) => void) {
  const subs = [
    Speech.onStart(() => cb(true)),
    Speech.onFinish(() => cb(false)),
    Speech.onStopped(() => cb(false)),
    Speech.onError(() => cb(false)),
  ];
  return () => subs.forEach(s => s.remove());
}

export async function say(text: string) {
  if (!voiceOn) return;
  // fuera emojis y símbolos que el TTS leería en voz alta
  const clean = text
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}♥~*_]/gu, '')
    .trim();
  if (!clean) return;
  await Speech.stop().catch(() => {});
  Speech.speak(clean).catch(() => {});
}

export async function shutUp() {
  await Speech.stop().catch(() => {});
}
