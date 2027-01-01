import { Btn, DT, EYE, HEIGHT, type Cmd } from './constants';
import { clamp, lerp, wrapAngle } from './math';
import { eyeOf, Fx, heightOf, Move } from './movement';
import type { Nav } from './nav';
import type { Player, Room } from './room';
import { WEAPONS } from './weapons';

export const BOT_NAMES = ['Mika', 'Nova', 'Rocco', 'Juno', 'Kenan', 'Lilly', 'Falke', 'Tarik', 'Zoe', 'Bruno', 'Yuki', 'Emil',
  'Lotte', 'Samir', 'Pia', 'Anton', 'Mila', 'Jonte', 'Ayla', 'Oskar', 'Frieda', 'Levi', 'Nele', 'Hakan', 'Ida', 'Theo', 'Romy', 'Piet'];

interface Spot { x: number; y: number; z: number }
/** Was ein Bot gerade vorhat. Ohne Plan läuft er seinen Weg und kämpft offen */
type Plan =
  /** aus der Deckung heraus: in = versteckt, sonst draußen. lean: -1 und 1 = nur mit dem Oberkörper, left = so oft noch */
  | { k: 'cover'; hide: Spot; out: Spot; lean: number; in: boolean; there: boolean; t: number; left: number; age: number; low: boolean; blind: number }
  /** stehen bleiben und eine Ecke im Auge behalten */
  | { k: 'hold'; t: number; low: boolean }
  /** kurz umschauen */
  | { k: 'scan'; t: number; yaws: number[]; low: boolean }
  /** dem hinterher, den er gerade aus den Augen verloren hat */
  | { k: 'hunt'; t: number };

/** Achteldrehung: in diese Richtungen kann man mit WASD laufen, ohne zum Ziel zu schauen */
const EIGHTH = Math.PI / 4;
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * Ein Bot erzeugt dieselben Eingaben wie ein Mensch. Er hat keine Sonderrechte in der Simulation.
 * Er weiß auch nicht mehr als einer: er sieht nur nach vorn, hört Schüsse und Schritte, merkt sich, wo jemand verschwunden ist,
 * und seine Maus hat Trägheit: sie beschleunigt, schießt leicht übers Ziel hinaus und wird nachgezogen.
 */
export class Bot {
  private path: number[] = [];
  private i = 0;
  private think = 0;
  private target: Player | null = null;
  private seenFor = 0;
  private yaw = 0; private pitch = 0; private vy = 0; private vp = 0; private lastYaw = 0;
  private errY = 0; private errP = 0; private wildY = 0; private wildP = 0; private errT = 0;
  private strafe = 1; private strafeT = 0; private still = false; private duckT = 0; private hop = false;
  private stuck = 0; private shake = 0; private way = 0; private lx = 0; private lz = 0; private lt = 0;
  private burst = 0; private spray = 0;
  private chase = 0;
  private fresh = 0;
  private seq = 0;
  private hold = 0;
  private age = 0;
  /** gerade Strecke bis zum nächsten Knick, in Metern / wohin der Blick beim Laufen geht */
  private run = 0; private edge = false; private press = 0; /** unterwegs von einem Sprungfeld nach hier */ private flung: Spot | null = null; private look: Spot | null = null; private glance = 0; private glanceT = 3; private slideT = 0;
  private plan: Plan | null = null; private planT = 0; private busy = false; private chaseUp = false;
  /** zuletzt gesehen oder gehört. ago = vor so vielen Sekunden, wait = Schrecksekunde, bis er hinschaut */
  private mem: (Spot & { p: Player; ago: number; wait: number; heard: boolean }) | null = null;
  private hitBy: Player | null = null; private hitT = 0;
  /** So spielt er: draufgängerisch, hüpft viel, duckt sich gern, hat Geduld. Je 0..1 */
  private bold: number; private jumpy: number; private ducky: number; private calm: number;

  /**
   * skill 0..1. Unten sind Bots Übungsziele: sie bemerken einen spät, zielen grob und machen Pausen.
   * Mit der Stärke wird alles davon enger, und sie weichen mehr aus, nutzen Deckung öfter und laufen flüssiger.
   */
  constructor(readonly skill: number, private rnd: () => number) { this.bold = rnd(); this.jumpy = rnd(); this.ducky = rnd(); this.calm = rnd(); }

  reset(yaw: number) {
    this.path = []; this.i = 0; this.target = this.mem = this.hitBy = this.plan = this.look = null; this.yaw = this.lastYaw = yaw; this.pitch = this.vy = this.vp = 0; this.seenFor = 0; this.planT = 0; this.slideT = 0; this.run = 0;
  }

  /** So lange braucht er, bis er auf etwas reagiert */
  private get react() { return lerp(1.3, 0.15, Math.sqrt(this.skill)); }

  /** Getroffen: er weiß ungefähr, woher */
  hurt(me: Player, by: Player, room: Room) {
    if (by === me || room.friends(by, me) || !room.foe(me, by)) return;
    this.hitBy = by; this.hitT = 1.5; if (!this.target && this.mem?.p !== by) this.note(me, by, 0.05);
  }
  /** Ein Schuss in der Nähe. Leise Waffen hört er nur von ganz nah */
  hear(me: Player, by: Player, quiet: boolean, room: Room) {
    if (this.target || by === me || (this.mem && this.mem.ago < 1.5)) return;
    const d = flat(me.move, by.move); if (d > (quiet ? 8 : 30) || this.rnd() > 0.25 || room.friends(by, me) || !room.foe(me, by)) return;
    this.note(me, by, 0.15);
  }
  /** Merkt sich ungefähr, wo jemand ist. blur = Meter daneben pro Meter Abstand */
  private note(me: Player, p: Player, blur: number) {
    const e = flat(me.move, p.move) * blur, a = this.rnd() * 6.28;
    this.mem = { p, x: p.move.x + Math.cos(a) * e, y: p.move.y, z: p.move.z + Math.sin(a) * e, ago: 0, wait: this.react * (0.4 + this.rnd() * 0.4), heard: true };
  }

