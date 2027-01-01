import type { Solid } from './collision';
import type { Cmd } from './constants';
import { Btn } from './constants';
import type { MapDef } from './maps';
import type { Player, Room } from './room';
import { FOREMAN, IMP, KINDS, RUNNER, SPITTER, SPRINTER, type Horde } from './zombies';

/**
 * Zombie-Story: dieselben Wellen wie sonst, dazu eine gemeinsame Kasse, Türen, eine Kette von Aufgaben und am Ende der Boss.
 * Was man wo tun kann, steht in `offer`. Client und Server fragen dieselbe Funktion, damit der Hinweis immer stimmt.
 */

/** Ein Tor im Durchgang. cost 0 = nicht zu kaufen, geht durch eine Aufgabe auf */
export interface Door { name: string; cost: number; look: 'tor' | 'stahl' | 'geroell' | 'fels'; x: number; z: number; w: number; d: number; h: number }
export type SpotKind = 'sicherung' | 'kasten' | 'hebel' | 'tafel' | 'dynamit' | 'geroell' | 'sirene' | 'strom' | 'upgrade' | 'waffen' | 'lampe' | 'schatz';
/** n = Gegend (Sicherung, Lampe), Farbe (Hebel) oder Nummer (Stromkasten) */
export interface Spot { kind: SpotKind; x: number; y: number; z: number; /** in Vierteln, 0 schaut nach +z */ rot: number; n: number }
export interface StoryMap { doors: Door[]; spots: Spot[]; boss: { x: number; z: number }; arena: { x0: number; x1: number; z0: number; z1: number } }

export const LEVERS = [{ name: 'Rot', color: 0xe0402c }, { name: 'Blau', color: 0x2f8fe8 }, { name: 'Gelb', color: 0xf2c230 }, { name: 'Grün', color: 0x3fb85a }];
const PUMPS = 5, PIT = 6, SECRET = 7;
export const Step = { FUSES: 0, LEVERS: 1, FETCH: 2, PLACE: 3, BURN: 4, SIREN: 5, BOSS: 6, DONE: 7 } as const;
/** So lange brennt die Lunte */
export const FUSE_TIME = 25;
/** Punkte in die Kasse */
const PAY = { kill: 60, head: 30, big: 200, wave: 150 };
/** Ansagen, siehe client/story.ts */
export const Tale = { DOOR: 0, FUSE: 1, POWER: 2, LEVER: 3, WRONG: 4, PUMPS: 5, DYNAMITE: 6, LIT: 7, OPEN: 8, BOSS: 9, SHIELD: 10, BROKEN: 11, LAMP: 12, SECRET: 13, TREASURE: 14, STUN: 15, WON: 16, SWITCH: 17 } as const;

/** Kompletter Stand, reines JSON: geht so an die Spieler und überlebt so einen Neustart */
export interface StoryState {
  step: number; /** gemeinsame Kasse */ pot: number; /** offene Türen, ein Bit pro Tür */ doors: number;
  /** wo die drei Sicherungen liegen, und welche schon eingesammelt sind */ fuses: number[]; got: number;
  /** Reihenfolge der Hebel und wie viele schon stimmen */ code: number[]; right: number;
  /** gefundene blaue Lampen */ lamps: number; /** gekaufte Upgrades: jedes macht das nächste teurer */ cards: number; loot: boolean;
  /** Sekunden, bis das Dynamit hochgeht */ t: number; /** Boss: Abschnitt, Schild an, abgeschaltete Stromkästen */ phase: number; shield: boolean; off: number;
}
const bits = (n: number) => { let k = 0; for (; n; n &= n - 1) k++; return k; };
export const fusesLeft = (s: StoryState) => 3 - bits(s.got);
export const lampsLeft = (s: StoryState) => 4 - bits(s.lamps);

