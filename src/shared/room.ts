import { Bot, BOT_NAMES } from './bots';
import { cheated, cheating, NO_CHEATS, setCheats, type CheatAct, type Cheats } from './cheats';
import { World } from './collision';
import { Btn, DT, EYE, HALF_W, HEAD_H, HEIGHT, LEAN_OUT, MAX_HP, REGEN_DELAY, REGEN_RATE, RESPAWN_TIME, SERVER_HZ, type Cmd } from './constants';
import { getMap, mapFor, MAP_IDS, type MapDef, type MapId, type Zone } from './maps';
import { anyLook, cleanLook, propOf, PROPS, skullOf } from './looks';
import { SKINS } from './kits';
import { Lobby, type Saved } from './lobby';
import type { KoopState } from './koop';
import { LootBox } from './loot';
import { clamp, dirFrom, lerp, rng } from './math';
import { GOLD, GOLD_SPEED, isHorde, isSolo, keyPoints, MAX_KEYS, MODES, INFECT_DELAY, INFECT_HP, INFECT_RESPAWN, MIX, ZONE_TIME, type ModeId } from './modes';
import { eyeOf, Fx, heightOf, newMove, stepBody, stepMove, type MoveState } from './movement';
import { Nav } from './nav';
import { BOMB_RED, rulesFor, type Rules } from './party';
import { decodeCmds, encodeSnap, seenOf, type ClientMsg, type GameEvent, type Item, type ModeNews, type PlayerInfo, type RemoteState, type ServerMsg } from './protocol';
import { Recorder } from './replay';
import { daily, SOLO_BOTS, today } from './solo';
import { Tally, type Report, type Result } from './tally';
import { Horde, isMob, MOB, scaleOf, U, type Mob, type Run } from './zombies';
import { cleanKits, held, LADDER, magOf, newGun, NO_PERKS, PRIMARIES, recoilPush, rewind, SIDEARM, stepGun, wear, WEAPONS, type GunState, type Kits, type Perks } from './weapons';

const HISTORY = 16;
/** So viele sind bei Battle Royale dabei, den Rest füllen Bots */
export const ROYALE = 24;
/** Tricks, die auch die anderen sehen und hören */
const SEEN = Fx.DASH | Fx.BOUNCE | Fx.STAMP | Fx.RELEASE | Fx.HOT;
const CROSSBOW = 30;
const KNIFE = LADDER[LADDER.length - 1], AIR = 13;
/** sieht der Krone zu ähnlich */
const MUSTARD = 0xe3a72f;
const COLORS = [0xd8432b, 0x2a78b5, MUSTARD, 0x3b9b6d, 0x8a4f9e, 0xe07b39, 0x3aa6a6, 0xb03a5b, 0x7d8c3c, 0xe8dcc0, 0x5b6ea8, 0xa0623a];

/** Alles, was für einen Treffer zählt */
export interface Pose { x: number; y: number; z: number; crouched: boolean; lean: number; yaw: number; /** Größe, 1 = Mensch */ scale?: number; /** Größe des Kopfs dazu */ skull?: number; /** Gegenstand statt Figur, -1 = keiner */ prop?: number }

export interface Player {
  id: number; name: string; /** Konto, falls angemeldet */ acc?: string; team: number; bot: Bot | null; color: number; look: number; token: string | null;
  send: ((d: string | ArrayBuffer) => void) | null;
  move: MoveState; gun: GunState; yaw: number; pitch: number; buttons: number;
  hp: number; alive: boolean; respawn: number; hurtAgo: number; shield: number;
  primary: number; /** eigene Aufsätze und Skins */ kits: Kits; kills: number; deaths: number; score: number; streak: number; stage: number; carry: number;
  /** Laser: wen er gerade trifft, wie oft am Stück und wann zuletzt */
  heat: { id: number; n: number; tick: number };
  /** Zombie-Wellen: ist selbst ein Zombie / gesammelte Upgrades, ihre Wirkung und die Zweitwaffe (-1 = Pistole) */
  mob: Mob | null; run: Run | null; /** Gestalt aus looks.ts, zum Beispiel Riese */ form: number; perks: Perks; maxHp: number; side: number;
  queue: Cmd[]; budget: number; ack: number; /** Leitung: wie viele Ticks die Stände unterwegs sind, üblich und darüber hinaus, zuletzt gemeldet */ line?: { base: number; over: number; at: number };
  hist: (Pose & { tick: number; alive: boolean })[];
  events: GameEvent[];
  /** darf cheaten, und das ist an */ cheats?: Cheats;
  /** Killcam gewünscht / so viele Ticks verspätet sah er die anderen beim letzten Schuss */
  cam?: boolean; late?: number;
  /** Platz im Raum / Menü offen / Sekunden ohne Eingabe / Tick des letzten Seitenwechsels */
  seat?: string; idle?: boolean; quiet?: number; swapped?: number;
}

interface Projectile { id: number; owner: Player; w: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; bounce: number; /** Restzeit als schwarzes Loch */ hole: number; /** so viele Ticks verspätet sah der Schütze die anderen */ late: number; /** klebt fest */ stuck?: boolean; /** schon geschnitten, bis zum nächsten Abprall */ cut?: Player[] }

export interface MatchResult { token: string; name: string; kills: number; deaths: number; won: boolean }
export interface RoomOptions {
  id: string; map: MapId; mode: ModeId; fill: number; botSkill: number; rotate: boolean; seed: number;
  /** öffentlich: ohne Gastgeber, der Modus bleibt */ open?: boolean;
  /** läuft im eigenen Browser, nur dort gibt es die Modi für einen allein */ local?: boolean;
  /** Tag der Tagesaufgabe, sonst heute */ day?: string;
  onResult?: (r: MatchResult[]) => void;
  /** Zahlen der Runde zum Ausbalancieren, ohne Namen */ onReport?: (r: Report) => void;
}

/** Streuung hängt nur von seq ab, damit Client und Server dieselben Schusslinien sehen. */
export function shotDirs(cmd: Cmd, w: (typeof WEAPONS)[number], m: MoveState, id: number, sharp = false): [number, number, number][] {
  const r = rng(cmd.seq * 7919 + id * 104729), out: [number, number, number][] = [];
  const aim = (cmd.buttons & Btn.AIM) !== 0;
  const sp = Math.min(1.6, Math.hypot(m.vx, m.vz) / 8.6);
  const s = sharp ? 0 : (aim ? w.aimSpread : w.spread) + w.moveSpread * sp * (aim ? 0.3 : 1) * (m.sliding ? 0.5 : 1);
  for (let i = 0; i < w.pellets; i++) {
    const a = r() * Math.PI * 2, q = Math.sqrt(r()) * s;
    out.push(dirFrom(cmd.yaw + Math.cos(a) * q, clamp(cmd.pitch + Math.sin(a) * q, -1.57, 1.57)));
  }
  return out;
}

/**
 * Ein kompletter Spielraum. Weiß nichts von Browser oder Cloudflare:
 * das Durable Object und der Übungsmodus im Browser benutzen genau diese Klasse.
 */
export class Room {
  players = new Map<number, Player>();
  tick = 0;
  map!: MapDef; world!: World; mode: ModeId;
  time = 0; teams: [number, number] = [0, 0]; over: string | null = null; next = 0;
  zone = -1; holder = -1; items: (Item & { life: number })[] = []; gold = 0;
  /** in dieser Runde wurde gecheatet: sie zählt nirgends */ cheated = false; private frozen = false;
  /** so viele Bots will der Modus, null = auffüllen wie eingestellt */ crowd: number | null = null; readonly day: string;
  horde: Horde | null = null; readonly lobby = new Lobby(this); private was: ModeId | null = null; private party: Rules | null = null; private loot: LootBox | null = null; private turn = -1; private nav!: Nav; projectiles: Projectile[] = []; private pid = 0; private nextId = 1;
  private rnd: () => number; private zoneT = 0; private zoneN = 0; private mirror = false; private events: GameEvent[] = []; private dirty = true;
  private replay!: Recorder; private tally: Tally | null = null; private itemId = 0; private goldAt = { x: 0, y: 0, z: 0 }; private lastOne = false;

  constructor(readonly opt: RoomOptions, saved?: Saved, round = true) {
    this.rnd = rng(opt.seed);
    this.day = opt.day ?? today(); this.mode = opt.mode; if (saved && opt.mode === 'mix') this.turn = (MIX.indexOf(saved.now) + MIX.length - 1) % MIX.length;
    this.load(opt.map);
    if (saved) this.lobby.load(saved, round);
  }
  random() { return this.rnd(); }
  /** Neue Runde im selben Raum, auch mit einem anderen Modus */
  start(mode: ModeId, map: MapId) {
    this.opt.mode = this.mode = mode; this.load(map);
    for (const p of this.players.values()) this.msg(p, { t: 'round', map: this.map.id as MapId, mode: this.mode });
  }

