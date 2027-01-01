import type { CheatAct, Cheats } from './cheats';
import type { Cmd } from './constants';
import type { FlagState } from './flag';
import type { KoopState } from './koop';
import type { GunState, Perks } from './weapons';
import type { MoveState } from './movement';
import type { MapId } from './maps';
import type { ModeId } from './modes';
import type { SoloState } from './solo';
import type { StoryState } from './story';
import type { LastState } from './truhen';

/** Text-Nachrichten Client -> Server */
export type ClientMsg =
  /** seat = dieser Browser-Tab, damit man nach einem Abbruch seinen Platz zurückbekommt */
  | { t: 'join'; name: string; primary: number; token?: string; look?: number; seat?: string; /** Aufsätze und Skins nach Waffennummer */ kits?: number[] }
  | { t: 'loadout'; primary: number; look?: number; kits?: number[] }
  /** Upgrade-Karte nehmen */
  | { t: 'pick'; i: number }
  /** Zombie-Story: Tür, Hebel oder Automat benutzen, Nummer wie in story.ts */
  | { t: 'use'; i: number } // auch Truhen und Beute, Nummern wie in truhen.ts
  /** Menü offen: der Server lässt die Figur stehen, es müssen keine Eingaben mehr kommen */
  | { t: 'pause'; on: boolean }
  /** Stimme für die nächste Runde */
  | { t: 'vote'; i: number }
  | { t: 'team' }
  /** Killcam an oder aus; laufende Killcam überspringen */
  | { t: 'cam'; on: boolean }
  | { t: 'skip' }
  /** Nur vom Gastgeber: sofort eine neue Runde mit diesen Einstellungen */
  | { t: 'start'; mode: ModeId; map: MapId; fill: number; skill: number }
  /** Cheats ändern oder einmal auslösen. Gilt nur, wenn der Raum sie einem erlaubt hat */
  | { t: 'cheat'; set?: Partial<Cheats>; act?: CheatAct }
  | { t: 'ping'; at: number };

/** Stand des Raums. host 0 = kein Gastgeber; vote ist leer, solange die Runde läuft */
export interface RoomInfo { host: number; open: boolean; mode: ModeId; map: MapId; /** mit Bots auffüllen bis */ fill: number; skill: number; vote: { mode: ModeId; map: MapId; n: number }[] }

export interface PlayerInfo { id: number; name: string; /** Konto, falls angemeldet */ acc?: string; team: number; bot: boolean; kills: number; deaths: number; score: number; color: number; look?: number; /** eingesammelte Marken */ carry: number; /** Stufe der Drohne */ drone?: number; /** Menü offen */ idle?: boolean; /** Platz bei Skyblock und Battle Royale */ rank?: number; /** dort schon raus */ out?: boolean }

/** Ereignisse eines Server-Ticks */
export type GameEvent =
  | { e: 'shot'; id: number; w: number; p: number[] }
  | { e: 'boom'; w: number; r: number; x: number; y: number; z: number; by: number }
  /** Schwarzes Loch geht auf, für t Sekunden */
  | { e: 'hole'; x: number; y: number; z: number; r: number; t: number }
  /** Kettenblitz von Punkt zu Punkt */
  | { e: 'arc'; p: number[] }
  | { e: 'kill'; by: number; id: number; w: number; head: boolean; x: number; y: number; z: number }
  | { e: 'hit'; id: number; dmg: number; head: boolean; x: number; y: number; z: number }
  | { e: 'hurt'; from: number; dmg: number; x: number; z: number }
  | { e: 'spawn'; id: number; yaw: number }
  /** Trick eines Spielers: k = Fx-Bits, n = Wandrichtung beim Abpraller (±1 in x, ±2 in z) */
  | { e: 'move'; id: number; k: number; x: number; y: number; z: number; n: number }
  /** Zombie taucht aus dem Boden auf; Druckwelle am Boden */
  | { e: 'rise' | 'stomp'; x: number; y: number; z: number; r: number }
  /** Fähigkeiten der Zombies: Ring um einen Punkt; Heilstrahlen als Punktpaare */
  | { e: 'aura'; k: Aura; x: number; y: number; z: number; r: number }
  | { e: 'heal'; p: number[] }
  | { e: 'mode'; k: ModeNews; id: number; n: number };

