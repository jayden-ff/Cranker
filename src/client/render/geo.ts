import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const tmp = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();

/** Metall und Rauheit zu festen Farben: Messing, Stahl, Kupfer, Gummi, Holz, Glas. Alles andere ist lackiert. */
const PBR: Record<number, [number, number]> = {
  0xc9962f: [1, 0.3], 0xc98f2e: [1, 0.36], 0x7b868c: [1, 0.34], 0xc06a35: [1, 0.3], 0x1d2b30: [0, 0.62], 0x26343a: [0.6, 0.55], 0x9a6638: [0, 0.7], 0x23272b: [0.45, 0.48], 0x5a636a: [0.9, 0.38], 0xa48c66: [0, 0.75], 0x57623f: [0, 0.72], 0x6a4a30: [0, 0.95],
  0x2a4b54: [0.35, 0.06], 0xbfe6ea: [0, 0.05], 0xe9dcc0: [0, 0.6],
};
let fine = false;
/** Feinere Formen mit gerundeten Kanten für die höheren Grafikstufen */
export function setFine(on: boolean) { const c = fine !== on; fine = on; return c; }

export const isFine = () => fine;

/** Sammelt viele kleine Formen in einer Geometrie mit Farbe pro Ecke. So bleibt alles bei wenigen Draw-Calls. */
export class Parts {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private uv: number[] = []; private pbr: number[] = [];
  /** Metall und Rauheit für alles Folgende, statt sie an der Farbe abzulesen */
  stuff: [number, number] | null = null;
  get count() { return this.pos.length / 3; }
  y(i: number) { return this.pos[i * 3 + 1]; }

  add(g: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const s = g.index ? g.toNonIndexed() : g;
    s.applyMatrix4(tmp.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
    const p = s.getAttribute('position'), n = s.getAttribute('normal'), c = new THREE.Color(color), k = this.stuff ?? PBR[color] ?? [0, 0.4];
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i)); this.nor.push(n.getX(i), n.getY(i), n.getZ(i)); this.col.push(c.r, c.g, c.b); this.pbr.push(k[0], k[1]);
      // einfache Weltprojektion für Texturen
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      if (ay > ax && ay > az) this.uv.push(p.getX(i) / 4, p.getZ(i) / 4); else if (ax > az) this.uv.push(p.getZ(i) / 4, p.getY(i) / 4); else this.uv.push(p.getX(i) / 4, p.getY(i) / 4);
    }
    g.dispose(); if (s !== g) s.dispose();
    return this;
  }
  box(color: number, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) { const e = Math.min(w, h, d); return this.add(fine && e > 0.012 && e < 0.3 ? new RoundedBoxGeometry(w, h, d, 1, Math.min(0.012, e * 0.22)) : new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz); }
  cyl(color: number, r0: number, r1: number, h: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, seg = 12) { return this.add(new THREE.CylinderGeometry(r0, r1, h, fine && seg > 8 ? Math.round(seg * 1.7) : seg), color, x, y, z, rx, ry, rz); }
  /** Fertige Geometrie aus einem anderen `Parts` übernehmen */
  merge(g: THREE.BufferGeometry) { for (const [n, to] of [['position', this.pos], ['normal', this.nor], ['color', this.col], ['uv', this.uv], ['pbr', this.pbr]] as const) for (const x of g.getAttribute(n).array) to.push(x); g.dispose(); return this; }
  get empty() { return this.pos.length === 0; }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('pbr', new THREE.Float32BufferAttribute(this.pbr, 2));
    return g;
  }
}

export function gearShape(r: number, teeth: number, depth: number): THREE.BufferGeometry {
  const s = new THREE.Shape(), n = teeth * 4;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2, k = i % 4, rr = k === 1 || k === 2 ? r : r * 0.84;
    if (i === 0) s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  const holes = 5;
  for (let i = 0; i < holes; i++) {
    const a = (i / holes) * Math.PI * 2, h = new THREE.Path();
    h.absarc(Math.cos(a) * r * 0.48, Math.sin(a) * r * 0.48, r * 0.19, 0, Math.PI * 2, true);
    s.holes.push(h);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 8 });
  g.translate(0, 0, -depth / 2);
  return g;
}
