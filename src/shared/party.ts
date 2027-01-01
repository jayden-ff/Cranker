import { flags } from './flag';
import { storm, type KoopState } from './koop';
import { hide } from './hide';
import { Form } from './looks';
import { clamp, lerp } from './math';
import type { Spawn } from './maps';
import type { ModeId } from './modes';
import type { Nav } from './nav';
import type { PartyState } from './protocol';
import type { Player, Room } from './room';
import { soloRules } from './solo';
import { lastRules } from './truhen';
import type { Cmd } from './constants';
import { KNIFE, LADDER, newGun, NO_PERKS, type GunState, type Perks } from './weapons';

export { KNIFE };

/** Ziel eines Bots, siehe Room.botGoal */
export interface Goal { x: number; y: number; z: number; r: number; p: number; live: boolean }

/**
 * Was ein Party-Modus am normalen Ablauf ändert. Alles ist freiwillig, was fehlt, läuft wie bei „Jeder gegen jeden“.
 * Die Modi laufen nur auf dem Server. Was die Vorhersage im Browser wissen muss, geht über Room.rules.
 */
export interface Rules {
  /** back = war in dieser Runde schon da und kommt nur zurück */
  enter?(p: Player, back?: boolean): void;
  /** Steigt jemand mitten in der Runde ein: muss er erst zusehen? before = hatte hier schon einen Platz und lebte da noch oder nicht */
  waits?(before: { alive: boolean } | undefined): boolean;
  /** Waffen beim Einstieg */
  arm?(p: Player): GunState | null;
  /** anderer Platz zum Einsteigen als die Startpunkte */
  place?(p: Player): Spawn | null;
  step?(dt: number): void;
  /** true = fällt nicht um, obwohl kein Leben mehr übrig ist */
  saved?(o: Player, by: Player): boolean;
  /** Schaden ändern. 0 = trifft, tut aber nicht weh; negativ = als wäre nichts gewesen */
  hurt?(o: Player, by: Player, d: number, w: number, head: boolean): number;
  /** Punkte für einen Abschuss */
  scored?(by: Player, o: Player, w: number): void;
  /** Jemand wurde ausgeschaltet, mit oder ohne Kopftreffer. Kommt vor scored */
  hit?(o: Player, by: Player, head: boolean): void;
  /** In den Abgrund gefallen. true = schon erledigt, kostet nichts */
  fell?(p: Player): boolean;
  /** Eigene Steuerung für einen Bot statt seines Kopfs */
  drive?(p: Player): Cmd | null;
  /** Wer jemanden in den Abgrund geschubst hat */
  pusher?(p: Player): Player | null;
  /** ... und womit, falls nicht mit der Luftkanone */
  blame?(p: Player): number;
  /** Taste zum Benutzen: Truhe oder etwas am Boden */
  use?(p: Player, i: number): void;
  /** Runde vorbei? Ersetzt das Punkteziel */
  done?(): boolean;
  /** Wonach die Reihenfolge am Ende geht, statt nach Punkten */
  rank?(p: Player): number;
  /** Platz von jemandem, der schon raus ist */
  placed?(p: Player): number | undefined;
  /** jemand ist umgefallen, egal wodurch */
  died?(o: Player, by: Player | null): void;
  /** Tasten mit eigener Bedeutung, was = Tasten im Schritt davor */
  input?(p: Player, buttons: number, was: number): void;
  /** Bot soll stillstehen */
  rest?(p: Player): boolean;
  /** Schuss ohne Treffer */
  missed?(p: Player): void;
  goal?(me: Player): Goal | null;
  foe?(me: Player, o: Player): boolean;
  shy?(me: Player, o: Player): boolean;
  state?(): PartyState;
  /** Stand eines Koop-Modus, und wie er nach einem Neustart weitergeht */
  koop?(): KoopState;
  load?(s: KoopState): void;
}

