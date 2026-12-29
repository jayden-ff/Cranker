import * as THREE from 'three';
import { hatOf, keyOf } from '../../shared/looks';
import type { RemoteState } from '../../shared/protocol';
import { gearShape, Parts } from './geo';
import { MOVING } from './temporal';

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
export function clearShapes() { gunCache.clear(); shells.clear(); }

interface Shell { body: THREE.BufferGeometry; leg: THREE.BufferGeometry; key: THREE.BufferGeometry }
const shells = new Map<string, Shell>();

/** Aufsätze sitzen auf der Kuppel (Oberkante bei 1,78) und gehören zum Körper, kosten also keinen eigenen Zeichenaufruf. */
function hat(p: Parts, id: number, color: number): Parts {
  const Y = 1.76, ball = (r: number) => new THREE.SphereGeometry(r, 12, 8);
  switch (id) {
    case 1: p.cyl(STEEL, 0.13, 0.17, 0.2, 0, Y + 0.08, 0, 0, 0, 0, 16).cyl(STEEL, 0.18, 0.18, 0.03, 0, Y - 0.01, 0, 0, 0, 0, 16); for (let i = 0; i < 3; i++) p.cyl(INK, 0.142 + i * 0.009, 0.142 + i * 0.009, 0.012, 0, Y + 0.15 - i * 0.045, 0, 0, 0, 0, 16); return p;
    case 2: return p.cyl(BRASS, 0.035, 0.24, 0.2, 0, Y + 0.08, 0, 0, 0, 0, 18).cyl(BRASS, 0.03, 0.035, 0.18, 0, Y + 0.26, 0).cyl(BRASS, 0.25, 0.25, 0.02, 0, Y - 0.02, 0, 0, 0, 0, 18);
    case 3: return p.cyl(STEEL, 0.015, 0.015, 0.16, 0, Y + 0.08, 0).add(ball(0.045), RED, 0, Y + 0.17, 0).box(MUSTARD, 0.3, 0.014, 0.09, 0.17, Y + 0.16, 0, 0.35).box(MUSTARD, 0.3, 0.014, 0.09, -0.17, Y + 0.16, 0, -0.35);
    case 4: return p.add(ball(0.17), PETROL, 0, Y + 0.09, 0, 0, 0, 0, 1, 0.75, 1).cyl(CREAM, 0.1, 0.1, 0.02, 0, Y + 0.21, 0, 0, 0, 0, 14).add(ball(0.03), BRASS, 0, Y + 0.25, 0).cyl(PETROL, 0.02, 0.035, 0.2, 0, Y + 0.14, -0.19, -0.9).add(new THREE.TorusGeometry(0.13, 0.014, 6, 14, Math.PI), INK, 0, Y + 0.17, 0, 0, X);
    case 5: return p.cyl(CREAM, 0.13, 0.29, 0.24, 0, Y + 0.09, 0, 0, 0, 0, 18).cyl(RED, 0.295, 0.295, 0.025, 0, Y - 0.03, 0, 0, 0, 0, 18).cyl(RED, 0.135, 0.135, 0.02, 0, Y + 0.21, 0, 0, 0, 0, 18).add(ball(0.03), BRASS, 0, Y + 0.24, 0);
    case 6: return p.cyl(BRASS, 0.08, 0.08, 0.1, 0, Y + 0.03, 0).cyl(INK, 0.083, 0.083, 0.012, 0, Y + 0.04, 0).cyl(0xffe9a8, 0.1, 0.06, 0.08, 0, Y + 0.12, 0, 0, 0, 0, 14).add(ball(0.14), 0xffe9a8, 0, Y + 0.24, 0);
    case 7: return p.add(new THREE.SphereGeometry(0.17, 16, 8, 0, 6.3, 0, 1.57), STEEL, 0, Y, 0, 0, 0, 0, 1, 0.85, 1).cyl(INK, 0.19, 0.19, 0.03, 0, Y - 0.005, 0, 0, 0, 0, 16).add(ball(0.035), BRASS, 0, Y + 0.155, 0).box(BRASS, 0.05, 0.02, 0.14, 0.17, Y + 0.02, -0.08, 0, 0.6);
    case 8: p.cyl(BRASS, 0.23, 0.23, 0.07, 0, Y - 0.03, 0, 0, 0, 0, 18); for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; p.box(BRASS, 0.07, 0.13, 0.04, Math.sin(a) * 0.215, Y + 0.05, Math.cos(a) * 0.215, 0, a); } return p.add(ball(0.05), RED, 0, Y + 0.03, 0);
    default: return p.cyl(color === BRASS ? STEEL : BRASS, 0.05, 0.05, 0.05, 0, 1.78, 0);
  }
}
/** Der Schlüssel im Rücken, von hinten gut zu sehen */
function windKey(id: number) {
  const ring = (r: number, t: number) => new THREE.TorusGeometry(r, t, 6, 14), p = new Parts();
  if (id === 1) return p.cyl(STEEL, 0.025, 0.025, 0.24, 0, 0, 0.11, X).box(STEEL, 0.05, 0.24, 0.03, 0, 0.1, 0.24).cyl(RED, 0.035, 0.035, 0.12, 0, 0.2, 0.31, X).build();
  if (id === 2) { p.cyl(GREEN, 0.025, 0.025, 0.24, 0, 0, 0.11, X); for (let i = 0; i < 4; i++) { const a = (i + 0.5) * Math.PI / 2; p.add(ring(0.062, 0.026), GREEN, Math.sin(a) * 0.11, Math.cos(a) * 0.11, 0.24); } return p.build(); }
  if (id === 3) { p.cyl(BRASS, 0.025, 0.025, 0.24, 0, 0, 0.11, X).add(ring(0.17, 0.028), RED, 0, 0, 0.24); for (let i = 0; i < 3; i++) p.box(RED, 0.32, 0.03, 0.025, 0, 0, 0.24, 0, 0, i * Math.PI / 3); return p.build(); }
  if (id === 4) { p.cyl(STEEL, 0.05, 0.05, 0.2, 0, 0, 0.1, X).cyl(STEEL, 0.17, 0.17, 0.09, 0, 0, 0.24, X, 0, 0, 6).cyl(INK, 0.06, 0.06, 0.02, 0, 0, 0.285, X, 0, 0, 6); for (let i = 0; i < 3; i++) p.add(ring(0.052, 0.012), INK, 0, 0, 0.05 + i * 0.05); return p.build(); }
  return p.cyl(BRASS, 0.025, 0.025, 0.22, 0, 0, 0.1, X).add(ring(0.09, 0.028), BRASS, -0.1, 0, 0.24).add(ring(0.09, 0.028), BRASS, 0.1, 0, 0.24).build();
}

