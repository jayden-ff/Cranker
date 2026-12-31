import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { isFine, Parts } from './geo';

/**
 * Waffenmodelle. Alle Waffen zeigen nach -z, der Griff liegt im Ursprung, +y ist oben, Maße in Metern.
 * In dieser Datei wird nach vorn positiv gezählt: f = -z.
 * Jede Waffe besteht aus Teilen, die sich in der eigenen Hand einzeln bewegen. Für andere Spieler wird alles zu einem Netz.
 */

// ---- Stoffe: Farbe, Metall, Rauheit, Skin-Fläche (0 bleibt, 1 Hauptfläche, 2 Akzent) ----
type Mat = [color: number, metal: number, rough: number, zone: number];
const K: Mat = [0x1f2327, 0, 0.55, 0], RUB: Mat = [0x14171a, 0, 0.8, 0], S: Mat = [0x3b4248, 0.9, 0.36, 0], DK: Mat = [0x1a1d20, 0.75, 0.42, 0], L: Mat = [0x949da4, 1, 0.26, 0], BR: Mat = [0xc9962f, 1, 0.3, 0], CU: Mat = [0xb8683a, 1, 0.32, 0], WD: Mat = [0x9a6638, 0, 0.7, 1], WD2: Mat = [0x8a5830, 0, 0.7, 2], LENS: Mat = [0x2a4b54, 0.35, 0.06, 0], HOLE: Mat = [0x060708, 0, 0.9, 0], RED: Mat = [0xc8371f, 0, 0.4, 0], YEL: Mat = [0xdd9d26, 0, 0.42, 0], WHT: Mat = [0xe8ecee, 0, 0.45, 0];
const main = (c: number, rough = 0.46, metal = 0): Mat => [c, metal, rough, 1], acc = (c: number, rough = 0.5, metal = 0): Mat => [c, metal, rough, 2], glow = (c: number): Mat => [c, -1, 0.5, 0];
const BLADE: Mat = [L[0], L[1], L[2], 1], TAN = main(0xa48c66), OLIVE = main(0x57623f), WHITE = main(0xd9dee0, 0.36), GUN = main(0x4a5259, 0.38, 0.55), STEEL = main(0x7b868c, 0.3, 0.9), YELLOW = main(0xdd9d26, 0.42), BLK = main(0x2a2f34, 0.5), A = acc(0x24282d), AD = acc(0x30363c, 0.42, 0.4);

/** Bewegliche Teile. round = einzelne Patrone oder Rakete, nur beim Laden in der Hand zu sehen */
export type PartName = 'body' | 'mag' | 'slide' | 'aux' | 'round' | 'charm';
export const PART_NAMES: PartName[] = ['body', 'mag', 'slide', 'aux', 'round', 'charm'];
export type GunModel = Partial<Record<PartName, THREE.BufferGeometry>> & { body: THREE.BufferGeometry; /** Öse des Anhängers */ hook?: V3 };
type V3 = [number, number, number];

/** Ein Aufsatz: Geometrie aus `Parts.build()`, ihr Ursprung liegt auf dem Platz aus MOUNTS */
export interface Fit { geo: THREE.BufferGeometry; /** Ziellinie über dem Platz (optic) */ eye?: number; /** Zielfernrohr: beim Zielen ist nur das Bild durchs Glas zu sehen */ scope?: boolean; /** Verlängerung nach vorn (muzzle) */ len?: number }
/** Ausrüstung einer Waffe. key muss für jede Zusammenstellung eindeutig sein, danach wird zwischengespeichert. */
export interface Kit { key: string; /** wie key, aber ohne die Farbe */ shape?: string; optic?: Fit; muzzle?: Fit; under?: Fit; mag?: Fit; /** Anhänger, hängt links an der Waffe */ charm?: Fit; /** färbt die fertige Geometrie eines Teils um, siehe Attribut `zone` */ paint?: (g: THREE.BufferGeometry) => void }

// ---- Bauteile ----
const X = Math.PI / 2;
class Gun {
  private p: Partial<Record<PartName, Parts>> = {}; private cur!: Parts; irons = true;
  constructor(readonly hi: boolean) { this.to('body'); }
  to(n: PartName) { this.cur = this.p[n] ??= new Parts(); return this; }
  add(m: Mat, g: THREE.BufferGeometry, x = 0, y = 0, f = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) { this.cur.stuff = [m[1], m[2]]; this.cur.zone = m[3]; this.cur.add(g, m[0], x, y, -f, rx, ry, rz, sx, sy, sz); return this; }
  /** Nur in der eigenen Hand: feine Einzelheiten, die man bei anderen nicht sieht */
  fine(fn: (g: this) => void) { if (this.hi) fn(this); return this; }
  both(fn: (k: number) => void) { fn(1); fn(-1); return this; }
  box(m: Mat, w: number, h: number, d: number, x: number, y: number, f: number, rx = 0, ry = 0, rz = 0) { const e = Math.min(w, h, d); return this.add(m, this.hi && e > 0.009 ? new RoundedBoxGeometry(w, h, d, 1, Math.min(0.006, e * 0.2)) : new THREE.BoxGeometry(w, h, d), x, y, f, rx, ry, rz); }
  ball(m: Mat, r: number, x: number, y: number, f: number, sx = 1, sy = 1, sz = 1) { return this.add(m, new THREE.SphereGeometry(r, this.hi ? 20 : 10, this.hi ? 14 : 7), x, y, f, 0, 0, 0, sx, sy, sz); }
  torus(m: Mat, r: number, t: number, x: number, y: number, f: number, rx = 0, ry = 0) { return this.add(m, new THREE.TorusGeometry(r, t, this.hi ? 10 : 5, this.hi ? 32 : 14), x, y, f, rx, ry); }
  /** quer liegender Bolzen */
  pin(m: Mat, r: number, w: number, x: number, y: number, f: number, seg = 14) { return this.add(m, new THREE.CylinderGeometry(r, r, w, this.hi ? seg : 6), x, y, f, 0, 0, X); }
  /** Schraube mit Innensechskant auf beiden Seiten */
  screw(w: number, y: number, f: number, r = 0.0052) { return this.fine((g) => g.pin(S, r, w + 0.003, 0, y, f, 12).pin(HOLE, r * 0.5, w + 0.0038, 0, y, f, 6)); }
  /** Drehteil entlang der Laufachse: Paare aus [f, Radius]. Jede Stufe bekommt eine harte Kante. */
  turn(m: Mat, y: number, pts: [f: number, r: number][], seg = 20, x = 0) {
    const n = this.hi ? seg : Math.max(7, Math.round(seg * 0.5)), pos: number[] = [], nor: number[] = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const [f0, r0] = pts[i], [f1, r1] = pts[i + 1], l = Math.hypot(f1 - f0, r1 - r0) || 1, nr = (f1 - f0) / l, nf = -(r1 - r0) / l;
      for (let j = 0; j < n; j++) {
        const q = [j, j + 1].map((k) => [Math.cos(k / n * Math.PI * 2), Math.sin(k / n * Math.PI * 2)]), v = (a: number[], f: number, r: number) => { pos.push(a[0] * r, a[1] * r, -f); nor.push(a[0] * nr, a[1] * nr, -nf); };
        v(q[0], f0, r0); v(q[1], f1, r1); v(q[1], f0, r0); v(q[0], f0, r0); v(q[0], f1, r1); v(q[1], f1, r1);
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return this.add(m, g, x, y, 0);
  }
  /** Seitenansicht aus Punkten [f, y], in die Breite gezogen, mit Fase. r rundet die Ecken, holes schneidet Löcher. */
  prof(m: Mat, w: number, pts: [f: number, y: number][], r = 0.006, x = 0, holes: [number, number][][] = [], bevel = Math.min(0.005, w * 0.18)) {
    const path = <T extends THREE.Path>(s: T, q: [number, number][], rr: number) => {
      const n = q.length; if (!this.hi) rr = 0;
      q.forEach(([f, y], i) => {
        const a = q[(i + n - 1) % n], b = q[(i + 1) % n], la = Math.hypot(a[0] - f, a[1] - y), lb = Math.hypot(b[0] - f, b[1] - y), ka = Math.min(rr, la * 0.45) / la, kb = Math.min(rr, lb * 0.45) / lb, p0 = [f + (a[0] - f) * ka, y + (a[1] - y) * ka], p1 = [f + (b[0] - f) * kb, y + (b[1] - y) * kb];
        if (i) s.lineTo(p0[0], p0[1]); else s.moveTo(p0[0], p0[1]); if (rr) s.quadraticCurveTo(f, y, p1[0], p1[1]);
      }); s.closePath(); return s;
    };
    const s = path(new THREE.Shape(), pts, r); for (const h of holes) s.holes.push(path(new THREE.Path(), h, r * 0.8));
    const b = this.hi ? bevel : 0, g = new THREE.ExtrudeGeometry(s, { depth: w - b * 2, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 1, curveSegments: 3 });
    g.translate(0, 0, -(w - b * 2) / 2); g.rotateY(X); return this.add(m, g, x, 0, 0);
  }

  // ---- Baugruppen ----
  /** Pistolengriff mit Riffelung, Abzug und Bügel */
  grip(m: Mat = A, f = -0.045, w = 0.044, trig = 0.055) {
    this.prof(m, w, [[f + 0.034, 0.012], [f + 0.019, -0.042], [f + 0.013, -0.062], [f + 0.004, -0.085], [f - 0.009, -0.124], [f - 0.056, -0.117], [f - 0.043, -0.075], [f - 0.03, -0.03], [f - 0.038, 0.012]], 0.012, 0, [], 0.011);
    this.fine((g) => { for (let i = 0; i < 6; i++) g.box(RUB, w + 0.002, 0.004, 0.028, 0, -0.036 - i * 0.0135, f - 0.012 - i * 0.0046, -0.3); g.prof(RUB, w * 0.8, [[f - 0.006, -0.122], [f - 0.01, -0.13], [f - 0.058, -0.123], [f - 0.055, -0.115]], 0.003); });
    const t = f + trig; this.prof(DK, 0.016, [[t + 0.062, 0.012], [t + 0.056, -0.034], [t + 0.038, -0.047], [t - 0.012, -0.044], [t - 0.024, -0.02], [t - 0.026, 0.012]], 0.014, 0, [[[t + 0.052, 0.008], [t + 0.048, -0.029], [t + 0.034, -0.04], [t - 0.01, -0.037], [t - 0.018, -0.018], [t - 0.019, 0.008]]], 0.0025);
    return this.prof(S, 0.009, [[t + 0.018, 0.012], [t + 0.009, -0.01], [t + 0.017, -0.03], [t + 0.011, -0.031], [t + 0.001, -0.012], [t + 0.006, 0.012]], 0.003);
  }
  /** Picatinny-Schiene, y = Oberkante */
  rail(y: number, f0: number, f1: number, m: Mat = DK) {
    this.box(m, 0.017, 0.009, f1 - f0, 0, y - 0.011, (f0 + f1) / 2);
    if (!this.hi) return this.box(m, 0.022, 0.007, f1 - f0, 0, y - 0.0035, (f0 + f1) / 2);
    const n = Math.round((f1 - f0) / 0.0155); for (let i = 0; i < n; i++) this.prof(m, 0.0235, [[0, 0], [0.0095, 0], [0.0095, -0.007], [0, -0.007]].map(([a, b]) => [f0 + (i + 0.2) * (f1 - f0) / n + a, y + b] as [number, number]), 0, 0, [], 0.0024); return this;
  }
  /** Kimme mit Lochvisier und Korn mit Schutzbacken. line = Ziellinie */
  sights(y: number, line: number, front: number, back: number) {
    if (!this.irons) return this; const h = line - y;
    this.box(DK, 0.02, 0.012, 0.026, 0, y + 0.005, front).box(L, 0.0034, h - 0.004, 0.005, 0, y + (h - 0.004) / 2 + 0.002, front).both((k) => this.prof(DK, 0.0035, [[front + 0.01, y], [front + 0.006, line + 0.006], [front - 0.006, line + 0.006], [front - 0.012, y]], 0.004, k * 0.0125));
    this.box(DK, 0.026, 0.012, 0.022, 0, y + 0.005, back).box(DK, 0.009, Math.max(0.004, h - 0.016), 0.008, 0, y + (h - 0.008) / 2, back).torus(DK, 0.0082, 0.0024, 0, line, back);
    return this.fine((g) => g.both((k) => g.pin(S, 0.0055, 0.008, k * 0.016, y + 0.006, back, 12)).ball(WHT, 0.0016, 0, line - 0.002, front - 0.003));
  }
  /** offene Kimme für Pistolen */
  notch(y: number, line: number, front: number, back: number) {
    if (!this.irons) return this; const h = line - y;
    this.box(DK, 0.0042, h, 0.012, 0, y + h / 2, front).both((k) => this.box(DK, 0.0085, h, 0.01, k * 0.0085, y + h / 2, back)).box(DK, 0.024, h * 0.45, 0.01, 0, y + h * 0.22, back);
    return this.fine((g) => g.ball(glow(0x7dff9a), 0.0015, 0, line - 0.003, front - 0.006).both((k) => g.ball(glow(0x7dff9a), 0.0014, k * 0.0082, line - 0.0035, back - 0.005)));
  }
  /** Lauf mit Gasblock und Mündungsbremse */
  barrel(y: number, f0: number, end: number, r = 0.0125, gas = 0.4) {
    const g0 = f0 + (end - f0) * gas;
    this.turn(S, y, [[f0, r * 1.15], [g0, r], [end - 0.07, r]]); if (gas > 0) this.box(DK, r * 2.9, r * 3.4, 0.032, 0, y + r * 0.4, g0).screw(r * 2.9, y - r * 0.6, g0, 0.004);
    return this.brake(y, end, r);
  }
  brake(y: number, end: number, r = 0.0125) {
    const R = r * 1.65; this.turn(DK, y, [[end - 0.078, r], [end - 0.078, R], [end - 0.07, R * 1.08], [end - 0.062, R * 1.08], [end - 0.058, R], [end - 0.004, R], [end, R * 0.86], [end, r * 0.62], [end - 0.03, r * 0.6]]).turn(HOLE, y, [[end - 0.026, r * 0.62], [end - 0.026, 0]], 12);
    return this.fine((g) => { for (let i = 0; i < 3; i++) { g.box(HOLE, R * 2.04, R * 0.62, 0.0075, 0, y, end - 0.048 + i * 0.0145); g.box(HOLE, R * 0.7, R * 2.04, 0.0075, 0, y, end - 0.048 + i * 0.0145); } });
  }
  /** Vorderschaft mit abgeschrägten Kanten und Schlitzen */
  guard(m: Mat, y: number, f0: number, f1: number, w = 0.052, h = 0.058, slots = 4) {
    const s = new THREE.Shape(), a = w / 2, b = h / 2, c = Math.min(w, h) * 0.3; for (const [i, [px, py]] of ([[a - c, b], [a, b - c], [a, -b + c], [a - c, -b], [-a + c, -b], [-a, -b + c], [-a, b - c], [-a + c, b]] as const).entries()) if (i) s.lineTo(px, py); else s.moveTo(px, py); s.closePath();
    const e = this.hi ? 0.003 : 0, g = new THREE.ExtrudeGeometry(s, { depth: f1 - f0 - e * 2, bevelEnabled: e > 0, bevelSize: e, bevelThickness: e, bevelOffset: -e, bevelSegments: 1 }); g.translate(0, 0, e); this.add(m, g, 0, y, f1);
    return this.fine((q) => { const d = (f1 - f0) / slots; for (let i = 0; i < slots; i++) { const f = f0 + (i + 0.5) * d; q.both((k) => q.prof(HOLE, 0.002, [[f - d * 0.33, y + 0.006], [f + d * 0.33, y + 0.006], [f + d * 0.33, y - 0.006], [f - d * 0.33, y - 0.006]], 0.006, k * (w / 2 + 0.0002)).box(HOLE, 0.002, 0.007, d * 0.6, k * (w / 2 - c * 0.5 + 0.0004), y + h / 2 - c * 0.5 + 0.0004, f, 0, 0, k * 0.785)); q.box(HOLE, 0.01, 0.002, d * 0.62, 0, y - h / 2 - 0.0002, f); } });
  }
  /** Schulterstütze: Rohr, Wange, Aussparung, Gummikappe */
  stock(m: Mat, y = 0.05, len = 0.24, drop = 0.075) {
    const e = 0.07 + len; this.turn(DK, y + 0.012, [[-(e - 0.05), 0], [-(e - 0.05), 0.0165], [-0.06, 0.0165], [-0.06, 0]]).turn(S, y + 0.012, [[-0.085, 0.0165], [-0.082, 0.0215], [-0.068, 0.0215], [-0.065, 0.0165]], 14);
    this.prof(m, 0.038, [[-(e - 0.155), y + 0.036], [-(e - 0.006), y + 0.036], [-e, y + 0.02], [-e, y - drop], [-(e - 0.03), y - drop - 0.004], [-(e - 0.075), y - 0.03], [-(e - 0.165), y - 0.018]], 0.012, 0, [[[-(e - 0.075), y - 0.014], [-(e - 0.022), y - 0.014], [-(e - 0.022), y - drop + 0.018], [-(e - 0.036), y - drop + 0.018]]], 0.008);
    this.prof(RUB, 0.036, [[-e + 0.001, y + 0.034], [-(e + 0.017), y + 0.028], [-(e + 0.02), y - drop + 0.012], [-e + 0.001, y - drop - 0.004]], 0.008, 0, [], 0.007);
    return this.fine((g) => { for (let i = 0; i < 6; i++) g.box(HOLE, 0.03, 0.002, 0.003, 0, y + 0.02 - i * 0.015, -(e + 0.0192)); g.pin(DK, 0.006, 0.045, 0, y - 0.004, -(e - 0.13)).both((k) => g.torus(S, 0.0075, 0.0017, k * 0.021, y - 0.026, -(e - 0.05), 0, X)); });
  }
  /** Oberes und unteres Gehäuse, Auswurffenster rechts, Verschluss im Teil slide, Spannhebel links */
  receiver(m: Mat, f0: number, f1: number, o: { top?: number; low?: number; w?: number; well?: [number, number, number]; port?: number; lever?: number } = {}) {
    const { top = 0.095, low = 0.004, w = 0.05, well, port = (f0 + f1) / 2 + 0.02, lever } = o, mid = low + (top - low) * 0.45;
    this.prof(m, w, [[f0, mid], [f0 + 0.004, top - 0.012], [f0 + 0.022, top], [f1, top], [f1, mid]], 0.007, 0, [], 0.009);
    this.prof(m, w * 0.94, well ? [[f0 + 0.004, mid + 0.002], [f1, mid + 0.002], [f1, low + 0.012], [well[1] + 0.01, low + 0.006], [well[1] + 0.012, well[2]], [well[0] - 0.008, well[2]], [well[0] - 0.012, low], [f0 + 0.02, low]] : [[f0 + 0.004, mid + 0.002], [f1, mid + 0.002], [f1, low + 0.012], [f1 - 0.03, low], [f0 + 0.02, low]], 0.008, 0, [], 0.006);
    this.fine((g) => {
      if (port < 5) g.box(HOLE, 0.002, 0.024, 0.066, w / 2, mid + (top - mid) * 0.46, port).box(DK, 0.004, 0.004, 0.074, w / 2, mid + (top - mid) * 0.46 - 0.015, port).prof(DK, 0.007, [[port - 0.052, mid + 0.02], [port - 0.036, mid + 0.034], [port - 0.036, mid + 0.006]], 0.002, w / 2);
      g.box(HOLE, w + 0.0008, 0.0018, f1 - f0 - 0.02, 0, mid + 0.0015, (f0 + f1) / 2).screw(w, low + 0.016, f0 + 0.028).screw(w, mid - 0.012, f1 - 0.02);
      // Sicherungshebel, Magazinknopf, eingeprägte Striche statt Beschriftung
      g.both((k) => { g.pin(DK, 0.008, 0.006, k * (w / 2 + 0.001), low + 0.02, f0 + 0.055).box(DK, 0.005, 0.006, 0.022, k * (w / 2 + 0.004), low + 0.022, f0 + 0.045, 0.25); g.pin(S, 0.0058, 0.005, k * (w / 2), low + 0.017, (well ? well[0] : f0 + 0.1) - 0.02); });
      for (let i = 0; i < 5; i++) g.box(WHT, 0.0008, i % 2 ? 0.005 : 0.008, 0.0014, -w / 2 + 0.0008, low + 0.026, (well ? well[0] : f0 + 0.08) + 0.012 + i * 0.0045);
    });
    this.to('slide'); if (port < 5) this.box(L, 0.004, 0.02, 0.06, w / 2 - 0.002, mid + (top - mid) * 0.46, port);
    if (lever !== undefined) this.pin(DK, 0.0045, 0.03, -w / 2 - 0.012, top - 0.014, lever).pin(AD, 0.0085, 0.017, -w / 2 - 0.032, top - 0.014, lever);
    return this.to('body');
  }
  /** gebogenes Magazin mit Sicken, Bodenplatte und sichtbarer Patrone. top/bottom als y, bow = Krümmung nach vorn */
  mag(m: Mat, f: number, top: number, bottom: number, d = 0.06, bow = 0.03, w = 0.026) {
    const n = 5, at = (t: number) => f + bow * t * t, y = (t: number) => top + (bottom - top) * t, front: [number, number][] = [], back: [number, number][] = [];
    for (let i = 0; i <= n; i++) { const t = i / n; front.push([at(t) + d / 2, y(t) + bow * t * 0.35]); back.unshift([at(t) - d / 2, y(t) - bow * t * 0.35]); }
    this.to('mag').prof(m, w, [...front, ...back], 0.003, 0, [], 0.004);
    const [bf, by] = [at(1), bottom]; this.box(m, w + 0.006, 0.012, d + 0.008, 0, by - 0.003, bf, Math.min(0.5, bow * 11));
    return this.fine((g) => { for (let i = 1; i < n; i++) { const t = i / n; g.box(m, w + 0.0035, 0.0042, d * 0.8, 0, y(t), at(t), t * bow * 11); if (i < 4) g.pin(BR, 0.0024, w + 0.0022, 0, y(t) + 0.012, at(t) - d * 0.28, 8); } g.turn(BR, top + 0.004, [[f - 0.022, 0], [f - 0.022, 0.0048], [f + 0.008, 0.0048]], 10).turn(CU, top + 0.004, [[f + 0.008, 0.0044], [f + 0.018, 0.003], [f + 0.024, 0.0004]], 10); }).to('body');
  }
  /** Zielfernrohr: Röhre, Türme, Ringe, Glas */
  scope(y: number, f0: number, f1: number, r = 0.0155, bell = 0.026) {
    if (!this.irons) return this;
    this.turn(DK, y, [[f0, bell * 0.72], [f0, bell * 0.8], [f0 + 0.045, bell * 0.8], [f0 + 0.06, r], [f1 - 0.085, r], [f1 - 0.05, bell], [f1, bell], [f1, bell * 0.86], [f1 - 0.006, bell * 0.86]], 28).to('aux').turn(LENS, y, [[f1 - 0.006, bell * 0.87], [f1 - 0.003, bell * 0.5], [f1 - 0.002, 0]], 24).turn(LENS, y, [[f0 - 0.0006, 0], [f0 - 0.0006, bell * 0.72]], 24).to('body').fine((g) => g.box(HOLE, 0.0007, bell * 1.5, 0.0004, 0, y, f0 + 0.04).box(HOLE, bell * 1.5, 0.0007, 0.0004, 0, y, f0 + 0.04));
    const m = (f0 + f1) / 2 - 0.012; this.turn(S, y, [[m - 0.02, r], [m - 0.02, r * 1.25], [m + 0.02, r * 1.25], [m + 0.02, r]]).add(DK, new THREE.CylinderGeometry(0.0095, 0.0105, 0.018, this.hi ? 18 : 8), 0, y + r + 0.009, m).pin(DK, 0.01, 0.018, r + 0.009, y, m);
    this.fine((g) => { for (let i = 0; i < 14; i++) { const w = i / 14 * Math.PI * 2; g.box(S, 0.0014, 0.012, 0.0014, Math.sin(w) * 0.0104, y + r + 0.01, m + Math.cos(w) * 0.0104).box(S, 0.002, 0.0016, 0.026, Math.sin(w) * bell * 0.8, y + Math.cos(w) * bell * 0.8, f0 + 0.028); } });
    for (const f of [m - 0.045, m + 0.045]) this.turn(S, y, [[f - 0.009, r], [f - 0.009, r + 0.0045], [f + 0.009, r + 0.0045], [f + 0.009, r]]).box(S, 0.02, r + 0.012, 0.018, 0, y - r - 0.004, f).screw(0.03, y - r - 0.004, f, 0.004); return this;
  }
  /** Kühlrippen oder Ringe um eine Achse */
  rings(m: Mat, y: number, r: number, t: number, w: number, fs: number[], x = 0) { for (const f of fs) this.turn(m, y, [[f - w / 2, r], [f - w / 2, r + t], [f + w / 2, r + t], [f + w / 2, r]], 24, x); return this; }
  /** Leuchtstreifen auf beiden Seiten in einer Nut */
  strip(c: number, w: number, y: number, f0: number, f1: number, h = 0.006) { return this.both((k) => this.box(HOLE, 0.002, h + 0.005, f1 - f0 + 0.006, k * w / 2, y, (f0 + f1) / 2).box(glow(c), 0.0026, h, f1 - f0, k * w / 2, y, (f0 + f1) / 2)); }
  /** Energiezelle als Magazin */
  cell(c: number, f: number, top: number, bottom: number, d = 0.05, w = 0.034) {
    const h = top - bottom, y = (top + bottom) / 2; this.to('mag').prof(A, w, [[f + d / 2, top], [f + d / 2 - 0.004, bottom + 0.012], [f + d / 2 - 0.014, bottom], [f - d / 2, bottom], [f - d / 2, top]], 0.006, 0, [], 0.005);
    this.both((k) => this.box(glow(c), 0.0026, h * 0.42, d * 0.42, k * w / 2, y - h * 0.08, f)).fine((g) => { g.both((k) => { for (let i = 0; i < 3; i++) g.box(HOLE, 0.0034, 0.003, d * 0.46, k * w / 2, y - h * 0.24 + i * h * 0.15, f); }); g.box(BR, w * 0.6, 0.006, d * 0.5, 0, top + 0.002, f).box(RUB, w + 0.004, 0.007, d * 0.9, 0, bottom + 0.004, f); }); return this.to('body');
  }
  /** Vordergriff unter dem Lauf */
  fore(m: Mat, f: number, y: number, h = 0.085) { this.prof(m, 0.034, [[f + 0.02, y], [f + 0.015, y - h * 0.5], [f + 0.02, y - h], [f - 0.018, y - h], [f - 0.016, y - h * 0.5], [f - 0.024, y]], 0.01, 0, [], 0.009); return this.fine((g) => { for (let i = 0; i < 4; i++) g.box(RUB, 0.036, 0.004, 0.03, 0, y - h * 0.3 - i * 0.014, f); }); }

  /** Öse für den Anhänger: links am Gehäuse, so hoch wie möglich, sonst verschwindet er im eigenen Bild hinter der Anzeige */
  private hook(spec?: Spec): V3 {
    const a = this.p.body!.build().getAttribute('position'), z = spec?.hand[3] === 'top' ? -0.02 : -0.13;
    /** äußerste linke Fläche auf dieser Höhe: Dreiecke in der Seitenansicht abtasten */
    const wall = (y: number) => {
      let x = 0;
      for (let i = 0; i < a.count; i += 3) {
        const az = a.getZ(i), ay = a.getY(i), bz = a.getZ(i + 1) - az, by = a.getY(i + 1) - ay, cz = a.getZ(i + 2) - az, cy = a.getY(i + 2) - ay, d = bz * cy - cz * by; if (Math.abs(d) < 1e-9) continue;
        const u = ((z - az) * cy - cz * (y - ay)) / d, v = (bz * (y - ay) - (z - az) * by) / d; if (u >= 0 && v >= 0 && u + v <= 1) x = Math.min(x, a.getX(i) * (1 - u - v) + a.getX(i + 1) * u + a.getX(i + 2) * v);
      }
      return x;
    };
    for (let y = 0.105; y > 0; y -= 0.0075) { const x = wall(y); if (x < -0.014) return [Math.max(-0.06, Math.min(x, wall(y - 0.03), wall(y - 0.05))) - 0.019, y - 0.004, z]; }
    return [-0.036, 0.03, z];
  }
  build(kit?: Kit, spec?: Spec): GunModel {
    const put = (n: PartName, f: Fit | undefined, at: V3 | null) => { if (f && at) { const g = f.geo.clone(); if (!g.getAttribute('zone')) g.setAttribute('zone', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count), 1)); this.to(n); this.cur.merge(g.translate(...at)); } };
    if (kit && spec) { const m = mounts(spec); put('body', kit.optic, m.optic); put(this.p.aux && spec.reload === 'break' ? 'aux' : 'body', kit.muzzle, m.muzzle); put(spec.cycle === 'pump' ? 'slide' : spec.reload === 'break' ? 'aux' : 'body', kit.under, m.under); put(this.p.mag ? 'mag' : 'body', kit.mag, m.mag); }
    const hook = kit?.charm && this.hook(spec); if (hook) put('charm', kit!.charm, hook);
    const out: Partial<GunModel> = {}; if (hook) out.hook = hook; for (const n of PART_NAMES) { const p = this.p[n]; if (p && !p.empty) { const g = p.build(); kit?.paint?.(g); out[n] = g; } } return out as GunModel;
  }
}

