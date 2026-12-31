import { Btn, EYE, SERVER_HZ, type Cmd } from './constants';
import { clamp } from './math';
import { Fx, heightOf } from './movement';
import type { Nav } from './nav';
import type { Player, Room } from './room';
import { magOf, newGun, NO_PERKS, WEAPONS, type Perks } from './weapons';

// ---- Gegner ----

export interface Kind { name: string; hp: number; /** Anteil vom Lauftempo der Spieler */ speed: number; damage: number; scale: number; reach: number; /** Sekunden vom Ausholen bis zum Schlag */ wind: number; cool: number; /** ab welcher Welle und wie häufig */ from: number; often: (wave: number) => number; colors: number[] }
export const RUNNER = 0, SPRINTER = 1, BRUTE = 2, SPITTER = 3, BOMBER = 4, BOSS = 5;
export const KINDS: Kind[] = [
  { name: 'Läufer', hp: 55, speed: 0.5, damage: 12, scale: 1, reach: 1.8, wind: 0.38, cool: 0.7, from: 1, often: () => 10, colors: [0x7da05a, 0x8fa86a] },
  { name: 'Sprinter', hp: 36, speed: 0.84, damage: 9, scale: 0.92, reach: 1.7, wind: 0.26, cool: 0.55, from: 2, often: (w) => 3 + w * 0.4, colors: [0xa8b08c, 0x9aa67a] },
  { name: 'Brocken', hp: 300, speed: 0.4, damage: 30, scale: 1.35, reach: 2.5, wind: 0.65, cool: 0.9, from: 6, often: (w) => 1 + w * 0.12, colors: [0x5f7f4c, 0x6b8a50] },
  { name: 'Spucker', hp: 60, speed: 0.48, damage: 16, scale: 1, reach: 22, wind: 0.6, cool: 2.4, from: 4, often: () => 2.5, colors: [0xb3c04a, 0xa5b83c] },
  { name: 'Platzer', hp: 45, speed: 0.7, damage: 40, scale: 1.12, reach: 2.2, wind: 0.6, cool: 1, from: 3, often: () => 2.5, colors: [0xc98a4a, 0xb87a44] },
  { name: 'Koloss', hp: 1300, speed: 0.52, damage: 36, scale: 1.9, reach: 3.4, wind: 0.6, cool: 1, from: 99, often: () => 0, colors: [0x4f7a5c, 0x6a5f86] },
];
/** Aussehen eines Zombies im Netz: MOB + Art */
export const MOB = 4096;
export const isMob = (look = 0) => look >= MOB;
export const scaleOf = (look = 0) => (look >= MOB ? KINDS[look & 7].scale : 1);
/** Geschoss des Spuckers. Steht in der Waffenliste, ist aber nirgends wählbar */
export const ACID = 26;
const ALIVE = 22, STOMP_R = 7;

export interface Mob {
  kind: number; max: number; speed: number; pace: number; target: Player | null; sees: boolean; look: number;
  wind: number; cool: number; stomp: boolean; stompT: number;
  node: number; from: number; re: number; stuck: number; lx: number; lz: number; lt: number; veer: number;
  /** Brandmunition: wer, wie viel pro Sekunde, wie lange noch */
  burn: { by: Player; dps: number; t: number } | null; burnT: number;
}

// ---- Upgrades ----

