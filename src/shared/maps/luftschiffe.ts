import { bridge, fly, inward, type Spot } from '../inselbau';
import { Builder, type MapDef } from './builder';

const WOOD = 0x8a5a36, PLANK = 0xb78450, DARK = 0x5c3c28, BRASS = 0xc9a04a, SAIL = 0xf1e6cf, RED = 0xb8443a, CRATE = 0xa9773f;
const COLORS = [0xd8574a, 0x3f8fd0, 0xe0a63a, 0x58b06a, 0xa070c8, 0xe2884a, 0x3fb0ae, 0xd06a9a, 0x8fae3c, 0xd9cfae, 0x6a7cc0, 0xb0683f];

/** Skyblock auf Schiffen: links und rechts je sechs kleine Luftschiffe, dazwischen Frachtflöße, in der Mitte ein riesiges Schiff mit drei Decks */
export function luftschiffe(): MapDef {
  const b = new Builder(), chests: NonNullable<MapDef['chests']> = [], C = 1;
  /** Rumpf unter einem Deck, in Stufen schmaler. */
  const hull = (x: number, z: number, w: number, d: number, y: number, n: number, c: number) => { let a = w, e = d; for (let i = 0; i < n; i++) { const h = 0.95; b.box(x, z, a, e, y - 0.4 - h * (i + 1), h, 'holz', i === 1 ? c : i % 2 ? DARK : WOOD); a *= 0.9 - i * 0.03; e *= 0.9 - i * 0.03; } };
  const START = Array.from({ length: 12 }, (_, i) => ({ x: i < 6 ? -50 : 50, z: [-41.5, -25, -8.25, 8.25, 25, 41.5][i % 6], y: [1, 2.5, 1.5, 2, 3, 1][i % 6] }));
  const MID = [-33, 0, 33].flatMap((z) => [-26, 26].map((x) => ({ x, z, y: z ? 2 : 0.5 }))), near = (s: Spot) => MID.find((m) => Math.sign(m.x) === Math.sign(s.x) && Math.abs(m.z - s.z) < 9)!;

  // ---- Das große Schiff: Hauptdeck, vorn ein flaches, hinten ein hohes Deck ----
  b.box(0, 0, 13, 50, C - 0.4, 0.4, 'holz', PLANK); hull(0, 0, 12.6, 49, C, 5, RED); b.box(0, -27.2, 8, 4.4, C - 0.4, 0.4, 'holz', PLANK); b.box(0, -27, 7, 4, C - 2.4, 2, 'holz', WOOD); b.box(0, -30.4, 3.4, 2, C - 0.4, 0.4, 'holz', PLANK);
  b.zone(0, 0, 5, C);
  // Heck: Kajüte zum Durchlaufen, auf dem Dach ein Deck. Bug: ein Podest
  b.box(0, 19, 11, 11, C + 2.9, 0.3, 'holz', PLANK); for (const s of [-1, 1]) { b.box(s * 5.35, 19, 0.3, 11, C, 2.9, 'holz', WOOD); b.box(s * 3.9, 13.65, 3.2, 0.3, C, 2.9, 'holz', WOOD); b.ramp(s * 4.9, 9.6, 2.4, 7.8, C, 3.2, 2, 'holz', PLANK); b.box(s * 5.4, 19, 0.2, 10.4, C + 3.2, 0.9, 'holz', BRASS); }
  b.box(0, 24.35, 11, 0.3, C, 2.9, 'holz', WOOD); b.box(0, 24.4, 10.4, 0.2, C + 3.2, 0.9, 'holz', BRASS); b.box(0, 18.6, 1.6, 2.4, C, 1.2, 'holz', CRATE); b.box(0, 20, 0.5, 0.5, C + 3.2, 1.2, 'holz', DARK); b.box(0, 20, 1.5, 0.2, C + 3.7, 0.9, 'holz', BRASS);
  b.box(0, -19.5, 11, 8, C, 1.2, 'holz', PLANK); b.ramp(0, -14, 4, 3, C, 1.2, 3, 'holz', PLANK); b.box(-3.6, -19.5, 1.6, 1.6, C + 1.2, 1.3, 'holz', CRATE); b.box(3.2, -21.6, 2, 1.2, C + 1.2, 1.2, 'holz', CRATE);
  // Masten und Ladung auf dem Hauptdeck, in der Reling sind Lücken zum Einsteigen
  for (const z of [-9, 7]) { b.box(0, z, 0.9, 0.9, C, 8.5, 'holz', DARK); b.deco({ kind: 'segel', x: 0, y: C + 4.3, z: z - 0.5, w: 8, h: 3.6, color: SAIL }); }
  b.both((m) => {
    m.box(-3.4, -4.6, 2.4, 1.8, C, 1.3, 'holz', CRATE); m.box(-3.4, -4.6, 1.2, 1.2, C + 1.3, 1, 'holz', PLANK); m.box(4, -2.4, 1.3, 2.6, C, 1.3, 'holz', CRATE); m.box(-1.8, 1.6, 1.6, 1.4, C, 1.2, 'holz', BRASS);
    for (const z of [-10.5, -3.4, 3.4]) { m.box(6.4, z, 0.2, 3.6, C, 0.9, 'holz', BRASS); }
    m.deco({ kind: 'lamp', x: 6.1, y: C, z: -6.9, h: 1.9 });
  });
  b.deco({ kind: 'ballon', x: 0, y: C + 17, z: 0, s: 8, w: 56, h: 8.4, color: RED }); for (const [r, w] of [[5.4, 50], [7.6, 36]]) { b.box(0, 0, r * 2, w, C + 17 - r * 0.6, r * 1.2, 'holz', 0, true); }
  chests.push({ x: -2.6, y: C, z: 22.6, rot: 2, tier: 2 }, { x: 2.6, y: C, z: 22.6, rot: 2, tier: 2 }, { x: 0, y: C + 3.2, z: 22.6, rot: 2, tier: 2 }, { x: 0, y: C + 1.2, z: -22, rot: 0, tier: 2 }, { x: 0, y: C, z: -28, rot: 0, tier: 2 }, { x: 0, y: C, z: 3.4, rot: 2, tier: 2 });
  // Vom Hauptdeck zurück auf die äußeren Schiffe
  for (const s of [-1, 1]) { const o = START[s < 0 ? 2 : 8]; fly(b, { x: 0, z: 0, y: C }, s * 5, -11, { x: o.x - s * 0.4, z: o.z - 2.7, y: o.y }, 2.6, 0x9fefff, 1.8); }

  // ---- Frachtflöße: Kisten, an jeder Ecke ein Ballon, eine Planke zum großen Schiff ----
  MID.forEach((m) => {
    const s = Math.sign(m.x); b.box(m.x, m.z, 11, 9, m.y - 0.4, 0.4, 'holz', PLANK); hull(m.x, m.z, 10.4, 8.4, m.y, 2, BRASS);
    b.box(m.x + s * 1.6, m.z + 2.8, 2, 2, m.y, 2, 'holz', CRATE); b.box(m.x + s * 1.6, m.z - 2.9, 2, 1.6, m.y, 1.2, 'holz', CRATE); for (const k of [-1, 1]) for (const q of [-1, 1]) b.box(m.x + k * 5.2, m.z + q * 4.2, 0.2, 0.2, m.y, 7.2, 'holz', DARK);
    for (const k of [-1, 1]) for (const q of [-1, 1]) { b.deco({ kind: 'ballon', x: m.x + k * 5.2, y: m.y + 8.6, z: m.z + q * 4.2, s: 1.5, w: 3.4, h: 1.7, color: k * q > 0 ? BRASS : SAIL }); }
    chests.push({ x: m.x + s * 4.2, y: m.y, z: m.z, rot: inward(s, 0), tier: 1 });
    if (m.z === 0) bridge(b, m, { x: s * 6, z: 0, y: C }, 5.2, 0, 2.2, 'holz', WOOD); else fly(b, m, -s * 4, Math.sign(m.z), m.z > 0 ? { x: s * 2.6, z: 17, y: C + 3.2 } : { x: s * 2.6, z: -12, y: C }, 1.8, 0xffe08a);
    if (m.z === 0) fly(b, m, -s * 3.6, 2, { x: s * 3.2, z: s * 1.2, y: C }, 1.8, 0xffe08a);
  });

  // ---- Kleine Luftschiffe: Bug zeigt zur Mitte, hinten ein Dach ----
  START.forEach((s, i) => {
    const d = Math.sign(s.x), m = near(s); b.box(s.x, s.z, 15, 7.6, s.y - 0.4, 0.4, 'holz', PLANK); hull(s.x + d * 0.3, s.z, 14, 7, s.y, 4, COLORS[i]); b.box(s.x - d * 8.4, s.z, 1.8, 3.6, s.y - 0.4, 0.4, 'holz', PLANK); b.box(s.x - d * 8.2, s.z, 1.8, 3, s.y - 1.6, 1.2, 'holz', WOOD);
    for (const k of [-1, 1]) { b.box(s.x + d * 4.6, s.z + k * 3.7, 5.6, 0.2, s.y, 0.9, 'holz', BRASS); b.box(s.x + d * 3, s.z + k * 3.4, 0.22, 0.22, s.y, 6, 'holz', DARK); b.box(s.x + d * 7.2, s.z + k * 3.4, 0.22, 0.22, s.y, 6, 'holz', DARK); }
    b.box(s.x + d * 7.35, s.z, 0.3, 7, s.y, 2.3, 'holz', COLORS[i]); b.box(s.x + d * 5.1, s.z, 4.6, 7.1, s.y + 2.5, 0.2, 'holz', WOOD); b.box(s.x + d * 1.6, s.z + 2.2, 1.4, 1.4, s.y, 1.2, 'holz', CRATE);
    b.deco({ kind: 'ballon', x: s.x, y: s.y + 8.6, z: s.z, rot: 1, s: 3.1, w: 15, h: 3.1, color: COLORS[i] }); b.box(s.x, s.z, 12, 4, s.y + 6.8, 3.8, 'holz', 0, true);
    chests.push({ x: s.x + d * 6.4, y: s.y, z: s.z, rot: inward(d, 0), tier: 0 }, { x: s.x + d * 1.4, y: s.y, z: s.z - 2.4, rot: 0, tier: 0 });
    fly(b, s, -d * 6, Math.sign(m.z - s.z) * 1.4, { x: m.x - d * 1.2, z: m.z + Math.sign(s.z - m.z) * 0.9, y: m.y }, 2, 0xffe08a, 1.8);
    for (const k of [-1, 1]) { const j = i % 6 + k, n = START[i + k]; if (j >= 0 && j < 6) fly(b, s, -d * 3.2, k * 2.5, { x: n.x - d * 0.4, z: n.z - k * 1.6, y: n.y }, 1.9, 0x9fefff, 1.6); }
    b.spawn(s.x - d * 0.4, s.z, d * 90, s.y);
  });
  // Lose Planken zwischen Schiff und Floß, man muss springen
  START.forEach((s) => { const m = near(s), d = Math.sign(s.x), x0 = s.x - d * 9.3, x1 = m.x + d * 5.5; for (const k of [0.3, 0.72]) b.box(x0 + (x1 - x0) * k, s.z + (m.z + Math.sign(s.z - m.z) * 3 - s.z) * k, 2.2, 2.2, s.y + (m.y - s.y) * k - 0.3, 0.3, 'holz', WOOD); });
  return {
    id: 'luftschiffe', name: 'Luftschiffe', blurb: 'Jeder startet auf seinem eigenen Luftschiff, in der Mitte fliegt ein riesiges mit drei Decks', accent: '#ffc78a', big: true,
    solids: b.solids, decor: b.decor, spawns: b.spawns, zones: b.zones, chests, area: [72, 62], killY: -16,
    look: {
      skyTop: 0x5a86c8, skyHorizon: 0xffd9b8, ground: 0xc9a890, sun: [0.66, 0.4, -0.36], sunColor: 0xffd2a0, sunPower: 3.2, ambient: 0xe6d4e4, ambientGround: 0xd8b8a8, ambientPower: 1.6,
      fog: 0xf6d6c0, fogNear: 85, fogFar: 310, horizon: 'berge', mist: 0xffe6d4, float: true, lamps: 2,
    },
  };
}
