import * as THREE from 'three';
import type { Solid, World } from '../../shared/collision';
import type { MapDef } from '../../shared/maps';
import { rng } from '../../shared/math';
import type { Parts } from './geo';

const ZINC = 0x7b868c, STONE = 0xcdbfa4, DARK = 0x26343a;
const tone = (c: number, f: number) => new THREE.Color(c).multiplyScalar(f).getHex();

/** Senkrechte Seite eines Quaders: Mitte unten, Richtung entlang der Wand und von ihr weg */
interface Side { x: number; z: number; ax: number; az: number; nx: number; nz: number; l: number }
const sides = (s: Solid): Side[] => { const X = s.x1 - s.x0, Z = s.z1 - s.z0, x = (s.x0 + s.x1) / 2, z = (s.z0 + s.z1) / 2; return [{ x, z: s.z1, ax: 1, az: 0, nx: 0, nz: 1, l: X }, { x, z: s.z0, ax: -1, az: 0, nx: 0, nz: -1, l: X }, { x: s.x1, z, ax: 0, az: -1, nx: 1, nz: 0, l: Z }, { x: s.x0, z, ax: 0, az: 1, nx: -1, nz: 0, l: Z }]; };

/**
 * Feine Bauteile aus echter Geometrie: Ecksteine, Zahnfries, Regenrohre, Kistenstreben, Containertüren, Schraubenköpfe,
 * Kantenschutz, Geröll. Alles ragt höchstens ein paar Zentimeter heraus, deshalb braucht es keine Kollision, und alles
 * liegt in Feldern, von denen nur die im Bild gezeichnet werden.
 */
