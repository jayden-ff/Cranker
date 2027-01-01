import { Bot } from './bots';
import type { Solid, World } from './collision';
import { HEIGHT } from './constants';
import type { Spawn } from './maps';
import { clamp, lerp, rng } from './math';
import type { ModeId } from './modes';
import type { Nav } from './nav';
import type { Rules } from './party';
import type { Player, Room } from './room';
import { BOSS, BRUTE, HEALER, QUEEN, RUNNER, SCREAMER, SPITTER, SPRINTER, type Horde } from './zombies';

/**
 * Koop-Modi mit einem Ziel: Generator verteidigen, Roboter begleiten, Flucht, Boss-Jagd und Team gegen Bots.
 * Die ersten vier sind Aufträge für die Horde (Zombies, Karten und Wellen macht weiter zombies.ts), der letzte ist ein Rules-Objekt wie in party.ts.
 */

// ---- Stellschrauben ----

export const CORE = { WAVES: 10, HP: 1300, /** so viel bekommt er nach jeder Welle zurück */ HEAL: 0.35, HALF: 0.65, TALL: 1.9 };
export const ROBOT = { POINTS: 4, HP: 420, SPEED: 1.05, /** so nah muss einer sein, damit er fährt */ NEAR: 6.5, /** Zombies direkt daneben bremsen ihn */ FOE: 2.6, SLOW: 0.4, FIX: 5, LONG: 105, LONG_BIG: 160 };
export const FLEE = { CANS: 8, /** Sekunden zum Einfüllen */ FILL: 4, CARRY: 0.8, R: 3.6, WAIT: 50, BOARD: 25, /** Hubschrauber im Anflug */ FLY: 9 };
/** Boss-Jagd, Runde für Runde. Als Funktion, weil zombies.ts und diese Datei sich gegenseitig brauchen */
export const hunt = (): number[][] => [[BOSS], [QUEEN], [HEALER, BRUTE, BRUTE, BOSS], [BOSS, QUEEN], [SCREAMER, BOSS, BOSS], [BOSS, QUEEN, QUEEN]];
export const STORM = { ZONES: 5, HOLD: 11, LOSE: 24, LIVES: 6, EACH: 4, BONUS: 2, BACK: 4 };
/** So lange ist man bei Begleitschutz und Flucht raus, solange noch einer steht */
const OUT = 14;
/** So oft geht es dort weiter, obwohl alle umgefallen sind */
export const TRIES = 2;

// ---- Was die Spieler sehen ----

/** Reines JSON: geht so an die Spieler und überlebt so einen Neustart */
export interface KoopState {
  /** geschafft und insgesamt: Wellen, Etappen, Kanister, Runden oder Zonen */ n: number; of: number; won: boolean;
  /** Generator, Landeplatz oder Roboter */ at: { x: number; y: number; z: number } | null;
  /** Zustand in Prozent, bei Team gegen Bots wie weit die Zone erobert ist. -1 = gibt es nicht */ hp: number;
  /** Strecke des Roboters, zurückgelegte Meter und Tempo, damit er im Bild gleichmäßig fährt */ path?: number[][]; d: number; v: number; /** Roboter kaputt: so weit repariert, sonst -1 */ fix: number;
  /** liegende und getragene Kanister; by 0 = liegt, fill = schon eingefüllt (0 bis 1) */ cans: Can[];
  /** Flucht: 0 sammeln, 1 warten, 2 einsteigen */ step: number; /** Sekunden, bis der Hubschrauber da ist oder abhebt */ t: number;
  /** gemeinsame Leben, -1 = gibt es nicht */ lives: number;
}
export interface Can { x: number; y: number; z: number; by: number; fill: number }
/** Ansagen, siehe client/koop.ts */
export const Call = { HALF: 0, DANGER: 1, POINT: 2, BROKEN: 3, FIXED: 4, TAKE: 5, DROP: 6, TANK: 7, HELI: 8, LANDED: 9, WON: 10, GO: 11, ZONE: 12, LIFE: 13, EMPTY: 14, ROUND: 15 } as const;

const blank = (of: number): KoopState => ({ n: 0, of, won: false, at: null, hp: -1, d: 0, v: 0, fix: -1, cans: [], step: 0, t: 0, lives: -1 });
const r2 = (n: number) => Math.round(n * 100) / 100;
type P3 = { x: number; y: number; z: number };
const flat = (a: P3, b: P3) => Math.hypot(a.x - b.x, a.z - b.z);
const near = (a: P3, b: P3, r: number) => flat(a, b) < r && Math.abs(a.y - b.y) < 2.4;

