import { Vector3 } from 'three';
import { cheated, type Cheats } from '../shared/cheats';
import { World } from '../shared/collision';
import { Btn, CMDS_IDLE, CMDS_PER_PACKET, DT, EYE, EYE_CROUCH, HEAD_H, LEAN_OUT, SERVER_HZ, type Cmd } from '../shared/constants';
import { getMap, type MapDef, type MapId } from '../shared/maps';
import { clamp, dirFrom, lerp, wrapAngle } from '../shared/math';
import { GOLD_SPEED, isHorde, MAX_KEYS, MODES, type ModeId } from '../shared/modes';
import { eyeOf, Fx, heightOf, newMove, stepBody, Trick, TRICK_NAMES, type MoveState } from '../shared/movement';
import type { Clip } from '../shared/replay';
import { encodeCmds, type ClientMsg, type GameEvent, type PlayerInfo, type RemoteState, type ServerMsg, type Snapshot } from '../shared/protocol';
import { Loot, LOOT_NAMES, POWER_TIME } from '../shared/loot';
import { DUCKS } from '../shared/secrets';
import { Deco, decoOf, fit, hasScope, partOf, Slot } from '../shared/kits';
import { hitFigure, shotDirs, still as stands } from '../shared/room';
import { held as inHand, LADDER, magOf, newGun, NO_PERKS, recoilPush, stepGun, WEAPONS, type GunState, type Perks } from '../shared/weapons';
import { isBoss, isMob, KINDS, scaleOf } from '../shared/zombies';
import { skullOf } from '../shared/looks';
import { propOf } from '../shared/looks';
import { GIANT_HP, lavaY, ringR } from '../shared/party';
import { coreSolid, FLEE, ROBOT } from '../shared/koop';
import { closedDoors, offer, reachable, Step, task } from '../shared/story';
import { CheatPanel } from './cheats';
import { koopBar, koopClock, koopLine, koopMark, koopNews } from './koop';
import { storyNews } from './story';
import { bestKey } from '../shared/solo';
import { Ghost, soloClock, soloLine, soloNews, soloTime } from './solo';
import { partyLine, partyNews, Ticker } from './party';
import { isLast, VEST, zoneAt } from '../shared/truhen';
import { gliding } from './render/truhen';
import { Karte, signOf, lookingAt, lastClock, lastLine, lastNews, placeOf, within, type Reach } from './truhen';
import type { Sound } from './audio';
import { Steps } from './steps';
import type { Feats } from './feats';
import type { Hud } from './hud';
import type { Input } from './input';
import type { Conn } from './net';
import { Pace } from './pace';
import { Reel } from './replay';
import type { Shown } from './render/items';
import { kitShapes } from './render/attachments';
import { tracerColor } from './render/effects';
import { ENERGY } from './render/sparks';
import type { View } from './render/view';
import { gfxOf, keyName, type Settings } from './settings';

/** Der Flammenwerfer zeigt Feuer statt Leuchtspuren */
const FLAME = 10;
/** Was man während einer Aufnahme vom laufenden Spiel nicht sieht und hört */
const MUTED = new Set<GameEvent['e']>(['shot', 'boom', 'hole', 'arc', 'move', 'aura', 'heal', 'rise', 'stomp']);
/** Sekunden nach dem Ende der Runde, bis der beste Abschuss läuft, und bis man nicht mehr auf ihn wartet */
const TOP_AT = 1.3, TOP_WAIT = 3;
type State = Extract<ServerMsg, { t: 'state' }>;
export type RoomState = Extract<ServerMsg, { t: 'room' }>;

