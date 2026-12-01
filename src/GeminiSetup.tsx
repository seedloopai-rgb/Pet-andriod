/**
 * Configurar Gemini: pegar la clave gratuita de Google AI Studio, probarla
 * y elegir modelo. Se usa en la pantalla inicial y en ⚙️.
 */
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { generate, listModels } from './gemini';
import { C } from './ui';

export type GeminiSettings = {
  enabled: boolean;
  key: string;
  model: string;
  /** modelos de reserva por si el principal está saturado */
  fallbacks?: string[];
  /** buscar en Google cuando haga falta (por defecto sí) */
  search?: boolean;
};

const KEY_URL = 'https://aistudio.google.com/apikey';

export default function GeminiSetup({
  value,
  onChange,
  compact,
}: {
  value: GeminiSettings;
  onChange: (v: GeminiSettings) => void;
  compact?: boolean;
}) {
  const [key, setKey] = useState(value.key);
  const [models, setModels] = useState<string[]>(
    value.model ? [value.model] : [],
  );
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(
    value.key && value.model
      ? { ok: true, text: `Conectado (${value.model})` }
      : null,
  );
  const [showKey, setShowKey] = useState(false);

  const test = async () => {
    const k = key.trim();
    if (!k) return;
    setBusy(true);
    setStatus(null);
    try {
      const list = await listModels(k);
      if (!list.length)
        throw new Error('Esa clave no tiene modelos Gemini Flash disponibles');
      const first = list.includes(value.model) ? value.model : list[0];
      // prueba real: una frase cortita (si un modelo está saturado, prueba otros)
      let model = first;
      const hi = await generate({
        key: k,
        model: first,
        fallbacks: list.filter(m => m !== first).slice(0, 4),
        messages: [{ role: 'user', text: 'Di solo: ¡hola!' }],
        maxTokens: 20,
        onModel: m => {
          model = m;
        },
      });
      setModels(list);
      onChange({
        enabled: true,
        key: k,
        model,
        fallbacks: list.filter(m => m !== model).slice(0, 3),
      });
      setStatus({
        ok: true,
        text: `¡Funciona! (${model}) → «${hi.trim().slice(0, 40)}»`,
      });
    } catch (e: any) {
      setStatus({ ok: false, text: String(e?.message ?? e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={s.box}>
      {!compact && (
        <Text style={s.small}>
          Con internet, tu mascota usará Gemini (mucho más lista). Sin internet,
          sigue con Qwen en el móvil. La clave es gratis y se guarda solo en tu
          móvil; lo que le digas se enviará a Google.
        </Text>
      )}
      <Pressable onPress={() => Linking.openURL(KEY_URL)}>
        <Text style={s.link}>
          1️⃣ Crea tu clave gratis en aistudio.google.com/apikey ↗
        </Text>
      </Pressable>
      <Text style={s.small}>2️⃣ Cópiala y pégala aquí:</Text>
      <View style={s.row}>
        <TextInput
          style={s.field}
          value={key}
          onChangeText={setKey}
          placeholder="Pega aquí tu clave"
          placeholderTextColor={C.dim}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry={!showKey}
        />
        <Pressable onPress={() => setShowKey(v => !v)} hitSlop={8}>
          <Text style={s.eye}>{showKey ? '🙈' : '👁️'}</Text>
        </Pressable>
      </View>
      <Pressable
        style={[s.btn, (!key.trim() || busy) && s.off]}
        onPress={test}
        disabled={!key.trim() || busy}
      >
        {busy ? (
          <ActivityIndicator color={C.bg} />
        ) : (
          <Text style={s.btnText}>3️⃣ Probar y guardar</Text>
        )}
      </Pressable>
      {status && (
        <Text style={[s.status, { color: status.ok ? C.green : C.red }]}>
          {status.text}
        </Text>
      )}

      {value.key !== '' && (
        <>
          {models.length > 1 && (
            <>
              <Text style={s.small}>Modelo:</Text>
              <View style={s.chips}>
                {models.slice(0, 6).map(m => (
                  <Pressable
                    key={m}
                    onPress={() =>
                      onChange({
                        ...value,
                        model: m,
                        fallbacks: models.filter(x => x !== m).slice(0, 3),
                      })
                    }
                    style={[s.chip, value.model === m && s.chipOn]}
                  >
                    <Text
                      style={[s.chipText, value.model === m && s.chipTextOn]}
                    >
                      {m}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </>
          )}
          <View style={s.chips}>
            <Pressable
              onPress={() =>
                onChange({ ...value, search: value.search === false })
              }
              style={[s.chip, value.search !== false && s.chipOn]}
            >
              <Text
                style={[s.chipText, value.search !== false && s.chipTextOn]}
              >
                {value.search !== false
                  ? '🔎 Busca en internet'
                  : '🔎 Sin buscar en internet'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => onChange({ ...value, enabled: !value.enabled })}
              style={[s.chip, value.enabled && s.chipOn]}
            >
              <Text style={[s.chipText, value.enabled && s.chipTextOn]}>
                {value.enabled
                  ? '✅ Usar Gemini con internet'
                  : '⏸️ Gemini desactivado'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setKey('');
                setModels([]);
                setStatus(null);
                onChange({ enabled: true, key: '', model: '' });
              }}
              style={s.chip}
            >
              <Text style={s.chipText}>🗑️ Quitar clave</Text>
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  box: { gap: 8 },
  small: { color: C.dim, fontSize: 13, lineHeight: 18 },
  link: { color: C.cyan, fontSize: 14, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  field: {
    flex: 1,
    backgroundColor: C.bg,
    color: C.text,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 46,
    fontSize: 15,
    borderWidth: 1,
    borderColor: C.line,
  },
  eye: { fontSize: 20 },
  btn: {
    backgroundColor: C.cyan,
    borderRadius: 14,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { color: C.bg, fontWeight: '800' },
  off: { opacity: 0.45 },
  status: { fontSize: 13, fontWeight: '600' },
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
  chipText: { color: C.text, fontSize: 12, fontWeight: '600' },
  chipTextOn: { color: C.bg },
});
