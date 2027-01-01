import { clamp, lerp } from './math';
import { looksOf, modsOf, PARTS, partOf, SLOTS, withPart } from './kits';
import type { MapDef, Spawn } from './maps';
import type { Nav } from './nav';
import type { Goal, Rules } from './party';
import type { Player, Room } from './room';
import { MODES, type ModeId } from './modes';
import { held, KNIFE, magOf, newGun, NO_PERKS, WEAPONS } from './weapons';

/**
 * Skyblock und Battle Royale: alle starten mit dem Messer, Waffen gibt es nur aus Truhen, und wer als Letzter steht, gewinnt.
 * Der Server würfelt, was in einer Truhe liegt. Der Client sieht nur, welche offen sind und was am Boden liegt.
 */
export interface Chest { x: number; y: number; z: number; /** Drehung in Vierteln, wie bei der Deko */ rot: number; /** 0 normal, 1 besser, 2 am besten */ tier: 0 | 1 | 2 }
export const isLast = (m: ModeId) => m === 'skyblock' || m === 'royale';

export const Loot = { GUN: 0, HEAL: 1, SPRING: 2, VEST: 3, PART: 4 } as const;
/** Liegt am Boden. a und b: Waffe und Aufsätze, Stufe der Weste, oder Platz und Nummer des Aufsatzes */
export interface Drop { id: number; kind: number; x: number; y: number; z: number; a: number; b: number }
/** Der Kreis: jetzt (x, z, r) und wohin er schrumpft (nx, nz, nr). t zählt ab Beginn der Stufe n */
export interface Zone { x: number; z: number; r: number; nx: number; nz: number; nr: number; t: number; wait: number; shrink: number; n: number }
export interface LastState { zone: Zone; /** offene Truhen, 30 pro Zahl */ open: number[]; drops: number[][]; /** noch im Spiel */ left: number; /** Restzeit der Schonfrist */ peace: number }

/** So nah muss man ran, um etwas zu öffnen oder zu nehmen */
export const REACH = 2.4;
/** Nummern ab hier meinen etwas am Boden, darunter eine Truhe */
export const DROP = 1000;
/** So lange schaut man noch zu, wenn nur noch Bots übrig sind */
const WATCH = 14;
const MAX_DROPS = 70, LATE = 20, HEAL = 50;
export const VEST = 30;

/** Wo der Kreis gerade steht, ahead Sekunden nach der letzten Meldung */
export function zoneAt(z: Zone, ahead = 0) {
  const k = clamp((z.t + ahead - z.wait) / z.shrink, 0, 1); return { x: lerp(z.x, z.nx, k), z: lerp(z.z, z.nz, k), r: lerp(z.r, z.nr, k), moving: k > 0 && k < 1 };
}
export const isOpen = (s: { open: number[] }, i: number) => (s.open[Math.floor(i / 30)] >> i % 30 & 1) === 1;
export const toDrop = ([id, kind, x, y, z, a, b]: number[]): Drop => ({ id, kind, x, y, z, a, b });

/** So lange tut am Anfang noch nichts weh, in Sekunden */
export const PEACE: Partial<Record<ModeId, number>> = { skyblock: 20, royale: 15 };
/** wait und shrink in Sekunden, r = Größe danach, hurt = Schaden pro Sekunde draußen */
interface Phase { wait: number; shrink: number; r: number; hurt: number }
interface Plan { r: number; phases: Phase[]; /** wandert die Mitte? */ drift: boolean }
const PLANS: Partial<Record<ModeId, Plan>> = {
  // Erst die eigene Insel leer räumen, dann muss man nach innen
  skyblock: { r: 90, drift: false, phases: [{ wait: 70, shrink: 35, r: 40, hurt: 5 }, { wait: 35, shrink: 30, r: 15, hurt: 8 }, { wait: 30, shrink: 40, r: 0, hurt: 14 }] },
  royale: { r: 155, drift: true, phases: [{ wait: 65, shrink: 40, r: 85, hurt: 3 }, { wait: 40, shrink: 35, r: 48, hurt: 5 }, { wait: 30, shrink: 30, r: 24, hurt: 8 }, { wait: 25, shrink: 25, r: 10, hurt: 12 }, { wait: 20, shrink: 30, r: 0, hurt: 18 }] },
};
export const planTime = (m: ModeId) => PLANS[m]!.phases.reduce((n, p) => n + p.wait + p.shrink, 0);

