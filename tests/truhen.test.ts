import { describe, expect, it } from 'vitest';
import { World } from '../src/shared/collision';
import { newMove, stepMove } from '../src/shared/movement';
import { getMap, MAP_IDS, mapFor, mapsFor, type MapId } from '../src/shared/maps';
import { Nav } from '../src/shared/nav';
import type { GameEvent } from '../src/shared/protocol';
import type { Saved } from '../src/shared/lobby';
import type { Rules } from '../src/shared/party';
import { Room, ROYALE, type Player } from '../src/shared/room';
import { SERVER_HZ } from '../src/shared/constants';
import { KNIFE } from '../src/shared/weapons';
import { FRONT, isOpen, Loot, toDrop, zoneAt, type LastState, DROP } from '../src/shared/truhen';

type Mode = 'skyblock' | 'royale';
const open = (mode: Mode, fill = 1, saved?: Saved, map: MapId = 'hafen') => new Room({ id: 'T', mode, map, fill, botSkill: 0.4, rotate: false, seed: 7 }, saved);
const party = (r: Room) => (r as unknown as { party: Rules }).party;
const last = (r: Room) => party(r).state!().last as LastState;
const guns = (p: Player) => p.gun.weapons.filter((w) => w >= 0 && w !== KNIFE);
/** Kleiner Gast, der mitliest */
function guest(r: Room, name = 'Ada') { const ev: GameEvent[] = [], p = r.join(name, 0, null, (d) => { if (typeof d === 'string') { const m = JSON.parse(d); if (m.t === 'ev') ev.push(...m.l); } }); return { p, ev }; }
const run = (r: Room, s: number) => { for (let i = 0; i < s * SERVER_HZ; i++) r.step(); };
const put = (p: { move: { x: number; y: number; z: number; vx: number; vy: number; vz: number } }, o: { x: number; y: number; z: number }) => Object.assign(p.move, { x: o.x, y: o.y + 0.02, z: o.z, vx: 0, vy: 0, vz: 0 });
const front = (c: { x: number; y: number; z: number; rot: number }) => ({ x: c.x + FRONT[c.rot & 3][0] * 1.3, y: c.y, z: c.z + FRONT[c.rot & 3][1] * 1.3 });
const use = (r: Room, id: number, i: number) => r.receive(id, JSON.stringify({ t: 'use', i }));

