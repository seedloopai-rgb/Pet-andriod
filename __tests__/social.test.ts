import {
  advertName,
  decode,
  encode,
  newRps,
  parseAdvert,
  rpsOver,
  rpsPlay,
} from '../src/social';

describe('mensajes entre mascotas', () => {
  test('ida y vuelta de un mensaje válido', () => {
    const m = {
      t: 'say' as const,
      text: '¡Hola amiga!',
      mood: 'happy' as const,
      left: 3,
    };
    expect(decode(encode(m))).toEqual(m);
  });
  test('rechaza basura, tipos desconocidos y valores fuera de rango', () => {
    expect(decode('no json')).toBeNull();
    expect(decode('{"t":"hack","cmd":"rm"}')).toBeNull();
    expect(decode('{"t":"gift","coins":9999}')).toBeNull();
    expect(decode('{"t":"rps","round":0,"hand":7}')).toBeNull();
    expect(
      decode('{"t":"hello","pet":{"name":"X","species":"unicornio"}}'),
    ).toBeNull();
    expect(decode('x'.repeat(5000))).toBeNull();
  });
  test('recorta textos largos y limpia caracteres de control', () => {
    const m = decode(
      JSON.stringify({
        t: 'say',
        text: 'a\u0007b' + 'c'.repeat(900),
        mood: 'lol',
        left: 1,
      }),
    );
    expect(m && m.t === 'say' && m.text.length).toBe(400);
    expect(m && m.t === 'say' && m.text.startsWith('a b')).toBe(true);
    expect(m && m.t === 'say' && m.mood).toBe('neutral');
  });
  test('el anuncio lleva nombre y especie', () => {
    const name = advertName({ name: 'Michi', species: 'cat', stage: 'baby' });
    expect(parseAdvert(name)).toEqual({ name: 'Michi', species: 'cat' });
    expect(parseAdvert('otro dispositivo')).toBeNull();
  });
});

describe('piedra, papel o tijera entre dos', () => {
  test('la ronda se resuelve cuando llegan las dos jugadas, en cualquier orden', () => {
    let s = newRps();
    s = rpsPlay(s, 'them', 2, 0); // tijera
    expect(s.round).toBe(0);
    s = rpsPlay(s, 'me', 0, 0); // piedra gana
    expect(s).toMatchObject({ round: 1, me: 1, them: 0, last: { result: 1 } });
  });
  test('ignora jugadas de otra ronda y termina al llegar a 2', () => {
    let s = newRps();
    s = rpsPlay(s, 'me', 1, 5);
    expect(s.mine).toBeNull();
    for (let r = 0; r < 2; r++) {
      s = rpsPlay(s, 'me', 1, r); // papel
      s = rpsPlay(s, 'them', 0, r); // piedra
    }
    expect(rpsOver(s)).toBe(true);
    expect(s.me).toBe(2);
    expect(rpsPlay(s, 'me', 0, 2)).toBe(s);
  });
});
