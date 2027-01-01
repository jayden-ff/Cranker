import * as THREE from 'three';
import { rng } from '../../shared/math';
import { LEVERS, Step, type StoryMap, type StoryState } from '../../shared/story';
import { Parts, tight } from './geo';

const DARK = 0x23272b, STEEL = 0x5a636a, YELLOW = 0xe8b23a, RED = 0xc8371f, BRASS = 0xc9962f, WOOD = 0x9a6638, CREAM = 0xf3ead6;
interface Bulb { x: number; y: number; z: number; s: number; /** Farbe muss man genau erkennen, also ohne Überstrahlen */ pure: boolean; color: (s: StoryState, t: number) => number }
const OFF = 0x1a1d20, black = 0;

/** Felsbrocken: ein Würfelkörper mit eingedrückten Ecken */
function rock(r: number, seed: number) {
  const g = new THREE.IcosahedronGeometry(r, 1), p = g.getAttribute('position'), rnd = rng(seed), memo = new Map<string, number>();
  for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((n) => n.toFixed(2)).join(); let f = memo.get(k); if (!f) memo.set(k, (f = 0.72 + rnd() * 0.4)); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f); }
  g.computeVertexNormals(); return g;
}
function gate(look: string, w: number, h: number) {
  const p = new Parts();
  if (look === 'geroell') { const r = rng(5); for (let i = 0; i < 46; i++) { const s = 0.5 + r() * 0.75; p.add(rock(s, i + 1), [0x8d6f5c, 0x75594a, 0x9c7d68][i % 3], (r() - 0.5) * (w - 0.6), 0.3 + (i / 46) * (h - 0.7), (r() - 0.5) * 1.1, r() * 6, r() * 6); } p.box(WOOD, 0.3, 4.6, 0.3, -1.1, 2, 0.75, 0.2, 0, 0.5).box(WOOD, 0.3, 3.8, 0.3, 1.2, 1.7, 0.8, 0.15, 0, -0.7); return p.build(); }
  if (look === 'fels') { const r = rng(9); p.add(new THREE.BoxGeometry(w, h, 1), 0x85695a, 0, h / 2, 0); for (let i = 0; i < 26; i++) p.add(rock(0.45 + r() * 0.5, i + 60), [0x8d6f5c, 0x7d6251][i % 2], (r() - 0.5) * (w - 0.7), 0.4 + r() * (h - 0.8), (r() < 0.5 ? -1 : 1) * 0.42, r() * 6, r() * 6); return p.build(); }
  const main = look === 'stahl' ? 0x3d6a86 : 0x77848a, n = 9;
  // Rolltor aus Lamellen, unten ein Warnstreifen
  for (let i = 0; i < n; i++) p.box(i % 2 ? main : new THREE.Color(main).multiplyScalar(0.8).getHex(), w, h / n - 0.03, 0.5 + (i % 2) * 0.08, 0, (i + 0.5) * h / n, 0);
  for (let i = 0; i < 10; i++) for (const s of [-1, 1]) p.add(new THREE.BoxGeometry(w / 10, 0.42, 0.05), i % 2 ? DARK : YELLOW, (i - 4.5) * w / 10, 0.24, s * 0.31);
  for (const s of [-1, 1]) { p.box(STEEL, 0.22, h, 0.72, s * (w / 2 - 0.11), h / 2, 0); for (const k of [-1, 1]) p.box(BRASS, 0.7, 0.12, 0.14, k * 0.5, 1.15, s * 0.36); }
  return tight(p.build());
}
function plate(title: string, sub: string) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 192; const q = c.getContext('2d')!; q.fillStyle = '#14181b'; q.fillRect(0, 0, 512, 192); q.strokeStyle = '#e8b23a'; q.lineWidth = 8; q.strokeRect(8, 8, 496, 176);
  q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillStyle = '#f3ead6'; q.font = '44px "Bowlby One", sans-serif'; q.fillText(title, 256, 66, 460); q.fillStyle = '#ffc23a'; q.font = '46px "Bowlby One", sans-serif'; q.fillText(sub, 256, 130, 460);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshBasicMaterial({ map: t });
}

