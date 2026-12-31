import { expect, test } from 'vitest';
import { Btn, type Cmd } from '../src/shared/constants';
import { CHARMS, cleanKit, COLORS, Deco, decoOf, DECOS, fit, KIT_LIMIT, looksOf, modsOf, PARTS, partOf, SKINS, skinOf, Slot, SLOTS, TRACERS, withDeco, withPart, withSkin } from '../src/shared/kits';
import { decodeSnap, encodeCmds } from '../src/shared/protocol';
import { Room } from '../src/shared/room';
import { cleanKits, held, LADDER, newGun, PRIMARIES, WEAPONS } from '../src/shared/weapons';

const UP = ['mag', 'near', 'far', 'speed', 'quiet'] as const, DOWN = ['reload', 'spread', 'aimSpread', 'moveSpread', 'kick', 'zoom'] as const;
const kitOf = (slot: number, part: number, skin = 0) => withSkin(withPart(0, slot, part), skin);

test('jeder Aufsatz ist auf jeder passenden Waffe ein Tausch: etwas besser, etwas schlechter', () => {
  for (const w of WEAPONS) SLOTS.forEach((_, s) => PARTS[s].forEach((p, i) => {
    if (!p.fits(w)) return; const f = fit(w, kitOf(s, i + 1)), n = (k: string, v: typeof w) => Number(v[k as keyof typeof w] ?? 0);
    const better = [...UP].some((k) => n(k, f) > n(k, w)) || [...DOWN].some((k) => n(k, f) < n(k, w)), worse = [...UP].some((k) => n(k, f) < n(k, w)) || [...DOWN].some((k) => n(k, f) > n(k, w));
    expect([w.name, p.name, better, worse]).toEqual([w.name, p.name, true, true]);
    expect([f.damage, f.rate, f.head, f.pellets]).toEqual([w.damage, w.rate, w.head, w.pellets]); expect(f.mag).toBeLessThanOrEqual(250); if (w.burst) expect(f.mag % w.burst.n).toBe(0);
  }));
  for (const i of [...PRIMARIES, 5]) expect(PARTS.flat().some((p) => p.fits(WEAPONS[i]))).toBe(true);
  expect(PARTS.every((l) => l.length <= 7) && SKINS.length <= 64).toBe(true);
});

test('Server nimmt nur an, was es gibt und was passt', () => {
  const ok = withPart(kitOf(Slot.OPTIC, 1, 3), Slot.MAG, 2); expect(cleanKit(WEAPONS[0], ok)).toBe(ok);
  for (const v of [-1, 1.5, NaN, '5', null, KIT_LIMIT, 2 ** 52, -(2 ** 30)]) expect(cleanKit(WEAPONS[0], v)).toBe(0);
  expect(skinOf(cleanKit(WEAPONS[0], 63))).toBe(0); expect(partOf(cleanKit(WEAPONS[0], kitOf(Slot.OPTIC, 7)), Slot.OPTIC)).toBe(0);
  expect(cleanKit(WEAPONS[19], withPart(ok, Slot.GRIP, 3))).toBe(3); expect(cleanKit(WEAPONS[4], kitOf(Slot.MUZZLE, 2))).toBe(0);
  expect(cleanKits('x')).toEqual([]); expect(cleanKits([ok]).slice(0, 2)).toEqual([ok, 0]);
});