export const AIR = 13, HAND = 15;
export const BOMB_RED = 0xff3b2a;
/** Statt einer Waffe im Abschuss: von der Bombe erwischt */
export const BY_BOMB = -2, BY_LAVA = -3, BY_RING = -4;
/** Eine Kugel: mehr als drei Kugeln passen nicht */
export const MAX_BULLETS = 3;

const flat = (a: Player, b: Player) => Math.hypot(a.move.x - b.move.x, a.move.z - b.move.z);
const at = (p: Player, more: Partial<Goal> = {}): Goal => ({ x: p.move.x, y: p.move.y, z: p.move.z, r: 0, p: 0.95, live: true, ...more });

// ---- Heiße Bombe ----

export const BOMB = { PAUSE: 3, FUSE: 12, EXTRA: 5, REACH: 1.4, BLAST: 4, /** so lange kann man sie nicht direkt zurückgeben */ LOCK: 1.2, /** kurz vor Schluss bekommen: so viel Zeit bleibt mindestens */ LEAST: 1.6 };

function bomb(r: Room, nav: Nav, rnd: () => number): Rules {
  let rest = BOMB.PAUSE + 1, fuse = 0, from = 0, lock = 0;
  const all = () => [...r.players.values()], holder = () => r.players.get(r.gold);
  const give = (p: Player, by: Player | null) => {
    if (by) { by.gun = newGun(AIR, -1); by.gun.cooldown = 0.5; }
    r.gold = p.id; from = by?.id ?? 0; lock = BOMB.LOCK; fuse = Math.max(fuse, BOMB.LEAST);
    p.gun = newGun(KNIFE, -1); p.gun.cooldown = 0.3; r.news('bomb', p.id, from);
  };
  const can = (o: Player) => o.alive && o.id !== r.gold && o.shield <= 0 && !(o.id === from && lock > 0);
  const bang = (h: Player) => {
    const { x, y, z } = h.move;
    r.emit({ e: 'boom', w: 12, r: 5, x, y: y + 1, z, by: h.id }); r.news('bang', h.id);
    const out = all().filter((o) => o === h || (o.alive && flat(o, h) < BOMB.BLAST && Math.abs(o.move.y - y) < 3 && r.world.sees(x, y + 1, z, o.move.x, o.move.y + 1, o.move.z)));
    r.gold = 0; rest = BOMB.PAUSE;
    for (const o of out) if (o.alive) r.kill(o, null, BY_BOMB, false);
    for (const o of all()) if (!out.includes(o)) o.score++;
  };
  return {
    arm: (p) => newGun(p.id === r.gold ? KNIFE : AIR, -1),
    step(dt) {
      lock -= dt;
      const h = holder();
      if (!h) {
        if (r.gold) { r.gold = 0; rest = Math.max(rest, 1); r.touch(); }
        const l = all().filter((p) => p.alive); if (l.length < 2 || (rest -= dt) > 0) return;
        fuse = BOMB.FUSE + rnd() * BOMB.EXTRA; give(l[Math.floor(rnd() * l.length)], null); return;
      }
      if ((fuse -= dt) <= 0) { bang(h); return; }
      if (!h.alive) return;
      h.move.spring = Math.min(1, h.move.spring + 0.15 * dt);
      for (const o of all()) if (can(o) && flat(o, h) < BOMB.REACH && Math.abs(o.move.y - h.move.y) < 1.8) { give(o, h); return; }
    },
    hurt(o, by, _d, w) { if (by.id === r.gold && w === KNIFE && can(o)) give(o, by); return 0; },
    foe: (me, o) => (me.id === r.gold ? can(o) : o.id === r.gold),
    shy: (me, o) => o.id === r.gold && me.id !== r.gold,
    goal(me) {
      const h = holder();
      if (h === me) { const l = all().filter(can).sort((a, b) => flat(a, me) - flat(b, me)); return l[0] ? at(l[0]) : null; }
      if (!h || flat(h, me) > 22) return null;
      // Weg von der Bombe: der beste von ein paar zufälligen Punkten
      let best = null, bs = -Infinity;
      for (let i = 0; i < 8; i++) { const n = nav.nodes[nav.main[Math.floor(rnd() * nav.main.length)]], s = Math.hypot(n.x - h.move.x, n.z - h.move.z) - Math.hypot(n.x - me.move.x, n.z - me.move.z) * 0.6; if (s > bs) { bs = s; best = n; } }
      return best && { x: best.x, y: best.y, z: best.z, r: 0, p: 1, live: false };
    },
    state: () => ({ fuse: r.gold ? fuse : 0 }),
  };
}

