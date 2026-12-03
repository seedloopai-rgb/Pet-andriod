/**
 * 🌍 Practicar idiomas con la mascota: habla en el idioma elegido, pone la
 * traducción al español debajo y corrige con cariño los errores.
 */

export type LangId = 'en' | 'fr' | 'pt' | 'it' | 'de' | 'ko' | 'ja';
export type PracticeLevel = 'easy' | 'mid' | 'pro';

export type PracticeLang = {
  id: LangId;
  /** nombre en español */
  name: string;
  /** "inglés" para meterlo en frases */
  lower: string;
  flag: string;
  /** la voz neuronal (Supertonic 2) sabe hablarlo */
  neural: boolean;
  /** voz del sistema (Android) */
  locale: string;
};

export const LANGS: PracticeLang[] = [
  {
    id: 'en',
    name: 'Inglés',
    lower: 'inglés',
    flag: '🇬🇧',
    neural: true,
    locale: 'en-US',
  },
  {
    id: 'fr',
    name: 'Francés',
    lower: 'francés',
    flag: '🇫🇷',
    neural: true,
    locale: 'fr-FR',
  },
  {
    id: 'pt',
    name: 'Portugués',
    lower: 'portugués',
    flag: '🇵🇹',
    neural: true,
    locale: 'pt-PT',
  },
  {
    id: 'it',
    name: 'Italiano',
    lower: 'italiano',
    flag: '🇮🇹',
    neural: false,
    locale: 'it-IT',
  },
  {
    id: 'de',
    name: 'Alemán',
    lower: 'alemán',
    flag: '🇩🇪',
    neural: false,
    locale: 'de-DE',
  },
  {
    id: 'ko',
    name: 'Coreano',
    lower: 'coreano',
    flag: '🇰🇷',
    neural: true,
    locale: 'ko-KR',
  },
  {
    id: 'ja',
    name: 'Japonés',
    lower: 'japonés',
    flag: '🇯🇵',
    neural: false,
    locale: 'ja-JP',
  },
];

export const LEVELS: { id: PracticeLevel; label: string; rule: string }[] = [
  {
    id: 'easy',
    label: '🐣 Empiezo',
    rule: 'nivel principiante (A1): palabras muy comunes, frases muy cortas y en presente',
  },
  {
    id: 'mid',
    label: '🐥 Me defiendo',
    rule: 'nivel intermedio (A2-B1): frases sencillas, puedes usar pasado y futuro',
  },
  {
    id: 'pro',
    label: '🦅 Avanzado',
    rule: 'nivel avanzado (B2): habla con naturalidad, con expresiones típicas',
  },
];

export const langById = (id: string | null | undefined) =>
  LANGS.find(l => l.id === id) ?? null;

/** Marca de la traducción y de la corrección (no se leen en voz alta en el idioma). */
const MARK = /\n?[ \t]*(🇪🇸|✏️)/u;

/**
 * Parte de la respuesta en el idioma que se practica (lo que va antes de la
 * traducción 🇪🇸 o la corrección ✏️). `done` = ya llegó la marca.
 */
export function foreignPart(text: string): { text: string; done: boolean } {
  // por si pone la corrección al principio: se salta esa línea
  let start = 0;
  while (/^\s*✏️/u.test(text.slice(start))) {
    const nl = text.indexOf('\n', start);
    if (nl < 0) return { text: '', done: false };
    start = nl + 1;
  }
  const rest = text.slice(start);
  const m = MARK.exec(rest);
  return m
    ? { text: rest.slice(0, m.index), done: true }
    : { text: rest, done: false };
}

/** Instrucciones para el cerebro en modo práctica. */
export function practiceRule(lang: PracticeLang, level: PracticeLevel): string {
  const lv = LEVELS.find(l => l.id === level) ?? LEVELS[0];
  const L = lang.lower;
  return (
    `MODO PRÁCTICA DE ${L.toUpperCase()}: tu humano quiere aprender ${L}. ` +
    `Habla SIEMPRE en ${L} (${lv.rule}), aunque te escriban en español. ` +
    `Orden de tu respuesta: 1) primero 2 a 4 frases en ${L}, terminando casi ` +
    'siempre con una pregunta fácil para que te conteste; 2) solo si tu humano ' +
    `escribió en ${L} con algún error, una línea nueva que empiece por "✏️" con ` +
    'la frase bien dicha y una explicación muy corta en español; 3) al final, una ' +
    'línea nueva que empiece por "🇪🇸" con la traducción al español de lo que has ' +
    'dicho. Si te pregunta cómo se dice algo, enséñaselo con un ejemplo. ' +
    'Felicítale cuando lo haga bien.'
  );
}