/** Generator als Körper. Immer eine frische Kopie, denn jede Welt merkt sich etwas daran */
export const coreSolid = (p: P3): Solid => ({ x0: p.x - CORE.HALF, x1: p.x + CORE.HALF, y0: p.y, y1: p.y + CORE.TALL, z0: p.z - CORE.HALF, z1: p.z + CORE.HALF, mat: 'stahl', color: 0x5a636a });

/** Stelle auf der Strecke nach d Metern, yaw in Fahrtrichtung */
export function along(path: number[][], d: number): P3 & { yaw: number } {
  let i = 1; while (i < path.length - 1 && path[i][3] < d) i++;
  const a = path[i - 1], b = path[i], k = clamp((d - a[3]) / (b[3] - a[3] || 1), 0, 1);
  return { x: lerp(a[0], b[0], k), y: lerp(a[1], b[1], k), z: lerp(a[2], b[2], k), yaw: Math.atan2(a[0] - b[0], a[2] - b[2]) };
}
export const pathLength = (p: number[][]) => p[p.length - 1][3];

// ---- Plätze und Strecken, alles aus dem Wegenetz der Map ----

/** Freier Platz, möglichst nah an der Mitte einer Zone. sky = nach oben offen */
export function openSpot(nav: Nav, w: World, zones: P3[], rnd: () => number, sky = false): P3 {
  let best = nav.nodes[nav.main[0]], bs = -Infinity;
  for (let i = 0; i < 500; i++) {
    const n = nav.nodes[nav.main[Math.floor(rnd() * nav.main.length)]], far = Math.min(...zones.map((z) => flat(z, n) + Math.abs(z.y - n.y) * 2)); let s = rnd() * 2 - Math.max(0, far - 3) * 0.35; if (s < bs - 16) continue;
    for (const r of [1.5, 3]) for (let k = 0; k < 8; k++) { const x = n.x + Math.cos(k * Math.PI / 4) * r, z = n.z + Math.sin(k * Math.PI / 4) * r, y = w.floor(x, n.y + 0.5, z); if (Math.abs(y - n.y) < 0.35 && w.free(x, y + 0.02, z, HEIGHT)) s += 1; else s -= r < 2 ? 4 : 1; }
    if (sky && w.ray(n.x, n.y + 1.8, n.z, 0, 1, 0, 30).solid) s -= 12;
    if (s > bs) { bs = s; best = n; }
  }
  return { x: best.x, y: best.y, z: best.z };
}

