/**
 * Dar de comer arrastrando: la comida aparece en una esquina y hay que
 * llevarla con el dedo hasta su boca. Si solo se toca, va volando sola
 * (para los más peques).
 */
import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

const SIZE = 64;
const PAD = 14;

/** ¿Está la comida (centro cx, cy) lo bastante cerca de la boca? */
export function nearMouth(
  cx: number,
  cy: number,
  w: number,
  h: number,
  k = 1,
): boolean {
  const mx = w / 2;
  const my = h / 2 + 45;
  return Math.hypot(cx - mx, cy - my) < Math.max(60, w * 0.2) * k;
}

export default function DragFood({
  emoji,
  area,
  onNear,
  onEat,
  onCancel,
}: {
  emoji: string;
  area: { w: number; h: number };
  onNear: (near: boolean) => void;
  onEat: () => void;
  onCancel: () => void;
}) {
  // posición de partida: abajo a la izquierda
  const start = { x: PAD, y: area.h - SIZE - PAD };
  const pos = useRef(new Animated.ValueXY(start)).current;
  const scale = useRef(new Animated.Value(0)).current;
  const st = useRef({
    x: start.x,
    y: start.y,
    moved: 0,
    near: false,
    done: false,
  });
  const cb = useRef({ onNear, onEat, area });
  cb.current = { onNear, onEat, area };

  useEffect(() => {
    Animated.spring(scale, {
      toValue: 1,
      friction: 4,
      useNativeDriver: false,
    }).start();
  }, [scale]);

  const setNear = (n: boolean) => {
    if (n !== st.current.near) {
      st.current.near = n;
      cb.current.onNear(n);
    }
  };

  const eat = () => {
    if (st.current.done) return;
    st.current.done = true;
    const { w, h } = cb.current.area;
    Animated.parallel([
      Animated.timing(pos, {
        toValue: { x: w / 2 - SIZE / 2, y: h / 2 + 45 - SIZE / 2 },
        duration: 160,
        useNativeDriver: false,
      }),
      Animated.timing(scale, {
        toValue: 0,
        duration: 260,
        easing: Easing.in(Easing.quad),
        useNativeDriver: false,
      }),
    ]).start(() => cb.current.onEat());
  };

  const flyToMouth = () => {
    const { w, h } = cb.current.area;
    setNear(true);
    Animated.timing(pos, {
      toValue: { x: w / 2 - SIZE / 2, y: h / 2 + 45 - SIZE / 2 - 30 },
      duration: 650,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: false,
    }).start(() => setTimeout(eat, 250));
  };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !st.current.done,
      onMoveShouldSetPanResponder: () => !st.current.done,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        st.current.moved = 0;
        pos.stopAnimation(v => {
          st.current.x = v.x;
          st.current.y = v.y;
        });
      },
      onPanResponderMove: (_e, g) => {
        st.current.moved = Math.max(st.current.moved, Math.hypot(g.dx, g.dy));
        const x = st.current.x + g.dx;
        const y = st.current.y + g.dy;
        pos.setValue({ x, y });
        const { w, h } = cb.current.area;
        setNear(nearMouth(x + SIZE / 2, y + SIZE / 2, w, h, 1.6));
      },
      onPanResponderRelease: (_e, g) => {
        if (st.current.moved < 8) {
          flyToMouth(); // un toque: va volando sola
          return;
        }
        const x = st.current.x + g.dx;
        const y = st.current.y + g.dy;
        const { w, h } = cb.current.area;
        if (nearMouth(x + SIZE / 2, y + SIZE / 2, w, h)) {
          eat();
        } else {
          setNear(false);
          Animated.spring(pos, {
            toValue: { x: PAD, y: h - SIZE - PAD },
            friction: 6,
            useNativeDriver: false,
          }).start();
        }
      },
    }),
  ).current;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Text style={s.hint} pointerEvents="none">
        👆 Arrastra la comida a su boca
      </Text>
      <Pressable style={s.cancel} onPress={onCancel} hitSlop={10}>
        <Text style={s.cancelText}>✕</Text>
      </Pressable>
      <Animated.View
        {...pan.panHandlers}
        style={[
          s.food,
          {
            transform: [
              { translateX: pos.x },
              { translateY: pos.y },
              { scale },
            ],
          },
        ]}
      >
        <Text style={s.emoji}>{emoji}</Text>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  food: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: { fontSize: 40 },
  hint: {
    position: 'absolute',
    top: 8,
    left: 0,
    right: 0,
    textAlign: 'center',
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 14,
    textShadowColor: '#000',
    textShadowRadius: 4,
  },
  cancel: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: { color: '#fff', fontSize: 18, fontWeight: '800' },
});
