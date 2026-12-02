/**
 * Juegos de duelo: ¡compite contra tu mascota!
 *  ⚡ Reflejos · 🏁 Carrera de toques · ⭕ Tres en raya · 🎲 Dados del valiente
 * Su carita sale en el juego y reacciona; además te pica un poco 😜
 */
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Mood } from './brain';
import type { GameResult } from './games';
import { C, Sheet } from './ui';
import {
  Board,
  DICE_GOAL,
  DIE,
  RACE_GOAL,
  petFalseStart,
  petKeepsRolling,
  petRaceStep,
  petReflexMs,
  reflexWait,
  roll,
  tttLine,
  tttPetMove,
  tttWinner,
} from './duelLogic';

export type DuelProps = {
  visible: boolean;
  petName: string;
  /** emoji de su especie (para la carrera) */
  petEmoji: string;
  /** dibuja su carita con esa emoción */
  renderPet: (mood: Mood) => React.ReactNode;
  onSay: (t: string) => void;
  onDone: (r: GameResult) => void;
  onClose: () => void;
};

const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)];

/** Resultado estándar de un duelo (ganar a la mascota da más monedas;
 * que gane ella le hace mucha ilusión). */
export function duelResult(
  game: GameResult['game'],
  outcome: 'me' | 'pet' | 'draw',
  what: string,
): GameResult {
  return {
    game,
    coins: outcome === 'me' ? 6 : outcome === 'draw' ? 3 : 2,
    happiness: outcome === 'pet' ? 12 : 8,
    won: outcome === 'me',
    summary:
      outcome === 'me'
        ? `tu humano te ha ganado a ${what}`
        : outcome === 'pet'
        ? `le has ganado a tu humano a ${what}`
        : `habéis empatado a ${what}`,
  };
}

/** Hook: temporizadores que se limpian solos. */
function useTimers() {
  const list = useRef<ReturnType<typeof setTimeout>[]>([]);
  const ints = useRef<ReturnType<typeof setInterval>[]>([]);
  const clear = () => {
    list.current.forEach(clearTimeout);
    ints.current.forEach(clearInterval);
    list.current = [];
    ints.current = [];
  };
  useEffect(() => clear, []);
  return {
    later: (fn: () => void, ms: number) => {
      list.current.push(setTimeout(fn, ms));
    },
    every: (fn: () => void, ms: number) => {
      ints.current.push(setInterval(fn, ms));
    },
    clear,
  };
}

function PetCorner({
  render,
  mood,
}: {
  render: DuelProps['renderPet'];
  mood: Mood;
}) {
  return (
    <View style={s.petCorner} pointerEvents="none">
      {render(mood)}
    </View>
  );
}

/* =============== ⚡ Reflejos =============== */

const REFLEX_WIN = 3;

