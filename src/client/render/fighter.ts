import * as THREE from 'three';
import { propGeometry } from './props';
import { propOf, backOf, Form, formOf, headOf, outfitOf, skullOf } from '../../shared/looks';
import { BLINKER, BOMBER, BOSS, FOREMAN, BROKEN, BRUTE, FROST, GUARD, HEALER, IMP, isMob, KINDS, LEAPER, QUEEN, SCREAMER, scaleOf, SPITTER, SPLITTER, SPRINTER } from '../../shared/zombies';
import type { RemoteState } from '../../shared/protocol';
import { WEAPONS } from '../../shared/weapons';
import { kitShapes } from './attachments';
import { gunGeometry, MUZZLE } from './guns';
import { isFine, Parts, setFine, tight } from './geo';
import { MOVING } from './temporal';

/**
 * Spielfiguren: ein Kämpfer aus Kopf, Outfit und Rücken. Körper, Kleidung und Zubehör sind ein einziges Netz mit Gelenken,
 * eine Figur kostet also zwei Zeichenaufrufe (Körper und Waffe). Die Arme greifen die Waffe wirklich, die Beine laufen in Laufrichtung.
 * Maße passen zu den Trefferflächen: 1,8 m hoch, Kopf ab etwa 1,4 m.
 */

/** Stoffe: Metall und Rauheit. Rauheit 0,84 bis 0,9 zeichnet der Shader als Gewebe, Metall -1 leuchtet. */
type Stuff = [number, number];
const CLOTH: Stuff = [0, 0.86], KNIT: Stuff = [0, 0.89], LEATHER: Stuff = [0, 0.48], RUBBER: Stuff = [0, 0.8], PAINT: Stuff = [0, 0.3], STEEL: Stuff = [1, 0.34], VISOR: Stuff = [0.55, 0.07], GLOW: Stuff = [-1, 0.5], SKIN: Stuff = [0, 0.56];
const BLACK = 0x171a1f, DARK = 0x2a2f36, GREY = 0x565e68, LIGHT = 0xd7dce0, METAL = 0x8b949c, GOLD = 0xd6a53a;
const SKINS = [0xe2b08c, 0xc68a62, 0x8f5b3c, 0xf0c7a6, 0x6d4530];

/** Gelenke. Alle hängen direkt an der Figur, ihre Lage wird jedes Bild ausgerechnet. */
export const B = { HIP: 0, CHEST: 1, HEAD: 2, ARM_R: 3, ARM_L: 4, FORE_R: 5, FORE_L: 6, LEG_R: 7, LEG_L: 8, SHIN_R: 9, SHIN_L: 10, FOOT_R: 11, FOOT_L: 12, FLAP_R: 13, FLAP_L: 14 } as const;
export const FORE = 0.255;
const ARM = 0.275, THIGH = 0.4, SHIN = 0.39, ANKLE = 0.09;
const SX = 0.212, SY = 1.345, LX = 0.1, LY = 0.88, NECK = 1.41;
const REST: [number, number, number][] = [
  [0, 0.9, 0], [0, 1, 0], [0, NECK, 0], [SX, SY, 0], [-SX, SY, 0], [SX, SY - ARM, 0], [-SX, SY - ARM, 0],
  [LX, LY, 0], [-LX, LY, 0], [LX, LY - THIGH, 0], [-LX, LY - THIGH, 0], [LX, ANKLE, 0], [-LX, ANKLE, 0], [0.09, 1.28, 0.17], [-0.09, 1.28, 0.17],
];
const INVERSES = REST.map(([x, y, z]) => new THREE.Matrix4().makeTranslation(-x, -y, -z));

/** Ein Querschnitt: Höhe, halbe Breite, halbe Tiefe, Versatz in x und z, Eckigkeit (2 = rund) */
type Ring = [y: number, rx: number, rz: number, cx?: number, cz?: number, pow?: number];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Sammelt Formen und merkt sich zu jeder Ecke, welches Gelenk sie bewegt. */
class Skin {
  private p = new Parts(); private idx: number[] = []; private wgt: number[] = []; private a = 0; private b = 0; private y0 = 0; private y1 = 1;
  /** Alles Folgende hängt fest an einem Gelenk */
  on(bone: number) { this.a = this.b = bone; return this; }
  /** Weicher Übergang: über y1 gilt a, unter y0 gilt b */
  bend(a: number, b: number, y0: number, y1: number) { this.a = a; this.b = b; this.y0 = y0; this.y1 = y1; return this; }
  add(g: THREE.BufferGeometry, color: number, stuff: Stuff, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const n = this.p.count; this.p.stuff = stuff; this.p.add(g, color, x, y, z, rx, ry, rz, sx, sy, sz); return this.weigh(n);
  }
  box(color: number, stuff: Stuff, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) { const n = this.p.count; this.p.stuff = stuff; this.p.box(color, w, h, d, x, y, z, rx, ry, rz); return this.weigh(n); }
  cyl(color: number, stuff: Stuff, r0: number, r1: number, h: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, seg = 12) { const n = this.p.count; this.p.stuff = stuff; this.p.cyl(color, r0, r1, h, x, y, z, rx, ry, rz, seg); return this.weigh(n); }
  ball(color: number, stuff: Stuff, r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0) { const f = isFine(); return this.add(new THREE.SphereGeometry(r, f ? 16 : 9, f ? 11 : 6), color, stuff, x, y, z, rx, 0, 0, sx, sy, sz); }
  /** Kugelausschnitt nach vorn: mid = Richtung (0 = vorn), wide = Breite, t0..t1 = von oben nach unten, alles in Radiant */
  cap(color: number, stuff: Stuff, r: number, mid: number, wide: number, t0: number, t1: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0) {
    const f = isFine(), w = Math.max(3, Math.ceil(wide * (f ? 3.4 : 1.8))), h = Math.max(2, Math.ceil((t1 - t0) * (f ? 4.5 : 2.5)));
    return this.add(new THREE.SphereGeometry(r, w, h, Math.PI * 1.5 - mid - wide / 2, wide, t0, t1 - t0), color, stuff, x, y, z, rx, 0, 0, sx, sy, sz);
  }
  /** Schlauch durch mehrere Querschnitte; mit from/to nur ein Teil des Umfangs (0 = vorn, positiv = rechts), dann mit eingezogenem Rand als Platte */
  tube(color: number, stuff: Stuff, rings: Ring[], from = -Math.PI, to = Math.PI, seg = 12) {
    const f = isFine(), whole = to - from > 6.28, cols = Math.max(3, Math.round(seg * (f ? 1.7 : 0.85) * (whole ? 1 : (to - from) / 4))), rows: Ring[] = [];
    // Zwischenringe machen aus wenigen Angaben weiche Formen
    const steps = f ? 2 : 1, closed = (i: number) => at(i, 1) < 0.004, at = (i: number, k: number) => rings[Math.max(0, Math.min(rings.length - 1, i))][k] ?? (k === 5 ? 2 : 0);
    for (let i = 0; i < rings.length - 1; i++) for (let s = 0; s < steps; s++) {
      const t = s / steps;
      // Enden, die sich schließen, werden rund statt spitz
      if (s && (closed(i) || closed(i + 1))) { const o = closed(i), k = o ? 1 - (1 - t) ** 1.45 : 1 - t ** 1.45, u = o ? 0.25 : 0.75; rows.push([0, 1, 2, 3, 4, 5].map((c) => (c === 0 ? lerp(at(i, 0), at(i + 1, 0), u) : c === 1 || c === 2 ? (o ? at(i + 1, c) : at(i, c)) * k : lerp(at(i, c), at(i + 1, c), t))) as unknown as Ring); continue; }
      rows.push([0, 1, 2, 3, 4, 5].map((k) => { const a = at(i - 1, k), b = at(i, k), c = at(i + 1, k), d = at(i + 2, k), v = 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); return k === 1 || k === 2 ? Math.max(Math.min(b, c) * 0.9, v) : k === 0 ? lerp(b, c, t) : v; }) as unknown as Ring);
    }
    rows.push([0, 1, 2, 3, 4, 5].map((k) => at(rings.length - 1, k)) as unknown as Ring);
    const pos: number[] = [], ix: number[] = [], rim = whole ? 0 : 1, n = cols + 1 + rim * 2, m = rows.length + rim * 2;
    for (let j = 0; j < m; j++) {
      const r = rows[Math.max(0, Math.min(rows.length - 1, j - rim))], edge = rim && (j === 0 || j === m - 1);
      for (let i = 0; i < n; i++) {
        const side = rim && (i === 0 || i === n - 1), a = lerp(from, to, Math.max(0, Math.min(cols, i - rim)) / cols), k = 2 / (r[5] ?? 2), s = Math.sin(a), c = Math.cos(a), g = edge || side ? 0.82 : 1;
        pos.push((r[3] ?? 0) + Math.sign(s) * Math.abs(s) ** k * r[1] * g, r[0], (r[4] ?? 0) - Math.sign(c) * Math.abs(c) ** k * r[2] * g);
        if (i && j) { const q = j * n + i, up = rings[0][0] < rings[rings.length - 1][0]; const [A, C, D, E] = [q - n - 1, q - n, q - 1, q]; if (up) ix.push(A, D, C, C, D, E); else ix.push(A, C, D, C, E, D); }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals();
    if (whole) { const N = g.getAttribute('normal'); for (let j = 0; j < m; j++) { const a = j * n, b = a + n - 1, v = new THREE.Vector3(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); } }
    return this.add(g, color, stuff);
  }
  private weigh(from: number) {
    for (let i = from; i < this.p.count; i++) {
      if (this.a === this.b) { this.idx.push(this.a, 0, 0, 0); this.wgt.push(1, 0, 0, 0); continue; }
      let t = Math.max(0, Math.min(1, (this.y1 - this.p.y(i)) / (this.y1 - this.y0))); t = t * t * (3 - 2 * t); this.idx.push(this.a, this.b, 0, 0); this.wgt.push(1 - t, t, 0, 0);
    }
    return this;
  }
  build() {
    const g = this.p.build(); g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(this.idx, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.wgt, 4)); return g;
  }
}

/** Farben einer Figur, aus der Spielerfarbe abgeleitet */
interface Tint { main: number; deep: number; pale: number; glow: number; skin: number }
function tint(color: number): Tint {
  const c = new THREE.Color(color), h = { h: 0, s: 0, l: 0 }; c.getHSL(h);
  return { main: color, deep: c.clone().multiplyScalar(0.42).getHex(), pale: c.clone().lerp(new THREE.Color(0xffffff), 0.45).getHex(), glow: new THREE.Color().setHSL(h.h, Math.min(1, h.s + 0.35), Math.max(0.6, h.l)).getHex(), skin: SKINS[(color >> 3) % SKINS.length] };
}

// ---- Köpfe ----
/** Hals und Gesicht für alle offenen Köpfe */
function face(s: Skin, t: Tint) {
  s.tube(t.skin, SKIN, [[1.42, 0.075, 0.08, 0, -0.01], [1.47, 0.115, 0.125, 0, -0.03], [1.53, 0.138, 0.152, 0, -0.018], [1.6, 0.146, 0.16], [1.68, 0.142, 0.158, 0, 0.004], [1.75, 0.1, 0.115, 0, 0.01], [1.78, 0.002, 0.002, 0, 0.01]])
    .box(t.skin, SKIN, 0.03, 0.05, 0.04, 0, 1.56, -0.172, -0.25).ball(t.skin, SKIN, 0.034, 0.146, 1.58, 0.01, 0.5, 1, 0.8).ball(t.skin, SKIN, 0.034, -0.146, 1.58, 0.01, 0.5, 1, 0.8);
}
function eyes(s: Skin, color: number, y: number, z: number, w = 0.052, h = 0.018, gap = 0.052) { for (const k of [-1, 1]) s.box(color, GLOW, w, h, 0.012, k * gap, y, z, 0, -k * 0.3, k * 0.2); }

