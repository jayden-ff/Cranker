import { rng } from '../math';
import { Builder, type MapDef } from './builder';

const GRASS = 0x7fbf4d, MEADOW = 0x6fae45, EARTH = 0x8a5f3d, ROCK = 0x8d8a92, DEEP = 0x6f6b78, WOOD = 0x9a6a3c, PLANK = 0xb98a55, LEAF = 0x5fa83f, STONE = 0xbab4a6, PALE = 0xd9d2c0, TEAL = 0x2fa39a, PINK = 0xe88bb0;
const COLORS = [0xd8574a, 0x3f8fd0, 0xe0a63a, 0x58b06a, 0xa070c8, 0xe2884a, 0x3fb0ae, 0xd06a9a, 0x8fae3c, 0xd9cfae, 0x6a7cc0, 0xb0683f];

/** Schwebende Insel: Wiese mit abgestuftem Rand, darunter Erde und Fels, der nach unten schmaler wird. y = Oberkante */
function isle(b: Builder, x: number, z: number, w: number, d: number, y: number, deep: number, seed: number, grass = GRASS) {
  const r = rng(seed), e = Math.min(w, d) * 0.16, top = (q: number, p: number, a: number, c: number) => { b.box(x + q, z + p, a, c, y - 0.45, 0.45, 'gras', grass); b.box(x + q, z + p, a - 0.3, c - 0.3, y - 1.5, 1.05, 'sand', EARTH); };
  // Mitte und vier Streifen, die nebeneinander liegen und sich nie überlappen
  top(0, 0, w - e * 2, d - e * 2); for (const s of [-1, 1]) { top(s * (w / 2 - e / 2), (r() - 0.5) * e, e, d - e * (2.6 + r())); top((r() - 0.5) * e, s * (d / 2 - e / 2), w - e * (2.6 + r()), e); }
  let a = w * 0.84, c = d * 0.84, at = y - 1.5; const n = Math.max(3, Math.round(deep / 1.7));
  for (let i = 0; i < n; i++) { const h = deep / n * (0.8 + r() * 0.4); b.box(x + (r() - 0.5) * e, z + (r() - 0.5) * e, a, c, at - h, h, 'fels', i < n / 2 ? ROCK : DEEP); at -= h; a *= 0.62 + r() * 0.16; c *= 0.62 + r() * 0.16; }
}
const tree = (b: Builder, x: number, z: number, y: number, s: number, color = LEAF) => { b.clip(x, z, 0.4, y, 2 * s); b.deco({ kind: 'tree', x, y, z, s, color }); };

/** Geschwindigkeit, mit der man vom Sprungfeld a genau auf b landet, nach t Sekunden */
const hop = (a: number[], b: number[], t: number): [number, number, number] => [(b[0] - a[0]) / t, (b[1] - a[1] + 11.5 * t * t) / t, (b[2] - a[2]) / t];

/**
 * Skyblock: zwölf Startinseln im Kreis, sechs Inseln dazwischen, eine große in der Mitte.
 * Von jeder Startinsel führt ein Sprungfeld nach innen und eins zum Nachbarn. Zwischen den Inseln schweben Trittsteine für alle, die lieber springen.
 */
