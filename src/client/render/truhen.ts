import * as THREE from 'three';
import type { World } from '../../shared/collision';
import type { RemoteState } from '../../shared/protocol';
import { FRONT, isOpen, Loot, toDrop, type Chest, type LastState } from '../../shared/truhen';
import { kitShapes } from './attachments';
import { Parts, tight } from './geo';
import { gunGeometry } from './guns';

/** Je Stufe: Korpus, Beschläge, Schloss und die Farbe, in der es leuchtet */
const LOOKS = [{ body: 0x8a5a34, band: 0x4a4f55, lock: 0xd9a441, glow: 0xffd9a0 }, { body: 0x2f6f9a, band: 0xc3ccd2, lock: 0xf1d27a, glow: 0x6fd0ff }, { body: 0x6a3d8f, band: 0xe8b52e, lock: 0xfff0b0, glow: 0xffc83a }];
const W = 1.15, D = 0.72, H = 0.5;

function body(k: (typeof LOOKS)[number]) {
  const p = new Parts(); p.box(k.body, W, H, D, 0, H / 2 + 0.04, 0).box(0x241a14, W - 0.14, 0.03, D - 0.14, 0, H + 0.035, 0);
  for (const s of [-1, 1]) { p.box(k.band, 0.1, H + 0.03, D + 0.04, s * 0.38, H / 2 + 0.045, 0); for (const z of [-1, 1]) p.box(k.band, 0.13, 0.1, 0.13, s * (W / 2 - 0.05), 0.05, z * (D / 2 - 0.05)); p.cyl(k.band, 0.03, 0.03, 0.26, s * (W / 2 + 0.03), 0.34, 0, Math.PI / 2, 0, 0, 10); }
  for (const y of [0.17, 0.32]) p.box(0x1c1612, W - 0.02, 0.012, D + 0.012, 0, y, 0); return tight(p.build());
}
/** Gewölbter Deckel, das Scharnier liegt im Ursprung hinten unten */
function lid(k: (typeof LOOKS)[number]) {
  const p = new Parts(), R = D / 2, X = Math.PI / 2, half = (r: number, w: number) => new THREE.CylinderGeometry(r, r, w, 20, 1, false, 0, Math.PI).rotateZ(X);
  p.add(half(R, W), k.body, 0, 0, R, 0, 0, 0, 1, 0.72, 1).box(k.band, W, 0.03, D, 0, 0.005, R).box(0x2a1d15, W - 0.14, 0.02, D - 0.14, 0, -0.012, R); for (const s of [-1, 1]) p.add(half(R + 0.02, 0.1), k.band, s * 0.38, 0, R, 0, 0, 0, 1, 0.74, 1);
  p.box(k.lock, 0.2, 0.2, 0.07, 0, -0.03, D + 0.02).box(0x241a14, 0.05, 0.08, 0.02, 0, -0.04, D + 0.06); return tight(p.build());
}
const SIMPLE = [() => new Parts().box(0xf2efe6, 0.46, 0.34, 0.2, 0, 0.17, 0).box(0xd23a2e, 0.26, 0.08, 0.02, 0, 0.17, 0.105).box(0xd23a2e, 0.08, 0.26, 0.02, 0, 0.17, 0.105).box(0xd23a2e, 0.26, 0.08, 0.02, 0, 0.17, -0.105).box(0xd23a2e, 0.08, 0.26, 0.02, 0, 0.17, -0.105).box(0x8a8f94, 0.2, 0.05, 0.05, 0, 0.38, 0),
  () => new Parts().cyl(0x2f343a, 0.13, 0.13, 0.08, 0, 0.04, 0, 0, 0, 0, 18).cyl(0x58d8ff, 0.11, 0.11, 0.32, 0, 0.24, 0, 0, 0, 0, 18).cyl(0x2f343a, 0.13, 0.13, 0.08, 0, 0.44, 0, 0, 0, 0, 18).cyl(0xd9a441, 0.05, 0.05, 0.06, 0, 0.5, 0, 0, 0, 0, 12),
  () => vest(0x4f6b8a), () => vest(0x7a4fa0),
  () => new Parts().box(0x2b3036, 0.44, 0.2, 0.3, 0, 0.1, 0).box(0xe8b23a, 0.46, 0.05, 0.32, 0, 0.15, 0).cyl(0x8a9299, 0.05, 0.05, 0.34, 0, 0.27, 0, 0, 0, Math.PI / 2, 14).cyl(0x1c1f23, 0.07, 0.07, 0.1, 0.16, 0.27, 0, 0, 0, Math.PI / 2, 14)];
