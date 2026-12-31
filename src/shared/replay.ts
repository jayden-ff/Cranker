import { Btn, SERVER_HZ } from './constants';
import { clamp, wrapAngle } from './math';
import { isHorde } from './modes';
import type { GameEvent, PartyState, PlayerInfo, ProjState, RemoteState } from './protocol';
import type { Player, Room } from './room';
import { WEAPONS } from './weapons';

/**
 * Killcam und bester Abschuss der Runde. Der Server merkt sich die letzten Sekunden und schneidet daraus eine Aufnahme.
 * So sehen alle genau dasselbe, auch wer gerade erst dazugekommen ist oder das Fenster im Hintergrund hatte.
 */
export const CLIP = 3;
/** Schritte im Speicher; vor und nach dem Abschuss in der Killcam; beim besten Abschuss mindestens, höchstens und danach */
const RING = 210, BEFORE = 66, AFTER = 12, TOP_MIN = 84, TOP_MAX = 176, TOP_AFTER = 20;
/** So lange zählt der nächste Abschuss noch zur Reihe, wie bei den Abzeichen */
const CHAIN = 4 * SERVER_HZ;
const ROW = ['', '', 'Doppelpack', 'Dreierpack', 'Viererpack', 'Fünferpack'];

/** load = wie viel vom Nachladen noch fehlt, 1 bis 0 */
export interface ClipState extends RemoteState { load: number }
export interface ClipFrame { players: ClipState[]; proj: ProjState[] }
export interface ClipInfo {
  k: 'kill' | 'top'; /** Tick des ersten Bilds und des Abschusses */ from: number; at: number;
  by: number; id: number; w: number; head: boolean; /** Meter */ dist: number; /** Leben, das der Schütze noch hatte */ hp: number;
  /** So viele Ticks sah der Schütze die anderen verspätet. Ohne das zielt er in der Aufnahme daneben */ lag: number;
  who: PlayerInfo[]; tags: string[]; ev: [number, GameEvent][]; /** Lava, Kreis und Ähnliches im Augenblick des Abschusses */ party?: PartyState;
}
export interface Clip extends ClipInfo { frames: ClipFrame[] }

/** Zeitlupe rund um den besten Abschuss: Tempo so viele Ticks vor oder nach ihm */
export function pace(k: ClipInfo['k'], d: number) {
  if (k === 'kill') return 1;
  return d < -14 || d > 11 ? 1 : d < -8 ? 0.28 + (-8 - d) * 0.12 : d < 5 ? 0.28 : 0.28 + (d - 5) * 0.12;
}
/** Sekunden, die eine Aufnahme auf dem Bildschirm dauert */
export function clipTime(k: ClipInfo['k'], from: number, at: number, n: number) { let s = 0; for (let i = 0; i < n - 1; i++) s += 1 / SERVER_HZ / pace(k, from + i + 0.5 - at); return s; }

interface Shot { tick: number; data: Uint8Array; ev: GameEvent[]; hits: Map<number, GameEvent[]> }
interface Best { score: number; info: ClipInfo; first: number; data: ArrayBuffer | null }
const KEEP = new Set<GameEvent['e']>(['shot', 'boom', 'hole', 'arc', 'kill', 'move']);

export class Recorder {
  private ring: Shot[] = []; private cams: { o: Player; info: ClipInfo }[] = []; private best: Best | null = null; private sent = false; private over = false;
  private rows = new Map<number, { n: number; first: number; last: number }>(); private born = new Map<number, number>(); private early = new Map<number, number>();
  private on: boolean;
  /** Bei den Zombie-Wellen gibt es keine Aufnahmen: dort fallen ständig Dutzende Gegner */
  constructor(private room: Room) { this.on = !isHorde(room.mode); }

  /** Kommt am Ende dieser Runde noch der beste Abschuss? */
  get coming() { return this.over && !!this.best; }

  /** Gleich zu Beginn eines Abschusses aufrufen, solange noch alles so steht wie im Augenblick davor */
  kill(o: Player, by: Player | null, w: number, head: boolean) {
    if (!this.on || !by || by === o || by.mob || o.mob) return;
    const r = this.room, t = r.tick, a = by.move, b = o.move, gun = WEAPONS[w], dist = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    const info: ClipInfo = { k: 'kill', from: 0, at: t, by: by.id, id: o.id, w, head, dist: Math.round(dist), hp: by.alive ? Math.max(1, Math.ceil(by.hp)) : 0, lag: !gun || gun.proj ? 0 : Math.round((by.late ?? 0) * 10) / 10, who: [...r.players.values()].map((p) => r.card(p)), tags: [], ev: [], party: r.scene() };
    if (o.send && o.cam !== false) this.cams.push({ o, info });

    const q = this.rows.get(by.id), row = q && t - q.last < CHAIN ? { n: q.n + 1, first: q.first, last: t } : { n: 1, first: t, last: t }; this.rows.set(by.id, row);
    const { score, tags } = rate(o, by, w, head, dist, row.n, t);
    if (!this.over && score >= (this.best?.score ?? -Infinity)) this.best = { score, info: { ...info, k: 'top', tags, ev: [] }, first: row.first, data: null };
  }