  cmd(me: Player, room: Room, nav: Nav): Cmd {
    const m = me.move; let b = 0; if (me.perks.glide && !m.grounded) return this.glide(me, room);
    const g = me.gun, w = WEAPONS[g.weapons[g.slot]], eye = eyeOf(m, this.yaw);
    if (m.grounded) { if (this.flung) { this.flung = null; this.path = []; this.i = 0; } } else if (m.fx & Fx.RELEASE && this.press === 0) {
      const a = nav.nodes[nav.nearest(m.x, m.y, m.z)], way = (q: Spot) => ((q.x - m.x) * m.vx + (q.z - m.z) * m.vz) / flat(q, m);
      this.flung = (a ? [a, ...a.links.map((q) => nav.nodes[q.to])] : []).flatMap((q) => q.links.filter((o) => o.fly).map((o) => nav.nodes[o.to])).sort((q, r) => way(r) - way(q))[0] ?? m;
    }
    this.press = m.press;
    this.think -= DT; this.hold -= DT; this.age += DT; this.planT -= DT; this.hitT -= DT; if (this.mem) { this.mem.ago += DT; this.mem.wait -= DT; if (this.mem.ago > 8) this.mem = null; }
    const thought = this.think <= 0; if (thought) { this.think = 0.14 + this.rnd() * 0.12; this.pick(me, room); }
    const t = this.target && this.target.alive ? this.target : null, shy = !!t && room.shy(me, t);
    // Ein dringendes Ziel geht vor Deckung und Verfolgung
    if (thought) this.busy = (room.botGoal(me)?.p ?? 0) >= 0.9;
    const busy = this.busy;
    if (t) {
      const tm = t.move, s = 0.35; if (this.mem?.p !== t || this.mem.ago > 0) this.mem = { p: t, x: 0, y: 0, z: 0, ago: 0, wait: 0, heard: false };
      this.mem.x = tm.x + tm.vx * s; this.mem.y = tm.y; this.mem.z = tm.z + tm.vz * s;
    }
    if (thought) this.decide(me, room, nav, t, shy, busy, w);
    const plan = this.plan, cover = plan?.k === 'cover' ? plan : null;

    // Kurze Reichweite: zum Gegner hinlaufen statt auf Abstand zu bleiben
    const reach = w.range ?? (w.far < 30 ? w.far * 0.6 : 0), tooFar = !!t && !!reach && flat(t.move, m) > reach * 0.6;
    this.chase -= DT;
    if (t && tooFar && this.chase <= 0 && !shy && !cover) { this.chase = 0.6; this.go(nav, me, t.move); }
    // Manche Ziele laufen weg oder verschwinden, da lohnt ein neuer Weg
    this.fresh -= DT;
    if (this.fresh <= 0 && (!t || shy)) { this.fresh = 1.5 + this.rnd(); if (room.botGoal(me)?.live) this.i = this.path.length; }
    if (this.i >= this.path.length && !plan) this.route(me, room, nav);

    // Weg: Ecken abkürzen, wo man geradeaus durchkommt
    let tx = m.x, tz = m.z, ty = m.y, jump = false, fly = false, go = false;
    if (this.i < this.path.length) {
      let n = nav.nodes[this.path[this.i]];
      while (Math.hypot(n.x - m.x, n.z - m.z) < 0.75 && Math.abs(n.y - m.y) < 1.2) {
        this.i++;
        if (this.i >= this.path.length) break;
        n = nav.nodes[this.path[this.i]];
      }
      if (this.i < this.path.length) {
        if (thought && m.grounded) {
          this.edge = [[1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3]].some(([x, z]) => !this.safe(room, m.x + x, m.y, m.z + z, 5)); if (this.edge) { this.run = 0; this.look = null; } else this.cut(me, room, nav);
          n = nav.nodes[this.path[this.i]];
        }
        tx = n.x; ty = n.y; tz = n.z; go = true;
        if (this.i > 0) { const l = nav.nodes[this.path[this.i - 1]].links.find((o) => o.to === this.path[this.i]); jump = !!l?.jump; fly = !!l?.fly; }
        // Erst ganz auf das Sprungfeld, das Ziel liegt hinter dem Abgrund
        if (fly && m.grounded) { n = nav.nodes[this.path[this.i - 1]]; tx = n.x; ty = n.y; tz = n.z; }
      }
    }
    if (cover && !go) {
      const c = cover.in || cover.lean ? cover.hide : cover.out; tx = c.x; tz = c.z; ty = c.y;
      // Draußen nicht wie angewurzelt stehen, sondern hin und her treten
      if (t && !cover.in && !cover.lean && cover.there && w.zoom >= 0.55) {
        this.strafeT -= DT; if (this.strafeT <= 0) { this.strafeT = 0.18 + this.rnd() * lerp(0.7, 0.3, this.skill); this.strafe = -this.strafe; }
        const l = flat(cover.out, cover.hide) || 1, k = this.strafe > 0 ? 1 : 0.1, x = c.x + (c.x - cover.hide.x) / l * k, z = c.z + (c.z - cover.hide.z) / l * k;
        if (this.safe(room, x, m.y, z, 0.6) && room.world.free(x, m.y + 0.56, z, 1.1)) { tx = x; tz = z; }
      }
      go = Math.hypot(tx - m.x, tz - m.z) > 0.3;
    }
    else if (plan && plan.k !== 'hunt' && !cover) go = false;

    // Kam er nicht vom Fleck: erst mal irgendwohin, wo Boden ist
    this.shake -= DT; if (this.shake > 0 && !t) { const x = m.x + Math.cos(this.way) * 2, z = m.z + Math.sin(this.way) * 2; if (this.safe(room, x, m.y, z, 3)) { tx = x; tz = z; ty = m.y; go = true; jump = fly = false; } }

    // Blick
    let wantYaw: number, wantPitch = 0, dist = 0, aim = false;
    this.errT -= DT;
    if (this.errT <= 0) {
      this.errT = 0.25 + this.rnd() * 0.3;
      // Grob am Anfang, ruhiger, je länger das Ziel zu sehen ist. Wer quer läuft, ist schwerer zu treffen
      const cross = t ? Math.abs((t.move.vx * (t.move.z - m.z) - t.move.vz * (t.move.x - m.x)) / (Math.hypot(t.move.x - m.x, t.move.z - m.z) || 1)) : 0;
      const e = lerp(0.24, 0.0125, Math.sqrt(this.skill)) * (1 + this.skill * (1 - this.skill) * 0.5 + Math.max(0, 1 - this.seenFor) * 0.8 + cross * lerp(0.09, 0.02, this.skill));
      this.wildY = (this.rnd() - 0.5) * 2 * e; this.wildP = (this.rnd() - 0.5) * 1.4 * e;
    }
    // Die Hand wandert, sie springt nicht
    const drift = Math.min(1, DT * 9); this.errY += (this.wildY - this.errY) * drift; this.errP += (this.wildP - this.errP) * drift;
    // Am Abgrund und vor Sprüngen: genau hinschauen, wohin man tritt
    const care = go && !t && !cover && (this.edge || jump || (this.i > 0 && this.i < this.path.length && !nav.nodes[this.path[this.i - 1]].links.find((l) => l.to === this.path[this.i])?.walk && this.run === 0));
    const moveYaw = go ? Math.atan2(-(tx - m.x), -(tz - m.z)) : this.yaw;
    if (t) {
      this.seenFor += DT; aim = true;
      const dx = t.move.x - eye[0], dz = t.move.z - eye[2];
      dist = Math.hypot(dx, dz);
      const lead = w.proj ? dist / w.proj.speed : 0;
      const aimY = t.move.y + (w.proj?.radius ? 0.3 : t.move.crouched ? 0.6 : 1.15);
      wantYaw = Math.atan2(-(dx + t.move.vx * lead), -(dz + t.move.vz * lead)) + this.errY;
      wantPitch = Math.atan2(aimY - eye[1], dist) + this.errP;
      // Bogen ausgleichen
      if (w.proj) wantPitch += Math.asin(Math.min(1, w.proj.grav * dist / w.proj.speed ** 2)) / 2;
    } else {
      this.seenFor = Math.max(0, this.seenFor - DT * 0.5);
      const s = this.mem, know = s && s.wait <= 0 && (plan ? plan.k !== 'scan' : s.ago < (s.heard ? 1.6 : 1.1)) && flat(s, m) > 1.5;
      if (care) wantYaw = moveYaw;
      else if (plan?.k === 'scan') wantYaw = plan.yaws[Math.min(plan.yaws.length - 1, Math.floor(plan.t / 0.75))];
      else if (know) {
        wantYaw = Math.atan2(-(s.x - eye[0]), -(s.z - eye[2])) + this.errY * 0.5; wantPitch = Math.atan2(s.y + 1.3 - eye[1], flat(s, m));
        if (go && !cover) wantYaw = this.keyed(moveYaw, wantYaw);
      } else if (go) {
        // Der Blick geht voraus um die Ecke, ab und zu auch mal zur Seite
        this.glanceT -= DT; if (this.glanceT <= 0) { this.glanceT = this.glance ? 2.5 + this.rnd() * 6 : 0.3 + this.rnd() * 0.45; this.glance = this.glance || this.run < 4 ? 0 : (this.rnd() < 0.5 ? -1 : 1) * (this.rnd() < 0.15 ? 3 : this.rnd() < 0.4 ? 2 : 1); }
        const l = this.look && flat(this.look, m) > 2 ? Math.atan2(-(this.look.x - m.x), -(this.look.z - m.z)) : moveYaw;
        wantYaw = this.keyed(moveYaw, l + this.glance * EIGHTH) + Math.sin(this.age * 0.9 + this.bold * 6) * 0.04;
        if (this.look) wantPitch = clamp(Math.atan2(this.look.y + 1.4 - eye[1], Math.max(4, flat(this.look, m))), -0.5, 0.5);
        wantPitch += Math.sin(this.age * 0.7 + this.calm * 6) * 0.03;
      } else wantYaw = this.yaw;
    }
    this.mouse(wantYaw, wantPitch, aim, care);

    // Laufen: Weltrichtung in Tasten übersetzen
    let gx = tx - m.x, gz = tz - m.z;
    const gl = Math.hypot(gx, gz) || 1; gx /= gl; gz /= gl; if (!go || (care && m.grounded && Math.abs(wrapAngle(moveYaw - this.yaw)) > 0.25)) gx = gz = 0;
    const fight = !!t && !fly && dist < 45 && !shy && !tooFar && !cover;
    if (fight && m.grounded) { const d = this.dance(me, room, t, dist, w, gx, gz, go && (busy || plan?.k === 'hunt')); gx = d[0]; gz = d[1]; }
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const fwd = -sin * gx - cos * gz, right = cos * gx - sin * gz;
    if (fwd > 0.38) b |= Btn.F; else if (fwd < -0.38) b |= Btn.B;
    if (right > 0.38) b |= Btn.R; else if (right < -0.38) b |= Btn.L;
    if (jump && m.grounded && gl < 1.9 && ty > m.y + 0.5) b |= Btn.JUMP;
    this.duckT -= DT;
    if (fight && m.grounded && this.hop) { this.hop = false; b |= Btn.JUMP; }
    if (this.duckT > 0 && (fight || cover) && m.grounded) b |= Btn.CROUCH;
    if (plan && plan.k !== 'hunt' && !go && plan.low && Math.hypot(m.vx, m.vz) < 4 && (!cover || cover.in)) b |= Btn.CROUCH;
    if (cover && !cover.in && cover.lean && !go) b |= cover.lean * (Math.cos(this.yaw) * (cover.out.x - cover.hide.x) - Math.sin(this.yaw) * (cover.out.z - cover.hide.z)) > 0 ? Btn.LEAN_R : Btn.LEAN_L;

    // Schwung auf langen Geraden: anrutschen, am Ende abspringen, vor der Landung wieder ducken
    const sp = Math.hypot(m.vx, m.vz), free = go && !t && !cover && !jump && !fly && !this.glance ? Math.min(this.run, gl) : 0, flow = clamp((this.skill - 0.1) * 1.3, 0.05, 1) * (0.5 + this.jumpy * 0.5), along = sp > 1 ? (m.vx * gx + m.vz * gz) / sp : 0;
    this.slideT -= DT;
    if (free > 5 && m.grounded && !m.sliding && sp > 7.2 && m.slideCd === 0 && along > 0.95 && this.slideT < -0.3 && this.rnd() < 0.12 * flow) this.slideT = 0.3 + this.rnd() * 0.35;
    if (this.slideT > 0 && m.grounded && (free > 1.5 || m.sliding)) b |= Btn.CROUCH;
    else if (this.slideT > -0.1 && m.grounded && free > 8 && sp > 8.5 && along > 0.96 && this.rnd() < 0.35 * flow) b |= Btn.JUMP;
    else if (free > 11 && m.grounded && sp > 8 && along > 0.97 && this.rnd() < 0.008 * this.jumpy) b |= Btn.JUMP;
    if (!m.grounded && free > 4 && m.vy < -2 && this.skill > 0.25 && this.slideT < -0.3 && m.y - ty < 1.2 && sp > 8 && this.rnd() < 0.15 * flow) this.slideT = 0.5;
    if (!m.grounded && this.slideT > 0 && !(m.prev & Btn.CROUCH) && m.y - ty < 1.5) b |= Btn.CROUCH;

    // Tricks: Dash auf freier Strecke, Stampfer beim Runterspringen, danach manchmal hoch raus
    if (free > 9 && m.grounded && m.spring > 0.8 && this.skill > 0.3 && fwd > 0.9 && this.rnd() < 0.03 && [3, 6, 9].every((d) => room.world.floor(m.x + gx * d, m.y + 0.5, m.z + gz * d) > m.y - 1.5)) b |= Btn.DASH;
    if (!m.grounded && m.vy < -3 && this.skill > 0.3 && !(m.prev & Btn.CROUCH) && this.rnd() < 0.1) b |= Btn.CROUCH;
    else if (!m.grounded && m.prev & Btn.CROUCH) b |= Btn.CROUCH;
    if (m.press > 0 && t && this.rnd() < 0.04) b |= Btn.JUMP;
    // Mit dem Messer in der Hand per Dash ran
    if (t && w.melee && m.spring > 0.5 && dist > 4 && dist < 13 && this.skill > 0.25 && Math.abs(wrapAngle(wantYaw - this.yaw)) < 0.25 && fwd > 0.8 && this.rnd() < 0.05) b |= Btn.DASH;
    // Angeschossen zurück in die Deckung: mit Schwung
    if (cover?.in && !cover.there && gl > 3.5 && m.grounded && m.spring > 0.6 && this.skill > 0.45 && me.hp < 60 && this.rnd() < 0.04 && [2, 4, 6].every((d) => this.safe(room, m.x + gx * d, m.y, m.z + gz * d))) b |= Btn.DASH;

    // Schießen
    this.spray -= DT;
    if (t && this.seenFor > this.react) {
      const off = Math.hypot(wrapAngle(wantYaw - this.yaw), wantPitch - this.pitch);
      if (w.zoom < 0.5 || dist > 24) b |= Btn.AIM;
      this.burst -= DT;
      if (this.burst < -lerp(1.5, 0.1, Math.sqrt(this.skill))) this.burst = 0.25 + this.rnd() * (0.2 + this.skill * 0.4);
      // Was erst anlaufen muss, wird gehalten, sonst kommt nie ein Schuss
      if (w.windup && dist < w.far && off < 0.35) b |= Btn.FIRE;
      else if (off < (w.melee ? 0.4 : 0.09) && (this.burst > 0 || w.melee) && (w.auto || !(m.prev & Btn.FIRE)) && dist < (w.range ?? w.far) && (w.auto || this.tap(w.rate))) b |= Btn.FIRE;
      if (b & Btn.FIRE && w.auto && !w.melee) this.spray = 0.12 + this.rnd() * 0.25;
    } else if (!t && this.spray > 0 && this.mem && !this.mem.heard && this.mem.p.alive) b |= Btn.FIRE; // der Finger ist langsamer als das Auge
    const quiet = !t && (!this.mem || this.mem.ago > 1.2 || !this.mem.p.alive || !!cover?.in);
    if (!w.melee && g.reload <= 0 && g.ammo[g.slot] < w.mag * (quiet ? 0.75 : t ? 0 : 0.3)) b |= Btn.RELOAD;

    // Festgefahren?
    this.lt += DT;
    if (this.lt > 0.6) {
      const moved = Math.hypot(m.x - this.lx, m.z - this.lz);
      this.stuck = moved < 0.7 && !t && go ? this.stuck + 1 : 0;
      this.lx = m.x; this.lz = m.z; this.lt = 0;
      if (this.stuck === 1 && !cover) b |= Btn.JUMP;
      if (this.stuck > 1) { this.path = []; this.i = 0; this.stuck = 0; this.plan = null; b |= Btn.JUMP; this.shake = 0.4 + this.rnd() * 0.5; this.way = this.rnd() * 6.28; }
    }
    // Loch im Boden voraus: springen
    if (m.grounded && !t && sp > 5) {
      const fl = room.world.floor(m.x + m.vx / sp, m.y + 0.3, m.z + m.vz / sp);
      if (fl < room.map.killY) b |= Btn.JUMP;
    }
    // Auf dem Sprungfeld die Tasten loslassen: wer dagegen drückt, nimmt dem Flug den Schwung
    const px = m.x + m.vx * DT * 2, pz = m.z + m.vz * DT * 2;
    if (m.grounded && room.world.near(px - 0.4, pz - 0.4, px + 0.4, pz + 0.4).some((q) => q.pad && Math.abs(q.y1 - m.y) < 0.6 && px > q.x0 - 0.4 && px < q.x1 + 0.4 && pz > q.z0 - 0.4 && pz < q.z1 + 0.4) && Math.hypot(m.vx, m.vz) > 2) b &= ~(Btn.F | Btn.B | Btn.L | Btn.R | Btn.JUMP | Btn.DASH);
    if (this.flung) b = (b & ~(Btn.F | Btn.B | Btn.L | Btn.R | Btn.JUMP | Btn.CROUCH | Btn.DASH)) | this.steer(m, this.flung);
    return { seq: ++this.seq, buttons: b, yaw: this.yaw, pitch: clamp(this.pitch, -1.5, 1.5), slot: g.ammo[0] === 0 && t && dist < 20 && !cover?.in ? 1 : 0, viewTick: room.tick };
  }

