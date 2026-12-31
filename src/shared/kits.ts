import type { Weapon } from './weapons';

/**
 * Aufsätze und Skins. Jeder Aufsatz ist ein Tausch: etwas wird besser, etwas anderes schlechter.
 * Eine Zahl pro Waffe: Bits 0 bis 5 Skin, danach je 3 Bits für Visier, Mündung, Magazin und Griff.
 * Ab Bit 24 steht, was nur gut aussieht: Farben, Oberfläche, Anhänger, Leuchtspur. Die Zahl ist damit größer als 32 Bit,
 * also nie mit & oder | verändern, sondern mit den Funktionen hier.
 */
export const SLOTS = ['Visier', 'Mündung', 'Magazin', 'Griff'] as const;
export const Slot = { OPTIC: 0, MUZZLE: 1, MAG: 2, GRIP: 3 } as const;

export interface Part {
  name: string; good: string; bad: string; /** Beim Zielen sieht man nur das Bild durchs Glas */ scope?: boolean;
  /** Abschüsse mit der Waffe, ab denen es den Aufsatz gibt */ kills: number;
  fits: (w: Weapon) => boolean; apply: (w: Weapon) => Partial<Weapon>;
}

const LONG = 200;
/** Energiewaffen haben keinen Lauf, auf den man etwas schrauben kann */
const energy = (w: Weapon) => !!w.sci || (w.id >= 20 && w.id <= 25);
/** Schießt sofort treffende Kugeln oder Strahlen, keine Geschosse und kein Fächer aus Feuer oder Luft */
const aimed = (w: Weapon) => !w.proj && !w.melee && (w.range ?? LONG) > 20;
const barrel = (w: Weapon) => aimed(w) && !energy(w) && !w.pierce;
/** Verliert der Schaden mit der Entfernung überhaupt? */
const fades = (w: Weapon) => barrel(w) && w.near < LONG;
const optic = (w: Weapon) => aimed(w) && w.zoom > 0.4;
/** Magazin in ganzen Salven, der Schusszähler reicht bis 250 */
const rounds = (w: Weapon, k: number) => { const n = w.burst?.n ?? 1; return Math.min(Math.floor(250 / n), Math.max(1, Math.round(w.mag * k / n))) * n; };

