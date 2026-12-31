import type { MapDef, MapLook } from '../../shared/maps';
import type { Daytime } from '../settings';

/** Dieselbe Map zu einer anderen Tageszeit. Nur Optik: nachts bleibt es so hell wie auf den Nacht-Maps, damit niemand im Dunkeln verschwindet. */
export function atTime(def: MapDef, time: Daytime = 'map'): MapDef {
  // Auf dem Mond gibt es weder Wetter noch Abend
  if (time === 'map' || def.look.planet) return def;
  const l = def.look, flat = Math.hypot(l.sun[0], l.sun[2]) || 1, sun = (h: number): MapLook['sun'] => [l.sun[0] / flat, h, l.sun[2] / flat];
  const T: Record<Exclude<Daytime, 'map'>, Partial<MapLook>> = {
    morgen: { sun: sun(0.55), sunColor: 0xffd9a0, sunPower: 2.9, skyTop: 0x5c95cf, skyHorizon: 0xffe0b8, fog: 0xf6dcc0, ambient: 0xc4d8ee, ambientGround: 0x927c68, ambientPower: 1.4 },
    mittag: { sun: sun(1.7), sunColor: 0xfff6e4, sunPower: 3.4, skyTop: 0x2c7fc6, skyHorizon: 0xd3e9f2, fog: 0xd2e4ea, ambient: 0xc8e2f2, ambientGround: 0x86806f, ambientPower: 1.35 },
    abend: { sun: sun(0.5), sunColor: 0xffa860, sunPower: 3.3, skyTop: 0x413a78, skyHorizon: 0xff9a68, fog: 0xe29a80, ambient: 0xc6b6e4, ambientGround: 0x9c7068, ambientPower: 1.75 },
    nacht: { sun: sun(1.15), sunColor: 0xb9d0ff, sunPower: 2, skyTop: 0x0b1838, skyHorizon: 0x46628e, fog: 0x36507a, ambient: 0xa9c2ee, ambientGround: 0x5a5a72, ambientPower: 2.7, stars: true, lamps: Math.max(12, l.lamps ?? 0) },
    grau: { sun: sun(1.3), sunColor: 0xe9eef2, sunPower: 1.25, skyTop: 0x8d9ba6, skyHorizon: 0xc9d1d6, fog: 0xbcc6cc, ambient: 0xd6e0e8, ambientGround: 0x8a8680, ambientPower: 2.7, wet: { beton: 0.9, pflaster: 0.95, holz: 0.4, ...l.wet } },
  };
  // Der Dunst im Abgrund nimmt die neue Himmelsfarbe an
  return { ...def, look: { ...l, stars: false, ...T[time], ...(l.mist !== undefined ? { mist: T[time].fog } : {}), ...(time === 'nacht' ? {} : { lamps: l.lamps }) } };
}