export interface Upgrade { name: string; text: string; max: number }
export const UPGRADES: Upgrade[] = [
  { name: 'Mehr Schaden', text: '25 % mehr Schaden mit allen Waffen', max: 8 },
  { name: 'Schneller schießen', text: '15 % höhere Feuerrate', max: 6 },
  { name: 'Schneller nachladen', text: 'Nachladen geht 30 % flotter', max: 4 },
  { name: 'Größeres Magazin', text: '40 % mehr Schuss im Magazin', max: 5 },
  { name: 'Mehr Leben', text: '25 Leben mehr', max: 6 },
  { name: 'Schneller laufen', text: '7 % mehr Tempo', max: 4 },
  { name: 'Kopftreffer', text: 'Kopftreffer machen 40 % mehr Schaden', max: 5 },
  { name: 'Kettenblitz', text: 'Jeder achte Treffer springt als Blitz auf zwei weitere über, mit jeder Stufe öfter', max: 4 },
  { name: 'Explodierende Gegner', text: 'Jeder vierte Zombie explodiert, wenn du ihn erledigst', max: 4 },
  { name: 'Frostmunition', text: 'Deine Treffer machen Zombies eine Sekunde langsamer', max: 3 },
  { name: 'Brandmunition', text: 'Getroffene brennen drei Sekunden weiter', max: 5 },
  { name: 'Durchschlag', text: 'Deine Schüsse gehen durch einen Zombie mehr durch', max: 4 },
  { name: 'Lebensraub', text: 'Jeder Abschuss heilt 3 Leben', max: 5 },
  { name: 'Kritische Treffer', text: '8 % Chance auf dreifachen Schaden', max: 5 },
  { name: 'Zweite Chance', text: 'Einmal pro Welle stehst du mit halbem Leben wieder auf', max: 1 },
  { name: 'Dash-Stoß', text: 'Dein Dash verletzt Zombies und schleudert sie weg', max: 4 },
  { name: 'Mehr Energie', text: 'Energie für den Dash lädt von selbst nach', max: 3 },
  { name: 'Drohne', text: 'Eine Drohne schießt für dich auf den nächsten Zombie', max: 4 },
];
export const U = { DAMAGE: 0, RATE: 1, RELOAD: 2, MAG: 3, HP: 4, SPEED: 5, HEAD: 6, CHAIN: 7, BLAST: 8, FROST: 9, BURN: 10, PIERCE: 11, LEECH: 12, CRIT: 13, SECOND: 14, DASH: 15, ENERGY: 16, DRONE: 17 } as const;
/** Karten ab dieser Nummer sind eine neue Zweitwaffe */
export const GUN_CARD = 100;
const GUN_CARDS = [20, 21, 22, 23, 24, 25, 16, 18, 7, 10, 12, 17];
export const cardOf = (c: number) => (c >= GUN_CARD ? { name: WEAPONS[c - GUN_CARD].name, text: `Neue Zweitwaffe. ${WEAPONS[c - GUN_CARD].hint}`, gun: true } : { name: UPGRADES[c].name, text: UPGRADES[c].text, gun: false });

/** Was ein Spieler in diesem Durchlauf gesammelt hat */
export interface Run { lv: number[]; offer: number[] | null; due: number; second: boolean; drone: number }
export const newRun = (): Run => ({ lv: UPGRADES.map(() => 0), offer: null, due: 0, second: false, drone: 0 });
const perksOf = (lv: number[]): Perks => ({ speed: 1 + lv[U.SPEED] * 0.07, rate: 1 + lv[U.RATE] * 0.15, reload: 1 + lv[U.RELOAD] * 0.3, mag: 1 + lv[U.MAG] * 0.4 });

// ---- Wege: alle laufen demselben Feld nach, statt dass jeder einzeln sucht ----

/** Rechnet von den Spielern aus rückwärts durch das Wegenetz: jeder Knoten kennt danach den nächsten Schritt zum nächsten Spieler. */
export class Flow {
  next: Int32Array; cost: Float32Array;
  private start: Int32Array; private to: Int32Array; private w: Float32Array; private heap: Int32Array; private pos: Int32Array; private size = 0;
  constructor(private nav: Nav) {
    const n = nav.nodes.length, count = new Int32Array(n + 1); let m = 0;
    for (const a of nav.nodes) for (const l of a.links) { count[l.to + 1]++; m++; }
    for (let i = 0; i < n; i++) count[i + 1] += count[i];
    this.start = count; this.to = new Int32Array(m); this.w = new Float32Array(m); const at = count.slice();
    nav.nodes.forEach((a, i) => { for (const l of a.links) { const k = at[l.to]++; this.to[k] = i; this.w[k] = l.cost; } });
    this.next = new Int32Array(n).fill(-1); this.cost = new Float32Array(n).fill(Infinity); this.heap = new Int32Array(n); this.pos = new Int32Array(n);
  }
  update(goals: number[]) {
    const { cost, next, heap, pos } = this; cost.fill(Infinity); next.fill(-1); pos.fill(-1); this.size = 0;
    for (const g of goals) if (g >= 0 && cost[g] !== 0) { cost[g] = 0; this.up(g); }
    while (this.size) {
      const c = heap[0], last = heap[--this.size]; pos[c] = -2; if (this.size) { heap[0] = last; pos[last] = 0; this.down(0); }
      for (let k = this.start[c]; k < this.start[c + 1]; k++) { const o = this.to[k], d = cost[c] + this.w[k]; if (d < cost[o]) { cost[o] = d; next[o] = c; this.up(o); } }
    }
  }
  private up(n: number) {
    const { heap, pos, cost } = this; let i = pos[n]; if (i < 0) i = this.size++;
    while (i > 0) { const p = (i - 1) >> 1; if (cost[heap[p]] <= cost[n]) break; heap[i] = heap[p]; pos[heap[i]] = i; i = p; }
    heap[i] = n; pos[n] = i;
  }
  private down(i: number) {
    const { heap, pos, cost } = this, n = heap[i];
    for (;;) { let c = i * 2 + 1; if (c >= this.size) break; if (c + 1 < this.size && cost[heap[c + 1]] < cost[heap[c]]) c++; if (cost[heap[c]] >= cost[n]) break; heap[i] = heap[c]; pos[heap[i]] = i; i = c; }
    heap[i] = n; pos[n] = i;
  }
  jump(from: number) { return from >= 0 && this.nav.nodes[from].links.some((l) => l.jump && l.to === this.next[from]); }
}

