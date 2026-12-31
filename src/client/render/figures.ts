import * as THREE from 'three';
import { clearFighters, gloves, short } from './fighter';
import { clearGuns, gunGeometry, MUZZLE, SIGHT } from './guns';

/** Nach einem Wechsel der Formqualität neu bauen lassen */
export function clearShapes() { clearGuns(); clearFighters(); }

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
  set sleeve(c: number) { if (c !== this.color) this.dress(c, this.near); }
  private color = 0x3aa6a6; private near = false;
  private dress(c: number, near: boolean) { this.color = c; this.near = near; this.hands.geometry.dispose(); this.hands.geometry = gloves(c, near); }
  constructor(mat: THREE.Material, handMat: THREE.Material) {
    this.gun = new THREE.Mesh(gunGeometry(0), mat);
    this.hands = new THREE.Mesh(gloves(this.color), handMat);
    this.flash = new THREE.Mesh(flare(), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2, 0.8), side: THREE.DoubleSide }));
    this.gun.add(this.hands, this.flash); this.root.add(this.gun); this.root.scale.setScalar(0.3); this.gun.scale.setScalar(0.8);
    this.root.traverse((o) => { o.castShadow = false; o.frustumCulled = false; });
  }
  /** Rückstoß federt über die Ruhelage hinaus zurück. glow 0..1 = Mündungsfeuer, heat 0..1 = Serie */
  shot(k: number, melee = false, glow = 1, heat = 0, tint?: number) {
    if (melee) { this.swing = 1; return; }
    this.kv = Math.min(62, this.kv + 20 + k * 640); this.lv += (Math.random() < 0.5 ? -1 : 1) * (5 + k * 160); this.flashT = glow > 0 ? 0.045 : 0; this.heat = heat;
    // Mit der Serie wird die Flamme heller und blauer
    this.flash.userData.s = 1.5 * (0.6 + Math.min(1, k / 0.05) * 0.8) * (0.4 + 0.6 * glow); (this.flash.material as THREE.MeshBasicMaterial).color.setRGB(3 - heat * 1.6, 2 + heat * 0.2, 0.8 + heat * 2.4).multiplyScalar(0.4 + 0.6 * glow);
    if (tint !== undefined) (this.flash.material as THREE.MeshBasicMaterial).color.set(tint).multiplyScalar(2.6 * (0.4 + 0.6 * glow));
  }
  update(dt: number, o: { weapon: number; aim: boolean; speed: number; grounded: boolean; sliding: boolean; reload: number; dx: number; dy: number; vy: number; visible: boolean; scoped: boolean }) {
    if (o.weapon !== this.weapon) { this.weapon = o.weapon; this.gun.geometry = gunGeometry(o.weapon); if (short(o.weapon) !== this.near) this.dress(this.color, !this.near); this.draw = 1; this.flash.position.set(0, 0.075, -MUZZLE[o.weapon]); }
    const k = Math.min(1, dt * 14);
    this.draw = Math.max(0, this.draw - dt * 6);
    for (let t = Math.min(dt, 0.1); t > 0; t -= 0.008) { const h = Math.min(t, 0.008); this.kv += (-1150 * this.kick - 38 * this.kv) * h; this.kick += this.kv * h; this.lv += (-900 * this.lean - 30 * this.lv) * h; this.lean += this.lv * h; }
    // Magazin rastet ein: kleiner Ruck
    if (this.last > 0 && o.reload === 0 && this.draw === 0) { this.kv += 16; this.lv -= 12; } this.last = o.reload; this.aim += ((o.aim ? 1 : 0) - this.aim) * k;
    this.sx += (-o.dx * 0.0009 - this.sx) * k; this.sy += (o.dy * 0.0009 - this.sy) * k; this.tilt += ((o.sliding ? 1 : 0) - this.tilt) * Math.min(1, dt * 9); this.drop += (Math.max(-1, Math.min(1, o.vy * 0.06)) - this.drop) * Math.min(1, dt * 9);
    if (o.grounded && !o.sliding) this.bob += dt * Math.min(12, o.speed) * 1.25;
    const run = Math.min(1, o.speed / 8) * (o.grounded && !o.sliding ? 1 : 0.15) * (1 - this.aim * 0.85), a = this.aim, r = o.reload > 0 ? Math.sin(Math.min(1, o.reload) * Math.PI) : 0;
    const sight = SIGHT[o.weapon];
    this.gun.position.set(0.27 * (1 - a) + Math.cos(this.bob) * 0.012 * run + this.sx, -0.25 * (1 - a) - sight * a - Math.abs(Math.sin(this.bob)) * 0.018 * run + this.sy - this.draw * 0.35 - r * 0.12 - this.drop * 0.03 * (1 - a), -0.6 + 0.12 * a + this.kick * 0.07);
    this.gun.rotation.set(this.kick * 0.09 * (1 - a * 0.6) - this.draw * 0.9 - r * 0.5, this.sx * 2, this.tilt * 0.45 * (1 - a) + r * 0.7 + this.lean * 0.1 * (1 - a * 0.7));
    if (this.swing > 0) { this.swing = Math.max(0, this.swing - dt * 3.2); const h = Math.sin(this.swing * Math.PI); this.gun.rotation.y += h * 1.1; this.gun.rotation.z += h * 0.8; this.gun.position.x -= h * 0.28; this.gun.position.z -= h * 0.12; }
    this.flashT -= dt; this.flash.visible = this.flashT > 0; if (this.flash.visible) { this.flash.rotation.z = Math.random() * 6; this.flash.scale.setScalar((this.flash.userData.s ?? 1) * (0.8 + Math.random() * 0.5) * (1 - a * 0.45)); }
    this.root.visible = o.visible && !o.scoped;
  }
}