const HEADS: ((s: Skin, t: Tint) => void)[] = [
  // Helm: geschlossen, breites dunkles Visier, Leuchtstreifen
  (s, t) => {
    s.tube(t.main, PAINT, [[1.4, 0.11, 0.125], [1.43, 0.15, 0.17, 0, -0.004], [1.5, 0.178, 0.2, 0, -0.006], [1.6, 0.187, 0.206], [1.7, 0.168, 0.19, 0, 0.006], [1.775, 0.108, 0.13, 0, 0.012], [1.81, 0.002, 0.002, 0, 0.012]], undefined, undefined, 16)
      .tube(BLACK, VISOR, [[1.515, 0.183, 0.214, 0, -0.008], [1.56, 0.194, 0.222, 0, -0.008], [1.62, 0.194, 0.221, 0, -0.006], [1.675, 0.18, 0.207, 0, -0.002]], -1.45, 1.45, 18)
      .tube(DARK, LEATHER, [[1.425, 0.12, 0.17, 0, -0.03], [1.46, 0.135, 0.196, 0, -0.03], [1.495, 0.14, 0.2, 0, -0.024]], -0.95, 0.95, 14)
      .box(t.glow, GLOW, 0.075, 0.012, 0.012, 0.05, 1.462, -0.222, 0, -0.28).box(t.glow, GLOW, 0.075, 0.012, 0.012, -0.05, 1.462, -0.222, 0, 0.28)
      .tube(LIGHT, PAINT, [[1.69, 0.172, 0.196, 0, 0.006], [1.76, 0.128, 0.152, 0, 0.012], [1.812, 0.02, 0.05, 0, 0.012]], -0.2, 0.2, 14).tube(LIGHT, PAINT, [[1.52, 0.19, 0.208], [1.62, 0.19, 0.209], [1.72, 0.162, 0.187, 0, 0.006], [1.812, 0.02, 0.03, 0, 0.012]], Math.PI - 0.2, Math.PI + 0.2, 14);
    for (const k of [-1, 1]) s.cyl(DARK, LEATHER, 0.045, 0.045, 0.03, k * 0.186, 1.57, 0.045, 0, 0, Math.PI / 2, 14).cyl(t.glow, GLOW, 0.016, 0.016, 0.034, k * 0.187, 1.57, 0.045, 0, 0, Math.PI / 2);
  },
  // Kapuze: tief im Schatten, nur zwei Augen
  (s, t) => {
    s.tube(t.main, CLOTH, [[1.36, 0.17, 0.15, 0, 0.03], [1.43, 0.165, 0.165, 0, 0.015], [1.52, 0.185, 0.19, 0, 0.005], [1.62, 0.19, 0.2, 0, 0.004], [1.72, 0.165, 0.185, 0, 0.02], [1.74, 0.155, 0.176, 0, 0.026]], 0.62, 5.66, 18).tube(t.main, CLOTH, [[1.69, 0.168, 0.186, 0, 0.014], [1.74, 0.153, 0.174, 0, 0.022], [1.79, 0.1, 0.125, 0, 0.042], [1.82, 0.002, 0.002, 0, 0.06]], undefined, undefined, 18)
      .tube(BLACK, CLOTH, [[1.4, 0.13, 0.13, 0, 0.0], [1.5, 0.16, 0.17, 0, 0.0], [1.62, 0.168, 0.18], [1.72, 0.14, 0.16, 0, 0.012], [1.785, 0.002, 0.002, 0, 0.03]])
      .tube(BLACK, KNIT, [[1.4, 0.12, 0.12, 0, -0.02], [1.47, 0.135, 0.158, 0, -0.026], [1.54, 0.145, 0.176, 0, -0.018], [1.575, 0.142, 0.172, 0, -0.014]], -1.5, 1.5, 14);
    // Saum rund ums Gesicht
    s.add(new THREE.TorusGeometry(0.128, 0.022, 7, isFine() ? 30 : 14), t.main, CLOTH, 0, 1.6, -0.155, 0.1, 0, 0, 1, 1.32, 1.2); eyes(s, t.glow, 1.62, -0.186);
    for (const k of [-1, 1]) s.cyl(LIGHT, CLOTH, 0.008, 0.008, 0.16, k * 0.05, 1.36, -0.17, -0.12).cyl(METAL, STEEL, 0.011, 0.011, 0.025, k * 0.05, 1.275, -0.162, -0.12);
  },
  // Cap: verkehrt herum, Sonnenbrille, Kopfhörer
  (s, t) => {
    face(s, t);
    s.tube(t.main, CLOTH, [[1.645, 0.155, 0.17, 0, 0.004], [1.69, 0.158, 0.174, 0, 0.006], [1.745, 0.135, 0.152, 0, 0.01], [1.79, 0.08, 0.095, 0, 0.014], [1.808, 0.002, 0.002, 0, 0.014]], undefined, undefined, 16)
      .tube(t.deep, CLOTH, [[1.632, 0.158, 0.173, 0, 0.004], [1.662, 0.16, 0.175, 0, 0.004]], -1.2, 1.2).cap(t.main, CLOTH, 0.17, Math.PI, 1.5, 1.35, 1.6, 0, 1.63, 0.075, 0.95, 0.5, 1.15, 0.18).ball(t.deep, CLOTH, 0.014, 0, 1.81, 0.014)
      .tube(BLACK, VISOR, [[1.565, 0.148, 0.18, 0, -0.004], [1.6, 0.153, 0.186, 0, -0.004], [1.63, 0.152, 0.184, 0, -0.002]], -0.98, 0.98, 18).box(BLACK, LEATHER, 0.008, 0.014, 0.12, 0.15, 1.615, -0.055).box(BLACK, LEATHER, 0.008, 0.014, 0.12, -0.15, 1.615, -0.055)
      .box(t.skin === SKINS[4] ? 0x4a2b1e : 0x9b5a48, SKIN, 0.056, 0.01, 0.014, 0.006, 1.498, -0.158, 0, 0, 0.08)
      .add(new THREE.TorusGeometry(0.178, 0.014, 6, 20, Math.PI), DARK, LEATHER, 0, 1.6, 0.02, 0, 0, 0, 0.98, 1.2, 1.6);
    for (const k of [-1, 1]) s.cyl(DARK, LEATHER, 0.058, 0.058, 0.045, k * 0.168, 1.585, 0.018, 0, 0, Math.PI / 2, 16).cyl(t.glow, GLOW, 0.032, 0.032, 0.05, k * 0.17, 1.585, 0.018, 0, 0, Math.PI / 2, 14).cyl(LIGHT, PAINT, 0.022, 0.022, 0.054, k * 0.17, 1.585, 0.018, 0, 0, Math.PI / 2, 14);
  },
  // Crosshelm: Schirm, Kinnbügel, Brille
  (s, t) => {
    s.tube(t.main, PAINT, [[1.41, 0.12, 0.13, 0, 0.01], [1.47, 0.165, 0.18, 0, 0.004], [1.56, 0.186, 0.196, 0, 0.004], [1.66, 0.182, 0.194, 0, 0.004], [1.75, 0.135, 0.15, 0, 0.01], [1.805, 0.002, 0.002, 0, 0.012]], undefined, undefined, 16)
      .tube(LIGHT, PAINT, [[1.42, 0.115, 0.215, 0, -0.045], [1.455, 0.142, 0.238, 0, -0.04], [1.51, 0.165, 0.226, 0, -0.03], [1.53, 0.172, 0.2, 0, -0.02]], -1.25, 1.25, 16)
      .tube(BLACK, LEATHER, [[1.545, 0.182, 0.2, 0, -0.006], [1.61, 0.19, 0.212, 0, -0.006], [1.675, 0.182, 0.2, 0, -0.002]], -1.1, 1.1, 16).tube(t.pale, [0.85, 0.1], [[1.567, 0.17, 0.212, 0, -0.012], [1.61, 0.176, 0.222, 0, -0.012], [1.653, 0.17, 0.212, 0, -0.008]], -0.82, 0.82, 16)
      .tube(DARK, CLOTH, [[1.592, 0.191, 0.202, 0, 0.004], [1.635, 0.19, 0.201, 0, 0.004]], 1.1, 5.18, 16);
    for (const k of [-1, 0, 1]) s.box(BLACK, LEATHER, 0.034, 0.012, 0.012, k * 0.045, 1.468, -0.276 + Math.abs(k) * 0.012, 0, -k * 0.3);
    s.cap(t.main, PAINT, 0.2, 0, 1.7, 1.0, 1.45, 0, 1.665, -0.03, 0.86, 0.42, 1.36, -0.16).cap(BLACK, LEATHER, 0.196, 0, 1.66, 1.02, 1.44, 0, 1.659, -0.03, 0.85, 0.42, 1.34, -0.16);
  },
  // Gasmaske: runde Gläser, Filter, Stahlhelm
  (s, t) => {
    face(s, t);
    s.tube(DARK, RUBBER, [[1.41, 0.09, 0.12, 0, -0.03], [1.47, 0.128, 0.165, 0, -0.024], [1.56, 0.15, 0.176, 0, -0.012], [1.66, 0.152, 0.172, 0, -0.006]], -1.7, 1.7, 16)
      .cyl(GREY, STEEL, 0.05, 0.056, 0.075, 0, 1.462, -0.21, 1.35, 0, 0, 16).cyl(BLACK, LEATHER, 0.04, 0.04, 0.08, 0, 1.462, -0.213, 1.35, 0, 0, 16).cyl(t.main, PAINT, 0.05, 0.05, 0.05, 0.115, 1.462, -0.15, 1.35, -0.75, 0, 14).cyl(t.main, PAINT, 0.05, 0.05, 0.05, -0.115, 1.462, -0.15, 1.35, 0.75, 0, 14)
      .tube(t.main, PAINT, [[1.625, 0.205, 0.225, 0, 0.0], [1.645, 0.19, 0.21, 0, 0.002], [1.7, 0.175, 0.195, 0, 0.006], [1.765, 0.115, 0.135, 0, 0.01], [1.808, 0.002, 0.002, 0, 0.012]], undefined, undefined, 18).tube(DARK, CLOTH, [[1.655, 0.193, 0.213, 0, 0.002], [1.69, 0.184, 0.204, 0, 0.004]], undefined, undefined, 18);
    for (const k of [-1, 1]) s.cyl(METAL, STEEL, 0.052, 0.052, 0.03, k * 0.066, 1.572, -0.168, 1.5, -k * 0.32, 0, 18).cyl(t.glow, [0.6, 0.08], 0.041, 0.041, 0.036, k * 0.067, 1.572, -0.17, 1.5, -k * 0.32, 0, 18);
  },
  // Ninja: Tuch, Stirnband mit wehenden Enden
  (s, t) => {
    face(s, t);
    s.tube(BLACK, KNIT, [[1.38, 0.1, 0.11, 0, 0.0], [1.44, 0.125, 0.14, 0, -0.016], [1.5, 0.148, 0.176, 0, -0.014], [1.555, 0.155, 0.186, 0, -0.012]], undefined, undefined, 16).tube(BLACK, KNIT, [[1.55, 0.155, 0.17, 0, 0.004], [1.64, 0.157, 0.17, 0, 0.004]], 1.1, 5.18, 16)
      .tube(BLACK, KNIT, [[1.628, 0.155, 0.174, 0, 0.002], [1.7, 0.15, 0.168, 0, 0.006], [1.76, 0.105, 0.122, 0, 0.01], [1.79, 0.002, 0.002, 0, 0.012]], undefined, undefined, 16)
      .tube(t.main, CLOTH, [[1.632, 0.164, 0.184, 0, 0.002], [1.658, 0.168, 0.188, 0, 0.003], [1.688, 0.162, 0.182, 0, 0.004]], undefined, undefined, 18).tube(METAL, STEEL, [[1.636, 0.17, 0.192, 0, 0.002], [1.684, 0.168, 0.19, 0, 0.003]], -0.45, 0.45, 16).box(DARK, LEATHER, 0.07, 0.007, 0.006, 0, 1.668, -0.192).box(DARK, LEATHER, 0.045, 0.007, 0.006, 0, 1.65, -0.193);
    for (const k of [-1, 1]) s.box(0xf4f4f0, SKIN, 0.042, 0.018, 0.008, k * 0.056, 1.598, -0.166, 0, -k * 0.32, k * 0.16).box(BLACK, VISOR, 0.017, 0.018, 0.01, k * 0.053, 1.598, -0.167, 0, -k * 0.32, k * 0.16).box(BLACK, KNIT, 0.056, 0.012, 0.012, k * 0.057, 1.616, -0.167, 0, -k * 0.32, k * 0.3);
    s.ball(t.main, CLOTH, 0.032, 0, 1.655, 0.195, 1.1, 1, 0.8); for (const k of [-1, 1]) s.on(B.HEAD).tube(t.main, CLOTH, [[1.66, 0.022, 0.006, k * 0.02, 0.2, 3], [1.58, 0.028, 0.006, k * 0.05, 0.25, 3], [1.47, 0.03, 0.006, k * 0.06, 0.27, 3], [1.36 + k * 0.03, 0.032, 0.006, k * 0.085, 0.32, 3]]);
    s.on(B.HEAD);
  },
  // Roboter: Bildschirmgesicht, Antennen
  (s, t) => {
    s.tube(LIGHT, PAINT, [[1.425, 0.1, 0.1, 0, 0.01, 3], [1.45, 0.165, 0.155, 0, 0, 4], [1.5, 0.188, 0.172, 0, 0, 4.5], [1.66, 0.188, 0.172, 0, 0, 4.5], [1.735, 0.17, 0.155, 0, 0, 4], [1.76, 0.1, 0.09, 0, 0, 3], [1.762, 0.002, 0.002]], undefined, undefined, 26)
      .tube(t.main, PAINT, [[1.7, 0.186, 0.17, 0, 0, 4.4], [1.745, 0.17, 0.155, 0, 0, 4], [1.776, 0.09, 0.08, 0, 0, 3], [1.778, 0.002, 0.002]], undefined, undefined, 26)
      .box(BLACK, VISOR, 0.29, 0.17, 0.03, 0, 1.59, -0.168).box(t.glow, GLOW, 0.1, 0.011, 0.008, 0, 1.535, -0.185).box(GREY, STEEL, 0.13, 0.03, 0.03, 0, 1.462, -0.15);
    for (const k of [-1, 1]) s.box(t.glow, GLOW, 0.05, 0.062, 0.008, k * 0.066, 1.608, -0.185).box(t.glow, GLOW, 0.026, 0.011, 0.008, k * 0.06, 1.542, -0.185, 0, 0, k * 0.6).cyl(t.main, PAINT, 0.052, 0.058, 0.04, k * 0.198, 1.59, 0, 0, 0, Math.PI / 2 * k, 16).cyl(DARK, LEATHER, 0.026, 0.026, 0.045, k * 0.2, 1.59, 0, 0, 0, Math.PI / 2, 14);
    s.cyl(METAL, STEEL, 0.007, 0.007, 0.12, 0.2, 1.7, 0.02, 0.15).ball(t.glow, GLOW, 0.017, 0.2, 1.765, 0.03);
  },
  // Astronaut: runde Glocke, goldenes Visier
  (s, t) => {
    s.ball(LIGHT, PAINT, 0.212, 0, 1.6, 0.0, 0.97, 0.98, 1).cap(BLACK, LEATHER, 0.217, 0, 2.3, 0.86, 2.12, 0, 1.6, -0.002, 0.97, 0.98, 1).cap(GOLD, [0.95, 0.09], 0.222, 0, 2.06, 0.97, 2.0, 0, 1.6, -0.003, 0.97, 0.98, 1)
      .cyl(METAL, STEEL, 0.16, 0.17, 0.035, 0, 1.412, 0.005, 0, 0, 0, 22).tube(t.main, PAINT, [[1.67, 0.198, 0.206], [1.75, 0.146, 0.152], [1.813, 0.012, 0.02]], -0.16, 0.16, 14).tube(t.main, PAINT, [[1.5, 0.186, 0.192], [1.6, 0.212, 0.218], [1.7, 0.186, 0.192], [1.813, 0.012, 0.02]], Math.PI - 0.16, Math.PI + 0.16, 14);
    for (const k of [-1, 1]) s.cyl(t.main, PAINT, 0.058, 0.066, 0.04, k * 0.208, 1.6, 0.02, 0, 0, -k * Math.PI / 2, 16).box(DARK, LEATHER, 0.03, 0.05, 0.075, k * 0.218, 1.69, -0.03, 0.2).box(0xfff2cf, GLOW, 0.022, 0.034, 0.008, k * 0.218, 1.698, -0.07, 0.2);
  },
  // Katzenhelm: Helm mit Ohren
  (s, t) => {
    HEADS[0](s, t);
    for (const k of [-1, 1]) s.add(new THREE.ConeGeometry(0.066, 0.135, isFine() ? 18 : 8), t.main, PAINT, k * 0.108, 1.795, 0.0, -0.08, 0, -k * 0.36, 1, 1, 0.55).add(new THREE.ConeGeometry(0.042, 0.092, isFine() ? 18 : 8), t.glow, GLOW, k * 0.106, 1.788, -0.018, -0.08, 0, -k * 0.36, 1, 1, 0.55);
  },
  // Samurai: Hörner, Maske, Nackenschutz
  (s, t) => {
    s.tube(BLACK, LEATHER, [[1.4, 0.1, 0.11], [1.48, 0.142, 0.158, 0, -0.01], [1.6, 0.155, 0.17], [1.66, 0.155, 0.17]])
      .tube(t.main, PAINT, [[1.635, 0.182, 0.2, 0, 0.002], [1.68, 0.18, 0.198, 0, 0.004], [1.745, 0.14, 0.158, 0, 0.008], [1.79, 0.07, 0.08, 0, 0.01], [1.805, 0.002, 0.002, 0, 0.01]], undefined, undefined, 18)
      .tube(GOLD, STEEL, [[1.628, 0.19, 0.212, 0, -0.004], [1.655, 0.186, 0.206, 0, -0.002]], undefined, undefined, 18).cyl(GOLD, STEEL, 0.022, 0.03, 0.025, 0, 1.812, 0.01)
      .tube(t.deep, PAINT, [[1.415, 0.085, 0.165, 0, -0.03], [1.47, 0.12, 0.188, 0, -0.024], [1.53, 0.145, 0.186, 0, -0.014], [1.555, 0.15, 0.18, 0, -0.01]], -1.35, 1.35, 16).box(BLACK, LEATHER, 0.1, 0.014, 0.012, 0, 1.468, -0.21).box(t.deep, PAINT, 0.034, 0.05, 0.045, 0, 1.55, -0.19, -0.3);
    for (let i = -2; i <= 2; i++) s.box(LIGHT, PAINT, 0.012, 0.014, 0.01, i * 0.02, 1.468, -0.213);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.52; s.tube(GOLD, STEEL, [[1.66, 0.185, 0.204, 0, 0.003], [1.745, 0.144, 0.163, 0, 0.008], [1.8, 0.03, 0.03, 0, 0.01]], a - 0.035, a + 0.035); }
    for (let i = 0; i < 3; i++) s.tube(i % 2 ? t.deep : t.main, PAINT, [[1.62 - i * 0.055, 0.19 + i * 0.012, 0.2 + i * 0.012, 0, 0.006], [1.56 - i * 0.055, 0.21 + i * 0.012, 0.222 + i * 0.012, 0, 0.01]], 1.25, 5.03, 18);
    for (const k of [-1, 1]) { let px = k * 0.03, py = 1.69, a = 1.25; for (let i = 0; i < 6; i++) { const l = 0.042, nx = px + k * Math.cos(a) * l, ny = py + Math.sin(a) * l; s.box(GOLD, STEEL, 0.03 - i * 0.004, l * 1.35, 0.012, (px + nx) / 2, (py + ny) / 2, -0.21 - i * 0.002, 0, 0, k * (a - Math.PI / 2)); px = nx; py = ny; a += i < 2 ? -0.42 : 0.3; } }
    s.cyl(GOLD, STEEL, 0.03, 0.03, 0.016, 0, 1.69, -0.212, Math.PI / 2, 0, 0, 16); eyes(s, t.glow, 1.598, -0.176, 0.05, 0.016, 0.054);
  },
];

