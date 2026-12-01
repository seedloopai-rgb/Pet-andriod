/**
 * Ajustes de la búsqueda en internet: gratis (noticias, tiempo, Wikipedia),
 * con Gemini, o desactivada; y la ciudad para el tiempo.
 */
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { C } from './ui';

type Mode = 'free' | 'gemini' | 'off';

const OPTIONS: { id: Mode; label: string; desc: string }[] = [
  {
    id: 'free',
    label: '🆓 Gratis',
    desc: 'Noticias, tiempo y Wikipedia sin gastar Gemini',
  },
  {
    id: 'gemini',
    label: '☁️ Con Gemini',
    desc: 'Más lista, usa tu cupo de Gemini',
  },
  { id: 'off', label: '🚫 No buscar', desc: 'Solo lo que ya sabe' },
];

export default function SearchSettings({
  mode,
  city,
  hasGemini,
  onChange,
}: {
  mode: Mode;
  city: string;
  hasGemini: boolean;
  onChange: (mode: Mode, city: string) => void;
}) {
  const [c, setC] = useState(city);
  useEffect(() => setC(city), [city]);
  const current = OPTIONS.find(o => o.id === mode) ?? OPTIONS[0];
  return (
    <View style={s.box}>
      <View style={s.chips}>
        {OPTIONS.map(o => {
          const off = o.id === 'gemini' && !hasGemini;
          return (
            <Pressable
              key={o.id}
              disabled={off}
              onPress={() => onChange(o.id, c)}
              style={[s.chip, mode === o.id && s.chipOn, off && s.off]}
            >
              <Text style={[s.chipText, mode === o.id && s.chipTextOn]}>
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={s.small}>{current.desc}</Text>
      <Text style={s.small}>Tu ciudad (para el tiempo):</Text>
      <TextInput
        style={s.field}
        value={c}
        onChangeText={setC}
        onEndEditing={() => onChange(mode, c.trim())}
        placeholder="Por ejemplo: Sevilla"
        placeholderTextColor={C.dim}
        maxLength={40}
      />
    </View>
  );
}

const s = StyleSheet.create({
  box: { gap: 8 },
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
  off: { opacity: 0.4 },
  small: { color: C.dim, fontSize: 13, lineHeight: 18 },
  field: {
    backgroundColor: C.bg,
    color: C.text,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 44,
    fontSize: 15,
    borderWidth: 1,
    borderColor: C.line,
  },
});
