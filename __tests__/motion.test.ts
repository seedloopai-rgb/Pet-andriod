/**
 * Gestos con el móvil y permisos de "Amigos cerca".
 */
import { NativeModules, PermissionsAndroid, Platform } from 'react-native';

const mockEmitters: Record<string, (d: any) => void> = {};
jest.mock('react-native/Libraries/EventEmitter/NativeEventEmitter', () => ({
  __esModule: true,
  default: class {
    addListener(ev: string, fn: (d: any) => void) {
      mockEmitters[ev] = fn;
      return { remove: () => delete mockEmitters[ev] };
    }
  },
}));

describe('permisos de Amigos cerca', () => {
  const ask = (version: number, grant: (p: string) => boolean) => {
    Object.defineProperty(Platform, 'Version', { get: () => version });
    Platform.OS = 'android';
    let asked: string[] = [];
    jest
      .spyOn(PermissionsAndroid, 'requestMultiple')
      .mockImplementation(async (list: any) => {
        asked = list;
        return Object.fromEntries(
          list.map((p: string) => [p, grant(p) ? 'granted' : 'denied']),
        ) as any;
      });
    const { requestNearbyPermissions } = require('../src/social');
    return { run: () => requestNearbyPermissions(), asked: () => asked };
  };

  test('Android 14 pide también la ubicación (error 8034)', async () => {
    const t = ask(34, () => true);
    expect(await t.run()).toBe(true);
    expect(t.asked()).toContain(
      PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
    );
    expect(t.asked()).toContain(
      PermissionsAndroid.PERMISSIONS.NEARBY_WIFI_DEVICES,
    );
  });

  test('vale con la ubicación aproximada', async () => {
    const t = ask(
      34,
      p => p !== PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    );
    expect(await t.run()).toBe(true);
  });

  test('sin ubicación no se puede', async () => {
    const t = ask(34, p => !/LOCATION/.test(p));
    expect(await t.run()).toBe(false);
  });

  test('errores de Nearby en lenguaje para niños', () => {
    const { nearbyErrorText } = require('../src/social');
    expect(
      nearbyErrorText(
        new Error('8034: MISSING_PERMISSION_ACCESS_COARSE_LOCATION'),
      ),
    ).toMatch(/Ubicación/);
    expect(nearbyErrorText(new Error('8007: BLUETOOTH_ERROR'))).toMatch(
      /Bluetooth/,
    );
    expect(nearbyErrorText('algo raro')).toMatch(/No pude buscar/);
  });
});

describe('sensor de movimiento', () => {
  beforeEach(() => {
    jest.resetModules();
    NativeModules.PetMotion = { start: jest.fn(), stop: jest.fn() };
  });

  test('se enciende con el primer oyente y se apaga con el último', () => {
    const { onMotion } = require('../src/motion');
    const got: any[] = [];
    const off1 = onMotion((e: any) => got.push(e));
    const off2 = onMotion(() => {});
    expect(NativeModules.PetMotion.start).toHaveBeenCalledTimes(1);
    mockEmitters.petShake({ power: 7 });
    mockEmitters.petFlip({ down: true });
    mockEmitters.petTilt({ x: 0.5, y: -0.2 });
    expect(got).toEqual([
      { type: 'shake', power: 7 },
      { type: 'flip', down: true },
      { type: 'tilt', x: 0.5, y: -0.2 },
    ]);
    off1();
    expect(NativeModules.PetMotion.stop).not.toHaveBeenCalled();
    off2();
    expect(NativeModules.PetMotion.stop).toHaveBeenCalledTimes(1);
  });

  test('niveles de agitado', () => {
    const { shakeLevel } = require('../src/motion');
    expect(shakeLevel(4)).toBe('soft');
    expect(shakeLevel(6)).toBe('strong');
    expect(shakeLevel(9)).toBe('crazy');
  });
});
