/**
 * Piezas de interfaz del tamagotchi: barras de necesidades, botonera de
 * acciones, menú de comida, minijuego de ejercicio, ajustes y efectos.
 */
import { LANGS, LEVELS, PracticeLevel, langById } from './langs';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { FOODS, Food, StatKey, Stats } from './pet';

export const C = {
  bg: '#0b0f1a',
  card: '#141a2b',
  line: '#202a44',
  text: '#eaf6ff',
  dim: '#8b95ab',
  cyan: '#5ef2ff',
  pink: '#ff7ab8',
  green: '#7dffb3',
  yellow: '#ffe066',
  red: '#ff6b6b',
};

/* ---------------- Barras de necesidades ---------------- */

const STAT_INFO: { key: StatKey; icon: string; label: string }[] = [
  { key: 'hunger', icon: '🍎', label: 'Hambre' },
  { key: 'happiness', icon: '💖', label: 'Felicidad' },
  { key: 'hygiene', icon: '🫧', label: 'Higiene' },
  { key: 'energy', icon: '⚡', label: 'Energía' },
  { key: 'health', icon: '🩺', label: 'Salud' },
];

const barColor = (v: number) => (v < 25 ? C.red : v < 50 ? C.yellow : C.green);

function Bar({ value }: { value: number }) {
  const w = useRef(new Animated.Value(value)).current;
  useEffect(() => {
    Animated.timing(w, {
      toValue: value,
      duration: 500,
      useNativeDriver: false,
    }).start();
  }, [value, w]);
  const width = w.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });
  return (
    <View style={s.barTrack}>
      <Animated.View
        style={[s.barFill, { width, backgroundColor: barColor(value) }]}
      />
    </View>
  );
}

export function StatBars({ stats }: { stats: Stats }) {
  return (
    <View style={s.stats}>
      {STAT_INFO.map(({ key, icon, label }) => (
        <View
          key={key}
          style={s.stat}
          accessibilityLabel={`${label} ${Math.round(stats[key])}%`}
        >
          <Text style={s.statIcon}>{icon}</Text>
          <Bar value={stats[key]} />
        </View>
      ))}
    </View>
  );
}

/* ---------------- Botonera de acciones ---------------- */

export type ActionId = 'feed' | 'wash' | 'exercise' | 'play' | 'sleep';

