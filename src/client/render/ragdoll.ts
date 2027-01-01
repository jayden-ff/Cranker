import * as THREE from 'three';
import { rampTop, type Solid, type World } from '../../shared/collision';
import { ENERGY } from './sparks';
import { WEAPONS } from '../../shared/weapons';
import { B, FORE, type Figure } from './fighter';
import { MUZZLE } from './guns';

/**
 * Ragdolls: nach einem Abschuss übernimmt die Physik die Gelenke der Figur. Ein Körper sind 16 Punkte mit festen Abständen
 * (dazu einer je abgetrenntem Teil), die gegen dieselben Quader stoßen wie die Spieler. Nur Optik: der Server weiß nichts davon.
 * Wer liegt, schläft und kostet dann nur noch das Zeichnen.
 */
const HR = 0, SR = 2, N = 4, H = 5, ER = 6, HA = 8, KR = 10, AR = 12, G = 14, M = 15, ROOTS = 16, COUNT = 21;
/** Radius der Punkte in Metern */
const RAD = [0.11, 0.11, 0.12, 0.12, 0.07, 0.15, 0.055, 0.055, 0.055, 0.055, 0.07, 0.07, 0.075, 0.075, 0.035, 0.035, 0.07, 0.07, 0.07, 0.08, 0.08];
/** Leichte Teile geben eher nach */
const EASY = [0.5, 0.5, 0.5, 0.5, 0.7, 0.9, 1, 1, 1.3, 1.3, 0.9, 0.9, 1.1, 1.1, 1, 1, 0.9, 1, 1, 0.8, 0.8];
const GRAV = 17, FAST = 12, STEP = 1 / 75, SINK = 0.9;
/** Was sich abtrennen lässt: Kopf, rechter und linker Arm, rechtes und linkes Bein */
export const Cut = { HEAD: 1, ARM_R: 2, ARM_L: 4, LEG_R: 8, LEG_L: 16 } as const;

/** Punkt mit Radius r aus allen Körpern schieben. (ox, oy, oz) ist, wo er vorher war. Gibt die Richtung der letzten Berührung zurück */
const face = { x: 0, y: 0, z: 0, hit: false };
export function pushOut(p: Float32Array, i: number, ox: number, oy: number, oz: number, r: number, solids: readonly Solid[]) {
  face.hit = false;
  for (const s of solids) {
    const x = p[i], y = p[i + 1], z = p[i + 2]; if (x <= s.x0 - r || x >= s.x1 + r || z <= s.z0 - r || z >= s.z1 + r || y <= s.y0 - r || y >= s.y1 + r) continue;
    let nx = 0, ny = 1, nz = 0, top: number, was: boolean;
    if (s.ramp === undefined) { top = s.y1 + r - y; was = oy >= s.y1 + r - 1e-3; }
    else {
      // Schräge: Abstand zur Ebene statt zur Oberkante
      const h = s.y1 - s.y0, l = s.ramp < 2 ? s.x1 - s.x0 : s.z1 - s.z0, k = 1 / Math.hypot(h, l), a = -h * k; ny = l * k; nx = s.ramp === 0 ? a : s.ramp === 1 ? -a : 0; nz = s.ramp === 2 ? a : s.ramp === 3 ? -a : 0;
      top = r - (y - rampTop(s, x, z, 0)) * ny; if (top <= 0) continue; was = (oy - rampTop(s, ox, oz, 0)) * ny >= r - 1e-3;
    }
    // Zurück zu der Seite, von der er kam. Steckte er schon drin, dann auf dem kürzesten Weg hinaus
    let best = was ? top - 9 : top; const side = (d: number, out: boolean, a: number, b: number, c: number) => { const k = out ? d - 9 : d; if (k < best) { best = k; top = d; nx = a; ny = b; nz = c; } };
    side(x - s.x0 + r, ox <= s.x0 - r + 1e-3, -1, 0, 0); side(s.x1 + r - x, ox >= s.x1 + r - 1e-3, 1, 0, 0); side(z - s.z0 + r, oz <= s.z0 - r + 1e-3, 0, 0, -1); side(s.z1 + r - z, oz >= s.z1 + r - 1e-3, 0, 0, 1); side(y - s.y0 + r, oy <= s.y0 - r + 1e-3, 0, -1, 0);
    p[i] += nx * top; p[i + 1] += ny * top; p[i + 2] += nz * top; face.x = nx; face.y = ny; face.z = nz; face.hit = true;
  }
  return face;
}

