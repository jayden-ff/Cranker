import * as THREE from 'three';
import { MeshoptEncoder } from 'meshoptimizer/encoder';

const tmp = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();

/** Metall und Rauheit zu festen Farben: Messing, Stahl, Kupfer, Gummi, Holz, Glas. Alles andere ist lackiert. */
const PBR: Record<number, [number, number]> = {
  0xc9962f: [1, 0.3], 0xc98f2e: [1, 0.36], 0x7b868c: [1, 0.34], 0xc06a35: [1, 0.3], 0x1d2b30: [0, 0.62], 0x26343a: [0.6, 0.55], 0x9a6638: [0, 0.7], 0x23272b: [0.45, 0.48], 0x5a636a: [0.9, 0.38], 0xa48c66: [0, 0.75], 0x57623f: [0, 0.72], 0x6a4a30: [0, 0.95],
  0x2a4b54: [0.35, 0.06], 0xbfe6ea: [0, 0.05], 0xe9dcc0: [0, 0.6],
};
/** Marke für Laubkronen: der Shader macht daraus Blätter statt glatter Kugeln */
export const LEAF = 0.92;
let fine = false;
/** Feinere Formen mit gerundeten Kanten für die höheren Grafikstufen */
export function setFine(on: boolean) { const c = fine !== on; fine = on; return c; }

export const isFine = () => fine;

/** Liste von Zahlen, die mitwächst. Viel schneller als ein normales Array, wenn Zehntausende dazukommen */
class Grow { a = new Float32Array(1536); n = 0;
  room(k: number) { if (this.n + k > this.a.length) { const b = new Float32Array(Math.max(this.a.length * 2, this.n + k)); b.set(this.a.subarray(0, this.n)); this.a = b; } return this.a; }
  put(l: ArrayLike<number>) { this.room(l.length).set(l, this.n); this.n += l.length; }
  get out() { return this.a.slice(0, this.n); }
}
const nm = new THREE.Matrix3(), at = new THREE.Vector3(), by = new THREE.Vector3(), col = new THREE.Color();

/** Quader mit gerundeten Kanten wie `RoundedBoxGeometry` mit einer Stufe, aber jede Ecke nur einmal (56 statt 324) */
export function roundBox(w: number, h: number, d: number, r: number) {
  r = Math.min(w / 2, h / 2, d / 2, r); const g = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3), p = g.attributes.position.array as Float32Array, n = g.attributes.normal.array as Float32Array, half = [w / 2 - r, h / 2 - r, d / 2 - r];
  for (let i = 0; i < p.length; i += 3) { let l = 0; for (let k = 0; k < 3; k++) { const v = p[i + k] - Math.sign(p[i + k]) / 6; n[i + k] = Math.abs(v) < 1e-6 ? 0 : v; l += n[i + k] ** 2; } l = 1 / Math.sqrt(l); for (let k = 0; k < 3; k++) { n[i + k] *= l; p[i + k] = half[k] * Math.sign(p[i + k]) + n[i + k] * r; } }
  return g;
}

/**
 * Letzter Schliff für fertige Netze: gleiche Ecken zusammenlegen, leere Dreiecke weglassen und dann mit meshoptimizer
 * so sortieren, dass die Grafikkarte möglichst wenige Ecken doppelt rechnet. Das Bild bleibt genau gleich.
 */
