import { expect, test } from 'vitest';
import * as THREE from 'three';
import { Parts, roundBox, sorter, tight } from '../src/client/render/geo';
import { gunGeometry } from '../src/client/render/guns';

/** Alle Dreiecke als Text, damit sich zwei Netze unabhängig von der Reihenfolge vergleichen lassen */
function faces(g: THREE.BufferGeometry) {
  const names = ['position', 'normal', 'color', 'pbr'], ix = g.index!, out: string[] = [], v = [0, 1, 2].map(() => new THREE.Vector3());
  for (let i = 0; i < ix.count; i += 3) {
    const id = [0, 1, 2].map((k) => ix.getX(i + k)); id.forEach((k, j) => v[j].fromBufferAttribute(g.attributes.position as THREE.BufferAttribute, k)); if (v[1].sub(v[0]).cross(v[2].sub(v[0])).length() < 1e-12) continue;
    const s = id.map((k) => names.map((n) => Array.from({ length: g.attributes[n].itemSize }, (_, j) => Math.round(g.attributes[n].getComponent(k, j) * 1e4) + 0).join()).join('|')), a = s.indexOf([...s].sort()[0]); out.push(s[a] + s[(a + 1) % 3] + s[(a + 2) % 3]);
  }
  return out.sort();
}

test('Zusammengelegte Netze zeigen genau dieselben Dreiecke mit viel weniger Ecken', async () => {
  await sorter; const make = () => new Parts().add(new THREE.SphereGeometry(1, 12, 8), 0xff0000, 1, 2, 3).add(new THREE.IcosahedronGeometry(1, 1), 0x00ff00).add(roundBox(1, 2, 3, 0.1), 0x0000ff, 0, 0, 0, 0.3, 0.2, 0.1);
  const a = make().build(), b = tight(make().build()); expect(faces(b)).toEqual(faces(a)); expect(b.attributes.position.count).toBeLessThan(a.attributes.position.count);
  const gun = gunGeometry(0, undefined, true); expect(gun.attributes.position.count).toBeLessThan(gun.index!.count / 2);
  expect(tight(new Parts().build()).attributes.position.count).toBe(0);
});
