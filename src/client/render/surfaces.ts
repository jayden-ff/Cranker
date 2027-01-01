import type { Mat } from '../../shared/collision';
import { rng } from '../../shared/math';

/** Alle Oberflächen werden im Browser berechnet. Kein Download, keine fremden Texturen. */

const smooth = (t: number) => t * t * (3 - 2 * t);
const step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return smooth(t); };

function noise(seed: number, period: number) {
  const r = rng(seed), g = new Float32Array(period * period).map(() => r());
  return (u: number, v: number) => {
    const x = u * period, y = v * period, xi = Math.floor(x), yi = Math.floor(y), fx = smooth(x - xi), fy = smooth(y - yi);
    const x0 = ((xi % period) + period) % period, x1 = (x0 + 1) % period, y0 = (((yi % period) + period) % period) * period, y1 = (y0 + period) % (period * period);
    const a = g[y0 + x0] + (g[y0 + x1] - g[y0 + x0]) * fx, b = g[y1 + x0] + (g[y1 + x1] - g[y1 + x0]) * fx;
    return a + (b - a) * fy;
  };
}

/** Mehrere Rauschlagen übereinander, jede doppelt so fein. */
export function fbm(seed: number, period: number, oct: number) {
  const l = Array.from({ length: oct }, (_, i) => noise(seed * 7 + i, period << i)); let sum = 0; for (let i = 0; i < oct; i++) sum += 0.55 ** i;
  return (u: number, v: number) => { let a = 1, s = 0; for (const n of l) { s += n(u, v) * a; a *= 0.55; } return s / sum; };
}

/** [Helligkeit 0..1.2, Höhe 0..1, Rauheit 0..1, Tönung rot, grün, blau um 1, Metall 0..1] an der Stelle u,v (0..1, kachelbar, 4 m groß) */
type Fn = (u: number, v: number) => [number, number, number, number?, number?, number?, number?];

