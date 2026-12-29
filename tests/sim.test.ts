import { describe, expect, it } from 'vitest';
import { World, type Solid } from '../src/shared/collision';
import { Btn, type Cmd } from '../src/shared/constants';
import { MAP_IDS } from '../src/shared/maps';
import { MODE_IDS, MODES } from '../src/shared/modes';
import { heightOf, newMove, stepMove, type MoveState } from '../src/shared/movement';
import { decodeCmds, decodeSnap, encodeCmds } from '../src/shared/protocol';
import { Room } from '../src/shared/room';
import { LADDER, newGun, WEAPONS } from '../src/shared/weapons';

const S = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, ramp?: 0 | 1 | 2 | 3): Solid => ({ x0, y0, z0, x1, y1, z1, mat: 'beton', color: 0, ramp });
const floor = S(-200, -1, -200, 200, 0, 200);
const cmd = (buttons: number, yaw = 0): Cmd => ({ seq: 1, buttons, yaw, pitch: 0, slot: 0, viewTick: 0 });
const run = (s: MoveState, w: World, n: number, f: (i: number) => Cmd) => { let top = s.y; for (let i = 0; i < n; i++) { stepMove(s, f(i), w, 1); top = Math.max(top, s.y); } return top; };
const speed = (s: MoveState) => Math.hypot(s.vx, s.vz);
const start = () => { const s = newMove(); s.grounded = true; return s; };

describe('Movement', () => {
  it('läuft mit Lauftempo und bremst', () => {
    const w = new World([floor]), s = start();
    run(s, w, 60, () => cmd(Btn.F)); expect(speed(s)).toBeGreaterThan(8); expect(speed(s)).toBeLessThan(9);
    run(s, w, 40, () => cmd(0)); expect(speed(s)).toBeLessThan(0.1);
  });
  it('Rutschen ist schneller als Laufen, Rutsch-Sprünge halten Tempo', () => {
    const w = new World([floor]), s = start();
    run(s, w, 60, () => cmd(Btn.F));
    run(s, w, 5, () => cmd(Btn.F | Btn.CROUCH)); expect(speed(s)).toBeGreaterThan(12);
    run(s, w, 200, () => cmd(Btn.F | Btn.JUMP)); expect(speed(s)).toBeGreaterThan(11);
  });
  it('Strafen in der Luft bringt Tempo, aber nicht endlos', () => {
    const w = new World([floor]), s = start();
    run(s, w, 60, () => cmd(Btn.F));
    let yaw = 0; let side = 1;
    run(s, w, 1200, (i) => { if (i % 40 === 0) side = -side; yaw += side * 0.03; return cmd(Btn.JUMP | (side > 0 ? Btn.L : Btn.R), yaw); });
    expect(speed(s)).toBeGreaterThan(10); expect(speed(s)).toBeLessThan(24);
  });
  it('Federstoß kostet Spannung', () => {
    const w = new World([floor]), s = start(); s.spring = 1;
    run(s, w, 1, () => cmd(Btn.F | Btn.DASH)); expect(speed(s)).toBeGreaterThan(15); expect(s.spring).toBeLessThan(0.6);
  });
  it('Wandsprung gewinnt Höhe', () => {
    const w = new World([floor, S(-5, 0, -4, 5, 20, -3)]), s = start();
    const top = run(s, w, 90, (i) => cmd(Btn.F | (i === 5 || i === 34 ? Btn.JUMP : 0))); expect(top).toBeGreaterThan(2);
  });
  it('zieht sich an Kisten hoch und läuft Rampen', () => {
    const s = start(), w = new World([floor, S(-5, 0, -30, 5, 2.3, -4)]);
    run(s, w, 90, (i) => cmd(Btn.F | (i > 18 && i < 24 ? Btn.JUMP : 0))); expect(s.y).toBeCloseTo(2.3, 1);
    const r = start(), wr = new World([floor, S(-5, 0, -12, 5, 4, -4, 3), S(-5, 0, -40, 5, 4, -12)]);
    run(r, wr, 150, () => cmd(Btn.F)); expect(r.y).toBeCloseTo(4, 1);
  });
});

