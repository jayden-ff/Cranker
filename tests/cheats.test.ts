import { describe, expect, it } from 'vitest';
import { NO_CHEATS, setCheats } from '../src/shared/cheats';
import { Btn, type Cmd } from '../src/shared/constants';
import { MAP_IDS } from '../src/shared/maps';
import { MODE_IDS, type ModeId } from '../src/shared/modes';
import { newMove, stepBody } from '../src/shared/movement';
import { decodeSnap, encodeCmds, type ClientMsg, type ServerMsg } from '../src/shared/protocol';
import { Room, type Player, type RoomOptions } from '../src/shared/room';
import { newGun, NO_PERKS, stepGun } from '../src/shared/weapons';

function raum(mode: ModeId, more: Partial<RoomOptions> = {}, admin = true) {
  const room = new Room({ id: 'T', map: MAP_IDS[0], mode, fill: 6, botSkill: 0.9, rotate: true, seed: 5, local: true, ...more }), got: ServerMsg[] = []; let snap: ArrayBuffer | null = null, seq = 0;
  const p = room.join('A', 0, 'tok', (d) => { if (typeof d === 'string') got.push(JSON.parse(d)); else if (new Uint8Array(d)[0] === 2) snap = d; }, null, 0, 'a'); if (admin) room.allow(p);
  return { room, p, got, say: (m: ClientMsg) => room.receive(p.id, JSON.stringify(m)), snap: () => decodeSnap(snap!), run: (n: number) => { for (let i = 0; i < n; i++) room.step(); },
    press: (buttons: number, n: number, pitch = 0) => { for (let i = 0; i < n; i++) { const c = (): Cmd => ({ seq: ++seq, buttons, yaw: 0, pitch, slot: 0, viewTick: room.tick }); room.receive(p.id, encodeCmds([c(), c()])); room.step(); } } };
}
const foes = (r: Room, p: Player) => [...r.players.values()].filter((o) => (o.bot || o.mob) && o.alive && !r.friends(o, p));

describe('Cheats', () => {
  it('ohne Erlaubnis passiert nichts, Unsinn wird verworfen', () => {
    const g = raum('ffa', {}, false); g.say({ t: 'cheat', set: { god: true }, act: 'bots' }); g.run(1); expect(g.p.cheats).toBeUndefined(); expect(g.room.cheated).toBe(false); expect(foes(g.room, g.p).length).toBe(5); expect(g.got.some((m) => m.t === 'cheats')).toBe(false);
    expect(setCheats(NO_CHEATS, { god: 1, speed: 99, grav: -1, gun: 26, rate: '4', x: true })).toEqual(NO_CHEATS); expect(setCheats(NO_CHEATS, null)).toEqual(NO_CHEATS);
    const a = raum('ffa'); for (const m of ['{"t":"cheat"}', '{"t":"cheat","set":5,"act":"nix"}', '{"t":"cheat","set":[]}']) a.room.receive(a.p.id, m); expect(a.p.cheats).toEqual(NO_CHEATS);
  });
  it('unverwundbar hält in jedem Modus, und jede Aktion läuft durch', () => {
    for (const m of MODE_IDS) {
      const g = raum(m); g.say({ t: 'cheat', set: { god: true } }); g.run(200); expect(g.p.deaths, m).toBe(0);
      if (g.p.alive) { g.room.kill(g.p, null, 0, false); expect(g.p.alive, m).toBe(true); }
      for (const act of ['bots', 'card', 'wave', 'pot', 'heal'] as const) { g.say({ t: 'cheat', act }); g.run(20); } g.say({ t: 'cheat', set: { ...NO_CHEATS, kill: true, freeze: true, gun: 24 } }); g.press(Btn.FIRE, 40);
      g.say({ t: 'cheat', act: 'end' }); g.run(2); expect(g.room.over, m).toBeTruthy();
    }
  }, 60000);
  it('schaltet Bots und Zombies aus und überspringt die Welle', () => {
    const g = raum('ffa'); g.run(60); g.say({ t: 'cheat', act: 'bots' }); expect(foes(g.room, g.p).length).toBe(0); expect(g.p.kills).toBe(5);
    const z = raum('zombies'); z.say({ t: 'cheat', act: 'wave' }); z.run(60); expect(z.room.horde!.wave).toBe(1); z.say({ t: 'cheat', act: 'wave' }); z.run(3); expect(z.room.horde!.pause).toBeGreaterThan(0); z.say({ t: 'cheat', act: 'wave' }); z.run(3); expect(z.room.horde!.wave).toBe(2);
  });
  it('Bots stehen still oder übersehen einen', () => {
    const g = raum('ffa'); g.say({ t: 'cheat', set: { freeze: true } }); g.run(60); const at = () => foes(g.room, g.p).map((o) => [o.move.x, o.move.z]), was = at(); g.run(60); expect(at()).toEqual(was);
    const h = raum('ffa', { fill: 2 }); h.say({ t: 'cheat', set: { ghost: true } }); h.run(30 * 60); expect(h.p.deaths).toBe(0);
  });
  it('fliegt durch Wände, und danach steckt man nirgends fest', () => {
    const g = raum('ffa', { fill: 1 }); g.say({ t: 'cheat', set: { fly: true, speed: 3 } }); const y = g.p.move.y; g.press(Btn.JUMP, 20); expect(g.p.move.y).toBeGreaterThan(y + 5);
    g.press(Btn.F | Btn.CROUCH, 90); expect(g.p.alive).toBe(true); g.say({ t: 'cheat', set: { fly: false } }); g.run(60); const m = g.p.move; expect(g.p.alive).toBe(true); expect(g.room.world.free(m.x, m.y + 0.02, m.z, 1.7)).toBe(true);
  });
  it('Browser und Server rechnen mit Cheats dasselbe', () => {
    const g = raum('ffa', { fill: 1 }); g.say({ t: 'cheat', set: { ammo: true, energy: true, speed: 2, rate: 4, grav: 0.2, gun: 7 } }); const k = { ...NO_PERKS, speed: 2, rate: 4, grav: 0.2, fly: false, endless: true, full: true };
    g.press(Btn.FIRE | Btn.F, 90); expect(g.p.gun.weapons[0]).toBe(7); expect(g.snap().gun.ammo[0]).toBe(80); expect(g.p.move.spring).toBe(1);
    const gun = newGun(5); let n = 0; for (let i = 0; i < 300; i++) if (stepGun(gun, i % 2 === 0, false, 0, 1 / 60, k)) n++; expect(n).toBeGreaterThan(60); expect(gun.ammo[0]).toBe(12);
    const a = newMove(0, 3, 0); stepBody(a, { seq: 1, buttons: Btn.F, yaw: 0, pitch: 1, slot: 0, viewTick: 0 }, g.room.world, 1, { ...k, fly: true }); expect(a.vy).toBeGreaterThan(0);
  });
  it('Runden mit Cheats zählen nicht, die nächste ohne schon', () => {
    let results = 0, reports = 0; const g = raum('ffa', { onResult: () => results++, onReport: () => reports++ });
    g.say({ t: 'cheat', set: { see: true } }); g.run(35 * 30); g.say({ t: 'cheat', set: NO_CHEATS }); expect(g.room.lobby.save().cheated).toBe(true); g.room.time = 0.01; g.run(3); expect([results, reports]).toEqual([0, 0]);
    g.room.start('ffa', MAP_IDS[0]); expect(g.room.cheated).toBe(false); g.run(35 * 30); g.room.time = 0.01; g.run(3); expect([results, reports]).toEqual([1, 1]);
  });
});