// ---- Der Modus ----

const BREAK = 25, FIRST = 20;
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Wellen, Zombies und Upgrades. Läuft nur auf dem Server und benutzt die Simulation des Raums. */
export class Horde {
  wave = 0; pause = FIRST;
  private todo: number[] = []; private spawnT = 0; private flow: Flow; private flowT = 0; private mobs: Player[] = []; private busy = false;
  private hp = 1; private dmg = 1; private quick = 1;

  constructor(private room: Room, private nav: Nav, private rnd: () => number, private skill: number) { this.flow = new Flow(nav); }

  get left() { return this.todo.length + this.mobs.filter((m) => m.alive).length; }
  private people() { return [...this.room.players.values()].filter((p) => !p.mob); }

  /** Jemand steigt ein. Wer später kommt, darf die verpassten Upgrades nachholen */
  enter(p: Player) { p.run = newRun(); p.perks = NO_PERKS; p.maxHp = 100; p.side = -1; p.run.due = Math.min(8, Math.max(1, this.wave)); this.deal(p); }

  /** Zurück nach einem Abbruch: mit allem, was man schon hatte */
  resume(p: Player, run: Run, side: number) { p.run = run; p.side = side; p.perks = perksOf(run.lv); p.maxHp = 100 + run.lv[U.HP] * 25; this.deal(p); }
  /** Gespeicherten Durchlauf fortsetzen: diese Welle ist geschafft */
  jump(wave: number) { this.wave = Math.max(0, wave); this.pause = 12; }

  // ---- Upgrades ----