// ---- Maße und Handhabung ----
/** Wie nachgeladen wird */
export type ReloadKind = 'mag' | 'drop' | 'shell' | 'break' | 'rocket' | 'revolver' | 'drum' | 'bow' | 'none';
export type Support = 'under' | 'top' | 'fore' | 'pistol' | 'pump' | 'shaft' | 'none';
export interface Spec {
  /** Mündung: f und Höhe */ end: [number, number];
  /** Ziellinie über dem Griff */ sight: number;
  /** Oberkante und Mitte der Schiene */ rail: [y: number, f: number] | null;
  /** Unterkante und Stelle am Vorderschaft */ under: [y: number, f: number] | null;
  /** Unterkante und Mitte des Magazins */ mag: [y: number, f: number] | null;
  /** linke Hand: Lage und Griff */ hand: [x: number, y: number, f: number, Support];
  reload: ReloadKind;
  /** Richtung, in die das Magazin herauskommt: x, y, f */ out?: V3;
  /** Spannhebel: Lage und Weg nach hinten */ bolt?: [x: number, y: number, f: number, pull: number];
  /** was sich beim Schuss bewegt. slide: Verschluss, bolt: repetieren, pump: vorschieben, spin: Trommel dreht, lever: Unterhebel, bow: Sehne, rotor: Laufbündel dreht, saw: Sägeblatt dreht */ cycle?: 'slide' | 'bolt' | 'pump' | 'spin' | 'lever' | 'bow' | 'rotor' | 'saw';
  /** Drehpunkt von aux: y und f */ hinge?: [y: number, f: number];
  /** Abstand zum Auge beim Zielen */ far?: number;
  /** große Waffen an der Hüfte etwas anders halten: x, y, z */ hip?: V3;
}
export const SPECS: Spec[] = [
  { end: [0.78, 0.066], sight: 0.146, rail: [0.112, 0.06], under: [0.036, 0.42], mag: [-0.165, 0.2], hand: [0, 0.032, 0.4, 'under'], reload: 'mag', bolt: [-0.055, 0.082, 0.13, 0.06], cycle: 'slide' },
  { end: [0.5, 0.06], sight: 0.14, rail: [0.108, 0.04], under: [0.03, 0.3], mag: [-0.2, 0.155], hand: [0, 0.026, 0.31, 'under'], reload: 'drop', bolt: [-0.05, 0.086, 0.27, 0.06], cycle: 'slide' },
  { end: [1.12, 0.082], sight: 0.17, rail: [0.12, 0.08], under: [0.004, 0.36], mag: [-0.075, 0.15], hand: [0, 0.006, 0.34, 'under'], reload: 'mag', bolt: [0.075, 0.066, -0.03, 0.075], cycle: 'bolt', far: 0.46, hip: [0, 0, -0.05] },
  { end: [0.66, 0.084], sight: 0.126, rail: [0.11, 0.05], under: [0.014, 0.4], mag: [0.03, 0.55], hand: [0, 0.03, 0.4, 'pump'], reload: 'shell', cycle: 'pump' },
  { end: [0.64, 0.09], sight: 0.2, rail: [0.178, 0.12], under: [0.028, 0.42], mag: [0.028, 0.2], hand: [0, -0.02, 0.28, 'fore'], reload: 'rocket', far: 0.5, hip: [0.05, -0.05, -0.14] },
  { end: [0.262, 0.068], sight: 0.111, rail: [0.097, 0.0], under: [0.022, 0.16], mag: [-0.136, -0.076], hand: [0, 0, 0, 'pistol'], reload: 'drop', bolt: [0, 0.075, -0.03, 0.045], cycle: 'slide' },
  { end: [0.72, 0.06], sight: 0.144, rail: [0.11, 0.1], under: [0.016, 0.31], mag: [-0.15, -0.19], hand: [0, 0.014, 0.3, 'under'], reload: 'mag', bolt: [-0.055, 0.082, 0.2, 0.06], cycle: 'slide' },
  { end: [0.74, 0.07], sight: 0.166, rail: [0.132, 0.1], under: [0.034, 0.42], mag: [-0.13, 0.17], hand: [0, 0.03, 0.4, 'under'], reload: 'mag', out: [-0.7, -0.7, 0], bolt: [0.055, 0.08, 0.1, 0.08], cycle: 'slide', hinge: [0.125, 0.28], hip: [0.01, -0.03, -0.03] },
  { end: [0.48, 0.076], sight: 0.115, rail: [0.1, 0.01], under: [0.012, 0.22], mag: null, hand: [0, 0.03, 0.24, 'under'], reload: 'break', hinge: [0.035, 0.075] },
  { end: [0.86, 0.066], sight: 0.158, rail: [0.112, 0.1], under: [0.034, 0.42], mag: [-0.1, 0.18], hand: [0, 0.03, 0.4, 'under'], reload: 'mag', bolt: [-0.055, 0.082, 0.13, 0.06], cycle: 'slide', far: 0.27 },
  { end: [0.46, 0.06], sight: 0.15, rail: [0.115, 0.03], under: [0.033, 0.33], mag: [-0.09, 0.2], hand: [0, 0.138, 0.2, 'top'], reload: 'mag', out: [-0.4, -0.9, 0.2], far: 0.42, hip: [0, 0, -0.1] },
  { end: [0.5, 0.055], sight: 0.16, rail: [0.128, 0.04], under: [0.012, 0.36], mag: [0.13, 0.11], hand: [0, 0.01, 0.33, 'under'], reload: 'mag', out: [-0.5, 0.85, 0], bolt: [-0.055, 0.045, 0.2, 0.05], cycle: 'slide' },
  { end: [0.46, 0.072], sight: 0.152, rail: [0.128, 0.03], under: [0.042, 0.4], mag: [-0.036, 0.12], hand: [0, -0.01, 0.32, 'fore'], reload: 'drum', cycle: 'spin', hinge: [0.035, 0.12], hip: [0.01, -0.01, -0.06] },
  { end: [0.44, 0.045], sight: 0.185, rail: null, under: [0.0, 0.3], mag: [0.16, 0.03], hand: [0, -0.005, 0.22, 'fore'], reload: 'mag', out: [-0.3, 0.6, -0.75], far: 0.5, hip: [0.02, -0.02, -0.12] },
  { end: [0.32, 0.055], sight: 0.12, rail: [0.104, 0.0], under: [0.008, 0.16], mag: [-0.136, -0.076], hand: [0, 0, 0, 'pistol'], reload: 'drop', bolt: [0, 0.08, -0.03, 0.04], cycle: 'slide' },
  { end: [0.37, 0.07], sight: 0.12, rail: [0.104, 0.1], under: [0.034, 0.24], mag: null, hand: [0, 0, 0, 'pistol'], reload: 'revolver', cycle: 'spin', hinge: [0.012, 0.085] },
  { end: [0.72, 0.068], sight: 0.15, rail: [0.118, 0.04], under: [0.026, 0.34], mag: [-0.07, 0.16], hand: [0, 0.02, 0.34, 'under'], reload: 'mag', bolt: [-0.06, 0.08, 0.08, 0.05] },
  { end: [0.62, 0.066], sight: 0.15, rail: [0.115, 0.06], under: [0.03, 0.36], mag: [-0.14, 0.19], hand: [0, 0.028, 0.35, 'under'], reload: 'mag', bolt: [-0.055, 0.085, 0.14, 0.07], cycle: 'slide' },
  { end: [0.42, 0.088], sight: 0.17, rail: [0.15, 0.0], under: [0.032, 0.32], mag: [-0.05, 0.13], hand: [0, 0.01, 0.27, 'fore'], reload: 'mag', far: 0.42, hip: [0.02, -0.02, -0.08] },
  { end: [0.5, 0.034], sight: 0.05, rail: null, under: null, mag: null, hand: [0, 0, 0, 'none'], reload: 'none' },
  { end: [0.64, 0.065], sight: 0.15, rail: [0.12, 0.05], under: [0.04, 0.34], mag: [-0.095, 0.16], hand: [0, 0.03, 0.31, 'under'], reload: 'mag', bolt: [-0.06, 0.082, 0.1, 0.05] },
  { end: [0.6, 0.062], sight: 0.148, rail: [0.116, 0.05], under: [0.03, 0.36], mag: [-0.09, 0.17], hand: [0, 0.028, 0.35, 'under'], reload: 'mag', bolt: [-0.055, 0.08, 0.1, 0.05] },
  { end: [0.54, 0.06], sight: 0.148, rail: [0.116, 0.04], under: [0.04, 0.33], mag: [-0.055, 0.14], hand: [0, 0.0, 0.27, 'fore'], reload: 'mag', out: [-0.8, -0.55, 0] },
  { end: [0.45, 0.08], sight: 0.215, rail: [0.182, 0.12], under: [0.005, 0.36], mag: [-0.05, 0.15], hand: [0, 0.0, 0.29, 'fore'], reload: 'mag', far: 0.42, hip: [0.03, -0.05, -0.08] },
  { end: [0.51, 0.065], sight: 0.158, rail: [0.13, 0.02], under: [0.03, 0.21], mag: [-0.07, 0.13], hand: [0, 0.01, 0.26, 'fore'], reload: 'mag', hip: [0.02, -0.02, -0.06] },
  { end: [0.79, 0.075], sight: 0.185, rail: [0.16, 0.04], under: [-0.007, 0.45], mag: [-0.085, 0.17], hand: [0, -0.008, 0.36, 'under'], reload: 'mag', bolt: [-0.07, 0.09, 0.06, 0.05], hip: [0.02, -0.03, -0.05] },
  // 26 ist die Säure der Zombies, die hält niemand in der Hand
  { end: [0.5, 0.07], sight: 0.15, rail: null, under: null, mag: null, hand: [0, 0.03, 0.3, 'under'], reload: 'none' },
  { end: [0.33, 0.07], sight: 0.117, rail: [0.1, 0.06], under: [0.034, 0.22], mag: null, hand: [0, 0, 0, 'pistol'], reload: 'revolver', cycle: 'spin', hinge: [0.012, 0.085] },
  { end: [0.8, 0.074], sight: 0.126, rail: [0.108, 0.05], under: [0.022, 0.42], mag: [0.032, 0.6], hand: [0, 0.022, 0.34, 'under'], reload: 'shell', cycle: 'lever', hinge: [0.012, 0.055] },
  { end: [0.68, 0.072], sight: 0.152, rail: [0.12, 0.06], under: [0.034, 0.42], mag: [-0.14, 0.19], hand: [0, 0.028, 0.38, 'under'], reload: 'mag', bolt: [-0.058, 0.088, 0.15, 0.07], cycle: 'slide' },
  { end: [0.52, 0.075], sight: 0.15, rail: [0.12, 0.06], under: [0.022, 0.3], mag: null, hand: [0, 0.018, 0.27, 'under'], reload: 'bow', cycle: 'bow', hinge: [0.078, 0.4], far: 0.36 },
  { end: [0.72, 0.03], sight: 0.19, rail: [0.158, 0.06], under: null, mag: [-0.14, 0.11], hand: [0, 0.186, 0.19, 'top'], reload: 'mag', out: [-0.8, -0.6, 0], cycle: 'rotor', far: 0.46, hip: [0.03, -0.05, -0.12] },
  { end: [0.24, 0.062], sight: 0.118, rail: [0.1, 0.02], under: [0.02, 0.14], mag: [-0.176, -0.076], hand: [0, 0, 0, 'pistol'], reload: 'drop', bolt: [0, 0.086, 0.06, 0.04], cycle: 'slide' },
  { end: [0.52, 0.066], sight: 0.156, rail: [0.12, 0.08], under: [0.03, 0.28], mag: [-0.135, -0.2], hand: [0, 0.024, 0.26, 'under'], reload: 'mag', bolt: [-0.055, 0.086, 0.2, 0.06], cycle: 'slide' },
  { end: [0.98, 0.034], sight: 0.05, rail: null, under: null, mag: null, hand: [0, 0, 0, 'none'], reload: 'none' },
  { end: [0.72, 0.034], sight: 0.05, rail: null, under: null, mag: null, hand: [0, 0.012, 0.3, 'shaft'], reload: 'none' },
  { end: [0.52, 0.072], sight: 0.166, rail: [0.134, 0.0], under: [0.022, 0.34], mag: [-0.07, 0.16], hand: [0, 0.0, 0.27, 'fore'], reload: 'mag', cycle: 'saw', hinge: [0.072, 0.4], far: 0.4, hip: [0.02, -0.02, -0.08] },
  { end: [0.5, 0.082], sight: 0.158, rail: [0.13, 0.04], under: [0.002, 0.32], mag: [0.014, 0.44], hand: [0, 0.014, 0.32, 'pump'], reload: 'shell', cycle: 'pump', hip: [0.01, -0.01, -0.05] },
  { end: [0.66, 0.066], sight: 0.152, rail: [0.12, 0.05], under: [0.03, 0.38], mag: [-0.09, 0.17], hand: [0, 0.026, 0.36, 'under'], reload: 'mag', bolt: [-0.055, 0.084, 0.1, 0.05], cycle: 'slide' },
];
/** Abstand der Mündung vom Griff */
export const MUZZLE = SPECS.map((s) => s.end[0]);
export interface Mounts { optic: V3 | null; muzzle: V3 | null; under: V3 | null; mag: V3 | null }
const mounts = (s: Spec): Mounts => ({ optic: s.rail && [0, s.rail[0], -s.rail[1]], muzzle: s.reload === 'none' ? null : [0, s.end[1], -s.end[0]], under: s.under && [0, s.under[0], -s.under[1]], mag: s.mag && [0, s.mag[0], -s.mag[1]] });
/** Plätze für Aufsätze pro Waffe, in Waffenkoordinaten (x, y, z). null = gibt es hier nicht */
export const MOUNTS: Mounts[] = SPECS.map(mounts);

