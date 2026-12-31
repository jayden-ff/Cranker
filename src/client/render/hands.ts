import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { isFine, Parts } from './geo';

/**
 * Hände für die Ich-Ansicht: zwei Handschuhe mit fünf einzeln beweglichen Fingern, Handgelenk und Unterarm.
 * Beide zusammen sind ein Netz mit 34 Gelenken, also ein Zeichenaufruf.
 * Lage einer Hand: Handgelenk im Ursprung, Finger zeigen nach -z, Handfläche nach unten. Rechte Hand, Daumen bei -x; die linke ist gespiegelt.
 */

type Stuff = [number, number];
const LEATHER: Stuff = [0, 0.6], KNIT: Stuff = [0, 0.9], CLOTH: Stuff = [0, 0.86], RUB: Stuff = [0, 0.52], SHELL: Stuff = [0.2, 0.34], STEEL: Stuff = [1, 0.32], GLOW: Stuff = [-1, 0.5];
const GLOVE = 0x474e57, PALM = 0x6b5c4b, PAD = 0x22262b, HARD = 0x1b1f24, SEAM = 0x99a1a8, DARK = 0x23272d, LIGHT = 0xd7dce0;

/** Finger: Ansatz x, y, z, Längen der drei Glieder, Dicke */
const FINGERS: [number, number, number, number, number, number, number][] = [
  [-0.0285, 0.002, -0.094, 0.044, 0.027, 0.022, 0.0098], [-0.0092, 0.0042, -0.098, 0.048, 0.031, 0.0235, 0.0102], [0.0098, 0.0032, -0.0945, 0.0445, 0.029, 0.023, 0.0097], [0.0272, -0.0005, -0.087, 0.035, 0.022, 0.02, 0.0087],
  // Daumen: Mittelhand, Grundglied, Endglied
  [-0.024, -0.006, -0.022, 0.043, 0.034, 0.028, 0.0112],
];
/** Gelenke je Hand: 0 Hand, 1 Unterarm, dann je drei pro Finger */
const PER = 17, bone = (f: number, j: number) => 2 + f * 3 + j;
const at = (f: number, j: number): [number, number, number] => { const q = FINGERS[f]; return [q[0], q[1], q[2] - (j > 0 ? q[3] : 0) - (j > 1 ? q[4] : 0)]; };

/** Welche zwei Gelenke eine Ecke bewegen und wie viel davon das zweite */
type Weigh = (x: number, y: number, z: number) => [number, number, number];
const soft = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

