import { Bot } from './bots';
import { Btn, DT, type Cmd } from './constants';
import { anyLook, Form } from './looks';
import { MAP_IDS, type MapId } from './maps';
import type { MapDef, Spawn } from './maps/builder';
import { rng } from './math';
import type { ModeId } from './modes';
import type { Nav } from './nav';
import type { Rules } from './party';
import type { Player, Room } from './room';
import { KNIFE, newGun, NO_PERKS, PRIMARIES, WEAPONS, type Perks } from './weapons';

/**
 * Modi für einen allein. Sie laufen nur in Räumen im eigenen Browser und enden immer mit einem Wert und einer Medaille.
 * Gebaut wie die Party-Modi: ein Rules-Objekt pro Modus.
 */

export type SoloMode = 'lauf' | 'ziele' | 'duell' | 'einleben';
/** Was der Browser anzeigt. Zeiten in Sekunden */
export interface SoloState {
  /** Zeitlauf: Zeit seit dem Loslaufen; läuft die Uhr? */ t: number; run: boolean;
  /** Kontrollpunkte, Punkte, Siege oder Abschüsse, und wie viele es gibt (0 = offen) */ n: number; of: number;
  lives: number; /** Treffer am Stück */ combo: number; /** aktueller Gegner */ foe: string;
  /** nächster Kontrollpunkt */ at: { x: number; y: number; z: number } | null;
  /** Grenzen für Bronze, Silber, Gold */ marks: number[]; /** Waffe, für den Bestwert der Zielübung */ w: number;
  /** Tag und Besonderheit der Tagesaufgabe */ day?: string; twist?: string;
  /** erst am Ende: Ergebnis und Medaille (0 = keine, 3 = Gold) */ value?: number; medal?: number;
}

export const MEDALS = ['Keine Medaille', 'Bronze', 'Silber', 'Gold'];
/** Beim Zeitlauf ist weniger besser */
export const lowWins = (m: ModeId) => m === 'lauf';
export const medalOf = (m: ModeId, v: number, marks: number[]) => marks.filter((k) => (lowWins(m) ? v <= k : v >= k)).length;
const two = (n: number) => String(n).padStart(2, '0');
/** 83.456 wird 1:23,45 */
export const clockText = (t: number, digits = 2) => { const c = Math.floor(t * 10 ** digits + 1e-6), s = Math.floor(c / 10 ** digits); return `${Math.floor(s / 60)}:${two(s % 60)},${String(c % 10 ** digits).padStart(digits, '0')}`; };
export const valueText = (m: ModeId, v: number) => (m === 'lauf' ? clockText(v) : m === 'ziele' ? `${v} Punkte` : m === 'duell' ? `${v} von ${FOES.length} Gegnern` : `${v} ${v === 1 ? 'Abschuss' : 'Abschüsse'}`);
/** Unter diesem Namen steht der Bestwert im Profil */
export const bestKey = (m: ModeId, map: string, w: number, day?: string) => (day ? `tag:${day}` : m === 'lauf' ? `lauf:${map}` : m === 'ziele' ? `ziele:${w}` : m);
export const keyMode = (key: string): ModeId => { const [m, d] = key.split(':'); return m === 'tag' ? daily(d).mode : (m as ModeId); };
/** So viele Bots stellt der Raum am Anfang auf */
export const SOLO_BOTS: Partial<Record<ModeId, number>> = { lauf: 0, ziele: 5, duell: 1, einleben: 3 };

// ---- Tagesaufgabe ----

export interface Twist { name: string; perks?: Partial<Perks>; /** Gestalt der Gegner */ form?: number; spring?: boolean }
const ANY: Twist[] = [{ name: 'Wenig Schwerkraft', perks: { grav: 0.5 } }, { name: 'Mehr Tempo', perks: { speed: 1.3 } }, { name: 'Dash ohne Ende', spring: true }];
const FIGHT: Twist[] = [...ANY, { name: 'Winzige Gegner', form: Form.MINI }, { name: 'Riesige Köpfe', form: Form.HEAD }];
/** Waffen, mit denen jede Aufgabe gut zu schaffen ist */
const ARMS = [0, 1, 20, 28, 33, 38];
export interface Daily { mode: SoloMode; map: MapId; twist: Twist; w: number; seed: number }
export const today = (d = new Date()) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v);
const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
/** Aus dem Datum folgt alles: jeder bekommt am selben Tag dieselbe Aufgabe */
export function daily(day: string): Daily {
  const seed = hash(day), r = rng(seed); r(); const pick = <T>(l: readonly T[]) => l[Math.floor(r() * l.length)];
  // Reihum, damit nicht zweimal hintereinander derselbe Modus kommt
  const mode = (['lauf', 'einleben', 'ziele', 'duell'] as const)[Math.floor(Date.parse(`${day}T12:00:00Z`) / 864e5) & 3];
  return { mode, map: pick(MAP_IDS), twist: pick(mode === 'lauf' ? ANY : FIGHT), w: pick(ARMS), seed };
}

