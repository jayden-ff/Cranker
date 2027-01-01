import { describe, expect, it } from 'vitest';
import { Pace } from '../src/client/pace';
import { Bot } from '../src/shared/bots';
import { Btn, type Cmd } from '../src/shared/constants';
import { Packer, Unpacker } from '../src/shared/delta';
import { MAP_IDS } from '../src/shared/maps';
import type { Nav } from '../src/shared/nav';
import { rng } from '../src/shared/math';
import { decodeSnap, encodeCmds, seenOf } from '../src/shared/protocol';
import { isClip } from '../src/shared/replay';
import { Room } from '../src/shared/room';
import type { ModeId } from '../src/shared/modes';

function raum(mode: ModeId = 'ffa', fill = 1) {
  const snaps: ArrayBuffer[] = [], room = new Room({ id: 'T', map: MAP_IDS[0], mode, fill, botSkill: 0.3, rotate: true, seed: 5 });
  const p = room.join('A', 0, null, (d) => { if (typeof d !== 'string' && new Uint8Array(d)[0] === 2) snaps.push(d); }, null, 0, 'a'); return { room, p, snaps };
}
const cmd = (seq: number, buttons = 0, yaw = 0): Cmd => ({ seq, buttons, yaw, pitch: 0, slot: 0, viewTick: 0 });

describe('Pakete', () => {
  it.each(['ffa', 'zombies'] as ModeId[])('nur Änderungen schicken ergibt in %s exakt denselben Stand und spart über die Hälfte', (mode) => {
    const { room, p, snaps } = raum(mode, 10), pack = new Packer(), un = new Unpacker(), brain = new Bot(0.5, rng(3)); let seq = 0, before = 0, after = 0;
    for (let i = 0; i < 900; i++) {
      p.hp = 100; if (p.alive) for (let k = 0; k < 2; k++) room.receive(p.id, encodeCmds([{ ...brain.cmd(p, room, (room as unknown as { nav: Nav }).nav), seq: ++seq }])); room.step();
      const full = snaps.at(-1)!, small = pack.pack(full); before += full.byteLength; after += small.byteLength; expect(new Uint8Array(un.unpack(small)!)).toEqual(new Uint8Array(full));
    }
    expect(after).toBeLessThan(before / 2);
  });
  it('ein Paket mit Änderungen sieht nicht aus wie eine Killcam', () => { const { room, snaps } = raum(); room.step(); room.step(); const p = new Packer(); expect(snaps.slice(-2).map((s) => isClip(p.pack(s)))).toEqual([false, false]); });
  it('ohne Anfang lässt sich nichts auspacken', () => { const { room, snaps } = raum(); room.step(); room.step(); const p = new Packer(); p.pack(snaps[0]); expect(new Unpacker().unpack(p.pack(snaps[1]))).toBeNull(); });
  it('meldet den neuesten Stand mit', () => { expect(seenOf(encodeCmds([cmd(1)], 4711))).toBe(4711); expect(seenOf(encodeCmds([cmd(1)]))).toBe(0); });
});

describe('Leitung', () => {
  it('staut sich die Leitung, kommen weniger Stände, und danach wieder alle', () => {
    const { room, p, snaps } = raum(); let seq = 0;
    const run = (n: number, lag: number) => { const from = snaps.length; for (let i = 0; i < n; i++) { room.step(); room.receive(p.id, encodeCmds([cmd(++seq), cmd(++seq)], Math.max(1, room.tick - lag))); } return snaps.length - from; };
    expect(run(60, 2)).toBe(60); expect(run(60, 30)).toBeLessThan(20); expect(run(60, 3)).toBeGreaterThan(57);
  });
  it('nach einem langen Aussetzer hängt man nicht hinterher', () => {
    const { room, p } = raum(); let seq = 0; const two = () => room.receive(p.id, encodeCmds([cmd(++seq, Btn.F, seq / 50), cmd(++seq, Btn.F, seq / 50)]));
    for (let i = 0; i < 30; i++) { two(); room.step(); } for (let i = 0; i < 30; i++) room.step(); for (let i = 0; i < 30; i++) two();
    for (let i = 0; i < 15; i++) { two(); room.step(); } expect(seq - p.ack).toBeLessThanOrEqual(8);
  });
  it('herumstehen arbeitet der Server in einem Rutsch ab', () => { const { room, p } = raum(); for (let i = 0; i < 30; i++) room.step(); room.receive(p.id, encodeCmds(Array.from({ length: 10 }, (_, i) => cmd(i + 1, 0, p.yaw)))); room.step(); expect(p.ack).toBe(10); });
});

describe('Puffer', () => {
  /** Spielt 30 Sekunden mit schwankender Laufzeit durch. dry = Anteil der Bilder, für die der nächste Stand fehlte */
  const play = (jitter: number, fixed = 0) => {
    const r = rng(7), pace = new Pace(), come: [number, number][] = []; let free = 0, dry = 0, n = 0, back = 0, was = -Infinity;
    for (let t = 1; t < 900; t++) { free = Math.max(free, t / 30 + 0.02 + r() * jitter); come.push([free, t]); }
    for (let now = 0, k = 0; now < 29; now += 1 / 60) { while (k < come.length && come[k][0] <= now) { pace.arrive(come[k][1], come[k][0]); k++; } if (!k) continue; pace.step(1 / 60); const v = pace.view(now) + (fixed ? pace.delay - fixed : 0); if (now > 8) { n++; if (v > pace.newest) dry++; if (v < was) back++; } was = v; }
    return { dry: dry / n, delay: pace.delay, back };
  };
  it('ruhige Leitung: Gegner näher an der Gegenwart als mit festem Puffer', () => { const q = play(0.004); expect(q.delay).toBeLessThan(2); expect(q.dry).toBeLessThan(0.02); expect(q.back).toBe(0); });
  it('wacklige Leitung: seltener Ruckler als mit festem Puffer', () => { const q = play(0.15); expect(q.dry).toBeLessThan(0.05); expect(q.dry).toBeLessThan(play(0.15, 3.2).dry / 2); expect(q.back).toBe(0); });
});
