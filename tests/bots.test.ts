import { describe, expect, it } from 'vitest';
import { Bot } from '../src/shared/bots';
import { Btn, type Cmd } from '../src/shared/constants';
import { MAP_IDS } from '../src/shared/maps';
import { rng, wrapAngle } from '../src/shared/math';
import { eyeOf } from '../src/shared/movement';
import { Room, type Player } from '../src/shared/room';

/** Raum nur mit Bots, in dem jede ihrer Eingaben mitgelesen wird */
function arena(skill: number, map = MAP_IDS[0], n = 6, seed = 3) {
  const room = new Room({ id: 'T', map, mode: 'ffa', fill: n, botSkill: skill, rotate: false, seed }), ghost = room.join('Niemand', 0, null, () => {}), seen = new Map<Player, Cmd[]>();
  for (const p of room.players.values()) if (p.bot) { const b = new Bot(skill, rng(seed * 50 + p.id)), cmd = b.cmd.bind(b), l: Cmd[] = []; seen.set(p, l); b.cmd = (me, r, nav) => { const c = cmd(me, r, nav); l.push(c); return c; }; p.bot = b; }
  const run = (s: number, each?: () => void) => { for (let i = 0; i < s * 30; i++) { ghost.alive = false; ghost.respawn = 9; room.time = 300; room.step(); each?.(); } };
  return { room, ghost, seen, run, bots: [...seen.keys()] };
}

describe('Bots spielen wie Menschen', () => {
  it('die Maus hat Trägheit und springt nie', () => {
    const g = arena(1); g.run(30); let top = 0, jerk = 0;
    for (const [p, l] of g.seen) { expect(p.deaths).toBeGreaterThanOrEqual(0); for (let i = 2; i < l.length; i++) { const a = wrapAngle(l[i].yaw - l[i - 1].yaw), b = wrapAngle(l[i - 1].yaw - l[i - 2].yaw); if (p.deaths) continue; top = Math.max(top, Math.abs(a)); jerk = Math.max(jerk, Math.abs(a - b)); } }
    expect(top).toBeLessThan(0.25); expect(jerk).toBeLessThan(0.07);
  });
  it('schießen aus der Deckung, verschwinden wieder und lehnen sich auch mal raus', () => {
    let peeks = 0, lean = 0, duck = 0, slide = 0; for (const map of MAP_IDS.slice(0, 6)) { const g = arena(0.6, map), was = new Map<Player, { hid: number; fired: boolean }>();
    g.run(45, () => { for (const p of g.bots) {
      if (!p.alive) { was.delete(p); continue; }
      const e = eyeOf(p.move, p.yaw), open = g.bots.some((o) => { const q = eyeOf(o.move, o.yaw); return o !== p && o.alive && g.room.world.sees(...e, ...q); }), w = was.get(p) ?? { hid: 0, fired: false }; was.set(p, w);
      // Schuss bei freier Sicht, danach für niemanden mehr zu sehen
      if (open) { if (p.buttons & Btn.FIRE) w.fired = true; w.hid = 0; } else if (++w.hid === 6 && w.fired) { peeks++; w.fired = false; }
      if (Math.abs(p.move.lean) > 0.5) lean++; if (p.move.sliding) slide++; else if (p.move.crouched) duck++;
    } }); }
    console.log('Aus der Deckung', peeks, 'gelehnt', lean, 'geduckt', duck, 'gerutscht', slide); expect(peeks).toBeGreaterThan(60); expect(lean).toBeGreaterThan(60); expect(duck).toBeGreaterThan(300); expect(slide).toBeGreaterThan(300);
  });
  it('merken nichts von jemandem, der still hinter ihnen hockt, aber drehen sich um, wenn er trifft', () => {
    const g = arena(0.9, MAP_IDS[0], 2), b = g.bots[0], a = g.ghost; g.room.spawn(a); a.shield = b.shield = 0;
    // Freie Strecke suchen: der Bot schaut weg, der andere hockt 5 m hinter ihm
    const nav = g.room['nav'], w = g.room.world, n = nav.main.map((i) => nav.nodes[i]).find((q) => w.sees(q.x, q.y + 0.5, q.z, q.x, q.y + 0.5, q.z + 5) && w.free(q.x, q.y + 0.02, q.z + 5, 1.8) && Math.abs(w.floor(q.x, q.y + 0.5, q.z + 5) - q.y) < 0.01)!, s = { x: n.x, y: n.y, z: n.z, yaw: 0 };
    const spy = new Bot(0.9, rng(4)), hold = () => { Object.assign(b.move, { x: s.x, y: s.y, z: s.z, vx: 0, vz: 0, grounded: true }); Object.assign(a.move, { x: s.x + Math.sin(s.yaw) * 5, y: s.y, z: s.z + Math.cos(s.yaw) * 5, vx: 0, vz: 0, crouched: true }); a.alive = b.alive = true; };
    hold(); spy.reset(s.yaw); for (let i = 0; i < 6; i++) spy['pick'](b, g.room); expect(spy['target']).toBeNull();
    spy.hurt(b, a, g.room); const back = Math.atan2(-(a.move.x - b.move.x), -(a.move.z - b.move.z)); let yaw = s.yaw; for (let i = 0; i < 60; i++) { hold(); yaw = spy.cmd(b, g.room, nav).yaw; }
    expect(spy['target']).toBe(a); expect(Math.abs(wrapAngle(yaw - back))).toBeLessThan(0.3);
  });
  it.each(MAP_IDS)('%s: das Wegenetz bleibt im Spielfeld, hinter den Rand kommt niemand', (map) => {
    const room = new Room({ id: 'T', map, mode: 'ffa', fill: 1, botSkill: 0, rotate: false, seed: 1 }), nav = room['nav'], [x, z] = room.map.area;
    expect(nav.main.filter((i) => Math.abs(nav.nodes[i].x) > x - 0.4 || Math.abs(nav.nodes[i].z) > z - 0.4)).toEqual([]);
  });
  it('bleiben nirgends hängen', () => {
    let stuck = 0, n = 0; for (const map of MAP_IDS) { const g = arena(0.4, map, 7), at = new Map<Player, { x: number; z: number; d: number }>(); for (let k = 0; k < 8; k++) { g.run(5); for (const p of g.bots) { const o = at.get(p); if (o && o.d === p.deaths && p.alive) { n++; if (Math.hypot(o.x - p.move.x, o.z - p.move.z) < 0.3 && !p.bot!['plan'] && !p.bot!['target']) stuck++; } at.set(p, { x: p.move.x, z: p.move.z, d: p.deaths }); } } }
    expect(n).toBeGreaterThan(100); expect(stuck / n).toBeLessThan(0.02);
  }, 20000);
});
