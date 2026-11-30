/**
 * Cyber Pet — una cibermascota con ojos adorables cuyo cerebro es Qwen,
 * ejecutándose en local en el móvil (motor llama.rn, como PocketPal AI).
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import Eyes, { BG } from './src/Eyes';
import {
  ChatMessage,
  MODELS,
  Mood,
  QwenModel,
  chat,
  deleteModel,
  downloadModel,
  isDownloaded,
  loadModel,
} from './src/brain';
import {
  WHISPER,
  deleteWhisper,
  downloadWhisper,
  isWhisperDownloaded,
  loadWhisper,
  onSpeakingChange,
  requestMicPermission,
  say,
  setVoiceOn,
  shutUp,
  startListening,
  stopListening,
} from './src/voice';

const PET_NAME = 'Pixi';
const SLEEP_AFTER_MS = 60_000;

type Phase = 'setup' | 'loading' | 'ready';

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <Main />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function Main() {
  const [phase, setPhase] = useState<Phase>('setup');
  const [loadPct, setLoadPct] = useState(0);
  const [modelName, setModelName] = useState('');
  const [hasEar, setHasEar] = useState(false);

  const start = useCallback(async (m: QwenModel) => {
    setPhase('loading');
    setModelName(m.name);
    setLoadPct(0);
    try {
      await loadModel(m, setLoadPct);
      // El oído (Whisper) es opcional: si no está, se habla escribiendo
      setHasEar(await loadWhisper().catch(() => false));
      setPhase('ready');
    } catch (e: any) {
      Alert.alert('No pude despertar', String(e?.message ?? e));
      setPhase('setup');
    }
  }, []);

  if (phase === 'setup') {
    return <Setup onStart={start} />;
  }
  if (phase === 'loading') {
    return (
      <View style={styles.center}>
        <Eyes mood="sleepy" talking={false} />
        <Text style={styles.title}>{PET_NAME} se está despertando…</Text>
        <Text style={styles.dim}>
          Cargando {modelName} · {Math.round(loadPct * 100)}%
        </Text>
      </View>
    );
  }
  return (
    <Pet
      modelName={modelName}
      hasEar={hasEar}
      onChangeModel={() => setPhase('setup')}
    />
  );
}

/* ---------------- Pantalla de configuración ---------------- */

function Setup({ onStart }: { onStart: (m: QwenModel) => void }) {
  const [downloaded, setDownloaded] = useState<Record<string, boolean>>({});
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [earHave, setEarHave] = useState(false);
  const [earPct, setEarPct] = useState<number | null>(null);

  const refresh = useCallback(async () => {
    const entries = await Promise.all(
      MODELS.map(async m => [m.id, await isDownloaded(m)] as const),
    );
    setDownloaded(Object.fromEntries(entries));
    setEarHave(await isWhisperDownloaded());
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const download = async (m: QwenModel) => {
    setProgress(p => ({ ...p, [m.id]: 0 }));
    try {
      await downloadModel(m, f => setProgress(p => ({ ...p, [m.id]: f })));
      await refresh();
    } catch (e: any) {
      Alert.alert('Error de descarga', String(e?.message ?? e));
    } finally {
      setProgress(p => {
        const rest = { ...p };
        delete rest[m.id];
        return rest;
      });
    }
  };

  const downloadEar = async () => {
    setEarPct(0);
    try {
      await downloadWhisper(setEarPct);
      await refresh();
    } catch (e: any) {
      Alert.alert('Error de descarga', String(e?.message ?? e));
    } finally {
      setEarPct(null);
    }
  };

  const removeEar = () =>
    Alert.alert('Borrar oído', `¿Borrar ${WHISPER.name} del móvil?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: async () => {
          await deleteWhisper();
          refresh();
        },
      },
    ]);

  const remove = (m: QwenModel) =>
    Alert.alert('Borrar modelo', `¿Borrar ${m.name} del móvil?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: async () => {
          await deleteModel(m);
          refresh();
        },
      },
    ]);

  return (
    <ScrollView contentContainerStyle={styles.setup}>
      <Eyes mood="happy" talking={false} />
      <Text style={styles.title}>¡Hola! Soy {PET_NAME} ✨</Text>
      <Text style={styles.dim}>
        Elige un cerebro Qwen. Se descarga una sola vez y después funciono sin
        internet, 100% dentro de tu móvil.
      </Text>
      {MODELS.map(m => {
        const p = progress[m.id];
        const isDl = p !== undefined;
        const have = downloaded[m.id];
        return (
          <View key={m.id} style={styles.card}>
            <View style={styles.flex1}>
              <Text style={styles.cardTitle}>{m.name}</Text>
              <Text style={styles.dim}>
                {m.size} · {m.note}
              </Text>
              {isDl && (
                <View style={styles.bar}>
                  <View
                    style={[
                      styles.barFill,
                      { width: `${Math.round(p * 100)}%` },
                    ]}
                  />
                </View>
              )}
            </View>
            {isDl ? (
              <Text style={styles.pct}>{Math.round(p * 100)}%</Text>
            ) : have ? (
              <View style={styles.cardActions}>
                <Pressable style={styles.btn} onPress={() => onStart(m)}>
                  <Text style={styles.btnText}>Despertar</Text>
                </Pressable>
                <Pressable onPress={() => remove(m)}>
                  <Text style={styles.link}>borrar</Text>
                </Pressable>
              </View>
            ) : (
              <Pressable
                style={[styles.btn, styles.btnAlt]}
                onPress={() => download(m)}
              >
                <Text style={styles.btnText}>Descargar</Text>
              </Pressable>
            )}
          </View>
        );
      })}

      <Text style={styles.section}>🎤 Oído (opcional)</Text>
      <View style={styles.card}>
        <View style={styles.flex1}>
          <Text style={styles.cardTitle}>{WHISPER.name}</Text>
          <Text style={styles.dim}>
            {WHISPER.size} · Para hablarme con la voz, sin internet
          </Text>
          {earPct !== null && (
            <View style={styles.bar}>
              <View
                style={[
                  styles.barFill,
                  { width: `${Math.round(earPct * 100)}%` },
                ]}
              />
            </View>
          )}
        </View>
        {earPct !== null ? (
          <Text style={styles.pct}>{Math.round(earPct * 100)}%</Text>
        ) : earHave ? (
          <View style={styles.cardActions}>
            <Text style={styles.ok}>✓ Listo</Text>
            <Pressable onPress={removeEar}>
              <Text style={styles.link}>borrar</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable style={[styles.btn, styles.btnAlt]} onPress={downloadEar}>
            <Text style={styles.btnText}>Descargar</Text>
          </Pressable>
        )}
      </View>
    </ScrollView>
  );
}

