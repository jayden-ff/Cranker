import { expect, it } from 'vitest';
import { Reel } from '../src/client/replay';
import { MAP_IDS } from '../src/shared/maps';
import { isHorde, isSolo, MODE_IDS, type ModeId } from '../src/shared/modes';
import type { ClientMsg, ServerMsg } from '../src/shared/protocol';
import { clipTime, decodeClip, encodeFrame, isClip, type Clip } from '../src/shared/replay';
import { Room } from '../src/shared/room';

function raum(mode: ModeId, fill = 6) {
  const room = new Room({ id: 'T', map: MAP_IDS[0], mode, fill, botSkill: 0.5, rotate: true, seed: 7 });
  const join = (name: string) => { const clips: Clip[] = [], got: ServerMsg[] = [], sizes: number[] = [], p = room.join(name, 0, null, (d) => { if (typeof d === 'string') got.push(JSON.parse(d)); else if (isClip(d)) { sizes.push(d.byteLength); clips.push(decodeClip(d)); } }, null, 0, name); return { p, clips, got, sizes, say: (m: ClientMsg) => room.receive(p.id, JSON.stringify(m)) }; };
  return { room, join, run: (n: number) => { for (let i = 0; i < n; i++) room.step(); } };
}

it('Bild übersteht das Verpacken', () => {
  const p = { id: 7, x: -12.5, y: 3.25, z: 40, yaw: -2, pitch: 0.7, grounded: true, crouched: false, sliding: true, alive: true, aim: true, shield: false, hot: false, cold: true, weapon: 31, kit: 2 ** 41 + 12345, hp: 63, lean: -0.5, load: 0.4 };
  const f = encodeFrame({ players: [p], proj: [{ id: 3, w: 5, x: 1, y: 2, z: 3 }] }), head = new TextEncoder().encode('{}'), b = new Uint8Array(7 + 2 + f.length), v = new DataView(b.buffer); v.setUint8(0, 3); v.setUint32(1, 2); v.setUint16(5, 1); b.set(head, 7); b.set(f, 9);
  const q = decodeClip(b.buffer).frames[0]; expect(q.proj).toEqual([{ id: 3, w: 5, x: 1, y: 2, z: 3 }]);
  const { yaw, pitch, load, ...rest } = q.players[0], { yaw: a, pitch: c, load: d, ...same } = p; expect(rest).toEqual(same); expect(yaw).toBeCloseTo(a, 3); expect(pitch).toBeCloseTo(c, 3); expect(load).toBeCloseTo(d, 1);
});

it('Killcam geht nur an den Getroffenen, verschiebt den Einstieg und lässt sich überspringen', () => {
  const g = raum('ffa', 2), a = g.join('A'), b = g.join('B'), c = g.join('C'); g.run(100);
  g.room.kill(a.p, b.p, 0, true); g.run(13); expect(a.clips).toHaveLength(1); expect(b.clips).toHaveLength(0); expect(c.clips).toHaveLength(0);
  const k = a.clips[0]; expect(k.by).toBe(b.p.id); expect(k.frames.length).toBe(79); expect(k.ev.some(([t, e]) => e.e === 'kill' && t === k.at + 1)).toBe(true); expect(k.who.map((p) => p.name).sort()).toEqual(['A', 'B', 'C']);
  // hier von außen zwischen zwei Schritten ausgelöst, deshalb ein Bild später
  expect(k.frames[k.at - k.from + 1].players.find((p) => p.id === a.p.id)!.alive).toBe(false); expect(k.frames[k.at - k.from].players.find((p) => p.id === a.p.id)!.alive).toBe(true);
  const wait = a.p.respawn; expect(wait).toBeCloseTo(clipTime('kill', k.from, k.at, 79) + 0.1, 1); a.say({ t: 'skip' }); a.say({ t: 'skip' }); expect(a.p.respawn).toBeLessThan(wait - 0.5); expect(a.p.respawn).toBeGreaterThan(1.6); g.run(60); expect(a.p.alive).toBe(true);
  // ausgeschaltet: wie früher
  a.say({ t: 'cam', on: false }); g.room.kill(a.p, b.p, 0, false); g.run(70); expect(a.clips).toHaveLength(1); expect(a.p.alive).toBe(true);
  // Absturz ohne Gegner: keine Aufnahme
  g.room.kill(c.p, null, -1, false); g.run(30); expect(c.clips).toHaveLength(0);
});

