import { describe, expect, it } from 'vitest';
import { Btn, type Cmd } from '../src/shared/constants';
import { Form, formOf } from '../src/shared/looks';
import { MAP_IDS } from '../src/shared/maps';
import { MIX, MODES, type ModeId } from '../src/shared/modes';
import { AIR, BOMB, GIANT_HP, ICE, KNIFE, LAVA, lavaLevel, lavaY, MAX_BULLETS, ringR, RULE_TIME, RULES } from '../src/shared/party';
import { encodeCmds, type ServerMsg } from '../src/shared/protocol';
import { HIDE } from '../src/shared/hide';
import { PROPS, propOf } from '../src/shared/looks';
import { World } from '../src/shared/collision';
import { getMap } from '../src/shared/maps';
import { Nav } from '../src/shared/nav';
import { hitFigure, Room, type Player } from '../src/shared/room';
import { NO_PERKS } from '../src/shared/weapons';

/** Raum mit n Menschen, die alle freigegeben sind */
function table(mode: ModeId, n = 3) {
  const room = new Room({ id: 'T', map: MAP_IDS[0], mode, fill: 1, botSkill: 0, rotate: false, seed: 7 }); let state: Extract<ServerMsg, { t: 'state' }> | null = null; const kills: number[] = [];
  const all = Array.from({ length: n }, (_, i) => room.join('P' + i, 0, null, (d) => { if (i || typeof d !== 'string') return; const m = JSON.parse(d) as ServerMsg; if (m.t === 'state') state = m; else if (m.t === 'ev') for (const e of m.l) if (e.e === 'kill') kills.push(e.w); }));
  const secs = (s: number, each?: () => void) => { for (let i = 0; i < s * 30; i++) { each?.(); room.step(); } };
  /** alle weit auseinander stellen */
  const apart = () => all.forEach((p, i) => { const s = room.map.spawns[i * 3]; Object.assign(p.move, { x: s.x, y: s.y, z: s.z, vx: 0, vy: 0, vz: 0 }); });
  const shoot = (p: Player, seq: number, b: number = Btn.FIRE) => room.receive(p.id, encodeCmds([{ seq, buttons: b, yaw: p.yaw, pitch: 0, slot: 0, viewTick: room.tick } as Cmd]));
  return { room, all, secs, apart, kills, shoot, state: () => state! };
}
/** Nur Bots spielen eine ganze Runde */
function bots(mode: ModeId, map: (typeof MAP_IDS)[number], secs = 330, fill = 5) {
  const room = new Room({ id: 'T', map, mode, fill, botSkill: 0.3, rotate: false, seed: 5 }), n = { kill: 0, by: 0, news: {} as Record<string, number> };
  const p = room.join('Zuschauer', 0, null, (d) => { if (typeof d !== 'string') return; const m = JSON.parse(d) as ServerMsg; if (m.t === 'ev') for (const e of m.l) if (e.e === 'kill') { n.kill++; if (e.by) n.by++; } else if (e.e === 'mode') n.news[e.k] = (n.news[e.k] ?? 0) + 1; });
  let t = 0; for (; t < secs * 30 && !room.over; t++) room.step();
  console.log(mode, map, room.over, 'nach', Math.round(t / 30), 's', JSON.stringify(n), room.teams.join(':'), [...room.players.values()].map((q) => Math.floor(q.score)).join(' '), 'Zuschauer', Math.floor(p.score));
  return { room, n };
}

describe('Heiße Bombe', () => {
  it('Berühren gibt sie weiter, wer sie am Ende hat, geht hoch, die anderen bekommen einen Punkt', () => {
    const { room, all, secs, apart, kills, state } = table('bombe'); apart(); secs(BOMB.PAUSE + 1.5); expect(room.gold).toBeGreaterThan(0);
    const h = room.players.get(room.gold)!, o = all.find((p) => p !== h)!, rest = all.find((p) => p !== h && p !== o)!; expect(h.gun.weapons[0]).toBe(KNIFE); expect(o.gun.weapons[0]).toBe(AIR);
    Object.assign(h.move, { x: o.move.x + 0.6, y: o.move.y, z: o.move.z }); room.step(); expect(room.gold).toBe(o.id); expect(h.gun.weapons[0]).toBe(AIR);
    // nicht sofort zurück
    secs(0.5); expect(room.gold).toBe(o.id); apart();
    secs(BOMB.FUSE + BOMB.EXTRA); expect(kills).toEqual([-2]); expect(o.score).toBe(0); expect(h.score).toBe(1); expect(rest.score).toBe(1); expect(state().party).toBeDefined();
  });
  it('bleibt nicht hängen, wenn der Träger geht', () => { const { room, secs, apart } = table('bombe'); apart(); secs(BOMB.PAUSE + 1.5); const id = room.gold; room.leave(id); secs(3); expect(room.gold).toBeGreaterThan(0); expect(room.gold).not.toBe(id); });
});