// ---- Kleidung ----
const both = (f: (k: number, i: number) => void) => { f(1, 0); f(-1, 1); };
interface Legs { pants: number; stripe?: number; shoe: number; sole: number; wide?: number; stuff?: Stuff }
function legs(s: Skin, o: Legs) {
  const w = o.wide ?? 1, c = o.pants, m = o.stuff ?? CLOTH;
  s.bend(B.CHEST, B.HIP, 0.96, 1.06).tube(c, m, [[1.05, 0.145, 0.106], [0.97, 0.158, 0.116], [0.9, 0.16, 0.116, 0, 0.004], [0.85, 0.12, 0.1, 0, 0.006], [0.81, 0.06, 0.075, 0, 0.004], [0.8, 0.002, 0.002]]).on(B.HIP);
  both((k, i) => {
    const x = k * LX, thigh = B.LEG_R + i, shin = B.SHIN_R + i, foot = B.FOOT_R + i;
    s.bend(thigh, shin, 0.42, 0.54).tube(c, m, [[0.95, 0.05, 0.07, x], [0.9, 0.08, 0.1, x], [0.8, 0.094 * w, 0.112 * w, x, 0.002], [0.68, 0.089 * w, 0.102 * w, x], [0.56, 0.077 * w, 0.084 * w, x, -0.004], [0.5, 0.079 * w, 0.09 * w, x, -0.008], [0.455, 0.072 * w, 0.08 * w, x, -0.002], [0.36, 0.076 * w, 0.09 * w, x, 0.014], [0.27, 0.066 * w, 0.077 * w, x, 0.012], [0.215, 0.073 * w, 0.081 * w, x, 0.006], [0.19, 0.063 * w, 0.071 * w, x, 0.004], [0.165, 0.07 * w, 0.079 * w, x, 0.002], [0.145, 0.054, 0.06, x]]);
    if (o.stripe !== undefined) s.tube(o.stripe, m, [[0.88, 0.088, 0.108, x], [0.8, 0.098 * w, 0.116 * w, x, 0.002], [0.68, 0.093 * w, 0.106 * w, x], [0.56, 0.081 * w, 0.088 * w, x, -0.004], [0.5, 0.083 * w, 0.094 * w, x, -0.008], [0.455, 0.076 * w, 0.084 * w, x, -0.002], [0.36, 0.08 * w, 0.094 * w, x, 0.014], [0.27, 0.07 * w, 0.081 * w, x, 0.012], [0.215, 0.077 * w, 0.085 * w, x, 0.006]], k * Math.PI / 2 - 0.2, k * Math.PI / 2 + 0.2, 14);
    // Schuh: hoher Schaft, dicke Sohle, Zehenkappe
    s.bend(shin, foot, 0.085, 0.15).tube(o.shoe, LEATHER, [[0.185, 0.057, 0.064, x, 0.004], [0.13, 0.06, 0.07, x, 0.004], [0.085, 0.063, 0.095, x, -0.018], [0.05, 0.066, 0.14, x, -0.05, 2.4], [0.03, 0.068, 0.148, x, -0.055, 2.6]]).on(foot)
      .tube(o.sole, RUBBER, [[0.045, 0.07, 0.15, x, -0.054, 2.6], [0.032, 0.077, 0.16, x, -0.056, 2.7], [0.008, 0.076, 0.158, x, -0.056, 2.7], [0.0, 0.066, 0.146, x, -0.056, 2.7], [0.0, 0.002, 0.002, x, -0.05]]).tube(o.sole, RUBBER, [[0.03, 0.074, 0.156, x, -0.055, 2.6], [0.058, 0.07, 0.148, x, -0.055, 2.5], [0.075, 0.05, 0.12, x, -0.055, 2.3]], -0.75, 0.75);
    for (let j = 0; j < 3; j++) s.box(o.sole, CLOTH, 0.06, 0.009, 0.014, x, 0.098 - j * 0.011, -0.088 - j * 0.03, -0.45);
  });
}
interface Arms { sleeve: number; cuff: number; glove: number; stripe?: number; stuff?: Stuff; wide?: number }
function arms(s: Skin, o: Arms) {
  const m = o.stuff ?? CLOTH, w = o.wide ?? 1, e = SY - ARM, h = e - FORE;
  both((k, i) => {
    const x = k * SX, up = B.ARM_R + i, lo = B.FORE_R + i;
    s.bend(up, lo, e - 0.045, e + 0.045).tube(o.sleeve, m, [[SY + 0.085, 0.002, 0.002, x - k * 0.02], [SY + 0.07, 0.05, 0.052, x - k * 0.012], [SY + 0.02, 0.082 * w, 0.086 * w, x], [SY - 0.06, 0.078 * w, 0.082 * w, x + k * 0.004], [SY - 0.16, 0.066 * w, 0.071 * w, x], [e, 0.06 * w, 0.064 * w, x, 0.006], [e - 0.08, 0.06 * w, 0.063 * w, x], [e - 0.17, 0.052 * w, 0.055 * w, x], [e - 0.2, 0.046, 0.049, x]]);
    if (o.stripe !== undefined) s.tube(o.stripe, m, [[SY + 0.05, 0.072 * w, 0.075 * w, x - k * 0.002], [SY + 0.02, 0.086 * w, 0.09 * w, x], [SY - 0.06, 0.082 * w, 0.086 * w, x + k * 0.004], [SY - 0.16, 0.07 * w, 0.075 * w, x], [e, 0.064 * w, 0.068 * w, x, 0.006], [e - 0.08, 0.064 * w, 0.067 * w, x], [e - 0.17, 0.056 * w, 0.059 * w, x]], k * Math.PI / 2 - 0.26, k * Math.PI / 2 + 0.26, 14);
    s.on(lo).tube(o.cuff, KNIT, [[e - 0.185, 0.05, 0.053, x], [e - 0.2, 0.052, 0.055, x], [e - 0.225, 0.046, 0.049, x]]); fist(s, o.glove, x, h, 0, k);
  });
}
/** Geschlossene Faust im Handschuh, Handgelenk oben, Daumen zur Körpermitte */
function fist(s: Skin, color: number, x: number, y: number, z: number, k: number) {
  s.tube(color, LEATHER, [[y + 0.035, 0.034, 0.038, x, z], [y + 0.0, 0.04, 0.045, x, z], [y - 0.04, 0.042, 0.05, x, z, 2.6], [y - 0.075, 0.038, 0.047, x, z, 2.8], [y - 0.09, 0.002, 0.002, x, z]]).tube(DARK, LEATHER, [[y + 0.012, 0.043, 0.048, x, z], [y - 0.012, 0.044, 0.049, x, z]]);
  if (!isFine()) { s.box(color, LEATHER, 0.04, 0.05, 0.1, x - k * 0.028, y - 0.072, z); return; }
  for (let i = 0; i < 4; i++) s.add(new THREE.CapsuleGeometry(0.0135, 0.034, 3, 8), color, LEATHER, x - k * 0.012, y - 0.083 + (i === 0 || i === 3 ? 0.005 : 0), z - 0.037 + i * 0.0245, 0, 0, Math.PI / 2).add(new THREE.CapsuleGeometry(0.0125, 0.026, 3, 8), color, LEATHER, x - k * 0.04, y - 0.062, z - 0.037 + i * 0.0245);
  s.add(new THREE.CapsuleGeometry(0.0145, 0.035, 3, 8), color, LEATHER, x - k * 0.036, y - 0.03, z - 0.044, 0.5, 0, k * 0.35).box(DARK, LEATHER, 0.012, 0.03, 0.075, x + k * 0.041, y - 0.052, z);
}
/** Rumpf von der Hüfte bis zum Kragen */
const TORSO: Ring[] = [[0.93, 0.163, 0.122], [1.0, 0.155, 0.114], [1.08, 0.166, 0.122], [1.18, 0.2, 0.142, 0, 0.002], [1.28, 0.224, 0.15, 0, 0.004], [1.345, 0.214, 0.132, 0, 0.006], [1.395, 0.135, 0.1, 0, 0.006], [1.425, 0.08, 0.083, 0, 0.002]];
const grow = (r: Ring[], d: number, y0 = 0, y1 = 9): Ring[] => r.filter((q) => q[0] >= y0 && q[0] <= y1).map((q) => [q[0], q[1] + d, q[2] + d, q[3], q[4], q[5]]);
const belt = (s: Skin) => s.bend(B.CHEST, B.HIP, 0.96, 1.06).tube(BLACK, LEATHER, [[0.94, 0.172, 0.13], [0.985, 0.17, 0.129]]).on(B.HIP).box(METAL, STEEL, 0.05, 0.038, 0.014, 0, 0.963, -0.134);

