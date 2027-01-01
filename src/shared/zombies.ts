import { Btn, EYE, HEIGHT, SERVER_HZ, type Cmd } from './constants';
import type { Solid } from './collision';
import { sizeOf } from './looks';
import { Call, isMission, Mission } from './koop';
import { clamp } from './math';
import { Fx, heightOf } from './movement';
import type { Nav } from './nav';
import type { Player, Room } from './room';
import type { Aura } from './protocol';
import { Story } from './story';
import { held, magOf, newGun, NO_PERKS, topUp, WEAPONS, type Perks } from './weapons';

// ---- Gegner ----

export interface Kind { name: string; hp: number; /** Anteil vom Lauftempo der Spieler */ speed: number; damage: number; scale: number; reach: number; /** Sekunden vom Ausholen bis zum Schlag */ wind: number; cool: number; /** ab welcher Welle und wie häufig */ from: number; often: (wave: number) => number; colors: number[]; /** so viele kommen auf einmal */ pack?: number; /** Abstand, den er zum Spieler hält */ keep?: number; /** Mehrzahl, wenn nur diese Sorte kommt */ many?: string; /** wirft einen beim Schlag um */ heavy?: boolean; /** Ansage. Wer eine hat, ist ein Boss */ boss?: string }
export const RUNNER = 0, SPRINTER = 1, BRUTE = 2, SPITTER = 3, BOMBER = 4, BOSS = 5, IMP = 6, LEAPER = 7, GUARD = 8, HEALER = 9, SCREAMER = 10, SPLITTER = 11, BLINKER = 12, FROST = 13, QUEEN = 14, FOREMAN = 15;
export const KINDS: Kind[] = [
  { name: 'Läufer', hp: 55, speed: 0.5, damage: 12, scale: 1, reach: 1.8, wind: 0.38, cool: 0.7, from: 1, often: () => 10, colors: [0x7da05a, 0x8fa86a] },
  { name: 'Sprinter', hp: 36, speed: 0.84, damage: 9, scale: 0.92, reach: 1.7, wind: 0.26, cool: 0.55, from: 2, often: (w) => 3 + w * 0.4, colors: [0xa8b08c, 0x9aa67a] },
  { name: 'Brocken', hp: 300, speed: 0.4, damage: 30, scale: 1.35, reach: 2.5, wind: 0.65, cool: 0.9, from: 6, often: (w) => 1 + w * 0.12, colors: [0x5f7f4c, 0x6b8a50], heavy: true },
  { name: 'Spucker', hp: 60, speed: 0.48, damage: 16, scale: 1, reach: 22, wind: 0.6, cool: 2.4, keep: 13, from: 4, often: () => 2.5, colors: [0xb3c04a, 0xa5b83c] },
  { name: 'Platzer', hp: 45, speed: 0.7, damage: 40, scale: 1.12, reach: 2.2, wind: 0.6, cool: 1, from: 3, often: () => 2.5, colors: [0xc98a4a, 0xb87a44] },
  { name: 'Koloss', hp: 1300, speed: 0.52, damage: 36, scale: 1.9, reach: 3.4, wind: 0.6, cool: 1, from: 99, often: () => 0, colors: [0x4f7a5c, 0x6a5f86], heavy: true, boss: 'Der Koloss kommt' },
  { name: 'Winzling', hp: 16, speed: 0.7, damage: 5, scale: 0.6, reach: 1.5, wind: 0.24, cool: 0.6, from: 4, often: () => 1.4, colors: [0xb98f7c], many: 'Winzlinge', pack: 3 },
  { name: 'Springer', hp: 50, speed: 0.58, damage: 14, scale: 0.95, reach: 1.8, wind: 0.34, cool: 0.7, from: 7, often: () => 2.2, colors: [0x7f8fb0] },
  { name: 'Schildträger', hp: 95, speed: 0.44, damage: 16, scale: 1.08, reach: 2, wind: 0.45, cool: 0.8, from: 9, often: () => 1.8, colors: [0x8a9474] },
  { name: 'Heiler', hp: 70, speed: 0.5, damage: 8, scale: 1.05, reach: 1.7, wind: 0.4, cool: 0.9, from: 8, often: () => 0.9, colors: [0xcfd8c0], keep: 11 },
  { name: 'Schreier', hp: 60, speed: 0.55, damage: 9, scale: 1.05, reach: 1.7, wind: 0.4, cool: 0.8, from: 11, often: () => 1, colors: [0xb5a3a8], keep: 9 },
  { name: 'Teiler', hp: 120, speed: 0.42, damage: 16, scale: 1.15, reach: 2, wind: 0.45, cool: 0.8, from: 6, often: () => 1.6, colors: [0xb5707f] },
  { name: 'Teleporter', hp: 55, speed: 0.5, damage: 13, scale: 1, reach: 1.8, wind: 0.36, cool: 0.7, from: 12, often: () => 1.6, colors: [0x7a5fa8], many: 'Teleporter' },
  { name: 'Eiszombie', hp: 85, speed: 0.46, damage: 12, scale: 1.05, reach: 1.9, wind: 0.42, cool: 0.8, from: 10, often: () => 1.6, colors: [0x9fd0e0], many: 'Eiszombies' },
  { name: 'Königin', hp: 1150, speed: 0.42, damage: 30, scale: 1.75, reach: 3.1, wind: 0.6, cool: 1, from: 99, often: () => 0, colors: [0x8a4058], heavy: true, boss: 'Die Königin kommt' },
  // Endboss der Zombie-Story, seine Angriffe stehen in story.ts
  { name: 'Vorarbeiter', hp: 6500, speed: 0.5, damage: 34, scale: 2.5, reach: 4.3, wind: 0.6, cool: 1, from: 99, often: () => 0, colors: [0x8a7a5c], heavy: true, boss: 'Der Vorarbeiter kommt' },
];
/** Wellen, in denen nur eine Sorte kommt. Winzlinge und Sprinter gibt es schon früh */
const THEMED = [IMP, SPRINTER, LEAPER, SPLITTER, BLINKER, BOMBER, FROST];
/** Aussehen eines Zombies im Netz: MOB + Art */
export const MOB = 4096;
export const isMob = (look = 0) => (look & MOB) !== 0;
export const kindOf = (look: number) => KINDS[look & 15] ?? KINDS[RUNNER];
export const isBoss = (look = 0) => isMob(look) && !!kindOf(look).boss;
/** Bit im Aussehen: der Schild ist zerbrochen */
export const BROKEN = 16;
export const scaleOf = (look = 0) => (isMob(look) ? kindOf(look).scale : sizeOf(look));
/** Geschoss des Spuckers. Steht in der Waffenliste, ist aber nirgends wählbar */
export const ACID = 26;
const ALIVE = 22, STOMP_R = 7;

