import * as THREE from 'three';
import type { Mat } from '../../shared/collision';
import { pixels, type Pixels } from './surfaces';
import Painter from './surfaces.worker?worker&inline';

export { fbm } from './surfaces';
export interface Surface { map: THREE.Texture; normal: THREE.Texture | null; rough: THREE.Texture | null }

// Die Oberflächen entstehen neben dem Spiel auf den freien Prozessorkernen, sonst steht das Fenster auf Ultra sekundenlang
let crew: Worker[] | null = null, turn = 0, ids = 0; const open = new Map<number, (p: Pixels) => void>(); let idle = 0;
function paint(mat: Mat, size: number, detail: boolean): Promise<Pixels> {
  clearTimeout(idle);
  try {
    crew ??= Array.from({ length: Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)) }, () => { const w = new Painter(); w.onmessage = (e) => { open.get(e.data.id)?.(e.data.p); open.delete(e.data.id); if (!open.size) idle = window.setTimeout(() => { crew?.forEach((c) => c.terminate()); crew = null; }, 5000); }; return w; });
    const id = ++ids, w = crew[turn++ % crew.length];
    return new Promise((ok) => { open.set(id, ok); w.addEventListener('error', () => { if (open.delete(id)) ok(pixels(mat, size, detail)); }); w.postMessage({ id, mat, size, detail }); });
  } catch { return Promise.resolve(pixels(mat, size, detail)); }
}
let jobs: Promise<unknown>[] = [];
/** Fertig, sobald alle seit dem letzten Aufruf bestellten Oberflächen da sind */
export function painted(each: () => void = () => {}) { const j = jobs; jobs = []; for (const p of j) void p.then(each); return { n: j.length, all: Promise.all(j) }; }

export function makeSurface(mat: Mat, size: number, detail: boolean, aniso: number): Surface {
  const tex = (srgb: boolean) => {
    const t = new THREE.DataTexture(null, size, size);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = false;
    return t;
  };
  const map = tex(true), normal = detail ? tex(false) : null, rough = detail ? tex(false) : null;
  const fill = (t: THREE.DataTexture | null, d: Uint8Array | null) => { if (t && d) { t.image = { data: d as Uint8Array<ArrayBuffer>, width: size, height: size }; t.needsUpdate = true; } };
  jobs.push(paint(mat, size, detail).then((p) => { fill(map, p.col); fill(normal, p.nm); fill(rough, p.ro); }));
  return { map, normal, rough };
}