const OUTFITS: ((s: Skin, t: Tint) => void)[] = [
  // Jacke: Bomberjacke, offener Kragen, Brustgurt, Cargohose
  (s, t) => {
    legs(s, { pants: DARK, shoe: LIGHT, sole: t.main, wide: 1.06 });
    both((k, i) => s.on(B.LEG_R + i).box(DARK, CLOTH, 0.03, 0.13, 0.11, k * 0.19, 0.67, 0.0).box(GREY, CLOTH, 0.034, 0.035, 0.114, k * 0.19, 0.725, 0.0).on(B.HIP));
    s.bend(B.CHEST, B.HIP, 0.96, 1.06).tube(t.main, CLOTH, [[0.895, 0.196, 0.14], [0.93, 0.203, 0.154], [1.0, 0.193, 0.146], [1.08, 0.188, 0.144], [1.18, 0.213, 0.158], [1.28, 0.234, 0.162, 0, 0.004], [1.345, 0.222, 0.142, 0, 0.006], [1.395, 0.145, 0.115, 0, 0.006]], undefined, undefined, 16)
      .tube(DARK, KNIT, [[0.848, 0.17, 0.12, 0, 0.002], [0.858, 0.194, 0.142, 0, 0.002], [0.91, 0.197, 0.146]]).on(B.CHEST)
      .tube(DARK, KNIT, [[1.375, 0.15, 0.125, 0, 0.008], [1.41, 0.118, 0.115, 0, 0.012], [1.45, 0.108, 0.112, 0, 0.016]], 0.35, 5.93).tube(LIGHT, CLOTH, [[1.24, 0.1, 0.16, 0, 0.002], [1.34, 0.12, 0.146, 0, 0.004], [1.4, 0.105, 0.112, 0, 0.004], [1.43, 0.08, 0.086]], -0.42, 0.42)
      .box(METAL, STEEL, 0.008, 0.24, 0.008, 0, 1.12, -0.156, -0.03).box(LIGHT, CLOTH, 0.07, 0.045, 0.008, -0.11, 1.25, -0.142, 0, 0.42).box(t.glow, GLOW, 0.035, 0.01, 0.01, -0.11, 1.25, -0.146, 0, 0.42);
    strap(s); arms(s, { sleeve: t.main, cuff: DARK, glove: BLACK, stripe: LIGHT, wide: 1.06 });
  },
  // Weste: Pullover mit Weste, Taschen und Knieschonern
  (s, t) => {
    legs(s, { pants: 0x3a3d3a, shoe: 0x3b3128, sole: BLACK, wide: 1.08 });
    s.bend(B.CHEST, B.HIP, 0.96, 1.06).tube(t.main, CLOTH, [[0.835, 0.17, 0.12, 0, 0.002], [0.848, 0.198, 0.146, 0, 0.002], [0.89, 0.202, 0.152, 0, 0.002], [0.95, 0.192, 0.146], ...grow(TORSO, 0.024, 0.98, 1.01), ...grow(TORSO, 0.012, 1.02, 1.4)], undefined, undefined, 16).on(B.CHEST).tube(t.main, CLOTH, [[1.37, 0.14, 0.12, 0, 0.008], [1.42, 0.112, 0.112, 0, 0.01], [1.44, 0.095, 0.1, 0, 0.01]]);
    for (const a of [0, Math.PI]) s.tube(DARK, CLOTH, [[1.02, 0.196, 0.152, 0, 0, 2.6], [1.1, 0.202, 0.16, 0, 0, 2.6], [1.22, 0.218, 0.172, 0, 0.002, 2.6], [1.31, 0.2, 0.164, 0, 0.004, 2.4]], a - 1.12, a + 1.12, 16);
    both((k) => s.box(DARK, CLOTH, 0.055, 0.02, 0.25, k * 0.125, 1.39, 0.006, 0, 0, -k * 0.35).box(DARK, CLOTH, 0.055, 0.09, 0.02, k * 0.125, 1.345, -0.135, -0.35).box(DARK, CLOTH, 0.055, 0.09, 0.02, k * 0.125, 1.345, 0.15, 0.35).box(DARK, CLOTH, 0.02, 0.05, 0.16, k * 0.198, 1.09, 0));
    for (let i = -1; i <= 1; i++) s.box(GREY, CLOTH, 0.075, 0.105, 0.036, i * 0.085, 1.105, -0.168 + Math.abs(i) * 0.012, 0, -i * 0.25).box(BLACK, LEATHER, 0.02, 0.05, 0.04, i * 0.085, 1.145, -0.17 + Math.abs(i) * 0.012, 0, -i * 0.25);
    s.box(BLACK, LEATHER, 0.05, 0.085, 0.034, 0.115, 1.265, -0.166, 0, -0.35).cyl(BLACK, LEATHER, 0.006, 0.006, 0.1, 0.13, 1.35, -0.155).box(t.glow, GLOW, 0.014, 0.008, 0.01, 0.118, 1.29, -0.186, 0, -0.35).box(t.main, CLOTH, 0.1, 0.04, 0.012, -0.08, 1.265, -0.174, 0, 0.25);
    both((k, i) => s.on(B.SHIN_R + i).tube(BLACK, RUBBER, [[0.545, 0.07, 0.09, k * LX, -0.006], [0.5, 0.088, 0.106, k * LX, -0.008], [0.44, 0.086, 0.104, k * LX, -0.004], [0.395, 0.07, 0.092, k * LX]], -1, 1, 14).on(B.LEG_R + i).tube(BLACK, LEATHER, [[0.71, 0.102, 0.112, k * LX], [0.685, 0.101, 0.11, k * LX]]));
    s.on(B.LEG_R).box(BLACK, LEATHER, 0.036, 0.15, 0.075, 0.205, 0.7, -0.01).box(GREY, STEEL, 0.03, 0.06, 0.04, 0.206, 0.79, 0.01, 0.3).on(B.CHEST);
    arms(s, { sleeve: t.main, cuff: t.deep, glove: 0x3b3128, wide: 1.04 });
  },
  // Trainingsanzug: glänzend, Streifen, fette Sneaker, Kette
  (s, t) => {
    legs(s, { pants: t.deep, stripe: LIGHT, shoe: 0xf2f3f4, sole: t.glow, wide: 1.1, stuff: [0, 0.6] });
    s.bend(B.CHEST, B.HIP, 0.96, 1.06).tube(t.main, [0, 0.6], [[0.89, 0.196, 0.14], [0.93, 0.202, 0.153], ...grow(TORSO, 0.03, 0.98, 1.01), ...grow(TORSO, 0.016, 1.02, 1.4)], undefined, undefined, 16).tube(LIGHT, KNIT, [[0.848, 0.17, 0.12, 0, 0.002], [0.858, 0.196, 0.143, 0, 0.002], [0.91, 0.199, 0.148]])
      .on(B.CHEST).tube(LIGHT, [0, 0.6], grow(TORSO, 0.021, 1.17, 1.29), undefined, undefined, 16).tube(t.main, [0, 0.6], [[1.375, 0.15, 0.125, 0, 0.008], [1.42, 0.112, 0.115, 0, 0.012], [1.455, 0.106, 0.112, 0, 0.014]], 0.25, 6.03)
      .box(METAL, STEEL, 0.009, 0.34, 0.008, 0, 1.16, -0.166, -0.05).add(new THREE.TorusGeometry(0.09, 0.0095, 6, isFine() ? 34 : 16), GOLD, STEEL, 0, 1.345, -0.095, 0.75, 0, 0, 1, 1.25, 1).cyl(GOLD, STEEL, 0.034, 0.034, 0.012, 0, 1.262, -0.178, 1.5, 0, 0, 18).cyl(t.main, PAINT, 0.02, 0.02, 0.016, 0, 1.262, -0.179, 1.5, 0, 0, 5);
    arms(s, { sleeve: t.main, cuff: LIGHT, glove: BLACK, stripe: LIGHT, stuff: [0, 0.6], wide: 1.08 });
  },
  // Rüstung: Platten über dunklem Anzug, leuchtende Linien
  (s, t) => {
    legs(s, { pants: BLACK, shoe: DARK, sole: BLACK, stuff: RUBBER }); belt(s);
    s.bend(B.CHEST, B.HIP, 0.96, 1.06).tube(BLACK, RUBBER, TORSO, undefined, undefined, 16).on(B.CHEST);
    both((k) => s.tube(t.main, PAINT, [[1.19, 0.206, 0.17, 0, 0, 2.5], [1.25, 0.222, 0.186, 0, 0, 2.5], [1.32, 0.21, 0.17, 0, 0.004, 2.3], [1.375, 0.15, 0.125, 0, 0.006]], k > 0 ? 0.07 : -1.3, k > 0 ? 1.3 : -0.07, 16));
    for (let i = 0; i < 3; i++) s.tube(DARK, PAINT, [[1.17 - i * 0.055, 0.19 - i * 0.004, 0.156 - i * 0.004, 0, 0, 2.5], [1.125 - i * 0.055, 0.188 - i * 0.004, 0.152 - i * 0.004, 0, 0, 2.5]], -0.95, 0.95, 16);
    s.tube(t.main, PAINT, [[1.08, 0.18, 0.146, 0, 0, 2.4], [1.2, 0.208, 0.17, 0, 0, 2.5], [1.32, 0.208, 0.168, 0, 0.004, 2.3], [1.39, 0.14, 0.12, 0, 0.006]], Math.PI - 1.15, Math.PI + 1.15, 16).cyl(DARK, LEATHER, 0.036, 0.036, 0.02, 0, 1.255, -0.182, Math.PI / 2, 0, 0, 6).cyl(t.glow, GLOW, 0.023, 0.023, 0.026, 0, 1.255, -0.183, Math.PI / 2, 0, 0, 6)
      .tube(DARK, PAINT, [[1.36, 0.16, 0.135, 0, 0.008], [1.42, 0.13, 0.13, 0, 0.012], [1.445, 0.126, 0.128, 0, 0.012]], 0.7, 5.58);
    arms(s, { sleeve: BLACK, cuff: DARK, glove: DARK, stuff: RUBBER });
    both((k, i) => {
      const x = k * SX, e = SY - ARM, l = k * LX, o = k * Math.PI / 2;
      s.on(B.ARM_R + i).tube(t.main, PAINT, [[SY + 0.095, 0.03, 0.04, x], [SY + 0.075, 0.085, 0.09, x + k * 0.006], [SY + 0.01, 0.112, 0.114, x + k * 0.01], [SY - 0.06, 0.106, 0.108, x + k * 0.012]], o - 1.75, o + 1.75, 16).tube(LIGHT, PAINT, [[SY - 0.045, 0.116, 0.118, x + k * 0.01], [SY - 0.07, 0.11, 0.112, x + k * 0.012]], o - 1.7, o + 1.7, 16)
        .on(B.FORE_R + i).tube(t.main, PAINT, [[e - 0.03, 0.068, 0.072, x], [e - 0.08, 0.074, 0.078, x], [e - 0.18, 0.06, 0.064, x]], o - 1.7, o + 1.7, 14).box(t.glow, GLOW, 0.008, 0.08, 0.012, x + k * 0.07, e - 0.1, 0)
        .on(B.LEG_R + i).tube(t.main, PAINT, [[0.82, 0.106, 0.118, l], [0.72, 0.108, 0.118, l], [0.58, 0.09, 0.098, l]], o - 1.5, o + 1.1 + (k < 0 ? 0.4 : 0), 16).box(t.glow, GLOW, 0.008, 0.1, 0.014, l + k * 0.107, 0.7, 0)
        .on(B.SHIN_R + i).tube(LIGHT, PAINT, [[0.545, 0.066, 0.092, l, -0.006], [0.49, 0.086, 0.108, l, -0.01], [0.43, 0.078, 0.1, l, -0.004]], -1.1, 1.1, 14).tube(t.main, PAINT, [[0.42, 0.082, 0.096, l, 0], [0.32, 0.082, 0.098, l, 0.004], [0.18, 0.07, 0.084, l, 0]], -1.35, 1.35, 14);
    });
    s.on(B.HIP); both((k) => s.box(t.main, PAINT, 0.03, 0.12, 0.13, k * 0.182, 0.88, 0, 0, 0, k * 0.14));
  },
];
function strap(s: Skin) {
  s.on(B.CHEST); const n = isFine() ? 9 : 6, p: [number, number, number][] = []; for (let i = 0; i <= n; i++) { const f = i / n, x = lerp(0.13, -0.19, f), y = lerp(1.385, 1.04, f); p.push([x, y, -Math.sqrt(Math.max(0, 1 - (x / 0.225) ** 2)) * lerp(0.128, 0.17, Math.min(1, f * 2)) - 0.002]); }
  for (let i = 0; i < n; i++) { const a = p[i], b = p[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); s.box(BLACK, LEATHER, 0.036, l * 1.12, 0.012, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, 0, Math.atan2(b[2] - a[2], b[0] - a[0]) * -1 + Math.PI, Math.atan2(b[0] - a[0], a[1] - b[1])); }
}