describe('Raum', () => {
  it.each(MAP_IDS.flatMap((m) => MODE_IDS.map((o) => [m, o] as const)))('Bots spielen %s / %s ohne Fehler', (map, mode) => {
    const room = new Room({ id: 'T', map, mode, fill: 8, botSkill: 0.6, rotate: false, seed: 5 });
    let snap: ArrayBuffer | null = null; const falls = { n: 0 }; let kills = 0;
    room.join('Test', 0, null, (d) => {
      if (typeof d !== 'string') { snap = d; return; }
      const m = JSON.parse(d); if (m.t === 'ev') for (const e of m.l) if (e.e === 'kill') { kills++; if (!e.by) falls.n++; }
    });
    let inside = 0;
    for (let i = 0; i < 30 * 90; i++) {
      room.step();
      for (const p of room.players.values()) if (p.alive && !room.world.free(p.move.x, p.move.y + 0.01, p.move.z, heightOf(p.move) - 0.02, 0.38)) inside++;
    }
    console.log(map, mode, 'Abschüsse', kills, 'Stürze', falls.n, 'in Wand', inside, 'Teams', room.teams.map(Math.floor).join(':'));
    expect(kills).toBeGreaterThan(5); expect(falls.n).toBeLessThan(kills * 0.5); expect(inside).toBeLessThan(20);
    expect(decodeSnap(snap!).players.length).toBe(7);
  });
  it('lehnt kaputte und zu viele Eingaben ab', () => {
    expect(decodeCmds(new ArrayBuffer(5))).toBeNull();
    expect(decodeCmds(encodeCmds([{ ...cmd(0), yaw: NaN }]))).toBeNull();
    const room = new Room({ id: 'T', map: 'federwerk', mode: 'ffa', fill: 1, botSkill: 0, rotate: false, seed: 1 });
    const p = room.join('Schnell', 0, null, () => {}); let seq = 0; const x = p.move.x;
    // 10-faches Tempo senden: der Server darf höchstens das Zeitbudget ausführen
    for (let i = 0; i < 60; i++) { for (let k = 0; k < 2; k++) room.receive(p.id, encodeCmds(Array.from({ length: 10 }, () => ({ ...cmd(Btn.F, -Math.PI / 2), seq: ++seq })))); room.step(); }
    expect(Math.abs(p.move.x - x)).toBeLessThan(8.6 * 2.7);
  });
});

describe('Gun Game', () => {
  it('hat 20 verschiedene Waffen in der Reihe', () => {
    expect(new Set(LADDER).size).toBe(20); expect(LADDER.length).toBe(MODES.kette.goal);
    WEAPONS.forEach((w, i) => expect(w.id).toBe(i)); expect(new Set(WEAPONS.map((w) => w.name)).size).toBe(WEAPONS.length);
    expect(WEAPONS[LADDER[19]].melee).toBe(true);
  });
  it.each(LADDER.map((id, stage) => [WEAPONS[id].name, stage] as const))('Bots treffen mit %s', (_n, stage) => {
    const id = LADDER[stage]; let own = 0;
    const room = new Room({ id: 'T', map: 'federwerk', mode: 'kette', fill: 8, botSkill: 0.7, rotate: false, seed: 11 });
    room.join('Zuschauer', 0, null, (d) => { if (typeof d === 'string') { const m = JSON.parse(d); if (m.t === 'ev') for (const e of m.l) if (e.e === 'kill' && e.w === id && e.by !== e.id) own++; } });
    for (let i = 0; i < 30 * 45 && !own; i++) {
      for (const p of room.players.values()) if (p.stage !== stage) { p.stage = p.score = stage; p.gun = newGun(id, -1); }
      room.step();
    }
    expect(own).toBeGreaterThan(0);
  });
  it('wer mit der letzten Waffe trifft, gewinnt', () => {
    const room = new Room({ id: 'T', map: 'salzhafen', mode: 'kette', fill: 8, botSkill: 1, rotate: false, seed: 4 });
    room.join('Ich', 0, null, () => {});
    for (let i = 0; i < 30 * 590 && !room.over; i++) room.step();
    const best = Math.max(...[...room.players.values()].map((p) => p.stage));
    console.log('Gun Game:', room.over, 'nach', Math.round(600 - room.time), 's, Stufe', best);
    expect(best).toBeGreaterThan(8);
  });
});