/** Alles, was sich in der Zombie-Story bewegt oder leuchtet: Tore, Hebel, Sicherungen, Boss-Schild, fallende Felsen */
export class StoryProps {
  group = new THREE.Group(); private gates: { o: THREE.Group; k: number; look: string; h: number }[]; private arms: THREE.Mesh[] = []; private fuses = new Map<number, THREE.Mesh>(); private bulbs: Bulb[] = []; private bulb: THREE.InstancedMesh;
  private tnt: THREE.Mesh; private placed: THREE.Mesh; private gold: THREE.Mesh; private shield: THREE.Mesh; private rings: { ring: THREE.Mesh; disc: THREE.Mesh; rock: THREE.Mesh | null; t: number; y: number }[] = []; private t = 0; private fresh = true;
  private rockGeo = rock(1.15, 3); private m = new THREE.Matrix4(); private c = new THREE.Color(); private ringMat = new THREE.MeshBasicMaterial({ color: 0xff3a1e, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }); private discMat = new THREE.MeshBasicMaterial({ color: 0xff3a1e, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
  /** ein Tor hat sich bewegt: Mitte und Größe, damit der Schatten nachkommt */ onMove: (x: number, y: number, z: number, r: number) => void = () => {};

  constructor(private map: StoryMap, private mat: THREE.Material, shadow: boolean, private bright: number) {
    const still = new Parts(), mesh = (g: THREE.BufferGeometry, cast = shadow) => { const o = new THREE.Mesh(g, mat); o.castShadow = cast; o.receiveShadow = shadow; this.group.add(o); return o; };
    const signs = new Map<string, THREE.Material>();
    this.gates = map.doors.map((d) => {
      const o = new THREE.Group(), long = Math.max(d.w, d.d), door = mesh(gate(d.look, long, d.h)); o.add(door); o.position.set(d.x, 0, d.z); o.rotation.y = d.w < d.d ? Math.PI / 2 : 0;
      if (d.look === 'tor' || d.look === 'stahl') { const sub = d.cost ? `${d.cost} Punkte` : 'Kein Zutritt', key = d.name + sub; if (!signs.has(key)) signs.set(key, plate(d.name, sub)); for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.9), signs.get(key)); p.position.set(0, 2.5, s * 0.37); p.rotation.y = s < 0 ? Math.PI : 0; o.add(p); } }
      this.group.add(o); return { o, k: 0, look: d.look, h: d.h };
    });
    const glow = (x: number, y: number, z: number, s: number, color: Bulb['color'], pure = false) => this.bulbs.push({ x, y, z, s, pure, color });
    map.spots.forEach((p, i) => {
      const a = p.rot * Math.PI / 2, co = Math.cos(a), si = Math.sin(a), { x, y, z } = p, at = (q: number, o: number): [number, number] => [x + co * q + si * o, z - si * q + co * o];
      const put = (c: number, w: number, h: number, d: number, q: number, yy: number, o: number, rz = 0) => { const [px, pz] = at(q, o); still.box(c, w, h, d, px, y + yy, pz, 0, a, rz); };
      if (p.kind === 'sicherung') {
        const f = new Parts().cyl(CREAM, 0.12, 0.12, 0.4, 0, 0, 0, 0, 0, 0, 16); for (const k of [-1, 1]) f.cyl(BRASS, 0.135, 0.135, 0.12, 0, k * 0.24, 0, 0, 0, 0, 16).cyl(BRASS, 0.04, 0.04, 0.12, 0, k * 0.35, 0, 0, 0, 0, 8); f.cyl(0xff7a1e, 0.124, 0.124, 0.06, 0, 0, 0, 0, 0, 0, 16);
        const o = mesh(f.build()); o.position.set(x, y + 0.65, z); o.visible = false; this.fuses.set(i, o);
      } else if (p.kind === 'kasten') {
        put(STEEL, 1.7, 1.5, 0.35, 0, 1.6, 0); put(DARK, 1.45, 1, 0.08, 0, 1.6, 0.17); put(YELLOW, 1.7, 0.16, 0.38, 0, 2.38, 0.01); put(DARK, 0.12, 2, 0.12, 0, 3.3, -0.05);
        for (let n = 0; n < 3; n++) { put(CREAM, 0.16, 0.5, 0.12, (n - 1) * 0.42, 1.55, 0.24); const [gx, gz] = at((n - 1) * 0.42, 0.24); glow(gx, 2.0, gz, 0.07, (s) => (s.step > 0 ? 0x3cff6a : s.got >> n & 1 ? 0xffc23a : 0xff2a1a)); }
      } else if (p.kind === 'hebel') {
        put(STEEL, 0.75, 1.1, 0.3, 0, 1.25, 0); put(LEVERS[p.n].color, 0.85, 0.2, 0.34, 0, 1.85, 0); put(DARK, 0.16, 0.7, 0.06, 0, 1.2, 0.17);
        const arm = mesh(new Parts().cyl(STEEL, 0.04, 0.04, 0.55, 0, 0.27, 0, 0, 0, 0, 10).add(new THREE.SphereGeometry(0.1, 14, 10), LEVERS[p.n].color, 0, 0.58, 0).build()), [ax, az] = at(0, 0.2); arm.position.set(ax, 1.2, az); arm.rotation.order = 'YXZ'; arm.rotation.y = a; arm.userData.n = p.n; this.arms.push(arm);
        const [gx, gz] = at(0, 0.17); glow(gx, 2.05, gz, 0.11, (s, t) => (s.step === Step.LEVERS ? (s.code.indexOf(p.n) < s.right ? 0x3cff6a : Math.sin(t * 5) > 0 ? LEVERS[p.n].color : OFF) : s.step > Step.LEVERS ? 0x3cff6a : OFF), true);
      } else if (p.kind === 'tafel') {
        put(WOOD, 3, 1.3, 0.16, 0, 2.2, 0); put(DARK, 2.8, 1.1, 0.08, 0, 2.2, 0.08); for (const k of [-1, 1]) put(WOOD, 0.16, 2.9, 0.16, k * 1.4, 1.45, 0);
        // Die Lampen gehen der Reihe nach an, dann kurz Pause
        for (let n = 0; n < 4; n++) { const [gx, gz] = at((n - 1.5) * 0.66, 0.16); glow(gx, 2.2, gz, 0.22, (s, t) => (s.step === Step.LEVERS && (t * 1.6) % 6 > n ? LEVERS[s.code[n]].color : OFF), true); }
      } else if (p.kind === 'upgrade') {
        put(0x2f5f7a, 1.3, 2.3, 0.85, 0, 1.15, 0); put(DARK, 1, 1.05, 0.06, 0, 1.55, 0.43); put(YELLOW, 1.36, 0.32, 0.9, 0, 2.35, 0); put(DARK, 0.7, 0.24, 0.06, 0, 0.5, 0.43); for (let k = 0; k < 6; k++) put([RED, YELLOW, 0x4f9a5e][k % 3], 0.22, 0.32, 0.08, (k % 3 - 1) * 0.3, 1.35 + Math.floor(k / 3) * 0.45, 0.45);
        for (const k of [-1, 0, 1]) { const [gx, gz] = at(k * 0.4, 0.45); glow(gx, y + 2.35, gz, 0.09, (s, t) => (Math.sin(t * 4 + k * 2) > 0 ? 0x58d8ff : 0x174a5c)); }
      } else if (p.kind === 'waffen') {
        put(0x57623f, 2.1, 0.75, 0.95, 0, 0.38, 0); put(0x6a774c, 2.16, 0.18, 1.0, 0, 0.82, 0); for (const k of [-0.7, 0.7]) put(DARK, 0.14, 0.95, 1.04, k, 0.46, 0); put(CREAM, 0.7, 0.3, 0.04, 0, 0.42, 0.5); const [gx, gz] = at(0, 0.52); glow(gx, y + 0.82, gz, 0.07, (s, t) => (Math.sin(t * 3) > -0.4 ? 0xffc23a : 0x5a4010));
      } else if (p.kind === 'sirene') {
        still.cyl(STEEL, 0.09, 0.14, 2.6, x, 1.3, z, 0, 0, 0, 14).cyl(DARK, 0.5, 0.6, 0.2, x, 0.1, z, 0, 0, 0, 18).box(RED, 0.5, 0.6, 0.35, x, 1.35, z); for (const k of [-1, 1]) still.cyl(YELLOW, 0.32, 0.1, 0.5, x + k * 0.35, 2.6, z, 0, 0, -k * Math.PI / 2, 18);
        glow(x, 2.95, z, 0.17, (s, t) => (s.step === Step.SIREN || s.step === Step.BOSS ? (Math.sin(t * 7) > 0 ? 0xff2a1a : 0x4a0c06) : OFF));
      } else if (p.kind === 'strom') {
        put(0x4a565e, 1.3, 2, 0.7, 0, 1, 0); put(YELLOW, 1.1, 0.14, 0.72, 0, 1.75, 0.01); put(DARK, 1, 1.2, 0.05, 0, 0.95, 0.36); put(RED, 0.16, 0.6, 0.2, 0.3, 1, 0.42); for (const k of [-0.35, 0, 0.35]) { const [cx, cz] = at(k, 0); still.cyl(CREAM, 0.07, 0.1, 0.35, cx, y + 2.15, cz, 0, 0, 0, 10); }
        const [gx, gz] = at(-0.2, 0.4); glow(gx, y + 1.25, gz, 0.15, (s, t) => (s.step === Step.BOSS && s.shield && !(s.off >> p.n & 1) ? (Math.sin(t * 12) > -0.3 ? 0x5ac8ff : 0x1a4a6a) : OFF));
      } else if (p.kind === 'lampe') {
        still.cyl(BRASS, 0.13, 0.16, 0.1, x, y + 0.05, z, 0, 0, 0, 14).cyl(BRASS, 0.05, 0.13, 0.12, x, y + 0.42, z, 0, 0, 0, 14).add(new THREE.TorusGeometry(0.1, 0.015, 6, 16), BRASS, x, y + 0.56, z); for (let k = 0; k < 4; k++) { const w = k * Math.PI / 2; still.cyl(BRASS, 0.012, 0.012, 0.3, x + Math.sin(w) * 0.12, y + 0.24, z + Math.cos(w) * 0.12, 0, 0, 0, 6); }
        glow(x, y + 0.23, z, 0.1, (s, t) => (s.lamps >> p.n & 1 ? 0x3aa0ff : Math.sin(t * 1.4 + p.n) > 0.86 ? 0x1c4a78 : 0x101820));
      }
    });
    const find = (k: string) => map.spots.find((p) => p.kind === k)!, bundle = () => { const p = new Parts(); for (let i = 0; i < 7; i++) { const a = i / 6 * 6.283, r = i < 6 ? 0.13 : 0; p.cyl(RED, 0.065, 0.065, 0.5, Math.cos(a) * r, 0.25, Math.sin(a) * r, 0, 0, 0, 12).cyl(DARK, 0.015, 0.015, 0.14, Math.cos(a) * r * 0.6, 0.56, Math.sin(a) * r * 0.6, 0, 0, 0, 6); } return p.cyl(DARK, 0.21, 0.21, 0.07, 0, 0.16, 0, 0, 0, 0, 18).cyl(DARK, 0.21, 0.21, 0.07, 0, 0.36, 0, 0, 0, 0, 18).build(); };
    const d = find('dynamit'); this.tnt = mesh(bundle()); this.tnt.position.set(d.x, d.y, d.z); this.tnt.scale.setScalar(1.5); const g = find('geroell'); this.placed = mesh(bundle()); this.placed.position.set(g.x, 0, g.z - 0.3); this.placed.scale.setScalar(1.6);
    glow(g.x, 1, g.z - 0.3, 0.1, (s, t) => (s.step === Step.BURN ? (Math.sin(t * 40) > 0 ? 0xffe08a : 0xff7a1e) : black));
    const c = find('schatz'), heap = new Parts(), r = rng(12); for (let i = 0; i < 90; i++) { const a = r() * 6.283, q = Math.sqrt(r()) * 1.3; heap.add(new THREE.BoxGeometry(0.34, 0.12, 0.17), i % 3 ? BRASS : YELLOW, Math.cos(a) * q, 0.06 + (1.3 - q) * 0.55 * r(), Math.sin(a) * q * 0.6, 0, r() * 6); } this.gold = mesh(heap.build()); this.gold.position.set(c.x, c.y, c.z);
    mesh(still.build());
    this.bulb = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshBasicMaterial(), this.bulbs.length); this.bulb.frustumCulled = false; this.bulbs.forEach((b, i) => { this.bulb.setMatrixAt(i, this.m.makeScale(b.s, b.s, b.s).setPosition(b.x, b.y, b.z)); this.bulb.setColorAt(i, this.c.set(OFF)); }); this.group.add(this.bulb);
    this.shield = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x4ab8ff).multiplyScalar(bright), wireframe: true, transparent: true, opacity: 0.9, depthWrite: false })); this.shield.add(new THREE.Mesh(new THREE.SphereGeometry(0.98, 28, 20), new THREE.MeshBasicMaterial({ color: 0x2f9cff, transparent: true, opacity: 0.24, depthWrite: false, blending: THREE.AdditiveBlending }))); this.shield.visible = false; this.group.add(this.shield);
    for (let i = 0; i < 16; i++) { const ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48), this.ringMat), disc = new THREE.Mesh(new THREE.CircleGeometry(1, 40), this.discMat), stone = mesh(this.rockGeo, false); for (const o of [ring, disc]) { o.rotation.x = -Math.PI / 2; o.visible = false; this.group.add(o); } stone.visible = false; this.rings.push({ ring, disc, rock: stone, t: 0, y: 0 }); }
  }

  /** Warnring am Boden. Bei Steinen fällt gleich einer hinterher */
  mark(x: number, y: number, z: number, r: number, falls: boolean) {
    const o = this.rings.find((q) => q.t <= 0); if (!o) return; o.t = 1.25; o.y = y; for (const q of [o.ring, o.disc]) { q.visible = true; q.position.set(x, y + 0.06, z); } o.ring.scale.setScalar(r); o.disc.scale.setScalar(0.01); o.disc.userData.r = r; o.rock!.visible = falls; o.rock!.position.set(x, y + 20, z); o.rock!.rotation.set(x, z, 0);
  }
  update(dt: number, s: StoryState | undefined, boss: { x: number; y: number; z: number } | null) {
    this.t += dt; if (!s) return; const t = this.t;
    this.gates.forEach((g, i) => {
      const goal = s.doors >> i & 1; if (this.fresh) g.k = goal; else if (g.k === goal) return; else { g.k += Math.sign(goal - g.k) * Math.min(Math.abs(goal - g.k), dt * (g.look === 'geroell' ? 20 : 0.75)); this.onMove(g.o.position.x, 2.5, g.o.position.z, 4); }
      const e = g.k * g.k * (3 - 2 * g.k); g.o.position.y = g.look === 'fels' ? -e * (g.h + 0.3) : g.look === 'geroell' ? 0 : e * (g.h - 0.25); g.o.visible = g.look === 'geroell' || g.look === 'fels' ? g.k < 1 : true;
    }); this.fresh = false;
    for (const a of this.arms) { const n = a.userData.n as number, on = s.step > Step.LEVERS || (s.step === Step.LEVERS && s.code.indexOf(n) < s.right); a.rotation.x += ((on ? 2.3 : 0.75) - a.rotation.x) * Math.min(1, dt * 9); }
    for (const [i, o] of this.fuses) { const n = s.fuses.indexOf(i); o.visible = n >= 0 && !(s.got >> n & 1); if (o.visible) { o.rotation.set(0.35, t * 1.8, 0); o.position.y = this.map.spots[i].y + 0.65 + Math.sin(t * 2.4) * 0.07; } }
    this.tnt.visible = s.step <= Step.FETCH; this.placed.visible = s.step === Step.BURN; this.gold.visible = !s.loot;
    this.bulbs.forEach((b, i) => { const c = b.color(s, t); this.c.set(c); if (c !== OFF && !b.pure) this.c.multiplyScalar(this.bright); this.bulb.setColorAt(i, this.c); }); this.bulb.instanceColor!.needsUpdate = true;
    this.shield.visible = s.shield && !!boss; if (boss) { this.shield.position.set(boss.x, boss.y + 2.3, boss.z); this.shield.scale.set(2.3, 2.9, 2.3).multiplyScalar(1 + Math.sin(t * 6) * 0.03); this.shield.rotation.y = t * 0.8; }
    for (const o of this.rings) if (o.t > 0) { o.t -= dt; const k = 1 - Math.max(0, o.t) / 1.25; o.disc.scale.setScalar(o.disc.userData.r * k); o.rock!.position.y = o.y + 0.6 + 22 * (1 - k * k); o.rock!.rotation.x += dt * 4; if (o.t <= 0) o.ring.visible = o.disc.visible = o.rock!.visible = false; }
  }
  /** Alle Ringe weg, neue Runde */
  reset() { this.fresh = true; for (const o of this.rings) { o.t = 0; o.ring.visible = o.disc.visible = o.rock!.visible = false; } }
}
