import { Form } from './looks';
import type { ModeId } from './modes';
import type { Nav } from './nav';
import type { PartyState } from './protocol';
import type { Player, Room } from './room';
import { LADDER, newGun, NO_PERKS, type GunState, type Perks } from './weapons';

/** Ziel eines Bots, siehe Room.botGoal */
export interface Goal { x: number; y: number; z: number; r: number; p: number; live: boolean }

/**
 * Was ein Party-Modus am normalen Ablauf ändert. Alles ist freiwillig, was fehlt, läuft wie bei „Jeder gegen jeden“.
 * Die Modi laufen nur auf dem Server. Was die Vorhersage im Browser wissen muss, geht über Room.rules.
 */
export interface Rules {
  enter?(p: Player): void;
  /** Waffen beim Einstieg */
  arm?(p: Player): GunState | null;
  step?(dt: number): void;
  /** Schaden ändern. 0 = trifft, tut aber nicht weh; negativ = als wäre nichts gewesen */
  hurt?(o: Player, by: Player, d: number, w: number, head: boolean): number;
  /** Punkte für einen Abschuss */
  scored?(by: Player, o: Player, w: number): void;
  /** Wer jemanden in den Abgrund geschubst hat */
  pusher?(p: Player): Player | null;
  goal?(me: Player): Goal | null;
  foe?(me: Player, o: Player): boolean;
  shy?(me: Player, o: Player): boolean;
  state?(): PartyState;
}

export const KNIFE = LADDER[LADDER.length - 1], AIR = 13, HAND = 15;
export const BOMB_RED = 0xff3b2a;
/** Statt einer Waffe im Abschuss: von der Bombe erwischt */
export const BY_BOMB = -2;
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

function shove(r: Room): Rules {
  const last = new Map<number, { by: number; tick: number }>();
  const inside = () => { const z = r.activeZone()!; return [...r.players.values()].filter((p) => r.inZone(p, z)); };
  return {
    arm: () => newGun(AIR, -1),
    hurt(o, by) { if (o !== by) last.set(o.id, { by: by.id, tick: r.tick }); return 0; },
    pusher(p) { const l = last.get(p.id); return l && r.tick - l.tick < 120 ? r.players.get(l.by) ?? null : null; },
    scored(by) { by.score += 3; },
    step(dt) { const l = inside(); for (const p of l) p.score += dt / l.length; },
    foe: (_me, o) => { const z = r.activeZone()!; return Math.hypot(o.move.x - z.x, o.move.z - z.z) < z.r + 3; },
    goal: () => ({ ...r.activeZone()!, r: r.activeZone()!.r * 0.7, p: 1, live: false }),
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
  const arm = (p: Player) => { const u = RULES[now]; return u?.gun !== undefined ? newGun(u.gun, -1) : u?.swap ? lot() : newGun(p.primary); };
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

const MAKERS: Partial<Record<ModeId, (r: Room, nav: Nav, rnd: () => number) => Rules>> = { bombe: bomb, einekugel: bullet, schubsen: shove, zufall: chance };
export function rulesFor(r: Room, nav: Nav, rnd: () => number): Rules | null {
  const rules = MAKERS[r.mode]?.(r, nav, rnd) ?? null;
  if (rules?.enter) for (const p of r.players.values()) rules.enter(p);
  return rules;
}
