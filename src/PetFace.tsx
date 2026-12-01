/**
 * La cara de la mascota: los dibujos de referencia (src/assets/faces) con
 * los ojos y la boca animados encima.
 *
 *  - parpadeo, mirada que se mueve y destellos ✦ en los ojos
 *  - emociones: ^^ feliz, corazones, lágrimas, cejas, sueño, espirales...
 *  - la boca se abre al hablar o comer
 *  - la cabeza respira, se inclina y da saltitos
 */
import React, { memo, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  ImageSourcePropType,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, {
  ClipPath,
  Defs,
  Ellipse,
  G,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import type { Mood } from './brain';
import { EGG_SIZE, EyeGeo, FACE_GEO, FaceGeo } from './faceGeo';
import { onMotion } from './motion';
import { onFace } from './camera';
import { AdultForm, Species, SpeciesId, Stage, STAGE_INFO } from './species';

const IMAGES: Record<SpeciesId | 'egg', ImageSourcePropType> = {
  cat: require('./assets/faces/cat.png'),
  dog: require('./assets/faces/dog.png'),
  axolotl: require('./assets/faces/axolotl.png'),
  bunny: require('./assets/faces/bunny.png'),
  fox: require('./assets/faces/fox.png'),
  panda: require('./assets/faces/panda.png'),
  robot: require('./assets/faces/robot.png'),
  dragon: require('./assets/faces/dragon.png'),
  egg: require('./assets/faces/egg.png'),
};

/** Tamaño máximo de la cara en pantalla (dp) */
const BOX_W = 300;
const BOX_H = 270;

const fit = (w: number, h: number) => Math.min(BOX_W / w, BOX_H / h);

const INK = '#3a2418';
const HEART =
  'M0 6 C-10 -2 -10 -12 -4 -12 C-1 -12 0 -9 0 -8 C0 -9 1 -12 4 -12 C10 -12 10 -2 0 6 Z';

/* ---------------- Capa de expresiones (SVG encima del dibujo) ---------------- */

type OverlayProps = {
  sp: SpeciesId;
  /** escala dibujo → pantalla */
  s: number;
  g: FaceGeo;
  mood: Mood;
  blinking: boolean;
  mouthOpen: boolean;
};

const Overlay = memo(function OverlaySvg({
  sp,
  s,
  g,
  mood,
  blinking,
  mouthOpen,
}: OverlayProps) {
  const robot = sp === 'robot';
  const line = robot ? '#8dffd0' : INK;
  const closedMoods: Mood[] = [
    'happy',
    'eating',
    'sleeping',
    'sick',
    'crying',
    'dizzy',
  ];
  const closed = blinking || closedMoods.includes(mood);

  const eye = (e: EyeGeo, i: 0 | 1) => {
    const side = i === 0 ? -1 : 1; // -1 izquierdo, 1 derecho (hacia fuera)
    const { cx, cy, rx, ry } = e;
    const patch = (clipTop = false) => (
      <Ellipse
        cx={cx}
        cy={cy}
        rx={rx * 1.32}
        ry={ry * 1.32}
        fill={`url(#lid${i}-${sp})`}
        clipPath={clipTop ? `url(#top${i}-${sp})` : undefined}
      />
    );
    const w = Math.max(3, rx * 0.17);
    let el: React.ReactNode = null;

    if (!blinking && mood === 'dizzy') {
      // mareado: se tapa el ojo; la espiral que gira va en otra capa (DizzyEye)
      el = patch();
    } else if (closed && !blinking && mood === 'crying') {
      // llorando: ojos > < y ríos de lágrimas
      const d = `M${cx + side * rx * 0.55} ${cy - ry * 0.38} L${
        cx - side * rx * 0.45
      } ${cy} L${cx + side * rx * 0.55} ${cy + ry * 0.38}`;
      el = (
        <G>
          {patch()}
          <Path
            d={d}
            stroke={line}
            strokeWidth={w}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Rect
            x={cx + side * rx * 0.5 - rx * 0.16}
            y={cy + ry * 0.35}
            width={rx * 0.32}
            height={ry * 1.6}
            rx={rx * 0.16}
            fill="#8fd4ff"
            opacity={0.85}
          />
        </G>
      );
    } else if (closed) {
      const happy = !blinking && (mood === 'happy' || mood === 'eating');
      if (!blinking && mood === 'sick') {
        let d = `M${cx} ${cy}`;
        for (let t = 0; t < Math.PI * 5; t += 0.3) {
          const r = (t / (Math.PI * 5)) * rx * 0.9;
          d += ` L${(cx + Math.cos(t) * r).toFixed(1)} ${(
            cy +
            Math.sin(t) * r
          ).toFixed(1)}`;
        }
        el = (
          <G>
            {patch()}
            <Path
              d={d}
              stroke={robot ? line : '#6a4a9a'}
              strokeWidth={w * 0.6}
              fill="none"
              strokeLinecap="round"
            />
          </G>
        );
      } else {
        const d = happy
          ? `M${cx - rx * 0.8} ${cy + ry * 0.2} Q${cx} ${cy - ry * 0.95} ${
              cx + rx * 0.8
            } ${cy + ry * 0.2}`
          : `M${cx - rx * 0.8} ${cy - ry * 0.05} Q${cx} ${cy + ry * 0.7} ${
              cx + rx * 0.8
            } ${cy - ry * 0.05}`;
        el = (
          <G>
            {patch()}
            <Path
              d={d}
              stroke={line}
              strokeWidth={w}
              fill="none"
              strokeLinecap="round"
            />
            {!happy && !robot && (
              <Path
                d={`M${cx + side * rx * 0.78} ${cy} l${side * rx * 0.25} ${
                  ry * 0.12
                }`}
                stroke={line}
                strokeWidth={w * 0.6}
                strokeLinecap="round"
              />
            )}
          </G>
        );
      }
    } else if (mood === 'sleepy') {
      el = (
        <G>
          {patch(true)}
          <Path
            d={`M${cx - rx * 1.02} ${cy - ry * 0.05} Q${cx} ${cy + ry * 0.12} ${
              cx + rx * 1.02
            } ${cy - ry * 0.05}`}
            stroke={line}
            strokeWidth={w}
            fill="none"
            strokeLinecap="round"
          />
        </G>
      );
    } else if (mood === 'love') {
      el = (
        <G
          transform={`translate(${cx} ${cy + ry * 0.12}) scale(${
            (rx * 0.95) / 11
          })`}
        >
          <Path d={HEART} fill="#ff5a9e" stroke="#c2185b" strokeWidth={0.8} />
          <Ellipse
            cx={-3.5}
            cy={-6.5}
            rx={2.2}
            ry={1.6}
            fill="#ffffff"
            opacity={0.9}
          />
        </G>
      );
    }

    // cejas para tristeza y enfado
    let brow: React.ReactNode = null;
    if (mood === 'sad' || mood === 'angry') {
      const innerX = cx - side * rx * 0.65;
      const outerX = cx + side * rx * 0.7;
      const yIn = cy - ry * (mood === 'sad' ? 1.55 : 1.1);
      const yOut = cy - ry * (mood === 'sad' ? 1.2 : 1.55);
      brow = (
        <Path
          d={`M${innerX} ${yIn} L${outerX} ${yOut}`}
          stroke={robot ? line : INK}
          strokeWidth={w * 0.8}
          strokeLinecap="round"
          opacity={0.85}
        />
      );
    }
    // lágrima
    const tear =
      mood === 'sad' ? (
        <Path
          d={`M${cx + side * rx * 0.75} ${cy + ry * 0.85} q${-rx * 0.2} ${
            ry * 0.35
          } 0 ${ry * 0.45} q${rx * 0.2} ${-ry * 0.1} 0 ${-ry * 0.45} Z`}
          fill="#9fdcff"
          stroke="#3a8acc"
          strokeWidth={1}
        />
      ) : null;

    return (
      <G key={i}>
        {el}
        {brow}
        {tear}
      </G>
    );
  };

  // Boca
  const m = g.mouth;
  const mouthPatch = (
    <Ellipse
      cx={m.x}
      cy={m.y}
      rx={m.w * 1.35}
      ry={m.w * 0.85}
      fill={`url(#muzzle-${sp})`}
    />
  );
  let mouth: React.ReactNode = null;
  const mc = robot ? line : '#5a2020';
  if (mouthOpen || mood === 'eating' || mood === 'crying') {
    mouth = (
      <G>
        {mouthPatch}
        <Ellipse
          cx={m.x}
          cy={m.y + m.w * 0.1}
          rx={m.w * 0.5}
          ry={m.w * (mouthOpen ? 0.45 : 0.3)}
          fill={robot ? line : '#7a2a2a'}
        />
        {!robot && (
          <Ellipse
            cx={m.x}
            cy={m.y + m.w * 0.32}
            rx={m.w * 0.28}
            ry={m.w * 0.14}
            fill="#ff8fa3"
          />
        )}
      </G>
    );
  } else if (mood === 'happy' || mood === 'love') {
    mouth = (
      <G>
        {mouthPatch}
        <Path
          d={`M${m.x - m.w * 0.7} ${m.y - m.w * 0.15} Q${m.x} ${
            m.y + m.w * 0.9
          } ${m.x + m.w * 0.7} ${m.y - m.w * 0.15} Z`}
          fill={robot ? line : '#7a2a2a'}
        />
        {!robot && (
          <Ellipse
            cx={m.x}
            cy={m.y + m.w * 0.35}
            rx={m.w * 0.3}
            ry={m.w * 0.14}
            fill="#ff8fa3"
          />
        )}
      </G>
    );
  } else if (mood === 'sad' || mood === 'angry' || mood === 'sick') {
    mouth = (
      <G>
        {mouthPatch}
        <Path
          d={`M${m.x - m.w * 0.6} ${m.y + m.w * 0.25} Q${m.x} ${
            m.y - m.w * 0.35
          } ${m.x + m.w * 0.6} ${m.y + m.w * 0.25}`}
          stroke={mc}
          strokeWidth={Math.max(2.5, m.w * 0.13)}
          fill="none"
          strokeLinecap="round"
        />
      </G>
    );
  } else if (mood === 'dizzy') {
    // boca en zigzag ondulado
    let d = `M${m.x - m.w * 0.7} ${m.y + m.w * 0.1}`;
    for (let k = 1; k <= 4; k++) {
      d += ` Q${m.x - m.w * 0.7 + m.w * 0.35 * (k - 0.5)} ${
        m.y + m.w * (k % 2 ? -0.25 : 0.45)
      } ${m.x - m.w * 0.7 + m.w * 0.35 * k} ${m.y + m.w * 0.1}`;
    }
    mouth = (
      <G>
        {mouthPatch}
        <Path
          d={d}
          stroke={mc}
          strokeWidth={Math.max(2.5, m.w * 0.12)}
          fill="none"
          strokeLinecap="round"
        />
      </G>
    );
  } else if (mood === 'surprised') {
    mouth = (
      <G>
        {mouthPatch}
        <Ellipse
          cx={m.x}
          cy={m.y + m.w * 0.05}
          rx={m.w * 0.28}
          ry={m.w * 0.36}
          fill={robot ? line : '#7a2a2a'}
        />
      </G>
    );
  }

  const blush = mood === 'happy' || mood === 'love' || mood === 'eating';
  return (
    <Svg
      style={styles.layer}
      width={g.w * s}
      height={g.h * s}
      viewBox={`0 0 ${g.w} ${g.h}`}
      pointerEvents="none"
    >
      <Defs>
        {g.eyes.map((e, i) => (
          <RadialGradient
            key={i}
            id={`lid${i}-${sp}`}
            cx="50%"
            cy="50%"
            r="50%"
          >
            <Stop offset="0" stopColor={g.lid[i]} stopOpacity={1} />
            <Stop offset="0.86" stopColor={g.lid[i]} stopOpacity={1} />
            <Stop offset="1" stopColor={g.lid[i]} stopOpacity={0} />
          </RadialGradient>
        ))}
        {g.eyes.map((e, i) => (
          <ClipPath key={`c${i}`} id={`top${i}-${sp}`}>
            <Rect
              x={e.cx - e.rx * 1.6}
              y={e.cy - e.ry * 1.3}
              width={e.rx * 3.2}
              height={e.ry * 1.25}
            />
          </ClipPath>
        ))}
        <RadialGradient id={`muzzle-${sp}`} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={g.muzzle} stopOpacity={1} />
          <Stop offset="0.7" stopColor={g.muzzle} stopOpacity={1} />
          <Stop offset="1" stopColor={g.muzzle} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      {blush && !robot && (
        <G opacity={0.55}>
          {g.eyes.map((e, i) => (
            <Ellipse
              key={i}
              cx={e.cx + (i === 0 ? -1 : 1) * e.rx * 0.35}
              cy={e.cy + e.ry * 1.35}
              rx={e.rx * 0.6}
              ry={e.ry * 0.28}
              fill="#ff7fa8"
            />
          ))}
        </G>
      )}
      {mouth}
      {eye(g.eyes[0], 0)}
      {eye(g.eyes[1], 1)}
    </Svg>
  );
});

/* ---------------- Iris que mira (recorte del propio dibujo) ---------------- */

function LookingEye({
  e,
  s,
  src,
  g,
  look,
}: {
  e: EyeGeo;
  s: number;
  src: ImageSourcePropType;
  g: FaceGeo;
  look: Animated.ValueXY;
}) {
  // solo el interior del ojo se desplaza (así no se ve la costura)
  const r = Math.min(e.rx, e.ry) * 0.8;
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: (e.cx - r) * s,
        top: (e.cy - r) * s,
        width: 2 * r * s,
        height: 2 * r * s,
        borderRadius: r * s,
        overflow: 'hidden',
      }}
    >
      <Animated.Image
        source={src}
        style={{
          position: 'absolute',
          left: -(e.cx - r) * s,
          top: -(e.cy - r) * s,
          width: g.w * s,
          height: g.h * s,
          transform: [
            { translateX: Animated.multiply(look.x, e.rx * s) },
            { translateY: Animated.multiply(look.y, e.ry * s) },
          ],
        }}
      />
    </View>
  );
}

