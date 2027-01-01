import { describe, expect, it } from 'vitest';
import { Bot } from '../src/shared/bots';
import { World } from '../src/shared/collision';
import { Btn, type Cmd } from '../src/shared/constants';
import { getMap, MAP_IDS, type MapId } from '../src/shared/maps';
import { rng } from '../src/shared/math';
import type { ModeId } from '../src/shared/modes';
import { Nav } from '../src/shared/nav';
import { encodeCmds, type ServerMsg } from '../src/shared/protocol';
import { Room } from '../src/shared/room';
import { AIM, clockText, course, daily, DUEL, FOES, medalOf, ONE, RUN, type SoloState } from '../src/shared/solo';
import { blank, merge, Profile } from '../src/client/profile';

/** Ein Mensch allein im Raum. Auf Wunsch spielt ein Bot für ihn */
function alone(mode: ModeId, map: MapId = MAP_IDS[0], more: object = {}) {
  const room = new Room({ id: 'LOKAL', map, mode, fill: 8, botSkill: 0.3, rotate: true, local: true, seed: 11, ...more }), news: string[] = []; let st: Extract<ServerMsg, { t: 'state' }>;
  const p = room.join('Ich', 0, null, (d) => { if (typeof d !== 'string') return; const m = JSON.parse(d) as ServerMsg; if (m.t === 'state') st = m; else if (m.t === 'ev') for (const e of m.l) if (e.e === 'mode') news.push(e.k); });
  const nav = (room as unknown as { nav: Nav }).nav, solo = () => (room.step(), st.party!.solo!) as SoloState; let seq = 0;
  const send = (b: number) => room.receive(p.id, encodeCmds([{ seq: ++seq, buttons: b, yaw: p.yaw, pitch: 0, slot: 0, viewTick: room.tick } as Cmd]));
  /** spielt, bis die Runde vorbei ist; gibt die Sekunden zurück */
  const play = (skill: number, max: number) => { const brain = new Bot(skill, rng(3)); let t = 0; for (; t < max * 30 && !room.over; t++) { if (p.alive) for (let i = 0; i < 2; i++) room.receive(p.id, encodeCmds([{ ...brain.cmd(p, room, nav), seq: ++seq, viewTick: room.tick }])); room.step(); } return t / 30; };
  return { room, p, news, solo, send, play, secs: (s: number) => { for (let i = 0; i < s * 30; i++) room.step(); }, foes: () => [...room.players.values()].filter((q) => q.bot), go: (o: { x: number; y: number; z: number }) => Object.assign(p.move, { x: o.x, y: o.y, z: o.z, vx: 0, vy: 0, vz: 0 }) };
}

describe('Zeitlauf', () => {
  it.each(MAP_IDS)('die Strecke auf %s ist immer gleich und zu Fuß zu schaffen', (map) => {
    const m = getMap(map), nav = new Nav(new World(m.solids, ...m.area), m.killY), a = course(m, nav); expect(course(m, nav)).toEqual(a); expect(a.points.length).toBe(RUN.POINTS);
    const g = alone('lauf', map), t = g.play(0.9, 200), s = g.solo(); console.log(map, Math.round(a.length), 'm, Bot', t.toFixed(1), 's, Grenzen', s.marks.join(' '), 'Medaille', s.medal);
    expect(g.room.over).toBeTruthy(); expect(s.n).toBe(RUN.POINTS); expect(s.value).toBeGreaterThan(a.length / 20);
  });
  it('Uhr startet beim Loslaufen, Sturz kostet keinen Punkt, Laden fängt von vorn an', () => {
    const g = alone('lauf'); g.secs(3); expect(g.solo().t).toBe(0); const at = { ...g.solo().at! }; g.go(at); g.secs(1); expect(g.solo().n).toBe(1); expect(g.solo().t).toBeGreaterThan(0.9); expect(g.news).toContain('point');
    g.p.move.y = -99; g.room.step(); expect(g.p.alive).toBe(true); expect(Math.hypot(g.p.move.x - at.x, g.p.move.z - at.z)).toBeLessThan(0.5); expect(g.p.deaths).toBe(0);
    g.send(Btn.RELOAD); g.room.step(); expect(g.solo()).toMatchObject({ n: 0, t: 0, run: false }); g.secs(1); expect(g.solo().t).toBe(0); expect(g.solo().at).toEqual(g.solo().at);
  });
});

it('Zielübung: Ziele sind zu sehen, Serie und Kopf zählen mehr, nach einer Minute ist Schluss', () => {
  const g = alone('ziele', MAP_IDS[2]); g.secs(2.2); const l = g.foes(); expect(l.length).toBe(5); const hit = (head: boolean) => { const o = g.foes().find((q) => q.alive && q.shield <= 0)!; g.room.damage(o, g.p, 1, 0, head, 0, 0, 0); expect(o.alive).toBe(false); };
  const e = g.p.move; expect(l.filter((o) => g.room.world.sees(e.x, e.y + 1.6, e.z, o.move.x, o.move.y + 1.2, o.move.z)).length).toBeGreaterThan(2);
  hit(false); expect(g.solo().n).toBe(AIM.HIT); hit(true); expect(g.solo().n).toBe(2 * AIM.HIT + AIM.HEAD + 1); g.secs(AIM.TIME + 1); expect(g.room.over).toBeTruthy(); expect(g.p.hp).toBe(100); expect(g.solo()).toMatchObject({ value: 26, medal: 0 });
});