class Builder {
  p = new Parts(); idx: number[] = []; wgt: number[] = [];
  constructor(private side: number, private from: number) {}
  add(g: THREE.BufferGeometry, c: number, s: Stuff, w: Weigh, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    this.p.stuff = s; const n = this.p.count, t = new Parts(); t.stuff = s; t.add(g, c, x, y, z, rx, ry, rz); const b = t.build(), q = b.getAttribute('position'), m = b.getAttribute('normal');
    for (let i = 0; i < q.count; i++) { const [a, d, k] = w(q.getX(i), q.getY(i), q.getZ(i)); this.idx.push(this.from + a, this.from + d, 0, 0); this.wgt.push(1 - k, k, 0, 0); }
    if (this.side < 0) for (let i = 0; i < q.count; i += 3) {
      // gespiegelt: Umlaufrichtung drehen
      for (const v of [q, m, b.getAttribute('uv')]) for (let k = 0; k < v.itemSize; k++) { const r = v.getComponent(i + 1, k); v.setComponent(i + 1, k, v.getComponent(i + 2, k)); v.setComponent(i + 2, k, r); }
      for (let k = 0; k < 3; k++) { q.setX(i + k, -q.getX(i + k)); m.setX(i + k, -m.getX(i + k)); }
      const o = (n + i) * 4; for (let k = 0; k < 4; k++) { let r = this.idx[o + 4 + k]; this.idx[o + 4 + k] = this.idx[o + 8 + k]; this.idx[o + 8 + k] = r; r = this.wgt[o + 4 + k]; this.wgt[o + 4 + k] = this.wgt[o + 8 + k]; this.wgt[o + 8 + k] = r; }
    }
    this.p.merge(b); return this;
  }
  /** Schlauch entlang z aus Querschnitten [z, halbe Breite, halbe Höhe, x, y, Eckigkeit]. from/to nur ein Teil des Umfangs, 0 = Oberseite */
  tube(c: number, s: Stuff, w: Weigh, rings: number[][], from = 0, to = Math.PI * 2, seg = 16, bump?: (a: number, z: number) => number) {
    const f = isFine(), whole = to - from > 6.28, cols = Math.max(whole ? 7 : 3, Math.round(seg * (f ? 1.25 : 0.55) * (whole ? 1 : (to - from) / 5))), sub = f ? 3 : 1, rows: number[][] = [], q = (i: number, k: number) => rings[Math.max(0, Math.min(rings.length - 1, i))][k] ?? (k === 5 ? 2 : 0);
    for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < sub; j++) { const t = j / sub; rows.push([0, 1, 2, 3, 4, 5].map((k) => { const a = q(i - 1, k), b = q(i, k), d = q(i + 1, k), e = q(i + 2, k); return k === 0 ? b + (d - b) * t : Math.max(k === 1 || k === 2 ? 0 : -9, 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t)); })); }
    rows.push([0, 1, 2, 3, 4, 5].map((k) => q(rings.length - 1, k)));
    const pos: number[] = [], ix: number[] = [], n = whole ? cols : cols + 1;
    for (const r of rows) for (let i = 0; i < n; i++) { const a = from + (to - from) * i / cols, k = 2 / r[5], sn = Math.sin(a), cs = Math.cos(a), b = 1 + (bump?.(a, r[0]) ?? 0); pos.push(r[3] + Math.sign(sn) * Math.abs(sn) ** k * r[1] * b, r[4] + Math.sign(cs) * Math.abs(cs) ** k * r[2] * b, r[0]); }
    const back = rows[0][0] > rows[rows.length - 1][0];
    for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < cols; i++) { const A = j * n + i, B = j * n + (i + 1) % n, C = A + n, D = B + n; if (back) ix.push(A, B, C, B, D, C); else ix.push(A, C, B, B, C, D); }
    let g: THREE.BufferGeometry = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g = mergeVertices(g, 1e-6); g.computeVertexNormals(); return this.add(g, c, s, w);
  }
}

