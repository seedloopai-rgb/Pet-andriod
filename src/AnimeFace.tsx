/**
 * Caras estilo anime: cabeza con degradado y contorno, y ojos grandes con
 * iris, pupila y brillos, totalmente animados (parpadeo, mirada, emociones),
 * boca que se mueve al hablar y cabeza que respira y se inclina.
 */
import React, { memo, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text } from 'react-native';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  Line,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import type { Mood } from './brain';
import { AdultForm, Species, SpeciesId, Stage, STAGE_INFO } from './species';

const W = 320;
const H = 300;

/* ---------------- Paleta y medidas de cada especie ---------------- */

type Look = {
  skin: string;
  light: string;
  outline: string;
  iris: string;
  irisDark: string;
  /** color de la piel alrededor de los ojos (para los párpados) */
  lid: string;
  eye: { y: number; dx: number; rx: number; ry: number };
  mouthY: number;
  blush: { y: number; dx: number };
};

const LOOKS: Record<SpeciesId, Look> = {
  cat: {
    skin: '#f6a75a',
    light: '#ffd3a0',
    outline: '#7a4524',
    iris: '#6cbf45',
    irisDark: '#1f5a1a',
    lid: '#f6a75a',
    eye: { y: 168, dx: 52, rx: 38, ry: 43 },
    mouthY: 232,
    blush: { y: 210, dx: 92 },
  },
  ocelot: {
    skin: '#f2c45a',
    light: '#ffe39a',
    outline: '#7a5214',
    iris: '#e0a020',
    irisDark: '#5a3a05',
    lid: '#f2c45a',
    eye: { y: 168, dx: 52, rx: 38, ry: 43 },
    mouthY: 232,
    blush: { y: 210, dx: 92 },
  },
  dog: {
    skin: '#9b5e3c',
    light: '#c58a5e',
    outline: '#4a2a18',
    iris: '#a86a30',
    irisDark: '#3a1e0c',
    lid: '#9b5e3c',
    eye: { y: 166, dx: 48, rx: 34, ry: 38 },
    mouthY: 240,
    blush: { y: 206, dx: 88 },
  },
  axolotl: {
    skin: '#f9b7d0',
    light: '#ffdcea',
    outline: '#c76a93',
    iris: '#c0609a',
    irisDark: '#4a1438',
    lid: '#f9b7d0',
    eye: { y: 176, dx: 62, rx: 33, ry: 37 },
    mouthY: 226,
    blush: { y: 208, dx: 96 },
  },
  bunny: {
    skin: '#f8f7fb',
    light: '#ffffff',
    outline: '#a9a2ba',
    iris: '#d8a821',
    irisDark: '#6a4a05',
    lid: '#f8f7fb',
    eye: { y: 176, dx: 50, rx: 35, ry: 40 },
    mouthY: 236,
    blush: { y: 214, dx: 88 },
  },
  fox: {
    skin: '#f2802f',
    light: '#ffae62',
    outline: '#7a3612',
    iris: '#8a82e8',
    irisDark: '#2b2470',
    lid: '#f2802f',
    eye: { y: 170, dx: 50, rx: 37, ry: 40 },
    mouthY: 238,
    blush: { y: 212, dx: 86 },
  },
  panda: {
    skin: '#fafafa',
    light: '#ffffff',
    outline: '#3a3a44',
    iris: '#8b8dd6',
    irisDark: '#2a2a6a',
    lid: '#26262e',
    eye: { y: 172, dx: 52, rx: 33, ry: 37 },
    mouthY: 238,
    blush: { y: 214, dx: 92 },
  },
  dragon: {
    skin: '#94cbe9',
    light: '#c9e9f8',
    outline: '#3b6e8e',
    iris: '#35b5b3',
    irisDark: '#0b4a52',
    lid: '#94cbe9',
    eye: { y: 170, dx: 52, rx: 37, ry: 41 },
    mouthY: 240,
    blush: { y: 214, dx: 92 },
  },
  robot: {
    skin: '#eef2f6',
    light: '#ffffff',
    outline: '#7d8a99',
    iris: '#5dffb0',
    irisDark: '#0e3b2a',
    lid: '#14262a',
    eye: { y: 172, dx: 40, rx: 20, ry: 26 },
    mouthY: 218,
    blush: { y: 206, dx: 78 },
  },
};

/* ---------------- Utilidades de dibujo ---------------- */

