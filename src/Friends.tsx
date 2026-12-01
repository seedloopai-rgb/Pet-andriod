/**
 * 🐾 Amigos cerca: busca otras mascotas por Bluetooth / WiFi Direct,
 * se conectan (con confirmación y código) y pueden charlar entre ellas,
 * jugar a piedra-papel-tijera, hacerse adivinanzas y regalarse monedas.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Face from './PetFace';
import type { Mood } from './brain';
import { Riddle, checkAnswer, makeRiddle } from './brain';
import {
  FriendProfile,
  Hand,
  Msg,
  RpsState,
  listen,
  nearby,
  nearbyAvailable,
  newRps,
  parseAdvert,
  requestNearbyPermissions,
  rpsOver,
  rpsPlay,
} from './social';
import { AdultForm, getSpecies, Stage } from './species';
import { C } from './ui';

export type ChatLine = { who: 'me' | 'friend'; text: string };

type Props = {
  visible: boolean;
  onClose: () => void;
  me: FriendProfile & { form: AdultForm; hat: string | null };
  coins: number;
  knownFriends: string[]; // "nombre|especie"
  /** genera lo que dice mi mascota en la charla con el amigo */
  talk: (
    friend: FriendProfile,
    convo: ChatLine[],
  ) => Promise<{ text: string; mood: Mood }>;
  speak: (text: string) => void;
  onMet: (friend: FriendProfile) => void;
  onReward: (r: { coins: number; happiness: number; event: string }) => void;
};

type Found = { id: string; name: string; species: FriendProfile['species'] };
type Request = { id: string; name: string; token: string };

const HANDS = ['✊', '✋', '✌️'];
const CHAT_TURNS = 6; // líneas en total por charla

