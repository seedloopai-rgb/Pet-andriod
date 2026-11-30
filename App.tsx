/**
 * Cyber Pet — una cibermascota tipo tamagotchi con ojos adorables cuyo
 * cerebro es Qwen, ejecutándose en local en el móvil (llama.rn, como
 * PocketPal AI). Oye con Whisper y habla con la voz del sistema.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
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
  updateMemory,
} from './src/brain';
import * as P from './src/pet';
import { SaveData, Settings, freshSave, load, save } from './src/storage';
import {
  ActionBar,
  ActionId,
  ExerciseGame,
  FoodMenu,
  Fx,
  FxLayer,
  HospitalBanner,
  SettingsSheet,
  StatBars,
} from './src/ui';
import {
  SpanishVoice,
  VOICE_PRESETS,
  WHISPER,
  applyVoice,
  deleteWhisper,
  downloadWhisper,
  getSpanishVoices,
  installVoices,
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

type Phase = 'boot' | 'setup' | 'loading' | 'ready';
const NIGHT = '#070a12';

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
  const [phase, setPhase] = useState<Phase>('boot');
  const [loadPct, setLoadPct] = useState(0);
  const [data, setData] = useState<SaveData | null>(null);
  const [hasEar, setHasEar] = useState(false);

  /** Cambia los datos y los guarda en disco. */
  const update = useCallback((fn: (d: SaveData) => SaveData) => {
    setData(prev => {
      if (!prev) return prev;
      const next = fn(prev);
      save(next);
      return next;
    });
  }, []);

  const start = useCallback(
    async (m: QwenModel) => {
      setPhase('loading');
      setLoadPct(0);
      update(d => ({ ...d, settings: { ...d.settings, modelId: m.id } }));
      try {
        await loadModel(m, setLoadPct);
        // El oído (Whisper) es opcional: si no está, se habla escribiendo
        setHasEar(await loadWhisper().catch(() => false));
        setPhase('ready');
      } catch (e: any) {
        Alert.alert('No pude despertar', String(e?.message ?? e));
        setPhase('setup');
      }
    },
    [update],
  );

  // Al abrir: carga la partida y, si ya había un cerebro elegido, lo usa
  useEffect(() => {
    (async () => {
      const d = await load();
      d.pet = P.tick(d.pet); // el tiempo que pasó con la app cerrada
      setData(d);
      save(d);
      applyVoice(d.settings);
      setVoiceOn(d.settings.voiceOn);
      const m = MODELS.find(x => x.id === d.settings.modelId);
      if (m && (await isDownloaded(m))) {
        start(m);
      } else {
        setPhase('setup');
      }
    })();
  }, [start]);

  if (!data || phase === 'boot') {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#5ef2ff" />
      </View>
    );
  }
  const name = data.settings.petName;
  const model = MODELS.find(x => x.id === data.settings.modelId);

  if (phase === 'setup') {
    return <Setup petName={name} onStart={start} />;
  }
  if (phase === 'loading') {
    return (
      <View style={styles.center}>
        <Eyes mood="sleeping" talking={false} />
        <Text style={styles.title}>{name} se está despertando…</Text>
        <Text style={styles.dim}>
          Cargando {model?.name} · {Math.round(loadPct * 100)}%
        </Text>
      </View>
    );
  }
  return (
    <Pet
      data={data}
      update={update}
      hasEar={hasEar}
      modelName={model?.name ?? ''}
      onChangeModel={() => setPhase('setup')}
    />
  );
}

/* ---------------- Pantalla de configuración ---------------- */