export function tight(g: THREE.BufferGeometry) {
  const names = Object.keys(g.attributes), list = names.map((k) => g.attributes[k] as THREE.BufferAttribute), n = list[0].count; if (!n) return g;
  const w = list.reduce((s, a) => s + a.itemSize, 0), key = new Int32Array(n * w); let o = 0;
  for (const a of list) { const k = a.itemSize, v = a.array, f = v instanceof Float32Array ? 1 << 20 : 1; for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) key[i * w + o + j] = Math.round(v[i * k + j] * f); o += k; }
  const mask = 2 ** Math.ceil(Math.log2(n * 2)) - 1, slot = new Int32Array(mask + 1).fill(-1), to = new Uint32Array(n); let m = 0; const from = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    let h = 0; for (let j = i * w, e = j + w; j < e; j++) { h = Math.imul(h ^ key[j], 0x5bd1e995); h ^= h >>> 15; }
    for (h &= mask; ; h = (h + 1) & mask) { const s = slot[h]; if (s < 0) { slot[h] = i; from[m] = i; to[i] = m++; break; } let j = 0; while (j < w && key[s * w + j] === key[i * w + j]) j++; if (j === w) { to[i] = to[s]; break; } }
  }
  const src = g.index?.array, c = src?.length ?? n; let ix = new Uint32Array(c), t = 0;
  for (let i = 0; i + 2 < c; i += 3) { const a = to[src ? src[i] : i], b = to[src ? src[i + 1] : i + 1], d = to[src ? src[i + 2] : i + 2]; if (a !== b && b !== d && a !== d) { ix[t++] = a; ix[t++] = b; ix[t++] = d; } }
  ix = ix.slice(0, t); let pick = from.subarray(0, m);
  if (meshopt && t) { const [map, left] = MeshoptEncoder.reorderMesh(ix, true, false), next = new Uint32Array(left); for (let i = 0; i < m; i++) if (map[i] < left) next[map[i]] = pick[i]; pick = next; m = left; }
  list.forEach((a, q) => { const k = a.itemSize, v = a.array, r = new (v.constructor as Float32ArrayConstructor)(m * k); for (let i = 0; i < m; i++) for (let j = 0; j < k; j++) r[i * k + j] = v[pick[i] * k + j]; g.setAttribute(names[q], new THREE.BufferAttribute(r, k, a.normalized)); });
  g.setIndex(new THREE.BufferAttribute(m < 65536 ? new Uint16Array(ix) : ix, 1)); return g;
}
/** Großes Netz in Felder zerlegen, damit nur gerechnet wird, was im Bild ist. Jedes Dreieck gehört zu dem Feld, in dem seine Mitte liegt */
export function cells(g: THREE.BufferGeometry, size: number): THREE.BufferGeometry[] {
  const p = g.attributes.position.array, ix = g.index!.array, by = new Map<number, number[]>();
  for (let i = 0; i < ix.length; i += 3) { const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3, k = Math.floor((p[a] + p[b] + p[c]) / 3 / size) * 4096 + Math.floor((p[a + 2] + p[b + 2] + p[c + 2]) / 3 / size); let l = by.get(k); if (!l) by.set(k, (l = [])); l.push(ix[i], ix[i + 1], ix[i + 2]); }
  // Winzige Felder lohnen keinen eigenen Aufruf und kommen zum größten Nachbarn
  const list = [...by.values()].sort((a, b) => b.length - a.length); while (list.length > 1 && list[list.length - 1].length < 600) { const l = list.pop()!; for (const v of l) list[0].push(v); }
  return list.map((l) => {
    const to = new Map<number, number>(), from: number[] = [], idx = l.map((v) => { let n = to.get(v); if (n === undefined) { to.set(v, (n = from.length)); from.push(v); } return n; }), o = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(g.attributes) as [string, THREE.BufferAttribute][]) { const k = a.itemSize, r = new (a.array.constructor as Float32ArrayConstructor)(from.length * k); from.forEach((v, i) => { for (let j = 0; j < k; j++) r[i * k + j] = a.array[v * k + j]; }); o.setAttribute(name, new THREE.BufferAttribute(r, k, a.normalized)); }
    o.setIndex(idx); return tight(o);
  });
}
let meshopt = false;
/** Bis das fertig ist, bleiben Netze unsortiert. Auch das sieht gleich aus, nur kostet es etwas mehr */
export const sorter = MeshoptEncoder.supported ? MeshoptEncoder.ready.then(() => { meshopt = true; }, () => {}) : Promise.resolve();

/** Zweites Netz mit denselben Ecken, für Merkmale, die sich unterscheiden (Farben, Skins) */
export function twin(b: THREE.BufferGeometry) { const g = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(b.attributes)) g.setAttribute(n, a); g.setIndex(b.index); return g; }

/** Sammelt viele kleine Formen in einer Geometrie mit Farbe pro Ecke. So bleibt alles bei wenigen Draw-Calls. */
export class Parts {
  private pos = new Grow(); private nor = new Grow(); private col = new Grow(); private uv = new Grow(); private pbr = new Grow(); private ix: number[] = [];
  /** Metall und Rauheit für alles Folgende, statt sie an der Farbe abzulesen */
  stuff: [number, number] | null = null;
  /** Skin-Fläche für alles Folgende: 0 bleibt, 1 Hauptfläche, 2 Akzent. Ohne Angabe gibt es das Attribut nicht. */
  zone = -1; private zn = new Grow();
  get count() { return this.pos.n / 3; }
  y(i: number) { return this.pos.a[i * 3 + 1]; }

