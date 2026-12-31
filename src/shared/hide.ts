import { Btn } from './constants';
import { Form, PROPS } from './looks';
import type { Nav } from './nav';
import type { Rules } from './party';
import type { Player, Room } from './room';
import { newGun, NO_PERKS, type Perks } from './weapons';

/**
 * Verstecken: ein paar suchen, der Rest sieht aus wie Gegenstände, die auch so auf der Map herumstehen.
 * Wer gefunden wird, sucht mit. Jeder Schuss daneben kostet den Sucher Leben, sonst würde er einfach alles beschießen.
 */
export const HIDE = { DRAW: 3, SEEK: 25, MISS: 5, DECOYS: 30, WHISTLE: 8, /** ab hier pfeifen alle von selbst, in Sekunden Restzeit */ LATE: 75, EVERY: 15 };
export const BY_MISS = -5;
const PISTOL = 5, CALM: Perks = { ...NO_PERKS, calm: true }, BLIND: Perks = { ...NO_PERKS, still: true };

export function hide(r: Room, nav: Nav, rnd: () => number): Rules {
  let t = 0, drawn = false, going = false, loud = HIDE.EVERY; const whistle = new Map<number, number>(), swap = new Map<number, number>(), spot = new Map<string, number>();
  const all = () => [...r.players.values()], node = () => nav.nodes[nav.main[Math.floor(rnd() * nav.main.length)]];
  const decoys: number[][] = [];
  for (let i = 0; i < 300 && decoys.length < HIDE.DECOYS; i++) { const n = node(); if (decoys.every((d) => Math.hypot(d[1] - n.x, d[3] - n.z) > 3)) decoys.push([Math.floor(rnd() * PROPS.length), +(n.x + rnd() * 0.6 - 0.3).toFixed(1), +n.y.toFixed(2), +(n.z + rnd() * 0.6 - 0.3).toFixed(1), +(rnd() * 6.28).toFixed(1)]); }
  const need = (n: number) => Math.max(1, Math.round(n / 4));
  const seeker = (p: Player) => { p.team = 0; p.form = 0; r.rules(p, going ? NO_PERKS : BLIND); };
  const hider = (p: Player) => { p.team = 1; p.form = Form.PROP + Math.floor(rnd() * PROPS.length); r.rules(p, CALM); };
  const count = () => { const l = all(), a = l.filter((p) => p.team === 0).length; if (r.teams[0] !== a || r.teams[1] !== l.length - a) { r.teams = [a, l.length - a]; r.touch(); } };
  return {
    enter(p) { if (drawn) seeker(p); else hider(p); },
    arm: () => newGun(PISTOL, -1),
    step(dt) {
      t += dt; count();
      if (!drawn && t >= HIDE.DRAW && r.players.size > 1) {
        drawn = true; const l = all(); for (let n = need(l.length); n > 0; n--) { const p = l.splice(Math.floor(rnd() * l.length), 1)[0]; seeker(p); r.spawn(p); r.news('seeker', p.id); } count();
      }
      if (drawn && !going && t >= HIDE.SEEK) { going = true; for (const p of all()) if (p.team === 0) r.rules(p, NO_PERKS); r.news('seek', 0); }
      if (going && r.time < HIDE.LATE && (loud -= dt) <= 0) { loud = HIDE.EVERY; for (const p of all()) if (p.team === 1 && p.alive) r.news('whistle', p.id); }
      for (const p of all()) if (p.team === 1 && going) p.score += dt / 5;
    },
    input(p, b, was) {
      if (p.team !== 1 || !p.alive) return; const now = b & ~was;
      if (now & Btn.RELOAD && r.tick - (swap.get(p.id) ?? -99) > 15) { swap.set(p.id, r.tick); p.form = Form.PROP + (p.form - Form.PROP + 1) % PROPS.length; r.touch(); }
      if (now & Btn.FIRE && going && r.tick - (whistle.get(p.id) ?? -9999) > HIDE.WHISTLE * 30) { whistle.set(p.id, r.tick); p.score += 2; r.news('whistle', p.id); }
    },
    // Bots bleiben stehen, sobald gesucht wird
    rest: (p) => p.team === 1 && t > HIDE.SEEK - 6 && p.move.grounded,
    missed(p) {
      if (p.team !== 0) return; p.hp -= HIDE.MISS; p.hurtAgo = 0; if (p.hp <= 0) r.kill(p, null, BY_MISS, false);
    },
    hurt: (_o, by, d) => (by.team === 0 && going ? d : -1),
    died(o) { if (o.team === 1) { seeker(o); count(); r.news('found', o.id); } },
    scored(by) { by.score += 8; by.hp = Math.min(by.maxHp, by.hp + 30); },
    foe(me, o) {
      if (me.team !== 0 || !going) return false;
      // Bots erkennen Bewegung sofort, einen stillen Gegenstand nur aus der Nähe und mit Glück
      const k = me.id + ':' + o.id, d = Math.hypot(me.move.x - o.move.x, me.move.z - o.move.z), fast = Math.hypot(o.move.vx, o.move.vz) > 1.5;
      const heard = r.tick - (whistle.get(o.id) ?? -999) < 90;
      if ((fast && d < 22) || (heard && d < 16) || (d < 9 && rnd() < 0.12)) spot.set(k, r.tick); return r.tick - (spot.get(k) ?? -999) < 75;
    },
    goal: () => null,
    state: () => ({ hide: Math.max(0, HIDE.SEEK - t), decoys }),
  };
}