  /** Einmal pro Tick, wenn alle Ereignisse feststehen */
  step(list: RemoteState[], events: GameEvent[]) {
    if (!this.on) return;
    const r = this.room, t = r.tick, hits = new Map<number, GameEvent[]>();
    for (const e of events) if (e.e === 'spawn') this.born.set(e.id, t);
    for (const p of r.players.values()) { const l = p.events.filter((e) => e.e === 'hit'); if (l.length) hits.set(p.id, l); if (p.alive) this.early.delete(p.id); }
    this.ring.push({ tick: t, ev: events.filter((e) => KEEP.has(e.e)), hits, data: encodeFrame({ players: list.map((p) => { const g = r.players.get(p.id)!.gun; return { ...p, load: clamp(g.reload / (WEAPONS[p.weapon]?.reload || 1), 0, 1) }; }), proj: r.projectiles }) });
    if (this.ring.length > RING) this.ring.shift();

    const b = this.best; if (b && !b.data && t >= b.info.at + TOP_AFTER) b.data = this.cut(b.info, clamp(b.info.at - b.first + 40, TOP_MIN, TOP_MAX));
    if (this.over && b?.data && !this.sent) { this.sent = true; for (const p of r.players.values()) p.send?.(b.data); }
    if (!this.cams.length) return;
    this.cams = this.cams.filter(({ o, info }) => {
      if (t < info.at + AFTER) return true;
      if (o.alive || o.idle || this.over || r.players.get(o.id) !== o) return false;
      const data = this.cut(info, BEFORE), rest = clipTime('kill', info.from, info.at, t - info.from + 1) + 0.1; o.send!(data);
      // Wer zuschaut, steigt etwas später wieder ein. Überspringen holt die Zeit zurück
      if (rest > o.respawn) { this.early.set(o.id, rest - o.respawn); o.respawn = rest; } return false;
    });
  }
  skip(p: Player) { const n = this.early.get(p.id); if (!n || p.alive) return; this.early.delete(p.id); p.respawn = Math.max(0, p.respawn - n); }

  /** Runde vorbei. Gibt zurück, wie viele Sekunden der beste Abschuss braucht */
  end() {
    this.over = true; const b = this.best; if (!b) return 0;
    const n = clamp(b.info.at - b.first + 40, TOP_MIN, TOP_MAX) + TOP_AFTER; return clipTime('top', b.info.at + TOP_AFTER - n, b.info.at, n) + 1.5;
  }

  private cut(info: ClipInfo, before: number): ArrayBuffer {
    // Nicht vor dem letzten Einstieg des Schützen anfangen, sonst springt das Bild quer über die Map
    const born = this.born.get(info.by) ?? 0, from = Math.max(info.at - before, born <= info.at ? born : 0), l = this.ring.filter((f) => f.tick >= from); info.from = l[0].tick;
    for (const f of l) {
      for (const e of f.hits.get(info.by) ?? []) info.ev.push([f.tick, e]);
      // Von fremden Schrotschüssen reichen ein paar Kugeln
      for (const e of f.ev) info.ev.push([f.tick, e.e === 'shot' && e.id !== info.by && e.p.length > 9 ? { ...e, p: e.p.slice(0, 9) } : e]);
    }
    const head = new TextEncoder().encode(JSON.stringify(info)), out = new Uint8Array(7 + head.length + l.reduce((n, f) => n + f.data.length, 0)), v = new DataView(out.buffer);
    v.setUint8(0, CLIP); v.setUint32(1, head.length); v.setUint16(5, l.length); out.set(head, 7); let o = 7 + head.length; for (const f of l) { out.set(f.data, o); o += f.data.length; } return out.buffer;
  }
}

