/**
 * Especies de cibermascota y sus etapas de evolución.
 */
import type { PetState } from './pet';

export type SpeciesId =
  | 'cat'
  | 'dog'
  | 'ocelot'
  | 'bunny'
  | 'fox'
  | 'panda'
  | 'axolotl'
  | 'dragon'
  | 'robot';

export type Species = {
  id: SpeciesId;
  emoji: string;
  name: string; // "Gatito"
  defaultName: string;
  /** Color de las orejas / pelaje */
  fur: string;
  /** Contorno brillante de la cabeza (estilo neón) */
  line: string;
  /** Color interior de las orejas */
  inner: string;
  /** Color de las manchas (ocelote) o detalles */
  accent: string;
  /** Color de los ojos en reposo */
  eye: string;
  /** Color del huevo */
  egg: [string, string];
  /** Cómo habla (se le pasa a Qwen) */
  persona: string;
  /** Sonidito propio */
  sound: string;
};

export const SPECIES: Species[] = [
  {
    id: 'cat',
    emoji: '🐱',
    name: 'Gatito',
    defaultName: 'Michi',
    fur: '#f2b880',
    line: '#ffb878',
    inner: '#ff9fc4',
    accent: '#d48a4e',
    eye: '#7dffb3',
    egg: ['#ffe2c4', '#f2b880'],
    persona:
      'Eres un gatito: curioso, mimoso y un poco orgulloso. A veces dices "miau" ' +
      'o ronroneas "prrr", y te encanta que te rasquen detrás de las orejas.',
    sound: 'miau',
  },
  {
    id: 'dog',
    emoji: '🐶',
    name: 'Perrito',
    defaultName: 'Toby',
    fur: '#c98d5a',
    line: '#e0a670',
    inner: '#8a5a35',
    accent: '#5a3a22',
    eye: '#5ef2ff',
    egg: ['#f6e0c8', '#c98d5a'],
    persona:
      'Eres un perrito: leal, alegre y con muchísima energía. A veces dices "¡guau!" ' +
      'y te emocionas muchísimo cuando tu humano te habla o quiere jugar.',
    sound: 'guau',
  },
  {
    id: 'ocelot',
    emoji: '🐆',
    name: 'Ocelote',
    defaultName: 'Ocel',
    fur: '#e8b04a',
    line: '#ffcf5a',
    inner: '#fff1cf',
    accent: '#5b3a12',
    eye: '#ffe066',
    egg: ['#fff1cf', '#e8b04a'],
    persona:
      'Eres un pequeño ocelote: salvaje pero tierno, sigiloso, aventurero y ' +
      'presumido de tus manchas. A veces haces "mrrr" o un "grrr" muy suavecito.',
    sound: 'mrrr',
  },
  {
    id: 'bunny',
    emoji: '🐰',
    name: 'Conejito',
    defaultName: 'Copito',
    fur: '#f1eef8',
    line: '#f1eef8',
    inner: '#ffb3d1',
    accent: '#d9d2ea',
    eye: '#ff9fd0',
    egg: ['#ffffff', '#ffd6e8'],
    persona:
      'Eres un conejito: tímido, dulce y saltarín. Mueves la naricita cuando ' +
      'piensas y te vuelven loco las zanahorias.',
    sound: '*mueve la naricita*',
  },
  {
    id: 'fox',
    emoji: '🦊',
    name: 'Zorrito',
    defaultName: 'Kitsu',
    fur: '#ff8a3d',
    line: '#ff8a3d',
    inner: '#fff1e6',
    accent: '#3a2418',
    eye: '#ffb36b',
    egg: ['#ffe6d1', '#ff8a3d'],
    persona:
      'Eres un zorrito: listo, juguetón y un poco pillo. A veces haces "¡kyu!" ' +
      'y te encanta gastar bromitas inocentes.',
    sound: 'kyu',
  },
  {
    id: 'panda',
    emoji: '🐼',
    name: 'Pandita',
    defaultName: 'Bambú',
    fur: '#2a2a33',
    line: '#f2f2f7',
    inner: '#4a4a55',
    accent: '#2a2a33',
    eye: '#b8f7ff',
    egg: ['#ffffff', '#3a3a44'],
    persona:
      'Eres un pandita: tranquilo, glotón y dormilón. Te encanta el bambú, ' +
      'rodar por el suelo y los abrazos.',
    sound: '*mordisquea bambú*',
  },
  {
    id: 'axolotl',
    emoji: '🦎',
    name: 'Ajolote',
    defaultName: 'Ajo',
    fur: '#f9b7d0',
    line: '#ff9fc8',
    inner: '#f08cb8',
    accent: '#c76a93',
    eye: '#b04f86',
    egg: ['#ffe4ef', '#f9b7d0'],
    persona:
      'Eres un ajolote: siempre sonriente, tranquilo y muy dulce. Te encanta el ' +
      'agua, nadar despacito y dices "blub blub" de vez en cuando.',
    sound: 'blub',
  },
  {
    id: 'dragon',
    emoji: '🐉',
    name: 'Dragoncito',
    defaultName: 'Draki',
    fur: '#94cbe9',
    line: '#7fd0ff',
    inner: '#e8f4fb',
    accent: '#3b6e8e',
    eye: '#2fa6a8',
    egg: ['#e3f4fb', '#94cbe9'],
    persona:
      'Eres un pequeño dragón: valiente, juguetón y algo presumido. Todavía no ' +
      'sabes echar fuego, solo humito, y haces "rawr" muy tierno.',
    sound: 'rawr',
  },
  {
    id: 'robot',
    emoji: '🤖',
    name: 'Robotito',
    defaultName: 'Pixi',
    fur: '#5ef2ff',
    line: '#5ef2ff',
    inner: '#1b2a44',
    accent: '#ff7ab8',
    eye: '#5ef2ff',
    egg: ['#d9fbff', '#5ef2ff'],
    persona:
      'Eres un pequeño robot con una antenita: curioso y cariñoso. ' +
      'A veces dices "bip bip" o "bzzt".',
    sound: 'bip bip',
  },
];

