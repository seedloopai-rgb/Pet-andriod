/**
 * Avisos con la app cerrada y widget, a través de nuestro módulo nativo
 * (android/app/src/main/java/com/cyberpet/PetNativeModule.kt).
 */
import { NativeModules, PermissionsAndroid, Platform } from 'react-native';
import * as P from './pet';
import { getSpecies } from './species';

type PetNativeT = {
  scheduleNotification(
    id: number,
    atMillis: number,
    title: string,
    body: string,
  ): void;
  cancelAllNotifications(): void;
  updateWidget(json: string): void;
};

const Native: PetNativeT | undefined = NativeModules.PetNative;

export type Reminder = { at: number; title: string; body: string };

const MIN = 60_000;

/**
 * Simula el futuro (en pasos de 10 min, hasta 24 h) y devuelve cuándo
 * va a necesitar algo. Función pura para poder probarla.
 */
export function predictReminders(
  pet: P.PetState,
  name: string,
  now = Date.now(),
): Reminder[] {
  if (pet.hatchedAt === null || pet.status === 'hospital') return [];
  const out: Reminder[] = [];
  const seen = new Set<string>();
  const push = (key: string, at: number, title: string, body: string) => {
    if (seen.has(key)) return;
    seen.add(key);
    if (at - now >= 15 * MIN) out.push({ at, title, body });
  };
  let p = { ...pet, lastTick: now };
  for (let t = now + 10 * MIN; t <= now + 24 * 60 * MIN; t += 10 * MIN) {
    p = P.tick(p, t);
    const s = p.stats;
    if (p.status === 'hospital') {
      // avisa 1 h antes (o lo antes posible si queda menos)
      push(
        'hospital',
        Math.max(t - 60 * MIN, now + 15 * MIN),
        `🚑 ¡${name} está muy malita!`,
        'Si no la cuidas pronto tendrá que ir al hospital…',
      );
      break;
    }
    if (s.hunger < 25)
      push(
        'hunger',
        t,
        `🍎 ${name} tiene hambre`,
        '¡Su barriguita ruge! Dale algo de comer.',
      );
    if (s.happiness < 25)
      push(
        'happy',
        t,
        `🥺 ${name} se aburre`,
        'Te echa de menos. ¿Jugáis un rato?',
      );
    if (p.poops > (pet.poops ?? 0))
      push('poop', t, `💩 ¡${name} ha hecho caca!`, '¿Se la limpias? 🧹');
    if (s.hygiene < 20)
      push('hygiene', t, `🛁 ${name} necesita un baño`, 'Está un poco sucia…');
    if (p.status === 'awake' && s.energy < 15)
      push('energy', t, `😪 ${name} tiene mucho sueño`, '¡Acuéstala!');
    if (
      p.status === 'sleeping' &&
      pet.status === 'sleeping' &&
      s.energy >= 100
    ) {
      push(
        'wake',
        t,
        `☀️ ${name} se ha despertado`,
        '¡Ha dormido genial y quiere verte!',
      );
    }
  }
  push(
    'miss',
    now + 24 * 60 * MIN,
    `💙 ${name} te echa de menos`,
    '¿Vienes a verla?',
  );
  return out.sort((a, b) => a.at - b.at).slice(0, 5);
}

export async function askNotificationPermission() {
  if (Platform.OS !== 'android' || Platform.Version < 33) return true;
  try {
    const r = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    );
    return r === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return false;
  }
}

/** Al salir de la app: programa los avisos. */
export function scheduleReminders(pet: P.PetState, name: string) {
  if (!Native) return;
  Native.cancelAllNotifications();
  predictReminders(pet, name).forEach((r, i) =>
    Native.scheduleNotification(100 + i, r.at, r.title, r.body),
  );
}

/** Al volver a la app: ya no hacen falta. */
export function cancelReminders() {
  Native?.cancelAllNotifications();
}

/** Manda al widget el estado actual. */
export function updateWidget(pet: P.PetState, name: string) {
  if (!Native) return;
  const sp = getSpecies(pet.species);
  Native.updateWidget(
    JSON.stringify({
      name,
      emoji: sp.emoji,
      eye: sp.eye,
      status: pet.hatchedAt === null ? 'egg' : pet.status,
      stats: pet.stats,
      lastTick: pet.lastTick,
    }),
  );
}