function hand(b: Builder, main: number, left: boolean) {
  const fine = isFine(), H: Weigh = () => [0, 0, 0], wrist: Weigh = (_x, _y, z) => [0, 1, soft(-0.004, 0.022, z)], A: Weigh = () => [1, 1, 0];
  // Handteller: außen Stoff, innen Leder
  const palm = [[0.012, 0.0255, 0.0195, 0.001, 0.001, 2.2], [-0.004, 0.0262, 0.0185, 0.001, 0.001, 2.3], [-0.022, 0.032, 0.0185, 0.001, 0, 2.5], [-0.045, 0.0372, 0.0175, 0, 0, 2.7], [-0.07, 0.0392, 0.0158, 0, 0.0008, 2.7], [-0.09, 0.0385, 0.0142, 0, 0.0015, 2.6], [-0.102, 0.034, 0.011, 0, 0.0018, 2.4], [-0.107, 0.001, 0.001, 0, 0.001, 2]];
  const thumbBlend: Weigh = (x, _y, z) => [0, bone(4, 0), soft(-0.012, -0.034, x) * soft(-0.012, -0.03, z) * soft(-0.082, -0.055, z) * 0.75];
  b.tube(GLOVE, KNIT, (x, y, z) => (z > -0.004 ? wrist(x, y, z) : thumbBlend(x, y, z)), palm, 0, Math.PI * 2, 24);
  b.tube(PALM, LEATHER, thumbBlend, palm.slice(1, 7).map((r) => [r[0], r[1] * 1.03, r[2] * 1.05, r[3], r[4], r[5]]), Math.PI * 0.62, Math.PI * 1.38, 18);
  // Finger
  FINGERS.forEach(([x, y, z, l0, l1, l2, r], f) => {
    const t = f === 4, j1 = z - l0, j2 = j1 - l1, end = j2 - l2, d = r * 0.75, B = (j: number) => bone(f, j);
    const w: Weigh = (_x, _y, v) => (v > z - 0.008 ? [0, B(0), soft(z + (t ? 0.014 : 0.01), z - 0.008, v)] : v > (z + j1) / 2 ? [B(0), B(0), 0] : v > (j1 + j2) / 2 ? [B(0), B(1), soft(j1 + d, j1 - d, v)] : [B(1), B(2), soft(j2 + d, j2 - d, v)]);
    b.tube(GLOVE, LEATHER, w, [[z + (t ? 0.016 : 0.014), r * (t ? 1.25 : 0.98), r * (t ? 1.2 : 0.95), x, y - 0.001], [z, r * (t ? 1.3 : 1.12), r * (t ? 1.25 : 1.12), x, y], [z - l0 * 0.5, r * 1.02, r * 1.0, x, y], [j1 + 0.004, r * 1.05, r * 1.06, x, y + 0.0004], [j1 - 0.004, r * 1.03, r * 1.04, x, y + 0.0003], [(j1 + j2) / 2, r * 0.94, r * 0.93, x, y], [j2 + 0.003, r * 0.97, r * 0.97, x, y], [j2 - 0.004, r * 0.95, r * 0.93, x, y], [end + 0.009, r * 0.9, r * 0.84, x, y - 0.0005], [end + 0.0035, r * 0.68, r * 0.62, x, y - 0.0012], [end, 0.0005, 0.0005, x, y - 0.002]], 0, Math.PI * 2, 14);
    // Fingerkuppe aus Gummi, Naht und Polster auf den Gliedern
    b.tube(PAD, RUB, w, [[j2 - 0.006, r * 0.93, r * 0.93, x, y], [end + 0.01, r * 0.95, r * 0.9, x, y - 0.0005], [end + 0.0035, r * 0.74, r * 0.68, x, y - 0.0012], [end - 0.0008, 0.0005, 0.0005, x, y - 0.002]], Math.PI * 0.58, Math.PI * 1.42, 14);
    if (!fine) return;
    const plate = (a: number, e: number, k: number) => b.tube(HARD, SHELL, w, [[a, r * 0.86, r * 0.9, x, y], [a - 0.0014, r * 1.05, r * (1.12 + k), x, y], [(a + e) / 2, r * 1.06, r * (1.18 + k), x, y], [e + 0.0014, r * 1.03, r * (1.1 + k), x, y], [e, r * 0.84, r * 0.88, x, y]], -1.05, 1.05, 20);
    if (!t) plate(z - l0 * 0.3, j1 + 0.0075, 0.03); plate(j1 - 0.0065, j2 + 0.0055, 0);
    b.tube(SEAM, KNIT, w, [[j2 - 0.0062, r * 0.96, r * 0.96, x, y], [j2 - 0.0072, r * 0.985, r * 0.985, x, y], [j2 - 0.0082, r * 0.955, r * 0.955, x, y]], 0, Math.PI * 2, 14);
    for (const s of [-1, 1]) b.tube(SEAM, KNIT, w, [[z - 0.012, 0.0009, 0.0009, x + s * r * 0.99, y - r * 0.12], [j1, 0.0009, 0.0009, x + s * r * 1.04, y - r * 0.12], [j2 - 0.006, 0.0009, 0.0009, x + s * r * 0.95, y - r * 0.12]], 0, Math.PI * 2, 5);
  });
  // Daumenballen
  b.add(new THREE.SphereGeometry(0.0185, fine ? 18 : 8, fine ? 12 : 6).scale(0.86, 0.72, 1.55), PALM, LEATHER, () => [0, bone(4, 0), 0.5], -0.0215, -0.0065, -0.034, 0, 0.22, 0);
  // Knöchelschutz: eine Schale über alle vier Knöchel, dahinter ein Polster in der Spielerfarbe
  b.tube(HARD, SHELL, H, [[-0.072, 0.0335, 0.0172, 0, 0.0012, 2.8], [-0.0745, 0.036, 0.0212, 0, 0.0012, 2.8], [-0.088, 0.0368, 0.0222, 0, 0.0012, 2.8], [-0.0975, 0.036, 0.0196, 0, 0.0012, 2.7], [-0.1, 0.033, 0.015, 0, 0.0012, 2.6]], -1.12, 1.12, 30, (a, z) => (z < -0.073 && z > -0.099 ? 0.075 * Math.cos(a * 5.4) ** 2 : 0));
  b.tube(main, LEATHER, H, [[-0.024, 0.02, 0.0175, 0, 0.0008, 2.5], [-0.026, 0.024, 0.0205, 0, 0.0008, 2.6], [-0.046, 0.0285, 0.0202, 0, 0.0008, 2.8], [-0.066, 0.031, 0.0192, 0, 0.0008, 2.8], [-0.068, 0.028, 0.0165, 0, 0.0008, 2.7]], -0.82, 0.82, 22);
  if (fine) {
    for (const s of [-1, 0, 1]) b.tube(DARK, LEATHER, H, [[-0.03, 0.0011, 0.0011, s * 0.0085, 0.0212], [-0.048, 0.0011, 0.0011, s * 0.0105, 0.0209], [-0.063, 0.0011, 0.0011, s * 0.0118, 0.0203]], 0, Math.PI * 2, 6);
    b.add(new THREE.BoxGeometry(0.02, 0.0016, 0.007), LIGHT, KNIT, H, 0, 0.0206, -0.0705);
  }
  // Klettband am Handgelenk
  b.tube(DARK, KNIT, wrist, [[0.016, 0.0262, 0.0206, 0.001, 0.001, 2.2], [0.0145, 0.0288, 0.0226, 0.001, 0.001, 2.2], [-0.0065, 0.0292, 0.0214, 0.001, 0.001, 2.3], [-0.008, 0.0265, 0.019, 0.001, 0.001, 2.3]], 0, Math.PI * 2, 22);
  b.tube(PAD, RUB, wrist, [[0.0125, 0.0285, 0.0225, 0.001, 0.001, 2.2], [0.0118, 0.0302, 0.0244, 0.001, 0.001, 2.2], [-0.004, 0.0305, 0.0234, 0.001, 0.001, 2.3], [-0.0048, 0.0285, 0.0215, 0.001, 0.001, 2.3]], -0.25, 1.15, 22);
  // Bund, Ärmel mit Falten, heller Streifen
  const fold = (a: number, z: number) => (Math.sin(z * 118 + Math.sin(a * 2 + z * 30) * 1.7) * 0.026 + Math.sin(z * 61 + a * 3) * 0.022) * soft(0.05, 0.085, z);
  b.tube(DARK, KNIT, A, [[0.01, 0.0245, 0.02, 0, 0], [0.03, 0.0285, 0.0255, 0, 0], [0.048, 0.0305, 0.028, 0, 0], [0.062, 0.03, 0.028, 0, 0]], 0, Math.PI * 2, 22, (a) => Math.sin(a * 24) * 0.012);
  const arm = [[0.05, 0.0305, 0.028, 0, 0], [0.0505, 0.0355, 0.033, 0, 0], [0.056, 0.0372, 0.0348, 0, 0], [0.066, 0.0362, 0.0338, 0, 0], [0.1, 0.0405, 0.038, 0, 0], [0.14, 0.0435, 0.0415, 0, 0], [0.18, 0.0465, 0.0445, 0, 0], [0.24, 0.05, 0.048, 0, 0], [0.31, 0.053, 0.051, 0, 0], [0.42, 0.058, 0.056, 0, 0], [0.7, 0.068, 0.066, 0, 0]];
  b.tube(main, CLOTH, A, arm, 0, Math.PI * 2, 26, fold);
  b.tube(DARK, CLOTH, A, arm.slice(3).map((r) => [r[0], r[1] * 1.035, r[2] * 1.035, 0, 0]), 1.1, 1.95, 26, fold); b.tube(LIGHT, CLOTH, A, arm.slice(3).map((r) => [r[0], r[1] * 1.03, r[2] * 1.03, 0, 0]), 0.86, 1.06, 26, fold);
  b.tube(SEAM, KNIT, A, [[0.0575, 0.0376, 0.0352, 0, 0], [0.0585, 0.0382, 0.0358, 0, 0], [0.0595, 0.0374, 0.035, 0, 0]], 0, Math.PI * 2, 26);
  if (left) {
    // Kleine Uhr auf dem linken Unterarm
    b.tube(PAD, RUB, A, [[0.071, 0.0375, 0.0355, 0, 0], [0.072, 0.0402, 0.038, 0, 0], [0.094, 0.0425, 0.04, 0, 0], [0.095, 0.0395, 0.037, 0, 0]], 0, Math.PI * 2, 26);
    const at2 = 0.55, s = Math.sin(at2), c = Math.cos(at2); b.add(new THREE.BoxGeometry(0.032, 0.009, 0.034), HARD, SHELL, A, -s * 0.043, c * 0.0425, 0.083, 0, 0, at2).add(new THREE.BoxGeometry(0.025, 0.0015, 0.026), 0x2fd6c4, GLOW, A, -s * 0.0478, c * 0.0473, 0.083, 0, 0, at2);
    if (fine) { for (let i = 0; i < 4; i++) b.add(new THREE.BoxGeometry(0.0035, 0.0006, 0.005 + (i * 7 % 4) * 0.0035), HARD, RUB, A, -s * 0.0487 - c * (i - 1.5) * 0.005, c * 0.0482 - s * (i - 1.5) * 0.005, 0.083, 0, 0, at2); b.add(new THREE.CylinderGeometry(0.003, 0.003, 0.004, 10), LIGHT, STEEL, A, -s * 0.0425 + c * 0.0175, c * 0.0425 + s * 0.0175, 0.083, 0, 0, at2 + Math.PI / 2); }
  } else if (fine) b.add(new THREE.BoxGeometry(0.03, 0.0022, 0.022), DARK, KNIT, A, 0.0, 0.0415, 0.12).add(new THREE.BoxGeometry(0.022, 0.0028, 0.004), LIGHT, KNIT, A, 0, 0.0422, 0.116).add(new THREE.BoxGeometry(0.022, 0.0028, 0.004), LIGHT, KNIT, A, 0, 0.0422, 0.124);
}

