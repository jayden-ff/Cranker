import * as THREE from 'three';
import { fit as fitted, partOf, skinOf, Slot } from '../../shared/kits';
import { WEAPONS } from '../../shared/weapons';
import { Parts } from './geo';

/** Ein Aufsatz mit dem Ursprung an seinem Platz. eye = Höhe der Ziellinie über der Schiene, len = so viel länger wird der Lauf */
export interface Fit { geo: THREE.BufferGeometry; eye?: number; len?: number }
export interface Kit { key: string; optic?: Fit; muzzle?: Fit; under?: Fit; mag?: Fit; skin: number }

const BLACK = 0x23272b, METAL = 0x5a636a, STEEL = 0x7b868c, RUBBER = 0x1d2b30, LENS = 0x2a4b54, X = Math.PI / 2, RED = 0xff2a2a, GREEN = 0x4dff7a;
/** Alles in f leuchtet */
const glow = (p: Parts, f: (p: Parts) => unknown) => { p.stuff = [-1, 0.5]; f(p); p.stuff = null; return p; };
const ring = (p: Parts, c: number, r: number, t: number, x: number, y: number, z: number, seg = 24) => p.add(new THREE.TorusGeometry(r, t, 8, seg), c, x, y, z);
/** Klemme auf der Schiene */
const clamp = (p: Parts, len: number, z = 0) => p.box(BLACK, 0.042, 0.014, len, 0, 0.007, z).box(METAL, 0.05, 0.009, len * 0.3, 0, 0.008, z - len * 0.25).box(METAL, 0.05, 0.009, len * 0.3, 0, 0.008, z + len * 0.25).cyl(STEEL, 0.006, 0.006, 0.056, 0, 0.008, z - len * 0.25, 0, 0, X);

