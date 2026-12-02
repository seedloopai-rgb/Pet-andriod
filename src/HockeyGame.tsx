/**
 * 🏒 Air hockey contra la mascota. Mueves tu mazo con el dedo (mitad de
 * abajo); ella defiende y ataca arriba. Gana quien meta 5 goles.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  Vibration,
  View,
} from 'react-native';
import type { Mood } from './brain';
import { DuelProps, duelResult } from './duels';
import {
  GOAL_L,
  GOAL_R,
  HOCKEY_GOALS,
  Hockey,
  HockeyLevel,
  R_MALLET,
  R_PUCK,
  newHockey,
  serve,
  skillFor,
  step,
} from './hockeyLogic';
import { C } from './ui';

const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)];

export default function HockeyGame(p: DuelProps) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [score, setScore] = useState({ me: 0, pet: 0 });
  const [phase, setPhase] = useState<'ready' | 'play' | 'goal' | 'over'>(
    'ready',
  );
  const [banner, setBanner] = useState('');
  const [mood, setMood] = useState<Mood>('neutral');
  const [level, setLevel] = useState<HockeyLevel>('normal');
  const levelRef = useRef(level);
  levelRef.current = level;

  const game = useRef<Hockey | null>(null);
  const finger = useRef<{ x: number; y: number } | null>(null);
  const origin = useRef({ x: 0, y: 0 });
  const tableRef = useRef<React.ComponentRef<typeof View>>(null);
  const raf = useRef<number | null>(null);
  const last = useRef(0);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const scoreRef = useRef(score);
  scoreRef.current = score;
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const lastTaunt = useRef(0);

  const puck = useRef(new Animated.ValueXY()).current;
  const me = useRef(new Animated.ValueXY()).current;
  const pet = useRef(new Animated.ValueXY()).current;

  const W = size.w;
  const A = size.w ? size.h / size.w : 1.6;

  const draw = (h: Hockey) => {
    const w = sizeRef.current.w;
    puck.setValue({ x: (h.puck.x - R_PUCK) * w, y: (h.puck.y - R_PUCK) * w });
    me.setValue({ x: (h.me.x - R_MALLET) * w, y: (h.me.y - R_MALLET) * w });
    pet.setValue({ x: (h.pet.x - R_MALLET) * w, y: (h.pet.y - R_MALLET) * w });
  };

  const stopLoop = () => {
    if (raf.current !== null) cancelAnimationFrame(raf.current);
    raf.current = null;
  };
  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  const later = (fn: () => void, ms: number) =>
    timers.current.push(setTimeout(fn, ms));

  useEffect(() => {
    if (!p.visible) {
      stopLoop();
      clearTimers();
      return;
    }
    setScore({ me: 0, pet: 0 });
    setPhase('ready');
    setBanner('');
    setMood('neutral');
    return () => {
      stopLoop();
      clearTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.visible]);

  // mesa lista: colocar las piezas
  useEffect(() => {
    if (!size.w || !p.visible) return;
    game.current = newHockey(A, 'me');
    draw(game.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.w, size.h, p.visible]);

  const goal = (who: 'me' | 'pet') => {
    stopLoop();
    Vibration.vibrate(who === 'me' ? 60 : [0, 40, 60, 40]);
    const next = {
      me: scoreRef.current.me + (who === 'me' ? 1 : 0),
      pet: scoreRef.current.pet + (who === 'pet' ? 1 : 0),
    };
    setScore(next);
    setMood(who === 'pet' ? 'happy' : 'sad');
    if (next.me >= HOCKEY_GOALS || next.pet >= HOCKEY_GOALS) {
      setPhase('over');
      const iWon = next.me >= HOCKEY_GOALS;
      setBanner(iWon ? '🏆 ¡Has ganado!' : `🏆 ¡Gana ${p.petName}!`);
      p.onSay(
        iWon
          ? '¡Eres un campeón del hockey! 😵🏒'
          : '¡Soy la reina de la pista! 👑🏒',
      );
      later(
        () =>
          p.onDone(
            duelResult(
              'hockey',
              iWon ? 'me' : 'pet',
              `air hockey (${Math.max(next.me, next.pet)}-${Math.min(
                next.me,
                next.pet,
              )})`,
            ),
          ),
        2000,
      );
      return;
    }
    setPhase('goal');
    setBanner(who === 'me' ? '¡GOOOL! ⚽' : `¡Gol de ${p.petName}! 😸`);
    p.onSay(
      who === 'me'
        ? pick(['¡Nooo! ¡No me lo esperaba! 😫', '¡Qué golazo! 😮', '¡Jo! 😤'])
        : pick([
            '¡Gooool! ¡Toma ya! 😸',
            '¡Te la colé! 😝',
            '¡Soy muy rápida! ⚡',
          ]),
    );
    later(() => {
      const h = game.current;
      if (!h) return;
      game.current = {
        ...serve(h, who === 'me' ? 'pet' : 'me'),
        petSkill: skillFor(next.me, next.pet, levelRef.current),
      };
      draw(game.current);
      setBanner('');
      setMood('listening');
      setPhase('play');
      startLoop();
    }, 1400);
  };

  const frame = (t: number) => {
    const h = game.current;
    if (!h || phaseRef.current !== 'play') return;
    const dt = last.current
      ? Math.max(0.001, Math.min(0.033, (t - last.current) / 1000))
      : 0.016;
    last.current = t;
    const r = step(h, dt, finger.current);
    game.current = r.h;
    draw(r.h);
    if (r.events.includes('goalMe')) return goal('me');
    if (r.events.includes('goalPet')) return goal('pet');
    if (
      r.events.includes('hitPet') &&
      Date.now() - lastTaunt.current > 6000 &&
      Math.random() < 0.25
    ) {
      lastTaunt.current = Date.now();
      p.onSay(pick(['¡Toma!', '¡Ahí va!', '¡Paradita! 😼', '¡Jiji!']));
    }
    raf.current = requestAnimationFrame(frame);
  };

  const startLoop = () => {
    stopLoop();
    last.current = 0;
    raf.current = requestAnimationFrame(frame);
  };

  const start = () => {
    if (!game.current) return;
    game.current = { ...game.current, petSkill: skillFor(0, 0, level) };
    setPhase('play');
    setMood('listening'); // ¡concentrada!
    p.onSay(pick(['¡A ver si me marcas uno! 😝', '¡Prepárate! 🏒']));
    startLoop();
  };

  const measureTable = () =>
    tableRef.current?.measure((_x, _y, _w, _h, px, py) => {
      origin.current = { x: px, y: py };
    });
  const toTable = (pageX: number, pageY: number) => {
    const w = sizeRef.current.w || 1;
    return {
      x: (pageX - origin.current.x) / w,
      // el mazo un poco por encima del dedo, para verlo
      y: (pageY - origin.current.y) / w - 0.06,
    };
  };
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: e => {
        measureTable();
        finger.current = toTable(e.nativeEvent.pageX, e.nativeEvent.pageY);
      },
      onPanResponderMove: e =>
        (finger.current = toTable(e.nativeEvent.pageX, e.nativeEvent.pageY)),
      onPanResponderRelease: () => (finger.current = null),
      onPanResponderTerminate: () => (finger.current = null),
    }),
  ).current;

  const close = () => {
    stopLoop();
    clearTimers();
    p.onClose();
  };

  const gw = (GOAL_R - GOAL_L) * W;
  return (
    <Modal visible={p.visible} animationType="slide" onRequestClose={close}>
      <View style={s.root}>
        <View style={s.top}>
          <View style={s.petBox}>{p.renderPet(mood)}</View>
          <View style={s.flex1}>
            <Text style={s.title}>🏒 Air hockey</Text>
            <Text style={s.score}>
              {p.petName} {score.pet} — {score.me} Tú
            </Text>
            <Text style={s.small}>Gana quien meta {HOCKEY_GOALS} goles</Text>
          </View>
          <Pressable onPress={close} hitSlop={12} style={s.close}>
            <Text style={s.closeText}>✕</Text>
          </Pressable>
        </View>

        <View
          ref={tableRef}
          style={s.table}
          onLayout={e => {
            const { width, height } = e.nativeEvent.layout;
            setSize({ w: width, h: height });
            measureTable();
          }}
          {...pan.panHandlers}
        >
          {W > 0 && (
            <>
              {/* líneas de la pista */}
              <View
                style={[s.goal, s.goalTop, { left: GOAL_L * W, width: gw }]}
              />
              <View
                style={[s.goal, s.goalBottom, { left: GOAL_L * W, width: gw }]}
              />
              <View style={[s.midLine, { top: (A * W) / 2 - 1 }]} />
              <View
                style={[
                  s.circle,
                  {
                    left: W / 2 - W * 0.16,
                    top: (A * W) / 2 - W * 0.16,
                    width: W * 0.32,
                    height: W * 0.32,
                    borderRadius: W * 0.16,
                  },
                ]}
              />
              {/* piezas */}
              <Animated.View
                style={[
                  s.mallet,
                  s.petMallet,
                  {
                    width: 2 * R_MALLET * W,
                    height: 2 * R_MALLET * W,
                    borderRadius: R_MALLET * W,
                    transform: pet.getTranslateTransform(),
                  },
                ]}
              >
                <Text style={{ fontSize: R_MALLET * W * 0.9 }}>
                  {p.petEmoji}
                </Text>
              </Animated.View>
              <Animated.View
                style={[
                  s.mallet,
                  s.myMallet,
                  {
                    width: 2 * R_MALLET * W,
                    height: 2 * R_MALLET * W,
                    borderRadius: R_MALLET * W,
                    transform: me.getTranslateTransform(),
                  },
                ]}
              />
              <Animated.View
                style={[
                  s.puck,
                  {
                    width: 2 * R_PUCK * W,
                    height: 2 * R_PUCK * W,
                    borderRadius: R_PUCK * W,
                    transform: puck.getTranslateTransform(),
                  },
                ]}
              />
            </>
          )}
          {banner ? (
            <View style={s.bannerBox} pointerEvents="none">
              <Text style={s.banner}>{banner}</Text>
            </View>
          ) : null}
          {phase === 'ready' && (
            <View style={s.bannerBox}>
              <Text style={s.help}>
                Mueve tu mazo rosa con el dedo y mete la ficha en la portería de
                arriba 🥅
              </Text>
              <View style={s.levels}>
                {(
                  [
                    ['easy', '😊 Fácil'],
                    ['normal', '😼 Normal'],
                    ['hard', '🔥 Difícil'],
                  ] as [HockeyLevel, string][]
                ).map(([id, label]) => (
                  <Pressable
                    key={id}
                    onPress={() => setLevel(id)}
                    style={[s.level, level === id && s.levelOn]}
                  >
                    <Text style={[s.levelText, level === id && s.levelTextOn]}>
                      {label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Pressable style={s.btn} onPress={start}>
                <Text style={s.btnText}>¡Empezar!</Text>
              </Pressable>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#070b14', padding: 12, paddingTop: 28 },
  flex1: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 96 },
  petBox: { width: 110, alignItems: 'center', overflow: 'hidden' },
  title: { color: C.text, fontSize: 18, fontWeight: '800' },
  score: { color: C.yellow, fontSize: 22, fontWeight: '900' },
  small: { color: C.dim, fontSize: 12 },
  close: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: { color: C.text, fontSize: 18, fontWeight: '800' },
  table: {
    flex: 1,
    marginTop: 8,
    borderRadius: 26,
    backgroundColor: '#0f2a4a',
    borderWidth: 4,
    borderColor: '#5ef2ff',
    overflow: 'hidden',
  },
  goal: { position: 'absolute', height: 8, backgroundColor: '#ff7ab8' },
  goalTop: { top: 0 },
  goalBottom: { bottom: 0 },
  midLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: 'rgba(94,242,255,0.45)',
  },
  circle: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: 'rgba(94,242,255,0.35)',
  },
  mallet: {
    position: 'absolute',
    left: 0,
    top: 0,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
  },
  petMallet: { backgroundColor: '#5ef2ff', borderColor: '#b8f7ff' },
  myMallet: { backgroundColor: '#ff7ab8', borderColor: '#ffc2dd' },
  puck: {
    position: 'absolute',
    left: 0,
    top: 0,
    backgroundColor: '#ffe066',
    borderWidth: 3,
    borderColor: '#fff6c2',
  },
  bannerBox: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 16,
  },
  banner: {
    color: '#fff',
    fontSize: 34,
    fontWeight: '900',
    textAlign: 'center',
    textShadowColor: '#000',
    textShadowRadius: 8,
  },
  help: {
    color: '#fff',
    fontSize: 16,
    textAlign: 'center',
    lineHeight: 22,
    backgroundColor: 'rgba(0,0,0,0.45)',
    padding: 12,
    borderRadius: 14,
  },
  levels: { flexDirection: 'row', gap: 8 },
  level: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderWidth: 1,
    borderColor: C.line,
  },
  levelOn: { backgroundColor: C.cyan, borderColor: C.cyan },
  levelText: { color: C.text, fontWeight: '700' },
  levelTextOn: { color: C.bg },
  btn: {
    backgroundColor: C.pink,
    paddingHorizontal: 30,
    paddingVertical: 14,
    borderRadius: 18,
  },
  btnText: { color: C.bg, fontWeight: '900', fontSize: 17 },
});
