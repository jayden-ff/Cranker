import { describe, expect, it } from 'vitest';
import { Bot } from '../src/shared/bots';
import { World } from '../src/shared/collision';
import { HEIGHT } from '../src/shared/constants';
import { getMap, mapFor, MAP_IDS, STORY_MAP } from '../src/shared/maps';
import { rng } from '../src/shared/math';
import { Nav } from '../src/shared/nav';
import type { GameEvent, ServerMsg } from '../src/shared/protocol';
import { Room } from '../src/shared/room';
import { DUCKS } from '../src/shared/secrets';
import { closedDoors, offer, reachable, Step, Tale, task, type Story, type StoryState } from '../src/shared/story';
import { Flow, FOREMAN, isMob, KINDS } from '../src/shared/zombies';

const HZ = 30, map = getMap(STORY_MAP), M = map.story!;
type State = Extract<ServerMsg, { t: 'state' }>;
function game(seed = 4, skill = 0.25, saved?: ReturnType<Room['lobby']['save']>) {
  const room = new Room({ id: 'T', map: MAP_IDS[0], mode: 'story', fill: 8, botSkill: skill, rotate: true, seed }, saved), ev: GameEvent[] = []; let state!: State;
  const me = room.join('Ich', 0, null, (d) => { if (typeof d !== 'string') return; const m = JSON.parse(d) as ServerMsg; if (m.t === 'ev') ev.push(...m.l); else if (m.t === 'state') state = m; });
  const story = () => (room.horde!.story as Story), at = (x: number, y: number, z: number) => Object.assign(me.move, { x, y, z, vx: 0, vy: 0, vz: 0, grounded: true });
  /** hinstellen und benutzen */
  const use = (i: number) => { const d = M.doors[i], s = M.spots[i - M.doors.length]; if (d) at(d.x, 0, d.z + 1); else at(s.x, s.y, s.z); room.receive(me.id, JSON.stringify({ t: 'use', i })); };
  const spot = (kind: string, n = 0) => M.doors.length + M.spots.findIndex((s) => s.kind === kind && s.n === n);
  const run = (n: number, god = true) => { for (let i = 0; i < n; i++) { if (god && me.alive) me.hp = me.maxHp; if (me.run?.offer) room.receive(me.id, '{"t":"pick","i":0}'); room.step(); } };
  const said = (n: number) => ev.some((e) => e.e === 'mode' && e.k === 'story' && e.n === n);
  const boss = () => [...room.players.values()].find((p) => p.mob?.kind === FOREMAN && p.alive);
  /** alles bis zur Sirene */
  const toPit = () => {
    const s = story().st; s.pot = 9999; for (const f of s.fuses) use(M.doors.length + f); use(spot('kasten')); for (const c of s.code) use(spot('hebel', c)); use(spot('dynamit')); use(spot('geroell')); at(0, 0, 20); run(HZ * 26);
  };
  return { room, me, ev, get state() { return state; }, story, at, use, spot, run, said, boss, toPit };
}