const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), up = new THREE.Vector3(), q = new THREE.Quaternion(), turn = new THREE.Quaternion(), mat = new THREE.Matrix4();
/** Knochen, der von einem Punkt zum nächsten zeigt, und wie er am Anfang stand */
interface Limb { bone: number; from: number; to: number; q: THREE.Quaternion; dir: THREE.Vector3; chest: boolean }
/** Körperteil, das starr an Hüfte oder Brust hängt */
interface Fixed { bone: number; q: THREE.Quaternion; off: THREE.Vector3; chest: boolean }
export interface Stump { at: number; to: number; limb: boolean; r: number }

export class Ragdoll {
  readonly p = new Float32Array(COUNT * 3); readonly v = new Float32Array(COUNT * 3); private o = new Float32Array(COUNT * 3); private on = new Uint8Array(COUNT);
  private links: [number, number, number, number][] = []; private limbs: Limb[] = []; private fixed: Fixed[] = []; private hip0 = new THREE.Quaternion(); private chest0 = new THREE.Quaternion(); private footRel: THREE.Quaternion[] = [];
  readonly s: number; t = 0; private quiet = 0; asleep = false; /** Zeit seit dem Versinken, 0 = liegt noch */ sink = 0; stumps: Stump[] = []; mid = new THREE.Vector3(); private solids: Solid[] = []; /** ist zur Ruhe gekommen: jetzt entsteht die Lache */ settled = false; private was = new THREE.Vector3(); /** Bewegung im letzten Bild, fürs TAA */ moved = new THREE.Vector3();

