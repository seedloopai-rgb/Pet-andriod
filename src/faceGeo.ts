/** Generado a partir de la imagen de referencia: medidas en px del recorte (1x). */
export type EyeGeo = { cx: number; cy: number; rx: number; ry: number };
export type FaceGeo = {
  w: number;
  h: number;
  eyes: [EyeGeo, EyeGeo];
  mouth: { x: number; y: number; w: number };
  lid: [string, string];
  muzzle: string;
};

export const FACE_GEO: Record<string, FaceGeo> = {
  cat: {
    w: 266,
    h: 238,
    eyes: [
      { cx: 79, cy: 149, rx: 33, ry: 33 },
      { cx: 192, cy: 149, rx: 33, ry: 33 },
    ],
    mouth: { x: 133, y: 189, w: 22 },
    lid: ['#f8bc71', '#f8ba70'],
    muzzle: '#fdedcc',
  },
  dog: {
    w: 329,
    h: 239,
    eyes: [
      { cx: 118, cy: 132, rx: 22, ry: 20 },
      { cx: 213, cy: 132, rx: 22, ry: 20 },
    ],
    mouth: { x: 163, y: 190, w: 18 },
    lid: ['#ab6b47', '#b2704a'],
    muzzle: '#9e6145',
  },
  axolotl: {
    w: 357,
    h: 211,
    eyes: [
      { cx: 116, cy: 121, rx: 25, ry: 29 },
      { cx: 236, cy: 121, rx: 25, ry: 29 },
    ],
    mouth: { x: 184, y: 162, w: 30 },
    lid: ['#fccfd9', '#fcd4dd'],
    muzzle: '#fcccd8',
  },
  bunny: {
    w: 253,
    h: 304,
    eyes: [
      { cx: 76, cy: 221, rx: 24, ry: 24 },
      { cx: 179, cy: 221, rx: 24, ry: 24 },
    ],
    mouth: { x: 128, y: 262, w: 16 },
    lid: ['#fcfcf9', '#fcfcf8'],
    muzzle: '#fdfaf8',
  },
  fox: {
    w: 279,
    h: 261,
    eyes: [
      { cx: 83, cy: 173, rx: 29, ry: 27 },
      { cx: 193, cy: 173, rx: 29, ry: 27 },
    ],
    mouth: { x: 139, y: 220, w: 22 },
    lid: ['#fb9549', '#fc964a'],
    muzzle: '#fce6cf',
  },
  panda: {
    w: 281,
    h: 231,
    eyes: [
      { cx: 87, cy: 136, rx: 27, ry: 29 },
      { cx: 195, cy: 136, rx: 27, ry: 29 },
    ],
    mouth: { x: 140, y: 182, w: 22 },
    lid: ['#2d2b32', '#2d2b32'],
    muzzle: '#f3f2f3',
  },
  robot: {
    w: 278,
    h: 271,
    eyes: [
      { cx: 96, cy: 163, rx: 16, ry: 21 },
      { cx: 182, cy: 163, rx: 16, ry: 21 },
    ],
    mouth: { x: 137, y: 185, w: 14 },
    lid: ['#1d3534', '#1d3534'],
    muzzle: '#1d3534',
  },
  dragon: {
    w: 277,
    h: 249,
    eyes: [
      { cx: 79, cy: 155, rx: 29, ry: 32 },
      { cx: 196, cy: 155, rx: 29, ry: 32 },
    ],
    mouth: { x: 136, y: 217, w: 26 },
    lid: ['#a3d9e5', '#a4dce7'],
    muzzle: '#99d1e2',
  },
};

export const EGG_SIZE = { w: 224, h: 270 };