describe('Map Bergwerk', () => {
  const w = new World(map.solids, ...map.area), nav = new Nav(w, map.killY), main = new Set(nav.main), start = nav.nearest(0, 0, 24);
  /** wohin man vom Hof aus kommt, wenn diese Türen offen sind */
  const open = (doors: number) => { nav.close(closedDoors(M, doors)); const f = new Flow(nav); f.update([start]); return (x: number, y: number, z: number) => { const n = nav.nearest(x, y, z); return n >= 0 && Number.isFinite(f.cost[n]); }; };
  it('Startpunkte, Aufgaben und Enten sind frei und erreichbar, wenn alles offen ist', () => {
    const ok = open(255); for (const s of map.spawns) { expect(w.free(s.x, s.y + 0.02, s.z, HEIGHT)).toBe(true); expect(main.has(nav.nearest(s.x, s.y, s.z))).toBe(true); }
    for (const p of [...M.spots, ...map.loot!, ...DUCKS.bergwerk.map(([x, y, z]) => ({ x, y, z, kind: 'ente' }))]) {
      const name = `${p.kind} ${p.x},${p.z}`; expect(ok(p.x, p.y, p.z), name).toBe(true);
      const near = nav.nodes.some((n, i) => main.has(i) && Math.hypot(n.x - p.x, n.z - p.z) < 2.3 && Math.abs(n.y - p.y) < 1.6); expect(near, name).toBe(true);
    }
  });
  it('jede Tür hält dicht, und zwar genau ihre Gegend', () => {
    const none = open(0); for (const [x, z] of [[-27, 18], [27, 18], [0, -2], [-31, -15], [0, -20], [31, -20]]) expect(none(x, 0, z), `${x},${z}`).toBe(false); expect(none(0, 0, 8)).toBe(true);
    const a = open(1); expect(a(-24, 0, 18)).toBe(true); expect(a(0, 0, -2)).toBe(false); const b = open(1 | 4); expect(b(0, 0, -2)).toBe(true); expect(b(24, 0, 18)).toBe(false); expect(b(0, 0, -20)).toBe(false); expect(b(-31, 0, -15)).toBe(false);
    const c = open(16 | 64); expect(c(0, 0, -20)).toBe(true); expect(c(31, 0, -20)).toBe(false);
  });
  it('über die Wände kommt keiner, und Türen gehören nur zu ihrer Welt', () => {
    for (const d of M.doors) expect(w.ray(d.x - (d.w < 2 ? 3 : 0), 12, d.z - (d.d < 2 ? 3 : 0), d.w < 2 ? 1 : 0, 0, d.w < 2 ? 0 : 1, 6).solid).not.toBeNull();
    const v = new World(map.solids, ...map.area), n = map.solids.length; v.close(closedDoors(M, 0)); expect(v.free(-13.5, 0.02, 18, HEIGHT)).toBe(false); expect(w.free(-13.5, 0.02, 18, HEIGHT)).toBe(true); v.close(closedDoors(M, 1)); expect(v.free(-13.5, 0.02, 18, HEIGHT)).toBe(true); expect(v.free(13.5, 0.02, 18, HEIGHT)).toBe(false); expect(map.solids).toHaveLength(n);
  });
  it('Story und Bergwerk gehören fest zusammen', () => { expect(mapFor('story', MAP_IDS[2])).toBe('bergwerk'); expect(mapFor('ffa', 'bergwerk')).toBe(MAP_IDS[0]); expect(mapFor('ffa', MAP_IDS[2])).toBe(MAP_IDS[2]); expect(MAP_IDS).not.toContain('bergwerk'); });
});