  get humans() { let n = 0; for (const p of this.players.values()) if (!p.bot && !p.mob) n++; return n; }

  /** Zahlen der Runde abgeben. null = sie wurde verlassen oder abgebrochen */
  report(result: Result | null = null) { const r = this.tally?.close(result); if (r && !this.cheated) this.opt.onReport?.(r); }

  private load(id: MapId) {
    this.report(); this.cheated = false;
    if (this.opt.mode === 'mix') {
      this.turn = this.turn < 0 ? Math.floor(this.rnd() * MIX.length) : (this.turn + 1) % MIX.length; this.mode = MIX[this.turn];
      let i = 0; for (const p of this.players.values()) p.team = i++ % 2;
    }
    if (this.opt.mode === 'tag') { const d = daily(this.day); this.mode = d.mode; id = d.map; }
    this.crowd = SOLO_BOTS[this.mode] ?? null;
    this.map = getMap(mapFor(this.mode, id));
    this.world = new World(this.map.solids, ...this.map.area);
    this.nav = new Nav(this.world, this.map.killY, !!this.map.chests);
    this.time = MODES[this.mode].time; this.teams = [0, 0]; this.over = null; this.projectiles = [];
    this.zone = this.mode === 'zone' || this.mode === 'marken' || this.mode === 'schubsen' ? 0 : -1; this.zoneT = 0; this.zoneN = 0; this.mirror = this.zone >= 0 && this.rnd() < 0.5; this.holder = -1;
    this.items = []; this.gold = 0; this.lastOne = false; this.replay = new Recorder(this); this.tally = new Tally(this.mode, this.map.id);
    if (this.mode === 'krone') { const z = this.map.zones[0]; this.drop(2, z.x, z.y, z.z); }
    if (this.mode === 'infektion') for (const p of this.players.values()) p.team = 1;
    for (const p of [...this.players.values()]) if (p.mob) this.players.delete(p.id);
    this.horde = isHorde(this.mode) ? new Horde(this, this.nav, this.rnd, this.opt.botSkill) : null;
    this.party = null; this.lobby.reset(); if (this.was && this.was !== this.mode) this.regroup(); this.was = this.mode; if (this.humans) this.fillBots();
    if (this.horde) for (const p of this.players.values()) this.horde.enter(p); else for (const p of this.players.values()) { p.form = 0; this.rules(p, NO_PERKS); }
    this.party = rulesFor(this, this.nav, this.rnd);
    // In den Party-Modi hat jeder Treffer eigene Regeln, da würden Extras nur stören
    this.loot = this.map.loot && !this.party ? new LootBox(this, this.map.loot) : null;
    for (const p of this.players.values()) { p.kills = p.deaths = p.score = p.streak = p.stage = p.carry = 0; this.spawn(p); }
    this.dirty = true;
  }

  /** Nach einem Moduswechsel: nichts aus dem alten Modus mitnehmen und die Seiten neu aufteilen */
  private regroup() {
    const l = [...this.players.values()].sort((a, b) => Number(!!a.bot) - Number(!!b.bot) || this.rnd() - 0.5), all = isHorde(this.mode) || this.mode === 'infektion';
    l.forEach((p, i) => {
      p.team = all ? 1 : this.mode === 'sturm' ? (p.bot ? 0 : 1) : i % 2; if (this.mode === 'krone' && p.color === MUSTARD) p.color = COLORS.find((c) => c !== MUSTARD && !l.some((q) => q.color === c)) ?? COLORS[0];
      p.run = null; p.perks = NO_PERKS; p.maxHp = MAX_HP; p.side = -1; if (!this.horde) this.plain(p);
    });
  }
  private plain(p: Player) { this.msg(p, { t: 'perks', k: NO_PERKS, maxHp: MAX_HP, lv: [], offer: null, more: 0 }); }

  // ---- Spieler ----

  join(name: string, primary: number, token: string | null, send: ((d: string | ArrayBuffer) => void) | null, bot: Bot | null = null, look = 0, seat = '', kits: unknown = null): Player {
    let id = this.nextId;
    while (this.players.has(id)) id = (id % 250) + 1;
    this.nextId = (id % 250) + 1;
    const used = new Set([...this.players.values()].map((p) => p.color));
    const p: Player = {
      id, name, bot, token, send, look: cleanLook(look), team: this.newTeam(!!bot), color: COLORS.find((c) => !used.has(c) && !(this.mode === 'krone' && c === MUSTARD)) ?? COLORS[id % COLORS.length],
      move: newMove(), gun: newGun(0), yaw: 0, pitch: 0, buttons: 0, hp: MAX_HP, alive: true, respawn: 0, hurtAgo: 99, shield: 0,
      primary: PRIMARIES.includes(primary) ? primary : 0, kits: cleanKits(kits), kills: 0, deaths: 0, score: 0, streak: 0, stage: 0, carry: 0,
      heat: { id: 0, n: 0, tick: 0 }, mob: null, run: null, form: 0, perks: NO_PERKS, maxHp: MAX_HP, side: -1, queue: [], budget: 6, ack: 0, hist: [], events: [], seat,
    };
    this.players.set(id, p); const old = bot ? undefined : this.lobby.find(seat, token);
    if (this.horde) this.horde.enter(p); else if (!bot) this.plain(p);
    if (!bot) this.lobby.joined(p); this.party?.enter?.(p, !!old); this.spawn(p);
    if (this.lobby.fallen(p, old)) { p.alive = false; p.hp = 0; p.respawn = 1; this.horde?.mission?.out(p); }
    else if (this.party?.waits?.(old)) { p.alive = false; p.hp = 0; p.respawn = 9999; }
    if (!bot) {
      this.fillBots();
      this.msg(p, { t: 'welcome', id, map: this.map.id as MapId, mode: this.mode, tick: this.tick, room: this.opt.id });
    }
    this.dirty = true;
    return p;
  }

  leave(id: number) {
    const p = this.players.get(id); if (!p) return; if (!p.bot && !p.mob) this.lobby.left(p); this.players.delete(id);
    this.projectiles = this.projectiles.filter((q) => q.owner.id !== id);
    if (this.humans > 0) this.fillBots();
    this.dirty = true;
  }

  /** Setzt einen Zombie ins Spiel. Er läuft durch dieselbe Simulation wie alle anderen */
  addMob(name: string, mob: Mob, color: number, x: number, y: number, z: number): Player {
    let id = this.nextId; while (this.players.has(id)) id = (id % 250) + 1; this.nextId = (id % 250) + 1;
    const p: Player = {
      id, name, bot: null, token: null, send: null, look: MOB + mob.kind, team: 0, color, move: newMove(x, y, z), gun: newGun(KNIFE, -1), yaw: this.rnd() * 6.28, pitch: 0, buttons: 0, hp: mob.max, alive: true, respawn: 0, hurtAgo: 99, shield: 0,
      primary: 0, kits: [], kills: 0, deaths: 0, score: 0, streak: 0, stage: 0, carry: 0, heat: { id: 0, n: 0, tick: 0 }, mob, run: null, form: 0, perks: NO_PERKS, maxHp: mob.max, side: -1, queue: [], budget: 0, ack: 0, hist: [], events: [],
    };
    p.move.grounded = true; this.players.set(id, p); this.events.push({ e: 'rise', x: r2(x), y: r2(y), z: r2(z), r: scaleOf(p.look) }); this.dirty = true; return p;
  }
  /** Tempo, Schwerkraft und so weiter. Der Client muss es kennen, sonst stimmt seine Vorhersage nicht */
  rules(p: Player, k: Perks, maxHp = MAX_HP) {
    if (JSON.stringify(k) === JSON.stringify(p.perks) && maxHp === p.maxHp) return;
    p.perks = k; p.maxHp = maxHp; p.hp = Math.min(p.hp, maxHp); this.msg(p, { t: 'perks', k, maxHp, lv: [], offer: null, more: 0 });
  }
  /** Aussehen samt Gestalt, so wie es alle sehen */
  shape(p: Player) { return p.look | (p.form << 16); }
  private build(p: Player) { const l = this.shape(p); return { scale: scaleOf(l), skull: skullOf(l), prop: propOf(l) }; }
  /** Lohnt es sich für einen Bot, auf den zu schießen? */
  foe(me: Player, o: Player) { return !o.cheats?.ghost && (this.party?.foe?.(me, o) ?? true); }
  /** Läuft ein Bot vor dem lieber weg, statt hinterher? */
  shy(me: Player, o: Player) { return this.party?.shy?.(me, o) ?? false; }
  /** Lava, Kreis und was der Modus sonst gerade zeigt */
  scene() { return this.party?.state?.(); }
  /** Stand eines Koop-Modus */
  get koop(): KoopState | undefined { return this.horde?.mission?.st ?? this.party?.koop?.(); }
  resume(s: KoopState) { this.horde?.mission?.load(s); this.party?.load?.(s); }
  emit(e: GameEvent) { this.events.push(e); }
  touch() { this.dirty = true; }
  /** Runde vorbei */
  finish(text: string, won = !!this.koop?.won) { if (this.over) return; this.report({ win: won ? 1 : 0, gap: 0 }); this.over = text; this.next = this.mode === 'sturm' ? Math.max(12, 9 + this.replay.end()) : 12; this.dirty = true; }
  /** Wie stark einen Stöße und Sog bewegen */
  heft(p: Player) { const s = scaleOf(this.shape(p)); return s > 1.6 ? 0 : 1 / (s * s * s); }

