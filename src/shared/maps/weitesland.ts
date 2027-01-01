import type { Mat } from '../collision';
import { rng } from '../math';
import { Builder, type MapDef } from './builder';

const GRASS = 0x84ad4c, WOODS = 0x66934a, FIELD = 0xc9a75c, SAND = 0xe3cf9c, BED = 0xa08f68, ROAD = 0xa9a294, TAR = 0x6f747c, CONCRETE = 0xa9adb0, ROCK = 0x918a82, CLIFF = 0xa59a8a;
const WOOD = 0x8a5f3a, PLANK = 0xb08455, CREAM = 0xeadfc6, STEEL = 0x6f7986, RED = 0xc4513f, BLUE = 0x3f7ca8, TEAL = 0x2f9a92, YELLOW = 0xe0ab3a, STRAW = 0xdcbb5e, LEAF = 0x5d9b3e, WHITE = 0xe4e6e6, ROOF = 0xa5503c;
const T = 5, N = 40, HALF = 100;
type Gap = [at: number, w: number, sill: number, top: number];
const DOOR = (at = 0): Gap => [at, 2, 0, 2.4], WIN = (at: number): Gap => [at, 1.5, 1, 2.2];

/** Wand mit Türen und Fenstern. along: 0 entlang x, 1 entlang z */
function wall(b: Builder, x: number, z: number, len: number, along: 0 | 1, y: number, h: number, mat: Mat, color: number, gaps: Gap[] = []) {
  const put = (a: number, c: number, lo: number, hi: number) => { if (c - a < 0.02 || hi - lo < 0.02) return; const m = (a + c) / 2; b.box(along ? x : x + m, along ? z + m : z, along ? 0.3 : c - a, along ? c - a : 0.3, y + lo, hi - lo, mat, color); };
  let at = -len / 2; for (const [g, w, sill, top] of [...gaps].sort((p, q) => p[0] - q[0])) { put(at, g - w / 2, 0, h); put(g - w / 2, g + w / 2, 0, sill); put(g - w / 2, g + w / 2, top, h); at = g + w / 2; } put(at, len / 2, 0, h);
}

/**
 * Eine richtige Insel zum Durchstreifen: 200 mal 200 Meter mit Dorf, Fabrik, Bauernhof, Steinbruch, Zeltplatz, Flugplatz, See und Funkhügel.
 * Der Boden ist ein Raster aus 5-m-Kacheln, gleiche Nachbarn werden zu großen Platten zusammengelegt.
 */
