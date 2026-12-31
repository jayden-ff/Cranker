import * as THREE from 'three';
import { clearFighters, gloves } from './fighter';
import { gearShape, Parts } from './geo';

const INK = 0x1d2b30, CREAM = 0xefe3c8, BRASS = 0xc9962f, STEEL = 0x7b868c, RED = 0xc8371f, PETROL = 0x1f5f66, WOOD = 0x9a6638, MUSTARD = 0xdd9d26, GREEN = 0x2f7d4f, CORK = 0xcfa06a, X = Math.PI / 2;

/** Waffen zeigen nach -z, Griff liegt im Ursprung. */
const gunMakers: (() => Parts)[] = [
  // Taktgeber: Gehäuse mit seitlichem Zahnrad
  () => new Parts().box(PETROL, 0.09, 0.13, 0.5, 0, 0.06, -0.12).box(CREAM, 0.095, 0.03, 0.42, 0, 0.115, -0.12).cyl(STEEL, 0.022, 0.022, 0.42, 0, 0.075, -0.55, Math.PI / 2).cyl(INK, 0.034, 0.034, 0.09, 0, 0.075, -0.74, Math.PI / 2)
    .add(gearShape(0.085, 9, 0.03), BRASS, 0.065, 0.05, -0.18, 0, Math.PI / 2).box(INK, 0.06, 0.2, 0.08, 0, -0.08, -0.2, 0.25).box(INK, 0.05, 0.15, 0.06, 0, -0.07, 0.05, -0.3).box(WOOD, 0.07, 0.11, 0.22, 0, 0.03, 0.22).box(INK, 0.02, 0.05, 0.02, 0, 0.155, -0.34).box(INK, 0.05, 0.03, 0.03, 0, 0.145, 0.05),
  // Surrer: runder Propellerkopf
  () => new Parts().box(RED, 0.08, 0.12, 0.3, 0, 0.05, -0.06).cyl(CREAM, 0.085, 0.085, 0.08, 0, 0.06, -0.26, Math.PI / 2, 0, 0, 16).cyl(INK, 0.06, 0.06, 0.09, 0, 0.06, -0.265, Math.PI / 2).cyl(STEEL, 0.018, 0.018, 0.2, -0.025, 0.06, -0.38, Math.PI / 2).cyl(STEEL, 0.018, 0.018, 0.2, 0.025, 0.06, -0.38, Math.PI / 2)
    .box(INK, 0.045, 0.15, 0.06, 0, -0.07, 0.03, -0.25).box(BRASS, 0.05, 0.24, 0.05, 0, -0.1, -0.13).box(INK, 0.02, 0.04, 0.02, 0, 0.135, -0.05).box(STEEL, 0.02, 0.02, 0.2, 0, 0.08, 0.18),
  // Nadel: lang und dünn, große Linse
  () => new Parts().box(WOOD, 0.07, 0.1, 0.62, 0, 0.03, 0).cyl(STEEL, 0.016, 0.022, 0.85, 0, 0.09, -0.66, Math.PI / 2).cyl(BRASS, 0.03, 0.016, 0.07, 0, 0.09, -1.08, Math.PI / 2).cyl(INK, 0.035, 0.035, 0.28, 0, 0.175, -0.08, Math.PI / 2).cyl(BRASS, 0.055, 0.04, 0.07, 0, 0.175, -0.24, Math.PI / 2).cyl(PETROL, 0.045, 0.045, 0.012, 0, 0.175, -0.278, Math.PI / 2)
    .box(INK, 0.05, 0.15, 0.06, 0, -0.07, 0.1, -0.35).box(CREAM, 0.075, 0.13, 0.18, 0, 0.0, 0.34).cyl(BRASS, 0.012, 0.012, 0.1, 0.07, 0.08, 0.04, 0, 0, Math.PI / 2),
  // Streuer: Trichter
  () => new Parts().box(WOOD, 0.08, 0.1, 0.24, 0, 0.0, 0.2).box(PETROL, 0.09, 0.13, 0.26, 0, 0.05, -0.04).cyl(BRASS, 0.04, 0.035, 0.34, 0, 0.07, -0.32, Math.PI / 2).cyl(BRASS, 0.035, 0.1, 0.16, 0, 0.07, -0.55, Math.PI / 2, 0, 0, 16).cyl(INK, 0.085, 0.085, 0.01, 0, 0.07, -0.631, Math.PI / 2, 0, 0, 16).box(WOOD, 0.085, 0.07, 0.16, 0, 0.005, -0.32).box(INK, 0.05, 0.14, 0.06, 0, -0.07, 0.06, -0.35),
  // Nietenwerfer: dickes Rohr mit Trommel
  () => new Parts().cyl(CREAM, 0.075, 0.075, 0.5, 0, 0.09, -0.32, Math.PI / 2, 0, 0, 14).cyl(RED, 0.09, 0.09, 0.07, 0, 0.09, -0.56, Math.PI / 2, 0, 0, 14).cyl(INK, 0.06, 0.06, 0.01, 0, 0.09, -0.6, Math.PI / 2).cyl(PETROL, 0.12, 0.12, 0.16, 0, 0.04, -0.06, Math.PI / 2, 0, 0, 8).cyl(BRASS, 0.05, 0.05, 0.18, 0, 0.04, -0.06, Math.PI / 2).box(INK, 0.05, 0.16, 0.06, 0, -0.1, 0.09, -0.3).box(WOOD, 0.08, 0.1, 0.2, 0, 0.04, 0.2).box(INK, 0.04, 0.12, 0.05, 0, -0.04, -0.34),
  // Bolzer: kleine Kurbelpistole
  () => new Parts().box(CREAM, 0.06, 0.09, 0.24, 0, 0.05, -0.08).cyl(STEEL, 0.018, 0.018, 0.1, 0, 0.06, -0.24, Math.PI / 2).box(RED, 0.05, 0.14, 0.065, 0, -0.05, 0.02, -0.25).cyl(BRASS, 0.01, 0.01, 0.08, 0.06, 0.05, 0, 0, 0, Math.PI / 2).cyl(BRASS, 0.01, 0.01, 0.07, 0.1, 0.08, 0).box(INK, 0.015, 0.025, 0.02, 0, 0.105, -0.17),
  // Dreiklang: drei Orgelpfeifen in Stufen
  () => { const p = new Parts().box(MUSTARD, 0.1, 0.12, 0.42, 0, 0.05, -0.08).box(CREAM, 0.105, 0.025, 0.36, 0, 0.09, -0.08).box(WOOD, 0.07, 0.1, 0.22, 0, 0.02, 0.23); grip(p, 0.05); p.box(INK, 0.045, 0.17, 0.07, 0, -0.07, -0.14, 0.1); [0.26, 0.34, 0.42].forEach((l, i) => p.cyl(BRASS, 0.018, 0.018, l, -0.034 + i * 0.034, 0.075, -0.28 - l / 2, X)); return p.box(INK, 0.02, 0.04, 0.02, 0, 0.13, -0.24).box(INK, 0.05, 0.03, 0.03, 0, 0.125, 0.06); },
  // Kaffeemühle: Trichter oben, Kurbel an der Seite
  () => grip(new Parts().box(WOOD, 0.15, 0.17, 0.3, 0, 0.03, -0.08).box(BRASS, 0.16, 0.02, 0.31, 0, 0.11, -0.08).cyl(BRASS, 0.1, 0.05, 0.1, 0, 0.17, -0.1, 0, 0, 0, 14).cyl(INK, 0.09, 0.09, 0.012, 0, 0.217, -0.1, 0, 0, 0, 14).cyl(STEEL, 0.045, 0.045, 0.3, 0, 0.05, -0.38, X).cyl(INK, 0.055, 0.055, 0.05, 0, 0.05, -0.53, X).cyl(STEEL, 0.012, 0.012, 0.08, 0.11, 0.05, -0.06, 0, 0, X).box(STEEL, 0.015, 0.14, 0.02, 0.15, 0.1, -0.06).cyl(RED, 0.022, 0.022, 0.06, 0.18, 0.165, -0.06, 0, 0, X).box(INK, 0.03, 0.12, 0.04, 0, -0.1, -0.3), 0.1),
  // Doppelkolben: zwei dicke kurze Rohre mit Kolbenringen
  () => { const p = grip(new Parts().box(WOOD, 0.09, 0.11, 0.24, 0, 0, 0.17, -0.15).box(RED, 0.15, 0.1, 0.14, 0, 0.06, -0.03), 0.06); for (const x of [-0.04, 0.04]) { p.cyl(STEEL, 0.037, 0.037, 0.36, x, 0.075, -0.27, X).cyl(INK, 0.028, 0.028, 0.01, x, 0.075, -0.452, X); for (const z of [-0.16, -0.21, -0.43]) p.cyl(BRASS, 0.043, 0.043, 0.018, x, 0.075, z, X); } return p; },
  // Pendel: schlanker Kasten, darunter schwingt die Pendelscheibe
  () => grip(new Parts().box(WOOD, 0.07, 0.11, 0.5, 0, 0.04, -0.05).cyl(STEEL, 0.018, 0.02, 0.46, 0, 0.07, -0.52, X).cyl(BRASS, 0.026, 0.026, 0.05, 0, 0.07, -0.74, X).box(BRASS, 0.012, 0.16, 0.012, 0, -0.08, -0.2).cyl(BRASS, 0.055, 0.055, 0.02, 0, -0.16, -0.2, 0, 0, X, 16).cyl(CREAM, 0.05, 0.05, 0.02, 0.04, 0.05, -0.1, 0, 0, X, 16).box(INK, 0.003, 0.035, 0.008, 0.052, 0.062, -0.1).cyl(INK, 0.026, 0.026, 0.16, 0, 0.135, -0.04, X).box(WOOD, 0.065, 0.12, 0.16, 0, 0, 0.28), 0.1),
  // Funkenspritzer: Schleifscheibe im Schutzblech
  () => grip(new Parts().box(PETROL, 0.09, 0.12, 0.26, 0, 0.04, -0.02).cyl(STEEL, 0.13, 0.13, 0.03, 0, 0.05, -0.29, 0, 0, X, 20).cyl(BRASS, 0.04, 0.04, 0.05, 0, 0.05, -0.29, 0, 0, X).box(MUSTARD, 0.07, 0.03, 0.24, 0, 0.17, -0.25, 0.25).box(MUSTARD, 0.06, 0.12, 0.03, 0, 0.1, -0.13).cyl(INK, 0.04, 0.04, 0.14, 0, -0.02, -0.12, 0, 0, X), 0.05),
  // Murmelschleuder: Glaskugel-Magazin über einer Rinne
  () => { const p = grip(new Parts().box(WOOD, 0.08, 0.07, 0.6, 0, 0.02, -0.2).box(CREAM, 0.018, 0.05, 0.6, -0.036, 0.075, -0.2).box(CREAM, 0.018, 0.05, 0.6, 0.036, 0.075, -0.2).box(RED, 0.1, 0.06, 0.05, 0, 0.05, -0.46), 0.05); [0x3aa6a6, 0xe3a72f, 0xb03a5b, 0x2a78b5].forEach((c, i) => p.add(new THREE.SphereGeometry(0.032, 10, 8), c, 0, 0.085, -0.38 + i * 0.075)); return p.box(WOOD, 0.07, 0.1, 0.16, 0, 0, 0.17); },
  // Weckerwerfer: Abschussbecher mit Wecker vorne drin
  () => grip(new Parts().cyl(PETROL, 0.085, 0.07, 0.34, 0, 0.06, -0.24, -X, 0, 0, 16).cyl(BRASS, 0.095, 0.095, 0.035, 0, 0.06, -0.4, X, 0, 0, 16).cyl(CREAM, 0.07, 0.07, 0.02, 0, 0.06, -0.415, X, 0, 0, 16).box(INK, 0.008, 0.045, 0.006, 0, 0.08, -0.428).box(INK, 0.035, 0.008, 0.006, 0.014, 0.06, -0.428).add(new THREE.SphereGeometry(0.03, 8, 6), RED, -0.045, 0.155, -0.38).add(new THREE.SphereGeometry(0.03, 8, 6), RED, 0.045, 0.155, -0.38).box(WOOD, 0.08, 0.1, 0.26, 0, 0.03, 0.08), 0.05),
  // Dampfhammer: Kessel mit breitem Kolbenkopf
  () => grip(new Parts().cyl(RED, 0.085, 0.085, 0.24, 0, 0.05, -0.06, X, 0, 0, 14).cyl(BRASS, 0.09, 0.09, 0.03, 0, 0.05, -0.02, X, 0, 0, 14).cyl(STEEL, 0.035, 0.035, 0.18, 0, 0.05, -0.27, X).box(STEEL, 0.19, 0.17, 0.1, 0, 0.05, -0.4).box(INK, 0.2, 0.18, 0.025, 0, 0.05, -0.44).cyl(BRASS, 0.015, 0.015, 0.09, 0.03, 0.16, -0.08).cyl(CREAM, 0.03, 0.03, 0.015, -0.03, 0.145, 0.02, 0.6), 0.07),
  // Zwilling: zwei schmale Läufe übereinander
  () => { const p = new Parts().box(PETROL, 0.055, 0.13, 0.18, 0, 0.04, -0.03).box(CREAM, 0.06, 0.02, 0.18, 0, 0.045, -0.03); for (const y of [0.015, 0.085]) p.cyl(STEEL, 0.017, 0.017, 0.22, 0, y, -0.22, X).cyl(BRASS, 0.023, 0.023, 0.03, 0, y, -0.32, X); return p.box(WOOD, 0.05, 0.15, 0.065, 0, -0.07, 0.03, -0.25).box(INK, 0.015, 0.025, 0.02, 0, 0.115, -0.3); },
  // Korkenknaller: Flaschenhals mit Korken
  () => new Parts().cyl(GREEN, 0.03, 0.065, 0.16, 0, 0.06, -0.22, -X, 0, 0, 14).cyl(GREEN, 0.065, 0.065, 0.16, 0, 0.06, -0.06, X, 0, 0, 14).cyl(BRASS, 0.034, 0.034, 0.02, 0, 0.06, -0.3, X).cyl(CORK, 0.03, 0.024, 0.06, 0, 0.06, -0.335, -X).box(CREAM, 0.135, 0.07, 0.1, 0, 0.06, -0.06).box(WOOD, 0.05, 0.15, 0.065, 0, -0.07, 0.03, -0.25),
  // Drahtspule: Kupferringe um einen Glasstab
  () => { const p = grip(new Parts().box(INK, 0.09, 0.12, 0.28, 0, 0.04, 0.02).cyl(0xbfe6ea, 0.018, 0.018, 0.56, 0, 0.07, -0.4, X), 0.08); for (let i = 0; i < 7; i++) p.add(new THREE.TorusGeometry(0.05 - i * 0.003, 0.011, 6, 14), 0xc06a35, 0, 0.07, -0.18 - i * 0.065); return p.add(new THREE.SphereGeometry(0.04, 10, 8), BRASS, 0, 0.07, -0.69).box(PETROL, 0.095, 0.06, 0.16, 0, 0.06, 0.04).box(WOOD, 0.07, 0.11, 0.16, 0, 0.02, 0.23); },
  // Stanze: klobiger Presskopf
  () => grip(new Parts().box(STEEL, 0.12, 0.16, 0.36, 0, 0.05, -0.1).box(MUSTARD, 0.125, 0.05, 0.3, 0, 0.08, -0.1).box(STEEL, 0.08, 0.08, 0.2, 0, 0.06, -0.37).box(INK, 0.1, 0.1, 0.05, 0, 0.06, -0.49).box(INK, 0.07, 0.2, 0.1, 0, -0.1, -0.16, 0.15).box(WOOD, 0.08, 0.12, 0.2, 0, 0.02, 0.18).box(INK, 0.02, 0.04, 0.02, 0, 0.15, -0.24), 0.05),
  // Brummkreisel: Kreisel sitzt auf der Startschiene
  () => grip(new Parts().box(CREAM, 0.07, 0.08, 0.44, 0, 0.01, -0.12).cyl(RED, 0.09, 0.02, 0.07, 0, 0.1, -0.26, 0, 0, 0, 16).cyl(MUSTARD, 0.09, 0.09, 0.02, 0, 0.145, -0.26, 0, 0, 0, 16).cyl(PETROL, 0.03, 0.08, 0.05, 0, 0.18, -0.26, 0, 0, 0, 16).cyl(WOOD, 0.01, 0.01, 0.06, 0, 0.23, -0.26).box(STEEL, 0.02, 0.06, 0.2, -0.05, 0.05, -0.36).box(STEEL, 0.02, 0.06, 0.2, 0.05, 0.05, -0.36).box(WOOD, 0.07, 0.1, 0.18, 0, 0, 0.18), 0.05),
  // Schraubenschlüssel: großer Maulschlüssel, schräg gehalten
  () => new Parts().box(STEEL, 0.05, 0.028, 0.5, 0, 0.03, -0.2).box(RED, 0.056, 0.034, 0.2, 0, 0.03, 0.0).cyl(STEEL, 0.075, 0.075, 0.034, 0, 0.03, -0.47, 0, 0, 0, 6).box(STEEL, 0.045, 0.034, 0.12, -0.05, 0.03, -0.55, 0, 0.2, 0).box(STEEL, 0.045, 0.034, 0.12, 0.05, 0.03, -0.55, 0, -0.2, 0).cyl(BRASS, 0.02, 0.02, 0.045, 0, 0.03, -0.47),
];
/** Griff unter dem Gehäuse */
function grip(p: Parts, z: number) { return p.box(INK, 0.05, 0.15, 0.06, 0, -0.08, z, -0.3); }
const gunCache = new Map<number, THREE.BufferGeometry>();
export function gunGeometry(id: number) { let g = gunCache.get(id); if (!g) gunCache.set(id, (g = gunMakers[id]().build())); return g; }
export const MUZZLE = [0.79, 0.49, 1.12, 0.64, 0.61, 0.3, 0.72, 0.56, 0.47, 0.78, 0.42, 0.52, 0.44, 0.46, 0.34, 0.37, 0.74, 0.53, 0.42, 0.6];

