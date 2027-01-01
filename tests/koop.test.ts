import { describe, expect, it } from 'vitest';
import { Bot } from '../src/shared/bots';
import { World } from '../src/shared/collision';
import { HEIGHT } from '../src/shared/constants';
import { along, Call, CORE, coreSolid, FLEE, openSpot, pathLength, ROBOT, route, STORM, stormBots, STORM_WON, TRIES } from '../src/shared/koop';
import { getMap, MAP_IDS, type MapId } from '../src/shared/maps';
import { rng } from '../src/shared/math';
import { MODES, type ModeId } from '../src/shared/modes';
import { Nav } from '../src/shared/nav';
import type { GameEvent, ServerMsg } from '../src/shared/protocol';
import { Room, type Player } from '../src/shared/room';
import { BOSS, Flow, QUEEN } from '../src/shared/zombies';

const HZ = 30;
type State = Extract<ServerMsg, { t: 'state' }>;
function game(mode: ModeId, map: MapId = MAP_IDS[0], o: { seed?: number; skill?: number; crew?: number; saved?: ReturnType<Room['lobby']['save']> } = {}) {
  const room = new Room({ id: 'T', map, mode, fill: 8, botSkill: o.skill ?? 0.25, rotate: true, seed: o.seed ?? 4 }, o.saved), ev: GameEvent[] = []; let state!: State;
  const crew = Array.from({ length: o.crew ?? 1 }, (_, i) => room.join(`P${i}`, 0, null, (d) => { if (i || typeof d !== 'string') return; const m = JSON.parse(d) as ServerMsg; if (m.t === 'ev') ev.push(...m.l); else if (m.t === 'state') state = m; }, null, 0, `s${i}`)), me = crew[0];
  const mobs = () => [...room.players.values()].filter((p) => p.mob && p.alive), at = (p: Player, q: { x: number; y: number; z: number }) => Object.assign(p.move, { x: q.x, y: q.y, z: q.z, vx: 0, vy: 0, vz: 0, grounded: true });
  const run = (n: number, each?: () => void) => { for (let i = 0; i < n && !room.over; i++) { for (const p of crew) if (p.run?.offer) room.receive(p.id, '{"t":"pick","i":0}'); each?.(); room.step(); } };
  const god = () => { for (const p of crew) if (p.alive) p.hp = p.maxHp; }, said = (n: number) => ev.some((e) => e.e === 'mode' && e.k === 'koop' && e.n === n);
  return { room, me, crew, ev, mobs, at, run, god, said, get state() { return state; }, get st() { return room.koop!; }, clear: () => { for (const m of mobs()) { m.shield = 0; room.kill(m, me, 0, false); } } };
}

describe('Plätze und Strecken', () => {
  it.each(MAP_IDS)('%s: Generator sperrt nichts ab, Landeplatz und Strecke passen', (id) => {
    const map = getMap(id), w = new World(map.solids, ...map.area), nav = new Nav(w, map.killY);
    for (let seed = 1; seed < 4; seed++) {
      const r = rng(seed), p = openSpot(nav, w, map.zones, r), pad = openSpot(nav, w, map.zones, r, true); expect(w.free(p.x, p.y + 0.02, p.z, HEIGHT)).toBe(true);
      const sky = !w.ray(pad.x, pad.y + 1.8, pad.z, 0, 1, 0, 30).solid;
      nav.close([coreSolid(p)]); const f = new Flow(nav); f.update([nav.nearest(p.x, p.y, p.z)]); const lost = nav.main.filter((i) => !nav.shut[i] && !Number.isFinite(f.cost[i])).length; nav.close([]); expect(lost).toBe(0);
      const want = map.big ? ROBOT.LONG_BIG : ROBOT.LONG, l = route(nav, w, map.spawns[seed], want), long = pathLength(l); let bad = 0, steep = 0;
      for (let d = 0; d < long; d += 0.5) { const q = along(l, d), y = w.floor(q.x, q.y + 0.7, q.z); if (Math.abs(y - q.y) > 0.5) bad++; if (!w.free(q.x, y + 0.02, q.z, 1.2, 0.3)) bad++; }
      for (let i = 1; i < l.length; i++) if (Math.abs(l[i][1] - l[i - 1][1]) > 1.3) steep++;
      if (seed === 1) console.log(`${id}: Strecke ${long} m, ${l.length} Punkte, schlecht ${bad}, freier Himmel ${sky}`); expect(long).toBeGreaterThan(want * 0.85); expect(bad).toBeLessThan(6); expect(steep).toBe(0);
    }
  }, 30000);
});