/* ---------------- La mascota ---------------- */

function Pet({
  modelName,
  hasEar,
  onChangeModel,
}: {
  modelName: string;
  hasEar: boolean;
  onChangeModel: () => void;
}) {
  const [mood, setMood] = useState<Mood>('happy');
  const [bubble, setBubble] = useState(
    `[ ¡Bip bip! Hola, soy ${PET_NAME}. ¡Háblame! ]`,
  );
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voice, setVoice] = useState(true);
  const micAllowed = useRef(false);
  const listeningRef = useRef(false);
  const history = useRef<ChatMessage[]>([]);
  const lastActivity = useRef(Date.now());
  const moodTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );

  const touch = () => {
    lastActivity.current = Date.now();
  };

  // Vuelve a "neutral" un rato después de cada emoción
  const setMoodFor = useCallback((m: Mood, ms = 6000) => {
    setMood(m);
    clearTimeout(moodTimer.current);
    if (m !== 'neutral') {
      moodTimer.current = setTimeout(() => setMood('neutral'), ms);
    }
  }, []);

  useEffect(() => onSpeakingChange(setSpeaking), []);

  const toggleVoice = () => {
    setVoiceOn(!voice);
    setVoice(!voice);
  };

  // Se duerme si no le haces caso
  useEffect(() => {
    const id = setInterval(() => {
      if (
        !busy &&
        !listening &&
        !speaking &&
        Date.now() - lastActivity.current > SLEEP_AFTER_MS
      ) {
        clearTimeout(moodTimer.current);
        setMood('sleepy');
      }
    }, 5000);
    return () => clearInterval(id);
  }, [busy, listening, speaking]);

  const poke = () => {
    if (busy || listening) return;
    const wasAsleep = mood === 'sleepy';
    touch();
    setMoodFor('surprised', 700);
    setTimeout(
      () => setMoodFor(Math.random() < 0.3 ? 'love' : 'happy', 2500),
      700,
    );
    const line = wasAsleep
      ? '¡¿Eh?! …ah, eras tú. Bip. 💤'
      : ['¡Jiji, cosquillas!', '¡Bip!', 'Nyaa~ ♥', '¡Oye! jiji'][
          Math.floor(Math.random() * 4)
        ];
    setBubble(line);
    say(line);
  };

  const ask = async (text: string) => {
    if (!text || busy) return;
    touch();
    shutUp();
    setBusy(true);
    setMood('thinking');
    setBubble('…');
    history.current.push({ role: 'user', content: text });
    try {
      const reply = await chat(PET_NAME, history.current, (partial, m) => {
        if (m) setMood(m);
        if (partial) setBubble(partial);
      });
      history.current.push({ role: 'assistant', content: reply.text });
      setBubble(reply.text || '…bip?');
      setMoodFor(reply.mood);
      say(reply.text);
    } catch (e: any) {
      setBubble(`Bzzt… error: ${e?.message ?? e}`);
      setMoodFor('sad');
    } finally {
      setBusy(false);
      touch();
    }
  };

  const send = () => {
    const text = input.trim();
    setInput('');
    ask(text);
  };

  // Mantén pulsado el micro para hablar, suelta para que te responda
  const micDown = async () => {
    if (busy) return;
    if (!micAllowed.current) {
      micAllowed.current = await requestMicPermission();
      if (!micAllowed.current) {
        setBubble('Necesito permiso de micrófono para oírte 🥺');
        setMoodFor('sad', 3000);
      }
      return; // el usuario soltó el botón mientras aceptaba el permiso
    }
    touch();
    shutUp();
    clearTimeout(moodTimer.current);
    listeningRef.current = true;
    setListening(true);
    setMood('listening');
    setBubble('Te escucho… 👂');
    try {
      startListening();
    } catch (e: any) {
      listeningRef.current = false;
      setListening(false);
      setBubble(`Bzzt… el micro falló: ${e?.message ?? e}`);
      setMoodFor('sad');
    }
  };

  const micUp = async () => {
    if (!listeningRef.current) return;
    listeningRef.current = false;
    setListening(false);
    setMood('thinking');
    setBubble('…');
    try {
      const heard = await stopListening();
      if (heard) {
        await ask(heard);
      } else {
        setBubble('¿Eh? No te he oído bien… ¡otra vez! 🎤');
        setMoodFor('sad', 2500);
      }
    } catch (e: any) {
      setBubble(`Bzzt… no te entendí: ${e?.message ?? e}`);
      setMoodFor('sad');
    }
  };

  return (
    <KeyboardAvoidingView style={styles.flex1} behavior="padding">
      <View style={styles.header}>
        <Text style={styles.name}>{PET_NAME}</Text>
        <View style={styles.headerRight}>
          <Pressable onPress={toggleVoice} hitSlop={10}>
            <Text style={styles.icon}>{voice ? '🔊' : '🔇'}</Text>
          </Pressable>
          <Pressable onPress={onChangeModel}>
            <Text style={styles.link}>{modelName} ⚙︎</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.face}>
        <Eyes
          mood={mood}
          talking={speaking || (busy && mood !== 'thinking')}
          onPoke={poke}
        />
      </View>

      <View style={styles.bubble}>
        <ScrollView>
          <Text style={styles.bubbleText}>{bubble}</Text>
        </ScrollView>
      </View>

      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          value={input}
          onChangeText={t => {
            setInput(t);
            touch();
          }}
          placeholder={`Dile algo a ${PET_NAME}…`}
          placeholderTextColor="#5b6479"
          onSubmitEditing={send}
          returnKeyType="send"
          editable={!busy && !listening}
        />
        {hasEar && (
          <Pressable
            style={[
              styles.send,
              styles.mic,
              listening && styles.micOn,
              busy && styles.disabled,
            ]}
            onPressIn={micDown}
            onPressOut={micUp}
            disabled={busy}
          >
            <Text style={styles.sendText}>🎤</Text>
          </Pressable>
        )}
        <Pressable
          style={[styles.send, busy && styles.disabled]}
          onPress={send}
          disabled={busy}
        >
          {busy ? (
            <ActivityIndicator color={BG} />
          ) : (
            <Text style={styles.sendText}>➤</Text>
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  flex1: { flex: 1 },
  disabled: { opacity: 0.5 },
  cardActions: { alignItems: 'flex-end', gap: 6 },
  section: { color: '#eaf6ff', fontSize: 16, fontWeight: '700', marginTop: 10 },
  ok: { color: '#7dffb3', fontWeight: '700' },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  icon: { fontSize: 20 },
  mic: { backgroundColor: '#ff7ab8' },
  micOn: { backgroundColor: '#ffe066', transform: [{ scale: 1.15 }] },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  setup: { padding: 20, paddingTop: 40, gap: 14 },
  title: {
    color: '#eaf6ff',
    fontSize: 24,
    fontWeight: '700',
    textAlign: 'center',
  },
  dim: { color: '#8b95ab', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#141a2b',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#202a44',
  },
  cardTitle: {
    color: '#eaf6ff',
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 2,
  },
  bar: {
    height: 6,
    backgroundColor: '#202a44',
    borderRadius: 3,
    marginTop: 10,
    overflow: 'hidden',
  },
  barFill: { height: 6, backgroundColor: '#5ef2ff' },
  pct: { color: '#5ef2ff', fontWeight: '700', fontSize: 16 },
  btn: {
    backgroundColor: '#5ef2ff',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 14,
  },
  btnAlt: { backgroundColor: '#ff7ab8' },
  btnText: { color: BG, fontWeight: '800' },
  link: { color: '#8b95ab', fontSize: 13 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  name: { color: '#eaf6ff', fontSize: 20, fontWeight: '800', letterSpacing: 1 },
  face: { flex: 1, justifyContent: 'center' },
  bubble: {
    marginHorizontal: 16,
    marginBottom: 12,
    maxHeight: 160,
    backgroundColor: '#141a2b',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#202a44',
    padding: 16,
  },
  bubbleText: {
    color: '#eaf6ff',
    fontSize: 17,
    lineHeight: 24,
    textAlign: 'center',
  },
  inputRow: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  input: {
    flex: 1,
    backgroundColor: '#141a2b',
    color: '#eaf6ff',
    borderRadius: 24,
    paddingHorizontal: 18,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#202a44',
  },
  send: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#5ef2ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendText: { color: BG, fontSize: 20, fontWeight: '900' },
});