  private newTeam(bot: boolean) {
    if (isHorde(this.mode)) return 1;
    if (this.mode === 'sturm') return bot ? 0 : 1;
    // Wer bei Infektion spät dazukommt, ist schon infiziert
    if (this.mode === 'infektion') return this.time < MODES.infektion.time - 30 ? 0 : 1;
    let a = 0, b = 0;
    for (const p of this.players.values()) if (p.team === 0) a++; else b++;
    return a <= b ? 0 : 1;
  }

  fillBots() {
    if (isHorde(this.mode)) { for (const p of [...this.players.values()]) if (p.bot) this.players.delete(p.id); return; }
    const fill = this.crowd !== null ? this.humans + this.crowd : this.mode === 'royale' && this.opt.fill > 1 ? Math.max(ROYALE, this.humans) : this.opt.fill;
    while (this.players.size < fill) {
      const used = new Set([...this.players.values()].map((p) => p.name));
      const free = BOT_NAMES.filter((n) => !used.has(n));
      const bot = new Bot(clamp(this.opt.botSkill + (this.rnd() - 0.5) * Math.min(0.3, this.opt.botSkill), 0, 1), rng(Math.floor(this.rnd() * 1e9)));
      // Raketen, die von selbst treffen, sind für schwache Bots zu gut, ein Bolzen, der sofort umhaut, auch
      const arms = PRIMARIES.filter((w) => bot.skill >= 0.5 || (!WEAPONS[w].proj?.home && w !== CROSSBOW));
      this.join(free[Math.floor(this.rnd() * free.length)] ?? 'Spieler', arms[Math.floor(this.rnd() * arms.length)], null, null, bot, anyLook(() => this.rnd()), '', WEAPONS.map(() => (this.rnd() < 0.5 ? 0 : 1 + Math.floor(this.rnd() * (SKINS.length - 1)))));
    }
    while (this.players.size > fill) {
      const count = [0, 0]; for (const p of this.players.values()) count[p.team]++;
      const bots = [...this.players.values()].filter((p) => p.bot).sort((a, b) => Number(a.alive) - Number(b.alive) || count[b.team] - count[a.team]);
      if (!bots[0]) break; this.players.delete(bots[0].id);
    }
  }

  friends(a: Player, b: Player) { return a === b || (MODES[this.mode].teams && a.team === b.team); }
  activeZone(): Zone | null { return this.zone < 0 ? null : this.map.zones[this.zone]; }

  /** Waffen, mit denen man in diesem Modus gerade dasteht */
  private armed(p: Player): GunState {
    const g = this.party?.arm?.(p) ?? (this.mode === 'gungame' ? newGun(LADDER[Math.min(LADDER.length - 1, p.stage)], -1) : this.infected(p) ? newGun(KNIFE, -1) : this.horde ? this.horde.arm(p) : newGun(p.primary, SIDEARM, p.kits));
    if (p.cheats && p.cheats.gun >= 0) { const w = p.cheats.gun; g.weapons[0] = w; g.kits[0] = p.kits[w] ?? 0; g.ammo[0] = magOf(held(g, 0), p.perks); }
    return g;
  }
  spawn(p: Player) {
    const teams = MODES[this.mode].teams;
    let best = this.map.spawns[0], bs = -Infinity;
    for (const s of this.map.spawns) {
      if (teams && this.mode !== 'infektion' && this.mode !== 'verstecken' && s.team !== p.team) continue;
      let near = 60, seen = 0;
      for (const o of this.players.values()) {
        if (o === p || !o.alive) continue;
        const d = Math.hypot(o.move.x - s.x, o.move.z - s.z);
        if (d < 1.5) near = Math.min(near, -20);
        if (this.friends(o, p)) continue;
        near = Math.min(near, d);
        if (d < 45 && this.world.sees(s.x, s.y + EYE, s.z, o.move.x, o.move.y + EYE, o.move.z)) seen += 18;
      }
      // Auf riesigen Maps nicht ans andere Ende, sonst läuft man nur noch
      if (this.map.big && near < 60) near = Math.min(near, 34) - Math.max(0, near - 44);
      const score = near - seen + this.rnd() * 14;
      if (score > bs) { bs = score; best = s; }
    }
    best = this.party?.place?.(p) ?? this.horde?.mission?.place(p) ?? best;
    p.move = newMove(best.x, best.y, best.z);
    p.move.grounded = this.world.floor(best.x, best.y + 0.1, best.z) > best.y - 1;
    p.yaw = best.yaw; p.pitch = 0; p.bot?.reset(best.yaw);
    p.gun = this.armed(p);
    p.hp = this.infected(p) ? INFECT_HP : p.maxHp; p.alive = true; p.hurtAgo = 99; p.shield = 1.5; p.hist = [];
    this.events.push({ e: 'spawn', id: p.id, yaw: best.yaw });
  }

  // ---- Nachrichten ----

  receive(id: number, data: string | ArrayBuffer) {
    const p = this.players.get(id);
    if (!p) return;
    if (typeof data !== 'string') {
      const cmds = decodeCmds(data);
      if (!cmds) return;
      this.measure(p, seenOf(data));
      const last = p.queue.length ? p.queue[p.queue.length - 1].seq : p.ack;
      for (const c of cmds) if (c.seq > last) p.queue.push(c);
      if (p.queue.length > 60) p.queue.splice(0, p.queue.length - 60);
      return;
    }
    let m: ClientMsg;
    try { m = JSON.parse(data); } catch { return; }
    if (m?.t === 'ping' && typeof m.at === 'number') this.msg(p, { t: 'pong', at: m.at });
    else if (m?.t === 'pick') this.horde?.pick(p, m.i);
    else if (m?.t === 'use') { this.horde?.story?.use(p, m.i); this.party?.use?.(p, m.i); }
    else if (m?.t === 'cam') p.cam = m.on !== false;
    else if (m?.t === 'cheat') this.cheat(p, m.set, m.act);
    else if (m?.t === 'skip') this.replay.skip(p);
    else if (m?.t === 'loadout') { if (PRIMARIES.includes(m.primary)) p.primary = m.primary; if (m.kits) p.kits = cleanKits(m.kits); const look = cleanLook(m.look ?? p.look); if (look !== p.look) { p.look = look; this.dirty = true; } }
    else if (m && typeof m === 'object') this.lobby.receive(p, m);
  }

  // ---- Cheats ----

  /** Dieser Spieler darf cheaten. Aufrufen darf das nur, wer das Konto geprüft hat */
  allow(p: Player) { p.cheats = { ...NO_CHEATS }; this.msg(p, { t: 'cheats', c: p.cheats }); }
  private cheat(p: Player, set: unknown, act?: CheatAct) {
    const was = p.cheats; if (!was) return;
    if (set) {
      const c = (p.cheats = setCheats(was, set)), m = p.move;
      if (c.gun !== was.gun && p.alive) p.gun = this.armed(p);
      // Wer in einer Wand oder unter der Map aufhört zu fliegen, käme nicht mehr heraus
      if (was.fly && !c.fly && (!this.world.free(m.x, m.y + 0.02, m.z, HEIGHT) || this.world.floor(m.x, m.y + 0.02, m.z) < this.map.killY)) { const { n } = this.closest(m.x, m.y, m.z); Object.assign(m, { x: n.x, y: n.y, z: n.z, vx: 0, vy: 0, vz: 0 }); }
      this.msg(p, { t: 'cheats', c });
    }
    if (!act || this.over) return;
    this.cheated = this.dirty = true;
    if (act === 'heal') { if (p.alive) p.hp = p.maxHp; else this.spawn(p); }
    else if (act === 'bots') { const w = p.gun.weapons[p.gun.slot]; for (const o of [...this.players.values()]) if ((o.bot || o.mob) && o.alive && !this.friends(o, p)) { o.shield = 0; this.damage(o, p, 1e5, w, false, o.move.x, o.move.y + 1, o.move.z); } }
    else if (act === 'card') { if (p.run) this.horde?.gift(p, 1); }
    else if (act === 'wave') this.horde?.skip();
    else if (act === 'pot') { const s = this.horde?.story; if (s) s.st.pot += 5000; }
    else if (act === 'end') { if (this.horde || isSolo(this.mode) || this.mode === 'sturm') this.finish('Runde beendet'); else this.time = 0; }
  }
  private perks(p: Player) { return cheated(p.perks, p.cheats); }

