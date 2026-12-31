import { describe, expect, it } from 'vitest';
import { Bot } from '../src/shared/bots';
import { World } from '../src/shared/collision';
import { Btn, DT } from '../src/shared/constants';
import { MAP_IDS } from '../src/shared/maps';
import { rng } from '../src/shared/math';
import { Nav } from '../src/shared/nav';
import { decodeSnap, encodeCmds, type GameEvent, type ServerMsg } from '../src/shared/protocol';
import { hitFigure, Room, type Player } from '../src/shared/room';
import { magOf, newGun, NO_PERKS, stepGun, WEAPONS } from '../src/shared/weapons';
import { BLINKER, BOMBER, BOSS, BROKEN, BRUTE, FROST, GUARD, HEALER, IMP, isBoss, LEAPER, QUEEN, SCREAMER, SPLITTER, GUN_CARD, KINDS, MOB, newMob, RUNNER, SPITTER, U, UPGRADES } from '../src/shared/zombies';

const HZ = 30;
function game(map = MAP_IDS[0], skill = 0.25, seed = 4) {
  const room = new Room({ id: 'T', map, mode: 'zombies', fill: 8, botSkill: skill, rotate: true, seed }), ev: GameEvent[] = []; let perks: Extract<ServerMsg, { t: 'perks' }> | null = null, state: Extract<ServerMsg, { t: 'state' }> | null = null;
  const me = room.join('Ich', 0, null, (d) => { if (typeof d !== 'string') return; const m = JSON.parse(d) as ServerMsg; if (m.t === 'ev') ev.push(...m.l); else if (m.t === 'perks') perks = m; else if (m.t === 'state') state = m; });
  return { room, me, ev, get perks() { return perks!; }, get state() { return state!; }, mobs: () => [...room.players.values()].filter((p) => p.mob), pick: (i = 0) => room.receive(me.id, JSON.stringify({ t: 'pick', i })), run: (n: number) => { for (let i = 0; i < n; i++) room.step(); } };
}
/** Leeres Feld ohne Wellen, Zombies werden von Hand hingestellt */
function field(lv: Partial<Record<number, number>> = {}) {
  const g = game(); g.pick(); const { me, room } = g; room.world = new World([{ x0: -60, y0: -1, z0: -60, x1: 60, y1: 0, z1: 60, mat: 'beton', color: 0 }], 60, 60);
  Object.assign(me.move, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: true }); me.shield = 0; me.gun = newGun(0); for (const [k, v] of Object.entries(lv)) me.run!.lv[Number(k)] = v!;
  const horde = (room as unknown as { horde: { mobs: Player[]; pause: number } }).horde; horde.pause = 1e9; let seq = 0;
  const add = (kind: number, x: number, z: number, hp = KINDS[kind].hp) => { const p = room.addMob(KINDS[kind].name, { ...newMob(kind, hp, 0, x, z), pace: 0, look: 9, cool: 9, stompT: 9, re: 9, trickT: 9 }, 0, x, 0, z); horde.mobs.push(p); return p; };
  const act = (n: number, b = Btn.FIRE | Btn.AIM) => { for (let i = 0; i < n; i++) { room.receive(me.id, encodeCmds([0, 1].map(() => ({ seq: ++seq, buttons: b, yaw: 0, pitch: -0.05, slot: 0, viewTick: room.tick })))); room.step(); } };
  return { ...g, horde, add, act };
}