// ---- Eine Kugel ----

const DRY: Perks = { ...NO_PERKS, dry: true };
function bullet(r: Room): Rules {
  return {
    enter: (p) => r.rules(p, DRY),
    arm: () => newGun(HAND, KNIFE),
    hurt: (_o, _by, d) => (d > 0 ? 150 : d),
    scored(by) { by.score = by.kills; by.gun.ammo[0] = Math.min(MAX_BULLETS, by.gun.ammo[0] + 1); },
  };
}

// ---- Rausschubsen ----

/** Merkt sich, wer wen zuletzt weggeschubst hat */
function shoves(r: Room) {
  const last = new Map<number, { by: number; tick: number }>();
  return {
    hurt(o: Player, by: Player) { if (o !== by) last.set(o.id, { by: by.id, tick: r.tick }); return 0; },
    pusher(p: Player) { const l = last.get(p.id); return l && r.tick - l.tick < 120 ? r.players.get(l.by) ?? null : null; },
  };
}
function shove(r: Room): Rules {
  const inside = () => { const z = r.activeZone()!; return [...r.players.values()].filter((p) => r.inZone(p, z)); };
  return {
    ...shoves(r),
    arm: () => newGun(AIR, -1),
    scored(by) { by.score += 3; },
    step(dt) { const l = inside(); for (const p of l) p.score += dt / l.length; },
    foe: (_me, o) => { const z = r.activeZone()!; return Math.hypot(o.move.x - z.x, o.move.z - z.z) < z.r + 3; },
    goal: () => ({ ...r.activeZone()!, r: r.activeZone()!.r * 0.7, p: 1, live: false }),
  };
}

// ---- Boden ist Lava ----

export const LAVA = { CALM: 9, RISE: 3.5, HIGH: 14, SINK: 2, BURN: 35, /** so viel von der Map bleibt trocken, Flut für Flut */ DRY: [0.27, 0.18, 0.13] };
const LAVA_ALL = LAVA.CALM + LAVA.RISE + LAVA.HIGH + LAVA.SINK;
/** Höhe der Lava. Server und Bild rechnen gleich */
export function lavaY(l: { base: number; top: number; t: number }, ahead = 0) {
  const t = l.t + ahead, up = clamp((t - LAVA.CALM) / LAVA.RISE, 0, 1), down = clamp((t - LAVA_ALL + LAVA.SINK) / LAVA.SINK, 0, 1), k = up * (1 - down);
  return lerp(l.base, l.top, k * k * (3 - 2 * k));
}
/** Welche Höhe lässt nur diesen Anteil der Wege trocken? */
export function lavaLevel(nav: Nav, dry: number) {
  const y = nav.main.map((i) => nav.nodes[i].y).sort((a, b) => a - b), low = y[y.length >> 1] + 0.6; let h = low;
  while (h < 6 && y.filter((v) => v > h + 0.3).length > y.length * dry) h += 0.25;
  // lieber etwas mehr Platz lassen, als dass fast nichts übrig bleibt
  while (h > low && y.filter((v) => v > h + 0.3).length < y.length * 0.06) h -= 0.25;
  return h;
}