describe('Generator verteidigen', () => {
  it.each(MAP_IDS)('%s: Zombies finden hin, und ohne Gegenwehr geht er kaputt', (id) => {
    const g = game('abwehr', id), at = g.st.at!; expect(Math.hypot(g.me.move.x - at.x, g.me.move.z - at.z)).toBeLessThan(13);
    // Der Spieler hält sich fern, sonst stellen sich ihm manche nur in den Weg
    const far = [...getMap(id).spawns].sort((a, b) => Math.hypot(b.x - at.x, b.z - at.z) - Math.hypot(a.x - at.x, a.z - at.z))[0];
    g.run(HZ * 320, () => { g.god(); g.at(g.me, far); if (g.room.horde!.pause > 0) g.room.horde!.pause = Math.min(g.room.horde!.pause, 1); });
    expect(g.room.over).toMatch(/^Der Generator ist kaputt/); expect(g.state.koop!.hp).toBe(0); expect(g.said(Call.HALF)).toBe(true); expect(g.room.koop!.won).toBe(false);
  }, 30000);
  it('zehn Wellen überstanden heißt gewonnen, nach jeder repariert er sich', () => {
    const g = game('abwehr'), h = g.room.horde!; g.run(HZ * 4); h.mission!.hurt(CORE.HP * 0.75); expect(g.st.hp).toBe(40);
    g.run(HZ * 400, () => { g.god(); g.clear(); if (h.pause > 1) h.pause = 1; if (h.wave === 1 && h.pause > 0) expect(g.st.hp).toBe(75); });
    expect(g.room.over).toMatch(/^Geschafft/); expect(g.st).toMatchObject({ n: 10, won: true }); g.run(1); for (let i = 0; i < HZ * 13; i++) g.room.step(); expect(g.room.over).toBeNull(); expect(g.st.n).toBe(0);
  });
});

describe('Begleitschutz', () => {
  it.each(MAP_IDS)('%s: fährt mit Begleitung bis ans Ziel', (id) => {
    const g = game('roboter', id), h = g.room.horde!; let t = 0, most = 0;
    g.run(HZ * 400, () => { g.god(); if (h.pause > 0) return; t++; most = Math.max(most, g.mobs().length); const a = g.st.at!; if (t % 15 === 0) g.at(g.me, a); if (t % 45 === 0) g.clear(); if (h.mission!.st.fix >= 0) g.clear(); });
    console.log(`${id}: ${Math.round(t / HZ)} s, bis zu ${most} Zombies`); expect(g.room.over).toMatch(/^Geschafft/); expect(g.st.n).toBe(ROBOT.POINTS); expect(g.me.run!.lv.reduce((a, b) => a + b, 0) + (g.me.side >= 0 ? 1 : 0)).toBeGreaterThan(2);
  }, 30000);
  it('bleibt allein stehen, geht kaputt und wird repariert', () => {
    const g = game('roboter'), m = g.room.horde!.mission!; g.run(HZ * 4); const far = getMap(MAP_IDS[0]).spawns.reduce((a, b) => (Math.hypot(a.x - g.st.at!.x, a.z - g.st.at!.z) > Math.hypot(b.x - g.st.at!.x, b.z - g.st.at!.z) ? a : b)); g.at(g.me, far); g.run(2); const d = g.st.d; g.run(HZ, g.clear); expect(g.st.d).toBe(d);
    m.hurt(1e5); expect(g.st.fix).toBe(0); expect(g.room.over).toBeNull(); g.run(HZ * 2, () => { g.god(); g.clear(); }); expect(g.st.fix).toBe(0); g.run(HZ * 6, () => { g.god(); g.clear(); g.at(g.me, g.st.at!); }); expect(g.st.fix).toBe(-1); expect(g.st.hp).toBe(60); expect(g.st.d).toBeGreaterThan(d);
  });
  it('wer umfällt, kommt zurück, solange einer steht', () => {
    const g = game('roboter', MAP_IDS[0], { crew: 2 }); g.run(HZ * 5, g.god); g.room.kill(g.crew[1], null, -1, false); g.run(HZ * 12, g.god); expect(g.crew[1].alive).toBe(false); g.run(HZ * 3, g.god); expect(g.crew[1].alive).toBe(true); expect(Math.hypot(g.crew[1].move.x - g.me.move.x, g.crew[1].move.z - g.me.move.z)).toBeLessThan(13);
    for (let i = 0; i <= TRIES; i++) { expect(g.room.over).toBeNull(); for (const p of g.crew) g.room.kill(p, null, -1, false); g.run(3); } expect(g.room.over).toBe('Der Roboter ist allein zurückgeblieben');
  });
});

