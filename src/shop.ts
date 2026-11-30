/**
 * Tienda: accesorios para la cabeza y fondos, pagados con monedas 🪙.
 */
export type ShopItem = {
  id: string;
  kind: 'hat' | 'bg';
  emoji: string;
  name: string;
  price: number;
  /** Fondos: color de fondo de la cara y adornos */
  color?: string;
  deco?: string[];
};

export const SHOP: ShopItem[] = [
  { id: 'bow', kind: 'hat', emoji: '🎀', name: 'Lazo', price: 30 },
  { id: 'flower', kind: 'hat', emoji: '🌸', name: 'Flor', price: 25 },
  { id: 'cap', kind: 'hat', emoji: '🧢', name: 'Gorra', price: 40 },
  { id: 'tophat', kind: 'hat', emoji: '🎩', name: 'Chistera', price: 60 },
  { id: 'grad', kind: 'hat', emoji: '🎓', name: 'Birrete', price: 70 },
  { id: 'party', kind: 'hat', emoji: '🥳', name: 'Fiesta', price: 50 },
  { id: 'crown', kind: 'hat', emoji: '👑', name: 'Corona', price: 150 },
  {
    id: 'stars',
    kind: 'bg',
    emoji: '🌌',
    name: 'Noche estrellada',
    price: 60,
    color: '#0d0b26',
    deco: ['✦', '·', '✧', '·', '✦', '✧'],
  },
  {
    id: 'forest',
    kind: 'bg',
    emoji: '🌳',
    name: 'Bosque',
    price: 50,
    color: '#0c1f17',
    deco: ['🍃', '🌿', '🍄'],
  },
  {
    id: 'beach',
    kind: 'bg',
    emoji: '🏖️',
    name: 'Playa',
    price: 50,
    color: '#0b2030',
    deco: ['🐚', '🌊', '⭐'],
  },
  {
    id: 'candy',
    kind: 'bg',
    emoji: '🍭',
    name: 'Dulces',
    price: 80,
    color: '#2a1030',
    deco: ['🍬', '🍭', '🧁'],
  },
  {
    id: 'space',
    kind: 'bg',
    emoji: '🪐',
    name: 'Espacio',
    price: 100,
    color: '#05060f',
    deco: ['🪐', '✦', '☄️', '·'],
  },
];

export const getItem = (id: string | null) =>
  id ? SHOP.find(i => i.id === id) ?? null : null;

/** Recompensas en monedas */
export const REWARD = {
  daily: 20,
  exercisePerTap: 0.3, // 25 toques ≈ 8 monedas
  rpsWin: 6,
  memoryPerLevel: 2,
  riddle: 10,
};

/** Factura del hospital (si tienes monedas) */
export const HOSPITAL_BILL = 20;

export const today = (now = Date.now()) => {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    '0',
  )}-${String(d.getDate()).padStart(2, '0')}`;
};