function lava(r: Room, nav: Nav, rnd: () => number): Rules {
  const tops = LAVA.DRY.map((d) => lavaLevel(nav, d)), base = Math.min(...nav.main.map((i) => nav.nodes[i].y)) - 1.2;
  const push = shoves(r), hot = new Map<number, number>(), burnt = new Set<number>(); let t = 0, n = 0;
  const now = () => ({ base, top: tops[n % tops.length], t }), dry = () => nav.main.map((i) => nav.nodes[i]).filter((q) => q.y > now().top + 0.3);
  let high = dry();
  const flood = () => t > LAVA.CALM && t < LAVA_ALL - LAVA.SINK;
  return {
    ...push,
    arm: () => newGun(AIR, -1),
    place(p) {
      if (!flood()) return null;
      let best = null, bd = -1; for (let i = 0; i < 12; i++) { const q = high[Math.floor(rnd() * high.length)]; let d = 60; for (const o of r.players.values()) if (o !== p && o.alive) d = Math.min(d, Math.hypot(o.move.x - q.x, o.move.z - q.z)); if (d > bd) { bd = d; best = q; } }
      return best && { x: best.x, y: best.y, z: best.z, yaw: Math.atan2(best.x, best.z), team: 0 };
    },
    step(dt) {
      const was = t; t += dt;
      if (was < LAVA.CALM - 4 && t >= LAVA.CALM - 4) r.news('rise', 0);
      if (was < LAVA_ALL - LAVA.SINK && t >= LAVA_ALL - LAVA.SINK) { for (const p of r.players.values()) if (p.alive && !burnt.has(p.id)) p.score++; r.news('sink', 0); }
      if (t >= LAVA_ALL) { t = 0; n++; high = dry(); burnt.clear(); r.touch(); }
      const y = lavaY(now());
      for (const p of r.players.values()) {
        const c = (hot.get(p.id) ?? 0) - dt; hot.set(p.id, c);
        if (!p.alive || c > 0 || p.move.y > y - 0.05) continue;
        // Ein Hüpfer pro Verbrennung: mit etwas Glück kommt man wieder raus
        hot.set(p.id, 0.45); p.hp -= LAVA.BURN; p.hurtAgo = 0; p.move.vy = 10.5; p.move.grounded = false; p.shield = 0;
        p.events.push({ e: 'hurt', from: p.id, dmg: LAVA.BURN, x: p.move.x, z: p.move.z });
        if (p.hp <= 0) { const by = push.pusher(p); burnt.add(p.id); r.kill(p, by, by ? AIR : BY_LAVA, false); }
      }
    },
    scored(by) { by.score += 2; },
    shy: () => true,
    goal(me) {
      if (t < 2 || t > LAVA_ALL - LAVA.SINK) return null;
      // Beim Steigen zum nächsten hohen Platz, danach oben in der Nähe bleiben
      const l = high.map((q) => ({ q, d: Math.hypot(q.x - me.move.x, q.z - me.move.z) + Math.abs(q.y - me.move.y) * 2 })).sort((a, b) => a.d - b.d).slice(0, 14);
      const { q } = l[Math.floor(rnd() * l.length)]; return { x: q.x, y: q.y, z: q.z, r: 0, p: 1, live: false };
    },
    state: () => ({ lava: now() }),
  };
}

// ---- Riesenjagd ----

