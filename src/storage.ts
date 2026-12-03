/**
 * Guardado en disco (un JSON en la carpeta privada de la app): la mascota,
 * lo que habéis hablado, sus recuerdos y los ajustes.
 */
import type { PracticeLevel } from './langs';
import * as RNFS from '@dr.pogodin/react-native-fs';
import type { ChatMessage } from './brain';
import { PetState, newPet } from './pet';
import { NO_STEPS, StepsState } from './steps';

export type Settings = {
  petName: string;
  modelId: string | null;
  voiceOn: boolean;
  voiceId: string | null; // identificador de voz del sistema
  /** 'os' = voz de Android, 'neural' = Supertonic */
  engine: 'os' | 'neural';
  neuralVoice: string;
  /** Búsqueda en internet: gratis (noticias/tiempo/Wikipedia), con Gemini o nada */
  searchMode: 'free' | 'gemini' | 'off';
  /** ciudad para el tiempo si no se dice en la pregunta */
  city: string;
  /** IA online (Gemini). La clave se guarda solo en este móvil. */
  gemini: {
    enabled: boolean;
    key: string;
    model: string;
    fallbacks?: string[];
    search?: boolean;
  };
  pitch: number;
  rate: number;
  /** Sensores opcionales (piden permiso): podómetro y cámara frontal */
  sensors: { steps: boolean; camera: boolean };
  /** 🌍 practicar idiomas: la mascota habla en este idioma (null = español) */
  practice: { lang: string | null; level: PracticeLevel };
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
  /** Monedas 🪙 */
  coins: number;
  /** Objetos comprados en la tienda (ids) */
  owned: string[];
  /** Lo que lleva puesto */
  equipped: { hat: string | null; bg: string | null };
  /** Día (AAAA-MM-DD) del último regalo diario */
  lastDaily: string;
  /** Modo manos libres ("¡Hola Pixi!") */
  handsFree: boolean;
  /** Mascotas de otros móviles que ha conocido */
  friends: {
    key: string;
    name: string;
    species: string;
    times: number;
    last: number;
  }[];
  /** Pasos caminados con el móvil 🚶 */
  steps: StepsState;
};

export const DEFAULT_SETTINGS: Settings = {
  petName: 'Pixi',
  modelId: null,
  voiceOn: true,
  voiceId: null,
  engine: 'os',
  neuralVoice: 'F1',
  searchMode: 'free',
  city: '',
  gemini: { enabled: true, key: '', model: '' },
  pitch: 1.8,
  rate: 1.1,
  sensors: { steps: false, camera: false },
  practice: { lang: null, level: 'easy' },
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
    coins: 30,
    owned: [],
    equipped: { hat: null, bg: null },
    lastDaily: '',
    handsFree: false,
    friends: [],
    steps: { ...NO_STEPS },
  };
}

export async function load(): Promise<SaveData> {
  try {
    if (!(await RNFS.exists(FILE))) return freshSave();
    const data = JSON.parse(await RNFS.readFile(FILE, 'utf8'));
    const base = freshSave();
    const pet = {
      ...base.pet,
      ...data.pet,
      stats: { ...base.pet.stats, ...data.pet?.stats },
    };
    // Partidas de antes de existir las especies: era un robotito ya nacido
    if (data.pet && !('species' in data.pet)) {
      pet.species = 'robot';
      pet.hatchedAt = data.pet.bornAt ?? Date.now();
    }
    return {
      ...base,
      ...data,
      pet,
      settings: {
        ...base.settings,
        ...data.settings,
        gemini: { ...base.settings.gemini, ...data.settings?.gemini },
        sensors: { ...base.settings.sensors, ...data.settings?.sensors },
        practice: { ...base.settings.practice, ...data.settings?.practice },
      },
      steps: { ...base.steps, ...data.steps },
      equipped: { ...base.equipped, ...data.equipped },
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