/** Außenradius des Laufs an der Mündung, für Schalldämpfer und Bremsen */
export const BORE = [0.022, 0.02, 0.024, 0.0165, 0.078, 0.0095, 0.022, 0.026, 0.037, 0.022, 0.041, 0.034, 0.033, 0.084, 0.02, 0.017, 0.03, 0.024, 0.052, 0, 0.03, 0.03, 0.042, 0.07, 0.056, 0.062, 0.02, 0.0155, 0.015, 0.024, 0.02, 0.05, 0.0155, 0.022, 0, 0, 0.05, 0.05, 0.028];

// ---- Die Waffen ----
const makers: ((g: Gun) => Gun)[] = [
  // Sturmgewehr: sandfarbener Vorderschaft, gebogenes Magazin
  (g) => g.receiver(TAN, -0.075, 0.25, { well: [0.165, 0.235, -0.028], lever: 0.13 }).grip().guard(TAN, 0.067, 0.25, 0.55, 0.052, 0.062, 5).rail(0.112, -0.06, 0.54).barrel(0.066, 0.5, 0.78).stock(TAN).mag(A, 0.2, 0.0, -0.158).sights(0.112, 0.146, 0.5, -0.03)
    .fine((q) => { q.both((k) => q.box(AD, 0.004, 0.02, 0.05, k * 0.0262, 0.052, 0.3)).turn(S, 0.093, [[0.25, 0.0045], [0.6, 0.0045]], 8); }),
  // MP: kurz, langes gerades Magazin, runder Kühlmantel
  (g) => { g.receiver(GUN, -0.08, 0.2, { top: 0.092, w: 0.046, well: [0.125, 0.188, -0.035] }).grip().rail(0.108, -0.06, 0.18).turn(A, 0.06, [[0.2, 0.012], [0.2, 0.029], [0.21, 0.0305], [0.395, 0.0305], [0.405, 0.026], [0.405, 0.012]], 24).turn(S, 0.06, [[0.4, 0.0115], [0.43, 0.0115]]).brake(0.06, 0.5, 0.0115).mag(A, 0.155, 0.0, -0.194, 0.046, 0.006, 0.024).sights(0.09, 0.14, 0.375, -0.04);
    g.fine(() => { for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) { const w = (j + (i % 2) * 0.5) / 6 * Math.PI * 2; g.add(HOLE, new THREE.CylinderGeometry(0.006, 0.006, 0.003, 10), Math.sin(w) * 0.0298, 0.06 + Math.cos(w) * 0.0298, 0.235 + i * 0.042, 0, 0, -w); } });
    // Klappstütze aus zwei Stangen
    g.both((k) => g.box(DK, 0.007, 0.011, 0.2, k * 0.021, 0.066, -0.17)); g.prof(DK, 0.05, [[-0.262, 0.086], [-0.272, 0.086], [-0.276, -0.02], [-0.264, -0.02]], 0.004).prof(RUB, 0.052, [[-0.271, 0.088], [-0.284, 0.084], [-0.286, -0.018], [-0.275, -0.024]], 0.005);
    return g.to('slide').turn(DK, 0.086, [[0.1, 0.004], [0.3, 0.004]], 8, -0.02).pin(AD, 0.008, 0.034, -0.046, 0.086, 0.27).to('body'); },
  // Sniper: langer kannelierter Lauf, Zielfernrohr, Zweibein, Kammerstängel rechts
  (g) => { g.prof(OLIVE, 0.054, [[-0.4, 0.075], [-0.24, 0.075], [-0.19, 0.055], [-0.07, 0.05], [0.5, 0.052], [0.52, 0.04], [0.5, 0.012], [0.22, 0.004], [0.19, -0.02], [0.1, -0.024], [0.02, 0.0], [-0.09, 0.0], [-0.14, 0.018], [-0.26, 0.0], [-0.4, -0.055]], 0.014, 0, [[[-0.19, 0.036], [-0.13, 0.03], [-0.16, 0.024], [-0.24, 0.018]]], 0.011);
    g.box(OLIVE, 0.042, 0.022, 0.13, 0, 0.09, -0.3).both((k) => g.pin(DK, 0.007, 0.006, k * 0.027, 0.066, -0.3)).prof(RUB, 0.052, [[-0.399, 0.077], [-0.42, 0.07], [-0.424, -0.05], [-0.399, -0.057]], 0.008, 0, [], 0.008).turn(S, 0.082, [[-0.09, 0], [-0.09, 0.0215], [0.22, 0.0215], [0.22, 0.019], [0.32, 0.0165], [0.9, 0.0135], [1.05, 0.0135]], 24).brake(0.082, 1.12, 0.0145).rail(0.12, -0.02, 0.2).box(S, 0.016, 0.014, 0.2, 0, 0.102, 0.09).scope(0.17, -0.09, 0.27, 0.0165, 0.03).grip(A, -0.05);
    g.fine(() => { for (let j = 0; j < 6; j++) { const w = j / 6 * Math.PI * 2; g.box(HOLE, 0.005, 0.0022, 0.5, Math.sin(w) * 0.0148, 0.082 + Math.cos(w) * 0.0148, 0.6, 0, 0, -w); } g.box(HOLE, 0.004, 0.02, 0.07, 0.0205, 0.086, 0.08).screw(0.054, 0.03, 0.05).screw(0.054, 0.03, 0.28).both((k) => { for (let i = 0; i < 3; i++) g.prof(HOLE, 0.002, [[0.3 + i * 0.06, 0.036], [0.34 + i * 0.06, 0.036], [0.34 + i * 0.06, 0.026], [0.3 + i * 0.06, 0.026]], 0.005, k * 0.0272); }); });
    g.box(DK, 0.03, 0.02, 0.03, 0, 0.006, 0.46).both((k) => { g.add(S, new THREE.CylinderGeometry(0.0065, 0.0055, 0.2, 10), k * 0.022, -0.006, 0.37, -1.45, 0, 0).add(RUB, new THREE.CylinderGeometry(0.0085, 0.0085, 0.03, 10), k * 0.022, -0.018, 0.27, -1.45, 0, 0); });
    g.to('slide').turn(L, 0.082, [[-0.13, 0], [-0.13, 0.013], [-0.118, 0.0165], [-0.09, 0.0165], [0.05, 0.0165]]).add(L, new THREE.CylinderGeometry(0.0052, 0.0062, 0.055, 12), 0.042, 0.075, -0.03, 0, 0, 1.25).ball(A, 0.0135, 0.075, 0.066, -0.03).to('body');
    return g.mag(A, 0.15, 0.0, -0.068, 0.085, 0.004, 0.032); },
  // Schrotflinte: Holz, Röhrenmagazin, Pumpgriff, Patronenhalter an der Seite
  (g) => { g.receiver(GUN, -0.075, 0.2, { top: 0.1, w: 0.05, port: 0.08 }).grip(WD2).rail(0.11, -0.03, 0.14).turn(S, 0.084, [[0.2, 0.0165], [0.655, 0.0165], [0.66, 0.0155], [0.66, 0.0115], [0.62, 0.0115]], 24).turn(HOLE, 0.084, [[0.63, 0.0118], [0.63, 0]], 12).turn(S, 0.044, [[0.2, 0.0145], [0.57, 0.0145], [0.575, 0.0165], [0.605, 0.0165], [0.61, 0.012], [0.61, 0]], 22).box(DK, 0.036, 0.062, 0.018, 0, 0.066, 0.56).box(DK, 0.006, 0.008, 0.4, 0, 0.104, 0.42);
    g.prof(WD, 0.044, [[-0.07, 0.088], [-0.14, 0.066], [-0.33, 0.05], [-0.34, -0.07], [-0.24, -0.035], [-0.1, 0.012], [-0.07, 0.012]], 0.014, 0, [], 0.013).prof(RUB, 0.046, [[-0.329, 0.052], [-0.352, 0.046], [-0.36, -0.064], [-0.339, -0.072]], 0.008, 0, [], 0.008);
    if (g.irons) g.box(DK, 0.0045, 0.014, 0.012, 0, 0.114, 0.635).ball(glow(0xff7a3c), 0.0034, 0, 0.1225, 0.632).both((k) => g.box(DK, 0.007, 0.014, 0.014, k * 0.0085, 0.117, -0.02));
    g.fine(() => { for (let i = 0; i < 4; i++) g.add(RED, new THREE.CylinderGeometry(0.0098, 0.0098, 0.046, 14), -0.036, 0.06, 0.03 + i * 0.024).add(BR, new THREE.CylinderGeometry(0.0104, 0.0104, 0.013, 14), -0.036, 0.033, 0.03 + i * 0.024); g.box(RUB, 0.008, 0.026, 0.1, -0.028, 0.058, 0.066); });
    // Pumpgriff mit Rillen
    g.to('slide').turn(WD, 0.044, [[0.31, 0.017], [0.31, 0.027], [0.32, 0.03], [0.48, 0.03], [0.49, 0.027], [0.49, 0.017]], 24); g.fine(() => { for (let i = 0; i < 8; i++) g.turn(WD2, 0.044, [[0.33 + i * 0.018, 0.0305], [0.334 + i * 0.018, 0.0322], [0.338 + i * 0.018, 0.0322], [0.342 + i * 0.018, 0.0305]], 24); }); g.both((k) => g.box(S, 0.004, 0.008, 0.16, k * 0.0165, 0.052, 0.24));
    return shell(g.to('round'), RED, 0.0098).to('body'); },
  // Raketenwerfer: Rohr mit Schellen, seitliche Optik, Rakete schaut vorn heraus
  (g) => { g.turn(OLIVE, 0.09, [[-0.24, 0.05], [-0.24, 0.062], [0.5, 0.062], [0.5, 0.05]], 32).turn(DK, 0.09, [[0.5, 0.052], [0.5, 0.074], [0.52, 0.078], [0.57, 0.078], [0.58, 0.07], [0.58, 0.054], [0.45, 0.05]], 32).turn(DK, 0.09, [[-0.24, 0.05], [-0.35, 0.078], [-0.35, 0.088], [-0.34, 0.088], [-0.26, 0.066], [-0.24, 0.06]], 32).turn(HOLE, 0.09, [[0.45, 0.052], [0.45, 0]], 20).turn(HOLE, 0.09, [[-0.24, 0], [-0.24, 0.052]], 20).rings(DK, 0.09, 0.061, 0.007, 0.022, [0.38, 0.06, -0.14]).rings(YEL, 0.09, 0.0615, 0.0015, 0.014, [0.44]);
    g.box(A, 0.04, 0.05, 0.2, 0, 0.012, 0.02).grip().fore(A, 0.28, 0.035, 0.1).rail(0.178, 0.02, 0.22).box(DK, 0.02, 0.022, 0.18, 0, 0.16, 0.12).prof(RUB, 0.07, [[-0.05, 0.034], [-0.05, 0.02], [-0.2, 0.01], [-0.22, 0.034]], 0.01);
    if (g.irons) g.box(DK, 0.024, 0.012, 0.09, 0, 0.183, 0.12).box(DK, 0.034, 0.005, 0.05, 0, 0.224, 0.12).both((k) => g.box(DK, 0.004, 0.04, 0.05, k * 0.016, 0.204, 0.12)).box(LENS, 0.029, 0.034, 0.002, 0, 0.204, 0.142).ball(glow(0xff4a2a), 0.0017, 0, 0.2, 0.14);
    g.fine(() => { for (let i = 0; i < 3; i++) g.box(WHT, 0.0008, 0.018, 0.004, -0.0622, 0.09, 0.2 + i * 0.012); g.both((k) => g.box(YEL, 0.0014, 0.012, 0.05, k * 0.0622, 0.09, 0.3)).turn(S, 0.018, [[-0.1, 0.004], [0.36, 0.004]], 8, 0.03); });
    return rocket(g.to('round'), 0.09, 0.64).to('body'); },
  // Pistole: Schlitten mit Riffeln, Schiene, Magazin im Griff
  (g) => { g.prof(A, 0.036, [[-0.07, 0.044], [0.235, 0.044], [0.232, 0.026], [0.09, 0.022], [0.08, 0.008], [-0.06, 0.008], [-0.085, 0.03]], 0.006, 0, [], 0.006).grip(A, -0.045, 0.036, 0.062).turn(S, 0.068, [[0.1, 0.0095], [0.262, 0.0095], [0.262, 0.0062], [0.22, 0.0062]], 18).turn(HOLE, 0.068, [[0.235, 0.0064], [0.235, 0]], 10);
    g.fine(() => { for (let i = 0; i < 3; i++) g.box(HOLE, 0.03, 0.003, 0.005, 0, 0.0235, 0.14 + i * 0.022); g.screw(0.036, 0.034, 0.05).both((k) => g.box(S, 0.004, 0.007, 0.03, k * 0.019, 0.04, -0.005)); });
    g.to('slide').prof(GUN, 0.034, [[-0.085, 0.046], [-0.088, 0.082], [-0.078, 0.092], [0.24, 0.092], [0.248, 0.082], [0.25, 0.046]], 0.005, 0, [], 0.007).box(HOLE, 0.004, 0.016, 0.044, 0.0155, 0.082, 0.045).box(L, 0.003, 0.012, 0.04, 0.0155, 0.081, 0.045).notch(0.09, 0.111, 0.225, -0.068);
    g.fine(() => { g.both((k) => { for (let i = 0; i < 7; i++) g.box(HOLE, 0.0016, 0.028, 0.0035, k * 0.0169, 0.068, -0.075 + i * 0.0085, -0.22); for (let i = 0; i < 4; i++) g.box(HOLE, 0.0016, 0.024, 0.0035, k * 0.0169, 0.068, 0.19 + i * 0.0085, -0.22); }); }); if (!g.irons) g.rail(0.097, -0.04, 0.05);
    g.to('body').prof(S, 0.008, [[-0.084, 0.05], [-0.096, 0.07], [-0.104, 0.072], [-0.098, 0.05], [-0.09, 0.04]], 0.003);
    return pistolMag(g, 0.026); },
  // Salvengewehr: Magazin hinter dem Griff, durchgehendes Gehäuse
  (g) => { g.prof(STEEL, 0.054, [[-0.36, 0.09], [-0.34, 0.1], [0.18, 0.1], [0.24, 0.086], [0.24, 0.02], [0.06, 0.008], [-0.08, 0.004], [-0.13, -0.022], [-0.24, -0.022], [-0.26, -0.004], [-0.35, -0.03], [-0.36, -0.03]], 0.012, 0, [], 0.01).box(A, 0.058, 0.03, 0.3, 0, 0.06, 0.02).grip().guard(A, 0.052, 0.24, 0.42, 0.05, 0.07, 3).rail(0.11, -0.12, 0.41).box(DK, 0.018, 0.012, 0.5, 0, 0.098, 0.15).barrel(0.06, 0.42, 0.72, 0.0125, 0.25).prof(RUB, 0.05, [[-0.359, 0.092], [-0.38, 0.084], [-0.382, -0.026], [-0.359, -0.034]], 0.008, 0, [], 0.007).mag(A, -0.19, 0.0, -0.144, 0.06, 0.02).sights(0.11, 0.144, 0.37, -0.09);
    g.fine(() => { g.box(HOLE, 0.003, 0.024, 0.066, 0.0268, 0.07, -0.18).screw(0.054, 0.03, -0.3).screw(0.054, 0.024, 0.1).screw(0.054, 0.082, 0.2); for (let i = 0; i < 4; i++) g.both((k) => g.box(HOLE, 0.002, 0.004, 0.05, k * 0.027, 0.03 + i * 0.009, -0.3)); });
    return g.to('slide').box(L, 0.004, 0.018, 0.06, 0.0255, 0.07, -0.18).pin(DK, 0.0045, 0.03, -0.036, 0.082, 0.2).pin(AD, 0.0085, 0.018, -0.056, 0.082, 0.2).to('body'); },
  // Maschinengewehr: Kastenmagazin links, Gurt, Deckel, Zweibein
  (g) => { g.prof(BLK, 0.066, [[-0.09, 0.105], [0.27, 0.105], [0.29, 0.09], [0.29, 0.01], [0.24, -0.004], [-0.06, -0.004], [-0.1, 0.02]], 0.01, 0, [], 0.009).grip().stock(BLK, 0.05, 0.22).guard(A, 0.062, 0.29, 0.5, 0.054, 0.056, 4).turn(S, 0.07, [[0.48, 0.017], [0.66, 0.0145]], 22).rings(DK, 0.07, 0.0145, 0.005, 0.006, [0.52, 0.535, 0.55, 0.565, 0.58, 0.595]).brake(0.07, 0.74, 0.0155);
    g.both((k) => g.add(S, new THREE.CylinderGeometry(0.007, 0.0055, 0.2, 10), k * 0.03, 0.022, 0.43, -1.42, k * 0.06, 0).box(RUB, 0.018, 0.014, 0.022, k * 0.034, 0.006, 0.335)); g.box(DK, 0.05, 0.018, 0.026, 0, 0.036, 0.52);
    g.fine(() => g.screw(0.066, 0.02, 0.0).screw(0.066, 0.02, 0.25).screw(0.066, 0.08, 0.25).box(HOLE, 0.003, 0.03, 0.09, 0.0325, 0.074, 0.12).box(S, 0.004, 0.008, 0.2, 0.034, 0.092, 0.1));
    // Deckel klappt beim Nachladen auf
    g.to('aux').prof(BLK, 0.062, [[-0.06, 0.106], [-0.05, 0.122], [0.27, 0.122], [0.285, 0.106]], 0.006, 0, [], 0.007).rail(0.132, -0.03, 0.24).sights(0.132, 0.166, 0.22, -0.01).box(L, 0.03, 0.008, 0.02, 0, 0.112, -0.066);
    g.to('slide').pin(DK, 0.005, 0.03, 0.045, 0.08, 0.1).pin(AD, 0.009, 0.02, 0.066, 0.08, 0.1);
    g.to('mag').prof(OLIVE, 0.09, [[0.1, 0.0], [0.24, 0.0], [0.24, -0.12], [0.225, -0.13], [0.115, -0.13], [0.1, -0.12]], 0.01, -0.03, [], 0.008).box(DK, 0.094, 0.01, 0.14, -0.03, 0.0, 0.17); g.fine(() => { for (let i = 0; i < 3; i++) g.box(OLIVE, 0.094, 0.005, 0.11, -0.03, -0.03 - i * 0.035, 0.17); });
    for (let i = 0; i < (g.hi ? 8 : 4); i++) { const t = i / 7, x = -0.052 + 0.03 * t * t, y = 0.0 + 0.085 * Math.sin(t * 1.57); g.turn(BR, y, [[0.12, 0], [0.12, 0.0062], [0.165, 0.0062], [0.17, 0.004]], 10, x).turn(CU, y, [[0.17, 0.004], [0.19, 0.0004]], 10, x); } return g.to('body'); },
  // Doppelflinte: zwei Läufe klappen ab, Holz, Hähne
  (g) => { g.prof(GUN, 0.052, [[-0.08, 0.078], [-0.03, 0.098], [0.06, 0.098], [0.065, 0.03], [0.05, 0.004], [-0.05, 0.006]], 0.01, 0, [], 0.009).grip(WD2, -0.055).prof(WD, 0.044, [[-0.05, 0.085], [-0.13, 0.05], [-0.3, 0.035], [-0.31, -0.085], [-0.21, -0.045], [-0.1, 0.0], [-0.05, 0.004]], 0.014, 0, [], 0.013).prof(BR, 0.046, [[-0.299, 0.037], [-0.309, 0.034], [-0.32, -0.082], [-0.309, -0.087]], 0.004).both((k) => g.prof(S, 0.007, [[-0.045, 0.08], [-0.062, 0.108], [-0.074, 0.112], [-0.068, 0.095], [-0.066, 0.078]], 0.004, k * 0.016));
    g.fine(() => g.both((k) => { for (let i = 0; i < 4; i++) g.torus(BR, 0.007 + i * 0.0035, 0.0009, k * 0.0265, 0.05, 0.005, 0, X); }).screw(0.052, 0.018, 0.04));
    g.to('aux').box(DK, 0.007, 0.008, 0.39, 0, 0.1035, 0.27).prof(WD, 0.05, [[0.09, 0.056], [0.3, 0.056], [0.31, 0.046], [0.28, 0.02], [0.12, 0.012], [0.09, 0.022]], 0.012, 0, [], 0.013).ball(BR, 0.0036, 0, 0.111, 0.46); g.both((k) => g.turn(S, 0.076, [[0.066, 0.012], [0.066, 0.021], [0.14, 0.0205], [0.475, 0.0175], [0.48, 0.0168], [0.48, 0.0125], [0.44, 0.012]], 26, k * 0.0195).turn(HOLE, 0.076, [[0.445, 0.0125], [0.445, 0]], 12, k * 0.0195).turn(BR, 0.076, [[0.0655, 0], [0.0655, 0.0125]], 16, k * 0.0195));
    return shell(g.to('round'), RED, 0.0108).to('body'); },
  // Präzisionsgewehr
  (g) => g.receiver(TAN, -0.075, 0.25, { well: [0.145, 0.222, -0.02], lever: 0.13 }).grip().guard(TAN, 0.066, 0.25, 0.6, 0.05, 0.06, 6).rail(0.112, -0.06, 0.59).barrel(0.066, 0.58, 0.86, 0.0125, 0).stock(TAN, 0.05, 0.25).mag(A, 0.184, 0.0, -0.094, 0.066, 0.006).scope(0.158, -0.05, 0.19, 0.0165, 0.025)
    .fine((q) => { q.box(TAN, 0.034, 0.016, 0.1, 0, 0.094, -0.24).both((k) => q.pin(DK, 0.008, 0.006, k * 0.02, 0.07, -0.21)); }),
  // Flammenwerfer: Tank unten, Zündflamme, Hitzeschild, Handgriff oben
  (g) => { g.prof(BLK, 0.054, [[-0.09, 0.09], [0.13, 0.09], [0.15, 0.075], [0.15, 0.02], [0.1, 0.004], [-0.07, 0.004], [-0.095, 0.03]], 0.01, 0, [], 0.009).grip().turn(S, 0.06, [[0.14, 0.02], [0.36, 0.02]], 24).turn(CU, 0.06, [[0.18, 0.02], [0.18, 0.027], [0.35, 0.027], [0.35, 0.02]], 24).turn(DK, 0.06, [[0.36, 0.018], [0.37, 0.034], [0.45, 0.041], [0.46, 0.038], [0.46, 0.03], [0.38, 0.018]], 28).turn(HOLE, 0.06, [[0.385, 0.02], [0.385, 0]], 14).rail(0.115, -0.05, 0.1).box(DK, 0.018, 0.02, 0.14, 0, 0.098, 0.025).sights(0.115, 0.15, 0.08, -0.035);
    g.box(DK, 0.014, 0.05, 0.014, 0, 0.1, 0.15).box(DK, 0.014, 0.04, 0.014, 0, 0.1, 0.25).turn(RUB, 0.125, [[0.13, 0], [0.13, 0.0125], [0.27, 0.0125], [0.27, 0]], 16).turn(L, 0.022, [[0.12, 0.005], [0.4, 0.005]], 10, 0.032).add(glow(0xffb040), new THREE.ConeGeometry(0.008, 0.032, 10), 0.032, 0.026, 0.42, -X);
    g.fine(() => { for (let i = 0; i < 5; i++) for (let j = 0; j < 6; j++) { const w = (j + (i % 2) * 0.5) / 6 * Math.PI * 2; g.add(HOLE, new THREE.CylinderGeometry(0.0048, 0.0048, 0.003, 8), Math.sin(w) * 0.0262, 0.06 + Math.cos(w) * 0.0262, 0.2 + i * 0.032, 0, 0, -w); } g.pin(BR, 0.013, 0.006, -0.03, 0.05, 0.02, 20).pin(WHT, 0.0105, 0.0068, -0.0302, 0.05, 0.02, 20).box(RED, 0.007, 0.0014, 0.009, -0.0304, 0.053, 0.022, 0.6).screw(0.054, 0.02, 0.1); });
    const tank = main(0xc8371f, 0.32); g.to('mag').turn(tank, -0.045, [[0.06, 0], [0.06, 0.03], [0.075, 0.042], [0.27, 0.042], [0.3, 0.028], [0.31, 0.012], [0.31, 0]], 30).rings(DK, -0.045, 0.0415, 0.0035, 0.012, [0.1, 0.25]).rings(YEL, -0.045, 0.0415, 0.0012, 0.03, [0.18]).turn(BR, -0.045, [[0.045, 0], [0.045, 0.012], [0.062, 0.012]], 14); return g.to('body').box(DK, 0.03, 0.02, 0.18, 0, 0.0, 0.17); },
  // Abprallgewehr: durchsichtige Kugelkammer oben
  (g) => { g.prof(WHITE, 0.054, [[-0.08, 0.082], [0.26, 0.082], [0.29, 0.066], [0.29, 0.02], [0.2, 0.006], [-0.06, 0.004], [-0.085, 0.03]], 0.014, 0, [], 0.01).grip().stock(WHITE, 0.045, 0.2, 0.065).turn(A, 0.055, [[0.28, 0.02], [0.28, 0.033], [0.42, 0.03], [0.43, 0.034], [0.49, 0.034], [0.5, 0.03], [0.5, 0.022], [0.46, 0.021]], 28).turn(HOLE, 0.055, [[0.465, 0.022], [0.465, 0]], 16).prof(A, 0.036, [[0.24, 0.024], [0.4, 0.022], [0.38, 0.01], [0.26, 0.004]], 0.008).strip(0x59d0d6, 0.054, 0.03, 0.02, 0.2);
    if (g.irons) g.rail(0.128, -0.06, 0.02).box(DK, 0.018, 0.04, 0.07, 0, 0.1, -0.02).box(DK, 0.004, 0.07, 0.01, 0, 0.125, 0.4).torus(DK, 0.009, 0.0022, 0, 0.16, -0.02).box(DK, 0.005, 0.024, 0.006, 0, 0.14, -0.02); else g.rail(0.128, -0.06, 0.08).box(DK, 0.018, 0.04, 0.12, 0, 0.1, 0.01);
    g.fine(() => g.rings(BR, 0.055, 0.031, 0.002, 0.005, [0.33, 0.35, 0.37]).screw(0.054, 0.066, -0.05).screw(0.054, 0.066, 0.25)); g.to('slide').pin(DK, 0.0045, 0.03, -0.036, 0.045, 0.2).pin(AD, 0.0085, 0.018, -0.056, 0.045, 0.2);
    g.to('mag').prof(A, 0.046, [[0.02, 0.082], [0.02, 0.094], [0.2, 0.094], [0.2, 0.082]], 0.004).both((k) => g.box(A, 0.004, 0.034, 0.18, k * 0.024, 0.104, 0.11)).box(A, 0.05, 0.036, 0.008, 0, 0.106, 0.022).box(A, 0.05, 0.036, 0.008, 0, 0.106, 0.198); for (let i = 0; i < 4; i++) g.ball(glow(0x2f9aa2), 0.0195, 0, 0.112, 0.046 + i * 0.043); return g.to('body'); },
  // Granatwerfer: Trommel mit sechs Kammern
  (g) => { g.prof(BLK, 0.048, [[-0.09, 0.1], [0.03, 0.108], [0.22, 0.108], [0.22, 0.095], [0.04, 0.092], [0.03, 0.004], [-0.07, 0.004], [-0.095, 0.03]], 0.008, 0, [], 0.007).prof(BLK, 0.05, [[0.2, 0.108], [0.235, 0.1], [0.235, -0.02], [0.205, -0.02]], 0.006).grip().stock(BLK, 0.055, 0.2).turn(S, 0.072, [[0.23, 0.026], [0.235, 0.03], [0.44, 0.03], [0.45, 0.033], [0.46, 0.031], [0.46, 0.0225], [0.4, 0.022]], 30).turn(HOLE, 0.072, [[0.41, 0.0225], [0.41, 0]], 18).rail(0.128, -0.06, 0.16).box(DK, 0.018, 0.022, 0.2, 0, 0.11, 0.05).sights(0.106, 0.152, 0.3, -0.045).fore(A, 0.32, 0.044, 0.095);
    g.to('aux').turn(OLIVE, 0.035, [[0.045, 0.02], [0.045, 0.066], [0.055, 0.071], [0.185, 0.071], [0.195, 0.066], [0.195, 0.02]], 36).turn(L, 0.035, [[0.03, 0], [0.03, 0.01], [0.21, 0.01], [0.21, 0]], 14); for (let i = 0; i < 6; i++) { const w = i / 6 * Math.PI * 2, x = Math.sin(w) * 0.044, y = 0.035 + Math.cos(w) * 0.044; g.turn(BR, y, [[0.043, 0], [0.043, 0.0195], [0.046, 0.0195]], 18, x).turn(HOLE, y, [[0.1955, 0.0185], [0.1955, 0]], 18, x).fine(() => g.turn(YEL, y, [[0.198, 0.0165], [0.204, 0.01], [0.207, 0]], 16, x)); const v = w + Math.PI / 6; g.fine(() => g.box(HOLE, 0.009, 0.004, 0.09, Math.sin(v) * 0.0702, 0.035 + Math.cos(v) * 0.0702, 0.12, 0, 0, -v)); }
    return g.to('round').turn(BR, 0, [[-0.03, 0], [-0.03, 0.0195], [0.0, 0.0195], [0.0, 0.0175]], 20).turn(YEL, 0, [[0.0, 0.018], [0.018, 0.0165], [0.032, 0.009], [0.036, 0]], 20).to('body'); },
  // Luftkanone: Druckflasche oben, breite Mündung, Druckanzeige
  (g) => { g.prof(BLK, 0.06, [[-0.09, 0.075], [0.12, 0.075], [0.15, 0.06], [0.15, 0.01], [0.1, -0.002], [-0.07, 0.0], [-0.095, 0.03]], 0.012, 0, [], 0.011).grip().turn(L, 0.045, [[0.14, 0.034], [0.31, 0.034]], 28).rings(DK, 0.045, 0.0335, 0.006, 0.01, [0.17, 0.2, 0.23, 0.26, 0.29]).turn(YELLOW, 0.045, [[0.3, 0.036], [0.31, 0.046], [0.42, 0.084], [0.44, 0.084], [0.44, 0.076], [0.33, 0.034]], 36).turn(HOLE, 0.045, [[0.335, 0.036], [0.335, 0]], 20).fore(A, 0.22, 0.008, 0.09).box(DK, 0.03, 0.02, 0.05, 0, 0.082, 0.1);
    g.fine(() => { for (let i = 0; i < 4; i++) { const w = i / 4 * Math.PI * 2 + 0.78; g.box(DK, 0.003, 0.06, 0.02, Math.sin(w) * 0.034, 0.045 + Math.cos(w) * 0.034, 0.345, 0, 0, -w); } g.add(BR, new THREE.CylinderGeometry(0.017, 0.017, 0.012, 24), -0.036, 0.09, 0.0, -1.1, 0, 0).add(WHT, new THREE.CylinderGeometry(0.0145, 0.0145, 0.013, 24), -0.036, 0.0905, -0.0005, -1.1, 0, 0).box(RED, 0.0016, 0.001, 0.011, -0.033, 0.0965, -0.001, 0.48, 0.7, 0).screw(0.06, 0.02, 0.1).screw(0.06, 0.06, -0.06).turn(CU, 0.02, [[0.0, 0.005], [0.3, 0.005]], 10, 0.036); });
    if (g.irons) g.box(DK, 0.004, 0.05, 0.008, 0, 0.15, 0.4);
    return g.to('mag').turn(YELLOW, 0.115, [[-0.11, 0], [-0.105, 0.02], [-0.085, 0.034], [0.07, 0.034], [0.095, 0.02], [0.1, 0.01], [0.12, 0.01], [0.12, 0]], 30).rings(DK, 0.115, 0.0335, 0.0025, 0.014, [-0.05, 0.04]).rings(WHT, 0.115, 0.0335, 0.0009, 0.006, [-0.02]).to('body'); },
  // Doppelpistole: zwei Läufe übereinander
  (g) => { g.prof(A, 0.038, [[-0.07, 0.03], [0.22, 0.03], [0.215, 0.008], [-0.06, 0.004], [-0.088, 0.02]], 0.006, 0, [], 0.006).grip(A, -0.045, 0.036, 0.062); for (const y of [0.034, 0.074]) g.turn(S, y, [[0.18, 0.012], [0.3, 0.012], [0.302, 0.0145], [0.315, 0.0145], [0.32, 0.013], [0.32, 0.0075], [0.28, 0.0072]], 20).turn(HOLE, y, [[0.288, 0.0076], [0.288, 0]], 10); g.box(DK, 0.012, 0.03, 0.05, 0, 0.054, 0.27);
    g.to('slide').prof(STEEL, 0.038, [[-0.088, 0.024], [-0.09, 0.09], [-0.08, 0.1], [0.2, 0.1], [0.22, 0.086], [0.222, 0.024]], 0.006, 0, [], 0.008).box(HOLE, 0.004, 0.016, 0.044, 0.0175, 0.082, 0.045).box(HOLE, 0.0396, 0.004, 0.24, 0, 0.056, 0.07).notch(0.098, 0.12, 0.2, -0.07); if (!g.irons) g.rail(0.104, -0.04, 0.05); g.fine(() => { g.both((k) => { for (let i = 0; i < 7; i++) g.box(HOLE, 0.0016, 0.03, 0.0035, k * 0.0189, 0.077, -0.075 + i * 0.0085, -0.2); }).screw(0.038, 0.04, 0.19); });
    return pistolMag(g.to('body'), 0.027); },
  // Handkanone: großer Revolver mit Trommel, die ausklappt
  (g) => { g.prof(STEEL, 0.034, [[-0.055, 0.03], [-0.05, 0.085], [-0.03, 0.096], [0.13, 0.098], [0.135, 0.02], [0.12, 0.006], [-0.02, 0.004]], 0.007, 0, [[[0.035, 0.084], [0.128, 0.084], [0.128, 0.018], [0.035, 0.018]]], 0.005).grip(WD, -0.05, 0.036, 0.055).turn(STEEL, 0.07, [[0.12, 0.018], [0.36, 0.017], [0.368, 0.0155], [0.37, 0.0095], [0.33, 0.009]], 26).turn(HOLE, 0.07, [[0.335, 0.0095], [0.335, 0]], 12).prof(STEEL, 0.02, [[0.13, 0.06], [0.355, 0.06], [0.345, 0.04], [0.2, 0.034], [0.13, 0.03]], 0.007).prof(STEEL, 0.012, [[0.13, 0.084], [0.13, 0.104], [0.36, 0.104], [0.365, 0.084]], 0.003);
    g.fine(() => { g.both((k) => { for (let i = 0; i < 4; i++) g.prof(HOLE, 0.0016, [[0.16 + i * 0.045, 0.1], [0.18 + i * 0.045, 0.1], [0.18 + i * 0.045, 0.091], [0.16 + i * 0.045, 0.091]], 0.003, k * 0.0058); }).screw(0.034, 0.03, 0.01).screw(0.034, 0.014, 0.1); });
    if (g.irons) g.prof(RED, 0.004, [[0.34, 0.103], [0.325, 0.12], [0.318, 0.12], [0.31, 0.103]], 0.001).both((k) => g.box(DK, 0.007, 0.014, 0.01, k * 0.0075, 0.112, -0.03)); else g.rail(0.104, 0.0, 0.2);
    g.to('slide').prof(L, 0.009, [[-0.045, 0.07], [-0.062, 0.1], [-0.082, 0.107], [-0.078, 0.096], [-0.066, 0.088], [-0.06, 0.06]], 0.004);
    g.to('aux').turn(GUN, 0.05, [[0.04, 0.006], [0.04, 0.031], [0.044, 0.0335], [0.118, 0.0335], [0.124, 0.03], [0.124, 0.006]], 36); for (let i = 0; i < 6; i++) { const w = i / 6 * Math.PI * 2, x = Math.sin(w) * 0.0205, y = 0.05 + Math.cos(w) * 0.0205; g.turn(BR, y, [[0.0385, 0], [0.0385, 0.0088], [0.0405, 0.0088]], 14, x).turn(HOLE, y, [[0.1245, 0.0078], [0.1245, 0]], 14, x); const v = w + Math.PI / 6; g.fine(() => g.box(HOLE, 0.007, 0.004, 0.05, Math.sin(v) * 0.0325, 0.05 + Math.cos(v) * 0.0325, 0.098, 0, 0, -v)); }
    return g.to('round').turn(BR, 0, [[-0.022, 0], [-0.022, 0.0085], [0.01, 0.008]], 14).turn(CU, 0, [[0.01, 0.0078], [0.02, 0.005], [0.026, 0]], 14).to('body'); },
  // Railgun: zwei Schienen mit Klammern, dazwischen leuchtet es
  (g) => { const c = 0x59d0d6; g.prof(WHITE, 0.066, [[-0.09, 0.098], [0.2, 0.108], [0.24, 0.1], [0.24, 0.024], [0.2, 0.004], [-0.07, 0.002], [-0.1, 0.03]], 0.014, 0, [], 0.011).grip().stock(WHITE, 0.048, 0.23).rail(0.118, -0.06, 0.18).sights(0.118, 0.15, 0.16, -0.035).strip(c, 0.066, 0.07, -0.05, 0.2).turn(glow(c), 0.068, [[0.24, 0.0065], [0.69, 0.0065], [0.69, 0]], 14); for (const y of [0.034, 0.102]) g.prof(A, 0.036, [[0.23, y + 0.014], [0.7, y + 0.011], [0.72, y + 0.004], [0.72, y - 0.006], [0.23, y - 0.014]], 0.005).fine(() => g.box(CU, 0.02, 0.003, 0.46, 0, y + (y < 0.05 ? 0.0135 : -0.0135), 0.47));
    for (let i = 0; i < 4; i++) { const f = 0.29 + i * 0.125; g.both((k) => g.prof(S, 0.007, [[f - 0.018, 0.12], [f + 0.018, 0.12], [f + 0.012, 0.068], [f + 0.018, 0.016], [f - 0.018, 0.016], [f - 0.012, 0.068]], 0.005, k * 0.022)).screw(0.05, 0.108, f, 0.004).screw(0.05, 0.028, f, 0.004); }
    g.fine(() => { for (let i = 0; i < 6; i++) g.both((k) => g.box(HOLE, 0.002, 0.018, 0.004, k * 0.033, 0.03, 0.0 + i * 0.011)); g.turn(CU, 0.02, [[0.2, 0.005], [0.4, 0.005]], 10, 0.026).turn(RUB, 0.02, [[0.2, 0.005], [0.4, 0.005]], 10, -0.026); });
    g.to('slide').pin(DK, 0.0045, 0.03, -0.042, 0.08, 0.08).pin(AD, 0.0085, 0.018, -0.062, 0.08, 0.08).to('body'); return g.cell(c, 0.16, 0.01, -0.07, 0.066, 0.04); },
  // Kampfgewehr: schwer, Holz und Stahl
  (g) => { g.receiver(GUN, -0.08, 0.27, { top: 0.1, w: 0.054, well: [0.145, 0.232, -0.026], lever: 0.14 }).grip(WD2).prof(WD, 0.054, [[0.27, 0.1], [0.44, 0.096], [0.45, 0.08], [0.45, 0.046], [0.42, 0.032], [0.27, 0.028]], 0.012, 0, [], 0.013).rail(0.115, -0.06, 0.24).box(DK, 0.018, 0.012, 0.28, 0, 0.102, 0.09).turn(S, 0.098, [[0.44, 0.007], [0.5, 0.007]], 12).barrel(0.066, 0.44, 0.62, 0.0145, 0.3).mag(AD, 0.19, 0.0, -0.133, 0.078, 0.016, 0.03).sights(0.112, 0.15, 0.49, -0.035);
    g.box(DK, 0.012, 0.045, 0.02, 0, 0.09, 0.49).prof(WD, 0.042, [[-0.075, 0.088], [-0.14, 0.066], [-0.32, 0.056], [-0.33, -0.065], [-0.22, -0.03], [-0.1, 0.012], [-0.075, 0.012]], 0.014, 0, [], 0.013).prof(RUB, 0.044, [[-0.319, 0.058], [-0.342, 0.052], [-0.35, -0.06], [-0.329, -0.068]], 0.008, 0, [], 0.008);
    return g.fine(() => { for (let i = 0; i < 4; i++) g.both((k) => g.prof(HOLE, 0.002, [[0.295 + i * 0.036, 0.076], [0.317 + i * 0.036, 0.076], [0.317 + i * 0.036, 0.062], [0.295 + i * 0.036, 0.062]], 0.006, k * 0.0272)); g.screw(0.042, 0.03, -0.12); }); },
  // Plasmawerfer: Ringe um eine leuchtende Kammer
  (g) => { const c = 0x8f7bff; g.prof(BLK, 0.06, [[-0.09, 0.085], [0.08, 0.09], [0.1, 0.07], [0.1, 0.01], [0.06, 0.0], [-0.07, 0.002], [-0.095, 0.03]], 0.012, 0, [], 0.01).prof(WHITE, 0.07, [[-0.085, 0.13], [0.07, 0.135], [0.09, 0.12], [0.09, 0.07], [-0.095, 0.07]], 0.016, 0, [], 0.013).grip().turn(glow(c), 0.088, [[0.09, 0.03], [0.32, 0.03]], 26).turn(A, 0.088, [[0.31, 0.03], [0.32, 0.045], [0.4, 0.052], [0.42, 0.046], [0.42, 0.034], [0.35, 0.028]], 30).turn(glow(c), 0.088, [[0.36, 0.029], [0.36, 0]], 18).fore(A, 0.27, 0.04, 0.09).prof(A, 0.026, [[0.08, 0.05], [0.33, 0.05], [0.31, 0.032], [0.08, 0.03]], 0.006).rail(0.15, -0.07, 0.07).box(DK, 0.018, 0.012, 0.14, 0, 0.137, 0.0).strip(c, 0.07, 0.1, -0.07, 0.06);
    for (let i = 0; i < 4; i++) g.turn(WHITE, 0.088, [[0.108 + i * 0.054, 0.031], [0.108 + i * 0.054, 0.042], [0.114 + i * 0.054, 0.047], [0.126 + i * 0.054, 0.047], [0.132 + i * 0.054, 0.042], [0.132 + i * 0.054, 0.031]], 34);
    if (g.irons) g.box(DK, 0.004, 0.034, 0.008, 0, 0.153, 0.39).both((k) => g.box(DK, 0.006, 0.02, 0.01, k * 0.009, 0.161, -0.05)); g.fine(() => { for (let i = 0; i < 4; i++) { const w = i / 4 * Math.PI * 2 + 0.78; g.box(DK, 0.006, 0.005, 0.22, Math.sin(w) * 0.039, 0.088 + Math.cos(w) * 0.039, 0.21, 0, 0, -w); } g.screw(0.07, 0.115, -0.07).screw(0.07, 0.115, 0.07).screw(0.06, 0.02, 0.07); });
    return g.cell(c, 0.13, 0.03, -0.05, 0.05, 0.036); },
  // Messer: Hohlschliff, Fingermulden, Ringknauf
  (g) => { g.prof(A, 0.026, [[-0.075, 0.05], [0.08, 0.052], [0.085, 0.018], [0.05, 0.012], [0.03, 0.016], [0.01, 0.01], [-0.012, 0.015], [-0.034, 0.009], [-0.056, 0.014], [-0.08, 0.008]], 0.007, 0, [], 0.009).prof(S, 0.03, [[0.08, 0.07], [0.094, 0.072], [0.096, 0.0], [0.082, -0.004]], 0.005).prof(BLADE, 0.0075, [[0.092, 0.053], [0.33, 0.055], [0.42, 0.048], [0.5, 0.026], [0.4, 0.013], [0.15, 0.01], [0.13, 0.018], [0.092, 0.018]], 0.004, 0, [[[0.14, 0.044], [0.3, 0.046], [0.31, 0.041], [0.14, 0.038]]], 0.0034).torus(S, 0.0135, 0.0045, 0, 0.028, -0.092, 0, X);
    return g.fine(() => { for (let i = 0; i < 9; i++) g.prof(BLADE, 0.005, [[0.12 + i * 0.013, 0.054], [0.126 + i * 0.013, 0.06], [0.131 + i * 0.013, 0.054]], 0); for (let i = 0; i < 5; i++) g.box(RUB, 0.0275, 0.0035, 0.008, 0, 0.04, -0.055 + i * 0.026).pin(BR, 0.0036, 0.0275, 0, 0.026, -0.055 + i * 0.05); g.box(HOLE, 0.0078, 0.0012, 0.26, 0, 0.0205, 0.28); }); },
  // Blitzgewehr: Spule zwischen zwei Elektroden
  (g) => { const c = 0x5aa8ff; g.prof(WHITE, 0.058, [[-0.09, 0.095], [0.18, 0.105], [0.22, 0.09], [0.22, 0.03], [0.18, 0.004], [-0.07, 0.002], [-0.1, 0.03]], 0.014, 0, [], 0.011).grip().stock(WHITE, 0.047, 0.21).rail(0.12, -0.06, 0.16).box(DK, 0.018, 0.014, 0.2, 0, 0.105, 0.05).sights(0.12, 0.15, 0.14, -0.035).turn(A, 0.065, [[0.22, 0.024], [0.44, 0.024], [0.45, 0.02], [0.45, 0]], 24).strip(c, 0.058, 0.066, -0.05, 0.17);
    for (let i = 0; i < 6; i++) g.torus(i % 2 ? BR : CU, 0.034, 0.0062, 0, 0.065, 0.25 + i * 0.031); g.turn(glow(c), 0.065, [[0.45, 0.012], [0.53, 0.007], [0.54, 0]], 14).both((k) => { g.prof(S, 0.009, [[0.42, 0.082], [0.62, 0.071], [0.62, 0.059], [0.42, 0.048]], 0.004, k * 0.031).ball(BR, 0.0125, k * 0.029, 0.065, 0.628); g.fine(() => g.rings(RUB, 0.065, 0.006, 0.006, 0.006, [0.48, 0.495, 0.51], k * 0.031)); });
    g.fine(() => { g.turn(RUB, 0.022, [[0.1, 0.005], [0.38, 0.005]], 10, 0.024).screw(0.058, 0.09, -0.07).screw(0.058, 0.03, 0.19); for (let i = 0; i < 5; i++) g.both((k) => g.box(HOLE, 0.002, 0.014, 0.0035, k * 0.029, 0.032, -0.02 + i * 0.01)); });
    g.to('slide').pin(DK, 0.0045, 0.03, -0.04, 0.082, 0.1).pin(AD, 0.0085, 0.018, -0.06, 0.082, 0.1).to('body'); return g.cell(c, 0.16, 0.012, -0.095, 0.056, 0.036); },
  // Laserstrahler: schmal, Linse vorn, Kühlrippen
  (g) => { const c = 0xff2a4d; g.receiver(BLK, -0.08, 0.27, { top: 0.1, w: 0.05, port: 9 }).grip().stock(BLK, 0.048, 0.23).guard(WHITE, 0.064, 0.27, 0.46, 0.05, 0.062, 3).prof(WHITE, 0.056, [[-0.05, 0.096], [0.26, 0.096], [0.26, 0.066], [0.0, 0.066]], 0.008).rail(0.116, -0.06, 0.45).box(DK, 0.018, 0.012, 0.5, 0, 0.104, 0.195).sights(0.116, 0.148, 0.42, -0.035).turn(L, 0.062, [[0.46, 0.017], [0.56, 0.017]], 20).rings(DK, 0.062, 0.0165, 0.0095, 0.005, [0.472, 0.484, 0.496, 0.508, 0.52, 0.532]).turn(DK, 0.062, [[0.54, 0.017], [0.545, 0.03], [0.595, 0.03], [0.6, 0.027], [0.6, 0.021], [0.58, 0.02]], 28).turn(glow(c), 0.062, [[0.582, 0.021], [0.588, 0.012], [0.59, 0]], 22).strip(c, 0.056, 0.081, 0.0, 0.24);
    g.fine(() => { g.turn(CU, 0.03, [[0.2, 0.0045], [0.5, 0.0045]], 10, 0.02).both((k) => g.box(YEL, 0.0012, 0.01, 0.018, k * 0.0282, 0.081, 0.253)); }); g.to('slide').pin(DK, 0.0045, 0.03, -0.036, 0.08, 0.1).pin(AD, 0.0085, 0.018, -0.056, 0.08, 0.1).to('body'); return g.cell(c, 0.17, 0.012, -0.09, 0.056, 0.036); },
  // Froststrahler: zwei Kältetanks, Kristall an der Mündung
  (g) => { const c = 0x7fe9ff; g.prof(WHITE, 0.058, [[-0.09, 0.09], [0.18, 0.1], [0.22, 0.086], [0.22, 0.03], [0.16, 0.004], [-0.07, 0.002], [-0.1, 0.03]], 0.014, 0, [], 0.011).grip().stock(WHITE, 0.043, 0.19).rail(0.116, -0.06, 0.16).box(DK, 0.018, 0.014, 0.2, 0, 0.101, 0.05).sights(0.116, 0.148, 0.14, -0.035).turn(L, 0.06, [[0.21, 0.02], [0.36, 0.02]], 22).rings(DK, 0.06, 0.0195, 0.007, 0.008, [0.24, 0.265, 0.29, 0.315]).turn(WHITE, 0.06, [[0.35, 0.02], [0.36, 0.028], [0.44, 0.042], [0.455, 0.038], [0.455, 0.03], [0.38, 0.018]], 30).fore(A, 0.27, 0.036, 0.095);
    for (let i = 0; i < 6; i++) { const w = i / 6 * Math.PI * 2; g.add(glow(c), new THREE.ConeGeometry(0.0085, 0.085, 5), Math.sin(w) * 0.021, 0.06 + Math.cos(w) * 0.021, 0.465, -X + Math.cos(w) * 0.2, 0, -Math.sin(w) * 0.2); } g.add(glow(c), new THREE.ConeGeometry(0.011, 0.12, 6), 0, 0.06, 0.48, -X).strip(c, 0.058, 0.074, -0.05, 0.03);
    g.fine(() => g.screw(0.058, 0.085, 0.19).screw(0.058, 0.085, -0.07).turn(CU, 0.085, [[0.2, 0.0045], [0.36, 0.0045]], 10, 0.02).turn(CU, 0.085, [[0.2, 0.0045], [0.36, 0.0045]], 10, -0.02));
    g.to('mag').box(A, 0.05, 0.026, 0.09, 0, -0.004, 0.14); g.both((k) => g.turn(L, -0.022, [[0.05, 0], [0.054, 0.014], [0.066, 0.021], [0.2, 0.021], [0.215, 0.012], [0.225, 0.007], [0.225, 0]], 24, k * 0.024).rings(DK, -0.022, 0.0207, 0.0018, 0.01, [0.085, 0.18], k * 0.024).rings(glow(c), -0.022, 0.0207, 0.0008, 0.018, [0.13], k * 0.024)); return g.to('body'); },
  // Schwarmwerfer: Block mit vier Rohren
  (g) => { g.prof(BLK, 0.13, [[0.07, 0.145], [0.09, 0.155], [0.39, 0.155], [0.41, 0.145], [0.41, 0.015], [0.39, 0.005], [0.09, 0.005], [0.07, 0.015]], 0.012, 0, [], 0.014).prof(YELLOW, 0.136, [[0.12, 0.095], [0.34, 0.095], [0.36, 0.08], [0.34, 0.065], [0.12, 0.065]], 0.006).prof(BLK, 0.066, [[-0.09, 0.09], [0.09, 0.12], [0.09, 0.004], [-0.07, 0.002], [-0.1, 0.03]], 0.012, 0, [], 0.011).grip().stock(BLK, 0.05, 0.21).fore(A, 0.29, 0.008, 0.095).rail(0.182, 0.0, 0.24).box(DK, 0.02, 0.024, 0.24, 0, 0.164, 0.12).box(DK, 0.02, 0.05, 0.02, 0, 0.14, 0.01).sights(0.182, 0.215, 0.22, 0.02);
    g.both((x) => g.both((y) => g.turn(S, 0.08 + y * 0.034, [[0.4, 0.028], [0.44, 0.028], [0.445, 0.026], [0.445, 0.0215], [0.41, 0.021]], 26, x * 0.034).turn(HOLE, 0.08 + y * 0.034, [[0.415, 0.0215], [0.415, 0]], 16, x * 0.034).turn(RED, 0.08 + y * 0.034, [[0.416, 0.017], [0.428, 0.012], [0.438, 0.004], [0.44, 0]], 16, x * 0.034).turn(glow(0xff8a2e), 0.08 + y * 0.034, [[0.438, 0.0055], [0.444, 0]], 10, x * 0.034)));
    g.fine(() => { g.both((k) => { for (let i = 0; i < 5; i++) g.box(HOLE, 0.002, 0.018, 0.006, k * 0.065, 0.125, 0.14 + i * 0.016); }).screw(0.13, 0.03, 0.1).screw(0.13, 0.03, 0.38).screw(0.13, 0.135, 0.1).screw(0.13, 0.135, 0.38); });
    return g.cell(0xff8a2e, 0.15, 0.012, -0.05, 0.09, 0.05); },
  // Schwerkraftwerfer: Kugel in drei Klauen
  (g) => { const c = 0x8a3dff; g.prof(BLK, 0.066, [[-0.09, 0.095], [0.12, 0.1], [0.15, 0.09], [0.15, 0.02], [0.1, 0.002], [-0.07, 0.0], [-0.1, 0.03]], 0.014, 0, [], 0.011).prof(WHITE, 0.074, [[-0.085, 0.108], [0.11, 0.112], [0.13, 0.095], [0.1, 0.076], [-0.09, 0.076]], 0.01).grip().stock(WHITE, 0.047, 0.19).fore(A, 0.26, 0.03, 0.09).turn(S, 0.065, [[0.14, 0.036], [0.27, 0.036]], 26).rings(CU, 0.065, 0.0355, 0.005, 0.01, [0.17, 0.19, 0.21, 0.23]).turn(DK, 0.065, [[0.26, 0.036], [0.27, 0.052], [0.32, 0.056], [0.33, 0.05], [0.33, 0.035], [0.29, 0.03]], 30).turn(glow(c), 0.065, [[0.3, 0.031], [0.3, 0]], 18).ball(glow(c), 0.034, 0, 0.065, 0.405).rail(0.13, -0.07, 0.09).box(DK, 0.018, 0.016, 0.14, 0, 0.115, 0.01).strip(c, 0.074, 0.093, -0.07, 0.09);
    if (g.irons) g.box(DK, 0.004, 0.028, 0.008, 0, 0.143, 0.08).both((k) => g.box(DK, 0.006, 0.022, 0.01, k * 0.009, 0.143, -0.055));
    for (let i = 0; i < 3; i++) { const w = i / 3 * Math.PI * 2, s = Math.sin(w), o = Math.cos(w); g.box(S, 0.013, 0.013, 0.1, s * 0.057, 0.065 + o * 0.057, 0.36, -o * 0.12, -s * 0.12, 0).box(A, 0.015, 0.015, 0.085, s * 0.053, 0.065 + o * 0.053, 0.445, o * 0.35, s * 0.35, 0).ball(BR, 0.0088, s * 0.063, 0.065 + o * 0.063, 0.408).ball(glow(c), 0.0055, s * 0.036, 0.065 + o * 0.036, 0.488); }
    g.fine(() => g.torus(S, 0.044, 0.0022, 0, 0.065, 0.405, 0.5, 0.4).torus(BR, 0.046, 0.0016, 0, 0.065, 0.405, -0.6, -0.7).screw(0.074, 0.095, -0.075).screw(0.066, 0.02, 0.1)); return g.cell(c, 0.13, 0.012, -0.07, 0.056, 0.04); },
  // Teilchenkanone: lang, vier Magnetringe um einen leuchtenden Kern
  (g) => { const c = 0x38ffb0; g.prof(WHITE, 0.074, [[-0.1, 0.12], [0.16, 0.138], [0.21, 0.12], [0.21, 0.03], [0.16, 0.002], [-0.07, 0.0], [-0.11, 0.03]], 0.018, 0, [], 0.013).grip().stock(WHITE, 0.05, 0.25).rail(0.16, -0.05, 0.13).box(DK, 0.018, 0.024, 0.18, 0, 0.142, 0.04).sights(0.16, 0.185, 0.11, -0.03).strip(c, 0.074, 0.088, -0.07, 0.17, 0.009).turn(glow(c), 0.075, [[0.2, 0.02], [0.68, 0.02]], 22).turn(DK, 0.075, [[0.66, 0.022], [0.67, 0.042], [0.77, 0.062], [0.79, 0.058], [0.79, 0.044], [0.7, 0.026]], 34).turn(glow(c), 0.075, [[0.72, 0.03], [0.73, 0.016], [0.732, 0]], 22);
    for (const [y, h] of [[0.006, 0.026], [0.139, 0.018]]) g.prof(A, 0.026, [[0.19, y + h / 2], [0.7, y + h / 2], [0.7, y - h / 2], [0.19, y - h / 2]], 0.004); for (let i = 0; i < 4; i++) { const f = 0.265 + i * 0.125; g.turn(i % 2 ? A : S, 0.075, [[f - 0.022, 0.034], [f - 0.022, 0.054], [f - 0.014, 0.062], [f + 0.014, 0.062], [f + 0.022, 0.054], [f + 0.022, 0.034]], 34).rings(CU, 0.075, 0.0615, 0.002, 0.012, [f]).fine(() => { for (let j = 0; j < 4; j++) { const w = j / 4 * Math.PI * 2 + 0.78; g.box(S, 0.012, 0.008, 0.018, Math.sin(w) * 0.065, 0.075 + Math.cos(w) * 0.065, f, 0, 0, -w); } }); }
    g.fine(() => { g.turn(RUB, 0.02, [[0.16, 0.006], [0.62, 0.006]], 10, 0.03).turn(CU, 0.13, [[0.2, 0.004], [0.66, 0.004]], 10, 0.02).screw(0.074, 0.115, -0.08).screw(0.074, 0.03, 0.18); for (let i = 0; i < 6; i++) g.both((k) => g.box(HOLE, 0.002, 0.022, 0.004, k * 0.037, 0.045, 0.06 + i * 0.011)); });
    g.to('slide').pin(DK, 0.0045, 0.03, -0.05, 0.09, 0.06).pin(AD, 0.0085, 0.018, -0.07, 0.09, 0.06).to('body'); return g.cell(c, 0.17, 0.012, -0.085, 0.066, 0.046); },
  // 26, Platzhalter für die Säure
  (g) => g.box(A, 0.01, 0.01, 0.01, 0, 0, 0),
  // Revolver: brünierter Rahmen, langer runder Lauf, Holzgriff mit Medaillon
  (g) => { g.prof(BLK, 0.032, [[-0.06, 0.02], [-0.058, 0.07], [-0.036, 0.09], [0.03, 0.094], [0.13, 0.094], [0.14, 0.08], [0.14, 0.03], [0.12, 0.008], [-0.02, 0.004]], 0.009, 0, [[[0.035, 0.084], [0.128, 0.084], [0.128, 0.018], [0.035, 0.018]]], 0.005);
    g.prof(WD, 0.037, [[-0.03, 0.02], [-0.034, -0.03], [-0.042, -0.07], [-0.044, -0.104], [-0.066, -0.118], [-0.1, -0.104], [-0.098, -0.08], [-0.078, -0.04], [-0.074, 0.0], [-0.062, 0.022]], 0.016, 0, [], 0.012).prof(DK, 0.014, [[0.07, 0.012], [0.064, -0.034], [0.046, -0.046], [0.0, -0.042], [-0.014, -0.02], [-0.016, 0.012]], 0.014, 0, [[[0.06, 0.008], [0.056, -0.029], [0.042, -0.039], [0.002, -0.035], [-0.007, -0.018], [-0.008, 0.008]]], 0.0025).prof(S, 0.008, [[0.03, 0.012], [0.02, -0.01], [0.027, -0.028], [0.021, -0.029], [0.012, -0.012], [0.017, 0.012]], 0.003);
    g.turn(BLK, 0.07, [[0.12, 0.0165], [0.16, 0.0165], [0.17, 0.0148], [0.32, 0.0138], [0.326, 0.0128], [0.33, 0.0118], [0.33, 0.0075], [0.3, 0.007]], 26).turn(HOLE, 0.07, [[0.302, 0.0075], [0.302, 0]], 12).turn(S, 0.045, [[0.13, 0], [0.13, 0.0068], [0.27, 0.0068], [0.275, 0.0085], [0.29, 0.0085], [0.292, 0]], 16).box(BLK, 0.012, 0.022, 0.022, 0, 0.056, 0.262);
    g.fine(() => { g.pin(BR, 0.0075, 0.0385, 0, -0.03, -0.054, 20).screw(0.032, 0.03, 0.0, 0.004).screw(0.032, 0.016, 0.115, 0.004); for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) g.both((k) => g.box(HOLE, 0.0012, 0.0022, 0.0022, k * 0.0186, -0.052 - i * 0.008, -0.058 - i * 0.003 - j * 0.008, 0.78)); g.rings(BR, 0.07, 0.0138, 0.001, 0.003, [0.3, 0.306]); });
    if (g.irons) g.prof(BR, 0.0045, [[0.318, 0.082], [0.312, 0.117], [0.3, 0.117], [0.285, 0.084]], 0.002).both((k) => g.box(DK, 0.007, 0.022, 0.01, k * 0.0072, 0.103, -0.03)); else g.rail(0.1, 0.0, 0.12);
    g.to('slide').prof(S, 0.0095, [[-0.045, 0.064], [-0.06, 0.094], [-0.088, 0.102], [-0.09, 0.094], [-0.07, 0.084], [-0.062, 0.058]], 0.004);
    g.to('aux').turn(STEEL, 0.05, [[0.04, 0.006], [0.04, 0.0315], [0.044, 0.0335], [0.1, 0.0335], [0.124, 0.03], [0.124, 0.006]], 36); for (let i = 0; i < 6; i++) { const w = i / 6 * Math.PI * 2, x = Math.sin(w) * 0.0205, y = 0.05 + Math.cos(w) * 0.0205, v = w + Math.PI / 6; g.turn(BR, y, [[0.0385, 0], [0.0385, 0.0088], [0.0405, 0.0088]], 14, x).turn(HOLE, y, [[0.1245, 0.0078], [0.1245, 0]], 14, x).fine(() => g.turn(CU, y, [[0.1248, 0.0066], [0.128, 0.004], [0.13, 0]], 12, x).box(HOLE, 0.008, 0.005, 0.045, Math.sin(v) * 0.0322, 0.05 + Math.cos(v) * 0.0322, 0.1, 0, 0, -v)); }
    // Schnelllader mit sechs Patronen
    g.to('round').turn(A, 0, [[-0.05, 0], [-0.05, 0.012], [-0.036, 0.014], [-0.034, 0.029], [-0.022, 0.029], [-0.022, 0]], 24); for (let i = 0; i < 6; i++) { const w = i / 6 * Math.PI * 2, x = Math.sin(w) * 0.0205, y = Math.cos(w) * 0.0205; g.turn(BR, y, [[-0.022, 0.0082], [0.012, 0.008]], 12, x).turn(CU, y, [[0.012, 0.0078], [0.022, 0.005], [0.028, 0]], 12, x); } return g.to('body'); },
  // Unterhebelgewehr: Messingkasten, Röhrenmagazin, großer Hebel um die Hand
  (g) => { const BRS = main(0xb98a3a, 0.3, 0.95); g.prof(BRS, 0.044, [[-0.075, 0.03], [-0.07, 0.078], [-0.04, 0.094], [0.2, 0.094], [0.2, 0.018], [0.15, 0.004], [-0.04, 0.004]], 0.01, 0, [], 0.008).turn(BLK, 0.074, [[0.2, 0.0155], [0.4, 0.0142], [0.79, 0.0125], [0.8, 0.0115], [0.8, 0.007], [0.77, 0.0068]], 26).turn(HOLE, 0.074, [[0.775, 0.007], [0.775, 0]], 12).turn(BLK, 0.044, [[0.2, 0.0115], [0.71, 0.0115], [0.72, 0.009], [0.722, 0]], 20);
    g.prof(WD, 0.042, [[0.2, 0.082], [0.5, 0.078], [0.51, 0.07], [0.51, 0.036], [0.5, 0.03], [0.2, 0.022]], 0.008, 0, [], 0.012).box(BRS, 0.045, 0.054, 0.012, 0, 0.055, 0.514).box(DK, 0.026, 0.05, 0.014, 0, 0.06, 0.68);
    // Schaft: schmaler Hals, dann Kolben mit Messingkappe
    g.prof(WD, 0.04, [[-0.03, 0.076], [-0.075, 0.07], [-0.13, 0.036], [-0.2, 0.034], [-0.37, 0.024], [-0.375, -0.092], [-0.24, -0.05], [-0.13, -0.024], [-0.07, -0.02], [-0.03, 0.006]], 0.016, 0, [], 0.013).prof(BR, 0.042, [[-0.37, 0.028], [-0.384, 0.022], [-0.39, -0.09], [-0.372, -0.097]], 0.005, 0, [], 0.005);
    g.prof(WD, 0.036, [[-0.022, 0.012], [-0.03, -0.04], [-0.044, -0.082], [-0.076, -0.076], [-0.074, -0.03], [-0.09, 0.0]], 0.012, 0, [], 0.011).prof(S, 0.008, [[0.028, 0.012], [0.018, -0.01], [0.026, -0.03], [0.02, -0.031], [0.01, -0.012], [0.014, 0.012]], 0.003);
    g.box(HOLE, 0.002, 0.022, 0.055, 0.0216, 0.074, 0.08).box(HOLE, 0.002, 0.014, 0.034, 0.0216, 0.03, 0.12);
    g.fine(() => { g.screw(0.044, 0.03, 0.02).screw(0.044, 0.05, 0.17).screw(0.044, 0.016, 0.1, 0.004).both((k) => { for (let i = 0; i < 5; i++) g.torus(DK, 0.006 + i * 0.0036, 0.0008, k * 0.0222, 0.056, -0.012, 0, X); g.torus(S, 0.009, 0.002, 0, -0.06, -0.3, 0, X); }).pin(BR, 0.012, 0.041, 0, -0.01, -0.31, 22); for (let i = 0; i < 7; i++) g.box(WD2, 0.0428, 0.0024, 0.2, 0, 0.034 + i * 0.006, 0.36); });
    if (g.irons) g.prof(DK, 0.004, [[0.775, 0.086], [0.77, 0.12], [0.76, 0.12], [0.745, 0.086]], 0.002).ball(BR, 0.0032, 0, 0.124, 0.765).both((k) => g.box(DK, 0.007, 0.016, 0.008, k * 0.0082, 0.12, 0.1)).box(DK, 0.024, 0.018, 0.012, 0, 0.102, 0.1); else g.rail(0.108, -0.02, 0.16).box(DK, 0.016, 0.01, 0.16, 0, 0.096, 0.07);
    g.to('slide').box(L, 0.004, 0.018, 0.05, 0.0205, 0.074, 0.08).turn(L, 0.076, [[-0.09, 0], [-0.09, 0.0085], [-0.06, 0.0095], [0.05, 0.0095]], 16);
    g.to('aux').prof(BRS, 0.012, [[0.068, 0.012], [0.062, -0.034], [0.044, -0.046], [-0.004, -0.044], [-0.012, -0.062], [-0.03, -0.11], [-0.062, -0.122], [-0.108, -0.106], [-0.112, -0.07], [-0.1, -0.02], [-0.108, -0.022], [-0.122, -0.07], [-0.116, -0.114], [-0.064, -0.133], [-0.022, -0.119], [-0.002, -0.066], [0.004, -0.054], [0.05, -0.056], [0.072, -0.04], [0.08, 0.012]], 0.005, 0, [], 0.003);
    return g.to('round').turn(BR, 0, [[-0.03, 0], [-0.03, 0.0072], [0.012, 0.0066]], 14).turn(CU, 0, [[0.012, 0.0064], [0.026, 0.004], [0.032, 0]], 14).to('body'); },
  // Automatikflinte: kantiges Gehäuse, Trommelmagazin, Mündung mit Zähnen
  (g) => { g.receiver(BLK, -0.08, 0.27, { top: 0.104, w: 0.056, well: [0.15, 0.23, -0.02], lever: 0.15 }).grip().stock(BLK, 0.052, 0.23).guard(OLIVE, 0.066, 0.27, 0.52, 0.06, 0.07, 3).rail(0.12, -0.06, 0.5).box(DK, 0.018, 0.012, 0.52, 0, 0.108, 0.22).turn(S, 0.072, [[0.5, 0.017], [0.6, 0.017], [0.602, 0.022], [0.67, 0.023], [0.68, 0.021], [0.68, 0.0135], [0.62, 0.0125]], 28).turn(HOLE, 0.072, [[0.63, 0.013], [0.63, 0]], 14).sights(0.12, 0.152, 0.46, -0.03);
    g.fine(() => { for (let i = 0; i < 8; i++) { const w = i / 8 * Math.PI * 2; g.box(S, 0.006, 0.006, 0.012, Math.sin(w) * 0.0185, 0.072 + Math.cos(w) * 0.0185, 0.684, 0, 0, -w).box(HOLE, 0.007, 0.003, 0.03, Math.sin(w) * 0.0222, 0.072 + Math.cos(w) * 0.0222, 0.636, 0, 0, -w); } g.both((k) => g.box(YEL, 0.0014, 0.007, 0.05, k * 0.0304, 0.078, 0.31).box(HOLE, 0.002, 0.012, 0.09, k * 0.0282, 0.03, 0.05)); });
    // Trommel liegt quer unter dem Schacht
    const y = -0.075, f = 0.19; g.to('mag').box(A, 0.034, 0.06, 0.066, 0, -0.012, f).pin(A, 0.066, 0.05, 0, y, f, 40).pin(AD, 0.054, 0.056, 0, y, f, 36).pin(S, 0.014, 0.062, 0, y, f, 20);
    return g.fine(() => { for (let i = 0; i < 8; i++) { const w = i / 8 * Math.PI * 2; g.both((k) => g.pin(RED, 0.0085, 0.004, k * 0.027, y + Math.cos(w) * 0.04, f + Math.sin(w) * 0.04, 16).pin(BR, 0.0055, 0.0046, k * 0.027, y + Math.cos(w) * 0.04, f + Math.sin(w) * 0.04, 12)); } }).to('body'); },
  // Armbrust: Wurfarme quer, Sehne, Schiene mit Bolzen, Köcher unten
  (g) => { g.prof(A, 0.046, [[-0.09, 0.066], [0.1, 0.07], [0.42, 0.066], [0.44, 0.05], [0.42, 0.034], [0.2, 0.022], [0.12, 0.004], [-0.07, 0.002], [-0.1, 0.03]], 0.01, 0, [[[0.24, 0.054], [0.36, 0.055], [0.36, 0.046], [0.25, 0.038]]], 0.009).grip().stock(OLIVE, 0.044, 0.2).box(DK, 0.007, 0.007, 0.46, -0.0085, 0.071, 0.2).box(DK, 0.007, 0.007, 0.46, 0.0085, 0.071, 0.2);
    // Aufnahme und zwei geschwungene Wurfarme
    g.box(OLIVE, 0.09, 0.044, 0.05, 0, 0.056, 0.42).box(DK, 0.05, 0.008, 0.06, 0, 0.032, 0.42); const arm = [[0.04, 0.43, 0.046], [0.11, 0.452, 0.04], [0.18, 0.448, 0.034], [0.235, 0.42, 0.028], [0.27, 0.375, 0.022]];
    g.both((k) => { for (let i = 0; i + 1 < arm.length; i++) { const [x0, f0, h] = arm[i], [x1, f1] = arm[i + 1], l = Math.hypot(x1 - x0, f1 - f0); for (const o of [-0.006, 0.006]) g.box(i % 2 ? OLIVE : AD, l + 0.006, h * 0.42, 0.007, k * (x0 + x1) / 2, 0.058 + (o > 0 ? 1 : -1) * h * 0.3, (f0 + f1) / 2, 0, k * Math.atan2(f1 - f0, x1 - x0)); }
      g.add(S, new THREE.CylinderGeometry(0.021, 0.021, 0.009, g.hi ? 28 : 10), k * 0.268, 0.066, 0.375).add(A, new THREE.CylinderGeometry(0.0135, 0.0135, 0.011, g.hi ? 22 : 8), k * 0.268, 0.066, 0.375).add(BR, new THREE.CylinderGeometry(0.004, 0.004, 0.026, 10), k * 0.268, 0.062, 0.375); });
    g.box(DK, 0.02, 0.03, 0.05, 0, 0.09, 0.075).rail(0.12, 0.0, 0.14).box(DK, 0.018, 0.016, 0.14, 0, 0.107, 0.07).sights(0.12, 0.15, 0.13, 0.0); g.both((k) => g.torus(S, 0.028, 0.004, 0, 0.03, 0.48));
    // Köcher mit drei Bolzen an der rechten Seite
    g.box(RUB, 0.012, 0.03, 0.05, 0.03, 0.03, 0.28); for (let i = 0; i < 3; i++) g.turn(S, 0.018 + i * 0.012, [[0.12, 0.0026], [0.4, 0.0026], [0.402, 0.005], [0.425, 0]], 8, 0.042).both((k) => g.box(YEL, 0.001, 0.008, 0.035, 0.042, 0.018 + i * 0.012 + k * 0.004, 0.14));
    g.fine(() => g.screw(0.046, 0.05, 0.0).screw(0.046, 0.03, 0.16).both((k) => g.pin(BR, 0.005, 0.01, k * 0.042, 0.056, 0.42)));
    // Sehne, gespannt gebaut: von den Rollen bis zur Nuss
    const l = Math.hypot(0.262, 0.215), an = Math.atan2(0.215, 0.262); g.to('slide').both((k) => g.box(WHT, l, 0.0036, 0.0036, k * 0.131, 0.0775, 0.375 - 0.1075, 0, k * an)).box(RED, 0.022, 0.006, 0.006, 0, 0.0775, 0.16);
    return bolt(g.to('round'), 0.0815, 0.165, 0.5).to('body'); },
  // Minigun: sechs drehende Läufe, Motor, Tragegriff, Munitionskasten
  (g) => { const y = 0.03; g.prof(YELLOW, 0.1, [[-0.05, 0.075], [-0.03, 0.09], [0.2, 0.09], [0.22, 0.075], [0.22, -0.02], [0.2, -0.036], [-0.02, -0.036], [-0.05, -0.015]], 0.014, 0, [], 0.014).grip(A, -0.055, 0.046, 0.05).turn(DK, y, [[0.2, 0.03], [0.2, 0.058], [0.25, 0.06], [0.27, 0.05], [0.27, 0.02]], 34).turn(A, 0.03, [[-0.15, 0], [-0.15, 0.03], [-0.14, 0.036], [-0.05, 0.036]], 26);
    // Tragegriff für die linke Hand und Schiene darüber
    g.prof(A, 0.03, [[0.05, 0.085], [0.07, 0.152], [0.3, 0.152], [0.32, 0.06], [0.296, 0.06], [0.28, 0.13], [0.095, 0.13], [0.08, 0.085]], 0.01, 0, [], 0.008).pin(DK, 0.004, 0.034, 0, 0.144, 0.08).rail(0.158, -0.02, 0.1).box(A, 0.02, 0.07, 0.03, 0, 0.115, 0.0).turn(RUB, 0.168, [[0.12, 0], [0.12, 0.016], [0.26, 0.016], [0.26, 0]], 20).sights(0.158, 0.19, 0.09, -0.01);
    g.fine(() => { g.both((k) => { for (let i = 0; i < 5; i++) g.box(HOLE, 0.002, 0.036, 0.006, k * 0.0502, 0.03, 0.04 + i * 0.014); g.box(WHT, 0.0014, 0.012, 0.05, k * 0.0502, 0.066, 0.15).pin(S, 0.007, 0.006, k * 0.05, -0.02, 0.19).pin(S, 0.007, 0.006, k * 0.05, 0.07, 0.0); }); g.turn(RUB, 0.0, [[-0.1, 0.007], [0.05, 0.007]], 10, 0.052).rings(CU, 0.03, 0.0355, 0.0015, 0.008, [-0.12, -0.1, -0.08]); });
    g.to('aux').turn(S, y, [[0.25, 0], [0.25, 0.014], [0.71, 0.012], [0.71, 0]], 14); for (const f of [0.3, 0.5, 0.685]) g.turn(DK, y, [[f - 0.01, 0.01], [f - 0.01, 0.047], [f + 0.01, 0.047], [f + 0.01, 0.01]], 30); for (let i = 0; i < 6; i++) { const w = i / 6 * Math.PI * 2, x = Math.sin(w) * 0.032, q = y + Math.cos(w) * 0.032; g.turn(i ? S : L, q, [[0.26, 0.0098], [0.715, 0.0098], [0.72, 0.0085], [0.72, 0.006], [0.7, 0.0056]], 14, x).turn(HOLE, q, [[0.702, 0.006], [0.702, 0]], 10, x); }
    g.to('mag').prof(OLIVE, 0.1, [[0.04, -0.034], [0.18, -0.034], [0.18, -0.13], [0.17, -0.14], [0.05, -0.14], [0.04, -0.13]], 0.01, -0.012, [], 0.008).fine(() => { for (let i = 0; i < 3; i++) g.box(OLIVE, 0.104, 0.005, 0.12, -0.012, -0.06 - i * 0.026, 0.11); g.box(YEL, 0.1046, 0.014, 0.05, -0.012, -0.046, 0.11); }); for (let i = 0; i < (g.hi ? 6 : 3); i++) g.turn(BR, -0.03 + i * 0.012, [[0.08, 0], [0.08, 0.0055], [0.12, 0.0055], [0.135, 0]], 10, -0.056 - Math.sin(i * 0.6) * 0.008); return g.to('body'); },
  // Kompakt-MP: kaum größer als eine Pistole, langes Magazin im Griff
  (g) => { g.prof(GUN, 0.044, [[-0.1, 0.034], [-0.096, 0.08], [-0.08, 0.09], [0.15, 0.09], [0.17, 0.076], [0.17, 0.028], [0.1, 0.012], [-0.07, 0.01]], 0.01, 0, [], 0.009).grip(A, -0.045, 0.038, 0.062).turn(S, 0.062, [[0.16, 0.013], [0.2, 0.013], [0.202, 0.0155], [0.236, 0.0155], [0.24, 0.0135], [0.24, 0.0072], [0.21, 0.007]], 22).turn(HOLE, 0.062, [[0.212, 0.0074], [0.212, 0]], 10).rail(0.1, -0.07, 0.13).box(DK, 0.018, 0.012, 0.18, 0, 0.09, 0.03).notch(0.098, 0.118, 0.12, -0.06);
    g.box(HOLE, 0.002, 0.018, 0.05, 0.0216, 0.066, 0.04).both((k) => g.box(DK, 0.006, 0.008, 0.13, k * 0.024, 0.03, -0.15)); g.prof(DK, 0.056, [[-0.21, 0.07], [-0.222, 0.07], [-0.226, -0.005], [-0.212, -0.005]], 0.004).prof(A, 0.03, [[0.1, 0.014], [0.15, 0.02], [0.152, -0.03], [0.14, -0.04], [0.125, -0.036]], 0.008, 0, [], 0.007);
    g.fine(() => { g.screw(0.044, 0.026, 0.02).screw(0.044, 0.05, -0.07).both((k) => { for (let i = 0; i < 6; i++) g.box(HOLE, 0.002, 0.02, 0.0035, k * 0.0218, 0.06, 0.1 + i * 0.009, -0.25); }); });
    g.to('slide').box(L, 0.003, 0.015, 0.046, 0.021, 0.066, 0.04).both((k) => g.pin(AD, 0.0075, 0.014, k * 0.028, 0.076, 0.06));
    g.to('mag').prof(AD, 0.022, [[-0.032, 0.0], [-0.06, 0.0], [-0.099, -0.162], [-0.067, -0.169]], 0.004).prof(A, 0.032, [[-0.056, -0.164], [-0.112, -0.155], [-0.116, -0.168], [-0.056, -0.179]], 0.005); return g.fine(() => g.turn(BR, 0.004, [[-0.062, 0], [-0.062, 0.0045], [-0.036, 0.0045]], 10).turn(CU, 0.004, [[-0.036, 0.004], [-0.026, 0]], 10)).to('body'); },
  // Bullpup-Gewehr: Magazin hinter dem Griff, runde Schale, Tragegriff mit Schiene
  (g) => { g.prof(OLIVE, 0.056, [[-0.34, 0.088], [-0.3, 0.1], [0.12, 0.1], [0.3, 0.086], [0.38, 0.076], [0.38, 0.046], [0.3, 0.03], [0.14, 0.022], [0.1, 0.004], [-0.07, 0.002], [-0.12, -0.02], [-0.15, -0.034], [-0.25, -0.034], [-0.27, -0.012], [-0.33, -0.066], [-0.345, -0.066]], 0.018, 0, [[[0.2, 0.066], [0.31, 0.062], [0.3, 0.05], [0.22, 0.046]]], 0.013).grip().prof(RUB, 0.052, [[-0.342, 0.086], [-0.362, 0.078], [-0.366, -0.06], [-0.342, -0.072]], 0.008, 0, [], 0.008).rail(0.12, -0.08, 0.26).box(DK, 0.02, 0.02, 0.32, 0, 0.104, 0.09).barrel(0.066, 0.36, 0.52, 0.012, 0).mag(A, -0.2, -0.01, -0.13, 0.062, 0.012).sights(0.12, 0.156, 0.23, -0.06);
    g.fine(() => { g.box(HOLE, 0.003, 0.024, 0.066, 0.0276, 0.072, -0.19).screw(0.056, 0.03, -0.29).screw(0.056, 0.084, 0.06).both((k) => { for (let i = 0; i < 6; i++) g.box(HOLE, 0.002, 0.026, 0.004, k * 0.0278, 0.06, 0.1 + i * 0.012, 0.3); g.box(AD, 0.003, 0.012, 0.2, k * 0.0278, 0.086, -0.08).box(YEL, 0.0034, 0.004, 0.03, k * 0.0278, 0.086, 0.0); }); });
    return g.to('slide').box(L, 0.004, 0.019, 0.06, 0.0268, 0.072, -0.19).pin(DK, 0.0045, 0.03, -0.036, 0.086, 0.2).pin(AD, 0.0085, 0.018, -0.056, 0.086, 0.2).to('body'); },
  // Schwert: gerade einschneidige Klinge, Hohlkehle, umwickelter Griff
  (g) => { g.prof(A, 0.026, [[-0.13, 0.046], [0.08, 0.048], [0.08, 0.016], [-0.13, 0.014]], 0.008, 0, [], 0.01).prof(BR, 0.032, [[-0.128, 0.05], [-0.152, 0.046], [-0.156, 0.016], [-0.128, 0.01]], 0.008, 0, [], 0.008).prof(BR, 0.036, [[0.08, 0.078], [0.094, 0.084], [0.1, 0.03], [0.108, -0.026], [0.094, -0.03], [0.082, -0.006]], 0.006, 0, [], 0.006);
    g.prof(BLADE, 0.0085, [[0.094, 0.052], [0.86, 0.056], [0.98, 0.03], [0.9, 0.014], [0.7, 0.01], [0.094, 0.012]], 0.004, 0, [], 0.0039).prof(S, 0.0095, [[0.12, 0.044], [0.72, 0.047], [0.74, 0.043], [0.72, 0.039], [0.12, 0.036]], 0.003, 0, [], 0.001);
    return g.fine(() => { for (let i = 0; i < 9; i++) g.box(RED, 0.0275, 0.036, 0.005, 0, 0.031, -0.115 + i * 0.022, 0.42).box(RUB, 0.0272, 0.034, 0.003, 0, 0.031, -0.104 + i * 0.022, -0.42); g.box(BR, 0.012, 0.044, 0.018, 0, 0.032, 0.106).pin(RED, 0.006, 0.034, 0, 0.03, -0.14, 16).torus(BR, 0.009, 0.0024, 0, 0.03, -0.164, 0, X); }); },
  // Axt: Holzstiel, breite Schneide nach vorn, Dorn hinten
  (g) => { g.prof(WD, 0.026, [[-0.2, 0.052], [-0.16, 0.046], [0.3, 0.044], [0.7, 0.046], [0.7, 0.018], [0.3, 0.016], [-0.12, 0.014], [-0.17, 0.006], [-0.21, 0.008]], 0.01, 0, [], 0.01).prof(RUB, 0.029, [[-0.14, 0.048], [0.06, 0.046], [0.06, 0.013], [-0.14, 0.012]], 0.008, 0, [], 0.009);
    g.prof(STEEL, 0.04, [[0.56, 0.058], [0.68, 0.058], [0.69, 0.05], [0.69, 0.0], [0.56, 0.0], [0.55, 0.05]], 0.006, 0, [], 0.007).prof(STEEL, 0.022, [[0.57, 0.01], [0.68, 0.01], [0.7, -0.05], [0.72, -0.1], [0.5, -0.1], [0.55, -0.05]], 0.012, 0, [], 0.007).prof(BLADE, 0.011, [[0.505, -0.09], [0.718, -0.09], [0.75, -0.142], [0.69, -0.156], [0.62, -0.16], [0.54, -0.154], [0.47, -0.138]], 0.01, 0, [], 0.0052).prof(STEEL, 0.024, [[0.585, 0.05], [0.66, 0.05], [0.628, 0.135], [0.62, 0.135]], 0.004, 0, [], 0.01);
    return g.fine(() => { g.screw(0.04, 0.03, 0.625, 0.007).both((k) => g.box(RED, 0.0018, 0.012, 0.11, k * 0.0112, -0.07, 0.61)).turn(BR, 0.031, [[0.49, 0.0165], [0.49, 0.0185], [0.505, 0.0185], [0.505, 0.0165]], 18); for (let i = 0; i < 8; i++) g.box(HOLE, 0.0296, 0.03, 0.002, 0, 0.03, -0.12 + i * 0.022, 0.3); g.torus(S, 0.009, 0.002, 0, 0.026, -0.212, 0, X); }); },
  // Sägeblattwerfer: offene Gabel, in der das Blatt liegt, Scheibenmagazin unten
  (g) => { const y = 0.072, f = 0.4; g.prof(GUN, 0.062, [[-0.09, 0.1], [0.2, 0.108], [0.25, 0.098], [0.26, 0.03], [0.2, 0.004], [-0.07, 0.0], [-0.1, 0.03]], 0.014, 0, [], 0.011).grip().stock(GUN, 0.048, 0.2).fore(A, 0.27, 0.026, 0.09).rail(0.134, -0.07, 0.1).box(DK, 0.018, 0.02, 0.17, 0, 0.114, 0.015).sights(0.134, 0.166, 0.08, -0.045);
    // Gabel über und unter dem Blatt, seitliche Schienen
    for (const k of [1, -1]) g.prof(YELLOW, 0.044, [[0.2, y + k * 0.03], [0.44, y + k * 0.022], [0.44, y + k * 0.012], [0.2, y + k * 0.012]], 0.004, 0, [], 0.006); g.both((k) => g.box(A, 0.014, 0.034, 0.3, k * 0.082, y, 0.37).box(DK, 0.06, 0.03, 0.03, k * 0.055, y, 0.235).box(YELLOW, 0.016, 0.014, 0.05, k * 0.082, y, 0.5)); g.add(S, new THREE.CylinderGeometry(0.013, 0.013, 0.07, g.hi ? 22 : 10), 0, y, f);
    g.fine(() => { g.screw(0.062, 0.03, -0.05).screw(0.062, 0.084, 0.2).turn(CU, 0.022, [[0.0, 0.005], [0.26, 0.005]], 10, 0.035).both((k) => { for (let i = 0; i < 4; i++) g.prof(i % 2 ? HOLE : YEL, 0.0014, [[0.05 + i * 0.024, 0.03], [0.074 + i * 0.024, 0.03], [0.086 + i * 0.024, 0.05], [0.062 + i * 0.024, 0.05]], 0, k * 0.0312); }); });
    saw(g.to('aux'), y, f); saw(g.to('round'), 0, 0);
    g.to('mag').add(A, new THREE.CylinderGeometry(0.076, 0.076, 0.05, g.hi ? 40 : 14), 0, -0.03, 0.16).add(DK, new THREE.CylinderGeometry(0.07, 0.07, 0.056, g.hi ? 36 : 12), 0, -0.03, 0.16).box(A, 0.04, 0.02, 0.05, 0, 0.0, 0.16); for (let i = 0; i < 3; i++) g.add(L, new THREE.CylinderGeometry(0.0775, 0.0775, 0.004, g.hi ? 40 : 14), 0, -0.046 + i * 0.015, 0.16); return g.to('body'); },
  // Haftbombenwerfer: dickes Rohr, Röhrenmagazin, breiter Pumpgriff
  (g) => { g.prof(BLK, 0.064, [[-0.09, 0.098], [-0.05, 0.116], [0.18, 0.12], [0.2, 0.11], [0.2, 0.01], [0.16, 0.0], [-0.07, 0.0], [-0.1, 0.03]], 0.012, 0, [], 0.011).grip().stock(BLK, 0.052, 0.2).turn(OLIVE, 0.082, [[0.19, 0.034], [0.19, 0.041], [0.45, 0.041], [0.452, 0.047], [0.49, 0.049], [0.5, 0.046], [0.5, 0.036], [0.42, 0.034]], 36).turn(HOLE, 0.082, [[0.43, 0.035], [0.43, 0]], 22).turn(S, 0.022, [[0.18, 0.022], [0.44, 0.022], [0.46, 0.018], [0.462, 0]], 26).rail(0.13, -0.06, 0.17).box(DK, 0.018, 0.012, 0.2, 0, 0.118, 0.06).sights(0.13, 0.158, 0.15, -0.035).box(DK, 0.05, 0.05, 0.016, 0, 0.046, 0.43);
    g.box(HOLE, 0.002, 0.044, 0.08, 0.0318, 0.06, 0.09); g.fine(() => { g.rings(YEL, 0.082, 0.0408, 0.0012, 0.01, [0.22, 0.24]).screw(0.064, 0.02, -0.05).screw(0.064, 0.1, -0.03).screw(0.064, 0.02, 0.17).ball(glow(0xff4a2a), 0.005, -0.033, 0.09, 0.02).both((k) => { for (let i = 0; i < 4; i++) g.box(HOLE, 0.002, 0.004, 0.05, k * 0.0322, 0.03 + i * 0.009, -0.02); }); });
    g.to('slide').turn(A, 0.022, [[0.25, 0.022], [0.25, 0.034], [0.26, 0.037], [0.39, 0.037], [0.4, 0.034], [0.4, 0.022]], 28).fine(() => { for (let i = 0; i < 7; i++) g.turn(RUB, 0.022, [[0.27 + i * 0.017, 0.0368], [0.274 + i * 0.017, 0.0395], [0.28 + i * 0.017, 0.0395], [0.284 + i * 0.017, 0.0368]], 26); });
    return bomb(g.to('round')).to('body'); },
  // Pulsgewehr: fünf Leuchtkammern hintereinander, geteilter Lauf
  (g) => { const c = 0xff5ad0; g.receiver(WHITE, -0.08, 0.25, { top: 0.102, w: 0.054, port: 9 }).grip().stock(WHITE, 0.048, 0.22).rail(0.12, -0.06, 0.44).box(DK, 0.018, 0.014, 0.5, 0, 0.107, 0.19).sights(0.12, 0.152, 0.4, -0.035).strip(c, 0.054, 0.072, -0.05, 0.15, 0.007);
    for (const k of [1, -1]) g.prof(k > 0 ? WHITE : A, 0.046, [[0.25, 0.066 + k * 0.034], [0.6, 0.066 + k * 0.028], [0.66, 0.066 + k * 0.014], [0.66, 0.066 + k * 0.01], [0.25, 0.066 + k * 0.016]], 0.006, 0, [], 0.008); g.turn(L, 0.066, [[0.25, 0.0085], [0.63, 0.0085], [0.63, 0]], 16);
    for (let i = 0; i < 5; i++) g.turn(glow(c), 0.066, [[0.29 + i * 0.062, 0.009], [0.292 + i * 0.062, 0.015], [0.322 + i * 0.062, 0.015], [0.324 + i * 0.062, 0.009]], 20).fine(() => g.rings(CU, 0.066, 0.009, 0.007, 0.004, [0.336 + i * 0.062]));
    g.fine(() => { g.turn(RUB, 0.018, [[0.12, 0.005], [0.34, 0.005]], 10, 0.02).screw(0.054, 0.03, -0.06).both((k) => { for (let i = 0; i < 4; i++) g.box(HOLE, 0.002, 0.016, 0.004, k * 0.0275, 0.032, 0.0 + i * 0.011); }); });
    g.to('slide').pin(DK, 0.0045, 0.03, -0.04, 0.084, 0.1).pin(AD, 0.0085, 0.018, -0.06, 0.084, 0.1).to('body'); return g.cell(c, 0.17, 0.012, -0.09, 0.056, 0.036); },
];
/** Schrotpatrone, liegt in der Hand */
function shell(g: Gun, c: Mat, r: number) { return g.turn(BR, 0, [[-0.032, 0], [-0.032, r * 1.1], [-0.029, r * 1.1], [-0.028, r], [-0.014, r]], 18).turn(c, 0, [[-0.014, r * 0.98], [0.028, r * 0.98], [0.032, r * 0.7], [0.032, 0]], 18); }
function rocket(g: Gun, y: number, tip: number) { g.turn(OLIVE, y, [[tip - 0.3, 0], [tip - 0.3, 0.034], [tip - 0.13, 0.045], [tip - 0.1, 0.047], [tip - 0.06, 0.04], [tip - 0.02, 0.018], [tip - 0.012, 0.012]], 26).turn(YEL, y, [[tip - 0.112, 0.0468], [tip - 0.112, 0.0478], [tip - 0.1, 0.0478], [tip - 0.1, 0.0468]], 26).turn(RED, y, [[tip - 0.012, 0.012], [tip, 0.007], [tip, 0]], 14); for (let i = 0; i < 4; i++) { const w = i / 4 * Math.PI * 2 + 0.78; g.box(S, 0.003, 0.02, 0.06, Math.sin(w) * 0.04, y + Math.cos(w) * 0.04, tip - 0.27, 0, 0, -w); } return g; }
/** Armbrustbolzen von f0 bis zur Spitze f1 */
function bolt(g: Gun, y: number, f0: number, f1: number) { g.turn(S, y, [[f0, 0], [f0, 0.0036], [f1 - 0.045, 0.0036]], 12).turn(L, y, [[f1 - 0.045, 0.0036], [f1 - 0.04, 0.0065], [f1, 0]], 4); for (let i = 0; i < 3; i++) { const w = i / 3 * Math.PI * 2; g.box(YEL, 0.0014, 0.013, 0.045, Math.sin(w) * 0.009, y + Math.cos(w) * 0.009, f0 + 0.034, 0, 0, -w); } return g; }
/** Sägeblatt mit Zähnen, flach liegend um (y, f) */
function saw(g: Gun, y: number, f: number) {
  const s = new THREE.Shape(), n = 14, R = 0.073; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = (i + 0.72) / n * Math.PI * 2; if (i) s.lineTo(Math.cos(a) * R * 0.84, Math.sin(a) * R * 0.84); else s.moveTo(Math.cos(a) * R * 0.84, 0); s.lineTo(Math.cos(b) * R, Math.sin(b) * R); } s.closePath();
  const b = new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: false }); b.translate(0, 0, -0.002); b.rotateX(X); return g.add(L, b, 0, y, f).add(RED, new THREE.CylinderGeometry(0.036, 0.036, 0.0062, g.hi ? 26 : 10), 0, y, f).add(DK, new THREE.CylinderGeometry(0.012, 0.012, 0.009, 14), 0.02, y, f).add(DK, new THREE.CylinderGeometry(0.012, 0.012, 0.009, 14), -0.02, y, f);
}
/** Haftbombe: Kugel mit Noppen und Leuchtpunkt */
function bomb(g: Gun) { g.ball(OLIVE, 0.03, 0, 0, 0).turn(YEL, 0, [[-0.004, 0.0295], [-0.004, 0.0315], [0.004, 0.0315], [0.004, 0.0295]], 26).ball(glow(0xff4a2a), 0.0085, 0, 0, 0.027); for (let i = 0; i < 8; i++) { const w = i / 8 * Math.PI * 2, k = i % 2 ? 0.017 : -0.017; g.ball(RUB, 0.007, Math.sin(w) * 0.026, Math.cos(w) * 0.026, k); } return g; }
/** schräges Magazin im Pistolengriff */
function pistolMag(g: Gun, w: number) { g.to('mag').prof(AD, w * 0.86, [[-0.032, 0.0], [-0.06, 0.0], [-0.088, -0.122], [-0.056, -0.129]], 0.004).prof(A, w + 0.01, [[-0.046, -0.125], [-0.104, -0.115], [-0.108, -0.128], [-0.046, -0.139]], 0.005); return g.fine(() => g.turn(BR, 0.004, [[-0.062, 0], [-0.062, 0.0045], [-0.036, 0.0045]], 10).turn(CU, 0.004, [[-0.036, 0.004], [-0.026, 0]], 10)).to('body'); }