// ---- Rücken ----
const BACKS: ((s: Skin, t: Tint) => void)[] = [
  // Rucksack
  (s, t) => {
    s.on(B.CHEST).tube(DARK, CLOTH, [[1.02, 0.06, 0.03, 0, 0.225, 3], [1.04, 0.122, 0.07, 0, 0.225, 3], [1.16, 0.135, 0.082, 0, 0.23, 3], [1.3, 0.128, 0.074, 0, 0.225, 3], [1.36, 0.095, 0.05, 0, 0.215, 3], [1.372, 0.002, 0.002, 0, 0.215]], undefined, undefined, 18).box(t.main, CLOTH, 0.17, 0.12, 0.045, 0, 1.11, 0.31).box(LIGHT, CLOTH, 0.172, 0.01, 0.047, 0, 1.155, 0.311).box(t.main, CLOTH, 0.18, 0.05, 0.1, 0, 1.345, 0.235, 0.25)
      .cyl(GREY, CLOTH, 0.045, 0.045, 0.27, 0, 1.415, 0.215, 0, 0, Math.PI / 2, 14).add(new THREE.TorusGeometry(0.03, 0.007, 5, 12), LIGHT, CLOTH, 0, 1.385, 0.28, 0.4);
    both((k) => s.cyl(BLACK, LEATHER, 0.048, 0.048, 0.02, k * 0.075, 1.415, 0.215, 0, 0, Math.PI / 2, 14).box(BLACK, LEATHER, 0.028, 0.1, 0.05, k * 0.145, 1.1, 0.24).cyl(t.glow, GLOW, 0.008, 0.008, 0.06, k * 0.155, 1.2, 0.26));
  },
  // Schwert: schräg über dem Rücken
  (s, t) => {
    const a = 0.72, X = Math.sin(a), Y = Math.cos(a), at = (d: number): [number, number, number] => [d * X, 1.2 + d * Y, 0.2]; s.on(B.CHEST);
    s.box(BLACK, PAINT, 0.05, 0.66, 0.028, ...at(-0.1), 0, 0, -a).box(t.main, PAINT, 0.054, 0.05, 0.032, ...at(-0.41), 0, 0, -a).box(t.main, CLOTH, 0.056, 0.05, 0.034, ...at(0.06), 0, 0, -a).box(t.main, CLOTH, 0.056, 0.03, 0.034, ...at(-0.02), 0, 0, -a)
      .cyl(GOLD, STEEL, 0.056, 0.056, 0.014, ...at(0.24), 0, 0, -a, 18).cyl(t.main, CLOTH, 0.021, 0.021, 0.24, ...at(0.37), 0, 0, -a, 10).cyl(GOLD, STEEL, 0.024, 0.024, 0.02, ...at(0.5), 0, 0, -a, 10);
    for (let i = 0; i < 5; i++) s.box(BLACK, CLOTH, 0.045, 0.012, 0.045, ...at(0.29 + i * 0.042), 0, 0, -a + (i % 2 ? 0.4 : -0.4));
    s.box(BLACK, LEATHER, 0.12, 0.05, 0.03, 0, 1.2, 0.172, 0, 0, 0.5);
  },
  // Jetpack: zwei Düsen
  (s, t) => {
    s.on(B.CHEST).box(DARK, LEATHER, 0.14, 0.26, 0.07, 0, 1.2, 0.19).box(t.glow, GLOW, 0.05, 0.012, 0.074, 0, 1.28, 0.192).box(LIGHT, PAINT, 0.09, 0.07, 0.076, 0, 1.2, 0.192);
    both((k) => s.tube(t.main, PAINT, [[1.02, 0.05, 0.05, k * 0.115, 0.235], [1.06, 0.07, 0.07, k * 0.115, 0.235], [1.28, 0.07, 0.07, k * 0.115, 0.235], [1.35, 0.045, 0.045, k * 0.115, 0.235], [1.375, 0.002, 0.002, k * 0.115, 0.235]], undefined, undefined, 14).cyl(LIGHT, PAINT, 0.0725, 0.0725, 0.04, k * 0.115, 1.24, 0.235, 0, 0, 0, 16)
      .cyl(METAL, STEEL, 0.034, 0.062, 0.075, k * 0.115, 0.985, 0.235, 0, 0, 0, 16).cyl(0xffb25a, GLOW, 0.05, 0.05, 0.006, k * 0.115, 0.948, 0.235, 0, 0, 0, 14).box(DARK, PAINT, 0.012, 0.13, 0.1, k * 0.2, 1.09, 0.255, 0.2, 0, k * 0.25));
  },
  // Lautsprecher: Box mit zwei Membranen
  (s, t) => {
    s.on(B.CHEST).box(DARK, LEATHER, 0.3, 0.36, 0.12, 0, 1.2, 0.225).box(t.main, PAINT, 0.31, 0.03, 0.126, 0, 1.385, 0.225).box(t.main, PAINT, 0.31, 0.03, 0.126, 0, 1.015, 0.225).cyl(METAL, STEEL, 0.012, 0.012, 0.18, 0, 1.44, 0.225, 0, 0, Math.PI / 2);
    both((k) => s.cyl(METAL, STEEL, 0.012, 0.012, 0.05, k * 0.085, 1.42, 0.225).box(GREY, STEEL, 0.03, 0.03, 0.03, k * 0.14, 1.36, 0.28).box(GREY, STEEL, 0.03, 0.03, 0.03, k * 0.14, 1.04, 0.28));
    for (const [y, r] of [[1.14, 0.098], [1.305, 0.058]]) s.cyl(METAL, STEEL, r, r, 0.014, 0, y, 0.288, Math.PI / 2, 0, 0, 22).cyl(BLACK, RUBBER, r * 0.88, r * 0.88, 0.018, 0, y, 0.288, Math.PI / 2, 0, 0, 22).add(new THREE.TorusGeometry(r * 0.72, r * 0.06, 6, 22), t.glow, GLOW, 0, y, 0.298).ball(GREY, STEEL, r * 0.34, 0, y, 0.294, 1, 1, 0.5);
  },
  // Flügel: Metallfedern, klappen beim Springen auf
  (s, t) => {
    s.on(B.CHEST).box(DARK, LEATHER, 0.13, 0.2, 0.05, 0, 1.26, 0.175).cyl(t.glow, GLOW, 0.022, 0.022, 0.056, 0, 1.28, 0.178, Math.PI / 2, 0, 0, 14);
    both((k, i) => {
      s.on(B.FLAP_R + i).ball(METAL, STEEL, 0.032, k * 0.09, 1.28, 0.2).box(METAL, STEEL, 0.21, 0.034, 0.024, k * 0.18, 1.36, 0.205, 0, 0, k * 0.72);
      for (let j = 0; j < 5; j++) { const f = j / 4, a = k * lerp(0.62, 0.12, f), l = lerp(0.46, 0.26, f), x = k * lerp(0.27, 0.12, f), y = lerp(1.42, 1.3, f); s.box(j % 2 ? t.pale : t.main, PAINT, 0.05, l, 0.012, x + Math.sin(a) * l / 2, y - Math.cos(a) * l / 2, 0.215 + j * 0.006, 0, 0, a).box(t.glow, GLOW, 0.008, l * 0.7, 0.015, x + Math.sin(a) * l * 0.55, y - Math.cos(a) * l * 0.55, 0.215 + j * 0.006, 0, 0, a); }
    }); s.on(B.CHEST);
  },
  // Goldene Ente, in einer Trage festgeschnallt. Sie schaut nach hinten
  (s, t) => {
    const Y = 0xffc92e, D: Stuff = [0.35, 0.25]; s.on(B.CHEST).box(DARK, LEATHER, 0.3, 0.05, 0.2, 0, 1.04, 0.25).box(DARK, LEATHER, 0.26, 0.3, 0.04, 0, 1.18, 0.175).box(t.main, CLOTH, 0.05, 0.3, 0.02, 0, 1.18, 0.2);
    s.ball(Y, D, 0.15, 0, 1.19, 0.27, 0.95, 0.85, 0.95).ball(Y, D, 0.1, 0, 1.38, 0.3).ball(0xff7a1a, PAINT, 0.055, 0, 1.365, 0.4, 1, 0.38, 1); both((k) => s.ball(0xffb414, D, 0.09, k * 0.125, 1.21, 0.27, 0.45, 0.65, 1.1).ball(BLACK, VISOR, 0.017, k * 0.06, 1.41, 0.375));
  },
];