/** Contorno "peludo": elipse con ondulaciones. */
function fluffy(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  bumps: number,
  amp: number,
) {
  const pts: string[] = [];
  const n = bumps * 2;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? 1 : 1 + amp;
    const x = cx + Math.cos(a) * rx * r;
    const y = cy + Math.sin(a) * ry * r;
    pts.push(`${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  let d = `M${pts[0]}`;
  for (let i = 1; i + 1 < pts.length; i += 2) d += ` Q${pts[i]} ${pts[i + 1]}`;
  return d + ' Z';
}

const HEAD_ROUND =
  'M40 172 C40 98 98 70 160 70 C222 70 280 98 280 172 C280 236 226 272 160 272 C94 272 40 236 40 172 Z';
const HEAD_CAT =
  'M38 176 C36 108 94 78 160 78 C226 78 284 108 282 176 C292 192 278 202 288 212 C266 252 216 274 160 274 C104 274 54 252 32 212 C42 202 28 192 38 176 Z';

function Grad({
  id,
  top,
  bottom,
}: {
  id: string;
  top: string;
  bottom: string;
}) {
  return (
    <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor={top} />
      <Stop offset="1" stopColor={bottom} />
    </LinearGradient>
  );
}

/* ---------------- Cabezas ---------------- */

const Head = memo(function HeadSvg({
  sp,
  glow,
}: {
  sp: SpeciesId;
  glow: number;
}) {
  const L = LOOKS[sp];
  const g = `head-${sp}`;
  const fill = `url(#${g})`;
  const st = {
    stroke: L.outline,
    strokeWidth: 3.5,
    strokeLinejoin: 'round' as const,
  };
  const blush = (
    <G opacity={glow}>
      <Ellipse
        cx={160 - L.blush.dx}
        cy={L.blush.y}
        rx={20}
        ry={11}
        fill="#ff8fb0"
      />
      <Ellipse
        cx={160 + L.blush.dx}
        cy={L.blush.y}
        rx={20}
        ry={11}
        fill="#ff8fb0"
      />
    </G>
  );
  const defs = (
    <Defs>
      <Grad id={g} top={L.light} bottom={L.skin} />
    </Defs>
  );

  switch (sp) {
    case 'cat':
    case 'ocelot':
      return (
        <G>
          {defs}
          {[1, -1].map(k => (
            <G
              key={k}
              transform={k === -1 ? 'translate(320 0) scale(-1 1)' : undefined}
            >
              <Path
                d="M50 138 L68 34 Q73 24 82 30 L144 88 Z"
                fill={fill}
                {...st}
              />
              <Path d="M66 116 L76 52 L122 92 Z" fill="#ffb7c8" />
              <Path
                d="M72 104 q8 -10 4 -24 M84 100 q10 -6 10 -18"
                stroke="#fff3e6"
                strokeWidth={3}
                strokeLinecap="round"
                fill="none"
              />
            </G>
          ))}
          <Path d={HEAD_CAT} fill={fill} {...st} />
          {sp === 'cat' ? (
            <G stroke="#d9772f" strokeWidth={6} strokeLinecap="round">
              <Line x1={160} y1={86} x2={160} y2={110} />
              <Line x1={138} y1={90} x2={144} y2={110} />
              <Line x1={182} y1={90} x2={176} y2={110} />
              <Line x1={42} y1={180} x2={62} y2={184} />
              <Line x1={278} y1={180} x2={258} y2={184} />
            </G>
          ) : (
            <G fill="#8a5a1a">
              {[
                [140, 98],
                [180, 98],
                [160, 88],
                [70, 140],
                [250, 140],
                [56, 200],
                [264, 200],
                [98, 110],
                [222, 110],
              ].map(([x, y], i) => (
                <Ellipse key={i} cx={x} cy={y} rx={7} ry={5} />
              ))}
            </G>
          )}
          <Ellipse cx={160} cy={234} rx={50} ry={32} fill="#fff4e2" />
          {blush}
          <Path
            d="M152 220 L168 220 Q160 232 152 220 Z"
            fill="#ff9fb4"
            stroke={L.outline}
            strokeWidth={1.5}
          />
          <G stroke={L.outline} strokeWidth={2} opacity={0.6}>
            <Line x1={20} y1={214} x2={70} y2={222} />
            <Line x1={22} y1={232} x2={70} y2={232} />
            <Line x1={300} y1={214} x2={250} y2={222} />
            <Line x1={298} y1={232} x2={250} y2={232} />
          </G>
        </G>
      );
    case 'dog':
      return (
        <G>
          {defs}
          <Path d={fluffy(66, 196, 46, 74, 9, 0.12)} fill="#7e4a2c" {...st} />
          <Path d={fluffy(254, 196, 46, 74, 9, 0.12)} fill="#7e4a2c" {...st} />
          <Path d={fluffy(160, 168, 118, 104, 16, 0.07)} fill={fill} {...st} />
          <Path d={fluffy(160, 92, 54, 22, 7, 0.25)} fill="#b07650" />
          <Ellipse cx={160} cy={232} rx={46} ry={34} fill="#c9956a" />
          {blush}
          <Path
            d="M144 214 Q160 204 176 214 Q172 230 160 232 Q148 230 144 214 Z"
            fill="#2a1a14"
          />
          <Ellipse
            cx={154}
            cy={212}
            rx={5}
            ry={3}
            fill="#ffffff"
            opacity={0.6}
          />
        </G>
      );
    case 'axolotl':
      return (
        <G>
          {defs}
          {[1, -1].map(k => (
            <G
              key={k}
              transform={k === -1 ? 'translate(320 0) scale(-1 1)' : undefined}
            >
              {[-58, -18, 22].map((a, i) => (
                <G key={i} transform={`rotate(${a} 66 168)`}>
                  <Path
                    d={fluffy(30, 168, 36, 9, 7, 0.55)}
                    fill="#f08cb8"
                    stroke={L.outline}
                    strokeWidth={2.5}
                  />
                  <Line
                    x1={64}
                    y1={168}
                    x2={2}
                    y2={168}
                    stroke="#d8679b"
                    strokeWidth={2.5}
                    strokeLinecap="round"
                  />
                </G>
              ))}
            </G>
          ))}
          <Ellipse cx={160} cy={180} rx={118} ry={88} fill={fill} {...st} />
          <Ellipse
            cx={130}
            cy={124}
            rx={30}
            ry={12}
            fill="#ffffff"
            opacity={0.5}
          />
          {blush}
        </G>
      );
    case 'bunny':
      return (
        <G>
          {defs}
          {[1, -1].map(k => (
            <G
              key={k}
              transform={k === -1 ? 'translate(320 0) scale(-1 1)' : undefined}
            >
              <Path
                d="M96 112 C70 50 78 2 106 4 C132 6 136 60 132 108 Z"
                fill={fill}
                {...st}
              />
              <Path
                d="M104 100 C88 54 94 20 106 20 C120 22 122 62 120 100 Z"
                fill="#ffc2d6"
              />
            </G>
          ))}
          <Path d={fluffy(160, 180, 116, 94, 14, 0.04)} fill={fill} {...st} />
          {blush}
          <Path d="M154 222 L166 222 Q160 230 154 222 Z" fill="#ff9fb4" />
        </G>
      );
    case 'fox':
      return (
        <G>
          {defs}
          {[1, -1].map(k => (
            <G
              key={k}
              transform={k === -1 ? 'translate(320 0) scale(-1 1)' : undefined}
            >
              <Path
                d="M40 140 L56 22 Q62 12 72 18 L146 92 Z"
                fill={fill}
                {...st}
              />
              <Path d="M58 116 L68 44 L118 94 Z" fill="#fff0e0" />
              <Path d="M54 44 L56 22 Q62 12 72 18 L84 30 Z" fill="#3a2318" />
            </G>
          ))}
          <Path
            d="M34 168 C34 104 96 80 160 80 C224 80 286 104 286 168 L300 196 L276 204 L284 226 C250 266 206 280 160 282 C114 280 70 266 36 226 L44 204 L20 196 Z"
            fill={fill}
            {...st}
          />
          <Path
            d="M46 206 Q110 196 160 250 Q210 196 274 206 C250 262 204 278 160 280 C116 278 70 262 46 206 Z"
            fill="#fff4e8"
          />
          {blush}
          <Path
            d="M150 236 Q160 228 170 236 Q166 246 160 246 Q154 246 150 236 Z"
            fill="#2a1a14"
          />
        </G>
      );
    case 'panda':
      return (
        <G>
          {defs}
          <Circle cx={66} cy={86} r={36} fill="#26262e" {...st} />
          <Circle cx={254} cy={86} r={36} fill="#26262e" {...st} />
          <Path d={HEAD_ROUND} fill={fill} {...st} />
          {[1, -1].map(k => (
            <Ellipse
              key={k}
              cx={160 - k * 52}
              cy={178}
              rx={52}
              ry={60}
              fill="#26262e"
              transform={`rotate(${k * 22} ${160 - k * 52} 178)`}
            />
          ))}
          {blush}
          <Path
            d="M148 222 Q160 214 172 222 Q168 234 160 234 Q152 234 148 222 Z"
            fill="#26262e"
          />
        </G>
      );
    case 'dragon':
      return (
        <G>
          {defs}
          {[1, -1].map(k => (
            <G
              key={k}
              transform={k === -1 ? 'translate(320 0) scale(-1 1)' : undefined}
            >
              {/* aleta lateral con pinchos */}
              <Path
                d="M52 150 L6 120 L28 162 L0 176 L30 192 L10 214 L54 206 Z"
                fill="#7fb9dd"
                {...st}
              />
              {/* cuerno */}
              <Path
                d="M86 96 C70 60 62 30 80 6 C86 40 104 70 118 88 Z"
                fill="#e8f4fb"
                {...st}
              />
            </G>
          ))}
          <Path
            d="M144 86 L152 56 L160 84 L168 56 L176 86 Z"
            fill="#e8f4fb"
            {...st}
          />
          <Path d={HEAD_ROUND} fill={fill} {...st} />
          <Ellipse cx={160} cy={236} rx={58} ry={34} fill="#bfe3f5" />
          {blush}
          <Ellipse cx={148} cy={226} rx={4} ry={3} fill={L.outline} />
          <Ellipse cx={172} cy={226} rx={4} ry={3} fill={L.outline} />
        </G>
      );
    case 'robot':
    default:
      return (
        <G>
          <Defs>
            <Grad id={g} top="#ffffff" bottom="#d9e0e8" />
            <LinearGradient id="visor" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#24393d" />
              <Stop offset="1" stopColor="#0c1517" />
            </LinearGradient>
          </Defs>
          <Line
            x1={160}
            y1={30}
            x2={160}
            y2={70}
            stroke={L.outline}
            strokeWidth={5}
          />
          <Circle
            cx={160}
            cy={24}
            r={11}
            fill="#5dffb0"
            stroke={L.outline}
            strokeWidth={2.5}
          />
          <Rect
            x={18}
            y={140}
            width={34}
            height={70}
            rx={14}
            fill="#c9d2dc"
            {...st}
          />
          <Rect
            x={268}
            y={140}
            width={34}
            height={70}
            rx={14}
            fill="#c9d2dc"
            {...st}
          />
          <Circle cx={160} cy={174} r={124} fill={fill} {...st} />
          <Rect
            x={70}
            y={116}
            width={180}
            height={132}
            rx={50}
            fill="url(#visor)"
            stroke="#5b6672"
            strokeWidth={5}
          />
          <Path
            d="M92 136 Q120 124 150 126"
            stroke="#ffffff"
            strokeOpacity={0.25}
            strokeWidth={6}
            strokeLinecap="round"
            fill="none"
          />
        </G>
      );
  }
});

/* ---------------- Ojos anime ---------------- */

/** Color de la piel a la altura de los ojos (la cabeza lleva degradado). */
function lidColor(L: Look) {
  if (L.lid !== L.skin) return L.lid; // panda (mancha) y robot (visor)
  const t = (L.eye.y - 70) / 200;
  const a = [1, 3, 5].map(i => parseInt(L.light.slice(i, i + 2), 16));
  const b = [1, 3, 5].map(i => parseInt(L.skin.slice(i, i + 2), 16));
  return (
    '#' +
    a
      .map((v, i) => Math.round(v + (b[i] - v) * t))
      .map(v => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

type EyeProps = {
  L: Look;
  sp: SpeciesId;
  mood: Mood;
  lx: number;
  ly: number;
  side: -1 | 1; // -1 izquierdo, 1 derecho
};

const HEART =
  'M0 6 C-10 -2 -10 -12 -4 -12 C-1 -12 0 -9 0 -8 C0 -9 1 -12 4 -12 C10 -12 10 -2 0 6 Z';

function AnimeEye({ L, sp, mood, lx, ly, side }: EyeProps) {
  const cx = 160 + side * L.eye.dx;
  const cy = L.eye.y;
  const big = mood === 'surprised' || mood === 'listening' ? 1.08 : 1;
  const rx = L.eye.rx * big;
  const ry = L.eye.ry * big;
  const ol = '#2a1a1a';
  const clip = `clip-${sp}-${side}`;
  const irisG = `iris-${sp}`;
  const robot = sp === 'robot';
  const lash = (
    <Path
      d={`M${cx - rx - 3} ${cy - ry * 0.05} Q${cx} ${cy - ry * 1.42} ${
        cx + rx + 3
      } ${cy - ry * 0.05}`}
      stroke={ol}
      strokeWidth={5.5}
      strokeLinecap="round"
      fill="none"
    />
  );

  // Ojos cerrados: felices ^^ o dormidos ‿
  if (mood === 'happy' || mood === 'eating' || mood === 'sleeping') {
    const up = mood !== 'sleeping';
    const d = up
      ? `M${cx - rx} ${cy + 6} Q${cx} ${cy - ry * 0.9} ${cx + rx} ${cy + 6}`
      : `M${cx - rx} ${cy - 2} Q${cx} ${cy + ry * 0.7} ${cx + rx} ${cy - 2}`;
    return (
      <G>
        <Path
          d={d}
          stroke={robot ? L.iris : ol}
          strokeWidth={robot ? 8 : 6}
          strokeLinecap="round"
          fill="none"
        />
        {!up && !robot && (
          <G stroke={ol} strokeWidth={3} strokeLinecap="round">
            <Line
              x1={cx + side * rx * 0.9}
              y1={cy + 2}
              x2={cx + side * (rx + 8)}
              y2={cy + 8}
            />
          </G>
        )}
      </G>
    );
  }

  // Malita: ojos en espiral
  if (mood === 'sick') {
    let d = `M${cx} ${cy}`;
    for (let t = 0; t < Math.PI * 5; t += 0.35) {
      const r = 2 + t * 2.1;
      d += ` L${(cx + Math.cos(t) * r).toFixed(1)} ${(
        cy +
        Math.sin(t) * r * 1.1
      ).toFixed(1)}`;
    }
    return (
      <Path
        d={d}
        stroke={robot ? L.iris : '#5a4a7a'}
        strokeWidth={3.5}
        fill="none"
        strokeLinecap="round"
      />
    );
  }

  // Robot: ojos digitales que brillan
  if (robot) {
    return (
      <G>
        <Ellipse
          cx={cx + lx * 0.5}
          cy={cy + ly * 0.5}
          rx={rx + 6}
          ry={ry + 6}
          fill={L.iris}
          opacity={0.18}
        />
        {mood === 'love' ? (
          <Path
            d={HEART}
            fill="#ff7ab8"
            transform={`translate(${cx + lx * 0.5} ${
              cy + 4 + ly * 0.5
            }) scale(2.6)`}
          />
        ) : (
          <Ellipse
            cx={cx + lx * 0.5}
            cy={cy + ly * 0.5}
            rx={rx}
            ry={mood === 'sleepy' ? ry * 0.45 : ry}
            fill={L.iris}
          />
        )}
        {(mood === 'sad' || mood === 'angry') && (
          <Path
            d={`M${cx - rx - 4} ${cy - ry - 4} L${cx + rx + 4} ${
              cy - ry - 4
            } L${mood === 'sad' ? cx - side * rx : cx + side * rx} ${
              cy - ry * 0.2
            } Z`}
            fill={L.lid}
            transform={
              mood === 'angry'
                ? `scale(-1 1) translate(${-2 * cx} 0)`
                : undefined
            }
          />
        )}
      </G>
    );
  }

  // Párpado superior (sueño / tristeza / enfado) con el color de la piel
  let lid: string | null = null;
  if (mood === 'sleepy') {
    lid = `M${cx - rx - 4} ${cy - ry - 4} H${cx + rx + 4} V${cy - ry * 0.1} H${
      cx - rx - 4
    } Z`;
  } else if (mood === 'sad') {
    // más caído hacia fuera
    lid = `M${cx - rx - 4} ${cy - ry - 4} H${cx + rx + 4} L${
      cx + side * (rx + 4)
    } ${cy - ry * 0.2} L${cx - side * rx} ${cy - ry * 0.85} Z`;
  } else if (mood === 'angry') {
    // más caído hacia dentro
    lid = `M${cx - rx - 4} ${cy - ry - 4} H${cx + rx + 4} L${
      cx + side * (rx + 4)
    } ${cy - ry * 0.8} L${cx - side * rx} ${cy - ry * 0.1} Z`;
  }

  const irx = rx * (mood === 'surprised' ? 0.62 : 0.8);
  const iry = ry * (mood === 'surprised' ? 0.62 : 0.84);
  const ix = cx + lx;
  const iy = cy + ry * 0.1 + ly;
  const love = mood === 'love';

  return (
    <G>
      <Defs>
        <ClipPath id={clip}>
          <Ellipse cx={cx} cy={cy} rx={rx} ry={ry} />
        </ClipPath>
        <LinearGradient id={irisG} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={L.irisDark} />
          <Stop offset="0.55" stopColor={L.iris} />
          <Stop offset="1" stopColor="#ffffff" stopOpacity={0.9} />
        </LinearGradient>
        <RadialGradient id={`${irisG}-love`} cx="50%" cy="60%" r="60%">
          <Stop offset="0" stopColor="#ffb3d6" />
          <Stop offset="1" stopColor="#e0408a" />
        </RadialGradient>
      </Defs>
      <Ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#ffffff" />
      <G clipPath={`url(#${clip})`}>
        <Ellipse
          cx={ix}
          cy={iy}
          rx={irx}
          ry={iry}
          fill={love ? `url(#${irisG}-love)` : `url(#${irisG})`}
          stroke={love ? '#a0205a' : L.irisDark}
          strokeWidth={2}
        />
        {love ? (
          <Path
            d={HEART}
            fill="#ffffff"
            transform={`translate(${ix} ${iy + 2}) scale(${irx / 13})`}
          />
        ) : (
          <Ellipse
            cx={ix}
            cy={iy}
            rx={irx * 0.42}
            ry={iry * 0.48}
            fill="#140c12"
          />
        )}
        <Ellipse
          cx={ix}
          cy={iy + iry * 0.55}
          rx={irx * 0.6}
          ry={iry * 0.25}
          fill="#ffffff"
          opacity={0.25}
        />
        {/* brillos (fijos: así parecen vivos aunque mire a otro lado) */}
        <Ellipse
          cx={cx - rx * 0.28}
          cy={cy - ry * 0.3}
          rx={rx * 0.27}
          ry={ry * 0.3}
          fill="#ffffff"
        />
        <Circle
          cx={cx + rx * 0.3}
          cy={cy + ry * 0.26}
          r={rx * 0.12}
          fill="#ffffff"
        />
        {lid && <Path d={lid} fill={lidColor(L)} />}
      </G>
      <Ellipse
        cx={cx}
        cy={cy}
        rx={rx}
        ry={ry}
        fill="none"
        stroke={ol}
        strokeWidth={2.5}
      />
      {!lid && lash}
      {lid && (
        <Path
          d={
            mood === 'sleepy'
              ? `M${cx - rx - 3} ${cy - ry * 0.1} H${cx + rx + 3}`
              : mood === 'sad'
              ? `M${cx - side * rx} ${cy - ry * 0.85} L${
                  cx + side * (rx + 3)
                } ${cy - ry * 0.2}`
              : `M${cx - side * rx} ${cy - ry * 0.1} L${cx + side * (rx + 3)} ${
                  cy - ry * 0.8
                }`
          }
          stroke={ol}
          strokeWidth={5}
          strokeLinecap="round"
        />
      )}
      {/* pestañita exterior */}
      <Path
        d={`M${cx + side * (rx - 2)} ${cy - ry * 0.45} l${side * 9} ${-7}`}
        stroke={ol}
        strokeWidth={3.5}
        strokeLinecap="round"
      />
      {/* lágrima */}
      {mood === 'sad' && (
        <Path
          d={`M${cx + side * rx * 0.7} ${
            cy + ry + 2
          } q-6 10 0 14 q6 -4 0 -14 Z`}
          fill="#8fd4ff"
          stroke="#3a8acc"
          strokeWidth={1.5}
        />
      )}
    </G>
  );
}

const Eyes = memo(function EyesSvg(p: Omit<EyeProps, 'side'>) {
  const top = p.L.eye.y - 70;
  return (
    <Svg width={W} height={140} viewBox={`0 ${top} ${W} 140`}>
      <AnimeEye {...p} side={-1} />
      <AnimeEye {...p} side={1} />
    </Svg>
  );
});

/* ---------------- Boca ---------------- */

const Mouth = memo(function MouthSvg({
  sp,
  mood,
  open,
}: {
  sp: SpeciesId;
  mood: Mood;
  open: boolean;
}) {
  const L = LOOKS[sp];
  const y = L.mouthY;
  const robot = sp === 'robot';
  const c = robot ? L.iris : '#4a2a20';
  let el: React.ReactNode;
  if (open || mood === 'eating') {
    el = (
      <G>
        <Ellipse
          cx={160}
          cy={y + 8}
          rx={robot ? 14 : 11}
          ry={open ? 10 : 7}
          fill={robot ? L.iris : '#6a2a2a'}
          stroke={c}
          strokeWidth={2}
        />
        {!robot && (
          <Ellipse cx={160} cy={y + 13} rx={6} ry={3.5} fill="#ff8fa3" />
        )}
      </G>
    );
  } else if (mood === 'happy' || mood === 'love') {
    el = (
      <Path
        d={`M146 ${y} Q160 ${y + 22} 174 ${y} Z`}
        fill={robot ? L.iris : '#6a2a2a'}
        stroke={c}
        strokeWidth={2.5}
        strokeLinejoin="round"
      />
    );
  } else if (mood === 'sad' || mood === 'angry' || mood === 'sick') {
    el = (
      <Path
        d={`M148 ${y + 10} Q160 ${y} 172 ${y + 10}`}
        stroke={c}
        strokeWidth={3}
        fill="none"
        strokeLinecap="round"
      />
    );
  } else if (mood === 'surprised') {
    el = (
      <Ellipse
        cx={160}
        cy={y + 6}
        rx={7}
        ry={9}
        fill={robot ? L.iris : '#6a2a2a'}
        stroke={c}
        strokeWidth={2}
      />
    );
  } else if (sp === 'axolotl') {
    el = (
      <Path
        d={`M118 ${y} Q160 ${y + 18} 202 ${y}`}
        stroke={c}
        strokeWidth={3}
        fill="none"
        strokeLinecap="round"
      />
    );
  } else if (sp === 'dragon') {
    el = (
      <G>
        <Path
          d={`M140 ${y} Q160 ${y + 12} 180 ${y}`}
          stroke={c}
          strokeWidth={3}
          fill="none"
          strokeLinecap="round"
        />
        <Path
          d={`M146 ${y + 3} l3 7 l3 -6 M168 ${y + 3} l3 6 l3 -7`}
          fill="#ffffff"
          stroke={c}
          strokeWidth={1.5}
        />
      </G>
    );
  } else {
    // "ω" mona
    el = (
      <Path
        d={`M146 ${y} Q153 ${y + 9} 160 ${y} Q167 ${y + 9} 174 ${y}`}
        stroke={c}
        strokeWidth={3}
        fill="none"
        strokeLinecap="round"
      />
    );
  }
  return (
    <Svg
      style={StyleSheet.absoluteFill}
      width={W}
      height={H}
      viewBox={`0 0 ${W} ${H}`}
      pointerEvents="none"
    >
      {el}
    </Svg>
  );
});

/* ---------------- Huevo ---------------- */

function Egg({
  sp,
  progress,
  wobble,
}: {
  sp: Species;
  progress: number;
  wobble: Animated.Value;
}) {
  const rot = wobble.interpolate({
    inputRange: [-1, 1],
    outputRange: ['-12deg', '12deg'],
  });
  const cracks = [
    'M150 96 l10 16 l-8 10 l12 14',
    'M206 150 l-12 12 l10 8 l-12 14',
    'M110 170 l16 4 l-4 14 l14 4',
    'M140 238 l14 -8 l8 12 l14 -10',
  ];
  const shown = Math.floor(progress * (cracks.length + 0.99));
  return (
    <Animated.View style={{ transform: [{ rotate: rot }] }}>
      <Svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <Defs>
          <RadialGradient id="egg" cx="40%" cy="30%" r="80%">
            <Stop offset="0" stopColor="#ffffff" />
            <Stop offset="1" stopColor={sp.egg[0]} />
          </RadialGradient>
        </Defs>
        <Ellipse
          cx={160}
          cy={168}
          rx={96}
          ry={122}
          fill="url(#egg)"
          stroke="#8a7050"
          strokeWidth={3}
        />
        <G fill={sp.egg[1]} opacity={0.85}>
          <Ellipse cx={118} cy={124} rx={14} ry={11} />
          <Ellipse cx={196} cy={104} rx={10} ry={8} />
          <Ellipse cx={208} cy={206} rx={18} ry={14} />
          <Ellipse cx={124} cy={226} rx={11} ry={9} />
          <Ellipse cx={162} cy={170} rx={8} ry={7} />
          <Ellipse cx={92} cy={176} rx={7} ry={6} />
          <Ellipse cx={232} cy={150} rx={7} ry={6} />
        </G>
        <G
          stroke="#4a3020"
          strokeWidth={3}
          fill="none"
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          {cracks.slice(0, shown).map((d, k) => (
            <Path key={k} d={d} />
          ))}
        </G>
        <Ellipse
          cx={126}
          cy={100}
          rx={18}
          ry={28}
          fill="#ffffff"
          opacity={0.45}
          transform="rotate(-20 126 100)"
        />
      </Svg>
    </Animated.View>
  );
}

/* ---------------- Cara completa animada ---------------- */

type Props = {
  species: Species;
  stage: Stage;
  form: AdultForm;
  mood: Mood;
  talking: boolean;
  onPoke?: () => void;
  bg?: string;
  hat?: string | null;
  eggProgress?: number;
  /** quieta (para hacerle fotos): sin parpadeos ni movimientos */
  still?: boolean;
};

const CLOSED: Mood[] = ['happy', 'eating', 'sleeping', 'sick'];
const spring = (v: Animated.Value, toValue: number) =>
  Animated.spring(v, {
    toValue,
    friction: 5,
    tension: 80,
    useNativeDriver: true,
  });

export default function AnimeFace({
  species,
  stage,
  form,
  mood,
  talking,
  onPoke,
  hat,
  eggProgress = 0,
  still = false,
}: Props) {
  const sp = species.id;
  const L = LOOKS[sp];
  const blink = useRef(new Animated.Value(1)).current;
  const breathe = useRef(new Animated.Value(0)).current;
  const bounce = useRef(new Animated.Value(0)).current;
  const tilt = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(1)).current;
  const wobble = useRef(new Animated.Value(0)).current;
  const look = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const [lookXY, setLookXY] = useState({ x: 0, y: 0 });
  const [mouthOpen, setMouthOpen] = useState(false);

  // la mirada se anima con JS y se pinta en el SVG del iris
  useEffect(() => {
    const id = look.addListener(v => setLookXY({ x: v.x, y: v.y }));
    return () => look.removeListener(id);
  }, [look]);

  // "pop" al cambiar de emoción
  useEffect(() => {
    pop.setValue(0.9);
    spring(pop, 1).start();
    const t =
      mood === 'listening'
        ? 7
        : mood === 'thinking'
        ? -6
        : mood === 'sick'
        ? 4
        : 0;
    spring(tilt, t).start();
  }, [mood, pop, tilt]);

  // parpadeo (a veces doble)
  const closed = CLOSED.includes(mood);
  useEffect(() => {
    if (closed || stage === 'egg' || still) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const one = () =>
      Animated.sequence([
        Animated.timing(blink, {
          toValue: 0.08,
          duration: 70,
          useNativeDriver: true,
        }),
        Animated.timing(blink, {
          toValue: 1,
          duration: 110,
          useNativeDriver: true,
        }),
      ]);
    const loop = () => {
      timer = setTimeout(() => {
        if (!alive) return;
        Animated.sequence(
          Math.random() < 0.25 ? [one(), one()] : [one()],
        ).start(loop);
      }, 1800 + Math.random() * 3200);
    };
    loop();
    return () => {
      alive = false;
      clearTimeout(timer);
      blink.setValue(1);
    };
  }, [closed, stage, blink, still]);

  // mirada curiosa
  useEffect(() => {
    if (stage === 'egg' || still) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const max = L.eye.rx * 0.22;
    const move = () => {
      if (!alive) return;
      let target = { x: 0, y: 0 };
      if (mood === 'thinking') target = { x: max, y: -max };
      else if (mood === 'sad') target = { x: 0, y: max * 0.6 };
      else if (mood !== 'listening' && Math.random() < 0.6) {
        target = {
          x: (Math.random() * 2 - 1) * max,
          y: (Math.random() * 2 - 1) * max * 0.6,
        };
      }
      Animated.spring(look, {
        toValue: target,
        friction: 7,
        tension: 60,
        useNativeDriver: false,
      }).start();
      timer = setTimeout(move, 1400 + Math.random() * 2600);
    };
    move();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [mood, stage, look, L.eye.rx, still]);

  // respiración + ladeo de cabeza de vez en cuando
  useEffect(() => {
    if (still) return;
    const b = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, {
          toValue: 1,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(breathe, {
          toValue: 0,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    b.start();
    const id = setInterval(() => {
      if (Math.random() < 0.4) {
        Animated.sequence([
          spring(tilt, Math.random() < 0.5 ? -6 : 6),
          Animated.delay(900),
          spring(tilt, 0),
        ]).start();
      }
    }, 7000);
    return () => {
      b.stop();
      clearInterval(id);
    };
  }, [breathe, tilt, still]);

  // hablar: la boca se abre y cierra y da saltitos
  useEffect(() => {
    if (!talking) {
      setMouthOpen(false);
      Animated.timing(bounce, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }).start();
      return;
    }
    const id = setInterval(() => setMouthOpen(o => !o), 150);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bounce, {
          toValue: -6,
          duration: 150,
          useNativeDriver: true,
        }),
        Animated.timing(bounce, {
          toValue: 0,
          duration: 150,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => {
      clearInterval(id);
      loop.stop();
    };
  }, [talking, bounce]);

  // el huevo se tambalea más cuanto más cerca está de nacer
  useEffect(() => {
    if (stage !== 'egg') return;
    const id = setInterval(() => {
      Animated.sequence([
        Animated.timing(wobble, {
          toValue: 1,
          duration: 90,
          useNativeDriver: true,
        }),
        Animated.timing(wobble, {
          toValue: -1,
          duration: 140,
          useNativeDriver: true,
        }),
        Animated.timing(wobble, {
          toValue: 0,
          duration: 90,
          useNativeDriver: true,
        }),
      ]).start();
    }, Math.max(700, 3000 - eggProgress * 2500));
    return () => clearInterval(id);
  }, [stage, eggProgress, wobble]);

  if (stage === 'egg') {
    const tapEgg = () => {
      wobble.setValue(1);
      Animated.spring(wobble, {
        toValue: 0,
        friction: 2,
        tension: 120,
        useNativeDriver: true,
      }).start();
      onPoke?.();
    };
    return (
      <Pressable onPress={tapEgg} style={styles.wrap}>
        <Egg sp={species} progress={eggProgress} wobble={wobble} />
      </Pressable>
    );
  }

  const scale = Animated.multiply(
    pop,
    breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 1.018] }),
  );
  const glow =
    mood === 'love' || mood === 'happy' || mood === 'eating' ? 0.75 : 0.35;
  const rotate = tilt.interpolate({
    inputRange: [-10, 10],
    outputRange: ['-10deg', '10deg'],
  });

  return (
    <Pressable onPress={onPoke} style={styles.wrap}>
      <Animated.View
        style={[
          styles.box,
          {
            transform: [
              { translateY: bounce },
              { rotate },
              { scale: Animated.multiply(scale, STAGE_INFO[stage].scale) },
            ],
          },
        ]}
      >
        <Svg
          style={StyleSheet.absoluteFill}
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
        >
          <Head sp={sp} glow={glow} />
        </Svg>
        <Animated.View
          style={[
            styles.eyes,
            { top: L.eye.y - 70, transform: [{ scaleY: blink }] },
          ]}
        >
          <Eyes L={L} sp={sp} mood={mood} lx={lookXY.x} ly={lookXY.y} />
        </Animated.View>
        <Mouth sp={sp} mood={mood} open={mouthOpen} />
        {hat && (
          <Text style={[styles.hat, sp === 'robot' && styles.hatRobot]}>
            {hat}
          </Text>
        )}
        {stage === 'adult' && form === 'radiant' && (
          <>
            <Text style={[styles.deco, styles.decoL]}>✨</Text>
            <Text style={[styles.deco, styles.decoR]}>✨</Text>
          </>
        )}
        {stage === 'adult' && form === 'naughty' && (
          <Text style={[styles.deco, styles.decoR]}>💢</Text>
        )}
        {mood === 'sleeping' && <Text style={styles.zzz}>z Z z</Text>}
        {mood === 'sick' && <Text style={styles.bandage}>🩹</Text>}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center' },
  box: { width: W, height: H },
  eyes: { position: 'absolute', left: 0, width: W, height: 140 },
  hat: {
    position: 'absolute',
    top: 20,
    right: 56,
    fontSize: 54,
    transform: [{ rotate: '14deg' }],
  },
  hatRobot: { top: 18, right: 40 },
  deco: { position: 'absolute', fontSize: 26 },
  decoL: { top: 10, left: 8 },
  decoR: { top: 10, right: 8 },
  zzz: {
    position: 'absolute',
    top: 30,
    right: 10,
    color: '#b6a8ff',
    fontSize: 24,
    fontWeight: '800',
  },
  bandage: { position: 'absolute', top: 92, left: 96, fontSize: 30 },
});
