/**
 * Pantalla de adopción (elegir animal y nombre) y la tienda.
 */
import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Face from './AnimeFace';
import { SPECIES, SpeciesId, getSpecies } from './species';
import { SHOP, ShopItem } from './shop';
import { C, Sheet } from './ui';

/* ---------------- Adopción ---------------- */

export function AdoptScreen({
  onAdopt,
  onCancel,
}: {
  onAdopt: (species: SpeciesId, name: string) => void;
  onCancel?: () => void;
}) {
  const [pick, setPick] = useState<SpeciesId>('cat');
  const [name, setName] = useState('');
  const sp = getSpecies(pick);

  return (
    <ScrollView
      contentContainerStyle={s.adopt}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={s.title}>¡Adopta una cibermascota! 🥚</Text>
      <Text style={s.dim}>
        Elige tu animal. Nacerá de un huevo y crecerá según cómo la cuides.
      </Text>
      <View style={s.preview}>
        <Face
          species={sp}
          stage="baby"
          form="normal"
          mood="neutral"
          talking={false}
        />
      </View>
      <View style={s.grid}>
        {SPECIES.map(x => (
          <Pressable
            key={x.id}
            onPress={() => setPick(x.id)}
            style={[s.option, pick === x.id && { borderColor: x.line }]}
          >
            <Text style={s.optionEmoji}>{x.emoji}</Text>
            <Text style={s.optionName}>{x.name}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={s.label}>¿Cómo se va a llamar?</Text>
      <TextInput
        style={s.field}
        value={name}
        onChangeText={setName}
        placeholder={sp.defaultName}
        placeholderTextColor={C.dim}
        maxLength={16}
      />
      <Pressable
        style={[s.btn, { backgroundColor: sp.line }]}
        onPress={() => onAdopt(pick, name.trim() || sp.defaultName)}
      >
        <Text style={s.btnText}>
          Adoptar a {name.trim() || sp.defaultName} 💕
        </Text>
      </Pressable>
      {onCancel && (
        <Pressable onPress={onCancel} style={s.cancel}>
          <Text style={s.dim}>Cancelar</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

/* ---------------- Tienda ---------------- */

export function ShopSheet({
  visible,
  onClose,
  coins,
  owned,
  equipped,
  onBuy,
  onEquip,
}: {
  visible: boolean;
  onClose: () => void;
  coins: number;
  owned: string[];
  equipped: { hat: string | null; bg: string | null };
  onBuy: (item: ShopItem) => void;
  onEquip: (item: ShopItem | null, kind: 'hat' | 'bg') => void;
}) {
  const [tab, setTab] = useState<'hat' | 'bg'>('hat');
  const items = SHOP.filter(i => i.kind === tab);
  const current = equipped[tab];

  return (
    <Sheet
      visible={visible}
      title={`🛍️ Tienda   🪙 ${coins}`}
      onClose={onClose}
    >
      <View style={s.tabs}>
        {(['hat', 'bg'] as const).map(t => (
          <Pressable
            key={t}
            onPress={() => setTab(t)}
            style={[s.tab, tab === t && s.tabOn]}
          >
            <Text style={[s.tabText, tab === t && s.tabTextOn]}>
              {t === 'hat' ? '🎀 Accesorios' : '🖼️ Fondos'}
            </Text>
          </Pressable>
        ))}
      </View>
      <ScrollView style={s.shopScroll}>
        <View style={s.grid}>
          <Pressable
            onPress={() => onEquip(null, tab)}
            style={[s.item, !current && s.itemOn]}
          >
            <Text style={s.itemEmoji}>🚫</Text>
            <Text style={s.itemName}>Nada</Text>
          </Pressable>
          {items.map(it => {
            const have = owned.includes(it.id);
            const on = current === it.id;
            const cant = !have && it.price > coins;
            return (
              <Pressable
                key={it.id}
                onPress={() => (have ? onEquip(it, tab) : onBuy(it))}
                disabled={cant}
                style={[
                  s.item,
                  on && s.itemOn,
                  cant && s.off,
                  it.color ? { backgroundColor: it.color } : null,
                ]}
              >
                <Text style={s.itemEmoji}>{it.emoji}</Text>
                <Text style={s.itemName}>{it.name}</Text>
                <Text style={s.itemPrice}>
                  {on ? '✓ Puesto' : have ? 'Ponérselo' : `🪙 ${it.price}`}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
      <Text style={s.tip}>
        Gana monedas jugando 🎮, haciendo ejercicio 🏋️ y con el regalo diario 🎁
      </Text>
    </Sheet>
  );
}

const s = StyleSheet.create({
  adopt: { padding: 20, paddingTop: 30, gap: 12, alignItems: 'stretch' },
  title: {
    color: C.text,
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
  },
  dim: { color: C.dim, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  preview: { alignItems: 'center', height: 260, justifyContent: 'center' },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'center',
  },
  option: {
    width: '22%',
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 16,
    backgroundColor: C.card,
    borderWidth: 2,
    borderColor: C.line,
  },
  optionEmoji: { fontSize: 30 },
  optionName: { color: C.text, fontSize: 11, fontWeight: '700', marginTop: 4 },
  label: { color: C.text, fontWeight: '800', fontSize: 15, marginTop: 6 },
  field: {
    backgroundColor: C.card,
    color: C.text,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 48,
    fontSize: 17,
    borderWidth: 1,
    borderColor: C.line,
  },
  btn: {
    paddingVertical: 16,
    borderRadius: 18,
    alignItems: 'center',
    marginTop: 6,
  },
  btnText: { color: C.bg, fontWeight: '900', fontSize: 17 },
  cancel: { alignItems: 'center', padding: 10 },

  tabs: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  tab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: C.bg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: C.line,
  },
  tabOn: { backgroundColor: C.cyan, borderColor: C.cyan },
  tabText: { color: C.text, fontWeight: '700' },
  tabTextOn: { color: C.bg },
  shopScroll: { maxHeight: 420 },
  item: {
    width: '30%',
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 18,
    backgroundColor: C.bg,
    borderWidth: 2,
    borderColor: C.line,
  },
  itemOn: { borderColor: C.green },
  off: { opacity: 0.4 },
  itemEmoji: { fontSize: 32 },
  itemName: { color: C.text, fontSize: 12, fontWeight: '700', marginTop: 4 },
  itemPrice: { color: C.yellow, fontSize: 12, fontWeight: '800', marginTop: 4 },
  tip: { color: C.dim, fontSize: 12, textAlign: 'center', marginTop: 12 },
});