/** Kürzeste Wege ohne Sprünge und Abstürze. An Wänden entlang kostet mehr, damit der Roboter in der Mitte fährt */
function roads(nav: Nav, from: number) {
  const n = nav.nodes.length, cost = new Float32Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), tight = nav.nodes.map((q) => 1 + 0.3 * (8 - Math.min(8, q.links.filter((l) => l.walk).length)));
  // Eimer statt Heap: die Kosten sind klein und fast gleich
  const wait: number[][] = [[from]]; cost[from] = 0;
  for (let c = 0; c < wait.length; c++) for (const a of wait[c] ?? []) {
    if (Math.floor(cost[a]) !== c) continue;
    for (const l of nav.nodes[a].links) { if (!l.walk || nav.shut[l.to]) continue; const g = cost[a] + Math.max(1, l.cost) * tight[l.to]; if (g < cost[l.to] - 1e-4) { cost[l.to] = g; prev[l.to] = a; (wait[Math.floor(g)] ??= []).push(l.to); } }
  }
  return { cost, to(b: number) { const out: number[] = []; for (let k = b; k >= 0; k = prev[k]) out.push(k); return out.reverse(); } };
}
/** Strecke für den Roboter: Punkte mit x, y, z und den Metern bis dahin */
export function route(nav: Nav, w: World, start: P3, long: number): number[][] {
  let at = nav.nearest(start.x, start.y, start.z), ids = [at], len = 0;
  // Erst so weit weg wie möglich, von dort aus quer durch die Map
  const first = roads(nav, at); let a = at; for (const i of nav.main) if (Number.isFinite(first.cost[i]) && first.cost[i] > first.cost[a]) a = i; at = a; ids = [at];
  for (let leg = 0; leg < 6 && len < long; leg++) {
    const r = roads(nav, at); let best = -1, bs = -Infinity;
    for (let k = 0; k < nav.main.length; k += 3) { const i = nav.main[k], q = nav.nodes[i]; if (!Number.isFinite(r.cost[i]) || r.cost[i] < 12) continue; let old = 40; for (let j = 0; j < ids.length; j += 4) old = Math.min(old, flat(nav.nodes[ids[j]], q)); const s = old * 2 + Math.min(r.cost[i], 70) * 0.3; if (s > bs) { bs = s; best = i; } }
    if (best < 0) break; const l = r.to(best); for (let j = 1; j < l.length; j++) len += flat(nav.nodes[l[j]], nav.nodes[l[j - 1]]); ids.push(...l.slice(1)); at = best;
  }
  // Zacken vom Raster glätten, aber nur, wo auch wirklich Boden ist
  let pts = ids.map((i) => { const q = nav.nodes[i]; return [q.x, q.y, q.z]; });
  for (let pass = 0; pass < 3; pass++) pts = pts.map((p, i) => { if (!i || i === pts.length - 1) return p; const b = pts[i - 1], c = pts[i + 1], x = (b[0] + p[0] * 2 + c[0]) / 4, z = (b[2] + p[2] * 2 + c[2]) / 4, y = w.floor(x, p[1] + 0.6, z); return Math.abs(y - p[1]) < 0.55 && w.free(x, y + 0.02, z, HEIGHT) ? [x, y, z] : p; });
  const out: number[][] = []; let d = 0;
  for (let i = 0; i < pts.length && d < long; i++) { if (i) d += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]); out.push([...pts[i], d].map(r2)); }
  return out;
}

/** Aufträge, die über der Horde laufen */
export const isMission = (m: ModeId) => m === 'abwehr' || m === 'roboter' || m === 'flucht' || m === 'bosse';

/** Ziel, Gewinnen und Verlieren auf dem Server */
export class Mission {
  st: KoopState; /** Zombies greifen nur Spieler an. Deshalb tut der Generator oder Roboter so, als wäre er einer */ readonly decoy: Player | null = null;
  private max = 1; private hp = 1; private shownT = 0; private warned = 0; private addT = 0; private spots: P3[] = []; private load_ = new Map<number, P3>();

  constructor(private room: Room, private horde: Horde, private nav: Nav, private rnd: () => number) {
    const { map, world, mode } = room, s = (this.st = blank({ abwehr: CORE.WAVES, roboter: ROBOT.POINTS, flucht: FLEE.CANS, bosse: hunt().length }[mode as 'abwehr']));
    // Bei jeder Runde woanders, nach einem Neustart aber am selben Platz: dafür sorgt load
    if (mode === 'abwehr') { s.at = openSpot(nav, world, map.zones, rnd); this.max = this.hp = CORE.HP; this.build(); }
    else if (mode === 'roboter') { const z = map.spawns[Math.floor(rnd() * map.spawns.length)]; s.path = route(nav, world, z, map.big ? ROBOT.LONG_BIG : ROBOT.LONG); s.at = along(s.path, 0); this.max = this.hp = ROBOT.HP; }
    else if (mode === 'flucht') { s.at = openSpot(nav, world, map.zones, rnd, true); this.scatter(); }
    if (this.endless) s.lives = TRIES;
    if (s.at && mode !== 'flucht') { s.hp = 100; this.decoy = { id: 0, alive: true, shield: 0, mob: null, hp: 1, move: { ...s.at, vx: 0, vy: 0, vz: 0, slow: 0, grounded: true } } as unknown as Player; }
  }
  private get mode() { return this.room.mode; }
  /** Zombies kommen ohne Pause, Karten gibt es nach Etappen */
  get endless() { return this.mode === 'roboter' || this.mode === 'flucht'; }
  /** Karten nach jeder Welle und zu Beginn */
  get cards() { return this.mode === 'bosse' ? 2 : 1; }
  /** Bosse halten mehr aus, wenn sie allein die ganze Runde sind */
  get tough() { return this.mode !== 'bosse' ? 1 : this.horde.people().length > 1 ? 1.7 : 1.35; }
  /** So stark wie welche normale Welle? */
  level(n: number) { return this.mode === 'bosse' ? n * 2 : this.mode === 'roboter' ? n * 2 : this.endless ? n * 2 - 1 : n; }
  private say(n: number, id = 0) { this.room.news('koop', id, n); }
  private build() { const l = [coreSolid(this.st.at!)]; this.room.world.close(l); this.horde.reroute(l); }

