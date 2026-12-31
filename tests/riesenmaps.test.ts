import { describe, expect, it } from 'vitest';
import { World } from '../src/shared/collision';
import { HEIGHT } from '../src/shared/constants';
import { Loot } from '../src/shared/loot';
import { getMap, MAP_IDS } from '../src/shared/maps';
import { newMove, stepMove } from '../src/shared/movement';
import { Nav } from '../src/shared/nav';
import { Room } from '../src/shared/room';

const big = MAP_IDS.filter((m) => getMap(m).big);

describe.each(big)('Riesige Map %s', (id) => {
  const map = getMap(id), w = new World(map.solids, ...map.area), nav = new Nav(w, map.killY), main = new Set(nav.main);
  it('Extras und geheime Orte sind zu Fuß erreichbar', () => {
    for (const l of map.loot!) { expect(w.free(l.x, l.y + 0.02, l.z, HEIGHT), `${l.x},${l.z}`).toBe(true); expect(w.floor(l.x, l.y + 0.1, l.z)).toBeCloseTo(l.y, 1); }
    for (const l of [...map.loot!, ...map.places!]) { const n = nav.nearest(l.x, l.y, l.z), q = nav.nodes[n]; expect(main.has(n)).toBe(true); expect(Math.hypot(q.x - l.x, q.y - l.y, q.z - l.z)).toBeLessThan(1.2); }
  });
  it('Sprungfelder werfen einen nach oben auf festen Boden', () => {
    const pads = map.solids.filter((s) => s.pad); expect(pads.length).toBe(2);
    for (const s of pads) {
      const p = newMove((s.x0 + s.x1) / 2, s.y1, (s.z0 + s.z1) / 2); p.grounded = true; let i = 0;
      do stepMove(p, { seq: 1, buttons: 0, yaw: 0, pitch: 0, slot: 0, viewTick: 0 }, w, 1); while (++i < 300 && (i < 5 || !p.grounded));
      expect(p.y).toBeGreaterThan(4); expect(p.grounded).toBe(true);
    }
  });
  it('heilt, verdoppelt den Schaden und kommt nach einer Weile wieder', () => {
    const room = new Room({ id: 'T', map: id, mode: 'ffa', fill: 1, botSkill: 0, rotate: false, seed: 1 }), a = room.join('A', 0, null, () => {}), b = room.join('B', 0, null, () => {});
    const go = (kind: number) => { const l = map.loot!.find((q) => q.kind === kind)!; Object.assign(a.move, { x: l.x, y: l.y, z: l.z, vx: 0, vy: 0, vz: 0 }); room.step(); }, hit = () => { b.alive = true; b.shield = 0; b.hp = 100; room.damage(b, a, 20, 0, false, 0, 0, 0); return Math.round(100 - b.hp); };
    a.hp = 30; a.hurtAgo = 0; go(Loot.HEAL); expect(a.hp).toBe(100); a.hp = 30; a.hurtAgo = 0; go(Loot.HEAL); expect(a.hp).toBeLessThan(31);
    a.move.x += 5; for (let i = 0; i < 30 * 26; i++) room.step(); a.hp = 30; a.hurtAgo = 0; go(Loot.HEAL); expect(a.hp).toBe(100);
    expect(hit()).toBe(20); go(Loot.POWER); expect(hit()).toBe(40); for (let i = 0; i < 30 * 13; i++) room.step(); expect(hit()).toBe(20);
  });
});