export function ActionBar({
  sleeping,
  disabled,
  onAction,
}: {
  sleeping: boolean;
  disabled: boolean;
  onAction: (a: ActionId) => void;
}) {
  const items: { id: ActionId; icon: string; label: string }[] = [
    { id: 'feed', icon: '🍽️', label: 'Comer' },
    { id: 'wash', icon: '🛁', label: 'Lavar' },
    { id: 'exercise', icon: '🏋️', label: 'Ejercicio' },
    { id: 'play', icon: '🎮', label: 'Jugar' },
    {
      id: 'sleep',
      icon: sleeping ? '☀️' : '🌙',
      label: sleeping ? 'Despertar' : 'Dormir',
    },
  ];
  return (
    <View style={s.actions}>
      {items.map(it => {
        const off = disabled || (sleeping && it.id !== 'sleep');
        return (
          <Pressable
            key={it.id}
            style={({ pressed }) => [
              s.action,
              off && s.off,
              pressed && s.pressed,
            ]}
            onPress={() => onAction(it.id)}
            disabled={off}
          >
            <Text style={s.actionIcon}>{it.icon}</Text>
            <Text style={s.actionLabel}>{it.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---------------- Ventana base ---------------- */

export function Sheet({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={s.backdrop} onPress={onClose} />
      <View style={s.sheet}>
        <View style={s.sheetHeader}>
          <Text style={s.sheetTitle}>{title}</Text>
          <Pressable onPress={onClose} hitSlop={12}>
            <Text style={s.close}>✕</Text>
          </Pressable>
        </View>
        {children}
      </View>
    </Modal>
  );
}

/* ---------------- Menú de comida ---------------- */

const effectText = (f: Food) =>
  (Object.entries(f.effect) as [StatKey, number][])
    .map(
      ([k, v]) =>
        `${STAT_INFO.find(i => i.key === k)?.icon}${v > 0 ? '+' : ''}${v}`,
    )
    .join('  ');

export function FoodMenu({
  visible,
  onClose,
  onPick,
  coins,
  favorite,
}: {
  visible: boolean;
  onClose: () => void;
  onPick: (f: Food) => void;
  coins: number;
  favorite: string | null;
}) {
  return (
    <Sheet
      visible={visible}
      title={`¿Qué le das de comer?  🪙 ${coins}`}
      onClose={onClose}
    >
      <ScrollView style={s.foodScroll}>
        <View style={s.grid}>
          {FOODS.map(f => {
            const cant = f.price > coins;
            const fav = f.id === favorite;
            return (
              <Pressable
                key={f.id}
                style={({ pressed }) => [
                  s.food,
                  fav && s.foodFav,
                  cant && s.off,
                  pressed && s.pressed,
                ]}
                onPress={() => onPick(f)}
                disabled={cant}
              >
                {fav && <Text style={s.favTag}>❤️ favorita</Text>}
                <Text style={s.foodEmoji}>{f.emoji}</Text>
                <Text style={s.foodName}>{f.name}</Text>
                <Text style={s.foodFx}>{effectText(f)}</Text>
                <Text style={s.price}>
                  {f.price ? `🪙 ${f.price}` : 'Gratis'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </Sheet>
  );
}

/* ---------------- Minijuego de ejercicio ---------------- */

const GAME_MS = 6000;

export function ExerciseGame({
  visible,
  petName,
  onDone,
  onClose,
}: {
  visible: boolean;
  petName: string;
  onDone: (score: number) => void;
  onClose: () => void;
}) {
  const [phase, setPhase] = useState<'ready' | 'go' | 'done'>('ready');
  const [taps, setTaps] = useState(0);
  const [left, setLeft] = useState(GAME_MS);
  const squash = useRef(new Animated.Value(1)).current;
  const tapsRef = useRef(0);

  useEffect(() => {
    if (visible) {
      setPhase('ready');
      setTaps(0);
      tapsRef.current = 0;
      setLeft(GAME_MS);
    }
  }, [visible]);

  useEffect(() => {
    if (phase !== 'go') return;
    const end = Date.now() + GAME_MS;
    const id = setInterval(() => {
      const l = end - Date.now();
      if (l <= 0) {
        clearInterval(id);
        setLeft(0);
        setPhase('done');
        onDone(tapsRef.current);
      } else {
        setLeft(l);
      }
    }, 100);
    return () => clearInterval(id);
  }, [phase, onDone]);

  const tap = () => {
    if (phase === 'ready') {
      setPhase('go');
      return;
    }
    if (phase !== 'go') return;
    tapsRef.current += 1;
    setTaps(tapsRef.current);
    squash.setValue(0.82);
    Animated.spring(squash, {
      toValue: 1,
      friction: 3,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Sheet visible={visible} title="🏋️ ¡Hora de entrenar!" onClose={onClose}>
      <Text style={s.gameHint}>
        {phase === 'ready'
          ? `Toca el botón lo más rápido que puedas durante ${
              GAME_MS / 1000
            } segundos para que ${petName} haga flexiones.`
          : phase === 'go'
          ? `¡Vamos, vamos! ${(left / 1000).toFixed(1)} s`
          : `¡Fin! ${taps} flexiones 💦`}
      </Text>
      <View style={s.gameBarTrack}>
        <View
          style={[
            s.gameBarFill,
            { width: `${Math.min(100, (taps / 25) * 100)}%` },
          ]}
        />
      </View>
      <Animated.View style={[s.center, { transform: [{ scaleY: squash }] }]}>
        <Pressable
          onPress={tap}
          disabled={phase === 'done'}
          style={[s.gameBtn, phase === 'done' && s.off]}
        >
          <Text style={s.gameBtnText}>
            {phase === 'ready'
              ? '¡Empezar!'
              : phase === 'go'
              ? `💪 ${taps}`
              : '✓'}
          </Text>
        </Pressable>
      </Animated.View>
    </Sheet>
  );
}

/* ---------------- Ajustes ---------------- */

export type SettingsProps = {
  visible: boolean;
  onClose: () => void;
  petName: string;
  onRename: (n: string) => void;
  pitch: number;
  rate: number;
  voiceId: string | null;
  voices: { id: string; label: string }[];
  presets: { id: string; label: string; pitch: number; rate: number }[];
  onVoice: (v: {
    pitch?: number;
    rate?: number;
    voiceId?: string | null;
    engine?: 'os' | 'neural';
    neuralVoice?: string;
  }) => void;
  engine: 'os' | 'neural';
  neuralVoice: string;
  neuralVoices: { id: string; label: string }[];
  neuralSize: string;
  neuralReady: boolean;
  neuralPct: number | null;
  onDownloadNeural: () => void;
  onTestVoice: () => void;
  onInstallVoices: () => void;
  memory: string[];
  onForget: () => void;
  modelName: string;
  onChangeModel: () => void;
  onReset: () => void;
  /** sección para configurar Gemini (la monta App para evitar imports circulares) */
  geminiSection?: React.ReactNode;
  /** sección de búsqueda en internet */
  searchSection?: React.ReactNode;
  /** 📊 tiempos de la última respuesta */
  speedSection?: React.ReactNode;
  /** 🧠 memoria RAM */
  memorySection?: React.ReactNode;
  /** 📱 sentidos: paseos y cámara */
  sensorsSection?: React.ReactNode;
  /** 🌍 practicar idiomas */
  practice: { lang: string | null; level: PracticeLevel };
  onPractice: (p: { lang: string | null; level: PracticeLevel }) => void;
  ageDays: number;
  hospitalVisits: number;
};

const Chip = ({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) => (
  <Pressable onPress={onPress} style={[s.chip, active && s.chipOn]}>
    <Text style={[s.chipText, active && s.chipTextOn]}>{label}</Text>
  </Pressable>
);

export function SettingsSheet(p: SettingsProps) {
  const [name, setName] = useState(p.petName);
  useEffect(() => setName(p.petName), [p.petName, p.visible]);
  const same = (a: number, b: number) => Math.abs(a - b) < 0.01;

  return (
    <Sheet visible={p.visible} title="⚙️ Ajustes" onClose={p.onClose}>
      <ScrollView
        style={s.settingsScroll}
        contentContainerStyle={s.settingsBody}
      >
        <Text style={s.h}>Nombre</Text>
        <TextInput
          style={s.field}
          value={name}
          maxLength={16}
          onChangeText={setName}
          onEndEditing={() => name.trim() && p.onRename(name.trim())}
          placeholderTextColor={C.dim}
        />
        <Text style={s.small}>
          {p.ageDays === 0 ? 'Nació hoy' : `Tiene ${p.ageDays} días`} · Ha ido{' '}
          {p.hospitalVisits} {p.hospitalVisits === 1 ? 'vez' : 'veces'} al
          hospital
        </Text>

        <Text style={s.h}>Voz</Text>
        <View style={s.chips}>
          {p.presets.map(v => (
            <Chip
              key={v.id}
              label={v.label}
              active={same(v.pitch, p.pitch) && same(v.rate, p.rate)}
              onPress={() => p.onVoice({ pitch: v.pitch, rate: v.rate })}
            />
          ))}
        </View>
        <Text style={s.small}>
          Tono: {p.pitch.toFixed(2)} · Velocidad: {p.rate.toFixed(2)}
        </Text>
        <View style={s.chips}>
          <Chip
            label="Tono −"
            active={false}
            onPress={() => p.onVoice({ pitch: Math.max(0.5, p.pitch - 0.1) })}
          />
          <Chip
            label="Tono +"
            active={false}
            onPress={() => p.onVoice({ pitch: Math.min(2, p.pitch + 0.1) })}
          />
          <Chip
            label="Lenta"
            active={false}
            onPress={() => p.onVoice({ rate: Math.max(0.5, p.rate - 0.1) })}
          />
          <Chip
            label="Rápida"
            active={false}
            onPress={() => p.onVoice({ rate: Math.min(2, p.rate + 0.1) })}
          />
        </View>
        <Text style={s.small}>
          Voces en español del móvil (prueba cuál es más mona):
        </Text>
        <View style={s.chips}>
          <Chip
            label="Por defecto"
            active={!p.voiceId}
            onPress={() => p.onVoice({ voiceId: null })}
          />
          {p.voices.map(v => (
            <Chip
              key={v.id}
              label={v.label}
              active={p.voiceId === v.id}
              onPress={() => p.onVoice({ voiceId: v.id })}
            />
          ))}
        </View>
        <View style={s.chips}>
          <Chip label="▶️ Probar voz" active={false} onPress={p.onTestVoice} />
          <Chip
            label="⬇️ Más voces"
            active={false}
            onPress={p.onInstallVoices}
          />
        </View>

        <Text style={s.h}>Voz neuronal ✨</Text>
        <Text style={s.small}>
          Supertonic: una voz natural que funciona sin internet ({p.neuralSize})
          y habla español, inglés, francés, portugués y coreano. Necesita un
          móvil con 4 GB de RAM o más.
        </Text>
        {p.neuralReady ? (
          <>
            <View style={s.chips}>
              <Chip
                label="📱 Voz del móvil (cute)"
                active={p.engine === 'os'}
                onPress={() => p.onVoice({ engine: 'os' })}
              />
              <Chip
                label="✨ Voz neuronal"
                active={p.engine === 'neural'}
                onPress={() => p.onVoice({ engine: 'neural' })}
              />
            </View>
            {p.engine === 'neural' && (
              <View style={s.chips}>
                {p.neuralVoices.map(v => (
                  <Chip
                    key={v.id}
                    label={v.label}
                    active={p.neuralVoice === v.id}
                    onPress={() => p.onVoice({ neuralVoice: v.id })}
                  />
                ))}
              </View>
            )}
          </>
        ) : p.neuralPct !== null ? (
          <Text style={s.small}>
            Descargando… {Math.round(p.neuralPct * 100)}%
          </Text>
        ) : (
          <View style={s.chips}>
            <Chip
              label={`⬇️ Descargar voz neuronal (${p.neuralSize})`}
              active={false}
              onPress={p.onDownloadNeural}
            />
          </View>
        )}

        <Text style={s.h}>Practicar idiomas 🌍</Text>
        <Text style={s.small}>
          Tu mascota te habla en el idioma que elijas, pone la traducción debajo
          🇪🇸 y te corrige con cariño ✏️. Puedes contestarle por escrito o con el
          micro, en ese idioma o en español.
        </Text>
        <View style={s.chips}>
          <Chip
            label="🇪🇸 Solo español"
            active={!p.practice.lang}
            onPress={() => p.onPractice({ ...p.practice, lang: null })}
          />
          {LANGS.map(l => (
            <Chip
              key={l.id}
              label={`${l.flag} ${l.name}`}
              active={p.practice.lang === l.id}
              onPress={() => p.onPractice({ ...p.practice, lang: l.id })}
            />
          ))}
        </View>
        {p.practice.lang ? (
          <>
            <View style={s.chips}>
              {LEVELS.map(lv => (
                <Chip
                  key={lv.id}
                  label={lv.label}
                  active={p.practice.level === lv.id}
                  onPress={() => p.onPractice({ ...p.practice, level: lv.id })}
                />
              ))}
            </View>
            <Text style={s.small}>
              {langById(p.practice.lang)?.neural
                ? p.engine === 'neural'
                  ? '✨ Lo dice con la voz neuronal.'
                  : '📱 Lo dice con la voz del móvil (con la voz neuronal suena más natural).'
                : '📱 Este idioma lo dice con la voz del móvil: si no suena bien, instala la voz de ese idioma en Ajustes de Android → Texto a voz.'}
            </Text>
          </>
        ) : null}

        <Text style={s.h}>Lo que recuerda de ti 🧠</Text>
        {p.memory.length ? (
          p.memory.map((m, i) => (
            <Text key={i} style={s.memo}>
              • {m}
            </Text>
          ))
        ) : (
          <Text style={s.small}>Todavía nada. ¡Cuéntale cosas sobre ti!</Text>
        )}
        {p.memory.length > 0 && (
          <View style={s.chips}>
            <Chip label="🗑️ Olvidar todo" active={false} onPress={p.onForget} />
          </View>
        )}

        <Text style={s.h}>Sentidos 📱</Text>
        {p.sensorsSection}

        <Text style={s.h}>Buscar en internet 🔎</Text>
        {p.searchSection}
        <Text style={s.h}>Cerebro ☁️ online (Gemini)</Text>
        {p.geminiSection}
        <Text style={s.h}>Cerebro 📱 offline (Qwen)</Text>
        <View style={s.chips}>
          <Chip
            label={`🧠 ${p.modelName} · cambiar`}
            active={false}
            onPress={p.onChangeModel}
          />
        </View>

        <Text style={s.h}>📊 Velocidad (última respuesta)</Text>
        {p.speedSection}

        <Text style={s.h}>🧠 Memoria (RAM)</Text>
        {p.memorySection}

        <Text style={s.h}>Zona peligrosa</Text>
        <View style={s.chips}>
          <Chip
            label="🥚 Adoptar una mascota nueva"
            active={false}
            onPress={p.onReset}
          />
        </View>
      </ScrollView>
    </Sheet>
  );
}

/* ---------------- Efectos flotantes ---------------- */

export type Fx = { id: number; emoji: string };

function FloatingEmoji({ emoji, onEnd }: { emoji: string; onEnd: () => void }) {
  const t = useRef(new Animated.Value(0)).current;
  const dx = useRef((Math.random() - 0.5) * 140).current;
  useEffect(() => {
    Animated.timing(t, {
      toValue: 1,
      duration: 1600,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start(onEnd);
  }, [t, onEnd]);
  return (
    <Animated.Text
      style={[
        s.fx,
        {
          opacity: t.interpolate({
            inputRange: [0, 0.7, 1],
            outputRange: [1, 1, 0],
          }),
          transform: [
            { translateX: dx },
            {
              translateY: t.interpolate({
                inputRange: [0, 1],
                outputRange: [40, -120],
              }),
            },
            {
              scale: t.interpolate({
                inputRange: [0, 0.2, 1],
                outputRange: [0.4, 1.3, 1],
              }),
            },
          ],
        },
      ]}
    >
      {emoji}
    </Animated.Text>
  );
}

export function FxLayer({
  items,
  onEnd,
}: {
  items: Fx[];
  onEnd: (id: number) => void;
}) {
  return (
    <View pointerEvents="none" style={s.fxLayer}>
      {items.map(f => (
        <FloatingEmoji key={f.id} emoji={f.emoji} onEnd={() => onEnd(f.id)} />
      ))}
    </View>
  );
}

/* ---------------- Hospital ---------------- */

export function HospitalBanner({
  progress,
  msLeft,
}: {
  progress: number;
  msLeft: number;
}) {
  const m = Math.floor(msLeft / 60000);
  const sec = Math.floor((msLeft % 60000) / 1000);
  return (
    <View style={s.hospital}>
      <Text style={s.hospitalTitle}>🏥 En el hospital</Text>
      <Text style={s.small}>
        Se ha puesto malita por no comer ni jugar. Se está recuperando… vuelve
        en {m}:{String(sec).padStart(2, '0')}
      </Text>
      <View style={s.gameBarTrack}>
        <View
          style={[
            s.gameBarFill,
            {
              width: `${Math.round(progress * 100)}%`,
              backgroundColor: C.green,
            },
          ]}
        />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  stats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    paddingTop: 10,
    rowGap: 8,
    columnGap: 14,
  },
  stat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    width: '29%',
    flexGrow: 1,
  },
  statIcon: { fontSize: 15 },
  barTrack: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    backgroundColor: C.line,
    overflow: 'hidden',
  },
  barFill: { height: 8, borderRadius: 4 },

  actions: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  action: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.line,
  },
  actionIcon: { fontSize: 22 },
  actionLabel: { color: C.dim, fontSize: 11, marginTop: 2, fontWeight: '600' },
  off: { opacity: 0.35 },
  pressed: { transform: [{ scale: 0.94 }] },

  backdrop: { flex: 1, backgroundColor: '#0008' },
  sheet: {
    backgroundColor: C.card,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: 20,
    paddingBottom: 34,
    borderWidth: 1,
    borderColor: C.line,
    maxHeight: '85%',
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  sheetTitle: { color: C.text, fontSize: 18, fontWeight: '800' },
  close: { color: C.dim, fontSize: 20 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  food: {
    width: '30%',
    flexGrow: 1,
    alignItems: 'center',
    backgroundColor: C.bg,
    borderRadius: 18,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: C.line,
  },
  foodScroll: { maxHeight: 460 },
  foodFav: { borderColor: C.pink },
  favTag: { color: C.pink, fontSize: 10, fontWeight: '800' },
  price: { color: C.yellow, fontSize: 12, fontWeight: '800', marginTop: 4 },
  foodEmoji: { fontSize: 34 },
  foodName: { color: C.text, fontWeight: '700', marginTop: 4 },
  foodFx: { color: C.dim, fontSize: 11, marginTop: 4, textAlign: 'center' },

  gameHint: {
    color: C.text,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
  gameBarTrack: {
    height: 12,
    borderRadius: 6,
    backgroundColor: C.line,
    overflow: 'hidden',
    marginVertical: 16,
  },
  gameBarFill: { height: 12, backgroundColor: C.pink },
  gameBtn: {
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: C.pink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { alignSelf: 'center' },
  gameBtnText: { color: C.bg, fontSize: 28, fontWeight: '900' },

  settingsScroll: { flexGrow: 0 },
  settingsBody: { paddingBottom: 20, gap: 8 },
  h: { color: C.text, fontSize: 15, fontWeight: '800', marginTop: 12 },
  small: { color: C.dim, fontSize: 13, lineHeight: 18 },
  field: {
    backgroundColor: C.bg,
    color: C.text,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
    borderWidth: 1,
    borderColor: C.line,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: C.bg,
    borderWidth: 1,
    borderColor: C.line,
  },
  chipOn: { backgroundColor: C.cyan, borderColor: C.cyan },
  chipText: { color: C.text, fontSize: 13, fontWeight: '600' },
  chipTextOn: { color: C.bg },
  memo: { color: C.text, fontSize: 14, lineHeight: 20 },

  fxLayer: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fx: { position: 'absolute', fontSize: 40 },

  hospital: {
    marginHorizontal: 16,
    marginTop: 10,
    padding: 14,
    borderRadius: 18,
    backgroundColor: '#2a1520',
    borderWidth: 1,
    borderColor: '#5a2a3a',
  },
  hospitalTitle: {
    color: C.text,
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 4,
  },
});