/** Destello ✦ que aparece y desaparece en el ojo */
/** Ojo de mareado: una espiral que da vueltas (@_@) */
function DizzyEye({
  e,
  s,
  color,
  dir,
}: {
  e: EyeGeo;
  s: number;
  color: string;
  dir: 1 | -1;
}) {
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 900,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [spin]);
  const r = Math.max(e.rx, e.ry) * s;
  const size = r * 2;
  const turns = 3;
  let d = `M${r} ${r}`;
  for (let t = 0; t <= Math.PI * 2 * turns; t += 0.25) {
    const rr = (t / (Math.PI * 2 * turns)) * r * 0.92;
    d += ` L${(r + Math.cos(t) * rr).toFixed(1)} ${(
      r +
      Math.sin(t) * rr
    ).toFixed(1)}`;
  }
  const rotate = spin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', `${dir * 360}deg`],
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: e.cx * s - r,
        top: e.cy * s - r,
        width: size,
        height: size,
        transform: [{ rotate }],
      }}
    >
      <Svg width={size} height={size}>
        <Path
          d={d}
          stroke={color}
          strokeWidth={Math.max(2.5, r * 0.13)}
          fill="none"
          strokeLinecap="round"
        />
      </Svg>
    </Animated.View>
  );
}

function Twinkle({
  x,
  y,
  size,
  delay,
}: {
  x: number;
  y: number;
  size: number;
  delay: number;
}) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(v, {
          toValue: 1,
          duration: 260,
          useNativeDriver: true,
        }),
        Animated.timing(v, {
          toValue: 0,
          duration: 320,
          useNativeDriver: true,
        }),
        Animated.delay(3600),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v, delay]);
  return (
    <Animated.Text
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: x - size / 2,
        top: y - size / 2,
        fontSize: size,
        lineHeight: size * 1.1,
        color: '#ffffff',
        opacity: v,
        transform: [{ scale: v }, { rotate: '15deg' }],
        textShadowColor: '#ffffffaa',
        textShadowRadius: 4,
      }}
    >
      ✦
    </Animated.Text>
  );
}

