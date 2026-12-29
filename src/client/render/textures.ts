import * as THREE from 'three';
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

/** [Helligkeit 0..1.2, Höhe 0..1, Rauheit 0..1] an der Stelle u,v (0..1, kachelbar, 4 m groß) */
type Fn = (u: number, v: number) => [number, number, number];

const makers: Record<Mat, () => Fn> = {
  putz() {
    const a = noise(1, 6), b = noise(2, 24), c = noise(3, 90);
    return (u, v) => { const s = a(u, v) * 0.6 + b(u, v) * 0.4, g = c(u, v); return [0.9 + (s - 0.5) * 0.16 + (g - 0.5) * 0.07, 0.5 + (g - 0.5) * 0.35, 0.92]; };
  },
  ziegel() {
    const n = noise(5, 80), r = rng(9), tone = Float32Array.from({ length: 16 * 8 }, () => r());
    return (u, v) => {
      const row = Math.floor(v * 16), x = (u * 8 + (row % 2) * 0.5) % 8, fx = x % 1, fy = (v * 16) % 1;
      const m = Math.min(step(0, 0.05, fx) * step(1, 0.95, fx), step(0, 0.12, fy) * step(1, 0.88, fy));
      const t = tone[row * 8 + Math.floor(x)], g = n(u, v);
      return [m > 0.5 ? 0.78 + t * 0.32 + (g - 0.5) * 0.18 : 1.12 + (g - 0.5) * 0.15, m * 0.8 + g * 0.2, 0.88];
    };
  },
  beton() {
    const a = noise(11, 5), b = noise(12, 30), c = noise(13, 110);
    return (u, v) => {
      const fx = (u * 2) % 1, fy = (v * 2) % 1, j = Math.min(step(0, 0.012, fx) * step(1, 0.988, fx), step(0, 0.012, fy) * step(1, 0.988, fy));
      const s = a(u, v) * 0.5 + b(u, v) * 0.35 + c(u, v) * 0.15;
      return [(0.84 + s * 0.28) * (0.72 + 0.28 * j), j * 0.8 + c(u, v) * 0.15, 0.9 - a(u, v) * 0.15];
    };
  },
  blech() {
    const a = noise(21, 8), b = noise(22, 60), c = noise(23, 120);
    return (u, v) => {
      const w = 0.5 + 0.5 * Math.cos(u * Math.PI * 2 * 12), rib = step(0.2, 0.75, w);
      const chip = step(0.8, 0.86, a(u, v) * 0.55 + b(u, v) * 0.45), g = c(u, v);
      return [(0.92 + rib * 0.1 + (g - 0.5) * 0.04) * (1 - chip * 0.45), rib * 0.8 - chip * 0.08, 0.3 + chip * 0.45 + a(u, v) * 0.15];
    };
  },
  stahl() {
    const b = noise(32, 50), a = noise(31, 7);
    return (u, v) => {
      const x = u * 10, y = v * 10, cx = x % 1 - 0.5, cy = y % 1 - 0.5, odd = (Math.floor(x) + Math.floor(y)) % 2;
      const p = odd ? cx + cy : cx - cy, q = odd ? cx - cy : cx + cy, d = step(1, 0.7, Math.hypot(p * 2.1, q * 8));
      return [0.84 + d * 0.22 + (b(u, v) - 0.5) * 0.14 + (a(u, v) - 0.5) * 0.12, d, 0.42 + a(u, v) * 0.25];
    };
  },
  holz() {
    const a = noise(41, 64), b = noise(42, 8), r = rng(43), tone = Float32Array.from({ length: 8 }, () => r()), off = Float32Array.from({ length: 8 }, () => r());
    return (u, v) => {
      const i = Math.floor(v * 8), f = (v * 8) % 1, gap = step(0, 0.05, f) * step(1, 0.95, f), e = (u + off[i]) % 1, cut = step(0, 0.006, e) * step(1, 0.994, e);
      const grain = a(u * 0.125 + off[i], v), wave = b(u, v);
      return [(0.76 + tone[i] * 0.22 + (grain - 0.5) * 0.24 + (wave - 0.5) * 0.08) * (0.45 + 0.55 * gap * cut), gap * cut * 0.8 + grain * 0.2, 0.8];
    };
  },
  pflaster() {
    const n = noise(51, 70), d = noise(52, 6), r = rng(53), tone = Float32Array.from({ length: 12 * 8 }, () => r());
    return (u, v) => {
      const row = Math.floor(v * 12), x = (u * 8 + (row % 2) * 0.5) % 8, fx = Math.abs((x % 1) - 0.5) * 2, fy = Math.abs(((v * 12) % 1) - 0.5) * 2;
      const e = Math.pow(Math.pow(fx, 5) + Math.pow(fy, 5), 0.2), dome = step(1, 0.72, e);
      return [(0.72 + tone[row * 8 + Math.floor(x)] * 0.24 + (n(u, v) - 0.5) * 0.12 + (d(u, v) - 0.5) * 0.14) * (0.58 + 0.42 * dome), dome * 0.9 + n(u, v) * 0.1, 0.85 - dome * 0.12];
    };
  },
  sand() {
    const a = noise(61, 5), b = noise(62, 22), c = noise(63, 120);
    return (u, v) => { const w = 0.5 + 0.5 * Math.sin((v * 14 + a(u, v) * 2.4) * Math.PI * 2), g = c(u, v); return [0.88 + (b(u, v) - 0.5) * 0.14 + w * 0.07 + (g - 0.5) * 0.1, w * 0.45 + g * 0.3, 0.97]; };
  },
  fels() {
    const a = noise(71, 4), b = noise(72, 16), c = noise(73, 70);
    return (u, v) => {
      const y = v * 7 + a(u, v) * 1.3 + b(u, v) * 0.25, l = Math.floor(y), f = y - l, t = Math.sin((((l % 7) + 7) % 7) * 2.4) * 0.5 + 0.5, g = c(u, v);
      return [0.74 + t * 0.26 + (g - 0.5) * 0.16 - step(0.12, 0, f) * 0.2, step(0, 0.25, f) * 0.6 + b(u, v) * 0.3 + g * 0.1, 0.94];
    };
  },
  gras() { const a = noise(81, 10), b = noise(82, 120); return (u, v) => [0.75 + a(u, v) * 0.25 + (b(u, v) - 0.5) * 0.35, b(u, v), 1]; },
  leucht() { return () => [1, 0.5, 0.6]; },
};