  /** Im Flug vom Sprungfeld nur so viel lenken, dass man auf dem Ziel landet. Mehr wirft einen aus der Bahn */
  private steer(m: Player['move'], to: Spot) {
    const T = (m.vy + Math.sqrt(Math.max(0, m.vy * m.vy + 2 * Move.GRAVITY * (m.y - to.y)))) / Move.GRAVITY, x = to.x - m.x - m.vx * T, z = to.z - m.z - m.vz * T, d = Math.hypot(x, z), v = Math.hypot(m.vx, m.vz) || 1;
    if (to === m || d < 0.5 || Math.abs(x * m.vx + z * m.vz) / (d * v) > 0.75) return 0;
    return -Math.sin(this.yaw) * x - Math.cos(this.yaw) * z > d * 0.7 ? 0 : Math.cos(this.yaw) * x - Math.sin(this.yaw) * z > 0 ? Btn.R : Btn.L;
  }

  /** Maus mit Trägheit. Im Kampf folgt sie dem Ziel, so schnell und ruhig es die Stärke hergibt */
  private mouse(yaw: number, pitch: number, aim: boolean, care: boolean) {
    const s = this.skill, top = aim ? 2.4 + s * 10.6 : 6.5, grip = aim ? lerp(5.5, 20, s) : care ? 14 : 7, push = (aim ? lerp(28, 190, s) : care ? 110 : 42) * DT;
    // Was sich bewegt, zieht man mit, geübte Hände genauer
    const pace = aim ? clamp(wrapAngle(yaw - this.lastYaw) / DT, -6, 6) * lerp(0.2, 0.9, s) : 0; this.lastYaw = yaw;
    this.vy += clamp(clamp(wrapAngle(yaw - this.yaw) * grip + pace, -top, top) - this.vy, -push, push);
    this.vp += clamp(clamp((pitch - this.pitch) * grip, -top, top) - this.vp, -push, push);
    this.yaw = wrapAngle(this.yaw + this.vy * DT); this.pitch = clamp(this.pitch + this.vp * DT, -1.5, 1.5);
  }