/* ---------------- Huevo ---------------- */

function Egg({
  progress,
  wobble,
  size = 1,
}: {
  progress: number;
  wobble: Animated.Value;
  size?: number;
}) {
  const s = fit(EGG_SIZE.w, EGG_SIZE.h) * size;
  const rot = wobble.interpolate({
    inputRange: [-1, 1],
    outputRange: ['-12deg', '12deg'],
  });
  const cracks = [
    'M70 150 l12 8 l-6 12 l14 8',
    'M150 190 l-10 10 l10 8 l-12 12',
    'M95 85 l10 10 l-4 12',
    'M120 235 l12 -8 l8 10 l12 -8',
  ];
  const shown = Math.floor(progress * (cracks.length + 0.99));
  return (
    <Animated.View
      style={{
        width: EGG_SIZE.w * s,
        height: EGG_SIZE.h * s,
        transform: [{ rotate: rot }],
      }}
    >
      <Image
        source={IMAGES.egg}
        style={[
          styles.layer,
          { width: EGG_SIZE.w * s, height: EGG_SIZE.h * s },
        ]}
        resizeMode="stretch"
      />
      <Svg
        style={styles.layer}
        width={EGG_SIZE.w * s}
        height={EGG_SIZE.h * s}
        viewBox={`0 0 ${EGG_SIZE.w} ${EGG_SIZE.h}`}
      >
        <G
          stroke="#4a3020"
          strokeWidth={2.5}
          fill="none"
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          {cracks.slice(0, shown).map((d, k) => (
            <Path key={k} d={d} />
          ))}
        </G>
      </Svg>
    </Animated.View>
  );
}

