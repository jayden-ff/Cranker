import * as THREE from 'three';
import { GOLD, MODES } from '../../shared/modes';
import { Parts } from './geo';

export interface Shown { kind: number; x: number; y: number; z: number; s: number }
const MAX = 64;

/** Schlüssel und goldene Feder, liegend oder am Gürtel. Zwei Draw-Calls, egal wie viele es sind. */
export class Items {
  group = new THREE.Group();
  private keys: THREE.InstancedMesh; private springs: THREE.InstancedMesh; private t = 0;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private up = new THREE.Vector3(0, 1, 0); private colors = MODES.schluessel.sides.map((c) => new THREE.Color(c.color));

  constructor() {
    const X = Math.PI / 2, white = 0xffffff;
    const key = new Parts().cyl(white, 0.05, 0.05, 0.5, 0, 0.25, 0).add(new THREE.TorusGeometry(0.17, 0.055, 8, 18), white, -0.19, 0.62, 0).add(new THREE.TorusGeometry(0.17, 0.055, 8, 18), white, 0.19, 0.62, 0).cyl(white, 0.075, 0.075, 0.06, 0, 0.44, 0).build();
    const spring = new Parts(); for (let i = 0; i < 5; i++) spring.add(new THREE.TorusGeometry(0.24, 0.045, 8, 22), white, 0, 0.12 + i * 0.15, 0, X + 0.16);
    const make = (g: THREE.BufferGeometry, color: number) => { const o = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.35 }), MAX); o.count = 0; o.frustumCulled = false; this.group.add(o); return o; };
    this.keys = make(key, 0xffffff); (this.keys.material as THREE.MeshLambertMaterial).emissive.set(0x333333); this.springs = make(spring.build(), GOLD);
    for (let i = 0; i < MAX; i++) this.keys.setColorAt(i, this.colors[0]);
  }

  update(dt: number, list: Shown[]) {
    this.t += dt; let k = 0, f = 0;
    for (const o of list) {
      const gold = o.kind === 2, i = gold ? f++ : k++; if (i >= MAX) continue;
      this.m.compose(this.p.set(o.x, o.y + Math.sin(this.t * 2.6 + o.x) * 0.07 * o.s, o.z), this.q.setFromAxisAngle(this.up, this.t * 2.4 + i), this.s.setScalar(o.s));
      if (gold) this.springs.setMatrixAt(i, this.m); else { this.keys.setMatrixAt(i, this.m); this.keys.setColorAt(i, this.colors[o.kind]); }
    }
    this.keys.count = Math.min(k, MAX); this.springs.count = Math.min(f, MAX);
    if (k) { this.keys.instanceMatrix.needsUpdate = true; this.keys.instanceColor!.needsUpdate = true; } if (f) this.springs.instanceMatrix.needsUpdate = true;
  }
}