  load(s: KoopState) {
    const keep = this.st.of; this.st = { ...this.st, ...s, of: keep }; for (const c of this.st.cans) c.by = 0;
    if (this.decoy) { this.hp = Math.max(0.3, s.hp / 100) * this.max; this.st.fix = -1; this.put(); if (this.mode === 'abwehr') this.build(); }
    if (this.mode === 'flucht') this.scatter(); if (s.step > 0) Object.assign(this.st, { step: 1, t: FLEE.WAIT });
  }
  /** Wo einsteigen: am Ziel, mitten in der Runde bei einem, der noch steht */
  place(p: Player): Spawn | null {
    const s = this.st; if (!s.at) return null; const mate = this.horde.pause <= 0 ? this.horde.people().find((o) => o !== p && o.alive) : undefined, at = mate?.move ?? s.at, w = this.room.world; let best: P3 | null = null, bs = -Infinity;
    for (let i = 0; i < 160; i++) {
      const a = this.rnd() * 6.283, r = 2.5 + this.rnd() * 6, n = this.nav.nodes[this.nav.nearest(at.x + Math.cos(a) * r, at.y, at.z + Math.sin(a) * r)]; if (!n || Math.abs(n.y - at.y) > 2 || flat(n, at) < 1.4 || !w.sees(at.x, at.y + 2.1, at.z, n.x, n.y + 1.6, n.z)) continue;
      let d = 9; for (const o of this.room.players.values()) if (o !== p && o.alive) d = Math.min(d, flat(o.move, n)); const q = d - flat(n, at) * 0.15; if (q > bs) { bs = q; best = n; }
    }
    return best && { x: best.x, y: best.y, z: best.z, yaw: Math.atan2(best.x - at.x, best.z - at.z), team: 1 };
  }
  out(p: Player) { if (this.endless) p.respawn = OUT; }
  /** Alle sind umgefallen. true = es gibt noch einen Versuch, und der beginnt sofort */
  again(): boolean {
    const s = this.st; if (!this.endless || s.lives <= 0) return false; s.lives--; this.horde.clearAll(); for (const p of this.horde.people()) { this.room.spawn(p); p.shield = 3; } this.say(s.lives ? Call.LIFE : Call.EMPTY); return true;
  }
  lost() { const s = this.st; return this.mode === 'abwehr' ? `Alle raus in Welle ${this.horde.wave}` : this.mode === 'bosse' ? `${s.n} von ${s.of} Runden geschafft` : this.mode === 'flucht' ? 'Keiner ist entkommen' : 'Der Roboter ist allein zurückgeblieben'; }
  private win(text: string) { this.st.won = true; this.st.v = 0; this.horde.clearAll(); this.say(Call.WON); this.room.finish(text); }

  // ---- Wellen ----

  /** Eigene Zusammenstellung einer Welle. Wer hinten steht, kommt zuerst */
  plan(n: number): number[] | null {
    if (this.mode !== 'bosse') return null; const l = hunt()[Math.min(n, this.st.of) - 1], small = Array.from({ length: 2 + n + 2 * (this.horde.people().length - 1) }, () => [RUNNER, SPRINTER, n > 2 ? SPITTER : RUNNER][Math.floor(this.rnd() * 3)]);
    return [...small, ...l];
  }
  /** Welle geschafft. true = damit ist alles gewonnen */
  cleared(n: number): boolean {
    const s = this.st; s.n = n; if (this.mode === 'abwehr') { this.hp = Math.min(this.max, this.hp + this.max * CORE.HEAL); this.warned = 0; this.show(); }
    if (n < s.of) return false; this.win(this.mode === 'abwehr' ? 'Geschafft! Der Generator läuft noch' : 'Geschafft! Alle Bosse erledigt'); return true;
  }

  // ---- Generator und Roboter ----