/* ---------------- Cara completa ---------------- */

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
  /** tamaño relativo (1 = normal) */
  size?: number;
  /** caricia: deslizar el dedo por la cara */
  onPet?: () => void;
  /** mantener el dedo: los ojos lo siguen (true al empezar, false al soltar) */
  onHold?: (holding: boolean) => void;
  /** doble toque: salta y choca esos cinco */
  onDoubleTap?: () => void;
  /** pellizco con dos dedos (cuánto se estiró, 0..0.5) */
  onPinch?: (amount: number) => void;
  /** reacciona a la inclinación del móvil (solo la mascota principal) */
  motion?: boolean;
};

/** cuánto se mueven los ojos al seguir el dedo (fracción del radio) */
const FOLLOW = 0.26;

const CLOSED: Mood[] = [
  'happy',
  'eating',
  'sleeping',
  'sick',
  'crying',
  'dizzy',
];
const spring = (v: Animated.Value, toValue: number) =>
  Animated.spring(v, {
    toValue,
    friction: 5,
    tension: 80,
    useNativeDriver: true,
  });

/** Dónde va el sombrero de la tienda (fracción del dibujo) */
const HAT_POS: Record<SpeciesId, { x: number; y: number; rot: number }> = {
  cat: { x: 0.5, y: 0.08, rot: -8 },
  dog: { x: 0.62, y: 0.02, rot: 12 },
  axolotl: { x: 0.52, y: 0.1, rot: -6 },
  bunny: { x: 0.5, y: 0.3, rot: 0 },
  fox: { x: 0.2, y: 0.2, rot: -18 }, // ya lleva corona en el centro
  panda: { x: 0.5, y: 0.06, rot: 8 },
  robot: { x: 0.25, y: 0.16, rot: -14 }, // ya lleva chistera a la derecha
  dragon: { x: 0.5, y: 0.0, rot: 6 },
};