// ---- Zombies ----
/** Ein Körper pro Art: zerrissene Kleidung, nackte Unterarme, glühende Augen. Die Farbe ist die Haut. */
function zombie(s: Skin, kind: number, color: number, broken = false) {
  const c = new THREE.Color(color), mix = (o: number, k: number) => c.clone().lerp(new THREE.Color(o), k).getHex(), skin = color, dark = mix(0x1c2418, 0.55), raw = 0x8c2f2a, bone = 0xd9cfae;
  const big = !!KINDS[kind].heavy, thin = kind === SPRINTER || kind === LEAPER || kind === IMP || kind === SCREAMER, wide = kind === BRUTE ? 1.42 : kind === BOSS || kind === FOREMAN ? 1.5 : kind === QUEEN ? 1.2 : kind === SPLITTER ? 1.3 : thin ? 0.86 : 1;
  const glow = [0xffd23a, 0xff3b2a, 0xff8a1e, 0xc8ff2e, 0xffa21e, 0xff2a5a, 0xffe14a, 0x4ab8ff, 0xffa03a, 0x5dff8a, 0xff4a5a, 0xff7a9a, 0xc06bff, 0xbff6ff, 0xff4a8a, 0xffd070][kind];
  const shirt = [0x4d5a66, 0x7a3038, 0x4a4338, 0x5c5470, 0x6e6a4a, 0x2c2f38, 0x6a4a34, 0x2f4a63, 0x2b3440, 0xe4e6df, 0x3a2030, 0x6a5a3a, 0x231a3a, 0x4a6478, 0x3a1428, 0xd8601c][kind], pants = [0x33383f, 0x2a2d33, 0x3d3326, 0x33383f, 0x2f3440, 0x1f2126, 0x3a2f26, 0x23303f, 0x20262e, 0x5a6a68, 0x201820, 0x4a3a30, 0x171226, 0x3a4c5c, 0x240e1a, 0x2c3a4a][kind];
  legs(s, { pants, shoe: 0x2a2420, sole: 0x14120f, wide: big ? 1.25 : 0.96 });
  // Hosenbeine unten ausgefranst: das Schienbein schaut heraus
  both((k, i) => { if (kind !== BOSS) s.on(B.SHIN_R + i).tube(i ? skin : dark, SKIN, [[0.36, 0.08, 0.094, k * LX, 0.014], [0.26, 0.07, 0.08, k * LX, 0.01], [0.17, 0.062, 0.068, k * LX, 0.004]]); });
  const torso = (d: number): Ring[] => TORSO.map((r) => [r[0], (r[1] + d) * wide, (r[2] + d) * (1 + (wide - 1) * 0.8), 0, r[4] ?? 0, r[5]] as Ring);
  s.bend(B.CHEST, B.HIP, 0.96, 1.06).tube(skin, SKIN, torso(0.002), undefined, undefined, 16);
  // Hemd mit Loch an der Seite, darunter die Rippen
  s.tube(shirt, CLOTH, torso(0.022).filter((r) => r[0] < 1.4), -0.75, 4.9, 18).tube(shirt, CLOTH, [[0.86, 0.17 * wide, 0.13 * wide], [0.93, 0.192 * wide, 0.15 * wide]], 0.3, 5.2, 16).on(B.CHEST);
  for (let i = 0; i < 4; i++) s.tube(bone, SKIN, [[1.1 + i * 0.05, (0.178 + i * 0.012) * wide, 0.146 * (1 + (wide - 1) * 0.8)], [1.118 + i * 0.05, (0.182 + i * 0.012) * wide, 0.148 * (1 + (wide - 1) * 0.8)]], 5.0 - 6.283, 5.62 - 6.283, 10);
  s.tube(raw, LEATHER, [[1.06, 0.166 * wide, 0.13 * wide], [1.3, 0.222 * wide, 0.148 * wide]], 4.96 - 6.283, 5.66 - 6.283, 10);
  // Arme: kurzer Ärmel, dann Haut
  arms(s, { sleeve: skin, cuff: dark, glove: dark, stuff: SKIN, wide: kind === QUEEN ? 1.1 : big ? 1.5 : thin ? 0.84 : 0.96 });
  const aw = kind === QUEEN ? 1.1 : big ? 1.5 : 1; both((k, i) => { s.on(B.ARM_R + i).tube(shirt, CLOTH, [[SY + 0.06, 0.06 * aw, 0.062 * aw, k * SX - k * 0.01], [SY + 0.01, 0.092 * aw, 0.096 * aw, k * SX], [SY - 0.07 - i * 0.05, 0.088 * aw, 0.092 * aw, k * SX]]).on(B.FORE_R + i); for (let j = 0; j < 3; j++) s.box(bone, SKIN, 0.012, 0.012, 0.06, k * SX - k * 0.02 + (j - 1) * 0.022, SY - ARM - FORE - 0.09, -0.05, 0.3); });
  s.on(B.CHEST).tube(skin, SKIN, [[1.36, 0.085, 0.085], [1.45, 0.068, 0.075, 0, -0.004], [1.5, 0.068, 0.075]]);
  // Kopf: eingefallene Augen, offener Kiefer, Haarreste
  s.on(B.HEAD).tube(skin, SKIN, [[1.45, 0.06, 0.07, 0, -0.03], [1.49, 0.102, 0.118, 0, -0.034], [1.54, 0.122, 0.14, 0, -0.02], [1.6, 0.142, 0.158], [1.68, 0.146, 0.162, 0, 0.004], [1.75, 0.105, 0.12, 0, 0.01], [1.785, 0.002, 0.002, 0, 0.01]])
    .box(0x1a0d0c, SKIN, 0.105, 0.058, 0.05, 0, 1.497, -0.132, 0.1).box(skin, SKIN, 0.028, 0.045, 0.034, 0, 1.572, -0.165, -0.25).ball(skin, SKIN, 0.034, 0.146, 1.58, 0.01, 0.5, 1, 0.8);
  for (let i = -2; i <= 2; i++) s.box(bone, SKIN, 0.013, 0.018, 0.012, i * 0.021, 1.52, -0.153).box(bone, SKIN, 0.013, 0.015, 0.012, i * 0.02, 1.476, -0.15);
  for (const k of [-1, 1]) s.box(0x14100e, SKIN, 0.062, 0.042, 0.014, k * 0.055, 1.612, -0.148, 0, -k * 0.3).ball(glow, GLOW, 0.017, k * 0.054, 1.612, -0.15);
  if (!big && kind !== IMP && kind !== GUARD && kind !== FROST) for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.05 + (i % 3) * 0.035; s.box(0x2b231c, KNIT, 0.05, 0.085, 0.02, Math.sin(a) * r, 1.765 - r * 0.25, 0.03 + Math.cos(a) * r, 0.5 * Math.cos(a), a, 0.4 * Math.sin(a)); }
  if (kind === SPRINTER) s.tube(shirt, CLOTH, [[1.655, 0.15, 0.166, 0, 0.004], [1.695, 0.15, 0.166, 0, 0.005]], undefined, undefined, 16);
  if (kind === BRUTE) { // Stahlplatten und Helm
    s.tube(0x5a5f58, STEEL, [[1.63, 0.165, 0.18, 0, 0.004], [1.7, 0.158, 0.174, 0, 0.006], [1.78, 0.1, 0.115, 0, 0.01], [1.81, 0.002, 0.002, 0, 0.012]], undefined, undefined, 16).on(B.CHEST).tube(0x5a5f58, STEEL, [[1.08, 0.2, 0.175, 0, 0, 3], [1.32, 0.24, 0.185, 0, 0, 3]], -0.85, 0.85, 12);
    both((k, i) => s.on(B.ARM_R + i).cap(0x6b4a34, STEEL, 0.17, k * Math.PI / 2, 3, 0.1, 1.5, k * (SX + 0.01), SY - 0.02, 0, 1, 0.9, 1));
  }
  if (kind === SPITTER) { // praller, leuchtender Kehlsack
    s.on(B.CHEST).ball(mix(0xd8ff4a, 0.5), SKIN, 0.13, 0, 1.38, -0.1, 1.05, 0.95, 0.9); for (let i = 0; i < 7; i++) { const a = i * 0.9 - 2.7; s.ball(glow, GLOW, 0.022 + (i % 3) * 0.007, Math.sin(a) * 0.1, 1.37 + Math.cos(i * 2.1) * 0.06, -0.19 + Math.abs(Math.sin(a)) * 0.05); }
    s.on(B.HEAD).ball(glow, GLOW, 0.03, 0, 1.495, -0.142, 1.3, 0.7, 0.6);
  }
  if (kind === BOMBER) { // aufgeblähter Bauch voller Glut
    s.on(B.CHEST).ball(mix(0xff7a2a, 0.35), SKIN, 0.25, 0, 1.13, -0.08, 1.05, 1.05, 0.95); for (let i = 0; i < 12; i++) { const a = i * 2.4, r = Math.sqrt(i / 12) * 0.2; s.ball(glow, GLOW, 0.026 + (i % 3) * 0.012, Math.sin(a) * r, 1.13 + Math.cos(a) * r, -0.09 - Math.sqrt(Math.max(0, 0.0529 - r * r)) * 0.98); }
    for (const k of [-1, 1]) s.ball(glow, GLOW, 0.05, k * 0.12, 1.3, 0.13).ball(mix(0xff7a2a, 0.5), SKIN, 0.07, k * 0.06, 1.18, 0.15);
  }
  if (kind === BOSS) { // Knochenstacheln, Ketten, glühender Kern
    s.on(B.CHEST).ball(glow, GLOW, 0.075, 0, 1.24, -0.14, 1, 1, 0.6).tube(0x23262d, STEEL, [[1.12, 0.2, 0.24, 0, 0, 3], [1.17, 0.21, 0.25, 0, 0, 3]], -0.6, 0.6, 12); for (let i = 0; i < 3; i++) s.box(0x23262d, STEEL, 0.3, 0.022, 0.02, 0, 1.18 + i * 0.06, -0.21, 0, 0, (i - 1) * 0.35);
    for (let i = 0; i < 6; i++) for (const k of [-1, 1]) s.add(new THREE.ConeGeometry(0.036 - i * 0.003, 0.3 - i * 0.03, 6), bone, SKIN, k * (0.05 + i * 0.045), 1.38 - i * 0.055, 0.2, 1.05, 0, -k * i * 0.16);
    both((k, i) => { s.on(B.ARM_R + i); for (let j = 0; j < 3; j++) s.add(new THREE.ConeGeometry(0.032, 0.19, 6), bone, SKIN, k * (SX + 0.06), SY + 0.06 - j * 0.07, (j - 1) * 0.05, 0, 0, -k * (0.7 + j * 0.35)); s.on(B.FORE_R + i).tube(0x23262d, STEEL, [[SY - ARM - 0.08, 0.085, 0.09, k * SX], [SY - ARM - 0.17, 0.08, 0.085, k * SX]]); });
    s.on(B.HEAD); for (const k of [-1, 1]) s.add(new THREE.ConeGeometry(0.03, 0.26, 8), bone, SKIN, k * 0.14, 1.79, -0.02, -0.35, 0, -k * 0.75).add(new THREE.ConeGeometry(0.02, 0.15, 6), bone, SKIN, k * 0.09, 1.82, 0.0, -0.2, 0, -k * 0.35);
  }
  if (kind === FOREMAN) { // Bergmann: Helm mit Lampe, Warnweste, Ketten, Spitzhacke auf dem Rücken, eine Bohrer-Hand
    const Y = 0xf0b429, refl = 0xe8eef0, iron = 0x3a3f45;
    s.on(B.HEAD).tube(Y, PAINT, [[1.64, 0.205, 0.235, 0, -0.012], [1.665, 0.2, 0.228, 0, -0.008], [1.68, 0.17, 0.188, 0, 0.004], [1.76, 0.14, 0.158, 0, 0.008], [1.82, 0.07, 0.085, 0, 0.01], [1.835, 0.002, 0.002, 0, 0.01]], undefined, undefined, 22).box(0xc88f18, PAINT, 0.04, 0.03, 0.3, 0, 1.825, 0.01)
      .cyl(iron, STEEL, 0.062, 0.05, 0.07, 0, 1.735, -0.18, Math.PI / 2, 0, 0, 16).ball(glow, GLOW, 0.05, 0, 1.735, -0.215, 1, 1, 0.4);
    for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.26; s.box(0x4a4038, KNIT, 0.045, 0.15 - Math.abs(i - 4) * 0.012, 0.035, Math.sin(a) * 0.125, 1.41, -Math.cos(a) * 0.13, 0.15, -a); }
    s.on(B.CHEST); for (const h of [1.06, 1.2]) s.tube(refl, PAINT, [[h, 0.208 * wide, 0.168 * wide, 0, 0, 2.4], [h + 0.045, 0.216 * wide, 0.172 * wide, 0, 0, 2.4]], undefined, undefined, 20);
    both((k) => s.box(refl, PAINT, 0.05, 0.3, 0.02, k * 0.15, 1.26, -0.262, 0.05));
    for (let i = 0; i < 11; i++) s.box(iron, STEEL, 0.062, 0.035, 0.034, -0.27 + i * 0.054, 1.36 - i * 0.032, -0.285, i % 2 ? 0.9 : 0, 0, -0.55);
    s.box(0x7a4e2c, LEATHER, 0.05, 1.05, 0.05, 0.02, 1.2, 0.3, 0, 0, 0.6).add(new THREE.TorusGeometry(0.42, 0.036, 8, 18, 1.7), iron, STEEL, -0.05, 1.23, 0.3, 0, 0, 1.32);
    s.on(B.HIP).tube(0x3a2a1c, LEATHER, [[0.9, 0.17 * wide, 0.14 * wide], [0.97, 0.175 * wide, 0.145 * wide]], undefined, undefined, 18).box(0xc9962f, STEEL, 0.12, 0.08, 0.03, 0, 0.935, -0.215);
    both((k, i) => { s.on(B.ARM_R + i).cap(iron, STEEL, 0.19, k * Math.PI / 2, 3, 0.1, 1.5, k * (SX + 0.02), SY, 0, 1, 0.9, 1); s.on(B.FORE_R + i).tube(iron, STEEL, [[SY - ARM - 0.06, 0.1, 0.105, k * SX], [SY - ARM - 0.19, 0.092, 0.098, k * SX]]); });
    s.on(B.FORE_R); const by = SY - ARM - FORE; s.cyl(Y, PAINT, 0.12, 0.12, 0.16, SX, by + 0.02, 0, 0, 0, 0, 18).add(new THREE.ConeGeometry(0.11, 0.42, 14), 0x9aa4aa, STEEL, SX, by - 0.27, 0, Math.PI, 0, 0); for (let i = 0; i < 4; i++) s.add(new THREE.TorusGeometry(0.1 - i * 0.022, 0.014, 6, 16), iron, STEEL, SX, by - 0.12 - i * 0.085, 0, Math.PI / 2 + 0.25, 0, 0);
  }
  const cone = (c0: number, m: Stuff, r0: number, h: number, x: number, y: number, z: number, rx: number, rz: number, seg = 5) => s.add(new THREE.ConeGeometry(r0, h, seg), c0, m, x, y, z, rx, 0, rz);
  if (kind === IMP) { // große Ohren, breites Grinsen
    s.on(B.HEAD); for (const k of [-1, 1]) { s.add(new THREE.ConeGeometry(0.075, 0.34, 8), skin, SKIN, k * 0.27, 1.68, 0.03, 0.15, 0, -k * 1.15, 1, 1, 0.4).add(new THREE.ConeGeometry(0.045, 0.24, 8), raw, SKIN, k * 0.265, 1.675, 0.008, 0.15, 0, -k * 1.15, 1, 1, 0.3).ball(glow, GLOW, 0.034, k * 0.058, 1.615, -0.142); }
    s.box(0x1a0d0c, SKIN, 0.19, 0.05, 0.06, 0, 1.505, -0.118); for (let i = -4; i <= 4; i++) cone(bone, SKIN, 0.011, 0.04, i * 0.02, 1.515 - (i % 2 ? 0.02 : 0), -0.152, i % 2 ? 0 : Math.PI, 0, 4);
  }
  if (kind === LEAPER) { // Sprungsehnen an den Beinen, Stachelkamm
    both((k, i) => { s.on(B.SHIN_R + i).cyl(glow, GLOW, 0.012, 0.012, 0.34, k * LX, 0.3, 0.12, 0.12).cyl(0x4a5560, STEEL, 0.03, 0.03, 0.05, k * LX, 0.47, 0.1).cyl(0x4a5560, STEEL, 0.03, 0.03, 0.05, k * LX, 0.13, 0.13); for (let j = 0; j < 3; j++) cone(bone, SKIN, 0.026, 0.17 - j * 0.03, k * LX, 0.44 - j * 0.1, -0.11, -1.9, 0); });
    s.on(B.CHEST); for (let i = 0; i < 5; i++) cone(bone, SKIN, 0.034, 0.24 - Math.abs(i - 2) * 0.04, 0, 1.36 - i * 0.08, 0.2, 1.9, 0);
    s.on(B.HEAD); for (let i = 0; i < 5; i++) cone(glow, GLOW, 0.022, 0.15 - i * 0.015, 0, 1.81 - i * i * 0.012, -0.06 + i * 0.055, 0.3 + i * 0.3, 0);
  }
  if (kind === GUARD) { // Einsatzhelm, dazu eine Stahltür als Schild. Der Kopf schaut oben heraus
    s.on(B.HEAD).tube(0x2c3640, PAINT, [[1.6, 0.17, 0.185, 0, 0.006], [1.7, 0.165, 0.18, 0, 0.006], [1.78, 0.11, 0.125, 0, 0.01], [1.815, 0.002, 0.002, 0, 0.012]], undefined, undefined, 16).tube(0x11161b, STEEL, [[1.655, 0.176, 0.192, 0, 0], [1.69, 0.173, 0.189, 0, 0]], -1.3, 1.3, 14);
    s.on(B.CHEST).tube(0x2c3640, CLOTH, [[1.05, 0.2, 0.165, 0, 0, 3], [1.33, 0.235, 0.18, 0, 0, 3]], undefined, undefined, 16);
    if (!broken) {
      s.box(0x5d6a72, STEEL, 0.78, 1.02, 0.05, 0, 0.87, -0.66).box(0x39434a, STEEL, 0.84, 0.05, 0.08, 0, 1.37, -0.66).box(0x39434a, STEEL, 0.84, 0.05, 0.08, 0, 0.37, -0.66).box(0x39434a, STEEL, 0.05, 1.02, 0.08, 0.4, 0.87, -0.66).box(0x39434a, STEEL, 0.05, 1.02, 0.08, -0.4, 0.87, -0.66);
      for (let i = 0; i < 6; i++) s.box(i % 2 ? 0x1c1f22 : 0xe0a92e, PAINT, 0.118, 0.13, 0.012, -0.295 + i * 0.118, 0.9, -0.69); for (const x of [-0.33, 0.33]) for (const y of [0.45, 1.29]) s.ball(METAL, STEEL, 0.022, x, y, -0.69);
      s.box(0x8b3a2a, SKIN, 0.1, 0.22, 0.008, 0.16, 1.17, -0.688, 0, 0, 0.5).box(0x8b3a2a, SKIN, 0.05, 0.16, 0.008, -0.2, 0.62, -0.688, 0, 0, -0.3);
    }
  }
  if (kind === HEALER) { // Arztkittel, leuchtende Kolben auf dem Rücken
    s.bend(B.CHEST, B.HIP, 0.96, 1.06).tube(shirt, CLOTH, [[0.56, 0.24, 0.2], [0.75, 0.215, 0.175], [0.95, 0.2, 0.158], [1.2, 0.226, 0.168], [1.36, 0.2, 0.14]], 0.22, 6.06, 20).on(B.CHEST).box(glow, GLOW, 0.028, 0.1, 0.01, -0.12, 1.24, -0.172, 0, 0.35).box(glow, GLOW, 0.1, 0.028, 0.01, -0.12, 1.24, -0.172, 0, 0.35).box(0x39434a, LEATHER, 0.3, 0.12, 0.1, 0, 1.0, 0.24);
    for (const x of [-0.1, 0, 0.1]) s.cyl(glow, GLOW, 0.04, 0.04, 0.3 + (x ? 0 : 0.08), x, 1.2 + (x ? 0 : 0.04), 0.24, 0, 0, 0, 10).cyl(METAL, STEEL, 0.044, 0.044, 0.03, x, 1.36 + (x ? 0 : 0.08), 0.24, 0, 0, 0, 10);
    s.on(B.HEAD).tube(0xb9d4cc, CLOTH, [[1.44, 0.09, 0.12, 0, -0.03], [1.5, 0.12, 0.155, 0, -0.026], [1.56, 0.14, 0.17, 0, -0.012]], -1.3, 1.3, 14).cyl(METAL, STEEL, 0.05, 0.05, 0.012, 0, 1.72, -0.155, 1.3, 0, 0, 14).box(0x39434a, LEATHER, 0.3, 0.02, 0.3, 0, 1.7, 0.0, 0.1);
  }
  if (kind === SCREAMER) { // aufgerissener Kiefer bis zur Brust, Schallrippen am Hals
    s.on(B.HEAD).ball(0x2a0a0c, SKIN, 0.1, 0, 1.47, -0.1, 0.95, 1.45, 0.7).ball(glow, GLOW, 0.055, 0, 1.46, -0.13, 1, 1.5, 0.7).box(skin, SKIN, 0.17, 0.05, 0.13, 0, 1.33, -0.12, 0.35);
    for (let i = -3; i <= 3; i++) { cone(bone, SKIN, 0.013, 0.07, i * 0.024, 1.54, -0.168, Math.PI, 0, 4); cone(bone, SKIN, 0.013, 0.06, i * 0.022, 1.385, -0.175, 0, 0, 4); }
    s.on(B.CHEST); for (let i = 0; i < 4; i++) for (const k of [-1, 1]) s.box(i % 2 ? raw : glow, i % 2 ? SKIN : GLOW, 0.02, 0.1, 0.05, k * (0.09 + i * 0.03), 1.4 - i * 0.03, -0.09, 0, 0, k * 0.5);
    s.on(B.HEAD); for (let i = 0; i < 12; i++) { const a = Math.PI * (0.12 + i / 11 * 0.76); s.box(0xc9c2c4, KNIT, 0.035, 0.42, 0.014, Math.cos(a) * 0.15, 1.52, Math.sin(a) * 0.15, 0.06, Math.PI / 2 - a, Math.cos(a) * 0.1); }
  }
  if (kind === SPLITTER) { // drei Köpfe wachsen aus dem Körper
    s.on(B.CHEST); for (const [x, y, z, q] of [[-0.17, 1.2, -0.13, 0.11], [0.15, 1.05, -0.15, 0.1], [0.06, 1.3, 0.17, 0.12]]) {
      const f = z < 0 ? -1 : 1; s.ball(mix(0xffd0c8, 0.25), SKIN, q, x, y, z, 1, 1.1, 0.95); for (const k of [-1, 1]) s.ball(glow, GLOW, q * 0.17, x + k * q * 0.4, y + q * 0.25, z + f * q * 0.86); s.box(0x1a0d0c, SKIN, q * 0.8, q * 0.34, 0.03, x, y - q * 0.4, z + f * q * 0.82);
    }
    for (let i = 0; i < 9; i++) { const a = i * 2.4; s.ball(raw, SKIN, 0.03 + (i % 3) * 0.012, Math.sin(a) * 0.23, 0.98 + i * 0.045, Math.cos(a) * 0.14); }
  }
  if (kind === BLINKER) { // violette Risse, Kristalle im Rücken, Splitter schweben um den Kopf
    s.on(B.CHEST); for (let i = 0; i < 9; i++) s.box(glow, GLOW, 0.012, 0.11, 0.012, Math.sin(i * 1.7) * 0.13, 1.06 + i * 0.035, -0.168, 0, 0, Math.sin(i * 2.9) * 0.9);
    for (let i = 0; i < 5; i++) s.add(new THREE.OctahedronGeometry(0.06), i % 2 ? glow : 0x6a3ab0, i % 2 ? GLOW : VISOR, (i - 2) * 0.09, 1.3 - Math.abs(i - 2) * 0.09, 0.22, 0.7, 0, -(i - 2) * 0.35, 0.8, 2.8 - Math.abs(i - 2) * 0.5, 0.8);
    s.on(B.HEAD); for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; s.add(new THREE.OctahedronGeometry(0.03), glow, GLOW, Math.cos(a) * 0.27, 1.72 + (i % 2) * 0.09, Math.sin(a) * 0.27, a, 0, 0.4, 0.7, 1.6, 0.7); }
    both((k, i) => { s.on(B.FORE_R + i); for (let j = 0; j < 3; j++) s.box(glow, GLOW, 0.012, 0.07, 0.012, k * (SX + 0.05), SY - ARM - 0.05 - j * 0.07, -0.03 + j * 0.02, 0, 0, j - 1); });
  }
  if (kind === FROST) { // Eiskristalle auf Schultern, Rücken und Kopf
    const ice: Stuff = [0.2, 0.08]; s.on(B.HEAD); for (let i = 0; i < 9; i++) { const a = i * 2.4, q = 0.03 + (i % 3) * 0.045; cone(i % 3 ? 0xc4eefa : glow, i % 3 ? ice : GLOW, 0.034, 0.2 - q * 0.6, Math.sin(a) * q, 1.82 - q * 0.4, 0.02 + Math.cos(a) * q, Math.cos(a) * q * 6, -Math.sin(a) * q * 6); }
    for (let i = -2; i <= 2; i++) cone(0xd6f6ff, ice, 0.013, 0.1 - Math.abs(i) * 0.02, i * 0.03, 1.4 + Math.abs(i) * 0.012, -0.14, Math.PI, 0);
    s.on(B.CHEST); for (let i = 0; i < 7; i++) cone(i % 2 ? 0xa8e2f4 : 0xd6f6ff, ice, 0.05, 0.36 - Math.abs(i - 3) * 0.05, (i - 3) * 0.065, 1.3 + (i % 2) * 0.07, 0.2, 0.75, -(i - 3) * 0.22);
    both((k, i) => { s.on(B.ARM_R + i); for (let j = 0; j < 4; j++) cone(j % 2 ? glow : 0xc4eefa, j % 2 ? GLOW : ice, 0.038, 0.22 - j * 0.02, k * (SX + 0.05), SY + 0.07 - j * 0.045, (j - 1.5) * 0.05, (j - 1.5) * 0.3, -k * (0.35 + j * 0.25)); s.on(B.FORE_R + i).tube(0xbfe9f6, ice, [[SY - ARM - 0.06, 0.068, 0.072, k * SX], [SY - ARM - 0.2, 0.08, 0.085, k * SX], [SY - ARM - 0.23, 0.05, 0.055, k * SX]]); });
  }
  if (kind === QUEEN) { // Knochenkrone, Umhang aus Haut, Eiersäcke auf dem Rücken
    s.on(B.HIP).tube(shirt, LEATHER, [[0.12, 0.42, 0.4, 0, 0.05], [0.45, 0.32, 0.29, 0, 0.03], [0.8, 0.23, 0.19], [1.0, 0.2, 0.155]], 0.5, 5.78, 22);
    for (let i = 0; i < 9; i++) { const a = 0.7 + i / 8 * 4.88; cone(raw, SKIN, 0.04, 0.2, Math.sin(a) * 0.42, 0.17, 0.05 - Math.cos(a) * 0.4, Math.PI, 0, 4); }
    s.on(B.CHEST); for (let i = 0; i < 9; i++) { const a = i * 2.4, q = Math.sqrt(i / 9) * 0.2; s.ball(i % 2 ? glow : mix(0xffb0c8, 0.5), i % 2 ? GLOW : SKIN, 0.085 - q * 0.15, Math.sin(a) * q, 1.22 + Math.cos(a) * q, 0.24 - q * 0.3); }
    for (const k of [-1, 1]) for (let i = 0; i < 4; i++) s.add(new THREE.ConeGeometry(0.026, 0.62 - i * 0.09, 6), bone, SKIN, k * (0.32 + i * 0.03), 1.5 - i * 0.16, 0.22, 0.35, 0, -k * (0.75 + i * 0.32));
    s.on(B.HEAD); for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; cone(i % 3 ? bone : glow, i % 3 ? SKIN : GLOW, 0.024, i % 3 ? 0.2 : 0.32, Math.sin(a) * 0.14, i % 3 ? 1.82 : 1.86, -Math.cos(a) * 0.14, -Math.cos(a) * 0.3, -Math.sin(a) * 0.3); }
    s.tube(bone, SKIN, [[1.71, 0.15, 0.165, 0, 0.004], [1.75, 0.152, 0.167, 0, 0.005]], undefined, undefined, 16); for (const k of [-1, 1]) s.ball(glow, GLOW, 0.016, k * 0.095, 1.655, -0.138).ball(glow, GLOW, 0.012, k * 0.035, 1.665, -0.16);
  }
}