export function ReflexGame(p: DuelProps) {
  const t = useTimers();
  const [score, setScore] = useState({ me: 0, pet: 0 });
  const [phase, setPhase] = useState<
    'ready' | 'wait' | 'go' | 'point' | 'over'
  >('ready');
  const [msg, setMsg] = useState('');
  const [mood, setMood] = useState<Mood>('neutral');
  const goAt = useRef(0);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const scoreRef = useRef(score);
  scoreRef.current = score;

  useEffect(() => {
    if (p.visible) {
      t.clear();
      setScore({ me: 0, pet: 0 });
      setPhase('ready');
      setMsg(
        'Cuando salga «¡YA!», toca la pantalla antes que ella. ¡Si tocas antes de tiempo, pierdes el punto!',
      );
      setMood('neutral');
    } else t.clear();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.visible]);

  const point = (who: 'me' | 'pet', text: string) => {
    t.clear();
    const next = {
      me: scoreRef.current.me + (who === 'me' ? 1 : 0),
      pet: scoreRef.current.pet + (who === 'pet' ? 1 : 0),
    };
    setScore(next);
    setMsg(text);
    setMood(who === 'pet' ? 'happy' : 'sad');
    if (next.me >= REFLEX_WIN || next.pet >= REFLEX_WIN) {
      setPhase('over');
      const iWon = next.me >= REFLEX_WIN;
      p.onSay(
        iWon ? '¡Qué rápido eres! 😵' : '¡Soy la más rápida del oeste! 🤠',
      );
      t.later(
        () =>
          p.onDone(
            duelResult(
              'reflex',
              iWon ? 'me' : 'pet',
              `reflejos (${iWon ? next.me : next.pet}-${
                iWon ? next.pet : next.me
              })`,
            ),
          ),
        1600,
      );
    } else {
      setPhase('point');
    }
  };

  const round = () => {
    t.clear();
    setPhase('wait');
    setMood('listening');
    setMsg('Preparados… listos… 👀');
    const wait = reflexWait();
    if (petFalseStart()) {
      t.later(() => {
        if (phaseRef.current !== 'wait') return;
        point('me', `¡Uy! ¡${p.petName} se ha adelantado! Punto para ti 😳`);
      }, wait * 0.6);
    }
    t.later(() => {
      if (phaseRef.current !== 'wait') return;
      goAt.current = Date.now();
      setPhase('go');
      setMood('surprised');
      const petMs = petReflexMs();
      t.later(() => {
        if (phaseRef.current !== 'go') return;
        point(
          'pet',
          `¡${p.petName} fue más rápida! (${(petMs / 1000).toFixed(2)} s) ⚡`,
        );
      }, petMs);
    }, wait);
  };

  const tap = () => {
    if (phase === 'wait') {
      point('pet', '¡Te adelantaste! 🙈 Punto para ella');
      return;
    }
    if (phase === 'go') {
      const ms = Date.now() - goAt.current;
      point('me', `¡Ganaste tú! (${(ms / 1000).toFixed(2)} s) 🎯`);
    }
  };

  const bg = phase === 'go' ? '#2bd67b' : phase === 'wait' ? '#c0392b' : C.bg;
  return (
    <Sheet visible={p.visible} title="⚡ Reflejos" onClose={p.onClose}>
      <PetCorner render={p.renderPet} mood={mood} />
      <Text style={s.score}>
        Tú {score.me} — {score.pet} {p.petName}
      </Text>
      <Pressable
        onPressIn={tap}
        disabled={phase !== 'wait' && phase !== 'go'}
        style={[s.reflexPad, { backgroundColor: bg }]}
      >
        <Text style={s.reflexText}>
          {phase === 'go' ? '¡YA! 👆' : phase === 'wait' ? 'Espera…' : '⚡'}
        </Text>
      </Pressable>
      <Text style={s.hint}>{msg}</Text>
      {(phase === 'ready' || phase === 'point') && (
        <Pressable style={s.btn} onPress={round}>
          <Text style={s.btnText}>
            {phase === 'ready' ? '¡Empezar!' : 'Siguiente ronda'}
          </Text>
        </Pressable>
      )}
    </Sheet>
  );
}

/* =============== 🏁 Carrera de toques =============== */