  constructor(readonly fig: Figure, private world: World, readonly cut: number, /** der Kopf ist geplatzt */ readonly burst: boolean, public life: number) {
    const f = fig, s = (this.s = f.root.scale.x), R = f.root, bone = (i: number) => f.bones[i]; R.updateMatrixWorld(true); const rq = R.quaternion.clone();
    const put = (i: number, l: THREE.Vector3) => { l.applyMatrix4(R.matrixWorld); this.p[i * 3] = l.x; this.p[i * 3 + 1] = l.y; this.p[i * 3 + 2] = l.z; this.on[i] = 1; };
    const at = (i: number, k: number) => put(i, a.copy(bone(k).position)), tip = (i: number, k: number, y: number) => put(i, a.set(0, y, 0).applyQuaternion(bone(k).quaternion).add(bone(k).position));
    at(N, B.HEAD); tip(H, B.HEAD, 0.2);
    for (let k = 0; k < 2; k++) { at(HR + k, B.LEG_R + k); at(SR + k, B.ARM_R + k); at(ER + k, B.FORE_R + k); tip(HA + k, B.FORE_R + k, -FORE); at(KR + k, B.SHIN_R + k); at(AR + k, B.FOOT_R + k); }
    if (f.gun.visible) { put(G, a.copy(f.gun.position)); put(M, a.set(0, 0, -Math.max(0.3, MUZZLE[f.armed])).applyQuaternion(f.gun.quaternion).add(f.gun.position)); this.link(G, M); }
    // Ab hier zeigen die Gelenke in Weltrichtungen, die Figur selbst dreht sich nicht mehr mit
    for (const k of f.bones) k.quaternion.premultiply(rq); f.gun.quaternion.premultiply(rq); R.quaternion.identity();
    const limbs: [number, number, number, number][] = [[Cut.HEAD, 0, N, H], [Cut.ARM_R, 1, SR, ER], [Cut.ARM_L, 2, SR + 1, ER + 1], [Cut.LEG_R, 3, HR, KR], [Cut.LEG_L, 4, HR + 1, KR + 1]], root: number[] = [];
    for (const [bit, n, from, to] of limbs) {
      let r = from;
      if (cut & bit) { r = ROOTS + n; for (let j = 0; j < 3; j++) this.p[r * 3 + j] = this.p[from * 3 + j]; this.on[r] = 1; this.stumps.push({ at: from, to, limb: false, r: n ? (n > 2 ? 0.085 : 0.07) : 0.075 }); if (n || !burst) this.stumps.push({ at: r, to, limb: true, r: n ? (n > 2 ? 0.075 : 0.065) : 0.08 }); }
      root.push(r); this.link(r, to);
    }
    // Rumpf: vier Ecken, die Diagonalen sind weicher, damit er sich verdrehen kann
    this.link(0, 1); this.link(2, 3); this.link(0, 2); this.link(1, 3); this.link(0, 3, 0.45); this.link(1, 2, 0.45); this.link(N, SR); this.link(N, SR + 1); this.link(N, HR, 0.6); this.link(N, HR + 1, 0.6);
    for (let k = 0; k < 2; k++) { this.link(ER + k, HA + k); this.link(KR + k, AR + k); this.limb(B.ARM_R + k, root[1 + k], ER + k, true); this.limb(B.FORE_R + k, ER + k, HA + k, true); this.limb(B.LEG_R + k, root[3 + k], KR + k, false); this.limb(B.SHIN_R + k, KR + k, AR + k, false); this.footRel.push(bone(B.SHIN_R + k).quaternion.clone().invert().multiply(bone(B.FOOT_R + k).quaternion)); }
    this.limb(B.HEAD, root[0], H, true);
    this.basis(HR); this.hip0.copy(q); this.basis(SR); this.chest0.copy(q);
    for (const [k, chest] of [[B.HIP, false], [B.CHEST, true], [B.FLAP_R, true], [B.FLAP_L, true]] as const) this.fixed.push({ bone: k, q: bone(k).quaternion.clone(), off: bone(k).position.clone().applyMatrix4(R.matrixWorld).sub(this.centre(chest ? SR : HR, b)), chest });
    if (burst) bone(B.HEAD).scale.setScalar(1e-4);
    for (const k of f.bones) k.matrixAutoUpdate = false; f.mesh.boundingSphere!.radius = cut ? 3.2 : 1.9; this.pose(); this.was.copy(this.mid); this.moved.set(0, 0, 0);
  }
  private link(i: number, j: number, k = 1) { const p = this.p; this.links.push([i, j, Math.hypot(p[i * 3] - p[j * 3], p[i * 3 + 1] - p[j * 3 + 1], p[i * 3 + 2] - p[j * 3 + 2]), k]); }
  private limb(bone: number, from: number, to: number, chest: boolean) { this.limbs.push({ bone, from, to, q: this.fig.bones[bone].quaternion.clone(), dir: this.at(to, new THREE.Vector3()).sub(this.at(from, b)).normalize(), chest }); }
  at(i: number, out: THREE.Vector3) { return out.fromArray(this.p, i * 3); }
  private centre(i: number, out: THREE.Vector3) { const p = this.p; return out.set((p[i * 3] + p[i * 3 + 3]) / 2, (p[i * 3 + 1] + p[i * 3 + 4]) / 2, (p[i * 3 + 2] + p[i * 3 + 5]) / 2); }
  /** Lage von Hüfte (0) oder Brust (2): rechts, oben, hinten. Landet in q */
  private basis(i: number) {
    this.at(i, a).sub(this.at(i + 1, b)); this.centre(SR, up).sub(this.centre(HR, b)).normalize(); a.addScaledVector(up, -a.dot(up)).normalize(); c.crossVectors(a, up); q.setFromRotationMatrix(mat.makeBasis(a, up, c));
  }