it('Eine Kugel: kein Nachladen, ein Treffer reicht, ein Abschuss gibt eine Kugel', () => {
  const { room, all: [a, b], secs, shoot } = table('einekugel', 2); secs(2); expect(a.gun.ammo[0]).toBe(1);
  shoot(a, 1); secs(3); expect(a.gun.ammo[0]).toBe(0); expect(a.gun.reload).toBe(0);
  room.damage(b, a, 20, 15, false, 0, 0, 0); expect(b.alive).toBe(false); expect(a.gun.ammo[0]).toBe(1); expect(a.score).toBe(1);
  a.gun.ammo[0] = MAX_BULLETS; secs(4); room.damage(b, a, 20, 15, false, 0, 0, 0); expect(a.gun.ammo[0]).toBe(MAX_BULLETS);
});

it('Rausschubsen: Punkte nur im Kreis, allein am meisten, ein Schubs in den Abgrund zählt', () => {
  const { room, all: [a, b], secs } = table('schubsen', 2), z = room.map.zones[0], put = (p: Player, x: number) => Object.assign(p.move, { x, y: z.y, z: z.z, vx: 0, vy: 0, vz: 0 });
  secs(1, () => { put(a, z.x); put(b, z.x + 60); }); expect(a.score).toBeCloseTo(1, 1); expect(b.score).toBe(0);
  secs(1, () => { put(a, z.x); put(b, z.x + 1); }); expect(a.score).toBeCloseTo(1.5, 1); expect(b.score).toBeCloseTo(0.5, 1);
  b.shield = 0; room.damage(b, a, 15, AIR, false, 0, 0, 0); expect(b.hp).toBe(100); const s = a.score; b.move.y = -60; put(a, z.x + 60); room.step(); expect(b.alive).toBe(false); expect(a.score).toBeCloseTo(s + 3, 1);
});

describe('Zufallsregeln', () => {
  it('jede Regel kommt einmal dran und hinterlässt nichts', () => {
    const { room, all: [a, b], secs, state } = table('zufall', 2), seen = new Set<number>();
    for (let i = 0; i < RULES.length && !room.over; i++) {
      room.time = 300; secs(i ? RULE_TIME : 1); const n = state().party!.rule!, u = RULES[n]; seen.add(n);
      expect(a.perks).toEqual({ ...NO_PERKS, ...u.perks }); expect(formOf(state().players[0].look)).toBe(u.form ?? 0); if (u.gun !== undefined && a.alive) expect(a.gun.weapons[0]).toBe(u.gun); expect(b.form).toBe(u.form ?? 0);
    }
    expect(seen.size).toBe(RULES.length);
  });
  it('große Köpfe sind auch wirklich leichter zu treffen', () => {
    const q = { x: 0, y: 0, z: -10, crouched: false, lean: 0, yaw: 0 }; expect(hitFigure(0.5, 1.9, 0, 0, 0, -1, q, 0).t).toBe(Infinity); const h = hitFigure(0.5, 1.9, 0, 0, 0, -1, { ...q, skull: 2 }, 0); expect(h.head).toBe(true); expect(h.t).toBeLessThan(11);
  });
});

describe('Boden ist Lava', () => {
  it.each(MAP_IDS)('auf %s bleibt bei jeder Flut genug trocken', (id) => {
    const m = getMap(id), nav = new Nav(new World(m.solids, ...m.area), m.killY);
    for (const d of LAVA.DRY) { const h = lavaLevel(nav, d), n = nav.main.filter((i) => nav.nodes[i].y > h + 0.3).length / nav.main.length; expect(h).toBeGreaterThan(0.3); expect(n).toBeGreaterThan(0.05); expect(n).toBeLessThan(0.42); }
  });
  it('wer unten bleibt, verbrennt, wer oben steht, bekommt einen Punkt', () => {
    const { room, all: [a, b], secs, state, kills } = table('lava', 2); room.step(); const l = state().party!.lava!, hold = () => { a.move.y = l.top + 3; a.move.vy = 0; if (b.alive && b.move.y > 3) b.move.y = 0; };
    expect(lavaY({ ...l, t: 0 })).toBe(l.base); expect(lavaY({ ...l, t: LAVA.CALM + LAVA.RISE + 1 })).toBeCloseTo(l.top);
    secs(LAVA.CALM + LAVA.RISE + 3, hold); expect(kills).toContain(-3); expect(b.deaths).toBeGreaterThan(0); secs(LAVA.HIGH - 2, hold); expect(a.score).toBe(1); expect(b.score).toBe(0);
  });
});