export type Aura = 'scream' | 'frost' | 'blink' | 'brood' | 'break' | 'mark' | 'shield';
/** Marke genommen, eigene gerettet, abgegeben; Krone genommen; infiziert, letzter Gesunder; Welle, Welle mit nur einer Sorte (id = Sorte), Bosswelle (id = Boss), Pause, zweite Chance; Extra eingesammelt (n = welches) */
export type ModeNews = 'key' | 'back' | 'bank' | 'gold' | 'infected' | 'last' | 'wave' | 'only' | 'boss' | 'rest' | 'second' | 'loot' | /** Zombie-Story, n = Tale */ 'story' | /** Koop-Modi, n = Call */ 'koop' | PartyNews;
/** Bombe bekommen (n = von wem), Bombe geplatzt, neue Regel (n = welche); Lava kommt gleich, geht zurück; neuer Riese; eingefroren (n = von wem), aufgetaut (n = von wem), ganzes Team eingefroren (n = wer den Punkt bekommt) */
export type PartyNews = 'bomb' | 'bang' | 'rule' | 'rise' | 'sink' | 'giant' | 'frozen' | 'thaw' | 'allice'
  /** Letzter übrig (id = Sieger); Sucher ausgelost, Suche beginnt, Pfiff, gefunden; Flagge genommen, verloren, zurück, abgegeben (n = Team) */
  | 'solo' | 'seeker' | 'seek' | 'whistle' | 'found' | 'ftake' | 'fdrop' | 'fback' | 'fscore'
  /** Allein: Kontrollpunkt (n = welcher), Lauf von vorn, nächster Gegner (n = schon geschlagen), Leben verloren (n = übrig), ein Gegner mehr */
  | 'point' | 'again' | 'foe' | 'life' | 'more'
  /** Skyblock und Battle Royale: Truhe auf (n = welche), etwas genommen (n = Art), Kreis schrumpft (n = Stufe), jemand ist raus (n = Platz) */
  | 'chest' | 'take' | 'circle' | 'out';
/** Was die Party-Modi zusätzlich anzeigen: Zündschnur in Sekunden, geltende Regel und ihre Restzeit, Lava (tiefster Punkt, Höhe dieser Flut, Zeit im Ablauf) */
export interface PartyState { fuse?: number; rule?: number; left?: number; lava?: { base: number; top: number; t: number };
  /** Kreis: Mitte, Startgröße, Zeit im Ablauf */ ring?: { x: number; y: number; z: number; r: number; t: number };
  /** Verstecken: Sekunden bis zur Suche und herumstehende Gegenstände (Art, x, y, z, Drehung) */ hide?: number; decoys?: number[][];
  flags?: FlagState[]; bases?: { x: number; y: number; z: number }[];
  solo?: SoloState; /** Truhen, Beute und Kreis */ last?: LastState }
/** Liegt auf der Map: Marke von Team 0 oder 1, 2 = Krone */
export interface Item { id: number; kind: number; x: number; y: number; z: number }

export type ServerMsg =
  | { t: 'welcome'; id: number; map: MapId; mode: ModeId; tick: number; room: string }
  | { t: 'round'; map: MapId; mode: ModeId }
  | { t: 'state'; players: PlayerInfo[]; time: number; teams: [number, number]; zone: number; holder: number; over: string | null; tick: number; next: number; items: Item[]; /** Extras der Map, die gerade daliegen, ein Bit pro Stück */ loot: number; /** Träger der Krone, 0 = keiner */ gold: number; /** Zombie-Wellen: Nummer, übrige Zombies, gerade Pause */ wave?: { n: number; left: number; pause: boolean }; party?: PartyState; story?: StoryState; koop?: KoopState; /** gleich kommt der beste Abschuss der Runde */ top?: boolean; /** In dieser Runde wurde gecheatet, sie zählt nicht */ cheat?: boolean }
  /** Man darf cheaten, und das ist gerade an */
  | { t: 'cheats'; c: Cheats }
  /** Upgrades: Werte für die Vorhersage, Stufen, Karten zur Wahl und wie viele Runden danach noch kommen */
  | { t: 'perks'; k: Perks; maxHp: number; lv: number[]; offer: number[] | null; more: number }
  | { t: 'ev'; l: GameEvent[] }
  | ({ t: 'room' } & RoomInfo)
  | { t: 'pong'; at: number };

