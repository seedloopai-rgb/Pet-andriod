/**
 * Respuestas instantáneas (sin IA) para lo más habitual: saludos, gracias,
 * despedidas, "te quiero"... Así contesta al momento.
 */
import type { Mood } from './brain';

type Quick = { re: RegExp; mood: Mood; lines: string[] };

const norm = (t: string) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zñ ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const QUICK: Quick[] = [
  {
    re: /^(hola+|holi+|hey|ey|buenas|buenos dias|buenas tardes|que tal|hola que tal)( {name})?$/,
    mood: 'happy',
    lines: [
      '¡Hola, hola! 💙 ¿Qué hacemos hoy?',
      '¡Bip bip! ¡Qué alegría verte! ✨',
      '¡Holaaa! Te estaba esperando 🐾',
    ],
  },
  {
    re: /^(muchas )?gracias( {name})?$/,
    mood: 'love',
    lines: ['¡De nada! 💕', '¡Para eso estoy! ✨', '¡Jiji, de nada!'],
  },
  {
    re: /^(adios|hasta luego|hasta manana|chao|chau|nos vemos|me voy)( {name})?$/,
    mood: 'sad',
    lines: [
      '¡Adiós! Vuelve pronto, ¿vale? 🥺',
      '¡Hasta luego! Te echaré de menos 💙',
    ],
  },
  {
    re: /^(buenas noches|a dormir|me voy a dormir)( {name})?$/,
    mood: 'sleepy',
    lines: ['¡Buenas noches! Que sueñes bonito 🌙', 'Dulces sueños… 💤'],
  },
  {
    re: /^(te quiero|te quiero mucho|te amo|eres la mejor|eres el mejor|eres mi mejor amig[oa])( {name})?$/,
    mood: 'love',
    lines: ['¡Y yo a ti! 💕', '¡Ooooh! ¡Eres mi persona favorita! 🥰'],
  },
  {
    re: /^(si|vale|ok|okey|genial|guay|bien|muy bien|claro)$/,
    mood: 'happy',
    lines: ['¡Genial! 😄', '¡Bieeen! ✨', '¡Jiji, guay!'],
  },
];

/** Respuesta instantánea si el mensaje es un saludo o similar; si no, null. */
export function quickReply(
  text: string,
  petName: string,
): { text: string; mood: Mood } | null {
  const n = norm(text);
  if (!n || n.split(' ').length > 6) return null;
  const name = norm(petName);
  for (const q of QUICK) {
    const re = new RegExp(q.re.source.replace(/\{name\}/g, name));
    if (re.test(n)) {
      return {
        text: q.lines[Math.floor(Math.random() * q.lines.length)],
        mood: q.mood,
      };
    }
  }
  return null;
}