/** Reihenfolge nicht ändern, sie steckt in gespeicherten Profilen. Platz 0 ist immer leer. Höchstens 7 pro Slot. */
export const PARTS: Part[][] = [
  [
    { name: 'Rotpunkt', kills: 3, good: 'Beim Zielen genauer', bad: 'Aus der Hüfte ungenauer', fits: (w) => optic(w) && w.aimSpread > 0, apply: (w) => ({ aimSpread: w.aimSpread * 0.6, spread: w.spread * 1.2 }) },
    { name: 'Holovisier', kills: 20, good: 'Im Laufen genauer', bad: 'Beim Zielen etwas ungenauer', fits: (w) => optic(w) && w.moveSpread > 0, apply: (w) => ({ moveSpread: w.moveSpread * 0.55, aimSpread: w.aimSpread + 0.003 }) },
    { name: 'Zielfernrohr', kills: 65, scope: true, good: 'Holt den Gegner näher ran', bad: 'Aus der Hüfte ungenauer, etwas langsamer', fits: (w) => optic(w) && w.near >= 18, apply: (w) => ({ zoom: Math.min(w.zoom * 0.62, 0.42), aimSpread: w.aimSpread * 0.4, spread: w.spread * 1.4, speed: w.speed * 0.97 }) },
    { name: 'Reflexvisier', kills: 35, good: 'Du läufst schneller', bad: 'Beim Zielen ungenauer', fits: optic, apply: (w) => ({ speed: w.speed * 1.03, aimSpread: w.aimSpread + 0.004 }) },
    { name: 'Zweifachvisier', kills: 50, good: 'Etwas näher dran und beim Zielen genauer', bad: 'Im Laufen ungenauer', fits: (w) => optic(w) && w.moveSpread > 0, apply: (w) => ({ zoom: w.zoom * 0.8, aimSpread: w.aimSpread * 0.7, moveSpread: w.moveSpread * 1.35 }) },
  ],
  [
    { name: 'Mündungsbremse', kills: 15, good: 'Weniger Rückstoß', bad: 'Aus der Hüfte ungenauer', fits: barrel, apply: (w) => ({ kick: w.kick * 0.6, spread: w.spread * 1.2 }) },
    { name: 'Schalldämpfer', kills: 42, good: 'Kaum zu hören, kein Mündungsfeuer', bad: 'Weniger Reichweite', fits: fades, apply: (w) => ({ quiet: true, near: w.near * 0.8, far: w.far * 0.8 }) },
    { name: 'Langer Lauf', kills: 80, good: 'Mehr Reichweite', bad: 'Etwas langsamer', fits: fades, apply: (w) => ({ near: w.near * 1.3, far: w.far * 1.3, speed: w.speed * 0.96 }) },
    { name: 'Kompensator', kills: 28, good: 'Beim Zielen genauer', bad: 'Im Laufen ungenauer', fits: (w) => barrel(w) && w.aimSpread > 0 && w.moveSpread > 0, apply: (w) => ({ aimSpread: w.aimSpread * 0.5, moveSpread: w.moveSpread * 1.4 }) },
    { name: 'Kurzer Lauf', kills: 55, good: 'Du läufst schneller', bad: 'Weniger Reichweite', fits: fades, apply: (w) => ({ speed: w.speed * 1.04, near: w.near * 0.75, far: w.far * 0.75 }) },
    { name: 'Breite Mündung', kills: 100, good: 'Aus der Hüfte genauer, weniger Rückstoß', bad: 'Weniger Reichweite, lädt langsamer nach', fits: fades, apply: (w) => ({ spread: w.spread * 0.8, kick: w.kick * 0.85, near: w.near * 0.85, far: w.far * 0.85, reload: w.reload * 1.1 }) },
  ],
  [
    { name: 'Großes Magazin', kills: 6, good: 'Mehr Schuss', bad: 'Lädt langsamer nach', fits: (w) => w.mag > 2, apply: (w) => ({ mag: rounds(w, 1.4), reload: w.reload * 1.25 }) },
    { name: 'Schnelles Magazin', kills: 26, good: 'Lädt schneller nach', bad: 'Weniger Schuss', fits: (w) => w.mag > 2, apply: (w) => ({ mag: rounds(w, 0.75), reload: w.reload * 0.75 }) },
    { name: 'Trommelmagazin', kills: 48, good: 'Fast doppelt so viel Schuss', bad: 'Lädt viel langsamer nach, etwas langsamer', fits: (w) => w.mag >= 10, apply: (w) => ({ mag: rounds(w, 1.9), reload: w.reload * 1.55, speed: w.speed * 0.95 }) },
    { name: 'Doppelmagazin', kills: 70, good: 'Lädt schneller nach', bad: 'Etwas langsamer', fits: (w) => w.mag > 2, apply: (w) => ({ reload: w.reload * 0.82, speed: w.speed * 0.96 }) },
  ],
  [
    { name: 'Frontgriff', kills: 10, good: 'Ruhiger im Laufen, weniger Rückstoß', bad: 'Lädt langsamer nach', fits: (w) => aimed(w) && w.moveSpread > 0 && w.near >= 8, apply: (w) => ({ moveSpread: w.moveSpread * 0.65, kick: w.kick * 0.85, reload: w.reload * 1.12 }) },
    { name: 'Laser', kills: 33, good: 'Aus der Hüfte genauer', bad: 'Etwas langsamer', fits: (w) => aimed(w) && w.pellets < 3, apply: (w) => ({ spread: w.spread * 0.7, speed: w.speed * 0.97 }) },
    { name: 'Leichter Griff', kills: 52, good: 'Du läufst schneller', bad: 'Mehr Rückstoß, lädt langsamer nach', fits: (w) => !w.melee, apply: (w) => ({ speed: w.speed * 1.04, kick: w.kick * 1.35, reload: w.reload * 1.1 }) },
    { name: 'Winkelgriff', kills: 22, good: 'Beim Zielen genauer', bad: 'Aus der Hüfte ungenauer', fits: (w) => aimed(w) && w.aimSpread > 0 && w.near >= 8, apply: (w) => ({ aimSpread: w.aimSpread * 0.65, spread: w.spread * 1.2 }) },
    { name: 'Zweibein', kills: 62, good: 'Viel weniger Rückstoß, beim Zielen genauer', bad: 'Langsamer und im Laufen ungenauer', fits: (w) => aimed(w) && w.moveSpread > 0 && w.near >= 26, apply: (w) => ({ kick: w.kick * 0.5, aimSpread: w.aimSpread * 0.7, speed: w.speed * 0.94, moveSpread: w.moveSpread * 1.5 }) },
    { name: 'Kurzer Griff', kills: 90, good: 'Lädt schneller nach', bad: 'Mehr Rückstoß', fits: (w) => !w.melee && w.kick > 0, apply: (w) => ({ reload: w.reload * 0.86, kick: w.kick * 1.35 }) },
  ],
];