// ---- Zeitlauf ----

export const RUN = { POINTS: 10, R: 2.4, H: 2.6, /** Meter pro Sekunde auf dem kürzesten Weg, für Bronze, Silber, Gold */ PACE: [6, 8, 10.5] };
export interface Course { start: Spawn; points: { x: number; y: number; z: number }[]; length: number }
/** Die Strecke entsteht aus dem Wegenetz der Map und ist für denselben seed immer gleich */
export function course(map: MapDef, nav: Nav, seed = hash(map.id)): Course {
  const r = rng(seed); r(); const s = map.spawns[Math.floor(r() * map.spawns.length)], points: Course['points'] = []; let at = nav.nearest(s.x, s.y, s.z), length = 0;
  for (let i = 0; i < RUN.POINTS; i++) {
    let best = -1, bs = -Infinity, bl = 0; const a = nav.nodes[at];
    for (let k = 0, n = 0; k < 400 && n < 12; k++) {
      const c = nav.main[Math.floor(r() * nav.main.length)], q = nav.nodes[c], d = Math.hypot(q.x - a.x, q.z - a.z);
      if (d < 12 || d > 34 || points.some((p) => Math.hypot(p.x - q.x, p.z - q.z) < 9 && Math.abs(p.y - q.y) < 2)) continue;
      const path = nav.path(at, c); if (!path) continue; n++;
      let l = 0; for (let j = 1; j < path.length; j++) l += Math.hypot(nav.nodes[path[j]].x - nav.nodes[path[j - 1]].x, nav.nodes[path[j]].y - nav.nodes[path[j - 1]].y, nav.nodes[path[j]].z - nav.nodes[path[j - 1]].z);
      // Lieber mal hoch und mal runter als immer nur geradeaus, aber keine ewigen Umwege
      const score = Math.min(4, Math.abs(q.y - a.y)) * 3 - Math.max(0, l - 38) + r() * 8; if (score > bs) { bs = score; best = c; bl = l; }
    }
    if (best < 0) break; const q = nav.nodes[best]; points.push({ x: q.x, y: q.y, z: q.z }); length += bl; at = best;
  }
  return { start: { ...s, yaw: Math.atan2(s.x - points[0].x, s.z - points[0].z) }, points, length };
}

type Make = (r: Room, nav: Nav, rnd: () => number, d: Daily | null) => Rules;
const people = (r: Room) => [...r.players.values()].filter((p) => !p.bot);
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const fresh = (r: Room, marks: number[], more: Partial<SoloState> = {}): SoloState => ({ t: 0, run: false, n: 0, of: 0, lives: 0, combo: 0, foe: '', at: null, marks, w: people(r)[0]?.primary ?? 0, ...more });
function end(r: Room, s: SoloState, value: number, text: string) { s.value = value; s.medal = medalOf(r.mode, value, s.marks); r.finish(`${text}${s.medal ? `: ${MEDALS[s.medal]}` : ''}`); }