describe('Zombie-Story', () => {
  it('Abschüsse füllen die Kasse, Türen kosten und gehen dann auf', () => {
    const g = game(), s = g.story().st; expect(g.room.map.id).toBe('bergwerk'); g.use(0); expect(s.doors).toBe(0); g.at(0, 0, 24); g.run(HZ * 6);
    const m = [...g.room.players.values()].find((p) => p.mob)!; expect(m.move.x).toBeGreaterThan(-13); expect(m.move.x).toBeLessThan(13); expect(m.move.z).toBeGreaterThan(3); g.room.kill(m, g.me, 0, true); expect(s.pot).toBe(90);
    s.pot = 450; expect(g.room.world.free(-13.5, 0.02, 18, HEIGHT)).toBe(false); g.use(0); expect(s.pot).toBe(50); expect(s.doors).toBe(1); expect(g.room.world.free(-13.5, 0.02, 18, HEIGHT)).toBe(true); expect(g.room.world.free(13.5, 0.02, 18, HEIGHT)).toBe(false);
    g.run(HZ); expect(g.state.story!.doors).toBe(1); expect(g.said(Tale.DOOR)).toBe(true);
  });
  it('von weit weg geht nichts, und Unsinn schadet nicht', () => {
    const g = game(), s = g.story().st; s.pot = 5000; g.at(0, 0, 24); for (const i of [0, 1, 99, -1, 1.5, '0', null]) g.room.receive(g.me.id, JSON.stringify({ t: 'use', i })); expect(s.doors).toBe(0); expect(s.pot).toBe(5000);
  });
  it('Rätsel: Sicherungen, Hebel in der richtigen Reihenfolge, Dynamit', () => {
    const g = game(), s = g.story().st; s.pot = 0; g.use(g.spot('kasten')); expect(s.step).toBe(Step.FUSES); g.use(g.spot('hebel', s.code[0])); expect(s.right).toBe(0);
    for (const f of s.fuses) g.use(M.doors.length + f); expect(s.got).toBe(7); g.use(g.spot('kasten')); expect(s.step).toBe(Step.LEVERS);
    g.use(g.spot('hebel', s.code[0])); expect(s.right).toBe(1); g.use(g.spot('hebel', s.code[3])); expect(s.right).toBe(0); expect(g.me.alive).toBe(true); for (const c of s.code) g.use(g.spot('hebel', c)); expect(s.step).toBe(Step.FETCH); expect(s.doors & 32).toBe(32);
    g.use(g.spot('geroell')); expect(s.step).toBe(Step.FETCH); g.use(g.spot('dynamit')); g.use(g.spot('geroell')); expect(s.step).toBe(Step.BURN); g.at(0, 0, 20); g.run(HZ * 20); expect(s.doors & 64).toBe(0); g.run(HZ * 6); expect(s.doors & 64).toBe(64); expect(s.step).toBe(Step.SIREN);
  });
  it('vier blaue Lampen öffnen die geheime Kammer, der Schatz bringt Upgrades', () => {
    const g = game(), s = g.story().st; for (let n = 0; n < 4; n++) { expect(s.doors & 128).toBe(0); g.use(g.spot('lampe', n)); } expect(s.doors & 128).toBe(128); g.use(g.spot('schatz')); expect(s.pot).toBe(1500); expect(g.me.run!.due).toBeGreaterThan(1); g.use(g.spot('schatz')); expect(s.pot).toBe(1500);
  });
  it('Automaten: Upgrade wird teurer, Waffenkiste bietet drei Waffen', () => {
    const g = game(), s = g.story().st; g.run(HZ); s.pot = 2000; g.use(g.spot('upgrade')); expect(s.pot).toBe(1400); expect(g.me.run!.offer).toHaveLength(3); g.use(g.spot('waffen')); expect(s.pot).toBe(1400); g.run(2); g.use(g.spot('waffen')); expect(s.pot).toBe(900); expect(new Set(g.me.run!.offer).size).toBe(3); expect(g.me.run!.offer!.every((c) => c >= 100)).toBe(true); expect(offer(M, s, g.spot('upgrade'))!.cost).toBe(800);
  });
  it('Endboss: Schild an jeder Drittelmarke, Strom aus, am Ende gewonnen', () => {
    const g = game(), { room, me } = g; g.toPit(); const s = g.story().st, mate = room.join('Zwei', 0, null, () => {}); room.kill(mate, null, -1, false); g.use(g.spot('sirene')); expect(s.step).toBe(Step.BOSS); expect(mate.alive).toBe(true); room.leave(mate.id);
    for (const phase of [1, 2]) {
      const b = g.boss()!, hit = () => room.damage(b, me, 1e6, 0, false, 0, 0, 0); b.shield = 0; hit(); expect(b.alive).toBe(true); expect(s.phase).toBe(phase); expect(s.shield).toBe(true); expect(b.hp / b.maxHp).toBeCloseTo((3 - phase) / 3); hit(); expect(b.hp / b.maxHp).toBeCloseTo((3 - phase) / 3);
      for (let n = 0; n < 3; n++) { expect(s.shield).toBe(true); g.use(g.spot('strom', n)); } expect(s.shield).toBe(false); g.at(0, 0, -11); g.run(HZ * 12);
    }
    const b = g.boss()!; room.damage(b, me, 1e6, 0, false, 0, 0, 0); expect(s.step).toBe(Step.DONE); g.run(HZ * 4); expect(room.over).toMatch(/^Geschafft/); expect([...room.players.values()].filter((p) => p.mob)).toHaveLength(0);
    g.run(HZ * 13); expect(room.over).toBeNull(); expect(room.map.id).toBe('bergwerk'); expect(g.story().st.step).toBe(0); expect(room.world.free(0, 0.02, 3, HEIGHT)).toBe(false);
  }, 30000);
  it('der Boss trifft, stürmt, wirft Steine und bleibt in der Grube', () => {
    const g = game(9, 0.5); g.toPit(); g.use(g.spot('sirene')); g.ev.length = 0; let charge = 0, lost = 0; const a = rng(5);
    for (let i = 0; i < HZ * 60; i++) { if (i % 60 === 0) g.at((a() - 0.5) * 30, 0, -10 - a() * 5); if (!g.room.world.free(g.me.move.x, g.me.move.y + 0.01, g.me.move.z, 1.6)) g.at(0, 0, -11); g.run(1); const b = g.boss()!; if (Math.hypot(b.move.vx, b.move.vz) > 9) charge++; if (!g.room.world.free(b.move.x, b.move.y + 0.01, b.move.z, 1.7, 0.36)) lost++; expect(b.move.z).toBeLessThan(5); }
    const n = (f: (e: GameEvent) => boolean) => g.ev.filter(f).length; expect(charge).toBeGreaterThan(20); expect(lost).toBeLessThan(10); expect(n((e) => e.e === 'aura' && e.k === 'mark')).toBeGreaterThan(10); expect(n((e) => e.e === 'boom')).toBeGreaterThan(5); expect(n((e) => e.e === 'hurt')).toBeGreaterThan(3);
  }, 30000);
  it('alle raus heißt verloren, danach geht es von vorn los', () => { const g = game(); g.run(HZ * 5); g.room.kill(g.me, null, -1, false); g.run(3); expect(g.room.over).toMatch(/Welle/); });
  it('nach einem Neustart des Raums geht es weiter, der Bosskampf beginnt neu', () => {
    const g = game(); g.toPit(); g.use(g.spot('sirene')); g.run(HZ); const saved = JSON.parse(JSON.stringify(g.room.lobby.save())), h = game(8, 0.25, saved), s = h.story().st; expect(h.room.mode).toBe('story'); expect(s.step).toBe(Step.SIREN); expect(s.doors & 64).toBe(64); expect(h.room.world.free(0, 0.02, -7.5, HEIGHT)).toBe(true); expect(s.pot).toBeGreaterThan(5000);
  });
  it('Zombies finden durch offene Türen und tauchen nie hinter geschlossenen auf', () => {
    const g = game(6, 0.1), s = g.story().st; g.me.bot = new Bot(1, rng(3)); let bad = 0, steps = 0, ms = 0;
    for (let i = 0; i < HZ * 150 && !g.room.over; i++) { if (i === HZ * 40) { s.pot = 5000; g.use(0); g.use(2); } const t = performance.now(); g.run(1); ms += performance.now() - t; steps++; for (const p of g.room.players.values()) if (isMob(p.look) && p.alive && (p.move.x > 14.3 && p.move.z > 3.8 || p.move.z < -8.3)) bad++; }
    console.log(`Bergwerk: Welle ${g.state.wave!.n}, Kasse ${s.pot}, ${(ms / steps).toFixed(2)} ms im Schnitt`); expect(bad).toBe(0); expect(g.me.kills).toBeGreaterThan(15);
  }, 60000);
  it('Hinweise passen: jede Aufgabe hat einen Text und ist an Ort und Stelle erreichbar', () => {
    const s: StoryState = { ...game().story().st }; for (let k = 0; k <= Step.BOSS; k++) { s.step = k; s.got = 7; s.shield = true; const t = task(M, s); expect(t.text.length).toBeGreaterThan(8); if (t.at && k !== Step.BURN) expect(reachable(M, s, t.at.x, t.at.y, t.at.z)).toBeGreaterThanOrEqual(M.doors.length); }
    expect(KINDS[FOREMAN].boss).toBeTruthy();
  });
});
