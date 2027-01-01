import type { Nav } from './nav';
import type { Rules } from './party';
import type { Player, Room } from './room';
import { NO_PERKS } from './weapons';

/** Flagge klauen: rein in die Basis der anderen, Flagge nehmen, zurück zur eigenen. */
export const FLAG = { REACH: 1.5, HOME: 2.4, BACK: 18, /** Träger sind etwas langsamer */ SPEED: 0.93 };
export interface FlagState { x: number; y: number; z: number; /** wer sie trägt, 0 = keiner */ by: number; home: boolean }

/** Die Basis steht bei dem Startpunkt, der am weitesten von den Gegnern weg ist, aber nicht darauf: sonst startet man mitten in der Flagge */
function base(r: Room, nav: Nav, team: number) {
  const l = r.map.spawns, foes = l.filter((s) => s.team !== team), far = (s: { x: number; z: number }) => Math.min(...foes.map((f) => Math.hypot(f.x - s.x, f.z - s.z)));
  const b = l.filter((s) => s.team === team).sort((a, c) => far(c) - far(a))[0];
  const n = nav.main.map((i) => nav.nodes[i]).filter((q) => Math.abs(q.y - b.y) < 0.3 && l.every((s) => Math.hypot(s.x - q.x, s.z - q.z) > 1.9) && r.world.sees(b.x, b.y + 1, b.z, q.x, q.y + 1, q.z));
  const at = n.sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z))[0] ?? b; return { x: at.x, y: at.y, z: at.z };
}

export function flags(r: Room, nav: Nav): Rules {
  const bases = [base(r, nav, 0), base(r, nav, 1)], f = bases.map((b) => ({ ...b, by: 0, home: true, away: 0 }));
  const near = (p: Player, o: { x: number; y: number; z: number }, d: number) => Math.hypot(p.move.x - o.x, p.move.z - o.z) < d && Math.abs(p.move.y - o.y) < 2;
  const back = (t: number) => { Object.assign(f[t], bases[t], { by: 0, home: true, away: 0 }); r.touch(); };
  const lose = (t: number, p?: Player) => { if (p) { const at = r.ground(p.move.x, p.move.y, p.move.z); Object.assign(f[t], at); r.rules(p, NO_PERKS); } f[t].by = 0; f[t].away = 0; r.touch(); };
  return {
    died(o) { for (const t of [0, 1]) if (f[t].by === o.id) { lose(t, o); r.news('fdrop', o.id, t); } },
    scored(by) { by.score += 1; },
    step(dt) {
      for (const t of [0, 1] as const) {
        const q = f[t], h = r.players.get(q.by);
        if (q.by && (!h?.alive || h.team === t)) { lose(t, h); continue; }
        if (h) {
          q.x = h.move.x; q.y = h.move.y; q.z = h.move.z;
          if (near(h, bases[h.team], FLAG.HOME)) { r.teams[h.team]++; h.score += 5; r.rules(h, NO_PERKS); back(t); r.news('fscore', h.id, h.team); }
          continue;
        }
        if (!q.home && (q.away += dt) > FLAG.BACK) { back(t); r.news('fback', 0, t); continue; }
        for (const p of r.players.values()) {
          if (!p.alive || !near(p, q, FLAG.REACH)) continue;
          if (p.team === t) { if (q.home) continue; p.score += 2; back(t); r.news('fback', p.id, t); } else { q.by = p.id; q.home = false; r.rules(p, { ...NO_PERKS, speed: FLAG.SPEED }); r.news('ftake', p.id, t); }
          break;
        }
      }
    },
    goal(me) {
      // Nummer im eigenen Team: die Ids wechseln zwischen Rot und Blau ab, damit hätte immer nur Rot seine Flagge zurückgeholt
      let nr = 0; for (const p of r.players.values()) if (p.team === me.team && p.id < me.id) nr++;
      const mine = f[me.team], theirs = f[1 - me.team], to = (o: { x: number; y: number; z: number }, p: number) => ({ x: o.x, y: o.y, z: o.z, r: 0, p, live: true });
      if (theirs.by === me.id) return to(bases[me.team], 1);
      if (!mine.home && (nr % 2 === 0 || !mine.by)) return to(mine, 0.9);
      return nr % 3 === 2 && mine.home ? { ...to(bases[me.team], 0.6), r: 9 } : to(theirs.by ? bases[me.team] : theirs, 0.8);
    },
    state: () => ({ flags: f.map(({ x, y, z, by, home }) => ({ x: +x.toFixed(2), y: +y.toFixed(2), z: +z.toFixed(2), by, home })), bases }),
  };
}
