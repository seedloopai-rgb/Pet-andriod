/**
 * Hace "fotos" de la cara anime con cada emoción y las guarda para el
 * widget (files/widget/<emoción>.png). Se repite solo cuando cambia algo
 * que se ve: especie, etapa, forma adulta o sombrero.
 */
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import * as RNFS from '@dr.pogodin/react-native-fs';
import { captureRef } from 'react-native-view-shot';
import Face from './AnimeFace';
import type { Mood } from './brain';
import { AdultForm, Species, Stage } from './species';

const DIR = `${RNFS.DocumentDirectoryPath}/widget`;
// Las emociones que puede mostrar el widget (ver PetWidgetProvider.kt)
const MOODS: Mood[] = ['neutral', 'happy', 'sad', 'sleepy', 'sleeping', 'sick'];

type Props = {
  species: Species;
  stage: Stage;
  form: AdultForm;
  hat: string | null;
  onSaved: () => void;
};

export default function WidgetFaces({
  species,
  stage,
  form,
  hat,
  onSaved,
}: Props) {
  const key = `${species.id}|${stage}|${form}|${hat ?? ''}`;
  const [pending, setPending] = useState<string | null>(null);
  const done = useRef<string | null>(null);
  // nodos nativos de cada cara (lo que acepta captureRef)
  const refs = useRef<Record<string, Parameters<typeof captureRef>[0] | null>>(
    {},
  );

  // espera un poco a que se calme la app antes de hacer las fotos
  useEffect(() => {
    if (done.current === key) return;
    const t = setTimeout(() => setPending(key), 2500);
    return () => clearTimeout(t);
  }, [key]);

  useEffect(() => {
    if (!pending) return;
    let alive = true;
    const t = setTimeout(async () => {
      try {
        if (!(await RNFS.exists(DIR))) await RNFS.mkdir(DIR);
        const list: string[] = stage === 'egg' ? ['egg'] : MOODS;
        for (const m of list) {
          const view = refs.current[m];
          if (!view || !alive) continue;
          const tmp = await captureRef(view, {
            format: 'png',
            width: 320,
            height: 300,
            result: 'tmpfile',
          });
          const dest = `${DIR}/${m}.png`;
          if (await RNFS.exists(dest)) await RNFS.unlink(dest);
          await RNFS.moveFile(tmp.replace('file://', ''), dest);
        }
        done.current = pending;
        onSaved();
      } catch {
        // si falla, el widget usa su dibujo sencillo
      } finally {
        if (alive) setPending(null);
      }
    }, 600);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [pending, stage, onSaved]);

  if (!pending) return null;
  const list: string[] = stage === 'egg' ? ['egg'] : MOODS;
  return (
    <View pointerEvents="none" style={styles.offscreen}>
      {list.map(m => (
        <View
          key={m}
          collapsable={false}
          ref={r => {
            refs.current[m] = r as Parameters<typeof captureRef>[0] | null;
          }}
          style={styles.shot}
        >
          <Face
            species={species}
            stage={stage}
            form={form}
            mood={(m === 'egg' ? 'neutral' : m) as Mood}
            talking={false}
            hat={hat}
            eggProgress={0.5}
            still
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // fuera de la pantalla: se dibuja pero no se ve
  offscreen: { position: 'absolute', left: -5000, top: 0 },
  shot: { width: 320, height: 300, backgroundColor: 'transparent' },
});
