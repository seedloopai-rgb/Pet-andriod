/**
 * Ojos de la cibermascota: brillantes, con destellos, parpadeo, mirada
 * curiosa y un montón de emociones (feliz ^^, triste, enfado, sueño,
 * sorpresa, amor con corazones, pensando, escuchando, malita, dormida
 * y comiendo).
 */
import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Mood } from './brain';

export const BG = '#0b0f1a';
const EYE_W = 96;
const EYE_H = 128;
const GAP = 46;

const PALETTE: Record<Mood, string> = {
  neutral: '#5ef2ff',
  happy: '#7dffb3',
  sad: '#6aa8ff',
  surprised: '#ffe066',
  love: '#ff7ab8',
  sleepy: '#9b8cff',
  angry: '#ff6b6b',
  thinking: '#5ef2ff',
  listening: '#b8f7ff',
  sick: '#b5d96b',
  sleeping: '#9b8cff',
  eating: '#7dffb3',
  crying: '#6aa8ff',
  dizzy: '#ffb86b',
};

type LidShape = { lower: number; upper: number; tilt: number; scale: number };

// lower: cuánto sube el párpado inferior (ojos ^^)
// upper: cuánto baja el párpado superior; tilt: inclinación (grados, ojo izq.)
const SHAPES: Record<Mood, LidShape> = {
  neutral: { lower: 0, upper: 0, tilt: 0, scale: 1 },
  happy: { lower: 0.5, upper: 0, tilt: 0, scale: 1 },
  sad: { lower: 0, upper: 0.38, tilt: -18, scale: 0.95 },
  surprised: { lower: 0, upper: 0, tilt: 0, scale: 1.14 },
  love: { lower: 0, upper: 0, tilt: 0, scale: 1 },
  sleepy: { lower: 0.12, upper: 0.55, tilt: 0, scale: 1 },
  angry: { lower: 0.1, upper: 0.4, tilt: 22, scale: 1 },
  thinking: { lower: 0.15, upper: 0.1, tilt: 0, scale: 0.96 },
  listening: { lower: 0, upper: 0, tilt: 0, scale: 1.08 },
  sick: { lower: 0.12, upper: 0.42, tilt: -12, scale: 0.92 },
  // casi cerrados: solo queda una rayita curva ‿
  sleeping: { lower: 0.36, upper: 0.6, tilt: 0, scale: 1 },
  eating: { lower: 0.5, upper: 0, tilt: 0, scale: 1.02 },
  crying: { lower: 0.3, upper: 0.45, tilt: -18, scale: 0.95 },
  dizzy: { lower: 0.2, upper: 0.2, tilt: 10, scale: 0.9 },
};

const ease = Easing.bezier(0.4, 0, 0.2, 1);
const anim = (v: Animated.Value, toValue: number, duration = 260) =>
  Animated.timing(v, {
    toValue,
    duration,
    easing: ease,
    useNativeDriver: true,
  });

function Heart({ color, size }: { color: string; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        fill={color}
        d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
      />
    </Svg>
  );
}

type EyeProps = {
  side: 'left' | 'right';
  mood: Mood;
  color: string;
  blink: Animated.Value;
  lower: Animated.Value;
  upper: Animated.Value;
  scale: Animated.Value;
  loveOn: Animated.Value;
  pulse: Animated.Value;
  bg: string;
};

function Eye({
  side,
  mood,
  color,
  blink,
  lower,
  upper,
  scale,
  loveOn,
  pulse,
  bg,
}: EyeProps) {
  const tilt = SHAPES[mood].tilt * (side === 'left' ? 1 : -1);
  const eyeOpacity = loveOn.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0],
  });
  const lowerY = lower.interpolate({
    inputRange: [0, 1],
    outputRange: [EYE_H * 0.5, -EYE_H * 0.5],
  });
  const upperY = upper.interpolate({
    inputRange: [0, 1],
    outputRange: [-EYE_H, 0],
  });
  const heartScale = Animated.multiply(loveOn, pulse);

  return (
    <Animated.View style={{ transform: [{ scale }, { scaleY: blink }] }}>
      <Animated.View
        style={[styles.eye, { backgroundColor: color, opacity: eyeOpacity }]}
      >
        {/* destellos */}
        <View style={[styles.sparkle, styles.sparkleBig]} />
        <View style={[styles.sparkle, styles.sparkleSmall]} />
        {/* párpado inferior redondo → ojos felices ^^ */}
        <Animated.View
          style={[
            styles.lowerLid,
            { backgroundColor: bg, transform: [{ translateY: lowerY }] },
          ]}
        />
        {/* párpado superior inclinado → triste / enfado / sueño */}
        <Animated.View
          style={[
            styles.upperLid,
            {
              backgroundColor: bg,
              transform: [{ translateY: upperY }, { rotate: `${tilt}deg` }],
            },
          ]}
        />
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.heart,
          { opacity: loveOn, transform: [{ scale: heartScale }] },
        ]}
      >
        <Heart color={color} size={EYE_W * 1.25} />
      </Animated.View>
    </Animated.View>
  );
}

type Props = {
  mood: Mood;
  talking: boolean;
  onPoke?: () => void;
  /** Color de fondo detrás de los ojos (los párpados lo usan) */
  bg?: string;
};

