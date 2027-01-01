import { expect, test } from 'vitest';
import * as THREE from 'three';
import { World } from '../src/shared/collision';
import { getMap, MAP_IDS } from '../src/shared/maps';
import type { RemoteState } from '../src/shared/protocol';
import { MOB } from '../src/shared/zombies';
import { Figure } from '../src/client/render/fighter';
import { Cut, Ragdoll, woundOf } from '../src/client/render/ragdoll';

const mat = new THREE.MeshBasicMaterial(), state = (x: number, y: number, z: number, more: Partial<RemoteState> = {}): RemoteState => ({ id: 1, x, y, z, yaw: 0.7, pitch: 0, grounded: true, crouched: false, sliding: false, alive: true, aim: false, shield: false, hot: false, cold: false, weapon: 0, kit: 0, hp: 100, lean: 0, ...more });
function body(w: World, x: number, y: number, z: number, cut = 0, look = 0) { const f = new Figure(mat, mat, 0x3aa6a6, false, look); for (let i = 0; i < 5; i++) f.update(state(x, y, z), 0.016); return new Ragdoll(f, w, cut, false, 99); }
const point = (r: Ragdoll, i: number) => r.at(i, new THREE.Vector3());

test('Beim Umschalten springt nichts: die Gelenke stehen wie vorher', () => {
  const m = getMap(MAP_IDS[0]), w = new World(m.solids, ...m.area), s = m.spawns[0], f = new Figure(mat, mat, 0x3aa6a6, false, 0); f.update(state(s.x, s.y, s.z), 0.016); f.root.updateMatrixWorld(true);
  const was = f.bones.map((b) => b.matrixWorld.clone()); new Ragdoll(f, w, 0, false, 9); f.root.updateMatrixWorld(true);
  const v = new THREE.Vector3(), o = new THREE.Vector3(); f.bones.forEach((b, i) => { for (const [x, y, z] of [[0, 0, 0], [0.1, 0, 0], [0, 0, 0.1]]) expect(v.set(x, y, z).applyMatrix4(b.matrixWorld).distanceTo(o.set(x, y, z).applyMatrix4(was[i])), `Gelenk ${i}`).toBeLessThan(0.02); });
});

test('Ragdolls bleiben auf jeder Map heil, fallen nicht durch den Boden und kommen zur Ruhe', () => {
  for (const id of MAP_IDS) {
    const m = getMap(id), w = new World(m.solids, ...m.area);
    for (const [n, s] of m.spawns.slice(0, 4).entries()) {
      const r = body(w, s.x, s.y, s.z, 0, n === 3 ? MOB : 0), floor = w.floor(s.x, s.y + 0.5, s.z); r.kick(Math.sin(n * 2) * 4, 3, Math.cos(n * 2) * 4, 2); const arm = point(r, 2).distanceTo(point(r, 6));
      for (let i = 0; i < 60 * 8; i++) { r.update(1 / 60); for (const q of r.p) expect(Number.isFinite(q)).toBe(true); }
      expect(r.asleep, id).toBe(true); expect(Math.abs(point(r, 2).distanceTo(point(r, 6)) - arm), id).toBeLessThan(0.06);
      for (let i = 0; i < 14; i++) { const p = point(r, i); expect(w.floor(p.x, p.y + 0.02, p.z, 0.01), `${id} Punkt ${i}`).toBeGreaterThan(-Infinity); }
      // Wer auf ebenem Boden liegt, liegt auch wirklich
      if (Math.abs(w.floor(r.mid.x, r.mid.y, r.mid.z) - floor) < 0.01) expect(r.mid.y - floor, id).toBeLessThan(0.75);
    }
  }
});

test('Abgetrenntes fliegt weg, der Rest hält zusammen', () => {
  const m = getMap(MAP_IDS[0]), w = new World(m.solids, ...m.area), s = m.spawns[0], r = body(w, s.x, s.y, s.z, Cut.HEAD | Cut.ARM_L); r.kick(3, 4, 0, 0, 5); r.kick(3, 4, 0, 0, 16); for (let i = 0; i < 90; i++) r.update(1 / 60);
  expect(point(r, 4).distanceTo(point(r, 16))).toBeGreaterThan(0.3); expect(point(r, 16).distanceTo(point(r, 5))).toBeLessThan(0.25); expect(r.stumps.length).toBe(4);
});

test('Wunden passen zur Waffe', () => {
  const low = () => 0.1, high = () => 0.99;
  expect(woundOf(1, false, false, false, low).cut).toBe(0); expect(woundOf(2, true, false, false, high).cut).toBe(Cut.HEAD); expect(woundOf(4, false, false, false, high).cut).not.toBe(0); expect(woundOf(-1, false, false).power).toBeLessThan(0.5); expect(woundOf(1, false, true, true, low).cut).toBe(31);
});
