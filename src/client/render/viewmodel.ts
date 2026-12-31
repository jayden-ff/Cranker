import * as THREE from 'three';
import { WEAPONS } from '../../shared/weapons';
import { gunModel, PART_NAMES, sightOf, SPECS, type GunModel, type Kit, type PartName, type Spec } from './guns';
import { FINGER_POSES, Hands, type FingerPose } from './hands';

/**
 * Waffe und Hände in der Ich-Ansicht. Alles hier ist nur Bild: Treffer, Munition und Zeiten kommen aus stepGun.
 * Die Bewegung setzt sich aus Schichten zusammen, die sich addieren: Haltung (Hüfte, Zielen, Rennen, Rutschen), Federn (Rückstoß, Mausschwung,
 * Aufkommen), Schritte und Handlungen (Laden, Repetieren, Ziehen, Ansehen). Kein Wert springt, jede Schicht blendet weich.
 */
const SCALE = 0.4, REF = Math.tan(27.5 * Math.PI / 180);
/** Haltung an der Hüfte: rechts unten, dicht am Körper */
const HIP = new THREE.Vector3(0.168, -0.188, -0.4);

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), smooth = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); }, ease = (dt: number, k: number) => 1 - Math.exp(-dt * k);
/** Wert auf einer Zeitleiste: Paare aus Zeit und Wert, dazwischen weich */
function key(t: number, k: readonly (readonly [number, number])[]) { if (t <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (t < k[i][0]) { const [a, x] = k[i - 1], [b, y] = k[i]; return x + (y - x) * smooth((t - a) / (b - a)); } return k[k.length - 1][1]; }
const ramp = (t: number, a: number, b: number, c: number, d: number) => smooth((t - a) / (b - a)) * (1 - smooth((t - c) / (d - c)));

/** Feder mit kleinen festen Rechenschritten, damit sie bei jeder Bildrate gleich schwingt */
class Spring { x = 0; v = 0; constructor(private k: number, private d: number) {} step(to: number, h: number) { this.v += ((to - this.x) * this.k - this.v * this.d) * h; this.x += this.v * h; } }

/** Griffstelle: Berührungspunkt der Handfläche, Fingerrichtung, Richtung der Handfläche */
interface Hold { p: THREE.Vector3; q: THREE.Quaternion; f: FingerPose }
const M = new THREE.Matrix4(), bx = V(), by = V(), bz = V();
function hold(c: THREE.Vector3, d: THREE.Vector3, n: THREE.Vector3, f: FingerPose, off = 0.019): Hold {
  bz.copy(d).normalize().negate(); by.copy(n).negate().addScaledVector(bz, n.dot(bz)).normalize(); bx.crossVectors(by, bz);
  const q = new THREE.Quaternion().setFromRotationMatrix(M.makeBasis(bx, by, bz)); return { p: c.clone().addScaledVector(by, off).addScaledVector(bz, 0.064), q, f };
}
/** Rechte Hand am Griff */
const GRIP = hold(V(0.012, -0.052, 0.052), V(-0.3, -0.16, -1), V(-1, -0.08, 0.02), 'grip', 0.02);
const KNIFE = hold(V(0.004, 0.026, 0.0), V(-0.55, -0.1, -0.65), V(-0.75, 0.25, 0.6), 'fist', 0.02);

function support(s: Spec): Hold {
  const [x, y, f, kind] = s.hand;
  if (kind === 'pistol') return hold(V(-0.026, -0.058, 0.03), V(0.36, -0.3, -1), V(1, 0.1, 0.25), 'wrap', 0.018);
  if (kind === 'fore') return hold(V(-0.012, y - 0.03, -f + 0.018), V(0.38, -0.12, -1), V(1, 0.05, 0.1), 'wrap', 0.019);
  if (kind === 'top') return hold(V(x, y, -f), V(0.9, -0.1, -0.35), V(0.1, -1, 0), 'wrap', 0.018);
  if (kind === 'shaft') return hold(V(x - 0.006, y, -f), V(0.94, 0.2, -0.3), V(0.2, 1, 0.05), 'fist', 0.014);
  return hold(V(x - 0.008, y, -f), V(0.86, 0.1, -0.5), V(0.16, 1, 0.1), 'under', 0.011);
}
/** Linke Hand am Magazin */
function magHold(s: Spec): Hold {
  const [y, f] = s.mag!, o = s.out ?? [0, -1, 0];
  if (o[1] > 0.3) return hold(V(-0.008, y - 0.004, -f), V(0.85, -0.12, -0.5), V(0.15, -1, 0), 'hold', 0.02);
  if (o[0] < -0.6) return hold(V(-0.075, y + 0.07, -f), V(0.35, 0.2, -0.9), V(1, 0.2, 0), 'hold', 0.02);
  if (s.hand[3] === 'pistol') return hold(V(-0.004, y - 0.006, -f), V(0.55, 0.35, -0.75), V(0.1, 1, 0.45), 'hold', 0.02);
  return hold(V(-0.01, y + 0.042, -f - 0.026), V(0.72, 0.42, -0.35), V(0.42, 0.2, 0.9), 'hold', 0.018);
}
const FREE = hold(V(-0.42, -0.52, 0.12), V(0.35, 0.3, -1), V(0.8, 0.2, 0), 'open');
const boltHold = (s: Spec): Hold | null => { const b = s.bolt; if (!b) return null; if (b[0] > 0) return hold(V(b[0] + 0.01, b[1], -b[2]), V(-0.45, 0.35, -0.8), V(-0.8, 0.1, 0.5), 'hook', 0.03); return hold(V(b[0] - 0.012, b[1] + 0.01, -b[2] - 0.012), V(0.85, 0.12, 0.12), V(0.05, -0.35, 0.9), 'hook', 0.034); };

/** Handgriff, zu dem ein Geräusch gehört */
export type Cue = 'out' | 'in' | 'bolt' | 'shell' | 'pump' | 'open' | 'close' | 'cell' | 'raise' | 'look' | 'slash' | 'cock' | 'spin' | 'lever';
/** Zeitpunkte der Geräusche als Anteil der Ladezeit */
const CUES: Record<Spec['reload'], [number, Cue][]> = {
  mag: [[0.17, 'out'], [0.6, 'in'], [0.8, 'bolt']], drop: [[0.1, 'out'], [0.5, 'in'], [0.76, 'bolt']], shell: [[0.24, 'shell'], [0.44, 'shell'], [0.64, 'shell'], [0.82, 'pump']], break: [[0.1, 'open'], [0.42, 'shell'], [0.6, 'shell'], [0.8, 'close']],
  rocket: [[0.62, 'in'], [0.8, 'close']], revolver: [[0.08, 'open'], [0.5, 'shell'], [0.8, 'close']], drum: [[0.24, 'shell'], [0.46, 'shell'], [0.68, 'shell'], [0.85, 'close']], bow: [[0.4, 'cock'], [0.76, 'shell']], none: [],
};
export interface Motion { weapon: number; aim: boolean; speed: number; /** Tempo nach vorn */ ahead: number; /** Tempo nach rechts */ side: number; grounded: boolean; sliding: boolean; crouched: boolean; lean: number; /** 1 bis 0, 0 = lädt nicht */ reload: number; ammo: number; dx: number; dy: number; vy: number; /** Schrittzähler: eine ganze Zahl pro Schritt */ walk: number; /** senkrechtes Sichtfeld in Grad */ fov: number; visible: boolean; /** Abzug gedrückt */ trigger?: boolean }

/** Mündungsfeuer: gezackter Stern, dazu eine Flamme nach vorn */
function flare() {
  const p: number[] = [], n = 7; let r = 0.13;
  for (let i = 0; i < n; i++) { const w = i / n * Math.PI * 2, b = 0.32; r = [0.17, 0.1, 0.14, 0.09, 0.16, 0.11, 0.12][i]; p.push(0, 0, 0, Math.cos(w - b) * 0.035, Math.sin(w - b) * 0.035, 0, Math.cos(w) * r, Math.sin(w) * r, 0, 0, 0, 0, Math.cos(w) * r, Math.sin(w) * r, 0, Math.cos(w + b) * 0.035, Math.sin(w + b) * 0.035, 0); }
  for (let i = 0; i < 3; i++) { const w = i / 3 * Math.PI, x = Math.cos(w) * 0.035, y = Math.sin(w) * 0.035; p.push(x, y, 0, -x, -y, 0, 0, 0, -0.3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); return g;
}
const EMPTY = new THREE.BufferGeometry(); EMPTY.setAttribute('position', new THREE.Float32BufferAttribute([], 3));

export class ViewModel {
  root = new THREE.Group(); hands: Hands; onCue: (c: Cue) => void = () => {};
  /** 0 = Hüfte, 1 = am Auge. Die Kamera zoomt mit demselben Wert, dann passt beides zusammen. */
  aim = 0; /** Kippen der Kamera um die Blickachse, das Fadenkreuz bleibt stehen */ roll = 0;
  private gun = new THREE.Group(); private mesh: Record<PartName, THREE.Mesh>; private old: THREE.Mesh; private flash: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private id = -1; private next = -1; private model!: GunModel; private spec: Spec = SPECS[0]; private set: Kit | undefined; private kits = new Map<number, Kit>(); private L!: Hold; private mag: Hold | null = null; private bolt: Hold | null = null;
  // Federn: Rückstoß nach hinten, hoch, seitlich, Rolle; Mausschwung; Fallen und Aufkommen
  private kz = new Spring(520, 26); private kx = new Spring(430, 22); private ky = new Spring(300, 19); private kr = new Spring(380, 20); private sx = new Spring(150, 17); private sy = new Spring(150, 17); private air = new Spring(170, 15); private bump = new Spring(240, 17); private springs = [this.kz, this.kx, this.ky, this.kr, this.sx, this.sy, this.air, this.bump];
  private aimT = 0; private run = 0; private slide = 0; private bobW = 0; private crouch = 0; private side = 0; private lean = 0; private t = 0; private since = 9; private action = 0; private spin = 0; private spinTo = 0; private flashT = 0; private draw = 1; private lower = 0; private look = 0; private dry = false; private p0 = 0; private oldT = 9; private swing = 1; private hand = 1;
  private hp = [V(), V()]; private hq = [new THREE.Quaternion(), new THREE.Quaternion()]; private elbow = [V(), V()]; private fp: FingerPose[] = ['grip', 'under'];

  constructor(mat: THREE.Material, handMat: THREE.Material) {
    const mesh = () => { const m = new THREE.Mesh(EMPTY, mat); this.gun.add(m); return m; };
    this.mesh = Object.fromEntries(PART_NAMES.map((n) => [n, mesh()])) as Record<PartName, THREE.Mesh>; this.old = mesh(); this.old.visible = false;
    this.flash = new THREE.Mesh(flare(), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2, 0.8), side: THREE.DoubleSide })); this.flash.visible = false; this.gun.add(this.flash);
    this.hands = new Hands(handMat, 0x3aa6a6); this.root.add(this.gun, this.hands.mesh); this.root.scale.setScalar(SCALE); this.wear(0);
    // Zuerst zeichnen: was die Waffe verdeckt, muss dann niemand mehr berechnen
    this.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.renderOrder = -4; o.castShadow = false; o.frustumCulled = false; });
  }
  /** Ärmel in der eigenen Spielerfarbe */
  set sleeve(c: number) { this.hands.dress(c); }
  /** Ausrüstung einer Waffe setzen, null nimmt alles ab */
  kit(id: number, k: Kit | null) { if (this.kits.get(id)?.key === k?.key) return; if (k) this.kits.set(id, k); else this.kits.delete(id); if (id === this.id) this.wear(id); }
  private wear(id: number) {
    this.id = id; const s = (this.spec = SPECS[id]); this.set = this.kits.get(id); this.model = gunModel(id, this.set); for (const n of PART_NAMES) { const m = this.mesh[n]; m.geometry = this.model[n] ?? EMPTY; m.visible = !!this.model[n] && n !== 'round'; m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.setScalar(1); }
    this.L = support(s); this.mag = s.mag ? magHold(s) : null; this.bolt = boltHold(s); this.flash.position.set(0, s.end[1], -s.end[0] - (this.set?.muzzle?.len ?? 0) - 0.01); this.old.visible = false; this.oldT = 9; this.spin = this.spinTo = 0;
  }
  /** Waffe ansehen: dreht sie einmal ins Licht */
  inspect() { if (this.look === 0 && this.p0 === 0 && this.aimT < 0.1 && this.since > 0.4) { this.look = 0.0001; this.onCue('look'); } }
  /** Aufkommen, Abprallen, Sprung: v > 0 drückt die Waffe nach unten */
  jolt(v: number) { this.bump.v -= v; }
  /** Rückstoß federt über die Ruhelage hinaus zurück. glow 0..1 = Mündungsfeuer, heat 0..1 = Serie */
  shot(k: number, melee = false, glow = 1, heat = 0, tint?: number) {
    this.since = 0; this.look = 0; this.draw = 1; if (this.next >= 0) { this.wear(this.next); this.next = -1; this.lower = 0; }
    if (melee) { this.swing = 0; this.hand = (this.hand + 1) % 3; this.onCue('slash'); return; }
    const r = Math.min(1, k / 0.05), a = 1 - this.aimT * 0.5; this.kz.v = Math.min(3.2, this.kz.v + 0.75 + r * 1.7); this.kx.v = Math.min(7, this.kx.v + (0.75 + r * 4.6) * a); this.ky.v += (Math.random() - 0.42) * (0.7 + r * 2.2) * a; this.kr.v += (Math.random() < 0.5 ? -1 : 1) * (1.1 + r * 3.2) * a; this.bump.v += 0.12 * r;
    this.action = 1; if (this.spec.cycle === 'spin') this.spinTo += Math.PI / 3; this.flashT = glow > 0 ? 0.042 : 0;
    // Mit der Serie wird die Flamme heller und blauer
    this.flash.userData.s = 1.15 * (0.6 + r * 0.8) * (0.4 + 0.6 * glow); const c = this.flash.material.color; if (tint !== undefined) c.set(tint).multiplyScalar(2.6 * (0.4 + 0.6 * glow)); else c.setRGB(3 - heat * 1.6, 2 + heat * 0.2, 0.8 + heat * 2.4).multiplyScalar(0.4 + 0.6 * glow);
  }
  /** Lage der Mündung oder des Auswurffensters in der Welt, so weit vor die Kamera gerückt, dass sie auf dem Bildschirm genau dort liegt */
  spot(out: THREE.Vector3, cam: THREE.Camera, port = false, far = 0.9) { if (port) out.set(0.03, 0.075, -0.06); else out.copy(this.flash.position); this.gun.localToWorld(out); cam.worldToLocal(out); const z = Math.max(0.03, -out.z); return cam.localToWorld(out.multiplyScalar(far / z)); }

  update(dt: number, o: Motion) {
    dt = Math.min(dt, 0.1); this.t += dt; const g = this.gun, s0 = this.root; s0.visible = o.visible && !((o.weapon === 2 || this.set?.optic?.scope) && this.id === o.weapon && this.aimT > 0.93);
    // Waffe wechseln: kurz runter, dann die neue hoch
    if (o.weapon !== this.id && o.weapon !== this.next) { this.next = o.weapon; this.look = 0; if (this.id < 0 || !o.visible) this.lower = 1; }
    if (this.next >= 0) { this.lower += dt / 0.075; if (this.lower >= 1) { const first = !o.visible; this.wear(this.next); this.next = -1; this.lower = 0; this.draw = first ? 1 : 0; this.aimT *= 0.3; this.action = 0; this.since = 9; if (!first) this.onCue('raise'); } } else if (o.weapon === this.id) this.lower = Math.max(0, this.lower - dt / 0.075);
    const s = this.spec, w = WEAPONS[this.id], melee = !!w.melee; this.draw = Math.min(1, this.draw + dt / 0.36); this.since += dt;
    this.aimT = clamp(this.aimT + (o.aim && !melee ? dt : -dt) / (s.end[0] > 0.9 || s.end[0] < 0.35 ? 0.13 : 0.16)); const a = (this.aim = smooth(this.aimT)), hip = 1 - a, pistol = s.hand[3] === 'pistol';

    // Fortschritt beim Nachladen und Geräusche dazu
    const p = o.reload > 0 ? clamp(1 - o.reload, 0.0001, 1) : 0; if (p > 0 && this.p0 === 0) { this.dry = o.ammo === 0; this.look = 0; this.action = 0; }
    if (p > 0) for (const [t, c] of CUES[s.reload]) if (this.p0 < t && p >= t && (c !== 'bolt' || (this.dry && s.bolt))) { this.onCue(c === 'in' && (w.sci || w.id === 16 || w.id === 18) ? 'cell' : c); if (c === 'in') { this.kx.v += 1.5; this.bump.v += 0.55; this.kr.v += 1.2; } else if (c === 'close') { this.kx.v += 2; this.bump.v += 0.5; } else if (c === 'bolt') this.kz.v += 0.7; else if (c === 'shell') { this.bump.v += 0.25; this.kr.v -= 0.7; } }
    this.p0 = p;
    if (this.look > 0) { this.look += dt / 3.4; if (this.look >= 1 || o.aim || o.sliding) this.look = 0; }

    // Haltungen einblenden
    const calm = this.since > 0.5 && p === 0 && this.look === 0 && !o.aim && this.draw === 1, k = ease(dt, 10);
    this.run += ((o.grounded && !o.sliding && !o.crouched && o.ahead > 6.5 && calm ? 1 : 0) - this.run) * ease(dt, calm ? 6.5 : 26); this.slide += ((o.sliding ? 1 : 0) - this.slide) * k; this.crouch += ((o.crouched && !o.sliding ? 1 : 0) - this.crouch) * k; this.side += (clamp(o.side / 9, -1, 1) - this.side) * ease(dt, 8); this.lean += (o.lean - this.lean) * ease(dt, 14);
    this.bobW += (clamp(o.speed / 8.5) * (o.grounded && !o.sliding ? 1 : 0) - this.bobW) * ease(dt, 9);
    const mx = clamp(-o.dx / Math.max(dt, 0.004) * 0.000016, -0.075, 0.075), my = clamp(o.dy / Math.max(dt, 0.004) * 0.000016, -0.06, 0.06);
    for (let r = dt; r > 0; r -= 0.004) { const h = Math.min(r, 0.004); for (const f of this.springs) f.step(f === this.sx ? mx : f === this.sy ? my : f === this.air ? clamp(o.vy * 0.055, -1, 1) : 0, h); }

    // ---- Lage der Waffe ----
    const run = this.run * hip, sl = this.slide * hip, wl = o.walk * Math.PI, b1 = Math.sin(wl), b2 = Math.sin(wl * 2 + 0.6), bob = this.bobW * (0.12 + 0.88 * hip), br = Math.sin(this.t * 1.7), br2 = Math.sin(this.t * 1.13 + 1);
    let x = HIP.x * hip, y = HIP.y * hip - sightOf(this.id, this.set) * a, z = HIP.z * hip - (s.far ?? (pistol ? 0.5 : 0.29)) * a, rx = 0.012 * hip, ry = 0.045 * hip, rz = 0;
    if (s.hip) { x += s.hip[0] * hip; y += s.hip[1] * hip; z += s.hip[2] * hip; } if (pistol) { x -= 0.02 * hip; y += 0.015 * hip; z -= 0.12 * hip; } if (melee) { if (this.id === AXE) { x += 0.05; y -= 0.07; z -= 0.06; rx += 0.95; ry += 0.35; rz += 0.3; } else if (this.id === SWORD) { x += 0.03; y -= 0.02; z -= 0.02; rx += 0.75; ry += 0.4; rz += 0.35; } else { x += 0.02; z += 0.02; rx += 0.5; ry += 0.3; rz += 0.25; } }
    // Atmen und Schritte: liegende Acht mit etwas Drehung
    x += br2 * 0.0022 * hip + b1 * 0.0085 * bob; y += br * 0.003 * (0.15 + hip * 0.85) - Math.abs(b1) * 0.011 * bob + b2 * 0.0025 * bob; rx += br * 0.004 * hip + b2 * 0.007 * bob; ry += b1 * 0.011 * bob; rz += b1 * 0.013 * bob - this.side * 0.055 * hip;
    // Rennen: Waffe schräg vor den Körper, schwingt mit
    if (pistol || melee) { x -= 0.02 * run; y -= 0.015 * run + Math.abs(b1) * 0.012 * run; rx += 0.34 * run; ry += (0.12 + b1 * 0.09) * run; rz += (0.1 + b1 * 0.05) * run; } else { x -= 0.055 * run + b1 * 0.02 * run; y -= 0.03 * run + Math.abs(b1) * 0.016 * run; z += 0.035 * run; rx += (0.05 + b2 * 0.03) * run; ry += (0.4 + b1 * 0.07) * run; rz += (0.2 + b1 * 0.06) * run; }
    x -= 0.05 * sl; y += 0.02 * sl; rz += 0.42 * sl; ry += 0.1 * sl; rz += this.crouch * 0.07 * hip; x -= this.crouch * 0.015 * hip; rz -= this.lean * 0.1 * hip;
    // Mausschwung: die Waffe hängt kurz nach und schwingt über
    x += this.sx.x * (0.28 + hip * 0.5); y += this.sy.x * (0.25 + hip * 0.45); ry += this.sx.x * 1.5 * (0.25 + hip * 0.75); rx -= this.sy.x * 1.2 * (0.25 + hip * 0.75); rz += this.sx.x * 1.3 * hip;
    y -= this.air.x * 0.03 * (0.2 + 0.8 * hip); rx += this.air.x * 0.07 * hip; y += this.bump.x * (0.3 + 0.7 * hip); rx += this.bump.x * 1.6 * hip;
    // Rückstoß
    z += this.kz.x; rx += this.kx.x; ry += this.ky.x; rz += this.kr.x; y += this.kx.x * 0.05 * hip;
    // Ziehen und Wegstecken
    const d = 1 - (1 - (1 - this.draw) ** 3), low = smooth(this.lower); y -= d * 0.34 + low * 0.3; rx -= d * 0.95 + low * 0.7; rz += d * 0.55; x += d * 0.05; ry += low * 0.3; if (this.draw < 1) rz -= Math.sin(this.draw * Math.PI) * 0.09;

    // ---- Handlungen: linke Hand, rechte Hand, Teile ----
    const L = this.hp[1].copy(this.L.p), LQ = this.hq[1].copy(this.L.q), R = this.hp[0].copy((melee ? KNIFE : GRIP).p), RQ = this.hq[0].copy((melee ? KNIFE : GRIP).q), m = this.mesh; this.fp[1] = this.L.f; this.fp[0] = melee ? 'fist' : this.since < 0.07 ? 'pull' : run > 0.5 || p > 0 || this.look > 0 ? 'ready' : 'grip';
    const go = (h: number, to: Hold, n: number, off?: THREE.Vector3) => { if (n <= 0.001) return; T.copy(to.p); if (off) T.add(off); (h ? L : R).lerp(T, n); (h ? LQ : RQ).slerp(to.q, n); if (n > 0.45) this.fp[h] = to.f; };
    this.action = Math.max(0, this.action - dt * 15); let back = s.cycle === 'slide' ? this.action * (s.bolt?.[3] ?? 0.05) * 0.85 : 0, turnBolt = 0, open = 0, cock = 0, draw = o.ammo > 0 ? 1 : -0.12 * Math.sin(this.since * 95) * Math.exp(-this.since * 11); if (s.cycle === 'slide' && pistol && o.ammo === 0 && p < 0.76) back = Math.max(back, (s.bolt![3]) * 0.8);
    m.mag.position.set(0, 0, 0); m.mag.rotation.set(0, 0, 0); m.mag.visible = !!this.model.mag; m.aux.position.set(0, 0, 0); m.aux.rotation.set(0, 0, 0); m.round.visible = false; m.round.position.set(0, 0, 0); m.round.rotation.set(0, 0, 0);
    const free = melee && s.hand[3] === 'none'; if (free) { L.copy(FREE.p); LQ.copy(FREE.q); this.fp[1] = 'open'; }

    // Schwung im Messer: abwechselnd zwei Schnitte und ein Stich
    if (this.swing < 1 && this.id === AXE) {
      // Axt: weit ausholen, dann von oben oder von der Seite durchziehen
      this.swing = Math.min(1, this.swing + dt / 0.74); const t = this.swing, up = key(t, [[0, 0], [0.16, 1], [0.3, 0]]), c = key(t, [[0.14, 0], [0.32, 1], [0.5, 1], [1, 0]]), side = this.hand === 1;
      rx += up * 0.5 - c * (side ? 0.7 : 1.3); y += up * 0.12 + c * (side ? 0.05 : 0.1); z += up * 0.06 - c * 0.2; x -= c * (side ? 0.26 : 0.15); if (side) { ry += -up * 0.5 + c * 0.95; rz += -up * 0.3 + c * 1.0; } else { rz -= c * 0.2; ry -= c * 0.12; } this.roll = (up - c) * 0.02;
    } else if (this.swing < 1 && this.id === SWORD) {
      this.swing = Math.min(1, this.swing + dt / 0.36); const t = this.swing, c = key(t, [[0, 0], [0.12, -0.3], [0.4, 1], [0.55, 0.95], [1, 0]]);
      if (this.hand === 2) { rx -= c * 0.72; ry -= c * 0.32; rz -= c * 0.3; z -= c * 0.34; x -= c * 0.14; y += c * 0.06; } else { const f = this.hand ? -1 : 1; ry += c * (f > 0 ? 1.45 : -1.0); rz += c * f * 1.15; rx -= c * (f > 0 ? 0.55 : 0.35); x -= c * (f > 0 ? 0.3 : 0.06); y += c * (f > 0 ? 0.0 : 0.13); z -= c * 0.16; } this.roll = c * (this.hand ? 0.012 : -0.012);
    } else if (this.swing < 1) {
      this.swing = Math.min(1, this.swing + dt / 0.44); const t = this.swing, c = key(t, [[0, 0], [0.12, -0.35], [0.36, 1], [0.55, 0.9], [1, 0]]);
      if (this.hand === 2) { z -= c * 0.26; x -= c * 0.13; y += c * 0.08; rx -= c * 0.45; ry -= c * 0.2; } else { const f = this.hand ? -1 : 1; ry += c * (f > 0 ? 1.15 : -0.75); rz += c * f * 0.95; x -= c * (f > 0 ? 0.3 : 0.12); y += c * (f > 0 ? 0.03 : 0.12); z -= c * 0.13; rx -= c * 0.2; }
    }
    if (p > 0) {
      const dry = this.dry && !!this.bolt, right = !!s.bolt && s.bolt[0] > 0.01;
      const tilt = ramp(p, 0, 0.15, dry ? 0.62 : 0.68, dry ? 0.74 : 0.92); this.roll = tilt * 0.012;
      if ((s.reload === 'mag' || s.reload === 'drop') && this.mag) {
        const drop = s.reload === 'drop', out = s.out ?? DOWN, k1 = drop ? key(p, [[0, 0.15], [0.38, 0.15], [0.5, 0]]) : key(p, [[0.16, 0], [0.24, 0.15], [0.48, 0.15], [0.6, 0]]), k2 = drop ? key(p, [[0.16, 1], [0.4, 0]]) : key(p, [[0.19, 0], [0.33, 1], [0.38, 1], [0.52, 0]]);
        O.set(out[0] * k1 - 0.24 * k2, out[1] * k1 - (out[1] > 0.3 ? 0.42 : 0.5) * k2, -out[2] * k1 + 0.1 * k2);
        go(1, this.mag, ramp(p, 0.01, 0.13, dry && !right && !pistol ? 0.63 : 0.66, dry && !right && !pistol ? 0.72 : 0.84), O); m.mag.position.copy(O); m.mag.rotation.set(k2 * 0.5, 0, -k2 * 0.5); if (drop && p < 0.16) m.mag.visible = false;
        if (drop && this.oldT > 1 && p >= 0.1 && p < 0.2) { this.oldT = 0; this.old.geometry = this.model.mag ?? EMPTY; }
        // Magazin schaut zur linken Hand, beim Durchladen kippt die Waffe zurück
        const up = (s.out?.[1] ?? -1) > 0.3 ? -0.5 : 1; rz -= tilt * 0.42 * up; rx += tilt * (pistol ? 0.3 : 0.2) * up; ry += tilt * (pistol ? 0.3 : 0.16); x -= tilt * (pistol ? 0.1 : 0.075); y += tilt * (pistol ? 0.1 : 0.055); z -= tilt * 0.02;
        if (dry && pistol) back = s.bolt![3] * 0.8 * (1 - smooth((p - 0.755) / 0.03)); // der Daumen löst den Schlitten
        else if (dry && this.bolt) {
          const b = ramp(p, 0.62, 0.74, 0.85, 0.95), pull = key(p, [[0.74, 0], [0.8, 1], [0.835, 1], [0.86, 0]]); rz += b * (right ? -0.1 : 0.3); rx += b * 0.05; ry -= b * (right ? 0 : 0.1); y += b * 0.02;
          if (s.cycle === 'bolt') turnBolt = key(p, [[0.7, 0], [0.76, 1], [0.84, 1], [0.88, 0]]); back = pull * s.bolt![3]; lever(s, turnBolt, back); go(right ? 0 : 1, this.bolt, b, O);
        }
      } else if (s.reload === 'shell' || s.reload === 'drum') {
        const drum = s.reload === 'drum', from = 0.1, step = 0.2, n = Math.floor((p - from) / step), c = clamp((p - from) / step - n), near = n < 0 || n > 2 ? 0 : key(c, [[0, 0], [0.55, 0.86], [0.72, 1], [1, 0]]); PORT.p.set(drum ? -0.044 : 0, drum ? 0.035 : 0.004, drum ? 0.03 : -0.11);
        O.copy(PORT.p); O.x -= (1 - near) * 0.2; O.y -= (1 - near) * (drum ? 0.28 : 0.3); O.z += (1 - near) * 0.09; if (n >= 0 && n < 3 && c < 0.74) { m.round.visible = true; m.round.position.copy(O); m.round.rotation.set((1 - near) * 0.7, 0, 0); }
        const h = drum ? SIDE : BELOW; T.copy(O).sub(PORT.p); O.copy(T).add(PORT.p); const q0 = O.clone(); go(1, h, ramp(p, 0.01, 0.14, 0.7, 0.8), q0); if (drum && c > 0.7 && n >= 0 && n < 3) this.spinTo = Math.max(this.spinTo, Math.round(this.spinTo / (Math.PI / 3)) * Math.PI / 3 + (this.oldT === n ? 0 : Math.PI / 3)), this.oldT = n;
        const u = ramp(p, 0, 0.14, 0.7, 0.8); rz -= u * (drum ? 0.12 : 0.5); rx += u * 0.24; ry += u * (drum ? -0.2 : 0.14); y += u * 0.07; x -= u * 0.08;
        if (s.cycle === 'lever') open = key(p, [[0.79, 0], [0.85, 1], [0.88, 1], [0.94, 0]]); else if (!drum) back = key(p, [[0.8, 0], [0.86, 1], [0.88, 1], [0.94, 0]]) * PUMP;
      } else if (s.reload === 'bow') {
        // Sehne mit der linken Hand bis zur Nuss ziehen, dann einen Bolzen auf die Schiene legen
        draw = key(p, [[0.13, 0], [0.4, 1]]); const reach = ramp(p, 0.02, 0.13, 0.42, 0.52), lay = key(p, [[0.5, 0], [0.74, 1]]); STRING.p.set(-0.03, 0.09, -(0.375 - draw * 0.215)); go(1, hold(STRING.p, V(0.75, -0.15, -0.35), V(0.1, -0.35, 0.9), 'hook', 0.03), reach);
        O.set(-0.22 * (1 - lay), -0.3 * (1 - lay), 0.1 * (1 - lay)); m.round.visible = p > 0.52; m.round.position.copy(O); m.round.rotation.set((1 - lay) * 0.6, 0, (1 - lay) * 0.4); go(1, hold(V(-0.006, 0.082, -0.3), V(0.7, 0.1, -0.7), V(0.3, -0.6, 0.2), 'pinch', 0.028), ramp(p, 0.46, 0.56, 0.78, 0.92), O.clone());
        const u = ramp(p, 0, 0.12, 0.76, 0.92); rx += u * 0.12 - draw * (1 - smooth((p - 0.4) / 0.1)) * 0.1; rz -= u * 0.22; ry += u * 0.12; y += u * 0.05; x -= u * 0.07; z += draw * (1 - smooth((p - 0.4) / 0.1)) * 0.03;
      } else if (s.reload === 'break') {
        const open = key(p, [[0.02, 0], [0.13, 1.08], [0.18, 1], [0.7, 1], [0.8, 0]]) * -0.6, [hy, hf] = s.hinge!; m.aux.rotation.x = open; around(m.aux.position, open, hy, -hf); rx += -open * 0.62; rz -= ramp(p, 0, 0.14, 0.7, 0.82) * 0.24; y += ramp(p, 0, 0.14, 0.7, 0.82) * 0.05; x -= ramp(p, 0, 0.14, 0.7, 0.82) * 0.06;
        const n = p < 0.44 ? 0 : 1, c = clamp((p - (n ? 0.44 : 0.22)) / 0.2), near = key(c, [[0, 0], [0.6, 0.85], [0.85, 1], [1, 0.4]]); O.set(n ? 0.0195 : -0.0195, 0.076, -0.062).sub(P.set(0, hy, -hf)).applyAxisAngle(XA, open).add(P); O.x -= (1 - near) * 0.18; O.y -= (1 - near) * 0.2; O.z += (1 - near) * 0.16 + 0.02;
        if (p > 0.2 && p < 0.64 && c < 0.88) { m.round.visible = true; m.round.position.copy(O); m.round.rotation.x = open; } go(1, REAR, ramp(p, 0.08, 0.22, 0.6, 0.72), O.clone());
        // Zum Schließen greift die linke Hand wieder an die Läufe
        around(O, open, hy, -hf); L.lerp(T.copy(this.L.p).applyAxisAngle(XA, open).add(O), 1 - ramp(p, 0.08, 0.22, 0.6, 0.72));
      } else if (s.reload === 'rocket') {
        const k2 = key(p, [[0.1, 1], [0.36, 0]]), k1 = key(p, [[0.36, 1], [0.6, 0.04], [0.64, 0]]); O.set(-0.2 * k2, -0.5 * k2, -0.33 * k1); m.round.visible = p > 0.08; m.round.position.copy(O); m.round.rotation.x = k2 * 0.5; go(1, NOSE, ramp(p, 0.01, 0.12, 0.64, 0.86), O.clone());
        rx += tilt * 0.12; ry += tilt * 0.34; z += tilt * 0.13; y -= tilt * 0.02; x += tilt * 0.02;
      } else if (s.reload === 'revolver') {
        this.fold = key(p, [[0.02, 0], [0.14, 1], [0.72, 1], [0.79, 0]]); const c = clamp((p - 0.2) / 0.36), near = key(c, [[0, 0], [0.6, 0.85], [0.85, 1], [1, 0.3]]); O.set(-0.062, 0.03, 0.0); O.x -= (1 - near) * 0.12; O.y -= (1 - near) * 0.3; O.z += (1 - near) * 0.1;
        if (p > 0.18 && c < 0.88) { m.round.visible = true; m.round.position.copy(O); } go(1, REAR, ramp(p, 0.02, 0.18, 0.62, 0.8), O.clone()); const u = ramp(p, 0, 0.14, 0.68, 0.84), eject = ramp(p, 0.06, 0.15, 0.2, 0.3); rx += u * 0.12 + eject * 0.6; rz += -u * 0.18 + ramp(p, 0.7, 0.77, 0.79, 0.95) * 0.4; y += u * 0.09 + eject * 0.05; x -= u * 0.08; if (p > 0.1 && p < 0.16) this.spinTo += dt * 16;
      }
    } else {
      this.fold = 0; this.roll = 0; const t = this.since / w.rate, t0 = (this.since - dt) / w.rate;
      if (s.cycle === 'bolt' && t < 1 && this.bolt) {
        turnBolt = key(t, [[0.24, 0], [0.34, 1], [0.64, 1], [0.74, 0]]); back = key(t, [[0.34, 0], [0.46, 1], [0.52, 1], [0.64, 0]]) * s.bolt![3]; const b = ramp(t, 0.1, 0.25, 0.75, 0.92); lever(s, turnBolt, back); go(0, this.bolt, b, O); if (t0 < 0.3 && t >= 0.3) this.onCue('bolt'); rz += b * 0.2; rx += b * 0.07 + back * 0.6; y += b * 0.02; ry -= b * 0.06;
      } else if (s.cycle === 'pump' && t < 1) { back = key(t, [[0.2, 0], [0.4, 1], [0.46, 1], [0.66, 0]]) * PUMP; if (t0 < 0.28 && t >= 0.28) this.onCue('pump'); rx += (back / PUMP) * 0.07 * (0.3 + hip * 0.7); rz += (back / PUMP) * 0.08 * hip; }
      if (s.cycle === 'lever' && t < 1) { open = key(t, [[0.16, 0], [0.42, 1], [0.48, 1], [0.76, 0]]); if (t0 < 0.3 && t >= 0.3) this.onCue('lever'); rx += open * 0.1 * (0.35 + hip * 0.65); rz += open * 0.1 * hip; y += open * 0.012; }
      if (s.cycle === 'bow') m.round.visible = o.ammo > 0;
      if (s.reload === 'revolver') cock = key(t, [[0.22, 0], [0.5, 1], [0.56, 1], [0.62, 0]]);
      if (s.reload === 'rocket') { m.round.visible = o.ammo > 0 && t > 0.45; m.round.position.z = 0.3 * (1 - smooth((t - 0.45) / 0.45)); }
      if (this.look > 0) {
        const t = this.look, a1 = ramp(t, 0.02, 0.17, 0.44, 0.58), a2 = ramp(t, 0.46, 0.62, 0.86, 1), wob = Math.sin(this.t * 2.1) * 0.03; x -= a1 * 0.13 + a2 * 0.17; y += a1 * 0.12 + a2 * 0.13; z -= a1 * 0.06 + a2 * 0.02; ry += -a1 * 0.72 + a2 * (0.95 + wob); rx += a1 * (0.2 + wob) + a2 * 0.24; rz += a1 * 0.28 - a2 * 0.5;
        O.set(-0.1, -0.2, 0.02); if (!pistol) go(1, { p: P.copy(this.L.p).add(O), q: this.L.q, f: 'open' }, a2); else go(1, { p: P.copy(this.L.p).add(O), q: this.L.q, f: 'open' }, Math.max(a1, a2));
      }
    }

    // ---- Teile setzen ----
    m.slide.position.set(0, 0, back); m.slide.rotation.set(0, 0, 0); if (s.cycle === 'bolt') { const an = turnBolt * 1.05, y0 = s.end[1]; m.slide.rotation.z = an; m.slide.position.set(Math.sin(an) * y0, y0 - Math.cos(an) * y0, back); }
    if (s.cycle === 'pump') L.z += back * (1 - (p > 0 ? ramp(p, 0.01, 0.14, 0.7, 0.8) : 0));
    if (s.cycle === 'lever') {
      // Hebel nach vorn unten und zurück, die rechte Hand bleibt daran, der Verschluss fährt mit
      const an = open * 0.95, [hy, hf] = s.hinge!; m.aux.rotation.x = an; around(m.aux.position, an, hy, -hf); m.slide.position.z = open * 0.07; around(O, an, hy, -hf); R.applyAxisAngle(XA, an).add(O); RQ.premultiply(SQ.setFromAxisAngle(XA, an)); if (open > 0.05) this.fp[0] = 'fist';
    } else if (s.cycle === 'bow') { const f = s.hinge![1] - 0.025, k = clamp(draw, -0.2, 1); m.slide.scale.z = k || 0.001; m.slide.position.z = -f * (1 - k); }
    if (s.cycle !== 'bow') m.slide.scale.z = 1;
    if (s.cycle === 'rotor') {
      const on = o.trigger && p === 0 && o.ammo > 0; if (on && this.rotor < 0.15) this.onCue('spin'); this.rotor += ((on ? 1 : 0) - this.rotor) * ease(dt, on ? 7 : 2.2); this.spin = (this.spin + this.rotor * 34 * dt) % (Math.PI * 2);
      const an = -this.spin, cy = s.end[1]; m.aux.rotation.z = an; m.aux.position.set(Math.sin(an) * cy, cy - Math.cos(an) * cy, 0);
    } else if (s.cycle === 'saw') {
      this.spin = (this.spin + (5 + 30 * Math.exp(-this.since * 2.5) + a * 14) * dt) % (Math.PI * 2); const hf = s.hinge![1], load = p > 0 ? smooth((p - 0.6) / 0.15) * +(p > 0.6) : o.ammo > 0 ? smooth((this.since - 0.14) / 0.22) : 0;
      m.aux.visible = load > 0.01; m.aux.rotation.y = this.spin; m.aux.position.set(Math.sin(this.spin) * hf, 0, -hf + Math.cos(this.spin) * hf + (1 - load) * 0.17);
    }
    if (s.cycle === 'spin') {
      // Trommel dreht um ihre eigene Achse und klappt beim Revolver nach links aus
      this.spin += (this.spinTo - this.spin) * ease(dt, 26); const cy = s.reload === 'revolver' ? 0.05 : 0.035, an = this.fold * 1.35, hy = -0.008, tot = -this.spin + an, cx = -Math.sin(an) * (cy - hy), y1 = hy + Math.cos(an) * (cy - hy); m.aux.rotation.z = tot; m.aux.position.set(cx + Math.sin(tot) * cy, y1 - Math.cos(tot) * cy, 0);
      if (this.spinTo > 40) { const k = Math.PI * 2 * Math.floor(this.spin / (Math.PI * 2)); this.spin -= k; this.spinTo -= k; } if (s.reload === 'revolver') { m.slide.rotation.x = -cock * 0.7; around(m.slide.position, -cock * 0.7, 0.062, 0.053); }
    }
    // Durch das Zielfernrohr schaut man hindurch: die Linsen verschwinden beim Zielen
    if (this.id === 9 && this.model.aux) m.aux.visible = a < 0.45;
    // Deckel des Maschinengewehrs
    if (this.id === 7 && p > 0) { const an = key(p, [[0.02, 0], [0.13, 1], [0.62, 1], [0.7, 0]]) * 0.95, [hy, hf] = s.hinge!; m.aux.rotation.x = -an; around(m.aux.position, -an, hy, -hf); }
    if (s.reload === 'drop' && this.oldT < 1) { this.oldT += dt; const t = this.oldT; this.old.visible = t < 0.5; this.old.position.set(-0.03 * t, -0.35 * t - 3.4 * t * t, 0.05 * t); this.old.rotation.set(t * 2.2, 0, t * 1.4); } else this.old.visible = false;

    g.position.set(x, y, z); g.rotation.set(rx, ry, rz, 'YXZ'); g.updateMatrix(); this.root.scale.set(SCALE, SCALE, SCALE); const f = Math.tan(o.fov * Math.PI / 360) / REF; this.root.scale.x *= f; this.root.scale.y *= f;

    // ---- Hände ----
    for (let h = 0; h < 2; h++) { if (free && h) { this.hands.pos[1].set(-0.27 + b1 * 0.012 * bob, -0.3 - Math.abs(b1) * 0.012 * bob + this.bump.x, -0.5 + Math.sin(this.swing * Math.PI) * 0.05); this.hands.rot[1].copy(GUARD); } else { this.hands.pos[h].copy(this.hp[h]).applyMatrix4(g.matrix); this.hands.rot[h].copy(this.hq[h]).premultiply(g.quaternion); } this.hands.fingers(h, FINGER_POSES[this.fp[h]], ease(dt, h ? 20 : 34)); }
    this.elbow[0].set(0.34, -0.6, 0.12); this.elbow[1].set(-0.33, -0.62, -0.02); this.hands.apply(this.elbow);

    // Anhänger: pendelt um die Öse, hängt immer nach unten und schwingt bei Ruck und Drehung mit
    if (this.model.hook && m.charm.visible) {
      const vx = (z - this.cz0) / dt, vy = (x - this.cx0) / dt; this.cz0 = z; this.cx0 = x;
      const c = this.dangle, px = -rx, pz = -rz, ax = clamp((vx - c.vz) * 3.2 + (o.ahead - c.ahead) * 0.5, -9, 9), az = clamp((vy - c.vx) * -3.2 + o.dx * 0.03 + (o.side - c.side) * -0.4, -9, 9); c.vz = vx; c.vx = vy; c.ahead = o.ahead; c.side = o.side; c.sx += ax; c.sz += az;
      for (let r = dt; r > 0; r -= 0.004) { const h = Math.min(r, 0.004); c.sx += ((px - c.x) * 95 - c.sx * 3.4) * h; c.sz += ((pz - c.z) * 95 - c.sz * 3.4) * h; c.x += c.sx * h; c.z += c.sz * h; }
      c.x = clamp(c.x, px - 1.3, px + 1.3); c.z = clamp(c.z, -1.3, 0.35); m.charm.rotation.set(c.x, 0, c.z); const p0 = this.model.hook; m.charm.position.set(...p0).sub(P.set(...p0).applyEuler(m.charm.rotation));
    }
    this.flashT -= dt; this.flash.visible = this.flashT > 0; if (this.flash.visible) { this.flash.rotation.z = Math.random() * 6; this.flash.scale.setScalar((this.flash.userData.s ?? 1) * (0.8 + Math.random() * 0.5) * (1 - a * 0.45)); }
  }
  private fold = 0; private rotor = 0; private cx0 = 0; private cz0 = 0; private dangle = { x: 0, z: 0, sx: 0, sz: 0, vx: 0, vz: 0, ahead: 0, side: 0 };
}
const T = V(), O = V(), P = V(), XA = V(1, 0, 0), DOWN: [number, number, number] = [0, -1, 0], PUMP = 0.1, PORT = { p: V() }, STRING = { p: V() }, SQ = new THREE.Quaternion(), SWORD = 34, AXE = 35;
/** Hand mit Patrone: von unten, von der Seite, von hinten; an der Raketenspitze */
const BELOW = hold(V(0, -0.012, 0.01), V(0.55, 0.3, -0.8), V(0.15, 1, 0.2), 'pinch', 0.03), SIDE = hold(V(-0.012, 0, 0.02), V(0.5, 0.25, -0.85), V(0.9, 0.3, 0.2), 'pinch', 0.03), REAR = hold(V(-0.01, -0.01, 0.02), V(0.6, 0.35, -0.75), V(0.5, 0.6, -0.1), 'pinch', 0.03), NOSE = hold(V(-0.012, 0.048, -0.5), V(0.7, 0.25, -0.6), V(0.3, 1, 0), 'hold', 0.02), GUARD = hold(V(), V(0.35, 0.55, -0.8), V(0.6, -0.5, 0), 'open').q;
/** Verschiebung, damit eine Drehung um x den Punkt (y, z) stehen lässt */
function around(out: THREE.Vector3, a: number, y: number, z: number) { const c = Math.cos(a), s = Math.sin(a); return out.set(0, y - (y * c - z * s), z - (y * s + z * c)); }
/** Weg des Spannhebels: hochgedreht um den Lauf und nach hinten gezogen, landet in O */
function lever(s: Spec, turn: number, back: number) { const [x, y] = s.bolt!, a = turn * 1.05, c = Math.cos(a), n = Math.sin(a), dy = y - s.end[1]; O.set(x * c - dy * n - x, s.end[1] + x * n + dy * c - y, back); }