export function RaceGame(p: DuelProps) {
  const t = useTimers();
  const [me, setMe] = useState(0);
  const [pet, setPet] = useState(0);
  const [phase, setPhase] = useState<'ready' | 'count' | 'run' | 'over'>(
    'ready',
  );
  const [count, setCount] = useState(3);
  const [mood, setMood] = useState<Mood>('neutral');
  const meRef = useRef(0);
  const petRef = useRef(0);
  const over = useRef(false);

  useEffect(() => {
    if (p.visible) {
      t.clear();
      setMe(0);
      setPet(0);
      meRef.current = 0;
      petRef.current = 0;
      setPhase('ready');
      setMood('neutral');
    } else t.clear();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.visible]);

  const end = (who: 'me' | 'pet') => {
    if (over.current) return;
    over.current = true;
    t.clear();
    setPhase('over');
    setMood(who === 'pet' ? 'happy' : 'sad');
    p.onSay(
      who === 'pet'
        ? pick(['¡Primera! ¡Soy un rayo! ⚡', '¡Gané la carrera! 🏆'])
        : pick([
            '¡Jo! ¡Qué dedos más rápidos! 😵',
            '¡Me has ganado! ¡Revancha! 😤',
          ]),
    );
    t.later(() => p.onDone(duelResult('race', who, 'una carrera')), 1600);
  };

  const start = () => {
    over.current = false;
    setPhase('count');
    setCount(3);
    setMood('listening');
    p.onSay(pick(['¡A que te gano! 😝', '¡Prepárate para perder! 😜']));
    [2, 1, 0].forEach((n, i) =>
      t.later(() => {
        setCount(n);
        if (n === 0) {
          setPhase('run');
          setMood('angry'); // ¡concentrada!
          let tripped = 0;
          t.every(() => {
            const step = petRaceStep();
            if (step < 0 && Date.now() - tripped > 2000) {
              tripped = Date.now();
              setMood('surprised');
              t.later(() => !over.current && setMood('angry'), 600);
            }
            petRef.current = Math.max(0, petRef.current + step);
            setPet(petRef.current);
            if (petRef.current >= RACE_GOAL) end('pet');
          }, 100);
        }
      }, 800 * (i + 1)),
    );
  };

  const tap = () => {
    if (phase !== 'run') return;
    meRef.current += 1;
    setMe(meRef.current);
    if (meRef.current >= RACE_GOAL) end('me');
  };

  const lane = (v: number, emoji: string, label: string) => (
    <View style={s.lane}>
      <Text style={s.laneLabel}>{label}</Text>
      <View style={s.track}>
        <Text
          style={[
            s.runner,
            { left: `${Math.min(100, (v / RACE_GOAL) * 100) * 0.86}%` },
          ]}
        >
          {emoji}
        </Text>
        <Text style={s.flag}>🏁</Text>
      </View>
    </View>
  );

  return (
    <Sheet visible={p.visible} title="🏁 Carrera" onClose={p.onClose}>
      <PetCorner render={p.renderPet} mood={mood} />
      {lane(me, '🏃', 'Tú')}
      {lane(pet, p.petEmoji, p.petName)}
      <Text style={s.hint}>
        {phase === 'ready'
          ? '¡Toca el botón lo más rápido que puedas para llegar a la meta!'
          : phase === 'count'
          ? count > 0
            ? `${count}…`
            : '¡YA!'
          : phase === 'run'
          ? '¡Toca, toca, toca! 👆👆👆'
          : me >= RACE_GOAL
          ? '¡Has ganado! 🏆'
          : `¡Ha ganado ${p.petName}! 😸`}
      </Text>
      {phase === 'ready' ? (
        <Pressable style={s.btn} onPress={start}>
          <Text style={s.btnText}>¡Empezar!</Text>
        </Pressable>
      ) : (
        <Pressable
          onPressIn={tap}
          style={({ pressed }) => [
            s.tapBtn,
            phase !== 'run' && s.off,
            pressed && s.pressed,
          ]}
        >
          <Text style={s.tapText}>👆 ¡CORRE!</Text>
        </Pressable>
      )}
    </Sheet>
  );
}

/* =============== ⭕ Tres en raya =============== */

const EMPTY: Board = Array(9).fill(null);
let tttStarts: 'me' | 'pet' = 'me';

