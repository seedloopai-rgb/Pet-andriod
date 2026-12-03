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
  Vibration,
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
import Face from './src/PetFace';
import {
  ChatMessage,
  MODELS,
  Mood,
  QwenModel,
  chat,
  deleteModel,
  downloadModel,
  isDownloaded,
  BrainUsed,
  getStats,
  hasLocalBrain,
  ensureLocal,
  localLoaded,
  localModelId,
  onlineReady,
  releaseLocal,
  setLocalModel,
  setBrainProfile,
  setQuickStats,
  warmup,
  loadModel,
  setOnline,
  setSearch,
  setPractice,
  updateMemory,
} from './src/brain';
import { langById } from './src/langs';
import GeminiSetup, { GeminiSettings } from './src/GeminiSetup';
import SearchSettings from './src/SearchSettings';
import SensorSettings from './src/SensorSettings';
import CandlesGame from './src/CandlesGame';
import { DiceGame, RaceGame, ReflexGame, TicTacToeGame } from './src/duels';
import HockeyGame from './src/HockeyGame';
import DragFood from './src/DragFood';
import { quickReply } from './src/quick';
import {
  MotionEvent,
  onMotion,
  hasStepCounter,
  requestStepsPermission,
  setStepsOn,
  shakeLevel,
  stepsAllowed,
} from './src/motion';
import { addSteps, rewardSteps } from './src/steps';
import {
  MIN_RAM_GB,
  MemInfo,
  PROFILES,
  Profile,
  fits,
  memInfo,
  onTrimMemory,
  profileFor,
  ramGb,
  whatToFree,
} from './src/memory';

/** 🌍 Idioma que practica: el cerebro habla en él y la voz lo lee. */
function applyPractice(p: {
  lang: string | null;
  level: 'easy' | 'mid' | 'pro';
}) {
  setPractice(p.lang, p.level);
  setTalkLang(langById(p.lang));
}

/** Perfil del móvil según su RAM (se decide al abrir la app). */
let device: Profile = PROFILES.normal;
let deviceRamMb = 0;

/**
 * ¿Tener el cerebro del móvil cargado de reserva mientras contesta Gemini?
 * Solo en móviles potentes y si sobra RAM de verdad (Gemma, de 5 GB, en un
 * móvil de 12 GB dejaba poca memoria y hacía ir lento todo lo demás).
 */
const standbyOk = () => {
  const id = localModelId();
  return (
    device.standbyLocal &&
    !!id &&
    ramGb(deviceRamMb) >= (MIN_RAM_GB[id] ?? 99) + 4
  );
};
import {
  FaceEvent,
  FaceMemory,
  NEW_FACE_MEMORY,
  cameraCheck,
  faceReaction,
  onFace,
  startCamera,
  stopCamera,
} from './src/camera';
import {
  PHASE_BG,
  PHASE_ICON,
  describeTime,
  dayPhase,
  dim,
  greeting,
} from './src/daynight';
import {
  GameId,
  GameResult,
  GamesMenu,
  MemoryGame,
  RiddleGame,
  RpsGame,
} from './src/games';
import {
  askNotificationPermission,
  cancelReminders,
  scheduleReminders,
  updateWidget,
} from './src/native';
import { AdoptScreen, ShopSheet } from './src/screens';
import WidgetFaces from './src/WidgetFaces';
import Friends, { ChatLine } from './src/Friends';
import type { FriendProfile } from './src/social';
import { HOSPITAL_BILL, REWARD, ShopItem, getItem, today } from './src/shop';
import {
  SpeciesId,
  adultForm,
  getSpecies,
  personaFor,
  stageLabel,
  stageOf,
} from './src/species';
import * as P from './src/pet';
import { SaveData, Settings, load, save } from './src/storage';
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
  NEURAL_SIZE,
  NEURAL_VOICES,
  SpanishVoice,
  VOICE_PRESETS,
  EARS,
  Ear,
  applyVoice,
  deleteEar,
  downloadNeural,
  isNeuralDownloaded,
  findWakeWord,
  pauseHandsFree,
  startHandsFree,
  stopHandsFree,
  downloadEar,
  getSpanishVoices,
  installVoices,
  isEarDownloaded,
  loadWhisper,
  hasEar as hasEarDownloaded,
  neuralLoaded,
  preloadVoice,
  releaseNeuralVoice,
  releaseWhisper,
  setEarLight,
  setVoiceLight,
  setTalkLang,
  whisperLoaded,
  onSpeakingChange,
  requestMicPermission,
  say,
  setVoiceOn,
  getEarId,
  getWhisperMs,
  setWhisperHint,
  shutUp,
  streamSpeaker,
  startListening,
  stopListening,
} from './src/voice';

type Phase = 'boot' | 'adopt' | 'setup' | 'loading' | 'ready';
const NIGHT = '#070a12';
/** Posiciones de los adornos del fondo */
const DECO_POS = [
  { top: '8%', left: '8%' },
  { top: '14%', right: '10%' },
  { bottom: '12%', left: '12%' },
  { bottom: '8%', right: '14%' },
  { top: '45%', left: '4%' },
  { top: '50%', right: '5%' },
] as const;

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
  const [dailyGift, setDailyGift] = useState(false);
  const [readopt, setReadopt] = useState(false);
  const [ramMb, setRamMb] = useState(0);

  /** Cambia los datos y los guarda en disco. */
  const update = useCallback((fn: (d: SaveData) => SaveData) => {
    setData(prev => {
      if (!prev) return prev;
      const next = fn(prev);
      save(next);
      return next;
    });
  }, []);

  /**
   * El oído se carga al usar el micro; en móviles con RAM de sobra, un poco
   * después de despertar (así la mascota aparece antes).
   */
  const prepareEar = useCallback(async () => {
    const have = await hasEarDownloaded();
    setHasEar(have);
    if (have && device.preloadEar)
      setTimeout(() => loadWhisper().catch(() => {}), 2500);
  }, []);

  const start = useCallback(
    async (m: QwenModel) => {
      update(d => ({ ...d, settings: { ...d.settings, modelId: m.id } }));
      // con Gemini funcionando, el cerebro del móvil no se carga hasta que
      // haga falta (ahorra ~1 GB de RAM)
      if (onlineReady()) {
        setLocalModel(m);
        await prepareEar();
        setPhase('ready');
        return;
      }
      setPhase('loading');
      setLoadPct(0);
      try {
        await loadModel(m, setLoadPct);
        // El oído (Whisper) es opcional: si no está, se habla escribiendo
        await prepareEar();
        setPhase('ready');
      } catch (e: any) {
        Alert.alert('No pude despertar', String(e?.message ?? e));
        setPhase('setup');
      }
    },
    [update, prepareEar],
  );

  /** Despertar solo con Gemini (sin cerebro descargado en el móvil). */
  const startOnline = useCallback(async () => {
    await prepareEar();
    setPhase('ready');
  }, [prepareEar]);

  /** Elige cómo despertar: Qwen descargado → cargarlo; si no, Gemini; si no, configurar. */
  const wake = useCallback(
    async (d: SaveData) => {
      const m = MODELS.find(x => x.id === d.settings.modelId);
      if (m && (await isDownloaded(m))) start(m);
      else if (d.settings.gemini.key) startOnline();
      else setPhase('setup');
    },
    [start, startOnline],
  );

  // Al abrir: carga la partida y, si ya había un cerebro elegido, lo usa
  useEffect(() => {
    (async () => {
      // 🧠 la app se ajusta a la RAM del móvil (4, 6, 8, 12+ GB)
      const mem = await memInfo();
      device = profileFor(mem?.totalMb);
      deviceRamMb = mem?.totalMb ?? 0;
      setBrainProfile(device);
      setEarLight(device.smallEar, device.earIdleMs);
      setVoiceLight(device.voiceIdleMs > 0, device.voiceIdleMs);
      setRamMb(mem?.totalMb ?? 0);
      const d = await load();
      d.pet = P.tick(d.pet); // el tiempo que pasó con la app cerrada
      // 🎁 regalo diario
      if (d.pet.species && d.lastDaily !== today()) {
        d.coins += REWARD.daily;
        d.lastDaily = today();
        setDailyGift(true);
      }
      setData(d);
      save(d);
      // la voz neuronal se carga después (o al hablar): arranque más rápido
      applyVoice(d.settings, { lazy: true });
      setVoiceOn(d.settings.voiceOn);
      setOnline(d.settings.gemini);
      setSearch(d.settings.searchMode, d.settings.city);
      applyPractice(d.settings.practice);
      if (!d.pet.species) {
        setPhase('adopt');
        return;
      }
      wake(d);
    })();
  }, [wake]);

  if (!data || phase === 'boot') {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#5ef2ff" />
      </View>
    );
  }
  const name = data.settings.petName;
  const model = MODELS.find(x => x.id === data.settings.modelId);

  if (phase === 'adopt') {
    const adopt = (species: SpeciesId, petName: string) => {
      update(d => ({
        ...d,
        pet: P.newPet(Date.now(), species),
        history: [],
        sinceMemory: 0,
        equipped: { ...d.equipped, hat: null },
        lastDaily: d.lastDaily || today(),
        settings: { ...d.settings, petName },
      }));
      setReadopt(false);
      if (readopt) setPhase('ready');
      else wake(data);
    };
    return (
      <AdoptScreen
        onAdopt={adopt}
        onCancel={
          readopt
            ? () => {
                setReadopt(false);
                setPhase('ready');
              }
            : undefined
        }
      />
    );
  }
  if (phase === 'setup') {
    const setGemini = (g: GeminiSettings) => {
      setOnline(g);
      update(d => ({ ...d, settings: { ...d.settings, gemini: g } }));
    };
    return (
      <Setup
        ramMb={ramMb}
        face={
          data.pet.species ? (
            <Face
              species={getSpecies(data.pet.species)}
              stage={stageOf(data.pet)}
              form={adultForm(data.pet)}
              mood="happy"
              talking={false}
              eggProgress={P.eggProgress(data.pet)}
              size={0.8}
            />
          ) : undefined
        }
        petName={name}
        onStart={start}
        gemini={data.settings.gemini}
        onGemini={setGemini}
        onOnlyGemini={startOnline}
      />
    );
  }
  if (phase === 'loading') {
    return (
      <View style={styles.center}>
        {data.pet.species ? (
          <Face
            species={getSpecies(data.pet.species)}
            stage={stageOf(data.pet)}
            form={adultForm(data.pet)}
            mood="sleeping"
            talking={false}
            eggProgress={P.eggProgress(data.pet)}
          />
        ) : (
          <Eyes mood="sleeping" talking={false} />
        )}
        <Text style={styles.title}>{name} se está despertando…</Text>
        <Text style={styles.dim}>
          Cargando {model?.name ?? 'cerebro'} · {Math.round(loadPct * 100)}%
        </Text>
      </View>
    );
  }
  return (
    <Pet
      data={data}
      update={update}
      hasEar={hasEar}
      modelName={
        model && hasLocalBrain() ? model.name : 'ninguno (solo Gemini)'
      }
      onChangeModel={() => setPhase('setup')}
      dailyGift={dailyGift}
      onAdoptNew={() => {
        setReadopt(true);
        setPhase('adopt');
      }}
    />
  );
}