export interface RemoteState {
  id: number; x: number; y: number; z: number; yaw: number; pitch: number;
  grounded: boolean; crouched: boolean; sliding: boolean; alive: boolean; aim: boolean; shield: boolean; /** im Turbo */ hot: boolean; /** vereist */ cold: boolean;
  weapon: number; /** Aufsätze und Skin der Waffe */ kit: number; hp: number; /** Lehnen, -1 bis 1 */ lean: number;
}
export interface ProjState { id: number; w: number; x: number; y: number; z: number }
export interface Snapshot {
  tick: number; ack: number; hp: number; respawn: number;
  move: MoveState; gun: GunState;
  players: RemoteState[]; projectiles: ProjState[];
}

const CMD_BYTES = 19, CMD_HEAD = 6;
/** Mehr Schritte auf einmal nimmt der Server nicht an */
const MAX_CMDS = 12;

/** seen = Tick des neuesten Stands, der angekommen ist. Daran merkt der Server, ob sich die Leitung staut. 0 = unbekannt */
export function encodeCmds(cmds: Cmd[], seen = 0): ArrayBuffer {
  const buf = new ArrayBuffer(CMD_HEAD + cmds.length * CMD_BYTES), v = new DataView(buf);
  v.setUint8(0, 1); v.setUint8(1, cmds.length); v.setUint32(2, seen);
  let o = CMD_HEAD;
  for (const c of cmds) {
    v.setUint32(o, c.seq); v.setUint16(o + 4, c.buttons); v.setFloat32(o + 6, c.yaw); v.setFloat32(o + 10, c.pitch);
    v.setUint8(o + 14, c.slot); v.setFloat32(o + 15, c.viewTick);
    o += CMD_BYTES;
  }
  return buf;
}

/** null bei allem, was nicht exakt passt. Eingaben aus dem Netz sind nie vertrauenswürdig. */
export function decodeCmds(buf: ArrayBuffer): Cmd[] | null {
  if (buf.byteLength < CMD_HEAD) return null;
  const v = new DataView(buf), n = v.getUint8(1);
  if (v.getUint8(0) !== 1 || n === 0 || n > MAX_CMDS || buf.byteLength !== CMD_HEAD + n * CMD_BYTES) return null;
  const out: Cmd[] = [];
  for (let i = 0, o = CMD_HEAD; i < n; i++, o += CMD_BYTES) {
    const c: Cmd = {
      seq: v.getUint32(o), buttons: v.getUint16(o + 4), yaw: v.getFloat32(o + 6), pitch: v.getFloat32(o + 10),
      slot: v.getUint8(o + 14), viewTick: v.getFloat32(o + 15),
    };
    if (!Number.isFinite(c.yaw) || !Number.isFinite(c.pitch) || !Number.isFinite(c.viewTick) || Math.abs(c.yaw) > 1e4 || Math.abs(c.pitch) > 1.6) return null;
    out.push(c);
  }
  return out;
}

/** Nur für Pakete, die decodeCmds angenommen hat */
export const seenOf = (buf: ArrayBuffer) => new DataView(buf).getUint32(2);

const MOVE_F = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'coyote', 'jumpBuf', 'slideCd', 'dashCd', 'wallT', 'spring',
  'yaw', 'spin', 'press', 'pressT', 'dashT', 'bounceT', 'chainT', 'hot', 'lean', 'slow'] as const;
const OWN = 4 + 4 + 1 + 1 + 4 + MOVE_F.length * 4 + 4 + 3 + 2 + 1 + 1 + 1 + 1 + 1 + 1 + 8 + 12;
const REM = 1 + 6 + 2 + 1 + 1 + 1 + 1 + 1 + 6;
/** Größen für delta.ts: Kopf mit dem eigenen Stand, ein Mitspieler, ein Geschoss. Beide Blöcke fangen mit der Id an */
export const SNAP_HEAD = 1 + OWN, REMOTE_BYTES = REM, PROJ_BYTES = 8;
const P = 256;

