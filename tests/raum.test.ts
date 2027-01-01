import { describe, expect, it } from 'vitest';
import { MAP_IDS, OWN_MAP } from '../src/shared/maps';
import type { Saved } from '../src/shared/lobby';
import { isHorde, isSolo, MODE_IDS, MODES, type ModeId } from '../src/shared/modes';
import { daily } from '../src/shared/solo';
import type { ClientMsg, ServerMsg } from '../src/shared/protocol';
import { Room, ROYALE, type Player, type RoomOptions } from '../src/shared/room';

type M<T extends ServerMsg['t']> = Extract<ServerMsg, { t: T }>;
function raum(mode: ModeId, more: Partial<RoomOptions> = {}, saved?: Saved) {
  const room = new Room({ id: 'T', map: MAP_IDS[0], mode, fill: 6, botSkill: 0.2, rotate: true, seed: 5, ...more }, saved);
  const join = (name: string, seat: string) => { const got: ServerMsg[] = [], p = room.join(name, 0, null, (d) => { if (typeof d === 'string') got.push(JSON.parse(d)); }, null, 0, seat);
    return { p, got, last: <T extends ServerMsg['t']>(t: T) => got.filter((m) => m.t === t).at(-1) as M<T>, say: (m: ClientMsg) => room.receive(p.id, JSON.stringify(m)) }; };
  return { room, join, run: (n: number) => { for (let i = 0; i < n; i++) room.step(); } };
}
const people = (r: Room) => [...r.players.values()].filter((p) => !p.bot && !p.mob);