/* ---------------- Pantalla de configuración ---------------- */

function Setup({
  face,
  petName,
  onStart,
  gemini,
  onGemini,
  onOnlyGemini,
  ramMb = 0,
}: {
  ramMb?: number;
  face?: React.ReactNode;
  petName: string;
  onStart: (m: QwenModel) => void;
  gemini: GeminiSettings;
  onGemini: (g: GeminiSettings) => void;
  onOnlyGemini: () => void;
}) {
  const [downloaded, setDownloaded] = useState<Record<string, boolean>>({});
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [earHave, setEarHave] = useState<Record<string, boolean>>({});
  const [earPct, setEarPct] = useState<Record<string, number>>({});

  const refresh = useCallback(async () => {
    const entries = await Promise.all(
      MODELS.map(async m => [m.id, await isDownloaded(m)] as const),
    );
    setDownloaded(Object.fromEntries(entries));
    const ears = await Promise.all(
      EARS.map(async e => [e.id, await isEarDownloaded(e)] as const),
    );
    setEarHave(Object.fromEntries(ears));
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

  const getEar = async (e: Ear) => {
    setEarPct(p => ({ ...p, [e.id]: 0 }));
    try {
      await downloadEar(e, f => setEarPct(p => ({ ...p, [e.id]: f })));
      await refresh();
    } catch (err: any) {
      Alert.alert('Error de descarga', String(err?.message ?? err));
    } finally {
      setEarPct(p => {
        const rest = { ...p };
        delete rest[e.id];
        return rest;
      });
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
      {face ?? <Eyes mood="happy" talking={false} />}
      <Text style={styles.title}>¡Hola! Soy {petName} ✨</Text>
      <Text style={styles.section}>
        ☁️ Cerebro online: Gemini (recomendado)
      </Text>
      <View style={styles.cardCol}>
        <GeminiSetup value={gemini} onChange={onGemini} />
        {gemini.key !== '' && gemini.model !== '' && (
          <Pressable style={styles.btn} onPress={onOnlyGemini}>
            <Text style={styles.btnText}>¡Empezar con Gemini! ✨</Text>
          </Pressable>
        )}
      </View>

      <Text style={styles.section}>
        📱 Cerebro offline (para cuando no hay internet)
      </Text>
      <Text style={styles.dimLeft}>
        Qwen se descarga una sola vez y funciona sin internet, 100% dentro de tu
        móvil. Con Gemini configurado es opcional.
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
              {ramMb > 0 && !fits(m.id, ramMb) && (
                <Text style={styles.ramWarn}>
                  ⚠️ No cabe bien en este móvil ({ramGb(ramMb)} GB de RAM): irá
                  muy lento o se cerrará
                </Text>
              )}
              {ramMb > 0 &&
                fits(m.id, ramMb) &&
                profileFor(ramMb).bestModel === m.id && (
                  <Text style={styles.ramOk}>
                    ⭐ El mejor para tu móvil ({ramGb(ramMb)} GB de RAM)
                  </Text>
                )}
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
      {EARS.map(e => {
        const pct = earPct[e.id];
        return (
          <View key={e.id} style={styles.card}>
            <View style={styles.flex1}>
              <Text style={styles.cardTitle}>{e.name}</Text>
              <Text style={styles.dimLeft}>
                {e.size} · {e.note}
              </Text>
              {ramMb > 0 &&
                e.id === (profileFor(ramMb).smallEar ? 'base' : 'small') && (
                  <Text style={styles.ramOk}>
                    ⭐ El mejor para tu móvil ({ramGb(ramMb)} GB de RAM)
                  </Text>
                )}
              {pct !== undefined && <Progress value={pct} />}
            </View>
            {pct !== undefined ? (
              <Text style={styles.pct}>{Math.round(pct * 100)}%</Text>
            ) : earHave[e.id] ? (
              <View style={styles.cardActions}>
                <Text style={styles.ok}>✓ Listo</Text>
                <Pressable
                  onPress={() => confirmDelete(e.name, () => deleteEar(e))}
                >
                  <Text style={styles.link}>borrar</Text>
                </Pressable>
              </View>
            ) : (
              <Pressable
                style={[styles.btn, styles.btnAlt]}
                onPress={() => getEar(e)}
              >
                <Text style={styles.btnText}>Descargar</Text>
              </Pressable>
            )}
          </View>
        );
      })}
    </ScrollView>
  );
}

const Progress = ({ value }: { value: number }) => (
  <View style={styles.bar}>
    <View style={[styles.barFill, { width: `${Math.round(value * 100)}%` }]} />
  </View>
);

/* ---------------- La mascota ---------------- */

/** 📊 Cuánto tardó la última respuesta (para saber qué la frena). */
/** 📊 Memoria: lo que ocupa la app y botón para liberar */
function MemoryPanel({
  onFree,
}: {
  onFree: (w: {
    brain: boolean;
    ear: boolean;
    voice: boolean;
  }) => Promise<string[]>;
}) {
  const [m, setM] = useState<MemInfo | null>(null);
  const [msg, setMsg] = useState('');
  const [, tick] = useState(0);
  useEffect(() => {
    let alive = true;
    const read = () =>
      memInfo().then(x => {
        if (!alive) return;
        setM(x);
        tick(t => t + 1);
      });
    read();
    const id = setInterval(read, 2000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);
  if (!m) {
    return <Text style={styles.dimLeft}>No pude leer la memoria.</Text>;
  }
  const gb = (mb: number) => `${(mb / 1024).toFixed(1)} GB`;
  const yes = (v: boolean) => (v ? '✅ en memoria' : '💤 suelto');
  const lines = [
    `Móvil: ${ramGb(m.totalMb)} GB de RAM · libre ahora: ${gb(m.availMb)}${
      m.lowMemory ? ' ⚠️ poca' : ''
    }`,
    `Cyber Pet usa: ${Math.round(m.appMb)} MB`,
    `Modo: ${device.label}${
      device.earIdleMs ? ' · suelta lo que no usa' : ' · todo listo al momento'
    }`,
    `Conversación que recuerda: ${device.window} mensajes · caché ${
      device.ctx
    } tokens${device.kvQuant ? ' (comprimida)' : ''}`,
    `🧠 Cerebro del móvil: ${
      hasLocalBrain() ? yes(localLoaded()) : 'no hay (solo Gemini)'
    }`,
    `👂 Oído: ${yes(whisperLoaded())}`,
    `🗣️ Voz neuronal: ${yes(neuralLoaded())}`,
  ];
  return (
    <View style={styles.memBox}>
      {lines.map(l => (
        <Text key={l.slice(0, 12)} style={styles.dimLeft}>
          {l}
        </Text>
      ))}
      <Pressable
        style={styles.memBtn}
        onPress={async () => {
          const freed = await onFree({ brain: true, ear: true, voice: true });
          setMsg(
            freed.length
              ? `🧹 Liberado: ${freed.join(
                  ', ',
                )}. Se volverá a cargar al usarlo.`
              : 'Ya estaba todo suelto ✨',
          );
        }}
      >
        <Text style={styles.memBtnText}>🧹 Liberar memoria ahora</Text>
      </Pressable>
      {msg ? <Text style={styles.dimLeft}>{msg}</Text> : null}
    </View>
  );
}

function SpeedInfo() {
  const st = getStats();
  const w = getWhisperMs();
  const sec = (ms?: number | null) =>
    ms == null ? '—' : `${(ms / 1000).toFixed(1)} s`;
  if (!st && w == null) {
    return (
      <Text style={styles.dimLeft}>
        Háblale una vez y aquí verás los tiempos.
      </Text>
    );
  }
  const lines: string[] = [];
  if (st) {
    lines.push(
      `Cerebro: ${
        st.brain === 'quick'
          ? '⚡ respuesta instantánea'
          : st.brain === 'gemini'
          ? '🌐 Gemini'
          : '📱 en el móvil'
      }`,
      `Empezó a contestar en: ${sec(st.firstMs)} · total: ${sec(st.totalMs)}`,
    );
    if (st.searchMs != null)
      lines.push(`Búsqueda en internet: ${sec(st.searchMs)}`);
    if (st.promptTokens != null) {
      lines.push(
        `Leer: ${st.promptTokens} trozos nuevos en ${sec(
          st.promptMs,
        )} (reaprovechados: ${st.cachedTokens ?? 0})`,
        `Escribir: ${st.genTokens} trozos a ${st.tokensPerSecond?.toFixed(
          1,
        )} por segundo`,
        `Gráfica (GPU): ${
          st.gpu ? 'sí ✅' : `no (${st.gpuReason || 'no compatible'})`
        }`,
      );
    }
  }
  if (w != null) lines.push(`Micro (Whisper ${getEarId() ?? ''}): ${sec(w)}`);
  return (
    <View>
      {lines.map((l, i) => (
        <Text key={i} style={styles.dimLeft}>
          {l}
        </Text>
      ))}
    </View>
  );
}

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
  dailyGift,
  onAdoptNew,
}: {
  data: SaveData;
  update: (fn: (d: SaveData) => SaveData) => void;
  hasEar: boolean;
  modelName: string;
  onChangeModel: () => void;
  dailyGift: boolean;
  onAdoptNew: () => void;
}) {
  const { pet, settings } = data;
  const name = settings.petName;
  const [mood, setMood] = useState<Mood | null>('happy');
  const [bubble, setBubble] = useState(
    pet.hatchedAt === null
      ? '¡Un huevo! 🥚 Dale toquecitos para que nazca antes'
      : greeting(name) +
          (dailyGift ? `\n🎁 Regalo diario: +${REWARD.daily} monedas` : ''),
  );
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [fx, setFx] = useState<Fx[]>([]);
  const [sheet, setSheet] = useState<
    'food' | 'gym' | 'settings' | 'shop' | 'games' | 'friends' | GameId | null
  >(null);
  const [voices, setVoices] = useState<SpanishVoice[]>([]);
  const [neuralReady, setNeuralReady] = useState(false);
  const [lastBrain, setLastBrain] = useState<BrainUsed | null>(null);
  const [neuralPct, setNeuralPct] = useState<number | null>(null);

  const dataRef = useRef(data);
  dataRef.current = data;
  const micAllowed = useRef(false);
  const listeningRef = useRef(false);
  const moodTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const events = useRef<string[]>([]);
  const askRef = useRef<(t: string) => void>(() => {});
  const awaitingCmd = useRef(0);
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
      persona: personaFor(d.pet),
      timeOfDay: describeTime(),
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
  /* ---- 🧹 Soltar memoria (modo ligero, segundo plano, avisos de Android) ---- */
  const freeMemory = useCallback(
    async (w: { brain: boolean; ear: boolean; voice: boolean }) => {
      const freed: string[] = [];
      if (w.voice && (await releaseNeuralVoice().catch(() => false)))
        freed.push('voz');
      if (w.ear && (await releaseWhisper().catch(() => false)))
        freed.push('oído');
      if (w.brain && (await releaseLocal().catch(() => false)))
        freed.push('cerebro');
      return freed;
    },
    [],
  );
  useEffect(() => {
    let bgTimer: ReturnType<typeof setTimeout> | undefined;
    const offTrim = onTrimMemory(level =>
      freeMemory(whatToFree(level, AppState.currentState === 'active')),
    );
    const sub = AppState.addEventListener('change', st => {
      clearTimeout(bgTimer);
      if (st === 'background') {
        // un rato en segundo plano: se suelta todo (se recarga al volver)
        bgTimer = setTimeout(
          () => freeMemory({ brain: true, ear: true, voice: true }),
          device.backgroundMs,
        );
      } else if (
        st === 'active' &&
        (!onlineReady() || standbyOk()) &&
        hasLocalBrain() &&
        !localLoaded()
      ) {
        // sin Gemini (o en móviles potentes, de reserva): se recarga ya el
        // cerebro para que conteste rápido
        ensureLocal().then(ok => {
          if (ok) warmup(ctxInfo(), dataRef.current.history);
        });
      }
    });
    return () => {
      offTrim();
      sub.remove();
      clearTimeout(bgTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [freeMemory]);

  // el nombre de la mascota ayuda a Whisper a entenderlo
  useEffect(() => setWhisperHint(name), [name]);
  // ⚡ precalentar: el motor deja leídas las instrucciones y la conversación
  useEffect(() => {
    const t = setTimeout(
      () => warmup(ctxInfo(), dataRef.current.history),
      1500,
    );
    // lo pesado, cuando la mascota ya está en pantalla y según la RAM:
    // voz neuronal, y en móviles potentes el cerebro del móvil de reserva
    const t2 = setTimeout(() => {
      if (device.preloadVoice) preloadVoice();
    }, 3000);
    const t3 = setTimeout(() => {
      if (standbyOk() && hasLocalBrain() && !localLoaded())
        ensureLocal().then(ok => {
          if (ok) warmup(ctxInfo(), dataRef.current.history);
        });
    }, 8000);
    return () => {
      clearTimeout(t);
      clearTimeout(t2);
      clearTimeout(t3);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reloj del tamagotchi: el tiempo pasa y sus necesidades bajan
  useEffect(() => {
    const step = () => {
      const t = Date.now();
      setNow(t);
      const before = dataRef.current.pet;
      const after = P.tick(before, t);
      let bill = 0;
      const stBefore = stageOf(before, t - 5000);
      const stAfter = stageOf(after, t);
      if (before.hatchedAt === null && after.hatchedAt !== null) {
        speak(`¡Crac! 🐣 ¡Ha nacido ${name}! ¡Hola, hola!`);
        flash('love', 5000);
        popFx('🐣', 5);
        events.current.push(
          'acabas de nacer del huevo y ves a tu humano por primera vez',
        );
      } else if (stBefore !== stAfter && stAfter !== 'egg') {
        speak(
          `¡He crecido! 🌟 Ahora soy ${stageLabel(after, t).toLowerCase()}`,
        );
        flash('surprised', 3000);
        popFx('🌟', 6);
        events.current.push(
          `acabas de crecer: ahora eres ${stageLabel(after, t)}`,
        );
      }
      if (before.status !== 'hospital' && after.status === 'hospital') {
        shutUp();
        bill = Math.min(dataRef.current.coins, HOSPITAL_BILL);
        speak(
          `¡Ay! ${name} se ha puesto malita y se la han llevado al hospital 🚑` +
            (bill ? ` (factura: 🪙 ${bill})` : ''),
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
      if ((after.poops ?? 0) > (before.poops ?? 0)) {
        flash('surprised', 2500);
        speak('¡Ups! 💩 He hecho caca… ¡Tócala para limpiarla! 🧹');
      }
      update(d => ({ ...d, pet: after, coins: d.coins - bill }));
    };
    const id = setInterval(step, 5000);
    // al volver a la app desde segundo plano
    const sub = AppState.addEventListener('change', st => {
      const d = dataRef.current;
      if (st === 'active') {
        cancelReminders();
        step();
      } else if (st === 'background') {
        // programa los avisos y deja el widget al día
        scheduleReminders(d.pet, d.settings.petName);
        updateWidget(d.pet, d.settings.petName);
      }
    });
    cancelReminders();
    askNotificationPermission();
    const widgetTimer = setInterval(() => {
      const d = dataRef.current;
      updateWidget(d.pet, d.settings.petName);
    }, 60_000);
    return () => {
      clearInterval(id);
      clearInterval(widgetTimer);
      sub.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [update, name]);

  // De vez en cuando te dice lo que necesita
  useEffect(() => {
    if (busy || listening || speaking || sheet || pet.status !== 'awake')
      return;
    if (pet.hatchedAt === null) return;
    if (pet.poops > 0 && now - lastNeedAt.current > 50_000) {
      lastNeedAt.current = now;
      flash('sad', 3000);
      speak('Huele a caca… 💩 ¿Me la limpias? Tócala 🧹');
      return;
    }
    const need = P.topNeed(pet.stats);
    if (
      !need &&
      dayPhase(now) === 'night' &&
      now - lastNeedAt.current > 180_000
    ) {
      lastNeedAt.current = now;
      flash('sleepy', 4000);
      speak('*bosteza* 🥱 Ya es muy tarde… ¿nos vamos a dormir?');
      return;
    }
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
    if (a === 'play') setSheet('games');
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

  /** Comida elegida: aparece para arrastrarla hasta su boca */
  const [carry, setCarry] = useState<P.Food | null>(null);
  const [faceArea, setFaceArea] = useState({ w: 0, h: 0 });
  const onFood = (f: P.Food) => {
    setSheet(null);
    if (f.price > dataRef.current.coins) return;
    const pre = P.feed(dataRef.current.pet, f);
    if (!pre.ok || !faceArea.w) {
      eatFood(f); // no tiene hambre / dormida…: lo dice directamente
      return;
    }
    setCarry(f);
    setBubble(`¡Dame ${f.name}! 😋 Llévamela a la boca`);
  };
  const eatFood = (f: P.Food) => {
    setCarry(null);
    if (f.price > dataRef.current.coins) return;
    const r = P.feed(dataRef.current.pet, f);
    if (r.ok && f.price) update(d => ({ ...d, coins: d.coins - f.price }));
    result(r, `tu humano te ha dado de comer: ${f.name}`, 'eating');
  };

  const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)];

  const onGame = (r: GameResult) => {
    setSheet(null);
    if (r.game === 'riddle') warmup(ctxInfo(), dataRef.current.history);
    update(d => ({
      ...d,
      coins: d.coins + r.coins,
      pet: {
        ...d.pet,
        stats: {
          ...d.pet.stats,
          happiness: P.clamp(d.pet.stats.happiness + r.happiness),
          energy: P.clamp(d.pet.stats.energy - 8),
          hunger: P.clamp(d.pet.stats.hunger - 5),
        },
      },
    }));
    events.current.push(r.summary);
    popFx(r.coins ? '🪙' : '💕', 3);
    flash(r.won ? 'happy' : 'love', 3500);
    speak(
      (r.game === 'rps'
        ? r.won
          ? '¡Jo, me has ganado! La próxima te gano yo 😤'
          : '¡Te gané! ¡Te gané! 😸'
        : r.game === 'memory'
        ? r.won
          ? '¡Qué memoria tienes! 🧠✨'
          : '¡Casi! ¿Otra partida? 🧠'
        : r.game === 'hockey' ||
          r.game === 'reflex' ||
          r.game === 'race' ||
          r.game === 'ttt' ||
          r.game === 'dice'
        ? r.won
          ? pick([
              '¡Jo, me has ganado! ¡Quiero la revancha! 😤',
              '¡Qué bueno eres! La próxima no te dejo ganar 😝',
            ])
          : r.coins === 3
          ? '¡Empate! ¡Somos igual de buenos! 🤝'
          : pick(['¡Te gané! ¡Te gané! 😸', '¡Soy la campeona! 🏆 ¿Otra?'])
        : r.game === 'candles'
        ? r.won
          ? '¡Bieeen! ¡Todas las velas apagadas! 🎂 ¡Ahora a pedir un deseo! ✨'
          : '¡Uf, cuánto viento! ¿Lo intentamos otra vez? 🌬️'
        : r.won
        ? '¡Eres listísimo! 🎉'
        : '¡Jiji, era difícil! 😜') + (r.coins ? `  +🪙 ${r.coins}` : ''),
    );
  };

  /* ---------- Amigos (otras mascotas cerca) ---------- */

  const talkWithFriend = async (friend: FriendProfile, convo: ChatLine[]) => {
    const fsp = getSpecies(friend.species).name.toLowerCase();
    const history: ChatMessage[] = convo.length
      ? convo
          .slice(-10)
          .map(l =>
            l.who === 'friend'
              ? { role: 'user' as const, content: `${friend.name}: ${l.text}` }
              : { role: 'assistant' as const, content: l.text },
          )
      : [{ role: 'user', content: `(${friend.name} acaba de llegar a verte)` }];
    if (history[history.length - 1].role !== 'user') {
      history.push({ role: 'user', content: `(${friend.name} te escucha)` });
    }
    const info = ctxInfo();
    info.events = [
      ...info.events,
      `estás de visita con ${friend.name}, otra cibermascota (un ${fsp}) de otro móvil. ` +
        'Habla con ella directamente, de mascota a mascota (no con tu humano), con 1 o 2 ' +
        'frases, sé simpática y hazle alguna pregunta o propón un juego',
    ];
    const r = await chat(info, history, () => {});
    return { text: r.text || '¡Hola! 💕', mood: r.mood };
  };

  const metFriend = (f: FriendProfile) =>
    update(d => {
      const key = `${f.name}|${f.species}`;
      const old = d.friends.find(x => x.key === key);
      const friends = old
        ? d.friends.map(x =>
            x.key === key ? { ...x, times: x.times + 1, last: Date.now() } : x,
          )
        : [
            ...d.friends,
            {
              key,
              name: f.name,
              species: f.species,
              times: 1,
              last: Date.now(),
            },
          ];
      return { ...d, friends: friends.slice(-50) };
    });

  const friendReward = (r: {
    coins: number;
    happiness: number;
    event: string;
  }) => {
    update(d => ({
      ...d,
      coins: Math.max(0, d.coins + r.coins),
      pet: {
        ...d.pet,
        stats: {
          ...d.pet.stats,
          happiness: P.clamp(d.pet.stats.happiness + r.happiness),
        },
      },
    }));
    events.current.push(r.event);
  };

  const buy = (it: ShopItem) => {
    if (dataRef.current.coins < it.price) return;
    update(d => ({
      ...d,
      coins: d.coins - it.price,
      owned: [...d.owned, it.id],
      equipped: { ...d.equipped, [it.kind]: it.id },
    }));
    popFx(it.emoji, 4);
    flash('love', 3000);
    speak(`¡Me encanta! ${it.emoji} ¡Gracias!`);
    events.current.push(`tu humano te ha comprado: ${it.name}`);
  };

  const onGymDone = useCallback((score: number) => {
    const r = P.exercise(dataRef.current.pet, score);
    const coins = r.ok ? Math.round(score * REWARD.exercisePerTap) : 0;
    setTimeout(() => {
      setSheet(null);
      result(r, `has hecho ejercicio con tu humano (${score} flexiones)`);
      if (coins) update(d => ({ ...d, coins: d.coins + coins }));
    }, 1200);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Consejo de cómo jugar con ella (una vez al abrir la app)
  useEffect(() => {
    const t = setTimeout(() => {
      const d = dataRef.current;
      if (d.pet.hatchedAt === null || d.pet.status !== 'awake') return;
      setBubble(
        '👆 Toca para hacerme cosquillas, desliza el dedo para acariciarme y mantén el dedo para que te siga con los ojos 👀',
      );
    }, 9000);
    return () => clearTimeout(t);
  }, []);

  /* ---------- Toques: cosquillas, caricias, molestar, seguir el dedo ---------- */

  const taps = useRef<number[]>([]);
  const lastCry = useRef(0);
  const lastPurr = useRef(0);

  const poke = () => {
    if (busy || listening) return;
    if (pet.hatchedAt === null) {
      update(d => ({ ...d, pet: P.tapEgg(d.pet) }));
      popFx('✨', 1);
      return;
    }
    if (pet.status === 'sleeping') {
      speak('Zzz… mmm… cinco minutitos más… 💤');
      return;
    }
    if (pet.status === 'hospital') {
      speak('Gracias por venir a verme… 🥺');
      return;
    }
    const now = Date.now();
    taps.current = [...taps.current.filter(t => now - t < 5000), now];
    const lastSecs = taps.current.filter(t => now - t < 1500).length;

    // muchos toques seguidos: ¡la está molestando!
    if (taps.current.length >= 10) {
      taps.current = [];
      if (now - lastCry.current > 8000) {
        lastCry.current = now;
        update(d => ({
          ...d,
          pet: {
            ...d.pet,
            stats: {
              ...d.pet.stats,
              happiness: P.clamp(d.pet.stats.happiness - 6),
            },
          },
        }));
        events.current.push('te han molestado tocándote mucho y has llorado');
      }
      flash('crying', 4500);
      popFx('💧', 4);
      speak('¡Buaaaa! 😭 Me haces daño… ¡Para, porfa!');
      return;
    }
    if (lastSecs >= 4) {
      flash('angry', 2000);
      popFx('💢', 1);
      const grr = [
        '¡Oye! ¡Para ya! 😠',
        '¡Eh! ¡Que me molestas! 😤',
        '¡Grrr! ¡Más suave! 😾',
      ];
      speak(grr[Math.floor(Math.random() * grr.length)]);
      return;
    }
    // un toque suave: cosquillas
    update(d => ({ ...d, pet: P.pet(d.pet) }));
    flash('surprised', 600);
    setTimeout(() => flash(Math.random() < 0.3 ? 'love' : 'happy', 2500), 600);
    popFx(Math.random() < 0.5 ? '💕' : '✨', 2);
    const lines = [
      '¡Jiji, cosquillas!',
      '¡Bip!',
      '¡Hihi!',
      '¡Oye! jiji',
      '¡Más mimos!',
    ];
    speak(lines[Math.floor(Math.random() * lines.length)]);
  };

  /** Caricia: deslizar el dedo por la cara */
  const stroke = () => {
    if (busy || listening || pet.status !== 'awake' || pet.hatchedAt === null)
      return;
    update(d => ({ ...d, pet: P.pet(d.pet) }));
    flash('love', 2500);
    popFx('💕', 1);
    const now = Date.now();
    if (now - lastPurr.current > 6000) {
      lastPurr.current = now;
      const sp = getSpecies(pet.species);
      const purr: Record<string, string> = {
        cat: 'Prrrr… prrrr… 💕',
        dog: '¡Guau! ¡Más, más! 🐶💕',
        bunny: '*mueve la naricita feliz* 💕',
        fox: '¡Kyu kyu! ¡Qué gustito! 💕',
        panda: 'Mmmm… qué blandito… 💕',
        axolotl: 'Blub blub… ¡me encanta! 💕',
        dragon: 'Rawr… *humito feliz* 💕',
        robot: 'Bip bip… ¡nivel de felicidad al 100%! 💕',
      };
      speak(purr[sp.id] ?? '¡Qué gustito! 💕');
    }
  };

  /** Mantener el dedo: te sigue con los ojos */
  const hold = (holding: boolean) => {
    if (pet.status !== 'awake' || pet.hatchedAt === null) return;
    if (holding) {
      clearTimeout(moodTimer.current);
      setMood('listening');
      setBubble('👀 ¡Te sigo con los ojos! Mueve el dedo…');
    } else {
      flash('happy', 1500);
    }
  };

  /** Doble toque: salta y choca esos cinco ✋ */
  const doubleTap = () => {
    if (busy || listening || pet.status !== 'awake' || pet.hatchedAt === null)
      return;
    update(d => ({ ...d, pet: P.pet(d.pet) }));
    flash('happy', 2000);
    popFx('✋', 1);
    const lines = [
      '¡Choca esos cinco! ✋',
      '¡Hop! ¡Mira qué salto! 🐸',
      '¡Yupiii! ✨',
      '¡Cinco arriba! ✋😄',
    ];
    speak(lines[Math.floor(Math.random() * lines.length)]);
  };

  /** Pellizco con dos dedos: estirarle los mofletes */
  const pinch = (amount: number) => {
    if (busy || listening || pet.status !== 'awake' || pet.hatchedAt === null)
      return;
    if (amount > 0.4) {
      flash('surprised', 2000);
      speak('¡Ay, ay! ¡Que se me estiran los mofletes! 😆');
    } else {
      flash('happy', 2000);
      popFx('💕', 1);
      speak(
        Math.random() < 0.5
          ? '¡Jiji! ¡Mis mofletes son de goma! 😆'
          : '¡Boing boing! 🤭',
      );
    }
  };

  /** El podómetro ha contado pasos: ¡paseo juntos! 🚶 */
  const onSteps = (total: number) => {
    const d = dataRef.current;
    if (!d.settings.sensors.steps) return;
    const { steps } = addSteps(d.steps, total);
    const r = rewardSteps(steps, d.pet);
    update(x => ({
      ...x,
      steps: r.steps,
      pet: r.chunks ? r.pet : x.pet,
      coins: x.coins + r.coins,
    }));
    if (r.chunks) {
      events.current.push(
        `has salido de paseo con tu humano y lleváis ${steps.today} pasos hoy`,
      );
      popFx('🚶', 2);
      flash('happy', 3000);
      speak(
        `¡Llevamos ${steps.today.toLocaleString(
          'es-ES',
        )} pasos hoy! 🚶 ¡Qué paseo más chulo! +${r.coins} 🪙`,
      );
    }
  };
  // el podómetro, si está activado y hay permiso
  useEffect(() => {
    let alive = true;
    if (!settings.sensors.steps) {
      setStepsOn(false);
      return;
    }
    stepsAllowed().then(ok => alive && setStepsOn(ok));
    return () => {
      alive = false;
    };
  }, [settings.sensors.steps]);

  /** Activar / desactivar los sentidos opcionales (piden permiso). */
  const toggleSensor = async (
    k: 'steps' | 'camera',
    on: boolean,
  ): Promise<string | null> => {
    const sensors = dataRef.current.settings.sensors;
    if (on && k === 'steps') {
      if (!(await hasStepCounter())) return 'Este móvil no tiene podómetro 😕';
      if (!(await requestStepsPermission()))
        return 'Necesito el permiso de «Actividad física». Puedes darlo en Ajustes → Apps → Cyber Pet → Permisos.';
    }
    if (on && k === 'camera') {
      const err = await cameraCheck();
      if (err) return err;
    }
    setSettings({ sensors: { ...sensors, [k]: on } });
    return null;
  };

  /* ---- 👀 Cámara frontal: te ve, te saluda y sonríe contigo ---- */
  const faceMem = useRef<FaceMemory>({ ...NEW_FACE_MEMORY });
  const faceRef = useRef<(f: FaceEvent | null) => void>(() => {});
  faceRef.current = (f: FaceEvent | null) => {
    const r = faceReaction(faceMem.current, f, Date.now());
    faceMem.current = r.memory;
    const p = dataRef.current.pet;
    if (!r.react || busy || listening || speaking) return;
    if (p.status !== 'awake' || p.hatchedAt === null) return;
    if (r.react === 'hello') {
      flash('happy', 2500);
      popFx('👋', 1);
      speak(
        Math.random() < 0.5
          ? '¡Hola! ¡Te veo! 👋'
          : '¡Ahí estás! ¡Hola, hola! 😄',
      );
    } else if (r.react === 'smile') {
      flash('love', 3000);
      popFx('😊', 2);
      update(d => ({ ...d, pet: P.pet(d.pet) }));
      const lines = [
        '¡Qué sonrisa más bonita! 😊',
        '¡Me encanta cuando sonríes! 💕',
        '¡Jiji, tú sonríes y yo también! 😄',
      ];
      speak(lines[Math.floor(Math.random() * lines.length)]);
    } else if (r.react === 'miss') {
      flash('sad', 2500);
      speak('¿Hola? ¿Dónde te has ido? 🥺');
    }
  };
  useEffect(() => {
    if (!settings.sensors.camera) return;
    let alive = true;
    const off = onFace(f => faceRef.current(f));
    const check = setInterval(() => faceRef.current(null), 5000);
    const run = (on: boolean) => {
      if (on) startCamera().then(ok => !ok && alive && stopCamera());
      else stopCamera();
    };
    run(AppState.currentState !== 'background');
    const sub = AppState.addEventListener('change', st => run(st === 'active'));
    return () => {
      alive = false;
      off();
      clearInterval(check);
      sub.remove();
      stopCamera();
      faceMem.current = { ...NEW_FACE_MEMORY };
    };
  }, [settings.sensors.camera]);

  /* ---- Gestos con el móvil: agitar, boca abajo, caída ---- */
  const shakes = useRef<number[]>([]);
  const hidden = useRef(0);
  const motionRef = useRef<(e: MotionEvent) => void>(() => {});
  const nearAt = useRef(0);
  const nearTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const peeking = useRef(0);
  const darkTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const lastLightTalk = useRef(0);
  motionRef.current = (e: MotionEvent) => {
    if (e.type === 'steps') {
      onSteps(e.total);
      return;
    }
    if (e.type === 'tilt' || listening || busy) return;
    const d = dataRef.current;
    const p = d.pet;
    const now = Date.now();
    if (e.type === 'near') {
      // tapar el sensor de arriba con la mano: ¡cucú!
      clearTimeout(nearTimer.current);
      if (p.status !== 'awake' || p.hatchedAt === null || hidden.current)
        return;
      if (e.near) {
        nearAt.current = now;
        nearTimer.current = setTimeout(() => {
          peeking.current = Date.now();
          setMood('surprised');
          clearTimeout(moodTimer.current);
          speak('¿Eh? ¿Dónde estás? 👀');
        }, 450);
      } else if (peeking.current) {
        const secs = (now - peeking.current) / 1000;
        peeking.current = 0;
        if (secs < 30) {
          flash('happy', 2500);
          popFx('✨', 2);
          speak(
            Math.random() < 0.5
              ? '¡Cucú! ¡Ahí estás! 😄'
              : '¡Te pillé! ¡Otra vez! 🙈',
          );
        } else flash('happy', 1500);
      }
      return;
    }
    if (e.type === 'light') {
      clearTimeout(darkTimer.current);
      if (p.hatchedAt === null || p.status === 'hospital') return;
      if (hidden.current || peeking.current) return; // es la mano o la mesa
      if (e.dark) {
        if (p.status !== 'awake') return;
        darkTimer.current = setTimeout(() => {
          const q = dataRef.current.pet;
          if (q.status !== 'awake') return;
          if (P.isNight() && q.stats.energy < 85) {
            result(P.sleep(q), undefined, 'sleeping');
            speak('Se ha apagado la luz… buenas noches 🥱💤');
          } else if (Date.now() - lastLightTalk.current > 30_000) {
            lastLightTalk.current = Date.now();
            flash('sleepy', 3500);
            speak('¡Uy, qué oscuro! 🥱 ¿Ya es hora de dormir?');
          }
        }, 2500);
      } else if (p.status === 'awake' && now - lastLightTalk.current > 30_000) {
        lastLightTalk.current = now;
        flash('surprised', 1500);
        speak('¡Ay, la luz! ¡Qué brillo! 😎');
      }
      return;
    }
    if (p.hatchedAt === null) {
      if (e.type === 'shake') {
        update(x => ({ ...x, pet: P.tapEgg(P.tapEgg(x.pet)) }));
        popFx('✨', 2);
        speak('¡El huevo se tambalea! 🥚💫');
      }
      return;
    }
    if (p.status === 'hospital') {
      if (e.type === 'shake') speak('Ay… despacito, que estoy malito 🤒');
      return;
    }
    if (e.type === 'shake') {
      if (p.status === 'sleeping') {
        flash('angry', 2500);
        speak('¡Eh! ¡Que estaba durmiendo! 😤 Zzz…');
        return;
      }
      shakes.current = [...shakes.current.filter(t => now - t < 20_000), now];
      const level = shakeLevel(e.power);
      flash('dizzy', level === 'soft' ? 3000 : 4500);
      popFx(level === 'soft' ? '💫' : '⭐', level === 'soft' ? 2 : 4);
      if (shakes.current.length >= 3) {
        // demasiado: le duele la barriga
        shakes.current = [];
        update(x => ({
          ...x,
          pet: {
            ...x.pet,
            stats: {
              ...x.pet.stats,
              happiness: P.clamp(x.pet.stats.happiness - 4),
            },
          },
        }));
        events.current.push('te han agitado mucho y te has mareado');
        speak('Uuugh… me duele la barriguita… ¡no me agites más, porfa! 🥴');
        return;
      }
      const lines =
        level === 'soft'
          ? ['¡Uyyy! ¡Todo da vueltas! 💫', '¡Wiii! ¡Como una montaña rusa!']
          : [
              '¡Aaaah! ¡Para, que me mareo! 😵',
              '¡Socorro! ¡Un terremoto! 🌪️',
              '¡Veo estrellitas! ⭐⭐',
            ];
      speak(lines[Math.floor(Math.random() * lines.length)]);
      return;
    }
    if (e.type === 'flip') {
      if (p.status !== 'awake') return;
      if (e.down) {
        hidden.current = now;
        setMood('sleepy');
        clearTimeout(moodTimer.current);
        speak('¿Eh? ¿Quién ha apagado la luz? 🙈');
      } else if (hidden.current) {
        const secs = (now - hidden.current) / 1000;
        hidden.current = 0;
        if (secs < 60) {
          flash('surprised', 700);
          setTimeout(() => flash('happy', 2500), 700);
          popFx('✨', 3);
          speak(
            Math.random() < 0.5
              ? '¡Cucú! ¡Te encontré! 😄'
              : '¡Cucú-tras! ¡Otra vez, otra vez! 🙈',
          );
        } else {
          flash('happy', 2500);
          speak('¡Hola de nuevo! Ya hay luz ☀️');
        }
      }
      return;
    }
    if (e.type === 'drop') {
      if (p.status !== 'awake') return;
      flash('surprised', 2500);
      speak('¡Aaay! ¡Cuidado, que me caigo! 😱');
    }
  };
  useEffect(() => onMotion(e => motionRef.current(e)), []);

  /** Limpiar una caca 🧹 */
  const clean = () => {
    if (!pet.poops) return;
    update(d => ({ ...d, pet: P.cleanPoop(d.pet), coins: d.coins + 1 }));
    popFx('✨', 3);
    flash('happy', 2000);
    speak(
      pet.poops > 1
        ? '¡Gracias! ¡Ya queda menos! 🧹'
        : '¡Todo limpito! ¡Gracias! ✨',
    );
    events.current.push('tu humano ha limpiado tu caca');
  };

  /* ---------- Conversación ---------- */

  const ask = async (text: string) => {
    if (!text || busy) return;
    if (dataRef.current.pet.hatchedAt === null) {
      setBubble('*el huevo se mueve un poquito* 🥚');
      return;
    }
    shutUp();
    // hablarle la despierta (un poco gruñona)
    if (dataRef.current.pet.status === 'sleeping') {
      update(d => ({ ...d, pet: { ...d.pet, status: 'awake' } }));
      events.current.push('te acaban de despertar hablándote, tienes sueño');
    }
    const userMsg: ChatMessage = { role: 'user', content: text };
    const history = [...dataRef.current.history, userMsg];

    // ⚡ saludos, gracias, despedidas…: respuesta instantánea, sin IA
    const quick = quickReply(text, dataRef.current.settings.petName);
    if (quick) {
      const t0 = Date.now();
      setBubble(quick.text);
      flash(quick.mood, 3000);
      say(quick.text);
      update(d => ({
        ...d,
        history: [...history, { role: 'assistant', content: quick.text }],
        pet: P.chatted(d.pet),
      }));
      setQuickStats(Date.now() - t0);
      return;
    }

    setBusy(true);
    setMood('thinking');
    setBubble('…');
    update(d => ({ ...d, history }));
    // habla cada frase en cuanto está escrita (no espera a la respuesta entera)
    const speaker = streamSpeaker();
    try {
      const reply = await chat(ctxInfo(), history, (partial, m) => {
        if (m) setMood(m);
        if (partial) {
          setBubble(partial);
          if (!partial.startsWith('🔎') && !partial.startsWith('📱'))
            speaker.push(partial);
        }
      });
      const answer = reply.text || '…bip?';
      setLastBrain(reply.brain);
      setBubble(answer);
      flash(reply.mood);
      speaker.end(answer);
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
        ).then(memory => {
          update(d => ({ ...d, memory, sinceMemory: 0 }));
          // los recuerdos usan el motor: vuelve a dejar leída la conversación
          warmup(ctxInfo(), [...full]);
        });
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
  askRef.current = ask;

  /* ---------- Manos libres: "¡Hola <nombre>!" ---------- */

  const onHeard = useCallback(
    (text: string) => {
      const d = dataRef.current;
      const rest = findWakeWord(text, d.settings.petName);
      if (rest !== null) {
        if (rest.length > 2) {
          askRef.current(rest);
        } else {
          awaitingCmd.current = Date.now() + 12_000;
          flash('listening', 6000);
          speak('¿Sí? 👂');
        }
      } else if (awaitingCmd.current > Date.now()) {
        awaitingCmd.current = 0;
        askRef.current(text);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const handsFreeOn = data.handsFree && hasEar;
  useEffect(() => {
    if (!handsFreeOn) return;
    startHandsFree(onHeard).catch(() => {});
    const sub = AppState.addEventListener('change', st => {
      if (st === 'active') startHandsFree(onHeard).catch(() => {});
      else stopHandsFree();
    });
    return () => {
      sub.remove();
      stopHandsFree();
    };
  }, [handsFreeOn, onHeard]);

  // No escucha mientras habla, piensa, graba con el botón o hay un menú abierto
  useEffect(() => {
    pauseHandsFree(busy || speaking || listening || !!sheet);
  }, [busy, speaking, listening, sheet]);

  const toggleHandsFree = async () => {
    if (!data.handsFree) {
      if (!micAllowed.current)
        micAllowed.current = await requestMicPermission();
      if (!micAllowed.current) return;
      speak(`¡Vale! Ahora di «${name}» y te escucho 👂`);
    }
    update(d => ({ ...d, handsFree: !d.handsFree }));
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
    setBubble('🎤 Un momento…');
    try {
      await startListening();
      // ahora sí está grabando: avisa (texto + vibración cortita)
      if (listeningRef.current) {
        setBubble('¡Habla ahora! 👂');
        Vibration.vibrate(40);
      }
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
      if (patch.gemini) setOnline(patch.gemini);
      setSearch(s.searchMode, s.city);
      applyPractice(s.practice);
      applyVoice(s, { lazy: !device.preloadVoice });
      setVoiceOn(s.voiceOn);
      return { ...d, settings: s };
    });

  const openSettings = () => {
    shutUp();
    setSheet('settings');
    getSpanishVoices().then(setVoices);
    isNeuralDownloaded().then(setNeuralReady);
  };

  const getNeural = async () => {
    setNeuralPct(0);
    try {
      await downloadNeural(setNeuralPct);
      setNeuralReady(true);
      setSettings({ engine: 'neural' });
      speak('¡Mira! ¡Ahora tengo una voz nueva! ✨');
    } catch (e: any) {
      Alert.alert('Error de descarga', String(e?.message ?? e));
    } finally {
      setNeuralPct(null);
    }
  };

  const resetPet = () =>
    Alert.alert(
      'Adoptar una mascota nueva',
      `${name} se irá para siempre y empezarás con un huevo nuevo. Tus monedas y lo que hayas comprado se quedan. ¿Seguro?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sí, adoptar',
          style: 'destructive',
          onPress: () => {
            setSheet(null);
            shutUp();
            onAdoptNew();
          },
        },
      ],
    );

  const inHospital = pet.status === 'hospital';
  const asleep = pet.status === 'sleeping';
  const isEgg = pet.hatchedAt === null;
  const species = getSpecies(pet.species);
  const stage = stageOf(pet, now);
  const phase = dayPhase(now);
  const bgItem = getItem(data.equipped.bg);
  const faceBg = asleep
    ? NIGHT
    : bgItem?.color
    ? dim(bgItem.color, phase)
    : PHASE_BG[phase];
  const hat = getItem(data.equipped.hat)?.emoji ?? null;

  /** Lo que comparten los juegos de duelo */
  const duelProps = {
    petName: name,
    petEmoji: species.emoji,
    renderPet: (m: Mood) => (
      <Face
        species={species}
        stage={stage}
        form={adultForm(pet)}
        hat={hat}
        mood={m}
        talking={speaking}
        size={0.42}
      />
    ),
    onSay: (t: string) => say(t),
    onDone: (r: GameResult) => onGame(r),
    onClose: () => setSheet(null),
  };

  return (
    <KeyboardAvoidingView style={styles.flex1} behavior="padding">
      <View style={styles.header}>
        <View style={styles.flex1}>
          <Text style={styles.name} numberOfLines={1}>
            {species.emoji} {name}
          </Text>
          <Text style={styles.age}>
            {isEgg ? 'Huevo' : stageLabel(pet, now)}
            {!isEgg &&
              ` · ${
                P.ageDays(pet) === 0 ? 'nació hoy' : `🎂 ${P.ageDays(pet)} días`
              }`}
            {'  '}
            {PHASE_ICON[phase]}
            {lastBrain === 'gemini'
              ? '  🌐 Gemini'
              : lastBrain === 'local'
              ? '  📱 Qwen'
              : ''}
          </Text>
        </View>
        <View style={styles.headerRight}>
          {hasEar && (
            <Pressable onPress={toggleHandsFree} hitSlop={8}>
              <Text style={[styles.icon, !data.handsFree && styles.iconOff]}>
                👂
              </Text>
            </Pressable>
          )}
          {pet.hatchedAt !== null && (
            <Pressable onPress={() => setSheet('friends')} hitSlop={8}>
              <Text style={styles.icon}>🐾</Text>
            </Pressable>
          )}
          <Pressable
            onPress={() => setSheet('shop')}
            hitSlop={8}
            style={styles.coins}
          >
            <Text style={styles.coinsText}>🪙 {data.coins}</Text>
          </Pressable>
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

      {isEgg ? (
        <View style={styles.eggBar}>
          <Text style={styles.age}>
            🥚 Eclosión: {Math.round(P.eggProgress(pet, now) * 100)}%
          </Text>
          <View style={styles.bar}>
            <View
              style={[
                styles.barFill,
                { width: `${Math.round(P.eggProgress(pet, now) * 100)}%` },
              ]}
            />
          </View>
        </View>
      ) : (
        <StatBars stats={pet.stats} />
      )}
      {inHospital && (
        <HospitalBanner
          progress={P.hospitalProgress(pet, now)}
          msLeft={Math.max(0, pet.hospitalUntil - now)}
        />
      )}

      <View
        style={[styles.face, { backgroundColor: faceBg }]}
        onLayout={e =>
          setFaceArea({
            w: e.nativeEvent.layout.width,
            h: e.nativeEvent.layout.height,
          })
        }
      >
        {bgItem?.deco?.map((d, i) => (
          <Text
            key={i}
            pointerEvents="none"
            style={[styles.deco, DECO_POS[i % DECO_POS.length]]}
          >
            {d}
          </Text>
        ))}
        <Face
          species={species}
          stage={stage}
          form={adultForm(pet)}
          bg={faceBg}
          hat={hat}
          eggProgress={P.eggProgress(pet, now)}
          mood={shownMood}
          talking={speaking || (busy && shownMood !== 'thinking')}
          onPoke={poke}
          onPet={stroke}
          onHold={hold}
          onDoubleTap={doubleTap}
          onPinch={pinch}
          motion
        />
        {/* mal olor si está sucia */}
        {!isEgg && pet.stats.hygiene < 35 && (
          <>
            <Text pointerEvents="none" style={[styles.stink, styles.stinkL]}>
              💨
            </Text>
            <Text pointerEvents="none" style={[styles.stink, styles.stinkR]}>
              🪰
            </Text>
          </>
        )}
        {/* cacas en el suelo: tócalas para limpiarlas */}
        {!isEgg && pet.poops > 0 && (
          <View style={styles.poops}>
            {Array.from({ length: pet.poops }, (_, i) => (
              <Pressable key={i} onPress={clean} hitSlop={10}>
                <Text style={styles.poop}>💩</Text>
              </Pressable>
            ))}
          </View>
        )}
        {carry && faceArea.w > 0 && (
          <DragFood
            key={carry.id}
            emoji={carry.emoji}
            area={faceArea}
            onNear={n => {
              clearTimeout(moodTimer.current);
              setMood(n ? 'eating' : null);
            }}
            onEat={() => eatFood(carry)}
            onCancel={() => {
              setCarry(null);
              setMood(null);
              setBubble('¡Oooh! Vale… 🥺');
            }}
          />
        )}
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
        disabled={busy || listening || inHospital || isEgg}
        onAction={onAction}
      />

      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          value={input}
          onChangeText={setInput}
          placeholder={isEgg ? 'Todavía es un huevo…' : `Dile algo a ${name}…`}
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

      <WidgetFaces
        species={species}
        stage={stage}
        form={adultForm(pet)}
        hat={hat}
        onSaved={() =>
          updateWidget(dataRef.current.pet, dataRef.current.settings.petName)
        }
      />

      <Friends
        visible={sheet === 'friends'}
        onClose={() => setSheet(null)}
        me={{ name, species: species.id, stage, form: adultForm(pet), hat }}
        coins={data.coins}
        knownFriends={data.friends.map(f => f.key)}
        talk={talkWithFriend}
        speak={t => say(t)}
        onMet={metFriend}
        onReward={friendReward}
      />

      <FoodMenu
        visible={sheet === 'food'}
        onClose={() => setSheet(null)}
        onPick={onFood}
        coins={data.coins}
        favorite={pet.species ? P.FAVORITE[pet.species] : null}
      />
      <GamesMenu
        visible={sheet === 'games'}
        onClose={() => setSheet(null)}
        onPick={g => setSheet(g)}
        tired={pet.stats.energy < 12}
      />
      <RpsGame
        visible={sheet === 'rps'}
        petName={name}
        onDone={onGame}
        onClose={() => setSheet(null)}
        onReact={petWon =>
          flash(petWon === null ? 'surprised' : petWon ? 'happy' : 'sad', 1200)
        }
      />
      <HockeyGame visible={sheet === 'hockey'} {...duelProps} />
      <ReflexGame visible={sheet === 'reflex'} {...duelProps} />
      <RaceGame visible={sheet === 'race'} {...duelProps} />
      <TicTacToeGame visible={sheet === 'ttt'} {...duelProps} />
      <DiceGame visible={sheet === 'dice'} {...duelProps} />
      <CandlesGame
        visible={sheet === 'candles'}
        candles={Math.max(3, Math.min(7, P.ageDays(pet) + 1))}
        onDone={onGame}
        onClose={() => setSheet(null)}
      />
      <MemoryGame
        visible={sheet === 'memory'}
        onDone={onGame}
        onClose={() => setSheet(null)}
      />
      <RiddleGame
        visible={sheet === 'riddle'}
        petName={name}
        onDone={onGame}
        onClose={() => setSheet(null)}
        onSay={t => say(t)}
      />
      <ShopSheet
        visible={sheet === 'shop'}
        onClose={() => setSheet(null)}
        coins={data.coins}
        owned={data.owned}
        equipped={data.equipped}
        onBuy={buy}
        onEquip={(it, kind) =>
          update(d => ({
            ...d,
            equipped: { ...d.equipped, [kind]: it?.id ?? null },
          }))
        }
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
        onTestVoice={() =>
          say(`¡Hola! Soy ${name}, ¿te gusta mi vocecita? Nyaa~`, true)
        }
        onInstallVoices={installVoices}
        engine={settings.engine}
        neuralVoice={settings.neuralVoice}
        neuralVoices={NEURAL_VOICES}
        neuralSize={NEURAL_SIZE}
        neuralReady={neuralReady}
        neuralPct={neuralPct}
        onDownloadNeural={getNeural}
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
        speedSection={<SpeedInfo />}
        memorySection={<MemoryPanel onFree={freeMemory} />}
        practice={settings.practice}
        onPractice={practice => {
          setSettings({ practice });
          const l = langById(practice.lang);
          if (l && practice.lang !== settings.practice.lang)
            setBubble(
              `${l.flag} ¡Vamos a practicar ${l.lower}! Háblame cuando quieras.`,
            );
        }}
        sensorsSection={
          <SensorSettings
            value={settings.sensors}
            stepsToday={data.steps.day === today() ? data.steps.today : 0}
            onToggle={toggleSensor}
          />
        }
        searchSection={
          <SearchSettings
            mode={settings.searchMode}
            city={settings.city}
            hasGemini={!!settings.gemini.key}
            onChange={(searchMode, city) => setSettings({ searchMode, city })}
          />
        }
        geminiSection={
          <GeminiSetup
            value={settings.gemini}
            onChange={g => setSettings({ gemini: g })}
            compact
          />
        }
        ageDays={P.ageDays(pet)}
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
  cardCol: {
    backgroundColor: '#141a2b',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#202a44',
    gap: 12,
  },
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
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: {
    color: '#eaf6ff',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 1,
  },
  age: { color: '#8b95ab', fontSize: 13, fontWeight: '600', letterSpacing: 0 },
  icon: { fontSize: 20 },
  iconOff: { opacity: 0.35 },
  face: { flex: 1, justifyContent: 'center' },
  memBox: { gap: 4 },
  ramWarn: { color: '#ff9a9a', fontSize: 13, marginTop: 4 },
  ramOk: { color: '#7dffb3', fontSize: 13, marginTop: 4, fontWeight: '700' },
  memBtn: {
    alignSelf: 'flex-start',
    marginTop: 6,
    backgroundColor: '#1c2740',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  memBtnText: { color: '#eaf6ff', fontWeight: '700' },
  coins: {
    backgroundColor: '#2a2410',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  coinsText: { color: '#ffe066', fontWeight: '800', fontSize: 14 },
  eggBar: { paddingHorizontal: 20, paddingTop: 10, gap: 4 },
  deco: { position: 'absolute', fontSize: 22, opacity: 0.55 },
  stink: { position: 'absolute', fontSize: 22, opacity: 0.8 },
  stinkL: { top: '30%', left: '6%' },
  stinkR: { top: '20%', right: '8%' },
  poops: {
    position: 'absolute',
    bottom: 6,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 28,
  },
  poop: { fontSize: 34 },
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