function Setup({
  petName,
  onStart,
}: {
  petName: string;
  onStart: (m: QwenModel) => void;
}) {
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

  const confirmDelete = (label: string, fn: () => Promise<void>) =>
    Alert.alert('Borrar', `¿Borrar ${label} del móvil?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: async () => {
          await fn();
          refresh();
        },
      },
    ]);

  return (
    <ScrollView contentContainerStyle={styles.setup}>
      <Eyes mood="happy" talking={false} />
      <Text style={styles.title}>¡Hola! Soy {petName} ✨</Text>
      <Text style={styles.dim}>
        Elige mi cerebro Qwen. Se descarga una sola vez y después funciono sin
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
              <Text style={styles.dimLeft}>
                {m.size} · {m.note}
              </Text>
              {isDl && <Progress value={p} />}
            </View>
            {isDl ? (
              <Text style={styles.pct}>{Math.round(p * 100)}%</Text>
            ) : have ? (
              <View style={styles.cardActions}>
                <Pressable style={styles.btn} onPress={() => onStart(m)}>
                  <Text style={styles.btnText}>Despertar</Text>
                </Pressable>
                <Pressable
                  onPress={() => confirmDelete(m.name, () => deleteModel(m))}
                >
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
          <Text style={styles.dimLeft}>
            {WHISPER.size} · Para hablarme con la voz, sin internet
          </Text>
          {earPct !== null && <Progress value={earPct} />}
        </View>
        {earPct !== null ? (
          <Text style={styles.pct}>{Math.round(earPct * 100)}%</Text>
        ) : earHave ? (
          <View style={styles.cardActions}>
            <Text style={styles.ok}>✓ Listo</Text>
            <Pressable
              onPress={() => confirmDelete(WHISPER.name, deleteWhisper)}
            >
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

const Progress = ({ value }: { value: number }) => (
  <View style={styles.bar}>
    <View style={[styles.barFill, { width: `${Math.round(value * 100)}%` }]} />
  </View>
);

/* ---------------- La mascota ---------------- */

const NEED_LINES: Record<P.StatKey, string[]> = {
  hunger: ['Tengo hambre… 🍎', '¿Hay algo de comer? Mi barriguita ruge 🥺'],
  happiness: ['Me aburro… ¿jugamos? 🥺', 'Hazme caso, porfa… 💔'],
  hygiene: ['Estoy sucia… ¿un baño? 🛁', 'Huelo raro… 🫧'],
  energy: ['Tengo muuucho sueño… 😪', 'Se me cierran los ojitos… 💤'],
  health: ['No me encuentro bien… 🤒', 'Estoy malita… cuídame 🥺'],
};
const NEED_MOOD: Record<P.StatKey, Mood> = {
  hunger: 'sad',
  happiness: 'sad',
  hygiene: 'sad',
  energy: 'sleepy',
  health: 'sick',
};

function Pet({
  data,
  update,
  hasEar,
  modelName,
  onChangeModel,
}: {
  data: SaveData;
  update: (fn: (d: SaveData) => SaveData) => void;
  hasEar: boolean;
  modelName: string;
  onChangeModel: () => void;
}) {
  const { pet, settings } = data;
  const name = settings.petName;
  const [mood, setMood] = useState<Mood | null>('happy');
  const [bubble, setBubble] = useState(`¡Bip bip! ¡Hola! Soy ${name} 💙`);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [fx, setFx] = useState<Fx[]>([]);
  const [sheet, setSheet] = useState<'food' | 'gym' | 'settings' | null>(null);
  const [voices, setVoices] = useState<SpanishVoice[]>([]);

  const dataRef = useRef(data);
  dataRef.current = data;
  const micAllowed = useRef(false);
  const listeningRef = useRef(false);
  const moodTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const events = useRef<string[]>([]);
  const lastNeedAt = useRef(Date.now());
  const fxId = useRef(0);

  const ctxInfo = () => {
    const d = dataRef.current;
    return {
      petName: d.settings.petName,
      feeling: P.describeForAI(d.pet),
      memory: d.memory,
      events: events.current.splice(0),
      ageDays: P.ageDays(d.pet),
    };
  };

  /** Emoción pasajera; luego vuelve a la que toque según sus necesidades. */
  const flash = useCallback((m: Mood, ms = 6000) => {
    setMood(m);
    clearTimeout(moodTimer.current);
    moodTimer.current = setTimeout(() => setMood(null), ms);
  }, []);

  const popFx = (emoji?: string, n = 3) => {
    if (!emoji) return;
    const items = Array.from({ length: n }, () => ({
      id: ++fxId.current,
      emoji,
    }));
    setFx(f => [...f, ...items]);
  };

  const speak = (text: string) => {
    setBubble(text);
    say(text);
  };

  useEffect(() => onSpeakingChange(setSpeaking), []);

  // Reloj del tamagotchi: el tiempo pasa y sus necesidades bajan
  useEffect(() => {
    const step = () => {
      const t = Date.now();
      setNow(t);
      const before = dataRef.current.pet;
      const after = P.tick(before, t);
      if (before.status !== 'hospital' && after.status === 'hospital') {
        shutUp();
        speak(
          `¡Ay! ${name} se ha puesto malita y se la han llevado al hospital 🚑`,
        );
        events.current.push('te pusiste malita y fuiste al hospital');
      } else if (before.status === 'hospital' && after.status === 'awake') {
        speak('¡Ya estoy curada! 🩹 Pero cuídame más, ¿vale? 🥺');
        flash('love', 5000);
        popFx('❤️', 5);
        events.current.push('acabas de volver del hospital, ya curada');
      } else if (before.status === 'sleeping' && after.status === 'awake') {
        speak('¡Buenos días! He dormido genial ☀️');
        popFx('☀️');
      }
      update(d => ({ ...d, pet: after }));
    };
    const id = setInterval(step, 5000);
    // al volver a la app desde segundo plano
    const sub = AppState.addEventListener('change', st => {
      if (st === 'active') step();
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [update, name]);

  // De vez en cuando te dice lo que necesita
  useEffect(() => {
    if (busy || listening || speaking || pet.status !== 'awake') return;
    const need = P.topNeed(pet.stats);
    if (!need || now - lastNeedAt.current < 45_000) return;
    lastNeedAt.current = now;
    const lines = NEED_LINES[need];
    speak(lines[Math.floor(Math.random() * lines.length)]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now]);

  // Emoción que se ve: la pasajera, o la que marca su estado
  const need = P.topNeed(pet.stats);
  const shownMood: Mood =
    pet.status === 'hospital'
      ? 'sick'
      : pet.status === 'sleeping'
      ? 'sleeping'
      : mood ?? (need ? NEED_MOOD[need] : 'neutral');

  /* ---------- Acciones de cuidado ---------- */

  const result = (r: P.ActionResult, event?: string, m: Mood = 'happy') => {
    update(d => ({ ...d, pet: r.pet }));
    speak(r.line);
    popFx(r.fx);
    if (r.ok) {
      flash(m, 3500);
      if (event) events.current.push(event);
    } else {
      flash('sad', 2500);
    }
  };

  const onAction = (a: ActionId) => {
    shutUp();
    if (a === 'feed') setSheet('food');
    if (a === 'exercise') {
      if (pet.stats.energy < 15) {
        result(P.exercise(pet, 0));
      } else {
        setSheet('gym');
      }
    }
    if (a === 'wash') result(P.wash(pet), 'tu humano te ha dado un baño');
    if (a === 'sleep') {
      const wasAsleep = pet.status === 'sleeping';
      result(
        P.sleep(pet),
        wasAsleep ? 'tu humano te ha despertado' : undefined,
        wasAsleep ? 'sleepy' : 'sleeping',
      );
    }
  };

  const onFood = (f: P.Food) => {
    setSheet(null);
    const r = P.feed(dataRef.current.pet, f);
    result(r, `tu humano te ha dado de comer: ${f.name}`, 'eating');
  };

  const onGymDone = useCallback((score: number) => {
    const r = P.exercise(dataRef.current.pet, score);
    setTimeout(() => {
      setSheet(null);
      result(r, `has hecho ejercicio con tu humano (${score} flexiones)`);
    }, 1200);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const poke = () => {
    if (busy || listening) return;
    if (pet.status === 'sleeping') {
      speak('Zzz… mmm… cinco minutitos más… 💤');
      return;
    }
    if (pet.status === 'hospital') {
      speak('Gracias por venir a verme… 🥺');
      return;
    }
    update(d => ({ ...d, pet: P.pet(d.pet) }));
    flash('surprised', 600);
    setTimeout(() => flash(Math.random() < 0.3 ? 'love' : 'happy', 2500), 600);
    popFx(Math.random() < 0.5 ? '💕' : '✨', 2);
    const lines = [
      '¡Jiji, cosquillas!',
      '¡Bip!',
      'Nyaa~ ♥',
      '¡Oye! jiji',
      '¡Más mimos!',
    ];
    speak(lines[Math.floor(Math.random() * lines.length)]);
  };

  /* ---------- Conversación ---------- */

  const ask = async (text: string) => {
    if (!text || busy) return;
    shutUp();
    // hablarle la despierta (un poco gruñona)
    if (dataRef.current.pet.status === 'sleeping') {
      update(d => ({ ...d, pet: { ...d.pet, status: 'awake' } }));
      events.current.push('te acaban de despertar hablándote, tienes sueño');
    }
    setBusy(true);
    setMood('thinking');
    setBubble('…');
    const userMsg: ChatMessage = { role: 'user', content: text };
    const history = [...dataRef.current.history, userMsg];
    update(d => ({ ...d, history }));
    try {
      const reply = await chat(ctxInfo(), history, (partial, m) => {
        if (m) setMood(m);
        if (partial) setBubble(partial);
      });
      const answer = reply.text || '…bip?';
      setBubble(answer);
      flash(reply.mood);
      say(answer);
      const full = [
        ...history,
        { role: 'assistant' as const, content: answer },
      ];
      const since = dataRef.current.sinceMemory + 1;
      update(d => ({
        ...d,
        history: full,
        sinceMemory: since,
        pet: P.chatted(d.pet),
      }));
      // Cada 4 intercambios, apunta en su "diario" lo que sabe de ti
      if (since >= 4) {
        updateMemory(
          dataRef.current.settings.petName,
          dataRef.current.memory,
          full.slice(-8),
        ).then(memory => update(d => ({ ...d, memory, sinceMemory: 0 })));
      }
    } catch (e: any) {
      setBubble(`Bzzt… error: ${e?.message ?? e}`);
      flash('sad');
    } finally {
      setBusy(false);
    }
  };

  const send = () => {
    const text = input.trim();
    setInput('');
    ask(text);
  };

  // Mantén pulsado el micro para hablar, suelta para que te responda
  const micDown = async () => {
    if (busy || listeningRef.current) return;
    if (!micAllowed.current) {
      micAllowed.current = await requestMicPermission();
      if (!micAllowed.current) {
        setBubble('Necesito permiso de micrófono para oírte 🥺');
        flash('sad', 3000);
      } else {
        setBubble('¡Gracias! Ahora mantén pulsado 🎤 y háblame');
      }
      return; // soltó el botón mientras aceptaba el permiso
    }
    shutUp();
    clearTimeout(moodTimer.current);
    listeningRef.current = true;
    setListening(true);
    setMood('listening');
    setBubble('Te escucho… 👂');
    try {
      await startListening();
    } catch (e: any) {
      listeningRef.current = false;
      setListening(false);
      setBubble(`Bzzt… el micro falló: ${e?.message ?? e}`);
      flash('sad');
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
        flash('sad', 2500);
      }
    } catch (e: any) {
      setBubble(`Bzzt… no te entendí: ${e?.message ?? e}`);
      flash('sad');
    }
  };

  /* ---------- Ajustes ---------- */

  const setSettings = (patch: Partial<Settings>) =>
    update(d => {
      const s = { ...d.settings, ...patch };
      applyVoice(s);
      setVoiceOn(s.voiceOn);
      return { ...d, settings: s };
    });

  const openSettings = () => {
    shutUp();
    setSheet('settings');
    getSpanishVoices().then(setVoices);
  };

  const resetPet = () =>
    Alert.alert(
      'Adoptar una mascota nueva',
      `${name} se irá para siempre y empezarás con un huevo nuevo. ¿Seguro?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sí, adoptar',
          style: 'destructive',
          onPress: () => {
            setSheet(null);
            const fresh = freshSave();
            update(d => ({ ...fresh, settings: d.settings }));
            speak('¡Hola! Acabo de nacer 🐣 ¿Cómo te llamas?');
            popFx('🐣', 4);
          },
        },
      ],
    );

  const inHospital = pet.status === 'hospital';
  const asleep = pet.status === 'sleeping';
  const age = P.ageDays(pet);

  return (
    <KeyboardAvoidingView style={styles.flex1} behavior="padding">
      <View style={styles.header}>
        <Text style={styles.name}>
          {name}
          <Text style={styles.age}>
            {'  '}
            {age === 0 ? '🐣 recién nacida' : `🎂 ${age} días`}
          </Text>
        </Text>
        <View style={styles.headerRight}>
          <Pressable
            onPress={() => setSettings({ voiceOn: !settings.voiceOn })}
            hitSlop={10}
          >
            <Text style={styles.icon}>{settings.voiceOn ? '🔊' : '🔇'}</Text>
          </Pressable>
          <Pressable onPress={openSettings} hitSlop={10}>
            <Text style={styles.icon}>⚙️</Text>
          </Pressable>
        </View>
      </View>

      <StatBars stats={pet.stats} />
      {inHospital && (
        <HospitalBanner
          progress={P.hospitalProgress(pet, now)}
          msLeft={Math.max(0, pet.hospitalUntil - now)}
        />
      )}

      <View style={[styles.face, asleep && styles.night]}>
        <Eyes
          bg={asleep ? NIGHT : BG}
          mood={shownMood}
          talking={speaking || (busy && shownMood !== 'thinking')}
          onPoke={poke}
        />
        {asleep && <Text style={styles.zzz}>z Z z</Text>}
        {inHospital && <Text style={styles.bandage}>🩹</Text>}
        <FxLayer
          items={fx}
          onEnd={id => setFx(f => f.filter(x => x.id !== id))}
        />
      </View>

      <View style={styles.bubble}>
        <ScrollView>
          <Text style={styles.bubbleText}>{bubble}</Text>
        </ScrollView>
      </View>

      <ActionBar
        sleeping={asleep}
        disabled={busy || listening || inHospital}
        onAction={onAction}
      />

      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          value={input}
          onChangeText={setInput}
          placeholder={`Dile algo a ${name}…`}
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

      <FoodMenu
        visible={sheet === 'food'}
        onClose={() => setSheet(null)}
        onPick={onFood}
      />
      <ExerciseGame
        visible={sheet === 'gym'}
        petName={name}
        onDone={onGymDone}
        onClose={() => setSheet(null)}
      />
      <SettingsSheet
        visible={sheet === 'settings'}
        onClose={() => setSheet(null)}
        petName={name}
        onRename={n => setSettings({ petName: n })}
        pitch={settings.pitch}
        rate={settings.rate}
        voiceId={settings.voiceId}
        voices={voices}
        presets={VOICE_PRESETS}
        onVoice={v => setSettings(v)}
        onTestVoice={() => {
          setVoiceOn(true);
          say(`¡Hola! Soy ${name}, ¿te gusta mi vocecita? Nyaa~`);
          setVoiceOn(settings.voiceOn);
        }}
        onInstallVoices={installVoices}
        memory={data.memory}
        onForget={() =>
          update(d => ({ ...d, memory: [], history: [], sinceMemory: 0 }))
        }
        modelName={modelName}
        onChangeModel={() => {
          setSheet(null);
          onChangeModel();
        }}
        onReset={resetPet}
        ageDays={age}
        hospitalVisits={pet.hospitalVisits}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  flex1: { flex: 1 },
  disabled: { opacity: 0.5 },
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
  dimLeft: { color: '#8b95ab', fontSize: 13, lineHeight: 18 },
  section: { color: '#eaf6ff', fontSize: 16, fontWeight: '700', marginTop: 10 },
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
  cardActions: { alignItems: 'flex-end', gap: 6 },
  ok: { color: '#7dffb3', fontWeight: '700' },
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
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  name: {
    color: '#eaf6ff',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 1,
  },
  age: { color: '#8b95ab', fontSize: 13, fontWeight: '600', letterSpacing: 0 },
  icon: { fontSize: 20 },
  face: { flex: 1, justifyContent: 'center' },
  night: { backgroundColor: NIGHT },
  zzz: {
    position: 'absolute',
    top: '18%',
    right: '16%',
    color: '#9b8cff',
    fontSize: 22,
    fontWeight: '800',
  },
  bandage: { position: 'absolute', top: '22%', left: '18%', fontSize: 34 },
  bubble: {
    marginHorizontal: 16,
    marginBottom: 10,
    maxHeight: 120,
    backgroundColor: '#141a2b',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#202a44',
    padding: 14,
  },
  bubbleText: {
    color: '#eaf6ff',
    fontSize: 16,
    lineHeight: 23,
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
  mic: { backgroundColor: '#ff7ab8' },
  micOn: { backgroundColor: '#ffe066', transform: [{ scale: 1.15 }] },
});