it('am Ende sehen alle denselben besten Abschuss, Menschen gehen vor Bots', () => {
  const g = raum('ffa', 5), a = g.join('A'), b = g.join('B'), bots = [...g.room.players.values()].filter((p) => p.bot); g.run(40);
  g.room.kill(b.p, a.p, 0, true); g.run(30); g.room.kill(bots[0], bots[1], 2, true); g.run(3); g.room.kill(a.p, bots[1], 2, true); g.run(30);
  const late = g.join('Spät'); g.room.time = 0.01; g.run(1); expect(g.room.over).toBeTruthy(); expect(late.got.filter((m) => m.t === 'state').at(-1)).toMatchObject({ top: true }); g.run(25);
  const tops = [a, b, late].map((x) => x.clips.filter((c) => c.k === 'top')); for (const t of tops) expect(t).toHaveLength(1); expect(tops[2][0]).toEqual(tops[0][0]); expect(tops[0][0].by).toBe(a.p.id); expect(tops[0][0].tags).toContain('Kopftreffer');
  const t = tops[0][0]; expect(t.ev.length).toBe(new Set(t.ev.map((e) => JSON.stringify(e))).size); expect(g.room.next).toBeGreaterThan(8 + clipTime('top', t.from, t.at, t.frames.length));
});

it('Aufnahme läuft durch und zielt dabei auf den Getroffenen', () => {
  const g = raum('ffa', 6), a = g.join('A'); for (let i = 0; i < 24000 && a.clips.length < 6; i++) { g.room.time = 99; for (const p of g.room.players.values()) p.kills = p.score = 0; g.run(1); } // die Runde darf nicht enden, sonst käme der beste Abschuss dazwischen
  expect(a.clips.length).toBe(6); let near = 0;
  for (const c of a.clips) {
    const r = new Reel(c); let n = 0, seen = 0;
    while (!r.done && n++ < 2000) { r.step(1 / 60); for (const v of Object.values(r.eye)) expect(Number.isFinite(v)).toBe(true); for (const e of r.due()) if (e.e === 'kill' && e.id === a.p.id) { seen++; const v = c.frames[c.at - c.from - 1].players.find((p) => p.id === e.id)!, dx = v.x - r.eye.x, dy = v.y + 1 - r.eye.y, dz = v.z - r.eye.z, l = Math.hypot(dx, dy, dz), q = Math.cos(r.eye.pitch); if ((-Math.sin(r.eye.yaw) * q * dx + Math.sin(r.eye.pitch) * dy - Math.cos(r.eye.yaw) * q * dz) / l > 0.97) near++; } }
    expect(n / 60).toBeCloseTo(clipTime(c.k, c.from, c.at, c.frames.length), 0); expect(seen).toBe(1);
  }
  expect(near).toBeGreaterThanOrEqual(4); expect(Math.max(...a.sizes)).toBeLessThan(80000);
}, 30000);

// Team gegen Bots läuft nicht nach Zeit, sondern endet mit der letzten Zone
it('läuft in jedem Modus, mit Zombies gibt es keine Aufnahmen', () => {
  for (const m of MODE_IDS.filter((o) => !isSolo(o))) { const g = raum(m), a = g.join('A'), b = g.join('B'); a.say({ t: 'pick', i: 0 }); g.run(400); if (m !== 'mix' && !isHorde(m)) { g.room.kill(a.p, b.p, 0, false); g.run(14); expect(a.clips.length, m).toBeGreaterThan(0); if (m === 'sturm') g.room.finish('Ende'); else g.room.time = 0.01; g.run(30); expect(a.clips.some((c) => c.k === 'top'), m).toBe(true); } if (isHorde(m)) expect(a.clips).toHaveLength(0); }
}, 30000);