const cache = new Map<string, THREE.BufferGeometry>();
/** Nach einem Wechsel der Formqualität neu bauen lassen */
export function clearFighters() { cache.clear(); }
function geometry(color: number, look: number, near: boolean) {
  const key = color + '/' + look + near; let g = cache.get(key); if (g) return g;
  const was = isFine(); if (!near) setFine(false);
  const s = new Skin(), t = tint(color);
  if (isMob(look)) zombie(s, look & 15, color, (look & BROKEN) !== 0); else { OUTFITS[outfitOf(look)](s, t); s.on(B.CHEST).tube(BLACK, KNIT, [[1.36, 0.085, 0.085], [1.45, 0.07, 0.078, 0, -0.004], [1.5, 0.07, 0.078]]); s.on(B.HEAD); HEADS[headOf(look)](s, t); BACKS[backOf(look)](s, t); }
  g = tight(s.build()); setFine(was); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.5);
  // Online kommen immer neue Leute vorbei: die ältesten Formen wieder freigeben. Wird eine noch benutzt, lädt sie einfach neu.
  if (cache.size >= 90) { const old = cache.keys().next().value!; cache.get(old)!.dispose(); cache.delete(old); }
  cache.set(key, g); return g;
}
/** Einzelner Helm, weiß: die Farbe kommt pro Instanz dazu */
export function looseHelmet() {
  const w = 0xffffff, t: Tint = { main: w, deep: w, pale: w, glow: w, skin: w }, s = new Skin().on(0); HEADS[0](s, t); const g = s.build(); g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); return tight(g).translate(0, -1.6, 0);
}
/** Kurze Waffen und das Messer: beide Hände am Griff */
export const short = (weapon: number) => MUZZLE[weapon] < 0.45 || !!WEAPONS[weapon].melee;
// ---- Bewegung ----
const v = () => new THREE.Vector3(), q = () => new THREE.Quaternion();
const e = new THREE.Euler(0, 0, 0, 'YXZ'), hipQ = q(), chestQ = q(), headQ = q(), gunQ = q(), tq = q(), basis = new THREE.Matrix4();
const hip = v(), chest = v(), gun = v(), S = v(), T = v(), E = v(), D = v(), P = v(), bx = v(), by = v(), bz = v(), pole = v();
const HOT = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 0.55, 0.08), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });
let flame: THREE.BufferGeometry | null = null;

/** Eisblock um Eingefrorene */
const CUBE = new THREE.BoxGeometry(1.05, 2, 1.05), ICY = new THREE.MeshLambertMaterial({ color: 0x9fe6ff, emissive: 0x2a6f8c, transparent: true, opacity: 0.5, depthWrite: false });
export class Figure {
  root = new THREE.Group(); tag: THREE.Sprite | null = null;
  readonly mesh: THREE.SkinnedMesh; readonly bones: THREE.Bone[]; readonly gun: THREE.Mesh; private fire: THREE.Mesh;
  private phase = Math.random() * 6; private weapon = -1; private kit = 0; private px = 0; private py = 0; private pz = 0; private vx = 0; private vz = 0; private vy = 0; private t = Math.random() * 9; private seen = false;
  private wRun = 0; private wAir = 0; private wCrouch = 0; private wSlide = 0; private hipYaw = 0; private fall = 0; private dip = 0; private was = true; private jolt = 0; private side = 1; private kick = 0; private flap = 0; private lean = 0;
  /** Getroffen: der Oberkörper zuckt kurz */
  hit(k: number) { this.jolt = Math.min(1, this.jolt * 0.5 + k); this.side = -this.side; }
  /** Waffe in der Hand */
  get armed() { return Math.max(0, this.weapon); }
  get speed() { return { x: this.vx, y: this.vy, z: this.vz }; }
  /** Die Figur gehört ab jetzt dem Ragdoll: Namensschild, Flammen und Eis weg */
  letGo() { this.tag?.removeFromParent(); this.tag = null; this.fire.visible = false; for (const o of [...this.root.children]) if ((o as THREE.Mesh).material === ICY) o.removeFromParent(); }
  /** So lange schon ausgeblendet. Die Gelenke stehen noch wie im letzten Bild davor */
  off = 9;
  get thing() { return !!this.prop; }
  /** Nächstes Bild steht die Figur woanders, ohne dorthin gelaufen zu sein */
  cut() { this.seen = false; }
  /** Rückstoß beim Schießen */
  shot() { this.kick = 1; }