  /** Staut sich die Leitung eines Spielers? Der übliche Weg hin und zurück zählt nicht, nur was darüber liegt */
  private measure(p: Player, seen: number) {
    if (!seen || seen > this.tick) return;
    const way = this.tick - seen, l = (p.line ??= { base: way, over: 0, at: 0 }); l.base = Math.min(way, l.base + 0.02); l.over = way - l.base; l.at = this.tick;
  }
  /** Bei Stau weniger Stände schicken, sonst wird die Schlange immer länger und mit ihr der Ping. Ereignisse kommen trotzdem alle an */
  private due(p: Player) { const l = p.line; return !l || l.over < 9 || this.tick - l.at > SERVER_HZ || this.tick % (l.over < 20 ? 2 : 4) === 0; }

  msg(p: Player, m: ServerMsg) { p.send?.(JSON.stringify(m)); }

  // ---- Simulation, 30 mal pro Sekunde ----

  step() {
    const dt = 1 / SERVER_HZ;
    this.tick++;
    this.frozen = false; for (const p of this.players.values()) if (p.cheats) { this.frozen ||= p.cheats.freeze; if (!this.over && !this.cheated && cheating(p.cheats)) this.cheated = this.dirty = true; }
    // Jeden Schritt andersherum: sonst schießt bei Gleichstand immer derselbe zuerst
    const turn = [...this.players.values()]; if (this.tick & 1) turn.reverse();
    for (const p of turn) {
      if (this.players.get(p.id) !== p) continue;
      if (!p.mob) wear(p.gun, p.kits);
      if (p.mob) { if (p.alive && !this.over) { const c = this.frozen ? rest(p) : this.horde!.think(p); this.run(p, c); this.run(p, c); } }
      else if (p.bot) { for (let i = 0; i < 2; i++) if (p.alive) this.run(p, this.frozen ? rest(p) : this.party?.drive?.(p) ?? p.bot.cmd(p, this, this.nav)); }
      else {
        // Zeitbudget: im Schnitt höchstens 60 Schritte pro Sekunde, kurze Aussetzer dürfen aufholen.
        p.budget = Math.min(p.budget + 2.04, 24);
        p.quiet = (p.quiet ?? 0) + dt;
        // Menü offen oder Runde vorbei: die Figur steht von selbst still und fällt auch zu Ende
        if (p.idle || this.over) { for (const c of p.queue) p.ack = c.seq; p.queue.length = 0; if (p.alive) for (let i = 0; i < 2; i++) this.run(p, { seq: 0, buttons: 0, yaw: p.yaw, pitch: p.pitch, slot: p.gun.slot, viewTick: this.tick }); }
        // Nach einem Aussetzer kommt alles auf einmal. Was das Zeitbudget nicht mehr hergibt, fällt weg: sonst hinge man noch eine halbe Minute hinterher
        if (p.budget < 4 && p.queue.length > 14) p.ack = p.queue.splice(0, p.queue.length - 4).at(-1)!.seq;
        // Pakete kommen stoßweise an. Gleichmäßig abarbeiten, sonst ruckelt die Figur bei den anderen. Herumstehen sieht keiner, das geht in einem Rutsch
        for (let n = Math.max(2, Math.ceil(p.queue.length / 2)); n > 0 && p.queue.length && p.budget >= 1; n--) { p.budget--; const c = p.queue.shift()!; if (!c.buttons && c.yaw === p.yaw && still(p.move)) n++; p.ack = c.seq; if (c.buttons || c.yaw !== p.yaw) p.quiet = 0; if (p.alive) this.run(p, c); }
      }
      if (!p.alive) {
        // Bei den Zombie-Wellen steht man erst nach der Welle wieder auf
        if (p.mob || !this.horde || this.horde.mission?.endless) p.respawn -= dt;
        if (p.respawn <= 0 && !this.over && !p.mob) this.spawn(p);
      } else {
        if (!this.over && !p.idle && !p.perks.calm && !((p.quiet ?? 0) > 10)) this.tally!.hold(p, dt);
        p.hurtAgo += dt; p.shield = Math.max(0, p.shield - dt);
        if (p.hurtAgo > REGEN_DELAY && !p.mob) p.hp = Math.min(this.infected(p) ? INFECT_HP : p.maxHp, p.hp + REGEN_RATE * dt);
        if (p.move.y < this.map.killY && !p.cheats?.fly) this.fell(p);
      }
      p.hist.push({ tick: this.tick, x: p.move.x, y: p.move.y, z: p.move.z, crouched: p.move.crouched, lean: p.move.lean, yaw: p.yaw, ...this.build(p), alive: p.alive });
      if (p.hist.length > HISTORY) p.hist.shift();
    }
    this.stepProjectiles(dt);
    if (!this.over) { this.loot?.step(dt); this.tally!.step(dt, this.humans); }
    this.stepRound(dt);
    this.broadcast();
  }

  private fell(p: Player) {
    if (p.mob) { this.horde!.move(p); return; }
    if (p.cheats?.god) { this.spawn(p); return; }
    // In den Abgrund kostet hier Leben, wirft einen aber nicht für die ganze Welle raus
    if (this.horde && p.hp > 40) { const { hp, gun } = p; this.spawn(p); p.hp = hp - 40; p.gun = gun; p.hurtAgo = 0; return; }
    if (this.party?.fell?.(p)) return;
    const by = this.party?.pusher?.(p) ?? null; this.kill(p, by, by ? this.party?.blame?.(p) ?? AIR : -1, false);
  }

  private run(p: Player, c: Cmd) {
    if (this.over || p.perks.still) c = { ...c, buttons: 0 };
    if (p.bot && this.party?.rest?.(p)) c = { ...c, buttons: 0, yaw: p.yaw };
    this.party?.input?.(p, c.buttons, p.move.prev);
    p.yaw = c.yaw; p.pitch = c.pitch; p.buttons = c.buttons;
    if (p.mob) { stepMove(p.move, c, this.world, p.mob.speed * p.mob.pace); return; }
    const perks = this.perks(p); stepBody(p.move, c, this.world, held(p.gun).speed, perks);
    const m = p.move, k = m.fx & SEEN; this.horde?.moved(p);
    if (k) this.events.push({ e: 'move', id: p.id, k, x: r2(m.x), y: r2(m.y), z: r2(m.z), n: m.wallX ? m.wallX : m.wallZ * 2 });
    if (stepGun(p.gun, (c.buttons & Btn.FIRE) !== 0, (c.buttons & Btn.RELOAD) !== 0, c.slot, DT, perks)) this.shoot(p, c);
  }

  launch(p: Player, w: number, x: number, y: number, z: number, vx: number, vy: number, vz: number) {
    const pr = WEAPONS[w].proj!; this.projectiles.push({ id: this.pid++ & 255, owner: p, w, x, y, z, vx, vy, vz, life: pr.fuse ?? 4, bounce: pr.bounce ?? 0, hole: 0, late: p.mob ? 0 : p.late ?? 0 });
    this.events.push({ e: 'shot', id: p.id, w, p: [] });
  }

