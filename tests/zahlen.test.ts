import { describe, expect, it } from 'vitest';
import { saveStats } from '../src/server/stats';
import { Room, type Player } from '../src/shared/room';
import { BALANCE, type Report } from '../src/shared/tally';
import { WEAPONS } from '../src/shared/weapons';
import { d1 } from './d1';

function table(mode: 'ffa' | 'team' | 'zone', n = 2) {
  const out: Report[] = [], room = new Room({ id: 'T', map: 'hafen', mode, fill: 1, botSkill: 0, rotate: false, seed: 3, onReport: (r) => out.push(r) });
  const all = Array.from({ length: n }, (_, i) => room.join('P' + i, 0, null, () => {})), secs = (s: number) => { for (let i = 0; i < s * 30; i++) room.step(); };
  const hurt = (o: Player, by: Player, d: number, w = 0) => { o.shield = 0; room.damage(o, by, d, w, true, 0, 0, 0); };
  return { room, all, out, secs, hurt };
}

describe('Spielzahlen', () => {
  it('zählt Schaden, Abschüsse und Tode zwischen Menschen, aber keinen Schaden über das Leben hinaus', () => {
    const { room, all: [a, b], out, secs, hurt } = table('ffa'); secs(2); hurt(b, a, 30); hurt(b, a, 500, 2); expect(b.alive).toBe(false); secs(31); room.report();
    const w = (id: number) => out[0].weapons.find((r) => r.weapon === id)!;
    expect(out.length).toBe(1); expect(out[0].result).toBeNull(); expect(out[0].humans).toBe(2); expect(JSON.stringify(out)).not.toContain('P0');
    expect(w(0)).toMatchObject({ hits: 1, damage: 30, kills: 0, deaths: 1, botdeaths: 0 }); expect(w(2)).toMatchObject({ hits: 1, kills: 1, heads: 1 }); expect(w(2).damage).toBeCloseTo(70, 0);
    // wer lange nichts drückt, hält die Waffe nur in der Ecke
    expect(w(0).secs).toBeGreaterThan(15); expect(w(0).secs).toBeLessThan(25);
  });
  it('meldet jede Runde genau einmal, mit dem Sieger, und ganz kurze gar nicht', () => {
    const { room, all: [a], out, secs } = table('team'); secs(35); room.teams[a.team] = 50; secs(1); expect(room.over).not.toBeNull(); room.report(); room.start('team', 'hafen'); expect(out.length).toBe(1);
    expect(out[0].result).toEqual({ win: a.team, gap: 1 }); secs(5); room.start('ffa', 'hafen'); expect(out.length).toBe(1);
  });
  it('landet als Summe in der Datenbank', async () => {
    const db = d1(), row = { weapon: 3, secs: 10.5, shots: 4, hits: 2, damage: 90, heads: 1, kills: 1, deaths: 0, botkills: 2, botdeaths: 1 }, r: Report = { mode: 'team', map: 'hafen', secs: 60, humans: 2, result: { win: 1, gap: 0.5 }, weapons: [row, { ...row, weapon: 5 }], bots: [] };
    await saveStats(db as never, r); await saveStats(db as never, { ...r, result: null }); await saveStats(db as never, { ...r, weapons: [] });
    expect(db.raw.prepare('SELECT * FROM stat_weapons WHERE weapon = 3').all()).toEqual([expect.objectContaining({ stand: BALANCE, mode: 'team', secs: 21, shots: 8, damage: 180, botkills: 4 })]);
    expect(db.raw.prepare('SELECT * FROM stat_modes').all()).toEqual([expect.objectContaining({ rounds: 2, quits: 1, secs: 180, win0: 0, win1: 2, gap: 1 })]);
  });
});

it('Bots bekommen alle wählbaren Waffen, schwache aber keine, die von selbst trifft', () => {
  const seen = (skill: number) => { const s = new Set<number>(); for (let i = 0; i < 30; i++) { const r = new Room({ id: 'T', map: 'hafen', mode: 'ffa', fill: 10, botSkill: skill, rotate: false, seed: i }); r.join('Ich', 0, null, () => {}); for (const p of r.players.values()) if (p.bot) s.add(p.primary); } return s; };
  expect(seen(0.9).size).toBe(21); const weak = seen(0.2); expect(weak.size).toBe(19); expect(weak.has(30)).toBe(false); expect([...weak].some((w) => WEAPONS[w].proj?.home)).toBe(false);
});

it('Zone halten: wer zuerst die nahe Zone bekommt, wechselt von Runde zu Runde', () => {
  const second = new Set<number>(); for (let seed = 0; seed < 12; seed++) { const r = new Room({ id: 'T', map: 'hafen', mode: 'zone', fill: 1, botSkill: 0, rotate: false, seed }); r.join('Ich', 0, null, () => {}); const l: number[] = [r.zone]; for (let i = 0; i < 30 * 140; i++) { r.step(); if (r.zone !== l[l.length - 1]) l.push(r.zone); } expect([...l].slice(0, 3).sort()).toEqual([0, 1, 2]); second.add(l[1]); }
  expect([...second].sort()).toEqual([1, 2]);
});