// ---- Fertige Netze ----
const models = new Map<string, GunModel>(), flat = new Map<string, THREE.BufferGeometry>();
const make = (id: number, hi: boolean, kit?: Kit) => { const g = new Gun(hi); g.irons = !kit?.optic; return makers[id](g).build(kit, SPECS[id]); };
/** Waffe in Einzelteilen für die eigene Hand */
export function gunModel(id: number, kit?: Kit): GunModel { const k = `${id}/${kit?.key ?? ''}`; let m = models.get(k); if (!m) models.set(k, (m = make(id, isFine(), kit))); return m; }
/** Waffe als ein Netz: für andere Spieler (einfach) oder als Ausstellungsstück (hi) */
export function gunGeometry(id: number, kit?: Kit, hi = false): THREE.BufferGeometry {
  const k = `${id}/${kit?.key ?? ''}/${hi}`; let g = flat.get(k); if (g) return g;
  // Gleiche Form, andere Farbe: die Ecken nur einmal bauen und gemeinsam benutzen
  if (kit?.paint) { const b = gunGeometry(id, kit.shape ? { ...kit, key: kit.shape, paint: undefined } : undefined, hi); g = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(b.attributes)) g.setAttribute(n, a); kit.paint(g); flat.set(k, g); return g; }
  const m = make(id, hi, kit), shown = ['rocket', 'bow'].includes(SPECS[id].reload), all = new Parts(); for (const n of PART_NAMES) { if (n === 'round' && !shown) continue; const q = m[n]; if (q) all.merge(q); } flat.set(k, (g = all.build())); return g;
}
/** Ein Stück zum Anprobieren im Menü: wird umgefärbt statt für jede Farbe neu angelegt */
export function tryOn(id: number, kit: Kit | undefined, hi: boolean) {
  const shape = kit?.shape || undefined, b = gunGeometry(id, shape ? { ...kit!, key: shape, paint: undefined } : undefined, hi), k = `${id}/${shape ?? ''}/${hi}/probe`; let g = flat.get(k);
  if (!g) { g = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(b.attributes)) g.setAttribute(n, a); flat.set(k, g); g.userData.key = ''; }
  const key = kit?.paint ? kit.key : ''; if (g.userData.key !== key) { if (kit?.paint) kit.paint(g); else (g.getAttribute('skin') as THREE.BufferAttribute | undefined)?.array.fill(0), g.getAttribute('skin') && (g.getAttribute('skin').needsUpdate = true); g.userData.key = key; }
  return g;
}
/** Nach einem Wechsel der Formqualität neu bauen lassen */
export function clearGuns() { models.clear(); flat.clear(); }
/** Ziellinie über dem Griff, mit Aufsatz dessen eigene */
export const sightOf = (id: number, kit?: Kit) => (kit?.optic && SPECS[id].rail ? SPECS[id].rail![0] + (kit.optic.eye ?? 0.03) : SPECS[id].sight);
