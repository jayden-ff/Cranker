import { Builder, type MapDef } from './builder';
import type { Door, Spot, StoryMap } from '../story';

const ROCK = 0x8d6f5c, DARK = 0x6b5548, SAND = 0xa58562, WOOD = 0x8a6038, STEEL = 0x5f6a72, RUST = 0xa8502e, BRICK = 0x9c5740, YELLOW = 0xe0a52c, GREEN = 0x4f7a5e, NAVY = 0x33495c, BONE = 0xe6d9bd;
/** Wände sind so hoch, dahinter geht es unsichtbar weiter: niemand soll an einer Tür vorbeiklettern */
const H = 8, TOP = 40;

/**
 * Bergwerk am Abend, nur für die Zombie-Story. Unten liegt der Hof, links die Lagerhalle, rechts die Werkstatt, quer darüber der Stollen.
 * Dahinter Pumpenhaus, Grube (Endboss) und Schatzkammer. Türen stehen auf dem 1,5-Meter-Raster, damit das Wegenetz sie sauber sperren kann.
 */
export function bergwerk(): MapDef {
  const b = new Builder(), doors: Door[] = [], spots: Spot[] = [];
  const wall = (x: number, z: number, w: number, d: number, y = 0, mat: 'fels' | 'ziegel' = 'fels', color = ROCK) => { b.box(x, z, w, d, y, H - y, mat, color); };
  const seal = (x: number, z: number, w: number, d: number) => b.box(x, z, w, d, H, TOP - H, 'fels', 0, true);
  const door = (name: string, cost: number, x: number, z: number, along: 'x' | 'z', look: Door['look']) => { doors.push({ name, cost, look, x, z, w: along === 'x' ? 4.5 : 1, d: along === 'x' ? 1 : 4.5, h: 4.5 }); };
  const spot = (kind: Spot['kind'], x: number, y: number, z: number, rot = 0, n = 0) => { spots.push({ kind, x, y, z, rot, n }); };

  // Boden und Außenwände
  b.box(0, 0, 84, 66, -2, 2, 'sand', SAND);
  for (const s of [-1, 1]) { wall(s * 40.5, 0, 3, 66); seal(s * 40.5, 0, 3, 66); wall(0, s * 31.5, 84, 3); seal(0, s * 31.5, 84, 3); }

  /** Wand entlang x oder z mit Durchgängen: Lücken 4,5 m breit, darüber ein Sturz */
  const row = (along: 'x' | 'z', at: number, from: number, to: number, gaps: number[], mat: 'fels' | 'ziegel', color: number) => {
    const put = (a: number, c: number, y: number) => (along === 'x' ? wall((a + c) / 2, at, c - a, 1.5, y, mat, color) : wall(at, (a + c) / 2, 1.5, c - a, y, mat, color));
    let a = from; for (const g of gaps) { put(a, g - 2.25, 0); put(g - 2.25, g + 2.25, 4.5); a = g + 2.25; } put(a, to, 0);
    if (along === 'x') seal((from + to) / 2, at, to - from, 1.5); else seal(at, (from + to) / 2, 1.5, to - from);
  };
  row('z', -13.5, 3.75, 30, [18], 'ziegel', BRICK); row('z', 13.5, 3.75, 30, [18], 'ziegel', BRICK);
  row('x', 3, -39, 39, [-27, 0, 27], 'fels', ROCK); row('x', -7.5, -39, 39, [-31.5, 0, 31.5], 'fels', ROCK);
  row('z', -22.5, -30, -8.25, [], 'fels', DARK); row('z', 22.5, -30, -8.25, [], 'fels', DARK);

  door('Lagerhalle', 400, -13.5, 18, 'z', 'tor'); door('Werkstatt', 400, 13.5, 18, 'z', 'tor');
  door('Stollen', 700, -27, 3, 'x', 'tor'); door('Stollen', 700, 27, 3, 'x', 'tor'); door('Abkürzung zum Stollen', 1000, 0, 3, 'x', 'tor');
  door('Pumpenhaus', 0, -31.5, -7.5, 'x', 'stahl'); door('Grube', 0, 0, -7.5, 'x', 'geroell'); door('Geheime Kammer', 0, 31.5, -7.5, 'x', 'fels');

  // ---- Hof: Förderturm in der Mitte, Büro mit begehbarem Dach ----
  b.box(0, 13.5, 6, 6, 0, 1.05, 'beton', 0x8a8580); b.ramp(0, 17.7, 3, 2.4, 0, 1.05, 3, 'beton', 0x8a8580);
  for (const x of [-2.5, 2.5]) for (const z of [11, 16]) b.box(x, z, 0.5, 0.5, 1.05, 12, 'stahl', RUST);
  for (const y of [5, 9, 12.6]) { for (const z of [11, 16]) b.box(0, z, 5.5, 0.35, y, 0.35, 'stahl', RUST); for (const x of [-2.5, 2.5]) b.box(x, 13.5, 0.35, 5.5, y, 0.35, 'stahl', RUST); }
  b.box(-9, 27, 7, 4.5, 0, 3, 'ziegel', BRICK); b.ramp(-3.5, 28.2, 4, 2, 0, 3, 1, 'holz', WOOD); b.box(-10.8, 25.2, 3, 0.3, 3, 1, 'holz', WOOD);
  b.box(9, 25.5, 3, 3, 0, 1.5, 'holz', WOOD); b.box(10.5, 23, 1.6, 1.6, 0, 1.2, 'holz', WOOD); b.box(-7.5, 7.5, 4.5, 2, 0, 1.4, 'blech', RUST); b.box(8, 8.5, 2, 4.5, 0, 1.4, 'blech', NAVY); b.box(6.5, 20.5, 3, 1, 0, 1.1, 'holz', WOOD); b.box(-7, 20.5, 1, 3, 0, 1.1, 'beton', 0x8a8580);
  b.deco({ kind: 'sign', x: 0, y: 6.3, z: 3.85, s: 0.95, rot: 0, text: 'BERGWERK', color: DARK }); b.deco({ kind: 'sign', x: -12.65, y: 5.4, z: 18, s: 0.62, rot: 1, text: 'LAGER', color: NAVY }); b.deco({ kind: 'sign', x: 12.65, y: 5.4, z: 18, s: 0.62, rot: 3, text: 'WERKSTATT', color: GREEN });
  for (const [x, z] of [[-11.6, 10], [11.6, 14], [4, 28.6], [-4.8, 5.4]]) b.deco({ kind: 'lamp', x, y: 0, z, h: 3.6 });
  b.deco({ kind: 'window', x: -7, y: 1.7, z: 24.72, s: 0.6, rot: 2 }); b.deco({ kind: 'tank', x: -36, y: 0, z: 39, s: 4, h: 9, color: RUST }); b.deco({ kind: 'chimney', x: 27, y: 6, z: 38, s: 1.8, h: 15, color: BRICK });
  for (const x of [-6, -3, 0, 3, 6]) b.spawn(x, 24, 0);

  // ---- Lagerhalle: Regalgassen, Empore an der Wand ----
  for (const [x, z] of [[-19.5, 9], [-19.5, 25.5], [-25.5, 13.5], [-25.5, 24]] as const) { b.box(x, z, 1.8, 6, 0, 0.9, 'holz', WOOD); b.box(x, z, 1.8, 6, 1.5, 0.15, 'stahl', STEEL); b.box(x, z, 1.5, 5.6, 1.65, 1, 'blech', [YELLOW, GREEN, NAVY, RUST][Math.round(z) % 4]); }
  b.box(-36, 18, 6, 15, 2.7, 0.3, 'stahl', STEEL); b.ramp(-36, 7.4, 3, 6.2, 0, 3, 2, 'stahl', STEEL); for (const z of [11.5, 18, 24.5]) b.box(-33.4, z, 0.4, 0.4, 0, 2.7, 'stahl', RUST); b.box(-33.1, 18.6, 0.15, 13.6, 3, 0.9, 'stahl', YELLOW);
  b.box(-37, 24, 2, 2, 3, 1.2, 'holz', WOOD); b.box(-30, 27.6, 3, 3, 0, 2.2, 'holz', WOOD); b.box(-32, 9, 2.2, 2.2, 0, 1.2, 'holz', WOOD); b.box(-16.5, 28.5, 3, 2, 0, 1.4, 'holz', WOOD);
  for (const [x, z] of [[-22.5, 18], [-31.5, 15], [-16, 6]]) b.deco({ kind: 'lamp', x, y: 0, z, h: 3.4 });
  b.deco({ kind: 'sign', x: -27, y: 5.6, z: 3.85, s: 0.62, rot: 0, text: 'STOLLEN', color: DARK });

  // ---- Werkstatt: Maschinen, Kessel, Laufsteg ----
  b.box(21, 25.5, 6, 3, 0, 1.1, 'stahl', STEEL); b.box(21, 26.3, 5, 1, 1.1, 1.2, 'blech', GREEN); b.box(20, 10.5, 3, 5, 0, 2.4, 'blech', YELLOW); b.box(20, 9.3, 1.6, 1.6, 2.4, 1.2, 'stahl', STEEL); b.box(27, 18, 3, 3, 0, 1.6, 'blech', RUST); b.box(27, 12, 5, 1.2, 0, 1.1, 'holz', WOOD);
  b.box(36, 18, 6, 15, 2.7, 0.3, 'stahl', STEEL); b.ramp(36, 7.4, 3, 6.2, 0, 3, 2, 'stahl', STEEL); for (const z of [11.5, 18, 24.5]) b.box(33.4, z, 0.4, 0.4, 0, 2.7, 'stahl', RUST); b.box(33.1, 18.6, 0.15, 13.6, 3, 0.9, 'stahl', YELLOW);
  for (const x of [30, 33.4]) { b.deco({ kind: 'tank', x, y: 0, z: 28, s: 1.35, h: 4, color: RUST }); b.clip(x, 28, 2.3, 0, 4.4); } b.box(16.5, 28.5, 3, 2, 0, 2.2, 'blech', NAVY);
  for (const [x, z] of [[24, 20], [30.6, 8], [16, 6]]) b.deco({ kind: 'lamp', x, y: 0, z, h: 3.4 });
  b.deco({ kind: 'sign', x: 27, y: 5.6, z: 3.85, s: 0.62, rot: 0, text: 'STOLLEN', color: DARK }); b.deco({ kind: 'pipe', x: 31.7, y: 4.2, z: 29.7, s: 0.22, h: 14, rot: 0, color: RUST });

  // ---- Stollen: niedrige Decke mit Balken, Gleise, Loren ----
  for (const s of [-1, 1]) {
    b.box(s * 24, -2.25, 30, 9, 5, 3, 'fels', DARK);
    for (const x of [12, 18, 24, 30, 36]) { for (const z of [1.9, -6.4]) b.box(s * x, z, 0.5, 0.5, 0, 5, 'holz', WOOD); b.box(s * x, -2.25, 0.5, 8.8, 4.55, 0.45, 'holz', WOOD); }
    b.deco({ kind: 'gleis', x: s * 21, y: 0.02, z: -2.25, h: 34, color: 0x6a4a30 });
    for (const x of [15, 27, 37.5]) b.deco({ kind: 'lamp', x: s * x, y: 0, z: s > 0 ? -6.3 : 1.7, h: 3 });
  }
  b.box(-19.5, -2.25, 3.2, 1.8, 0, 1.5, 'blech', RUST); b.box(16.5, -2.25, 3.2, 1.8, 0, 1.5, 'blech', NAVY); b.box(37, -2.25, 2, 3, 0, 1.4, 'holz', WOOD); b.box(-37.2, 0.6, 2, 2, 0, 1.4, 'holz', WOOD);
  b.deco({ kind: 'lamp', x: 4, y: 0, z: 1.6, h: 3.4 }); b.deco({ kind: 'lamp', x: -4, y: 0, z: 1.6, h: 3.4 });

  // ---- Pumpenhaus ----
  for (const x of [-36.5, -26]) { b.deco({ kind: 'tank', x, y: 0, z: -25.5, s: 2, h: 4.5, color: GREEN }); b.clip(x, -25.5, 3.4, 0, 5); }
  b.box(-31.5, -27.6, 4.5, 2, 0, 1.1, 'stahl', STEEL); b.box(-37.4, -16, 2, 6, 0, 2, 'blech', NAVY); b.box(-25, -15, 2, 4, 0, 1.3, 'holz', WOOD);
  b.deco({ kind: 'pipe', x: -31.3, y: 5.4, z: -29.6, s: 0.3, h: 14, rot: 0, color: GREEN }); for (const [x, z] of [[-29, -10], [-34, -20]]) b.deco({ kind: 'lamp', x, y: 0, z, h: 3.6, color: 0x9fe0ff });

  // ---- Grube: hier wartet der Boss. Vier Felsen als Deckung, Stufen am Rand ----
  for (const [x, z] of [[-10.5, -15], [10.5, -15], [-10.5, -24], [10.5, -24]]) { b.box(x, z, 2.6, 2.6, 0, 5.5, 'fels', DARK); b.box(x + 1.6, z + 1.4, 1.6, 1.6, 0, 1.3, 'fels', ROCK); }
  for (const s of [-1, 1]) { b.box(s * 19.9, -19.5, 3.6, 9, 0, 1.5, 'fels', ROCK); b.ramp(s * 19.9, -13.4, 3, 3.2, 0, 1.5, 3, 'holz', WOOD); }
  for (const [x, z] of [[-6, -29], [6, -29], [-17, -9.2], [17, -9.2]]) b.deco({ kind: 'lamp', x, y: 0, z, h: 4.2, color: 0xff5a2a });
  b.deco({ kind: 'crane', x: 0, y: 6.7, z: -44, s: 1, h: 15, color: RUST });

  // ---- Geheime Kammer ----
  for (const [x, z] of [[36.4, -27], [27, -27], [37, -14]]) b.deco({ kind: 'truhe', x, y: 0, z, s: 1.3, color: YELLOW, rot: 0 });
  b.box(31.5, -27.4, 5, 2.4, 0, 1, 'beton', BONE); for (const [x, z] of [[25, -12], [38, -20], [25, -22]]) b.deco({ kind: 'lamp', x, y: 0, z, h: 3, color: 0x5ab8ff });

  // ---- Aufgaben. n = Gegend (Sicherungen, Lampen) oder Farbe (Hebel) ----
  for (const [x, y, z] of [[-36, 3, 23], [-22.5, 0, 28.5], [-30, 0, 6]]) spot('sicherung', x, y, z, 0, 0);
  for (const [x, y, z] of [[36, 3, 23], [24, 0, 28.5], [22.5, 0, 6]]) spot('sicherung', x, y, z, 0, 1);
  for (const [x, y, z] of [[-37.5, 0, -4.5], [37.5, 0, 0], [21, 0, -5]]) spot('sicherung', x, y, z, 0, 2);
  spot('kasten', 5.5, 0, 4, 0);
  spot('hebel', -12.55, 0, 22.2, 1, 0); spot('hebel', -38.7, 0, 13, 1, 1); spot('hebel', 38.7, 0, 13, 3, 2); spot('hebel', 11, 0, 2, 2, 3);
  spot('tafel', -9, 0, -6.6, 0);
  spot('dynamit', -31.5, 1.1, -27.6, 0);
  spot('geroell', 0, 0, -6.4, 0);
  spot('sirene', 0, 0, -11, 0);
  spot('strom', -20.5, 1.5, -20, 1, 0); spot('strom', 20.5, 1.5, -20, 3, 1); spot('strom', 0, 0, -29.5, 0, 2);
  spot('upgrade', -5, 0, 4.1, 0); spot('waffen', 9.5, 0, 29.4, 2); spot('upgrade', -24, 0, -5.9, 0); spot('waffen', 24, 0, -5.9, 0);
  spot('lampe', 0, 1.05, 12, 0, 0); spot('lampe', -37.5, 0, 28.8, 0, 1); spot('lampe', 38.2, 3, 11.6, 0, 2); spot('lampe', -38.2, 0, -6, 0, 3);
  spot('schatz', 31.5, 1, -27.4, 0);

  const story: StoryMap = { doors, spots, boss: { x: 0, z: -21 }, arena: { x0: -21.7, x1: 21.7, z0: -30, z1: -8.3 } };
  return {
    id: 'bergwerk', name: 'Bergwerk', blurb: 'Am Abend, alle Tore zu, und unten wartet etwas', accent: '#ff9a4a', story,
    solids: b.solids, decor: b.decor, spawns: b.spawns.map((s) => ({ ...s, team: 1 as const })), zones: b.zones, area: [39, 30], killY: -10,
    loot: [{ kind: 10, x: -36, y: 3, z: 15 }, { kind: 10, x: 36, y: 3, z: 15 }, { kind: 11, x: 9, y: 1.5, z: 25.5 }, { kind: 10, x: 7.5, y: 0, z: -27 }, { kind: 12, x: -7.5, y: 0, z: -27 }, { kind: 11, x: 0, y: 0, z: -18 }],
    look: {
      skyTop: 0x2b2a4c, skyHorizon: 0xe08a55, ground: 0x4a3a34, sun: [-0.62, 0.55, 0.5], sunColor: 0xffb478, sunPower: 2.6,
      ambient: 0xc9b4c8, ambientGround: 0x6d5648, ambientPower: 1.9, fog: 0xa8705a, fogNear: 55, fogFar: 210, horizon: 'berge', lamps: 12,
    },
  };
}
