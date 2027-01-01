import { describe, expect, it } from 'vitest';
import { World } from '../src/shared/collision';
import { Btn } from '../src/shared/constants';
import { MAP_IDS } from '../src/shared/maps';
import type { GameEvent } from '../src/shared/protocol';
import { encodeCmds } from '../src/shared/protocol';
import { Room } from '../src/shared/room';
import { newGun, WEAPONS } from '../src/shared/weapons';

/** Schütze bei 0, Ziele an den angegebenen Stellen, freies Feld */
function range(weapon: number, at: [number, number][]) {
  const room = new Room({ id: 'T', map: MAP_IDS[0], mode: 'ffa', fill: 1, botSkill: 0, rotate: false, seed: 3 }), ev: GameEvent[] = [];
  const me = room.join('Ich', 0, null, (d) => { if (typeof d === 'string') { const m = JSON.parse(d); if (m.t === 'ev') ev.push(...m.l); } });
  const foes = at.map((_, i) => room.join('Z' + i, 0, null, () => {}));
  room.world = new World([{ x0: -50, y0: -1, z0: -50, x1: 50, y1: 0, z1: 50, mat: 'beton', color: 0 }], 50, 50);
  const put = (p: typeof me, x: number, z: number) => { Object.assign(p.move, { x, y: 0, z, vx: 0, vy: 0, vz: 0, grounded: true }); p.shield = 0; p.hist = []; };
  put(me, 0, 0); foes.forEach((p, i) => put(p, ...at[i])); me.gun = newGun(weapon, -1); let seq = 0;
  const step = (n: number, b = 0, pitch = -0.04) => { for (let i = 0; i < n; i++) { room.receive(me.id, encodeCmds([0, 1].map(() => ({ seq: ++seq, buttons: b, yaw: 0, pitch, slot: 0, viewTick: room.tick })))); room.step(); } };
  return { room, me, foes, ev, step, put };
}

describe('Energiewaffen', () => {
  it('Blitzgewehr springt weiter, aber jeder wird nur einmal getroffen', () => {
    const { foes, ev, step } = range(20, [[0, -8], [3, -10], [5, -13], [30, -8]]); step(2, Btn.FIRE | Btn.AIM);
    const [a, b, c, far] = foes.map((p) => 100 - p.hp); expect(a).toBeGreaterThan(b); expect(b).toBeGreaterThan(c); expect(c).toBeGreaterThan(0); expect(far).toBe(0); expect(ev.filter((e) => e.e === 'arc')).toHaveLength(1);
  });
  it('Laser wird heißer, solange man dranbleibt', () => {
    const { foes, ev, step } = range(21, [[0, -8]]); foes[0].hp = 1e4; step(40, Btn.FIRE | Btn.AIM);
    const d = ev.flatMap((e) => (e.e === 'hit' ? [e.dmg] : [])); expect(d.at(-1)!).toBeGreaterThan(d[0] * 1.4);
  });
  it('Froststrahler macht langsam und das hört wieder auf', () => { const { foes, step } = range(22, [[0, -8]]); step(2, Btn.FIRE | Btn.AIM); expect(foes[0].move.slow).toBeGreaterThan(0.5); foes[0].move.slow = 0.02; step(1); expect(foes[0].move.slow).toBeLessThanOrEqual(0.02); });
  it('Schwarmraketen finden ihr Ziel auch, wenn man danebenhält', () => { const { foes, step } = range(23, [[3, -14]]); step(20, Btn.FIRE); step(30); expect(foes[0].hp).toBeLessThan(100); });
  it('Schwarzes Loch zieht an und explodiert', () => {
    const { foes, ev, step } = range(24, [[-3, -12], [3, -12]]); step(1, Btn.FIRE, -0.13); step(24);
    expect(ev.some((e) => e.e === 'hole')).toBe(true); step(40); expect(ev.some((e) => e.e === 'boom')).toBe(true); expect(foes.every((p) => p.hp < 100)).toBe(true);
  });
  it('Teilchenkanone geht durch alle in der Reihe', () => { const { foes, step } = range(25, [[0, -6], [0.1, -10], [-0.1, -14]]); step(2, Btn.FIRE | Btn.AIM); expect(foes.every((p) => p.hp < 100)).toBe(true); });
  it('keine Waffe macht auf Dauer deutlich mehr Schaden als die alten', () => {
    // Schaden pro Sekunde ohne Nachladen, Körpertreffer. Mit nur einem Schuss gehört das Nachladen immer dazu
    const dps = (i: number) => { const w = WEAPONS[i], n = w.burst ? w.burst.n / (w.rate + (w.burst.n - 1) * w.burst.gap) : 1 / (w.mag === 1 ? Math.max(w.rate, w.reload) : w.rate); return w.damage * w.pellets * n * (1 + (w.ramp ?? 0)); };
    for (const i of [20, 21, 22, 23, 24, 25, 27, 28, 29, 30, 31, 32, 33, 36, 37, 38]) expect(dps(i), WEAPONS[i].name).toBeLessThan(dps(1) * 1.02);
  });
});