/** Die geschlossenen Türen als Körper. Immer frische Kopien, denn die Map teilen sich alle Räume */
export const closedDoors = (m: StoryMap, doors: number): Solid[] => m.doors.filter((_, i) => !(doors >> i & 1)).map((d) => ({ x0: d.x - d.w / 2, x1: d.x + d.w / 2, y0: 0, y1: d.h, z0: d.z - d.d / 2, z1: d.z + d.d / 2, mat: d.look === 'fels' || d.look === 'geroell' ? 'fels' : 'stahl', color: 0x8d6f5c }));

export interface Offer { text: string; cost: number; /** nur ein Hinweis, zu tun gibt es hier (noch) nichts */ hint?: boolean }
const hint = (text: string): Offer => ({ text, cost: 0, hint: true }), free = (text: string): Offer => ({ text, cost: 0 });
/** Was man an Stelle i gerade tun kann. Erst alle Türen, dann alle Spots */
export function offer(m: StoryMap, s: StoryState, i: number): Offer | null {
  const d = m.doors[i];
  if (d) {
    if (s.doors >> i & 1) return null; if (d.cost) return { text: `${d.name} öffnen`, cost: d.cost };
    return i === PUMPS ? hint(s.step === Step.FUSES ? 'Pumpenhaus: Kein Strom' : 'Pumpenhaus: Vier Hebel öffnen die Tür') : null;
  }
  const k = i - m.doors.length, p = m.spots[k]; if (!p) return null;
  switch (p.kind) {
    case 'sicherung': { const n = s.fuses.indexOf(k); return n >= 0 && !(s.got >> n & 1) ? free('Sicherung nehmen') : null; }
    case 'kasten': { const n = fusesLeft(s); return s.step !== Step.FUSES ? null : n ? hint(n === 1 ? 'Hier fehlt noch eine Sicherung' : `Hier fehlen noch ${n} Sicherungen`) : free('Sicherungen einsetzen'); }
    case 'hebel': return s.step === Step.FUSES ? hint('Hebel: Kein Strom') : s.step === Step.LEVERS && !s.code.slice(0, s.right).includes(p.n) ? free(`Hebel ${LEVERS[p.n].name} umlegen`) : null;
    case 'tafel': return s.step === Step.LEVERS ? hint(`Reihenfolge: ${s.code.map((c) => LEVERS[c].name).join(', ')}`) : s.step === Step.FUSES ? hint('Die Tafel hat keinen Strom') : null;
    case 'dynamit': return s.step === Step.FETCH ? free('Dynamit nehmen') : null;
    case 'geroell': return s.step < Step.PLACE ? hint('Verschüttet. Hier hilft nur Dynamit') : s.step === Step.PLACE ? free('Dynamit zünden') : null;
    case 'sirene': return s.step === Step.SIREN ? free('Sirene anschalten und den Boss rufen') : null;
    case 'strom': return s.step === Step.BOSS && s.shield && !(s.off >> p.n & 1) ? free('Strom abschalten') : null;
    case 'upgrade': return s.step === Step.DONE ? null : { text: 'Upgrade kaufen', cost: 600 + 200 * s.cards };
    case 'waffen': return s.step === Step.DONE ? null : { text: 'Neue Zweitwaffe kaufen', cost: 500 };
    case 'lampe': return s.lamps >> p.n & 1 ? null : free('Blaue Lampe anzünden');
    case 'schatz': return s.loot ? null : free('Schatz nehmen');
  }
}
/** Die nächste Stelle, an der hier etwas geht, oder -1 */
export function reachable(m: StoryMap, s: StoryState, x: number, y: number, z: number): number {
  let best = -1, bd = 2.7; const at = (i: number, d: number) => { if (d < bd && offer(m, s, i)) { bd = d; best = i; } };
  m.doors.forEach((d, i) => at(i, Math.abs(y) > 2 ? 99 : 0.8 * Math.hypot(Math.max(0, Math.abs(x - d.x) - d.w / 2), Math.max(0, Math.abs(z - d.z) - d.d / 2))));
  m.spots.forEach((p, i) => at(m.doors.length + i, Math.abs(p.y - y) > 2 ? 99 : Math.hypot(p.x - x, p.z - z)));
  return best;
}
/** Was gerade zu tun ist, und wohin der Pfeil zeigt (null = selbst suchen) */
export function task(m: StoryMap, s: StoryState): { text: string; at: { x: number; y: number; z: number; name: string } | null } {
  const spot = (k: SpotKind, name: string) => { const p = m.spots.find((q) => q.kind === k)!; return { x: p.x, y: p.y, z: p.z, name }; }, n = fusesLeft(s);
  switch (s.step) {
    case Step.FUSES: return n ? { text: `Findet ${n === 3 ? 'drei Sicherungen' : n === 2 ? 'noch zwei Sicherungen' : 'noch eine Sicherung'}: ${['Lagerhalle', 'Werkstatt', 'Stollen'].filter((_, i) => !(s.got >> i & 1)).join(', ')}`, at: null } : { text: 'Setzt die Sicherungen im Hof ein', at: spot('kasten', 'Sicherungskasten') };
    case Step.LEVERS: return { text: `Legt die vier Hebel richtig um (${s.right} von 4). Die Reihenfolge steht im Stollen`, at: s.right ? null : spot('tafel', 'Tafel') };
    case Step.FETCH: return { text: 'Holt das Dynamit aus dem Pumpenhaus', at: spot('dynamit', 'Dynamit') };
    case Step.PLACE: return { text: 'Sprengt den Weg zur Grube frei', at: spot('geroell', 'Geröll') };
    case Step.BURN: return { text: 'Haltet durch, bis das Dynamit hochgeht', at: spot('geroell', 'Dynamit') };
    case Step.SIREN: return { text: 'Geht in die Grube und schaltet die Sirene an', at: spot('sirene', 'Sirene') };
    case Step.BOSS: { const o = s.shield ? m.spots.find((p) => p.kind === 'strom' && !(s.off >> p.n & 1)) : null; return s.shield ? { text: `Sein Schild hängt am Strom: schaltet die Kästen ab (${bits(s.off)} von 3)`, at: o ? { x: o.x, y: o.y, z: o.z, name: 'Stromkasten' } : null } : { text: 'Macht den Vorarbeiter fertig', at: null }; }
  }
  return { text: 'Geschafft', at: null };
}