export function details(map: MapDef, w: World, level: 1 | 2, p: Parts, /** Kleinkram, der nur aus der Nähe gezeichnet wird */ tiny: Parts) {
  const snow = !!map.look.snow, floor = map.killY < -5 ? map.killY : -0.1, limit = level === 2 ? 130000 : 45000; // Ecken
  const open = (x: number, y: number, z: number) => { for (const o of w.near(x, z, x, z)) if (x > o.x0 - 1e-3 && x < o.x1 + 1e-3 && y > o.y0 - 1e-3 && y < o.y1 + 1e-3 && z > o.z0 - 1e-3 && z < o.z1 + 1e-3) return false; return true; };
  /** Platz vor der Wand an der Stelle q und Höhe y? */
  const free = (a: Side, q: number, y: number, o = 0.1) => open(a.x + a.ax * q + a.nx * o, y, a.z + a.az * q + a.nz * o);
  /** Quader an der Wand: entlang, hoch, tief; an der Stelle q, Höhe y, o vor der Wand */
  const put = (a: Side, c: number, l: number, h: number, d: number, q: number, y: number, o: number, tilt = 0, to = p) => to.add(new THREE.BoxGeometry(l, h, d), c, a.x + a.ax * q + a.nx * o, y, a.z + a.az * q + a.nz * o, 0, Math.atan2(a.nx, a.nz), tilt);
  const knob = (a: Side, c: number, r: number, q: number, y: number, o: number) => tiny.add(new THREE.CylinderGeometry(r * 0.8, r, 0.03, 6, 1).rotateX(Math.PI / 2), c, a.x + a.ax * q + a.nx * o, y, a.z + a.az * q + a.nz * o, 0, Math.atan2(a.nx, a.nz), 0);
  /** Hängt dort schon ein Fenster, Schild oder Licht? */
  const busy = (a: Side, q: number, r: number) => { const x = a.x + a.ax * q, z = a.z + a.az * q; return map.decor.some((d) => { const m = r + (d.w ?? (d.kind === 'sign' ? (d.s ?? 1) * 7 : 1.6)) / 2; return Math.abs((d.x - x) * a.nx + (d.z - z) * a.nz) < 1.2 && Math.abs((d.x - x) * a.ax + (d.z - z) * a.az) < m; }); };
  const before = p.count, full = () => p.count - before > limit;

  for (const s of map.solids) {
    if (s.clip || s.ramp !== undefined || full()) continue; const h = s.y1 - s.y0, X = s.x1 - s.x0, Z = s.z1 - s.z0, r = rng(Math.round(Math.abs(s.x0 * 37 + s.z0 * 91 + s.y1 * 7)) + 3), low = Math.max(s.y0, floor), H = s.y1 - low;
    const wall = s.mat === 'putz' || s.mat === 'ziegel';
    if (wall && H > 2.6 && X > 0.8 && Z > 0.8) {
      // Ecksteine, abwechselnd lang und kurz, nur an freien Außenecken
      const c = s.mat === 'putz' ? STONE : tone(s.color, 0.72);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const x = sx > 0 ? s.x1 : s.x0, z = sz > 0 ? s.z1 : s.z0; if (Math.abs(x) > map.area[0] + 1 || Math.abs(z) > map.area[1] + 1) continue;
        for (let y = low + 0.52, i = 0; y < Math.min(s.y1 - 0.4, low + 14); y += 0.44, i++) { const a = i % 2 ? 0.46 : 0.26, b = i % 2 ? 0.26 : 0.46; if (!open(x + sx * 0.12, y, z + sz * 0.12) || !open(x + sx * 0.12, y, z - sz * 0.3) || !open(x - sx * 0.3, y, z + sz * 0.12)) continue; p.add(new THREE.BoxGeometry(a, 0.4, b), tone(c, 0.9 + r() * 0.18), x - sx * (a / 2 - 0.035), y, z - sz * (b / 2 - 0.035)); }
      }
      for (const a of sides(s)) {
        if (a.l < 2) continue;
        // Regenrohr mit Schellen
        if (a.l > 5 && !snow) { const q = (r() - 0.5) * (a.l - 2.5); if (!busy(a, q, 0.5) && free(a, q, low + 1) && free(a, q, s.y1 - 0.6) && free(a, q, low + H * 0.5)) { const px = a.x + a.ax * q + a.nx * 0.1, pz = a.z + a.az * q + a.nz * 0.1; p.add(new THREE.CylinderGeometry(0.055, 0.055, H - 0.35, 8, 1), ZINC, px, low + (H - 0.35) / 2 + 0.05, pz); put(a, ZINC, 0.24, 0.2, 0.2, q, s.y1 - 0.36, 0.1); for (let y = low + 0.9; y < s.y1 - 0.6; y += 1.9) put(a, DARK, 0.17, 0.05, 0.16, q, y, 0.08); } }
        if (level < 2 || H < 3.4) continue;
        // Zahnfries unter dem Gesims
        const n = Math.min(160, Math.floor(a.l / 0.46)); for (let i = 0; i < n; i++) { const q = ((i + 0.5) / n - 0.5) * a.l; if (free(a, q, s.y1 - 0.3)) put(a, STONE, 0.17, 0.15, 0.13, q, s.y1 - 0.275, 0.02, 0, tiny); }
      }
    } else if (s.mat === 'holz' && h >= 1 && h <= 3.2 && X >= 1 && Z >= 1 && X <= 5 && Z <= 5) {
      // Strebe quer über jede freie Seite, dazu Nägel
      const c = tone(s.color, 0.62); for (const a of sides(s)) { if (!free(a, 0, s.y0 + h / 2, 0.06)) continue; const L = a.l - 0.24, K = h - 0.24, k = Math.atan2(K, L) * (r() < 0.5 ? 1 : -1); put(a, c, Math.hypot(L, K) - 0.1, 0.13, 0.035, 0, s.y0 + h / 2, 0.016, k); if (level > 1) for (const q of [-1, 1]) for (const y of [0.07, h - 0.07]) for (const o of [0.03, 0.09]) knob(a, ZINC, 0.014, q * (a.l / 2 - o), s.y0 + y, 0.05); }
    } else if (s.mat === 'blech' && h >= 2.2 && h <= 3.4 && Math.min(X, Z) >= 2 && Math.min(X, Z) <= 3.6 && Math.max(X, Z) >= 5) {
      // Container: Flügeltür mit Riegelstangen an den Stirnseiten, Eckbeschläge
      const c = tone(s.color, 0.75);
      for (const a of sides(s)) { if (a.l > 3.7 || !free(a, 0, s.y0 + h / 2)) continue; put(a, DARK, 0.04, h - 0.4, 0.03, 0, s.y0 + h / 2, 0.01); for (const q of [-0.72, -0.26, 0.26, 0.72]) { const u = q * a.l * 0.5; put(a, ZINC, 0.045, h - 0.36, 0.045, u, s.y0 + h / 2, 0.045); for (const y of [0.3, 0.5, h - 0.3]) put(a, c, 0.14, 0.09, 0.07, u, s.y0 + y, 0.04); if (Math.abs(q) < 0.5) { put(a, ZINC, 0.34, 0.05, 0.05, u + Math.sign(q) * 0.13, s.y0 + 1.1, 0.07); } } if (level > 1) for (const q of [-1, 1]) for (let i = 0; i < 4; i++) put(a, c, 0.1, 0.16, 0.06, q * (a.l / 2 - 0.08), s.y0 + 0.4 + i * (h - 0.8) / 3, 0.05); }
      for (const x of [s.x0, s.x1]) for (const z of [s.z0, s.z1]) for (const y of [s.y0 + 0.09, s.y1 - 0.07]) p.add(new THREE.BoxGeometry(0.17, 0.16, 0.17), DARK, x, y, z);
    } else if (s.mat === 'stahl' && level > 1 && H > 0.15) {
      // Schrauben an Trägern und Platten
      for (const a of sides(s)) { if (a.l < 1.2) { if (H > 2) for (let y = low + 0.3; y < Math.min(s.y1, low + 9); y += 0.9) if (free(a, 0, y)) for (const q of [-0.28, 0.28]) knob(a, DARK, 0.03, q * a.l, y, 0.012); continue; } const n = Math.min(60, Math.round(a.l / 0.6)); for (let i = 0; i < n; i++) { const q = ((i + 0.5) / n - 0.5) * a.l, y = s.y1 - Math.min(0.1, h / 2); if (free(a, q, y)) knob(a, DARK, 0.024, q, y, s.y1 - s.y0 < 0.7 ? 0.045 : 0.012); } }
    } else if (s.mat === 'beton' && H > 0.45 && H < 4.5 && Math.min(X, Z) > 1.4) {
      // Kantenschutz aus Stahl an Podesten und Rampenköpfen
      for (const a of sides(s)) { if (a.l < 1.4) continue; const n = Math.max(1, Math.round(a.l / 2)), d = a.l / n; for (let i = 0; i < n; i++) { const q = (i + 0.5) * d - a.l / 2; if (!free(a, q, s.y1 - 0.05) || !free(a, q - d * 0.4, s.y1 - 0.05) || !free(a, q + d * 0.4, s.y1 - 0.05) || !open(a.x + a.ax * q - a.nx * 0.05, s.y1 + 0.05, a.z + a.az * q - a.nz * 0.05)) continue; put(a, 0x5a636a, d - 0.03, 0.075, 0.085, q, s.y1 - 0.0325, -0.034); if (level > 1) for (const k of [-0.32, 0.32]) knob(a, ZINC, 0.016, q + k * d, s.y1 - 0.035, 0.014); } }
    }
  }
  scree(map, w, level, tiny);
}

