import * as THREE from 'three';
import { along, FLEE, pathLength, ROBOT, type KoopState } from '../../shared/koop';
import { wrapAngle } from '../../shared/math';
import { Parts, tight } from './geo';

const DARK = 0x23272b, STEEL = 0x5a636a, LIGHT = 0x7b868c, YELLOW = 0xe8b23a, ORANGE = 0xe0702a, RED = 0xc8371f, CREAM = 0xf3ead6, BLUE = 0x2f6f9a, GREEN = 0x4f6b3c;
type P3 = { x: number; y: number; z: number };
const MAX = 110;

function generator() {
  const p = new Parts(); p.box(DARK, 1.34, 0.2, 1.34, 0, 0.1, 0);
  for (const x of [-1, 1]) for (const z of [-1, 1]) p.box(YELLOW, 0.14, 1.75, 0.14, x * 0.58, 0.98, z * 0.58);
  for (const s of [-1, 1]) { p.box(YELLOW, 1.3, 0.14, 0.14, 0, 1.82, s * 0.58).box(YELLOW, 0.14, 0.14, 1.3, s * 0.58, 1.82, 0); }
  p.box(0x3d6a86, 1.02, 0.66, 1.02, 0, 0.55, 0).box(STEEL, 1.08, 0.08, 1.08, 0, 0.9, 0); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) p.box(DARK, 0.1, 0.44, 0.05, -0.38 + i * 0.15, 0.55, s * 0.52);
  p.cyl(STEEL, 0.44, 0.44, 0.1, 0, 0.98, 0, 0, 0, 0, 26).cyl(STEEL, 0.44, 0.44, 0.1, 0, 1.68, 0, 0, 0, 0, 26); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; p.cyl(LIGHT, 0.035, 0.035, 0.66, Math.cos(a) * 0.4, 1.33, Math.sin(a) * 0.4, 0, 0, 0, 10); }
  p.cyl(DARK, 0.09, 0.09, 0.5, 0.36, 2.02, -0.36, 0, 0, 0, 14).cyl(RED, 0.12, 0.12, 0.08, 0.36, 2.26, -0.36, 0, 0, 0, 14); for (const s of [-1, 1]) p.box(CREAM, 0.34, 0.22, 0.04, s * 0.24, 1.14, 0.6).box(RED, 0.08, 0.08, 0.06, s * 0.24, 1.14, 0.62);
  return tight(p.build());
}
function robot() {
  const p = new Parts();
  // Ketten links und rechts, dazwischen der Kasten mit der Ladung
  for (const s of [-1, 1]) { p.box(DARK, 0.26, 0.36, 1.3, s * 0.48, 0.3, 0); for (const z of [-0.65, 0.65]) p.cyl(DARK, 0.18, 0.18, 0.26, s * 0.48, 0.3, z, 0, 0, Math.PI / 2, 18); for (let i = 0; i < 4; i++) p.cyl(LIGHT, 0.11, 0.11, 0.28, s * 0.48, 0.28, -0.54 + i * 0.36, 0, 0, Math.PI / 2, 14); for (let i = 0; i < 8; i++) p.box(STEEL, 0.28, 0.04, 0.08, s * 0.48, 0.49, -0.58 + i * 0.165); }
  p.box(ORANGE, 0.74, 0.46, 1.16, 0, 0.66, 0.04).box(CREAM, 0.76, 0.1, 1.18, 0, 0.72, 0.04).box(DARK, 0.5, 0.12, 0.05, 0, 0.56, -0.57);
  p.box(0x57623f, 0.66, 0.4, 0.62, 0, 1.08, 0.24).box(DARK, 0.7, 0.06, 0.1, 0, 1.3, 0.1).box(DARK, 0.7, 0.06, 0.1, 0, 1.3, 0.4).box(YELLOW, 0.2, 0.16, 0.03, 0, 1.08, 0.56);
  p.cyl(STEEL, 0.05, 0.07, 0.3, 0, 1.0, -0.36, 0, 0, 0, 12).box(CREAM, 0.5, 0.3, 0.32, 0, 1.28, -0.38).box(DARK, 0.4, 0.18, 0.04, 0, 1.28, -0.55).cyl(STEEL, 0.015, 0.015, 0.42, 0.18, 1.62, -0.34, 0, 0, 0, 8).add(new THREE.SphereGeometry(0.045, 10, 8), RED, 0.18, 1.84, -0.34);
  return tight(p.build());
}
function jerry() {
  const p = new Parts(); p.box(RED, 0.4, 0.52, 0.2, 0, 0.3, 0); for (const s of [-1, 1]) p.box(0x9c2a16, 0.36, 0.05, 0.03, 0, 0.3, s * 0.1, 0, 0, 0.9).box(0x9c2a16, 0.36, 0.05, 0.03, 0, 0.3, s * 0.1, 0, 0, -0.9);
  return p.box(DARK, 0.24, 0.04, 0.06, -0.04, 0.66, 0).box(DARK, 0.04, 0.1, 0.06, -0.15, 0.6, 0).box(DARK, 0.04, 0.1, 0.06, 0.07, 0.6, 0).cyl(YELLOW, 0.05, 0.05, 0.1, 0.14, 0.6, 0, 0, 0, -0.5, 12).build();
}
function helicopter() {
  const p = new Parts(), ball = (r: number) => new THREE.SphereGeometry(r, 22, 16);
  p.add(ball(1), GREEN, 0, 1.5, -0.2, 0, 0, 0, 1.05, 0.95, 1.75).add(ball(1), 0x2a4b54, 0, 1.62, -0.85, 0, 0, 0, 0.9, 0.78, 1.2).box(DARK, 0.06, 1.2, 0.06, 0, 1.7, -1.95, 0.5).cyl(GREEN, 0.14, 0.36, 3.8, 0, 1.85, 3.1, Math.PI / 2, 0, 0, 16);
  p.box(GREEN, 0.1, 1.2, 0.6, 0, 2.3, 4.9, -0.35).box(GREEN, 1.5, 0.07, 0.4, 0, 1.9, 4.5).box(YELLOW, 0.12, 0.3, 0.62, 0, 2.7, 5.02, -0.35).cyl(DARK, 0.1, 0.14, 0.6, 0, 2.6, 0, 0, 0, 0, 14).box(STEEL, 0.7, 0.34, 1.3, 0, 2.38, 0.2);
  for (const s of [-1, 1]) { p.cyl(DARK, 0.06, 0.06, 3.2, s * 0.95, 0.08, -0.1, Math.PI / 2, 0, 0, 10); for (const z of [-0.9, 0.8]) p.cyl(DARK, 0.045, 0.045, 0.8, s * 0.8, 0.42, z, 0, 0, s * 0.4, 8); p.box(DARK, 0.05, 0.95, 1.05, s * 1.02, 1.5, 0.35).box(CREAM, 0.04, 0.16, 1.5, s * 0.72, 1.85, 2.0); }
  // Er schwebt über dem Platz, denn im Kreis stehen die Spieler. Hoch geht es über Strickleitern
  for (const s of [-1, 1]) { for (const z of [-0.2, 0.2]) p.cyl(CREAM, 0.02, 0.02, 3.2, s * 1.25, -0.5, 0.35 + z, 0, 0, 0, 6); for (let i = 0; i < 8; i++) p.box(0x9a6638, 0.05, 0.05, 0.46, s * 1.25, -1.9 + i * 0.4, 0.35); }
  return tight(p.build());
}
function pad() {
  const p = new Parts(); p.cyl(DARK, FLEE.R, FLEE.R, 0.06, 0, 0.03, 0, 0, 0, 0, 48).add(new THREE.RingGeometry(FLEE.R - 0.45, FLEE.R - 0.2, 48), YELLOW, 0, 0.07, 0, -Math.PI / 2);
  for (const s of [-1, 1]) p.box(CREAM, 0.38, 0.03, 2.4, s * 0.75, 0.065, 0); return p.box(CREAM, 1.3, 0.03, 0.38, 0, 0.065, 0).build();
}

