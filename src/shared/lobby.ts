import type { KoopState } from './koop';
import { MAP_IDS, isMap, mapFor, mapsFor, type MapId } from './maps';
import { clamp } from './math';
import { isHorde, isMode, isSolo, MODES, MODE_IDS, type ModeId } from './modes';
import type { ClientMsg, RoomInfo } from './protocol';
import type { Player, Room } from './room';
import type { StoryState } from './story';
import type { Run } from './zombies';

export interface Choice { mode: ModeId; map: MapId }

/** Was von einem Spieler bleibt, wenn seine Verbindung abreißt. Reines JSON, damit es auch einen Neustart des Servers übersteht. */
export interface Seat { key: string; token: string | null; team: number; kills: number; deaths: number; score: number; streak: number; stage: number; carry: number; run: Run | null; side: number; alive: boolean; wave: number }
/** Ein gespeicherter Raum */
export interface Saved { mode: ModeId; map: MapId; fill: number; skill: number; owner: string; /** läuft gerade eine Runde, die man fortsetzen kann? */ live: boolean; now: ModeId; time: number; teams: [number, number]; wave: number; /** Stand der Zombie-Story */ story?: StoryState; /** Stand eines Koop-Modus */ koop?: KoopState; /** Runde zählt nicht mehr */ cheated?: boolean; seats: Seat[] }

export const MAX_FILL = 10;

/** Alles, was den Raum zusammenhält und nicht zur Runde selbst gehört: Gastgeber, Abstimmung, Plätze, Speichern. */
export class Lobby {
  votes: Choice[] = []; dirty = true;
  private ballots = new Map<number, number>(); private seats = new Map<string, Seat>(); private owner = '';
  constructor(private room: Room) {}

  private people() { return [...this.room.players.values()].filter((p) => !p.bot && !p.mob); }
  /** Wer den Raum aufgemacht hat. Solange der weg ist, übernimmt der, der am längsten dabei ist. In öffentlichen Räumen niemand. */
  get host(): Player | null { if (this.room.opt.open) return null; const l = this.people(); return l.find((p) => p.seat && p.seat === this.owner) ?? l[0] ?? null; }

  info(): RoomInfo {
    const o = this.room.opt, n = this.votes.map(() => 0); for (const i of this.ballots.values()) n[i]++;
    return { host: this.host?.id ?? 0, open: !!o.open, mode: o.mode, map: this.room.map.id as MapId, fill: o.fill, skill: o.botSkill, vote: this.votes.map((v, i) => ({ ...v, n: n[i] })) };
  }

  receive(p: Player, m: ClientMsg) {
    if (m.t === 'pause') { p.idle = m.on === true; p.queue.length = 0; p.quiet = 0; this.room.touch(); }
    else if (m.t === 'vote') this.vote(p, m.i);
    else if (m.t === 'team') this.swap(p);
    else if (m.t === 'start' && this.host === p && isMode(m.mode) && isMap(m.map) && (this.room.opt.local || !isSolo(m.mode))) {
      const o = this.room.opt; if (Number.isFinite(m.fill)) o.fill = clamp(Math.round(m.fill), 1, 12); if (Number.isFinite(m.skill)) o.botSkill = clamp(m.skill, 0, 1);
      this.room.start(m.mode, m.map);
    }
  }

  // ---- Abstimmung nach der Runde ----

  /** Die erste Wahl gilt, wenn niemand abstimmt: derselbe Modus geht weiter */
  open() {
    const { opt, map } = this.room, mode = opt.mode, i = MAP_IDS.indexOf(map.id as MapId), mix = <T>(l: readonly T[]) => { const a = [...l]; for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(this.room.random() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; } return a; };
    if (isSolo(mode)) {
      // Allein will man es meistens gleich noch mal versuchen
      const here = map.id as MapId, next = MAP_IDS[(i + 1) % MAP_IDS.length], rest = mix(MODE_IDS.filter((m) => isSolo(m) && m !== mode && m !== 'tag'));
      this.votes = [{ mode, map: here }, ...(mode === 'tag' ? [] : [{ mode, map: next }]), ...rest.map((m) => ({ mode: m, map: here }))].slice(0, 4); this.ballots.clear(); this.dirty = true; return;
    }
    const own = mapsFor(mode), same: Choice = { mode, map: opt.rotate && !isHorde(mode) ? own[(own.indexOf(map.id as MapId) + 1) % own.length] : (map.id as MapId) }, other = (m: ModeId) => mix(mapsFor(m).filter((q) => q !== same.map)), maps = other(mode);
    // Wer öffentlich spielt, hat sich seinen Modus ausgesucht: dort geht es nur um die Map
    this.votes = [same, ...(opt.open ? maps.slice(0, 3).map((m) => ({ mode, map: m })) : mix(MODE_IDS.filter((m) => m !== mode && !isSolo(m))).slice(0, 3).map((m, k) => { const l = other(m); return { mode: m, map: l[k % l.length] ?? mapFor(m, same.map) }; }))];
    this.ballots.clear(); this.dirty = true;
  }
  private vote(p: Player, i: number) {
    if (!this.room.over || !Number.isInteger(i) || !this.votes[i]) return;
    this.ballots.set(p.id, i); this.dirty = true;
    if (this.people().every((q) => q.idle || this.ballots.has(q.id))) this.room.next = Math.min(this.room.next, isSolo(this.room.opt.mode) ? 0.2 : 2.5);
  }
  result(): Choice {
    const n = this.votes.map(() => 0); for (const [id, i] of this.ballots) if (this.room.players.has(id)) n[i]++;
    return this.votes[n.indexOf(Math.max(...n))];
  }
  /** Neue Runde: alte Stimmen und Plätze gelten nicht mehr */
  reset() { this.votes = []; this.ballots.clear(); this.seats.clear(); this.dirty = true; }

