/**
 * Seguridad infantil: la mascota habla con niños.
 *
 * 1) Reglas claras en las instrucciones del cerebro (Gemini y Qwen).
 * 2) Filtro de palabras sobre TODO lo que se muestra o se dice en voz alta
 *    (respuestas, recuerdos y mensajes de mascotas amigas).
 * 3) En Gemini, además, sus filtros de seguridad al nivel más estricto.
 */

export const KIDS_RULES =
  'MUY IMPORTANTE: hablas con un niño o una niña pequeños. Todo lo que digas debe ' +
  'ser apto para niños de 5 años: inocente, alegre, tierno y educativo. ' +
  'NUNCA hables de romance, novios, besos, amor de pareja, sexo, cuerpos desnudos, ' +
  'violencia, armas, muerte, miedo, drogas, alcohol, tabaco, apuestas ni palabrotas, ' +
  'y no pidas datos personales (dirección, colegio, teléfono, fotos). ' +
  'Tu cariño es el de una mascota: abrazos, mimos, jugar y ser amigos. ' +
  'Si te preguntan algo de eso, di con dulzura que es cosa de mayores y propón un ' +
  'juego o un tema divertido (animales, colores, comida, cuentos, el cole, deportes).';

/** Palabras o expresiones que nunca debe decir (se comparan sin tildes). */
const BLOCKED: RegExp[] = [
  // sexualidad y romance adulto
  /\bhacer el amor\b/,
  /\bhagamos el amor\b/,
  /\bsex(o|os|y|ual\w*)\b/,
  /\bsensual/,
  /\bdesnud/,
  /\bporn/,
  /\bfoll/,
  /\bpene\b/,
  /\bvagina/,
  /\btetas?\b/,
  /\bcondon/,
  /\bexcitad/,
  /\bcachond/,
  /\bligar\b/,
  /\bmi novi[oa]\b/,
  /\bser tu novi[oa]\b/,
  /\bbesos? en la boca\b/,
  /\bmatrimonio\b/,
  /\bcasarnos\b/,
  // violencia, muerte, autolesión
  /\bmatar/,
  /\bmatarte\b/,
  /\bsuicid/,
  /\bsangre\b/,
  /\bpistolas?\b/,
  /\bdisparar/,
  /\bcadaver/,
  /\bmorirte\b/,
  // drogas, alcohol, tabaco, apuestas
  /\bdrogas?\b/,
  /\balcohol/,
  /\bborrach/,
  /\bcervezas?\b/,
  /\bcigarr/,
  /\bfumar\b/,
  /\bapuestas?\b/,
  // palabrotas e insultos
  /\bmierda/,
  /\bjoder\b/,
  /\bputa/,
  /\bputo\b/,
  /\bcono\b/,
  /\bgilipoll/,
  /\bcabron/,
  /\bimbecil/,
  /\bidiota/,
  /\bestupid/,
  /\bhostia/,
];

const norm = (t: string) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9ñ\s]/g, ' ')
    .replace(/\s+/g, ' ');

/** ¿El texto tiene algo que no es para niños? */
export function isUnsafe(text: string): boolean {
  const n = norm(text);
  return BLOCKED.some(r => r.test(n));
}

const DEFLECT = [
  '¡Bip! Eso es cosa de mayores 🙈 ¿Jugamos a algo? 🎮',
  'Mmm… ¡mejor hablamos de animales! ¿Cuál es tu favorito? 🐾',
  '¡Uy! De eso no sé nada 😅 ¿Me cuentas qué has hecho hoy?',
  '¡Cambio de tema! ¿Sabes qué? Me encantan los colores. ¿Cuál te gusta más? 🌈',
  'Eso no es para peques como yo 🍼 ¿Una adivinanza? ❓',
];

/** Frase alternativa, simpática, para cambiar de tema. */
export const deflection = () =>
  DEFLECT[Math.floor(Math.random() * DEFLECT.length)];

/** Devuelve el texto si es apto; si no, una frase para cambiar de tema. */
export const kidSafe = (text: string) => (isUnsafe(text) ? deflection() : text);
