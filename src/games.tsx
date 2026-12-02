/**
 * Minijuegos: piedra-papel-tijera, memoria (repite la secuencia) y
 * adivinanzas inventadas por Qwen.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { C, Sheet } from './ui';
import { Riddle, checkAnswer, makeRiddle } from './brain';

export type GameId =
  | 'rps'
  | 'memory'
  | 'riddle'
  | 'candles'
  | 'reflex'
  | 'race'
  | 'ttt'
  | 'dice'
  | 'hockey';

export type GameResult = {
  game: GameId;
  coins: number;
  happiness: number;
  /** Qué ha pasado (para que la mascota lo comente) */
  summary: string;
  won: boolean;
};

/* ---------------- Menú ---------------- */

const GAMES: { id: GameId; emoji: string; name: string; desc: string }[] = [
  {
    id: 'hockey',
    emoji: '🏒',
    name: 'Air hockey',
    desc: '¡Mete 5 goles antes que ella!',
  },
  {
    id: 'reflex',
    emoji: '⚡',
    name: 'Reflejos',
    desc: '¿Quién toca antes al oír «¡YA!»?',
  },
  {
    id: 'race',
    emoji: '🏁',
    name: 'Carrera',
    desc: 'Toca rapidísimo y llega antes a la meta',
  },
  { id: 'ttt', emoji: '⭕', name: 'Tres en raya', desc: '¿Le ganas a pensar?' },
  {
    id: 'dice',
    emoji: '🎲',
    name: 'Dados del valiente',
    desc: 'Arriesga… ¡pero ojo con el uno!',
  },
  {
    id: 'rps',
    emoji: '✊',
    name: 'Piedra, papel o tijera',
    desc: 'Al mejor de 3',
  },
  { id: 'memory', emoji: '🧠', name: 'Memoria', desc: 'Repite la secuencia' },
  {
    id: 'riddle',
    emoji: '❓',
    name: 'Adivinanza',
    desc: 'Te la inventa tu mascota',
  },
  {
    id: 'candles',
    emoji: '🎂',
    name: 'Sopla las velas',
    desc: '¡Sopla fuerte al micrófono!',
  },
];