describe('Raum', () => {
  // Für jeden Modus ein eigener Test, damit keiner an die Zeitgrenze kommt
  it.each(MODE_IDS)('wechselt von %s in jeden anderen Modus, ohne dass etwas hängen bleibt', (x) => {
    const g = raum('ffa'), a = g.join('A', 'a'), b = g.join('B', 'b');
    for (const y of MODE_IDS) {
      g.room.start(x, MAP_IDS[0]); g.run(3); g.room.start(y, MAP_IDS[0]); g.run(3);
      const all = [...g.room.players.values()], bots = all.filter((p: Player) => p.bot).length;
      expect(people(g.room).length).toBe(2); expect(bots, `${x} nach ${y}`).toBe(isHorde(y) ? 0 : y === 'royale' ? ROYALE - 2 : g.room.crowd ?? 4); expect(all.every((p) => p.alive && p.hp > 0)).toBe(true);
      expect(!!a.p.run).toBe(isHorde(y)); expect(!!g.room.horde?.story).toBe(y === 'story'); expect(g.room.map.id).toBe(OWN_MAP[y] ? OWN_MAP[y] : y === 'tag' ? daily(g.room.day).map : MAP_IDS[0]); expect(a.last('round')!.mode).toBe(g.room.mode);
      // Bei Infektion und Verstecken fängt jeder auf derselben Seite an
      if (g.room.mode === 'verstecken') expect(all.every((p) => p.team === 1 && p.form > 0)).toBe(true);
      else if (MODES[g.room.mode].teams && !isHorde(y) && y !== 'infektion' && y !== 'sturm') expect(all.filter((p) => p.team === 0).length).toBe(3);
      if (isHorde(y)) expect(b.p.team).toBe(1);
    }
  }, 40000);
  it('stimmt nach der Runde ab, und alle Stimmen kürzen die Wartezeit', () => {
    const g = raum('team'), a = g.join('A', 'a'), b = g.join('B', 'b'); g.room.time = 0.01; g.run(3);
    const v = b.last('room').vote; expect(v).toHaveLength(4); expect(v[0].mode).toBe('team'); expect(new Set(v.map((c) => c.mode)).size).toBe(4);
    a.say({ t: 'vote', i: 2 }); g.run(1); expect(g.room.next).toBeGreaterThan(5); b.say({ t: 'vote', i: 2 }); g.run(1); expect(g.room.next).toBeLessThan(3); expect(b.last('room').vote[2].n).toBe(2);
    g.run(90); expect(g.room.opt.mode).toBe(v[2].mode); expect(g.room.map.id).toBe(v[2].map); expect(a.last('room').vote).toHaveLength(0);
  });
  it('ohne Stimmen geht derselbe Modus weiter, öffentlich gibt es nur Maps zur Wahl', () => {
    const g = raum('ffa', { open: true }), a = g.join('A', 'a'); g.room.time = 0.01; g.run(3); expect(new Set(a.last('room').vote.map((c) => c.mode))).toEqual(new Set(['ffa'])); expect(a.last('room').host).toBe(0);
    a.say({ t: 'start', mode: 'team', map: MAP_IDS[2], fill: 6, skill: 0 }); expect(g.room.mode).toBe('ffa'); g.run(320); expect(g.room.over).toBe(null); expect(g.room.map.id).toBe(MAP_IDS[1]);
  });
  it('nur der Gastgeber startet neu, und Unsinn im Paket schadet nicht', () => {
    const g = raum('ffa'), a = g.join('A', 'a'), b = g.join('B', 'b'); b.say({ t: 'start', mode: 'team', map: MAP_IDS[1], fill: 2, skill: 0 }); expect(g.room.mode).toBe('ffa');
    for (const m of ['null', '5', '{"t":"vote","i":"x"}', '{"t":"start","mode":"nix"}', '{"t":"start","mode":"ffa","map":"nix"}', '{"t":"pause"}']) g.room.receive(a.p.id, m);
    a.say({ t: 'start', mode: 'team', map: MAP_IDS[1], fill: 2, skill: 0 }); expect(g.room.mode).toBe('team'); expect(g.room.players.size).toBe(2);
  });
  it('wer rausfliegt, bekommt Punkte, Team und Upgrades zurück, steht aber nicht vorzeitig wieder auf', () => {
    const g = raum('team'), a = g.join('A', 'a'); g.join('B', 'b'); Object.assign(a.p, { kills: 7, score: 7, team: 1 }); g.room.leave(a.p.id); g.run(5); const a2 = g.join('A', 'a'); expect([a2.p.kills, a2.p.team]).toEqual([7, 1]); expect(g.room.players.size).toBe(6);
    const z = raum('zombies'), c = z.join('C', 'c'); const d = z.join('D', 'd'); c.say({ t: 'pick', i: 0 }); d.say({ t: 'pick', i: 0 }); z.run(150); expect(z.room.horde!.wave).toBe(1); const lv = [...c.p.run!.lv];
    c.p.alive = false; c.p.hp = 0; z.room.leave(c.p.id); z.run(2); const c2 = z.join('C', 'c'); expect(c2.p.run!.lv).toEqual(lv); expect(c2.p.alive).toBe(false);
  });
  it('Team gegen Bots: neu verbinden bringt keine Leben und holt keinen zurück, der raus ist', () => {
    const g = raum('sturm'), a = g.join('A', 'a'); g.join('B', 'b'); const n = () => g.room.koop!.lives, was = n(); g.room.leave(a.p.id); const a2 = g.join('A', 'a'); expect(n()).toBe(was); g.join('C', 'c'); expect(n()).toBeGreaterThan(was);
    const s = JSON.parse(JSON.stringify(g.room.lobby.save())) as Saved; s.koop!.lives = 2; const h = raum('sturm', {}, s); h.join('A', 'a'); expect(h.room.koop!.lives).toBe(2);
    g.room.koop!.lives = 0; g.room.kill(a2.p, null, 0, false); expect(a2.p.respawn).toBeGreaterThan(100); g.room.leave(a2.p.id); expect(g.join('A', 'a').p.alive).toBe(false);
  });
  it('Letzter übrig: spät dazukommen heißt zusehen, und wer allein übrig und raus ist, hängt nicht fest', () => {
    const g = raum('letzter', { fill: 1 }), a = g.join('A', 'a'), b = g.join('B', 'b'); g.run(30); expect(g.join('C', 'c').p.alive).toBe(true); g.run(30 * 25); [a, b].forEach((x) => { x.p.hp = 100; }); const d = g.join('D', 'd'); expect(d.p.alive).toBe(false);
    for (const p of people(g.room)) if (p !== a.p) g.room.leave(p.id); g.room.kill(a.p, null, 0, false); g.run(150); expect(a.p.alive).toBe(true); expect(a.p.score).toBe(0);
    // allein zieht sich der Kreis nicht zu
    g.run(30 * 90); expect(a.p.deaths).toBe(1);
  });
  it('Flucht: neu verbinden verkürzt die Wartezeit nicht', () => {
    const g = raum('flucht'), a = g.join('A', 'a'); g.join('B', 'b'); while (g.room.horde!.pause > 0) g.run(1); a.p.alive = false; a.p.hp = 0; g.room.leave(a.p.id); const a2 = g.join('A', 'a'); expect(a2.p.alive).toBe(false); expect(a2.p.respawn).toBeGreaterThan(5);
  });
  it('übersteht einen Neustart des Servers in jedem Modus', () => {
    for (const m of MODE_IDS) {
      const g = raum(m), a = g.join('A', 'a'); a.say({ t: 'pick', i: 0 }); g.run(200); a.p.kills = 3; const s = JSON.parse(JSON.stringify(g.room.lobby.save())) as Saved, h = raum(s.mode, { map: s.map, seed: 9 }, s), b = h.join('A', 'a');
      expect(h.room.mode).toBe(g.room.mode); expect(b.p.kills).toBe(3); expect(h.room.time).toBeCloseTo(isHorde(m) ? h.room.time : g.room.time, 3); if (isHorde(m)) expect(b.p.run!.lv.some((n) => n > 0) || b.p.side >= 0).toBe(true); h.run(60);
    }
  });
  it('im Netz lassen sich die Modi für einen allein nicht starten', () => {
    const g = raum('ffa'), a = g.join('A', 'a'); a.say({ t: 'start', mode: 'lauf', map: MAP_IDS[1], fill: 2, skill: 0 }); expect(g.room.mode).toBe('ffa');
    const l = raum('ffa', { local: true }), b = l.join('A', 'a'); b.say({ t: 'start', mode: 'lauf', map: MAP_IDS[1], fill: 2, skill: 0 }); expect(l.room.mode).toBe('lauf'); expect(l.room.players.size).toBe(1);
    expect(MODE_IDS.filter(isSolo).length).toBe(5);
  });
  it('im Menü steht die Figur still, fällt aber zu Ende', () => {
    const g = raum('ffa', { fill: 1 }), a = g.join('A', 'a'); a.p.move.y += 1; a.p.move.grounded = false; a.say({ t: 'pause', on: true }); g.run(60); expect(a.p.move.grounded).toBe(true); expect(a.last('state').players[0].idle).toBe(true); expect(a.p.quiet).toBeGreaterThan(1.5);
  });
});
