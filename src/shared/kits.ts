import type { Weapon } from './weapons';

/**
 * Aufsätze und Skins. Jeder Aufsatz ist ein Tausch: etwas wird besser, etwas anderes schlechter.
 * Eine Zahl pro Waffe: Bits 0 bis 5 Skin, danach je 3 Bits für Visier, Mündung, Magazin und Griff.
 */
export const SLOTS = ['Visier', 'Mündung', 'Magazin', 'Griff'] as const;
export const Slot = { OPTIC: 0, MUZZLE: 1, MAG: 2, GRIP: 3 } as const;
export const SKIN_BITS = 63;

export interface Part {
  name: string; good: string; bad: string;
  /** Abschüsse mit der Waffe, ab denen es den Aufsatz gibt */ kills: number;
  fits: (w: Weapon) => boolean; apply: (w: Weapon) => Partial<Weapon>;
}

const LONG = 200;
/** Schießt sofort treffende Kugeln oder Strahlen, keine Geschosse und kein Fächer aus Feuer oder Luft */
const aimed = (w: Weapon) => !w.proj && !w.melee && (w.range ?? LONG) > 20;
/** Sci-Fi-Waffen haben keinen Lauf, auf den man etwas schrauben kann */
const barrel = (w: Weapon) => aimed(w) && w.id < 20 && !w.pierce;
/** Verliert der Schaden mit der Entfernung überhaupt? */
const fades = (w: Weapon) => barrel(w) && w.near < LONG;
const optic = (w: Weapon) => aimed(w) && w.zoom > 0.4;
/** Magazin in ganzen Salven */
const rounds = (w: Weapon, k: number) => { const n = w.burst?.n ?? 1; return Math.max(n, Math.round(w.mag * k / n) * n); };

/** Reihenfolge nicht ändern, sie steckt in gespeicherten Profilen. Platz 0 ist immer leer. Höchstens 7 pro Slot. */
export const PARTS: Part[][] = [
  [
    { name: 'Rotpunkt', kills: 3, good: 'Beim Zielen genauer', bad: 'Aus der Hüfte ungenauer', fits: (w) => optic(w) && w.aimSpread > 0, apply: (w) => ({ aimSpread: w.aimSpread * 0.6, spread: w.spread * 1.2 }) },
    { name: 'Holovisier', kills: 20, good: 'Im Laufen genauer', bad: 'Beim Zielen etwas ungenauer', fits: (w) => optic(w) && w.moveSpread > 0, apply: (w) => ({ moveSpread: w.moveSpread * 0.55, aimSpread: w.aimSpread + 0.003 }) },
    { name: 'Zielfernrohr', kills: 65, good: 'Holt den Gegner näher ran', bad: 'Aus der Hüfte ungenauer, etwas langsamer', fits: (w) => optic(w) && w.near >= 18, apply: (w) => ({ zoom: Math.min(w.zoom * 0.62, 0.42), aimSpread: w.aimSpread * 0.4, spread: w.spread * 1.4, speed: w.speed * 0.97 }) },
  ],
  [
    { name: 'Mündungsbremse', kills: 15, good: 'Weniger Rückstoß', bad: 'Aus der Hüfte ungenauer', fits: barrel, apply: (w) => ({ kick: w.kick * 0.6, spread: w.spread * 1.2 }) },
    { name: 'Schalldämpfer', kills: 42, good: 'Kaum zu hören, kein Mündungsfeuer', bad: 'Weniger Reichweite', fits: fades, apply: (w) => ({ quiet: true, near: w.near * 0.8, far: w.far * 0.8 }) },
    { name: 'Langer Lauf', kills: 80, good: 'Mehr Reichweite', bad: 'Etwas langsamer', fits: fades, apply: (w) => ({ near: w.near * 1.3, far: w.far * 1.3, speed: w.speed * 0.96 }) },
  ],
  [
    { name: 'Großes Magazin', kills: 6, good: 'Mehr Schuss', bad: 'Lädt langsamer nach', fits: (w) => w.mag > 2, apply: (w) => ({ mag: rounds(w, 1.4), reload: w.reload * 1.25 }) },
    { name: 'Schnelles Magazin', kills: 26, good: 'Lädt schneller nach', bad: 'Weniger Schuss', fits: (w) => w.mag > 2, apply: (w) => ({ mag: rounds(w, 0.75), reload: w.reload * 0.75 }) },
  ],
  [
    { name: 'Frontgriff', kills: 10, good: 'Ruhiger im Laufen, weniger Rückstoß', bad: 'Lädt langsamer nach', fits: (w) => aimed(w) && w.moveSpread > 0 && w.near >= 8, apply: (w) => ({ moveSpread: w.moveSpread * 0.65, kick: w.kick * 0.85, reload: w.reload * 1.12 }) },
    { name: 'Laser', kills: 33, good: 'Aus der Hüfte genauer', bad: 'Etwas langsamer', fits: (w) => aimed(w) && w.pellets < 3, apply: (w) => ({ spread: w.spread * 0.7, speed: w.speed * 0.97 }) },
    { name: 'Leichter Griff', kills: 52, good: 'Du läufst schneller', bad: 'Mehr Rückstoß, lädt langsamer nach', fits: (w) => !w.melee, apply: (w) => ({ speed: w.speed * 1.04, kick: w.kick * 1.35, reload: w.reload * 1.1 }) },
  ],
];