/** Blechling: Fassbauch, Kuppelkopf mit Sehschlitz, Aufziehschlüssel im Rücken. */
function shell(color: number, look: number): Shell {
  let s = shells.get(color + '/' + look);
  if (s) return s;
  const dark = new THREE.Color(color).multiplyScalar(0.55).getHex(), pts = [[0.0, 0], [0.24, 0], [0.33, 0.12], [0.36, 0.32], [0.33, 0.55], [0.22, 0.66], [0, 0.68]].map(([a, b]) => new THREE.Vector2(a, b));
  const body = hat(new Parts(), hatOf(look), color).add(new THREE.LatheGeometry(pts, 14), color, 0, 0.62, 0)
    .cyl(CREAM, 0.37, 0.37, 0.07, 0, 0.94, 0, 0, 0, 0, 14).cyl(dark, 0.27, 0.3, 0.06, 0, 0.7, 0, 0, 0, 0, 14)
    .cyl(dark, 0.12, 0.14, 0.12, 0, 1.33, 0).cyl(color, 0.25, 0.25, 0.22, 0, 1.48, 0, 0, 0, 0, 14).add(new THREE.SphereGeometry(0.25, 14, 7, 0, 6.3, 0, 1.57), color, 0, 1.59, 0, 0, 0, 0, 1, 0.75, 1)
    .box(INK, 0.4, 0.13, 0.1, 0, 1.52, -0.19).cyl(0xffe9a8, 0.042, 0.042, 0.02, -0.085, 1.52, -0.245, Math.PI / 2).cyl(0xffe9a8, 0.042, 0.042, 0.02, 0.085, 1.52, -0.245, Math.PI / 2)
    .cyl(dark, 0.075, 0.065, 0.36, 0.3, 1.06, -0.14, 1.1, 0, 0.35).cyl(dark, 0.075, 0.065, 0.42, -0.2, 1.04, -0.26, 1.35, 0, -0.75)
    .add(new THREE.SphereGeometry(0.085, 8, 6), CREAM, 0.22, 1.0, -0.32).add(new THREE.SphereGeometry(0.085, 8, 6), CREAM, 0.05, 1.02, -0.48).build();
  const leg = new Parts().cyl(dark, 0.085, 0.075, 0.42, 0, -0.24, 0).box(color, 0.19, 0.16, 0.32, 0, -0.53, -0.04).box(INK, 0.2, 0.05, 0.34, 0, -0.615, -0.04).build();
  const key = windKey(keyOf(look));
  shells.set(color + '/' + look, (s = { body, leg, key }));
  return s;
}