  /** Allen Punkten Tempo geben, oder nur einem */
  kick(x: number, y: number, z: number, wild = 0, only = -1) {
    for (let i = 0; i < COUNT; i++) if (this.on[i] && (only < 0 || only === i)) { const r = () => (Math.random() * 2 - 1) * wild; this.v[i * 3] += x + r(); this.v[i * 3 + 1] += y + r(); this.v[i * 3 + 2] += z + r(); } this.wake();
  }
  wake() { this.asleep = false; this.quiet = 0; }
  /** Druckwelle */
  blast(x: number, y: number, z: number, r: number) {
    const R = r * 1.35 + 0.4; if (Math.hypot(this.mid.x - x, this.mid.y - y, this.mid.z - z) > R + 1.2) return; let any = false;
    for (let i = 0; i < COUNT; i++) { if (!this.on[i]) continue; const dx = this.p[i * 3] - x, dy = this.p[i * 3 + 1] - y, dz = this.p[i * 3 + 2] - z, d = Math.hypot(dx, dy, dz) || 1, k = 1 - d / R; if (k <= 0) continue; any = true; this.v[i * 3] += dx / d * 9 * k; this.v[i * 3 + 1] += (dy / d * 3 + 4) * k; this.v[i * 3 + 2] += dz / d * 9 * k; } if (any) this.wake();
  }