export interface Surface { map: THREE.Texture; normal: THREE.Texture | null; rough: THREE.Texture | null }

export function makeSurface(mat: Mat, size: number, detail: boolean, aniso: number): Surface {
  const f = makers[mat](), n = size * size, col = new Uint8Array(n * 4), h = new Float32Array(n), ro = detail ? new Uint8Array(n * 4) : null;
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    const [l, he, r] = f(x / size, y / size), c = Math.min(255, Math.max(0, l * 212));
    col[i * 4] = col[i * 4 + 1] = col[i * 4 + 2] = c; col[i * 4 + 3] = 255; h[i] = he;
    if (ro) { ro[i * 4] = 255; ro[i * 4 + 1] = r * 255; ro[i * 4 + 2] = 0; ro[i * 4 + 3] = 255; }
  }
  const tex = (d: Uint8Array, srgb: boolean) => {
    const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, size, size);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
    return t;
  };
  let normal: THREE.Texture | null = null;
  if (detail) {
    const nm = new Uint8Array(n * 4), k = size / 110;
    for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
      const dx = (h[y * size + ((x + 1) % size)] - h[y * size + ((x - 1 + size) % size)]) * k, dy = (h[((y + 1) % size) * size + x] - h[((y - 1 + size) % size) * size + x]) * k;
      const l = 1 / Math.hypot(dx, dy, 1);
      nm[i * 4] = (-dx * l * 0.5 + 0.5) * 255; nm[i * 4 + 1] = (-dy * l * 0.5 + 0.5) * 255; nm[i * 4 + 2] = (l * 0.5 + 0.5) * 255; nm[i * 4 + 3] = 255;
    }
    normal = tex(nm, false);
  }
  return { map: tex(col, true), normal, rough: ro ? tex(ro, false) : null };
}