/** Wie krass war das? Die Gründe stehen später im Bild, der stärkste zuerst */
export function rate(o: Player, by: Player, w: number, head: boolean, dist: number, row: number, tick: number) {
  const gun = WEAPONS[w], m = by.move, l: [string, number][] = [], add = (t: string, n: number) => l.push([t, n]), hand = !!gun?.melee; let s = 1;
  if (row > 1) add(row > 5 ? `${row} in Folge` : ROW[row], (row - 1) * 4);
  if (head && !hand) add('Kopftreffer', 2);
  if (dist >= 25 && !hand) add(`${Math.round(dist)} Meter`, clamp((dist - 13) / 12, 1, 5));
  if (hand) add('Nahkampf', 2);
  if (by.alive) {
    if (m.sliding) add('Im Vorbeirutschen', 1.5); else if (!m.grounded) add('Aus der Luft', 2);
    if (gun && !gun.proj && gun.zoom < 0.5 && !(by.buttons & Btn.AIM) && dist > 8) add('Ohne zu zielen', 3);
    // Blitzschnell herumgerissen
    if (by.hist.some((h) => tick - h.tick < 13 && Math.abs(wrapAngle(h.yaw - by.yaw)) > 2.1)) add('Umgedreht', 3);
    if (by.hp <= 25) add('Knapp überlebt', 1.5);
    s += clamp((Math.hypot(m.vx, m.vz) - 9) / 6, 0, 1);
  } else add('Nach dem eigenen Tod', 2.5);
  if (o.streak >= 5) add('Serie beendet', 1.5);
  if (!o.move.grounded) s += 0.7; if (!o.bot) s += 1.5;
  for (const [, n] of l) s += n;
  // Gegen Freunde wiegt schwerer, und Bots kommen nur dran, wenn kein Mensch getroffen hat
  return { score: by.bot ? s - 1000 : s, tags: l.sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t]) => t) };
}

// ---- Format eines Bilds ----
const ROWS = 22, P = 256;
export function encodeFrame(f: { players: ClipState[]; proj: ProjState[] }): Uint8Array {
  const out = new Uint8Array(2 + f.players.length * ROWS + f.proj.length * 8), v = new DataView(out.buffer); let o = 0;
  const u8 = (n: number) => { v.setUint8(o, n); o++; }, i16 = (n: number) => { v.setInt16(o, clamp(Math.round(n), -32768, 32767)); o += 2; };
  u8(f.players.length);
  for (const p of f.players) {
    u8(p.id); i16(p.x * P); i16(p.y * P); i16(p.z * P); i16(p.yaw / Math.PI * 32767); i16(p.pitch * 16000);
    u8((p.grounded ? 1 : 0) | (p.crouched ? 2 : 0) | (p.sliding ? 4 : 0) | (p.alive ? 8 : 0) | (p.aim ? 16 : 0) | (p.shield ? 32 : 0) | (p.hot ? 64 : 0) | (p.cold ? 128 : 0));
    u8(p.weapon); v.setUint16(o, Math.floor(p.kit / 2 ** 32)); v.setUint32(o + 2, p.kit % 2 ** 32); o += 6; u8(Math.ceil(clamp(p.hp, 0, 255))); v.setInt8(o, Math.round(p.lean * 100)); o++; u8(Math.ceil(p.load * 255));
  }
  u8(f.proj.length); for (const p of f.proj) { u8(p.id & 255); u8(p.w); i16(p.x * P); i16(p.y * P); i16(p.z * P); }
  return out;
}
export const isClip = (b: ArrayBuffer) => new Uint8Array(b, 0, 1)[0] === CLIP;
export function decodeClip(buf: ArrayBuffer): Clip {
  const v = new DataView(buf), n = v.getUint32(1), count = v.getUint16(5), info = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 7, n))) as ClipInfo, frames: ClipFrame[] = []; let o = 7 + n;
  const u8 = () => v.getUint8(o++), i16 = () => { o += 2; return v.getInt16(o - 2); };
  for (let i = 0; i < count; i++) {
    const players: ClipState[] = [], proj: ProjState[] = [];
    for (let k = u8(); k > 0; k--) {
      const id = u8(), x = i16() / P, y = i16() / P, z = i16() / P, yaw = i16() / 32767 * Math.PI, pitch = i16() / 16000, b = u8(), weapon = u8(), kit = v.getUint16(o) * 2 ** 32 + v.getUint32(o + 2); o += 6;
      const hp = u8(), lean = v.getInt8(o++) / 100, load = u8() / 255;
      players.push({ id, x, y, z, yaw, pitch, grounded: !!(b & 1), crouched: !!(b & 2), sliding: !!(b & 4), alive: !!(b & 8), aim: !!(b & 16), shield: !!(b & 32), hot: !!(b & 64), cold: !!(b & 128), weapon, kit, hp, lean, load });
    }
    for (let k = u8(); k > 0; k--) proj.push({ id: u8(), w: u8(), x: i16() / P, y: i16() / P, z: i16() / P });
    frames.push({ players, proj });
  }
  return { ...info, frames };
}