export function weitesland(): MapDef {
  const b = new Builder(), r = rng(20270101), chests: NonNullable<MapDef['chests']> = [];
  const chest = (x: number, y: number, z: number, rot: number, tier: 0 | 1 | 2) => chests.push({ x, y, z, rot, tier });

  // ---- Boden ----
  const KIND: Record<string, [Mat, number, number]> = { '.': ['gras', GRASS, 0], ',': ['gras', WOODS, 0], f: ['sand', FIELD, 0], s: ['sand', SAND, -0.25], p: ['pflaster', ROAD, 0], t: ['beton', TAR, 0], c: ['beton', CONCRETE, 0], r: ['fels', CLIFF, 0], w: ['sand', BED, -1.3] };
  const grid = Array.from({ length: N }, () => Array<string>(N).fill('.'));
  const paint = (k: string, x0: number, z0: number, x1: number, z1: number) => { for (let j = (z0 + HALF) / T; j < (z1 + HALF) / T; j++) for (let i = (x0 + HALF) / T; i < (x1 + HALF) / T; i++) if (grid[j]?.[i]) grid[j][i] = k; };
  paint(',', -95, 40, -35, 95); paint(',', 20, -35, 50, -5); paint(',', -25, -95, 5, -50); paint('f', -95, -10, -60, 5); paint('f', -95, 20, -65, 35); paint('r', 50, -10, 95, 40);
  // Straßen: Dorf, Tankstelle, Fabrik, und einmal quer nach Süden
  paint('t', -40, -60, 95, -50); paint('t', 25, -50, 35, 95); paint('t', -65, 5, 25, 15); paint('t', -65, -40, -55, 5); paint('p', -80, -80, -40, -40); paint('c', 35, -95, 95, -40); paint('t', 35, 60, 95, 75); paint('c', 45, 75, 95, 95);
  // Strand, Fluss und See
  paint('s', -100, -100, 100, -95); paint('s', -100, 95, 100, 100); paint('s', -100, -95, -95, 95); paint('s', 95, -95, 100, 95);
  paint('s', -30, 35, 25, 85); paint('w', -25, 40, 20, 80); paint('s', -5, 55, 5, 65); paint('w', -100, -30, -30, -20); paint('w', -40, -30, -30, 50); paint('w', -40, 40, -20, 50);
  const seen = grid.map((l) => l.map(() => false));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (seen[j][i]) continue; const k = grid[j][i]; let w = 1, d = 1; while (w < 10 && i + w < N && grid[j][i + w] === k && !seen[j][i + w]) w++;
    while (d < 10 && j + d < N && Array.from({ length: w }, (_, q) => grid[j + d][i + q] === k && !seen[j + d][i + q]).every(Boolean)) d++;
    for (let q = 0; q < d; q++) for (let p = 0; p < w; p++) seen[j + q][i + p] = true; const [mat, color, y] = KIND[k]; b.box(-HALF + (i + w / 2) * T, -HALF + (j + d / 2) * T, w * T, d * T, -4, 4 + y, mat, color);
  }
  const ground = b.solids.length;
  // Untiefe vor dem Strand, dahinter nur noch Meer
  for (const s of [-1, 1]) { b.box(s * 104, 0, 8, 216, -4, 3.3, 'sand', SAND); b.box(0, s * 104, 200, 8, -4, 3.3, 'sand', SAND); }
  // Brücken und Furten über den Fluss
  b.box(-60, -25, 10, 11.4, -0.35, 0.42, 'holz', PLANK); for (const x of [-65, -55]) b.box(x, -25, 0.3, 11.4, 0.07, 0.9, 'holz', WOOD); b.box(-35, 10, 11.4, 9, -0.35, 0.42, 'holz', PLANK); for (const z of [5.6, 14.4]) b.box(-35, z, 11.4, 0.3, 0.07, 0.9, 'holz', WOOD);
  for (const [x, z] of [[-82, -25], [-35, -8], [-35, 30]] as const) for (const k of [-3.6, 0, 3.6]) x === -35 ? b.box(x + k, z, 2, 2.6, -1.3, 1, 'fels', ROCK) : b.box(x, z + k, 2.6, 2, -1.3, 1, 'fels', ROCK);

  /** Haus mit Tür vorn und hinten, drinnen eine Treppe nach oben. 9,6 m breit und tief */
  const haus = (x: number, z: number, color: number, tier: 0 | 1 | 2, two = true, roof = ROOF, mat: Mat = 'putz') => {
    const S = 9.6, e = S / 2 - 0.15, g: Gap[] = [WIN(-3), DOOR(), WIN(3)], side: Gap[] = [WIN(-2.5), WIN(1.5)];
    wall(b, x, z + e, S, 0, 0, 3, mat, color, g); wall(b, x, z - e, S, 0, 0, 3, mat, color, g); wall(b, x - e, z, S - 0.6, 1, 0, 3, mat, color, side); wall(b, x + e, z, S - 0.6, 1, 0, 3, mat, color, two ? [] : side); b.box(x, z, S - 0.6, S - 0.6, 0, 0.03, 'holz', PLANK);
    chest(x - 3.4, 0.03, z - 3, 1, tier); b.box(x - 3.3, z + 2.4, 1.6, 1.8, 0.03, 0.95, 'holz', WOOD);
    if (two) {
      b.ramp(x + 3.3, z - 0.4, 2.3, 5.2, 0.03, 3.17, 3, 'holz', PLANK);
      b.box(x - 1.3, z, S - 2.6, S, 3, 0.2, 'holz', PLANK); b.box(x + 3.5, z - 3.9, 2.6, 1.8, 3, 0.2, 'holz', PLANK); b.box(x + 3.5, z + 3.6, 2.6, 2.4, 3, 0.2, 'holz', PLANK); b.box(x + 4.65, z - 0.3, 0.3, 5.4, 3, 0.2, 'holz', PLANK);
      wall(b, x, z + e, S, 0, 3.2, 2.7, mat, color, [WIN(-2.5), WIN(2.5)]); wall(b, x, z - e, S, 0, 3.2, 2.7, mat, color, [WIN(-2.5), WIN(2.5)]); wall(b, x - e, z, S - 0.6, 1, 3.2, 2.7, mat, color, [[0, 2, 0, 2.3]]); wall(b, x + e, z, S - 0.6, 1, 3.2, 2.7, mat, color, [WIN(0)]);
      // Balkon auf der linken Seite: ein Ausgang für alle, die oben überrascht werden
      b.box(x - e - 1.15, z, 2, 4, 3, 0.2, 'holz', PLANK); b.box(x - e - 2.05, z, 0.2, 4, 3.2, 0.8, 'holz', WOOD); chest(x - 3.2, 3.2, z + 3.4, 1, tier ? 1 : 0);
    }
    const top = two ? 5.9 : 3; b.box(x, z, S + 0.6, S + 0.6, top, 0.25, 'holz', WOOD); b.deco({ kind: 'dach', x, y: top + 0.25, z, s: 5.3, h: 3, color: roof });
  };
  const crate = (x: number, z: number, w = 1.6, h = 1.3, c = PLANK, y = 0) => b.box(x, z, w, w, y, h, 'holz', c);
  const container = (x: number, z: number, along: 0 | 1, c: number, y = 0) => b.box(x, z, along ? 2.5 : 6.2, along ? 6.2 : 2.5, y, 2.6, 'blech', c);

  // ---- Dorf ----
  haus(-75, -78, CREAM, 0); haus(-60, -81, 0xd8a25e, 1); haus(-45, -78, 0xb8c8b0, 0); haus(-81, -60, 0xc98f7a, 0); haus(-39, -63, 0xa9bccb, 1); haus(-75, -43.5, 0xe0c27a, 0, false); haus(-43.5, -45, CREAM, 0, false);
  b.box(-60, -60, 4.4, 4.4, 0, 0.3, 'platte', CREAM); b.clip(-60, -60, 2.6, 0.3, 2); b.deco({ kind: 'brunnen', x: -60, y: 0.3, z: -60, s: 1 }); chest(-63.6, 0, -60, 3, 1);
  for (const [x, z, c] of [[-67.5, -66, RED], [-52.5, -66, TEAL], [-67.5, -53, BLUE], [-52, -54, YELLOW]] as const) { b.box(x, z, 3.4, 1.2, 0, 1, 'holz', PLANK); for (const k of [-1.6, 1.6]) b.box(x + k, z, 0.15, 0.15, 1, 1.5, 'holz', WOOD); b.box(x, z, 3.8, 2.2, 2.5, 0.12, 'holz', c); }

  // ---- Tankstelle ----
  b.box(0, -43.5, 15, 10.5, 0, 0.03, 'beton', CONCRETE); b.box(0, -43.5, 13.5, 8, 4, 0.5, 'blech', RED); for (const x of [-5, 5]) { b.box(x, -43.5, 0.5, 0.5, 0, 4, 'stahl', WHITE); b.box(x, -41.5, 1, 1.7, 0.03, 1.6, 'blech', YELLOW); } haus(0, -30, WHITE, 1, false, 0x5b6a78); container(12, -40, 1, TEAL); chest(5, 0.03, -45.6, 0, 0);

  // ---- Fabrik: Halle mit Galerie, Nebenhalle, Container ----
  {
    const x = 57, z = -69, W = 36, D = 21, brick = 0xa65f4b, gate = (at: number): Gap => [at, 4, 0, 3.4], win = (at: number): Gap => [at, 2.4, 3.9, 5.2];
    wall(b, x, z + D / 2, W, 0, 0, 6.4, 'ziegel', brick, [gate(-9), DOOR(7.5), win(-1.5), win(13)]); wall(b, x, z - D / 2, W, 0, 0, 6.4, 'ziegel', brick, [gate(9), DOOR(-9), win(0)]); wall(b, x - W / 2, z, D - 0.3, 1, 0, 6.4, 'ziegel', brick, [gate(0)]); wall(b, x + W / 2, z, D - 0.3, 1, 0, 6.4, 'ziegel', brick, [DOOR(4.5), win(-4)]);
    b.box(x, z, W + 0.6, D + 0.6, 6.4, 0.4, 'blech', STEEL); for (const k of [-9, 9]) b.box(x + k, z, 0.7, 0.7, 0, 6.4, 'stahl', STEEL);
    // Galerie an der Nordwand
    b.box(x - 2, z - 8.6, 28, 3.4, 3.1, 0.2, 'stahl', STEEL); b.box(x - 2, z - 6.95, 28, 0.1, 4.1, 0.1, 'stahl', YELLOW); b.ramp(x + 14.9, z - 5.3, 2.6, 6, 0, 3.3, 3, 'stahl', STEEL); b.box(x + 14.6, z - 9.3, 5.2, 2, 3.1, 0.2, 'stahl', STEEL); b.ramp(x - 14.5, z - 3.9, 2.6, 6, 0, 3.3, 3, 'stahl', STEEL);
    for (const [q, p, h, c] of [[-5, 1, 1.4, TEAL], [-4, 4, 2.4, BLUE], [4, -1, 1.4, YELLOW], [4.5, 5, 2.2, TEAL], [12, 2, 1.4, RED], [-12, 6, 1.4, PLANK]] as const) b.box(x + q, z + p, 3, 2, 0, h, 'blech', c);
    chest(x - 9, 3.3, z - 9.3, 0, 2); chest(x + 6, 3.3, z - 9.3, 0, 2); chest(x + 1, 0, z + 8.6, 2, 1); chest(x - 16, 0, z + 8, 1, 1); chest(x + 15.8, 0, z + 8, 3, 0);
    b.deco({ kind: 'chimney', x: x + 21.5, y: 0, z: z - 6, s: 1.6, h: 17 }); b.clip(x + 21.5, z - 6, 2.4, 0, 9); b.deco({ kind: 'tank', x: x - 23, y: 0, z: z + 2, s: 1.6, h: 5 }); b.clip(x - 23, z + 2, 3.2, 0, 5);
    container(45, -47, 0, RED); container(53, -45.6, 0, BLUE); container(45, -47, 0, YELLOW, 2.6); container(64, -48, 1, TEAL); container(72, -47, 0, RED); container(84, -54, 1, BLUE); container(84, -66, 1, YELLOW); container(40, -86, 0, TEAL); container(58, -88, 0, RED); chest(68.2, 0, -47, 3, 0); chest(84, 0, -60, 1, 0); chest(50, 0, -87, 0, 0);
  }

  // ---- Bauernhof ----
  {
    const x = -78, z = 12; haus(-51, -4.5, 0xe6d2a0, 1); wall(b, x, z + 6, 18, 0, 0, 5.4, 'holz', RED, [[0, 4, 0, 3.2], [6, 1.5, 1, 2.2]]); wall(b, x, z - 6, 18, 0, 0, 5.4, 'holz', RED, [[0, 4, 0, 3.2]]); wall(b, x - 9, z, 11.7, 1, 0, 5.4, 'holz', RED); wall(b, x + 9, z, 11.7, 1, 0, 5.4, 'holz', RED, [DOOR()]);
    b.box(x, z, 18.8, 13, 5.4, 0.3, 'holz', WOOD); for (const k of [-3.2, 3.2]) b.box(x, z + k, 19, 6.2, 5.7, 1, 'holz', ROOF);
    b.box(x - 6.3, z, 5.2, 11.6, 2.7, 0.2, 'holz', PLANK); b.ramp(x - 1.2, z - 4.4, 5, 2.4, 0, 2.9, 1, 'holz', PLANK); for (const [q, p, y] of [[-7.6, 3, 2.9], [5, 3.6, 0], [6.6, 3.6, 0], [5.8, -4, 0]] as const) crate(x + q, z + p, 1.5, 1.2, STRAW, y);
    chest(x - 7.8, 2.9, z - 1, 1, 2); chest(x + 7.6, 0, z - 3, 3, 1); chest(x - 7.6, 0, z + 4, 1, 0);
    b.deco({ kind: 'tank', x: -64, y: 0, z: 22, s: 1.5, h: 7 }); b.clip(-64, 22, 3, 0, 7); b.deco({ kind: 'windrad', x: -90, y: 0, z: -14, s: 1, h: 9 }); b.clip(-90, -14, 1, 0, 9);
    for (const [q, p] of [[-88, -4], [-80, -1], [-72, -6], [-66, 0], [-84, 27], [-74, 24], [-70, 31], [-90, 31]] as const) crate(q, p, 1.8, 1.5, STRAW); chest(-80, 0, -4, 0, 0); chest(-78, 0, 28, 2, 0);
    for (let k = -94; k < -62; k += 4) { b.box(k + 1.6, -11, 3.2, 0.15, 0.7, 0.15, 'holz', WOOD); b.box(k, -11, 0.2, 0.2, 0, 1.1, 'holz', WOOD); }
  }

  // ---- Funkhügel: drei Stufen mit Rampen, oben Mast und gute Truhen ----
  for (const [w, y, h] of [[36, 0, 1.5], [25, 1.5, 1.5], [14, 3, 1.8]] as const) { b.box(0, -6, w, w - 4, y, h - 0.4, 'fels', ROCK); b.box(0, -6, w, w - 4, y + h - 0.4, 0.4, 'gras', WOODS); }
  for (const s of [-1, 1]) { b.ramp(s * -20.5, -6, 5, 5, 0, 1.5, s > 0 ? 0 : 1, 'fels', CLIFF); b.ramp(s * -14.5, -1.5 * s - 6, 4, 4, 1.5, 1.5, s > 0 ? 0 : 1, 'fels', CLIFF); b.ramp(s * 4.5, -6 + s * 18.5, 4, 5, 0, 1.5, s > 0 ? 3 : 2, 'fels', CLIFF); b.ramp(s * 1.5, -6 + s * 7.5, 4, 5, 3, 1.8, s > 0 ? 3 : 2, 'fels', CLIFF); b.ramp(s * -7.5, -6 + s * 12.5, 4, 4, 1.5, 1.5, s > 0 ? 3 : 2, 'fels', CLIFF); b.box(s * 9.6, -6 - s * 6, 2, 2, 3, 1.4, 'fels', CLIFF); b.box(s * 15, -6 + s * 9, 2.4, 2, 1.5, 1.5, 'fels', CLIFF); b.box(s * 5, -6 - s * 2.8, 1.8, 1.2, 4.8, 1.2, 'beton', CONCRETE); }
  b.box(0, -6, 3, 3, 4.8, 0.5, 'beton', CONCRETE); b.deco({ kind: 'antenne', x: 0, y: 5.3, z: -6, s: 2, h: 14 }); b.clip(0, -6, 0.6, 5.3, 12); chest(-3.4, 4.8, -8, 3, 2); chest(3.4, 4.8, -4, 1, 2); chest(10.6, 3, -2, 1, 1); chest(-15.6, 1.5, -12, 3, 1);

  // ---- Steinbruch: Felsstufen im Halbkreis, Kran, Loren ----
  for (const [x, z, w, d, h] of [[90, 15, 10, 50, 5.6], [82.5, 24, 5, 26, 3], [72.5, 35, 25, 10, 5.6], [70, 27.5, 20, 5, 3], [88, -7, 14, 6, 4], [62, -5, 5, 5, 2.4], [56, 22, 4, 6, 3], [72, 8, 4, 3, 2.2], [66, 14, 3, 3, 1.3], [78, -2, 3, 2.4, 1.4]] as const) b.box(x, z, w, d, 0, h, 'fels', r() < 0.5 ? CLIFF : ROCK);
  b.ramp(57.5, 27.5, 5, 4, 0, 3, 0, 'fels', CLIFF); b.ramp(82.5, 7.5, 4, 7, 0, 3, 2, 'fels', CLIFF); b.ramp(66, 31.25, 4, 2.5, 3, 1.3, 2, 'fels', ROCK);
  chest(82.5, 3, 28.2, 2, 2); chest(76, 3, 28, 2, 1); chest(68, 0, 23.6, 2, 0); chest(83.6, 0, -2.9, 0, 1); chest(56, 0, 17.6, 2, 0); for (const [x, z, c] of [[74, 18, YELLOW], [60, 10, RED], [77, 13, TEAL]] as const) b.box(x, z, 2.2, 3.4, 0.2, 1.3, 'stahl', c);
  b.deco({ kind: 'crane', x: 93, y: 5.6, z: 0, s: 0.8, h: 12, color: YELLOW });

  // ---- See mit Insel, Steg und Bootshaus ----
  b.box(0, 47.5, 2.6, 15.6, -0.35, 0.3, 'holz', PLANK); for (const z of [42, 49, 54]) for (const x of [-1.2, 1.2]) b.box(x, z, 0.25, 0.25, -1.3, 2.1, 'holz', WOOD); b.box(0, 72.5, 2.6, 15.6, -0.35, 0.3, 'holz', PLANK);
  b.box(0, 60, 7, 7, -0.25, 0.25, 'gras', GRASS); b.box(0, 61, 4.4, 3.4, 0, 2.4, 'platte', CREAM); b.box(0, 61, 5, 4, 2.4, 0.3, 'platte', WHITE); chest(0, 0, 58.4, 2, 2); chest(0, -0.25, 64.2, 0, 1); haus(-9, 27, TEAL, 1, false, WOOD, 'holz');
  for (const [x, z, along, c] of [[6, 44.6, 0, RED], [-7, 46, 1, TEAL], [12, 66, 1, YELLOW]] as const) { b.box(x, z, along ? 1.8 : 4.6, along ? 4.6 : 1.8, -0.9, 1, 'holz', c); b.box(x, z, along ? 1.2 : 4, along ? 4 : 1.2, 0.1, 0.02, 'holz', PLANK); }

  // ---- Zeltplatz im Wald ----
  for (const [x, z, c] of [[-72, 60, RED], [-63, 54, YELLOW], [-54, 61, TEAL], [-72, 75, BLUE], [-56, 76, RED], [-84, 68, YELLOW]] as const) b.zelt(x, z, 0, 2.6, 2.8, c);
  b.box(-64, 67, 1.6, 1.6, 0, 0.25, 'fels', ROCK); b.deco({ kind: 'fackel', x: -64, y: 0.2, z: 67, h: 0.8 }); for (const [x, z, w, d] of [[-64, 70, 3, 0.7], [-60.6, 67, 0.7, 3], [-67.4, 67, 0.7, 3]] as const) b.box(x, z, w, d, 0, 0.5, 'holz', WOOD); haus(-81, 84, 0xa0784e, 1, true, 0x56623f, 'holz');
  chest(-64, 0, 63.6, 2, 0); chest(-75.6, 0, 75, 3, 0); chest(-52, 0, 78.6, 1, 1); chest(-50, 0, 60, 1, 0); chest(-84, 0, 64.4, 2, 0);

  // ---- Flugplatz: Landebahn, zwei Hangars, Tower, ein altes Flugzeug ----
  for (let x = 40; x < 94; x += 9) b.box(x, 67.5, 4.5, 0.5, 0, 0.02, 'putz', WHITE);
  for (const [x, c] of [[57, 0x9fb0b8], [78, 0x8a9a7c]] as const) { wall(b, x, 93, 15, 0, 0, 5.4, 'blech', c, [DOOR(4.5)]); wall(b, x - 7.5, 86.5, 13, 1, 0, 5.4, 'blech', c, [DOOR(-1)]); wall(b, x + 7.5, 86.5, 13, 1, 0, 5.4, 'blech', c); b.box(x, 86.5, 15.6, 13.6, 5.4, 0.3, 'blech', c); crate(x - 5, 89, 2, 1.5); crate(x + 4, 84, 1.6, 1.3); chest(x - 1, 0, 91.6, 2, x < 60 ? 2 : 1); chest(x + 6, 0, 88, 3, 0); }
  b.box(43, 55, 5, 5, 0, 4.4, 'beton', WHITE); b.box(43, 55, 6.6, 6.6, 4.4, 0.3, 'beton', CONCRETE); for (const [q, p, w, d] of [[0, -3.1, 6.6, 0.3], [3.15, 0, 0.3, 6], [-3.15, 1.6, 0.3, 2.6]] as const) b.box(43 + q, 55 + p, w, d, 4.7, 0.9, 'beton', TEAL); b.ramp(36.2, 53.8, 7, 2, 0, 4.7, 0, 'stahl', STEEL); chest(44.6, 4.7, 56.6, 2, 2); b.deco({ kind: 'antenne', x: 45, y: 5.6, z: 53, s: 0.8, h: 4 });
  b.box(70, 56, 12, 2, 0.9, 1.9, 'blech', WHITE); b.box(68.5, 56, 2.6, 14, 1.3, 0.3, 'blech', WHITE); b.box(75, 56, 1.4, 5, 2.4, 0.25, 'blech', WHITE); b.box(75.2, 56, 1.8, 0.3, 2.8, 2, 'blech', RED); for (const k of [-3, 3]) b.box(68.5, 56 + k, 0.5, 0.5, 0, 1.3, 'stahl', STEEL); chest(72, 0, 53.6, 2, 1); container(88, 56, 1, TEAL); container(90, 82, 1, RED); chest(86.6, 0, 82, 3, 0);

  // ---- Ruine im Westen der Straße, kleine Mauern am Weg ----
  wall(b, -12, -76, 12, 0, 0, 3, 'platte', CREAM, [DOOR(0), WIN(4)]); wall(b, -18, -70, 11.7, 1, 0, 2.2, 'platte', CREAM, [DOOR(0)]); wall(b, -6, -72, 7.7, 1, 0, 3.4, 'platte', CREAM, [WIN(0)]); b.box(-12, -69, 3, 0.8, 0, 1.3, 'platte', CREAM); chest(-14, 0, -74.4, 0, 1); chest(-8, 0, -73, 3, 0);
  haus(12, -81, 0xb9a58a, 0); haus(45, 42, 0xd6c7a4, 0, false, 0x6d7f5a); haus(-18, 88.5, 0xc7d0c0, 0, false); chest(38, 0, 22, 1, 0); chest(-48, 0, 30, 3, 0); chest(-88, 0, -88, 1, 0); chest(88, 0, -88, 3, 0); chest(-20, 0, -22, 3, 0); chest(20, 0, 26, 1, 0);

  // ---- Bäume, Felsen und Deckung, wo noch Platz ist ----
  const taken = (x: number, z: number, m: number) => b.solids.some((s, i) => i >= ground && x > s.x0 - m && x < s.x1 + m && z > s.z0 - m && z < s.z1 + m) || chests.some((c) => Math.hypot(c.x - x, c.z - z) < m + 1.4), at = (x: number, z: number) => grid[Math.floor((z + HALF) / T)]?.[Math.floor((x + HALF) / T)];
  for (let i = 0, n = 0; i < 4000 && n < 210; i++) { const x = (r() - 0.5) * 190, z = (r() - 0.5) * 190, k = at(x, z); if (k !== ',' && (k !== '.' || r() > 0.16) || taken(x, z, 1.9)) continue; n++; const s = 1.5 + r() * 1.1; b.clip(x, z, 0.5, 0, 2.2 * s); if (k === ',' && r() < 0.5) b.deco({ kind: 'tanne', x, y: 0, z, s: s * 0.95, color: 0x3f7a46 }); else b.deco({ kind: 'tree', x, y: 0, z, s, color: r() < 0.2 ? 0x8fae3c : LEAF }); }
  for (let i = 0, n = 0; i < 2000 && n < 85; i++) { const x = (r() - 0.5) * 188, z = (r() - 0.5) * 188, k = at(x, z); if (k === 'w' || k === 'p' || k === 's' || taken(x, z, 2.2)) continue; n++; const q = r(); if (q < 0.5 || k === 'r') b.box(x, z, 1.6 + r() * 1.8, 1.4 + r() * 1.6, 0, 1.1 + r() * 1.1, 'fels', r() < 0.5 ? ROCK : CLIFF); else if (q < 0.75) r() < 0.5 ? b.box(x, z, 4.4, 0.6, 0, 1.25, 'platte', CREAM) : b.box(x, z, 0.6, 4.4, 0, 1.25, 'platte', CREAM); else crate(x, z, 1.7, 1.35, r() < 0.5 ? STRAW : PLANK); }

  // Startpunkte hoch in der Luft, gleichmäßig verteilt. Wohin man gleitet, entscheidet man selbst
  for (let i = 0; i < 24; i++) { const a = i * 2.39996, q = 82 * Math.sqrt((i + 0.5) / 24), x = Math.cos(a) * q, z = Math.sin(a) * q; b.spawn(Math.round(x), Math.round(z), Math.atan2(x, z) * 180 / Math.PI, 68); }
  b.zone(0, -6, 6, 4.8); b.zone(-60, -60, 8); b.zone(57, -62, 8); b.zone(-78, 12, 6); b.zone(65, 15, 8); b.zone(-64, 66, 8); b.zone(65, 68, 8);
  return {
    id: 'weitesland', name: 'Weites Land', blurb: 'Riesige Insel mit Dorf, Fabrik, Bauernhof, Steinbruch, See und Flugplatz', accent: '#9fd35a', big: true,
    solids: b.solids, decor: b.decor, spawns: b.spawns, zones: b.zones, chests, area: [100, 100], killY: -5,
    labels: [{ name: 'Dorf', x: -60, z: -60 }, { name: 'Fabrik', x: 57, z: -66 }, { name: 'Bauernhof', x: -74, z: 10 }, { name: 'Funkhügel', x: 0, z: -6 }, { name: 'Steinbruch', x: 74, z: 14 }, { name: 'See', x: 0, z: 60 }, { name: 'Zeltplatz', x: -66, z: 68 }, { name: 'Flugplatz', x: 66, z: 72 }],
    look: {
      skyTop: 0x3a86cc, skyHorizon: 0xdcebf0, ground: 0x7fa070,
      sun: [0.46, 0.66, -0.42], sunColor: 0xfff0d2, sunPower: 3.3,
      ambient: 0xcfe2f2, ambientGround: 0xa9ab86, ambientPower: 1.5,
      fog: 0xd3e4ea, fogNear: 110, fogFar: 380, horizon: 'berge', water: { y: -0.5, color: 0x1f8a98 }, grass: { on: 'gras', open: true, dry: false, n: 6000 },
    },
  };
}
