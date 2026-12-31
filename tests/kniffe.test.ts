import { describe, expect, it } from 'vitest';
import { World, type Solid } from '../src/shared/collision';
import { Btn, type Cmd } from '../src/shared/constants';
import { getMap, MAP_IDS } from '../src/shared/maps';
import { rng } from '../src/shared/math';
import { Fx, heightOf, Move, newMove, stepMove, type MoveState } from '../src/shared/movement';
import { decodeSnap, encodeSnap } from '../src/shared/protocol';
import { newGun } from '../src/shared/weapons';

const S = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Solid => ({ x0, y0, z0, x1, y1, z1, mat: 'beton', color: 0 });
const floor = S(-200, -1, -200, 200, 0, 200), wall = S(-20, 0, -7, 20, 20, -6);
const cmd = (buttons: number, yaw = 0, pitch = 0): Cmd => ({ seq: 1, buttons, yaw, pitch, slot: 0, viewTick: 0 });
const speed = (s: MoveState) => Math.hypot(s.vx, s.vz);
const start = (y = 0) => { const s = newMove(0, y, 0); s.grounded = y === 0; s.spring = 1; return s; };
/** führt n Schritte aus und sammelt alles, was passiert ist */
const go = (s: MoveState, w: World, n: number, f: (i: number) => Cmd) => { let fx = 0, top = s.y; for (let i = 0; i < n; i++) { stepMove(s, f(i), w, 1); fx |= s.fx; top = Math.max(top, s.y); } return { fx, top }; };

describe('Abpraller', () => {
  it('Dash gegen die Wand wirft zurück, auch wenn man weiter nach vorn drückt', () => {
    const w = new World([floor, wall]), s = start();
    const { fx } = go(s, w, 32, (i) => cmd(Btn.F | (i === 0 ? Btn.DASH : 0)));
    expect(fx & Fx.BOUNCE).toBeTruthy(); expect(s.vz).toBeGreaterThan(12); expect(s.spring).toBeGreaterThan(0.7);
  });
  it('Anlaufen ohne Dash prallt nicht ab', () => {
    const w = new World([floor, wall]), s = start(); expect(go(s, w, 90, () => cmd(Btn.F | Btn.JUMP)).fx & Fx.BOUNCE).toBe(0);
  });
  it('höchstens drei pro Flug, und es wird nicht endlos schneller', () => {
    const w = new World([floor, wall, S(-20, 0, 3, 20, 20, 4)]), s = start(); let n = 0;
    for (let i = 0; i < 120; i++) { stepMove(s, cmd(i === 0 ? Btn.DASH | Btn.F : n ? 0 : Btn.F, 0, 1.4), w, 1); if (s.fx & Fx.BOUNCE) n++; expect(speed(s)).toBeLessThanOrEqual(Move.BOUNCE_MAX + 0.01); if (s.grounded && i > 40) break; }
    go(s, w, 200, () => cmd(0)); expect(n).toBeGreaterThan(1); expect(n).toBeLessThanOrEqual(3); expect(s.bounces).toBe(0);
  });
});

describe('Stampfer', () => {
  it('sammelt Wucht und der nächste Sprung geht höher als sonst', () => {
    const w = new World([floor]), a = start(), normal = go(a, w, 40, (i) => cmd(i === 0 ? Btn.JUMP : 0)).top;
    const s = start(4), down = go(s, w, 25, (i) => cmd(i > 2 ? Btn.CROUCH : 0));
    expect(down.fx & Fx.DIVE).toBeTruthy(); expect(down.fx & Fx.STAMP).toBeTruthy(); expect(s.press).toBeGreaterThan(0.3);
    const up = go(s, w, 60, (i) => cmd(i === 0 ? Btn.JUMP : 0)); expect(up.fx & Fx.RELEASE).toBeTruthy(); expect(up.top).toBeGreaterThan(normal * 1.5);
  });
  it('bleibt beim normalen Rutsch-Hüpfen aus dem Weg', () => {
    const w = new World([floor]), s = start(); go(s, w, 60, () => cmd(Btn.F));
    const { fx } = go(s, w, 400, (i) => cmd(Btn.F | Btn.JUMP | (i % 7 < 3 ? Btn.CROUCH : 0))); expect(fx & (Fx.DIVE | Fx.STAMP)).toBe(0);
  });
  it('schaukelt sich nicht endlos hoch', () => {
    const w = new World([floor]), s = start(6); go(s, w, 60, (i) => cmd(i > 3 ? Btn.CROUCH : 0));
    let top = 0; for (let k = 0; k < 20; k++) { let was = false; top = go(s, w, 90, () => { const c = !s.grounded && s.vy < 0; const r = cmd(Btn.JUMP | (c || was ? Btn.CROUCH : 0)); was = c; return r; }).top; } expect(top).toBeLessThan(4.6);
  });
  it('geht nicht über dem Abgrund', () => { const w = new World([S(-1, -1, -1, 1, 0, 1)]), s = newMove(8, 5, 0); expect(go(s, w, 10, (i) => cmd(i > 2 ? Btn.CROUCH : 0)).fx & Fx.DIVE).toBe(0); });
});