/** Was man für etwas braucht. Alles, was dasteht, muss erfüllt sein. */
export interface Need { level?: number; /** Abschüsse mit der Waffe */ kills?: number; /** Kopftreffer mit der Waffe */ heads?: number; /** goldene Enten */ ducks?: number; /** Waffen mit Gold */ golds?: number; /** gewonnene Runden */ wins?: number; /** Abschüsse insgesamt */ total?: number }
export interface Skin extends Need { name: string; /** Muster aus den eigenen Farben */ own?: boolean }
/** Reihenfolge nicht ändern, sie steckt in gespeicherten Profilen. Neues hinten anhängen, höchstens 63. */
export const SKINS: Skin[] = [
  { name: 'Standard' },
  { name: 'Wüste', level: 2 }, { name: 'Wald', level: 3 }, { name: 'Winter', level: 5 }, { name: 'Rennstreifen', level: 7 }, { name: 'Bonbon', level: 9 }, { name: 'Splitter', level: 11 }, { name: 'Comic', level: 13 }, { name: 'Neon', level: 16 },
  { name: 'Tiger', kills: 20 }, { name: 'Carbon', kills: 35 }, { name: 'Blitz', heads: 10 }, { name: 'Drache', heads: 25 }, { name: 'Lava', kills: 75 }, { name: 'Gold', kills: 120 }, { name: 'Galaxie', heads: 50 }, { name: 'Diamant', golds: 5 }, { name: 'Ente', ducks: 8 },
  { name: 'Streifen', own: true }, { name: 'Karo', own: true }, { name: 'Verlauf', own: true, level: 2 }, { name: 'Punkte', own: true, level: 3 }, { name: 'Tarnung', own: true, level: 4 }, { name: 'Zickzack', own: true, level: 6 }, { name: 'Waben', own: true, level: 8 }, { name: 'Flammen', own: true, level: 10 },
  { name: 'Zebra', kills: 12 }, { name: 'Leopard', kills: 28 }, { name: 'Pixel', level: 12 }, { name: 'Abendrot', level: 14 }, { name: 'Schleim', kills: 50 }, { name: 'Eis', heads: 18 }, { name: 'Daten', heads: 35 }, { name: 'Hologramm', kills: 95 }, { name: 'Kirschblüte', level: 18 }, { name: 'Regenbogen', wins: 10 },
];
export const GOLD_SKIN = SKINS.findIndex((s) => s.name === 'Gold');

/** Farben zum Mischen. Platz 0 heißt: wie der Skin sie vorgibt. Reihenfolge nicht ändern, höchstens 31 Farben. */
export const COLORS: (Need & { name: string; hex: string })[] = [
  { name: 'Wie der Skin', hex: '' }, { name: 'Weiß', hex: '#eceff1' }, { name: 'Hellgrau', hex: '#9aa5ab' }, { name: 'Dunkelgrau', hex: '#454d53' }, { name: 'Schwarz', hex: '#15181b' }, { name: 'Rot', hex: '#d8281e' }, { name: 'Orange', hex: '#f5761a' }, { name: 'Gelb', hex: '#f8c81c' }, { name: 'Grün', hex: '#35a441' }, { name: 'Blau', hex: '#1f5fd0' }, { name: 'Lila', hex: '#7a35c4' }, { name: 'Pink', hex: '#f0479c' },
  { name: 'Braun', hex: '#7a4a28', level: 2 }, { name: 'Sand', hex: '#cdb488', level: 2 }, { name: 'Olive', hex: '#5e6b35', level: 3 }, { name: 'Himmelblau', hex: '#5bb8f0', level: 3 }, { name: 'Türkis', hex: '#17b8ae', level: 4 }, { name: 'Hellgrün', hex: '#a4e03a', level: 5 }, { name: 'Rosa', hex: '#ffb3cf', level: 5 }, { name: 'Dunkelrot', hex: '#7c1220', level: 6 }, { name: 'Dunkelblau', hex: '#14245c', level: 7 }, { name: 'Dunkelgrün', hex: '#134a2c', level: 7 }, { name: 'Flieder', hex: '#b9a0ee', level: 8 }, { name: 'Lachs', hex: '#ff8a70', level: 9 }, { name: 'Minze', hex: '#a6f0cf', level: 10 },
];
export const FINISHES: (Need & { name: string })[] = [{ name: 'Wie der Skin' }, { name: 'Matt' }, { name: 'Glänzend', level: 3 }, { name: 'Metall', level: 5 }, { name: 'Perlmutt', level: 9 }, { name: 'Chrom', level: 13 }, { name: 'Leuchtend', level: 17 }];
/** Anhänger, höchstens 31 */
export const CHARMS: (Need & { name: string })[] = [
  { name: 'Keiner' }, { name: 'Würfel' }, { name: 'Stern', level: 2 }, { name: 'Herz', level: 4 }, { name: 'Donut', level: 6 }, { name: 'Pilz', level: 8 }, { name: 'Kaktus', level: 10 }, { name: 'Geist', level: 12 }, { name: 'Rakete', total: 300 }, { name: 'Totenkopf', total: 1000 }, { name: 'Krone', wins: 5 }, { name: 'Ente', ducks: 4 }, { name: 'Edelstein', golds: 3 },
];
/** Leuchtspuren und Mündungsfeuer, höchstens 15. hex leer = bunt */
export const TRACERS: (Need & { name: string; hex: string })[] = [
  { name: 'Standard', hex: '#ffd27a' }, { name: 'Weiß', hex: '#f4f8ff' }, { name: 'Rot', hex: '#ff3a2a', level: 2 }, { name: 'Grün', hex: '#4dff5e', level: 4 }, { name: 'Blau', hex: '#3f8bff', level: 6 }, { name: 'Pink', hex: '#ff4fc0', level: 8 }, { name: 'Türkis', hex: '#2ff5e4', level: 11 }, { name: 'Lila', hex: '#a45bff', level: 15 }, { name: 'Gold', hex: '#ffb300', golds: 1 }, { name: 'Regenbogen', hex: '', wins: 20 },
];
/** Zieht die Waffe eine Leuchtspur, die man färben kann? Nicht bei Geschossen, Feuer und Energiestrahlen */
export const traces = (w: Weapon) => aimed(w) && !energy(w);

