/**
 * La cara completa de la mascota: los ojos de siempre + orejas, nariz,
 * bigotes y manchas según la especie, el sombrero de la tienda y el huevo
 * antes de nacer.
 */
import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Circle, Ellipse, G, Line, Path } from 'react-native-svg';
import Eyes, { BG } from './Eyes';
import type { Mood } from './brain';
import { AdultForm, Species, Stage, STAGE_INFO } from './species';

const W = 320;
const H = 300;
const EYES_TOP = 100; // dónde empieza el ojo

/* ---------------- Colores ---------------- */

/** Mezcla dos colores #rrggbb (t = 0 → a, t = 1 → b). */
function mix(a: string, b: string, t: number) {
  const pa = [1, 3, 5].map(k => parseInt(a.slice(k, k + 2), 16));
  const pb = [1, 3, 5].map(k => parseInt(b.slice(k, k + 2), 16));
  return (
    '#' +
    pa
      .map((v, k) => Math.round(v + (pb[k] - v) * t))
      .map(v => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

/** Estilo neón: relleno oscuro teñido del color del pelaje + contorno brillante */
export function headColors(sp: Species, bg: string) {
  return {
    line: sp.line,
    fill: mix(bg, sp.line, 0.2),
    patch: mix(bg, '#000000', 0.55),
  };
}

/* ---------------- Cabeza y orejas ---------------- */

function Back({ sp, bg }: { sp: Species; bg: string }) {
  const { line, fill, patch } = headColors(sp, bg);
  const inner = mix(fill, sp.inner, 0.55);
  const stroke = {
    stroke: line,
    strokeWidth: 4,
    strokeLinejoin: 'round' as const,
  };
  const head =
    sp.id === 'robot' ? (
      <Path
        d="M28 92 Q28 62 58 62 H262 Q292 62 292 92 V262 Q292 292 262 292 H58 Q28 292 28 262 Z"
        fill={fill}
        {...stroke}
      />
    ) : (
      <Ellipse cx={160} cy={176} rx={146} ry={116} fill={fill} {...stroke} />
    );
  switch (sp.id) {
    case 'cat':
    case 'ocelot':
      return (
        <G>
          <Path d="M40 132 L70 22 L132 84 Z" fill={fill} {...stroke} />
          <Path d="M280 132 L250 22 L188 84 Z" fill={fill} {...stroke} />
          <Path d="M62 104 L74 52 L106 86 Z" fill={inner} />
          <Path d="M258 104 L246 52 L214 86 Z" fill={inner} />
          {head}
          {sp.id === 'ocelot' && (
            <G fill={sp.accent} opacity={0.9}>
              <Circle cx={68} cy={42} r={6} />
              <Circle cx={252} cy={42} r={6} />
              <Ellipse cx={136} cy={78} rx={8} ry={5} />
              <Ellipse cx={184} cy={78} rx={8} ry={5} />
              <Ellipse cx={160} cy={70} rx={6} ry={4} />
              <Ellipse cx={40} cy={196} rx={7} ry={5} />
              <Ellipse cx={280} cy={196} rx={7} ry={5} />
              <Ellipse cx={56} cy={146} rx={5} ry={4} />
              <Ellipse cx={264} cy={146} rx={5} ry={4} />
            </G>
          )}
        </G>
      );
    case 'fox':
      return (
        <G>
          <Path d="M34 140 L58 6 L136 82 Z" fill={fill} {...stroke} />
          <Path d="M286 140 L262 6 L184 82 Z" fill={fill} {...stroke} />
          <Path d="M58 112 L64 42 L108 86 Z" fill={inner} />
          <Path d="M262 112 L256 42 L212 86 Z" fill={inner} />
          <Path d="M52 38 L58 6 L80 28 Z" fill={line} />
          <Path d="M268 38 L262 6 L240 28 Z" fill={line} />
          {head}
          {/* carita blanca de zorro */}
          <Path
            d="M60 230 Q160 300 260 230 Q230 286 160 290 Q90 286 60 230 Z"
            fill={mix(fill, '#ffffff', 0.18)}
          />
        </G>
      );
    case 'dog':
      return <G>{head}</G>;
    case 'bunny':
      return (
        <G>
          <Ellipse
            cx={108}
            cy={48}
            rx={24}
            ry={56}
            fill={fill}
            {...stroke}
            transform="rotate(-12 108 48)"
          />
          <Ellipse
            cx={212}
            cy={48}
            rx={24}
            ry={56}
            fill={fill}
            {...stroke}
            transform="rotate(12 212 48)"
          />
          <Ellipse
            cx={108}
            cy={52}
            rx={11}
            ry={40}
            fill={inner}
            transform="rotate(-12 108 52)"
          />
          <Ellipse
            cx={212}
            cy={52}
            rx={11}
            ry={40}
            fill={inner}
            transform="rotate(12 212 52)"
          />
          {head}
        </G>
      );
    case 'panda':
      return (
        <G>
          <Circle cx={64} cy={78} r={32} fill={patch} {...stroke} />
          <Circle cx={256} cy={78} r={32} fill={patch} {...stroke} />
          {head}
          {/* manchas alrededor de los ojos */}
          <Ellipse
            cx={104}
            cy={166}
            rx={62}
            ry={76}
            fill={patch}
            transform="rotate(16 104 166)"
          />
          <Ellipse
            cx={216}
            cy={166}
            rx={62}
            ry={76}
            fill={patch}
            transform="rotate(-16 216 166)"
          />
        </G>
      );
    case 'robot':
    default:
      return (
        <G>
          <Line
            x1={160}
            y1={22}
            x2={160}
            y2={62}
            stroke={line}
            strokeWidth={5}
            strokeLinecap="round"
          />
          <Circle cx={160} cy={18} r={10} fill={sp.accent} />
          <Path
            d="M8 150 h20 M292 150 h20"
            stroke={line}
            strokeWidth={8}
            strokeLinecap="round"
          />
          {head}
        </G>
      );
  }
}

/** Partes que van por delante de la cabeza (orejas caídas del perrito). */
function Overlay({ sp, bg }: { sp: Species; bg: string }) {
  if (sp.id !== 'dog') return null;
  const { line, fill } = headColors(sp, bg);
  const ear = mix(fill, sp.inner, 0.6);
  return (
    <G stroke={line} strokeWidth={4} strokeLinejoin="round">
      <Path
        d="M74 74 Q22 64 8 150 Q2 206 26 208 Q40 206 40 160 Q42 112 74 74 Z"
        fill={ear}
      />
      <Path
        d="M246 74 Q298 64 312 150 Q318 206 294 208 Q280 206 280 160 Q278 112 246 74 Z"
        fill={ear}
      />
    </G>
  );
}

/* ---------------- Nariz, boca y bigotes ---------------- */

function Front({ sp }: { sp: Species }) {
  const y = 246;
  const nose = (color: string, big = false) => (
    <Path
      d={
        big
          ? `M146 ${y} Q160 ${y - 6} 174 ${y} Q168 ${y + 14} 160 ${
              y + 14
            } Q152 ${y + 14} 146 ${y} Z`
          : `M152 ${y} L168 ${y} L160 ${y + 9} Z`
      }
      fill={color}
      stroke={color}
      strokeWidth={4}
      strokeLinejoin="round"
    />
  );
  const smile = (
    <Path
      d={`M146 ${y + 16} Q153 ${y + 24} 160 ${y + 14} Q167 ${y + 24} 174 ${
        y + 16
      }`}
      stroke="#ffffffaa"
      strokeWidth={3}
      fill="none"
      strokeLinecap="round"
    />
  );
  const whiskers = (
    <G stroke="#ffffff88" strokeWidth={2.5} strokeLinecap="round">
      <Line x1={6} y1={232} x2={56} y2={240} />
      <Line x1={4} y1={252} x2={56} y2={250} />
      <Line x1={314} y1={232} x2={264} y2={240} />
      <Line x1={316} y1={252} x2={264} y2={250} />
    </G>
  );
  switch (sp.id) {
    case 'cat':
    case 'ocelot':
      return (
        <G>
          {nose('#ff9fc4')}
          {smile}
          {whiskers}
        </G>
      );
    case 'fox':
      return (
        <G>
          {nose('#1d1410')}
          {smile}
          {whiskers}
        </G>
      );
    case 'dog':
      return (
        <G>
          {nose('#2a1a10', true)}
          {smile}
          <Path
            d={`M154 ${y + 20} Q160 ${y + 36} 166 ${y + 20} Z`}
            fill="#ff7a9a"
          />
        </G>
      );
    case 'bunny':
      return (
        <G>
          {nose('#ff9fc4')}
          {smile}
          <Path
            d={`M154 ${y + 20} h12 v10 h-12 Z M160 ${y + 20} v10`}
            fill="#ffffff"
            stroke="#d9d2ea"
            strokeWidth={1.5}
          />
          {whiskers}
        </G>
      );
    case 'panda':
      return (
        <G>
          {nose('#1a1a22', true)}
          {smile}
        </G>
      );
    default:
      return null;
  }
}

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
    'M110 150 l14 12 l-10 10 l16 12',
    'M210 140 l-12 14 l12 8 l-14 14',
    'M140 110 l10 14 l12 -8 l10 14',
    'M120 205 l18 -6 l6 12 l18 -8 l10 10',
  ];
  const shown = Math.floor(progress * (cracks.length + 0.99));
  return (
    <Animated.View style={{ transform: [{ rotate: rot }] }}>
      <Svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <Ellipse cx={160} cy={168} rx={96} ry={120} fill={sp.egg[0]} />
        <G fill={sp.egg[1]}>
          <Circle cx={118} cy={120} r={16} />
          <Circle cx={196} cy={100} r={11} />
          <Circle cx={204} cy={200} r={20} />
          <Circle cx={124} cy={226} r={12} />
          <Circle cx={160} cy={170} r={9} />
        </G>
        <G
          stroke="#3a2a2a"
          strokeWidth={3.5}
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
};

export default function Face({
  species,
  stage,
  form,
  mood,
  talking,
  onPoke,
  bg = BG,
  hat,
  eggProgress = 0,
}: Props) {
  const wobble = useRef(new Animated.Value(0)).current;
  const hatBob = useRef(new Animated.Value(0)).current;

  // El huevo se tambalea solo de vez en cuando (más cuanto más cerca está)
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

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(hatBob, {
          toValue: -4,
          duration: 1200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(hatBob, {
          toValue: 0,
          duration: 1200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [hatBob]);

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

  // Los pandas tienen manchas alrededor de los ojos: los párpados las imitan
  const hc = headColors(species, bg);
  const lidBg = species.id === 'panda' ? hc.patch : hc.fill;

  return (
    <View
      style={[styles.wrap, { transform: [{ scale: STAGE_INFO[stage].scale }] }]}
    >
      <View style={styles.box}>
        <Svg
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
        >
          <Back sp={species} bg={bg} />
        </Svg>
        <View style={styles.eyes}>
          <Eyes mood={mood} talking={talking} onPoke={onPoke} bg={lidBg} />
        </View>
        <Svg
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
        >
          <Overlay sp={species} bg={bg} />
          <Front sp={species} />
        </Svg>
        {hat && (
          <Animated.Text
            pointerEvents="none"
            style={[
              styles.hat,
              species.id === 'robot' && styles.hatRobot,
              { transform: [{ translateY: hatBob }, { rotate: '-8deg' }] },
            ]}
          >
            {hat}
          </Animated.Text>
        )}
        {stage === 'adult' && form === 'radiant' && (
          <>
            <Text pointerEvents="none" style={[styles.deco, styles.decoL]}>
              ✨
            </Text>
            <Text pointerEvents="none" style={[styles.deco, styles.decoR]}>
              ✨
            </Text>
          </>
        )}
        {stage === 'adult' && form === 'naughty' && (
          <Text pointerEvents="none" style={[styles.deco, styles.decoR]}>
            💢
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center' },
  box: { width: W, height: H },
  eyes: { position: 'absolute', left: 0, right: 0, top: EYES_TOP - 40 },
  hat: { position: 'absolute', top: 6, alignSelf: 'center', fontSize: 50 },
  hatRobot: { top: -14 },
  deco: { position: 'absolute', fontSize: 26 },
  decoL: { top: 10, left: 8 },
  decoR: { top: 10, right: 8 },
});
