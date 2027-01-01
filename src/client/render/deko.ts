import * as THREE from 'three';
import type { Decor } from '../../shared/maps';
import { rng } from '../../shared/math';
import { isFine, type Parts } from './geo';

const DARK = 0x26343a, CREAM = 0xf3ead6, BARK = 0x6a4a30;
export const PARTY = [0xffd23f, 0xff5a4e, 0x4fc3ff, 0x6fe08a, 0xff7bd0];
const tone = (c: number, f: number) => new THREE.Color(c).multiplyScalar(f).getHex();

/** Lichtquellen, die beim Laden in die Umgebung gebacken werden: Ort, Farbe, Stärke */
export interface Glow { x: number; y: number; z: number; c: [number, number, number]; k: number }
export function glows(d: Decor): Glow[] {
  const col = (hex: number): Glow['c'] => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; }, a = (d.rot ?? 0) * Math.PI / 2, co = Math.cos(a), si = Math.sin(a);
  if (d.kind === 'lamp') return [{ x: d.x, y: d.y + (d.h ?? 1) + 0.1, z: d.z, c: d.color ? col(d.color) : [1, 0.56, 0.12], k: 1 }];
  if (d.kind === 'neon' && !d.text) { const w = d.w ?? 0, n = Math.max(1, Math.round(w / 3.5)); return Array.from({ length: n }, (_, i) => { const q = ((i + 0.5) / n - 0.5) * w; return { x: d.x + co * q + si * 0.35, y: d.y, z: d.z - si * q + co * 0.35, c: col(d.color ?? 0xffffff), k: 0.4 }; }); }
  if (d.kind === 'lichterkette') { const w = d.w ?? 6, n = Math.max(1, Math.round(w / 5)); return Array.from({ length: n }, (_, i) => { const q = ((i + 0.5) / n - 0.5) * w; return { x: d.x + co * q, y: d.y - 0.4, z: d.z - si * q, c: col(d.color ?? PARTY[i % 5]), k: 0.45 }; }); }
  if (d.kind === 'pilz' && (d.s ?? 1) > 1.7) return [{ x: d.x, y: d.y - 0.5 - (d.s ?? 1) * 0.3, z: d.z, c: col(d.color ?? 0xffffff), k: Math.min(1, 0.3 + (d.s ?? 1) * 0.12) }];
  return [];
}