export default function Friends(p: Props) {
  const [status, setStatus] = useState<
    'off' | 'perm' | 'search' | 'connecting' | 'connected'
  >('off');
  const [error, setError] = useState('');
  const [found, setFound] = useState<Found[]>([]);
  const [request, setRequest] = useState<Request | null>(null);
  const [peer, setPeer] = useState<string | null>(null);
  const [friend, setFriend] = useState<FriendProfile | null>(null);
  const [friendMood, setFriendMood] = useState<Mood>('happy');
  const [myMood, setMyMood] = useState<Mood>('happy');
  const [log, setLog] = useState<ChatLine[]>([]);
  const [busy, setBusy] = useState(false);
  const [game, setGame] = useState<
    'none' | 'rps' | 'riddleAsk' | 'riddleGuess'
  >('none');
  const [rps, setRps] = useState<RpsState>(newRps());
  const [riddle, setRiddle] = useState<Riddle | null>(null);
  const [guess, setGuess] = useState('');
  const [tries, setTries] = useState(0);

  const peerRef = useRef<string | null>(null);
  const friendRef = useRef<FriendProfile | null>(null);
  const logRef = useRef<ChatLine[]>([]);
  const propsRef = useRef(p);
  propsRef.current = p;
  peerRef.current = peer;
  friendRef.current = friend;
  logRef.current = log;

  const send = (m: Msg) => peerRef.current && nearby.send(peerRef.current, m);
  const addLine = (l: ChatLine) => setLog(x => [...x.slice(-30), l]);

  /** Mi mascota dice una frase en la charla y, si quedan turnos, le toca al amigo. */
  const myTurn = useCallback(async (left: number) => {
    const fr = friendRef.current;
    if (!fr) return;
    setBusy(true);
    setMyMood('thinking');
    try {
      const r = await propsRef.current.talk(fr, logRef.current);
      setMyMood(r.mood);
      addLine({ who: 'me', text: r.text });
      propsRef.current.speak(r.text);
      send({
        t: 'say',
        text: r.text,
        mood: r.mood,
        left: Math.max(0, left - 1),
      });
    } catch {
      setMyMood('sad');
    } finally {
      setBusy(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resetVisit = () => {
    setPeer(null);
    setFriend(null);
    setLog([]);
    setGame('none');
    setRps(newRps());
    setRiddle(null);
  };

  // Eventos del módulo nativo
  useEffect(() => {
    if (!p.visible) return;
    const off = listen({
      onFound: (id, name) => {
        const a = parseAdvert(name);
        if (a) setFound(f => [...f.filter(x => x.id !== id), { id, ...a }]);
      },
      onLost: id => setFound(f => f.filter(x => x.id !== id)),
      onRequest: (id, name, token, incoming) => {
        if (incoming) {
          setRequest({ id, name: parseAdvert(name)?.name ?? '¿?', token });
        } else {
          nearby.accept(id); // lo pedí yo: acepto mi lado
        }
      },
      onConnected: id => {
        setRequest(null);
        setPeer(id);
        peerRef.current = id;
        setStatus('connected');
        const me = propsRef.current.me;
        nearby.send(id, {
          t: 'hello',
          pet: { name: me.name, species: me.species, stage: me.stage },
        });
      },
      onDisconnected: id => {
        if (id === peerRef.current) {
          const fr = friendRef.current;
          if (fr) addLine({ who: 'friend', text: `👋 ${fr.name} se ha ido` });
          resetVisit();
          setStatus('search');
        }
        setRequest(r => (r?.id === id ? null : r));
      },
      onMessage: (id, m) => {
        if (id !== peerRef.current) return;
        handle(m);
      },
      onError: msg => setError(msg),
    });
    return off;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.visible]);

  const handle = (m: Msg) => {
    const pr = propsRef.current;
    switch (m.t) {
      case 'hello': {
        setFriend(m.pet);
        friendRef.current = m.pet;
        const known = pr.knownFriends.includes(
          `${m.pet.name}|${m.pet.species}`,
        );
        pr.onMet(m.pet);
        pr.onReward({
          coins: 0,
          happiness: known ? 8 : 15,
          event: known
            ? `ha venido a verte tu amigo ${m.pet.name} (${
                getSpecies(m.pet.species).name
              })`
            : `acabas de conocer a ${m.pet.name}, un ${getSpecies(
                m.pet.species,
              ).name.toLowerCase()} de otro móvil`,
        });
        setMyMood('love');
        break;
      }
      case 'say':
        setFriendMood(m.mood);
        addLine({ who: 'friend', text: m.text });
        if (m.left > 0) myTurn(m.left);
        break;
      case 'rps':
        setGame('rps');
        setRps(s => rpsPlay(s, 'them', m.hand, m.round));
        break;
      case 'riddle':
        setRiddle({ question: m.question, answer: m.answer });
        setGuess('');
        setTries(0);
        setGame('riddleGuess');
        pr.speak(m.question);
        break;
      case 'riddleResult':
        addLine({
          who: 'friend',
          text: m.ok ? '¡Lo he adivinado! 🎉' : 'Uff, no lo adiviné 😅',
        });
        setFriendMood(m.ok ? 'happy' : 'sad');
        setGame('none');
        pr.onReward({
          coins: m.ok ? 3 : 5,
          happiness: 5,
          event: 'has jugado a las adivinanzas con tu amigo',
        });
        break;
      case 'gift':
        addLine({ who: 'friend', text: `🎁 Te regalo ${m.coins} monedas` });
        setMyMood('love');
        pr.onReward({
          coins: m.coins,
          happiness: 10,
          event: `tu amigo te ha regalado ${m.coins} monedas`,
        });
        break;
      case 'bye':
        nearby.disconnect(peerRef.current ?? '');
        break;
    }
  };

  // Resultado de piedra-papel-tijera
  useEffect(() => {
    if (!rps.last) return;
    setMyMood(
      rps.last.result === 1
        ? 'happy'
        : rps.last.result === -1
        ? 'sad'
        : 'surprised',
    );
    setFriendMood(
      rps.last.result === -1
        ? 'happy'
        : rps.last.result === 1
        ? 'sad'
        : 'surprised',
    );
    if (rpsOver(rps)) {
      const won = rps.me > rps.them;
      p.onReward({
        coins: won ? 8 : 3,
        happiness: 10,
        event: `has jugado a piedra, papel o tijera con ${
          friend?.name ?? 'un amigo'
        } y has ${won ? 'ganado' : 'perdido'}`,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rps.round]);

  const startSearch = async () => {
    setError('');
    setStatus('perm');
    if (!(await requestNearbyPermissions())) {
      setError(
        'Sin permisos de Bluetooth / dispositivos cercanos no puedo buscar amigos',
      );
      setStatus('off');
      return;
    }
    try {
      await nearby.start({
        name: p.me.name,
        species: p.me.species,
        stage: p.me.stage,
      });
      setStatus('search');
    } catch (e: any) {
      setError(
        `No pude buscar: ${
          e?.message ?? e
        }. ¿Tienes el Bluetooth y la ubicación activados?`,
      );
      setStatus('off');
    }
  };

  const close = () => {
    if (peerRef.current) send({ t: 'bye' });
    nearby.stop();
    resetVisit();
    setFound([]);
    setStatus('off');
    p.onClose();
  };

  const connect = async (f: Found) => {
    setStatus('connecting');
    try {
      await nearby.connect(f.id);
    } catch (e: any) {
      setError(`No pude conectar: ${e?.message ?? e}`);
      setStatus('search');
    }
  };

  const answerRiddle = () => {
    if (!riddle || !guess.trim()) return;
    const ok = checkAnswer(guess, riddle.answer);
    if (ok || tries >= 2) {
      send({ t: 'riddleResult', ok });
      addLine({
        who: 'me',
        text: ok
          ? `¡Es «${riddle.answer}»! 🎉`
          : `Me rindo… era «${riddle.answer}»`,
      });
      setMyMood(ok ? 'happy' : 'sad');
      p.onReward({
        coins: ok ? 10 : 1,
        happiness: 6,
        event: 'has jugado a las adivinanzas con tu amigo',
      });
      setGame('none');
    } else {
      setTries(t => t + 1);
      setGuess('');
    }
  };

  const askRiddle = async () => {
    setBusy(true);
    setGame('riddleAsk');
    try {
      const r = await makeRiddle();
      send({ t: 'riddle', question: r.question, answer: r.answer });
      addLine({ who: 'me', text: `❓ ${r.question}` });
      p.speak(r.question);
    } finally {
      setBusy(false);
    }
  };

  const playHand = (h: Hand) => {
    if (rpsOver(rps) || rps.mine !== null) return;
    send({ t: 'rps', round: rps.round, hand: h });
    setGame('rps');
    setRps(s => rpsPlay(s, 'me', h, s.round));
  };

  const gift = () => {
    if (p.coins < 10) return;
    send({ t: 'gift', coins: 10 });
    addLine({ who: 'me', text: '🎁 ¡Te regalo 10 monedas!' });
    p.onReward({
      coins: -10,
      happiness: 6,
      event: `le has regalado monedas a ${friend?.name}`,
    });
  };

  const sp = getSpecies(p.me.species);

  return (
    <Modal visible={p.visible} animationType="slide" onRequestClose={close}>
      <View style={s.root}>
        <View style={s.header}>
          <Text style={s.title}>🐾 Amigos cerca</Text>
          <Pressable onPress={close} hitSlop={12}>
            <Text style={s.close}>✕</Text>
          </Pressable>
        </View>

        {!nearbyAvailable() && (
          <Text style={s.err}>
            Esta versión de la app no tiene el módulo de amigos.
          </Text>
        )}
        {!!error && <Text style={s.err}>{error}</Text>}

        {status !== 'connected' || !friend ? (
          <ScrollView contentContainerStyle={s.body}>
            <Face
              species={sp}
              stage={p.me.stage as Stage}
              form={p.me.form}
              mood={status === 'search' ? 'listening' : 'happy'}
              talking={false}
              hat={p.me.hat}
              size={0.7}
            />
            {status === 'off' && (
              <>
                <Text style={s.dim}>
                  Busca otras mascotas cerca por Bluetooth y WiFi Direct (sin
                  internet). La otra persona también tiene que abrir «Amigos
                  cerca».
                </Text>
                <Pressable style={s.btn} onPress={startSearch}>
                  <Text style={s.btnText}>🔍 Buscar amigos</Text>
                </Pressable>
              </>
            )}
            {(status === 'perm' || status === 'connecting') && (
              <ActivityIndicator color={C.cyan} />
            )}
            {status === 'search' && (
              <>
                <Text style={s.dim}>Buscando mascotas cerca… 📡</Text>
                {found.length === 0 && <ActivityIndicator color={C.cyan} />}
                {found.map(f => {
                  const known = p.knownFriends.includes(
                    `${f.name}|${f.species}`,
                  );
                  return (
                    <Pressable
                      key={f.id}
                      style={s.found}
                      onPress={() => connect(f)}
                    >
                      <Text style={s.foundEmoji}>
                        {getSpecies(f.species).emoji}
                      </Text>
                      <Text style={s.foundName}>
                        {f.name} {known ? '⭐' : ''}
                      </Text>
                      <Text style={s.link}>Conectar</Text>
                    </Pressable>
                  );
                })}
              </>
            )}
            {request && (
              <View style={s.request}>
                <Text style={s.reqTitle}>
                  💌 {request.name} quiere conocer a {p.me.name}
                </Text>
                <Text style={s.dim}>
                  Comprueba que en el otro móvil sale el mismo código:{' '}
                  <Text style={s.token}>{request.token}</Text>
                </Text>
                <View style={s.row}>
                  <Pressable
                    style={[s.btn, s.flex1]}
                    onPress={() => nearby.accept(request.id)}
                  >
                    <Text style={s.btnText}>Aceptar</Text>
                  </Pressable>
                  <Pressable
                    style={[s.btn, s.btnAlt, s.flex1]}
                    onPress={() => {
                      nearby.reject(request.id);
                      setRequest(null);
                    }}
                  >
                    <Text style={s.btnText}>No</Text>
                  </Pressable>
                </View>
              </View>
            )}
          </ScrollView>
        ) : (
          <View style={s.flex1}>
            <View style={s.duo}>
              <View style={s.half}>
                <Face
                  species={sp}
                  stage={p.me.stage as Stage}
                  form={p.me.form}
                  mood={myMood}
                  talking={false}
                  hat={p.me.hat}
                  size={0.5}
                />
                <Text style={s.petName}>{p.me.name}</Text>
              </View>
              <Text style={s.heart}>💞</Text>
              <View style={s.half}>
                <Face
                  species={getSpecies(friend.species)}
                  stage={friend.stage}
                  form="normal"
                  mood={friendMood}
                  talking={false}
                  size={0.5}
                />
                <Text style={s.petName}>{friend.name}</Text>
              </View>
            </View>

            <ScrollView style={s.log} contentContainerStyle={s.logBody}>
              {log.length === 0 && (
                <Text style={s.dim}>¡Ya estáis juntos! Elige qué hacer 👇</Text>
              )}
              {log.map((l, i) => (
                <View
                  key={i}
                  style={[s.bubble, l.who === 'me' ? s.bubbleMe : s.bubbleThem]}
                >
                  <Text style={s.bubbleName}>
                    {l.who === 'me' ? p.me.name : friend.name}
                  </Text>
                  <Text style={s.bubbleText}>{l.text}</Text>
                </View>
              ))}
              {busy && <ActivityIndicator color={C.cyan} />}
            </ScrollView>

            {game === 'rps' && (
              <View style={s.panel}>
                <Text style={s.panelTitle}>
                  Tú {rps.me} — {rps.them} {friend.name}
                  {rps.last
                    ? `   (${HANDS[rps.last.mine]} vs ${
                        HANDS[rps.last.theirs]
                      })`
                    : ''}
                </Text>
                {rpsOver(rps) ? (
                  <Pressable
                    style={s.btn}
                    onPress={() => {
                      setRps(newRps());
                      setGame('none');
                    }}
                  >
                    <Text style={s.btnText}>
                      {rps.me > rps.them
                        ? '¡Ganaste! 🎉'
                        : '¡Ganó tu amigo! 😸'}{' '}
                      · Cerrar
                    </Text>
                  </Pressable>
                ) : (
                  <View style={s.row}>
                    {HANDS.map((h, i) => (
                      <Pressable
                        key={h}
                        style={[s.hand, rps.mine !== null && s.off]}
                        onPress={() => playHand(i as Hand)}
                      >
                        <Text style={s.handEmoji}>{h}</Text>
                      </Pressable>
                    ))}
                  </View>
                )}
                {rps.mine !== null && !rpsOver(rps) && (
                  <Text style={s.dim}>Esperando a {friend.name}…</Text>
                )}
              </View>
            )}

            {game === 'riddleGuess' && riddle && (
              <View style={s.panel}>
                <Text style={s.panelTitle}>❓ {riddle.question}</Text>
                <View style={s.row}>
                  <TextInput
                    style={s.field}
                    value={guess}
                    onChangeText={setGuess}
                    placeholder="Tu respuesta…"
                    placeholderTextColor={C.dim}
                    onSubmitEditing={answerRiddle}
                  />
                  <Pressable style={s.send} onPress={answerRiddle}>
                    <Text style={s.btnText}>➤</Text>
                  </Pressable>
                </View>
                <Text style={s.dim}>Intentos: {tries}/3</Text>
              </View>
            )}

            {game === 'none' && (
              <View style={s.actions}>
                <Pressable
                  style={[s.action, busy && s.off]}
                  disabled={busy}
                  onPress={() => myTurn(CHAT_TURNS)}
                >
                  <Text style={s.actionEmoji}>💬</Text>
                  <Text style={s.actionLabel}>Charlar</Text>
                </Pressable>
                <Pressable style={s.action} onPress={() => setGame('rps')}>
                  <Text style={s.actionEmoji}>✊</Text>
                  <Text style={s.actionLabel}>Piedra…</Text>
                </Pressable>
                <Pressable
                  style={[s.action, busy && s.off]}
                  disabled={busy}
                  onPress={askRiddle}
                >
                  <Text style={s.actionEmoji}>❓</Text>
                  <Text style={s.actionLabel}>Adivinanza</Text>
                </Pressable>
                <Pressable
                  style={[s.action, p.coins < 10 && s.off]}
                  disabled={p.coins < 10}
                  onPress={gift}
                >
                  <Text style={s.actionEmoji}>🎁</Text>
                  <Text style={s.actionLabel}>Regalar 10🪙</Text>
                </Pressable>
              </View>
            )}
            {game === 'riddleAsk' && !busy && (
              <Pressable
                style={[s.btn, s.margin]}
                onPress={() => setGame('none')}
              >
                <Text style={s.btnText}>Esperando su respuesta… (volver)</Text>
              </Pressable>
            )}
          </View>
        )}
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  flex1: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingTop: 30,
  },
  title: { color: C.text, fontSize: 22, fontWeight: '800' },
  close: { color: C.dim, fontSize: 22 },
  body: { padding: 20, gap: 14, alignItems: 'stretch' },
  dim: { color: C.dim, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  err: {
    color: C.red,
    marginHorizontal: 20,
    marginBottom: 8,
    textAlign: 'center',
  },
  btn: {
    backgroundColor: C.cyan,
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
  },
  btnAlt: { backgroundColor: C.pink },
  btnText: { color: C.bg, fontWeight: '800', fontSize: 15 },
  link: { color: C.cyan, fontWeight: '800' },
  margin: { margin: 16 },
  found: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 18,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.line,
  },
  foundEmoji: { fontSize: 30 },
  foundName: { flex: 1, color: C.text, fontSize: 16, fontWeight: '700' },
  request: {
    padding: 16,
    borderRadius: 18,
    backgroundColor: '#1d1430',
    borderWidth: 1,
    borderColor: C.pink,
    gap: 10,
  },
  reqTitle: {
    color: C.text,
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
  },
  token: { color: C.yellow, fontWeight: '900', fontSize: 18 },
  row: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  duo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  half: { alignItems: 'center', width: '44%' },
  heart: { fontSize: 26 },
  petName: { color: C.text, fontWeight: '800', marginTop: -8 },
  log: { flex: 1, marginHorizontal: 12 },
  logBody: { gap: 8, paddingVertical: 8 },
  bubble: { padding: 10, borderRadius: 16, maxWidth: '85%' },
  bubbleMe: { alignSelf: 'flex-start', backgroundColor: C.card },
  bubbleThem: { alignSelf: 'flex-end', backgroundColor: '#22183a' },
  bubbleName: { color: C.dim, fontSize: 11, fontWeight: '800' },
  bubbleText: { color: C.text, fontSize: 15, lineHeight: 21 },
  panel: {
    margin: 12,
    padding: 14,
    borderRadius: 18,
    backgroundColor: C.card,
    gap: 10,
  },
  panelTitle: {
    color: C.text,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  hand: {
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 2,
    borderColor: C.pink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handEmoji: { fontSize: 34 },
  off: { opacity: 0.4 },
  field: {
    flex: 1,
    backgroundColor: C.bg,
    color: C.text,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 46,
    borderWidth: 1,
    borderColor: C.line,
  },
  send: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: C.cyan,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: { flexDirection: 'row', gap: 8, padding: 12 },
  action: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 16,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.line,
  },
  actionEmoji: { fontSize: 24 },
  actionLabel: { color: C.dim, fontSize: 11, fontWeight: '700', marginTop: 2 },
});