const makers: Record<Mat, () => Fn> = {
  putz() {
    const a = fbm(1, 5, 4), b = fbm(2, 24, 3), c = noise(3, 130), d = fbm(4, 7, 5);
    return (u, v) => { const s = a(u, v) * 0.6 + b(u, v) * 0.4, // verbogenes Raster, sonst sieht man aus der Nähe lauter Klötzchen
      g = c(u + (b(v, u) - 0.5) * 0.02, v + (b(v + 0.37, u + 0.61) - 0.5) * 0.02), crack = step(0.01, 0, Math.abs(d(u, v) - 0.5)) * step(0.48, 0.6, a(v, u)); return [(0.9 + (s - 0.5) * 0.3 + (g - 0.5) * 0.08) * (1 - crack * 0.4), 0.5 + (g - 0.5) * 0.3 + (b(u, v) - 0.5) * 0.7 - crack * 0.3, 0.93, 1 + (s - 0.5) * 0.14, 1, 1 - (s - 0.5) * 0.22]; };
  },
  ziegel() {
    const n = fbm(5, 40, 3), big = fbm(6, 6, 4), r = rng(9), tone = Float32Array.from({ length: 16 * 8 }, () => r());
    return (u, v) => {
      const row = Math.floor(v * 16), x = (u * 8 + (row % 2) * 0.5) % 8, fx = x % 1, fy = (v * 16) % 1;
      const m = Math.min(step(0, 0.05, fx) * step(1, 0.95, fx), step(0, 0.12, fy) * step(1, 0.88, fy));
      const t = tone[row * 8 + Math.floor(x)], g = n(u, v);
      const chip = step(0.62, 0.7, big(u, v) * 0.5 + g * 0.5) * 0.5;
      return [(m > 0.5 ? 0.62 + t * t * 0.5 + (g - 0.5) * 0.35 - chip * 0.25 : 1.0 + (g - 0.5) * 0.3) * (0.85 + big(u, v) * 0.3), m * (0.8 - chip * 0.4) + g * 0.35, 0.9 - m * t * 0.18, ...(m > 0.5 ? [1 + (t - 0.5) * 0.14, 1 - (t - 0.5) * 0.12, 1 - (t - 0.5) * 0.34] as const : [0.84, 1.18, 1.22] as const)];
    };
  },
  beton() {
    const a = fbm(11, 5, 4), b = fbm(12, 24, 3), c = noise(13, 150), d = fbm(14, 6, 5), pore = noise(15, 100);
    return (u, v) => {
      const fx = (u * 2) % 1, fy = (v * 2) % 1, j = Math.min(step(0, 0.012, fx) * step(1, 0.988, fx), step(0, 0.012, fy) * step(1, 0.988, fy));
      const s = a(u, v) * 0.5 + b(u, v) * 0.35 + c(u, v) * 0.15;
      const crack = step(0.012, 0, Math.abs(d(u, v) - 0.5)) * step(0.5, 0.62, a(v, u)), p = step(0.9, 0.97, pore(u, v));
      return [(0.8 + s * 0.36) * (0.6 + 0.4 * j) * (1 - crack * 0.5) * (1 - p * 0.25), j * 0.8 + b(u, v) * 0.2 + c(u, v) * 0.1 - crack * 0.4 - p * 0.25, 0.94 - a(u, v) * 0.2, 1 + (a(u, v) - 0.5) * 0.12, 1, 1 - (a(u, v) - 0.5) * 0.2];
    };
  },
  blech() {
    const a = noise(21, 8), b = noise(22, 60), c = noise(23, 120);
    return (u, v) => {
      const w = 0.5 + 0.5 * Math.cos(u * Math.PI * 2 * 12), rib = step(0.2, 0.75, w);
      const chip = step(0.8, 0.86, a(u, v) * 0.55 + b(u, v) * 0.45), g = c(u, v);
      return [(0.92 + rib * 0.1 + (g - 0.5) * 0.04) * (1 - chip * 0.45), rib * 0.8 - chip * 0.08, 0.3 + chip * 0.3 + a(u, v) * 0.15, 1, 1, 1, chip * 0.7];
    };
  },
  stahl() {
    const b = noise(32, 50), a = noise(31, 7);
    return (u, v) => {
      const x = u * 10, y = v * 10, cx = x % 1 - 0.5, cy = y % 1 - 0.5, odd = (Math.floor(x) + Math.floor(y)) % 2;
      const p = odd ? cx + cy : cx - cy, q = odd ? cx - cy : cx + cy, d = step(1, 0.7, Math.hypot(p * 2.1, q * 8));
      return [0.84 + d * 0.22 + (b(u, v) - 0.5) * 0.14 + (a(u, v) - 0.5) * 0.12, d, 0.46 + a(u, v) * 0.25 - d * 0.14, 1, 1, 1, 0.5 + d * 0.35];
    };
  },
  holz() {
    const a = fbm(41, 48, 3), b = fbm(42, 8, 3), r = rng(43), tone = Float32Array.from({ length: 8 }, () => r()), off = Float32Array.from({ length: 8 }, () => r());
    return (u, v) => {
      const i = Math.floor(v * 8), f = (v * 8) % 1, gap = step(0, 0.05, f) * step(1, 0.95, f), e = (u + off[i]) % 1, cut = step(0, 0.006, e) * step(1, 0.994, e);
      const grain = a(u * 0.125 + off[i], v), wave = b(u, v);
      return [(0.76 + tone[i] * 0.22 + (grain - 0.5) * 0.5 + (wave - 0.5) * 0.2) * (0.45 + 0.55 * gap * cut), gap * cut * 0.8 + grain * 0.45, 0.86 - grain * 0.15, 1.04 - grain * 0.06, 0.97 + tone[i] * 0.06, 0.82 + tone[i] * 0.18 + grain * 0.14];
    };
  },
  pflaster() {
    const n = fbm(51, 40, 3), d = fbm(52, 6, 4), r = rng(53), tone = Float32Array.from({ length: 12 * 8 }, () => r());
    return (u, v) => {
      const row = Math.floor(v * 12), x = (u * 8 + (row % 2) * 0.5) % 8, fx = Math.abs((x % 1) - 0.5) * 2, fy = Math.abs(((v * 12) % 1) - 0.5) * 2;
      const e = Math.pow(Math.pow(fx, 5) + Math.pow(fy, 5), 0.2), dome = step(1, 0.72, e);
      const k = tone[row * 8 + Math.floor(x)] - 0.5, moss = (1 - dome) * step(0.5, 0.66, d(u, v));
      return [(0.72 + tone[row * 8 + Math.floor(x)] * 0.24 + (n(u, v) - 0.5) * 0.34 + (d(u, v) - 0.5) * 0.2) * (0.5 + 0.5 * dome), dome * 0.85 + tone[row * 8 + Math.floor(x)] * 0.12 * dome + n(u, v) * 0.35 + moss * 0.25, 0.85 - dome * 0.2, 1 + k * 0.07 - moss * 0.16, 1 + moss * 0.05, 1 - k * 0.1 - moss * 0.3];
    };
  },
  sand() {
    const a = fbm(61, 4, 4), b = fbm(62, 16, 4), c = noise(63, 160), peb = noise(64, 90);
    return (u, v) => {
      const w = 0.5 + 0.5 * Math.sin((v * 11 + a(u, v) * 7) * Math.PI * 2), k = step(0.45, 0.65, a(v, u)), g = c(u, v), s = step(0.86, 0.95, peb(u, v));
      return [0.86 + (b(u, v) - 0.5) * 0.3 + w * k * 0.03 + (g - 0.5) * 0.12 - s * 0.22, w * k * 0.16 + b(u, v) * 0.5 + g * 0.12 + s * 0.3, 0.97 - s * 0.2, 1 - s * 0.08, 1 + (b(u, v) - 0.5) * 0.06, 1 + s * 0.22 + (0.5 - b(u, v)) * 0.24];
    };
  },
  fels() {
    // geschichteter Sandstein: weiche Bänder, Brüche und Absplitterungen statt gemalter Streifen
    const a = fbm(71, 3, 5), b = fbm(72, 8, 5), c = noise(73, 140), d = fbm(74, 5, 5);
    return (u, v) => {
      const y = v * 5 + a(u, v) * 1.6, band = 0.5 + 0.5 * Math.sin(y * Math.PI * 2), thin = 0.5 + 0.5 * Math.sin(v * 60 * Math.PI * 2 / 2 + a(u, v) * 9);
      const crack = step(0.035, 0, Math.abs(d(u, v) - 0.5)) * step(0.4, 0.6, b(v, u)), g = c(u, v), lump = b(u, v);
      return [0.8 + (band - 0.5) * 0.1 + (thin - 0.5) * 0.03 + (lump - 0.5) * 0.4 + (g - 0.5) * 0.14 - crack * 0.3, lump * 1.5 + band * 0.14 + thin * 0.02 + g * 0.08 - crack * 0.35, 0.95, 1 + (band - 0.5) * 0.06, 1, 1 - (band - 0.5) * 0.1];
    };
  },
  gras() { const a = noise(81, 10), b = noise(82, 120); return (u, v) => [0.75 + a(u, v) * 0.25 + (b(u, v) - 0.5) * 0.35, b(u, v), 1, 1 + (a(v, u) - 0.5) * 0.26, 1, 0.95 - (a(v, u) - 0.5) * 0.2]; },
  schnee() {
    const a = fbm(91, 5, 4), b = fbm(92, 20, 3), c = noise(93, 170);
    return (u, v) => { const s = a(u, v), g = c(u, v), k = step(0.94, 0.99, g); return [1.04 + (s - 0.5) * 0.14 + (g - 0.5) * 0.05 + k * 0.08, s * 0.9 + b(u, v) * 0.5 + g * 0.06, 0.82 - k * 0.5, 0.97 + s * 0.05, 0.99 + s * 0.01, 1.05 - s * 0.08]; };
  },
  eis() {
    const a = fbm(94, 4, 5), d = fbm(95, 5, 5), e = fbm(96, 9, 4);
    return (u, v) => { const k = Math.max(step(0.012, 0, Math.abs(d(u, v) - 0.5)), step(0.008, 0, Math.abs(e(u, v) - 0.5)) * 0.6), s = a(u, v); return [0.86 + (s - 0.5) * 0.4 + k * 0.3, 0.5 - k * 0.12, 0.1 + step(0.55, 0.75, s) * 0.35 + k * 0.4]; };
  },
  platte() {
    const a = fbm(101, 6, 4), r = rng(102), t = Float32Array.from({ length: 16 }, () => r());
    return (u, v) => { const row = Math.floor(v * 2), x = (u * 2) % 1, y = (v * 2) % 1, j = Math.min(step(0, 0.012, x) * step(1, 0.988, x), step(0, 0.02, y) * step(1, 0.98, y));
      const rx = Math.min(x, 1 - x) * 2, ry = Math.min(y, 1 - y), n = step(0.024, 0.014, Math.hypot(rx / 2 - 0.05, ry - 0.05)), s = a(u, v), k = t[(row * 4 + Math.floor(u * 2)) % 16];
      return [(0.52 + 0.46 * j) * (0.96 + k * 0.08) + (s - 0.5) * 0.1 - n * 0.18, j * 0.6 + n * 0.25, 0.42 + s * 0.2 + (1 - j) * 0.3, 1, 1, 1, n * 0.9]; };
  },
  kachel() {
    const a = fbm(97, 6, 4), r = rng(98), t = Float32Array.from({ length: 256 }, () => r());
    return (u, v) => { const x = (u * 16) % 1, y = (v * 16) % 1, j = Math.min(step(0, 0.05, x) * step(1, 0.95, x), step(0, 0.05, y) * step(1, 0.95, y)), k = t[Math.floor(v * 16) % 16 * 16 + Math.floor(u * 16) % 16], s = a(u, v); return [0.72 + j * (0.24 + (k - 0.5) * 0.1) + (s - 0.5) * 0.08, j * 0.7, 0.75 - j * 0.58 + s * 0.12]; };
  },
  leucht() { return () => [1, 0.5, 0.6]; },
};