it('Riesenjagd: nur der Riese ist ein Ziel, und wer ihn fällt, übernimmt', () => {
  const { room, all, secs, state } = table('riese'); secs(4); const h = room.players.get(room.gold)!, [a, b] = all.filter((p) => p !== h); expect(h.hp).toBe(GIANT_HP); expect(formOf(state().players.find((p) => p.id === h.id)!.look)).toBe(Form.GIANT);
  secs(2); room.damage(a, b, 50, 0, false, 0, 0, 0); expect(a.hp).toBe(100); for (let i = 0; i < 40 && h.alive; i++) room.damage(h, a, 50, 0, false, 0, 0, 0); expect(h.alive).toBe(false); expect(a.score).toBeGreaterThanOrEqual(10);
  secs(3); expect(room.gold).toBe(a.id); expect(a.hp).toBe(GIANT_HP); expect(h.form).toBe(0); expect(h.maxHp).toBe(100);
});

it('Einfrieren: Mitspieler tauen auf, ein ganzes eingefrorenes Team gibt einen Punkt', () => {
  const { room, all, secs, shoot } = table('eis', 4), red = all.filter((p) => p.team === 0), blue = all.filter((p) => p.team === 1), hit = (o: Player) => room.damage(o, blue[0], 150, 0, false, 0, 0, 0), far = () => Object.assign(red[1].move, { x: red[0].move.x + 30 });
  secs(2, far); hit(red[0]); expect(red[0].alive).toBe(true); expect(red[0].form).toBe(Form.ICE); expect(blue[0].score).toBe(2);
  const x = red[0].move.x, z = red[0].move.z; for (let i = 0; i < 20; i++) { shoot(red[0], i + 1, Btn.F); far(); room.step(); } expect(Math.hypot(red[0].move.x - x, red[0].move.z - z)).toBeLessThan(0.3);
  secs(ICE.THAW + 0.3, () => Object.assign(red[1].move, { x: red[0].move.x + 1, y: red[0].move.y, z: red[0].move.z })); expect(red[0].form).toBe(0); expect(red[1].score).toBe(2);
  secs(1.5); hit(red[0]); hit(red[1]); secs(0.5); expect(room.teams).toEqual([0, 1]); secs(ICE.PAUSE + 0.2); expect(red.every((p) => p.form === 0 && p.hp === 100 && !p.perks.still)).toBe(true);
});

describe('Verstecken', () => {
  it('Sucher werden ausgelost, Gefundene suchen mit, am Ende gewinnen die Sucher', () => {
    const { room, all, secs, shoot, state, apart } = table('verstecken', 4); apart(); secs(1); expect(all.every((p) => propOf(room.shape(p)) >= 0 && p.team === 1)).toBe(true);
    secs(HIDE.DRAW); const s = all.find((p) => p.team === 0)!, hid = all.filter((p) => p.team === 1); expect(hid.length).toBe(3); expect(s.form).toBe(0); expect(s.perks.still).toBe(true); expect(state().party!.decoys!.length).toBeGreaterThan(15);
    const was = hid[0].form; shoot(hid[0], 1, Btn.RELOAD); room.step(); expect(hid[0].form).not.toBe(was); expect(hid[0].gun.reload).toBe(0);
    room.damage(hid[0], s, 50, 5, false, 0, 0, 0); expect(hid[0].hp).toBe(100); secs(HIDE.SEEK); expect(s.perks.still).toBeFalsy();
    const p = hid[0].score; shoot(hid[0], 2, 0); room.step(); shoot(hid[0], 3, Btn.FIRE); room.step(); expect(hid[0].score).toBeGreaterThan(p + 1.9); expect(hid[0].gun.ammo[0]).toBe(12);
    for (const h of hid) { room.damage(h, s, 200, 5, false, 0, 0, 0); expect(h.team).toBe(0); expect(h.form).toBe(0); } secs(0.2); expect(room.over).toBe(MODES.verstecken.sides[0].wins); expect(room.teams).toEqual([4, 0]);
  });
  it('ein Schuss ins Leere kostet Leben, einer auf einen Gegenstand trifft', () => {
    const { room, all, secs, shoot, apart } = table('verstecken', 2); apart(); secs(HIDE.SEEK + 1); const s = all.find((p) => p.team === 0)!, h = all.find((p) => p.team === 1)!;
    shoot(s, 1); room.step(); expect(s.hp).toBeCloseTo(100 - HIDE.MISS); const q = { x: 0, y: 0, z: -5, crouched: false, lean: 0, yaw: 0, prop: 3 }; expect(hitFigure(0, 1.2, 0, 0, 0, -1, q, 0).t).toBe(Infinity); expect(hitFigure(0, 0.5, 0, 0, 0, -1, q, 0).t).toBeCloseTo(5 - PROPS[3].w); expect(h.alive).toBe(true);
  });
  it('wer übrig bleibt, gewinnt', () => { const { room, all, secs, apart } = table('verstecken', 3); apart(); secs(MODES.verstecken.time + 1); expect(room.over).toBe(MODES.verstecken.sides[1].wins); expect(all.filter((p) => p.team === 1).length).toBe(2); });
});