export class Figure {
  root = new THREE.Group();
  private tilt = new THREE.Group(); private body: THREE.Mesh; private legs: THREE.Mesh[]; private key: THREE.Mesh; private gun: THREE.Mesh; private hand = new THREE.Group();
  private phase = 0; private weapon = -1; private squash = 1; private px = 0; private pz = 0; private speed = 0;
  private jolt = 0; private side = 1;
  /** Getroffen: das Blech scheppert kurz */
  hit(k: number) { this.jolt = Math.min(1, this.jolt * 0.5 + k); this.side = -this.side; }
  tag: THREE.Sprite | null = null;
  constructor(mat: THREE.Material, public color: number, shadow: boolean, public look = 0) {
    const s = shell(color, look);
    this.body = new THREE.Mesh(s.body, mat); this.key = new THREE.Mesh(s.key, mat); this.gun = new THREE.Mesh(gunGeometry(0), mat);
    this.legs = [-1, 1].map((k) => { const m = new THREE.Mesh(s.leg, mat); m.position.set(k * 0.15, 0.64, 0); return m; });
    this.key.position.set(0, 1.0, 0.34); this.hand.position.set(0.2, 1.05, -0.35); this.gun.scale.setScalar(1.25); this.hand.add(this.gun);
    this.tilt.add(this.body, this.key, this.hand); this.root.add(this.tilt, ...this.legs);
    this.root.traverse((o) => { o.castShadow = shadow; o.receiveShadow = shadow; if (shadow) o.layers.enable(MOVING); });
  }
  update(r: RemoteState, dt: number) {
    const g = this.root; g.visible = r.alive; if (!r.alive) return;
    const vx = (r.x - this.px) / dt, vz = (r.z - this.pz) / dt; this.px = r.x; this.pz = r.z;
    const v = Math.min(20, Math.hypot(vx, vz)); this.speed += (v - this.speed) * Math.min(1, dt * 12);
    g.position.set(r.x, r.y, r.z); g.rotation.y = r.yaw;
    const fwd = -(vx * Math.sin(r.yaw) + vz * Math.cos(r.yaw)), run = Math.min(1, this.speed / 6);
    this.phase += dt * this.speed * 1.55 * (fwd < -0.5 ? -1 : 1);
    const want = r.sliding ? 0.62 : r.crouched ? 0.66 : 1; this.squash += (want - this.squash) * Math.min(1, dt * 14);
    this.tilt.scale.y = this.squash; this.tilt.position.y = Math.abs(Math.sin(this.phase)) * 0.05 * run * (r.grounded ? 1 : 0);
    this.tilt.rotation.x = r.sliding ? 0.35 : -0.1 * run * Math.sign(fwd || 1);
    if (this.jolt > 0) { this.jolt = Math.max(0, this.jolt - dt * 6); this.tilt.rotation.z = Math.sin(this.jolt * 9) * this.jolt * 0.16 * this.side; }
    this.hand.rotation.x = r.pitch; this.key.rotation.z += dt * (r.hot ? 26 : 1 + this.speed * 0.7);
    this.legs.forEach((l, i) => {
      l.position.y = 0.64 * this.squash; l.scale.y = this.squash;
      l.rotation.x = r.sliding ? 1.2 - i * 0.35 : r.grounded ? Math.sin(this.phase + i * Math.PI) * 0.75 * run : 0.5 - i * 0.9;
    });
    if (this.weapon !== r.weapon) { this.weapon = r.weapon; this.gun.geometry = gunGeometry(r.weapon); }
  }
}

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
  constructor(mat: THREE.Material, handMat: THREE.Material) {
    this.gun = new THREE.Mesh(gunGeometry(0), mat);
    this.hands = new THREE.Mesh(new Parts().add(new THREE.SphereGeometry(0.055, 10, 8), CREAM, 0, -0.06, 0.05).add(new THREE.SphereGeometry(0.055, 10, 8), CREAM, -0.01, -0.01, -0.3).cyl(INK, 0.045, 0.06, 0.35, 0.07, -0.16, 0.22, 1.0, 0, 0.3).cyl(INK, 0.045, 0.06, 0.4, -0.12, -0.14, -0.14, 0.9, 0, -0.75).build(), handMat);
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
