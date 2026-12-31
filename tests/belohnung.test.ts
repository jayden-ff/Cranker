import { expect, test } from 'vitest';
import src from '../src/client/feats.ts?raw';
import { BADGES } from '../src/client/badges';
import { Room } from '../src/shared/room';
import { MAP_IDS } from '../src/shared/maps';
import { newGun, rewind, WEAPONS } from '../src/shared/weapons';

test('Ein Abschuss dreht das halbe Magazin auf, nie darüber hinaus', () => {
  const g = newGun(0); g.ammo[0] = 3; g.reload = 1;
  expect(rewind(g, 0)).toBe(true); expect(g.ammo[0]).toBe(3 + WEAPONS[0].mag / 2); expect(g.reload).toBe(0);
  g.ammo[0] = WEAPONS[0].mag - 1; rewind(g, 0); expect(g.ammo[0]).toBe(WEAPONS[0].mag); expect(rewind(g, 0)).toBe(false);
  // Wecker explodiert, während schon der Bolzer in der Hand ist: dessen Nachladen läuft weiter
  g.slot = 1; g.reload = 0.5; g.ammo[0] = 0; rewind(g, 0); expect(g.ammo[0]).toBeGreaterThan(0); expect(g.reload).toBe(0.5);
  expect(rewind(newGun(19, -1), 19)).toBe(false); expect(rewind(newGun(0), 7)).toBe(false);
});

test('Der Server gibt die Kugeln, nicht der Client', () => {
  const room = new Room({ id: 'T', map: MAP_IDS[0], mode: 'ffa', fill: 1, botSkill: 0, rotate: false, seed: 3 });
  const [a, b] = ['A', 'B'].map((n) => room.join(n, 0, null, () => {})); a.gun.ammo[0] = 1;
  (room as unknown as { kill(o: unknown, by: unknown, w: number, h: boolean): void }).kill(b, a, 0, false); expect(a.gun.ammo[0]).toBe(1 + WEAPONS[0].mag / 2);
});

test('Jede vergebene Auszeichnung hat ein Abzeichen und umgekehrt', () => {
  const used = new Set([...src.matchAll(/add\('([^']+)'/g)].map((m) => m[1]));
  for (const line of src.split('\n').filter((l) => /^const (MULTI|STREAK)/.test(l))) for (const m of line.matchAll(/'([^']*)'/g)) if (m[1]) used.add(m[1]);
  expect([...used].sort()).toEqual(Object.keys(BADGES).sort());
});