export function encodeSnap(s: Snapshot): ArrayBuffer {
  const buf = new ArrayBuffer(1 + OWN + 1 + s.players.length * REM + 1 + s.projectiles.length * 8), v = new DataView(buf);
  let o = 0;
  const u8 = (n: number) => { v.setUint8(o, n); o += 1; }, u16 = (n: number) => { v.setUint16(o, n); o += 2; };
  const u32 = (n: number) => { v.setUint32(o, n); o += 4; }, f = (n: number) => { v.setFloat32(o, n); o += 4; }, i16 = (n: number) => { v.setInt16(o, Math.max(-32768, Math.min(32767, Math.round(n)))); o += 2; };
  const u48 = (n: number) => { u16(Math.floor(n / 2 ** 32)); u16(Math.floor(n / 65536) % 65536); u16(n % 65536); };
  u8(2); u32(s.tick); u32(s.ack); u8(Math.ceil(s.hp)); u8(0); f(s.respawn);
  const m = s.move, g = s.gun;
  for (const k of MOVE_F) f(m[k]);
  u8((m.grounded ? 1 : 0) | (m.crouched ? 2 : 0) | (m.sliding ? 4 : 0) | (g.prevFire ? 8 : 0)); u8(m.wallX + 1); u8(m.wallZ + 1); u8(m.wallJumps);
  u8(m.spinQ | m.bounces << 4); u8(m.chain); u8(m.last | m.last2 << 4);
  u16(m.prev); u8(g.slot); u8(g.weapons[0]); u8(g.weapons[1] & 255); u8(g.ammo[0]); u8(g.ammo[1]); u8(g.burst); f(g.cooldown); f(g.reload); u48(g.kits[0]); u48(g.kits[1]);
  u8(s.players.length);
  for (const p of s.players) {
    u8(p.id); i16(p.x * P); i16(p.y * P); i16(p.z * P); i16(p.yaw / Math.PI * 32767); v.setInt8(o, Math.round(p.pitch * 80)); o++;
    u8((p.grounded ? 1 : 0) | (p.crouched ? 2 : 0) | (p.sliding ? 4 : 0) | (p.alive ? 8 : 0) | (p.aim ? 16 : 0) | (p.shield ? 32 : 0) | (p.hot ? 64 : 0) | (p.cold ? 128 : 0)); u8(p.weapon); u48(p.kit); u8(Math.ceil(Math.max(0, p.hp))); v.setInt8(o, Math.round(p.lean * 100)); o++;
  }
  u8(s.projectiles.length);
  for (const p of s.projectiles) { u8(p.id & 255); u8(p.w); i16(p.x * P); i16(p.y * P); i16(p.z * P); }
  return buf;
}

export function decodeSnap(buf: ArrayBuffer): Snapshot {
  const v = new DataView(buf); let o = 1;
  const u8 = () => v.getUint8(o++), u16 = () => { o += 2; return v.getUint16(o - 2); }, u32 = () => { o += 4; return v.getUint32(o - 4); };
  const f = () => { o += 4; return v.getFloat32(o - 4); }, i16 = () => { o += 2; return v.getInt16(o - 2); };
  const u48 = () => u16() * 2 ** 32 + u16() * 65536 + u16();
  const tick = u32(), ack = u32(), hp = u8(); u8(); const respawn = f();
  const mv = {} as Record<(typeof MOVE_F)[number], number>;
  for (const k of MOVE_F) mv[k] = f();
  const fl = u8();
  const move: MoveState = { ...mv, grounded: !!(fl & 1), crouched: !!(fl & 2), sliding: !!(fl & 4), wallX: u8() - 1, wallZ: u8() - 1, wallJumps: u8(), spinQ: 0, bounces: 0, chain: 0, last: 0, last2: 0, prev: 0, fx: 0 };
  const sb = u8(), chain = u8(), ll = u8(); Object.assign(move, { spinQ: sb & 15, bounces: sb >> 4, chain, last: ll & 15, last2: ll >> 4, prev: u16() });
  const slot = u8(), w0 = u8(), w1 = u8(), a0 = u8(), a1 = u8(), burst = u8();
  const gun: GunState = { slot, weapons: [w0, w1 === 255 ? -1 : w1], ammo: [a0, a1], cooldown: f(), reload: f(), prevFire: !!(fl & 8), burst, kits: [u48(), u48()] };
  const players: RemoteState[] = [];
  for (let n = u8(); n > 0; n--) {
    const id = u8(), x = i16() / P, y = i16() / P, z = i16() / P, yaw = i16() / 32767 * Math.PI, pitch = v.getInt8(o++) / 80, b = u8();
    players.push({ id, x, y, z, yaw, pitch, grounded: !!(b & 1), crouched: !!(b & 2), sliding: !!(b & 4), alive: !!(b & 8), aim: !!(b & 16), shield: !!(b & 32), hot: !!(b & 64), cold: !!(b & 128), weapon: u8(), kit: u48(), hp: u8(), lean: v.getInt8(o++) / 100 });
  }
  const projectiles: ProjState[] = [];
  for (let n = u8(); n > 0; n--) projectiles.push({ id: u8(), w: u8(), x: i16() / P, y: i16() / P, z: i16() / P });
  return { tick, ack, hp, respawn, move, gun, players, projectiles };
}