describe('Drehung', () => {
  const fly = () => { const s = start(8); s.spring = 0; s.vx = 10; return s; };
  it('eine ganze Drehung lädt Energie, Zappeln nicht', () => {
    const w = new World([floor]), still = fly(), a = fly(), b = fly();
    go(still, w, 40, () => cmd(0)); const r = go(a, w, 40, (i) => cmd(0, i * 0.18)); go(b, w, 40, (i) => cmd(0, i % 2 ? 0.8 : -0.8));
    expect(r.fx & Fx.TWIST).toBeTruthy(); expect(a.spring).toBeGreaterThan(still.spring + 0.2); expect(b.spring).toBeCloseTo(still.spring, 3);
  });
  it('gesprungene Winkel, wie sie nur ein Programm schickt, bringen nicht mehr als eine Umdrehung', () => {
    const w = new World([floor]), still = fly(), s = fly(); go(still, w, 40, () => cmd(0)); go(s, w, 40, (i) => cmd(0, (i % 2 ? 1 : -1) * 9000 + i * 3));
    expect(s.spinQ).toBeLessThanOrEqual(4); expect(s.spring - still.spring).toBeLessThan(0.32);
  });
});

describe('Turbo', () => {
  it('braucht fünf verschiedene Tricks, zwei im Wechsel reichen nicht', () => {
    const w = new World([floor, wall]), s = start(); let best = 0;
    for (let i = 0; i < 900; i++) { stepMove(s, cmd(Btn.F | (i % 60 < 20 ? Btn.CROUCH : 0) | (i % 60 === 40 ? Btn.DASH : 0), Math.PI / 2), w, 1); s.spring = 1; if (Math.abs(s.x) > 150) s.x = 0; best = Math.max(best, s.chain); }
    expect(best).toBeLessThan(Move.CHAIN_HOT); expect(s.hot).toBe(0);
  });
});

/** Spielt wild mit voller Energie: so kommt man höher und weiter als jeder Mensch */
function wild(map: ReturnType<typeof getMap>, w: World, seed: number, steps: number, see: (s: MoveState) => void) {
  const r = rng(seed); let s = newMove(), yaw = 0, pitch = 0, b = 0, turn = 0;
  const spawn = () => { const p = map.spawns[Math.floor(r() * map.spawns.length)]; s = newMove(p.x, p.y, p.z); yaw = p.yaw; };
  spawn();
  for (let i = 0; i < steps; i++) {
    if (i % 12 === 0) { b = (r() < 0.85 ? Btn.F : 0) | (r() < 0.2 ? Btn.L : 0) | (r() < 0.2 ? Btn.R : 0) | (r() < 0.6 ? Btn.JUMP : 0) | (r() < 0.35 ? Btn.CROUCH : 0) | (r() < 0.5 ? Btn.DASH : 0); turn = r() < 0.3 ? (r() - 0.5) * 0.5 : 0; pitch = r() < 0.6 ? 1.5 : 0; }
    // mal zur nächsten Außenwand, mal irgendwohin
    if (i % 90 === 0) yaw = r() < 0.6 ? (Math.abs(s.x) / w.limX > Math.abs(s.z) / w.limZ ? (s.x > 0 ? -Math.PI / 2 : Math.PI / 2) : s.z > 0 ? Math.PI : 0) + (r() - 0.5) * 0.8 : r() * 6.28;
    yaw += turn; s.spring = 1; stepMove(s, cmd(i % 3 ? b : b & ~(Btn.JUMP | Btn.DASH), yaw, pitch), w, 1.2); see(s);
    if (s.y < map.killY) spawn();
  }
}