export const GIANT_HP = 250;
function giant(r: Room, _nav: Nav, rnd: () => number): Rules {
  let next = 0, rest = 3;
  const holder = () => r.players.get(r.gold), mortal = (p: Player) => { p.form = 0; r.rules(p, NO_PERKS); };
  const grow = (p: Player) => {
    r.gold = p.id; next = 0; p.form = Form.GIANT; r.rules(p, { ...NO_PERKS, speed: 0.95, mag: 1.5 }, GIANT_HP); p.hp = GIANT_HP; p.shield = 1.5; p.gun = newGun(4, 7); p.gun.cooldown = 0.6; r.news('giant', p.id);
  };
  return {
    arm: () => null,
    step(dt) {
      const h = holder();
      if (h?.alive) { h.score += dt; h.hurtAgo = 0; return; }
      if (r.gold) { if (h) mortal(h); r.gold = 0; rest = 2; r.touch(); }
      if ((rest -= dt) > 0) return;
      const l = [...r.players.values()].filter((p) => p.alive); if (l.length < 2) return;
      // Wer den Riesen gefällt hat, wird es selbst, auch wenn er dabei umgefallen ist
      const want = r.players.get(next); if (want) { if (want.alive) grow(want); } else grow(l[Math.floor(rnd() * l.length)]);
    },
    hurt(o, by, d) {
      if (o === by) return o.id === r.gold ? -1 : d;
      if (o.id === r.gold) return d / (0.5 + 0.35 * (r.players.size - 1));
      return by.id === r.gold ? d : -1;
    },
    scored(by, o) { if (o.id === r.gold) { by.score += 10; next = by.id; } else if (by.id === r.gold) { by.score += 2; by.hp = Math.min(GIANT_HP, by.hp + 20); } },
    foe: (me, o) => (me.id === r.gold ? true : o.id === r.gold),
    goal(me) { const h = holder(); return h && h !== me && h.alive ? at(h, { p: 0.8 }) : null; },
  };
}

// ---- Einfrieren ----

export const ICE = { REACH: 2.3, /** Sekunden, bis ein Mitspieler einen aufgetaut hat, und ganz ohne Hilfe */ THAW: 1.6, ALONE: 28, PAUSE: 3 };
function ice(r: Room): Rules {
  const cold = new Map<number, number>(); let pause = 0;
  const all = () => [...r.players.values()], free = (p: Player) => p.alive && !cold.has(p.id);
  const melt = (p: Player) => { if (!cold.delete(p.id)) return; p.form = 0; r.rules(p, NO_PERKS); r.touch(); };
  return {
    arm(p) { melt(p); return null; },
    hurt: (o, _by, d) => (pause > 0 || cold.has(o.id) ? -1 : d),
    saved(o, by) {
      cold.set(o.id, 0); o.hp = 1; o.streak = 0; o.form = Form.ICE; o.move.vx = o.move.vz = 0; r.rules(o, { ...NO_PERKS, still: true });
      if (by !== o) { by.kills++; by.score += 2; by.move.spring = Math.min(1, by.move.spring + 0.35); }
      o.deaths++; r.news('frozen', o.id, by.id); return true;
    },
    step(dt) {
      if (pause > 0) { if ((pause -= dt) <= 0) for (const p of all()) r.spawn(p); return; }
      for (const [id, k] of [...cold]) {
        const p = r.players.get(id); if (!p?.alive) { if (p) melt(p); else cold.delete(id); continue; }
        const pal = all().find((o) => o.team === p.team && free(o) && flat(o, p) < ICE.REACH && Math.abs(o.move.y - p.move.y) < 2), n = k + dt / (pal ? ICE.THAW : ICE.ALONE);
        p.hurtAgo = 0; p.hp = 1 + Math.min(1, n) * 59; cold.set(id, n);
        if (n >= 1) { melt(p); p.shield = 1; if (pal) pal.score += 2; r.news('thaw', p.id, pal?.id ?? 0); }
      }
      for (const t of [0, 1] as const) {
        const l = all().filter((p) => p.team === t); if (!l.length || !l.every((p) => cold.has(p.id))) continue;
        r.teams[1 - t]++; pause = ICE.PAUSE; r.news('allice', l[0].id, 1 - t); return;
      }
    },
    scored(by) { by.score += 2; },
    foe: (_me, o) => !cold.has(o.id),
    goal(me) { const l = all().filter((p) => p.team === me.team && p !== me && cold.has(p.id)).sort((a, b) => flat(a, me) - flat(b, me)); return l[0] ? at(l[0], { r: 1, p: 0.7 }) : null; },
  };
}