  /** Will dieser Zombie lieber dorthin als zum Spieler? d = Abstand zum nächsten Spieler */
  wants(p: Player, d: number): boolean {
    if (!this.decoy || this.st.fix >= 0 || [SPITTER, QUEEN, HEALER, SCREAMER].includes(p.mob!.kind)) return false;
    // Ein Teil jagt immer die Spieler. Der Rest lässt sich nur aufhalten, wenn man ihm direkt im Weg steht
    return p.id % (this.mode === 'abwehr' && this.horde.people().length > 1 ? 4 : 2) !== 0 && (d > 2.4 || flat(p.move, this.decoy.move) < 3);
  }
  hurt(d: number) {
    const s = this.st; if (!this.decoy || s.fix >= 0 || this.room.over) return; const crew = this.horde.people().length; this.hp -= d * (crew > 1 ? 1 / (1 + 0.45 * (crew - 1)) : 0.8); const k = this.hp / this.max;
    if (this.hp <= 0) {
      this.hp = 0; this.show(); if (this.mode === 'abwehr') { const { x, y, z } = s.at!; this.room.emit({ e: 'boom', w: 4, r: 6, x, y: y + 1, z, by: 0 }); this.room.finish(`Der Generator ist kaputt, Welle ${this.horde.wave}`); } else { s.fix = 0; s.v = 0; this.say(Call.BROKEN); } return;
    }
    if (this.warned < 1 && k < 0.5) { this.warned = 1; this.say(Call.HALF); } else if (this.warned < 2 && k < 0.25) { this.warned = 2; this.say(Call.DANGER); } if (k > 0.5) this.warned = 0;
    if (this.shownT <= 0) { this.shownT = 0.25; this.show(); }
  }
  private show() { this.st.hp = Math.ceil(this.hp / this.max * 100); this.room.touch(); }
  private put() { const s = this.st; if (s.path) { const p = along(s.path, s.d); s.at = { x: r2(p.x), y: r2(p.y), z: r2(p.z) }; } if (this.decoy) Object.assign(this.decoy.move, s.at); }

  private drive(dt: number, alive: Player[]) {
    const s = this.st, l = pathLength(s.path!), crew = alive.filter((p) => near(p.move, s.at!, ROBOT.NEAR)).length;
    if (s.fix >= 0) {
      const old = s.fix, by = alive.filter((p) => near(p.move, s.at!, 3.4)).length; if (by) s.fix += dt / ROBOT.FIX * (1 + 0.5 * (by - 1)); if (Math.floor(old * 10) !== Math.floor(s.fix * 10)) this.room.touch();
      if (s.fix >= 1) { s.fix = -1; this.hp = this.max * 0.6; this.warned = 0; this.show(); this.say(Call.FIXED); } return;
    }
    let v = crew ? ROBOT.SPEED * (1 + 0.08 * Math.min(3, crew - 1)) : 0; if (v && this.horde.around(s.at!, ROBOT.FOE)) v *= ROBOT.SLOW; if (v !== s.v) { s.v = v; this.room.touch(); }
    if (!v) return; s.d = Math.min(l, s.d + v * dt); this.put(); for (const p of alive) if (near(p.move, s.at!, ROBOT.NEAR)) p.score += dt;
    if (s.d < l * (s.n + 1) / s.of) return;
    if (++s.n >= s.of) { this.win('Geschafft! Der Roboter ist am Ziel'); return; }
    this.hp = Math.min(this.max, this.hp + this.max * 0.5); this.show(); this.horde.stage(); this.say(Call.POINT);
  }

  // ---- Flucht ----

  /** Kanister liegen verteilt, aber nicht am Ende der Welt */
  private scatter() {
    const f = this.nav, c = this.st.at!, l = f.main.map((i) => f.nodes[i]).filter((n) => { const d = flat(n, c); return d > 16 && d < 48 && n.links.length > 4; }); this.spots = []; const pool = l.length ? l : f.main.map((i) => f.nodes[i]);
    for (let k = 0; k < FLEE.CANS; k++) { let b = pool[0], bs = -1; for (let i = 0; i < 40; i++) { const n = pool[Math.floor(this.rnd() * pool.length)], s = Math.min(18, ...this.spots.map((p) => flat(p, n))) + this.rnd() * 4; if (s > bs) { bs = s; b = n; } } this.spots.push({ x: b.x, y: b.y, z: b.z }); }
  }
  /** Ein paar liegen immer gleichzeitig da, damit ein Team sich aufteilen kann */
  private lay() { const s = this.st, want = Math.min(s.of - s.n, 2 + Math.floor(this.horde.people().length / 2)); while (s.cans.length < want) { const free = this.spots.filter((p) => !s.cans.some((c) => flat(c, p) < 4)), p = free[Math.floor(this.rnd() * free.length)] ?? this.spots[0]; s.cans.push({ ...p, by: 0, fill: 0 }); this.room.touch(); } }

