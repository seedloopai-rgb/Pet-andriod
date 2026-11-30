/**
 * Guardado en disco (un JSON en la carpeta privada de la app): la mascota,
 * lo que habéis hablado, sus recuerdos y los ajustes.
 */
import * as RNFS from '@dr.pogodin/react-native-fs';
import type { ChatMessage } from './brain';
import { PetState, newPet } from './pet';

export type Settings = {
  petName: string;
  modelId: string | null;
  voiceOn: boolean;
  voiceId: string | null; // identificador de voz del sistema
  pitch: number;
  rate: number;
};

export type SaveData = {
  version: 1;
  pet: PetState;
  history: ChatMessage[];
  /** Cosas importantes que recuerda del usuario (las resume Qwen) */
  memory: string[];
  /** Mensajes desde el último resumen de recuerdos */
  sinceMemory: number;
  settings: Settings;
};

export const DEFAULT_SETTINGS: Settings = {
  petName: 'Pixi',
  modelId: null,
  voiceOn: true,
  voiceId: null,
  pitch: 1.8,
  rate: 1.1,
};

const FILE = `${RNFS.DocumentDirectoryPath}/pet.json`;
const MAX_HISTORY = 60;

export function freshSave(): SaveData {
  return {
    version: 1,
    pet: newPet(),
    history: [],
    memory: [],
    sinceMemory: 0,
    settings: { ...DEFAULT_SETTINGS },
  };
}

export async function load(): Promise<SaveData> {
  try {
    if (!(await RNFS.exists(FILE))) return freshSave();
    const data = JSON.parse(await RNFS.readFile(FILE, 'utf8'));
    const base = freshSave();
    return {
      ...base,
      ...data,
      pet: {
        ...base.pet,
        ...data.pet,
        stats: { ...base.pet.stats, ...data.pet?.stats },
      },
      settings: { ...base.settings, ...data.settings },
    };
  } catch {
    return freshSave();
  }
}

let pending: SaveData | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

/** Guarda (agrupando escrituras seguidas en una sola). */
export function save(data: SaveData) {
  pending = { ...data, history: data.history.slice(-MAX_HISTORY) };
  if (timer) return;
  timer = setTimeout(async () => {
    timer = null;
    const d = pending;
    pending = null;
    if (!d) return;
    try {
      const tmp = `${FILE}.tmp`;
      await RNFS.writeFile(tmp, JSON.stringify(d), 'utf8');
      if (await RNFS.exists(FILE)) await RNFS.unlink(FILE);
      await RNFS.moveFile(tmp, FILE);
    } catch {
      // si falla, se reintentará en el siguiente guardado
    }
  }, 800);
}