/** Palmwedel: gebogene Rippe mit schmalen Fiedern, die links und rechts herunterhängen */
function frond(s: number, up: number, r: () => number) {
  const pos: number[] = [], n = 13, at = (t: number) => { const a = up - t * 2.1; return [s * 2.7 * (t - t * t * 0.22), s * (Math.sin(up) * 2.4 * t - 2.6 * t * t), a] as const; }, tri = (...v: number[][]) => { for (const q of v) pos.push(...q); for (const q of [...v].reverse()) pos.push(...q); };
  for (let i = 0; i < n; i++) {
    const t = (i + 0.6) / n, [x, y] = at(t), [x2, y2] = at(t + 0.1), l = s * (0.2 + 0.62 * Math.sin(Math.min(1, t * 1.25 + 0.12) * Math.PI) ** 0.7) * (0.85 + r() * 0.3), [rx, ry] = at(i / n), [sx, sy] = at((i + 1) / n), w = 0.022 * s * (1.2 - t);
    tri([rx, ry, -w], [rx, ry, w], [sx, sy, w], [rx, ry, -w], [sx, sy, w], [sx, sy, -w]);
    for (const k of [-1, 1]) { const tip = [x + l * 0.5, y - l * (0.25 + t * 0.4), k * l * 0.86], a = [x, y, 0], b = [x2, y2, 0], m = [(x + x2) / 2 + l * 0.3, (y + y2) / 2 + l * 0.02, k * l * 0.5]; if (k > 0) tri(a, m, b, a, tip, m); else tri(b, m, a, m, tip, a); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}

/** Kegel aus abwechselnd gefärbten Streifen */
function stripes(p: Parts, c: number, c2: number, r: number, h: number, x: number, y: number, z: number, n = 14) {
  for (let i = 0; i < n; i++) {
    p.add(new THREE.ConeGeometry(r, h, 1, 1, true, i / n * Math.PI * 2, Math.PI * 2 / n), i % 2 ? c2 : c, x, y + h / 2, z);
    p.add(new THREE.CylinderGeometry(r, r, h * 0.12, 1, 1, true, i / n * Math.PI * 2, Math.PI * 2 / n), i % 2 ? c2 : c, x, y - h * 0.06, z);
  }
}

/** Alles, was an einer Map eigen ist: Buden, Pflanzen, Technik. `lit` leuchtet selbst. */
export function drawDecor(d: Decor, p: Parts, lit: Parts): boolean {
  const { x, y, z } = d, s = d.s ?? 1, h = d.h ?? 1, w = d.w ?? 4, c = d.color ?? 0x888888, dark = tone(c, 0.6), rot = (d.rot ?? 0) * Math.PI / 2, co = Math.cos(rot), si = Math.sin(rot);
  const r = rng(Math.round(Math.abs(x * 13 + z * 7)) + 5);
  /** Quader im gedrehten Raum: q entlang der Wand, o von ihr weg */
  const put = (col: number, a: number, b: number, e: number, q: number, yy: number, o: number, rx = 0, rz = 0, to = p) => {
    const g = new THREE.BoxGeometry(a, b, e); if (rx || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)));
    to.add(g, col, x + co * q + si * o, y + yy, z - si * q + co * o, 0, rot, 0);
  };
  switch (d.kind) {
    case 'dach': p.add(new THREE.ConeGeometry(s * 1.414, h, 4), c, x, y + h / 2, z, 0, Math.PI / 4, 0).cyl(DARK, 0.05, 0.05, 0.9, x, y + h + 0.3, z); break;
    case 'zelt': stripes(p, c, CREAM, s, h, x, y, z); p.cyl(DARK, 0.05, 0.05, 1.2, x, y + h + 0.5, z).add(new THREE.BoxGeometry(0.8, 0.45, 0.03), c, x + 0.42, y + h + 0.85, z); break;
    case 'schirm': p.cyl(CREAM, 0.05, 0.05, 2.7, x, y + 1.35, z); stripes(p, c, CREAM, 1.6 * s, 0.6, x, y + 2.3, z, 10); break;
    case 'markise': {
      const n = Math.max(3, Math.round(w / 0.55)), k = Math.atan2(0.55, s), l = Math.hypot(0.55, s);
      for (let i = 0; i < n; i++) { const q = ((i + 0.5) / n - 0.5) * w, col = i % 2 ? CREAM : c; put(col, w / n, 0.05, l, q, 0, s / 2, k); put(col, w / n, 0.24, 0.04, q, -0.38, s); }
      if (d.h) for (const q of [-w / 2 + 0.1, w / 2 - 0.1]) { put(DARK, 0.08, h - 0.3, 0.08, q, -h / 2 - 0.15, s - 0.05); put(DARK, 0.08, h + 0.25, 0.08, q, -h / 2 + 0.12, 0.05); }
      break;
    }
    case 'girlande': case 'lichterkette': {
      const n = Math.round(w / (d.kind === 'girlande' ? 0.75 : 1)), sag = Math.min(1.1, w * 0.045), at = (t: number) => -sag * (1 - (t * 2 - 1) ** 2);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, q = (t - 0.5) * w, yy = at(t), k = Math.atan2(at((i + 1) / n) - at(i / n), w / n); put(DARK, w / n * 1.04, 0.025, 0.025, q, yy, 0, 0, k);
        if (d.kind === 'girlande') { const g = new THREE.CylinderGeometry(0.26, 0, 0.44, 3); g.scale(1, 1, 0.06); p.add(g, [0xd8432b, 0xf0c02e, 0x2f7fb0, CREAM, 0x4f9a5a][i % 5], x + co * q, y + yy - 0.24, z - si * q, 0, rot, 0); }
        else lit.add(new THREE.IcosahedronGeometry(0.095), d.color ?? PARTY[i % 5], x + co * q, y + yy - 0.11, z - si * q);
      }
      break;
    }
    case 'neon': if (d.text) lit.add(new THREE.PlaneGeometry(w, h), tone(c, 0.5), x, y, z, 0, rot, 0); else put(c, d.w ?? 0.09, d.h ?? 0.09, 0.07, 0, 0, 0, 0, 0, lit); break;
    case 'lichter': {
      // Rahmen aus Glühbirnen, wie an einer Bude
      const nx = Math.round(w / 0.5), ny = Math.round(h / 0.5), dot = (q: number, yy: number, i: number) => lit.add(new THREE.OctahedronGeometry(0.085), i % 2 ? 0xfff0c0 : c, x + co * q + si * 0.05, y + yy, z - si * q + co * 0.05);
      for (let i = 0; i <= nx; i++) for (const k of [-0.5, 0.5]) dot((i / nx - 0.5) * w, k * h, i); for (let i = 1; i < ny; i++) for (const k of [-0.5, 0.5]) dot(k * w, (i / ny - 0.5) * h, i);
      break;
    }
    case 'schiene': case 'rutsche': {
      const k = Math.atan2(d.h ?? 0, w), l = Math.hypot(d.h ?? 0, w), g = s / 2;
      if (d.kind === 'rutsche') { for (const o of [-g, g]) put(c, l, 0.5, 0.12, 0, 0.12, o, 0, k); break; }
      for (const o of [-g, g]) put(c, l, 0.12, 0.12, 0, 0.09, o, 0, k);
      for (let i = 0, n = Math.round(l / 1.3); i < n; i++) { const t = (i + 0.5) / n - 0.5; put(dark, 0.14, 0.08, s, t * w, t * (d.h ?? 0) + 0.03, 0, 0, k); }
      break;
    }
    case 'achterbahn': {
      // Große Kulisse hinter der Mauer: Berge, Täler und ein Gerüst darunter
      const f = (q: number) => h * (0.55 + 0.33 * Math.sin(q * 0.17 + 1) + 0.16 * Math.sin(q * 0.41)), n = Math.round(w / 1.6);
      for (let i = 0; i < n; i++) {
        const q = ((i + 0.5) / n - 0.5) * w, st = w / n, a = f(q - st / 2), b = f(q + st / 2), k = Math.atan2(b - a, st), l = Math.hypot(b - a, st) * 1.03, m = (a + b) / 2;
        for (const o of [-0.7, 0.7]) put(c, l, 0.22, 0.22, q, m, o, 0, k); put(CREAM, 0.2, 0.12, 1.5, q, m - 0.1, 0, 0, k); if (i % 2) lit.add(new THREE.SphereGeometry(0.14, 6, 4), PARTY[i % 5], x + co * q + si * 0.9, y + m + 0.1, z - si * q + co * 0.9);
        if (i % 3 === 0) { put(CREAM, 0.24, m, 0.24, q, m / 2, 0); if (m > 4) put(CREAM, 0.14, Math.hypot(st * 3, m * 0.5), 0.14, q + st * 1.5, m * 0.45, 0, 0, Math.atan2(st * 3, m * 0.5)); }
      }
      break;
    }
    case 'kaktus': {
      const g = 0x4f7d45, arm = (k: number, yy: number, up: number) => { p.cyl(g, 0.15 * s, 0.15 * s, 0.7 * s, x + k * 0.42 * s, y + yy * s, z, 0, 0, Math.PI / 2, 8).cyl(g, 0.15 * s, 0.15 * s, up * s, x + k * 0.75 * s, y + (yy + up / 2) * s, z, 0, 0, 0, 8).add(new THREE.SphereGeometry(0.15 * s, 8, 6), g, x + k * 0.75 * s, y + (yy + up) * s, z).add(new THREE.SphereGeometry(0.15 * s, 8, 6), g, x + k * 0.75 * s, y + yy * s, z); };
      p.cyl(g, 0.24 * s, 0.28 * s, 2.5 * s, x, y + 1.25 * s, z, 0, 0, 0, 9).add(new THREE.SphereGeometry(0.24 * s, 9, 6), g, x, y + 2.5 * s, z).add(new THREE.SphereGeometry(0.1 * s, 6, 5), 0xf09ab0, x, y + 2.75 * s, z); arm(1, 1.1, 0.85); arm(-1, 1.45, 0.6); break;
    }
    case 'palme': {
      const lean = (r() - 0.5) * 1.6; let px = x, pz = z;
      for (let i = 0; i < 7; i++) { const t = (i + 0.5) / 7; px = x + lean * t * t; pz = z + lean * 0.5 * t * t; p.cyl(i % 2 ? 0x8a6a48 : 0x9a7a55, 0.15 * s, 0.2 * s, h / 7 * 1.05, px, y + h * t, pz, 0, 0, -lean * t * 0.25, 8); }
      if (isFine()) { for (let i = 0; i < 12; i++) p.add(frond(s, i % 3 === 0 ? 0.8 : 0.4, r), [0x3f7f3a, 0x4d9143, 0x5fa24a][i % 3], px, y + h, pz, 0, i / 12 * 6.283 + r() * 0.4, 0); }
      else for (let i = 0; i < 11; i++) {
        const a = i / 11 * 6.283 + r() * 0.4, up = i % 3 === 0 ? 0.75 : 0.35, g = [0x3f7f3a, 0x4d9143, 0x5fa24a][i % 3]; let u = 0.1, v = 0, an = up;
        for (let k = 0; k < 4; k++) { const l = 0.72 * s, m = new THREE.BoxGeometry(l * 1.08, 0.035, (0.5 - k * 0.1) * s); m.rotateZ(an); m.translate(u + Math.cos(an) * l / 2, v + Math.sin(an) * l / 2, 0); p.add(m, g, px, y + h, pz, 0, a, 0); u += Math.cos(an) * l; v += Math.sin(an) * l; an -= 0.52; }
      }
      for (let i = 0; i < 3; i++) p.add(new THREE.SphereGeometry(0.15 * s, 7, 5), 0x7a5030, px + Math.cos(i * 2.1) * 0.24, y + h - 0.2, pz + Math.sin(i * 2.1) * 0.24);
      break;
    }
    case 'urwaldbaum': {
      p.cyl(0x5b4632, s * 0.62, s, h, x, y + h / 2, z, 0, 0, 0, 10);
      for (let i = 0; i < 6; i++) { const a = i * 1.047 + r(), g = new THREE.CylinderGeometry(0, s * 1.05, 2.6 * s, 3); g.scale(1, 1, 0.28); p.add(g, 0x4e3c2b, x + Math.cos(a) * s * 0.95, y + 1.2 * s, z - Math.sin(a) * s * 0.95, 0, a, 0); }
      for (let i = 0; i < 8; i++) { const a = i * 2.4, q = i ? 1.6 + r() * 2.4 : 0, k = 1.9 + r() * 1.2; p.add(new THREE.IcosahedronGeometry(k * s, isFine() ? 2 : 1), [0x2f5e30, 0x3b7038, 0x4a8240, 0x5a9348][i % 4], x + Math.cos(a) * q * s, y + h + (0.3 + r() * 1.7) * s, z + Math.sin(a) * q * s, r() * 3, r() * 3, 0, 1, 0.62, 1); }
      for (let i = 0; i < 5; i++) { const a = i * 1.3 + 0.4, l = 2 + r() * 2.5; p.add(new THREE.BoxGeometry(0.05, l, 0.05), 0x4c6b34, x + Math.cos(a) * s * 2.1, y + h - l / 2 + 0.4, z + Math.sin(a) * s * 2.1); }
      break;
    }
    case 'ranke': for (let i = 0, n = Math.round(w * 1.7); i < n; i++) {
      const q = ((i + r()) / n - 0.5) * w, l = h * (0.35 + r() * 0.65); put(0x4c6b34, 0.045, l, 0.045, q, -l / 2, 0.05);
      for (let k = 0.1; k < l; k += 0.38) { const g = new THREE.CircleGeometry(0.16 + r() * 0.12, 3); g.rotateX(-0.5); g.rotateY((r() - 0.5) * 1.6); p.add(g, [0x3b7038, 0x4f8a3e, 0x69a04a][Math.floor(r() * 3)], x + co * (q + (r() - 0.5) * 0.3) + si * 0.1, y - k, z - si * (q + (r() - 0.5) * 0.3) + co * 0.1, 0, rot, 0); }
    } break;
    case 'farn': for (let i = 0; i < 9; i++) {
      const a = i * 0.7 + r() * 0.3; let u = 0, v = 0, an = 1.05; const g = [0x3b7a34, 0x4f9340, 0x68a84c][i % 3];
      for (let k = 0; k < 3; k++) { const l = 0.42 * s, m = new THREE.BoxGeometry(l * 1.1, 0.02, (0.24 - k * 0.06) * s); m.rotateZ(an); m.translate(u + Math.cos(an) * l / 2, v + Math.sin(an) * l / 2, 0); p.add(m, g, x, y, z, 0, a, 0); u += Math.cos(an) * l; v += Math.sin(an) * l; an -= 0.75; }
    } break;
    case 'liege': put(c, 0.7, 0.07, 1.35, 0, 0.32, 0.2); put(c, 0.7, 0.07, 0.75, 0, 0.54, -0.75, 0.65); for (const q of [-0.3, 0.3]) for (const o of [-0.4, 0.8]) put(CREAM, 0.06, 0.32, 0.06, q, 0.16, o); break;
    case 'schuessel': {
      const l: THREE.Vector2[] = []; for (let i = 0; i <= 8; i++) l.push(new THREE.Vector2(i / 8 * s, (i / 8) ** 2 * s * 0.38)); for (let i = 8; i >= 0; i--) l.push(new THREE.Vector2(i / 8 * s, (i / 8) ** 2 * s * 0.38 - 0.1));
      l.reverse(); p.cyl(DARK, 0.25, 0.5, 2.6, x, y + 1.3, z).add(new THREE.LatheGeometry(l, 22), 0xe4e8ec, x, y + 2.9, z, 0.7, 0.5, 0).cyl(DARK, 0.05, 0.05, s * 0.9, x + 0.15 * s, y + 2.9 + s * 0.33, z + 0.28 * s, 0.7, 0.5, 0); lit.add(new THREE.SphereGeometry(0.12, 8, 6), 0xff4a3a, x + 0.3 * s, y + 2.9 + s * 0.66, z + 0.56 * s); break;
    }
    case 'antenne': for (const [a, b] of [[-1, -1], [1, -1], [0, 1]]) p.add(new THREE.BoxGeometry(0.07, h, 0.07), 0xc8ced2, x + a * 0.28 * s, y + h / 2, z + b * 0.28 * s); for (let k = 0.5; k < h; k += 0.9) p.add(new THREE.BoxGeometry(0.62 * s, 0.05, 0.05), 0xc8ced2, x, y + k, z - 0.28 * s).add(new THREE.BoxGeometry(0.05, 0.05, 0.6 * s), 0xc8ced2, x, y + k, z); p.cyl(DARK, 0.03, 0.03, 2, x, y + h + 1, z); lit.add(new THREE.SphereGeometry(0.13, 8, 6), 0xff4a3a, x, y + h + 2, z); break;
    case 'luefter': // sitzt oben auf einem Kasten
      p.cyl(DARK, 0.7 * s, 0.7 * s, 0.12, x, y + 0.06, z, 0, 0, 0, 18).add(new THREE.TorusGeometry(0.7 * s, 0.06, 6, 20), 0xc8ced2, x, y + 0.13, z, Math.PI / 2); for (let i = 0; i < 4; i++) p.add(new THREE.BoxGeometry(1.36 * s, 0.03, 0.06), 0xc8ced2, x, y + 0.15, z, 0, i * Math.PI / 4, 0); break;
    case 'wasserturm':
      p.cyl(c, s, s * 0.94, h, x, y + 1 + h / 2, z, 0, 0, 0, 18).add(new THREE.ConeGeometry(s * 1.12, s * 0.75, 18), dark, x, y + 1 + h + s * 0.37, z); for (const k of [0.12, 0.5, 0.88]) p.add(new THREE.CylinderGeometry(s * 1.02, s * 1.02, 0.1, 20, 1, true), DARK, x, y + 1 + h * k, z);
      for (const a of [-1, 1]) for (const b of [-1, 1]) p.add(new THREE.BoxGeometry(0.22, 1.05, 0.22), dark, x + a * s * 0.62, y + 0.5, z + b * s * 0.62); break;
    case 'brunnen': {
      const bowl = (R: number, yy: number) => p.cyl(c, R, R * 0.55, 0.32, x, y + yy, z, 0, 0, 0, 18).cyl(0xbfe6ea, R * 0.88, R * 0.88, 0.03, x, y + yy + 0.165, z, 0, 0, 0, 18);
      p.cyl(c, 0.2 * s, 0.32 * s, 1.5 * s, x, y + 0.75 * s, z); bowl(0.95 * s, 0.75 * s); bowl(0.5 * s, 1.5 * s); for (let i = 0; i < 8; i++) { const a = i * 0.785; p.add(new THREE.BoxGeometry(0.035, 0.7 * s, 0.035), 0xbfe6ea, x + Math.cos(a) * 0.52 * s, y + 1.16 * s, z + Math.sin(a) * 0.52 * s); } p.cyl(0xbfe6ea, 0.02, 0.09, 0.6 * s, x, y + 1.9 * s, z); break;
    }
    case 'lok': {
      // Rangierlok: lange Haube, dahinter der Führerstand. Der Körper selbst kommt von der Map.
      const f = (d.rot ?? 0) % 4 === 2 ? 1 : -1, at = (k: number) => x + f * k;
      for (const q of [-1.07, 1.07]) { p.add(new THREE.BoxGeometry(6.6, 0.3, 0.04), CREAM, x, y + 1.75, z + q); for (let k = -2.6; k < 1.4; k += 0.42) p.add(new THREE.BoxGeometry(0.2, 0.62, 0.05), DARK, at(-k), y + 2.4, z + q); }
      for (const q of [-1.5, 1.5]) { for (const k of [-5, -2.4, 0.2, 2.8]) p.cyl(DARK, 0.52, 0.52, 0.18, at(k), y + 0.6, z + q * 0.9, Math.PI / 2, 0, 0, 16).cyl(0x7b868c, 0.2, 0.2, 0.22, at(k), y + 0.6, z + q * 0.9, Math.PI / 2); p.box(0xf0c02e, 6.8, 0.06, 0.06, x, y + 1.85, z + q); for (const k of [-3.2, -1, 1.2, 3.3]) p.box(0xf0c02e, 0.06, 0.95, 0.06, at(k), y + 1.38, z + q); }
      p.add(new THREE.BoxGeometry(0.06, 0.5, 3.2), c, at(4.32), y + 0.85, z); for (let i = 0; i < 5; i++) p.add(new THREE.BoxGeometry(0.07, 0.52, 0.3), CREAM, at(4.33), y + 0.85, z - 1.3 + i * 0.65);
      for (const q of [-0.7, 0.7]) lit.add(new THREE.SphereGeometry(0.17, 12, 8), 0xffe9b8, at(3.34), y + 2.55, z + q); p.cyl(DARK, 0.2, 0.24, 0.55, at(1.4), y + 3.25, z);
      for (const q of [-1.72, 1.72]) p.add(new THREE.BoxGeometry(2.3, 0.95, 0.05), 0x2a4b54, at(-5), y + 2.95, z + q); p.add(new THREE.BoxGeometry(0.05, 0.75, 2.8), 0x2a4b54, at(-3.28), y + 3.35, z); p.box(DARK, 3.9, 0.16, 3.8, at(-5), y + 3.88, z);
      break;
    }
    case 'fackel': { const g = new THREE.CylinderGeometry(0.035, 0.05, h > 1 ? h : 0.6, 7); p.add(g, BARK, x + si * 0.12, y - (h > 1 ? h / 2 : 0.3), z + co * 0.12); p.cyl(DARK, 0.09, 0.06, 0.12, x + si * 0.12, y + 0.04, z + co * 0.12); lit.add(new THREE.ConeGeometry(0.1, 0.34, 7), 0xffa23a, x + si * 0.12, y + 0.26, z + co * 0.12).add(new THREE.ConeGeometry(0.055, 0.2, 6), 0xfff0b0, x + si * 0.16, y + 0.22, z + co * 0.16); break; }
    case 'banner': put(DARK, w + 0.3, 0.09, 0.09, 0, 0.04, 0.22); put(c, w, h, 0.05, 0, -h / 2, 0.22); put(CREAM, w * 0.16, h, 0.06, 0, -h / 2, 0.225); put(CREAM, w, 0.12, 0.06, 0, -h + 0.2, 0.225); for (const q of [-0.33, 0, 0.33]) put(c, w * 0.24, w * 0.24, 0.05, q * w, -h, 0.22, 0, Math.PI / 4); put(CREAM, w * 0.42, w * 0.42, 0.07, 0, -h * 0.38, 0.23, 0, Math.PI / 4); put(c, w * 0.24, w * 0.24, 0.08, 0, -h * 0.38, 0.24, 0, Math.PI / 4); break;
    case 'plane': put(c, w, h, 0.05, 0, h / 2, 0); break;
    case 'truhe': put(BARK, 1.2 * s, 0.55 * s, 0.75 * s, 0, 0.28 * s, 0); put(tone(BARK, 0.8), 1.2 * s, 0.12 * s, 0.75 * s, 0, 0.85 * s, -0.36 * s, -1.1); for (const q of [-0.5, 0, 0.5]) put(DARK, 0.09 * s, 0.58 * s, 0.8 * s, q * s, 0.28 * s, 0); if (c !== BARK) for (let i = 0; i < 16; i++) { const a = i * 2.4, q = Math.sqrt(i / 16); lit.add(new THREE.CylinderGeometry(0.08 * s, 0.08 * s, 0.03 * s, 8), i % 5 ? 0xb87a10 : 0x2a8f9a, x + co * Math.cos(a) * q * 0.45 * s + si * Math.sin(a) * q * 0.26 * s, y + (0.66 - q * 0.1) * s, z - si * Math.cos(a) * q * 0.45 * s + co * Math.sin(a) * q * 0.26 * s, i, 0, i * 0.7); } break;
    case 'katapult': for (const q of [-0.9, 0.9]) { put(c, 0.25, 0.3, 4, q, 0.45, 0); put(c, 0.22, 2, 0.22, q, 1.3, 0.3, 0.25); for (const o of [-1.4, 1.4]) p.cyl(dark, 0.5, 0.5, 0.16, x + co * q * 1.25 + si * o, y + 0.5, z - si * q * 1.25 + co * o, 0, rot, Math.PI / 2, 14); } put(dark, 2.1, 0.2, 0.2, 0, 2.2, 0.55); put(c, 0.2, 0.2, 3.6, 0, 2.3, -0.6, 0.6); put(DARK, 0.8, 0.25, 0.8, 0, 3.3, -2); break;
    case 'wasserfall': for (let i = 0, n = Math.round(w * 5); i < n; i++) { const q = ((i + 0.5) / n - 0.5) * w; put([0x8fd8e6, 0xc8f0f6, 0x6cc4d8, 0xe9fbff][i % 4], w / n * 1.25, h * (0.94 + r() * 0.06), 0.05 + r() * 0.1, q, h * 0.5, r() * 0.16); } for (let i = 0; i < 14; i++) p.add(new THREE.IcosahedronGeometry(0.16 + r() * 0.2, 0), 0xf0fcff, x + co * (r() - 0.5) * w + si * (0.1 + r() * 0.4), y + 0.08, z - si * (r() - 0.5) * w + co * (0.1 + r() * 0.4)); break;
    case 'segel': put(BARK, w + 1, 0.16, 0.16, 0, h, 0); put(BARK, w + 1, 0.16, 0.16, 0, 0, 0); for (let i = 0; i < 7; i++) { const t = (i + 0.5) / 7; if (i === 2) { put(c, w * 0.62, h / 7 * 1.04, 0.05, -w * 0.19, t * h, 0.5 * Math.sin(t * Math.PI) + 0.1); continue; } put(i % 3 ? c : tone(c, 0.86), w, h / 7 * 1.04, 0.05, 0, t * h, 0.5 * Math.sin(t * Math.PI) + 0.1); } break;
    case 'ballon': {
      // Hülle aus zwölf Bahnen, die Spitzen liegen auf der Länge w. s = halbe Breite, h = halbe Höhe
      const q = new THREE.Matrix4().makeRotationY(rot).multiply(new THREE.Matrix4().makeScale(s, h, w / 2)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)), n = s > 2 ? 12 : 8;
      for (let i = 0; i < n; i++) p.add(new THREE.SphereGeometry(1, s > 5 ? 4 : 2, s > 5 ? 22 : 14, i / n * Math.PI * 2, Math.PI * 2 / n).applyMatrix4(q), i % 2 ? CREAM : c, x, y, z);
      if (w > 10) for (const [a, b, yy, o] of [[0.14, h * 0.9, h * 0.62, 0], [0.14, h * 0.9, -h * 0.62, 0], [s * 0.9, 0.14, 0, s * 0.62], [s * 0.9, 0.14, 0, -s * 0.62]]) put(tone(c, 0.8), a, b, w * 0.14, o, yy, w * 0.4);
      for (const k of [-0.5, 0, 0.5]) { const r = Math.sqrt(1 - k * k) * 1.012, t = new THREE.TorusGeometry(1, 0.012, 5, s > 5 ? 40 : 20).applyMatrix4(new THREE.Matrix4().makeRotationY(rot).multiply(new THREE.Matrix4().makeScale(s * r, h * r, 4))); p.add(t, BARK, x + si * k * w / 2, y, z + co * k * w / 2); }
      break;
    }
    case 'pilz': {
      // Hut oben flach zum Laufen, am Rand rund. y = Oberkante, h = Stiel
      const t = Math.min(1.5, 0.35 + s * 0.24), cap = [[s * 0.3, -t * 0.62], [s * 0.8, -t], [s * 0.95, -t * 0.86], [s * 1.02, -t * 0.55], [s, -t * 0.25], [s * 0.94, -t * 0.07], [s * 0.84, 0], [0, 0]].map(([a, b]) => new THREE.Vector2(a, b)), n = s > 3 ? 32 : 18, a = x * 1.7 + z;
      p.add(new THREE.LatheGeometry(cap, n), c, x, y, z); p.cyl(0xe9dcc8, s * 0.2, s * 0.3, h - t * 0.5, x, y - t * 0.5 - (h - t * 0.5) / 2, z); p.cyl(0xd8c6b4, s * 0.42, s * 0.3, 0.12, x, y - t - Math.min(1, h * 0.22), z);
      for (let i = 0; i < (s > 3 ? 11 : 6); i++) { const q = a + i * 2.4, o = s * 0.86 * Math.sqrt((i + 0.4) / (s > 3 ? 11 : 6)), r = s * (0.07 + (i * 7 % 4) * 0.022); p.add(new THREE.CylinderGeometry(r * 0.9, r, 0.05, 12), 0xfff2e2, x + Math.sin(q) * Math.min(o, s * 0.8 - r), y + 0.012, z + Math.cos(q) * Math.min(o, s * 0.8 - r)); }
      // Unter dem Hut leuchten die Lamellen
      for (let i = 0; i < (s > 3 ? 20 : 12); i++) { const q = i / (s > 3 ? 20 : 12) * Math.PI * 2 + a, g = new THREE.BoxGeometry(0.05 + s * 0.02, 0.05, s * 0.48); g.rotateX(0.38 * t / s * 2); lit.add(g, tone(c, 1.25), x + Math.sin(q) * s * 0.56, y - t * 0.84, z + Math.cos(q) * s * 0.56, 0, q, 0); }
      break;
    }
    default: return false;
  }
  return true;
}