  private flee(dt: number, alive: Player[]) {
    const s = this.st, pad = s.at!, room = this.room;
    if (s.step === 0) {
      this.lay();
      for (const c of [...s.cans]) {
        const h = c.by ? room.players.get(c.by) : undefined;
        if (c.by && !h?.alive) { const at = this.load_.get(c.by) ?? c; Object.assign(c, room.ground(at.x, at.y, at.z), { by: 0 }); this.say(Call.DROP); continue; }
        if (h) {
          this.load_.set(h.id, { x: h.move.x, y: h.move.y, z: h.move.z }); if (!near(h.move, pad, FLEE.R)) continue;
          const old = c.fill; c.fill += dt / FLEE.FILL; if (Math.floor(old * 8) !== Math.floor(c.fill * 8)) room.touch(); if (c.fill < 1) continue;
          s.cans.splice(s.cans.indexOf(c), 1); s.n++; h.score += 5; this.say(Call.TANK, h.id);
          if (s.n >= s.of) { s.step = 1; s.t = FLEE.WAIT; s.cans = []; this.addT = 4; this.horde.stage(); this.say(Call.HELI); break; } if (s.n % 2 === 0) this.horde.stage();
          continue;
        }
        const p = alive.find((o) => near(o.move, c, 1.5) && !s.cans.some((q) => q.by === o.id)); if (p) { c.by = p.id; this.say(Call.TAKE, p.id); }
      }
    } else {
      s.t -= dt; if (this.addT > 0 && (this.addT -= dt) <= 0) this.horde.raise(this.horde.people().length > 1 ? BOSS : BRUTE, alive);
      if (s.step === 1 && s.t <= 0) { s.step = 2; s.t = FLEE.BOARD; this.say(Call.LANDED); }
      if (s.step === 2) { const here = alive.filter((p) => near(p.move, pad, FLEE.R + 0.6)).length; if (here && (here === alive.length || s.t <= 0)) { this.win(here === this.horde.people().length ? 'Geschafft! Alle sind entkommen' : `Geschafft! ${here} ${here === 1 ? 'ist' : 'sind'} entkommen`); return; } s.t = Math.max(0, s.t); }
    }
    // Wer einen Kanister trägt, ist langsamer
    for (const p of this.horde.people()) { const n = s.cans.some((c) => c.by === p.id) ? 1 : 0; if (p.carry !== n) { p.carry = n; this.horde.refit(p); room.touch(); } }
  }
  /** Bremse für den, der trägt */
  drag(p: Player) { return p.carry && this.mode === 'flucht' ? FLEE.CARRY : 1; }

  step(dt: number, alive: Player[]) {
    if (this.room.over) return; this.shownT -= dt; if (this.horde.pause > 0) return;
    if (this.mode === 'roboter') this.drive(dt, alive); else if (this.mode === 'flucht') this.flee(dt, alive);
  }
  /** Wohin ein Bot liefe, der hier mitspielt */
  goal(me: Player) {
    const s = this.st; if (!s.at) return null; const c = this.mode === 'flucht' && s.step === 0 && !me.carry ? s.cans.filter((q) => !q.by).sort((a, b) => flat(a, me.move) - flat(b, me.move))[0] : undefined;
    return { ...(c ?? s.at), r: c ? 0 : this.mode === 'abwehr' ? 7 : 2, p: 0.95, live: true };
  }
  /** Die erste Etappe beginnt */
  begin() { this.say(Call.GO); }
}

// ---- Team gegen Bots ----