// ---- Fingerstellungen ----
/** Zeige-, Mittel-, Ring- und kleiner Finger: [spreizen, Beugung der drei Gelenke]; Daumen: [Drehung x, y, z, Beugung der zwei Gelenke] */
export type Fingers = [number[], number[], number[], number[], number[]];
export const FINGER_POSES = {
  /** um einen Pistolengriff, Zeigefinger am Abzug */
  grip: [[0.02, 0.32, 0.75, 0.4], [0.02, 1.12, 1.35, 0.6], [0, 1.2, 1.35, 0.65], [-0.03, 1.28, 1.3, 0.7], [-0.55, 0.42, -0.2, 0.32, 0.45]],
  /** abgedrückt */
  pull: [[0.02, 0.38, 1.08, 0.62], [0.02, 1.14, 1.35, 0.6], [0, 1.22, 1.35, 0.65], [-0.03, 1.3, 1.3, 0.7], [-0.55, 0.42, -0.2, 0.34, 0.48]],
  /** Zeigefinger lang am Gehäuse */
  ready: [[0.05, 0.12, 0.16, 0.1], [0.02, 1.12, 1.35, 0.6], [0, 1.2, 1.35, 0.65], [-0.03, 1.28, 1.3, 0.7], [-0.55, 0.42, -0.2, 0.3, 0.42]],
  /** unter dem Vorderschaft */
  under: [[0.06, 0.52, 0.95, 0.5], [0.02, 0.58, 1.0, 0.55], [-0.02, 0.62, 1.05, 0.55], [-0.08, 0.7, 1.05, 0.55], [-0.25, 0.75, 0.15, 0.3, 0.35]],
  /** um einen senkrechten Vordergriff oder die andere Hand */
  wrap: [[0.02, 1.0, 1.2, 0.6], [0.0, 1.05, 1.25, 0.6], [-0.02, 1.1, 1.25, 0.65], [-0.05, 1.15, 1.2, 0.7], [-0.6, 0.5, -0.1, 0.4, 0.5]],
  /** hält ein Magazin */
  hold: [[0.08, 0.5, 0.72, 0.4], [0.03, 0.52, 0.78, 0.42], [-0.03, 0.55, 0.8, 0.42], [-0.1, 0.6, 0.8, 0.45], [-0.75, 0.75, 0.1, 0.25, 0.4]],
  /** zwei Finger ziehen einen Hebel */
  hook: [[0.02, 0.55, 1.35, 0.7], [0.0, 0.6, 1.4, 0.7], [-0.02, 0.95, 1.5, 0.9], [-0.05, 1.1, 1.5, 0.9], [-0.5, 0.55, 0, 0.4, 0.6]],
  /** offene Hand */
  open: [[0.12, 0.14, 0.2, 0.12], [0.03, 0.12, 0.22, 0.14], [-0.05, 0.16, 0.26, 0.16], [-0.16, 0.22, 0.3, 0.18], [-0.2, 0.85, 0.2, 0.12, 0.15]],
  /** Spitzen zusammen: Patrone, Stängel */
  pinch: [[0.02, 0.72, 0.7, 0.35], [-0.02, 0.78, 0.72, 0.35], [-0.04, 0.95, 1.0, 0.5], [-0.08, 1.1, 1.1, 0.6], [-0.85, 0.45, 0.1, 0.35, 0.3]],
  fist: [[0.02, 1.35, 1.6, 0.9], [0.0, 1.4, 1.6, 0.95], [-0.02, 1.42, 1.6, 0.95], [-0.05, 1.45, 1.55, 0.95], [-0.7, 0.35, -0.5, 0.6, 0.7]],
} satisfies Record<string, Fingers>;
export type FingerPose = keyof typeof FINGER_POSES;