describe('Flucht', () => {
  it.each(MAP_IDS)('%s: ein Bot schafft es bis zum Hubschrauber', (id) => {
    const g = game('flucht', id, { crew: 2, skill: 0.1 }); for (const p of g.crew) p.bot = new Bot(0.9, rng(3 + p.id)); let t = 0;
    g.run(HZ * 600, () => { t++; g.god(); }); console.log(`${id}: ${Math.round(t / HZ)} s, ${g.st.n} Kanister, ${g.room.over}`); expect(g.room.over).toMatch(/^Geschafft/);
  }, 60000);
  it('Kanister nehmen, verlieren, einfüllen; Träger sind langsamer', () => {
    const g = game('flucht', MAP_IDS[0], { crew: 2 }), [a, b] = g.crew; g.run(HZ * 4); g.at(b, g.st.at!); const c = g.st.cans[0], calm = () => { g.god(); g.clear(); }, full = a.perks.speed; expect(g.st.cans.length).toBe(3);
    g.at(a, c); g.run(2, calm); expect(c.by).toBe(a.id); expect(a.perks.speed).toBeCloseTo(full * FLEE.CARRY); expect(a.carry).toBe(1); g.at(a, g.st.cans[1]); g.run(2, calm); expect(g.st.cans.filter((q) => q.by === a.id)).toHaveLength(1);
    g.room.kill(a, null, -1, false); g.run(2, calm); expect(c.by).toBe(0); expect(g.said(Call.DROP)).toBe(true); expect(a.perks.speed).toBeCloseTo(full);
    g.at(b, c); g.run(2, calm); expect(c.by).toBe(b.id); g.run(HZ * 5, () => { calm(); g.at(b, g.st.at!); }); expect(g.st.n).toBe(1); expect(b.carry).toBe(0); expect(g.said(Call.TANK)).toBe(true);
  });
  it('wer mit Kanister rausfliegt, lässt ihn liegen', () => { const g = game('flucht', MAP_IDS[0], { crew: 2 }); g.run(HZ * 4); const c = g.st.cans[0]; g.at(g.crew[1], c); g.run(2, g.god); expect(c.by).toBe(g.crew[1].id); g.room.leave(g.crew[1].id); g.run(2, g.god); expect(c.by).toBe(0); });
});

describe('Boss-Jagd', () => {
  it('sechs Runden, jede mit Boss, zwei Karten dazwischen', () => {
    const g = game('bosse'), h = g.room.horde!, seen: number[][] = []; expect(g.me.run!.due).toBe(1); let was = 0;
    g.run(HZ * 600, () => { g.god(); if (h.pause > 1) h.pause = 1; if (h.wave !== was) { was = h.wave; seen.push([]); } for (const m of g.mobs()) if ([BOSS, QUEEN].includes(m.mob!.kind) && !seen.at(-1)!.includes(m.id)) seen.at(-1)!.push(m.id); if (g.room.tick % 60 === 0) g.clear(); });
    expect(g.room.over).toMatch(/^Geschafft/); expect(seen.map((l) => l.length)).toEqual([1, 1, 1, 2, 2, 3]); expect(g.said(Call.ROUND)).toBe(true);
  });
});