const r2 = (n: number) => Math.round(n * 100) / 100, ROCK_R = 3;

/** Der Ablauf auf dem Server. Zombies, Wellen und Karten macht weiter die Horde */
export class Story {
  st: StoryState; readonly m: StoryMap; private boss: Player | null = null; private addT = 0; private burnT = 0; private stun = 0; private falls: { x: number; z: number; t: number }[] = [];
  private charge: { t: number; yaw: number; hit: Set<Player> } | null = null; private volley = 0; private volleyT = 0; private turn = 0; private echo = 0; private end = 0;

  constructor(private room: Room, private horde: Horde, map: MapDef, private rnd: () => number) {
    this.m = map.story!; const fuses = [0, 1, 2].map((n) => { const l = this.m.spots.flatMap((p, i) => (p.kind === 'sicherung' && p.n === n ? [i] : [])); return l[Math.floor(rnd() * l.length)]; });
    const code = [0, 1, 2, 3]; for (let i = 3; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [code[i], code[j]] = [code[j], code[i]]; }
    this.st = { step: 0, pot: 0, doors: 0, fuses, got: 0, code, right: 0, lamps: 0, cards: 0, loot: false, t: 0, phase: 0, shield: false, off: 0 }; this.shut();
  }
  get fighting() { return this.st.step >= Step.BOSS; }
  /** Gespeicherten Stand fortsetzen. Der Bosskampf beginnt von vorn, brennende Lunten auch */
  load(s: StoryState) { this.st = { ...this.st, ...s }; if (s.step >= Step.BOSS) Object.assign(this.st, { step: Step.SIREN, phase: 0, shield: false, off: 0 }); if (s.step === Step.BURN) this.st.step = Step.PLACE; this.st.t = 0; this.shut(); }