  /** Blick nahe an `look`, bei dem die Tasten genau in Laufrichtung zeigen */
  private keyed(move: number, look: number) { return move + Math.round(wrapAngle(look - move) / EIGHTH) * EIGHTH; }

  /** Ist dort Boden, auf dem man stehen kann? */
  private safe(room: Room, x: number, y: number, z: number, drop = 1.5) { return room.world.floor(x, y + 0.5, z) > y - drop; }

  /** Offener Kampf: seitlich ausweichen, Abstand halten, mal stehen, mal springen, mal ducken. Gibt die Laufrichtung zurück */
  private dance(me: Player, room: Room, t: Player, dist: number, w: (typeof WEAPONS)[number], gx: number, gz: number, pull: boolean): [number, number] {
    const m = me.move, s = this.skill, r = this.rnd, dx = (t.move.x - m.x) / (dist || 1), dz = (t.move.z - m.z) / (dist || 1);
    this.strafeT -= DT;
    if (this.strafeT <= 0) {
      this.strafeT = lerp(0.5, 0.2, s) + r() * lerp(0.9, 0.55, s); this.still = r() < (w.zoom < 0.55 ? 0.45 : 0.04 + 0.16 * (1 - s)); if (r() < 0.78) this.strafe = -this.strafe;
      this.hop = !this.still && r() < 0.35 * s * this.jumpy && this.safe(room, m.x - dz * this.strafe * 4, m.y, m.z + dx * this.strafe * 4);
      this.duckT = !this.hop && r() < 0.35 * s * this.ducky ? 0.2 + r() * 0.35 : 0;
    }
    let sx = -dz * this.strafe, sz = dx * this.strafe;
    const ok = (x: number, z: number) => this.safe(room, m.x + x * 1.6, m.y, m.z + z * 1.6) && room.world.free(m.x + x * 0.5, m.y + 0.56, m.z + z * 0.5, 1.1);
    if (!ok(sx, sz)) { sx = -sx; sz = -sz; if (ok(sx, sz)) this.strafe = -this.strafe; else sx = sz = 0; }
    if (this.still && !pull) sx = sz = 0;
    // Abstand, der zur Waffe passt. Draufgänger gehen näher ran, auch wenn der andere fast umfällt
    const like = clamp(w.near * 0.7, 6, 18) * lerp(1.25, 0.7, this.bold), melee = WEAPONS[t.gun.weapons[t.gun.slot]].melee && !w.melee;
    let f = melee && dist < 11 ? -1 : dist > like * 1.5 || (t.hp < 35 && dist > 6 && this.bold > 0.4) ? 0.65 : dist < like * 0.45 && !w.melee ? -0.55 : 0;
    if (melee && dist < 11) { sx *= 0.4; sz *= 0.4; }
    if (pull && !(melee && dist < 11)) return [gx * 0.55 + sx, gz * 0.55 + sz];
    if (f && !ok(dx * Math.sign(f), dz * Math.sign(f))) f = 0;
    const x = sx + dx * f, z = sz + dz * f; return Math.hypot(x, z) < 0.1 || !this.safe(room, m.x + x * 1.4, m.y, m.z + z * 1.4) ? [0, 0] : [x / Math.hypot(x, z), z / Math.hypot(x, z)];
  }

