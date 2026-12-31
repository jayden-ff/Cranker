import { expect, test } from 'vitest';
import { levelOf, Profile, xpFor } from '../src/client/profile';
import { anyLook, backOf, BACKS, cleanLook, HEADS, headOf, OUTFITS, outfitOf, packLook } from '../src/shared/looks';
import { Room } from '../src/shared/room';
import { MAP_IDS } from '../src/shared/maps';

test('Aussehen: nur gültige Werte kommen durch', () => {
  expect(HEADS.length).toBeLessThanOrEqual(16); expect(BACKS.length).toBeLessThanOrEqual(8);
  const top = packLook(HEADS.length - 1, BACKS.length - 1, OUTFITS.length - 1);
  expect(cleanLook(top)).toBe(top); expect([headOf(top), backOf(top), outfitOf(top)]).toEqual([HEADS.length - 1, BACKS.length - 1, OUTFITS.length - 1]);
  for (const bad of [-1, 1.5, 15, BACKS.length << 4, OUTFITS.length << 7, 9999, NaN, '3', null, undefined]) expect(cleanLook(bad)).toBe(0);
  for (let i = 0; i < 50; i++) { const l = anyLook(Math.random); expect(cleanLook(l)).toBe(l); }
});

test('Der Raum schickt das Aussehen an alle weiter, auch nach einem Wechsel', () => {
  const room = new Room({ id: 'TEST', map: MAP_IDS[0], mode: 'ffa', fill: 2, botSkill: 0, rotate: false, seed: 1 }), seen: number[] = [];
  const p = room.join('A', 0, null, (d) => { if (typeof d === 'string') { const m = JSON.parse(d); if (m.t === 'state') seen.push(m.players.find((q: { id: number }) => q.id === p.id).look); } }, null, 3);
  room.step(); room.receive(p.id, JSON.stringify({ t: 'loadout', primary: 1, look: packLook(2, 1) })); room.step(); room.receive(p.id, JSON.stringify({ t: 'loadout', primary: 1, look: 999 })); for (let i = 0; i < 31; i++) room.step();
  expect(seen[0]).toBe(3); expect(seen[1]).toBe(packLook(2, 1)); expect(seen.at(-1)).toBe(0);
});

test('Level und Aufträge', () => {
  for (let l = 1; l < 30; l++) { expect(levelOf(xpFor(l))).toBe(l); if (l > 1) expect(levelOf(xpFor(l) - 1)).toBe(l - 1); }
  const me = new Profile(), done: string[] = []; me.onJob = (t) => done.push(t);
  for (let i = 0; i < 15; i++) me.deed('kill');
  expect(done).toHaveLength(1); expect(me.d.xp).toBe(150); expect(new Set(me.d.jobs.map((j) => j[0])).size).toBe(3);
});