export function GamesMenu({
  visible,
  onClose,
  onPick,
  tired,
}: {
  visible: boolean;
  onClose: () => void;
  onPick: (g: GameId) => void;
  tired: boolean;
}) {
  return (
    <Sheet visible={visible} title="🎮 ¿A qué jugamos?" onClose={onClose}>
      {tired && (
        <Text style={s.warn}>
          Está muy cansada… mejor que duerma un poco 😪
        </Text>
      )}
      <View style={s.list}>
        {GAMES.map(g => (
          <Pressable
            key={g.id}
            style={({ pressed }) => [
              s.row,
              tired && s.off,
              pressed && s.pressed,
            ]}
            onPress={() => onPick(g.id)}
            disabled={tired}
          >
            <Text style={s.rowEmoji}>{g.emoji}</Text>
            <View style={s.flex1}>
              <Text style={s.rowTitle}>{g.name}</Text>
              <Text style={s.rowDesc}>{g.desc}</Text>
            </View>
            <Text style={s.coin}>🪙</Text>
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
}

/* ---------------- Piedra, papel o tijera ---------------- */

const HANDS = ['✊', '✋', '✌️'] as const;
const HAND_NAME = ['piedra', 'papel', 'tijera'];
// 0 empate, 1 gana el humano, -1 gana la mascota
const outcome = (me: number, pet: number) =>
  me === pet ? 0 : (me + 3 - pet) % 3 === 1 ? 1 : -1;

export function RpsGame({
  visible,
  petName,
  onDone,
  onClose,
  onReact,
}: {
  visible: boolean;
  petName: string;
  onDone: (r: GameResult) => void;
  onClose: () => void;
  onReact: (petWonRound: boolean | null) => void;
}) {
  const [score, setScore] = useState({ me: 0, pet: 0 });
  const [last, setLast] = useState<{ me: number; pet: number } | null>(null);
  const done = score.me === 2 || score.pet === 2;

  useEffect(() => {
    if (visible) {
      setScore({ me: 0, pet: 0 });
      setLast(null);
    }
  }, [visible]);

  const play = (me: number) => {
    if (done) return;
    const pet = Math.floor(Math.random() * 3);
    const o = outcome(me, pet);
    setLast({ me, pet });
    onReact(o === 0 ? null : o === -1);
    const next = {
      me: score.me + (o === 1 ? 1 : 0),
      pet: score.pet + (o === -1 ? 1 : 0),
    };
    setScore(next);
    if (next.me === 2 || next.pet === 2) {
      const iWon = next.me === 2;
      setTimeout(
        () =>
          onDone({
            game: 'rps',
            coins: iWon ? 6 : 2,
            happiness: iWon ? 8 : 12, // ganar le hace mucha ilusión
            won: iWon,
            summary: iWon
              ? `te ha ganado a piedra, papel o tijera ${next.me}-${next.pet}`
              : `le has ganado a piedra, papel o tijera ${next.pet}-${next.me}`,
          }),
        1300,
      );
    }
  };

  return (
    <Sheet
      visible={visible}
      title="✊ Piedra, papel o tijera"
      onClose={onClose}
    >
      <Text style={s.score}>
        Tú {score.me} — {score.pet} {petName}
      </Text>
      <View style={s.duel}>
        <Text style={s.big}>{last ? HANDS[last.me] : '❔'}</Text>
        <Text style={s.vs}>vs</Text>
        <Text style={s.big}>{last ? HANDS[last.pet] : '❔'}</Text>
      </View>
      <Text style={s.hint}>
        {done
          ? score.me === 2
            ? '¡Has ganado! 🎉'
            : `¡Ha ganado ${petName}! 😸`
          : last
          ? `${petName} sacó ${HAND_NAME[last.pet]}`
          : 'Elige tu jugada (al mejor de 3)'}
      </Text>
      <View style={s.hands}>
        {HANDS.map((h, i) => (
          <Pressable
            key={h}
            onPress={() => play(i)}
            disabled={done}
            style={({ pressed }) => [
              s.hand,
              done && s.off,
              pressed && s.pressed,
            ]}
          >
            <Text style={s.handEmoji}>{h}</Text>
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
}

/* ---------------- Memoria ---------------- */

const PADS = [
  { emoji: '🍎', color: '#ff6b6b' },
  { emoji: '🐟', color: '#5ef2ff' },
  { emoji: '🌸', color: '#ff7ab8' },
  { emoji: '⭐', color: '#ffe066' },
];

export function MemoryGame({
  visible,
  onDone,
  onClose,
}: {
  visible: boolean;
  onDone: (r: GameResult) => void;
  onClose: () => void;
}) {
  const [seq, setSeq] = useState<number[]>([]);
  const [lit, setLit] = useState<number | null>(null);
  const [phase, setPhase] = useState<'ready' | 'show' | 'input' | 'over'>(
    'ready',
  );
  const pos = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  useEffect(() => clear, []);

  const show = useCallback((s2: number[]) => {
    clear();
    setPhase('show');
    s2.forEach((p, i) => {
      timers.current.push(setTimeout(() => setLit(p), 700 * i + 400));
      timers.current.push(setTimeout(() => setLit(null), 700 * i + 850));
    });
    timers.current.push(
      setTimeout(() => {
        pos.current = 0;
        setPhase('input');
      }, 700 * s2.length + 500),
    );
  }, []);

  useEffect(() => {
    if (visible) {
      clear();
      setSeq([]);
      setPhase('ready');
    }
  }, [visible]);

  const start = () => {
    const s2 = [Math.floor(Math.random() * 4), Math.floor(Math.random() * 4)];
    setSeq(s2);
    show(s2);
  };

  const press = (p: number) => {
    if (phase !== 'input') return;
    setLit(p);
    timers.current.push(setTimeout(() => setLit(null), 200));
    if (seq[pos.current] !== p) {
      setPhase('over');
      const level = seq.length - 2; // rondas superadas
      timers.current.push(
        setTimeout(
          () =>
            onDone({
              game: 'memory',
              coins: level * 2,
              happiness: Math.min(20, 4 + level * 3),
              won: level >= 3,
              summary: `habéis jugado a la memoria y llegasteis al nivel ${level}`,
            }),
          900,
        ),
      );
      return;
    }
    pos.current += 1;
    if (pos.current === seq.length) {
      const s2 = [...seq, Math.floor(Math.random() * 4)];
      setSeq(s2);
      timers.current.push(setTimeout(() => show(s2), 600));
    }
  };

  const level = Math.max(0, seq.length - 2);
  return (
    <Sheet visible={visible} title="🧠 Memoria" onClose={onClose}>
      <Text style={s.hint}>
        {phase === 'ready'
          ? 'Mira la secuencia y repítela. ¡Cada ronda es más larga!'
          : phase === 'show'
          ? 'Mira bien… 👀'
          : phase === 'input'
          ? `¡Tu turno! (${pos.current}/${seq.length})`
          : `¡Fallaste! Llegaste al nivel ${level}`}
      </Text>
      <Text style={s.score}>Nivel {level}</Text>
      <View style={s.pads}>
        {PADS.map((p, i) => (
          <Pressable
            key={i}
            onPress={() => press(i)}
            style={[
              s.pad,
              { borderColor: p.color },
              lit === i && { backgroundColor: p.color },
            ]}
          >
            <Text style={s.padEmoji}>{p.emoji}</Text>
          </Pressable>
        ))}
      </View>
      {phase === 'ready' && (
        <Pressable style={s.btn} onPress={start}>
          <Text style={s.btnText}>¡Empezar!</Text>
        </Pressable>
      )}
    </Sheet>
  );
}

/* ---------------- Adivinanza ---------------- */

export function RiddleGame({
  visible,
  petName,
  onDone,
  onClose,
  onSay,
}: {
  visible: boolean;
  petName: string;
  onDone: (r: GameResult) => void;
  onClose: () => void;
  onSay: (text: string) => void;
}) {
  const [riddle, setRiddle] = useState<Riddle | null>(null);
  const [guess, setGuess] = useState('');
  const [tries, setTries] = useState(0);
  const [msg, setMsg] = useState('');
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    setRiddle(null);
    setGuess('');
    setTries(0);
    setMsg('');
    setFinished(false);
    makeRiddle().then(r => {
      if (!alive) return;
      setRiddle(r);
      onSay(r.question);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const finish = (won: boolean) => {
    setFinished(true);
    setTimeout(
      () =>
        onDone({
          game: 'riddle',
          coins: won ? 10 : 1,
          happiness: won ? 10 : 6,
          won,
          summary: won
            ? `tu humano ha acertado tu adivinanza (era "${riddle?.answer}")`
            : `tu humano no acertó tu adivinanza (era "${riddle?.answer}")`,
        }),
      1600,
    );
  };

  const submit = () => {
    if (!riddle || finished || !guess.trim()) return;
    if (checkAnswer(guess, riddle.answer)) {
      setMsg(`¡Correcto! Era «${riddle.answer}» 🎉`);
      onSay('¡Sí! ¡Lo has adivinado!');
      finish(true);
      return;
    }
    const t = tries + 1;
    setTries(t);
    setGuess('');
    if (t >= 3) {
      setMsg(`¡Ooh! Era «${riddle.answer}» 😜`);
      onSay(`¡Era ${riddle.answer}!`);
      finish(false);
    } else {
      setMsg(
        t === 1
          ? '¡No! Prueba otra vez 🤭'
          : `Pista: empieza por «${riddle.answer[0].toUpperCase()}» y tiene ${
              riddle.answer.length
            } letras`,
      );
    }
  };

  return (
    <Sheet visible={visible} title="❓ Adivinanza" onClose={onClose}>
      {!riddle ? (
        <View style={s.loading}>
          <ActivityIndicator color={C.cyan} />
          <Text style={s.hint}>{petName} está pensando una adivinanza…</Text>
        </View>
      ) : (
        <>
          <Text style={s.riddle}>{riddle.question}</Text>
          {!!msg && <Text style={s.hint}>{msg}</Text>}
          {!finished && (
            <View style={s.answerRow}>
              <TextInput
                style={s.field}
                value={guess}
                onChangeText={setGuess}
                placeholder="Tu respuesta…"
                placeholderTextColor={C.dim}
                onSubmitEditing={submit}
                returnKeyType="send"
                autoFocus
              />
              <Pressable style={s.btnSmall} onPress={submit}>
                <Text style={s.btnText}>➤</Text>
              </Pressable>
            </View>
          )}
          <Text style={s.small}>Intentos: {tries}/3</Text>
        </>
      )}
    </Sheet>
  );
}

const s = StyleSheet.create({
  flex1: { flex: 1 },
  list: { gap: 10 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 18,
    backgroundColor: C.bg,
    borderWidth: 1,
    borderColor: C.line,
  },
  rowEmoji: { fontSize: 30 },
  rowTitle: { color: C.text, fontWeight: '800', fontSize: 16 },
  rowDesc: { color: C.dim, fontSize: 13 },
  coin: { fontSize: 18 },
  off: { opacity: 0.4 },
  pressed: { transform: [{ scale: 0.95 }] },
  warn: { color: C.yellow, marginBottom: 10, textAlign: 'center' },
  score: {
    color: C.text,
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
    marginVertical: 6,
  },
  duel: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 24,
    marginVertical: 10,
  },
  big: { fontSize: 64 },
  vs: { color: C.dim, fontSize: 18, fontWeight: '800' },
  hint: {
    color: C.text,
    fontSize: 15,
    textAlign: 'center',
    marginVertical: 8,
    lineHeight: 21,
  },
  hands: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    marginTop: 8,
  },
  hand: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: C.bg,
    borderWidth: 2,
    borderColor: C.pink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handEmoji: { fontSize: 38 },
  pads: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    justifyContent: 'center',
    marginVertical: 12,
  },
  pad: {
    width: '42%',
    aspectRatio: 1.3,
    borderRadius: 24,
    borderWidth: 3,
    backgroundColor: C.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  padEmoji: { fontSize: 40 },
  btn: {
    alignSelf: 'center',
    backgroundColor: C.pink,
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 18,
  },
  btnSmall: {
    backgroundColor: C.cyan,
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { color: C.bg, fontWeight: '900', fontSize: 16 },
  loading: { alignItems: 'center', gap: 10, paddingVertical: 20 },
  riddle: {
    color: C.text,
    fontSize: 19,
    lineHeight: 27,
    textAlign: 'center',
    fontWeight: '700',
    marginVertical: 10,
  },
  answerRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    marginTop: 8,
  },
  field: {
    flex: 1,
    backgroundColor: C.bg,
    color: C.text,
    borderRadius: 16,
    paddingHorizontal: 14,
    height: 48,
    fontSize: 16,
    borderWidth: 1,
    borderColor: C.line,
  },
  small: { color: C.dim, fontSize: 13, textAlign: 'center', marginTop: 8 },
});