/** So viele Bots kommen gegen so viele Spieler, mit jeder Zone etwas mehr */
export const stormBots = (people: number, n: number) => Math.min(12 - people, 2 + Math.floor((n + 1) / 2) + Math.round(1.5 * (people - 1)));
export function storm(r: Room, nav: Nav, rnd: () => number): Rules {
  const s: KoopState = { ...blank(STORM.ZONES), hp: 0, lives: STORM.LIVES }, zones = r.map.zones, all = () => [...r.players.values()], folk = () => all().filter((p) => !p.bot); let hold = 0, was = -1;
  const say = (n: number, id = 0) => r.news('koop', id, n), skill = () => Math.min(0.9, r.opt.botSkill + s.n * 0.04), dress = (p: Player) => { p.bot = new Bot(clamp(skill() + (rnd() - 0.5) * 0.1, 0, 1), rng(Math.floor(rnd() * 1e9))); };
  const next = () => { const l = zones.map((_, i) => i).filter((i) => i !== was); r.zone = was = l[Math.floor(rnd() * l.length)]; s.at = { ...zones[r.zone] }; s.hp = 0; hold = 0; r.holder = -1; r.touch(); };
  const crowd = () => { r.crowd = stormBots(Math.max(1, folk().length), s.n); }; next();
  return {
    enter(p, back) { if (p.bot) dress(p); else { if (!back) s.lives += STORM.EACH; crowd(); } },
    waits: (before) => !!before && !before.alive && s.lives <= 0,
    place(p) {
      const z = r.activeZone()!; let best: P3 | null = null, bs = -Infinity;
      for (let i = 0; i < 50; i++) {
        const n = nav.nodes[nav.main[Math.floor(rnd() * nav.main.length)]], d = flat(n, z); let foe = 40, mate = 30, seen = 0;
        for (const o of all()) if (o !== p && o.alive) { const l = flat(o.move, n); if (o.team === p.team) mate = Math.min(mate, l); else { foe = Math.min(foe, l); if (l < 45 && r.world.sees(n.x, n.y + 1.6, n.z, o.move.x, o.move.y + 1.6, o.move.z)) seen = 1; } }
        const q = -Math.abs(d - 24) * 1.2 + Math.min(foe, 22) - seen * 25 - (mate < 1.5 ? 30 : p.bot ? 0 : mate * 0.4) + rnd() * 5; if (q > bs) { bs = q; best = n; }
      }
      return best && { x: best.x, y: best.y, z: best.z, yaw: Math.atan2(best.x - z.x, best.z - z.z), team: 0 };
    },
    died(o) {
      if (o.bot) { dress(o); o.respawn = STORM.BACK + rnd() * 2; return; }
      if (s.lives > 0) { s.lives--; o.respawn = STORM.BACK; if (s.lives <= 1) say(s.lives ? Call.LIFE : Call.EMPTY); } else o.respawn = 9999;
    },
    scored(by) { by.score++; },
    step(dt) {
      const l = folk(), z = r.activeZone()!; if (!l.length) return;
      if (l.every((p) => !p.alive && p.respawn > 100)) { r.finish(`Keine Leben mehr, ${s.n} von ${s.of} Zonen erobert`); return; }
      const mine = l.filter((p) => r.inZone(p, z)), bots = all().filter((p) => p.bot && r.inZone(p, z)).length, old = Math.floor(s.hp);
      // Wer in der Überzahl ist, kommt auch gegen Bots im Kreis voran, nur langsamer
      if (mine.length > bots) { hold += dt * (1 + 0.3 * (mine.length - 1)) * (bots ? 0.5 : 1); for (const p of mine) p.score += dt; } else if (bots && !mine.length) hold = Math.max(0, hold - dt * STORM.HOLD / STORM.LOSE);
      const h = mine.length && bots ? 2 : mine.length ? 1 : bots ? 0 : -1; if (h !== r.holder) { r.holder = h; r.touch(); }
      s.hp = Math.min(100, hold / STORM.HOLD * 100); if (Math.floor(s.hp / 5) !== Math.floor(old / 5)) r.touch(); if (hold < STORM.HOLD) return;
      s.n++; r.teams = [0, s.n]; for (const p of mine) p.score += 5;
      if (s.n >= s.of) { s.won = true; r.finish(STORM_WON); say(Call.WON); return; }
      s.lives += STORM.BONUS; for (const p of l) if (!p.alive) p.respawn = Math.min(p.respawn, 1); crowd(); next(); r.fillBots(); say(Call.ZONE);
    },
    goal() { const z = r.activeZone()!; return { x: z.x, y: z.y, z: z.z, r: z.r, p: 0.7, live: false }; },
    koop: () => s,
    load(o) { s.n = o.n; if (o.lives >= 0) s.lives = o.lives; r.teams = [0, s.n]; crowd(); },
  };
}
export const STORM_WON = 'Geschafft! Alle Zonen erobert';
