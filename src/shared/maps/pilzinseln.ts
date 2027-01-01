import { fly, half, inward, isle, polar, steps, toward, type Ground } from '../inselbau';
import { Builder, type MapDef } from './builder';

const MOOS: Ground = { top: 'gras', c: 0x74b87c, mid: 'sand', m: 0x7a5f6e, rock: 0x8482a4, deep: 0x66648c }, ROCK = 0x8f8ab0, STONE = 0xaaa6c8;
const CAPS = [0xd8456a, 0x8a5ae0, 0x2fa8b8, 0xe0843a, 0x4f7fe0, 0xc04fb8];

/** Skyblock bei Nacht: leuchtende Riesenpilze. Auf den großen Hüten kann man laufen, in der Mitte führt eine Treppe aus Pilzen nach oben */
export function pilzinseln(): MapDef {
  const b = new Builder(), chests: NonNullable<MapDef['chests']> = [], C = 1, mid0 = { x: 0, z: 0, y: C };
  const START = Array.from({ length: 12 }, (_, i) => { const [x, z] = polar(59, i * 30); return { x, z, y: [0, 1, 2, 0.5][i % 4] }; });
  const MID = Array.from({ length: 6 }, (_, i) => { const [x, z] = polar(34, i * 60 + 15); return { x, z, y: i % 2 ? 3 : 1.5 }; });
  /** Pilz, y = Oberkante des Huts, r = Radius, h = Länge des Stiels. Der Hut ist rund, begehbar ist er über fünf unsichtbare Streifen */
  const pilz = (x: number, z: number, y: number, r: number, h: number, color: number) => {
    const e = r * 0.34; for (let k = -2; k <= 2; k++) { const l = Math.sqrt(Math.max(0, r * r - (Math.abs(k) * e) ** 2)) * 2; b.box(x + k * e, z, e, l - 0.1, y - Math.min(0.6, r * 0.3), Math.min(0.6, r * 0.3), 'holz', color, true); }
    const q = Math.max(0.4, r * 0.24); b.clip(x, z, q * 1.5, y - h, h - 0.5); b.deco({ kind: 'pilz', x, y, z, s: r, h, color });
  };

  // ---- Mitte: Wiese mit einem Riesenpilz, zwei Treppen aus kleinen Pilzen führen auf den Hut ----
  isle(b, 0, 0, 34, 34, C, 13, 7, MOOS); b.zone(0, 0, 5, C + 4.2); pilz(0, 0, C + 4.2, 6.4, 4.2, CAPS[0]);
  b.both((m) => {
    m.box(-9.4, -9.4, 3, 2.4, C, 1.8, 'fels', ROCK); m.box(10.4, -6, 1.6, 3.6, C, 1.4, 'fels', ROCK); m.box(3.4, -12, 3.6, 1.4, C, 1.3, 'fels', STONE); m.box(-13, 3, 1.4, 3, C, 2, 'fels', ROCK); m.box(-4.2, -3.6, 1.2, 1.2, C, 1.3, 'fels', STONE);
  });
  for (const s of [-1, 1]) {
    // Stufen höchstens 1,1 m hoch, der letzte Hut schließt an den großen an
    pilz(s * 4, -s * 9.8, C + 1.05, 1.9, 1.05, CAPS[3]); pilz(s * 7.2, -s * 8, C + 2.1, 1.9, 2.1, CAPS[2]); pilz(s * 6.7, -s * 4, C + 3.15, 1.9, 3.15, CAPS[4]);
    chests.push({ x: s * 2, y: C + 4.2, z: s * 1.2, rot: inward(s * 2, 0), tier: 2 }, { x: s * 12.6, y: C, z: s * 7.4, rot: inward(s, 0), tier: 2 }, { x: -s * 2.6, y: C, z: s * 0.4, rot: inward(s, 0), tier: 2 });
    pilz(s * 11.6, s * 12, C + 6.2, 2.6, 6.2, CAPS[1]); pilz(-s * 12.6, s * 11.4, C + 5, 2, 5, CAPS[5]);
  }
  for (const i of [0, 3, 6, 9]) { const s = START[i], t = toward(mid0, s); fly(b, mid0, t.x * 14.4, t.z * 14.4, { x: s.x - t.x * 1.2 - t.z * 3, z: s.z - t.z * 1.2 + t.x * 3, y: s.y }, 2.8, 0x9fefff); }

  // ---- Sechs große Hüte ohne Insel: man steht auf dem Pilz selbst ----
  MID.forEach((m, i) => {
    pilz(m.x, m.z, m.y, 6, 13, CAPS[i]); const t = toward(m, mid0), nx = -t.z, nz = t.x;
    fly(b, m, t.x * 3.6, t.z * 3.6, { x: -t.x * 12 - t.z * 2, z: -t.z * 12 + t.x * 2, y: C }, 1.9, 0xffe08a); chests.push({ x: m.x + nx * 3.4, y: m.y, z: m.z + nz * 3.4, rot: inward(nx, nz), tier: 1 });
    b.box(m.x - nx * 2.6, m.z - nz * 2.6, 1.6, 1.6, m.y, 1.5, 'fels', ROCK);
  });

  // ---- Startinseln: ein großer Pilz als Dach ----
  START.forEach((s, i) => {
    isle(b, s.x, s.z, 12.5, 12.5, s.y, 6.5, 90 + i, MOOS); const m = MID[i >> 1], n = START[(i + 1) % 12], tm = toward(s, m), tn = toward(s, n), tc = toward(s, mid0);
    fly(b, s, tm.x * 3.8, tm.z * 3.8, { x: m.x - tm.x * 2.4, z: m.z - tm.z * 2.4, y: m.y }, 2.1, 0xffe08a); fly(b, s, tn.x * 3.9, tn.z * 3.9, { x: n.x - tn.x * 2.6, z: n.z - tn.z * 2.6, y: n.y }, 2.1, 0x9fefff);
    const ox = half(-tc.x * 3.4), oz = half(-tc.z * 3.4), flat = Math.abs(oz) > Math.abs(ox), sg = Math.sign(flat ? oz : ox); pilz(s.x + ox * 1.25, s.z + oz * 1.25, s.y + 4.4, 3.3, 4.4, CAPS[(i * 5 + 1) % 6]);
    const a = half(ox * 0.55), c = half(oz * 0.55); chests.push({ x: s.x + a + (flat ? 1.6 : 0), y: s.y, z: s.z + c + (flat ? 0 : 1.6), rot: inward(flat ? 0 : sg, flat ? sg : 0), tier: 0 });
    const px = half(-tn.x * 4.3 + tc.x), pz = half(-tn.z * 4.3 + tc.z); chests.push({ x: s.x + px, y: s.y, z: s.z + pz, rot: inward(px, pz), tier: 0 }); b.spawn(s.x + tc.x * 0.8, s.z + tc.z * 0.8, -Math.atan2(tc.x, -tc.z) * 180 / Math.PI, s.y);
  });
  const stone = (x: number, z: number, y: number, r: () => number) => pilz(x, z, y, 1.35 + r() * 0.3, 3, CAPS[Math.floor(r() * 6)]);
  MID.forEach((m, i) => { steps(b, START[i * 2 + 1], m, 6.6, 6.2, 3, 200 + i, stone); steps(b, START[i * 2], m, 6.6, 6.2, 3, 210 + i, stone); steps(b, m, mid0, 6.2, 17, 2, 220 + i, stone); });
  START.forEach((s, i) => { if (i % 2) steps(b, s, START[(i + 1) % 12], 6.6, 6.6, 4, 240 + i, stone); });
  return {
    id: 'pilzinseln', name: 'Pilzinseln', blurb: 'Leuchtende Riesenpilze in der Nacht, auf den Hüten kann man laufen', accent: '#b79aff', big: true,
    solids: b.solids, decor: b.decor, spawns: b.spawns, zones: b.zones, chests, area: [76, 76], killY: -16,
    look: {
      skyTop: 0x1b2352, skyHorizon: 0x6a6fb4, ground: 0x3a3f66, sun: [-0.4, 0.7, 0.45], sunColor: 0xc4d2ff, sunPower: 2.1, ambient: 0xb4bcf4, ambientGround: 0x8a8ac0, ambientPower: 2.2,
      fog: 0x5a5f9c, fogNear: 70, fogFar: 280, horizon: 'inseln', mist: 0x7f86c8, float: true, stars: true, lamps: 5, grass: { on: 'gras', open: true, dry: false, n: 2600 },
    },
  };
}