export function TicTacToeGame(p: DuelProps) {
  const t = useTimers();
  const [b, setB] = useState<Board>(EMPTY);
  const [turn, setTurn] = useState<'me' | 'pet'>('me');
  const [mood, setMood] = useState<Mood>('neutral');
  const [over, setOver] = useState<'X' | 'O' | 'draw' | null>(null);

  const petPlays = (board: Board) => {
    setTurn('pet');
    setMood('thinking');
    t.later(() => {
      const i = tttPetMove(board);
      const nb = [...board];
      nb[i] = 'O';
      setB(nb);
      setMood('neutral');
      if (!check(nb)) setTurn('me');
    }, 700 + Math.random() * 500);
  };

  useEffect(() => {
    if (p.visible) {
      t.clear();
      setB(EMPTY);
      setOver(null);
      setMood('neutral');
      // se turnan para empezar
      const first = tttStarts;
      tttStarts = first === 'me' ? 'pet' : 'me';
      if (first === 'pet') {
        p.onSay('¡Empiezo yo! 😼');
        petPlays(EMPTY);
      } else setTurn('me');
    } else t.clear();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.visible]);

  /** true si la partida ha terminado */
  const check = (nb: Board) => {
    const w = tttWinner(nb);
    if (!w) return false;
    setOver(w);
    setMood(w === 'O' ? 'happy' : w === 'X' ? 'sad' : 'surprised');
    p.onSay(
      w === 'O'
        ? pick(['¡Tres en raya! ¡Gané! 😸', '¡Te pillé! ⭕⭕⭕'])
        : w === 'X'
        ? pick(['¡Nooo! ¡No lo vi venir! 😫', '¡Eres muy listo! 🧠'])
        : '¡Empate! ¡Estamos igualados! 🤝',
    );
    t.later(
      () =>
        p.onDone(
          duelResult(
            'ttt',
            w === 'X' ? 'me' : w === 'O' ? 'pet' : 'draw',
            'tres en raya',
          ),
        ),
      1800,
    );
    return true;
  };

  const play = (i: number) => {
    if (turn !== 'me' || over || b[i]) return;
    const nb = [...b];
    nb[i] = 'X';
    setB(nb);
    if (!check(nb)) petPlays(nb);
  };

  const line = over && over !== 'draw' ? tttLine(b) : null;
  return (
    <Sheet visible={p.visible} title="⭕ Tres en raya" onClose={p.onClose}>
      <PetCorner render={p.renderPet} mood={mood} />
      <Text style={s.hint}>
        {over
          ? over === 'X'
            ? '¡Has ganado! 🎉'
            : over === 'O'
            ? `¡Ha ganado ${p.petName}! 😸`
            : '¡Empate! 🤝'
          : turn === 'me'
          ? 'Tu turno: eres ❌'
          : `${p.petName} está pensando… 🤔`}
      </Text>
      <View style={s.grid}>
        {b.map((c, i) => (
          <Pressable
            key={i}
            onPress={() => play(i)}
            style={[s.cell, line?.includes(i) && s.cellWin]}
          >
            <Text style={s.cellText}>
              {c === 'X' ? '❌' : c === 'O' ? '⭕' : ''}
            </Text>
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
}

/* =============== 🎲 Dados del valiente =============== */

export function DiceGame(p: DuelProps) {
  const t = useTimers();
  const [score, setScore] = useState({ me: 0, pet: 0 });
  const [turnPts, setTurnPts] = useState(0);
  const [turn, setTurn] = useState<'me' | 'pet'>('me');
  const [die, setDie] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  const [mood, setMood] = useState<Mood>('neutral');
  const [over, setOver] = useState(false);
  const scoreRef = useRef(score);
  scoreRef.current = score;

  useEffect(() => {
    if (p.visible) {
      t.clear();
      setScore({ me: 0, pet: 0 });
      setTurnPts(0);
      setTurn('me');
      setDie(null);
      setOver(false);
      setMood('neutral');
      setMsg(
        `Tira el dado y suma puntos. Si sale un ⚀ pierdes lo de ese turno. ¡Plántate a tiempo! Gana quien llegue a ${DICE_GOAL}.`,
      );
    } else t.clear();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.visible]);

  const finish = (who: 'me' | 'pet') => {
    setOver(true);
    setMood(who === 'pet' ? 'happy' : 'sad');
    p.onSay(
      who === 'pet'
        ? '¡Gané a los dados! ¡Soy valiente! 🎲😸'
        : '¡Jo, qué suerte tienes! 🍀',
    );
    t.later(() => p.onDone(duelResult('dice', who, 'los dados')), 1800);
  };

  /* --- turno de la mascota --- */
  const petTurn = (acc: number) => {
    t.later(() => {
      const n = roll();
      setDie(n);
      if (n === 1) {
        setTurnPts(0);
        setMood('crying');
        setMsg(`¡${p.petName} sacó un ⚀ y pierde ${acc} puntos!`);
        p.onSay(pick(['¡Nooo! ¡Un uno! 😭', '¡Ay, mi mala suerte! 😫']));
        t.later(() => {
          setTurn('me');
          setMood('neutral');
          setMsg('¡Tu turno! 🎲');
        }, 1500);
        return;
      }
      const sum = acc + n;
      setTurnPts(sum);
      setMood('happy');
      const sc = scoreRef.current;
      if (petKeepsRolling(sum, sc.pet, sc.me)) {
        setMsg(`${p.petName} lleva ${sum} en este turno… ¡y sigue! 😼`);
        if (Math.random() < 0.35) p.onSay(pick(['¡Uno más!', '¡Me arriesgo!']));
        petTurn(sum);
      } else {
        const total = sc.pet + sum;
        setScore({ ...sc, pet: total });
        setTurnPts(0);
        setMsg(`${p.petName} se planta y guarda ${sum} puntos ✋`);
        if (total >= DICE_GOAL) {
          finish('pet');
          return;
        }
        p.onSay(pick(['¡Me planto! 😎', '¡Para la saca!']));
        t.later(() => {
          setTurn('me');
          setMood('neutral');
          setMsg('¡Tu turno! 🎲');
        }, 1500);
      }
    }, 900);
  };

  const startPet = () => {
    setTurn('pet');
    setTurnPts(0);
    setMood('thinking');
    setMsg(`Turno de ${p.petName}…`);
    petTurn(0);
  };

  const myRoll = () => {
    if (turn !== 'me' || over) return;
    const n = roll();
    setDie(n);
    if (n === 1) {
      setMsg(`¡Un ⚀! Pierdes los ${turnPts} puntos del turno 😬`);
      setTurnPts(0);
      setMood('happy');
      p.onSay(pick(['¡Jiji! ¡Un uno! 😝', '¡Mala suerte! 😜']));
      setTurn('pet');
      t.later(startPet, 1400);
      return;
    }
    const sum = turnPts + n;
    setTurnPts(sum);
    setMood(sum >= 10 ? 'surprised' : 'neutral');
    setMsg(`Llevas ${sum} en este turno. ¿Otra o te plantas?`);
  };

  const bank = () => {
    if (turn !== 'me' || over || !turnPts) return;
    const total = score.me + turnPts;
    setScore({ ...score, me: total });
    setTurnPts(0);
    if (total >= DICE_GOAL) {
      finish('me');
      return;
    }
    setMsg(`¡Guardas ${turnPts} puntos!`);
    setTurn('pet');
    t.later(startPet, 900);
  };

  return (
    <Sheet
      visible={p.visible}
      title="🎲 Dados del valiente"
      onClose={p.onClose}
    >
      <PetCorner render={p.renderPet} mood={mood} />
      <Text style={s.score}>
        Tú {score.me} — {score.pet} {p.petName}
        <Text style={s.small}>{`  (meta ${DICE_GOAL})`}</Text>
      </Text>
      <Text style={s.die}>{die ? DIE[die - 1] : '🎲'}</Text>
      <Text style={s.turnPts}>
        {turnPts ? `+${turnPts} en este turno` : ' '}
      </Text>
      <Text style={s.hint}>{msg}</Text>
      <View style={s.row}>
        <Pressable
          style={[s.btn, (turn !== 'me' || over) && s.off]}
          onPress={myRoll}
          disabled={turn !== 'me' || over}
        >
          <Text style={s.btnText}>🎲 Tirar</Text>
        </Pressable>
        <Pressable
          style={[
            s.btn,
            s.btnAlt,
            (turn !== 'me' || over || !turnPts) && s.off,
          ]}
          onPress={bank}
          disabled={turn !== 'me' || over || !turnPts}
        >
          <Text style={s.btnText}>✋ Plantarse</Text>
        </Pressable>
      </View>
    </Sheet>
  );
}

const s = StyleSheet.create({
  petCorner: { alignItems: 'center', marginTop: -8, marginBottom: -4 },
  score: {
    color: C.text,
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
    marginVertical: 6,
  },
  small: { color: C.dim, fontSize: 13, fontWeight: '600' },
  hint: {
    color: C.text,
    fontSize: 15,
    textAlign: 'center',
    marginVertical: 8,
    lineHeight: 21,
    minHeight: 42,
  },
  btn: {
    alignSelf: 'center',
    backgroundColor: C.pink,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 18,
  },
  btnAlt: { backgroundColor: C.cyan },
  btnText: { color: C.bg, fontWeight: '900', fontSize: 16 },
  off: { opacity: 0.4 },
  pressed: { transform: [{ scale: 0.95 }] },
  row: { flexDirection: 'row', justifyContent: 'center', gap: 12 },
  reflexPad: {
    height: 150,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: C.line,
  },
  reflexText: { color: '#fff', fontSize: 34, fontWeight: '900' },
  lane: { marginVertical: 6 },
  laneLabel: { color: C.dim, fontSize: 13, marginBottom: 2 },
  track: {
    height: 46,
    borderRadius: 14,
    backgroundColor: C.bg,
    borderWidth: 1,
    borderColor: C.line,
    justifyContent: 'center',
  },
  runner: { position: 'absolute', fontSize: 30 },
  flag: { position: 'absolute', right: 6, fontSize: 26 },
  tapBtn: {
    marginTop: 6,
    alignSelf: 'stretch',
    height: 90,
    borderRadius: 24,
    backgroundColor: C.pink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tapText: { color: C.bg, fontSize: 26, fontWeight: '900' },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: 270,
    alignSelf: 'center',
    gap: 6,
    marginTop: 4,
  },
  cell: {
    width: 86,
    height: 86,
    borderRadius: 16,
    backgroundColor: C.bg,
    borderWidth: 1,
    borderColor: C.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellWin: { borderColor: C.yellow, borderWidth: 3 },
  cellText: { fontSize: 44 },
  die: { fontSize: 86, textAlign: 'center', color: C.text, lineHeight: 100 },
  turnPts: { color: C.yellow, textAlign: 'center', fontWeight: '800' },
});
