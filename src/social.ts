/**
 * Mascotas que se conocen: protocolo de mensajes entre móviles y envoltorio
 * del módulo nativo PetNearby (Nearby Connections: Bluetooth + WiFi Direct).
 *
 * Todo lo que llega de otro móvil se valida: solo se aceptan los mensajes
 * conocidos, con textos recortados y números dentro de rango.
 */
import {
  NativeEventEmitter,
  NativeModules,
  PermissionsAndroid,
  Platform,
} from 'react-native';
import type { Mood } from './brain';
import { kidSafe } from './kidsafe';
import { SPECIES, SpeciesId, Stage } from './species';

/* ---------------- Perfil y mensajes ---------------- */

export type FriendProfile = {
  name: string;
  species: SpeciesId;
  stage: Stage;
};

export type Hand = 0 | 1 | 2; // piedra, papel, tijera

export type Msg =
  | { t: 'hello'; pet: FriendProfile }
  | { t: 'say'; text: string; mood: Mood; left: number }
  | { t: 'rps'; round: number; hand: Hand }
  | { t: 'riddle'; question: string; answer: string }
  | { t: 'riddleResult'; ok: boolean }
  | { t: 'gift'; coins: number }
  | { t: 'bye' };

const MOODS: Mood[] = [
  'neutral',
  'happy',
  'sad',
  'surprised',
  'love',
  'sleepy',
  'angry',
  'thinking',
  'listening',
  'sick',
  'sleeping',
  'eating',
  'crying',
  'dizzy',
];
const STAGES: Stage[] = ['egg', 'baby', 'teen', 'adult'];
const SPECIES_IDS = SPECIES.map(s => s.id);

const MAX_MSG = 4000;
const clip = (v: unknown, n: number) =>
  typeof v === 'string'
    ? v
        .replace(/[\u0000-\u001f]/g, ' ')
        .trim()
        .slice(0, n)
    : '';
const int = (v: unknown, min: number, max: number) =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max
    ? v
    : null;

function profile(v: any): FriendProfile | null {
  if (!v || typeof v !== 'object') return null;
  const name = clip(v.name, 16);
  if (!name || !SPECIES_IDS.includes(v.species)) return null;
  return {
    name,
    species: v.species,
    stage: STAGES.includes(v.stage) ? v.stage : 'baby',
  };
}

export const encode = (m: Msg) => JSON.stringify(m);

/** Lee un mensaje de otro móvil. Devuelve null si no es válido. */
export function decode(raw: string): Msg | null {
  if (typeof raw !== 'string' || raw.length > MAX_MSG) return null;
  let v: any;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!v || typeof v !== 'object') return null;
  switch (v.t) {
    case 'hello': {
      const pet = profile(v.pet);
      return pet ? { t: 'hello', pet } : null;
    }
    case 'say': {
      // la otra mascota puede tener una app sin filtro: se filtra aquí también
      const text = kidSafe(clip(v.text, 400));
      const left = int(v.left, 0, 10);
      if (!text || left === null) return null;
      return {
        t: 'say',
        text,
        mood: MOODS.includes(v.mood) ? v.mood : 'neutral',
        left,
      };
    }
    case 'rps': {
      const round = int(v.round, 0, 99);
      const hand = int(v.hand, 0, 2);
      return round === null || hand === null
        ? null
        : { t: 'rps', round, hand: hand as Hand };
    }
    case 'riddle': {
      const question = clip(v.question, 300);
      if (kidSafe(question) !== question) return null;
      const answer = clip(v.answer, 40);
      return question && answer ? { t: 'riddle', question, answer } : null;
    }
    case 'riddleResult':
      return typeof v.ok === 'boolean' ? { t: 'riddleResult', ok: v.ok } : null;
    case 'gift': {
      const coins = int(v.coins, 1, 50);
      return coins === null ? null : { t: 'gift', coins };
    }
    case 'bye':
      return { t: 'bye' };
    default:
      return null;
  }
}

/** Nombre con el que se anuncia el móvil (perfil corto). */
export const advertName = (p: FriendProfile) =>
  JSON.stringify({ n: p.name.slice(0, 16), s: p.species });

export function parseAdvert(
  name: string,
): { name: string; species: SpeciesId } | null {
  try {
    const v = JSON.parse(name);
    const n = clip(v.n, 16);
    return n && SPECIES_IDS.includes(v.s) ? { name: n, species: v.s } : null;
  } catch {
    return null;
  }
}

/* ---------------- Piedra, papel o tijera entre dos ---------------- */

/** 1 = gano yo, -1 = gana el amigo, 0 = empate */
export const rpsOutcome = (me: Hand, them: Hand) =>
  me === them ? 0 : (me + 3 - them) % 3 === 1 ? 1 : -1;

export type RpsState = {
  round: number;
  mine: Hand | null;
  theirs: Hand | null;
  me: number;
  them: number;
  last: { mine: Hand; theirs: Hand; result: number } | null;
};

export const newRps = (): RpsState => ({
  round: 0,
  mine: null,
  theirs: null,
  me: 0,
  them: 0,
  last: null,
});

export const rpsOver = (s: RpsState) => s.me >= 2 || s.them >= 2;