// ---- Letzter übrig ----

export const RING = { WAIT: 6, SHRINK: 55, END: 3, PAUSE: 3.5, HURT: 6, /** danach steigt erst zur nächsten Runde ein, wer neu ist */ LATE: 20 };
export const ringR = (l: { r: number; t: number }, ahead = 0) => lerp(l.r, RING.END, clamp((l.t + ahead - RING.WAIT) / RING.SHRINK, 0, 1));
function lastOne(r: Room, _nav: Nav, rnd: () => number): Rules {
  let t = 0, pause = 0, tick = 0, c = r.map.zones[0], size = 0;
  // Die Mitte liegt oft am Rand: der Kreis muss am Anfang auch den fernsten Startpunkt fassen
  const start = () => { t = 0; c = r.map.zones[Math.floor(rnd() * r.map.zones.length)]; size = Math.max(...r.map.spawns.map((s) => Math.hypot(s.x - c.x, s.z - c.z))) + 6; }; start();
  const ring = () => ({ x: c.x, y: c.y, z: c.z, r: size, t }), away = (p: Player) => Math.hypot(p.move.x - c.x, p.move.z - c.z);
  return {
    // Neu verbinden gibt kein zweites Leben, und wer spät dazukommt, erbt nicht den Sieg
    waits: (before) => pause <= 0 && (before ? !before.alive : t > RING.LATE),
    died(o) { o.respawn = 9999; },
    scored(by) { by.score++; },
    hurt: (_o, _by, d) => (pause > 0 ? -1 : d),
    step(dt) {
      if (pause > 0) { if ((pause -= dt) <= 0) { start(); for (const p of r.players.values()) r.spawn(p); r.touch(); } return; }
      t += dt; tick -= dt;
      if (tick <= 0) { tick = 0.5; const now = ringR(ring()); for (const p of r.players.values()) if (p.alive && away(p) > now) { p.hp -= RING.HURT; p.hurtAgo = 0; p.events.push({ e: 'hurt', from: p.id, dmg: RING.HURT, x: p.move.x, z: p.move.z }); if (p.hp <= 0) r.kill(p, null, BY_RING, false); } }
      const l = [...r.players.values()], up = l.filter((p) => p.alive); if (up.length > 1) return;
      // Allein gibt es nichts zu gewinnen: der Kreis wartet, bis jemand dazukommt
      if (l.length < 2 && up.length) { if (t > RING.WAIT) { t = 0; r.touch(); } return; }
      if (up[0]) up[0].score += 3; pause = RING.PAUSE; r.news('solo', up[0]?.id ?? 0);
    },
    goal(me) { const now = ringR(ring()); return away(me) > now * 0.8 || now < 15 ? { ...c, r: now * 0.6, p: 1, live: away(me) > now * 0.9 } : null; },
    state: () => ({ ring: ring() }),
  };
}

// ---- Zufallsregeln ----