  /** false, sobald er verschwunden ist */
  update(dt: number): boolean {
    this.t += dt; if (this.t > this.life) { this.sink += dt; this.fig.root.position.y = this.mid.y - 0.95 * this.s - (this.sink / SINK) ** 2 * 0.5 * this.s; if (this.sink >= SINK || this.mid.y < -40) return false; this.asleep = true; return true; }
    if (this.asleep || dt <= 0) { this.moved.set(0, 0, 0); return true; }
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < COUNT; i++) if (this.on[i]) { const x = this.p[i * 3], z = this.p[i * 3 + 2]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    // Die Liste der Welt wird wiederverwendet, also kopieren
    const near = this.world.near(x0 - 0.9, z0 - 0.9, x1 + 0.9, z1 + 0.9); this.solids.length = 0; for (const s of near) this.solids.push(s);
    const n = Math.min(4, Math.max(1, Math.ceil(dt / STEP - 0.01))), h = Math.min(dt / n, 0.02); let fast = 0; for (let i = 0; i < n; i++) fast = this.step(h);
    this.pose(); this.moved.subVectors(this.mid, this.was); this.was.copy(this.mid);
    this.quiet = fast < 0.35 ? this.quiet + dt : 0; if (this.quiet > 0.35 || this.t > 7) { this.asleep = true; this.settled = true; }
    return this.mid.y > -40;
  }
  private step(h: number): number {
    const { p, v, o, on, s } = this, drag = Math.exp(-0.6 * h); o.set(p);
    for (let i = 0; i < COUNT; i++) { if (!on[i]) continue; const k = i * 3; v[k + 1] -= GRAV * h; const l = Math.hypot(v[k], v[k + 1], v[k + 2]), m = (l > FAST ? FAST / l : 1) * drag; for (let j = 0; j < 3; j++) { v[k + j] *= m; p[k + j] += v[k + j] * h; } }
    for (let it = 0; it < 6; it++) {
      for (const [i, j, len, k] of this.links) this.pull(i, j, len, k);
      // Gelenke: nicht ganz zusammenklappen, Beine nicht ineinander, Knie nur nach vorn, Ellbogen nur nach hinten
      this.apart(KR, KR + 1, 0.17 * s); this.apart(AR, AR + 1, 0.15 * s); this.apart(HA, HA + 1, 0.1 * s);
      if (!(this.cut & Cut.HEAD)) { this.apart(H, SR, 0.27 * s); this.apart(H, SR + 1, 0.27 * s); this.apart(H, HR, 0.58 * s); this.apart(H, HR + 1, 0.58 * s); }
      this.basis(HR); const fx = -c.x, fy = -c.y, fz = -c.z;
      for (let k = 0; k < 2; k++) {
        if (!(this.cut & (Cut.LEG_R << k))) { this.apart(HR + k, AR + k, 0.3 * s); this.apart(KR + k, SR + k, 0.36 * s); this.hinge(HR + k, KR + k, AR + k, fx, fy, fz); }
        if (!(this.cut & (Cut.ARM_R << k))) { this.apart(SR + k, HA + k, 0.18 * s); this.hinge(SR + k, ER + k, HA + k, -fx, -fy, -fz); }
      }
      if (it % 2) for (let i = 0; i < COUNT; i++) if (on[i]) pushOut(p, i * 3, o[i * 3], o[i * 3 + 1], o[i * 3 + 2], RAD[i] * s, this.solids);
    }
    let fast = 0;
    for (let i = 0; i < COUNT; i++) {
      if (!on[i]) continue; const k = i * 3, e = pushOut(p, k, o[k], o[k + 1], o[k + 2], RAD[i] * s + 0.004, this.solids); for (let j = 0; j < 3; j++) v[k + j] = (p[k + j] - o[k + j]) / h;
      if (e.hit) { const d = v[k] * e.x + v[k + 1] * e.y + v[k + 2] * e.z, f = Math.exp(-9 * h), out = d > 0 ? d * 0.25 : d; v[k] = (v[k] - e.x * d) * f + e.x * out; v[k + 1] = (v[k + 1] - e.y * d) * f + e.y * out; v[k + 2] = (v[k + 2] - e.z * d) * f + e.z * out; }
      fast = Math.max(fast, Math.hypot(v[k], v[k + 1], v[k + 2]));
    }
    return fast;
  }
  private pull(i: number, j: number, len: number, k: number) {
    const p = this.p, x = i * 3, y = j * 3, dx = p[y] - p[x], dy = p[y + 1] - p[x + 1], dz = p[y + 2] - p[x + 2], d = Math.hypot(dx, dy, dz) || 1e-4, wi = EASY[i], wj = EASY[j], m = (d - len) / d / (wi + wj) * k;
    p[x] += dx * m * wi; p[x + 1] += dy * m * wi; p[x + 2] += dz * m * wi; p[y] -= dx * m * wj; p[y + 1] -= dy * m * wj; p[y + 2] -= dz * m * wj;
  }
  private apart(i: number, j: number, len: number) { const p = this.p, dx = p[j * 3] - p[i * 3], dy = p[j * 3 + 1] - p[i * 3 + 1], dz = p[j * 3 + 2] - p[i * 3 + 2]; if (dx * dx + dy * dy + dz * dz < len * len) this.pull(i, j, len, 0.5); }
  /** Das mittlere Gelenk darf nur nach (x, y, z) ausknicken */
  private hinge(i: number, j: number, k: number, x: number, y: number, z: number) {
    const p = this.p, d = (p[j * 3] - (p[i * 3] + p[k * 3]) / 2) * x + (p[j * 3 + 1] - (p[i * 3 + 1] + p[k * 3 + 1]) / 2) * y + (p[j * 3 + 2] - (p[i * 3 + 2] + p[k * 3 + 2]) / 2) * z; if (d >= 0) return; const m = -d * 0.4;
    p[j * 3] += x * m; p[j * 3 + 1] += y * m; p[j * 3 + 2] += z * m; for (const o of [i, k]) { p[o * 3] -= x * m / 2; p[o * 3 + 1] -= y * m / 2; p[o * 3 + 2] -= z * m / 2; }
  }