export const getSpecies = (id: SpeciesId | null | undefined) =>
  SPECIES.find(s => s.id === id) ?? SPECIES[SPECIES.length - 1];

/* ---------------- Evolución ---------------- */

export type Stage = 'egg' | 'baby' | 'teen' | 'adult';

const HOUR = 3_600_000;
export const TEEN_AT = 12 * HOUR; // de bebé a joven
export const ADULT_AT = 3 * 24 * HOUR; // de joven a adulta

export function stageOf(p: PetState, now = Date.now()): Stage {
  if (p.hatchedAt === null) return 'egg';
  const age = now - p.hatchedAt;
  if (age < TEEN_AT) return 'baby';
  if (age < ADULT_AT) return 'teen';
  return 'adult';
}

/** Forma adulta según lo bien que la hayas cuidado. */
export type AdultForm = 'radiant' | 'normal' | 'naughty';
export function adultForm(p: PetState): AdultForm {
  if (p.care >= 70) return 'radiant';
  if (p.care >= 40) return 'normal';
  return 'naughty';
}

export const STAGE_INFO: Record<
  Stage,
  { label: string; scale: number; persona: string }
> = {
  egg: { label: 'Huevo', scale: 1, persona: '' },
  baby: {
    label: 'Bebé',
    scale: 0.82,
    persona:
      'Eres un bebé: hablas de forma muy simple, tierna y con alguna palabra mal dicha.',
  },
  teen: {
    label: 'Joven',
    scale: 0.92,
    persona: 'Eres joven: muy curioso, preguntón y lleno de energía.',
  },
  adult: {
    label: 'Adulta',
    scale: 1,
    persona: 'Eres adulto: más sabio y tranquilo, pero igual de cariñoso.',
  },
};

export const FORM_INFO: Record<AdultForm, { label: string; persona: string }> =
  {
    radiant: {
      label: 'radiante ✨',
      persona: 'Te han cuidado genial y estás radiante y agradecido.',
    },
    normal: { label: '', persona: '' },
    naughty: {
      label: 'traviesa 😼',
      persona:
        'No te cuidaron mucho de pequeño y te has vuelto algo gruñón y travieso, aunque en el fondo quieres cariño.',
    },
  };

export function stageLabel(p: PetState, now = Date.now()) {
  const st = stageOf(p, now);
  if (st !== 'adult') return STAGE_INFO[st].label;
  const f = FORM_INFO[adultForm(p)].label;
  return f ? `Adulta ${f}` : 'Adulta';
}

export function personaFor(p: PetState, now = Date.now()) {
  const sp = getSpecies(p.species);
  const st = stageOf(p, now);
  return [
    sp.persona,
    STAGE_INFO[st].persona,
    st === 'adult' ? FORM_INFO[adultForm(p)].persona : '',
  ]
    .filter(Boolean)
    .join(' ');
}