  /** Neuen Plan fassen oder den alten weiterführen. Läuft ein paar Mal pro Sekunde */
  private decide(me: Player, room: Room, nav: Nav, t: Player | null, shy: boolean, busy: boolean, w: (typeof WEAPONS)[number]) {
    const r = this.rnd, s = this.skill, m = me.move, g = me.gun, mem = this.mem, dt = 0.2, p = this.plan, empty = !w.melee && (g.ammo[g.slot] === 0 || g.reload > 0);
    if (shy || me.perks.calm) { this.plan = null; return; }
    if (p) {
      p.t += p.k === 'scan' ? dt : -dt;
      if (p.k === 'cover') this.peek(p, me, t, dt, empty);
      // Wer jemanden sieht, hört auf zu warten
      else if (t) { this.plan = null; this.planT = 0; }
      else if (p.k === 'scan' ? p.t > p.yaws.length * 0.75 || (mem && mem.ago < 0.3) : p.t <= 0) { this.plan = null; if (p.k === 'hold' && mem && r() < 0.3 + this.bold * 0.5) this.hunt(me, nav, 4); }
      else if (p.k === 'hunt' && this.i >= this.path.length) { this.plan = null; if (r() < 0.7 - 0.4 * s) this.scan(me, room, r() < 0.3); }
      if (this.plan) return;
    }
    if (busy && !t) return;
    const foe = t ?? (mem && mem.ago < 1 && mem.p.alive ? mem.p : null);
    // In Deckung: wer angeschlagen oder leer ist, meistens, sonst je nach Typ
    if (foe && !w.melee && this.planT <= 0 && m.grounded && this.seenFor + (this.hitT > 0 ? 1 : 0) > this.react * 0.8) {
      const d = flat(foe.move, m), low = me.hp < me.maxHp * 0.45, want = (low || empty ? 0.45 + 0.45 * s : 0.12 + 0.33 * s) * lerp(1.15, 0.5, this.bold) * (busy ? 0.4 : 1);
      this.planT = 1.2 + r() * 1.5; if (d > (low ? 5 : 9) && !WEAPONS[foe.gun.weapons[foe.gun.slot]].melee && r() < want && this.cover(me, foe, room, nav)) return;
    }
    if (t || !mem || mem.ago > 0.5 || mem.wait > 0 || this.planT > 0 && mem.heard) return;
    if (!mem.p.alive) { this.mem = null; if (r() < 0.35 - 0.2 * s) this.scan(me, room, false); return; }
    // Gerade verschwunden: hinterher, auf die Ecke zielen und warten, oder weiterziehen
    this.planT = 2 + r() * 2; const c = r(), go = (mem.heard ? 0.2 : 0.3) + this.bold * 0.35;
    if (c < go) this.hunt(me, nav, 5); else if (c < go + 0.1 + 0.25 * this.calm && m.grounded) this.plan = { k: 'hold', t: 0.7 + r() * (0.6 + this.calm * 1.5), low: r() < this.ducky * 0.6 };
  }