test('Aussehen steckt neben den Aufsätzen in derselben Zahl und kommt heil über die Leitung', () => {
  for (const d of DECOS) expect(d.list.length).toBeLessThanOrEqual(2 ** d.field[1]); expect(SKINS.length).toBeLessThan(63);
  const parts = kitOf(Slot.OPTIC, 2), full = DECOS.reduce((k, d) => withDeco(k, d.field, d.list.length - 1), withSkin(parts, SKINS.length - 1));
  expect(cleanKit(WEAPONS[0], full)).toBe(full); expect(full).toBeLessThan(KIT_LIMIT); expect(partOf(full, Slot.OPTIC)).toBe(2); expect(modsOf(full)).toBe(modsOf(parts)); expect(modsOf(looksOf(full))).toBe(0); expect(decoOf(looksOf(full), Deco.CHARM)).toBe(CHARMS.length - 1);
  expect(withDeco(withDeco(full, Deco.MAIN, 0), Deco.MAIN, COLORS.length - 1)).toBe(full); expect(fit(WEAPONS[0], full)).toBe(fit(WEAPONS[0], parts));
  expect(cleanKit(WEAPONS[0], withDeco(0, Deco.MAIN, 31))).toBe(0); expect(decoOf(cleanKit(WEAPONS[20], withDeco(0, Deco.TRACER, TRACERS.length - 1)), Deco.TRACER)).toBe(0);
  const seen: ArrayBuffer[] = [], room = new Room({ id: 'T', map: 'hafen', mode: 'ffa', fill: 1, botSkill: 0, rotate: false, seed: 3 }), me = room.join('A', 0, null, () => {}, null, 0, '', [full]); room.join('B', 1, null, (d) => { if (typeof d !== 'string') seen.push(d); });
  room.step(); expect(decodeSnap(seen.at(-1)!).players.find((p) => p.id === me.id)!.kit).toBe(full);
  expect(JSON.stringify({ t: 'join', name: 'x'.repeat(16), token: 'x'.repeat(60), seat: 'x'.repeat(60), kits: Array(50).fill(full) }).length).toBeLessThan(2048);
});

const cmd = (seq: number, buttons = 0): Cmd => ({ seq, buttons, yaw: 0, pitch: 0, slot: 0, viewTick: 0 });
test('eigene Waffe hat Aufsätze, Mitspieler sehen sie, im Gun Game bleibt nur der Skin', () => {
  const kits = WEAPONS.map(() => kitOf(Slot.MAG, 1, 5)), seen: ArrayBuffer[] = [];
  const room = new Room({ id: 'T', map: 'hafen', mode: 'ffa', fill: 1, botSkill: 0, rotate: false, seed: 3 });
  const me = room.join('A', 0, null, () => {}, null, 0, '', kits), other = room.join('B', 1, null, (d) => { if (typeof d !== 'string') seen.push(d); });
  expect(me.gun.ammo[0]).toBe(39); room.step(); const s = decodeSnap(seen.at(-1)!); expect(s.players.find((p) => p.id === me.id)!.kit).toBe(kits[0]); expect(s.gun).toMatchObject({ weapons: [1, 5], kits: [0, 0], ammo: [36, 12] });
  room.receive(me.id, encodeCmds([cmd(1, Btn.FIRE)])); room.step(); expect(me.gun.ammo[0]).toBe(38);
  room.receive(other.id, JSON.stringify({ t: 'loadout', primary: 3, kits: WEAPONS.map(() => kitOf(Slot.MAG, 2)) })); room.spawn(other); expect(held(other.gun).mag).toBe(4);
  room.start('gungame', 'hafen'); room.step(); expect(me.gun.weapons[0]).toBe(LADDER[0]); expect(me.gun.kits[0]).toBe(5); expect(me.gun.ammo[0]).toBe(WEAPONS[LADDER[0]].mag);
});

test('Zombie-Wellen: Aufsätze und das Upgrade fürs Magazin zählen zusammen', () => {
  const room = new Room({ id: 'T', map: 'hafen', mode: 'zombies', fill: 1, botSkill: 0, rotate: false, seed: 3 }), me = room.join('A', 0, null, () => {}, null, 0, '', [kitOf(Slot.MAG, 1)]);
  me.perks = { ...me.perks, mag: 1.4 }; room.spawn(me); expect(me.gun.ammo[0]).toBe(Math.ceil(39 * 1.4)); expect(newGun(0).kits).toEqual([0, 0]);
});
