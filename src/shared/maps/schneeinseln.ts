import { bridge, fly, half, inward, isle, polar, steps, toward, type Ground } from '../inselbau';
import { Builder, type MapDef } from './builder';

const SNOW: Ground = { top: 'schnee', c: 0xf2f6fa, mid: 'sand', m: 0x8b7a6a, rock: 0x8f9aa8, deep: 0x6d7888 }, ICE = 0xa9dcf2, STONE = 0xa9b2bd, DARK = 0x7d8794, WOOD = 0x8a5c3a, PLANK = 0xa9794c;
const COLORS = [0xd8574a, 0x3f8fd0, 0xe0a63a, 0x58b06a, 0xa070c8, 0xe2884a, 0x3fb0ae, 0xd06a9a, 0x8fae3c, 0xd9cfae, 0x6a7cc0, 0xb0683f];

/** Skyblock im Schnee: außen hoch, nach innen immer tiefer. Die sechs mittleren Inseln verbindet ein Ring aus Eis, in der Mitte steht eine Burg */
export function schneeinseln(): MapDef {
  const b = new Builder(), chests: NonNullable<MapDef['chests']> = [], C = 0, mid0 = { x: 0, z: 0, y: C };
  const START = Array.from({ length: 12 }, (_, i) => { const [x, z] = polar(61, i * 30); return { x, z, y: [4, 5, 4.5, 5.5][i % 4] }; });
  const MID = Array.from({ length: 6 }, (_, i) => { const [x, z] = polar(36, i * 60 + 15); return { x, z, y: 2 }; });

  // ---- Burg: Mauer mit vier Toren, zwei hohe Türme, im Hof ein gefrorener Teich ----
  isle(b, 0, 0, 35, 35, C, 13, 7, SNOW); b.zone(0, 0, 5, C);
  b.both((m) => {
    for (const s of [-1, 1]) { m.box(s * 7.5, -12.5, 9, 1.2, C, 2.8, 'platte', STONE); m.box(-12.5, s * 7.5, 1.2, 9, C, 2.8, 'platte', STONE); }
    for (const x of [-11, -7.5, -4, 4, 7.5]) m.box(x, -12.5, 1, 1.3, C + 2.8, 0.7, 'platte', DARK);
    for (const z of [-11, -7.5, -4, 4, 7.5]) m.box(-12.5, z, 1.3, 1, C + 2.8, 0.7, 'platte', DARK);
    // Turm mit Rampe im Hof, auf ihm eine Truhe
    m.box(-9.6, -9.6, 4.6, 4.6, C, 3.2, 'platte', DARK); m.ramp(-3.8, -10.4, 7, 2.6, C, 3.2, 1, 'platte', STONE); m.box(-11.6, -8, 0.6, 1.4, C + 3.2, 1, 'platte', STONE);
    // Turm auf der anderen Seite, nur mit einem Dach
    for (const [x, z] of [[8, -11.4], [11.4, -11.4], [8, -8], [11.4, -8]] as const) m.box(x, z, 0.5, 0.5, C, 3.4, 'holz', WOOD);
    m.box(9.7, -9.7, 4.6, 4.6, C + 3.4, 0.25, 'holz', PLANK); m.deco({ kind: 'dach', x: 9.7, y: C + 3.65, z: -9.7, s: 2.5, h: 2, color: 0x4a6a92 });
    // Eisblöcke im Hof
    m.box(-6.2, 3.4, 2.4, 1.2, C, 1.5, 'eis', ICE); m.box(5.4, -4.4, 1.2, 2.6, C, 1.3, 'eis', ICE); m.box(-1, -6.4, 2.6, 0.9, C, 1.2, 'eis', ICE);
    m.deco({ kind: 'tanne', x: -15, y: C, z: 4.4, s: 1.1, h: 0.7 }); m.clip(-15, 4.4, 0.5, C, 2); m.deco({ kind: 'tanne', x: 15, y: C, z: 6.2, s: 0.9, h: 0.6 }); m.clip(15, 6.2, 0.5, C, 2);
    m.deco({ kind: 'banner', x: -5.4, y: C + 2.6, z: -13.15, rot: 2, h: 2, w: 1.1, color: 0x3a6aa8 }); m.deco({ kind: 'fackel', x: -2.6, y: C + 1.9, z: -13.15, rot: 2 }); m.deco({ kind: 'fackel', x: 2.6, y: C + 1.9, z: -13.15, rot: 2 });
  });
  for (const s of [-1, 1]) chests.push({ x: s * 9.7, y: C + 3.2, z: s * 10.6, rot: s > 0 ? 2 : 0, tier: 2 }, { x: s * 10.4, y: C, z: -s * 10.3, rot: s > 0 ? 0 : 2, tier: 2 }, { x: s * 1.3, y: C, z: 0, rot: s > 0 ? 1 : 3, tier: 2 });
  b.box(0, 0, 0.8, 3, C, 1.6, 'eis', ICE); b.box(0, 0, 0.7, 1.4, C + 1.6, 1.7, 'eis', ICE);
  for (const i of [0, 3, 6, 9]) { const s = START[i], t = toward(mid0, s); fly(b, mid0, Math.round(t.x * 15.4 - t.z * 5), Math.round(t.z * 15.4 + t.x * 5), { x: s.x - t.x - t.z * 3, z: s.z - t.z + t.x * 3, y: s.y }, 2.9, 0x9fefff); }

  // ---- Sechs Inseln, der Eisring dazwischen und Brücken zu den Toren ----
  const GATE = [[0, -17], [17, 0], [17, 0], [0, 17], [-17, 0], [-17, 0]] as const;
  MID.forEach((m, i) => {
    isle(b, m.x, m.z, 11.5, 11.5, m.y, 7, 40 + i, SNOW); const n = MID[(i + 1) % 6], t = toward(m, mid0), sx = half(-t.z * 3.8), sz = half(t.x * 3.8);
    bridge(b, m, n, 5.6, 5.6, 2.3, 'eis', ICE, 0.45); if (i % 3 !== 2) bridge(b, m, { x: GATE[i][0], z: GATE[i][1], y: C }, 5.6, 0, 2.3, 'holz', PLANK);
    fly(b, m, t.x * 3.4 + t.z * 1.4, t.z * 3.4 - t.x * 1.4, { x: -t.x * 15.3 - t.z * 1.5, z: -t.z * 15.3 + t.x * 1.5, y: C }, 1.9, 0xffe08a);
    chests.push({ x: m.x - t.x * 3.4, y: m.y, z: m.z - t.z * 3.4, rot: inward(-t.x, -t.z), tier: 1 }); b.box(m.x + sx * 0.3, m.z + sz * 0.3, 1.5, 1.5, m.y, 1.5, 'eis', ICE);
    b.deco({ kind: 'tanne', x: m.x - t.x * 4 + t.z * 2.6, y: m.y, z: m.z - t.z * 4 - t.x * 2.6, s: 1, h: 0.6 }); b.clip(m.x - t.x * 4 + t.z * 2.6, m.z - t.z * 4 - t.x * 2.6, 0.5, m.y, 2);
  });

  // ---- Startinseln: eine Holzhütte und Tannen ----
  START.forEach((s, i) => {
    isle(b, s.x, s.z, 13, 13, s.y, 7, 90 + i, SNOW); const m = MID[i >> 1], n = START[(i + 1) % 12], tm = toward(s, m), tn = toward(s, n), tc = toward(s, mid0);
    fly(b, s, tm.x * 3.9, tm.z * 3.9, { x: m.x - tm.x * 2.9, z: m.z - tm.z * 2.9, y: m.y }, 2, 0xffe08a); fly(b, s, tn.x * 3.9, tn.z * 3.9, { x: n.x - tn.x * 2.6, z: n.z - tn.z * 2.6, y: n.y }, 2.2, 0x9fefff);
    const ox = half(-tc.x * 3.4), oz = half(-tc.z * 3.4), flat = Math.abs(oz) > Math.abs(ox), sg = Math.sign(flat ? oz : ox), hx = s.x + ox, hz = s.z + oz;
    // Hütte: Rückwand und zwei halbe Seiten, vorn offen
    b.box(hx + (flat ? 0 : sg * 1.8), hz + (flat ? sg * 1.8 : 0), flat ? 4 : 0.3, flat ? 0.3 : 4, s.y, 2.6, 'holz', WOOD); for (const k of [-1, 1]) b.box(hx + (flat ? k * 1.85 : sg * 0.7), hz + (flat ? sg * 0.7 : k * 1.85), flat ? 0.3 : 1.9, flat ? 1.9 : 0.3, s.y, 2.6, 'holz', WOOD);
    for (const k of [-1, 1]) b.box(hx + (flat ? k * 1.85 : -sg * 1.7), hz + (flat ? -sg * 1.7 : k * 1.85), 0.28, 0.28, s.y, 2.6, 'holz', WOOD); b.box(hx, hz, 4.3, 4.3, s.y + 2.6, 0.22, 'holz', PLANK); b.deco({ kind: 'dach', x: hx, y: s.y + 2.82, z: hz, s: 2.35, h: 1.8, color: COLORS[i] });
    chests.push({ x: hx + (flat ? 0 : sg * 0.9), y: s.y, z: hz + (flat ? sg * 0.9 : 0), rot: inward(flat ? 0 : sg, flat ? sg : 0), tier: 0 });
    const px = half(-tn.x * 4.4 + tc.x), pz = half(-tn.z * 4.4 + tc.z); chests.push({ x: s.x + px, y: s.y, z: s.z + pz, rot: inward(px, pz), tier: 0 }); b.spawn(s.x + tc.x * 0.6, s.z + tc.z * 0.6, -Math.atan2(tc.x, -tc.z) * 180 / Math.PI, s.y);
  });
  const stone = (x: number, z: number, y: number, r: () => number) => { const w = 2 + r() * 0.6; b.box(x, z, w, w, y - 0.5, 0.5, 'eis', ICE); b.box(x, z, w * 0.7, w * 0.7, y - 1.5, 1, 'eis', 0x86c4e2); };
  START.forEach((s, i) => steps(b, s, MID[i >> 1], 7, 6.2, 3, 200 + i, stone)); START.forEach((s, i) => { if (i % 2) steps(b, s, START[(i + 1) % 12], 7, 7, 4, 240 + i, stone); });
  return {
    id: 'schneeinseln', name: 'Schneeinseln', blurb: 'Brücken aus Eis, und mitten im Schnee eine Burg mit vier Toren', accent: '#a8dcf5', big: true,
    solids: b.solids, decor: b.decor, spawns: b.spawns, zones: b.zones, chests, area: [78, 78], killY: -16,
    look: {
      skyTop: 0x4f86c0, skyHorizon: 0xe9e6f4, ground: 0xb9c8d6, sun: [0.6, 0.5, -0.45], sunColor: 0xffe2c4, sunPower: 2.5, ambient: 0xc9def2, ambientGround: 0xa9b6c8, ambientPower: 1.15,
      fog: 0xdfe4ef, fogNear: 80, fogFar: 300, horizon: 'berge', mist: 0xe6ecf5, float: true, snow: true, lamps: 3,
    },
  };
}