  private deal(p: Player) {
    const r = p.run!; if (r.offer || r.due <= 0) { this.tell(p); return; }
    r.due--;
    const pool = UPGRADES.map((_, i) => i).filter((i) => r.lv[i] < UPGRADES[i].max), out: number[] = [];
    while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(this.rnd() * pool.length), 1)[0]);
    // Nach einem Boss gibt es immer eine Waffe zur Wahl, sonst ab und zu
    if (this.wave % 5 === 0 && this.wave > 0 || this.rnd() < 0.3) { const g = GUN_CARDS.filter((w) => !p.gun.weapons.includes(w)); out[Math.floor(this.rnd() * out.length)] = GUN_CARD + g[Math.floor(this.rnd() * g.length)]; }
    r.offer = out; this.tell(p);
  }

  pick(p: Player, i: number) {
    const r = p.run, c = r?.offer?.[i]; if (!r || c === undefined) return;
    r.offer = null;
    if (c >= GUN_CARD) { p.side = c - GUN_CARD; p.gun.weapons[1] = p.side; p.gun.ammo[1] = magOf(WEAPONS[p.side], p.perks); if (p.gun.slot === 1) { p.gun.reload = 0; p.gun.burst = 0; p.gun.cooldown = 0.3; } }
    else {
      r.lv[c]++; p.perks = perksOf(r.lv);
      if (c === U.HP) { p.maxHp = 100 + r.lv[U.HP] * 25; if (p.alive) p.hp += 25; }
      if (c === U.MAG) p.gun.weapons.forEach((w, k) => { if (w >= 0) p.gun.ammo[k] = magOf(WEAPONS[w], p.perks); });
    }
    this.deal(p);
  }

  private tell(p: Player) { const r = p.run!; this.room.msg(p, { t: 'perks', k: p.perks, maxHp: p.maxHp, lv: r.lv, offer: r.offer, more: r.due }); }

  // ---- Ablauf ----

  step(dt: number) {
    const room = this.room, folk = this.people(), alive = folk.filter((p) => p.alive);
    for (const m of this.mobs) if (!m.alive && m.respawn <= 0) { room.players.delete(m.id); room.touch(); }
    this.mobs = this.mobs.filter((m) => room.players.get(m.id) === m);
    if (!folk.length) return;
    if (!alive.length && this.pause <= 0) { room.finish(`Welle ${this.wave} erreicht`); return; }
    this.flowT -= dt; if (this.flowT <= 0 && alive.length) { this.flowT = 0.35; this.flow.update(alive.map((p) => this.nav.nearest(p.move.x, p.move.y, p.move.z))); }
    if (this.pause > 0) {
      if (folk.every((p) => !p.run!.offer && p.run!.due <= 0)) this.pause = Math.min(this.pause, 3);
      if ((this.pause -= dt) <= 0) this.start(folk);
    } else {
      this.spawnT -= dt; const now = this.mobs.reduce((n, m) => n + (m.alive ? 1 : 0), 0), cap = Math.min(ALIVE, 6 + this.wave * 1.5 + (folk.length - 1) * 3);
      if (this.todo.length && this.spawnT <= 0 && now < cap) { this.spawnT = Math.max(0.25, 1.1 - this.wave * 0.07); this.raise(this.todo.pop()!, alive); }
      else if (!this.todo.length && now === 0) this.rest(folk);
    }
    for (const m of this.mobs) if (m.alive && m.mob!.burn) this.smoulder(m, dt);
    for (const p of alive) this.help(p, dt);
  }

  private start(folk: Player[]) {
    this.pause = 0; const n = ++this.wave, crew = folk.length, s = this.skill;
    // Wer sich nicht entschieden hat, bekommt die erste Karte
    for (const p of folk) for (let i = 0; i < 12 && p.run!.offer; i++) this.pick(p, 0);
    this.hp = (1 + 0.11 * (n - 1)) * 1.06 ** Math.max(0, n - 10) * (0.65 + 0.7 * s); this.dmg = 0.55 + 0.8 * s + 0.025 * n; this.quick = 1 + Math.min(0.25, n * 0.012);
    const boss = n % 5 === 0 ? 1 + Math.floor(n / 15) : 0, size = Math.min(100, Math.round((5 + 2.4 * n) * (0.75 + 0.5 * s) * (1 + 0.6 * (crew - 1)) * (boss ? 0.6 : 1)));
    const pool = KINDS.map((k, i) => [i, n >= k.from ? k.often(n) : 0] as const), sum = pool.reduce((a, [, w]) => a + w, 0);
    this.todo = Array.from({ length: size }, () => { let x = this.rnd() * sum; for (const [i, w] of pool) if ((x -= w) < 0) return i; return RUNNER; });
    for (let i = 0; i < boss; i++) this.todo.splice(Math.floor(this.todo.length * 0.6), 0, BOSS);
    this.spawnT = 0.5; this.room.news(boss ? 'boss' : 'wave', 0, n);
  }

  /** Welle geschafft: alle heilen, Tote stehen auf, neue Karten */
  private rest(folk: Player[]) {
    this.pause = BREAK; this.room.news('rest', 0, this.wave);
    for (const p of folk) {
      p.run!.second = false; p.run!.due++;
      if (!p.alive) this.room.spawn(p); p.hp = p.maxHp;
      p.gun.weapons.forEach((w, k) => { if (w >= 0) p.gun.ammo[k] = magOf(WEAPONS[w], p.perks); });
      this.deal(p);
    }
  }

  private place(alive: Player[]): { x: number; y: number; z: number } {
    const { nodes, main } = this.nav, w = this.room.world; let best = nodes[main[0]], bs = -Infinity;
    for (let i = 0; i < 26; i++) {
      const k = main[Math.floor(this.rnd() * main.length)], n = nodes[k], c = this.flow.cost[k]; if (!Number.isFinite(c)) continue;
      let near = Infinity, seen = 0; for (const p of alive) { near = Math.min(near, Math.hypot(p.move.x - n.x, p.move.z - n.z)); if (w.sees(p.move.x, p.move.y + EYE, p.move.z, n.x, n.y + 1.4, n.z)) seen = 1; }
      const s = -Math.abs(c - 26) - seen * 14 - (near < 12 ? (12 - near) * 9 : 0) + this.rnd() * 9; if (s > bs) { bs = s; best = n; }
    }
    return best;
  }

  private raise(kind: number, alive: Player[]) {
    const k = KINDS[kind], at = this.place(alive), crew = kind === BOSS ? 1 + 0.7 * (this.people().length - 1) : 1, max = k.hp * this.hp * crew;
    const mob: Mob = { kind, max, speed: k.speed * this.quick * (0.92 + this.rnd() * 0.16), pace: 1, target: null, sees: false, look: 0, wind: 0, cool: 0.4, stomp: false, stompT: 5, node: -1, from: -1, re: 0, stuck: 0, lx: at.x, lz: at.z, lt: 0, veer: 0, burn: null, burnT: 0 };
    this.mobs.push(this.room.addMob(k.name, mob, k.colors[Math.floor(this.rnd() * k.colors.length)], at.x, at.y, at.z));
  }

  // ---- Was die Upgrades im Kampf tun ----

  /** Schaden an einem Zombie: hier wirken die Upgrades des Schützen. Gibt den fertigen Schaden zurück */
  boost(o: Player, by: Player, d: number, head: boolean, x: number, y: number, z: number): number {
    const lv = by.run?.lv; if (!lv || this.busy) return d;
    d *= 1 + lv[U.DAMAGE] * 0.25; if (head) d *= 1 + lv[U.HEAD] * 0.4;
    if (lv[U.CRIT] && this.rnd() < lv[U.CRIT] * 0.08) d *= 3;
    if (lv[U.FROST]) o.move.slow = Math.max(o.move.slow, lv[U.FROST]);
    if (lv[U.BURN]) { const b = o.mob!.burn; o.mob!.burn = { by, dps: Math.max(b?.dps ?? 0, d * 0.12 * lv[U.BURN]), t: 3 }; }
    if (lv[U.CHAIN] && this.rnd() < lv[U.CHAIN] / 8) this.quietly(() => this.room.arc(o, by, d * 0.6, { n: 2, r: 7, k: 0.75 }, 20, [x, y, z]));
    return d;
  }
  /** Folgeschäden sollen nicht selbst wieder Upgrades auslösen */
  private quietly(f: () => void) { const was = this.busy; this.busy = true; f(); this.busy = was; }

  hurtBy(by: Player) { return by.mob ? this.dmg : 1; }

  /** Würde diesen Spieler umwerfen. true = die zweite Chance hat gegriffen */
  saved(p: Player): boolean {
    const r = p.run; if (!r?.lv[U.SECOND] || r.second) return false;
    r.second = true; p.hp = p.maxHp / 2; p.shield = 1.5; this.room.news('second', p.id); this.shove(p, 6, 13, 0); return true;
  }

  died(o: Player, by: Player | null) {
    const m = o.mob!, { x, y, z } = o.move; o.respawn = 0.35;
    if (m.kind === BOMBER && by) this.blast(x, y + 0.8, z, 3.6, 70 * this.hp, by, o, false);
    const lv = by?.run?.lv; if (!lv || !by!.alive) return;
    if (lv[U.LEECH]) by!.hp = Math.min(by!.maxHp, by!.hp + lv[U.LEECH] * 3);
    if (lv[U.BLAST] && m.kind !== BOMBER && this.rnd() < lv[U.BLAST] * 0.25) this.blast(x, y + 0.8, z, 3.4, Math.min(m.max, 400 * this.hp) * 0.7, by, o, false);
  }

  /** Explosion: gegen Zombies (wenn ein Spieler sie ausgelöst hat) oder gegen Spieler */
  private blast(x: number, y: number, z: number, r: number, d: number, by: Player | null, from: Player, folk: boolean) {
    this.room.emit({ e: 'boom', w: 4, r, x: r2(x), y: r2(y), z: r2(z), by: by?.id ?? from.id });
    this.quietly(() => { for (const o of [...this.room.players.values()]) {
      if (o === from || !o.alive || !!o.mob === folk) continue;
      const dx = o.move.x - x, dy = o.move.y + 0.9 - y, dz = o.move.z - z, l = Math.hypot(dx, dy, dz); if (l > r + 0.4 || !this.room.world.sees(x, y, z, o.move.x, o.move.y + 0.9, o.move.z)) continue;
      const k = 1 - Math.min(1, l / r) * 0.6, h = this.room.heft(o); o.move.vx += dx / (l || 1) * 8 * k * h; o.move.vz += dz / (l || 1) * 8 * k * h; if (h) { o.move.vy = Math.max(o.move.vy, 5 * k * h); o.move.grounded = false; }
      this.room.damage(o, by ?? from, d * k, -1, false, o.move.x, o.move.y + 0.9, o.move.z);
    } });
  }

  private shove(p: Player, r: number, power: number, d: number) {
    const m = p.move; this.room.emit({ e: 'stomp', x: r2(m.x), y: r2(m.y), z: r2(m.z), r });
    this.quietly(() => { for (const o of this.mobs) {
      const dx = o.move.x - m.x, dz = o.move.z - m.z, l = Math.hypot(dx, dz); if (!o.alive || l > r || Math.abs(o.move.y - m.y) > 2.5) continue;
      const h = this.room.heft(o); o.move.vx += dx / (l || 1) * power * h; o.move.vz += dz / (l || 1) * power * h; if (h) { o.move.vy = Math.max(o.move.vy, 4 * h); o.move.grounded = false; } if (d) this.room.damage(o, p, d, -1, false, o.move.x, o.move.y + 1, o.move.z);
    } });
  }

  dashed(p: Player) { const l = p.run?.lv[U.DASH] ?? 0; if (l) this.shove(p, 2.6 + l * 0.4, 11, 35 * l * this.hp); }

  private smoulder(o: Player, dt: number) {
    const m = o.mob!, b = m.burn!; b.t -= dt; m.burnT += dt; if (b.t <= 0) m.burn = null; if (m.burnT < 0.5) return;
    m.burnT = 0; this.quietly(() => this.room.damage(o, b.by, b.dps * 0.5, -1, false, o.move.x, o.move.y + 1.2, o.move.z));
  }

  /** Energie und Drohne, einmal pro Tick und Spieler */
  private help(p: Player, dt: number) {
    const r = p.run!, lv = r.lv; if (lv[U.ENERGY]) p.move.spring = Math.min(1, p.move.spring + lv[U.ENERGY] * 0.09 * dt);
    const l = lv[U.DRONE]; if (!l || (r.drone -= dt) > 0) return;
    const [x, y, z] = [p.move.x, p.move.y + 2.1, p.move.z]; let best: Player | null = null, bd = 20;
    for (const o of this.mobs) if (o.alive) { const d = Math.hypot(o.move.x - x, o.move.y + 1 - y, o.move.z - z); if (d < bd && this.room.world.sees(x, y, z, o.move.x, o.move.y + 1.1, o.move.z)) { bd = d; best = o; } }
    r.drone = best ? 1.3 / (1 + (l - 1) * 0.45) : 0.25; if (!best) return;
    const m = best.move; this.room.emit({ e: 'arc', p: [x, y, z, m.x, m.y + 1.1, m.z].map(r2) }); this.quietly(() => this.room.damage(best!, p, (22 + l * 8) * this.hp * (1 + lv[U.DAMAGE] * 0.25), -1, false, m.x, m.y + 1.1, m.z));
  }

  // ---- Zombies steuern ----

  /** Eingabe eines Zombies für diesen Tick */
  think(p: Player): Cmd {
    const dt = 1 / SERVER_HZ, b = p.mob!, m = p.move, k = KINDS[b.kind], room = this.room, w = room.world, nodes = this.nav.nodes;
    const c: Cmd = { seq: 0, buttons: 0, yaw: p.yaw, pitch: 0, slot: 0, viewTick: 0 };
    b.cool -= dt; b.re -= dt; b.look -= dt; b.veer = Math.abs(b.veer) < 0.05 ? 0 : b.veer * 0.94;
    if (b.look <= 0 || !b.target?.alive) {
      b.look = 0.25 + this.rnd() * 0.15; let bd = Infinity; b.target = null;
      for (const o of room.players.values()) if (!o.mob && o.alive) { const d = Math.hypot(o.move.x - m.x, (o.move.y - m.y) * 2, o.move.z - m.z); if (d < bd) { bd = d; b.target = o; } }
      b.sees = !!b.target && w.sees(m.x, m.y + EYE, m.z, b.target.move.x, b.target.move.y + 1.2, b.target.move.z);
    }
    const t = b.target; if (!t) { b.wind = 0; return c; }
    const tx = t.move.x - m.x, ty = t.move.y - m.y, tz = t.move.z - m.z, d = Math.hypot(tx, tz), face = Math.atan2(-tx, -tz), boss = b.kind === BOSS, close = 0.62 * (1 + k.scale);

    // Ausholen, dann zuschlagen
    if (boss) b.stompT -= dt;
    if (b.wind > 0) {
      b.wind -= dt; c.buttons |= Btn.AIM; c.yaw = face; b.pace = b.stomp || b.kind === BRUTE || b.kind === SPITTER ? 0.05 : 0.5;
      if (b.wind <= 0) this.strike(p, t, d, ty); else if (d > close) c.buttons |= Btn.F;
      return c;
    }
    b.pace = 1; b.stomp = false;
    if (b.cool <= 0 && b.sees) {
      if (boss && b.stompT <= 0 && d < STOMP_R + 1 && m.grounded) { b.stomp = true; b.wind = 1; }
      else if (d < k.reach && (b.kind === SPITTER || Math.abs(ty) < 1.9)) b.wind = k.wind;
    }
    if (b.kind === SPITTER && b.sees && d < 13) { c.yaw = face; return c; }

    // Richtung: nah und mit freiem Blick direkt, sonst dem Feld nach
    let gx = tx, gz = tz, jump = false;
    const own = b.re <= 0 || b.node < 0 ? this.nav.nearest(m.x, m.y, m.z) : -1;
    if (own >= 0) { b.re = 0.8; const n = nodes[own]; if (Math.hypot(n.x - m.x, n.z - m.z) < 1.3 && this.flow.next[own] >= 0) { b.from = own; b.node = this.flow.next[own]; } else { b.from = -1; b.node = own; } }
    const direct = b.sees && Math.abs(ty) < 0.8 && d < 14 && (b.node < 0 || this.flow.cost[b.node] < d * 1.25 + 2.5);
    if (!direct && b.node >= 0) {
      let n = nodes[b.node];
      for (let i = 0; i < 3 && Math.hypot(n.x - m.x, n.z - m.z) < 0.7 && Math.abs(n.y - m.y) < 1.2 && this.flow.next[b.node] >= 0; i++) { b.from = b.node; b.node = this.flow.next[b.node]; n = nodes[b.node]; b.re = 0.8; }
      if (this.flow.cost[b.node] > 0.5) { gx = n.x - m.x; gz = n.z - m.z; }
      if (m.grounded && n.y > m.y + 0.5 && Math.hypot(gx, gz) < 1.9 && this.flow.jump(b.from)) jump = true;
      // Lücke voraus: drüberspringen statt reinfallen
      const l = Math.hypot(gx, gz) || 1; if (m.grounded && n.y > m.y - 0.8 && w.floor(m.x + gx / l * 0.9, m.y + 0.5, m.z + gz / l * 0.9) < m.y - 1.6) jump = true;
    }
    let l = Math.hypot(gx, gz) || 1; gx /= l; gz /= l;
    // Abstand voneinander, damit sie nicht zu einem Knäuel werden
    for (const o of this.mobs) if (o !== p && o.alive) { const x = m.x - o.move.x, z = m.z - o.move.z, q = Math.hypot(x, z), r = 0.55 * (k.scale + KINDS[o.mob!.kind].scale); if (q < r && Math.abs(o.move.y - m.y) < 1.5) { const f = (1 - q / r) * 1.1 / (q || 1); gx += (q ? x : 0.1) * f; gz += z * f; } }
    c.yaw = Math.atan2(-gx, -gz) + b.veer;
    // Nicht in den Spieler hineinlaufen, sonst steht einem der Kopf in der Kamera
    if (d < close * 0.8 && Math.abs(ty) < 1.9) { c.yaw = face; c.buttons |= Btn.B; } else if (d > close || !b.sees) c.buttons |= Btn.F;

    // Festgefahren: springen, ausweichen, zur Not hochspringen oder woanders neu auftauchen
    if ((b.lt += dt) > 0.7) {
      const moved = Math.hypot(m.x - b.lx, m.z - b.lz); b.lx = m.x; b.lz = m.z; b.lt = 0;
      b.stuck = moved < 0.5 && !(b.sees && d < k.reach && Math.abs(ty) < 1.9) && m.slow <= 0 ? b.stuck + 1 : 0;
      if (b.stuck) { jump = m.grounded; b.veer = (this.rnd() - 0.5) * 2.4; b.re = 0; }
      if (b.stuck > 1 && ty > 1.2 && ty < 9 && d < 8 && m.grounded) { const up = Math.sqrt(46 * (ty + 0.9)), air = up / 23 + 0.25; m.vy = up; m.vx = tx / air; m.vz = tz / air; m.grounded = false; b.stuck = 0; jump = false; }
      else if (b.stuck > 6) { b.stuck = 0; if (!b.sees) this.move(p); }
    }
    if (jump) c.buttons |= Btn.JUMP;
    return c;
  }

  /** Neu auftauchen, ohne dass es als erledigt zählt */
  move(p: Player) { const at = this.place(this.people().filter((q) => q.alive)); Object.assign(p.move, { x: at.x, y: at.y, z: at.z, vx: 0, vy: 0, vz: 0, grounded: true }); p.mob!.node = -1; p.hist = []; this.room.emit({ e: 'rise', x: r2(at.x), y: r2(at.y), z: r2(at.z), r: scaleOf(p.look) }); }

  private strike(p: Player, t: Player, d: number, ty: number) {
    const b = p.mob!, k = KINDS[b.kind], m = p.move, room = this.room; b.cool = k.cool;
    if (b.stomp) {
      b.stomp = false; b.stompT = 6; room.emit({ e: 'stomp', x: r2(m.x), y: r2(m.y), z: r2(m.z), r: STOMP_R });
      // Wer in der Luft ist, dem passiert nichts
      for (const o of this.people()) if (o.alive && o.move.grounded && Math.abs(o.move.y - m.y) < 1.6 && Math.hypot(o.move.x - m.x, o.move.z - m.z) < STOMP_R) { o.move.vy = 7; o.move.grounded = false; room.damage(o, p, 26, -1, false, o.move.x, o.move.y + 1, o.move.z); }
      return;
    }
    if (b.kind === BOMBER) { this.blast(m.x, m.y + 0.9, m.z, 3.6, k.damage, null, p, true); room.kill(p, null, -1, false); return; }
    if (b.kind === SPITTER) {
      const pr = WEAPONS[ACID].proj!, x = t.move.x - m.x, z = t.move.z - m.z, T = clamp(d / pr.speed, 0.25, 1.3), oy = m.y + 1.5;
      room.launch(p, ACID, m.x, oy, m.z, (x + t.move.vx * T * 0.6) / T, (t.move.y + 0.5 - oy) / T + pr.grav * T / 2, (z + t.move.vz * T * 0.6) / T); return;
    }
    if (d > k.reach + 0.5 || Math.abs(ty) > heightOf(m) + 0.5) return;
    const push = b.kind === BRUTE || b.kind === BOSS ? 10 : 2.5; t.move.vx += (t.move.x - m.x) / (d || 1) * push; t.move.vz += (t.move.z - m.z) / (d || 1) * push; if (push > 5) { t.move.vy = Math.max(t.move.vy, 4); t.move.grounded = false; }
    room.damage(t, p, k.damage, -1, false, t.move.x, t.move.y + 1.2, t.move.z);
  }

  /** Startwaffe mit allem, was man schon hat */
  arm(p: Player) { const g = newGun(p.primary, p.side >= 0 ? p.side : undefined); g.weapons.forEach((w, k) => { g.ammo[k] = magOf(WEAPONS[w], p.perks); }); return g; }
  moved(p: Player) { if (p.move.fx & Fx.DASH) this.dashed(p); }
}