export interface Skin { name: string; /** Level, Abschüsse mit der Waffe, Kopftreffer mit der Waffe, Enten, Waffen mit Gold */ level?: number; kills?: number; heads?: number; ducks?: number; golds?: number }
/** Reihenfolge nicht ändern, sie steckt in gespeicherten Profilen. Neues hinten anhängen, höchstens 64. */
export const SKINS: Skin[] = [
  { name: 'Standard' },
  { name: 'Wüste', level: 2 }, { name: 'Wald', level: 3 }, { name: 'Winter', level: 5 }, { name: 'Rennstreifen', level: 7 }, { name: 'Bonbon', level: 9 }, { name: 'Splitter', level: 11 }, { name: 'Comic', level: 13 }, { name: 'Neon', level: 16 },
  { name: 'Tiger', kills: 20 }, { name: 'Carbon', kills: 35 }, { name: 'Blitz', heads: 10 }, { name: 'Drache', heads: 25 }, { name: 'Lava', kills: 75 }, { name: 'Gold', kills: 120 }, { name: 'Galaxie', heads: 50 }, { name: 'Diamant', golds: 5 }, { name: 'Ente', ducks: 8 },
];
export const GOLD_SKIN = SKINS.findIndex((s) => s.name === 'Gold');

const shift = (slot: number) => 6 + slot * 3;
export const skinOf = (kit: number) => kit & SKIN_BITS;
/** 0 = leer, sonst Nummer des Aufsatzes ab 1 */
export const partOf = (kit: number, slot: number) => (kit >> shift(slot)) & 7;
export const withSkin = (kit: number, skin: number) => (kit & ~SKIN_BITS) | skin;
export const withPart = (kit: number, slot: number, part: number) => (kit & ~(7 << shift(slot))) | (part << shift(slot));

/** Prüft, was ein Spieler schickt: nur bekannte Skins und nur Aufsätze, die auf diese Waffe passen */
export function cleanKit(w: Weapon, v: unknown): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v <= 0 || v >= 1 << 18) return 0;
  let out = skinOf(v) < SKINS.length ? skinOf(v) : 0;
  SLOTS.forEach((_, s) => { const n = partOf(v, s); if (n && PARTS[s][n - 1]?.fits(w)) out = withPart(out, s, n); });
  return out;
}

const cache = new Map<number, Weapon>();
/** Die Waffe mit ihren Aufsätzen. Wird pro Zusammenstellung nur einmal gerechnet. */
export function fit(w: Weapon, kit: number): Weapon {
  const mods = kit >> 6; if (!mods) return w;
  const key = mods * 64 + w.id; let f = cache.get(key); if (f) return f;
  f = { ...w }; SLOTS.forEach((_, s) => { const p = PARTS[s][partOf(kit, s) - 1]; if (p?.fits(w)) Object.assign(f!, p.apply(f!)); });
  cache.set(key, f); return f;
}