  /** Aus den Punkten wieder Gelenke machen */
  private pose() {
    const f = this.fig, s = this.s, root = f.root.position; this.centre(HR, a); this.centre(SR, b); this.mid.addVectors(a, b).multiplyScalar(0.5); root.set(this.mid.x, this.mid.y - 0.95 * s, this.mid.z);
    const local = (bone: THREE.Object3D, w: THREE.Vector3) => { bone.position.copy(w).sub(root).divideScalar(s); };
    this.basis(HR); const hip = q.clone().multiply(turn.copy(this.hip0).invert()); this.basis(SR); const chest = q.clone().multiply(turn.copy(this.chest0).invert());
    for (const k of this.fixed) { const o = f.bones[k.bone], r = k.chest ? chest : hip; o.quaternion.multiplyQuaternions(r, k.q); this.centre(k.chest ? SR : HR, a).add(b.copy(k.off).applyQuaternion(r)); local(o, a); o.updateMatrix(); }
    for (const l of this.limbs) {
      // Erst mit dem Rumpf mitdrehen, dann auf kürzestem Weg in die Richtung der beiden Punkte: so verdreht sich nie etwas ruckartig
      const o = f.bones[l.bone], r = l.chest ? chest : hip; b.copy(l.dir).applyQuaternion(r); this.at(l.from, c); local(o, c); a.copy(this.at(l.to, a)).sub(c).normalize(); o.quaternion.multiplyQuaternions(turn.setFromUnitVectors(b, a), q.multiplyQuaternions(r, l.q)); o.updateMatrix();
    }
    for (let k = 0; k < 2; k++) { const o = f.bones[B.FOOT_R + k]; local(o, this.at(AR + k, a)); o.quaternion.multiplyQuaternions(f.bones[B.SHIN_R + k].quaternion, this.footRel[k]); o.updateMatrix(); }
    if (this.on[G]) { local(f.gun, this.at(G, a)); b.set(0, 0, -1).applyQuaternion(f.gun.quaternion); this.at(M, c).sub(a).normalize(); f.gun.quaternion.premultiply(turn.setFromUnitVectors(b, c)); }
  }
  /** Was weit vom Rumpf weg liegt, braucht im Schattenbild einen eigenen Fleck */
  shade(out: { x: number; y: number; z: number; r: number }[]) {
    const s = this.s, m = this.mid, p = this.p; out.push({ x: m.x, y: m.y - this.sink * 0.3, z: m.z, r: 1.5 * s });
    for (let i = 0; i < COUNT; i++) if (this.on[i]) { const k = i * 3; if (Math.hypot(p[k] - m.x, p[k + 1] - m.y, p[k + 2] - m.z) > 1.05 * s) out.push({ x: p[k], y: p[k + 1], z: p[k + 2], r: 0.55 * s }); }
  }
}

/** Was eine Waffe mit dem Körper macht */
export interface Wound { power: number; lift: number; cut: number; burst: boolean; blast: boolean; chunks: number }
/** rnd nur für Tests. mob = Zombie, die sind morscher; boss zerfällt immer */
export function woundOf(w: number, head: boolean, mob: boolean, boss = false, rnd: () => number = Math.random): Wound {
  const g = WEAPONS[w], blast = !!g?.proj && g.proj.radius >= 2, out: Wound = { power: 1, lift: 1, cut: 0, burst: false, blast, chunks: 0 }; if (!g && !boss) return { ...out, power: 0.3 };
  const limb = () => [Cut.ARM_R, Cut.ARM_L, Cut.LEG_R, Cut.LEG_L][Math.floor(rnd() * 4)], hard = g ? g.damage * (head ? g.head : 1) * (g.pellets > 4 && !g.melee ? g.pellets * 0.6 : 1) : 50;
  out.power = Math.min(2.4, 0.7 + hard / 75); out.lift = g?.pellets && g.pellets > 4 ? 2 : 1;
  if (boss || blast) { for (const b of Object.values(Cut)) if (rnd() < (boss ? 0.8 : 0.5)) out.cut |= b; if (!out.cut) out.cut = limb(); out.burst = rnd() < 0.5; out.chunks = 9; out.lift = 2; }
  else if (w === 34 || w === 35 || w === 36) { out.cut = rnd() < 0.5 ? Cut.HEAD : limb(); out.chunks = 2; }
  else if (head && hard >= 70) { out.cut = Cut.HEAD; out.burst = rnd() < 0.6; out.chunks = out.burst ? 7 : 2; }
  else if (!ENERGY[w] && g!.pellets > 4 && !g!.melee && rnd() < 0.5) { out.cut = limb(); out.chunks = 4; }
  else if (mob && rnd() < 0.3) { out.cut = head ? Cut.HEAD : limb(); out.chunks = 2; }
  if (!(out.cut & Cut.HEAD)) out.burst = false; return out;
}
