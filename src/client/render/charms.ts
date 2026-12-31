import * as THREE from 'three';
import { Parts } from './geo';
import type { Fit } from './guns';

/** Anhänger. Der Ursprung ist die Öse an der Waffe, die Figur hängt darunter. Reihenfolge wie CHARMS in kits.ts. */
const X = Math.PI / 2, STEEL = 0x7b868c, BLACK = 0x15181b, RED = 0xd8281e, GOLD = 0xc9962f, WHITE = 0xf2f4f5;
const Y = -0.05;
const lamp = (p: Parts, f: () => unknown) => { p.stuff = [-1, 0.5]; f(); p.stuff = null; };
const ball = (p: Parts, c: number, r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => p.add(new THREE.SphereGeometry(r, 14, 10), c, x, y, z, 0, 0, 0, sx, sy, sz);
/** Umriss mit Dicke, von beiden Seiten zu sehen */
const plate = (p: Parts, c: number, pts: [number, number][], d: number) => { const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))); return p.add(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.0016, bevelThickness: 0.0016, bevelSegments: 1 }), c, -d / 2, Y, 0, 0, X, 0); };
const charm = (f: (p: Parts) => void) => (): Fit => {
  // kleiner Bolzen zum Gehäuse, damit die Figur daneben hängt und nicht darin steckt
  const p = new Parts(); p.cyl(STEEL, 0.0026, 0.0026, 0.026, 0.011, 0.002, 0, 0, 0, X, 8).add(new THREE.TorusGeometry(0.0055, 0.0014, 6, 14), STEEL, 0, -0.003, 0, 0, X, 0);
  for (let i = 0; i < 2; i++) p.add(new THREE.TorusGeometry(0.0036, 0.0011, 5, 10), STEEL, 0, -0.012 - i * 0.0062, 0, 0, i % 2 ? X : 0, 0, 1, 1.25, 1);
  f(p); return { geo: p.build() };
};
const eyes = (p: Parts, y: number, x: number, z: number, r = 0.0028) => { for (const k of [-1, 1]) for (const s of [-1, 1]) ball(p, BLACK, r, s * x, y, k * z); };