it('Letzter übrig: am Anfang liegt auf jeder Map jeder Startpunkt im Kreis', () => {
  for (const map of MAP_IDS) for (let seed = 1; seed < 7; seed++) {
    const room = new Room({ id: 'T', map, mode: 'letzter', fill: 0, botSkill: 0, rotate: false, seed }), o = room["party"]!.state!().ring!;
    for (const q of room.map.spawns) expect(Math.hypot(q.x - o.x, q.z - o.z), map).toBeLessThan(ringR(o, 5));
  }
});

it('Letzter übrig: ein Leben, Kreis tut weh, der Letzte bekommt drei Punkte', () => {
  const { room, all: [a, b, c], secs, state } = table('letzter'); secs(2); room.damage(b, a, 200, 0, false, 0, 0, 0); secs(4); expect(b.alive).toBe(false); expect(a.score).toBe(1);
  const l = state().party!.ring!; Object.assign(a.move, { x: l.x, y: l.y + 0.1, z: l.z }); const spot = { ...room.map.spawns.sort((p, q) => Math.hypot(q.x - l.x, q.z - l.z) - Math.hypot(p.x - l.x, p.z - l.z))[0] };
  secs(70, () => { if (c.alive) Object.assign(c.move, { x: spot.x, y: spot.y, z: spot.z }); }); expect(c.deaths).toBeGreaterThan(0); expect(a.score).toBeGreaterThanOrEqual(4); expect([a, b, c].every((p) => p.alive)).toBe(true);
});

it('Flagge klauen: nehmen, verlieren, zurückbringen, abgeben', () => {
  const { room, all: [a, b], secs, state } = table('flagge', 2); room.step(); const s = () => state().party!, go = (p: Player, o: { x: number; y: number; z: number }) => Object.assign(p.move, { x: o.x, y: o.y, z: o.z, vx: 0, vy: 0, vz: 0 }), t = 1 - a.team, mid = room.map.zones[1];
  go(b, mid); go(a, s().bases![t]); room.step(); room.step(); expect(s().flags![t].by).toBe(a.id); expect(a.perks.speed).toBeLessThan(1);
  go(a, room.map.zones[2]); room.step(); room.kill(a, b, 0, false); room.step(); expect(s().flags![t]).toMatchObject({ by: 0, home: false }); expect(a.perks.speed).toBe(1); go(b, s().flags![t]); room.step(); room.step(); expect(s().flags![t].home).toBe(true);
  secs(3); go(b, mid); go(a, s().bases![t]); room.step(); go(a, s().bases![a.team]); room.step(); room.step(); expect(room.teams[a.team]).toBe(1); expect(s().flags![t].home).toBe(true);
  // liegt sie zu lange herum, geht sie von selbst zurück
  go(a, s().bases![t]); room.step(); go(a, { ...mid, y: -60 }); room.step(); secs(19); expect(s().flags![t].home).toBe(true);
});

it('Party-Mix: jede Runde ein anderer Modus, danach ist alles zurückgesetzt', () => {
  const room = new Room({ id: 'T', map: MAP_IDS[0], mode: 'mix', fill: 4, botSkill: 0.3, rotate: true, seed: 2 }), rounds: string[] = []; const p = room.join('A', 0, null, (d) => { if (typeof d === 'string') { const m = JSON.parse(d) as ServerMsg; if (m.t === 'welcome' || m.t === 'round') rounds.push(m.mode); } });
  for (let k = 0; k < MIX.length; k++) { for (let i = 0; i < 60; i++) room.step(); room.finish('x'); room.next = 0.05; room.step(); room.step(); room.step(); if (!['zufall', 'riese', 'einekugel', 'verstecken'].includes(room.mode)) expect(p.perks).toEqual(NO_PERKS); if (!['zufall', 'riese', 'verstecken'].includes(room.mode)) expect(p.form).toBe(0); }
  expect(new Set(rounds.slice(0, MIX.length))).toEqual(new Set(MIX)); expect(rounds[MIX.length]).toBe(rounds[0]);
});

describe('Bots spielen ganze Runden', () => {
  it.each([...MIX, 'flagge' as const].flatMap((m) => [MAP_IDS[2], MAP_IDS[7]].map((k) => [m, k] as const)))('%s auf %s', (mode, map) => {
    const { room } = bots(mode, map, 485); expect(room.over).toBeTruthy(); expect(Math.max(...[...room.players.values()].map((p) => p.score))).toBeGreaterThanOrEqual(Math.min(4, MODES[mode].goal));
  });
});