  /** Seite wechseln, damit Freunde zusammen spielen können. Dafür rückt ein Bot auf die andere Seite. */
  private swap(p: Player) {
    const r = this.room; if (r.over || !this.sides || p.swapped && r.tick - p.swapped < 90) return;
    p.swapped = r.tick; p.team = 1 - p.team; p.carry = 0; p.streak = 0; if (p.alive) { p.alive = false; p.hp = 0; p.respawn = 0.6; }
    const n = [0, 0]; for (const q of r.players.values()) n[q.team]++;
    const bot = n[p.team] > n[1 - p.team] + 1 ? [...r.players.values()].find((q) => q.bot && q.team === p.team) : undefined;
    if (bot) { bot.team = 1 - bot.team; bot.carry = 0; if (bot.alive) { bot.alive = false; bot.hp = 0; bot.respawn = 1; } }
    r.touch();
  }
  /** Zwei gleiche Teams, zwischen denen man wechseln darf? */
  get sides() { const m = MODES[this.room.mode]; return m.teams && m.sides[0].name === 'Rot'; }

  // ---- Plätze: wer rausfliegt, bekommt beim Wiederkommen alles zurück ----

  private seat(p: Player): Seat { return { key: p.seat ?? '', token: p.token, team: p.team, kills: p.kills, deaths: p.deaths, score: p.score, streak: p.streak, stage: p.stage, carry: p.carry, run: p.run, side: p.side, alive: p.alive, wave: this.room.horde?.wave ?? 0 }; }
  left(p: Player) { this.ballots.delete(p.id); if (p.seat && !this.room.over) this.seats.set(p.seat, this.seat(p)); this.dirty = true; }
  /** Vor dem ersten Spawn aufrufen. true = hatte hier schon einen Platz */
  joined(p: Player): boolean {
    this.dirty = true; if (!this.owner && p.seat) this.owner = p.seat;
    // Neuer Tab, gleicher Browser: dann erkennt man den Spieler an seinem Schlüssel
    const s = (p.seat && this.seats.get(p.seat)) || (p.token ? [...this.seats.values()].find((q) => q.token === p.token) : undefined); if (!s) return false;
    this.seats.delete(s.key); if (this.owner === s.key && p.seat) this.owner = p.seat;
    Object.assign(p, { team: s.team, kills: s.kills, deaths: s.deaths, score: s.score, streak: s.streak, stage: s.stage, carry: s.carry });
    if (s.run && this.room.horde) this.room.horde.resume(p, s.run, s.side);
    return true;
  }
  /** Wer in dieser Welle schon gefallen ist, steht durch neu Verbinden nicht wieder auf */
  fallen(p: Player, before: Seat | undefined) { const h = this.room.horde; return !!h && !!before && !before.alive && h.pause <= 0 && before.wave === h.wave; }
  find(key: string, token: string | null) { return this.seats.get(key) ?? (token ? [...this.seats.values()].find((q) => q.token === token) : undefined); }

  save(): Saved {
    const r = this.room, o = r.opt, seats = [...this.seats.values(), ...this.people().filter((p) => p.seat).map((p) => this.seat(p))].slice(-24);
    return { mode: o.mode, map: r.map.id as MapId, fill: o.fill, skill: o.botSkill, owner: this.owner, live: !r.over, now: r.mode, time: r.time, teams: r.teams, wave: r.horde ? (r.horde.pause > 0 ? r.horde.wave : r.horde.wave - 1) : 0, story: r.over ? undefined : r.horde?.story?.st, koop: r.over ? undefined : r.koop, cheated: r.cheated || undefined, seats: r.over ? [] : seats };
  }
  /** Setzt eine gespeicherte Runde fort. Die Zombie-Welle, die gerade lief, fängt dabei neu an. */
  load(s: Saved, round: boolean) {
    this.owner = s.owner; if (!round || !s.live || s.now !== this.room.mode) return;
    const r = this.room; r.time = s.time; r.cheated = !!s.cheated; r.teams = s.teams; r.horde?.jump(s.wave); if (s.story) r.horde?.story?.load(s.story); if (s.koop) r.resume(s.koop);
    for (const q of s.seats) this.seats.set(q.key, { ...q, alive: true });
  }
}
