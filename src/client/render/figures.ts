import * as THREE from 'three';
import type { RemoteState } from '../../shared/protocol';
import { gearShape, Parts } from './geo';

const INK = 0x1d2b30, CREAM = 0xefe3c8, BRASS = 0xc9962f, STEEL = 0x7b868c, RED = 0xc8371f, PETROL = 0x1f5f66, WOOD = 0x9a6638;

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
];
const gunCache = new Map<number, THREE.BufferGeometry>();
export function gunGeometry(id: number) { let g = gunCache.get(id); if (!g) gunCache.set(id, (g = gunMakers[id]().build())); return g; }
export const MUZZLE = [0.79, 0.49, 1.12, 0.64, 0.61, 0.3];

interface Shell { body: THREE.BufferGeometry; leg: THREE.BufferGeometry; key: THREE.BufferGeometry }
const shells = new Map<number, Shell>();

/** Blechling: Fassbauch, Kuppelkopf mit Sehschlitz, Aufziehschlüssel im Rücken. */
function shell(color: number): Shell {
  let s = shells.get(color);
  if (s) return s;
  const dark = new THREE.Color(color).multiplyScalar(0.55).getHex(), pts = [[0.0, 0], [0.24, 0], [0.33, 0.12], [0.36, 0.32], [0.33, 0.55], [0.22, 0.66], [0, 0.68]].map(([a, b]) => new THREE.Vector2(a, b));
  const body = new Parts().add(new THREE.LatheGeometry(pts, 14), color, 0, 0.62, 0)
    .cyl(CREAM, 0.37, 0.37, 0.07, 0, 0.94, 0, 0, 0, 0, 14).cyl(dark, 0.27, 0.3, 0.06, 0, 0.7, 0, 0, 0, 0, 14)
    .cyl(dark, 0.12, 0.14, 0.12, 0, 1.33, 0).cyl(color, 0.25, 0.25, 0.22, 0, 1.48, 0, 0, 0, 0, 14).add(new THREE.SphereGeometry(0.25, 14, 7, 0, 6.3, 0, 1.57), color, 0, 1.59, 0, 0, 0, 0, 1, 0.75, 1)
    .box(INK, 0.4, 0.13, 0.1, 0, 1.52, -0.19).cyl(0xffe9a8, 0.042, 0.042, 0.02, -0.085, 1.52, -0.245, Math.PI / 2).cyl(0xffe9a8, 0.042, 0.042, 0.02, 0.085, 1.52, -0.245, Math.PI / 2)
    .cyl(BRASS, 0.05, 0.05, 0.05, 0, 1.78, 0)
    .cyl(dark, 0.075, 0.065, 0.36, 0.3, 1.06, -0.14, 1.1, 0, 0.35).cyl(dark, 0.075, 0.065, 0.42, -0.2, 1.04, -0.26, 1.35, 0, -0.75)
    .add(new THREE.SphereGeometry(0.085, 8, 6), CREAM, 0.22, 1.0, -0.32).add(new THREE.SphereGeometry(0.085, 8, 6), CREAM, 0.05, 1.02, -0.48).build();
  const leg = new Parts().cyl(dark, 0.085, 0.075, 0.42, 0, -0.24, 0).box(color, 0.19, 0.16, 0.32, 0, -0.53, -0.04).box(INK, 0.2, 0.05, 0.34, 0, -0.615, -0.04).build();
  const key = new Parts().cyl(BRASS, 0.025, 0.025, 0.22, 0, 0, 0.1, Math.PI / 2).add(new THREE.TorusGeometry(0.09, 0.028, 6, 12), BRASS, -0.1, 0, 0.24).add(new THREE.TorusGeometry(0.09, 0.028, 6, 12), BRASS, 0.1, 0, 0.24).build();
  shells.set(color, (s = { body, leg, key }));
  return s;
}

export class Figure {
  root = new THREE.Group();
  private tilt = new THREE.Group(); private body: THREE.Mesh; private legs: THREE.Mesh[]; private key: THREE.Mesh; private gun: THREE.Mesh; private hand = new THREE.Group();
  private phase = 0; private weapon = -1; private squash = 1; private px = 0; private pz = 0; private speed = 0;
  tag: THREE.Sprite | null = null;
  constructor(mat: THREE.Material, public color: number, shadow: boolean) {
    const s = shell(color);
    this.body = new THREE.Mesh(s.body, mat); this.key = new THREE.Mesh(s.key, mat); this.gun = new THREE.Mesh(gunGeometry(0), mat);
    this.legs = [-1, 1].map((k) => { const m = new THREE.Mesh(s.leg, mat); m.position.set(k * 0.15, 0.64, 0); return m; });
    this.key.position.set(0, 1.0, 0.34); this.hand.position.set(0.2, 1.05, -0.35); this.gun.scale.setScalar(1.25); this.hand.add(this.gun);
    this.tilt.add(this.body, this.key, this.hand); this.root.add(this.tilt, ...this.legs);
    this.root.traverse((o) => { o.castShadow = shadow; o.receiveShadow = shadow; });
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
    this.hand.rotation.x = r.pitch; this.key.rotation.z += dt * (1 + this.speed * 0.7);
    this.legs.forEach((l, i) => {
      l.position.y = 0.64 * this.squash; l.scale.y = this.squash;
      l.rotation.x = r.sliding ? 1.2 - i * 0.35 : r.grounded ? Math.sin(this.phase + i * Math.PI) * 0.75 * run : 0.5 - i * 0.9;
    });
    if (this.weapon !== r.weapon) { this.weapon = r.weapon; this.gun.geometry = gunGeometry(r.weapon); }
  }
}