/** Was nur gut aussieht: Startbit und Breite */
export const Deco = { MAIN: [24, 5], SECOND: [29, 5], FINISH: [34, 3], CHARM: [37, 5], TRACER: [42, 4] } as const;
type Field = readonly [number, number];
export const DECOS: { field: Field; list: Need[]; fits: (w: Weapon) => boolean }[] = [
  { field: Deco.MAIN, list: COLORS, fits: () => true }, { field: Deco.SECOND, list: COLORS, fits: () => true }, { field: Deco.FINISH, list: FINISHES, fits: () => true }, { field: Deco.CHARM, list: CHARMS, fits: () => true }, { field: Deco.TRACER, list: TRACERS, fits: traces },
];
export const KIT_LIMIT = 2 ** 46;
const get = (kit: number, [at, n]: Field) => Math.floor(kit / 2 ** at) % 2 ** n;
const put = (kit: number, f: Field, v: number) => kit + (v - get(kit, f)) * 2 ** f[0];
const SKIN: Field = [0, 6], slotAt = (slot: number): Field => [6 + slot * 3, 3];
export const decoOf = get, withDeco = put;
export const skinOf = (kit: number) => get(kit, SKIN);
/** 0 = leer, sonst Nummer des Aufsatzes ab 1 */
export const partOf = (kit: number, slot: number) => get(kit, slotAt(slot));
export const withSkin = (kit: number, skin: number) => put(kit, SKIN, skin);
export const withPart = (kit: number, slot: number, part: number) => put(kit, slotAt(slot), part);
/** Alle Aufsätze zusammen, ohne Aussehen */
export const modsOf = (kit: number) => Math.floor((kit % 2 ** 24) / 64);
/** Nur das Aussehen, ohne Aufsätze */
export const looksOf = (kit: number) => kit - modsOf(kit) * 64;
export const hasScope = (kit: number) => !!PARTS[Slot.OPTIC][partOf(kit, Slot.OPTIC) - 1]?.scope;

/** Prüft, was ein Spieler schickt: nur Bekanntes und nur Aufsätze, die auf diese Waffe passen */
export function cleanKit(w: Weapon, v: unknown): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v <= 0 || v >= KIT_LIMIT) return 0;
  let out = skinOf(v) < SKINS.length ? skinOf(v) : 0;
  SLOTS.forEach((_, s) => { const n = partOf(v, s); if (n && PARTS[s][n - 1]?.fits(w)) out = withPart(out, s, n); });
  for (const d of DECOS) { const n = get(v, d.field); if (n < d.list.length && d.fits(w)) out = put(out, d.field, n); }
  return out;
}

const cache = new Map<number, Weapon>();
/** Die Waffe mit ihren Aufsätzen. Wird pro Zusammenstellung nur einmal gerechnet. */
export function fit(w: Weapon, kit: number): Weapon {
  const mods = modsOf(kit); if (!mods) return w;
  const key = mods * 64 + w.id; let f = cache.get(key); if (f) return f;
  f = { ...w }; SLOTS.forEach((_, s) => { const p = PARTS[s][partOf(kit, s) - 1]; if (p?.fits(w)) Object.assign(f!, p.apply(f!)); });
  cache.set(key, f); return f;
}