export interface Rule { name: string; text: string; perks?: Partial<Perks>; form?: number; /** alle bekommen diese Waffe */ gun?: number; hurt?: (d: number, head: boolean, self: boolean) => number; /** Energie lädt sofort nach */ spring?: boolean; /** Treffer heilen */ drain?: boolean; /** nach jedem Abschuss eine andere Waffe */ swap?: boolean }
export const RULE_TIME = 25;
export const RULES: Rule[] = [
  { name: 'Mondsprünge', text: 'Kaum Schwerkraft, spring einfach', perks: { grav: 0.32 } },
  { name: 'Riesen', text: 'Alle sind riesig und halten mehr aus', form: Form.GIANT, hurt: (d) => d * 0.6 },
  { name: 'Zwerge', text: 'Alle sind winzig und flink', form: Form.MINI, perks: { speed: 1.2 } },
  { name: 'Dickschädel', text: 'Riesige Köpfe, und nur Kopftreffer zählen', form: Form.HEAD, gun: 0, hurt: (d, head) => (head ? d * 1.3 : 0) },
  { name: 'Nur Messer', text: 'Ran an den Gegner', gun: KNIFE, perks: { speed: 1.1 } },
  { name: 'Raketen für alle', text: 'Sich selbst tut man nicht weh', gun: 4, perks: { rate: 1.6, mag: 2 }, hurt: (d, _h, self) => (self ? -1 : d) },
  { name: 'Vollgas', text: 'Alle rennen viel schneller', perks: { speed: 1.55 } },
  { name: 'Ein Treffer reicht', text: 'Jeder Treffer schaltet aus', gun: 5, hurt: (d) => (d > 0 ? 150 : d) },
  { name: 'Dash ohne Ende', text: 'Deine Energie ist immer voll', spring: true },
  { name: 'Vampire', text: 'Treffer heilen dich', drain: true },
  { name: 'Waffenlotterie', text: 'Nach jedem Abschuss eine neue Waffe', swap: true },
  { name: 'Querschläger', text: 'Kugeln prallen von Wänden ab', gun: 11, perks: { rate: 1.5 } },
];

function chance(r: Room, _nav: Nav, rnd: () => number): Rules {
  let bag: number[] = [], now = -1, left = 0;
  const lot = () => newGun(LADDER[Math.floor(rnd() * (LADDER.length - 1))]);
  const arm = (p: Player) => { const u = RULES[now]; return u?.gun !== undefined ? newGun(u.gun, -1) : u?.swap ? lot() : newGun(p.primary, undefined, p.kits); };
  const enter = (p: Player) => { const u = RULES[now]; r.rules(p, u?.perks ? { ...NO_PERKS, ...u.perks } : NO_PERKS); p.form = u?.form ?? 0; };
  const next = () => {
    if (!bag.length) bag = RULES.map((_, i) => i).filter((i) => i !== now);
    const was = RULES[now]; now = bag.splice(Math.floor(rnd() * bag.length), 1)[0]; left = RULE_TIME; const u = RULES[now];
    for (const p of r.players.values()) { enter(p); if (p.alive && (u.gun !== undefined || u.swap || was?.gun !== undefined || was?.swap)) { p.gun = arm(p); p.gun.cooldown = 0.4; } }
    r.news('rule', 0, now);
  };
  return {
    enter, arm,
    step(dt) { if ((left -= dt) <= 0) next(); if (RULES[now]?.spring) for (const p of r.players.values()) p.move.spring = 1; },
    hurt(o, by, d, _w, head) {
      const u = RULES[now], k = u?.hurt ? u.hurt(d, head, o === by) : d;
      if (u?.drain && o !== by && by.alive && k > 0) by.hp = Math.min(by.maxHp, by.hp + k * 0.6);
      return k;
    },
    scored(by) { by.score = by.kills; if (RULES[now]?.swap && by.alive) { by.gun = lot(); by.gun.cooldown = 0.25; } },
    state: () => ({ rule: now, left }),
  };
}

const MAKERS: Partial<Record<ModeId, (r: Room, nav: Nav, rnd: () => number) => Rules>> = { sturm: storm, lava, verstecken: hide, flagge: flags, letzter: lastOne, skyblock: lastRules, royale: lastRules, riese: giant, eis: ice, bombe: bomb, einekugel: bullet, schubsen: shove, zufall: chance };
export function rulesFor(r: Room, nav: Nav, rnd: () => number): Rules | null {
  const rules = MAKERS[r.mode]?.(r, nav, rnd) ?? soloRules(r, nav, rnd, r.opt.mode === 'tag' ? r.day : null);
  if (rules?.enter) for (const p of r.players.values()) rules.enter(p);
  return rules;
}