export interface Mob {
  kind: number; max: number; speed: number; pace: number; target: Player | null; sees: boolean; look: number;
  wind: number; cool: number; stomp: boolean; stompT: number;
  node: number; from: number; re: number; stuck: number; lx: number; lz: number; lt: number; veer: number;
  /** Brandmunition: wer, wie viel pro Sekunde, wie lange noch */
  burn: { by: Player; dps: number; t: number } | null; burnT: number;
  /** Besondere Fähigkeit: läuft gerade, Sekunden bis zur nächsten, im Sprung */
  trick: boolean; trickT: number; leap: boolean;
  /** Was der Schild noch aushält, und wie lange ein Schrei ihn noch antreibt */
  guard: number; rush: number;
}
export const newMob = (kind: number, max: number, speed: number, x: number, z: number): Mob => ({
  kind, max, speed, pace: 1, target: null, sees: false, look: 0, wind: 0, cool: 0.4, stomp: false, stompT: 5, node: -1, from: -1, re: 0, stuck: 0, lx: x, lz: z, lt: 0, veer: 0, burn: null, burnT: 0,
  trick: false, trickT: 1.5, leap: false, guard: kind === GUARD ? max * 1.6 : 0, rush: 0,
});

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
const GUN_CARDS = [20, 21, 22, 23, 24, 25, 16, 18, 7, 10, 12, 17, 28, 29, 31, 35, 36, 37, 38];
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
      for (let k = this.start[c]; k < this.start[c + 1]; k++) { const o = this.to[k]; if (this.nav.shut[o]) continue; const d = cost[c] + this.w[k]; if (d < cost[o]) { cost[o] = d; next[o] = c; this.up(o); } }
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
  private births: { kind: number; x: number; y: number; z: number }[] = []; private hp = 1; private dmg = 1; private quick = 1;

  /** Türen, Aufgaben und Endboss, nur in der Zombie-Story */ readonly story: Story | null; /** Auftrag mit Ziel: Generator, Roboter, Flucht, Bosse */ readonly mission: Mission | null; private road: Flow | null = null; private roadT = 0;

  constructor(private room: Room, private nav: Nav, private rnd: () => number, private skill: number) { this.flow = new Flow(nav); this.story = room.mode === 'story' ? new Story(room, this, room.map, rnd) : null; this.mission = isMission(room.mode) ? new Mission(room, this, nav, rnd) : null; if (this.mission?.decoy) this.road = new Flow(nav); }

  // ---- Was die Story dazu braucht ----
  /** Türen haben sich geändert: Wege neu sperren */
  reroute(l: Solid[]) { this.nav.close(l); this.flowT = this.roadT = 0; for (const m of this.mobs) m.mob!.re = 0; }
  get crowd() { return this.mobs.reduce((n, m) => n + (m.alive ? 1 : 0), 0); }
  /** Cheat: Pause abkürzen oder die Welle sofort schaffen */
  skip() { if (this.pause > 0) this.pause = 0.01; else if (!this.mission?.endless && !this.story?.fighting) this.clearAll(); }
  /** Karten außer der Reihe */
  gift(p: Player, n: number) { p.run!.due += n; this.deal(p); }
  /** Drei Zweitwaffen zur Wahl. false = er sucht gerade noch eine Karte aus */
  arsenal(p: Player): boolean { const r = p.run!; if (r.offer) return false; const g = GUN_CARDS.filter((w) => !p.gun.weapons.includes(w)); r.offer = [0, 1, 2].map(() => GUN_CARD + g.splice(Math.floor(this.rnd() * g.length), 1)[0]); this.tell(p); return true; }
  burst(x: number, y: number, z: number, r: number, d: number, from: Player | null) { this.blast(x, y, z, r, d, null, from, true); }
  /** Ab hier gibt es keine Wellen mehr. Wer schon da ist, bleibt */
  clearWave() { this.todo = []; this.births = []; this.pause = 0; }
  clearAll() { for (const m of this.mobs) if (m.alive) { m.alive = false; m.hp = 0; m.respawn = 0.35; this.room.emit({ e: 'kill', by: 0, id: m.id, w: -1, head: false, x: r2(m.move.x), y: r2(m.move.y), z: r2(m.move.z) }); } this.todo = []; this.births = []; }

  // ---- Was die Koop-Modi dazu brauchen ----
  /** Steht ein Zombie direkt an diesem Punkt? */
  around(p: { x: number; y: number; z: number }, r: number) { return this.mobs.some((m) => m.alive && Math.hypot(m.move.x - p.x, m.move.z - p.z) < r && Math.abs(m.move.y - p.y) < 2); }
  /** Werte neu ausrechnen, zum Beispiel weil jemand etwas Schweres trägt */
  refit(p: Player) { if (!p.run) return; p.perks = this.fit(p); this.tell(p); }
  private fit(p: Player): Perks { const k = perksOf(p.run!.lv); k.speed *= this.mission?.drag(p) ?? 1; return k; }
  /** Etappe geschafft, ohne dass die Zombies aufhören: Tote stehen auf, neue Karten, und es wird schwerer */
  stage() { this.scale(this.mission!.level(++this.wave)); for (const p of this.people()) { p.run!.second = false; p.run!.due++; if (!p.alive) this.room.spawn(p); p.hp = p.maxHp; topUp(p.gun, p.perks); this.deal(p); } this.room.touch(); }
  /** Nachschub ohne Ende */
  private drip(dt: number, alive: Player[], folk: number) {
    const n = this.mission!.level(this.wave), s = this.skill; if ((this.spawnT -= dt) > 0 || !alive.length || this.crowd >= Math.min(ALIVE, 4 + n * 0.9 + s * 4 + (folk - 1) * 3)) return;
    this.spawnT = Math.max(0.5, 2.3 - n * 0.14 - s * 0.6) / (folk > 1 ? 1 + 0.45 * (folk - 1) : 0.8) * (0.7 + this.rnd() * 0.6);
    const pool = KINDS.map((k) => (n >= k.from ? k.often(n) : 0)); let x = this.rnd() * pool.reduce((a, b) => a + b, 0), kind = RUNNER; for (let i = 0; i < pool.length; i++) if ((x -= pool[i]) < 0) { kind = i; break; } this.raise(kind, alive);
  }

  get left() { return this.todo.reduce((n, k) => n + (KINDS[k].pack ?? 1), 0) + this.births.length + this.mobs.filter((m) => m.alive).length; }
  people() { return [...this.room.players.values()].filter((p) => !p.mob); }

  /** Jemand steigt ein. Wer später kommt, darf die verpassten Upgrades nachholen */
  enter(p: Player) { p.run = newRun(); p.perks = NO_PERKS; p.maxHp = 100; p.side = -1; p.run.due = Math.min(8, Math.max(1, this.wave)) * (this.mission?.cards ?? 1); this.deal(p); }

  /** Zurück nach einem Abbruch: mit allem, was man schon hatte */
  resume(p: Player, run: Run, side: number) { p.run = run; p.side = side; p.perks = this.fit(p); p.maxHp = 100 + run.lv[U.HP] * 25; this.deal(p); }
  /** Gespeicherten Durchlauf fortsetzen: diese Welle ist geschafft */
  jump(wave: number) { this.wave = Math.max(0, wave); this.pause = 12; if (this.wave) this.scale(this.mission?.level(this.wave) ?? this.wave); }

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
    if (c >= GUN_CARD) { p.side = c - GUN_CARD; p.gun.weapons[1] = p.side; p.gun.kits[1] = p.kits[p.side] ?? 0; p.gun.ammo[1] = magOf(held(p.gun, 1), p.perks); if (p.gun.slot === 1) { p.gun.reload = 0; p.gun.burst = 0; p.gun.cooldown = 0.3; } }
    else {
      r.lv[c]++; p.perks = this.fit(p);
      if (c === U.HP) { p.maxHp = 100 + r.lv[U.HP] * 25; if (p.alive) p.hp += 25; }
      if (c === U.MAG) topUp(p.gun, p.perks);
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
    if (!alive.length && this.pause <= 0) { if (this.mission?.again()) return; room.finish(this.mission?.lost() ?? `Welle ${this.wave} erreicht`); return; }
    this.flowT -= dt; if (this.flowT <= 0 && alive.length) { this.flowT = 0.35; this.flow.update(alive.map((p) => this.nav.nearest(p.move.x, p.move.y, p.move.z))); }
    const goal = this.mission?.decoy?.move; if (goal && (this.roadT -= dt) <= 0) { this.roadT = this.mission!.endless ? 0.8 : 5; this.road!.update([this.nav.nearest(goal.x, goal.y, goal.z)]); }
    // Nachwuchs erst hier, damit ihn die Explosion, die ihn freisetzt, nicht gleich mit erwischt
    for (const b of this.births.splice(0)) this.put(b.kind, b);
    if (this.story) this.story.step(dt, alive);
    if (this.mission) { this.mission.step(dt, alive); if (room.over) return; }
    if (this.story?.fighting) { /* Endboss: keine Wellen mehr */ }
    else if (this.pause > 0) {
      if (folk.every((p) => !p.run!.offer && p.run!.due <= 0)) this.pause = Math.min(this.pause, 3);
      if ((this.pause -= dt) <= 0) this.start(folk);
    } else if (this.mission?.endless) this.drip(dt, alive, folk.length);
    else {
      this.spawnT -= dt; const now = this.mobs.reduce((n, m) => n + (m.alive ? 1 : 0), 0), cap = Math.min(ALIVE, 6 + this.wave * 1.5 + (folk.length - 1) * 3);
      if (this.todo.length && this.spawnT <= 0 && now < cap) { this.spawnT = Math.max(0.25, 1.1 - this.wave * 0.07); this.raise(this.todo.pop()!, alive); }
      else if (!this.todo.length && now === 0 && !this.mission?.cleared(this.wave)) this.rest(folk);
    }
    for (const m of this.mobs) if (m.alive && m.mob!.burn) this.smoulder(m, dt);
    for (const p of alive) this.help(p, dt);
  }

  /** So stark sind Zombies in Welle n */
  private scale(n: number) { const s = this.skill; this.hp = (1 + 0.11 * (n - 1)) * 1.06 ** Math.max(0, n - 10) * (0.65 + 0.7 * s); this.dmg = 0.55 + 0.8 * s + 0.025 * n; this.quick = 1 + Math.min(0.25, n * 0.012); }

  private start(folk: Player[]) {
    this.pause = 0; const n = ++this.wave, crew = folk.length, s = this.skill;
    // Wer sich nicht entschieden hat, bekommt die erste Karte
    for (const p of folk) for (let i = 0; i < 12 && p.run!.offer; i++) this.pick(p, 0);
    const plan = this.mission?.plan(n); this.scale(this.mission?.level(n) ?? n);
    if (this.mission?.endless) { this.todo = []; this.mission.begin(); return; }
    if (plan) { this.todo = plan; this.spawnT = 0.5; this.room.news('koop', n, Call.ROUND); return; }
    const boss = n % 5 === 0 && !this.story ? 1 + Math.floor(n / 15) : 0, size = Math.min(100, Math.round((5 + 2.4 * n) * (0.75 + 0.5 * s) * (1 + 0.6 * (crew - 1)) * (boss ? 0.6 : 1)));
    const only = n >= 8 && n % 5 === 3 ? THEMED[Math.floor(this.rnd() * THEMED.length)] : -1, pool = KINDS.map((k, i) => [i, only >= 0 ? (i === only ? 1 : 0) : n >= k.from ? k.often(n) : 0] as const), sum = pool.reduce((a, [, w]) => a + w, 0);
    this.todo = Array.from({ length: size }, () => { let x = this.rnd() * sum; for (const [i, w] of pool) if ((x -= w) < 0) return i; return RUNNER; });
    // Rudel zählen als mehrere, sonst wird die Welle zu voll
    if (only >= 0 && KINDS[only].pack) this.todo.length = Math.ceil(this.todo.length / 2);
    // Die Bosse wechseln sich ab, ab Welle 15 kommen beide
    const chief = n % 10 === 0 ? QUEEN : BOSS; for (let i = 0; i < boss; i++) this.todo.splice(Math.floor(this.todo.length * 0.6), 0, i % 2 ? BOSS + QUEEN - chief : chief);
    this.spawnT = 0.5; this.room.news(boss ? 'boss' : only >= 0 ? 'only' : 'wave', boss ? chief : Math.max(0, only), n);
  }

  /** Welle geschafft: alle heilen, Tote stehen auf, neue Karten */
  private rest(folk: Player[]) {
    this.pause = BREAK; this.room.news('rest', 0, this.wave); this.story?.rested();
    for (const p of folk) {
      p.run!.second = false; p.run!.due += this.mission?.cards ?? 1;
      if (!p.alive) this.room.spawn(p); p.hp = p.maxHp;
      topUp(p.gun, p.perks);
      this.deal(p);
    }
  }

  private place(alive: Player[]): { x: number; y: number; z: number } {
    const { nodes } = this.nav, w = this.room.world, all = this.nav.main, main = this.story ? all.filter((k) => Number.isFinite(this.flow.cost[k])) : all; if (!main.length) return this.room.map.spawns[Math.floor(this.rnd() * this.room.map.spawns.length)]; // Spieler steht irgendwo, wo keiner hinkommt
    let best = nodes[main[0]], bs = -Infinity;
    for (let i = 0; i < (this.room.map.big ? 60 : 26); i++) {
      const k = main[Math.floor(this.rnd() * main.length)], n = nodes[k], c = this.flow.cost[k]; if (!Number.isFinite(c)) continue;
      let near = Infinity, seen = 0; for (const p of alive) { near = Math.min(near, Math.hypot(p.move.x - n.x, p.move.z - n.z)); if (w.sees(p.move.x, p.move.y + EYE, p.move.z, n.x, n.y + 1.4, n.z)) seen = 1; }
      const s = -Math.abs(c - 26) - seen * 14 - (near < 12 ? (12 - near) * 9 : 0) + this.rnd() * 9; if (s > bs) { bs = s; best = n; }
    }
    return best;
  }

  raise(kind: number, alive: Player[]) {
    const at = this.place(alive), n = KINDS[kind].pack ?? 1, w = this.room.world;
    for (let i = 0; i < n; i++) this.put(kind, i ? this.beside(at, i * 2.1, 0.9, w) : at);
  }
  /** Freie Stelle neben einem Punkt, sonst der Punkt selbst */
  private beside(at: { x: number; y: number; z: number }, a: number, r: number, w = this.room.world) {
    const x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r, y = w.floor(x, at.y + 0.5, z); return Math.abs(y - at.y) < 0.6 && w.free(x, y + 0.02, z, HEIGHT) && w.sees(at.x, at.y + 0.6, at.z, x, y + 0.6, z) ? { x, y, z } : at;
  }
  put(kind: number, at: { x: number; y: number; z: number }): Player {
    const k = KINDS[kind], crew = k.boss ? (1 + 0.7 * (this.people().length - 1)) * (this.mission?.tough ?? 1) : 1;
    const p = this.room.addMob(k.name, newMob(kind, k.hp * this.hp * crew, k.speed * this.quick * (0.92 + this.rnd() * 0.16), at.x, at.z), k.colors[Math.floor(this.rnd() * k.colors.length)], at.x, at.y, at.z); this.mobs.push(p); return p;
  }

  // ---- Was die Upgrades im Kampf tun ----

  /** Schaden an einem Zombie: hier wirken die Upgrades des Schützen. Gibt den fertigen Schaden zurück */
  boost(o: Player, by: Player, d: number, head: boolean, x: number, y: number, z: number, w = -1): number {
    d = this.boosted(o, by, d, head, x, y, z, w); return o.mob!.kind === FOREMAN && this.story ? this.story.armor(o, d) : d;
  }
  private boosted(o: Player, by: Player, d: number, head: boolean, x: number, y: number, z: number, w: number): number {
    d = this.guard(o, by, d, head, w);
    const lv = by.run?.lv; if (!lv || this.busy) return d;
    d *= 1 + lv[U.DAMAGE] * 0.25; if (head) d *= 1 + lv[U.HEAD] * 0.4;
    if (lv[U.CRIT] && this.rnd() < lv[U.CRIT] * 0.08) d *= 3;
    if (lv[U.FROST]) o.move.slow = Math.max(o.move.slow, lv[U.FROST]);
    if (lv[U.BURN]) { const b = o.mob!.burn; o.mob!.burn = { by, dps: Math.max(b?.dps ?? 0, d * 0.12 * lv[U.BURN]), t: 3 }; }
    if (lv[U.CHAIN] && this.rnd() < lv[U.CHAIN] / 8) this.quietly(() => this.room.arc(o, by, d * 0.6, { n: 2, r: 7, k: 0.75 }, 20, [x, y, z]));
    return d;
  }
  /** Der Schild fängt Schüsse von vorn ab. Kopf, Rücken und alles, was explodiert, gehen daran vorbei */
  private guard(o: Player, by: Player, d: number, head: boolean, w: number) {
    const b = o.mob!; if (b.guard <= 0 || head || this.busy || w < 0 || WEAPONS[w]?.proj) return d;
    const dx = by.move.x - o.move.x, dz = by.move.z - o.move.z, l = Math.hypot(dx, dz) || 1; if ((-Math.sin(o.yaw) * dx - Math.cos(o.yaw) * dz) / l < 0.3) return d;
    b.guard -= d; if (b.guard <= 0) { o.look |= BROKEN; this.room.touch(); this.aura('break', o.move, 1); }
    return d * 0.1;
  }
  private aura(k: Aura, m: { x: number; y: number; z: number }, r: number) { this.room.emit({ e: 'aura', k, x: r2(m.x), y: r2(m.y), z: r2(m.z), r }); }
  /** Folgeschäden sollen nicht selbst wieder Upgrades auslösen */
  private quietly(f: () => void) { const was = this.busy; this.busy = true; f(); this.busy = was; }

  hurtBy(by: Player) { return by.mob ? this.dmg : 1; }

  /** Würde diesen Spieler umwerfen. true = die zweite Chance hat gegriffen */
  saved(p: Player): boolean {
    const r = p.run; if (!r?.lv[U.SECOND] || r.second) return false;
    r.second = true; p.hp = p.maxHp / 2; p.shield = 1.5; this.room.news('second', p.id); this.shove(p, 6, 13, 0); return true;
  }

  died(o: Player, by: Player | null, head = false) {
    const m = o.mob!, { x, y, z } = o.move; o.respawn = 0.35; if (this.story) { if (by && !by.mob) this.story.earn(m.kind, head); this.story.died(o); }
    if (m.kind === BOMBER && by) this.blast(x, y + 0.8, z, 3.6, 70 * this.hp, by, o, false);
    if (m.kind === SPLITTER) for (let i = 0; i < 3; i++) this.births.push({ kind: IMP, ...this.beside(o.move, i * 2.1 + 0.5, 0.8) });
    if (m.kind === FROST) { this.aura('frost', o.move, 3); for (const p of this.people()) if (p.alive && Math.hypot(p.move.x - x, p.move.y - y, p.move.z - z) < 3) p.move.slow = Math.max(p.move.slow, 1); }
    const lv = by?.run?.lv; if (!lv || !by!.alive) return;
    if (lv[U.LEECH]) by!.hp = Math.min(by!.maxHp, by!.hp + lv[U.LEECH] * 3);
    if (lv[U.BLAST] && m.kind !== BOMBER && this.rnd() < lv[U.BLAST] * 0.25) this.blast(x, y + 0.8, z, 3.4, Math.min(m.max, 400 * this.hp) * 0.7, by, o, false);
  }

  /** Explosion: gegen Zombies (wenn ein Spieler sie ausgelöst hat) oder gegen Spieler */
  private blast(x: number, y: number, z: number, r: number, d: number, by: Player | null, from: Player | null, folk: boolean) {
    this.room.emit({ e: 'boom', w: 4, r, x: r2(x), y: r2(y), z: r2(z), by: by?.id ?? from?.id ?? 0 });
    this.quietly(() => { for (const o of [...this.room.players.values()]) {
      if (o === from || !o.alive || !!o.mob === folk) continue;
      const dx = o.move.x - x, dy = o.move.y + 0.9 - y, dz = o.move.z - z, l = Math.hypot(dx, dy, dz); if (l > r + 0.4 || !this.room.world.sees(x, y, z, o.move.x, o.move.y + 0.9, o.move.z)) continue;
      const k = 1 - Math.min(1, l / r) * 0.6, h = this.room.heft(o); o.move.vx += dx / (l || 1) * 8 * k * h; o.move.vz += dz / (l || 1) * 8 * k * h; if (h) { o.move.vy = Math.max(o.move.vy, 5 * k * h); o.move.grounded = false; }
      this.room.damage(o, by ?? from ?? o, d * k, -1, false, o.move.x, o.move.y + 0.9, o.move.z);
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
      for (const o of room.players.values()) if (!o.mob && o.alive && !o.cheats?.ghost) { const d = Math.hypot(o.move.x - m.x, (o.move.y - m.y) * 2, o.move.z - m.z); if (d < bd) { bd = d; b.target = o; } }
      const core = this.mission?.decoy; if (core && this.mission!.wants(p, bd)) b.target = core;
      // Der Generator verdeckt seine eigene Mitte, deshalb zählt ein Punkt davor
      if (core && b.target === core) { const x = m.x - core.move.x, z = m.z - core.move.z, q = Math.max(1, Math.hypot(x, z)); b.sees = q < 2 || w.sees(m.x, m.y + EYE, m.z, core.move.x + x / q * 1.25, core.move.y + 1.2, core.move.z + z / q * 1.25); }
      else b.sees = !!b.target && w.sees(m.x, m.y + EYE, m.z, b.target.move.x, b.target.move.y + 1.2, b.target.move.z);
    }
    if (b.kind === FOREMAN && this.story?.drive(p, c, dt)) return c;
    const t = b.target; if (!t) { b.wind = 0; return c; }
    const tx = t.move.x - m.x, ty = t.move.y - m.y, tz = t.move.z - m.z, core = t === this.mission?.decoy, flow = core ? this.road! : this.flow, d = Math.max(0.01, Math.hypot(tx, tz) - (core ? 0.45 : 0)), face = Math.atan2(-tx, -tz), boss = b.kind === BOSS || b.kind === FOREMAN, keep = k.keep ?? 0, close = 0.62 * (1 + k.scale);

    // Ausholen, dann zuschlagen
    if (boss) b.stompT -= dt;
    b.trickT -= dt; b.rush = Math.max(0, b.rush - dt);
    // Mitten im Sprung: nur noch fliegen, beim Aufkommen gleich zuschlagen
    if (b.leap) { c.yaw = face; if (!m.grounded) return c; b.leap = false; b.cool = 0; }
    if (b.wind > 0) {
      b.wind -= dt; c.buttons |= Btn.AIM; c.yaw = face; b.pace = b.stomp || b.trick || b.kind === BRUTE || b.kind === SPITTER ? 0.05 : 0.5;
      if (b.wind <= 0) this.strike(p, t, d, ty); else if (d > close) c.buttons |= Btn.F;
      return c;
    }
    b.pace = b.rush > 0 ? 1.4 : 1; b.stomp = b.trick = false;
    if (b.trickT <= 0 && this.trick(p, t, d, ty)) return c;
    if (b.cool <= 0 && b.sees) {
      if (boss && b.stompT <= 0 && d < STOMP_R + 1 && m.grounded) { b.stomp = true; b.wind = 1; }
      else if (d < k.reach && (b.kind === SPITTER || Math.abs(ty) < 1.9)) b.wind = k.wind;
    }
    if (keep && b.sees && d < keep && d > k.reach + (b.kind === SPITTER ? -99 : 1.5)) { c.yaw = face; if (b.kind !== SPITTER && d < keep * 0.6) c.buttons |= Btn.B; return c; }

    // Richtung: nah und mit freiem Blick direkt, sonst dem Feld nach
    let gx = tx, gz = tz, jump = false;
    const own = b.re <= 0 || b.node < 0 ? this.nav.nearest(m.x, m.y, m.z) : -1;
    if (own >= 0) { b.re = 0.8; const n = nodes[own]; if (Math.hypot(n.x - m.x, n.z - m.z) < 1.3 && flow.next[own] >= 0) { b.from = own; b.node = flow.next[own]; } else { b.from = -1; b.node = own; } }
    const direct = b.sees && Math.abs(ty) < 0.8 && d < 14 && (b.node < 0 || flow.cost[b.node] < d * 1.25 + 2.5);
    if (!direct && b.node >= 0) {
      let n = nodes[b.node];
      for (let i = 0; i < 3 && Math.hypot(n.x - m.x, n.z - m.z) < 0.7 && Math.abs(n.y - m.y) < 1.2 && flow.next[b.node] >= 0; i++) { b.from = b.node; b.node = flow.next[b.node]; n = nodes[b.node]; b.re = 0.8; }
      if (flow.cost[b.node] > 0.5) { gx = n.x - m.x; gz = n.z - m.z; }
      if (m.grounded && n.y > m.y + 0.5 && Math.hypot(gx, gz) < 1.9 && flow.jump(b.from)) jump = true;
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

  /** Besondere Fähigkeiten. true = dieser Tick ist damit verbraucht */
  private trick(p: Player, t: Player, d: number, ty: number): boolean {
    const b = p.mob!, m = p.move, room = this.room, wind = (s: number) => { b.trick = true; b.wind = s; return true; };
    b.trickT = 0.2;
    switch (b.kind) {
      case LEAPER: return b.sees && m.grounded && d > 4.5 && d < 14 && Math.abs(ty) < 5 && wind(0.5);
      case SCREAMER: return b.sees && d < 20 && this.mobs.some((o) => o !== p && o.alive && Math.hypot(o.move.x - m.x, o.move.z - m.z) < 12) && wind(0.9);
      case FOREMAN: return !!this.story && b.sees && m.grounded && this.story.trick(p, d);
      case QUEEN: return b.sees && d < 24 && wind(0.9);
      case HEALER: {
        const path: number[] = [];
        for (const o of this.mobs) {
          if (o === p || !o.alive || o.hp >= o.maxHp || path.length >= 18 || Math.hypot(o.move.x - m.x, o.move.y - m.y, o.move.z - m.z) > 10) continue;
          o.hp = Math.min(o.maxHp, o.hp + (isBoss(o.look) ? 0.02 : 0.15) * o.maxHp); path.push(m.x, m.y + 1.5, m.z, o.move.x, o.move.y + scaleOf(o.look), o.move.z);
        }
        if (path.length) { b.trickT = 1.6; room.emit({ e: 'heal', p: path.map(r2) }); } return false;
      }
      case BLINKER: {
        if (d < 7 || d > 32) return false; const { nodes, main } = this.nav; let best = -1, bs = Infinity;
        // Nah heran, aber nie direkt in den Rücken
        for (let i = 0; i < 40; i++) { const k = main[Math.floor(this.rnd() * main.length)], n = nodes[k], l = Math.hypot(n.x - t.move.x, n.z - t.move.z); if (l < 4.5 || (this.story && !Number.isFinite(this.flow.cost[k])) || l > d - 2 || Math.abs(n.y - t.move.y) > 2) continue; const s = l + this.rnd() * 3; if (s < bs) { bs = s; best = k; } }
        if (best < 0) return false; const n = nodes[best]; this.aura('blink', m, 1); Object.assign(m, { x: n.x, y: n.y, z: n.z, vx: 0, vy: 0, vz: 0, grounded: true }); this.aura('blink', m, 1);
        b.node = -1; b.re = 0; b.stuck = 0; b.cool = 0.7; b.trickT = 4 + this.rnd() * 2; p.hist = []; return true;
      }
    }
    b.trickT = 1e9; return false;
  }

  /** Das Ausholen ist vorbei, jetzt passiert es */
  private perform(p: Player, t: Player, d: number, ty: number) {
    const b = p.mob!, m = p.move; b.trick = false; b.cool = 0.5;
    if (b.kind === LEAPER) {
      const T = clamp(d / 13, 0.5, 1), g = 23; b.trickT = 3 + this.rnd() * 2; b.leap = true;
      m.vx = (t.move.x - m.x) / d * Math.max(0, d - 1.2) / T; m.vz = (t.move.z - m.z) / d * Math.max(0, d - 1.2) / T; m.vy = ty / T + g * T / 2; m.grounded = false;
    } else if (b.kind === SCREAMER) {
      b.trickT = 8; this.aura('scream', m, 12); for (const o of this.mobs) if (o.alive && o !== p && Math.hypot(o.move.x - m.x, o.move.z - m.z) < 12) o.mob!.rush = 4;
    } else if (b.kind === FOREMAN) this.story?.perform(p, t);
    else if (b.kind === QUEEN) {
      b.trickT = 5.5; b.stomp = false;
      // Abwechselnd Nachwuchs und ein Fächer aus Säure
      if (this.rnd() < 0.5 && this.mobs.length < ALIVE - 2) { this.aura('brood', m, 2.5); for (let i = 0; i < 4; i++) this.births.push({ kind: IMP, ...this.beside(m, i * 1.57, 2) }); }
      else for (let i = -2; i <= 2; i++) this.spit(p, t, d, i * 0.2);
    }
  }
  private spit(p: Player, t: Player, d: number, turn = 0) {
    const m = p.move, pr = WEAPONS[ACID].proj!, x = t.move.x - m.x, z = t.move.z - m.z, T = clamp(d / pr.speed, 0.25, 1.3), oy = m.y + 1.5 * scaleOf(p.look), vx = (x + t.move.vx * T * 0.6) / T, vz = (z + t.move.vz * T * 0.6) / T, s = Math.sin(turn), q = Math.cos(turn);
    this.room.launch(p, ACID, m.x, oy, m.z, vx * q - vz * s, (t.move.y + 0.5 - oy) / T + pr.grav * T / 2, vx * s + vz * q);
  }

  /** Neu auftauchen, ohne dass es als erledigt zählt */
  move(p: Player) { const at = this.place(this.people().filter((q) => q.alive)); Object.assign(p.move, { x: at.x, y: at.y, z: at.z, vx: 0, vy: 0, vz: 0, grounded: true }); p.mob!.node = -1; p.hist = []; this.room.emit({ e: 'rise', x: r2(at.x), y: r2(at.y), z: r2(at.z), r: scaleOf(p.look) }); }

  /** Druckwelle am Boden. Wer in der Luft ist, dem passiert nichts */
  quake(p: Player, r: number) {
    const m = p.move; this.room.emit({ e: 'stomp', x: r2(m.x), y: r2(m.y), z: r2(m.z), r });
    for (const o of this.people()) if (o.alive && o.move.grounded && Math.abs(o.move.y - m.y) < 1.6 && Math.hypot(o.move.x - m.x, o.move.z - m.z) < r) { o.move.vy = 7; o.move.grounded = false; this.room.damage(o, p, 26, -1, false, o.move.x, o.move.y + 1, o.move.z); }
  }

  private strike(p: Player, t: Player, d: number, ty: number) {
    const b = p.mob!, k = KINDS[b.kind], m = p.move, room = this.room; b.cool = k.cool;
    if (b.trick) { this.perform(p, t, d, ty); return; }
    if (b.stomp) {
      b.stomp = false; b.stompT = 6; this.quake(p, STOMP_R); if (b.kind === FOREMAN) this.story?.stomped();
      return;
    }
    if (b.kind === BOMBER) { const q = this.mission?.decoy?.move; if (q && Math.hypot(q.x - m.x, q.z - m.z) < 3.6) this.mission!.hurt(k.damage * 1.5 * this.dmg); this.blast(m.x, m.y + 0.9, m.z, 3.6, k.damage, null, p, true); room.kill(p, null, -1, false); return; }
    if (b.kind === SPITTER) { this.spit(p, t, d); return; }
    if (d > k.reach + 0.5 || Math.abs(ty) > heightOf(m) + 0.5) return;
    if (t === this.mission?.decoy) { this.mission.hurt(k.damage * this.dmg); return; }
    const push = k.heavy ? 10 : 2.5; t.move.vx += (t.move.x - m.x) / (d || 1) * push; t.move.vz += (t.move.z - m.z) / (d || 1) * push; if (push > 5) { t.move.vy = Math.max(t.move.vy, 4); t.move.grounded = false; }
    if (b.kind === FROST && t.shield <= 0) t.move.slow = Math.max(t.move.slow, 1.2);
    room.damage(t, p, k.damage, -1, false, t.move.x, t.move.y + 1.2, t.move.z);
  }

  /** Startwaffe mit allem, was man schon hat */
  arm(p: Player) { const g = newGun(p.primary, p.side >= 0 ? p.side : undefined, p.kits); topUp(g, p.perks); return g; }
  moved(p: Player) { if (p.move.fx & Fx.DASH) this.dashed(p); }
}
