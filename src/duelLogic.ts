/**
 * Lógica (pura, para poder probarla) de los juegos de duelo contra la
 * mascota: reflejos, carrera, tres en raya y dados.
 */

export type Rng = () => number;

/* ---------- ⚡ Reflejos ---------- */

/** Cuánto tarda la mascota en reaccionar (ms). Rápida, pero ganable. */
export function petReflexMs(rng: Rng = Math.random): number {
  // la mayoría de veces entre 300 y 520 ms; a veces se despista
  return rng() < 0.15 ? 600 + rng() * 300 : 300 + rng() * 220;
}

/** Espera aleatoria antes del "¡YA!" (ms). */
export const reflexWait = (rng: Rng = Math.random) => 1500 + rng() * 2500;

/** A veces la mascota se pone nerviosa y se adelanta. */
export const petFalseStart = (rng: Rng = Math.random) => rng() < 0.07;

/* ---------- 🏁 Carrera de toques ---------- */

export const RACE_GOAL = 40;

/**
 * Avance de la mascota en un paso de 100 ms: corre a ~5,5-6,5 toques/s
 * con acelerones y algún tropiezo.
 */
export function petRaceStep(rng: Rng = Math.random): number {
  const r = rng();
  if (r < 0.04) return -1.5; // ¡se tropieza!
  if (r < 0.14) return 1.2; // ¡acelerón!
  return 0.5 + rng() * 0.18;
}

/* ---------- ⭕ Tres en raya ---------- */

export type Cell = 'X' | 'O' | null;
export type Board = Cell[];

const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

/** 'X', 'O', 'draw' o null si la partida sigue. */
export function tttWinner(b: Board): 'X' | 'O' | 'draw' | null {
  for (const [a, c, d] of LINES) {
    if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a];
  }
  return b.every(Boolean) ? 'draw' : null;
}

/** Casillas de la línea ganadora (para resaltarla). */
export function tttLine(b: Board): number[] | null {
  for (const l of LINES) {
    const [a, c, d] = l;
    if (b[a] && b[a] === b[c] && b[a] === b[d]) return l;
  }
  return null;
}

function finishing(b: Board, who: 'X' | 'O'): number | null {
  for (const [a, c, d] of LINES) {
    const cells = [a, c, d];
    const mine = cells.filter(i => b[i] === who).length;
    const empty = cells.filter(i => !b[i]);
    if (mine === 2 && empty.length === 1) return empty[0];
  }
  return null;
}

/**
 * Jugada de la mascota (juega con 'O'). Es lista, pero a veces se le
 * escapa un bloqueo (`mistake` = probabilidad) para que se le pueda ganar.
 */
export function tttPetMove(
  b: Board,
  rng: Rng = Math.random,
  mistake = 0.25,
): number {
  const free = b.map((c, i) => (c ? -1 : i)).filter(i => i >= 0);
  const win = finishing(b, 'O');
  if (win !== null) return win;
  const block = finishing(b, 'X');
  if (block !== null && rng() >= mistake) return block;
  if (!b[4] && rng() < 0.7) return 4;
  const corners = [0, 2, 6, 8].filter(i => !b[i]);
  if (corners.length && rng() < 0.6)
    return corners[Math.floor(rng() * corners.length)];
  return free[Math.floor(rng() * free.length)];
}

/* ---------- 🎲 Dados del valiente ---------- */

export const DICE_GOAL = 30;

/**
 * ¿Sigue tirando la mascota? Se planta con 8 puntos en el turno, arriesga
 * más si va perdiendo y siempre se planta si ya gana con lo que lleva.
 */
export function petKeepsRolling(
  turn: number,
  petScore: number,
  myScore: number,
): boolean {
  if (petScore + turn >= DICE_GOAL) return false;
  const behind = myScore - petScore;
  const target = behind >= 12 || myScore >= DICE_GOAL - 6 ? 13 : 8;
  return turn < target;
}

export const DIE = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
export const roll = (rng: Rng = Math.random) => 1 + Math.floor(rng() * 6);