  private shoot(p: Player, c: Cmd) {
    p.shield = 0; p.late = clamp(this.tick - c.viewTick, 0, 12);
    const w = held(p.gun), m = p.move; this.tally!.shot(p, w.id);
    for (const o of this.players.values()) if (o.bot && o.alive) o.bot.hear(o, p, !!w.quiet, this);
    // erst nach dem Schuss wirken lassen, damit die Schusslinie stimmt
    const back = () => recoilPush(m, c.yaw, c.pitch, w);
    const [ox, oy, oz] = eyeOf(m, c.yaw);
    const dirs = shotDirs(c, w, m, p.id, p.cheats?.sharp);
    if (w.proj) {
      const [dx, dy, dz] = dirs[0];
      this.launch(p, w.id, ox, oy - 0.1, oz, dx * w.proj.speed, dy * w.proj.speed, dz * w.proj.speed);
      back();
      return;
    }
    const seen = clamp(c.viewTick, this.tick - 12, this.tick), ends: number[] = [];
    const dmg = new Map<Player, { d: number; head: boolean; x: number; y: number; z: number }>();
    // Durchschlag: so viele Treffer pro Kugel, der Rest der Reihe bleibt heil
    const through = w.pierce ? Infinity : w.melee ? 0 : p.run?.lv[U.PIERCE] ?? 0, line: { o: Player; t: number; head: boolean }[] = [];
    for (const [dx, dy, dz] of dirs) {
      line.length = 0;
      let t = this.world.ray(ox, oy, oz, dx, dy, dz, w.range ?? 200).t, hit: Player | null = null, head = false;
      const land = (o: Player, at: number, hd: boolean) => {
        const f = lerp(1, w.min, clamp((at - w.near) / (w.far - w.near), 0, 1));
        const e = dmg.get(o) ?? { d: 0, head: false, x: ox + dx * at, y: oy + dy * at, z: oz + dz * at };
        // Nahkampf fächert mehrere Strahlen auf, zählt aber nur einmal
        e.d = (w.melee ? 0 : e.d) + w.damage * f * (hd ? w.head : 1); e.head ||= hd; dmg.set(o, e);
      };
      for (const o of this.players.values()) {
        if (!o.alive || this.friends(o, p)) continue;
        const q = this.at(o, seen);
        if (!q) continue;
        const { t: tt, head: hd } = hitFigure(ox, oy, oz, dx, dy, dz, q, 0.05 + (w.wide ?? 0), 0.3 + (w.wide ?? 0));
        if (through) { if (tt < t) line.push({ o, t: tt, head: hd }); continue; }
        if (tt < t) { t = tt; hit = o; head = hd; }
      }
      if (line.length) { line.sort((a, b) => a.t - b.t); for (const h of line.slice(0, through + 1)) land(h.o, h.t, h.head); if (line.length > through) t = line[through].t; }
      ends.push(r2(ox + dx * t), r2(oy + dy * t), r2(oz + dz * t));
      if (hit) land(hit, t, head);
    }
    this.events.push({ e: 'shot', id: p.id, w: w.id, p: ends });
    if (!dmg.size && this.party?.missed) { this.party.missed(p); if (!p.alive) return; }
    for (const [o, e] of dmg) {
      if (w.push && o.shield <= 0) { const [fx, , fz] = dirFrom(c.yaw, 0), h = this.heft(o); o.move.vx += fx * w.push * h; o.move.vz += fz * w.push * h; if (h) { o.move.vy = Math.max(o.move.vy, 5 * h); o.move.grounded = false; } }
      if (w.ramp) { const q = p.heat; q.n = q.id === o.id && this.tick - q.tick < 9 ? q.n + 1 : 0; q.id = o.id; q.tick = this.tick; e.d *= 1 + Math.min(w.ramp, q.n * 0.03); }
      this.damage(o, p, e.d, w.id, e.head, e.x, e.y, e.z);
    }
    if (w.chain) for (const [o, e] of [...dmg].slice(0, 1)) this.arc(o, p, e.d * w.chain.k, w.chain, w.id, [e.x, e.y, e.z]);
    back();
  }

  /** Kettenblitz: von einem Getroffenen zum nächsten, solange Sichtkontakt besteht */
  arc(from: Player, by: Player, d: number, c: { n: number; r: number; k: number }, w: number, at: [number, number, number]) {
    const done = new Set([from]), path = at.map(r2); let [x, y, z] = at;
    for (let i = 0; i < c.n; i++, d *= c.k) {
      let best: Player | null = null, bd = c.r;
      for (const o of this.players.values()) {
        if (!o.alive || done.has(o) || o.shield > 0 || this.friends(o, by)) continue;
        const l = Math.hypot(o.move.x - x, o.move.y + 1 - y, o.move.z - z);
        if (l < bd && this.world.sees(x, y, z, o.move.x, o.move.y + 1, o.move.z)) { bd = l; best = o; }
      }
      if (!best) break;
      done.add(best); x = best.move.x; y = best.move.y + 1; z = best.move.z; path.push(r2(x), r2(y), r2(z)); this.damage(best, by, d, w, false, x, y, z);
    }
    if (path.length > 3) this.events.push({ e: 'arc', p: path });
  }

  /** Lenkt ein Geschoss zum Gegner, der am ehesten in Flugrichtung liegt */
  private steer(q: Projectile, rate: number, dt: number) {
    const sp = Math.hypot(q.vx, q.vy, q.vz) || 1, dx = q.vx / sp, dy = q.vy / sp, dz = q.vz / sp; let bs = 0.35, bx = 0, by = 0, bz = 0;
    for (const o of this.players.values()) {
      if (!o.alive || o.shield > 0 || this.friends(o, q.owner)) continue;
      const x = o.move.x - q.x, y = o.move.y + heightOf(o.move) * 0.55 - q.y, z = o.move.z - q.z, l = Math.hypot(x, y, z) || 1, s = (x * dx + y * dy + z * dz) / l - l * 0.012;
      if (l < 32 && s > bs && this.world.sees(q.x, q.y, q.z, q.x + x, q.y + y, q.z + z)) { bs = s; bx = x / l; by = y / l; bz = z / l; }
    }
    if (bs === 0.35) return;
    const k = Math.min(1, rate * dt / Math.max(0.05, Math.acos(clamp(bx * dx + by * dy + bz * dz, -1, 1)))), x = lerp(dx, bx, k), y = lerp(dy, by, k), z = lerp(dz, bz, k), l = sp / (Math.hypot(x, y, z) || 1);
    q.vx = x * l; q.vy = y * l; q.vz = z * l;
  }

  /** Alles Feindliche im Umkreis zur Mitte ziehen */
  private suck(q: Projectile, pull: { r: number; force: number }, dt: number) {
    for (const o of this.players.values()) {
      if (!o.alive || o.shield > 0 || this.friends(o, q.owner)) continue;
      const x = q.x - o.move.x, y = q.y - o.move.y - 0.8, z = q.z - o.move.z, l = Math.hypot(x, y, z); if (l > pull.r || l < 0.4) continue;
      const m = o.move, h = this.heft(o), k = Math.min(1, dt * 5) * h, f = pull.force * dt / l * h; if (!h) continue;
      m.vx += x * f - m.vx * k; m.vz += z * f - m.vz * k; m.vy = Math.max(m.vy, Math.min(4, y * 2 + 1.2)); m.grounded = false;
    }
  }

