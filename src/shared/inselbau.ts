import type { Mat } from './collision';
import type { Builder } from './maps/builder';
import { rng } from './math';
import type { Chest } from './truhen';

/** Bausteine für Skyblock-Maps: Inseln, Trittsteine, Brücken, Sprungfelder. Alles steht schief zueinander, aber jeder Körper bleibt am Raster ausgerichtet */
export interface Spot { x: number; z: number; y: number }
/** Woraus eine Insel besteht: Oberfläche, Schicht darunter, Gestein oben und unten */
export interface Ground { top: Mat; c: number; mid: Mat; m: number; rock: number; deep: number }
export const half = (n: number) => Math.round(n * 2) / 2;
/** Punkt auf einem Kreis, 0 Grad ist -z */
export const polar = (r: number, deg: number): [number, number] => { const a = deg * Math.PI / 180; return [half(Math.sin(a) * r), half(-Math.cos(a) * r)]; };
/** Richtung von a nach b mit Länge 1, dazu der Abstand */
export const toward = (a: Spot, b: { x: number; z: number }) => { const l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { x: (b.x - a.x) / l, z: (b.z - a.z) / l, l }; };
/** Die Vorderseite einer Truhe, die an der Stelle (x, z) neben der Mitte steht, zeigt zur Mitte */
export const inward = (x: number, z: number): Chest['rot'] => (Math.abs(x) > Math.abs(z) ? (x > 0 ? 3 : 1) : z > 0 ? 2 : 0);

/** Schwebende Insel mit abgestuftem Rand, nach unten wird sie schmaler. y = Oberkante */
export function isle(b: Builder, x: number, z: number, w: number, d: number, y: number, deep: number, seed: number, g: Ground) {
  const r = rng(seed), e = Math.min(w, d) * 0.16, top = (q: number, p: number, a: number, c: number) => { b.box(x + q, z + p, a, c, y - 0.45, 0.45, g.top, g.c); b.box(x + q, z + p, a - 0.3, c - 0.3, y - 1.5, 1.05, g.mid, g.m); };
  top(0, 0, w - e * 2, d - e * 2); for (const s of [-1, 1]) { top(s * (w / 2 - e / 2), (r() - 0.5) * e, e, d - e * (2.6 + r())); top((r() - 0.5) * e, s * (d / 2 - e / 2), w - e * (2.6 + r()), e); }
  let a = w * 0.84, c = d * 0.84, at = y - 1.5; const n = Math.max(3, Math.round(deep / 1.7));
  for (let i = 0; i < n; i++) { const h = deep / n * (0.8 + r() * 0.4); b.box(x + (r() - 0.5) * e, z + (r() - 0.5) * e, a, c, at - h, h, 'fels', i < n / 2 ? g.rock : g.deep); at -= h; a *= 0.62 + r() * 0.16; c *= 0.62 + r() * 0.16; }
}
/** Sprungfeld bei a + (ax, az), man landet genau auf to, nach t Sekunden */
export function fly(b: Builder, a: Spot, ax: number, az: number, to: Spot, t: number, color: number, size = 2) {
  const x = half(a.x + ax), z = half(a.z + az); b.pad(x, z, size, a.y, [(to.x - x) / t, (to.y - a.y - 0.12 + 11.5 * t * t) / t, (to.z - z) / t], color);
}
/** Trittsteine zwischen zwei Inseln, ra und rc = Abstand vom Mittelpunkt bis zum Rand. Man muss springen */
export function steps(b: Builder, a: Spot, c: Spot, ra: number, rc: number, n: number, seed: number, stone: (x: number, z: number, y: number, r: () => number) => void) {
  const r = rng(seed), l = Math.hypot(c.x - a.x, c.z - a.z);
  for (let k = 1; k <= n; k++) { const t = (ra + (l - ra - rc) * k / (n + 1)) / l; stone(a.x + (c.x - a.x) * t + (r() - 0.5) * 0.8, a.z + (c.z - a.z) * t + (r() - 0.5) * 0.8, a.y + (c.y - a.y) * t + (r() - 0.5) * 0.5, r); }
}
/** Durchgehende Brücke aus Platten, auch schräg. Die Enden schieben sich unter den Rand der Inseln */
export function bridge(b: Builder, a: Spot, c: Spot, ra: number, rc: number, w: number, mat: Mat, color: number, thick = 0.35) {
  const l = Math.hypot(c.x - a.x, c.z - a.z), len = l - ra - rc, n = Math.ceil(len / (w * 0.62));
  for (let k = 0; k <= n; k++) { const q = k / n, t = (ra + len * q) / l, y = a.y + (c.y - a.y) * q - (k % 2 ? 0.09 : 0.03); b.box(a.x + (c.x - a.x) * t, a.z + (c.z - a.z) * t, w, w, y - thick, thick, mat, color); }
}
