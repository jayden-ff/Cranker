import * as THREE from 'three';
import { PROPS } from '../../shared/looks';
import { isFine, Parts, tight } from './geo';

const cache = new Map<string, THREE.BufferGeometry>();
/** Form eines Gegenstands zum Verstecken. Reihenfolge wie PROPS in looks.ts, der Boden liegt bei y = 0. */
export function propGeometry(i: number): THREE.BufferGeometry {
  const key = i + (isFine() ? 'f' : 'g'); let g = cache.get(key); if (g) return g;
  const p = new Parts(), wood = 0x9a6638, dark = 0x6b4526;
  if (i === 0) {
    p.box(wood, 0.92, 0.92, 0.92, 0, 0.5, 0);
    for (const s of [-1, 1]) { for (const y of [0.06, 0.94]) p.box(dark, 1, 0.12, 0.1, 0, y, s * 0.45).box(dark, 0.1, 0.12, 1, s * 0.45, y, 0); for (const k of [-1, 1]) p.box(dark, 0.12, 0.8, 0.12, s * 0.44, 0.5, k * 0.44); p.box(dark, 0.09, 1.05, 0.05, 0, 0.5, s * 0.455, 0, 0, 0.74); }
  } else if (i === 1) {
    p.cyl(0x2f6f8f, 0.35, 0.35, 1.06, 0, 0.54, 0, 0, 0, 0, 20); for (const y of [0.04, 0.37, 0.72, 1.06]) p.cyl(0x7b868c, 0.375, 0.375, 0.055, 0, y, 0, 0, 0, 0, 20); p.cyl(0x26343a, 0.05, 0.05, 0.04, 0.18, 1.1, 0, 0, 0, 0, 10);
  } else if (i === 2) {
    p.cyl(0xb5582f, 0.27, 0.19, 0.42, 0, 0.21, 0, 0, 0, 0, 18).cyl(0xc4683c, 0.3, 0.3, 0.08, 0, 0.42, 0, 0, 0, 0, 18).cyl(0x3d2a1c, 0.25, 0.25, 0.02, 0, 0.465, 0, 0, 0, 0, 18);
    for (let k = 0; k < 13; k++) { const a = k * 2.4, tilt = 0.15 + (k % 4) * 0.17, h = 0.78 - (k % 4) * 0.08; p.add(new THREE.SphereGeometry(0.5, 8, 6), k % 3 ? 0x3f8a45 : 0x57a552, Math.sin(a) * Math.sin(tilt) * h * 0.55, 0.45 + Math.cos(tilt) * h * 0.5, Math.cos(a) * Math.sin(tilt) * h * 0.55, tilt * Math.cos(a), a, -tilt * Math.sin(a), 0.2, h, 0.06); }
  } else if (i === 3) {
    p.box(0x23272b, 0.52, 0.05, 0.52, 0, 0.025, 0).cyl(0xf06a1e, 0.045, 0.2, 0.7, 0, 0.4, 0, 0, 0, 0, 18).cyl(0xf2f2ee, 0.112, 0.146, 0.15, 0, 0.42, 0, 0, 0, 0, 18).cyl(0xf2f2ee, 0.07, 0.092, 0.09, 0, 0.62, 0, 0, 0, 0, 18);
  } else if (i === 4) {
    p.cyl(0x4e5a52, 0.36, 0.31, 0.95, 0, 0.5, 0, 0, 0, 0, 18).cyl(0x39433d, 0.4, 0.4, 0.07, 0, 1, 0, 0, 0, 0, 18).add(new THREE.SphereGeometry(0.38, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0x5d6b61, 0, 1.03, 0, 0, 0, 0, 1, 0.4, 1).box(0x26343a, 0.18, 0.04, 0.05, 0, 1.19, 0);
    for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283; p.box(0x414c45, 0.04, 0.8, 0.03, Math.sin(a) * 0.35, 0.5, Math.cos(a) * 0.35, 0, a, 0); }
  } else {
    const c = 0xb98d5a, t = 0xd9c39a; p.box(c, 0.92, 0.5, 0.8, 0, 0.25, 0).box(t, 0.1, 0.505, 0.805, 0, 0.25, 0).box(0xa87c4c, 0.6, 0.4, 0.56, -0.08, 0.7, 0.03, 0, 0.35, 0).box(t, 0.08, 0.405, 0.565, -0.08, 0.7, 0.03, 0, 0.35, 0);
  }
  cache.set(key, (g = tight(p.build()))); return g;
}

/** Die herumstehenden Gegenstände, unter denen man sich versteckt. Ein Draw-Call pro Art. */
export class Decoys {
  group = new THREE.Group(); private key = '';
  constructor(private mat: THREE.Material, private shadow: boolean) {}
  set(list: number[][] | undefined) {
    const key = list?.length ? list[0].join() + list.length + list[list.length - 1].join() : ''; if (key === this.key) return; this.key = key; for (const o of this.group.children as THREE.InstancedMesh[]) o.dispose(); this.group.clear(); if (!list) return;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    PROPS.forEach((_, i) => { const l = list.filter((d) => d[0] === i); if (!l.length) return; const o = new THREE.InstancedMesh(propGeometry(i), this.mat, l.length); l.forEach((d, k) => o.setMatrixAt(k, m.compose(new THREE.Vector3(d[1], d[2], d[3]), q.setFromAxisAngle(up, d[4]), one))); o.castShadow = o.receiveShadow = this.shadow; o.frustumCulled = false; this.group.add(o); });
  }
}