const OPTIC: (() => Fit)[] = [
  // Rotpunkt: kurzes offenes Rohr, der Punkt schwebt in der Mitte
  () => {
    const p = clamp(new Parts(), 0.07), y = 0.044; p.box(BLACK, 0.02, 0.014, 0.05, 0, 0.018, 0);
    for (const z of [-0.036, -0.018, 0, 0.018, 0.036]) ring(p, Math.abs(z) > 0.03 ? METAL : BLACK, 0.0235, 0.0052, 0, y, z, 28);
    for (let i = 0; i < 12; i++) { const w = i / 12 * Math.PI * 2; p.box(BLACK, 0.0128, 0.004, 0.072, Math.sin(w) * 0.0255, y + Math.cos(w) * 0.0255, 0, 0, 0, -w); }
    p.cyl(METAL, 0.009, 0.009, 0.014, 0.034, y, 0, 0, 0, X).cyl(METAL, 0.008, 0.008, 0.01, 0, y + 0.032, 0);
    glow(p, () => p.add(new THREE.SphereGeometry(0.0021, 8, 6), RED, 0, y, -0.02)); return { geo: p.build(), eye: y };
  },
  // Holovisier: breiter Rahmen mit Ring und Punkt
  () => {
    const p = clamp(new Parts(), 0.1), y = 0.047; p.box(BLACK, 0.046, 0.022, 0.1, 0, 0.016, 0.004).box(METAL, 0.02, 0.006, 0.04, 0, 0.029, 0.03);
    for (const x of [-1, 1]) p.box(BLACK, 0.006, 0.052, 0.03, x * 0.029, y + 0.002, -0.026).box(METAL, 0.004, 0.018, 0.016, x * 0.033, y + 0.004, -0.024);
    p.box(BLACK, 0.064, 0.006, 0.034, 0, y + 0.03, -0.026).box(RUBBER, 0.012, 0.008, 0.012, 0.016, 0.028, 0.036).box(RUBBER, 0.012, 0.008, 0.012, -0.016, 0.028, 0.036);
    glow(p, () => { ring(p, GREEN, 0.0098, 0.00062, 0, y, -0.026, 32); p.add(new THREE.SphereGeometry(0.0013, 8, 6), GREEN, 0, y, -0.026); }); return { geo: p.build(), eye: y };
  },
  // Zielfernrohr
  () => {
    const p = clamp(new Parts(), 0.13), y = 0.056, r = 0.019; for (const z of [-0.045, 0.045]) p.box(METAL, 0.018, 0.03, 0.02, 0, 0.026, z).cyl(METAL, r * 1.2, r * 1.2, 0.02, 0, y, z, X, 0, 0, 18);
    p.cyl(BLACK, r, r, 0.17, 0, y, 0, X, 0, 0, 18).cyl(BLACK, r * 1.6, r * 1.05, 0.06, 0, y, -0.11, X, 0, 0, 20).cyl(METAL, r * 1.64, r * 1.64, 0.008, 0, y, -0.138, X, 0, 0, 20).cyl(LENS, r * 1.45, r * 1.45, 0.004, 0, y, -0.1425, X, 0, 0, 20);
    p.cyl(BLACK, r * 1.05, r * 1.35, 0.05, 0, y, 0.105, X, 0, 0, 20).cyl(RUBBER, r * 1.38, r * 1.38, 0.012, 0, y, 0.128, X, 0, 0, 20).cyl(LENS, r * 1.15, r * 1.15, 0.004, 0, y, 0.135, X, 0, 0, 20).cyl(METAL, 0.011, 0.011, 0.022, 0, y + r + 0.008, 0).cyl(METAL, 0.011, 0.011, 0.022, r + 0.008, y, 0, 0, 0, X);
    return { geo: p.build(), eye: y };
  },
];
const MUZZLES: (() => Fit)[] = [
  // Mündungsbremse: Kammern mit seitlichen Schlitzen
  () => { const p = new Parts().cyl(METAL, 0.02, 0.02, 0.022, 0, 0, -0.005, X, 0, 0, 16).cyl(BLACK, 0.017, 0.017, 0.08, 0, 0, -0.05, X, 0, 0, 14); for (const z of [-0.022, -0.045, -0.068, -0.09]) p.box(METAL, 0.052, 0.034, 0.009, 0, 0, z); p.box(METAL, 0.04, 0.007, 0.074, 0, 0.0175, -0.055).box(METAL, 0.04, 0.007, 0.074, 0, -0.0175, -0.055).cyl(RUBBER, 0.01, 0.01, 0.002, 0, 0, -0.0955, X); return { geo: p.build(), len: 0.09 }; },
  // Schalldämpfer
  () => { const p = new Parts().cyl(METAL, 0.021, 0.021, 0.02, 0, 0, -0.005, X, 0, 0, 16).cyl(BLACK, 0.028, 0.028, 0.2, 0, 0, -0.115, X, 0, 0, 22).cyl(BLACK, 0.024, 0.028, 0.012, 0, 0, -0.22, X, 0, 0, 22).cyl(RUBBER, 0.011, 0.011, 0.002, 0, 0, -0.2265, X); for (const z of [-0.035, -0.05, -0.065, -0.195]) p.cyl(METAL, 0.0288, 0.0288, 0.005, 0, 0, z, X, 0, 0, 22); return { geo: p.build(), len: 0.22 }; },
  // Langer Lauf
  () => { const p = new Parts().cyl(METAL, 0.021, 0.021, 0.03, 0, 0, -0.008, X, 0, 0, 16).cyl(METAL, 0.015, 0.015, 0.2, 0, 0, -0.1, X, 0, 0, 16).cyl(BLACK, 0.021, 0.021, 0.036, 0, 0, -0.19, X, 0, 0, 16).cyl(RUBBER, 0.01, 0.01, 0.002, 0, 0, -0.2085, X); for (let i = 0; i < 4; i++) p.cyl(BLACK, 0.0175, 0.0175, 0.008, 0, 0, -0.05 - i * 0.026, X, 0, 0, 16); return { geo: p.build(), len: 0.2 }; },
];
const MAGS: (() => Fit)[] = [
  // Großes Magazin: Verlängerung nach unten
  () => { const p = new Parts().box(BLACK, 0.044, 0.075, 0.08, 0, -0.026, 0).box(METAL, 0.05, 0.012, 0.086, 0, -0.066, 0); for (const y of [-0.012, -0.03, -0.048]) p.box(METAL, 0.047, 0.005, 0.06, 0, y, 0); return { geo: p.build() }; },
  // Schnelles Magazin: Zuglasche zum schnellen Greifen
  () => { const p = new Parts().box(0xdd9d26, 0.046, 0.024, 0.08, 0, 0.004, 0).box(RUBBER, 0.03, 0.01, 0.06, 0, -0.036, 0); for (const z of [-0.026, 0.026]) p.box(RUBBER, 0.03, 0.036, 0.009, 0, -0.022, z); return { geo: p.build() }; },
];
const UNDER: (() => Fit)[] = [
  // Frontgriff
  () => { const p = new Parts().box(BLACK, 0.042, 0.016, 0.07, 0, -0.004, 0).cyl(RUBBER, 0.02, 0.0165, 0.1, 0, -0.06, 0, 0, 0, 0, 16).cyl(BLACK, 0.022, 0.02, 0.012, 0, -0.114, 0, 0, 0, 0, 16); for (const y of [-0.035, -0.055, -0.075, -0.095]) p.cyl(BLACK, 0.0205, 0.0205, 0.005, 0, y, 0, 0, 0, 0, 16); return { geo: p.build() }; },
  // Laser: kleiner Kasten mit leuchtender Linse
  () => { const p = new Parts().box(BLACK, 0.038, 0.034, 0.09, 0, -0.016, 0).box(METAL, 0.042, 0.007, 0.05, 0, -0.012, 0.01).cyl(METAL, 0.012, 0.012, 0.012, 0, -0.018, -0.049, X, 0, 0, 14); glow(p, () => p.cyl(RED, 0.0075, 0.0075, 0.004, 0, -0.018, -0.056, X).box(RED, 0.04, 0.004, 0.012, 0, -0.024, 0.02)); return { geo: p.build() }; },
  // Leichter Griff: schräger, offener Rahmen
  () => { const p = new Parts().box(BLACK, 0.034, 0.01, 0.13, 0, -0.004, 0).box(RUBBER, 0.028, 0.012, 0.118, 0, -0.038, -0.006, -0.42).box(BLACK, 0.026, 0.055, 0.012, 0, -0.034, 0.052, 0.2); for (const z of [-0.028, 0.004]) p.box(METAL, 0.012, 0.024 + (z + 0.028) * 0.5, 0.007, 0, -0.018, z); return { geo: p.build() }; },
];

const cache = new Map<string, Kit>();
/** Aus der Zahl vom Server die Formen: gleiche Zusammenstellungen teilen sich alles */
export function kitShapes(id: number, n: number): Kit {
  const w = WEAPONS[id], mods = fitted(w, n) === w ? 0 : n >> 6, key = `${id}.${mods}.${skinOf(n)}`; let k = cache.get(key); if (k) return k;
  const get = (list: (() => Fit)[], slot: number) => (mods ? list[partOf(n, slot) - 1]?.() : undefined);
  k = { key, optic: get(OPTIC, Slot.OPTIC), muzzle: get(MUZZLES, Slot.MUZZLE), mag: get(MAGS, Slot.MAG), under: get(UNDER, Slot.GRIP), skin: skinOf(n) }; cache.set(key, k); return k;
}
/** Nach einem Wechsel der Formqualität neu bauen lassen */
export function clearKits() { cache.clear(); }