function vest(c: number) { const p = new Parts(); p.box(c, 0.46, 0.5, 0.2, 0, 0.3, 0); for (const s of [-1, 1]) p.box(c, 0.11, 0.2, 0.18, s * 0.16, 0.62, 0).box(0x23282e, 0.16, 0.14, 0.05, s * 0.12, 0.2, 0.12); return p.box(0x23282e, 0.48, 0.06, 0.22, 0, 0.36, 0).box(0xe6e2d6, 0.2, 0.09, 0.02, 0, 0.45, 0.11); }
/** Gleitschirm über allen, die noch in der Luft sind */
function chute() {
  const p = new Parts(); for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.27; p.box(i % 2 ? 0xffffff : 0xb8b8b8, 0.62, 0.07, 1.15, Math.sin(a) * 2.1, Math.cos(a) * 2.1 + 1.5, 0, 0, 0, -a); }
  for (const s of [-1, 1]) for (const k of [0.45, 0.9]) p.cyl(0x40464c, 0.012, 0.012, 2.3, s * k * 0.75, 2.45 - k * 0.12, 0, 0, 0, -s * k * 0.62, 5); return tight(p.build());
}

/** Alles von Skyblock und Battle Royale, was man anfassen kann: Truhen, Beute am Boden, Gleitschirme */
export class ChestProps {
  group = new THREE.Group(); private t = 0; private k: number[]; private seen: LastState | undefined; private moving = true;
  private bodies: THREE.InstancedMesh[] = []; private lids: THREE.InstancedMesh[] = []; private beams: THREE.InstancedMesh; private at: { tier: number; i: number }[] = [];
  private guns = new Map<number, THREE.Mesh>(); private things: THREE.InstancedMesh[]; private rings: THREE.InstancedMesh; private chutes: THREE.InstancedMesh;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3(1, 1, 1); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private c = new THREE.Color();
  constructor(private chests: Chest[], private mat: THREE.Material, private shadow: boolean, private bright: number) {
    const make = (g: THREE.BufferGeometry, m: THREE.Material, n: number, cast = shadow) => { const o = new THREE.InstancedMesh(g, m, Math.max(1, n)); o.frustumCulled = false; o.castShadow = o.receiveShadow = cast; this.group.add(o); return o; };
    LOOKS.forEach((l, t) => { const n = chests.filter((c) => c.tier === t).length; this.bodies.push(make(body(l), mat, n)); this.lids.push(make(lid(l), mat, n)); this.bodies[t].count = this.lids[t].count = n; });
    const n = [0, 0, 0]; for (const c of chests) this.at.push({ tier: c.tier, i: n[c.tier]++ });
    // Nur über den besten Truhen steht ein Lichtstrahl, den sieht man von weitem
    const light = (o: number) => new THREE.MeshBasicMaterial({ transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    this.beams = make(new THREE.CylinderGeometry(0.05, 0.3, 9, 12, 1, true).translate(0, 4.5, 0), light(0.2), chests.length, false); this.rings = make(new THREE.RingGeometry(0.34, 0.42, 28).rotateX(-Math.PI / 2), light(0.85), 80, false); this.rings.count = 0;
    this.things = SIMPLE.map((f) => { const o = make(tight(f().build()), mat, 80); o.count = 0; return o; }); this.chutes = make(chute(), mat, 32); this.chutes.count = 0;
    this.k = chests.map(() => 0); this.place();
  }
  private put(o: THREE.InstancedMesh, i: number, x: number, y: number, z: number, yaw: number, pitch = 0, s = 1) { o.setMatrixAt(i, this.m.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(pitch, yaw, 0)), this.s.setScalar(s))); }
  private place() {
    this.chests.forEach((c, n) => {
      const { tier, i } = this.at[n], yaw = c.rot * Math.PI / 2, [fx, fz] = FRONT[c.rot & 3], k = this.k[n], e = 1 - (1 - k) ** 3; this.put(this.bodies[tier], i, c.x, c.y, c.z, yaw);
      this.put(this.lids[tier], i, c.x - fx * D / 2, c.y + H + 0.05, c.z - fz * D / 2, yaw, -e * 1.9); this.put(this.beams, n, c.x, c.y + 0.5, c.z, 0, 0, tier === 2 ? Math.max(0.001, 1 - k) : 0.001); this.beams.setColorAt(n, this.c.set(LOOKS[tier].glow));
    });
    for (const o of [...this.bodies, ...this.lids, this.beams]) o.instanceMatrix.needsUpdate = true;
  }
  update(dt: number, s: LastState | undefined, cam: THREE.Vector3, air: RemoteState[], color: (id: number) => number) {
    this.t += dt;
    if (s) {
      // Deckel klappen auf, neue Runde: alle auf einmal wieder zu
      this.chests.forEach((_, i) => { const to = isOpen(s, i) ? 1 : 0; if (this.k[i] === to) return; this.moving = true; this.k[i] = to ? Math.min(1, this.k[i] + dt * 3.2) : 0; }); if (this.moving) { this.place(); this.moving = false; }
    }
    if (s !== this.seen) { this.seen = s; this.list = (s?.drops ?? []).map(toDrop); const ids = new Set(this.list.map((d) => d.id)); for (const [id, o] of this.guns) if (!ids.has(id)) { o.removeFromParent(); this.guns.delete(id); } }
    const n = this.things.map(() => 0); let r = 0;
    for (const d of this.list) {
      const y = d.y + 0.12 + Math.sin(this.t * 2 + d.id) * 0.04, far = Math.hypot(d.x - cam.x, d.z - cam.z) > 60;
      if (d.kind === Loot.GUN) {
        let o = this.guns.get(d.id); if (!o && !far) { o = new THREE.Mesh(gunGeometry(d.a, kitShapes(d.a, d.b)), this.mat); o.castShadow = this.shadow; this.guns.set(d.id, o); this.group.add(o); }
        if (o) { o.visible = !far; o.position.set(d.x, y + 0.38, d.z); o.rotation.set(0, this.t * 0.9 + d.id, 0.12); o.scale.setScalar(1.35); }
      } else if (!far) { const k = d.kind === Loot.HEAL ? 0 : d.kind === Loot.SPRING ? 1 : d.kind === Loot.VEST ? (d.a > 1 ? 3 : 2) : 4; this.put(this.things[k], n[k]++, d.x, y, d.z, this.t * 0.9 + d.id, 0, 1.1); }
      if (!far && r < 80) { this.put(this.rings, r, d.x, d.y + 0.03, d.z, 0, 0, d.kind === Loot.GUN ? 1.5 : 1); this.rings.setColorAt(r++, this.c.set(glowOf(d.kind, d.a, d.b)).multiplyScalar(this.bright * 0.6)); }
    }
    this.things.forEach((o, i) => { o.count = n[i]; o.instanceMatrix.needsUpdate = true; }); this.rings.count = r; this.rings.instanceMatrix.needsUpdate = true; if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;
    let c = 0; for (const p of air.slice(0, 32)) { this.put(this.chutes, c, p.x, p.y + 0.5, p.z, p.yaw); this.chutes.setColorAt(c++, this.c.set(color(p.id))); } this.chutes.count = c; this.chutes.instanceMatrix.needsUpdate = true; if (this.chutes.instanceColor) this.chutes.instanceColor.needsUpdate = true;
  }
  private list: ReturnType<typeof toDrop>[] = [];
  reset() { for (const o of this.guns.values()) o.removeFromParent(); this.guns.clear(); this.list = []; this.seen = undefined; this.k.fill(0); this.moving = false; this.place(); }
}
/** Farbe des Rings am Boden: je mehr Aufsätze, desto edler */
const glowOf = (kind: number, a: number, b: number) => { if (kind === Loot.HEAL) return 0xff6a5a; if (kind === Loot.SPRING) return 0x58d8ff; if (kind === Loot.VEST) return a > 1 ? 0xb46aff : 0x6a9aff; if (kind === Loot.PART) return 0xffc83a; const m = Math.floor(b / 64); let n = 0; for (let s = 0; s < 4; s++) if (Math.floor(m / 8 ** s) % 8) n++; return [0xe6e2d6, 0x7fe08a, 0x6fb8ff, 0xffb02e, 0xffb02e][n]; };
/** Wer gerade am Schirm hängt: in der Luft und weit über dem Boden */
export const gliding = (list: RemoteState[], w: World) => list.filter((p) => p.alive && !p.grounded && p.y > 3 && p.y - w.floor(p.x, p.y + 0.1, p.z) > 4);