/** Alles, worum es in den Koop-Modi geht. Gebaut wird erst, was der Modus wirklich braucht */
export class KoopProps {
  group = new THREE.Group(); /** wo Generator oder Roboter im Bild gerade sind */ pos: P3 = { x: 0, y: 0, z: 0 };
  private made = new Map<string, THREE.Object3D>(); private t = 0; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private c = new THREE.Color(); private up = new THREE.Vector3(0, 1, 0); private d = -1; private yaw = 0; private tip = 0; private fly = 0; private last = '';
  constructor(private mat: THREE.Material, private shadow: boolean, private bright: number) {}

  private solid(g: THREE.BufferGeometry, cast = true) { const o = new THREE.Mesh(g, this.mat); o.castShadow = cast && this.shadow; o.receiveShadow = this.shadow; return o; }
  private lamp(r: number, name: string) { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), new THREE.MeshBasicMaterial()); o.name = name; return o; }
  private glow(o: THREE.Object3D, name: string, color: number, k = 1) { const l = o.getObjectByName(name) as THREE.Mesh; (l.material as THREE.MeshBasicMaterial).color.set(color).multiplyScalar(k * this.bright); return l; }
  private get(key: string, make: () => THREE.Object3D) { let o = this.made.get(key); if (!o) { o = make(); this.made.set(key, o); this.group.add(o); } o.visible = true; return o; }
  private many(key: string, geo: () => THREE.BufferGeometry, mat: () => THREE.Material) { return this.get(key, () => { const o = new THREE.InstancedMesh(geo(), mat(), MAX); o.frustumCulled = false; o.castShadow = key === 'kanister' && this.shadow; return o; }) as THREE.InstancedMesh; }

  /** who = wo ein Träger gerade steht, null = nicht zu sehen */
  update(dt: number, mode: string, s: KoopState | undefined, since: number, who: (id: number) => P3 | null) {
    this.t += dt; if (!s && !this.last) return; for (const o of this.made.values()) o.visible = false; if (!s) { this.last = ''; this.d = -1; return; }
    if (this.last !== mode) { this.last = mode; this.d = -1; this.fly = 0; } if (!s.at) return; Object.assign(this.pos, s.at);
    if (mode === 'abwehr') this.core(s); else if (mode === 'roboter') this.bot(dt, s, since); else if (mode === 'flucht') this.flight(dt, s, since, who);
  }

  private core(s: KoopState) {
    const o = this.get('generator', () => { const g = new THREE.Group(); g.add(this.solid(generator())); const l = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.58, 24), new THREE.MeshBasicMaterial()); l.name = 'kern'; l.position.y = 1.33; g.add(l, this.lamp(0.07, 'licht')); g.getObjectByName('licht')!.position.set(0.36, 2.36, -0.36); return g; }), k = s.hp / 100, t = this.t;
    o.position.set(s.at!.x, s.at!.y, s.at!.z); const beat = 0.75 + 0.25 * Math.sin(t * (k > 0.5 ? 3 : k > 0.25 ? 7 : 14)); this.glow(o, 'kern', s.hp <= 0 ? 0x14181a : k > 0.5 ? 0x38d6ff : k > 0.25 ? 0xffb02a : 0xff3a1e, beat).scale.setScalar(0.96 + 0.05 * beat); this.glow(o, 'licht', s.hp > 0 && Math.sin(t * 4) > 0 ? 0x3cff6a : 0x0c2a14);
  }

  private bot(dt: number, s: KoopState, since: number) {
    const l = s.path!, want = Math.min(pathLength(l), s.d + s.v * Math.min(1.2, since)); this.d = this.d < 0 || Math.abs(want - this.d) > 3 ? want : this.d + (want - this.d) * Math.min(1, dt * 8);
    const p = along(l, this.d), ahead = along(l, this.d + 0.9), back = along(l, Math.max(0, this.d - 0.7)); Object.assign(this.pos, { x: p.x, y: p.y, z: p.z }); const yaw = Math.hypot(ahead.x - back.x, ahead.z - back.z) > 0.1 ? Math.atan2(back.x - ahead.x, back.z - ahead.z) : p.yaw; this.yaw += wrapAngle(yaw - this.yaw) * Math.min(1, dt * 5);
    const o = this.get('roboter', () => { const g = new THREE.Group(); g.rotation.order = 'YXZ'; g.add(this.solid(robot())); for (const k of [-1, 1]) { const e = this.lamp(0.06, `auge${k}`); e.position.set(k * 0.1, 1.28, -0.57); g.add(e); } return g; }), dead = s.fix >= 0, slope = Math.atan2(ahead.y - back.y, 1.6);
    this.tip += ((dead ? 0.16 : 0) - this.tip) * Math.min(1, dt * 5); o.position.set(p.x, p.y + (s.v ? Math.abs(Math.sin(this.t * 11)) * 0.015 : 0), p.z); o.rotation.set(slope, this.yaw, this.tip);
    for (const k of [-1, 1]) this.glow(o, `auge${k}`, dead ? (Math.sin(this.t * 20) > 0.4 ? 0xff3a1e : 0x200806) : s.v ? 0x58e0ff : 0xffb02a);
    // Pfeile am Boden zeigen den Weg, an jeder Etappe steht ein Ring
    const a = this.many('pfeile', () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.3, -0.28, 0, 0.12, 0, 0, 0, 0, 0, -0.3, 0, 0, 0, 0.28, 0, 0.12], 3)); return g; }, () => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide })); let n = 0;
    for (let d = Math.ceil((this.d + 1.5) / 1.8) * 1.8; d < pathLength(l) && n < MAX && d < this.d + 60; d += 1.8) { const q = along(l, d), k = (d * 0.22 - this.t * 1.1) % 1; this.m.compose(new THREE.Vector3(q.x, q.y + 0.07, q.z), this.q.setFromAxisAngle(this.up, q.yaw), new THREE.Vector3(1, 1, 1)); a.setMatrixAt(n, this.m); a.setColorAt(n++, this.c.set(0x58e0ff).multiplyScalar((k < 0 ? k + 1 : k) > 0.75 ? 1.1 * this.bright : 0.45)); } a.count = n; a.instanceMatrix.needsUpdate = true; if (a.instanceColor) a.instanceColor.needsUpdate = true;
    const r = this.many('ringe', () => new THREE.RingGeometry(1.25, 1.45, 40).rotateX(-Math.PI / 2), () => new THREE.MeshBasicMaterial({ color: YELLOW, transparent: true, opacity: 0.85, depthWrite: false })); n = 0; for (let i = s.n + 1; i <= ROBOT.POINTS; i++) { const q = along(l, pathLength(l) * i / ROBOT.POINTS); r.setMatrixAt(n++, this.m.makeTranslation(q.x, q.y + 0.08, q.z)); } r.count = n; r.instanceMatrix.needsUpdate = true;
  }

  private flight(dt: number, s: KoopState, since: number, who: (id: number) => P3 | null) {
    const at = s.at!, o = this.get('platz', () => { const g = new THREE.Group(); g.add(this.solid(pad(), false)); for (let i = 0; i < 6; i++) { const l = this.lamp(0.09, `l${i}`), a = i / 6 * 6.283; l.position.set(Math.cos(a) * FLEE.R, 0.12, Math.sin(a) * FLEE.R); g.add(l); } return g; }); o.position.set(at.x, at.y, at.z);
    for (let i = 0; i < 6; i++) this.glow(o, `l${i}`, s.step ? (Math.sin(this.t * 9 + i * 3.14) > 0 ? 0x3cff6a : 0x0c2a14) : (this.t * 3) % 6 > i && (this.t * 3) % 6 < i + 1.5 ? 0xffb02a : 0x3a2808);
    // Rote Kanister, über denen ein Lichtstrahl steht, damit man sie von weitem sieht
    const cans = this.many('kanister', jerry, () => this.mat), rays = this.many('strahlen', () => new THREE.CylinderGeometry(0.1, 0.22, 9, 12, 1, true).translate(0, 4.5, 0), () => new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff5a2a).multiplyScalar(this.bright * 0.7), transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); let n = 0, k = 0;
    for (const c of s.cans) { const h = c.by ? who(c.by) : null; if (c.by && !h) continue; const p = h ? { x: h.x, y: h.y + 2.1, z: h.z } : { x: c.x, y: c.y + 0.12 + Math.sin(this.t * 2.4 + c.x) * 0.06, z: c.z }; this.m.makeRotationY(this.t * 1.4 + c.x).setPosition(p.x, p.y, p.z); cans.setMatrixAt(n++, this.m); if (!h) rays.setMatrixAt(k++, this.m.makeTranslation(c.x, c.y, c.z)); }
    cans.count = n; rays.count = k; cans.instanceMatrix.needsUpdate = rays.instanceMatrix.needsUpdate = true;
    // Anflug in den letzten Sekunden, nach dem Einsteigen geht es wieder hoch
    const left = s.t - since, down = s.step === 2 ? 1 : s.step === 1 ? Math.max(0, 1 - left / FLEE.FLY) : 0; if (s.won) this.fly += dt; else this.fly = 0; if (!down) return;
    const e = 1 - (1 - down) ** 2, h = this.get('hubschrauber', () => { const g = new THREE.Group(); g.add(this.solid(helicopter())); const r = this.solid(new Parts().box(DARK, 7.6, 0.05, 0.26, 0, 0, 0).box(DARK, 0.26, 0.05, 7.6, 0, 0, 0).cyl(STEEL, 0.2, 0.2, 0.16, 0, 0, 0, 0, 0, 0, 14).build(), false); r.name = 'rotor'; r.position.y = 2.95; const q = this.solid(new Parts().box(DARK, 0.04, 1.3, 0.12, 0, 0, 0).build(), false); q.name = 'heck'; q.position.set(0.14, 2.35, 4.95); g.add(r, q); g.scale.setScalar(0.92); return g; });
    h.position.set(at.x + (1 - e) * 26, at.y + 3.1 + (1 - e) * 24 + this.fly ** 2 * 1.6, at.z + (1 - e) * 10 - this.fly ** 2); h.rotation.set(-this.fly * 0.05, 0.5, (1 - e) * 0.25); h.getObjectByName('rotor')!.rotation.y = this.t * 23; h.getObjectByName('heck')!.rotation.x = this.t * 31;
  }
}