  /** Wo stand der Gegner, als der Schütze ihn gesehen hat? */
  private at(o: Player, tick: number): Pose | null {
    const h = o.hist;
    if (!h.length || tick >= h[h.length - 1].tick) return { x: o.move.x, y: o.move.y, z: o.move.z, crouched: o.move.crouched, lean: o.move.lean, yaw: o.yaw, ...this.build(o) };
    for (let i = h.length - 2; i >= 0; i--) if (h[i].tick <= tick) {
      const a = h[i], b = h[i + 1], t = (tick - a.tick) / (b.tick - a.tick);
      return a.alive ? { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t), crouched: b.crouched, lean: lerp(a.lean, b.lean, t), yaw: b.yaw, scale: b.scale, skull: b.skull, prop: b.prop } : null;
    }
    return h[0];
  }

  private stepProjectiles(dt: number) {
    const keep: Projectile[] = [];
    for (const q of this.projectiles) {
      const pr = WEAPONS[q.w].proj!;
      if (q.hole > 0) { this.suck(q, pr.pull!, dt); if ((q.hole -= dt) > 0) keep.push(q); else this.explode(q, null); continue; }
      if (q.stuck) { q.life -= dt; if (q.life <= 0 || this.prey(q, pr.stick!)) this.explode(q, null); else keep.push(q); continue; }
      if (pr.home) this.steer(q, pr.home, dt);
      q.life -= dt; q.vy -= pr.grav * dt;
      const sp = Math.hypot(q.vx, q.vy, q.vz) || 1e-6, dx = q.vx / sp, dy = q.vy / sp, dz = q.vz / sp, len = sp * dt;
      const wall = this.world.ray(q.x, q.y, q.z, dx, dy, dz, len);
      let t = wall.t, hit = t < len, direct: Player | null = null;
      for (const o of this.players.values()) {
        if (!o.alive || this.friends(o, q.owner) || q.cut?.includes(o)) continue;
        // Ohne Explosion zählt genau das Bild des Schützen, wie bei Kugeln: sonst flöge der Bolzen sichtbar durch den Gegner hindurch
        const pose = this.at(o, pr.radius ? this.tick : this.tick - q.late); if (!pose) continue;
        const tt = hitFigure(q.x, q.y, q.z, dx, dy, dz, pose, pr.fat ?? 0.12, HALF_W + (pr.fat ?? 0.12)).t;
        if (tt < t || (tt <= len && !hit)) { t = tt; hit = true; direct = o; }
      }
      q.x += dx * t; q.y += dy * t; q.z += dz * t;
      if (direct && pr.slice) { (q.cut ??= []).push(direct); this.explode(q, direct); direct = null; hit = false; }
      if (hit && !direct && pr.stick) { q.x += wall.nx * 0.06; q.y += wall.ny * 0.06; q.z += wall.nz * 0.06; q.vx = q.vy = q.vz = 0; q.stuck = true; keep.push(q); continue; }
      if (hit && !direct && q.bounce > 0) {
        q.cut = undefined;
        const { nx, ny, nz } = wall, into = q.vx * nx + q.vy * ny + q.vz * nz, k = pr.fuse ? 0.55 : 0.9;
        q.vx = (q.vx - 2 * into * nx) * k; q.vy = (q.vy - 2 * into * ny) * k; q.vz = (q.vz - 2 * into * nz) * k;
        q.x += nx * 0.03; q.y += ny * 0.03; q.z += nz * 0.03; q.bounce--; hit = false;
      }
      if (pr.pull && (hit || q.life <= 0)) {
        // etwas weg von der Wand, damit das Loch frei im Raum hängt
        if (hit && !direct) { q.x += wall.nx * 0.5; q.y += wall.ny * 0.9; q.z += wall.nz * 0.5; }
        q.hole = pr.pull.time; q.vx = q.vy = q.vz = 0; this.events.push({ e: 'hole', x: r2(q.x), y: r2(q.y), z: r2(q.z), r: pr.pull.r, t: pr.pull.time }); keep.push(q); continue;
      }
      if (hit || (pr.fuse && q.life <= 0)) this.explode(q, direct); else if (q.life > 0 && q.y > -20) keep.push(q);
    }
    this.projectiles = keep;
  }

  /** Ist ein Gegner nah genug an der Haftbombe und nicht hinter einer Wand? */
  private prey(q: Projectile, r: number): boolean {
    for (const o of this.players.values()) if (o.alive && o.shield <= 0 && !this.friends(o, q.owner) && Math.hypot(o.move.x - q.x, o.move.y + 0.9 - q.y, o.move.z - q.z) < r && this.world.sees(q.x, q.y, q.z, o.move.x, o.move.y + 0.9, o.move.z)) return true;
    return false;
  }

  private explode(q: Projectile, direct: Player | null) {
    const w = WEAPONS[q.w], pr = w.proj!;
    this.events.push({ e: 'boom', w: q.w, r: pr.radius, x: r2(q.x), y: r2(q.y), z: r2(q.z), by: q.owner.id });
    if (pr.radius === 0) { if (direct) this.damage(direct, q.owner, w.damage, w.id, false, q.x, q.y, q.z); return; }
    for (const o of this.players.values()) {
      if (!o.alive || (o !== q.owner && this.friends(o, q.owner))) continue;
      const cy = o.move.y + heightOf(o.move) * 0.5, dx = o.move.x - q.x, dy = cy - q.y, dz = o.move.z - q.z;
      const d = Math.max(0, Math.hypot(dx, dy, dz) - 0.6);
      if (d > pr.radius || (o !== direct && !this.world.sees(q.x, q.y + 0.05, q.z, o.move.x, cy, o.move.z))) continue;
      const f = 1 - d / pr.radius, l = Math.hypot(dx, dy, dz) || 1;
      const heft = this.heft(o), push = pr.push * (0.45 + 0.55 * f) * heft;
      o.move.vx += dx / l * push * 0.8; o.move.vz += dz / l * push * 0.8;
      if (heft) { o.move.vy = Math.max(o.move.vy, 0) + Math.max(0.35, dy / l) * push * 0.85; o.move.grounded = false; }
      const dmg = o === direct ? w.damage : w.damage * (0.25 + 0.65 * f);
      this.damage(o, q.owner, o === q.owner ? dmg * 0.3 : dmg, w.id, false, o.move.x, cy, o.move.z);
    }
  }

  damage(o: Player, by: Player, d: number, w: number, head: boolean, x: number, y: number, z: number) {
    if (!o.alive || o.shield > 0 || this.over || o.cheats?.god) return;
    // Was ein frisch Infizierter vorher noch abgefeuert hat, zählt nicht mehr
    if (this.infected(by) && !WEAPONS[w].melee) return;
    if (this.party?.hurt) {
      d = this.party.hurt(o, by, d, w, head);
      // 0 = getroffen, tut aber nicht weh. Darunter hat der Treffer gar nichts bewirkt
      if (d === 0 && o !== by) by.events.push({ e: 'hit', id: o.id, dmg: 0, head: false, x: r2(x), y: r2(y), z: r2(z) });
      if (d <= 0) return;
    }
    const fatal = !!by.cheats?.kill && o !== by && !by.mob || d >= 1e5; if (fatal) d = 1e5;
    if (this.loot && o !== by) d *= this.loot.power(by);
    if (this.mode === 'krone' && o.id === this.gold) d *= 0.65; // die Krone fängt etwas ab
    if (this.horde) d = o.mob ? this.horde.boost(o, by, d, head, x, y, z, w) : d * this.horde.hurtBy(by);
    if (!o.alive) return;
    if (fatal) d = Math.min(d, o.hp);
    if (o !== by) this.tally!.hit(by, w, Math.min(d, o.hp));
    o.hp -= d; o.hurtAgo = 0;
    if (WEAPONS[w]?.slow) o.move.slow = Math.max(o.move.slow, WEAPONS[w].slow!);
    if (!by.mob) o.bot?.hurt(o, by, this);
    if (o !== by) by.events.push({ e: 'hit', id: o.id, dmg: Math.round(d), head, x: r2(x), y: r2(y), z: r2(z) });
    o.events.push({ e: 'hurt', from: by.id, dmg: Math.round(d), x: r2(by.move.x), z: r2(by.move.z) });
    if (o.hp <= 0 && !this.horde?.saved(o) && !this.party?.saved?.(o, by)) this.kill(o, by, w, head);
  }

  kill(o: Player, by: Player | null, w: number, head: boolean) {
    // Lava, Bombe, Kreis: das geht an damage vorbei
    if (o.cheats?.god) { o.hp = o.maxHp; return; }
    this.replay.kill(o, by, w, head); if (by && by !== o) this.tally!.kill(o, by, w, head);
    o.alive = false; o.hp = 0; o.deaths++; o.streak = 0; o.respawn = RESPAWN_TIME;
    this.events.push({ e: 'kill', by: by?.id ?? 0, id: o.id, w, head, x: r2(o.move.x), y: r2(o.move.y), z: r2(o.move.z) });
    this.dirty = true;
    this.fallApart(o); this.party?.died?.(o, by);
    if (this.horde) {
      if (!o.mob) { this.horde.mission?.out(o); return; }
      this.horde.died(o, by, head); if (!by || by.mob) return;
      // Bei so vielen Gegnern gibt jeder einzelne weniger zurück
      by.kills++; by.streak++; by.score = by.kills; by.move.spring = Math.min(1, by.move.spring + 0.07); if (by.alive && w >= 0) rewind(by.gun, w, 0.08, by.perks);
      return;
    }
    // Infizierte kommen langsamer zurück, sonst ist die Runde nach Sekunden vorbei
    if (this.infected(o)) o.respawn = INFECT_RESPAWN;
    if (!by || by === o) { if (this.mode === 'gungame' && o.stage > 0) { o.stage--; o.score = o.stage; } return; }
    by.kills++; by.streak++;
    by.move.spring = Math.min(1, by.move.spring + 0.35); // Abschuss gibt Energie
    if (by.alive && w >= 0 && !by.perks.dry) rewind(by.gun, w);
    if (this.party) { this.party.hit?.(o, by, head); this.party.scored?.(by, o, w); }
    else if (this.mode === 'ffa') by.score = by.kills;
    else if (this.mode === 'team') { by.score = by.kills; this.teams[by.team]++; }
    else if (this.mode === 'zone') by.score += 2;
    else if (this.mode === 'infektion') by.score += by.team === 0 ? 5 : 1;
    else if (this.mode === 'gungame') {
      // Nur die aktuelle Waffe zählt, ein spät explodierender Wecker überspringt nichts
      if (w !== LADDER[by.stage]) return;
      by.stage++; by.score = by.stage;
      if (by.stage < LADDER.length) { by.gun = newGun(LADDER[by.stage], -1); by.gun.cooldown = 0.25; by.gun.prevFire = true; }
    }
  }

  // ---- Marken, Krone, Infektion ----

  /** Infiziert: nur noch das Messer, dafür lädt die Energie von selbst */
  private infected(p: Player) { return this.mode === 'infektion' && p.team === 0; }
  news(k: ModeNews, id: number, n = 0) { this.events.push({ e: 'mode', k, id, n }); this.dirty = true; }
  inZone(p: Player, z: Zone) { return p.alive && Math.hypot(p.move.x - z.x, p.move.z - z.z) < z.r && Math.abs(p.move.y - z.y) < 2.2; }

  private closest(x: number, y: number, z: number) {
    const nodes = this.nav.nodes; let n = nodes[this.nav.main[0]], bd = Infinity;
    for (const i of this.nav.main) { const q = nodes[i], d = Math.hypot(q.x - x, q.z - z) + Math.abs(q.y - y) * 1.5; if (d < bd) { bd = d; n = q; } }
    return { n, bd };
  }
  /** Begehbarer Boden in der Nähe */
  ground(x: number, y: number, z: number) { const { n, bd } = this.closest(x, y, z); return { x: bd < 1.6 ? x : n.x, y: n.y, z: bd < 1.6 ? z : n.z }; }
  /** Legt etwas auf begehbaren Boden, auch wenn der Besitzer gerade in den Abgrund gefallen ist. */
  private drop(kind: number, x: number, y: number, z: number) {
    const { n, bd } = this.closest(x, y, z);
    // Auf festem Boden bleibt es genau liegen, mehrere Marken fächern sich etwas auf
    const a = this.itemId * 2.4, near = bd < 1.6, k = kind < 2 ? 0.35 : 0;
    this.items.push({ id: this.itemId = (this.itemId + 1) % 60000, kind, x: r2((near ? x : n.x) + Math.cos(a) * k), y: r2(n.y), z: r2((near ? z : n.z) + Math.sin(a) * k), life: 25 });
    if (this.items.length > 40) this.items.shift();
    this.dirty = true;
  }

  private fallApart(o: Player) {
    const { x, y, z } = o.move;
    if (this.mode === 'marken') {
      this.drop(o.team, x, y, z);
      for (; o.carry > 0; o.carry--) this.drop(1 - o.team, x, y, z);
    } else if (this.mode === 'krone' && this.gold === o.id) { this.gold = 0; this.drop(2, x, y, z); }
    else if (this.mode === 'infektion' && o.team === 1 && this.teams[0] > 0) { o.team = 0; this.countInfected(); }
  }

  private countInfected() {
    let a = 0, b = 0, last = 0;
    for (const p of this.players.values()) if (p.team === 0) a++; else { b++; last = p.id; }
    if (a !== this.teams[0] || b !== this.teams[1]) this.dirty = true;
    this.teams = [a, b];
    if (a > 1 && b === 1 && !this.lastOne) { this.lastOne = true; this.news('last', last); }
  }

  private stepMode(dt: number) {
    this.party?.step?.(dt);
    if (this.mode === 'marken') {
      const z = this.activeZone()!;
      for (const p of this.players.values()) if (p.carry && this.inZone(p, z)) {
        const n = keyPoints(p.carry); this.teams[p.team] = Math.min(MODES.marken.goal, this.teams[p.team] + n); p.score += n; p.carry = 0;
        this.news('bank', p.id, n);
      }
    } else if (this.mode === 'krone') {
      const h = this.players.get(this.gold);
      if (h) {
        this.goldAt = { x: h.move.x, y: h.move.y, z: h.move.z };
        h.move.spring = Math.min(1, h.move.spring + 0.25 * dt);
        if (h.alive && Math.hypot(h.move.vx, h.move.vz) > GOLD_SPEED) h.score += dt;
      } else if (this.gold) { this.gold = 0; this.drop(2, this.goldAt.x, this.goldAt.y, this.goldAt.z); }
    } else if (this.mode === 'infektion') {
      this.countInfected();
      const blank = [...this.players.values()].filter((p) => p.team === 1);
      if (this.teams[0] === 0 && MODES.infektion.time - this.time > INFECT_DELAY && blank.length > 1) {
        const p = blank[Math.floor(this.rnd() * blank.length)];
        p.team = 0; p.gun = newGun(KNIFE, -1); p.hp = MAX_HP; p.shield = 1.5; this.countInfected(); this.news('infected', p.id);
      }
      for (const p of this.players.values()) {
        if (p.team === 0 || this.lastOne) p.move.spring = Math.min(1, p.move.spring + 0.2 * dt);
        if (p.team === 1 && this.teams[0] > 0) p.score += dt / 5;
      }
    }
    for (let i = this.items.length - 1; i >= 0; i--) {
      const t = this.items[i]; let gone = false;
      for (const p of this.players.values()) {
        if (!p.alive || Math.hypot(p.move.x - t.x, p.move.z - t.z) > 1.3 || Math.abs(p.move.y - t.y) > 1.7) continue;
        if (t.kind === 2) { this.gold = p.id; this.news('gold', p.id); }
        else if (t.kind === p.team) { p.score++; this.news('back', p.id); }
        else if (p.carry < MAX_KEYS) { p.carry++; this.news('key', p.id, p.carry); }
        else continue;
        gone = true; break;
      }
      if (!gone && (t.life -= dt) <= 0) {
        gone = true;
        // Eine Krone, die keiner findet, taucht in einer anderen Zone wieder auf
        if (t.kind === 2) { const l = this.map.zones, z = l[Math.floor(this.rnd() * l.length)]; this.drop(2, z.x, z.y, z.z); }
      }
      if (gone) { this.items.splice(i, 1); this.dirty = true; }
    }
  }

  /** Wohin ein Bot in diesem Modus will. p = wie oft er darauf hört, live = Ziel kann sich jederzeit ändern */
  botGoal(me: Player): { x: number; y: number; z: number; r: number; p: number; live: boolean } | null {
    const z = this.activeZone(), m = me.move, dist = (o: { x: number; z: number }) => Math.hypot(o.x - m.x, o.z - m.z);
    const closest = <T extends { x: number; z: number }>(l: T[]) => l.reduce<T | null>((a, b) => (!a || dist(b) < dist(a) ? b : a), null);
    if (this.party) return this.party.goal?.(me) ?? null; if (this.horde?.mission) return this.horde.mission.goal(me);
    if (this.mode === 'zone' && z) return { ...z, p: 0.75, live: false };
    if (this.mode === 'marken' && z) {
      const t = closest(this.items.filter((i) => i.kind === me.team || me.carry < MAX_KEYS));
      if (me.carry && (me.carry >= 3 || dist(z) < 15 || !t || dist(t) > 14)) return { ...z, p: 0.95, live: true };
      return t && dist(t) < 35 ? { ...t, r: 0, p: 0.95, live: true } : null;
    }
    if (this.mode === 'krone') {
      const t = this.items[0] ?? (this.gold === me.id ? null : this.players.get(this.gold)?.move);
      return t ? { x: t.x, y: t.y, z: t.z, r: 0, p: 0.85, live: true } : null;
    }
    if (this.infected(me)) { const t = closest([...this.players.values()].filter((p) => p.alive && p.team === 1).map((p) => p.move)); return t && { x: t.x, y: t.y, z: t.z, r: 0, p: 0.95, live: true }; }
    return null;
  }

  private stepRound(dt: number) {
    const mode = MODES[this.mode];
    if (this.horde && !this.over) { this.horde.step(dt); this.time = Math.max(0, this.horde.pause); return; }
    if (this.over) {
      if (!this.lobby.votes.length) this.lobby.open();
      this.next -= dt;
      if (this.next <= 0) {
        const c = this.lobby.result(); this.start(c.mode, c.map);
      }
      return;
    }
    // Allein entscheidet der Modus selbst, wann Schluss ist
    if (isSolo(this.mode) || this.mode === 'sturm') { this.party!.step!(dt); return; }
    this.time -= dt;
    const z = this.activeZone();
    if (z) {
      this.zoneT += dt;
      if (this.zoneT > ZONE_TIME) {
        // Nach der Mitte liegen die Zonen paarweise mal näher an Rot, mal näher an Blau. Wer zuerst dran ist, entscheidet jede Runde das Los
        this.zoneT = 0; const i = ++this.zoneN % this.map.zones.length, pair = i % 2 ? i + 1 : i - 1;
        this.zone = this.mirror && i && pair < this.map.zones.length ? pair : i; this.dirty = true;
      }
    }
    if (z && this.mode === 'zone') {
      const n = [0, 0], inside: Player[] = [];
      for (const p of this.players.values()) if (this.inZone(p, z)) { n[p.team]++; inside.push(p); }
      const h = n[0] && n[1] ? 2 : n[0] ? 0 : n[1] ? 1 : -1;
      if (h !== this.holder) { this.holder = h; this.dirty = true; }
      if (h === 0 || h === 1) { this.teams[h] = Math.min(mode.goal, this.teams[h] + dt * 1.25); for (const p of inside) p.score += dt; }
    }
    this.stepMode(dt);
    const plague = this.mode === 'infektion' || this.mode === 'verstecken', rank = this.party?.rank, list = [...this.players.values()].sort((a, b) => (rank ? rank(b) - rank(a) : b.score - a.score || a.deaths - b.deaths));
    const best = mode.teams ? Math.max(...this.teams) : list[0]?.score ?? 0;
    if (this.time <= 0 || (this.party?.done ? this.party.done() : plague ? this.teams[0] > 0 && this.teams[1] === 0 : best >= mode.goal)) {
      const tie = mode.teams && !plague && Math.floor(this.teams[0]) === Math.floor(this.teams[1]);
      const team = plague ? (this.teams[1] > 0 ? 1 : 0) : this.teams[0] > this.teams[1] ? 0 : 1;
      this.over = mode.teams ? (tie ? 'Unentschieden' : mode.sides[team].wins) : `${list[0]?.name ?? 'Niemand'} gewinnt`;
      // Ohne Teams zählt, ob ein Mensch vorn liegt
      this.report(mode.teams ? { win: tie ? 2 : team, gap: plague ? 0 : Math.abs(this.teams[0] - this.teams[1]) / mode.goal } : { win: list[0] && !list[0].bot ? 1 : 0, gap: rank ? 0 : ((list[0]?.score ?? 0) - (list[1]?.score ?? 0)) / mode.goal });
      // Erst der beste Abschuss, danach bleibt Zeit für Tafel und Abstimmung
      this.next = 9 + this.replay.end(); this.dirty = true;
      const res = list.filter((p) => p.token).map((p) => ({ token: p.token!, name: p.name, kills: p.kills, deaths: p.deaths,
        // Am Ende sind bei Infektion alle infiziert, dann zählt nur der fleißigste Anstecker
        won: mode.teams && !(plague && team === 0) ? !tie && p.team === team : p === list[0] }));
      if (res.length && !this.cheated) this.opt.onResult?.(res);
    }
  }

  /** Was alle über einen Spieler wissen */
  card(p: Player): PlayerInfo {
    return { id: p.id, name: p.name, acc: p.acc, team: MODES[this.mode].teams ? p.team : -1, bot: !!p.bot, idle: p.idle || undefined, kills: p.kills, deaths: p.deaths, score: Math.floor(p.score), drone: p.run?.lv[U.DRONE] || undefined, color: MODES[this.mode].teams && !this.horde ? MODES[this.mode].sides[p.team].color : p.id === this.gold ? (this.mode === 'bombe' ? BOMB_RED : GOLD) : p.color, carry: p.carry, look: this.shape(p), rank: this.party?.placed?.(p), out: this.party?.done && !p.alive || undefined };
  }

  private broadcast() {
    const remotes: RemoteState[] = [];
    for (const p of this.players.values()) remotes.push({
      id: p.id, x: p.move.x, y: p.move.y, z: p.move.z, yaw: Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw)), pitch: p.pitch,
      grounded: p.move.grounded, crouched: p.move.crouched, sliding: p.move.sliding, alive: p.alive, aim: (p.buttons & Btn.AIM) !== 0, shield: p.shield > 0, hot: p.mob ? !!p.mob.burn : p.move.hot > 0, cold: p.move.slow > 0,
      weapon: p.gun.weapons[p.gun.slot], kit: p.gun.kits[p.gun.slot], hp: p.mob ? p.hp / p.mob.max * 100 : p.hp, lean: p.move.lean,
    });
    this.replay.step(remotes, this.events);
    let state: string | null = null;
    if (this.dirty || this.tick % SERVER_HZ === 0) {
      const players: PlayerInfo[] = [...this.players.values()].map((p) => this.card(p));
      state = JSON.stringify({ t: 'state', players, time: Math.max(0, this.time), teams: [Math.floor(this.teams[0]), Math.floor(this.teams[1])], zone: this.zone, holder: this.holder, over: this.over, tick: this.tick, next: this.next, items: this.items.map(({ id, kind, x, y, z }) => ({ id, kind, x, y, z })), loot: this.loot?.bits ?? 0, gold: this.gold, wave: this.horde ? { n: this.horde.wave, left: this.horde.left, pause: this.horde.pause > 0 } : undefined, party: this.scene(), story: this.horde?.story?.st, koop: this.koop, top: this.replay.coming || undefined, cheat: this.cheated || undefined } satisfies ServerMsg);
      this.dirty = false;
    }
    const lobby = this.lobby.dirty ? JSON.stringify({ t: 'room', ...this.lobby.info() } satisfies ServerMsg) : null; this.lobby.dirty = false;
    for (const p of this.players.values()) {
      if (p.send) {
        if (lobby) p.send(lobby);
        if (state) p.send(state);
        if (this.events.length || p.events.length) this.msg(p, { t: 'ev', l: [...this.events, ...p.events] });
        if (this.due(p)) p.send(encodeSnap({ tick: this.tick, ack: p.ack, hp: Math.max(0, p.hp), respawn: Math.max(0, p.respawn), move: p.move, gun: p.gun, players: remotes.filter((r) => r.id !== p.id), projectiles: this.projectiles }));
      }
      p.events.length = 0;
    }
    this.events.length = 0;
  }
}