  private shut() { const l = closedDoors(this.m, this.st.doors); this.room.world.close(l); this.horde.reroute(l); this.room.touch(); }
  private open(i: number) { this.st.doors |= 1 << i; this.shut(); }
  private say(n: number, id = 0) { this.room.news('story', id, n); }
  private ring(k: 'mark' | 'shield' | 'break', x: number, y: number, z: number, r: number) { this.room.emit({ e: 'aura', k, x: r2(x), y: r2(y), z: r2(z), r }); }

  // ---- Kasse und Knöpfe ----

  earn(kind: number, head: boolean) { this.st.pot += (KINDS[kind].heavy ? PAY.big : PAY.kill) + (head ? PAY.head : 0); this.room.touch(); }
  rested() { this.st.pot += PAY.wave; }

  use(p: Player, i: number) {
    const s = this.st, o = Number.isInteger(i) ? offer(this.m, s, i) : null, n = i - this.m.doors.length, spot = this.m.spots[n]; if (!o || o.hint || !p.alive || this.room.over || s.pot < o.cost) return;
    const d = this.m.doors[i], q = p.move, dist = d ? Math.hypot(Math.max(0, Math.abs(q.x - d.x) - d.w / 2), Math.max(0, Math.abs(q.z - d.z) - d.d / 2)) : Math.hypot(spot.x - q.x, spot.z - q.z); if (dist > 3.4 || Math.abs((spot?.y ?? 0) - q.y) > 2.6) return;
    if (d) { s.pot -= o.cost; this.open(i); this.say(Tale.DOOR, p.id); return; }
    switch (spot.kind) {
      case 'sicherung': s.got |= 1 << s.fuses.indexOf(n); this.say(Tale.FUSE, p.id); break;
      case 'kasten': s.step = Step.LEVERS; this.say(Tale.POWER, p.id); this.surge([SPRINTER, SPRINTER, RUNNER, RUNNER]); break;
      case 'hebel':
        if (s.code[s.right] !== spot.n) { s.right = 0; this.say(Tale.WRONG, p.id); this.room.emit({ e: 'arc', p: [spot.x, 1.4, spot.z, q.x, q.y + 1, q.z].map(r2) }); p.hp = Math.max(1, p.hp - 15); p.hurtAgo = 0; this.surge([IMP]); break; }
        if (++s.right < 4) { this.say(Tale.LEVER, p.id); break; } s.step = Step.FETCH; this.open(PUMPS); this.say(Tale.PUMPS, p.id); break;
      case 'dynamit': s.step = Step.PLACE; this.say(Tale.DYNAMITE, p.id); break;
      case 'geroell': s.step = Step.BURN; s.t = FUSE_TIME; this.burnT = 1; this.say(Tale.LIT, p.id); break;
      case 'sirene': this.call(); break;
      case 'strom': s.off |= 1 << spot.n; this.ring('break', spot.x, spot.y + 1, spot.z, 2); if (s.off === 7) this.unshield(); else this.say(Tale.SWITCH, p.id); break;
      case 'upgrade': s.pot -= o.cost; s.cards++; this.horde.gift(p, 1); break;
      case 'waffen': if (this.horde.arsenal(p)) s.pot -= o.cost; break;
      case 'lampe': s.lamps |= 1 << spot.n; if (s.lamps === 15) { this.open(SECRET); this.say(Tale.SECRET, p.id); } else this.say(Tale.LAMP, p.id); break;
      case 'schatz': s.loot = true; s.pot += 1500; for (const f of this.horde.people()) this.horde.gift(f, 2); this.say(Tale.TREASURE, p.id); break;
    }
    this.room.touch();
  }
  private surge(kinds: number[]) { const alive = this.horde.people().filter((p) => p.alive); if (alive.length) for (const k of kinds) if (this.horde.crowd < 18) this.horde.raise(k, alive); }