/** Was in welcher Truhe liegen kann. Gute Waffen gibt es nur in der Mitte und an den großen Orten */
const POOLS = [[0, 1, 3, 5, 6, 8, 14, 27, 28, 32, 33], [0, 1, 2, 7, 9, 11, 12, 15, 17, 29, 30, 38], [2, 4, 16, 18, 20, 21, 23, 24, 25, 31, 36, 37, 34]];
/** Über dem Abgrund ist die Luftkanone mehr wert als jedes Gewehr */
const AIRGUN = 13;
const pick = <T>(l: readonly T[], rnd: () => number) => l[Math.floor(rnd() * l.length)];

/** Ein Aufsatz, der auf diese Waffe passt und dessen Platz noch frei ist */
function addPart(w: number, kit: number, rnd: () => number): number {
  const all = SLOTS.flatMap((_, s) => (partOf(kit, s) ? [] : PARTS[s].map((p, i) => ({ s, n: i + 1, ok: p.fits(WEAPONS[w]) })).filter((p) => p.ok)));
  if (!all.length) return kit; const p = pick(all, rnd); return withPart(kit, p.s, p.n);
}
export function rollGun(tier: number, sky: boolean, rnd: () => number): { a: number; b: number } {
  const pool = sky && tier === 1 ? [...POOLS[1], AIRGUN, AIRGUN] : POOLS[tier], a = pick(pool, rnd); let b = 0;
  const n = tier === 0 ? (rnd() < 0.35 ? 1 : 0) : tier === 1 ? 1 + Math.floor(rnd() * 2) : 2 + Math.floor(rnd() * 2);
  for (let i = 0; i < n; i++) b = addPart(a, b, rnd); return { a, b };
}
/** Der Inhalt einer Truhe: immer eine Waffe und dazu etwas Nützliches */
export function rollChest(tier: number, sky: boolean, rnd: () => number): { kind: number; a: number; b: number }[] {
  const part = () => { const a = Math.floor(rnd() * SLOTS.length); return { kind: Loot.PART, a, b: 1 + Math.floor(rnd() * PARTS[a].length) }; };
  const extra = () => { const q = rnd(); return q < 0.34 ? { kind: Loot.HEAL, a: 0, b: 0 } : q < 0.5 ? { kind: Loot.SPRING, a: 0, b: 0 } : q < 0.72 ? { kind: Loot.VEST, a: tier ? 1 + Math.floor(rnd() * 2) : 1, b: 0 } : part(); };
  const out: { kind: number; a: number; b: number }[] = [{ kind: Loot.GUN, ...rollGun(tier, sky, rnd) }, extra()];
  if (tier > 0 || rnd() < 0.4) out.push(part()); if (tier === 2) out.push({ kind: Loot.VEST, a: 2, b: 0 }); return out;
}
/** Passt der Aufsatz auf eine der beiden Waffen? free = nur, wenn der Platz dort leer ist. Die Waffe in der Hand zuerst */
export function partSlot(g: { slot: number; weapons: [number, number]; kits: [number, number] }, slot: number, part: number, free: boolean): number {
  for (const i of [g.slot, 1 - g.slot]) { const w = WEAPONS[g.weapons[i]]; if (w && !w.melee && PARTS[slot][part - 1]?.fits(w) && (free ? !partOf(g.kits[i], slot) : partOf(g.kits[i], slot) !== part)) return i; }
  return -1;
}
/** Wohin eine neue Waffe käme, ohne etwas abzulegen. -1 = beide Hände voll */
export const freeSlot = (g: { weapons: [number, number] }) => (g.weapons[0] === KNIFE || g.weapons[0] < 0 ? 0 : g.weapons[1] < 0 ? 1 : -1);