const v = new THREE.Vector3(), q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), e = new THREE.Euler();
export class Hands {
  mesh: THREE.SkinnedMesh; private bones: THREE.Bone[] = []; private now: number[][] = [];
  /** Lage der Handgelenke, im Raum des Elternteils */
  readonly pos = [new THREE.Vector3(), new THREE.Vector3()]; readonly rot = [new THREE.Quaternion(), new THREE.Quaternion()];
  constructor(mat: THREE.Material, private color: number) {
    const inv: THREE.Matrix4[] = [], roots: THREE.Bone[] = [];
    for (let h = 0; h < 2; h++) {
      const s = h ? -1 : 1, all = Array.from({ length: PER }, () => new THREE.Bone()), put = (i: number, p: [number, number, number]) => (inv[h * PER + i] = new THREE.Matrix4().makeTranslation(-p[0] * s, -p[1], -p[2]));
      put(0, [0, 0, 0]); put(1, [0, 0, 0]); all[0].add(all[1]); roots.push(all[0]);
      for (let f = 0; f < 5; f++) for (let j = 0; j < 3; j++) { const p = at(f, j), o = j ? at(f, j - 1) : [0, 0, 0], b = all[bone(f, j)]; b.position.set((p[0] - o[0]) * s, p[1] - o[1], p[2] - o[2]); (j ? all[bone(f, j - 1)] : all[0]).add(b); put(bone(f, j), p); }
      this.bones.push(...all); this.now.push(FINGER_POSES.grip.flat());
    }
    this.mesh = new THREE.SkinnedMesh(this.shape(), mat); this.mesh.add(...roots); this.mesh.bind(new THREE.Skeleton(this.bones, inv), new THREE.Matrix4()); this.mesh.frustumCulled = false; this.mesh.castShadow = false;
  }
  private shape() { const r = new Builder(1, 0), l = new Builder(-1, PER); hand(r, this.color, false); hand(l, this.color, true); r.p.merge(l.p.build()); const g = r.p.build(); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([...r.idx, ...l.idx], 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute([...r.wgt, ...l.wgt], 4)); return g; }
  /** Ärmelfarbe */
  dress(c: number) { if (c === this.color) return; this.color = c; this.mesh.geometry.dispose(); this.mesh.geometry = this.shape(); }
  /** Finger weich in eine Stellung bringen. k = Anteil des Weges in diesem Bild */
  fingers(h: number, to: Fingers, k: number) { let i = 0; const n = this.now[h]; for (const f of to) for (const x of f) { n[i] += (x - n[i]) * k; i++; } }
  /** Gelenke setzen; elbow = Lage der Ellenbogen im Raum des Elternteils */
  apply(elbow: THREE.Vector3[]) {
    for (let h = 0; h < 2; h++) {
      const s = h ? -1 : 1, o = h * PER, n = this.now[h], b = this.bones, w = b[o]; w.position.copy(this.pos[h]); w.quaternion.copy(this.rot[h]);
      // Unterarm zeigt vom Handgelenk zum Ellenbogen
      v.copy(elbow[h]).sub(this.pos[h]).normalize().applyQuaternion(q.copy(this.rot[h]).invert()); b[o + 1].quaternion.setFromUnitVectors(Z, v);
      for (let f = 0; f < 4; f++) { const i = f * 4; b[o + bone(f, 0)].rotation.set(-n[i + 1], n[i] * s, 0, 'YXZ'); b[o + bone(f, 1)].rotation.x = -n[i + 2]; b[o + bone(f, 2)].rotation.x = -n[i + 3]; }
      b[o + bone(4, 0)].quaternion.setFromEuler(e.set(n[16], n[17] * s, n[18] * s, 'YXZ')); b[o + bone(4, 1)].rotation.x = -n[19]; b[o + bone(4, 2)].rotation.x = -n[20];
    }
  }
}