  // ---- Zwischen Lunte und Boss ----

  step(dt: number, alive: Player[]) {
    const s = this.st;
    if (s.step === Step.BURN) {
      s.t -= dt; if ((this.burnT -= dt) <= 0) { this.burnT = 1.7; this.surge([this.rnd() < 0.5 ? SPRINTER : RUNNER]); }
      if (s.t <= 0) { const d = this.m.doors[PIT]; s.t = 0; s.step = Step.SIREN; this.open(PIT); for (const [x, y] of [[0, 1.5], [-1.6, 3], [1.6, 2.4]]) this.horde.burst(d.x + x, y, d.z + 1, 6, 60, null); this.say(Tale.OPEN); }
    }
    if (this.fighting) this.fight(dt, alive);
  }

  private call() {
    const s = this.st, { x, z } = this.m.boss; s.step = Step.BOSS; s.phase = 0; s.shield = false; s.off = 0; this.addT = 9; this.stun = 1.5; this.volley = 0; this.falls = []; this.charge = null; this.echo = 0;
    this.horde.clearWave(); this.revive(); this.boss = this.horde.put(FOREMAN, { x, y: 0, z }); this.say(Tale.BOSS);
  }
  /** Wer raus war, darf wieder mitmachen, gleich am Eingang der Grube */
  private revive() { let i = 0; for (const p of this.horde.people()) if (!p.alive) { this.room.spawn(p); Object.assign(p.move, { x: (i++ % 5 - 2) * 1.2, y: 0, z: -5 }); p.yaw = 0; } }

  private fight(dt: number, alive: Player[]) {
    const s = this.st, b = this.boss;
    if (s.step === Step.DONE) { if ((this.end -= dt) <= 0) this.room.finish('Geschafft! Ihr seid raus aus dem Bergwerk', true); return; }
    for (const f of this.falls) if ((f.t -= dt) <= 0) this.horde.burst(f.x, 0.6, f.z, ROCK_R, 30, b);
    this.falls = this.falls.filter((f) => f.t > 0);
    if (this.volley > 0 && (this.volleyT -= dt) <= 0) { this.volley--; this.volleyT = 0.8; this.rocks(alive); }
    if (this.echo > 0 && (this.echo -= dt) <= 0 && b?.alive) this.horde.quake(b, 11);
    // Nachschub: bei Schild mehr, damit das Abschalten nicht umsonst ist
    if ((this.addT -= dt) <= 0) { this.addT = (s.shield ? 3.2 : 7 - s.phase) * (0.7 + this.rnd() * 0.6); if (this.horde.crowd < 5 + s.phase * 2 + alive.length * 2) this.surge([[RUNNER, SPRINTER, IMP][Math.floor(this.rnd() * 3)], ...(s.phase && this.rnd() < 0.3 ? [SPITTER] : [])]); }
    if (!b || this.room.players.get(b.id) !== b) this.boss = this.horde.put(FOREMAN, { ...this.m.boss, y: 0 });
  }

  /** Steine fallen dorthin, wo die Spieler gerade stehen. Der Ring am Boden warnt vorher */
  private rocks(alive: Player[]) {
    const a = this.m.arena, put = (x: number, z: number, y = 0) => { this.falls.push({ x, z, t: 1.25 }); this.ring('mark', x, y, z, ROCK_R); };
    for (const p of alive) put(p.move.x + p.move.vx * 0.25, p.move.z + p.move.vz * 0.25, Math.max(0, this.room.world.floor(p.move.x, p.move.y + 0.1, p.move.z)));
    for (let i = 0; i < 2 + this.st.phase; i++) put(a.x0 + 2 + this.rnd() * (a.x1 - a.x0 - 4), a.z0 + 2 + this.rnd() * (a.z1 - a.z0 - 4));
  }