/** Was der Server sich zu jedem merkt */
interface Pack { vest: number; /** letzter Treffer: von wem, womit, wann */ by: number; w: number; at: number; /** Startplatz */ home: number; /** Bot: Truhe, zu der er will */ want: number; /** Platz, sobald er raus ist */ rank: number; slow: number }

export function lastRules(r: Room, nav: Nav, rnd: () => number): Rules {
  const map: MapDef = r.map, plan = PLANS[r.mode]!, chests = map.chests!, sky = r.mode === 'skyblock', total = MODES[r.mode].time, main = new Set(nav.main);
  const packs = new Map<number, Pack>(); let drops: Drop[] = [], open = chests.map(() => false), t = 0, id = 0, out = 0, lone = false, tick = 0, late = 0, stale = false, done = false;
  let zone: Zone = first(), order: number[] = [], lost = 0;
  // Ein Bot kann nur Truhen brauchen, zu denen er auch hinkommt
  const reach = chests.map((c) => { const n = nav.nearest(c.x, c.y, c.z); return n >= 0 && main.has(n) && Math.hypot(nav.nodes[n].x - c.x, nav.nodes[n].z - c.z) < REACH; });

  function first(): Zone { return next({ x: 0, z: 0, r: plan.r }, 0); }
  function next(c: { x: number; z: number; r: number }, n: number): Zone {
    const p = plan.phases[n], a = rnd() * 6.283, d = plan.drift ? Math.sqrt(rnd()) * (c.r - p.r) * 0.75 : 0, lx = map.area[0] * 0.8, lz = map.area[1] * 0.8;
    return { x: c.x, z: c.z, r: c.r, nx: clamp(c.x + Math.cos(a) * d, -lx, lx), nz: clamp(c.z + Math.sin(a) * d, -lz, lz), nr: p.r, t: 0, wait: p.wait, shrink: p.shrink, n };
  }
  const pack = (p: Player) => { let k = packs.get(p.id); if (!k) packs.set(p.id, (k = { vest: 0, by: 0, w: -1, at: -99, home: -1, want: -1, rank: 0, slow: 0 })); return k; };
  const sync = (p: Player) => { const k = pack(p), air = !sky && p.alive && !p.move.grounded && k.slow === 1; r.rules(p, air ? { ...NO_PERKS, glide: true } : NO_PERKS, 100 + k.vest * VEST); };
  const people = () => [...r.players.values()], alive = () => people().filter((p) => p.alive);
  const away = (p: Player, z = zoneAt(zone)) => Math.hypot(p.move.x - z.x, p.move.z - z.z) - z.r;

  /** Legt etwas neben eine Stelle auf den Boden. Über dem Abgrund ist es weg */
  const lay = (x: number, y: number, z: number, kind: number, a: number, b: number, i: number, ring = 1.1) => {
    for (let k = 0; k < 10; k++) {
      const w = (i * 2.4 + k * 0.7) % 6.283, q = k === 9 ? 0 : ring, px = x + Math.cos(w) * q, pz = z + Math.sin(w) * q, f = r.world.floor(px, y + 0.9, pz);
      if (f < map.killY || Math.abs(f - y) > 1.2 && k < 9 || !r.world.sees(x, y + 1.2, z, px, f + 0.4, pz)) continue;
      id = id % 50000 + 1; drops.push({ id, kind, x: r2(px), y: r2(f), z: r2(pz), a, b }); break;
    }
    if (drops.length > MAX_DROPS) { const i = drops.findIndex((d) => d.kind !== Loot.GUN); drops.splice(i < 0 ? 0 : i, 1); } stale = true;
  };
  const say = (k: 'chest' | 'take', id: number, n: number) => { r.emit({ e: 'mode', k, id, n }); stale = true; };
  const unlock = (p: Player, i: number) => { const c = chests[i]; open[i] = true; rollChest(c.tier, sky, rnd).forEach((l, n) => { const [fx, fz] = FRONT[c.rot & 3]; lay(c.x + fx * 1.1, c.y, c.z + fz * 1.1, l.kind, l.a, l.b, n, n ? 0.9 : 0); }); say('chest', p.id, i); };

  const giveGun = (p: Player, slot: number, a: number, b: number) => {
    const g = p.gun; g.weapons[slot] = a; g.kits[slot] = looksOf(p.kits[a] ?? 0) + modsOf(b) * 64; g.ammo[slot] = magOf(held(g, slot), p.perks);
    if (g.slot === slot) { g.reload = 0; g.burst = 0; g.cooldown = Math.max(g.cooldown, 0.3); g.prevFire = true; }
  };
  /** Nimmt etwas auf. force = mit Taste, dann wird auch getauscht */
  const take = (p: Player, d: Drop, force: boolean): boolean => {
    const g = p.gun, k = pack(p);
    if (d.kind === Loot.GUN) {
      let s = freeSlot(g); if (!force && (s < 0 || g.weapons.includes(d.a))) return false;
      if (s < 0) { s = g.slot; lay(p.move.x, p.move.y, p.move.z, Loot.GUN, g.weapons[s], modsOf(g.kits[s]) * 64, d.id, 0.5); }
      giveGun(p, s, d.a, d.b);
    } else if (d.kind === Loot.HEAL) { if (p.hp >= p.maxHp - 1) return false; p.hp = Math.min(p.maxHp, p.hp + HEAL); }
    else if (d.kind === Loot.SPRING) { if (p.move.spring > 0.7 && !force) return false; p.move.spring = 1; }
    else if (d.kind === Loot.VEST) { if (k.vest >= d.a) return false; const more = (d.a - k.vest) * VEST; k.vest = d.a; sync(p); p.hp = Math.min(p.maxHp, p.hp + more); }
    else {
      const i = partSlot(g, d.a, d.b, !force); if (i < 0) return false; const was = partOf(g.kits[i], d.a); if (was) lay(p.move.x, p.move.y, p.move.z, Loot.PART, d.a, was, d.id, 0.5);
      g.kits[i] = withPart(g.kits[i], d.a, d.b); g.ammo[i] = Math.min(g.ammo[i], magOf(held(g, i), p.perks));
    }
    drops = drops.filter((o) => o !== d); say('take', p.id, d.kind + d.a * 10 + (d.kind === Loot.PART ? d.b * 1000 : 0)); return true;
  };
  const near = (p: Player, o: { x: number; y: number; z: number }, d: number) => Math.hypot(p.move.x - o.x, p.move.z - o.z) < d && Math.abs(p.move.y - o.y) < 2.2;

  /** Alles von vorn: volle Truhen, alle zurück an den Start */
  const begin = () => {
    drops = []; open = chests.map(() => false); packs.clear(); order = []; t = lost = 0; out = 0; zone = first(); stale = true; r.time = total;
    for (const p of people()) { p.kills = p.deaths = p.score = p.streak = 0; enter(p); r.spawn(p); }
  };
  const enter = (p: Player) => { const k = pack(p); k.vest = 0; k.slow = sky ? 0 : 1; r.rules(p, NO_PERKS); };
  const worth = (w: number, kit: number) => (w < 0 || w === KNIFE ? -1 : POOLS[2].includes(w) ? 2 : POOLS[1].includes(w) ? 1 : 0) + [0, 1, 2, 3].filter((s) => partOf(kit, s)).length * 0.2;
  const armed = (p: Player) => p.gun.weapons[0] !== KNIFE || p.gun.weapons[1] >= 0;

  /** Was ein Bot nebenbei macht: Truhe öffnen, Besseres nehmen */
  const fumble = (p: Player) => {
    const i = chests.findIndex((c, n) => !open[n] && near(p, c, REACH)); if (i >= 0) { unlock(p, i); return; }
    const d = drops.find((o) => o.kind === Loot.GUN && near(p, o, REACH) && worth(o.a, o.b) > worth(p.gun.weapons[0], p.gun.kits[0]) + 0.3); if (d && p.gun.slot === 0) take(p, d, true);
  };

  return {
    enter, arm: () => newGun(KNIFE, -1),
    // Neu verbinden gibt kein zweites Leben. Nach einem Neustart des Servers beginnt die Runde ohnehin von vorn
    waits: (before) => (before && !before.alive || t > LATE) && people().length > 2,
    place(p): Spawn | null {
      const k = pack(p), l = map.spawns; if (!order.length) { order = l.map((_, i) => i); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; } }
      const used = new Map<number, number>(); for (const o of people()) if (o !== p && o.alive) { const h = pack(o).home; used.set(h, (used.get(h) ?? 0) + 1); }
      // So weit wie möglich von den anderen weg, bei vollem Haus teilt man sich eine Insel
      const gap = (i: number) => Math.min(...[...used.keys()].filter((h) => h >= 0).map((h) => Math.hypot(l[h].x - l[i].x, l[h].z - l[i].z)), 30);
      k.home = order.reduce((a, b) => (gap(b) - (used.get(b) ?? 0) * 50 > gap(a) - (used.get(a) ?? 0) * 50 ? b : a)); k.slow = sky ? 0 : 1; if (!sky) r.rules(p, { ...NO_PERKS, glide: true }, 100 + k.vest * VEST); return l[k.home];
    },
    use(p, i) {
      if (!p.alive || r.over || !Number.isInteger(i) || i < 0) return;
      if (i < DROP) { if (chests[i] && !open[i] && near(p, chests[i], REACH + 0.6)) unlock(p, i); return; }
      const d = drops.find((o) => o.id === i - DROP); if (d && near(p, d, REACH + 0.6)) take(p, d, true);
    },
    hurt(o, by, d, w) { if (t < PEACE[r.mode]!) return -1; if (o !== by) Object.assign(pack(o), { by: by.id, w, at: r.tick }); return d; },
    pusher(p) { const k = pack(p), by = r.players.get(k.by); return by && r.tick - k.at < 30 * 6 ? by : null; },
    blame: (p) => pack(p).w,
    died(o) {
      const k = pack(o), g = o.gun, m = o.move, n = alive().length; o.respawn = 9999; out++; k.rank = n + 1; o.score = o.kills;
      if (m.y > map.killY) {
        g.weapons.forEach((w, i) => { if (w >= 0 && w !== KNIFE) lay(m.x, m.y, m.z, Loot.GUN, w, modsOf(g.kits[i]) * 64, i, 0.7); });
        if (k.vest) lay(m.x, m.y, m.z, Loot.VEST, k.vest, 0, 2, 0.7); lay(m.x, m.y, m.z, Loot.HEAL, 0, 0, 3, 0.7);
      }
      if (n > 0) r.news('out', o.id, n + 1);
    },
    scored(by) { by.score = by.kills; },
    step(dt) {
      // Der Server ist mitten in der Runde neu gestartet
      if (t === 0 && !lone && r.time < total - 1) begin();
      // Zeit von außen abgelaufen: der Admin beendet die Runde
      else if (r.time < total - t - 1) done = true;
      const l = people(), up = alive(); late -= dt;
      // Allein passiert nichts. Kommt jemand dazu, geht es für beide von vorn los
      if (l.length < 2) { lone = true; if (!up.length) begin(); t = 0; zone.t = 0; if (!done) r.time = total; }
      else if (lone) { lone = false; begin(); }
      else { t += dt; zone.t += dt; r.time = Math.max(0.1, total - t); if (up.length < 2) done = true; // Sind alle Menschen raus, müssen sie den Bots nicht noch Minuten zusehen
        if (r.humans && !up.some((p) => !p.bot)) { if ((lost += dt) > WATCH) done = true; } else lost = 0; }
      const now = zoneAt(zone); if (zone.t >= zone.wait && zone.t - dt < zone.wait) r.news('circle', 0, zone.n);
      if (zone.t >= zone.wait + zone.shrink && zone.n + 1 < plan.phases.length) { zone = next({ x: zone.nx, z: zone.nz, r: zone.nr }, zone.n + 1); stale = true; }
      if ((tick -= dt) <= 0) {
        tick = 0.5; const hurt = plan.phases[zone.n].hurt / 2;
        if (!lone) for (const p of up) if (away(p, now) > 0) { p.hp -= hurt; p.hurtAgo = 0; p.events.push({ e: 'hurt', from: p.id, dmg: Math.ceil(hurt), x: r2(p.move.x), z: r2(p.move.z) }); if (p.hp <= 0) { const k = pack(p), by = r.players.get(k.by); r.kill(p, by && r.tick - k.at < 120 ? by : null, BY_ZONE, false); } }
        for (const p of up) if (p.bot && p.alive && p.move.grounded && rnd() < 0.3) fumble(p);
      }
      for (const p of up) {
        if (!p.alive) continue; const k = pack(p);
        if (k.slow === 1 && p.move.grounded) { k.slow = 0; sync(p); }
        if (r.tick % 3 === p.id % 3) for (const d of drops) if (near(p, d, 1.3) && take(p, d, false)) break;
      }
      // Sehr viel auf einmal: höchstens ein paar Mal pro Sekunde melden
      if (stale && late <= 0) { stale = false; late = 0.12; r.touch(); }
    },
    done: () => done,
    /** Wer länger steht, liegt vorn, danach zählen die Abschüsse */
    rank: (p) => (p.alive ? 1e6 + p.kills : 1e5 - (packs.get(p.id)?.rank || 9e4)),
    placed: (p) => (p.alive ? undefined : packs.get(p.id)?.rank || undefined),
    // Bots plündern erst und fangen keinen Streit über drei Inseln hinweg an, es sei denn, jemand hat auf sie geschossen
    foe(me, o) {
      if (t < PEACE[r.mode]!) return false; const d = Math.hypot(o.move.x - me.move.x, o.move.y - me.move.y, o.move.z - me.move.z), k = pack(me);
      return d < (armed(me) ? k.by === o.id && r.tick - k.at < 150 ? 60 : t < 60 ? 22 : 34 : 5);
    },
    goal(me): Goal | null {
      const k = pack(me), end = zone.t > zone.wait - 15 ? { x: zone.nx, z: zone.nz, r: zone.nr } : zoneAt(zone), d = Math.hypot(me.move.x - end.x, me.move.z - end.z);
      const run = d > end.r * 0.85 + 1 && !lone, home = { x: end.x, y: map.zones.reduce((y, c) => (Math.hypot(c.x - end.x, c.z - end.z) < 12 ? c.y : y), 0), z: end.z, r: end.r * 0.6, p: 1, live: false };
      if (run && (armed(me) || away(me) > -4)) { k.want = -1; return home; }
      if (k.want >= 0 && open[k.want]) k.want = -1;
      if (k.want < 0) {
        let bd = armed(me) ? 45 : 1e9; const wanted = new Set(people().filter((p) => p !== me && p.bot && p.alive).map((p) => pack(p).want));
        chests.forEach((c, i) => { if (open[i] || !reach[i] || Math.hypot(c.x - end.x, c.z - end.z) > end.r) return; const q = Math.hypot(c.x - me.move.x, (c.y - me.move.y) * (me.move.grounded ? 1 : 0), c.z - me.move.z) + (wanted.has(i) ? 25 : 0) - c.tier * 6; if (q < bd) { bd = q; k.want = i; } });
      }
      if (k.want >= 0) { const c = chests[k.want]; return { x: c.x, y: c.y, z: c.z, r: 0, p: 1, live: false }; }
      return end.r < 30 ? home : null;
    },
    state: () => ({ last: { zone: { ...zone, x: r2(zone.x), z: r2(zone.z), nx: r2(zone.nx), nz: r2(zone.nz), t: r2(zone.t) }, open: bits(open), drops: drops.map((d) => [d.id, d.kind, d.x, d.y, d.z, d.a, d.b]), left: alive().length, peace: r2(Math.max(0, PEACE[r.mode]! - t)) } }),
  };
}
/** Abschuss durch den Kreis, dieselbe Nummer wie bei „Letzter übrig“ */
const BY_ZONE = -4;
/** Vorderseite der Truhe je Drehung */
export const FRONT = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;
const bits = (l: boolean[]) => { const out: number[] = []; l.forEach((o, i) => { const n = Math.floor(i / 30); out[n] = (out[n] ?? 0) + (o ? 2 ** (i % 30) : 0); }); return out; };
const r2 = (n: number) => Math.round(n * 100) / 100;