/** Lose Steinchen am Fuß der Wände und verstreut auf rauen Böden */
function scree(map: MapDef, w: World, level: 1 | 2, p: Parts) {
  const ROUGH: Record<string, [number, number]> = { pflaster: [1, 0.05], sand: [1.5, 0.1], fels: [1.5, 0.11], gras: [0.5, 0.08], beton: [0.5, 0.04] }, floors = map.solids.filter((s) => !s.clip && s.ramp === undefined && ROUGH[s.mat] && (s.x1 - s.x0) * (s.z1 - s.z0) > 20 && s.y1 > map.killY + 1); if (!floors.length || map.look.clean || map.look.planet) return;
  const r = rng(5150), was = p.stuff; p.stuff = [0, 0.95]; const area = floors.map((s) => (s.x1 - s.x0) * (s.z1 - s.z0)), sum = area.reduce((a, b) => a + b, 0), want = level === 2 ? 900 : 260;
  for (let i = 0, t = 0; i < want && t < want * 4; t++) {
    let k = r() * sum, f = 0; while (f < floors.length - 1 && (k -= area[f]) > 0) f++; const s = floors[f], [much, size] = ROUGH[s.mat]; if (r() > much / 1.5) continue;
    const x = s.x0 + r() * (s.x1 - s.x0), z = s.z0 + r() * (s.z1 - s.z0), y = s.y1; if (Math.abs(w.floor(x, y + 0.3, z, 0.02) - y) > 0.02) continue;
    // In Ecken sammelt sich mehr als auf freier Strecke
    const near = w.near(x - 0.7, z - 0.7, x + 0.7, z + 0.7).length > 1; if (!near && r() < 0.72) continue; i++;
    const q = size * (0.35 + r() * r() * 1.1), c = new THREE.Color(s.color).lerp(new THREE.Color(0x8a8378), 0.45).multiplyScalar(0.6 + r() * 0.5).getHex(); p.add(new THREE.IcosahedronGeometry(1, 0), c, x, y + q * 0.25, z, r() * 3, r() * 3, r() * 3, q, q * (0.5 + r() * 0.3), q * (0.7 + r() * 0.5));
  }
  p.stuff = was;
}