const run: Make = (r, nav, _rnd, d) => {
  const c = course(r.map, nav, d?.seed), { points: l } = c, k = d?.twist.perks?.speed ?? (d?.twist.spring ? 1.15 : 1), marks = RUN.PACE.map((v) => Math.round(c.length / v / k)), s = fresh(r, marks, { of: l.length });
  // Hütchen links und rechts von jedem Kontrollpunkt, der Zielkreis liegt dazwischen
  const cones = l.flatMap((p, i) => { const q = l[i - 1] ?? c.start, a = Math.atan2(p.x - q.x, p.z - q.z) + Math.PI / 2; return [-1, 1].flatMap((o) => { const x = p.x + Math.sin(a) * o * 1.7, z = p.z + Math.cos(a) * o * 1.7, y = r.world.floor(x, p.y + 0.5, z); return Math.abs(y - p.y) < 0.5 ? [[3, x, y, z, 0]] : []; }); });
  const aim = () => (s.at = l[s.n] ?? null); aim();
  /** Zurück zum letzten Punkt, die Zeit läuft weiter */
  const back = (): Spawn => { const p = l[s.n - 1]; if (!p) return c.start; const q = l[s.n] ?? p; return { ...p, yaw: Math.atan2(p.x - q.x, p.z - q.z), team: 0 }; };
  return {
    arm: () => newGun(KNIFE, -1), place: back,
    fell(p) { r.spawn(p); return true; },
    input(p, b, was) { if (b & ~was & Btn.RELOAD && s.run) { s.n = s.t = 0; s.run = false; aim(); p.move.spring = 1; r.spawn(p); r.news('again', p.id); } },
    step(dt) {
      for (const p of people(r)) {
        if (!p.alive) continue; const m = p.move;
        if (!s.run && flat(m, c.start) > 0.6) { s.run = true; r.touch(); }
        const q = l[s.n]; if (!q || flat(m, q) > RUN.R || Math.abs(m.y - q.y) > RUN.H) continue;
        s.n++; p.score = s.n; aim(); if (s.n < l.length) { r.news('point', p.id, s.n); continue; }
        s.t += dt; s.run = false; end(r, s, Math.round(s.t * 100) / 100, `Im Ziel nach ${clockText(s.t)}`); return;
      }
      if (s.run) s.t += dt;
    },
    hurt: () => -1,
    goal: () => (s.at ? { ...s.at, r: 0, p: 1, live: false } : null),
    state: () => ({ solo: s, decoys: cones }),
  };
};

// ---- Zielübung ----

export const AIM = { TIME: 60, HIT: 10, HEAD: 5, /** mehr gibt die Serie nicht dazu */ COMBO: 10, MARKS: [300, 600, 950], NEAR: 7, FAR: 32 };
const aim: Make = (r, nav, rnd) => {
  const s = fresh(r, AIM.MARKS), side = new Map<number, { dir: number; t: number; lost: number }>(); let left = AIM.TIME, wait = 2;
  /** Irgendwo, wo man ihn vom eigenen Platz aus sieht, am liebsten vor einem */
  const spot = (): Spawn | null => {
    const me = people(r)[0]; if (!me) return null; let best: Spawn | null = null, bs = -Infinity; const e = me.move;
    for (let i = 0; i < 60; i++) {
      const q = nav.nodes[nav.main[Math.floor(rnd() * nav.main.length)]], l = flat(q, e); if (l < AIM.NEAR || l > AIM.FAR || !r.world.sees(e.x, e.y + 1.6, e.z, q.x, q.y + 1.2, q.z)) continue;
      let near = 9; for (const o of r.players.values()) if (o.bot && o.alive) near = Math.min(near, flat(o.move, q));
      const front = (-Math.sin(me.yaw) * (q.x - e.x) - Math.cos(me.yaw) * (q.z - e.z)) / l, score = front * 12 + near + rnd() * 8; if (score > bs) { bs = score; best = { x: q.x, y: q.y, z: q.z, yaw: Math.atan2(q.x - e.x, q.z - e.z), team: 0 }; }
    }
    return best;
  };
  const go = (p: Player) => { side.set(p.id, { dir: rnd() < 0.35 ? 0 : rnd() < 0.5 ? -1 : 1, t: 0.5 + rnd(), lost: 0 }); return spot(); };
  return {
    place: (p) => (p.bot ? go(p) : null), arm: (p) => (p.bot ? newGun(KNIFE, -1) : null),
    drive(p): Cmd {
      const o = side.get(p.id), m = p.move; let b = 0;
      if (o && (o.t -= DT) <= 0) { o.t = 0.6 + rnd() * 1.2; o.dir = -o.dir; }
      // Ziele laufen hin und her, aber nie über eine Kante
      if (o?.dir) { const x = m.x + Math.cos(p.yaw) * o.dir * 1.2, z = m.z - Math.sin(p.yaw) * o.dir * 1.2; if (Math.abs(r.world.floor(x, m.y + 0.5, z) - m.y) < 0.6) b = o.dir > 0 ? Btn.R : Btn.L; else o.dir = -o.dir; }
      return { seq: 0, buttons: b, yaw: p.yaw, pitch: 0, slot: 0, viewTick: r.tick };
    },
    hurt: (o, by) => (o.bot && !by.bot && wait <= 0 ? 999 : -1),
    missed(p) { if (!p.bot && s.combo) { s.combo = Math.floor(s.combo / 2); r.touch(); } },
    hit(_o, by, head) { s.combo++; s.n += AIM.HIT + (head ? AIM.HEAD : 0) + Math.min(AIM.COMBO, s.combo - 1); by.score = s.n; },
    scored() { /* Punkte gibt es schon für den Treffer */ },
    died(o) { o.respawn = 0.35; },
    step(dt) {
      const me = people(r)[0]; if (!me) return; s.w = me.gun.weapons[0];
      if (wait > 0) { wait -= dt; r.time = AIM.TIME; return; }
      r.time = left -= dt;
      for (const p of r.players.values()) if (p.bot && p.alive) {
        p.shield = 0; const o = side.get(p.id), e = me.move; if (!o) continue;
        // Wer hinter einer Wand verschwindet, taucht woanders wieder auf
        o.lost = r.world.sees(e.x, e.y + 1.6, e.z, p.move.x, p.move.y + 1.2, p.move.z) ? 0 : o.lost + dt; if (o.lost > 1.2) r.spawn(p);
      }
      if (left <= 0) { r.time = 0; end(r, s, s.n, `${s.n} Punkte`); }
    },
    state: () => ({ solo: s }),
  };
};