export default function Eyes({ mood, talking, onPoke, bg = BG }: Props) {
  const blink = useRef(new Animated.Value(1)).current;
  const lower = useRef(new Animated.Value(0)).current;
  const upper = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const loveOn = useRef(new Animated.Value(0)).current;
  const blush = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(1)).current;
  const look = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const bounce = useRef(new Animated.Value(0)).current;
  const breathe = useRef(new Animated.Value(0)).current;

  const color = PALETTE[mood];

  // Cambio de emoción
  useEffect(() => {
    const s = SHAPES[mood];
    Animated.parallel([
      anim(lower, s.lower),
      anim(upper, s.upper),
      Animated.spring(scale, {
        toValue: s.scale,
        friction: 4,
        useNativeDriver: true,
      }),
      anim(loveOn, mood === 'love' ? 1 : 0),
      anim(
        blush,
        mood === 'happy' || mood === 'love' || mood === 'eating' ? 1 : 0,
        400,
      ),
    ]).start();
  }, [mood, lower, upper, scale, loveOn, blush]);

  // Parpadeo natural (a veces doble). Dormida no parpadea.
  const asleep = mood === 'sleeping';
  useEffect(() => {
    if (asleep) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const doBlink = () =>
      Animated.sequence([anim(blink, 0.06, 70), anim(blink, 1, 110)]);
    const schedule = () => {
      timer = setTimeout(() => {
        if (!alive) return;
        const seq = Math.random() < 0.25 ? [doBlink(), doBlink()] : [doBlink()];
        Animated.sequence(seq).start(schedule);
      }, 1800 + Math.random() * 3500);
    };
    schedule();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [blink, asleep]);

  // Mirada curiosa: mira a su alrededor
  useEffect(() => {
    let alive = true;
    let swayLeft = false;
    let timer: ReturnType<typeof setTimeout>;
    const move = () => {
      if (!alive) return;
      let target = { x: 0, y: 0 };
      if (mood === 'listening') {
        // te mira fijamente, atenta, con un leve vaivén
        target = { x: (Math.random() - 0.5) * 6, y: 4 };
      } else if (mood === 'thinking') {
        target = { x: 14 + Math.random() * 8, y: -16 };
      } else if (mood === 'sleepy' || mood === 'sleeping') {
        target = { x: 0, y: 8 };
      } else if (mood === 'sick') {
        // mareadita: se balancea de lado a lado
        swayLeft = !swayLeft;
        target = { x: swayLeft ? -12 : 12, y: 6 };
      } else if (Math.random() < 0.65) {
        target = {
          x: (Math.random() - 0.5) * 44,
          y: (Math.random() - 0.5) * 22,
        };
      }
      Animated.spring(look, {
        toValue: target,
        friction: 7,
        tension: 50,
        useNativeDriver: true,
      }).start();
      timer = setTimeout(
        move,
        mood === 'thinking' || mood === 'sick'
          ? 900
          : 1500 + Math.random() * 2500,
      );
    };
    move();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [mood, look]);

  // Latido de corazones + respiración suave
  useEffect(() => {
    const p = Animated.loop(
      Animated.sequence([anim(pulse, 1.12, 300), anim(pulse, 1, 300)]),
    );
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
    p.start();
    b.start();
    return () => {
      p.stop();
      b.stop();
    };
  }, [pulse, breathe]);

  // Saltitos mientras habla
  useEffect(() => {
    if (!talking) {
      anim(bounce, 0, 150).start();
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([anim(bounce, -7, 140), anim(bounce, 0, 140)]),
    );
    loop.start();
    return () => loop.stop();
  }, [talking, bounce]);

  const breatheY = breathe.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -5],
  });
  const faceStyle = useMemo(
    () => ({
      transform: [
        { translateX: look.x },
        { translateY: Animated.add(Animated.add(look.y, bounce), breatheY) },
      ],
    }),
    [look, bounce, breatheY],
  );

  const eyeProps = {
    mood,
    color,
    blink,
    lower,
    upper,
    scale,
    loveOn,
    pulse,
    bg,
  };

  return (
    <Pressable onPress={onPoke} style={styles.wrap}>
      <Animated.View style={faceStyle}>
        <View style={styles.row}>
          <Eye side="left" {...eyeProps} />
          <View style={styles.gap} />
          <Eye side="right" {...eyeProps} />
        </View>
        <Animated.View style={[styles.blushRow, { opacity: blush }]}>
          <View style={styles.blush} />
          <View style={styles.blush} />
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40 },
  row: { flexDirection: 'row', alignItems: 'center' },
  gap: { width: GAP },
  eye: {
    width: EYE_W,
    height: EYE_H,
    borderRadius: 44,
    overflow: 'hidden',
  },
  sparkle: {
    position: 'absolute',
    backgroundColor: '#ffffff',
    borderRadius: 99,
  },
  sparkleBig: { width: 26, height: 26, top: 20, left: 18, opacity: 0.95 },
  sparkleSmall: { width: 11, height: 11, top: 54, left: 52, opacity: 0.85 },
  lowerLid: {
    position: 'absolute',
    width: EYE_W * 1.25,
    height: EYE_W * 1.25,
    borderRadius: EYE_W,
    left: -EYE_W * 0.125,
    top: EYE_H * 0.5,
    backgroundColor: BG,
  },
  upperLid: {
    position: 'absolute',
    width: EYE_W * 1.8,
    height: EYE_H,
    left: -EYE_W * 0.4,
    top: 0,
    backgroundColor: BG,
  },
  heart: {
    position: 'absolute',
    top: (EYE_H - EYE_W * 1.25) / 2,
    left: (EYE_W - EYE_W * 1.25) / 2,
  },
  blushRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    marginTop: -6,
  },
  blush: {
    width: 44,
    height: 16,
    borderRadius: 10,
    backgroundColor: '#ff7ab8',
    opacity: 0.55,
  },
});