export const CHARM_SHAPES: (() => Fit)[] = [
  // Würfel
  charm((p) => { p.box(RED, 0.034, 0.034, 0.034, 0, Y, 0); const dot = (x: number, y: number, z: number) => ball(p, WHITE, 0.0036, x, Y + y, z); const o = 0.0085; for (const s of [-1, 1]) { for (const a of [-1, 1]) for (const b of [-1, 1]) dot(s * 0.0165, a * o, b * o); dot(s * 0.0165, 0, 0); for (const a of [-1, 0, 1]) dot(a * o, a * o, s * 0.0165); } dot(0, 0.0165, 0); }),
  // Stern
  charm((p) => { plate(p, 0xf8c81c, Array.from({ length: 10 }, (_, i): [number, number] => { const w = i / 10 * Math.PI * 2 + X, r = i % 2 ? 0.011 : 0.025; return [Math.cos(w) * r, Math.sin(w) * r]; }), 0.009); }),
  // Herz
  charm((p) => { plate(p, 0xe8284a, Array.from({ length: 28 }, (_, i): [number, number] => { const t = i / 28 * Math.PI * 2; return [Math.sin(t) ** 3 * 0.022, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * 0.00135]; }), 0.012); }),
  // Donut
  charm((p) => { p.add(new THREE.TorusGeometry(0.0155, 0.0082, 10, 24), 0xc98a4a, 0, Y, 0, 0, X, 0); for (const s of [-1, 1]) { p.add(new THREE.TorusGeometry(0.0155, 0.0076, 10, 24), 0xf0479c, s * 0.0018, Y, 0, 0, X, 0); for (let i = 0; i < 9; i++) { const w = i * 0.698 + s, r = 0.0155 + (i % 3 - 1) * 0.003; p.box([WHITE, 0xf8c81c, 0x5bb8f0][i % 3], 0.002, 0.0018, 0.005, s * 0.0092, Y + Math.sin(w) * r, Math.cos(w) * r, i, 0, 0); } } }),
  // Pilz
  charm((p) => { p.cyl(0xf0e4c8, 0.008, 0.011, 0.024, 0, Y - 0.012, 0, 0, 0, 0, 14); p.add(new THREE.SphereGeometry(0.022, 18, 10, 0, Math.PI * 2, 0, X), RED, 0, Y - 0.002, 0).cyl(0xf0e4c8, 0.021, 0.016, 0.003, 0, Y - 0.003, 0, 0, 0, 0, 18); for (let i = 0; i < 6; i++) { const w = i / 6 * Math.PI * 2; ball(p, WHITE, 0.0042, Math.cos(w) * 0.017, Y + 0.0095, Math.sin(w) * 0.017); } ball(p, WHITE, 0.0045, 0, Y + 0.0185, 0); }),
  // Kaktus im Topf
  charm((p) => { p.cyl(0xb5603a, 0.013, 0.0095, 0.016, 0, Y - 0.018, 0, 0, 0, 0, 14).cyl(0xb5603a, 0.0145, 0.0145, 0.004, 0, Y - 0.0095, 0, 0, 0, 0, 14); const g = 0x35a441; p.add(new THREE.CapsuleGeometry(0.0085, 0.022, 4, 12), g, 0, Y + 0.004, 0); for (const k of [-1, 1]) p.add(new THREE.CapsuleGeometry(0.0042, 0.009, 4, 8), g, 0, Y + 0.004 + k * 0.004, k * 0.0125, k * X, 0, 0).add(new THREE.CapsuleGeometry(0.0042, 0.008, 4, 8), g, 0, Y + 0.009 + k * 0.004, k * 0.0175); ball(p, 0xf0479c, 0.005, 0, Y + 0.024, 0); }),
  // Geist
  charm((p) => { p.add(new THREE.CapsuleGeometry(0.0165, 0.014, 6, 18), WHITE, 0, Y + 0.002, 0); for (let i = 0; i < 5; i++) { const w = i / 5 * Math.PI * 2; ball(p, WHITE, 0.0072, Math.cos(w) * 0.0105, Y - 0.018, Math.sin(w) * 0.0105); } for (const s of [-1, 1]) for (const k of [-1, 1]) ball(p, BLACK, 0.0038, s * 0.0142, Y + 0.008, k * 0.0065, 1, 1.4, 1); for (const s of [-1, 1]) ball(p, BLACK, 0.0032, s * 0.0162, Y - 0.002, 0, 0.7, 1.3, 1); }),
  // Rakete
  charm((p) => { p.cyl(WHITE, 0.0105, 0.0105, 0.026, 0, Y - 0.002, 0, 0, 0, 0, 16).cyl(RED, 0.0005, 0.0105, 0.016, 0, Y + 0.019, 0, 0, 0, 0, 16).cyl(STEEL, 0.007, 0.0095, 0.006, 0, Y - 0.018, 0, 0, 0, 0, 14); for (let i = 0; i < 4; i++) { const w = i * X; p.box(RED, i % 2 ? 0.013 : 0.003, 0.015, i % 2 ? 0.003 : 0.013, Math.sin(w) * 0.0125, Y - 0.013, Math.cos(w) * 0.0125); } for (const s of [-1, 1]) p.cyl(0x5bb8f0, 0.0046, 0.0046, 0.002, s * 0.0104, Y + 0.004, 0, 0, 0, X, 12); lamp(p, () => p.cyl(0xffa030, 0.0065, 0.0008, 0.014, 0, Y - 0.028, 0, 0, 0, 0, 10)); }),
  // Totenkopf
  charm((p) => { const b = 0xe9e4d4; ball(p, b, 0.0185, 0, Y + 0.004, 0, 1, 0.95, 1.05).box(b, 0.02, 0.013, 0.018, 0, Y - 0.014, 0); eyes(p, Y + 0.003, 0.0155, 0.0068, 0.0052); for (const s of [-1, 1]) { ball(p, BLACK, 0.0024, s * 0.0178, Y - 0.0045, 0); for (const z of [-0.0045, 0, 0.0045]) p.box(BLACK, 0.001, 0.008, 0.0012, s * 0.0102, Y - 0.0155, z); } }),
  // Krone
  charm((p) => { p.cyl(GOLD, 0.019, 0.017, 0.012, 0, Y - 0.01, 0, 0, 0, 0, 20).cyl(0x7c1220, 0.0165, 0.0165, 0.013, 0, Y - 0.009, 0, 0, 0, 0, 16); for (let i = 0; i < 6; i++) { const w = i / 6 * Math.PI * 2, x = Math.cos(w) * 0.0175, z = Math.sin(w) * 0.0175; p.cyl(GOLD, 0.0006, 0.0065, 0.02, x, Y + 0.005, z, 0, 0, 0, 8); ball(p, GOLD, 0.003, x, Y + 0.016, z); ball(p, i % 2 ? RED : 0x1f5fd0, 0.0032, Math.cos(w + 0.5) * 0.0185, Y - 0.01, Math.sin(w + 0.5) * 0.0185); } }),
  // Ente
  charm((p) => { const y = 0xffd11f; ball(p, y, 0.0165, 0, Y - 0.008, 0.002, 0.88, 0.8, 1.2); ball(p, y, 0.0112, 0, Y + 0.0105, -0.009); p.box(0xf5761a, 0.0095, 0.0035, 0.0095, 0, Y + 0.0085, -0.022); ball(p, y, 0.007, 0, Y - 0.001, 0.021, 0.8, 0.8, 1); for (const s of [-1, 1]) { ball(p, BLACK, 0.0021, s * 0.0088, Y + 0.0135, -0.0145); ball(p, 0xeeb80c, 0.0095, s * 0.0118, Y - 0.006, 0.005, 0.5, 0.7, 1.15); } }),
  // Edelstein
  charm((p) => { p.stuff = [0.6, 0.06]; p.cyl(0x8fe6ff, 0.011, 0.02, 0.009, 0, Y + 0.0095, 0, 0, 0, 0, 8).cyl(0x4fc4f2, 0.02, 0.0004, 0.025, 0, Y - 0.0075, 0, 0, 0, 0, 8); p.stuff = null; }),
];
