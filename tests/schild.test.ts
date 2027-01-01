import { expect, it } from 'vitest';
import { mounts } from '../src/client/aufsatz';
import { lookingAt, signOf, within } from '../src/client/truhen';
import { withPart } from '../src/shared/kits';
import { getMap } from '../src/shared/maps';
import { DROP, Loot, type LastState } from '../src/shared/truhen';
import { KNIFE, newGun, WEAPONS } from '../src/shared/weapons';

const kit = withPart(withPart(0, 0, 1), 2, 1), rifle = WEAPONS.find((w) => w.name === 'Sturmgewehr')!.id, map = getMap('himmelsinseln'), s = map.spawns[0];
const state = (drops: number[][]) => ({ zone: {}, open: [], drops, left: 2, peace: 0 }) as unknown as LastState;
const eye = { x: s.x, y: s.y + 1.6, z: s.z }, to = (x: number, y: number, z: number) => { const l = Math.hypot(x - eye.x, y - eye.y, z - eye.z); return { x: (x - eye.x) / l, y: (y - eye.y) / l, z: (z - eye.z) / l }; };
it('nennt die Aufsätze beim Namen, freie Plätze nur auf Wunsch', () => {
  expect(mounts(rifle, kit).map((m) => m.name)).toEqual(['Rotpunkt', 'Großes Magazin']); expect(mounts(rifle, kit, true).length).toBe(4); expect(mounts(KNIFE, 0, true)).toEqual([]); expect(mounts(rifle, 0)).toEqual([]);
});
it('findet, worauf man guckt, und nur das', () => {
  const l = state([[1, Loot.GUN, s.x + 5, s.y, s.z, rifle, kit], [2, Loot.HEAL, s.x + 5, s.y, s.z + 2, 0, 0]]), at = (z: number, sees = () => true) => lookingAt(l, eye, to(s.x + 5, s.y + 0.4, z), sees)?.id;
  expect(at(s.z)).toBe(1); expect(at(s.z + 2)).toBe(2); expect(at(s.z - 4)).toBeUndefined(); expect(at(s.z, () => false)).toBeUndefined(); expect(lookingAt(l, eye, to(s.x - 5, s.y, s.z), () => true)).toBeNull();
});
it('sagt auf dem Schild, was es ist und ob es einem nützt', () => {
  const g = newGun(rifle, -1), sign = (k: number, a: number, b: number, vest = 0, full = false) => signOf({ id: 1, kind: k, x: 0, y: 0, z: 0, a, b }, g, vest, full);
  expect(sign(Loot.GUN, rifle, kit)).toMatchObject({ name: 'Sturmgewehr', text: '' }); expect(sign(Loot.GUN, rifle, kit).parts.length).toBe(2); expect(sign(Loot.PART, 0, 1)).toMatchObject({ name: 'Rotpunkt', off: false }); expect(sign(Loot.VEST, 1, 0, 2).off).toBe(true); expect(sign(Loot.HEAL, 0, 0, 0, true).off).toBe(true);
});
it('nimmt mit der Taste das, worauf man guckt, nicht das Nächste', () => {
  const x = s.x + 500, l = state([[1, Loot.GUN, x + 0.3, s.y, s.z, rifle, 0], [2, Loot.GUN, x + 1.5, s.y, s.z, rifle, kit], [3, Loot.HEAL, x, s.y, s.z, 0, 0]]), g = newGun(KNIFE, -1), m = { x, y: s.y, z: s.z };
  expect(within(map, l, m, g, 0)!.i).toBe(DROP + 1); expect(within(map, l, m, g, 2)!.i).toBe(DROP + 2); expect(within(map, l, m, g, 3)!.i).toBe(DROP + 1);
});
