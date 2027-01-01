import { describe, expect, it } from 'vitest';
import { falloff, groundAt, muffle, walled } from '../src/client/audio';
import code from '../src/client/audio.ts?raw';
import { LUFT, TEILE } from '../src/client/klang/teile';
import { Steps } from '../src/client/steps';
import { World, type Solid } from '../src/shared/collision';
import type { RemoteState } from '../src/shared/protocol';
import { WEAPONS } from '../src/shared/weapons';

const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mat: Solid['mat'] = 'beton', clip = false): Solid => ({ x0, y0, z0, x1, y1, z1, mat, color: 0, clip });
const floor = box(-40, -1, -40, 40, 0, 40, 'gras');

describe('Klang', () => {
  it('hat zu jeder Waffe zwei Aufnahmen und zu jedem benutzten Namen einen Klang', () => {
    for (const w of WEAPONS) for (const k of [0, 1]) expect(TEILE[`s${w.id}_${k}`], w.name).toBeDefined();
    for (const [, n] of code.matchAll(/this\.play\('([a-z_0-9]+)'[,)]/g)) expect(TEILE[n], n).toBeDefined();
    for (const [, n, k] of code.matchAll(/this\.any\('([a-z_]+)', (\d)\)/g)) for (let i = 0; i < +k; i++) expect(TEILE[`${n}_${i}`], `${n}_${i}`).toBeDefined();
    for (const g of ['stein', 'holz', 'metall', 'gras', 'schnee', 'sand']) for (let i = 0; i < 5; i++) expect(TEILE[`sch_${g}_${i}`]).toBeDefined();
    for (const c of ['out', 'in', 'cell', 'bolt', 'pump', 'shell', 'open', 'close', 'raise', 'lever', 'cock', 'spin', 'look']) expect(TEILE['g_' + c], c).toBeDefined();
  });
  it('bleibt klein genug zum schnellen Laden', () => {
    expect(Object.values(TEILE).reduce((t, [, l]) => t + l, 0)).toBeLessThan(140); for (const l of Object.values(LUFT)) expect(l).toBeLessThan(15);
  });
  it('wird mit der Entfernung leiser und dumpfer und hört an der Grenze auf', () => {
    let last = 2; for (let d = 0; d <= 27; d += 3) { const v = falloff(d, [4.5, 27]); expect(v).toBeLessThan(last); last = v; }
    expect(last).toBe(0); expect(muffle(40, 0)).toBeLessThan(muffle(5, 0)); expect(muffle(5, 1)).toBeLessThan(2000);
  });
  it('hört Wände: freie Sicht 0, hinter einer hohen Mauer 1, am Rand dazwischen', () => {
    const w = new World([floor, box(-10, 0, 5, 10, 8, 6)]), ear = { x: 0, y: 1.6, z: 0 };
    expect(walled(w, ear, { x: 0, y: 0, z: 4 })).toBe(0); expect(walled(w, ear, { x: 0, y: 0, z: 10 })).toBe(1);
    const edge = walled(w, { x: 9.8, y: 1.6, z: 0 }, { x: 9.8, y: 0, z: 10 }); expect(edge).toBeGreaterThan(0); expect(edge).toBeLessThan(1);
    // Unsichtbare Grenzen dämpfen nichts
    expect(walled(new World([floor, box(-10, 0, 5, 10, 8, 6, 'beton', true)]), ear, { x: 0, y: 0, z: 10 })).toBe(0);
  });
  it('kennt den Boden unter den Füßen', () => {
    const w = new World([floor, box(0, 0, 0, 4, 1, 4, 'holz'), box(0, 3, 0, 4, 4, 4, 'stahl')]);
    expect(groundAt(w, -5, 0, -5)).toBe('gras'); expect(groundAt(w, 2, 1, 2)).toBe('holz'); expect(groundAt(w, 2, 4, 2)).toBe('metall');
  });
  it('macht aus Positionen Schritte: Rennen hört man, Ducken kaum, Stehen gar nicht', () => {
    const run = (speed: number, more: Partial<RemoteState> = {}) => {
      const got: number[] = [], lands: number[] = [], s = new Steps(), sound = { under: () => 'stein', step: (_g: string, _a: unknown, v: number) => got.push(v), land: (_a: unknown, v: number) => lands.push(v), slide() {}, jump() {} };
      for (let i = 0; i <= 120; i++) s.update([{ id: 1, x: i * speed / 60, y: 0, z: 0, alive: true, grounded: true, crouched: false, sliding: false, ...more } as RemoteState], { x: 8, y: 1.6, z: 0 }, sound as never, () => false, () => 0);
      return got;
    };
    expect(run(8.6).length).toBeGreaterThanOrEqual(6); expect(run(8.6).length).toBeLessThanOrEqual(8); expect(run(0)).toHaveLength(0);
    expect(run(8.6, { sliding: true })).toHaveLength(0); expect(Math.max(...run(4, { crouched: true }))).toBeLessThan(0.3);
  });
});