/** Nichts tun */
const rest = (p: Player): Cmd => ({ seq: 0, buttons: 0, yaw: p.yaw, pitch: p.pitch, slot: p.gun.slot, viewTick: 0 });
/** Steht am Boden und rührt sich nicht */
export const still = (m: MoveState) => m.grounded && Math.abs(m.vx) + Math.abs(m.vz) < 0.05;

const r2 = (n: number) => Math.round(n * 100) / 100;

const found = { t: 0, head: false };
/** Strahl gegen eine Figur. Beim Lehnen geht der Oberkörper zur Hälfte und der Kopf ganz mit, die Beine bleiben stehen. Ergebnis wird wiederverwendet. */
export function hitFigure(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, q: Pose, pad: number, headW = 0.3) {
  const thing = PROPS[q.prop ?? -1]; if (thing) { found.t = box(ox, oy, oz, dx, dy, dz, q.x, q.y, q.z, thing.w + pad, thing.h); found.head = false; return found; }
  const k = q.scale ?? 1, big = q.skull ?? 1, h = heightOf(q) * k + HEAD_H * k * (big - 1), headH = HEAD_H * k * big, half = HALF_W * k + pad, top = h - headH, sx = Math.cos(q.yaw) * q.lean * LEAN_OUT, sz = -Math.sin(q.yaw) * q.lean * LEAN_OUT;
  let body = box(ox, oy, oz, dx, dy, dz, q.x, q.y, q.z, half, q.lean ? top * 0.55 : top);
  if (q.lean) body = Math.min(body, box(ox, oy, oz, dx, dy, dz, q.x + sx * 0.5, q.y + top * 0.55, q.z + sz * 0.5, half, top * 0.45));
  const head = box(ox, oy, oz, dx, dy, dz, q.x + sx, q.y + top, q.z + sz, headW * k * big, headH + 0.06);
  found.t = Math.min(body, head); found.head = head <= body; return found;
}

/** Strahl gegen einen Kasten: Entfernung oder Infinity */
export function box(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, x: number, y: number, z: number, hw: number, h: number): number {
  let a = 0, b = Infinity;
  for (const [o, d, lo, hi] of [[ox, dx, x - hw, x + hw], [oy, dy, y, y + h], [oz, dz, z - hw, z + hw]]) {
    if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return Infinity; continue; }
    const p = (lo - o) / d, q = (hi - o) / d;
    a = Math.max(a, Math.min(p, q)); b = Math.min(b, Math.max(p, q));
  }
  return a <= b ? a : Infinity;
}
