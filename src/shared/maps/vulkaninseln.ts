import { bridge, fly, half, inward, isle, polar, steps, toward, type Ground } from '../inselbau';
import { Builder, type MapDef } from './builder';

const ASH: Ground = { top: 'fels', c: 0x85797a, mid: 'sand', m: 0x5a4a4a, rock: 0x6b5f64, deep: 0x4c4248 }, BLACK = 0x564c52, GLUT = 0xff6a1e, STONE = 0x9a8c88;
const COLORS = [0xd8574a, 0x3f8fd0, 0xe0a63a, 0x58b06a, 0xa070c8, 0xe2884a, 0x3fb0ae, 0xd06a9a, 0x8fae3c, 0xd9cfae, 0x6a7cc0, 0xb0683f];

/** Skyblock über einem Lavameer: zwölf Startinseln, vier große Inseln mit Brücken, in der Mitte ein Krater mit Loch */
export function vulkaninseln(): MapDef {
  const b = new Builder(), chests: NonNullable<MapDef['chests']> = [], C = 2, mid0 = { x: 0, z: 0, y: C };
  const START = Array.from({ length: 12 }, (_, i) => { const [x, z] = polar(61, i * 30 + 15); return { x, z, y: [0, 1.5, 0.5][i % 3] }; });
  const MID = Array.from({ length: 4 }, (_, i) => { const [x, z] = polar(36, i * 90 + 45); return { x, z, y: 1 }; });
  /** Lava, die über den Rand läuft */
  const flow = (x: number, z: number, w: number, d: number, y: number, h: number) => { for (let k = -2; k <= 2; k++) { const q = k * Math.max(w, d) * 0.22, l = h * [0.45, 0.8, 1, 0.62, 0.3][k + 2]; b.box(x + (w > d ? q : 0), z + (w > d ? 0 : q), w > d ? w * 0.2 : w, w > d ? d : d * 0.2, y - l, l, 'leucht', k % 2 ? 0xffa03a : GLUT); } };

  // ---- Krater: ein Ring aus Fels, das Loch in der Mitte geht bis in die Lava ----
  const ring = (r0: number, r1: number, y: number, h: number, mat: 'fels' | 'sand', c: number) => { const w = r1 - r0, o = (r0 + r1) / 2; for (const s of [-1, 1]) { b.box(0, s * o, r1 * 2, w, y - h, h, mat, c); b.box(s * o, 0, w, r0 * 2, y - h, h, mat, c); } };
  ring(7, 17, C, 1, 'fels', ASH.c); ring(7.4, 15.6, C - 1, 2.2, 'fels', ASH.rock); ring(8, 13.6, C - 3.2, 3, 'fels', ASH.deep); ring(8.6, 11.6, C - 6.2, 4, 'fels', BLACK);
  // Säule in der Mitte mit vier Stegen: hier liegen die zwei besten Truhen, und hier endet der Kreis
  b.box(0, 0, 7, 7, C - 0.2, 0.6, 'platte', STONE); b.box(0, 0, 5.4, 5.4, C - 5.2, 5, 'fels', ASH.rock); b.box(0, 0, 3.4, 3.4, C - 10.2, 5, 'fels', BLACK);
  for (const s of [-1, 1]) { b.box(0, s * 5.25, 2.4, 3.9, C - 0.35, 0.45, 'platte', BLACK); b.box(s * 5.25, 0, 3.9, 2.4, C - 0.35, 0.45, 'platte', BLACK); }
  b.zone(0, 0, 4, C + 0.4); b.box(0, 0, 0.9, 0.9, C + 0.4, 2.6, 'fels', BLACK); b.box(0, 0, 1.3, 1.3, C + 3, 0.5, 'leucht', GLUT);
  chests.push({ x: -2.3, y: C + 0.4, z: 2.3, rot: 0, tier: 2 }, { x: 2.3, y: C + 0.4, z: -2.3, rot: 2, tier: 2 });
  b.both((m) => {
    // Zwei Felstürme mit Rampe, darauf je eine Truhe
    m.box(-13, -13, 5, 5, C, 2.6, 'fels', ASH.rock); m.ramp(-8, -13, 5, 2.6, C, 2.6, 1, 'fels', ASH.c); m.box(-15, -11, 0.8, 1, C + 2.6, 1.1, 'platte', STONE);
    m.box(12.6, -12.4, 3, 2.2, C, 1.6, 'fels', BLACK); m.box(9, -15, 2, 1.6, C, 1.1, 'fels', ASH.rock); m.box(-8.6, 9, 1.2, 3.4, C, 2.2, 'fels', BLACK); m.box(12.4, -5.4, 1.4, 3, C, 1.3, 'platte', STONE); m.box(4, -11, 3, 1, C, 1.3, 'platte', STONE);
    for (const [x, z] of [[-8, -7.3], [7.3, -8]] as const) m.deco({ kind: 'fackel', x, y: C + 1.8, z, h: 1.8 });
  });
  flow(-17.06, -3, 0.12, 2.6, C - 0.1, 7); flow(17.06, 6, 0.12, 1.8, C - 0.1, 6); flow(5, 17.06, 2.2, 0.12, C - 0.1, 7); flow(-6, -17.06, 1.6, 0.12, C - 0.1, 5);
  for (const s of [-1, 1]) chests.push({ x: s * 13.4, y: C + 2.6, z: s * 13.6, rot: s > 0 ? 2 : 0, tier: 2 }, { x: s * 15.2, y: C, z: s * 1.6, rot: inward(s, 0), tier: 2 });
  // Von den Seiten zurück nach außen
  for (const [i, x, z] of [[0, 5.5, -15], [3, 15, 5.5], [6, -5.5, 15], [9, -15, -5.5]] as const) { const s = START[i], t = toward(s, mid0); fly(b, mid0, x, z, { x: s.x + t.x * 1 - t.z * 2.5, z: s.z + t.z * 1 + t.x * 2.5, y: s.y }, 2.9, 0xffe08a); }

  // ---- Vier große Inseln, je eine für drei Nachbarn. Eine Steinbrücke führt zum Krater ----
  MID.forEach((m, i) => {
    isle(b, m.x, m.z, 14, 14, m.y, 8, 40 + i, ASH); const t = toward(m, mid0), sx = Math.sign(m.x), sz = Math.sign(m.z);
    bridge(b, m, { x: sx * 15, z: sz * 15, y: C }, 7.2, 2.4, 2.6, 'platte', BLACK, 0.5); fly(b, m, t.x * 2.6 - t.z * 3, t.z * 2.6 + t.x * 3, { x: sx * 10.4, z: sz * 11, y: C }, 2, 0xffe08a);
    chests.push({ x: m.x + sx * 4.4, y: m.y, z: m.z, rot: inward(sx, 0), tier: 1 }, { x: m.x, y: m.y, z: m.z + sz * 4.4, rot: inward(0, sz), tier: 1 });
    b.box(m.x + sx * 0.6, m.z + sz * 0.6, 2, 2, m.y, 2, 'fels', BLACK); b.box(m.x - sx * 3.6, m.z + sz * 3.4, 1.6, 1.2, m.y, 1.2, 'fels', ASH.rock); flow(m.x + sx * 7.06, m.z + 1, 0.12, 1.8, m.y - 0.15, 4);
    b.deco({ kind: 'fackel', x: m.x + sx * 0.6, y: m.y + 3.2, z: m.z + sz * 0.6, h: 1.4 });
  });

  // ---- Startinseln: Felswand als Deckung, zwei Truhen ----
  START.forEach((s, i) => {
    isle(b, s.x, s.z, 12.5, 12.5, s.y, 6.5, 90 + i, ASH); const m = MID[Math.floor(i / 3)], n = START[(i + 1) % 12], tm = toward(s, m), tn = toward(s, n), tc = toward(s, mid0);
    fly(b, s, tm.x * 3.7, tm.z * 3.7, { x: m.x - tm.x * 3.4 + tm.z * (i % 3 - 1) * 2, z: m.z - tm.z * 3.4 - tm.x * (i % 3 - 1) * 2, y: m.y }, 2.1, 0xffe08a); fly(b, s, tn.x * 3.9, tn.z * 3.9, { x: n.x - tn.x * 2.6, z: n.z - tn.z * 2.6, y: n.y }, 2.2, 0x9fefff);
    const ox = half(-tc.x * 4), oz = half(-tc.z * 4), flat = Math.abs(oz) > Math.abs(ox), sg = Math.sign(flat ? oz : ox);
    b.box(s.x + (flat ? ox * 0.5 : sg * 5.1), s.z + (flat ? sg * 5.1 : oz * 0.5), flat ? 4.4 : 1, flat ? 1 : 4.4, s.y, 2.6, 'fels', BLACK);
    b.deco({ kind: 'flag', x: s.x + (flat ? ox * 0.5 + 2.6 : sg * 5.1), y: s.y, z: s.z + (flat ? sg * 5.1 : oz * 0.5 + 2.6), h: 4.4, color: COLORS[i] });
    chests.push({ x: s.x + (flat ? ox * 0.5 : sg * 3.9), y: s.y, z: s.z + (flat ? sg * 3.9 : oz * 0.5), rot: inward(flat ? 0 : sg, flat ? sg : 0), tier: 0 });
    const px = half(-tn.x * 4.2), pz = half(-tn.z * 4.2); chests.push({ x: s.x + px, y: s.y, z: s.z + pz, rot: inward(px, pz), tier: 0 }); b.spawn(s.x, s.z, -Math.atan2(tc.x, -tc.z) * 180 / Math.PI, s.y);
  });
  const stone = (x: number, z: number, y: number, r: () => number) => { const w = 2 + r() * 0.6; b.box(x, z, w, w, y - 0.5, 0.5, 'fels', ASH.c); b.box(x, z, w * 0.7, w * 0.7, y - 1.4, 0.9, 'fels', BLACK); };
  START.forEach((s, i) => { steps(b, s, MID[Math.floor(i / 3)], 6.6, 7.4, 3, 200 + i, stone); if (i % 3 === 2) steps(b, s, START[(i + 1) % 12], 6.6, 6.6, 4, 240 + i, stone); });
  return {
    id: 'vulkaninseln', name: 'Vulkaninseln', blurb: 'Schwarze Felsen über einem Lavameer, in der Mitte ein Krater mit Loch', accent: '#ff8a4a', big: true,
    solids: b.solids, decor: b.decor, spawns: b.spawns, zones: b.zones, chests, area: [78, 78], killY: -16,
    look: {
      skyTop: 0x3a3a66, skyHorizon: 0xf2a27a, ground: 0x4a3434, sun: [-0.55, 0.42, 0.42], sunColor: 0xffb27a, sunPower: 3.1, ambient: 0xc4b4d4, ambientGround: 0xe0703a, ambientPower: 1.7,
      fog: 0xb87a72, fogNear: 90, fogFar: 340, horizon: 'fels', float: true, lava: -24, lamps: 4,
    },
  };
}
