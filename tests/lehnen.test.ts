import { describe, expect, it } from 'vitest';
import { moveKeys } from '../src/client/settings';
import { World, type Solid } from '../src/shared/collision';
import { Btn, LEAN_OUT, type Cmd } from '../src/shared/constants';
import { MAP_IDS } from '../src/shared/maps';
import { eyeOf, newMove, stepMove } from '../src/shared/movement';
import { encodeCmds } from '../src/shared/protocol';
import { hitFigure, Room } from '../src/shared/room';

const S = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Solid => ({ x0, y0, z0, x1, y1, z1, mat: 'beton', color: 0 });
const floor = S(-50, -1, -50, 50, 0, 50);
const cmd = (buttons: number, yaw = 0): Cmd => ({ seq: 1, buttons, yaw, pitch: 0, slot: 0, viewTick: 0 });

describe('Lehnen', () => {
  it('schaut um die Ecke, ohne dass die Beine mitgehen', () => {
    // Mauer vor der Nase, rechts daneben frei
    const w = new World([floor, S(-5, 0, -2, 0.5, 4, -1)]), s = newMove(0, 0, 0); s.grounded = true;
    expect(w.sees(...eyeOf(s, 0), 0.55, 1.6, -10)).toBe(false);
    for (let i = 0; i < 15; i++) stepMove(s, cmd(Btn.LEAN_R), w, 1);
    expect(s.lean).toBeCloseTo(1, 5); expect(s.x).toBe(0); expect(w.sees(...eyeOf(s, 0), 0.9, 1.6, -10)).toBe(true);
    for (let i = 0; i < 15; i++) stepMove(s, cmd(0), w, 1); expect(s.lean).toBe(0);
  });
  it('steckt den Kopf nie in die Wand, auch nicht beim Drehen', () => {
    const w = new World([floor, S(0.5, 0, -5, 2, 4, 5), S(-2, 0, -5, -0.5, 4, 5)]), s = newMove(0, 0, 0); s.grounded = true;
    for (let i = 0; i < 400; i++) { const yaw = i * 0.05; stepMove(s, cmd(i % 80 < 40 ? Btn.LEAN_R : Btn.LEAN_L, yaw), w, 1); expect(Math.abs(eyeOf(s, yaw)[0])).toBeLessThan(0.45); }
  });
  it('geht nicht in der Luft und nicht beim Rutschen', () => {
    const w = new World([floor]), s = newMove(0, 3, 0); for (let i = 0; i < 10; i++) stepMove(s, cmd(Btn.LEAN_L), w, 1); expect(s.lean).toBe(0);
  });
  it('der gelehnte Kopf ist zu treffen, der alte Platz ist leer', () => {
    const p = { x: 0, y: 0, z: 0, crouched: false, lean: 1, yaw: 0 };
    expect(hitFigure(LEAN_OUT, 1.6, 10, 0, 0, -1, p, 0.05)).toMatchObject({ head: true }); expect(hitFigure(LEAN_OUT, 1.6, 10, 0, 0, -1, p, 0.05).t).toBeLessThan(10);
    expect(hitFigure(-0.25, 1.6, 10, 0, 0, -1, p, 0.05).t).toBe(Infinity); expect(hitFigure(0, 0.4, 10, 0, 0, -1, p, 0.05).t).toBeLessThan(10);
  });
  it('der Server lässt um die Ecke schießen', () => {
    const run = (extra: number) => {
      const room = new Room({ id: 'T', map: MAP_IDS[0], mode: 'ffa', fill: 1, botSkill: 0, rotate: false, seed: 3 }), [a, b] = ['A', 'B'].map((n) => room.join(n, 0, null, () => {}));
      room.world = new World([floor, S(-5, 0, -2, 0.42, 4, -1)], 50, 50); Object.assign(a.move, { x: 0, y: 0, z: 0 }); Object.assign(b.move, { x: 0.6, y: 0, z: -8 }); a.shield = b.shield = 0; let seq = 0;
      for (let i = 0; i < 40; i++) { room.receive(a.id, encodeCmds([0, 1].map(() => ({ ...cmd(extra | Btn.AIM | (i > 10 && i % 3 === 0 ? Btn.FIRE : 0)), seq: ++seq, viewTick: room.tick })))); room.step(); }
      return b.hp;
    };
    expect(run(0)).toBe(100); expect(run(Btn.LEAN_R)).toBeLessThan(100);
  });
});

describe('Tasten umziehen', () => {
  const old = { vor: 'KeyW', rutschen: 'ShiftLeft', stoss: 'KeyE', sprung: 'Space' };
  it('alte Standardtasten werden zu Strg, Shift, Q und E', () => expect(moveKeys(old, 1)).toMatchObject({ rutschen: 'ControlLeft', stoss: 'ShiftLeft', lehnenL: 'KeyQ', lehnenR: 'KeyE', vor: 'KeyW' }));
  it('eigene Belegung bleibt und nichts liegt doppelt', () => {
    const k = moveKeys({ ...old, stoss: 'KeyQ', sprung: 'ControlLeft' }, 1); expect(k).toMatchObject({ stoss: 'KeyQ', sprung: 'ControlLeft', rutschen: 'ShiftLeft', lehnenL: '', lehnenR: 'KeyE' });
    const l = Object.values(moveKeys({ ...old, laden: 'ShiftLeft', sprung: 'ControlLeft' }, 1)).filter(Boolean); expect(new Set(l).size).toBe(l.length);
  });
  it('nach dem Umzug ändert sich nichts mehr', () => expect(moveKeys({ ...old, lehnenL: '' }, 2)).toMatchObject({ rutschen: 'ShiftLeft', stoss: 'KeyE', lehnenL: '' }));
});