/** Nach einem Wechsel der Formqualität neu bauen lassen */
export function clearShapes() { gunCache.clear(); clearFighters(); }

/** Mündungsfeuer: gezackter Stern, dazu eine Flamme nach vorn */
function flare() {
  const p: number[] = [], n = 7; let r = 0.13;
  for (let i = 0; i < n; i++) { const w = i / n * Math.PI * 2, b = 0.32; r = [0.17, 0.1, 0.14, 0.09, 0.16, 0.11, 0.12][i]; p.push(0, 0, 0, Math.cos(w - b) * 0.035, Math.sin(w - b) * 0.035, 0, Math.cos(w) * r, Math.sin(w) * r, 0, 0, 0, 0, Math.cos(w) * r, Math.sin(w) * r, 0, Math.cos(w + b) * 0.035, Math.sin(w + b) * 0.035, 0); }
  for (let i = 0; i < 3; i++) { const w = i / 3 * Math.PI, x = Math.cos(w) * 0.035, y = Math.sin(w) * 0.035; p.push(x, y, 0, -x, -y, 0, 0, 0, -0.3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); return g;
}

/** Waffe in der eigenen Hand. Klein und nah an der Kamera, damit sie nie in Wänden steckt. */
export class ViewModel {
  root = new THREE.Group(); private gun: THREE.Mesh; private flash: THREE.Mesh; private hands: THREE.Mesh;
  private weapon = -1; private kick = 0; private kv = 0; private lean = 0; private lv = 0; private heat = 0; private last = 0; private draw = 0; private bob = 0; private sx = 0; private sy = 0; private aim = 0; private flashT = 0; private tilt = 0; private drop = 0; private swing = 0;
  /** Ärmel in der eigenen Spielerfarbe */
  set sleeve(c: number) { if (c === this.color) return; this.color = c; this.hands.geometry.dispose(); this.hands.geometry = gloves(c); }
  private color = 0x3aa6a6;
  constructor(mat: THREE.Material, handMat: THREE.Material) {
    this.gun = new THREE.Mesh(gunGeometry(0), mat);
    this.hands = new THREE.Mesh(gloves(this.color), handMat);
    this.flash = new THREE.Mesh(flare(), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2, 0.8), side: THREE.DoubleSide }));
    this.gun.add(this.hands, this.flash); this.root.add(this.gun); this.root.scale.setScalar(0.3); this.gun.scale.setScalar(0.8);
    this.root.traverse((o) => { o.castShadow = false; o.frustumCulled = false; });
  }
  /** Rückstoß gibt der Feder einen Stoß; sie schnellt über die Ruhelage hinaus zurück. glow 0..1 = Mündungsfeuer, heat 0..1 = Serie */
  shot(k: number, melee = false, glow = 1, heat = 0) {
    if (melee) { this.swing = 1; return; }
    this.kv = Math.min(62, this.kv + 20 + k * 640); this.lv += (Math.random() < 0.5 ? -1 : 1) * (5 + k * 160); this.flashT = glow > 0 ? 0.045 : 0; this.heat = heat;
    // Mit der Serie wird die Flamme heller und blauer
    this.flash.userData.s = 1.5 * (0.6 + Math.min(1, k / 0.05) * 0.8) * (0.4 + 0.6 * glow); (this.flash.material as THREE.MeshBasicMaterial).color.setRGB(3 - heat * 1.6, 2 + heat * 0.2, 0.8 + heat * 2.4).multiplyScalar(0.4 + 0.6 * glow);
  }
  update(dt: number, o: { weapon: number; aim: boolean; speed: number; grounded: boolean; sliding: boolean; reload: number; dx: number; dy: number; vy: number; visible: boolean; scoped: boolean }) {
    if (o.weapon !== this.weapon) { this.weapon = o.weapon; this.gun.geometry = gunGeometry(o.weapon); this.draw = 1; this.flash.position.set(0, 0.075, -MUZZLE[o.weapon]); }
    const k = Math.min(1, dt * 14);
    this.draw = Math.max(0, this.draw - dt * 6);
    for (let t = Math.min(dt, 0.1); t > 0; t -= 0.008) { const h = Math.min(t, 0.008); this.kv += (-1150 * this.kick - 38 * this.kv) * h; this.kick += this.kv * h; this.lv += (-900 * this.lean - 30 * this.lv) * h; this.lean += this.lv * h; }
    // Magazin rastet ein: kleiner Ruck
    if (this.last > 0 && o.reload === 0 && this.draw === 0) { this.kv += 16; this.lv -= 12; } this.last = o.reload; this.aim += ((o.aim ? 1 : 0) - this.aim) * k;
    this.sx += (-o.dx * 0.0009 - this.sx) * k; this.sy += (o.dy * 0.0009 - this.sy) * k; this.tilt += ((o.sliding ? 1 : 0) - this.tilt) * Math.min(1, dt * 9); this.drop += (Math.max(-1, Math.min(1, o.vy * 0.06)) - this.drop) * Math.min(1, dt * 9);
    if (o.grounded && !o.sliding) this.bob += dt * Math.min(12, o.speed) * 1.25;
    const run = Math.min(1, o.speed / 8) * (o.grounded && !o.sliding ? 1 : 0.15) * (1 - this.aim * 0.85), a = this.aim, r = o.reload > 0 ? Math.sin(Math.min(1, o.reload) * Math.PI) : 0;
    const sight = [0.14, 0.128, 0.14, 0.12, 0.16, 0.1, 0.115, 0.2, 0.11, 0.13, 0.17, 0.12, 0.15, 0.13, 0.11, 0.11, 0.12, 0.145, 0.2, 0.05][o.weapon];
    this.gun.position.set(0.27 * (1 - a) + Math.cos(this.bob) * 0.012 * run + this.sx, -0.25 * (1 - a) - sight * a - Math.abs(Math.sin(this.bob)) * 0.018 * run + this.sy - this.draw * 0.35 - r * 0.12 - this.drop * 0.03 * (1 - a), -0.6 + 0.12 * a + this.kick * 0.07);
    this.gun.rotation.set(this.kick * 0.09 * (1 - a * 0.6) - this.draw * 0.9 - r * 0.5, this.sx * 2, this.tilt * 0.45 * (1 - a) + r * 0.7 + this.lean * 0.1 * (1 - a * 0.7));
    if (this.swing > 0) { this.swing = Math.max(0, this.swing - dt * 3.2); const h = Math.sin(this.swing * Math.PI); this.gun.rotation.y += h * 1.1; this.gun.rotation.z += h * 0.8; this.gun.position.x -= h * 0.28; this.gun.position.z -= h * 0.12; }
    this.flashT -= dt; this.flash.visible = this.flashT > 0; if (this.flash.visible) { this.flash.rotation.z = Math.random() * 6; this.flash.scale.setScalar((this.flash.userData.s ?? 1) * (0.8 + Math.random() * 0.5) * (1 - a * 0.45)); }
    this.root.visible = o.visible && !o.scoped;
  }
}
