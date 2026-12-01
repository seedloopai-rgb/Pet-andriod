/**
 * Sentidos opcionales de la mascota (piden permiso): el podómetro para los
 * paseos y la cámara frontal para verte y sonreír contigo.
 */
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { C } from './ui';

type Sensors = { steps: boolean; camera: boolean };

export default function SensorSettings({
  value,
  stepsToday,
  onToggle,
}: {
  value: Sensors;
  stepsToday: number;
  /** devuelve false si no se pudo activar (permiso denegado, sin sensor…) */
  onToggle: (k: keyof Sensors, on: boolean) => Promise<string | null>;
}) {
  const [msg, setMsg] = useState<string | null>(null);
  const toggle = async (k: keyof Sensors) => {
    setMsg(null);
    setMsg(await onToggle(k, !value[k]));
  };
  const Row = ({
    k,
    label,
    desc,
  }: {
    k: keyof Sensors;
    label: string;
    desc: string;
  }) => (
    <Pressable
      onPress={() => toggle(k)}
      style={[s.row, value[k] && s.rowOn]}
      accessibilityRole="switch"
      accessibilityState={{ checked: value[k] }}
    >
      <View style={s.flex1}>
        <Text style={s.title}>{label}</Text>
        <Text style={s.small}>{desc}</Text>
      </View>
      <Text style={[s.pill, value[k] && s.pillOn]}>
        {value[k] ? 'SÍ' : 'NO'}
      </Text>
    </Pressable>
  );
  return (
    <View style={s.box}>
      <Row
        k="steps"
        label="🚶 Paseos"
        desc={
          value.steps
            ? `Hoy habéis caminado ${stepsToday.toLocaleString(
                'es-ES',
              )} pasos. Cada 500 pasos: salud, felicidad y 1 🪙.`
            : 'Cuenta tus pasos con el móvil: si caminas, ella hace ejercicio contigo.'
        }
      />
      <Row
        k="camera"
        label="👀 Me ve con la cámara"
        desc="Con la cámara de delante te busca con la mirada y sonríe si sonríes. Todo se queda en el móvil: no se guarda ni se envía ninguna imagen."
      />
      {msg ? <Text style={s.warn}>{msg}</Text> : null}
      <Text style={s.small}>
        Siempre activos: agitar 💫, inclinar, boca abajo 🙈, tapar el sensor de
        arriba con la mano y apagar la luz 🌙.
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  box: { gap: 8 },
  flex1: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    backgroundColor: C.bg,
    borderWidth: 1,
    borderColor: C.line,
  },
  rowOn: { borderColor: C.cyan },
  title: { color: C.text, fontSize: 15, fontWeight: '700' },
  small: { color: C.dim, fontSize: 13, lineHeight: 18 },
  warn: { color: '#ff9a9a', fontSize: 13, lineHeight: 18 },
  pill: {
    color: C.dim,
    fontWeight: '800',
    fontSize: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.line,
    overflow: 'hidden',
  },
  pillOn: { color: C.bg, backgroundColor: C.cyan, borderColor: C.cyan },
});