describe('Besondere Waffen', () => {
  it('Minigun läuft erst an und schießt dann durch', () => {
    const { ev, step } = range(31, [[0, -8]]), shots = () => ev.filter((e) => e.e === 'shot').length, ticks = Math.ceil(WEAPONS[31].windup! * 30);
    step(ticks - 3, Btn.FIRE | Btn.AIM); expect(shots()).toBe(0); step(20, Btn.FIRE | Btn.AIM); expect(shots()).toBeGreaterThan(5);
  });
  it('Haftbombe klebt an der Wand und zündet, sobald jemand vorbeikommt', () => {
    const { room, foes, ev, step, put } = range(37, [[20, 20]]); room.world = new World([{ x0: -50, y0: -1, z0: -50, x1: 50, y1: 0, z1: 50, mat: 'beton', color: 0 }, { x0: -5, y0: 0, z0: -11, x1: 5, y1: 4, z1: -10, mat: 'beton', color: 0 }], 50, 50);
    step(1, Btn.FIRE, 0); step(40); expect(room.projectiles[0]).toMatchObject({ stuck: true, vx: 0, vz: 0 }); expect(ev.some((e) => e.e === 'boom')).toBe(false);
    put(foes[0], 0.5, -9); step(2); expect(ev.some((e) => e.e === 'boom')).toBe(true); expect(foes[0].hp).toBeLessThan(100); expect(room.projectiles).toHaveLength(0);
  });
  it('Sägeblatt schneidet durch mehrere, jeden pro Flug nur einmal', () => {
    const { foes, ev, step } = range(36, [[0, -6], [0, -9]]); foes.forEach((p) => (p.hp = 1e4)); step(1, Btn.FIRE, 0); step(12);
    for (const p of foes) expect(ev.filter((e) => e.e === 'hit' && e.id === p.id)).toHaveLength(1);
  });
  it('Armbrust trifft den, den man sieht, auch wenn die Leitung hinterherhinkt', () => {
    const { room, me, foes: [o], put } = range(30, [[0, -20]]); let seq = 0, x = 0;
    // läuft quer mit 9 m/s. Gezielt wird mit Vorhalt auf das Bild von vor 6 Ticks
    const walk = () => { put(o, x, -20); }, hist = () => { const h = o.hist; room.step(); o.hist = [...h, ...o.hist].slice(-16); x += 0.3; };
    for (let i = 0; i < 12; i++) { const h = o.hist; walk(); o.hist = h; hist(); }
    const seen = x - 0.3 * 7, lead = 9 * 20 / WEAPONS[30].proj!.speed; me.move.x = 0;
    room.receive(me.id, encodeCmds([{ seq: ++seq + 1000, buttons: Btn.FIRE | Btn.AIM, yaw: -Math.atan2(seen + lead, 20), pitch: -0.02, slot: 0, viewTick: room.tick - 6 }]));
    for (let i = 0; i < 10 && o.alive; i++) { const h = o.hist; walk(); o.hist = h; hist(); }
    expect(o.alive).toBe(false);
  });
});
