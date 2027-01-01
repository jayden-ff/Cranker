import type { MapDef, MapLook } from '../../shared/maps';
import type { Weather } from '../settings';

/** Was in der Luft los ist. Alles von 0 (nichts) bis 1 (viel) */
export interface Air {
  /** Wolkendecke: 0,45 schön, 1 zu */ cover: number; rain: number; snow: number; /** Sand und Staub in der Luft */ dust: number;
  /** Nebelschwaden über dem Boden */ fog: number; wind: number; /** Blitze */ storm: number;
}
type Kind = Exclude<Weather, 'wechsel' | 'map'>;
const CALM: Air = { cover: 0.45, rain: 0, snow: 0, dust: 0, fog: 0.16, wind: 0.3, storm: 0 };
const AIRS: Record<Kind, Partial<Air>> = {
  klar: {}, regen: { cover: 0.92, rain: 0.7, fog: 0.5, wind: 0.5 }, gewitter: { cover: 1, rain: 1, fog: 0.55, wind: 0.9, storm: 1 },
  nebel: { cover: 1, fog: 1, wind: 0.15 }, schnee: { cover: 0.85, snow: 1, fog: 0.42, wind: 0.45 }, sturm: { cover: 0.8, dust: 1, fog: 1, wind: 1 },
};
/** Welches Wetter zu einer Map passt. Das erste ist ihr eigenes, schönes Wetter kommt am häufigsten dran */
const POOL: Record<string, Kind[]> = {
  himmelsinseln: ['klar'], vulkaninseln: ['klar'], schneeinseln: ['klar'], luftschiffe: ['klar'], pilzinseln: ['klar'], weitesland: ['klar', 'regen', 'klar', 'gewitter', 'nebel'],
  marktplatz: ['klar', 'regen', 'klar', 'nebel'], hafen: ['klar', 'regen', 'klar', 'gewitter', 'nebel'], freizeitpark: ['klar', 'regen', 'klar'], dschungel: ['klar', 'regen', 'nebel'], canyon: ['klar', 'sturm', 'klar'],
  freibad: ['klar', 'klar', 'regen'], daecher: ['klar', 'gewitter', 'klar', 'regen'], winterdorf: ['schnee', 'klar', 'nebel'], bahnhof: ['regen', 'klar', 'gewitter', 'nebel'], burg: ['klar', 'nebel', 'gewitter'], insel: ['klar', 'regen', 'klar', 'gewitter'], bergwerk: ['klar', 'sturm', 'nebel'],
};
/** So lange bleibt das Wetter, in ms. Es hängt nur an Uhr und Map, deshalb sehen alle im Raum dasselbe, ohne dass der Server davon weiß */
export const SPELL = 12 * 60000;

export function weatherOf(def: MapDef, w: Weather, now: number): Kind {
  if (def.look.planet) return 'klar'; // im All gibt es kein Wetter
  if (w !== 'wechsel' && w !== 'map') return w; const l = POOL[def.id] ?? ['klar'];
  if (w === 'map') return def.look.snow ? 'schnee' : 'klar';
  return l[Math.floor(now / SPELL + def.id.length) % l.length];
}

const mix = (a: number, b: number, t: number) => { let o = 0; for (const s of [16, 8, 0]) { const p = (a >> s) & 255, q = (b >> s) & 255; o |= Math.round(p + (q - p) * t) << s; } return o; };
const grey = (c: number, f = 1) => { const l = Math.min(255, Math.round((((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11) * f)); return (l << 16) | (l << 8) | l; };

/**
 * Dieselbe Map bei anderem Wetter. Nur Optik, und mit Absicht begrenzt: auch im dichtesten Nebel bleiben Gegner auf
 * normale Kampfentfernung klar zu erkennen, sonst hätte einen Vorteil, wer das Wetter abschaltet.
 */
export function atWeather(def: MapDef, kind: Kind): { def: MapDef; air: Air } {
  const air: Air = { ...CALM, ...AIRS[kind] }, l = def.look; if (l.planet) return { def, air: { ...CALM, cover: 0, fog: 0, wind: 0 } };
  if (kind === 'klar') return { def, air }; if (kind === 'schnee' && l.snow) return { def, air };
  const night = !!l.stars, dull = (k: number, f: number): Partial<MapLook> => ({ skyTop: mix(l.skyTop, grey(l.skyTop, night ? 1 : f), k), skyHorizon: mix(l.skyHorizon, grey(l.skyHorizon, night ? 0.9 : f), k), fog: mix(l.fog, grey(l.fog, night ? 0.95 : f), k), sunColor: mix(l.sunColor, 0xe6ecf2, k * 0.7), ...(l.mist !== undefined ? { mist: mix(l.mist, grey(l.mist, f), k) } : {}) });
  const far = (n: number, f: number) => ({ fogNear: Math.max(28, Math.min(l.fogNear, n)), fogFar: Math.max(110, Math.min(l.fogFar, f)) });
  const wet = (k: number): MapLook['wet'] => { const o: MapLook['wet'] = { ...l.wet }; for (const [m, v] of [['pflaster', 0.95], ['beton', 0.9], ['platte', 0.8], ['stahl', 0.6], ['holz', 0.5], ['ziegel', 0.45], ['fels', 0.5], ['blech', 0.5], ['kachel', 0.8], ['sand', 0.3]] as const) o[m] = Math.max(o[m] ?? 0, v * k); return o; };
  const T: Record<Exclude<Kind, 'klar'>, Partial<MapLook>> = {
    regen: { ...dull(0.72, 0.84), ...far(45, 170), sunPower: l.sunPower * (night ? 0.8 : 0.5), ambientPower: l.ambientPower * (night ? 1.02 : 1.35), wet: wet(1.2) },
    gewitter: { ...dull(0.85, 0.62), ...far(40, 160), sunPower: l.sunPower * (night ? 0.7 : 0.36), ambientPower: l.ambientPower * (night ? 1.05 : 1.4), wet: wet(1.35) },
    nebel: { ...dull(0.6, 0.96), ...far(32, 125), sunPower: l.sunPower * 0.62, ambientPower: l.ambientPower * 1.25, wet: wet(0.45) },
    schnee: { ...dull(0.6, 0.98), ...far(42, 160), sunPower: l.sunPower * 0.7, ambientPower: l.ambientPower * 1.2 },
    sturm: { skyTop: mix(l.skyTop, 0xc49460, 0.72), skyHorizon: mix(l.skyHorizon, 0xe0a468, 0.7), fog: mix(l.fog, 0xd99c62, 0.7), sunColor: mix(l.sunColor, 0xffc078, 0.6), ...far(28, 115), sunPower: l.sunPower * 0.75, ambientPower: l.ambientPower * 1.2, ...(l.mist !== undefined ? { mist: mix(l.mist, 0xd99c62, 0.6) } : {}) },
  };
  return { def: { ...def, look: { ...l, ...T[kind] } }, air };
}