  // ---- Der Vorarbeiter ----

  /** Schaden am Boss: der Schild hält alles ab, und an jeder Drittelmarke geht er an */
  armor(o: Player, d: number): number {
    const s = this.st; if (o !== this.boss) return d; if (s.shield) return 0; if (this.stun > 0) d *= 1.5;
    const edge = o.maxHp * (2 - s.phase) / 3; if (s.phase > 1 || o.hp - d > edge) return d;
    s.phase++; s.shield = true; s.off = 0; this.charge = null; this.stun = 0; this.addT = 1; this.ring('shield', o.move.x, 0, o.move.z, 5); this.revive(); this.say(Tale.SHIELD); return Math.max(0, o.hp - edge);
  }
  private unshield() { this.st.shield = false; this.stun = 5; if (this.boss) this.ring('break', this.boss.move.x, 1.5, this.boss.move.z, 3); this.revive(); this.say(Tale.BROKEN); this.room.touch(); }

  /** true = er ist gerade benommen oder stürmt, dann denkt die Horde nicht mit */
  drive(p: Player, c: Cmd, dt: number): boolean {
    if (p !== this.boss) return false; const m = p.move, b = p.mob!;
    if (this.stun > 0) { this.stun -= dt; b.wind = 0; b.trick = b.stomp = false; b.pace = 0; return true; }
    const g = this.charge; if (!g) return false;
    g.t -= dt; c.yaw = g.yaw; c.buttons |= Btn.F; b.pace = 3.1;
    for (const o of this.horde.people()) if (o.alive && !g.hit.has(o) && Math.hypot(o.move.x - m.x, o.move.z - m.z) < 2.5 && Math.abs(o.move.y - m.y) < 2.4) { g.hit.add(o); o.move.vx = -Math.sin(g.yaw) * 13; o.move.vz = -Math.cos(g.yaw) * 13; o.move.vy = 8; o.move.grounded = false; this.room.damage(o, p, 34, -1, false, o.move.x, o.move.y + 1, o.move.z); }
    // Gegen die Wand gelockt: ein paar Sekunden benommen, und jeder Treffer zählt mehr
    if (g.t < 1.3 && Math.hypot(m.vx, m.vz) < 2) { this.charge = null; this.stun = 3.2; b.trickT = 2; this.horde.quake(p, 5); this.say(Tale.STUN); }
    else if (g.t <= 0) { this.charge = null; b.trickT = 2; }
    return true;
  }
  /** Welcher Angriff kommt als Nächstes. true = er holt aus */
  trick(p: Player, d: number): boolean {
    const b = p.mob!; if (d > 40) return false; b.trick = true; this.turn++; b.wind = this.turn % 2 ? 0.8 : 0.95; if (this.turn % 2 === 0) this.ring('mark', p.move.x, 0, p.move.z, 2.2); return true;
  }
  perform(p: Player, t: Player) {
    const b = p.mob!, s = this.st; b.trick = false; b.trickT = 5.5 - s.phase; b.cool = 0.6;
    if (this.turn % 2) { this.volley = 1 + s.phase; this.volleyT = 0; } else this.charge = { t: 1.7, yaw: Math.atan2(-(t.move.x - p.move.x), -(t.move.z - p.move.z)), hit: new Set() };
  }
  /** In der letzten Runde kommt nach dem Stampfer noch ein zweiter, größerer */
  stomped() { if (this.st.phase > 1) this.echo = 0.75; }

  died(o: Player) { if (o !== this.boss) return; this.st.step = Step.DONE; this.st.shield = false; this.end = 3; this.falls = []; this.volley = 0; this.say(Tale.WON); this.horde.clearAll(); }
}