  private hunt(me: Player, nav: Nav, t: number) { if (this.mem && this.go(nav, me, this.mem)) this.plan = { k: 'hunt', t }; }

  /** Stehen bleiben und dahin schauen, wo am meisten Platz ist: von dort kommt am ehesten jemand */
  private scan(me: Player, room: Room, low: boolean) {
    const m = me.move, e = this.rnd() * 6.28, l: { a: number; d: number }[] = [];
    for (let i = 0; i < 8; i++) { const a = e + i * EIGHTH; l.push({ a, d: Math.min(30, room.world.ray(m.x, m.y + EYE, m.z, -Math.sin(a), 0, -Math.cos(a), 30).t) + this.rnd() * 6 }); }
    const best = l.sort((a, b) => b.d - a.d).slice(0, this.rnd() < 0.5 ? 1 : 2).sort((a, b) => Math.abs(wrapAngle(a.a - this.yaw)) - Math.abs(wrapAngle(b.a - this.yaw)));
    this.plan = { k: 'scan', t: 0, yaws: best.map((q) => q.a), low };
  }

  /** Sucht ganz in der Nähe eine Kante: dahinter unsichtbar, einen Schritt daneben freie Sicht */
  private cover(me: Player, foe: Player, room: Room, nav: Nav): boolean {
    const m = me.move, w = room.world, f = eyeOf(foe.move, foe.yaw), from = nav.nearest(m.x, m.y, m.z); if (from < 0) return false;
    const sees = (q: Spot) => w.sees(f[0], f[1], f[2], q.x, q.y + 1.45, q.z), list = [from], clear = new Map<number, boolean>([[from, sees(nav.nodes[from])]]), far = flat(foe.move, m);
    let bs = Infinity, hide = -1, out = -1;
    for (let i = 0; i < list.length && i < 36; i++) {
      const a = nav.nodes[list[i]];
      for (const l of a.links) {
        if (!l.walk || nav.shut[l.to]) continue; const q = nav.nodes[l.to]; if (flat(q, m) > 6) continue;
        let c = clear.get(l.to); if (c === undefined) { clear.set(l.to, c = sees(q)); list.push(l.to); }
        const was = clear.get(list[i])!; if (c === was) continue;
        const h = c ? a : q, d = flat(h, m) + Math.max(0, far - flat(h, foe.move)) * 0.6 + this.rnd() * 2; if (d < bs) { bs = d; hide = c ? list[i] : l.to; out = c ? l.to : list[i]; }
      }
    }
    if (hide < 0) return false;
    const a = nav.nodes[hide], b = nav.nodes[out], at = (k: number): Spot => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k) }); let lo = 0, hi = 1;
    for (let i = 0; i < 4; i++) { const k = (lo + hi) / 2; if (sees(at(k))) hi = k; else lo = k; }
    const len = flat(a, b), ux = (b.x - a.x) / len, uz = (b.z - a.z) / len, d = flat(a, foe.move) || 1, side = Math.abs(ux * (foe.move.z - a.z) - uz * (foe.move.x - a.x)) / d;
    // Liegt die Kante quer zum Gegner, reicht es oft, sich hinauszulehnen
    const lean = side > 0.8 && this.rnd() < 0.45, k = (v: number) => clamp(v, 0, 1), low = me.hp < me.maxHp * 0.45;
    this.plan = { k: 'cover', hide: at(k(lo - (lean ? 0.3 : 0.6) / len)), out: at(k(hi + (0.35 + this.rnd() * 0.5) / len)), lean: lean ? 1 : 0, in: true, there: false, t: 0.3, left: 1 + Math.floor(this.rnd() * (2 + this.calm * 3)), age: 0, low: this.rnd() < this.ducky * 0.5, blind: 0 };
    this.path = nav.path(from, hide) ?? []; this.i = Math.min(1, this.path.length); if (low) this.plan.left++;
    return true;
  }

  /** Aus der Deckung spielen: nachladen und durchatmen, raus, ein paar Schüsse, wieder rein */
  private peek(p: Plan & { k: 'cover' }, me: Player, t: Player | null, dt: number, empty: boolean) {
    const r = this.rnd, s = this.skill, m = me.move; p.age += dt;
    const end = () => { this.plan = null; this.path = []; this.i = 0; this.planT = 2.5 + r() * 4; };
    if (!p.there) { p.there = this.i >= this.path.length && flat(p.in || p.lean ? p.hide : p.out, m) < 0.45; if (p.there) p.t = p.in ? lerp(0.9, 0.2, s) + r() * 0.6 : lerp(1.3, 0.7, s) + r() * 0.8; else if (p.age > 12) end(); }
    // Zu nah, oder der Gegner ist weg: offen weiter
    const foe = this.mem?.p; if (!foe?.alive || p.age > 14 || (t && flat(t.move, m) < 6)) { end(); return; }
    if (!p.there) return;
    if (p.in) {
      if (t && p.age > 1) { p.t = Math.min(p.t, 0.2); }
      const wait = empty || (me.hp < me.maxHp * 0.5 && p.age < 5.5 && s > 0.15);
      if (p.t > 0 || (wait && !(t && !empty))) return;
      if (p.left-- <= 0 || p.blind > 1) { const far = this.mem; end(); if (far && r() < 0.35 + this.bold * 0.4) this.chaseUp = true; return; }
      p.in = p.there = false; p.age = Math.min(p.age, 9); this.duckT = r() < 0.2 * this.ducky ? 0.5 : 0;
      if (p.lean) p.there = true, p.t = lerp(1.3, 0.7, s) + r() * 0.8;
      p.blind++;
      return;
    }
    if (t) p.blind = 0;
    if (p.t <= 0 || empty || (this.hitT > 1.2 && me.hp < me.maxHp * 0.5 && r() < 0.3 + 0.5 * s)) { p.in = true; p.there = false; }
  }

  /** Absprung: direkt zur ausgesuchten Truhe steuern */
  private glide(me: Player, room: Room): Cmd {
    const m = me.move, g = room.botGoal(me), dx = (g?.x ?? 0) - m.x, dz = (g?.z ?? 0) - m.z, d = Math.hypot(dx, dz), turn = 3 * DT, want = Math.atan2(-dx, -dz);
    this.yaw = wrapAngle(this.yaw + clamp(wrapAngle(want - this.yaw), -turn, turn)); this.path = []; this.i = 0;
    return { seq: ++this.seq, buttons: d > 2.5 && Math.abs(wrapAngle(want - this.yaw)) < 1 && Math.hypot(m.vx, m.vz) < d * 1.6 ? Btn.F : 0, yaw: this.yaw, pitch: 0, slot: 0, viewTick: room.tick };
  }

  /** Einzelschüsse: schwache Bots drücken langsamer ab, als die Waffe könnte */
  private tap(rate: number) {
    if (this.hold > 0) return false;
    this.hold = rate * lerp(2.2, 1, this.skill) * (0.95 + this.rnd() * 0.3); return true;
  }

  /** Kommt man zu Fuß auf gerader Linie dorthin? */
  private clear(room: Room, a: Spot, b: Spot) {
    const d = flat(a, b), n = Math.ceil(d / 0.6); let y = a.y;
    for (let k = 1; k <= n; k++) {
      const x = lerp(a.x, b.x, k / n), z = lerp(a.z, b.z, k / n), f = room.world.floor(x, y + 0.55, z, 0.05);
      if (y - f > 0.55 || !room.world.free(x, f + 0.02, z, HEIGHT, 0.45)) return false; y = f;
    }
    return Math.abs(y - b.y) < 0.5;
  }

  /** Den Weg begradigen und nachsehen, wohin man dabei schaut */
  private cut(me: Player, room: Room, nav: Nav) {
    const m = me.move, p = this.path; let j = this.i;
    while (j + 1 < p.length && j < this.i + 12 && nav.nodes[p[j]].links.find((l) => l.to === p[j + 1])?.walk) j++;
    for (let step = j - this.i; step > 0; step = step > 2 ? Math.floor(step * 0.6) : step - 1) if (this.clear(room, m, nav.nodes[p[this.i + step]])) { this.i += step; break; }
    // Schwung nur dort, wo links und rechts kein Abgrund ist
    const q = nav.nodes[p[this.i]], d = flat(m, q), sx = -(q.z - m.z) / (d || 1), sz = (q.x - m.x) / (d || 1); this.run = this.clear(room, m, q) ? d : 0;
    for (let k = 2; k < this.run; k += 2) for (const e of [-1.3, 1.3]) if (!this.safe(room, lerp(m.x, q.x, k / d) + sx * e, lerp(m.y, q.y, k / d), lerp(m.z, q.z, k / d) + sz * e, 5)) this.run = 0;
    this.look = null; for (const k of [9, 6, 4, 2]) { const q = nav.nodes[p[Math.min(p.length - 1, this.i + k)]]; if (room.world.sees(m.x, m.y + EYE, m.z, q.x, q.y + 1.4, q.z)) { this.look = q; break; } }
  }

  private pick(me: Player, room: Room) {
    let best: Player | null = null, bd = Infinity;
    const m = me.move, [ex, ey, ez] = eyeOf(m, this.yaw), busy = new Map<Player, number>();
    for (const o of room.players.values()) { busy.set(o, busy.get(o) ?? 0); const q = o !== me && o.alive ? o.bot?.target : null; if (q) busy.set(q, (busy.get(q) ?? 0) + 1); }
    for (const p of room.players.values()) {
      if (p === me || !p.alive || p.shield > 0 || room.friends(p, me) || !room.foe(me, p)) continue;
      const q = p.move, dx = q.x - m.x, dz = q.z - m.z, d = Math.hypot(dx, dz), mine = p === this.target, hit = p === this.hitBy && this.hitT > 0;
      // Bei dem bleiben, auf den man schon zielt. Wer auf einen schießt, geht vor
      const rank = d * (mine ? 0.7 : hit ? 0.75 : 1);
      if (d > lerp(26, 60, this.skill) || rank > bd) continue;
      const a = Math.abs(wrapAngle(Math.atan2(-dx, -dz) - this.yaw));
      // Schwache Bots gehen nicht zu mehreren auf denselben los
      if (!mine && d > 5 && busy.get(p)! >= 1 + this.skill * 5) continue;
      // Im Rücken bemerkt er nur, wer rennt oder trifft
      if (a > 1.25 && !mine && !hit && (d > 7 || (d > 2 && (q.crouched || Math.hypot(q.vx, q.vz) < 3)))) continue;
      const h = heightOf(q); if (!room.world.sees(ex, ey, ez, q.x, q.y + h * 0.65, q.z)) { const e = eyeOf(q, p.yaw); if (!room.world.sees(ex, ey, ez, e[0], e[1], e[2])) continue; }
      best = p; bd = rank;
    }
    // Wer kurz hinter einer Ecke war, auf den ist man noch eingestellt
    if (best && best !== this.target) this.seenFor = this.mem?.p === best && this.mem.ago < 2.5 && !this.mem.heard ? Math.min(this.seenFor, this.react * 0.6) : 0;
    this.target = best;
  }

  /** Weg zu einem Punkt. Falsch, wenn es keinen gibt */
  private go(nav: Nav, me: Player, to: Spot) {
    const p = nav.path(nav.nearest(me.move.x, me.move.y, me.move.z), nav.nearest(to.x, to.y, to.z)); if (!p) return false;
    this.path = p; this.i = Math.min(1, p.length); return true;
  }

  private route(me: Player, room: Room, nav: Nav) {
    if (this.chaseUp) { this.chaseUp = false; if (this.mem && this.mem.p.alive) { this.hunt(me, nav, 5); if (this.plan) return; } }
    const goal = room.botGoal(me);
    // Am Ziel angekommen: nicht jeder rennt sofort weiter
    if (this.age > 3 && !this.target && !goal?.live && !(goal && goal.p >= 0.9) && me.move.grounded && this.rnd() < 0.05 + 0.25 * this.calm) this.scan(me, room, this.rnd() < this.ducky * 0.4);
    const from = nav.nearest(me.move.x, me.move.y, me.move.z);
    let to = nav.main[Math.floor(this.rnd() * nav.main.length)];
    if (goal && this.rnd() < goal.p) {
      const a = this.rnd() * 6.28, r = this.rnd() * goal.r * 0.8;
      to = nav.nearest(goal.x + Math.cos(a) * r, goal.y, goal.z + Math.sin(a) * r);
    } else if (this.rnd() < 0.5) {
      // dahin, wo etwas los ist
      const l = [...room.players.values()].filter((p) => p.alive && p !== me && !room.friends(p, me));
      if (l.length) { const p = l[Math.floor(this.rnd() * l.length)]; to = nav.nearest(p.move.x, p.move.y, p.move.z); }
    }
    this.path = nav.path(from, to) ?? []; this.i = Math.min(1, this.path.length);
  }
}