// ---- Duell-Leiter ----

/** Jeder Gegner ist stärker als der davor. Leben über 100 gibt es erst ganz oben */
export const FOES = [
  { name: 'Mika', w: 5, skill: 0.05, hp: 70 }, { name: 'Lilly', w: 1, skill: 0.15, hp: 85 }, { name: 'Bruno', w: 3, skill: 0.28, hp: 100 }, { name: 'Zoe', w: 28, skill: 0.4, hp: 100 },
  { name: 'Kenan', w: 0, skill: 0.52, hp: 100 }, { name: 'Yuki', w: 21, skill: 0.64, hp: 110 }, { name: 'Falke', w: 2, skill: 0.78, hp: 110 }, { name: 'Nova', w: 33, skill: 0.92, hp: 130 },
];
export const DUEL = { LIVES: 3, PAUSE: 2.4 };
const duel: Make = (r, nav, rnd) => {
  const s = fresh(r, [2, 5, FOES.length], { of: FOES.length, lives: DUEL.LIVES, foe: FOES[0].name }), looks = FOES.map(() => anyLook(rnd)); let pause = 0;
  const dress = (p: Player) => { const f = FOES[Math.min(s.n, FOES.length - 1)]; p.bot = new Bot(f.skill, rng(Math.floor(rnd() * 1e9))); p.name = s.foe = f.name; p.primary = f.w; p.look = looks[s.n] ?? 0; p.kits = []; r.rules(p, p.perks, f.hp); r.touch(); };
  const foe = () => [...r.players.values()].find((p) => p.bot);
  return {
    enter(p) { if (p.bot) dress(p); },
    place(p) {
      const me = people(r)[0]; if (!p.bot || !me) return null; let best: Spawn | null = null, bs = -Infinity;
      // Nah genug, dass man sich schnell findet, aber nicht vor der Nase
      for (let i = 0; i < 40; i++) { const q = nav.nodes[nav.main[Math.floor(rnd() * nav.main.length)]], d = flat(q, me.move), score = -Math.abs(d - 28) - (r.world.sees(q.x, q.y + 1.6, q.z, me.move.x, me.move.y + 1.6, me.move.z) ? 15 : 0); if (score > bs) { bs = score; best = { x: q.x, y: q.y, z: q.z, yaw: Math.atan2(q.x - me.move.x, q.z - me.move.z), team: 0 }; } }
      return best;
    },
    died(o) {
      if (o.bot) { s.n++; o.respawn = 9999; pause = DUEL.PAUSE; return; }
      s.lives--; if (s.lives <= 0) { o.respawn = 9999; pause = 1.2; } else r.news('life', o.id, s.lives);
    },
    step(dt) {
      if (pause > 0 && (pause -= dt) <= 0) {
        if (s.n >= FOES.length || s.lives <= 0) { end(r, s, s.n, s.n >= FOES.length ? 'Alle geschlagen' : `${s.n} von ${FOES.length} geschlagen`); return; }
        const o = foe(); if (o) { dress(o); r.spawn(o); r.news('foe', o.id, s.n); } for (const p of people(r)) if (p.alive) p.hp = p.maxHp;
      }
      // Wer gerade wieder einsteigt, trifft auf einen Gegner mit vollem Leben
      const me = people(r)[0], o = foe(); if (me) me.score = s.n; if (me && !me.alive && o?.alive) o.hp = o.maxHp;
    },
    goal(me) { const p = [...r.players.values()].find((o) => !!o.bot !== !!me.bot && o.alive); return p ? { x: p.move.x, y: p.move.y, z: p.move.z, r: 2, p: 0.9, live: true } : null; },
    state: () => ({ solo: s }),
  };
};

