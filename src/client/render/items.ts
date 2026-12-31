import * as THREE from 'three';
import { GOLD, MODES } from '../../shared/modes';
import { Parts } from './geo';

export interface Shown { kind: number; x: number; y: number; z: number; s: number }
const MAX = 64;

/** Marken und Krone, liegend oder getragen. Ein Draw-Call pro Art, egal wie viele es sind. */
export class Items {
  group = new THREE.Group();
  private drones: THREE.InstancedMesh; private ducks: THREE.InstancedMesh; private packs: THREE.InstancedMesh[]; private tags: THREE.InstancedMesh; private crowns: THREE.InstancedMesh; private bombs: THREE.InstancedMesh; private flags: THREE.InstancedMesh; private t = 0;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private up = new THREE.Vector3(0, 1, 0); private colors = MODES.marken.sides.map((c) => new THREE.Color(c.color));

  constructor() {
    const white = 0xffffff, dim = 0x8f8f8f;
    // Erkennungsmarke: abgerundetes Schild mit Öse und eingeprägten Zeilen
    const X = Math.PI / 2, tag = new Parts().cyl(white, 0.2, 0.2, 0.06, 0, 0.16, 0, X, 0, 0, 18).box(white, 0.4, 0.34, 0.06, 0, 0.33, 0).cyl(white, 0.2, 0.2, 0.06, 0, 0.5, 0, X, 0, 0, 18).add(new THREE.TorusGeometry(0.075, 0.02, 6, 14), dim, 0, 0.75, 0);
    for (const y of [0.22, 0.33, 0.44]) tag.box(dim, 0.24, 0.04, 0.08, 0, y, 0);
    const crown = new Parts().cyl(white, 0.27, 0.25, 0.16, 0, 0.12, 0, 0, 0, 0, 20).cyl(dim, 0.285, 0.285, 0.05, 0, 0.05, 0, 0, 0, 0, 20);
    for (let i = 0; i < 6; i++) { const w = i / 6 * Math.PI * 2; crown.add(new THREE.ConeGeometry(0.1, 0.26, 4), white, Math.sin(w) * 0.2, 0.31, Math.cos(w) * 0.2, 0, w, 0).add(new THREE.SphereGeometry(0.045, 8, 6), white, Math.sin(w) * 0.2, 0.45, Math.cos(w) * 0.2); }
    const make = (g: THREE.BufferGeometry, color: number) => { const o = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color, vertexColors: true, emissive: color, emissiveIntensity: 0.35 }), MAX); o.count = 0; o.frustumCulled = false; this.group.add(o); return o; };
    this.tags = make(tag.build(), 0xffffff); (this.tags.material as THREE.MeshLambertMaterial).emissive.set(0x333333); this.crowns = make(crown.build(), GOLD);
    // Drohne: Kugel mit leuchtendem Auge und drei Rotorringen
    const drone = new Parts().add(new THREE.SphereGeometry(0.3, 16, 12), white, 0, 0, 0, 0, 0, 0, 1, 0.75, 1).add(new THREE.SphereGeometry(0.13, 12, 8), 0x3ad0ff, 0, 0, -0.24).cyl(0x23262d, 0.32, 0.32, 0.05, 0, 0, 0, 0, 0, 0, 20);
    for (let i = 0; i < 3; i++) { const w = i / 3 * Math.PI * 2; drone.add(new THREE.TorusGeometry(0.17, 0.03, 6, 16), 0x23262d, Math.sin(w) * 0.5, 0.08, Math.cos(w) * 0.5, X, 0, 0).box(dim, 0.05, 0.04, 0.3, Math.sin(w) * 0.32, 0.05, Math.cos(w) * 0.32, 0, w, 0); }
    this.drones = make(drone.build(), 0xffffff); (this.drones.material as THREE.MeshLambertMaterial).emissive.set(0x30363c);
    // Bombe: schwarze Kugel mit rotem Band, Zündkappe und glühender Schnur
    const bomb = new Parts().add(new THREE.SphereGeometry(0.3, 20, 14), 0x1d1f24, 0, 0, 0).cyl(0xff3b2a, 0.306, 0.306, 0.07, 0, 0, 0, 0, 0, 0, 24).cyl(0x6b6f78, 0.09, 0.11, 0.09, 0, 0.31, 0, 0, 0, 0, 14).cyl(0xd9c08a, 0.02, 0.02, 0.17, 0.03, 0.42, 0, 0, 0, -0.35, 8).add(new THREE.SphereGeometry(0.055, 10, 8), 0xffc23a, 0.07, 0.52, 0);
    this.bombs = make(bomb.build(), 0xffffff); (this.bombs.material as THREE.MeshLambertMaterial).emissive.set(0x3a1a12);
    // Flagge: Stange mit Fuß, das Tuch in Teamfarbe
    const flag = new Parts().cyl(0x3a3f45, 0.035, 0.035, 2.3, 0, 1.15, 0, 0, 0, 0, 10).add(new THREE.SphereGeometry(0.07, 10, 8), 0x3a3f45, 0, 2.33, 0).cyl(0x3a3f45, 0.2, 0.26, 0.08, 0, 0.04, 0, 0, 0, 0, 16);
    for (let i = 0; i < 9; i++) flag.box(white, 0.125, 0.66, 0.035, 0.09 + i * 0.12, 1.9, Math.sin(i * 0.9) * 0.05, 0, -Math.cos(i * 0.9) * 0.35, 0);
    this.flags = make(flag.build(), 0xffffff); (this.flags.material as THREE.MeshLambertMaterial).emissive.set(0x222222); for (let i = 0; i < 4; i++) this.flags.setColorAt(i, this.colors[0]);
    // Goldene Ente: Bauch, Kopf, Schnabel, Flügel, Bürzel
    const Y = 0xffc92e, sp = (r: number) => new THREE.SphereGeometry(r, 14, 10), duck = new Parts().add(sp(0.26), Y, 0, 0.2, 0.02, 0, 0, 0, 0.9, 0.78, 1.15).add(sp(0.17), Y, 0, 0.5, -0.14).add(sp(0.09), 0xff7a1a, 0, 0.47, -0.31, 0, 0, 0, 1, 0.38, 1).add(new THREE.ConeGeometry(0.1, 0.22, 8), Y, 0, 0.32, 0.31, 0.9);
    for (const k of [-1, 1]) duck.add(sp(0.15), 0xffb414, k * 0.2, 0.24, 0.05, 0, 0, 0, 0.45, 0.6, 1.1).add(sp(0.03), 0x1a1a1a, k * 0.1, 0.55, -0.26);
    this.ducks = make(duck.build(), 0xffffff); (this.ducks.material as THREE.MeshLambertMaterial).emissive.set(0x5a4000);
    // Extras: Verbandskasten, Doppelpfeil für doppelten Schaden, Batterie
    const heal = new Parts().box(0xf4f6f8, 0.56, 0.4, 0.26, 0, 0.2, 0).box(0x2fd06a, 0.3, 0.1, 0.28, 0, 0.2, 0).box(0x2fd06a, 0.1, 0.3, 0.28, 0, 0.2, 0).box(0x8f8f8f, 0.2, 0.05, 0.08, 0, 0.44, 0);
    const power = new Parts(); for (const y of [0.1, 0.36]) for (const k of [-1, 1]) power.box(0xff3b4a, 0.36, 0.13, 0.14, k * 0.12, y, 0, 0, 0, -k * 0.75);
    const cell = new Parts().cyl(0x2b3440, 0.17, 0.17, 0.44, 0, 0.22, 0, 0, 0, 0, 18).cyl(0x38d6ff, 0.18, 0.18, 0.22, 0, 0.22, 0, 0, 0, 0, 18).cyl(0xd0d6dc, 0.07, 0.07, 0.08, 0, 0.48, 0, 0, 0, 0, 12);
    this.packs = [heal, power, cell].map((g, i) => { const o = make(g.build(), 0xffffff); (o.material as THREE.MeshLambertMaterial).emissive.set([0x24402e, 0x5a1016, 0x12404c][i]); return o; });
    for (let i = 0; i < MAX; i++) this.tags.setColorAt(i, this.colors[0]);
  }

  update(dt: number, list: Shown[]) {
    this.t += dt; let k = 0, f = 0, n = 0, b = 0, e = 0, w = 0; const c = [0, 0, 0];
    for (const o of list) {
      if (o.kind >= 20) { if (w < 4) { this.flags.setMatrixAt(w, this.m.compose(this.p.set(o.x, o.y, o.z), this.q.setFromAxisAngle(this.up, Math.sin(this.t * 1.3) * 0.25), this.s.setScalar(o.s))); this.flags.setColorAt(w++, this.colors[o.kind - 20]); } continue; }
      if (o.kind === 4) { if (b < MAX) this.bombs.setMatrixAt(b++, this.m.compose(this.p.set(o.x, o.y, o.z), this.q.setFromAxisAngle(this.up, this.t * 3), this.s.setScalar(o.s * (1 + Math.sin(this.t * 11) * 0.09)))); continue; }
      const gold = o.kind === 2, fly = o.kind === 3, duck = o.kind === 5, pack = o.kind - 10, i = pack >= 0 ? c[pack]++ : gold ? f++ : fly ? n++ : duck ? e++ : k++; if (i >= MAX) continue;
      this.m.compose(this.p.set(o.x, o.y + Math.sin(this.t * 2.6 + o.x) * 0.07 * o.s, o.z), this.q.setFromAxisAngle(this.up, this.t * 2.4 + i), this.s.setScalar(o.s));
      if (pack >= 0) this.packs[pack].setMatrixAt(i, this.m); else if (gold) this.crowns.setMatrixAt(i, this.m); else if (duck) this.ducks.setMatrixAt(i, this.m); else if (fly) this.drones.setMatrixAt(i, this.m); else { this.tags.setMatrixAt(i, this.m); this.tags.setColorAt(i, this.colors[o.kind]); }
    }
    this.tags.count = Math.min(k, MAX); this.crowns.count = Math.min(f, MAX);
    this.flags.count = w; if (w) { this.flags.instanceMatrix.needsUpdate = true; this.flags.instanceColor!.needsUpdate = true; }
    this.bombs.count = b; if (b) this.bombs.instanceMatrix.needsUpdate = true;
    this.ducks.count = Math.min(e, MAX); if (e) this.ducks.instanceMatrix.needsUpdate = true;
    this.packs.forEach((o, i) => { o.count = Math.min(c[i], MAX); if (c[i]) o.instanceMatrix.needsUpdate = true; });
    this.drones.count = Math.min(n, MAX); if (n) this.drones.instanceMatrix.needsUpdate = true;
    if (k) { this.tags.instanceMatrix.needsUpdate = true; this.tags.instanceColor!.needsUpdate = true; } if (f) this.crowns.instanceMatrix.needsUpdate = true;
  }
}