/** Mittelwert über 2r + 1 Punkte entlang einer Achse, am Rand geht es auf der anderen Seite weiter */
function blur(h: Float32Array, size: number, r: number, along: number) {
  const o = new Float32Array(h.length), line = along === 1 ? size : 1, k = 1 / (2 * r + 1);
  for (let a = 0; a < size; a++) { const at = (i: number) => a * line + ((i + size) % size) * along; let s = 0; for (let i = -r; i <= r; i++) s += h[at(i)]; for (let i = 0; i < size; i++) { o[at(i)] = s * k; s += h[at(i + r + 1)] - h[at(i - r)]; } } return o;
}

export interface Pixels { col: Uint8Array; nm: Uint8Array | null; ro: Uint8Array | null }
/** Rechnet eine Oberfläche aus. Ohne three.js, damit es auch in einem Worker läuft. */
export function pixels(mat: Mat, size: number, detail: boolean): Pixels {
  const f = makers[mat](), n = size * size, col = new Uint8Array(n * 4), h = new Float32Array(n), ro = detail ? new Uint8Array(n * 4) : null;
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    const [l, he, r, tr = 1, tg = 1, tb = 1, me = 0] = f(x / size, y / size), c = Math.max(0, l * 212);
    col[i * 4] = Math.min(255, c * tr); col[i * 4 + 1] = Math.min(255, c * tg); col[i * 4 + 2] = Math.min(255, c * tb); col[i * 4 + 3] = 255; h[i] = he;
    if (ro) { ro[i * 4] = 255; ro[i * 4 + 1] = r * 255; ro[i * 4 + 2] = 0; ro[i * 4 + 3] = me * 255; }
  }
  // Höhe für das räumliche Relief: 0 ist die tiefste Fuge, 1 die Oberfläche
  if (ro) { let lo = 9, hi = -9; for (const q of h) { if (q < lo) lo = q; if (q > hi) hi = q; } const k = 255 / Math.max(1e-3, hi - lo); for (let i = 0; i < n; i++) ro[i * 4 + 2] = (h[i] - lo) * k;
    // Licht in den Vertiefungen: wo es tiefer ist als ringsum, kommt weniger an
    const near = blur(blur(h, size, Math.max(1, size >> 6), 1), size, Math.max(1, size >> 6), size), q = 1.7 / Math.max(1e-3, hi - lo); for (let i = 0; i < n; i++) ro[i * 4] = 255 * Math.max(0.3, 1 - Math.max(0, near[i] - h[i] - 0.02 * (hi - lo)) * q); }
  let nm: Uint8Array | null = null;
  if (detail) {
    nm = new Uint8Array(n * 4); const k = size / 110;
    for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
      const dx = (h[y * size + ((x + 1) % size)] - h[y * size + ((x - 1 + size) % size)]) * k, dy = (h[((y + 1) % size) * size + x] - h[((y - 1 + size) % size) * size + x]) * k;
      const l = 1 / Math.hypot(dx, dy, 1);
      nm[i * 4] = (-dx * l * 0.5 + 0.5) * 255; nm[i * 4 + 1] = (-dy * l * 0.5 + 0.5) * 255; nm[i * 4 + 2] = (l * 0.5 + 0.5) * 255; nm[i * 4 + 3] = 255;
    }
  }
  return { col, nm, ro };
}