  /** Blätter und Gras bleiben matt statt lackiert */
  constructor(private leaf = false) {}

  add(g: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    tmp.compose(at.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), by.set(sx, sy, sz)); const M = tmp.elements, N = nm.getNormalMatrix(tmp).elements;
    const p = g.getAttribute('position').array, n = g.getAttribute('normal').array, k = p.length / 3, c = col.set(color), green = this.leaf && c.g > c.r * 1.1 && c.g > c.b * 1.3, [metal, rough] = this.stuff ?? PBR[color] ?? [0, !green ? 0.4 : g.type === 'IcosahedronGeometry' ? LEAF : 0.88];
    const P = this.pos.room(k * 3), R = this.nor.room(k * 3), C = this.col.room(k * 3), U = this.uv.room(k * 2), B = this.pbr.room(k * 2), base = this.count; let i3 = this.pos.n, i2 = this.uv.n;
    for (let i = 0; i < p.length; i += 3, i3 += 3, i2 += 2) {
      const a = p[i], b = p[i + 1], d = p[i + 2], X = (P[i3] = M[0] * a + M[4] * b + M[8] * d + M[12]), Y = (P[i3 + 1] = M[1] * a + M[5] * b + M[9] * d + M[13]), Z = (P[i3 + 2] = M[2] * a + M[6] * b + M[10] * d + M[14]);
      const u = n[i], v = n[i + 1], w = n[i + 2]; let nx = N[0] * u + N[3] * v + N[6] * w, ny = N[1] * u + N[4] * v + N[7] * w, nz = N[2] * u + N[5] * v + N[8] * w; const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= l; ny /= l; nz /= l;
      R[i3] = nx; R[i3 + 1] = ny; R[i3 + 2] = nz; C[i3] = c.r; C[i3 + 1] = c.g; C[i3 + 2] = c.b; B[i2] = metal; B[i2 + 1] = rough;
      // einfache Weltprojektion für Texturen
      const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
      if (ay > ax && ay > az) { U[i2] = X / 4; U[i2 + 1] = Z / 4; } else if (ax > az) { U[i2] = Z / 4; U[i2 + 1] = Y / 4; } else { U[i2] = X / 4; U[i2 + 1] = Y / 4; }
    }
    this.pos.n = this.nor.n = this.col.n = i3; this.uv.n = this.pbr.n = i2; if (this.zone >= 0) { this.zn.room(k).fill(this.zone, this.zn.n, this.zn.n + k); this.zn.n += k; }
    this.link(g, base, k); g.dispose(); return this;
  }
  private link(g: THREE.BufferGeometry, base: number, k: number) { if (g.index) { const s = g.index.array; for (let i = 0; i < s.length; i++) this.ix.push(base + s[i]); } else for (let i = 0; i < k; i++) this.ix.push(base + i); }
  box(color: number, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) { const e = Math.min(w, h, d); return this.add(fine && e > 0.012 && e < 0.3 ? roundBox(w, h, d, Math.min(0.012, e * 0.22)) : new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz); }
  cyl(color: number, r0: number, r1: number, h: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, seg = 12) { return this.add(new THREE.CylinderGeometry(r0, r1, h, fine && seg > 8 ? Math.round(seg * 1.7) : seg), color, x, y, z, rx, ry, rz); }
  /** Fertige Geometrie aus einem anderen `Parts` übernehmen */
  merge(g: THREE.BufferGeometry) {
    const base = this.count, z = g.getAttribute('zone'), k = g.getAttribute('position').count; if (z) this.zn.put(z.array);
    for (const [n, to] of [['position', this.pos], ['normal', this.nor], ['color', this.col], ['uv', this.uv], ['pbr', this.pbr]] as const) to.put(g.getAttribute(n).array); this.link(g, base, k); g.dispose(); return this;
  }
  get empty() { return this.pos.n === 0; }

  build() {
    const g = new THREE.BufferGeometry(), set = (n: string, l: Grow, k: number) => g.setAttribute(n, new THREE.BufferAttribute(l.out, k));
    set('position', this.pos, 3); set('normal', this.nor, 3); set('color', this.col, 3); set('uv', this.uv, 2); set('pbr', this.pbr, 2); if (this.zn.n) set('zone', this.zn, 1);
    g.setIndex(this.ix); return g;
  }
}