/** Añade una jugada (mía o suya). Cuando están las dos, resuelve la ronda. */
export function rpsPlay(
  s: RpsState,
  who: 'me' | 'them',
  hand: Hand,
  round: number,
): RpsState {
  if (rpsOver(s) || round !== s.round) return s;
  const next = { ...s, [who === 'me' ? 'mine' : 'theirs']: hand } as RpsState;
  if (next.mine === null || next.theirs === null) return next;
  const result = rpsOutcome(next.mine, next.theirs);
  return {
    round: s.round + 1,
    mine: null,
    theirs: null,
    me: s.me + (result === 1 ? 1 : 0),
    them: s.them + (result === -1 ? 1 : 0),
    last: { mine: next.mine, theirs: next.theirs, result },
  };
}

/* ---------------- Módulo nativo ---------------- */

type NearbyNative = {
  start(name: string): Promise<boolean>;
  stop(): void;
  connect(id: string): Promise<boolean>;
  accept(id: string): void;
  reject(id: string): void;
  send(id: string, json: string): void;
  disconnect(id: string): void;
};

const Native: NearbyNative | undefined = NativeModules.PetNearby;
export const nearbyAvailable = () => !!Native;

export type NearbyEvents = {
  onFound: (id: string, name: string) => void;
  onLost: (id: string) => void;
  onRequest: (
    id: string,
    name: string,
    token: string,
    incoming: boolean,
  ) => void;
  onConnected: (id: string) => void;
  onDisconnected: (id: string, reason: string) => void;
  onMessage: (id: string, msg: Msg) => void;
  onError: (message: string) => void;
};

/** Escucha los eventos nativos; devuelve la función para dejar de escuchar. */
export function listen(h: NearbyEvents) {
  if (!Native) return () => {};
  const em = new NativeEventEmitter(NativeModules.PetNearby);
  const subs = [
    em.addListener('nearbyFound', (e: any) => h.onFound(e.id, e.name)),
    em.addListener('nearbyLost', (e: any) => h.onLost(e.id)),
    em.addListener('nearbyRequest', (e: any) =>
      h.onRequest(e.id, e.name, e.token, e.incoming === 'true'),
    ),
    em.addListener('nearbyConnected', (e: any) => h.onConnected(e.id)),
    em.addListener('nearbyDisconnected', (e: any) =>
      h.onDisconnected(e.id, e.reason),
    ),
    em.addListener('nearbyMessage', (e: any) => {
      const m = decode(e.data);
      if (m) h.onMessage(e.id, m);
    }),
    em.addListener('nearbyError', (e: any) => h.onError(e.message)),
  ];
  return () => subs.forEach(s => s.remove());
}

export const nearby = {
  start: (p: FriendProfile) =>
    Native?.start(advertName(p)) ?? Promise.resolve(false),
  stop: () => Native?.stop(),
  connect: (id: string) => Native?.connect(id) ?? Promise.resolve(false),
  accept: (id: string) => Native?.accept(id),
  reject: (id: string) => Native?.reject(id),
  send: (id: string, m: Msg) => Native?.send(id, encode(m)),
  disconnect: (id: string) => Native?.disconnect(id),
};

/**
 * Permisos que pide Android para Bluetooth / WiFi Direct según la versión.
 * Ojo: Nearby (Google Play Services) exige además la ubicación en TODAS las
 * versiones (error 8034 MISSING_PERMISSION_ACCESS_COARSE_LOCATION), aunque
 * Android 12+ ya no la necesite para Bluetooth. Basta con la aproximada.
 */
export async function requestNearbyPermissions(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const v = Number(Platform.Version);
  const P = PermissionsAndroid.PERMISSIONS;
  const required: string[] = [P.ACCESS_COARSE_LOCATION];
  if (v >= 31)
    required.push(P.BLUETOOTH_SCAN, P.BLUETOOTH_ADVERTISE, P.BLUETOOTH_CONNECT);
  if (v >= 33) required.push(P.NEARBY_WIFI_DEVICES);
  // la precisa se pide (Android la ofrece junto a la aproximada) pero si el
  // usuario elige "aproximada" también vale
  const list = [...required, P.ACCESS_FINE_LOCATION];
  try {
    const res = await PermissionsAndroid.requestMultiple(list as any);
    return required.every(
      p => (res as any)[p] === PermissionsAndroid.RESULTS.GRANTED,
    );
  } catch {
    return false;
  }
}

/** Traduce los códigos de error de Nearby a algo que entienda un niño. */
export function nearbyErrorText(e: any): string {
  const msg = String(e?.message ?? e ?? '');
  const code = (msg.match(/\b(80\d\d)\b/) || [])[1];
  if (/LOCATION|8034/.test(msg))
    return 'Falta el permiso de Ubicación. Actívalo en Ajustes → Apps → Cyber Pet → Permisos → Ubicación, y vuelve a intentarlo.';
  if (/MISSING_PERMISSION|8032|8033|8035|8036|8037|8038/.test(msg))
    return 'Falta un permiso de «Dispositivos cercanos». Actívalo en Ajustes → Apps → Cyber Pet → Permisos.';
  if (/BLUETOOTH|8007|8008/.test(msg))
    return 'Enciende el Bluetooth y vuelve a intentarlo 📶';
  if (/ALREADY_(ADVERTISING|DISCOVERING)|8001|8002/.test(msg))
    return 'Ya estaba buscando. Cierra y vuelve a abrir «Amigos cerca».';
  if (/API_CONNECTION|API_UNAVAILABLE|GOOGLE_PLAY/.test(msg))
    return 'Este móvil necesita Google Play Services actualizado para buscar amigos.';
  return `No pude buscar${
    code ? ` (${code})` : ''
  }. Comprueba que el Bluetooth y la ubicación están activados.`;
}
