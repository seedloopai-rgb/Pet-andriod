/**
 * Ciclo de día y noche según la hora real del móvil.
 */
export type DayPhase = 'morning' | 'day' | 'evening' | 'night';

export function dayPhase(now = Date.now()): DayPhase {
  const h = new Date(now).getHours();
  if (h >= 7 && h < 12) return 'morning';
  if (h >= 12 && h < 19) return 'day';
  if (h >= 19 && h < 22) return 'evening';
  return 'night';
}

/** Color de fondo de la zona de la cara en cada momento del día. */
export const PHASE_BG: Record<DayPhase, string> = {
  morning: '#0e1626',
  day: '#0b0f1a',
  evening: '#140f24',
  night: '#06080f',
};

export const PHASE_ICON: Record<DayPhase, string> = {
  morning: '🌅',
  day: '☀️',
  evening: '🌇',
  night: '🌙',
};

/** Texto para Qwen: "las 23:10, es de noche" */
const DAYS = [
  'domingo',
  'lunes',
  'martes',
  'miércoles',
  'jueves',
  'viernes',
  'sábado',
];
const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

/** "lunes 1 de diciembre de 2026" */
export function describeDate(now = Date.now()) {
  const d = new Date(now);
  return `${DAYS[d.getDay()]} ${d.getDate()} de ${
    MONTHS[d.getMonth()]
  } de ${d.getFullYear()}`;
}

export function describeTime(now = Date.now()) {
  const d = new Date(now);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const word: Record<DayPhase, string> = {
    morning: 'es por la mañana',
    day: 'es de día',
    evening: 'está atardeciendo',
    night: 'es de noche y ya es tarde',
  };
  return `${describeDate(now)}, las ${hh}:${mm}, ${word[dayPhase(now)]}`;
}

/** Saludo al abrir la app según la hora */
export function greeting(name: string, now = Date.now()) {
  switch (dayPhase(now)) {
    case 'morning':
      return `¡Buenos días! ☀️ ${name} ya está despierta y con ganas de jugar`;
    case 'day':
      return '¡Hola! ¡Qué bien que hayas venido! 💙';
    case 'evening':
      return '¡Buenas tardes! 🌇 ¿Qué tal tu día?';
    default:
      return '*bosteza* Ya es tarde… ¿me acuestas pronto? 🌙';
  }
}

/** Mezcla un color de fondo con un tinte (para oscurecer fondos de la tienda de noche). */
export function dim(hex: string, phase: DayPhase) {
  const k = phase === 'night' ? 0.55 : phase === 'evening' ? 0.8 : 1;
  const n = [1, 3, 5].map(i =>
    Math.round(parseInt(hex.slice(i, i + 2), 16) * k),
  );
  return '#' + n.map(v => v.toString(16).padStart(2, '0')).join('');
}