it('Duell-Leiter: nach jedem Sieg kommt der nächste, drei Leben', () => {
  const g = alone('duell'); g.secs(2); for (let i = 0; i < 2; i++) { const o = g.foes()[0]; expect([o.name, o.maxHp]).toEqual([FOES[i].name, FOES[i].hp]); o.shield = 0; g.p.hp = 40; g.room.damage(o, g.p, 500, 0, false, 0, 0, 0); g.secs(DUEL.PAUSE + 0.2); expect(g.p.hp).toBeGreaterThan(90); }
  expect(g.solo().n).toBe(2); for (let i = 0; i < DUEL.LIVES; i++) { expect(g.p.alive).toBe(true); g.p.shield = 0; g.room.damage(g.p, g.foes()[0], 500, 0, false, 0, 0, 0); for (let k = 0; k < 300 && !g.p.alive && !g.room.over; k++) g.room.step(); }
  expect(g.room.over).toBeTruthy(); expect(g.solo()).toMatchObject({ value: 2, medal: 1, lives: 0 });
});

it('Ein Leben: heilt nur durch Abschüsse, es werden mehr Gegner, danach ist es vorbei', () => {
  const g = alone('einleben'); g.secs(2); const calm = () => { for (const o of g.foes()) { o.gun.cooldown = 9; } }; g.p.hp = 30; for (let i = 0; i < 240; i++) { calm(); g.room.step(); } expect(g.p.hp).toBe(30); expect(g.foes().length).toBe(3);
  for (let i = 0; i < ONE.MORE; i++) { for (const o of g.foes()) g.room.spawn(o); const o = g.foes()[i % 3]; o.shield = 0; g.room.damage(o, g.p, 500, 0, false, 0, 0, 0); } expect(g.p.hp).toBe(30 + ONE.MORE * ONE.HEAL); expect(g.foes().length).toBe(4); expect(g.solo().n).toBe(4);
  g.p.shield = 0; g.room.damage(g.p, g.foes()[0], 500, 0, false, 0, 0, 0); g.room.step(); expect(g.room.over).toContain('4 Abschüsse'); g.secs(3);
  // „Nochmal“ steht auf der 1 und geht sofort los
  const v = g.room.lobby.votes; expect(v[0]).toEqual({ mode: 'einleben', map: MAP_IDS[0] }); expect(v.length).toBe(4); g.room.receive(g.p.id, JSON.stringify({ t: 'vote', i: 0 })); g.secs(0.5); expect(g.room.over).toBeNull(); expect(g.p.alive).toBe(true); expect(g.solo().n).toBe(0);
});

describe('Tagesaufgabe', () => {
  it('ist am selben Tag gleich, wechselt täglich und läuft an jedem Tag', () => {
    const days = Array.from({ length: 24 }, (_, i) => `2027-01-${String(i + 1).padStart(2, '0')}`), l = days.map(daily); expect(daily(days[3])).toEqual(l[3]); expect(new Set(l.slice(0, 4).map((d) => d.mode)).size).toBe(4); expect(new Set(l.map((d) => d.map)).size).toBeGreaterThan(5); expect(new Set(l.map((d) => d.twist.name)).size).toBe(5);
    for (const [i, day] of days.entries()) { const g = alone('tag', MAP_IDS[0], { day }); g.secs(3); expect([g.room.mode, g.room.map.id, g.solo().day]).toEqual([l[i].mode, l[i].map, day]); if (l[i].mode !== 'lauf') expect(g.p.gun.weapons[0]).toBe(l[i].w); expect(g.p.perks.grav ?? 1).toBe(l[i].twist.perks?.grav ?? 1); }
  });
});

it.each(['ziele', 'duell', 'einleben'] as const)('ein Bot spielt %s zu Ende', (mode) => {
  for (const skill of [0.3, 0.9]) { const g = alone(mode, MAP_IDS[1]), t = g.play(skill, 1500), s = g.solo(); console.log(mode, skill, Math.round(t), 's, Ergebnis', s.value, 'Medaille', s.medal); expect(g.room.over).toBeTruthy(); expect(s.value).toBeGreaterThanOrEqual(0); }
});

it('Bestwerte: schneller ist besser, Medaillen bringen einmal Erfahrung, zwei Geräte vertragen sich', () => {
  expect(medalOf('lauf', 50, [60, 45, 30])).toBe(1); expect(medalOf('duell', 8, [2, 5, 8])).toBe(3); expect(clockText(83.456)).toBe('1:23,45');
  let disk = ''; const me = new Profile({ read: () => disk || null, write: (s) => (disk = s) });
  expect(me.result('lauf:hafen', 50, 1)).toEqual({ record: true, old: null, xp: 60 }); expect(me.result('lauf:hafen', 55, 1)).toEqual({ record: false, old: 50, xp: 0 }); expect(me.result('lauf:hafen', 29, 3)).toMatchObject({ record: true, xp: 370 });
  me.result('tag:2027-01-01', 5, 1); me.result('tag:2027-01-02', 5, 0); expect(Object.keys(me.d.best)).toEqual(['lauf:hafen', 'tag:2027-01-02']); expect(me.medals).toEqual([0, 0, 1]);
  me.d.best['quatsch' as string] = [1, 9]; me.save(); const again = new Profile({ read: () => disk, write: () => {} }); expect(again.d.best).toEqual({ 'lauf:hafen': [29, 3], 'tag:2027-01-02': [5, 0] });
  const a = { ...blank(), best: { 'lauf:hafen': [40, 2], duell: [3, 1] } as Record<string, [number, number]> }, b = { ...blank(), best: { 'lauf:hafen': [45, 3], duell: [6, 2] } as Record<string, [number, number]> }; expect(merge(blank(), a, b).best).toEqual({ 'lauf:hafen': [40, 3], duell: [6, 2] });
});
