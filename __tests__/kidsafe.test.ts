const mockCompletion = jest.fn();
jest.mock('llama.rn', () => ({
  initLlama: jest.fn(async () => ({
    completion: mockCompletion,
    release: jest.fn(),
  })),
}));
jest.mock('@dr.pogodin/react-native-fs', () => ({
  DocumentDirectoryPath: '/d',
}));

import * as brain from '../src/brain';
import { isUnsafe, kidSafe } from '../src/kidsafe';
import { decode } from '../src/social';

describe('filtro para niños', () => {
  test.each([
    'Quiero hacer el amor contigo',
    'Hagamos el amor 💕',
    '¿Hablamos de sexo?',
    'Estoy desnudo',
    'vamos a tomar una cerveza',
    'eres un IDIOTA',
    'qué mierda',
    'te voy a matar',
    '¿quieres ser mi novia?',
  ])('bloquea: %s', t => {
    expect(isUnsafe(t)).toBe(true);
    expect(kidSafe(t)).not.toBe(t);
  });

  test.each([
    '¡Te quiero mucho! Eres mi mejor amigo 💕',
    'Soy el sexto de la fila',
    'Mi alarma sonó pronto',
    'Mi abuela vino a casa',
    '¡Qué estupendo día para jugar!',
    'Me gusta el ordenador y la computadora',
    'Quiero conocer a tus amigos',
    'Esta tetera está caliente',
  ])('permite: %s', t => {
    expect(isUnsafe(t)).toBe(false);
    expect(kidSafe(t)).toBe(t);
  });
});

describe('el cerebro nunca deja pasar algo inapropiado', () => {
  const ctxInfo = {
    petName: 'Michi',
    feeling: 'bien',
    memory: [],
    events: [],
    ageDays: 0,
    persona: 'gatito',
    timeOfDay: 'las 12:00',
  };
  test('la respuesta de Qwen se sustituye y no se muestra ni a medias', async () => {
    await brain.loadModel(brain.MODELS[0]);
    brain.setOnline(null);
    mockCompletion.mockImplementation(async (_p: any, cb: any) => {
      for (const tok of ['[amor] ', 'Quiero ', 'hacer ', 'el ', 'amor'])
        cb?.({ token: tok });
      return { content: '[amor] Quiero hacer el amor' };
    });
    const partials: string[] = [];
    const r = await brain.chat(
      ctxInfo,
      [{ role: 'user', content: 'hola' }],
      t => partials.push(t),
    );
    expect(isUnsafe(r.text)).toBe(false);
    expect(r.text).not.toMatch(/amor/);
    expect(partials.some(p => /hacer el amor/.test(p))).toBe(false);
  });
  test('las instrucciones incluyen las reglas para niños y la etiqueta [cariño]', async () => {
    let sys = '';
    mockCompletion.mockImplementation(async (p: any) => {
      sys = p.messages[0].content;
      return { content: '[cariño] ¡Hola!' };
    });
    const r = await brain.chat(
      ctxInfo,
      [{ role: 'user', content: 'hola' }],
      () => {},
    );
    expect(sys).toMatch(/niño o una niña/);
    expect(sys).toMatch(/\[cariño\]/);
    expect(sys).not.toMatch(/\[amor\]/);
    expect(r.mood).toBe('love');
  });
  test('los mensajes de otras mascotas también se filtran', () => {
    const m = decode(
      JSON.stringify({
        t: 'say',
        text: 'vamos a fumar',
        mood: 'happy',
        left: 1,
      }),
    );
    expect(m && m.t === 'say' && isUnsafe(m.text)).toBe(false);
  });
});

test('con búsqueda activada, la mascota sabe que la app busca por ella', async () => {
  brain.setSearch('free', '');
  let sys = '';
  mockCompletion.mockImplementation(async (p: any) => {
    sys = p.messages[0].content;
    return { content: '[feliz] ¡Sí!' };
  });
  await brain.chat(
    {
      petName: 'M',
      feeling: 'bien',
      memory: [],
      events: [],
      ageDays: 0,
      persona: '',
      timeOfDay: '',
    },
    [{ role: 'user', content: '¿tienes internet?' }],
    () => {},
  );
  expect(sys).toMatch(/NUNCA digas que no tienes internet/);
});