export default function PetFace({
  species,
  stage,
  form,
  mood,
  talking,
  onPoke,
  hat,
  eggProgress = 0,
  still = false,
  size = 1,
  onPet,
  onHold,
  onDoubleTap,
  onPinch,
  motion = false,
}: Props) {
  const sp = species.id;
  const g = FACE_GEO[sp];
  const src = IMAGES[sp];
  const s = (g ? fit(g.w, g.h) : 1) * size;

  const breathe = useRef(new Animated.Value(0)).current;
  const bounce = useRef(new Animated.Value(0)).current;
  const tilt = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(1)).current;
  const wobble = useRef(new Animated.Value(0)).current;
  const look = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const lean = useRef(new Animated.Value(0)).current;
  const hop = useRef(new Animated.Value(0)).current;
  const stretch = useRef(new Animated.Value(1)).current;
  const gravity = useRef({ x: 0, y: 0 });
  /** dónde te ve la cámara (si está activada) */
  const seen = useRef<{ x: number; y: number; at: number } | null>(null);
  const following = useRef(false);
  const boxRef = useRef<React.ComponentRef<typeof View>>(null);
  const [blinking, setBlinking] = useState(false);
  const [mouthOpen, setMouthOpen] = useState(false);
  const closed = CLOSED.includes(mood);

  // "pop" e inclinación al cambiar de emoción
  useEffect(() => {
    pop.setValue(0.92);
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
  useEffect(() => {
    if (closed || stage === 'egg' || still) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const blinkOnce = (then: () => void) => {
      setBlinking(true);
      timer = setTimeout(() => {
        setBlinking(false);
        timer = setTimeout(then, 140);
      }, 120);
    };
    const loop = () => {
      timer = setTimeout(() => {
        if (!alive) return;
        if (Math.random() < 0.25) blinkOnce(() => alive && blinkOnce(loop));
        else blinkOnce(loop);
      }, 1800 + Math.random() * 3200);
    };
    loop();
    return () => {
      alive = false;
      clearTimeout(timer);
      setBlinking(false);
    };
  }, [closed, stage, still]);

  // mirada (fracción del radio del ojo; muy sutil)
  useEffect(() => {
    if (stage === 'egg' || still) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const max = 0.09;
    const move = () => {
      if (!alive) return;
      if (following.current) {
        timer = setTimeout(move, 800);
        return;
      }
      let target = { x: 0, y: 0 };
      const gv = gravity.current;
      const me = seen.current;
      if (me && Date.now() - me.at < 2500) {
        // te está viendo: te mira a ti
        target = { x: me.x * 0.2, y: me.y * 0.14 };
      } else if (Math.abs(gv.x) > 0.2 || Math.abs(gv.y) > 0.35) {
        // móvil inclinado: los ojos se van hacia abajo
        target = { x: gv.x * 0.16, y: gv.y * 0.1 };
      } else if (mood === 'thinking') target = { x: max, y: -max };
      else if (mood === 'sad') target = { x: 0, y: max * 0.7 };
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
        useNativeDriver: true,
      }).start();
      timer = setTimeout(move, 1400 + Math.random() * 2600);
    };
    move();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [mood, stage, look, still]);

  // inclinar el móvil: la cabeza se queda "derecha" y los ojos ruedan
  useEffect(() => {
    if (!motion || still || stage === 'egg') return;
    let wasTilted = false;
    const off = onMotion(ev => {
      if (ev.type !== 'tilt') return;
      gravity.current = { x: ev.x, y: ev.y };
      Animated.spring(lean, {
        toValue: -ev.x * 9,
        friction: 6,
        tension: 50,
        useNativeDriver: true,
      }).start();
      const tilted = Math.abs(ev.x) > 0.2 || Math.abs(ev.y) > 0.35;
      const watching = seen.current && Date.now() - seen.current.at < 2500;
      if (!following.current && !watching && (tilted || wasTilted)) {
        Animated.spring(look, {
          toValue: tilted ? { x: ev.x * 0.16, y: ev.y * 0.1 } : { x: 0, y: 0 },
          friction: 7,
          tension: 60,
          useNativeDriver: true,
        }).start();
      }
      wasTilted = tilted;
    });
    const offFace = onFace(f => {
      if (!f.present) {
        seen.current = null;
        return;
      }
      // la cámara está encima de la pantalla: normalmente sales algo abajo
      const me = { x: f.x, y: f.y - 0.15, at: Date.now() };
      seen.current = me;
      if (following.current) return;
      Animated.spring(look, {
        toValue: { x: me.x * 0.2, y: me.y * 0.14 },
        friction: 7,
        tension: 50,
        useNativeDriver: true,
      }).start();
    });
    return () => {
      off();
      offFace();
      gravity.current = { x: 0, y: 0 };
      seen.current = null;
      lean.setValue(0);
    };
  }, [motion, still, stage, lean, look]);

  // mareado: la cabeza se bambolea
  useEffect(() => {
    if (mood !== 'dizzy' || still) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(tilt, {
          toValue: 9,
          duration: 380,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(tilt, {
          toValue: -9,
          duration: 380,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      spring(tilt, 0).start();
    };
  }, [mood, still, tilt]);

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
    if (stage !== 'egg' || still) return;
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
  }, [stage, eggProgress, wobble, still]);

  /*
   * ---- Gestos ----
   * - el dedo encima: los ojos (y un poco la cabeza) lo siguen, también al arrastrar
   * - toque = cosquillas; doble toque = salto y choca esos cinco
   * - deslizar = caricia; mantener quieto = te mira atenta
   * - pellizco con dos dedos = estirarle los mofletes
   */
  const cb = useRef({ onPoke, onPet, onHold, onDoubleTap, onPinch });
  cb.current = { onPoke, onPet, onHold, onDoubleTap, onPinch };
  const touch = useRef({
    start: 0,
    path: 0,
    x: 0,
    y: 0,
    lastPet: 0,
    holding: false,
    timer: undefined as ReturnType<typeof setTimeout> | undefined,
    box: { x: 0, y: 0, w: 1, h: 1 },
    measured: false,
    pinch0: 0,
    pinched: 0,
    taps: 0,
    tapTimer: undefined as ReturnType<typeof setTimeout> | undefined,
  });
  const aim = (px: number, py: number) => {
    const t = touch.current;
    if (!t.measured) return;
    const b = t.box;
    const nx = Math.max(-1, Math.min(1, (px - (b.x + b.w / 2)) / (b.w / 2)));
    const ny = Math.max(-1, Math.min(1, (py - (b.y + b.h / 2)) / (b.h / 2)));
    look.setValue({ x: nx * FOLLOW, y: ny * FOLLOW });
  };
  const flushTaps = () => {
    const t = touch.current;
    clearTimeout(t.tapTimer);
    const n = t.taps;
    t.taps = 0;
    if (n === 2) {
      hopNow();
      cb.current.onDoubleTap?.();
    } else for (let i = 0; i < n; i++) cb.current.onPoke?.();
  };
  const tapped = () => {
    const t = touch.current;
    t.taps += 1;
    clearTimeout(t.tapTimer);
    if (t.taps >= 3) {
      // muchos toques seguidos: no es doble toque, son toquecitos
      for (let i = 0; i < t.taps; i++) cb.current.onPoke?.();
      t.taps = 0;
      return;
    }
    t.tapTimer = setTimeout(flushTaps, 260);
  };
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: e => {
        const t = touch.current;
        t.start = Date.now();
        t.path = 0;
        t.pinch0 = 0;
        t.pinched = 0;
        t.holding = false;
        t.x = e.nativeEvent.pageX;
        t.y = e.nativeEvent.pageY;
        following.current = true;
        boxRef.current?.measure((_x, _y, w, h, px, py) => {
          t.box = { x: px, y: py, w, h };
          t.measured = w > 0;
          if (following.current) aim(t.x, t.y);
        });
        aim(t.x, t.y);
        t.timer = setTimeout(() => {
          t.holding = true;
          cb.current.onHold?.(true);
        }, 450);
      },
      onPanResponderMove: e => {
        const t = touch.current;
        const ts = e.nativeEvent.touches;
        if (ts && ts.length >= 2) {
          // pellizco: estirar los mofletes
          clearTimeout(t.timer);
          const d = Math.hypot(
            ts[0].pageX - ts[1].pageX,
            ts[0].pageY - ts[1].pageY,
          );
          if (!t.pinch0) t.pinch0 = d || 1;
          const k = Math.max(0.75, Math.min(1.5, d / t.pinch0));
          t.pinched = Math.max(t.pinched, Math.abs(k - 1));
          t.path = 999; // ya no cuenta como toque
          stretch.setValue(k);
          return;
        }
        const { pageX, pageY } = e.nativeEvent;
        t.path += Math.hypot(pageX - t.x, pageY - t.y);
        t.x = pageX;
        t.y = pageY;
        aim(pageX, pageY);
        if (t.holding || t.pinch0) return;
        if (t.path > 20) clearTimeout(t.timer); // se mueve: es una caricia
        if (t.path > 60 && Date.now() - t.lastPet > 700) {
          t.lastPet = Date.now();
          t.path = 0;
          cb.current.onPet?.();
        }
      },
      onPanResponderRelease: () => endTouch(true),
      onPanResponderTerminate: () => endTouch(false),
    }),
  ).current;
  function endTouch(released: boolean) {
    const t = touch.current;
    clearTimeout(t.timer);
    following.current = false;
    Animated.spring(look, {
      toValue: { x: 0, y: 0 },
      friction: 6,
      useNativeDriver: true,
    }).start();
    if (t.pinch0) {
      // ¡boing! vuelve a su sitio
      Animated.spring(stretch, {
        toValue: 1,
        friction: 3,
        tension: 140,
        useNativeDriver: true,
      }).start();
      if (t.pinched > 0.12) cb.current.onPinch?.(t.pinched);
      t.pinch0 = 0;
      return;
    }
    if (t.holding) {
      t.holding = false;
      cb.current.onHold?.(false);
    } else if (released && Date.now() - t.start < 350 && t.path < 15) {
      tapped();
    }
  }
  function hopNow() {
    hop.setValue(0);
    Animated.sequence([
      Animated.timing(hop, {
        toValue: -46 * size,
        duration: 170,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.spring(hop, {
        toValue: 0,
        friction: 4,
        tension: 120,
        useNativeDriver: true,
      }),
    ]).start();
  }
  useEffect(
    () => () => {
      clearTimeout(touch.current.timer);
      clearTimeout(touch.current.tapTimer);
    },
    [],
  );

  if (stage === 'egg' || !g) {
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
      <Pressable
        onPress={tapEgg}
        style={[styles.wrap, { minHeight: BOX_H * size }]}
      >
        <Egg progress={eggProgress} wobble={wobble} size={size} />
      </Pressable>
    );
  }

  const scale = Animated.multiply(
    pop,
    breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 1.018] }),
  );
  const rotate = Animated.add(tilt, lean).interpolate({
    inputRange: [-20, 20],
    outputRange: ['-20deg', '20deg'],
  });
  const eyesOpen = !blinking && !closed && mood !== 'love' && mood !== 'sleepy';

  const hp = HAT_POS[sp];

  return (
    <View
      ref={boxRef}
      collapsable={false}
      {...(still ? {} : pan.panHandlers)}
      style={[styles.wrap, { minHeight: BOX_H * size }]}
    >
      <Animated.View
        style={{
          width: g.w * s,
          height: g.h * s,
          transform: [
            { translateY: Animated.add(bounce, hop) },
            // la cabeza se gira un poquito hacia donde mira
            { translateX: Animated.multiply(look.x, 70 * size) },
            { rotate },
            { scaleX: stretch },
            {
              scaleY: stretch.interpolate({
                inputRange: [0.75, 1, 1.5],
                outputRange: [1.12, 1, 0.86],
              }),
            },
            { scale: Animated.multiply(scale, STAGE_INFO[stage].scale) },
          ],
        }}
      >
        {/* tamaño explícito: imagen y capa animada miden exactamente lo mismo */}
        <Image
          source={src}
          style={[styles.layer, { width: g.w * s, height: g.h * s }]}
          resizeMode="stretch"
        />
        {eyesOpen &&
          g.eyes.map((e, i) => (
            <LookingEye key={i} e={e} s={s} src={src} g={g} look={look} />
          ))}
        <Overlay
          s={s}
          sp={sp}
          g={g}
          mood={mood}
          blinking={blinking}
          mouthOpen={mouthOpen}
        />
        {eyesOpen &&
          !still &&
          g.eyes.map((e, i) => (
            <Twinkle
              key={i}
              x={(e.cx + e.rx * 0.35) * s}
              y={(e.cy - e.ry * 0.45) * s}
              size={e.rx * s * 0.55}
              delay={i * 1700 + 600}
            />
          ))}
        {mood === 'dizzy' &&
          g.eyes.map((e, i) => (
            <DizzyEye
              key={`dz${i}`}
              e={e}
              s={s}
              color={
                sp === 'robot'
                  ? '#8dffd0'
                  : sp === 'panda'
                  ? '#d9ccff'
                  : '#6a3fb0'
              }
              dir={i === 0 ? 1 : -1}
            />
          ))}
        {hat && (
          <Text
            style={[
              styles.hat,
              {
                left: hp.x * g.w * s - 28 * size,
                top: hp.y * g.h * s - 30 * size,
                fontSize: 50 * size,
                transform: [{ rotate: `${hp.rot}deg` }],
              },
            ]}
          >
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
        {mood === 'angry' && (
          <Text style={[styles.deco, styles.decoR]}>💢</Text>
        )}
        {mood === 'sleeping' && <Text style={styles.zzz}>z Z z</Text>}
        {mood === 'sick' && <Text style={styles.bandage}>🩹</Text>}
        {mood === 'thinking' && (
          <Text style={[styles.deco, styles.decoR]}>💭</Text>
        )}
        {mood === 'surprised' && (
          <Text style={[styles.deco, styles.decoL]}>❗</Text>
        )}
        {mood === 'dizzy' && (
          <>
            <Text style={[styles.deco, styles.decoL]}>💫</Text>
            <Text style={[styles.deco, styles.decoR]}>⭐</Text>
          </>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', left: 0, top: 0 },
  wrap: { alignItems: 'center', justifyContent: 'center', minHeight: BOX_H },
  hat: { position: 'absolute', fontSize: 50 },
  deco: { position: 'absolute', fontSize: 26 },
  decoL: { top: 0, left: 0 },
  decoR: { top: 0, right: 0 },
  zzz: {
    position: 'absolute',
    top: 0,
    right: 0,
    color: '#b6a8ff',
    fontSize: 24,
    fontWeight: '800',
  },
  bandage: { position: 'absolute', top: '18%', left: '22%', fontSize: 30 },
});
