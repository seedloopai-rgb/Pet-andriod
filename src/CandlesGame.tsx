/**
 * 🎂 Sopla las velas: se sopla de verdad al micrófono.
 * El micro solo mide el volumen (no se graba ni se transcribe nada).
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { C, Sheet } from './ui';
import type { GameResult } from './games';
import {
  NEW_BLOW,
  blowStep,
  pauseHandsFree,
  requestMicPermission,
  startLevelMeter,
  stopLevelMeter,
} from './voice';

const TIME = 20;

function Flame({ wind, out }: { wind: Animated.Value; out: boolean }) {
  const flick = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(flick, {
          toValue: 1,
          duration: 180 + Math.random() * 120,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(flick, {
          toValue: 0,
          duration: 180 + Math.random() * 120,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [flick]);
  if (out) return <Text style={s.smoke}>💨</Text>;
  const rotate = wind.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '38deg'],
  });
  const scale = flick.interpolate({
    inputRange: [0, 1],
    outputRange: [0.9, 1.1],
  });
  return (
    <Animated.Text style={[s.flame, { transform: [{ rotate }, { scale }] }]}>
      🔥
    </Animated.Text>
  );
}

export default function CandlesGame({
  visible,
  candles = 5,
  onDone,
  onClose,
}: {
  visible: boolean;
  candles?: number;
  onDone: (r: GameResult) => void;
  onClose: () => void;
}) {
  const [phase, setPhase] = useState<'ready' | 'blow' | 'over'>('ready');
  const [lit, setLit] = useState(candles);
  const [left, setLeft] = useState(TIME);
  const [err, setErr] = useState('');
  const wind = useRef(new Animated.Value(0)).current;
  const blow = useRef({ ...NEW_BLOW });
  const litRef = useRef(candles);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  const stop = () => {
    clearInterval(timer.current);
    stopLevelMeter();
    pauseHandsFree(false);
    Animated.timing(wind, {
      toValue: 0,
      duration: 200,
      useNativeDriver: true,
    }).start();
  };

  useEffect(() => {
    if (visible) {
      setPhase('ready');
      setLit(candles);
      litRef.current = candles;
      setLeft(TIME);
      setErr('');
    } else stop();
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, candles]);

  const finish = (all: boolean) => {
    stop();
    setPhase('over');
    const out = candles - litRef.current;
    setTimeout(
      () =>
        onDone({
          game: 'candles',
          coins: all ? 3 : Math.floor(out / 2),
          happiness: all ? 14 : 4 + out,
          won: all,
          summary: all
            ? 'habéis jugado a soplar las velas de una tarta y las habéis apagado todas'
            : `habéis jugado a soplar velas y apagasteis ${out} de ${candles}`,
        }),
      1200,
    );
  };

  const start = async () => {
    setErr('');
    if (!(await requestMicPermission())) {
      setErr('Necesito el micrófono para oír cómo soplas 🎤');
      return;
    }
    blow.current = { ...NEW_BLOW };
    pauseHandsFree(true);
    try {
      await startLevelMeter(level => {
        const r = blowStep(blow.current, level);
        blow.current = r.state;
        Animated.timing(wind, {
          toValue: r.blowing ? Math.min(1, level / 9000) : 0,
          duration: 120,
          useNativeDriver: true,
        }).start();
        if (r.puff && litRef.current > 0) {
          litRef.current -= 1;
          setLit(litRef.current);
          if (litRef.current === 0) finish(true);
        }
      });
    } catch {
      pauseHandsFree(false);
      setErr('No pude abrir el micrófono 😕');
      return;
    }
    setPhase('blow');
    let t = TIME;
    timer.current = setInterval(() => {
      t -= 1;
      setLeft(t);
      if (t <= 0) finish(false);
    }, 1000);
  };

  return (
    <Sheet
      visible={visible}
      title="🎂 Sopla las velas"
      onClose={() => {
        stop();
        onClose();
      }}
    >
      <Text style={s.hint}>
        {phase === 'ready'
          ? '¡Acerca la boca al micrófono (abajo del móvil) y sopla fuerte!'
          : phase === 'blow'
          ? `¡Sopla, sopla! 🌬️  ${left} s`
          : lit === 0
          ? '¡Bieeen! ¡Todas apagadas! 🎉'
          : `¡Se acabó el tiempo! Quedaron ${lit} encendidas`}
      </Text>
      <View style={s.cakeBox}>
        <View style={s.candles}>
          {Array.from({ length: candles }, (_, i) => (
            <View key={i} style={s.candle}>
              <Flame wind={wind} out={i >= lit} />
              <View
                style={[
                  s.stick,
                  { backgroundColor: ['#ff8fb1', '#8fd4ff', '#ffe066'][i % 3] },
                ]}
              />
            </View>
          ))}
        </View>
        <Text style={s.cake}>🎂</Text>
      </View>
      {err ? <Text style={s.err}>{err}</Text> : null}
      {phase === 'ready' && (
        <Pressable style={s.btn} onPress={start}>
          <Text style={s.btnText}>¡Empezar!</Text>
        </Pressable>
      )}
    </Sheet>
  );
}

const s = StyleSheet.create({
  hint: {
    color: C.text,
    fontSize: 15,
    textAlign: 'center',
    marginVertical: 8,
    lineHeight: 21,
  },
  cakeBox: { alignItems: 'center', marginVertical: 8 },
  candles: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: -26,
    zIndex: 1,
  },
  candle: { alignItems: 'center', width: 26 },
  flame: { fontSize: 22, height: 30 },
  smoke: { fontSize: 20, height: 30, opacity: 0.7 },
  stick: { width: 10, height: 40, borderRadius: 4 },
  cake: { fontSize: 120 },
  err: { color: '#ff9a9a', textAlign: 'center', marginVertical: 6 },
  btn: {
    alignSelf: 'center',
    backgroundColor: C.pink,
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderRadius: 20,
    marginTop: 8,
  },
  btnText: { color: C.bg, fontWeight: '800', fontSize: 16 },
});