describe.each((['skyblock', 'royale'] as const).flatMap((mode) => mapsFor(mode).map((def) => [mode, def] as const)))('%s / %s', (mode, def) => {
  const map = getMap(def), room = (m: Mode, fill = 1, saved?: Saved) => open(m, fill, saved, def);
  it('hat eine eigene Map, die in keinem anderen Modus auftaucht', () => { expect(MAP_IDS).not.toContain(def); expect(map.chests!.length).toBeGreaterThan(30); expect(new Set(map.chests!.map((c) => c.tier)).size).toBe(3); });
  it('hat nur Truhen, an die man herankommt', () => {
    const w = new World(map.solids, ...map.area), nav = new Nav(w, map.killY, true);
    for (const c of map.chests!) { const f = front(c); expect(Math.abs(w.floor(f.x, f.y + 0.3, f.z) - c.y), `Boden vor ${c.x},${c.z}`).toBeLessThan(0.6); expect(nav.nearest(f.x, f.y, f.z), `Weg zu ${c.x},${c.z}`).toBeGreaterThanOrEqual(0); }
  });
  // Battle Royale beginnt am Gleitschirm in der Luft, dort gibt es noch keinen Weg
  it('hat Sprungfelder und Startpunkte, von denen man überall hinkommt', () => {
    const w = new World(map.solids, ...map.area), nav = new Nav(w, map.killY, true), main = new Set(nav.main);
    for (const s of map.spawns) { expect(w.free(s.x, s.y + 0.02, s.z, 1.8), `Start ${s.x},${s.z}`).toBe(true); if (mode === 'skyblock') expect(main.has(nav.nearest(s.x, s.y, s.z)), `Start ${s.x},${s.z}`).toBe(true); }
    for (const s of map.solids) if (s.pad) { const x = (s.x0 + s.x1) / 2, z = (s.z0 + s.z1) / 2, m = newMove(x, s.y1, z); m.grounded = true; do stepMove(m, { seq: 0, buttons: 0, yaw: 0, pitch: 0, slot: 0, viewTick: 0 }, w, 1); while (!m.grounded && m.y > map.killY); expect(m.grounded, `Sprungfeld ${x},${z}`).toBe(true); expect(Math.hypot(m.x - x, m.z - z), `Sprungfeld ${x},${z}`).toBeGreaterThan(6); }
  });
  it('startet mit Messer, Truhe füllt die Hände', () => {
    const r = room(mode), { p } = guest(r), q = guest(r, 'Bea').p; run(r, 1); expect(p.gun.weapons).toEqual([KNIFE, -1]);
    const i = map.chests!.findIndex((c) => c.tier === 2); put(q, map.spawns[3]); put(p, { ...front(map.chests![i]), x: 0, z: 0, y: 60 }); use(r, p.id, i); r.step(); expect(isOpen(last(r), i), 'von weitem geht nichts auf').toBe(false);
    put(p, front(map.chests![i])); use(r, p.id, i); run(r, 2.5); expect(isOpen(last(r), i)).toBe(true); expect(guns(p).length + last(r).drops.length).toBeGreaterThan(1);
    // Was liegt, lässt sich holen und gegen das tauschen, was man hält
    const gun = last(r).drops.map(toDrop).find((d) => d.kind === Loot.GUN); if (gun) { put(p, gun); use(r, p.id, DROP + gun.id); run(r, 0.1); expect(p.gun.weapons).toContain(gun.a); }
    expect(guns(p).length).toBeGreaterThan(0);
  });
  it('lässt beim Umfallen alles liegen, der Letzte gewinnt und danach geht es neu los', () => {
    const r = room(mode), { p } = guest(r), q = guest(r, 'Bea').p; run(r, 1); const i = map.chests!.findIndex((c) => c.tier === 2); put(p, front(map.chests![i])); use(r, p.id, i); run(r, 2.5); const n = last(r).drops.length;
    put(q, map.spawns[5]); p.hp = 0.01; put(p, { x: 0, y: map.killY - 5, z: 0 }); run(r, 0.2); expect(p.alive).toBe(false); expect(last(r).drops.length).toBeGreaterThanOrEqual(n); expect(last(r).left).toBe(1);
    run(r, 3); expect(party(r).rank!(q)).toBeGreaterThan(party(r).rank!(p)); expect(p.alive, 'nur ein Leben').toBe(false);
    run(r, 40); expect(p.alive).toBe(true); expect(last(r).left).toBe(2); expect(last(r).open.every((b) => b === 0)).toBe(true);
  });
  it('wartet allein und lässt späte Gäste erst zusehen', () => {
    const r = room(mode), { p } = guest(r); run(r, 20); expect(p.alive).toBe(true); expect(last(r).zone.t).toBe(0);
    const q = guest(r, 'Bea').p; run(r, 40); expect(last(r).left).toBe(2); expect(q.alive).toBe(true); const c = guest(r, 'Cem').p; run(r, 1); expect(c.alive).toBe(false);
  });
  it('tut weh außerhalb des Kreises', () => {
    const r = room(mode), { p } = guest(r), q = guest(r, 'Bea').p; run(r, 2); let t = 0;
    while (last(r).zone.n < 2 && t++ < 200) { const z = zoneAt(last(r).zone, 0); for (const o of [p, q]) { put(o, { x: z.x, y: 0, z: z.z }); o.hp = 100; } run(r, 1); }
    expect(last(r).zone.n).toBeGreaterThanOrEqual(2); const s = map.spawns.find((o) => Math.hypot(o.x - last(r).zone.x, o.z - last(r).zone.z) > last(r).zone.r + 3) ?? { x: map.area[0] - 3, z: map.area[1] - 3 }; p.hp = 100; for (let i = 0; i < SERVER_HZ * 3; i++) { put(p, { x: s.x, y: 30, z: s.z }); r.step(); } expect(p.hp).toBeLessThan(100);
  });
  it('übersteht einen Neustart mitten in der Runde', () => {
    const r = room(mode, 6); guest(r); run(r, 5); const saved = JSON.parse(JSON.stringify(r.lobby.save())); const n = room(mode, 6, saved); guest(n); run(n, 5); expect(last(n).left).toBeGreaterThan(1); expect([...n.players.values()].filter((p) => !p.bot).every((p) => p.alive)).toBe(true);
  });
  it('lässt niemanden minutenlang nur Bots zusehen', () => {
    const r = room(mode, 10), { p } = guest(r); run(r, 1); put(p, { x: 0, y: map.killY - 9, z: 0 }); run(r, 1); expect(p.alive).toBe(false); run(r, 8); expect(r.over).toBeNull(); run(r, 8); expect(r.over).toBeTruthy();
  });
  it('spielen Bots bis zum Ende', () => {
    const r = room(mode, 10); const { p } = guest(r); r.step(); expect(r.players.size).toBe(mode === 'royale' ? ROYALE : 10); put(p, map.spawns[0]);
    let armed = 0, t = 0, kills = 0; while (!r.over && t++ < 420 * SERVER_HZ) { r.step(); if (p.alive) p.hp = 100; if (t % 60 === 0) armed = Math.max(armed, [...r.players.values()].filter((b) => b.bot && guns(b).length).length); kills = Math.max(kills, [...r.players.values()].reduce((n, b) => n + b.kills, 0)); }
    console.log(mode, 'Runde', Math.round(t / SERVER_HZ), 's, bewaffnet', armed, 'Abschüsse', kills); expect(kills).toBeGreaterThan(3);
    expect(armed).toBeGreaterThan(5); expect(r.over).toBeTruthy();
  }, 60000);
});

describe('Auswahl der Skyblock-Maps', () => {
  const list = mapsFor('skyblock');
  it('läuft auf der gewählten Map, sonst auf der ersten', () => { for (const m of list) expect(mapFor('skyblock', m)).toBe(m); expect(mapFor('skyblock', 'hafen')).toBe(list[0]); expect(mapFor('ffa', list[1])).toBe(MAP_IDS[0]); });
  it('wechselt nach der Runde weiter und lässt in öffentlichen Räumen nur über Skyblock-Maps abstimmen', () => {
    const r = new Room({ id: 'T', mode: 'skyblock', map: list[0], fill: 1, botSkill: 0.4, rotate: true, open: true, seed: 7 }), seen = new Set<string>();
    for (let i = 0; i < list.length; i++) { const v = (r.lobby.open(), r.lobby.votes); expect(v.length).toBe(4); expect(new Set(v.map((c) => c.map)).size).toBe(4); for (const c of v) { expect(c.mode).toBe('skyblock'); expect(list).toContain(c.map); } seen.add(v[0].map); r.start('skyblock', v[0].map); }
    expect(seen.size).toBe(list.length);
  });
});