  constructor(mat: THREE.Material, gunMat: THREE.Material, public color: number, shadow: boolean, public look = 0) {
    this.bones = REST.map(([x, y, z]) => { const b = new THREE.Bone(); b.position.set(x, y, z); return b; });
    this.mesh = new THREE.SkinnedMesh(geometry(color, look & 0xffff, isFine()), mat); this.mesh.add(...this.bones); this.mesh.bind(new THREE.Skeleton(this.bones, INVERSES), new THREE.Matrix4());
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.5);
    this.gun = new THREE.Mesh(gunGeometry(0), gunMat); this.gun.scale.setScalar(1.15);
    flame ??= new Parts().cyl(0xffffff, 0.004, 0.045, 0.3, 0.12, 0.09, 0.16, 1.15, 0, 0, 8).cyl(0xffffff, 0.004, 0.045, 0.3, -0.12, 0.09, 0.16, 1.15, 0, 0, 8).build();
    this.fire = new THREE.Mesh(flame, HOT); this.fire.visible = false;
    this.root.scale.setScalar(scaleOf(look)); this.bones[B.HEAD].scale.setScalar(skullOf(look));
    if (formOf(look) === Form.ICE) { const c = new THREE.Mesh(CUBE, ICY); c.position.y = 0.98; c.rotation.y = 0.3; this.root.add(c); }
    if (isMob(look)) { this.mob = true; this.gun.visible = false; this.tilt = (Math.random() - 0.5) * 0.5; }
    this.root.add(this.mesh, this.gun, this.fire);
    if (propOf(look) >= 0) { this.prop = new THREE.Mesh(propGeometry(propOf(look)), gunMat); this.mesh.visible = this.gun.visible = false; this.root.add(this.prop); }
    for (const o of this.prop ? [this.prop] : [this.mesh, this.gun]) { o.renderOrder = -3; o.castShadow = shadow; o.receiveShadow = shadow; if (shadow) o.layers.enable(MOVING); }
  }
  /** Abstand zur Kamera: weit weg genügt die einfache Form */
  detail(d: number) { if (!isFine()) return; const k = this.mob ? 0.55 : 1, near = this.near ? d < 20 * k : d < 17 * k; if (near !== this.near) { this.near = near; this.mesh.geometry = geometry(this.color, this.look & 0xffff, near); } }
  private prop: THREE.Mesh | null = null; private near = true; private mob = false; private strike = 0; private still = 0; private turned = false; private was2 = false; private tilt = 0;
  dispose() { this.root.removeFromParent(); this.mesh.skeleton.dispose(); }

  /** Zwei Knochen von S nach T, der Knick zeigt zu `pole` */
  private limb(up: number, low: number, l1: number, l2: number) {
    D.subVectors(T, S); const d = Math.min(l1 + l2 - 0.004, Math.max(0.08, D.length())); D.normalize(); const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    P.copy(pole).addScaledVector(D, -pole.dot(D)).normalize(); E.copy(S).addScaledVector(D, a).addScaledVector(P, h); T.copy(S).addScaledVector(D, d);
    this.aim(up, S, E); this.aim(low, E, T);
  }
  /** Knochen an a setzen, seine Länge zeigt nach b, seine Rückseite zu P */
  private aim(bone: number, a: THREE.Vector3, b: THREE.Vector3) {
    by.subVectors(a, b).normalize(); bz.copy(P).addScaledVector(by, -P.dot(by)).normalize(); bx.crossVectors(by, bz); this.bones[bone].quaternion.setFromRotationMatrix(basis.makeBasis(bx, by, bz)); this.bones[bone].position.copy(a);
  }

  /** Zombies greifen nach vorn. Beim Ausholen gehen die Arme hoch, danach schlagen sie herunter */
  private reach(r: RemoteState, dt: number, run: number) {
    if (this.was2 && !r.aim) this.strike = 1; this.was2 = r.aim; this.strike = Math.max(0, this.strike - dt * 3.2); this.kick += ((r.aim ? 1 : 0) - this.kick) * (1 - Math.exp(-dt * 9)) + dt * 9 * (r.aim ? 1 : 0); this.kick = Math.min(1, this.kick);
    const up = this.kick, hit = Math.sin(this.strike * Math.PI);
    for (let i = 0; i < 2; i++) {
      const m = i ? -1 : 1, sway = Math.sin(this.t * 2.1 + i * 2) * 0.05 + Math.sin(this.phase + i * Math.PI) * 0.09 * run;
      pole.set(m * 0.35, -1, 0.1); S.set(m * SX, SY - 1, 0).applyQuaternion(chestQ).add(chest);
      T.set(m * (0.2 + up * 0.17 - hit * 0.1), 0.38 + sway - i * 0.09 + up * 0.41 - hit * 0.45, -0.52 + up * 0.31).applyQuaternion(chestQ).add(chest); this.limb(B.ARM_R + i, B.FORE_R + i, ARM, FORE);
    }
  }

  update(r: RemoteState, dt: number) {
    const g = this.root; g.visible = r.alive; if (!r.alive) { this.seen = false; this.off += dt; return; } this.off = 0;
    if (!this.seen) { this.seen = true; this.px = r.x; this.py = r.y; this.pz = r.z; this.vx = this.vz = this.vy = 0; }
    dt = Math.max(dt, 0.001); this.t += dt;
    const ease = (k: number) => 1 - Math.exp(-dt * k), cx = Math.max(-20, Math.min(20, (r.x - this.px) / dt)), cz = Math.max(-20, Math.min(20, (r.z - this.pz) / dt)), cy = Math.max(-20, Math.min(20, (r.y - this.py) / dt)); this.px = r.x; this.py = r.y; this.pz = r.z;
    this.vx += (cx - this.vx) * ease(12); this.vz += (cz - this.vz) * ease(12);
    g.position.set(r.x, r.y, r.z); g.rotation.y = r.yaw;
    // Gegenstände drehen sich nur beim Laufen, sonst würde jeder Mausschwenk einen verraten
    if (this.prop) { if (!this.turned || Math.hypot(this.vx, this.vz) > 1) { this.still = r.yaw; this.turned = true; } g.rotation.y = this.still; return; }
    // Aufkommen federt in den Knien
    if (r.grounded && !this.was) this.dip = Math.min(1, Math.max(0, -this.vy) / 9); this.was = r.grounded; this.vy += (cy - this.vy) * ease(20); this.dip = Math.max(0, this.dip - dt * 4.5);
    const sin = Math.sin(r.yaw), cos = Math.cos(r.yaw), fwd = -(this.vx * sin + this.vz * cos), right = this.vx * cos - this.vz * sin, speed = Math.hypot(fwd, right);
    // Beine drehen sich in die Laufrichtung, rückwärts läuft der Schritt andersherum
    const size = this.mob ? this.root.scale.x : 1; let turn = speed > 0.6 ? Math.atan2(right, fwd) : 0, dir = 1; if (Math.abs(turn) > 1.75) { turn -= Math.sign(turn) * Math.PI; dir = -1; }
    this.hipYaw += (-turn * 0.8 - this.hipYaw) * ease(10); this.phase += dt * Math.min(speed, 13) * 1.5 * dir / size;
    const to = (on: boolean, now: number, k: number) => now + ((on ? 1 : 0) - now) * ease(k);
    this.wAir = to(!r.grounded && !r.sliding, this.wAir, 13); this.wSlide = to(r.sliding, this.wSlide, 14); this.wCrouch = to(r.crouched && !r.sliding, this.wCrouch, 15); this.wRun += (Math.min(1, speed / 6.5) - this.wRun) * ease(12); this.fall += (Math.max(-1, Math.min(1, -this.vy / 7)) - this.fall) * ease(9);
    this.lean += (r.lean - this.lean) * ease(20);
    const run = this.wRun, slide = this.wSlide, crouch = Math.max(this.wCrouch, this.dip * 0.45) * (1 - slide), air = this.wAir * (1 - slide), f = this.fall * 0.5 + 0.5, breath = Math.sin(this.t * 1.9) * (1 - run);

    // Winkel für Oberschenkel, Knie und Fuß
    const pose = (i: number) => {
      const s = Math.sin(this.phase + i * Math.PI), c = Math.cos(this.phase + i * Math.PI) * dir;
      let a = lerp(i ? 0.42 : -0.12, 0.2 + s * 0.8, run), k = lerp(i ? 0.4 : 0.3, 0.35 + Math.max(0, c) * 1.35, run), ft = lerp(0, s < 0 ? s * 0.75 : s * 0.3, run);
      a = lerp(a, 1.75 - i * 0.3 + s * 0.3 * run, crouch); k = lerp(k, 2.3 + (i ? 0.1 : 0) + Math.max(0, c) * 0.2 * run, crouch); ft = lerp(ft, i ? -0.5 : 0, crouch);
      a = lerp(a, i ? lerp(-0.45, 0.15, f) : lerp(1.15, 0.6, f), air); k = lerp(k, i ? lerp(1.0, 0.45, f) : lerp(1.55, 0.75, f), air); ft = lerp(ft, -0.45, air);
      return [lerp(a, i ? 1.6 : 1.33, slide), lerp(k, i ? 2.15 : 0.12, slide), lerp(ft, i ? -0.2 : 1.35, slide)];
    };
    const l = [pose(0), pose(1)], drop = Math.max(...l.map(([a, k]) => 0.02 + THIGH * Math.cos(a) + SHIN * Math.cos(a - k))) + ANKLE;
    const lean = lerp(lerp(lerp(-0.04, -0.2 * Math.max(-0.4, Math.min(1, fwd / 7)), run), -0.55, crouch), 0.5, slide) - air * 0.1, roll = lerp(-right * 0.012, 0.1, slide) - this.lean * 0.22;
    // Im vollen Schritt fliegen beide Füße kurz, statt dass der ganze Körper absackt
    const stand = lerp(drop, Math.max(drop, 0.83), Math.max(run * 0.9, air) * (1 - crouch) * (1 - slide));
    hip.set(this.lean * 0.22, stand + Math.abs(Math.cos(this.phase)) * 0.03 * run * (1 - crouch) * (1 - air) * (1 - slide), slide * 0.1 + crouch * 0.12);
    hipQ.setFromEuler(e.set(lean * 0.35, this.hipYaw * (1 - slide), roll)); this.bones[B.HIP].position.copy(hip); this.bones[B.HIP].quaternion.copy(hipQ);
    for (let i = 0; i < 2; i++) {
      const [a, k, ft] = l[i], m = i ? -1 : 1, spread = m * (0.17 * (1 - run) + crouch * 0.28 + slide * 0.12);
      S.set(m * LX, -0.02, 0).applyQuaternion(hipQ).add(hip); this.bones[B.LEG_R + i].position.copy(S);
      const bone = (b: number, x: number) => this.bones[b].quaternion.setFromEuler(e.set(x, this.hipYaw * (1 - slide) - spread, m * (0.03 + 0.09 * (1 - run) * (1 - crouch))));
      bone(B.LEG_R + i, a); S.add(D.set(0, -THIGH, 0).applyQuaternion(this.bones[B.LEG_R + i].quaternion)); this.bones[B.SHIN_R + i].position.copy(S);
      bone(B.SHIN_R + i, a - k); S.add(D.set(0, -SHIN, 0).applyQuaternion(this.bones[B.SHIN_R + i].quaternion)); this.bones[B.FOOT_R + i].position.copy(S); bone(B.FOOT_R + i, ft);
    }

    if (this.jolt > 0) this.jolt = Math.max(0, this.jolt - dt * 6); this.kick = Math.max(0, this.kick - dt * 9);
    const shake = Math.sin(this.jolt * 9) * this.jolt * 0.2 * this.side, twist = -0.42 + Math.sin(this.phase) * 0.09 * run;
    chestQ.setFromEuler(e.set(lean + r.pitch * 0.35 + this.kick * 0.04 + this.jolt * 0.1, twist, roll + shake - this.lean * 0.32)); chest.set(0, 0.1, 0).applyQuaternion(hipQ).add(hip);
    if (this.mob) chestQ.setFromEuler(e.set(lean - 0.12 + this.jolt * 0.25 - this.strike * 0.35, Math.sin(this.phase) * 0.22 * run, roll + shake + Math.sin(this.phase) * 0.09 * run + Math.sin(this.t * 1.3) * 0.03));
    this.bones[B.CHEST].position.copy(chest); this.bones[B.CHEST].quaternion.copy(chestQ);
    this.bones[B.HEAD].position.set(0, NECK - 1 + breath * 0.003, 0).applyQuaternion(chestQ).add(chest); headQ.setFromEuler(e.set(r.pitch * 0.75 + lerp(0, 0.12, crouch), -0.05, shake * 0.6 - 0.05 + this.tilt)); this.bones[B.HEAD].quaternion.copy(headQ);

    if (this.mob) { this.reach(r, dt, run); return; }

    // Waffe vor der rechten Schulter, beim Zielen näher am Auge
    gunQ.setFromEuler(e.set(r.pitch + this.kick * 0.07 - run * 0.06 * (r.aim ? 0 : 1), 0.02, roll * 0.5)); const len = MUZZLE[r.weapon], small = short(r.weapon);
    gun.set(0.13, 0.33, 0).applyQuaternion(chestQ).add(chest); D.set(small ? -0.04 : 0, (r.aim ? 0.0 : -0.09) + breath * 0.004 + Math.sin(this.phase * 2) * 0.012 * run, (small ? -0.38 : -0.31) + this.kick * 0.05).applyQuaternion(gunQ); gun.add(D);
    this.gun.position.copy(gun); this.gun.quaternion.copy(gunQ);
    if (this.weapon !== r.weapon || this.kit !== r.kit) { this.weapon = r.weapon; this.kit = r.kit; this.gun.geometry = gunGeometry(r.weapon, kitShapes(r.weapon, r.kit)); }
    // Hände: rechts am Griff, links unter dem Lauf oder bei kurzen Waffen an der anderen Hand
    pole.set(0.75, -0.7, 0.35); S.set(SX, SY - 1, 0).applyQuaternion(chestQ).add(chest); T.set(0.012, -0.06, 0.075).applyQuaternion(gunQ).add(gun); this.limb(B.ARM_R, B.FORE_R, ARM, FORE);
    pole.set(-0.6, -0.85, 0.1); S.set(-SX, SY - 1, 0).applyQuaternion(chestQ).add(chest); if (small) T.set(-0.05, -0.09, 0.045); else T.set(-0.03, -0.014, -Math.min(0.36, len * 0.48)); T.applyQuaternion(gunQ).add(gun); this.limb(B.ARM_L, B.FORE_L, ARM, FORE);

    // Flügel klappen in der Luft auf
    this.flap += (Math.max(air, slide * 0.4, r.hot ? 0.8 : 0) - this.flap) * ease(9); const w = this.flap * (0.95 + Math.sin(this.t * 13) * 0.12 * air) + 0.06 + breath * 0.02;
    for (let i = 0; i < 2; i++) { const b = this.bones[B.FLAP_R + i], m = i ? -1 : 1; b.position.set(m * 0.09, 0.28, 0.17).applyQuaternion(chestQ).add(chest); b.quaternion.copy(chestQ).multiply(tq.setFromEuler(e.set(0, -m * this.flap * 0.25, m * w))); }
    this.fire.visible = r.hot; if (r.hot) this.fire.scale.set(1, 1, 0.8 + Math.random() * 0.5);
  }
}