describe.each(MAP_IDS)('Tricks auf %s', (id) => {
  const map = getMap(id), w = new World(map.solids, ...map.area);
  it('niemand kommt aus der Map oder in eine Wand', () => {
    let inside = 0, out = 0, high = 0, bounces = 0, stamps = 0, hot = 0, stand = 0;
    for (let k = 0; k < 6; k++) wild(map, w, 100 + k, 60 * 240, (s) => {
      if (Math.abs(s.x) > map.area[0] - 0.39 || Math.abs(s.z) > map.area[1] - 0.39 || !Number.isFinite(s.x + s.y + s.z + s.vx + s.vy + s.vz)) out++;
      if (!w.free(s.x, s.y + 0.01, s.z, heightOf(s) - 0.02, 0.38)) inside++;
      high = Math.max(high, s.y); if (s.grounded) stand = Math.max(stand, s.y);
      if (s.fx & Fx.BOUNCE) bounces++; if (s.fx & Fx.STAMP) stamps++; if (s.fx & Fx.HOT) hot++;
    });
    console.log(id, 'höchster Punkt', high.toFixed(1), 'höchster Stand', stand.toFixed(1), 'in Wand', inside, 'Abpraller', bounces, 'Stampfer', stamps, 'im Turbo', hot);
    expect(out).toBe(0); expect(stand, 'steht auf der Außenmauer').toBeLessThan(8.6); expect(inside).toBeLessThan(30); expect(bounces).toBeGreaterThan(20); expect(stamps).toBeGreaterThan(20); expect(hot).toBeGreaterThan(0);
  });
  it('an jeder Außenwand prallt man ab', () => {
    // von den Startpunkten aus in alle vier Richtungen, wo die Mauer in Reichweite ist
    let n = 0;
    for (const p of map.spawns) for (const [yaw, dx, dz] of [[0, 0, -1], [Math.PI, 0, 1], [Math.PI / 2, -1, 0], [-Math.PI / 2, 1, 0]]) {
      const h = w.ray(p.x, p.y + 1, p.z, dx, 0, dz, 100), back = h.t - 5; if (!h.solid || h.solid.ramp !== undefined || h.solid.y1 - p.y < 2 || back < 0 || (dx ? Math.abs(p.x + dx * h.t) < map.area[0] - 0.1 : Math.abs(p.z + dz * h.t) < map.area[1] - 0.1)) continue;
      const s = newMove(p.x + dx * back, p.y, p.z + dz * back); if (!w.free(s.x, s.y + 0.05, s.z, 1.8) || Math.abs(w.floor(s.x, s.y + 0.1, s.z) - s.y) > 0.1) continue;
      s.grounded = true; s.spring = 1; n++; expect(go(s, w, 32, (i) => cmd(Btn.F | (i ? 0 : Btn.DASH), yaw)).fx & Fx.BOUNCE, `${s.x},${s.z}`).toBeTruthy();
    }
    console.log(id, 'Außenwände geprüft', n);
  });
  it('Startpunkte und Zonen liegen im Spielfeld', () => { for (const p of [...map.spawns, ...map.zones]) { expect(Math.abs(p.x)).toBeLessThan(map.area[0] - 0.4); expect(Math.abs(p.z)).toBeLessThan(map.area[1] - 0.4); } });
});

// Der Serverstand ist gerundet. Genau auf einer Kante kann das ganz selten über Hängenbleiben oder Vorbeikommen entscheiden, deshalb sind
// auf 2000 Stände drei Ausreißer erlaubt. Fehlt ein Feld in encodeSnap, sind es ein Vielfaches davon.
it.each(MAP_IDS)('Client rechnet auf %s nach jedem Serverstand genauso weiter wie der Server', (id) => {
  const map = getMap(id), w = new World(map.solids, ...map.area), r = rng(9), p = map.spawns[0]; let s = newMove(p.x, p.y, p.z), copy = s, yaw = 0, off = 0;
  const enc = (m: MoveState) => decodeSnap(encodeSnap({ tick: 1, ack: 1, hp: 100, respawn: 0, move: m, gun: newGun(0), players: [], projectiles: [] })).move;
  let b = 0;
  for (let i = 0; i < 20000; i++) {
    if (i % 10 === 0) { if (Math.max(Math.hypot(copy.x - s.x, copy.y - s.y, copy.z - s.z), Math.abs(copy.spring - s.spring), Math.abs(copy.chain - s.chain)) > 0.02) off++; copy = enc(s); expect({ ...copy, fx: 0 }).toMatchObject({ grounded: s.grounded, sliding: s.sliding, spinQ: s.spinQ, bounces: s.bounces, chain: s.chain, last: s.last, last2: s.last2, prev: s.prev }); b = Math.floor(r() * 128) | (r() < 0.4 ? Btn.LEAN_L : r() < 0.6 ? Btn.LEAN_R : 0); }
    yaw += (r() - 0.3) * 0.2; const c = cmd(b, yaw, r()); stepMove(s, c, w, 1); stepMove(copy, c, w, 1); if (s.y < map.killY) { s = newMove(p.x, p.y, p.z); copy = s; }
  }
  expect(off).toBeLessThanOrEqual(3);
});