/** Waffe in der eigenen Hand. Klein und nah an der Kamera, damit sie nie in Wänden steckt. */
export class ViewModel {
  root = new THREE.Group(); private gun: THREE.Mesh; private flash: THREE.Mesh; private hands: THREE.Mesh;
  private weapon = -1; private kick = 0; private draw = 0; private bob = 0; private sx = 0; private sy = 0; private aim = 0; private flashT = 0; private tilt = 0; private drop = 0;
  constructor(mat: THREE.Material, handMat: THREE.Material) {
    this.gun = new THREE.Mesh(gunGeometry(0), mat);
    this.hands = new THREE.Mesh(new Parts().add(new THREE.SphereGeometry(0.055, 10, 8), CREAM, 0, -0.06, 0.05).add(new THREE.SphereGeometry(0.055, 10, 8), CREAM, -0.01, -0.01, -0.3).cyl(INK, 0.045, 0.06, 0.35, 0.07, -0.16, 0.22, 1.0, 0, 0.3).cyl(INK, 0.045, 0.06, 0.4, -0.12, -0.14, -0.14, 0.9, 0, -0.75).build(), handMat);
    this.flash = new THREE.Mesh(new THREE.IcosahedronGeometry(0.09, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2, 0.8), transparent: true }));
    this.gun.add(this.hands, this.flash); this.root.add(this.gun); this.root.scale.setScalar(0.3); this.gun.scale.setScalar(0.8);
    this.root.traverse((o) => { o.castShadow = false; o.frustumCulled = false; });
  }
  shot(k: number) { this.kick = Math.min(1.6, this.kick + 0.35 + k * 14); this.flashT = 0.045; }
  update(dt: number, o: { weapon: number; aim: boolean; speed: number; grounded: boolean; sliding: boolean; reload: number; dx: number; dy: number; vy: number; visible: boolean; scoped: boolean }) {
    if (o.weapon !== this.weapon) { this.weapon = o.weapon; this.gun.geometry = gunGeometry(o.weapon); this.draw = 1; this.flash.position.set(0, 0.075, -MUZZLE[o.weapon]); }
    const k = Math.min(1, dt * 14);
    this.draw = Math.max(0, this.draw - dt * 4); this.kick += -this.kick * Math.min(1, dt * 13); this.aim += ((o.aim ? 1 : 0) - this.aim) * k;
    this.sx += (-o.dx * 0.0009 - this.sx) * k; this.sy += (o.dy * 0.0009 - this.sy) * k; this.tilt += ((o.sliding ? 1 : 0) - this.tilt) * Math.min(1, dt * 9); this.drop += (Math.max(-1, Math.min(1, o.vy * 0.06)) - this.drop) * Math.min(1, dt * 9);
    if (o.grounded && !o.sliding) this.bob += dt * Math.min(12, o.speed) * 1.25;
    const run = Math.min(1, o.speed / 8) * (o.grounded && !o.sliding ? 1 : 0.15) * (1 - this.aim * 0.85), a = this.aim, r = o.reload > 0 ? Math.sin(Math.min(1, o.reload) * Math.PI) : 0;
    const sight = [0.14, 0.128, 0.14, 0.12, 0.16, 0.1][o.weapon];
    this.gun.position.set(0.27 * (1 - a) + Math.cos(this.bob) * 0.012 * run + this.sx, -0.25 * (1 - a) - sight * a - Math.abs(Math.sin(this.bob)) * 0.018 * run + this.sy - this.draw * 0.35 - r * 0.12 - this.drop * 0.03 * (1 - a), -0.6 + 0.12 * a + this.kick * 0.07);
    this.gun.rotation.set(this.kick * 0.09 * (1 - a * 0.6) - this.draw * 0.9 - r * 0.5, this.sx * 2, this.tilt * 0.45 * (1 - a) + r * 0.7);
    this.flashT -= dt; this.flash.visible = this.flashT > 0; if (this.flash.visible) { this.flash.rotation.z = Math.random() * 6; this.flash.scale.setScalar(0.7 + Math.random() * 0.8); }
    this.root.visible = o.visible && !o.scoped;
  }
}