describe('Team gegen Bots', () => {
  it.each(MAP_IDS)('%s: Bots und Spieler kämpfen um die Zonen', (id) => {
    const g = game('sturm', id, { crew: 3, skill: 0.1 }), made = g.crew.map((_, i) => new Bot(0.95, rng(i + 2))); let t = 0;
    // Die Spieler sollen hier wie Menschen zählen, also bekommen sie nur die Eingaben eines Bots
    const party = (g.room as unknown as { party: { drive?: unknown }; nav: Nav }); void party;
    g.run(HZ * 420, () => { t++; g.crew.forEach((p, i) => { if (!p.alive) return; const nav = (g.room as unknown as { nav: Nav }).nav, run = (g.room as unknown as { run: (p: Player, c: unknown) => void }); for (let k = 0; k < 2; k++) run.run.call(g.room, p, made[i].cmd(p, g.room, nav)); }); });
    console.log(`${id}: ${Math.round(t / HZ)} s, ${g.st.n} Zonen, ${g.st.lives} Leben, ${g.room.over}`); expect(g.st.n).toBeGreaterThan(0);
  }, 60000);
  it('Spieler sind immer ein Team, Bots werden mehr, Siegtext passt zur Wertung', () => {
    const g = game('sturm', MAP_IDS[0], { crew: 2 }), bots = () => [...g.room.players.values()].filter((p) => p.bot); expect(g.crew.every((p) => p.team === 1)).toBe(true); expect(bots()).toHaveLength(stormBots(2, 0)); expect(bots().every((p) => p.team === 0)).toBe(true); expect(g.st.lives).toBe(STORM.LIVES + 2 * STORM.EACH); expect(MODES.sturm.sides[1].wins).toBe(STORM_WON);
    const win = () => { const z = g.room.activeZone()!, n = g.st.n; for (let i = 0; i < HZ * 20 && g.st.n === n; i++) { for (const b of bots()) { b.alive = false; b.respawn = 5; } for (const p of g.crew) g.at(p, z); g.god(); g.room.step(); } };
    win(); expect(g.st.n).toBe(1); expect(g.said(Call.ZONE)).toBe(true); expect(bots().length).toBe(stormBots(2, 1)); for (let i = 0; i < 4; i++) win(); expect(g.room.over).toBe(STORM_WON); expect(g.st.won).toBe(true);
  });
  it('ohne Leben ist Schluss', () => { const g = game('sturm'); for (let i = 0; i < 40 && !g.room.over; i++) { if (g.me.alive) { g.room.kill(g.me, null, -1, false); } for (let k = 0; k < HZ * 5 && !g.me.alive && !g.room.over; k++) g.room.step(); } expect(g.room.over).toMatch(/^Keine Leben mehr/); expect(g.st.lives).toBe(0); });
});

it('nach einem Neustart des Servers geht es in jedem Koop-Modus weiter', () => {
  for (const mode of ['abwehr', 'roboter', 'flucht', 'bosse', 'sturm'] as ModeId[]) {
    const g = game(mode); g.run(HZ * 5, g.god); g.st.n = 2; if (g.room.horde) g.room.horde.wave = 3; if (mode === 'roboter') g.st.d = 60; g.run(2, g.god); const saved = JSON.parse(JSON.stringify(g.room.lobby.save())), h = game(mode, MAP_IDS[0], { seed: 77, saved });
    expect(h.st.n, mode).toBe(2); if (mode !== 'sturm') expect(h.st.at).toEqual(g.st.at); if (mode === 'roboter') expect(h.st.d).toBeGreaterThan(59); h.run(HZ * 20, h.god); expect(h.room.over).toBeNull(); if (h.room.horde) expect(h.room.horde.wave).toBe(3);
  }
});