// ---- Ein Leben ----

export const ONE = { HEAL: 15, HEAD: 10, MORE: 4, MAX: 9, MARKS: [8, 18, 35] };
const one: Make = (r, _nav, rnd) => {
  const s = fresh(r, ONE.MARKS), skill = () => Math.min(0.85, 0.05 + s.n * 0.02);
  const dress = (p: Player) => { p.bot = new Bot(skill(), rng(Math.floor(rnd() * 1e9))); p.primary = s.n < 5 ? [5, 1, 0][Math.floor(rnd() * 3)] : PRIMARIES[Math.floor(rnd() * PRIMARIES.length)]; };
  return {
    enter(p) { if (p.bot) dress(p); },
    hurt: (o, by, d) => (o.bot && by.bot && o !== by ? -1 : d),
    hit(_o, by, head) { by.hp = Math.min(by.maxHp, by.hp + ONE.HEAL + (head ? ONE.HEAD : 0)); },
    scored(by) {
      if (by.bot) return; by.score = ++s.n;
      const want = Math.min(ONE.MAX, SOLO_BOTS.einleben! + Math.floor(s.n / ONE.MORE)); if (want > r.crowd!) { r.crowd = want; r.fillBots(); r.news('more', by.id, want); }
    },
    died(o) { if (o.bot) { dress(o); o.respawn = 1.4; } },
    step() {
      const l = people(r); for (const p of l) p.hurtAgo = 0; // heilt nicht von selbst
      if (l.length && l.every((p) => !p.alive)) end(r, s, s.n, valueText('einleben', s.n));
    },
    foe: (me, o) => !me.bot || !o.bot,
    goal(me) { const p = [...r.players.values()].find((o) => !!o.bot !== !!me.bot && o.alive); return p ? { x: p.move.x, y: p.move.y, z: p.move.z, r: 8, p: 0.85, live: false } : null; },
    state: () => ({ solo: s }),
  };
};

const MAKERS: Partial<Record<ModeId, Make>> = { lauf: run, ziele: aim, duell: duel, einleben: one };
/** day = es ist die Tagesaufgabe */
export function soloRules(r: Room, nav: Nav, rnd: () => number, day: string | null): Rules | null {
  const d = day ? daily(day) : null, base = MAKERS[r.mode]?.(r, nav, rnd, d); if (!base || !d) return base ?? null;
  const t = d.twist, perks: Perks = { ...NO_PERKS, ...t.perks };
  return {
    ...base,
    enter(p) { base.enter?.(p); if (!p.bot) r.rules(p, perks); else p.form = t.form ?? 0; },
    arm: (p) => base.arm?.(p) ?? (p.bot ? null : newGun(d.w)),
    step(dt) { base.step?.(dt); if (t.spring) for (const p of people(r)) p.move.spring = 1; },
    state: () => { const q = base.state!(); return { ...q, solo: { ...q.solo!, day: day!, twist: r.mode === 'lauf' ? t.name : `${t.name}, ${WEAPONS[d.w].name}` } }; },
  };
}