export function himmelsinseln(): MapDef {
  const b = new Builder(), chests: MapDef['chests'] = [], polar = (r: number, deg: number): [number, number] => { const a = deg * Math.PI / 180; return [Math.round(Math.sin(a) * r * 2) / 2, Math.round(-Math.cos(a) * r * 2) / 2]; };
  const START = Array.from({ length: 12 }, (_, i) => { const [x, z] = polar(62, i * 30); return { x, z, y: [0, 1.5, 0.5, 2][i % 4] }; });
  const MID = Array.from({ length: 6 }, (_, i) => { const [x, z] = polar(36, i * 60 + 15); return { x, z, y: i % 2 ? 2.5 : 1 }; });
  const C = 2;
  const pad = (a: { x: number; z: number; y: number }, ax: number, az: number, to: number[], t: number, color: number) => { const x = a.x + ax, z = a.z + az; b.pad(x, z, 2, a.y, hop([x, a.y + 0.12, z], to, t), color); };

  // ---- Mittelinsel: Wiese, darauf eine Ruine in drei Stufen mit den besten Truhen ----
  isle(b, 0, 0, 33, 33, C, 13, 7, MEADOW);
  b.box(0, 0, 13, 13, C, 1.3, 'platte', STONE); b.box(0, 0, 6.4, 6.4, C + 1.3, 1.5, 'platte', PALE);
  b.zone(0, 0, 5, C + 2.8);
  b.both((m) => {
    m.ramp(-8.2, 3.4, 3.4, 3, C, 1.3, 0, 'platte', STONE); m.ramp(3.4, -8.2, 3, 3.4, C, 1.3, 2, 'platte', STONE); m.ramp(-4.7, -1.4, 3, 2.4, C + 1.3, 1.5, 0, 'platte', PALE);
    // Säulen, zwei davon abgebrochen
    for (const [x, z, h] of [[-5.7, -5.7, 5], [5.7, -5.7, 2.2], [-5.7, 5.9, 1.3]] as const) { m.box(x, z, 1.1, 1.1, C + 1.3, h, 'platte', PALE); if (h > 4) m.box(x, z, 1.6, 1.6, C + 1.3 + h, 0.4, 'platte', STONE); }
    m.box(0, -5.9, 3.6, 0.7, C + 1.3, 1.2, 'platte', STONE); m.box(-2.6, 0.9, 0.7, 2, C + 2.8, 1.1, 'platte', STONE);
    // Mauern und Felsen auf der Wiese
    m.box(-11.4, -5.6, 1, 4.4, C, 2.3, 'platte', STONE); m.box(-9.4, -10.2, 4.4, 1, C, 1.3, 'platte', STONE); m.box(9.8, -7.8, 2.4, 2, C, 1.5, 'fels', ROCK); m.box(-3.4, -12.4, 2, 1.8, C, 1.2, 'holz', WOOD); m.box(12.4, -4.6, 1, 3.4, C, 1.3, 'platte', STONE);
    tree(m, -11.8, 9.2, C, 1.9, PINK); tree(m, 7.8, -12.2, C, 1.6, PINK); tree(m, -7.4, -12.6, C, 1.3);
    m.deco({ kind: 'fackel', x: -6.6, y: C + 1.3, z: 1.2, h: 1.6 }); m.deco({ kind: 'fackel', x: 2.6, y: C + 1.3, z: -6.2, h: 1.6 }); m.deco({ kind: 'banner', x: -5.7, y: C + 5.6, z: -5.1, h: 3, color: TEAL });
  });
  chests.push({ x: 0, y: C + 2.8, z: -1.4, rot: 2, tier: 2 }, { x: 0, y: C + 2.8, z: 1.4, rot: 0, tier: 2 }, { x: -12.6, y: C, z: -3.2, rot: 3, tier: 2 }, { x: 12.6, y: C, z: 3.2, rot: 1, tier: 2 }, { x: 4.6, y: C + 1.3, z: 4.6, rot: 0, tier: 2 }, { x: -4.6, y: C + 1.3, z: -4.6, rot: 2, tier: 2 });
  // Zurück nach außen, auf vier Startinseln
  for (const k of [0, 3, 6, 9]) { const s = START[k], l = Math.hypot(s.x, s.z), ux = s.x / l, uz = s.z / l; pad({ x: 0, z: 0, y: C }, Math.round(ux * 13.2), Math.round(uz * 13.2), [s.x - ux + uz * 3, s.y, s.z - uz - ux * 3], 2.9, 0x9fefff); }

  // ---- Inseln dazwischen: jede gehört zwei Nachbarn und hat eine bessere Truhe ----
  MID.forEach((m, i) => {
    isle(b, m.x, m.z, 11, 11, m.y, 7, 40 + i); const l = Math.hypot(m.x, m.z), ux = -m.x / l, uz = -m.z / l;
    pad(m, Math.round(ux * 2.9 * 2) / 2, Math.round(uz * 2.9 * 2) / 2, [-ux * 10.6, C, -uz * 10.6], 2.1, 0xffe08a);
    const sx = Math.round(-uz * 3.6), sz = Math.round(ux * 3.6); chests.push({ x: m.x + sx, y: m.y, z: m.z + sz, rot: Math.abs(sx) > Math.abs(sz) ? (sx > 0 ? 3 : 1) : sz > 0 ? 2 : 0, tier: 1 });
    b.box(m.x - Math.round(ux * 1.5), m.z - Math.round(uz * 1.5), 1.8, 1.8, m.y, 1.4, 'platte', STONE); tree(b, m.x - sx, m.z - sz, m.y, 1.5, i % 2 ? LEAF : PINK);
  });

  // ---- Startinseln: eine Hütte, ein Baum, zwei Truhen ----
  START.forEach((s, i) => {
    isle(b, s.x, s.z, 13, 13, s.y, 6.5, 90 + i); const l = Math.hypot(s.x, s.z), ux = -s.x / l, uz = -s.z / l, m = MID[i >> 1], n = START[(i + 1) % 12];
    // Ecken der Insel, vom Rand her gesehen: außen steht die Hütte, innen liegt das Sprungfeld zur Mitte
    const near = (x: number, z: number, d: number): [number, number] => { const q = Math.hypot(x - s.x, z - s.z); return [Math.round((x - s.x) / q * d * 2) / 2, Math.round((z - s.z) / q * d * 2) / 2]; };
    const [ix, iz] = near(m.x, m.z, 3.7), [nx, nz] = near(n.x, n.z, 3.7); const ml = Math.hypot(m.x - s.x, m.z - s.z), nl = Math.hypot(n.x - s.x, n.z - s.z);
    // Landen etwas vor der Mitte der Insel, dort ist frei
    pad(s, ix, iz, [m.x - (m.x - s.x) / ml * 2.8, m.y, m.z - (m.z - s.z) / ml * 2.8], 2.1, 0xffe08a); pad(s, nx, nz, [n.x - (n.x - s.x) / nl * 2.6, n.y, n.z - (n.z - s.z) / nl * 2.6], 2.2, 0x9fefff);
    const ox = Math.round(-ux * 3.4 * 2) / 2, oz = Math.round(-uz * 3.4 * 2) / 2, deep = Math.abs(oz) > Math.abs(ox), rot = deep ? (oz > 0 ? 2 : 0) : ox > 0 ? 3 : 1;
    // Unterstand hinter dem Startpunkt: Dach auf vier Pfosten, Rückwand in der Farbe der Insel
    const hx = s.x + ox, hz = s.z + oz, sgn = Math.sign(deep ? oz : ox);
    for (const j of [-1, 1]) for (const k of [-1, 1]) b.box(hx + j * 1.7, hz + k * 1.7, 0.28, 0.28, s.y, 2.7, 'holz', WOOD);
    b.box(hx + (deep ? 0 : sgn * 1.7), hz + (deep ? sgn * 1.7 : 0), deep ? 3.1 : 0.2, deep ? 0.2 : 3.1, s.y, 2.2, 'holz', COLORS[i]); b.box(hx, hz, 4.1, 4.1, s.y + 2.7, 0.22, 'holz', PLANK);
    b.deco({ kind: 'dach', x: hx, y: s.y + 2.92, z: hz, s: 2.2, h: 1.3, color: COLORS[i] }); b.deco({ kind: 'flag', x: hx - (deep ? 2.2 : 0), y: s.y, z: hz - (deep ? 0 : 2.2), h: 4.4, color: COLORS[i] });
    chests.push({ x: hx + (deep ? 0 : sgn * 0.9), y: s.y, z: hz + (deep ? sgn * 0.9 : 0), rot, tier: 0 });
    // Die zweite Truhe steht frei, dem Nachbarn gegenüber
    const px = Math.round(-nx * 1.1), pz = Math.round(-nz * 1.1); chests.push({ x: s.x + px, y: s.y, z: s.z + pz, rot: Math.abs(px) > Math.abs(pz) ? (px > 0 ? 3 : 1) : pz > 0 ? 2 : 0, tier: 0 });
    const a = Math.atan2(ux, -uz); b.spawn(s.x + ux * 0.4, s.z + uz * 0.4, -a * 180 / Math.PI, s.y);
  });

  // ---- Trittsteine: weit genug auseinander, dass man springen muss ----
  const steps = (a: { x: number; z: number; y: number }, c: { x: number; z: number; y: number }, ra: number, rc: number, n: number, seed: number) => {
    const r = rng(seed), l = Math.hypot(c.x - a.x, c.z - a.z); for (let k = 1; k <= n; k++) { const t = (ra + (l - ra - rc) * k / (n + 1)) / l, x = a.x + (c.x - a.x) * t + (r() - 0.5), z = a.z + (c.z - a.z) * t + (r() - 0.5), y = a.y + (c.y - a.y) * t + (r() - 0.5) * 0.6, w = 2 + r() * 0.6; b.box(x, z, w, w, y - 0.4, 0.4, 'gras', GRASS); b.box(x, z, w * 0.8, w * 0.8, y - 1.2, 0.8, 'sand', EARTH); b.box(x, z, w * 0.45, w * 0.45, y - 1.9, 0.7, 'fels', ROCK); }
  };
  MID.forEach((m, i) => { steps(START[i * 2 + 1], m, 7, 6, 3, 200 + i); steps(START[i * 2], m, 7, 6, 3, 210 + i); steps(m, { x: 0, z: 0, y: C }, 6, 16.5, 2, 220 + i); });
  START.forEach((s, i) => { if (i % 2) steps(s, START[(i + 1) % 12], 7, 7, 4, 240 + i); });
  return {
    id: 'himmelsinseln', name: 'Himmelsinseln', blurb: 'Fliegende Inseln über den Wolken, in der Mitte die besten Waffen', accent: '#7fd0ff', big: true,
    solids: b.solids, decor: b.decor, spawns: b.spawns, zones: b.zones, chests, area: [78, 78], killY: -16,
    look: {
      skyTop: 0x2f86dc, skyHorizon: 0xdff1fb, ground: 0x8fb7a0,
      sun: [0.5, 0.72, 0.36], sunColor: 0xfff2d4, sunPower: 3.3,
      ambient: 0xcfe8fb, ambientGround: 0xbfc6c0, ambientPower: 1.7,
      fog: 0xdcecf6, fogNear: 90, fogFar: 320, horizon: 'inseln', mist: 0xf4f9fd, float: true, lamps: 2, grass: { on: 'gras', open: true, dry: false, n: 3000 },
    },
  };
}