/** Verbindet Eingabe, Vorhersage, Netz und Bild. Kennt keinen Unterschied zwischen online und Übung. */
export class Game {
  map!: MapDef; world!: World; mode: ModeId = 'ffa'; id = 0; room = '';
  move: MoveState = newMove(); gun: GunState = newGun(0); hp = 100; alive = false; state: State | null = null;
  private prev = { x: 0, y: 0, z: 0 }; private pending: Cmd[] = []; private out: Cmd[] = []; private seq = 0; private acc = 0;
  private snaps: Snapshot[] = []; private pace = new Pace(); private heard = 0; private stuck = false; /** zuletzt gedrückt, Blick und Waffe im letzten Schritt; so viele Pakete dürfen außer der Reihe raus */ private sent = { b: 0, yaw: 0, pitch: 0, slot: 0 }; private extra = 3; private err = { x: 0, y: 0, z: 0 };
  private info = new Map<number, PlayerInfo>(); private views: RemoteState[] = [];
  private eye = EYE; private stepY = 0; private roll = 0; private lean = 0; private fov = 100; private recoil = 0; private shake = 0; private walk = 0; private respawn = 0; private killer = 0; private deathCam = { x: 0, y: 0, z: 0 };
  /** Zucken des Sichtfelds und Kippen um die Blickachse: das Fadenkreuz bleibt dabei genau auf dem Ziel */
  private punch = 0; private twist = 0; /** Federn und Nachlauf der Kamera: nichts springt von einem Bild zum nächsten */ private dip = 0; private dipV = 0; private wide = 0; private wideTo = 0; private tip = 0; private tipTo = 0; private time = 0; private stride = 0; private spot = new Vector3(); private bornAt = 0; private dealt = new Map<number, { sum: number; at: number }>();
  /** was der Modus sagt, und was mit Cheats daraus wird */ private own: Perks = NO_PERKS; private perks: Perks = NO_PERKS; /** null = darf nicht cheaten */ private cheats: Cheats | null = null; private panel = new CheatPanel((m) => { this.sound.pickup(); this.say(m); }); private maxHp = 100; private lv: number[] = []; private offer: number[] | null = null; private growlT = 1; private ticker = new Ticker();
  /** 1 bis 3 nehmen eine Karte, statt die Waffe zu wechseln */
  private onKey = (e: KeyboardEvent) => {
    if (e.code === 'KeyL' && this.cheats && this.input.locked) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) this.toggleCheats(); return; }
    const v = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code); if (this.state?.over && !this.reel && v >= 0 && this.input.locked) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) this.vote(v); return; }
    const i = ['Digit1', 'Digit2', 'Digit3', 'Numpad1', 'Numpad2', 'Numpad3'].indexOf(e.code) % 3; if (!this.offer || i < 0 || !this.input.locked) return; e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) this.pick(i); };
  private pick = (i: number) => { if (!this.offer?.[i] && this.offer?.[i] !== 0) return; this.offer = null; this.hud.cards(null, [], 0, false, this.pick); this.sound.pickup(); this.conn.send(JSON.stringify({ t: 'pick', i })); };
  /** Stand des Raums für das Menü, eigene Stimme, Verbindung gerade weg, Menü offen */
  lobby: RoomState | null = null; ballot = -1; private away = false; private idle = false; private folk: Map<number, string> | null = null;
  onRoom: () => void = () => {}; onUpdate: () => void = () => {};
  vote = (i: number) => { if (!this.lobby?.vote[i]) return; this.ballot = i; this.sound.pickup(); this.say({ t: 'vote', i }); this.showVote(); };
  /** Zeiger für die Abstimmung zeigen, solange sie zu sehen ist. Wer beim Abpfiff noch schießt, stimmt damit nicht aus Versehen ab */
  private pointAt = 0;
  private pointer(on: boolean) {
    const i = this.input; if (on !== !!i.point) { i.point = on ? { x: innerWidth / 2, y: innerHeight / 2 } : null; this.pointAt = performance.now(); }
    this.hud.pointer(i.point);
  }
  private toggleCheats = () => { if (this.cheats) this.panel.show(!this.panel.open); };
  /** Cheats eingeschaltet, umgestellt oder nicht mehr erlaubt */
  private allow(c: Cheats | null) { if (c && !this.cheats && !this.input.touch) this.hud.note('Cheat-Menü: Taste L', 3); this.cheats = c; this.perks = cheated(this.own, c); this.panel.paint(c); document.getElementById('cheatbtn')!.hidden = !c; if (!c) this.panel.show(false); }
  private press = () => { const p = this.input.point; if (!p || this.panel.press(p.x, p.y) || performance.now() - this.pointAt < 400) return; const v = this.hud.voteAt(p.x, p.y); if (v >= 0) this.vote(v); };
  say(m: ClientMsg) { this.conn.send(JSON.stringify(m)); }
  private showVote() { this.hud.vote(this.lobby?.vote ?? [], this.ballot, this.input.touch, this.vote); this.onRoom(); }
  /** Killcam oder bester Abschuss, der gerade läuft; Ereignis stammt aus der Aufnahme; bester Abschuss, der noch kommt; Zeit seit dem Ende der Runde, 99 = schon erledigt */
  private reel: Reel | null = null; private playing = false; private top: Clip | null = null; private overT = 99; private held = 0;
  private stateAt = 0; closed = false; onLoad: () => void = () => {}; /** Gleich wird eine neue Map gebaut, das hält das Fenster kurz an. go() erst rufen, wenn der Ladescreen zu sehen ist */ onBuild: (map: MapId, mode: ModeId, go: () => void) => void = (_, __, go) => go(); onEnd: (why: string) => void = () => {};

  get local() { return this.conn.local; }
  get ping() { return this.conn.ping; }
  constructor(private conn: Conn, private view: View, private input: Input, private hud: Hud, private sound: Sound, private s: Settings, private feats: Feats) {
    conn.onStatus = (t) => { this.away = !!t; this.hud.link(t); }; conn.onUpdate = () => this.onUpdate();
    hud.vote([], -1, false, this.vote); hud.link(null); conn.onMsg = (m) => this.take(m); conn.onSnap = (q) => { if (!this.queue) this.snap(q); }; conn.onClip = (c) => this.clip(c); conn.onClose = (w) => { if (!this.closed) this.onEnd(w); }; addEventListener('keydown', this.onKey, true); hud.cards(null, [], 0, false, this.pick); input.onLook = () => this.view.gun.inspect(); input.onUse = () => this.use(); input.onPoint = this.press; input.onScroll = (y) => this.panel.scroll(y); input.onCheats = this.toggleCheats; document.getElementById('use')!.onpointerdown = (e) => { e.preventDefault(); this.use(); };
  }
  /** Skyblock und Battle Royale: was man gerade nehmen kann, die Übersichtskarte und wem man zusieht */
  private reach: Reach | null = null; private karte = new Karte(); private watch = 0;
  /** Zeitlauf: eigener bester Lauf */
  private ghost: Ghost | null = null;
  /** Sekunden seit der letzten Nachricht zum Stand */
  private get since() { return (performance.now() - this.stateAt) / 1000; }
  /** Zombie-Story: woran man gerade steht, -1 = nichts */
  private spotAt = -1; private doors = -1;
  /** Benutzen. Der Server prüft alles noch einmal */
  private use(): boolean {
    const r = this.reach; if (r && this.alive) { this.say({ t: 'use', i: r.i }); return true; }
    const st = this.state?.story, m = this.map?.story; if (!st || !m || !this.alive || this.spotAt < 0) return false; const o = offer(m, st, this.spotAt); if (!o) return false;
    if (o.hint) return true; if (st.pot < o.cost) { this.hud.note(`Dafür fehlen noch ${o.cost - st.pot} Punkte`, 1.8); this.sound.empty(); return true; }
    this.sound.clink(); this.say({ t: 'use', i: this.spotAt }); return true;
  }
  /** Tore stehen in jeder Welt einzeln: auf und zu, sobald der Server es sagt */
  private gates(st: State) { if (this.mode === 'abwehr' && st.koop?.at && this.doors === -1) { this.doors = 0; this.world.close([coreSolid(st.koop.at)]); } const s = st.story, m = this.map?.story; if (!s || !m || s.doors === this.doors) return; this.doors = s.doors; this.world.close(closedDoors(m, s.doors)); }
  setView(v: View) { this.view = v; this.cues(); }
  /** Geräusche und Hülsen kommen genau dann, wenn die Hand es im Bild tut */
  private cues() {
    this.view.gun.onCue = (c) => { this.sound.gear(c); if (c === 'open' && this.gun.weapons[this.gun.slot] === 8) for (const k of [-1, 1]) this.shell(k * 0.6, 0.02, 0xc8371f); else if (c === 'pump' && this.gun.weapons[this.gun.slot] === 3) this.shell(2.4, 0.02, 0xc8371f); else if (c === 'lever') this.shell(1.8, 0.018); else if (c === 'open' && this.gun.weapons[this.gun.slot] === 27) for (let i = 0; i < 6; i++) this.shell(-0.6 + Math.random() * 0.8, 0.013); else if (c === 'bolt' && this.gun.weapons[this.gun.slot] === 2) this.shell(2.2, 0.02); };
  }
  /** Eine Hülse fliegt aus dem Auswurffenster */
  private shell(out: number, size: number, color = 0xd9a441) { this.sound.casing(color === 0xc8371f); const m = this.move, [ex, , ez] = dirFrom(this.input.yaw - Math.PI / 2, 0), p = this.view.gun.spot(this.spot, this.view.cam, true, 0.5); this.view.fx.eject(p.x, p.y, p.z, m.vx + ex * (out + Math.random() * 0.8), 2.2 + Math.random(), m.vz + ez * (out + Math.random() * 0.8), color, size); }
  close() { this.closed = true; this.allow(null); this.pointer(false); this.sound.air(null); this.sound.rain(0); this.sound.pulse(0, 0); this.stopReel(); removeEventListener('keydown', this.onKey, true); this.hud.cards(null, [], 0, false, this.pick); this.hud.link(null); this.feats.close(); this.conn.close(); }
  loadout(p: number, look: number, kits: number[]) { this.say({ t: 'loadout', primary: p, look, kits }); }

  /** Killcam an- oder ausschalten */
  camera() { this.say({ t: 'cam', on: this.s.killcam }); }
  private clip(c: Clip) { if (c.k === 'top') this.top = c; else if (!this.alive && !this.state?.over && this.s.killcam) this.play(c); }
  private play(c: Clip) {
    this.reel = new Reel(c); this.view.cut(); const by = this.reel.info.get(c.by), who = this.reel.info.get(c.id), gun = WEAPONS[c.w]?.name ?? '';
    this.hud.reel({ kind: c.k === 'top' ? 'Bester Abschuss der Runde' : 'Killcam', name: by?.name ?? '', color: by?.color ?? 0xefe3c8, how: c.k === 'top' ? [`gegen ${c.id === this.id ? 'dich' : who?.name ?? ''}`, gun, ...c.tags] : [gun, c.head ? 'Kopftreffer' : '', c.dist >= 3 ? `${c.dist} m` : '', c.hp ? `hatte noch ${c.hp} Leben` : ''] });
  }
  private stopReel() { if (!this.reel) return; this.reel = null; this.hud.reel(null); this.view.cut(); }
  /** Leertaste: Killcam oder besten Abschuss überspringen. Die ersten Momente zählen nicht, da hüpfen viele noch */
  private skip() {
    const r = this.reel; if (!r || r.age < 0.45 || r.skipped) return; r.skipped = true;
    if (r.clip.k === 'kill') { this.say({ t: 'skip' }); if (this.respawn < 30) return; } this.stopReel();
  }

  private load(map: MapId, mode: ModeId) {
    this.stopReel(); this.top = null; this.overT = 99; this.ghost = null;
    this.map = getMap(map); this.world = new World(this.map.solids, ...this.map.area); this.doors = -1; this.spotAt = -1; if (this.map.story) this.world.close(closedDoors(this.map.story, 0)); this.mode = mode; this.snaps = []; this.pending = []; this.out = []; this.views = []; this.pace.reset(); this.idle = false; this.folk = null; this.dealt.clear();
    this.reach = null; this.watch = 0; this.karte.load(this.map); this.view.load(this.map, this.world, gfxOf(this.s)); this.steps.clear(); this.sound.air(map, this.s.time === 'nacht'); this.sound.rain(this.view.air.rain); this.cues(); this.onLoad();
  }

  /** Was ankommt, während der Ladescreen erst noch erscheint. null = alles gleich verarbeiten */
  private queue: ServerMsg[] | null = null;
  private take(m: ServerMsg) {
    if (this.queue) { this.queue.push(m); return; } if ((m.t !== 'welcome' && m.t !== 'round') || this.view.has(getMap(m.map), gfxOf(this.s))) { this.msg(m); return; }
    this.queue = []; this.onBuild(m.map, m.mode, () => { const q = this.queue ?? []; this.queue = null; if (this.closed) return; this.msg(m); for (const x of q) this.take(x); });
  }
  private msg(m: ServerMsg) {
    if (m.t === 'cheats') this.allow(m.c);
    else if (m.t === 'welcome') { this.allow(null); this.id = m.id; this.room = m.room; this.load(m.map, m.mode); if (!this.s.killcam) this.camera(); }
    else if (m.t === 'room') { if (!m.vote.length) this.ballot = -1; this.lobby = m; this.showVote(); }
    else if (m.t === 'round') { this.load(m.map, m.mode); this.hud.quiet(); this.feats.reset(); this.sound.bell(); }
    else if (m.t === 'state') {
      const was = this.state?.over; this.state = m; this.panel.fit(m); this.gates(m); this.crowd(m); this.onRoom(); this.stateAt = performance.now(); this.info = new Map(m.players.map((p) => [p.id, p])); if (m.over && !was) { if (was === null && m.top) { this.overT = 0; this.stopReel(); this.hud.note(m.over, TOP_AT + 0.2); } else this.stopReel(); this.sound.bell(); if (this.feats.over(m, this.id, this.mode, this.map.id)) this.ghost?.save(); }
      const so = m.party?.solo; if (so && this.mode === 'lauf') this.ghost ??= new Ghost(bestKey('lauf', this.map.id, 0, so.day));
      const z = m.zone >= 0 ? this.map.zones[m.zone] : so?.at ? { ...so.at, r: 2.4 } : null; this.view.setZone(z, [0xd8432b, 0x2a78b5, 0xffffff][m.holder] ?? 0xe3a72f);
    } else if (m.t === 'perks') { this.own = m.k; this.perks = cheated(m.k, this.cheats); this.maxHp = m.maxHp; this.lv = m.lv; this.offer = m.offer; this.hud.cards(m.offer, m.lv, m.more, this.input.touch, this.pick);
    } else if (m.t === 'ev') {
      const mine = m.l.filter((e) => e.e === 'kill' && e.by === this.id && e.id !== this.id).map((e) => (e as { id: number }).id);
      for (const e of m.l) this.event(e, mine);
    }
  }

  /** Wer dazukommt oder geht, steht kurz im Bild */
  private crowd(m: State) {
    const now = new Map(m.players.filter((p) => !p.bot && !isMob(p.look)).map((p) => [p.id, p.name])), old = this.folk; this.folk = now; if (!old) return;
    const names = new Set(old.values()); for (const [id, n] of now) if (!old.has(id) && id !== this.id && !names.has(n)) { this.hud.line(n, 'ist dabei'); this.sound.pickup(); }
    const left = new Set(now.values()); for (const n of old.values()) if (!left.has(n)) this.hud.line(n, 'ist weg');
  }

  /** gone: wen wir in diesem Augenblick ausgeschaltet haben */
  private event(e: GameEvent, gone: number[]) {
    if (this.reel && !this.playing && MUTED.has(e.e)) return;
    const name = (id: number) => this.info.get(id)?.name ?? '?', col = (id: number) => this.info.get(id)?.color ?? 0xefe3c8;
    if (e.e === 'shot') {
      if (e.id === this.id && !this.playing) return;
      const p = this.views.find((v) => v.id === e.id); if (!p) return;
      this.sound.shot(e.w, p, fit(WEAPONS[e.w], p.kit).quiet, e.id); this.view.shot(e.id);
      const s = Math.sin(p.yaw), c = Math.cos(p.yaw), mx = p.x - s * 0.9 + c * 0.2, my = p.y + 1.15, mz = p.z - c * 0.9 - s * 0.2;
      if (e.w !== FLAME && !WEAPONS[e.w].melee) for (let i = 0; i < e.p.length && i < 9; i += 3) this.sound.bullet(mx, my, mz, e.p[i], e.p[i + 1], e.p[i + 2]);
      if (ENERGY[e.w]) { if (e.p.length) for (let i = 0; i < e.p.length; i += 3) this.view.fx.energy.shot(e.w, mx, my, mz, e.p[i], e.p[i + 1], e.p[i + 2], i === 0); else this.view.fx.energy.muzzle(e.w, mx, my, mz, -s, 0, -c); }
      else if (e.w === FLAME) { const p0 = e.p.length >= 3 ? Math.hypot(e.p[0] - mx, e.p[1] - my, e.p[2] - mz) || 1 : 0; if (p0) this.view.fx.flame(mx, my, mz, (e.p[0] - mx) / p0, (e.p[1] - my) / p0, (e.p[2] - mz) / p0); } else if (!WEAPONS[e.w].melee) for (let i = 0; i < e.p.length; i += 3) { this.view.fx.tracer(mx, my, mz, e.p[i], e.p[i + 1], e.p[i + 2], e.w === 2 || e.w === 16 ? 0.055 : 0.022, tracerColor(p.kit)); if (i < 9) this.view.fx.burst(e.p[i], e.p[i + 1], e.p[i + 2], 2, 0xcbb894, 1.6, 0.05, 0.3); }
    } else if (e.e === 'boom') {
      this.view.corpses.blast(e.x, e.y, e.z, e.r); if (ENERGY[e.w]) this.view.fx.energy.boom(e.w, e.x, e.y, e.z, e.r); else this.view.fx.boom(e.x, e.y, e.z, e.r); if (e.r === 0) { this.sound.clink(e); return; } this.sound.boom(e, 1, e.r);
      const d = Math.hypot(e.x - this.move.x, e.y - this.move.y, e.z - this.move.z); this.shake = Math.max(this.shake, clamp(1 - d / 14, 0, 1) * Math.min(0.7, e.r * 0.2));
    } else if (e.e === 'hole') { this.view.fx.hole(e.x, e.y, e.z, e.r, e.t); this.sound.hole(e);
    } else if (e.e === 'rise') { this.view.fx.energy.rise(e.x, e.y, e.z, e.r); this.sound.growl(e, e.r);
    } else if (e.e === 'aura') {
      if (e.k === 'mark') { this.view.story?.mark(e.x, e.y, e.z, e.r, e.r > 2.5); this.sound.tick(e, true); return; } this.view.fx.energy.aura(e.k, e.x, e.y, e.z, e.r);
      if (e.k === 'scream') { this.sound.scream(e); this.view.fx.wave(e.x, e.y + 1.4, e.z, 0, 1, 0, e.r, 0.12, 0.6, 2); } else if (e.k === 'blink') this.sound.zap(e); else if (e.k === 'break') { this.sound.clink(e); this.view.fx.burst(e.x, e.y + 1, e.z, 14, 0x6b7680, 5, 0.12, 0.9); } else this.sound.growl(e, 1.6);
    } else if (e.e === 'heal') { this.view.fx.energy.heal(e.p);
    } else if (e.e === 'stomp') {
      this.view.fx.energy.stomp(e.x, e.y, e.z, e.r); this.view.fx.wave(e.x, e.y + 0.06, e.z, 0, 1, 0, e.r, 0.1, 0.45, 2); this.view.fx.burst(e.x, e.y + 0.1, e.z, 16, 0xcbb894, 5, 0.14, 0.7); this.sound.stamp(1, e); this.sound.boom(e, 0.6);
      this.shake = Math.max(this.shake, clamp(1 - Math.hypot(e.x - this.move.x, e.z - this.move.z) / 16, 0, 1) * 0.6);
    } else if (e.e === 'arc') { this.view.fx.energy.arc(e.p); if (e.p.length > 2) this.sound.zap({ x: e.p[0], y: e.p[1], z: e.p[2] });
    } else if (e.e === 'hit') {
      this.feats.hit();
      const now = performance.now(), d = this.dealt.get(e.id), sum = (d && now - d.at < 5000 ? d.sum : 0) + e.dmg, last = gone.includes(e.id); if (last) this.dealt.delete(e.id); else this.dealt.set(e.id, { sum, at: now });
      if (!last) { this.sound.hit(e.head, clamp(sum / 100, 0, 1)); this.view.jolt(e.id, clamp(e.dmg / 45, 0.35, 1)); this.buzz(10); }
      this.hud.hit(e.id, e.head, e.dmg, e.x, e.y, e.z, last, this.s.dmgNumbers); this.bleed(e, { x: this.move.x, y: this.move.y + EYE, z: this.move.z }, this.info); this.view.fx.burst(e.x, e.y, e.z, 3, 0xffd890, 3.4, 0.035, 0.3);
    } else if (e.e === 'hurt') { this.sound.hurt(); this.killer = e.from; this.shake = Math.max(this.shake, Math.min(0.4, e.dmg / 90)); if (e.from !== this.id) this.hud.hurt(e.x - this.move.x, e.z - this.move.z); }
    else if (e.e === 'kill' && isMob(this.info.get(e.id)?.look)) {
      // Zombies: nur das Nötigste, sonst deckt eine Welle den Bildschirm zu
      const look = this.info.get(e.id)!.look!, k = scaleOf(look), mine = e.by === this.id, from = mine ? this.move : this.views.find((p) => p.id === e.by), c = col(e.id); this.sound.splat(e, k);
      const down = !this.reel && this.fall(e, from, this.info, mine);
      if (!this.s.gore) this.view.fx.burst(e.x, e.y + 0.9 * k, e.z, (down ? 5 : 14) * k, c, 5, 0.15 * k, 1.1, from ? (e.x - from.x) * 0.05 : 0, 0.6, from ? (e.z - from.z) * 0.05 : 0); if (!down || ENERGY[e.w]) this.view.fx.energy.dissolve(ENERGY[e.w] ? e.w : 26, e.x, e.y + 0.9 * k, e.z);
      if (mine) { const boss = isBoss(look); this.sound.kill(this.feats.mob(boss, e.w, e.head), e.head); this.hud.killed(name(e.id), e.head, c, this.s.flash, !boss); this.punch -= 0.02; this.buzz(20); }
    } else if (e.e === 'kill') {
      // Übungsziele wehren sich nicht: sie zählen wie Zombies, sonst wären alle Aufträge in einer Minute durch
      const drill = this.mode === 'ziele', w = WEAPONS[e.w], slot = this.gun.weapons.indexOf(e.w), chain = drill ? (e.by === this.id ? this.feats.mob(false, e.w, e.head) : 0) : this.feats.kill(e, this.id, { dist: Math.hypot(e.x - this.move.x, e.y - this.move.y, e.z - this.move.z), air: !this.move.grounded, slide: this.move.sliding,
        hp: this.alive ? this.hp : 0, life: (performance.now() - this.bornAt) / 1000, dry: !!w && !w.melee && !w.proj && w.mag > 2 && slot >= 0 && this.gun.ammo[slot] === 0, pair: gone.indexOf(e.id) === 1 });
      if (!drill) this.hud.feed(e.by ? name(e.by) : '', name(e.id), e.w, e.head, col(e.by), col(e.id), e.by === this.id || e.id === this.id);
      const from = e.by === this.id ? this.move : this.views.find((p) => p.id === e.by); if (!this.reel) { this.fall(e, from, this.info, e.by === this.id && e.id !== this.id, e.id === this.id); if (this.s.gore && e.id !== this.id) this.sound.splat(e, 0.8); } if (ENERGY[e.w]) this.view.fx.energy.dissolve(e.w, e.x, e.y + 0.9, e.z);
      if (e.id === this.id) { this.sound.die(); this.killer = e.by; this.deathCam = { x: e.x, y: e.y, z: e.z }; }
      else if (e.by === this.id) {
        this.sound.kill(chain, e.head); if (w && !w.melee && this.mode !== 'gungame') this.sound.rewind(); this.hud.killed(name(e.id), e.head, col(e.id), this.s.flash, drill); this.punch -= 0.035; this.buzz(35);
      }
    } else if (e.e === 'move') { if (e.id !== this.id || this.playing) this.trick(e.k, e.x, e.y, e.z, e.n, 0.5); }
    else if (e.e === 'mode') this.news(e, name);
    else if (e.e === 'spawn' && e.id === this.id) { this.watch = 0; this.input.yaw = e.yaw; this.input.pitch = 0; this.input.slot = 0; this.pending = []; this.err = { x: 0, y: 0, z: 0 }; this.recoil = 0; this.bornAt = performance.now(); this.hud.spawned(); }
  }

  /** Treffer an einem Lebenden: Blut in Schussrichtung, ohne Gore wie früher Splitter in seiner Farbe */
  private bleed(e: Extract<GameEvent, { e: 'hit' }>, eye: { x: number; y: number; z: number }, info: Map<number, PlayerInfo>) {
    const i = info.get(e.id); if (this.s.gore && propOf(i?.look) < 0) this.view.corpses.hit(e.x, e.y, e.z, e.x - eye.x, e.y - eye.y, e.z - eye.z, e.dmg, isMob(i?.look)); else this.view.fx.burst(e.x, e.y, e.z, 5, i?.color ?? 0xefe3c8, 2.6, 0.07, 0.5);
  }
  /** Jemand fällt um: Ragdoll und Blut, sonst zerspringt er wie früher in Würfel */
  private fall(e: Extract<GameEvent, { e: 'kill' }>, from: { x: number; z: number } | null | undefined, info: Map<number, PlayerInfo>, mine: boolean, self = false) {
    const i = info.get(e.id), look = i?.look ?? 0, mob = isMob(look), fx = this.view.fx, dx = from ? e.x - from.x : Math.random() - 0.5, dz = from ? e.z - from.z : Math.random() - 0.5, thing = propOf(look) >= 0, m = this.move;
    const state: RemoteState | null = self ? { id: e.id, x: e.x, y: e.y, z: e.z, yaw: this.input.yaw, pitch: 0, grounded: m.grounded, crouched: m.crouched, sliding: m.sliding, alive: true, aim: false, shield: false, hot: false, cold: false, weapon: this.gun.weapons[this.gun.slot], kit: this.gun.kits[this.gun.slot], hp: 1, lean: 0 } : null;
    const gore = thing ? 0 : this.s.gore, down = this.view.die(e.id, { x: e.x, y: e.y, z: e.z, dx, dz, w: e.w, head: e.head, mob, boss: isBoss(look), gore, ragdoll: this.s.ragdoll }, state && i ? { state, info: i } : undefined);
    if (!mob) fx.wreck(e.x, e.y + 0.9, e.z, i?.color ?? 0xefe3c8, dx, dz, e.head, mine, gore && !thing ? 0 : down ? 1 : 2); return down;
  }

  /** Ereignis aus einer Aufnahme, gesehen mit den Augen des Schützen */
  private replayed(e: GameEvent) {
    const r = this.reel!, c = r.clip, fx = this.view.fx, col = (id: number) => r.info.get(id)?.color ?? 0xefe3c8;
    if (e.e === 'shot' && e.id === c.by && r.me) {
      const w = WEAPONS[e.w], kit = r.me.kit; this.sound.shot(w.id, null, fit(w, kit).quiet); this.view.gun.shot(w.kick, w.melee, w.quiet ? 0 : this.s.flash, 0, ENERGY[w.id]?.[0]);
      const { x, y, z } = this.view.gun.spot(this.spot, this.view.cam), [dx, dy, dz] = dirFrom(r.eye.yaw, r.eye.pitch);
      if (!e.p.length) { if (ENERGY[w.id]) fx.energy.muzzle(w.id, x, y, z, dx, dy, dz); return; }
      if (w.id === FLAME) { fx.flame(x, y, z, dx, dy, dz); return; } if (w.melee) return;
      for (let i = 0; i < e.p.length; i += 3) { const [a, b, d] = [e.p[i], e.p[i + 1], e.p[i + 2]]; if (ENERGY[w.id]) fx.energy.shot(w.id, x, y, z, a, b, d, i === 0); else { fx.tracer(x, y, z, a, b, d, w.id === 2 || w.pierce ? 0.05 : 0.018, tracerColor(kit)); if (i < 9) fx.burst(a, b, d, 3, 0xcbb894, 1.8, 0.05, 0.35); } }
    } else if (e.e === 'hit') {
      const last = e.id === c.id && c.ev.some(([t, k]) => k.e === 'kill' && k.id === e.id && Math.abs(t - c.from - r.t) < 1.5); this.view.jolt(e.id, clamp(e.dmg / 45, 0.35, 1)); this.sound.hit(e.head, 0.5); this.hud.hit(e.id, e.head, e.dmg, e.x, e.y, e.z, last, this.s.dmgNumbers); this.bleed(e, r.eye, r.info);
    } else if (e.e === 'kill') {
      // Der Getroffene steht im Bild dort, wo der Schütze ihn gesehen hat
      const q = this.views.find((p) => p.id === e.id) ?? e, mine = e.by === c.by; this.fall({ ...e, x: q.x, y: q.y, z: q.z }, mine ? r.eye : this.views.find((p) => p.id === e.by), r.info, mine); if (ENERGY[e.w]) fx.energy.dissolve(e.w, q.x, q.y + 0.9, q.z);
      if (mine) { this.sound.kill(1, e.head); this.hud.killed('', e.head, col(e.id), this.s.flash, true); }
    } else { this.playing = true; this.event(e, []); this.playing = false; }
  }

  /** Bild und Ton zu einem Trick, für einen selbst und für alle anderen gleich */
  private trick(k: number, x: number, y: number, z: number, n: number, power: number, mine = false) {
    const fx = this.view.fx, at = mine ? null : { x, y, z };
    if (k & Fx.BOUNCE) {
      const nx = Math.abs(n) === 1 ? n : 0, nz = Math.abs(n) === 2 ? n / 2 : 0;
      fx.wave(x - nx * 0.38, y + 0.9, z - nz * 0.38, nx, 0, nz, 1.15); fx.burst(x - nx * 0.4, y + 0.8, z - nz * 0.4, 9, 0xffc861, 3.6, 0.05, 0.45, nx, 0.5, nz); this.sound.bounce(mine ? this.move.bounces - 1 : 0, at);
    }
    if (k & Fx.STAMP) { fx.wave(x, y + 0.05, z, 0, 1, 0, mine ? 2.4 + power : 1.2 + power, 0.1, 0.36, mine ? 1 : 2); fx.burst(x, y + 0.08, z, 6 + power * 10, 0xcbb894, 2.6, 0.09, 0.5); fx.dust(x, y + 0.1, z, 0, 0.3, 0, 0xcbb894); this.sound.stamp(power, at); }
    if (k & Fx.RELEASE) { fx.wave(x, y, z, 0, 1, 0, 0.9, 0.5, 0.4); this.sound.release(at); }
    if (k & Fx.DASH && !mine) { fx.burst(x, y + 0.7, z, 5, 0xefe3c8, 1.6, 0.06, 0.35); this.sound.dash(at); }
    if (k & Fx.HOT) fx.burst(x, y + 1, z, 16, 0xffcf33, 4.5, 0.06, 0.7);
  }

  /** Was die eigene Figur gerade gemacht hat */
  private tricks(m: MoveState, press: number) {
    const f = m.fx, kick = this.s.shake;
    if (f & (Fx.BOUNCE | Fx.STAMP | Fx.RELEASE | Fx.HOT)) this.trick(f, m.x, m.y, m.z, m.wallX ? m.wallX : m.wallZ * 2, f & Fx.STAMP ? m.press : press, true);
    if (f & Fx.BOUNCE) { this.wideTo += 8 * kick; this.tipTo += (m.bounces % 2 ? 0.06 : -0.06) * kick; this.view.gun.jolt(0.8); }
    if (f & Fx.DIVE) this.sound.slide();
    if (f & Fx.STAMP) { this.dipV -= 3.4 + m.press * 5; this.view.gun.jolt(1.6); }
    if (f & Fx.RELEASE) { this.wideTo += (5 + press * 7) * kick; this.view.gun.jolt(-1); }
    if (f & Fx.CLICK) this.sound.click(m.spinQ);
    if (f & Fx.HOT) { this.sound.hot(); this.hud.dash(); this.hud.trick('Turbo'); }
    else if (f & Fx.LINK && m.hot === 0) { if (m.chain > 1) this.sound.link(m.chain); this.hud.trick(TRICK_NAMES[m.last]); }
    if (this.feats.teaching) { if (f & Fx.BOUNCE) this.feats.learn('BOUNCE'); if (f & Fx.STAMP) this.feats.learn('STAMP'); if (f & Fx.LINK && m.last === Trick.SPIN) this.feats.learn('SPIN'); }
  }

  private buzz(ms: number) { if (this.input.touch && this.s.shake > 0) navigator.vibrate?.(ms); }

  /** Was in den Modi mit Marken, Krone und Infektion passiert */
  private news(e: Extract<GameEvent, { e: 'mode' }>, name: (id: number) => string) {
    const me = e.id === this.id;
    if (e.k === 'koop') { koopNews(e, this.mode, this.id, name, this.state?.koop, this.hud, this.sound); return; }
    if (e.k === 'story') { storyNews(e, this.id, name, this.state?.story, this.hud, this.sound); return; }
    if (e.k === 'whistle') { const p = me ? this.move : this.views.find((q) => q.id === e.id); if (p) this.sound.whistle(me ? null : p); if (me) this.hud.note('Gepfiffen', 1); return; }
    if (soloNews(e, this.state?.party?.solo, this.input.touch ? 'Laden' : keyName(this.s.keys.laden), this.hud, this.sound)) return;
    if (partyNews(e, this.id, name, this.hud, this.sound, this.info.get(this.id)?.team ?? -1)) return;
    if (lastNews(e, this.id, this.map, this.state, this.hud, this.sound, (c) => this.view.fx.energy.found(c.x, c.y + 0.5, c.z))) return;
    if (e.k === 'gold') { this.hud.note(me ? 'Du hast die Krone: renn!' : `${name(e.id)} hat die Krone`); if (me) this.sound.stage(); else this.sound.clink(); }
    else if (e.k === 'infected') { this.hud.note(me ? 'Du bist infiziert! Steck alle an' : `${name(e.id)} ist infiziert: Abstand halten`, 2.6); this.sound.bell(); }
    else if (e.k === 'wave') { this.hud.note(`Welle ${e.n}`, 2.4); this.sound.horn(false); }
    else if (e.k === 'boss') { this.hud.note(`Welle ${e.n}: ${KINDS[e.id]?.boss ?? 'Ein Boss kommt'}`, 3.4); this.sound.horn(true); }
    else if (e.k === 'only') { this.hud.note(`Welle ${e.n}: Nur ${KINDS[e.id]?.many ?? KINDS[e.id]?.name}`, 3.4); this.sound.horn(false); }
    else if (e.k === 'rest') { this.hud.note(`${this.mode === 'bosse' ? 'Runde' : 'Welle'} ${e.n} geschafft`, 2.4); this.sound.finish(true); }
    else if (e.k === 'second') { this.hud.note(me ? 'Zweite Chance!' : `${name(e.id)} steht wieder auf`, 2); this.sound.release(); }
    else if (e.k === 'last') { this.hud.note(me ? 'Nur du bist noch gesund!' : `Nur ${name(e.id)} ist noch gesund`, 2.6); this.sound.bell(); }
    else if (e.k === 'loot') { if (me) { this.hud.note(e.n === Loot.POWER ? `${LOOT_NAMES[e.n]}, ${POWER_TIME} Sekunden` : LOOT_NAMES[e.n], 2.2); this.sound.stage(); } else if (e.n === Loot.POWER) { this.hud.note(`${name(e.id)} macht doppelten Schaden`, 2); this.sound.bell(); } }
    else if (!me) return;
    else if (e.k === 'key') { this.hud.note(e.n >= MAX_KEYS ? 'Mehr geht nicht: ab zur Abgabe' : e.n === 1 ? 'Marke eingesammelt' : `${e.n} Marken dabei`); this.sound.clink(); }
    else if (e.k === 'back') { this.hud.note('Marke gerettet'); this.sound.clink(); }
    else { this.hud.note(e.n === 1 ? '1 Punkt fürs Team' : `${e.n} Punkte fürs Team`, 2); this.sound.stage(); }
  }

  /** Alles, was liegt oder getragen wird */
  private loot(list: RemoteState[]): Shown[] {
    const s = this.state; if (!s) return [];
    const out: Shown[] = (this.map.loot ?? []).filter((_, i) => s.loot >> i & 1).map((l) => ({ kind: l.kind, x: l.x, y: l.y + 0.5, z: l.z, s: 1.15 })); for (const o of s.items.map((i) => ({ kind: i.kind, x: i.x, y: i.y + 0.45, z: i.z, s: i.kind === 2 ? 1.25 : 1 }))) out.push(o);
    for (const p of list) {
      if (!p.alive) continue;
      if (p.id === s.gold) out.push(this.mode === 'bombe' ? { kind: 4, x: p.x, y: p.y + 2.5, z: p.z, s: 1 } : { kind: 2, x: p.x, y: p.y + (this.mode === 'riese' ? 3.4 : 2.05), z: p.z, s: this.mode === 'riese' ? 1.1 : 0.7 });
      const i = this.info.get(p.id), n = i?.carry ?? 0; if (i?.drone) out.push(this.drone(p.x, p.y, p.z, p.id));
      if (this.mode !== 'flucht') for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2 + performance.now() / 700, r = n > 1 ? 0.38 : 0; out.push({ kind: 1 - i!.team, x: p.x + Math.cos(a) * r, y: p.y + 2.4, z: p.z + Math.sin(a) * r, s: 0.45 }); }
    }
    s.party?.flags?.forEach((f, t) => { const c = f.by === this.id ? null : list.find((p) => p.id === f.by && p.alive); if (f.by !== this.id) out.push({ kind: 20 + t, x: c?.x ?? f.x, y: (c?.y ?? f.y) + (c ? 0.9 : 0), z: c?.z ?? f.z, s: 1 }); });
    // Die eigene Drohne schwebt schräg vor einem, damit man sie auch sieht
    if (this.alive && this.info.get(this.id)?.drone) { const w = this.input.yaw - 0.75; out.push(this.drone(this.move.x - Math.sin(w) * 1.6, this.move.y + 0.35, this.move.z - Math.cos(w) * 1.6, 0)); }
    return out;
  }
  /** Goldene Enten: noch nicht gefundene stehen auf der Map und quaken, wenn man nahe ist */
  private ducks(dt: number, out: Shown[]) {
    const id = this.map.id as MapId, m = this.move; let near = Infinity, at: number[] | null = null;
    DUCKS[id].forEach((d, i) => {
      if (this.feats.hasDuck(id, i)) return; const l = Math.hypot(d[0] - m.x, d[1] - m.y, d[2] - m.z);
      if (this.alive && l < 1.3) { this.feats.found(id, i); this.sound.quack(null, true); this.view.fx.energy.found(d[0], d[1] + 0.4, d[2]); return; }
      out.push({ kind: 5, x: d[0], y: d[1] + 0.12, z: d[2], s: 1 }); if (l < near) { near = l; at = d; }
    });
    if (this.alive) this.map.places?.forEach((p, i) => { if (Math.hypot(p.x - m.x, p.z - m.z) < p.r && Math.abs(p.y - m.y) < 2) this.feats.place(id, i); });
    if ((this.quackT -= dt) <= 0) { this.quackT = 2.5 + Math.random() * 3; if (at && near < 11 && this.alive) this.sound.quack({ x: at[0], y: at[1], z: at[2] }); }
  }
  private quackT = 3;
  private drone(x: number, y: number, z: number, n: number): Shown { const w = performance.now() / 900 + n, r = n ? 0.7 : 0.08; return { kind: 3, x: x + Math.cos(w) * r, y: y + 2, z: z + Math.sin(w) * r, s: 0.42 }; }

  /** Wohin der Pfeil zeigt und was daran steht */
  private marker(list: RemoteState[], team: number): { x: number; y: number; z: number; text: string } | null {
    const s = this.state; if (!s || s.over) return null;
    // Story: der Pfeil zeigt zur Aufgabe, bei den letzten Zombies einer Welle zu denen
    if (s.story && this.map.story) { const t = task(this.map.story, s.story).at; if (t && (s.wave?.pause || (s.wave?.left ?? 9) > 3 || s.story.step === Step.BOSS)) return { ...t, text: t.name }; if (s.story.step === Step.BOSS) return null; }
    const so = s.party?.solo; if (so) { if (so.at) return { ...so.at, text: so.n + 1 === so.of ? 'Ziel' : `Punkt ${so.n + 1}` }; const o = this.mode === 'duell' ? list.find((p) => p.alive) : undefined; return o ? { x: o.x, y: o.y, z: o.z, text: so.foe } : null; }
    if (s.koop && this.mode !== 'sturm') { const t = koopMark(this.mode, s.koop, this.id, this.move, !!s.wave?.pause, v0(this.view.koop.pos)); if (t || (s.wave?.left ?? 9) > 3 || this.mode === 'roboter' || this.mode === 'flucht') return t; }
    if (s.zone >= 0) return { ...this.map.zones[s.zone], text: this.mode === 'marken' ? 'Abgabe' : '' };
    // Die letzten Zombies soll man nicht suchen müssen
    if (s.wave) { if (s.wave.pause || s.wave.left > 3) return null; let b: RemoteState | null = null, bd = Infinity; for (const p of list) if (p.alive && isMob(this.info.get(p.id)?.look)) { const d = Math.hypot(p.x - this.move.x, p.z - this.move.z); if (d < bd) { bd = d; b = p; } } return b && { x: b.x, y: b.y, z: b.z, text: this.info.get(b.id)!.name }; }
    const last = s.party?.last; if (last) { const z = zoneAt(last.zone, this.since), y = this.map.zones.reduce((a, c) => (Math.hypot(c.x - z.x, c.z - z.z) < 12 ? c.y : a), 0); return Math.hypot(this.move.x - z.x, this.move.z - z.z) > z.r - 1 ? { x: z.x, y, z: z.z, text: 'Zurück in den Kreis' } : null; }
    const fl = s.party?.flags, ring = s.party?.ring;
    if (fl && team >= 0) { const [mine, foe] = [fl[team], fl[1 - team]], thief = list.find((p) => p.id === mine.by && p.alive); if (foe.by === this.id) return { ...s.party!.bases![team], text: 'Eure Basis' }; if (!mine.home) return { ...(thief ?? mine), text: thief ? 'Dieb' : 'Eure Flagge' }; const pal = list.find((p) => p.id === foe.by && p.alive); return { ...(pal ?? foe), text: pal ? 'Träger' : 'Flagge' }; }
    if (ring && Math.hypot(this.move.x - ring.x, this.move.z - ring.z) > ringR(ring, (performance.now() - this.stateAt) / 1000) - 1) return { ...ring, text: 'Zurück in den Kreis' };
    const f = s.items.find((i) => i.kind === 2); if (f) return { ...f, text: 'Krone' };
    const chase = s.gold && s.gold !== this.id ? s.gold : this.mode === 'infektion' && team === 0 && s.teams[1] === 1 ? s.players.find((p) => p.team === 1)?.id : 0;
    const p = chase ? list.find((q) => q.id === chase && q.alive) : null; return p ? { x: p.x, y: p.y, z: p.z, text: this.info.get(p.id)?.name ?? '' } : null;
  }

  private snap(q: Snapshot) {
    this.snaps.push(q); if (this.snaps.length > 30) this.snaps.shift();
    this.heard = performance.now(); this.pace.arrive(q.tick, this.heard / 1000);
    const was = this.alive; this.alive = q.hp > 0; this.hp = q.hp; this.respawn = q.respawn;
    const gunBefore = this.gun.weapons[0], px = this.move.x, py = this.move.y, pz = this.move.z;
    this.pending = this.pending.filter((c) => c.seq > q.ack);
    this.move = q.move; this.gun = q.gun;
    if (!this.alive) { this.pending = []; return; }
    if (this.mode === 'gungame' && was && this.gun.weapons[0] !== gunBefore) { const up = LADDER.indexOf(this.gun.weapons[0]); this.hud.stage(up + 1, LADDER.length, WEAPONS[this.gun.weapons[0]].name); this.sound.stage(); }
    for (const c of this.pending) { stepBody(this.move, c, this.world, inHand(this.gun).speed, this.perks); if (stepGun(this.gun, (c.buttons & Btn.FIRE) !== 0, (c.buttons & Btn.RELOAD) !== 0, c.slot, DT, this.perks)) recoilPush(this.move, c.yaw, c.pitch, inHand(this.gun)); }
    this.move.fx = 0;
    const dx = px - this.move.x, dy = py - this.move.y, dz = pz - this.move.z, d = Math.hypot(dx, dy, dz);
    if (!was || d > 5) { this.prev = { x: this.move.x, y: this.move.y, z: this.move.z }; this.err = { x: 0, y: 0, z: 0 }; }
    else if (d > 0.002) { this.err.x += dx; this.err.y += dy; this.err.z += dz; this.prev.x -= dx; this.prev.y -= dy; this.prev.z -= dz; }
  }

  private get viewTick() { return this.pace.view(performance.now() / 1000); }

  /** Paket jetzt losschicken? Gebündelt schont es das Tageskontingent, aber Schuss, Sprung, Dash und Losrennen sollen nicht warten */
  private ready(c: Cmd) {
    const s = this.sent, calm = !c.buttons && !s.b && c.yaw === s.yaw && c.pitch === s.pitch && c.slot === s.slot && stands(this.move), n = this.out.length;
    const now = (c.buttons & ~s.b & (Btn.FIRE | Btn.JUMP | Btn.DASH | Btn.CROUCH)) !== 0 || c.slot !== s.slot || (c.buttons !== 0 && !s.b && n > 1);
    s.b = c.buttons; s.yaw = c.yaw; s.pitch = c.pitch; s.slot = c.slot; this.extra = Math.min(3, this.extra + DT * 4); if (this.local) return n >= 2;
    if (now && this.extra >= 1) { this.extra--; return true; }
    // Volle Räume schicken etwas seltener, damit das Kontingent auch für einen langen Abend reicht
    return n >= (calm ? CMDS_IDLE : (this.folk?.size ?? 0) > 6 ? CMDS_PER_PACKET + 1 : CMDS_PER_PACKET);
  }
  /** Kommt eine Weile nichts mehr an, soll man wissen, dass es an der Leitung liegt */
  private stall() {
    const on = !this.local && !this.away && this.heard > 0 && performance.now() - this.heard > 1200; if (on === this.stuck) return;
    this.stuck = on; if (!this.away) this.hud.link(on ? 'Deine Verbindung hakt gerade' : null);
  }

  private trig = 0; private keyed = 0;
  /** Cheat: Blick auf den Kopf, der am nächsten am Fadenkreuz und zu sehen ist */
  private lockOn() {
    const [x, y, z] = eyeOf(this.move, this.input.yaw), [fx, fy, fz] = dirFrom(this.input.yaw, this.input.pitch), team = this.info.get(this.id)?.team ?? -1; let best = 0.75;
    let yaw = this.input.yaw, pitch = this.input.pitch;
    for (const p of this.views) {
      const i = this.info.get(p.id); if (!p.alive || p.shield || !i || (team >= 0 && i.team === team)) continue;
      const k = scaleOf(i.look), big = skullOf(i.look), prop = propOf(i.look) >= 0, tx = p.x + Math.cos(p.yaw) * p.lean * LEAN_OUT, ty = p.y + (prop ? 0.4 : heightOf(p) * k + HEAD_H * k * (big / 2 - 1)), tz = p.z - Math.sin(p.yaw) * p.lean * LEAN_OUT;
      const dx = tx - x, dy = ty - y, dz = tz - z, l = Math.hypot(dx, dy, dz) || 1, near = (dx * fx + dy * fy + dz * fz) / l;
      if (near > best && this.world.sees(x, y, z, tx, ty, tz)) { best = near; yaw = Math.atan2(-dx, -dz); pitch = Math.asin(dy / l); }
    }
    this.input.yaw = yaw; this.input.pitch = clamp(best > 0.75 ? pitch - this.recoil : pitch, -1.54, 1.54);
  }
  private tick() {
    const m = this.move, keys = this.input.take(), buttons = this.perks.still ? 0 : keys; if (keys & ~this.held & Btn.JUMP) this.skip(); this.held = keys; this.trig = buttons;
    if (this.cheats?.aim && buttons & (Btn.FIRE | Btn.AIM) && this.alive && !this.reel) this.lockOn();
    const c: Cmd = { seq: ++this.seq, buttons, yaw: this.input.yaw, pitch: clamp(this.input.pitch + this.recoil, -1.55, 1.55), slot: this.input.slot, viewTick: this.viewTick };
    if (isLast(this.mode) && !this.alive && keys & ~this.keyed & Btn.FIRE) this.watch = -this.watch; this.keyed = keys;
    if (this.idle === this.input.locked) { this.idle = !this.input.locked; this.out = []; this.say({ t: 'pause', on: this.idle }); }
    // Wer raus ist, Pause macht oder die Tafel ansieht, schickt nichts. Das schont das Kontingent
    if (this.idle || this.away || !this.alive || this.state?.over) { this.out = []; this.pending = []; this.prev.x = m.x; this.prev.y = m.y; this.prev.z = m.z; return; }
    this.out.push(c); if (this.ready(c)) { this.conn.send(encodeCmds(this.out, this.local ? 0 : this.pace.newest)); this.out = []; }
    this.pending.push(c); if (this.pending.length > 90) this.pending.shift();
    this.prev.x = m.x; this.prev.y = m.y; this.prev.z = m.z;
    const y = m.y, press = m.press, vy = m.vy, g = this.gun, w0 = inHand(g);
    stepBody(m, c, this.world, w0.speed, this.perks);
    this.tricks(m, press);
    // Stufen weich nehmen
    if (m.grounded && m.y - y > 0.06 && m.y - y < 0.6) { this.stepY -= m.y - y; this.prev.y += m.y - y; }
    if (m.fx & Fx.JUMP || m.fx & Fx.VAULT) { this.sound.jump(); this.dipV -= 0.35; this.view.gun.jolt(0.35); } if (m.fx & Fx.WALLJUMP) { this.sound.jump(); this.sound.land(); this.view.fx.burst(m.x - m.wallX * 0.4, m.y + 0.3, m.z - m.wallZ * 0.4, 6, 0xcbb894, 1.5, 0.08, 0.4); }
    if (m.fx & Fx.LAND) { const hard = clamp(-vy / 14, 0.25, 1); this.sound.land(null, hard); this.dipV -= 2.6 * hard; this.view.gun.jolt(1.5 * hard); this.view.fx.burst(m.x, m.y + 0.05, m.z, 5, 0xcbb894, 1.4, 0.08, 0.4); } if (m.fx & Fx.SLIDE) this.sound.slide(); if (m.fx & Fx.DASH) { this.sound.dash(); this.wideTo += 5 * this.s.shake; this.view.gun.jolt(0.5); this.hud.dash(); this.feats.dash(); }
    if (this.feats.teaching) { if (Math.hypot(m.vx, m.vz) > 4) this.feats.learn('MOVE'); if (m.fx & Fx.JUMP) this.feats.learn('JUMP'); if (m.sliding) this.feats.learn('SLIDE'); if (Math.abs(m.lean) > 0.5) this.feats.learn('LEAN'); }
    if (m.sliding && Math.random() < 0.4) this.view.fx.burst(m.x, m.y + 0.06, m.z, 1, 0xcbb894, 1.3, 0.09, 0.45);
    this.stride = 0; if (m.grounded && !m.sliding) { const b = Math.floor(this.walk); this.walk += this.stride = Math.hypot(m.vx, m.vz) * DT / 2.4; if (Math.floor(this.walk) !== b) this.sound.step(this.sound.under(m.x, m.y, m.z), null, m.crouched ? 0.35 : 1); }
    if (stepGun(g, (buttons & Btn.FIRE) !== 0, (buttons & Btn.RELOAD) !== 0, c.slot, DT, this.perks)) { this.shoot(c); recoilPush(m, c.yaw, c.pitch, inHand(g)); }
  }

  private shoot(c: Cmd) {
    const m = this.move, w = inHand(this.gun), [ax, ey, az] = eyeOf(m, c.yaw), aim = (c.buttons & Btn.AIM) !== 0;
    this.feats.shot(); this.sound.shot(w.id, null, w.quiet, this.id, w.melee || w.mag < 4 ? 1 : this.gun.ammo[this.gun.slot] / magOf(w, this.perks)); this.view.gun.shot(w.kick, w.melee, w.quiet || w.proj?.slice ? 0 : this.s.flash, this.feats.heat, ENERGY[w.id]?.[0]); if (!this.cheats?.sharp) this.recoil += w.kick * (aim ? 0.7 : 1);
    this.punch = Math.min(0.06, this.punch + w.kick * 0.55); this.twist += (Math.random() < 0.5 ? -1 : 1) * w.kick * 0.3;
    if (!w.melee && !w.proj && !ENERGY[w.id] && ![2, 3, 8, 10, 13, 15, 27, 28].includes(w.id)) this.shell(2, 0.012 + w.kick * 0.2, w.id === 29 ? 0xc8371f : undefined);
    // Leuchtspuren starten genau an der Mündung, die man sieht
    const [fx, fy, fz] = dirFrom(c.yaw, c.pitch), { x: mx, y: my, z: mz } = this.view.gun.spot(this.spot, this.view.cam);
    if (w.proj) { if (ENERGY[w.id]) this.view.fx.energy.muzzle(w.id, mx, my, mz, fx, fy, fz); return; }
    const team = this.info.get(this.id)?.team ?? -1;
    shotDirs(c, w, m, this.id, this.cheats?.sharp).forEach(([dx, dy, dz], i) => {
      const h = this.world.ray(ax, ey, az, dx, dy, dz, w.range ?? 200); let t = h.t, foe = false;
      // Funken am Gegner sofort zeigen. Ob es zählt, sagt erst der Server: Trefferzeichen, Zahl und Ton kommen nur von ihm
      for (const p of this.views) { if (!p.alive || p.shield || (team >= 0 && this.info.get(p.id)?.team === team)) continue; const look = this.info.get(p.id)?.look, k = scaleOf(look), head = skullOf(look), q = hitFigure(ax, ey, az, dx, dy, dz, { ...p, scale: k, skull: head, prop: propOf(look) }, w.wide ?? 0, 0.3 + (w.wide ?? 0)).t; if (q < t) { foe = true; if (w.pierce) { if (i < 4) this.view.fx.burst(ax + dx * q, ey + dy * q, az + dz * q, 4, 0xfff0c4, 4, 0.03, 0.18, 0, 0.3, 0, 6); } else t = q; } }
      const x = ax + dx * t, y = ey + dy * t, z = az + dz * t;
      if (ENERGY[w.id]) this.view.fx.energy.shot(w.id, mx, my, mz, x, y, z, i === 0, h.nx, h.ny, h.nz);
      else if (w.id === FLAME) { if (i === 0) this.view.fx.flame(mx, my, mz, dx, dy, dz); } else if (!w.melee) this.view.fx.tracer(mx, my, mz, x, y, z, w.id === 2 || w.pierce ? 0.05 : 0.018, tracerColor(this.gun.kits[this.gun.slot]));
      if (foe && !w.pierce) { if (i < 4) this.view.fx.burst(x, y, z, 4, 0xfff0c4, 4, 0.03, 0.18, -dx, 0.3, -dz, 6); return; }
      if (h.solid && i < 3) this.view.fx.dust(x + h.nx * 0.08, y + h.ny * 0.08, z + h.nz * 0.08, h.nx, h.ny, h.nz, h.solid.color);
      if (h.solid && i < 5) this.view.fx.burst(x + h.nx * 0.04, y + h.ny * 0.04, z + h.nz * 0.04, 4, h.solid.color, 1.8, 0.055, 0.45, h.nx, h.ny + 0.3, h.nz);
      if (h.solid && i < 2 && !w.melee && w.id !== FLAME) this.sound.impact(x, y, z, h.solid.mat);
    });
  }

  private interpolate(): { list: RemoteState[]; proj: Snapshot['projectiles'] } {
    const s = this.snaps; if (!s.length) return { list: [], proj: [] };
    const t = this.viewTick; let i = s.length - 1; while (i > 0 && s[i].tick > t) i--;
    // Fehlt der nächste Stand noch, laufen alle bis zu zwei Ticks in ihrer Richtung weiter, statt stehen zu bleiben
    if (i > 0 && i === s.length - 1) i--;
    const a = s[i], b = s[Math.min(i + 1, s.length - 1)], gap = b.tick - a.tick, k = a === b ? 0 : clamp((t - a.tick) / gap, 0, 1 + 2 / gap), turn = Math.min(1, k), old = new Map(a.players.map((p) => [p.id, p]));
    const list = b.players.map((p) => { const o = old.get(p.id); if (!o || !o.alive || Math.hypot(p.x - o.x, p.z - o.z) > 4) return p; return { ...p, x: lerp(o.x, p.x, k), y: lerp(o.y, p.y, k), z: lerp(o.z, p.z, k), yaw: o.yaw + wrapAngle(p.yaw - o.yaw) * turn, pitch: lerp(o.pitch, p.pitch, turn), lean: lerp(o.lean, p.lean, turn) }; });
    const op = new Map(a.projectiles.map((p) => [p.id, p])); return { list, proj: b.projectiles.map((p) => { const o = op.get(p.id); return o ? { id: p.id, w: p.w, x: lerp(o.x, p.x, k), y: lerp(o.y, p.y, k), z: lerp(o.z, p.z, k) } : p; }) };
  }

  frame(dt: number) {
    // Übung wartet, bis die Map steht. Online läuft die Runde ohne uns weiter.
    if ((!this.view.ready && this.conn.local && this.id) || this.queue) return;
    // Allein hält das Menü das Spiel an
    const held = this.local && !this.input.locked && !!this.id; this.conn.update(held ? 0 : dt); if (!this.map || !this.id) return;
    if (!held) this.acc = Math.min(this.acc + dt, 0.15); while (this.acc >= DT) { this.acc -= DT; this.tick(); }
    this.time += dt; this.pace.step(dt); this.stall();
    // Aufnahme: Bild kommt aus dem Mitschnitt, bis man wieder einsteigt oder sie zu Ende ist
    const still = held ? 0 : dt; if (this.overT < 99) { this.overT += still; if (this.top && this.overT > TOP_AT && !this.reel) { this.play(this.top); this.top = null; this.overT = 99; } else if (this.overT > TOP_WAIT) this.overT = 99; }
    if (this.reel && (this.reel.done || (this.reel.clip.k === 'kill' && this.alive))) this.stopReel();
    const reel = this.reel; reel?.step(still);
    const { list, proj } = reel ? { list: reel.list(), proj: reel.proj() } : this.interpolate(), film = reel?.me ?? null, info = reel?.info ?? this.info, slow = dt * (reel?.rate ?? 1); this.views = list;
    const me = this.info.get(this.id), team = me?.team ?? -1, v = this.view, cam = v.cam, m = this.move, k = this.acc / DT, w = film ? WEAPONS[film.weapon] : inHand(this.gun);
    if (this.state?.wave) this.moan(dt, list);
    if (this.mode === 'bombe' && this.state?.gold && !this.state.over) { const h = this.state.gold === this.id ? m : list.find((p) => p.id === this.state!.gold); if (h) { this.ticker.update(dt, (this.state.party?.fuse ?? 0) - (performance.now() - this.stateAt) / 1000, h === m ? null : h, this.sound); } }
    for (const p of list) if (p.hot && p.alive && this.state?.wave) { if (Math.random() < dt * 30) v.fx.sparks.spray(p.x, p.y + 0.4 + Math.random() * 1.2, p.z, 3, Math.random() < 0.5 ? 0xff8a2a : 0xffdc6a, 1.2, 0.6, 0.07, 0, 0.9, 0, -4); } else if (p.hot && p.alive && Math.random() < dt * 14) v.fx.burst(p.x, p.y + 1.1, p.z, 1, 0xffcf33, 1.6, 0.05, 0.4);
    for (const p of list) if (p.cold && p.alive && Math.random() < dt * 30) v.fx.sparks.spray(p.x, p.y + 0.3 + Math.random() * 1.3, p.z, 2, 0x9fefff, 0.9, 0.7, 0.04, 0, 0, 0, 3);
    const lv = reel ? reel.clip.party?.lava : this.state?.party?.lava; v.setLava(lv ? lavaY(lv, reel ? reel.late : this.state!.over ? 0 : (performance.now() - this.stateAt) / 1000) : null);
    const pt = reel ? reel.clip.party : this.state?.party, late = reel ? reel.late : this.state?.over ? 0 : (performance.now() - this.stateAt) / 1000; const zn = pt?.last && zoneAt(pt.last.zone, late); v.setRing(zn ? { x: zn.x, y: -6, z: zn.z } : pt?.ring ?? null, zn ? Math.max(0.01, zn.r) : pt?.ring ? ringR(pt.ring, late) : 1, !!zn);
    if (v.chests) { const kite = this.mode === 'royale' && !reel && (this.state?.party?.last?.zone.n ?? 9) === 0 && this.state!.party!.last!.zone.t < 45; v.chests.update(dt, pt?.last, v.cam.position, kite ? gliding(list, this.world) : [], (id) => info.get(id)?.color ?? 0xffffff); } v.decoys.set(pt?.decoys);
    const so = this.state?.party?.solo, runT = so ? soloTime(so, this.since) : 0, shade = this.ghost && so?.run && !this.state!.over ? this.ghost.at(runT, m.x, m.z) : null;
    if (this.ghost && so && !this.state!.over && !held) this.ghost.note(runT, so.run, m.x, m.y, m.z, this.input.yaw); if (shade) info.set(shade.id, this.ghost!.card);
    // Als Gegenstand sieht man sich selbst von außen
    const thing = !reel && this.alive && propOf(me?.look) >= 0; v.self = this.id;
    if (thing) v.players([...list, { id: this.id, x: lerp(this.prev.x, m.x, k) + this.err.x, y: lerp(this.prev.y, m.y, k) + this.err.y, z: lerp(this.prev.z, m.z, k) + this.err.z, yaw: this.input.yaw, pitch: 0, grounded: m.grounded, crouched: false, sliding: false, alive: true, aim: false, shield: false, hot: false, cold: false, weapon: w.id, kit: 0, hp: this.hp, lean: 0 }], this.info, team, Math.max(dt, 0.001)); else
    v.players(shade ? [...list, shade] : list, info, team, Math.max(slow, 0.001)); v.fx.projectiles(proj, slow); const loot = this.loot(reel ? [] : list); if (!reel) this.ducks(dt, loot); v.items.update(dt, loot);
    const decay = Math.exp(-dt * 12); this.err.x *= decay; this.err.y *= decay; this.err.z *= decay; this.stepY *= Math.exp(-dt * 14); this.recoil *= Math.exp(-dt * 9); this.shake *= Math.exp(-dt * 8); this.punch *= Math.exp(-dt * 15); this.twist *= Math.exp(-dt * 13); this.wideTo *= Math.exp(-dt * 7); this.tipTo *= Math.exp(-dt * 7); const quick = 1 - Math.exp(-dt * 26); this.wide += (this.wideTo - this.wide) * quick; this.tip += (this.tipTo - this.tip) * quick;
    for (let t = Math.min(dt, 0.1); t > 0; t -= 0.004) { const h = Math.min(t, 0.004); this.dipV += (-this.dip * 210 - this.dipV * 21) * h; this.dip += this.dipV * h; }
    const on = !reel && this.alive, aim = film ? film.aim && film.load === 0 && !w.melee : on && this.input.aiming && !this.perks.calm && this.gun.reload === 0, zoomed = v.gun.aim, scoped = aim && (w.id === 2 || hasScope(film ? film.kit : this.gun.kits[this.gun.slot])) && zoomed > 0.9, speed = Math.hypot(m.vx, m.vz);
    this.eye += ((m.crouched ? EYE_CROUCH : EYE) - this.eye) * (1 - Math.exp(-dt * 15));
    // seitliches Sichtfeld auf Monitorformat umrechnen, Tempo weitet den Blick
    const base = this.s.fov + clamp((speed - 9) * 1.1, 0, 10), mag = 1 + (w.zoom - 1) * (on || film ? zoomed : 0); this.fov += (base - this.fov) * (1 - Math.exp(-dt * 9)); this.input.zoom = mag;
    const sh = this.s.shake, seen = Math.min(150, (this.fov + this.wide) * mag * (1 + this.punch * sh));
    cam.fov = 2 * Math.atan(Math.tan(seen * Math.PI / 360) / Math.max(1.2, cam.aspect)) * 180 / Math.PI; cam.updateProjectionMatrix();
    if (reel) { const c = reel.eye; cam.position.set(c.x, c.y, c.z); cam.rotation.set(c.pitch, c.yaw, film ? v.gun.roll * sh - film.lean * 0.16 : 0); } else if (this.alive) {
      const side = (m.vx * Math.cos(this.input.yaw) - m.vz * Math.sin(this.input.yaw)) / 9; this.roll += ((m.sliding ? -0.05 : 0) - clamp(side, -1, 1) * 0.014 - this.lean * 0.16 - this.roll) * (1 - Math.exp(-dt * 10));
      this.lean += (m.lean - this.lean) * (1 - Math.exp(-dt * 20)); const out = this.lean * LEAN_OUT;
      let i = 0; const n = () => { const q = this.time * 41 + i++ * 2.4; return (Math.sin(q) * 0.6 + Math.sin(q * 1.73 + 1) * 0.4) * this.shake * sh * 0.026; }, step = Math.sin((this.walk - this.stride * (1 - k)) * Math.PI) * 0.0022 * clamp(speed / 9, 0, 1) * (1 - zoomed) * sh;
      cam.position.set(lerp(this.prev.x, m.x, k) + this.err.x + Math.cos(this.input.yaw) * out, lerp(this.prev.y, m.y, k) + this.err.y + this.eye + this.stepY + this.dip - Math.abs(this.lean) * 0.1, lerp(this.prev.z, m.z, k) + this.err.z - Math.sin(this.input.yaw) * out);
      cam.rotation.set(clamp(this.input.pitch + this.recoil + n(), -1.55, 1.55), this.input.yaw + n(), this.roll + n() + step + this.tip + (this.twist + v.gun.roll) * sh);
      if (thing) { const [bx, by, bz] = dirFrom(this.input.yaw, this.input.pitch), x = lerp(this.prev.x, m.x, k) + this.err.x, y = lerp(this.prev.y, m.y, k) + this.err.y + 1.25, z = lerp(this.prev.z, m.z, k) + this.err.z, far = Math.max(0.4, this.world.ray(x, y, z, -bx, -by, -bz, 3.4).t - 0.25); cam.position.set(x - bx * far, y - by * far, z - bz * far); }
    } else {
      // Blick auf den Gegner, der einen erwischt hat
      // Bei den Zombie-Wellen schaut man bis zum Ende der Welle einem Mitspieler über die Schulter
      const pal = isLast(this.mode) ? this.follow(list) : isHorde(this.mode) || this.mode === 'letzter' ? list.find((p) => p.alive && !isMob(this.info.get(p.id)?.look)) : this.mode === 'sturm' && this.respawn > 100 ? list.find((p) => p.alive && this.info.get(p.id)?.team === team) : undefined; if (pal) { const sx = Math.sin(pal.yaw), sz = Math.cos(pal.yaw), far = Math.max(0.3, this.world.ray(pal.x, pal.y + 1.9, pal.z, sx, 0.12, sz, 3.4).t - 0.2); cam.position.set(pal.x + sx * far, pal.y + 1.95 + far * 0.12, pal.z + sz * far); cam.rotation.set(pal.pitch * 0.5 - 0.12, pal.yaw, 0); this.input.yaw = pal.yaw; } else {
      const q = list.find((p) => p.id === this.killer && p.alive), d = this.deathCam, h = this.world.ray(d.x, d.y + 1, d.z, 0, 1, 0, 2.6).t; cam.position.set(d.x, Math.max(d.y, this.map.killY + 4) + 0.6 + h * 0.8, d.z);
      if (q) { const dx = q.x - d.x, dz = q.z - d.z, y = Math.atan2(-dx, -dz), p = Math.atan2(q.y + 1 - cam.position.y, Math.hypot(dx, dz)); this.input.yaw += wrapAngle(y - this.input.yaw) * Math.min(1, dt * 6); this.input.pitch += (p - this.input.pitch) * Math.min(1, dt * 6); } cam.rotation.set(this.input.pitch, this.input.yaw, 0); }
    }
    this.hearing(still, list);
    if (reel) for (const e of reel.due()) this.replayed(e);
    if (film) v.gun.kit(film.weapon, kitShapes(film.weapon, film.kit) ?? null); else this.gun.weapons.forEach((id, i) => { if (id >= 0) v.gun.kit(id, kitShapes(id, this.gun.kits[i]) ?? null); });
    v.gun.sleeve = info.get(film ? film.id : this.id)?.color ?? 0x3aa6a6; const sin = Math.sin(this.input.yaw), cos = Math.cos(this.input.yaw), left = this.gun.reload - (this.gun.reload > 0 ? this.acc : 0);
    if (reel) {
      const c = reel.eye, s = Math.sin(c.yaw), o = Math.cos(c.yaw), { vx, vy, vz } = reel, tempo = Math.hypot(vx, vz);
      v.gun.update(slow, { weapon: w.id, aim, speed: tempo, ahead: -(vx * s + vz * o), side: vx * o - vz * s, grounded: !!film?.grounded, sliding: !!film?.sliding, crouched: !!film?.crouched, lean: film?.lean ?? 0, reload: film?.load ? Math.max(0.0001, film.load) : 0, ammo: 1, dx: reel.dx, dy: reel.dy, vy, walk: reel.walk, fov: cam.fov, visible: !!film }); this.input.dx = this.input.dy = 0;
    } else v.gun.update(dt, { weapon: w.id, aim, speed, ahead: -(m.vx * sin + m.vz * cos), side: m.vx * cos - m.vz * sin, grounded: m.grounded, sliding: m.sliding, crouched: m.crouched, lean: this.lean, reload: this.gun.reload > 0 ? Math.max(0.0001, left / w.reload * this.perks.reload) : 0, ammo: this.gun.ammo[this.gun.slot], dx: this.input.dx, dy: this.input.dy, vy: m.vy, walk: this.walk - this.stride * (1 - k), fov: cam.fov, visible: this.alive && !thing, trigger: this.alive && !this.idle && (this.trig & Btn.FIRE) !== 0 }); this.input.dx = this.input.dy = 0;
    const st = this.state, boss = st?.wave ? list.find((p) => p.alive && isBoss(this.info.get(p.id)?.look)) : undefined;
    const big = this.mode === 'riese' && st?.gold !== this.id ? list.find((p) => p.alive && p.id === st?.gold) : undefined;
    const pause = !!reel || this.overT < 99, kp = st?.koop, bar = kp && !st!.over ? koopBar(this.mode, kp) : null; this.goalProps(dt, list);
    const tale = st?.story, plan = this.map.story; v.story?.update(dt, tale, boss ?? null); const last = st?.party?.last, glide = !!this.perks.glide && !m.grounded; const loots = last && this.alive && !st!.over && !reel && !glide, eyed = loots ? lookingAt(last, cam.position, { x: -sin * Math.cos(this.input.pitch), y: Math.sin(this.input.pitch), z: -cos * Math.cos(this.input.pitch) }, (o) => this.world.sees(cam.position.x, cam.position.y, cam.position.z, o.x, o.y, o.z)) : null; if (v.chests) v.chests.look = eyed?.id ?? 0;
    this.reach = loots ? within(this.map, last, m, this.gun, eyed?.id ?? 0) : null;
    this.karte.update(dt, last, { x: this.alive ? m.x : cam.position.x, y: m.y, z: this.alive ? m.z : cam.position.z, yaw: this.input.yaw }, st?.over ? 0 : this.since, me?.color ?? 0xefe3c8, glide && m.y > 12, !reel && !this.input.board && !st?.over);
    this.spotAt = tale && plan && this.alive && !st!.over ? reachable(plan, tale, m.x, m.y, m.z) : -1; const can = this.spotAt >= 0 ? offer(plan!, tale!, this.spotAt) : null;
    if (this.panel.open && !this.input.locked) this.panel.show(false);
    this.pointer(this.panel.open && !this.input.touch || !pause && !!st?.over && !!this.lobby?.vote.length && this.input.locked && !this.input.touch);
    this.hud.update(dt, { film: !!film, skip: reel ? this.skipLine(reel) : '',
      quest: tale && plan ? task(plan, tale).text : '', use: this.reach ? { text: this.reach.text, key: this.input.touch ? 'Tippen' : keyName(this.s.keys.ansehen), cost: '', poor: false } : can && { text: can.text, key: can.hint ? '' : this.input.touch ? 'Tippen' : keyName(this.s.keys.ansehen), cost: can.cost ? `${can.cost} Punkte` : '', poor: !!tale && tale.pot < can.cost }, fuse: Math.max(0, (tale?.t ?? 0) - (performance.now() - this.stateAt) / 1000),
      maxHp: this.maxHp, boss: boss ? boss.hp : big ? Math.min(100, big.hp / GIANT_HP * 100) : bar ? bar.hp : -1, bossName: !boss && bar ? bar.name : big ? `Riese: ${this.info.get(big.id)?.name ?? ''}` : boss ? this.info.get(boss.id)!.name : '', lv: this.lv,
      hp: this.hp, alive: this.alive, respawn: this.respawn, killer: this.killer && this.killer !== this.id ? this.info.get(this.killer)?.name ?? '' : '', ammo: this.gun.ammo[this.gun.slot], mag: magOf(w, this.perks), weapon: w, kit: this.gun.kits[this.gun.slot], free: isLast(this.mode), sign: eyed && !this.input.board ? signOf(eyed, this.gun, Math.round((this.maxHp - 100) / VEST), this.hp >= this.maxHp - 1) : null, other: this.nextName(), reload: this.gun.reload > 0 ? 1 - this.gun.reload / w.reload * this.perks.reload : 0,
      spring: m.spring, speed, scoped, aim: aim && zoomed > 0.45, optic: partOf(this.gun.kits[this.gun.slot], Slot.OPTIC) > 0, spread: (w.spread + w.moveSpread * Math.min(1.6, speed / 8.6)) / (cam.fov * Math.PI / 180) * innerHeight, mode: MODES[this.mode], state: st, time: st ? Math.max(0, st.time - (st.over ? 0 : (performance.now() - this.stateAt) / 1000)) : 0, next: st?.over ? Math.max(0, st.next - (performance.now() - this.stateAt) / 1000) : 0,
      id: this.id, team, color: me?.color ?? 0xefe3c8, board: !pause && (this.input.board || !!st?.over), cam, zone: reel ? null : this.marker(list, team), running: speed > GOLD_SPEED, chain: m.chain, hot: m.hot, ping: this.conn.ping, room: this.room, target: reel ? '' : this.lookedAt(list), out: this.mode === 'sturm' && this.respawn > 100, gone: last && !this.alive && me ? [`Platz ${placeOf(st!, this.id)} von ${st!.players.length}`, this.watch > 0 ? `Du siehst ${this.info.get(this.watch)?.name ?? ''} zu. ${this.input.touch ? 'Feuer' : 'Klick'}: nächster Spieler` : 'In der nächsten Runde bist du wieder dabei'] : null, line: last ? lastLine(st!, this.id, this.since, glide, this.input.touch) : kp && !st!.over ? koopLine(this.mode, kp, st!, this.id, this.since) : so ? soloLine(this.mode, so, this.since) : st ? partyLine(st, this.id, this.mode, this.since) : null, clock: last ? lastClock(st!) : kp && !st!.wave?.pause ? koopClock(this.mode, kp, this.since) : so ? soloClock(this.mode, so, this.since) : null, calm: !!this.perks.calm, blind: this.mode === 'verstecken' && !!this.perks.still && (st?.party?.hide ?? 0) > 0 && !st?.over,
    });
    // Namen über Mitspielern, auch durch Wände: so findet man sich wieder
    const crew = !reel && MODES[this.mode].teams ? list.filter((p) => { const i = this.info.get(p.id); return p.alive && !!i && !i.bot && i.team === team && !isMob(i.look); }) : [];
    const foes = !reel && this.cheats?.see ? list.filter((p) => p.alive && !crew.includes(p) && (team < 0 || this.info.get(p.id)?.team !== team)) : [];
    this.hud.tags([...crew.map((p) => ({ id: p.id, x: p.x, y: p.y, z: p.z, name: this.info.get(p.id)!.name, hp: p.hp })), ...foes.map((p) => ({ id: p.id, x: p.x, y: p.y, z: p.z, name: `${this.info.get(p.id)?.name ?? '?'}, ${Math.round(Math.hypot(p.x - m.x, p.y - m.y, p.z - m.z))} m`, hp: p.hp, foe: true }))], cam);
    v.render(dt, reel?.rate);
  }
  /** Wem man nach dem Ausscheiden zusieht: erst dem, der einen erwischt hat, danach kann man durchschalten */
  private follow(list: RemoteState[]): RemoteState | undefined {
    const up = list.filter((p) => p.alive), i = up.findIndex((p) => p.id === Math.abs(this.watch)); if (i >= 0 && this.watch > 0) return up[i];
    const p = i >= 0 ? up[(i + 1) % up.length] : up.find((q) => q.id === this.killer) ?? up[0]; this.watch = p?.id ?? 0; return p;
  }
  /** Das Ohr sitzt in der Kamera: so stimmt die Richtung auch in der Killcam und beim Zuschauen */
  private hearing(dt: number, list: RemoteState[]) {
    const cam = this.view.cam, r = this.reel, info = r?.info ?? this.info, team = info.get(r ? r.clip.by : this.id)?.team ?? -1; this.sound.listen(this.world, cam.position.x, cam.position.y, cam.position.z, cam.rotation.y, cam.rotation.x);
    if (dt > 0) this.steps.update(list, cam.position, this.sound, (id) => team >= 0 && info.get(id)?.team === team, (id) => { const l = info.get(id)?.look; return isMob(l) ? scaleOf(l) : 0; });
    this.sound.pulse(dt, r || !this.alive || this.state?.over ? 0 : this.hp / this.maxHp);
  }
  private steps = new Steps();
  private coreHp = -1;
  /** Koop-Modi: Generator, Roboter, Kanister und Hubschrauber bewegen, Treffer zeigen */
  private goalProps(dt: number, list: RemoteState[]) {
    const s = this.state, k = s?.koop, v = this.view, m = this.move; v.koop.update(dt, this.mode, k, s?.over && !k?.won ? 0 : this.since, (id) => (id === this.id ? (this.alive ? { x: m.x, y: m.y - 50, z: m.z } : null) : list.find((p) => p.id === id && p.alive) ?? null)); if (!k) return; const p = v.koop.pos;
    if (this.mode === 'roboter') v.setZone(s!.over ? null : { ...v0(p), r: ROBOT.NEAR }, k.fix >= 0 ? 0xd8432b : k.v ? 0x35c46a : 0xe3a72f); else if (this.mode === 'flucht' && k.at) v.setZone(s!.over ? null : { ...k.at, r: FLEE.R }, k.step === 2 ? 0x35c46a : 0xe3a72f); else return void this.hits(k.hp, p);
    this.hits(k.hp, p);
  }
  private hits(hp: number, p: { x: number; y: number; z: number }) {
    if (hp >= 0 && hp < this.coreHp) { this.sound.clink(p); this.view.fx.burst(p.x, p.y + 1, p.z, 8, 0xffc23a, 4.5, 0.05, 0.45); } this.coreHp = hp;
    if (hp >= 0 && hp < 35 && Math.random() < 0.25) this.view.fx.burst(p.x, p.y + 1.5, p.z, 1, 0x4a4a4a, 0.9, 0.16, 1.1);
  }
  private skipLine(r: Reel) {
    const key = this.input.touch ? 'Sprung überspringt' : `${keyName(this.s.keys.sprung)} überspringt`; if (r.clip.k === 'top') return key;
    const back = this.respawn < 30 ? `Weiter in ${Math.max(0, this.respawn).toFixed(1).replace('.', ',')} s` : ''; return r.skipped ? back : [back, key].filter(Boolean).join(', ');
  }

  /** Ab und zu knurrt der nächste Zombie */
  private moan(dt: number, list: RemoteState[]) {
    if ((this.growlT -= dt) > 0) return; this.growlT = 0.5 + Math.random() * 1.3; let b: RemoteState | null = null, bd = 26;
    for (const p of list) if (p.alive && isMob(this.info.get(p.id)?.look)) { const d = Math.hypot(p.x - this.move.x, p.z - this.move.z) * (0.6 + Math.random() * 0.8); if (d < bd) { bd = d; b = p; } }
    if (b) this.sound.growl(b, scaleOf(this.info.get(b.id)?.look));
  }

  /** Im Gun Game die nächste Waffe, sonst die andere in der Tasche. */
  private nextName(): string {
    if (this.mode !== 'gungame') return WEAPONS[this.gun.weapons[1 - this.gun.slot]]?.name ?? '';
    const i = LADDER.indexOf(this.gun.weapons[0]); return i + 1 < LADDER.length ? `danach ${WEAPONS[LADDER[i + 1]].name}` : 'letzte Waffe';
  }
  private look = 0; private lookName = '';
  private lookedAt(list: RemoteState[]): string {
    if (++this.look % 6) return this.lookName; this.lookName = ''; const m = this.move, [dx, dy, dz] = dirFrom(this.input.yaw, this.input.pitch), ey = m.y + this.eye;
    for (const p of list) { if (!p.alive || propOf(this.info.get(p.id)?.look) >= 0) continue; const x = p.x - m.x, y = p.y + 1 - ey, z = p.z - m.z, l = Math.hypot(x, y, z); if ((x * dx + y * dy + z * dz) / l > Math.cos(Math.min(0.3, 0.7 / l)) && this.world.sees(m.x, ey, m.z, p.x, p.y + 1.3, p.z)) { this.lookName = this.info.get(p.id)?.name ?? ''; break; } }
    return this.lookName;
  }
}

const v0 = (p: { x: number; y: number; z: number }) => ({ x: p.x, y: p.y, z: p.z });