describe('Zombie-Wellen', () => {
  it.each(MAP_IDS)('Bot überlebt Wellen auf %s, alle Zombies finden hin', (map) => {
    const g = game(map, 0.1, 7), { room, me } = g; me.bot = new Bot(1, rng(3)); let ms = 0, worst = 0, steps = 0, top = 0, lost = 0;
    for (let i = 0; i < HZ * 240 && !room.over; i++) {
      if (g.perks.offer) g.pick(1); const t = performance.now(); room.step(); const d = performance.now() - t; ms += d; worst = Math.max(worst, d); steps++; top = Math.max(top, g.mobs().length);
      // der Bot soll hier nur aufräumen, nicht sterben
      if (me.alive) me.hp = Math.max(me.hp, 60);
      for (const m of g.mobs()) if (m.alive && !room.world.free(m.move.x, m.move.y + 0.01, m.move.z, 1.7, 0.36)) lost++;
    }
    console.log(`${map}: Welle ${g.state.wave!.n}, Abschüsse ${me.kills}, höchstens ${top} zugleich, ${(ms / steps).toFixed(2)} ms im Schnitt, ${worst.toFixed(1)} ms Spitze, in Wand ${lost}`);
    expect(g.state.wave!.n).toBeGreaterThan(3); expect(lost).toBeLessThan(40);
  }, 60000);
  it('wer nur dasteht, wird gefunden und verliert; danach beginnt alles von vorn', () => {
    const g = game(); g.pick(); g.run(HZ * 150); const map = g.room.map.id;
    expect(g.ev.some((e) => e.e === 'hurt')).toBe(true); expect(g.ev.some((e) => e.e === 'kill' && e.id === g.me.id)).toBe(true);
    while (!g.room.over) g.run(1); expect(g.room.over).toMatch(/^Welle \d+ erreicht$/); g.run(HZ * 13);
    expect(g.room.over).toBeNull(); expect(g.room.map.id).toBe(map); expect(g.mobs()).toHaveLength(0); expect(g.me.alive).toBe(true); expect(g.perks.offer).toHaveLength(3);
  });
  it('drei Karten, eine zählt, und die Werte kommen beim Spieler an', () => {
    const g = game(); expect(new Set(g.perks.offer).size).toBe(3); g.me.run!.offer = [U.MAG, U.HP, U.RATE]; g.pick(5); expect(g.me.run!.offer).toHaveLength(3); g.pick(0);
    expect(g.perks.k.mag).toBeCloseTo(1.4); expect(g.me.gun.ammo[0]).toBe(Math.ceil(28 * 1.4)); expect(g.perks.offer).toBeNull(); g.pick(1); expect(g.me.maxHp).toBe(100);
    g.me.run!.offer = [GUN_CARD + 21]; g.pick(0); expect(g.me.gun.weapons).toEqual([0, 21]);
  });
  it('nach der Welle stehen Tote wieder auf', () => {
    const g = game(), other = g.room.join('Zwei', 0, null, () => {}); g.pick(); g.room.receive(other.id, JSON.stringify({ t: 'pick', i: 0 })); g.run(HZ * 4); expect(g.state.wave!.n).toBe(1);
    g.room.kill(other, null, -1, false); g.run(HZ * 5); expect(other.alive).toBe(false); expect(g.room.over).toBeNull();
    for (let i = 0; i < HZ * 60 && !g.state.wave!.pause; i++) { g.me.hp = 100; for (const m of g.mobs()) if (m.alive) g.room.kill(m, g.me, 0, false); g.run(1); }
    expect(other.alive).toBe(true); expect(g.perks.offer).toHaveLength(3); expect(g.me.kills).toBeGreaterThan(4);
  });
  it('Snapshot trägt Leben über 100 und Zombies in Prozent', () => { const f = field(); f.me.maxHp = f.me.hp = 250; f.add(BOSS, 0, -20, 4000).hp = 1000; let s: ReturnType<typeof decodeSnap> | null = null; const old = f.me.send!; f.me.send = (d) => { if (typeof d !== 'string') s = decodeSnap(d); old(d); }; f.act(1, 0); expect(s!.hp).toBe(250); expect(s!.players[0].hp).toBe(25); });
  it('große Zombies sind auch groß zu treffen', () => {
    const pose = { x: 0, y: 0, z: -10, crouched: false, lean: 0, yaw: 0, scale: 1.9 }; expect(hitFigure(0, 3.1, 0, 0, 0, -1, pose, 0.05).head).toBe(true); expect(hitFigure(0.7, 1.6, 0, 0, 0, -1, pose, 0.05).t).toBeLessThan(10); expect(hitFigure(0, 3.1, 0, 0, 0, -1, { ...pose, scale: 1 }, 0.05).t).toBe(Infinity);
  });
  it('Durchschlag trifft genau so viele mehr', () => { const f = field({ [U.PIERCE]: 1 }), l = [-6, -9, -12].map((z) => f.add(BRUTE, 0, z)); f.act(6); expect(l[0].hp).toBeLessThan(300); expect(l[1].hp).toBeLessThan(300); expect(l[2].hp).toBe(300); });
  it('Schaden, Frost, Brand und Lebensraub wirken', () => {
    const f = field({ [U.FROST]: 1, [U.BURN]: 2, [U.LEECH]: 2 }), a = f.add(BRUTE, 0, -6); f.act(1); const hp = a.hp; expect(a.move.slow).toBeGreaterThan(0.5); f.act(HZ, 0); expect(a.hp).toBeLessThan(hp);
    f.me.hp = 50; f.room.kill(a, f.me, 0, false); expect(f.me.hp).toBe(56);
    const g = field({ [U.DAMAGE]: 4 }), b = g.add(BRUTE, 0, -6); g.act(1); expect(300 - b.hp).toBeCloseTo(40, 0);
  });
  it('Dash-Stoß, Drohne und Platzer räumen auf', () => {
    const f = field({ [U.DASH]: 1 }), a = f.add(BRUTE, 1.5, 0); f.me.move.spring = 1; f.act(2, Btn.DASH); expect(a.hp).toBeLessThan(300);
    const g = field({ [U.DRONE]: 1 }), b = g.add(BRUTE, 0, 9); g.act(HZ * 2, 0); expect(b.hp).toBeLessThan(300);
    const h = field(), c = h.add(BOMBER, 0, -8), d = h.add(RUNNER, 1.5, -8); h.act(20); expect(c.alive).toBe(false); expect(d.hp).toBeLessThan(55); expect(h.me.hp).toBe(100);
  });
  it('zweite Chance rettet einmal pro Welle', () => { const f = field({ [U.SECOND]: 1 }), z = f.add(RUNNER, 5, 5); f.room.damage(f.me, z, 900, -1, false, 0, 0, 0); expect(f.me.alive).toBe(true); expect(f.me.hp).toBe(50); f.me.shield = 0; f.room.damage(f.me, z, 900, -1, false, 0, 0, 0); expect(f.me.alive).toBe(false); });
  it('Spucker trifft aus der Entfernung', () => { const f = field(), s = f.add(SPITTER, 0, -14); Object.assign(s.mob!, { cool: 0, look: 0, speed: 0.5, re: 0 }); (f.room as unknown as { horde: { dmg: number } }).horde.dmg = 1; f.act(HZ * 4, 0); expect(f.ev.some((e) => e.e === 'boom' && e.w === 26)).toBe(true); expect(f.me.hp).toBeLessThan(100); });
  /** wach und bereit für seine Fähigkeit */
  const wake = (p: Player, speed = 0.5) => { Object.assign(p.mob!, { look: 0, re: 0, trickT: 0, speed }); return p; };
  it('Springer springt hin und trifft', () => { const f = field(), l = wake(f.add(LEAPER, 0, -10)); f.act(HZ * 2, 0); expect(Math.hypot(l.move.x, l.move.z)).toBeLessThan(4); expect(f.me.hp).toBeLessThan(100); });
  it('Schild hält von vorn, nicht von hinten, nicht am Kopf, und zerbricht', () => {
    const f = field(), g = f.add(GUARD, 0, -6, 200), hit = (yaw: number, head: boolean) => { g.yaw = yaw; const h = g.hp; f.room.damage(g, f.me, 20, 0, head, 0, 1, -6); return h - g.hp; };
    expect(hit(Math.PI, false)).toBeCloseTo(2); expect(hit(0, false)).toBeCloseTo(20); expect(hit(Math.PI, true)).toBeCloseTo(20);
    for (let i = 0; i < 40 && !(g.look & BROKEN); i++) hit(Math.PI, false); expect(g.alive).toBe(true); expect(g.look & BROKEN).toBe(BROKEN); expect(hit(Math.PI, false)).toBeCloseTo(20);
  });
  it('Heiler heilt, Schreier treibt an, Teleporter kommt näher', () => {
    const f = field(), a = f.add(BRUTE, 2, -8); a.hp = 100; wake(f.add(HEALER, 0, -10)); f.act(3, 0); expect(a.hp).toBeGreaterThan(130); expect(f.ev.some((e) => e.e === 'heal')).toBe(true);
    const g = field(), b = g.add(RUNNER, 2, -8); wake(g.add(SCREAMER, 0, -10)); g.act(HZ * 2, 0); expect(b.mob!.rush).toBeGreaterThan(0);
    const h = field(); Object.assign((h.horde as unknown as { nav: unknown }), { nav: new Nav(h.room.world, -10) }); const t = wake(h.add(BLINKER, 0, -20), 0); h.act(3, 0); expect(Math.hypot(t.move.x, t.move.z)).toBeLessThan(18.1); expect(Math.hypot(t.move.x, t.move.z)).toBeGreaterThan(4);
  });
  it('Teiler wird zu drei Winzlingen, Eiszombie bremst', () => {
    const f = field(), a = f.add(SPLITTER, 0, -8); f.room.kill(a, f.me, 0, false); f.act(1, 0); const kids = f.mobs().filter((m) => m.mob!.kind === IMP); expect(kids).toHaveLength(3); for (const k of kids) expect(k.alive).toBe(true);
    const g = field(), b = g.add(FROST, 1, 1); g.room.kill(b, g.me, 0, false); expect(g.me.move.slow).toBeGreaterThan(0.5);
  });
  it('Königin ruft Nachwuchs und spuckt', () => { const f = field(); f.me.maxHp = f.me.hp = 9999; wake(f.add(QUEEN, 0, -12, 9999), 0); f.act(HZ * 40, 0); expect(f.mobs().some((m) => m.mob!.kind === IMP)).toBe(true); expect(f.ev.some((e) => e.e === 'boom' && e.w === 26)).toBe(true); });
  it('alle fünf Wellen kommt ein Boss, dazwischen reine Wellen', () => {
    const f = game(), h = (f.room as unknown as { horde: { wave: number; start: (l: Player[]) => void; todo: number[] } }).horde, todo = (n: number) => { h.wave = n - 1; h.start([f.me]); return h.todo; };
    expect(todo(5)).toContain(BOSS); expect(todo(10)).toContain(QUEEN); expect(todo(15)).toEqual(expect.arrayContaining([BOSS, QUEEN])); expect(new Set(todo(8)).size).toBe(1); expect(new Set(todo(14)).size).toBeGreaterThan(6); expect(isBoss(MOB + QUEEN)).toBe(true);
  });
  it('Feuerrate und Magazin rechnen für alle Waffen sauber', () => {
    for (const w of WEAPONS.slice(0, 26)) {
      const shots = (rate: number) => { const g = newGun(w.id, -1); g.ammo[0] = 9999; let n = 0; for (let i = 0; i < 60 * 20; i++) if (stepGun(g, w.auto || i % 2 === 0, false, 0, DT, { ...NO_PERKS, rate })) n++; return n; };
      if (w.auto && !w.melee) expect(shots(1.45) / (20 / w.rate), w.name).toBeGreaterThan(1.4); expect(magOf(w, { ...NO_PERKS, mag: 3 })).toBeLessThanOrEqual(250);
    }
    expect(UPGRADES.length).toBe(Object.keys(U).length);
  });
});
