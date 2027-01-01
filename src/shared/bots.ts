import { Btn, DT, EYE, EYE_CROUCH, type Cmd } from './constants';
import { clamp, lerp, wrapAngle } from './math';
import type { Nav } from './nav';
import type { Player, Room } from './room';
import { WEAPONS } from './weapons';

export const BOT_NAMES = ['Mika', 'Nova', 'Rocco', 'Juno', 'Kenan', 'Lilly', 'Falke', 'Tarik', 'Zoe', 'Bruno', 'Yuki', 'Emil',
  'Lotte', 'Samir', 'Pia', 'Anton', 'Mila', 'Jonte', 'Ayla', 'Oskar', 'Frieda', 'Levi', 'Nele', 'Hakan', 'Ida', 'Theo', 'Romy', 'Piet'];

/** Ein Bot erzeugt dieselben Eingaben wie ein Mensch. Er hat keine Sonderrechte in der Simulation. */
export class Bot {
  private path: number[] = [];
  private i = 0;
  private think = 0;
  private target: Player | null = null;
  private seenFor = 0;
  private yaw = 0; private pitch = 0;
  private errY = 0; private errP = 0; private errT = 0;
  private strafe = 1; private strafeT = 0;
  private stuck = 0; private lx = 0; private lz = 0; private lt = 0;
  private burst = 0;
  private chase = 0;
  private fresh = 0;
  private seq = 0;
  private hold = 0;

  /**
   * skill 0..1. Unten sind Bots Übungsziele: sie bemerken einen spät, zielen grob, laufen dem Ziel hinterher
   * und machen Pausen. Mit der Stärke wird alles davon enger, oben zielen sie so gut wie früher auf hohen Stufen.
   */
  constructor(readonly skill: number, private rnd: () => number) {}

  reset(yaw: number) { this.path = []; this.i = 0; this.target = null; this.yaw = yaw; this.pitch = 0; this.seenFor = 0; }

  cmd(me: Player, room: Room, nav: Nav): Cmd {
    const m = me.move; let b = 0; if (me.perks.glide && !m.grounded) return this.glide(me, room);
    this.think -= DT; this.hold -= DT;
    if (this.think <= 0) { this.think = 0.18 + this.rnd() * 0.12; this.pick(me, room); }
    const t = this.target && this.target.alive ? this.target : null;
    const w = WEAPONS[me.gun.weapons[me.gun.slot]];
    const eye = m.y + (m.crouched ? EYE_CROUCH : EYE);

    // Kurze Reichweite: zum Gegner hinlaufen statt auf Abstand zu bleiben
    const reach = w.range ?? (w.far < 30 ? w.far * 0.6 : 0);
    this.chase -= DT;
    if (t && reach && this.chase <= 0 && !room.shy(me, t) && Math.hypot(t.move.x - m.x, t.move.z - m.z) > reach * 0.6) {
      this.chase = 0.6;
      const p = nav.path(nav.nearest(m.x, m.y, m.z), nav.nearest(t.move.x, t.move.y, t.move.z));
      if (p) { this.path = p; this.i = Math.min(1, p.length); }
    }
    // Manche Ziele laufen weg oder verschwinden, da lohnt ein neuer Weg
    this.fresh -= DT;
    if (this.fresh <= 0 && (!t || room.shy(me, t))) { this.fresh = 1.5 + this.rnd(); if (room.botGoal(me)?.live) this.i = this.path.length; }
    if (this.i >= this.path.length) this.route(me, room, nav);
    let tx = m.x, tz = m.z, ty = m.y, jump = false, fly = false;
    if (this.i < this.path.length) {
      let n = nav.nodes[this.path[this.i]];
      while (Math.hypot(n.x - m.x, n.z - m.z) < 0.75 && Math.abs(n.y - m.y) < 1.2) {
        this.i++;
        if (this.i >= this.path.length) break;
        n = nav.nodes[this.path[this.i]];
      }
      tx = n.x; ty = n.y; tz = n.z;
      if (this.i > 0) { const p = nav.nodes[this.path[this.i - 1]]; const l = p.links.find((o) => o.to === this.path[this.i]); jump = !!l?.jump; fly = !!l?.fly; }
    }

    // Blick
    let wantYaw: number, wantPitch = 0, dist = 0;
    this.errT -= DT;
    if (this.errT <= 0) {
      this.errT = 0.25 + this.rnd() * 0.3;
      // Grob am Anfang, ruhiger, je länger das Ziel zu sehen ist. Wer quer läuft, ist schwerer zu treffen
      const cross = t ? Math.abs((t.move.vx * (t.move.z - m.z) - t.move.vz * (t.move.x - m.x)) / (Math.hypot(t.move.x - m.x, t.move.z - m.z) || 1)) : 0;
      const e = lerp(0.2, 0.012, Math.sqrt(this.skill)) * (1 + Math.max(0, 1 - this.seenFor) * 0.8 + cross * lerp(0.09, 0.02, this.skill));
      this.errY = (this.rnd() - 0.5) * 2 * e; this.errP = (this.rnd() - 0.5) * 1.4 * e;
    }
    if (t) {
      this.seenFor += DT;
      const dx = t.move.x - m.x, dz = t.move.z - m.z;
      dist = Math.hypot(dx, dz);
      const lead = w.proj ? dist / w.proj.speed : 0;
      const aimY = t.move.y + (w.proj?.radius ? 0.3 : t.move.crouched ? 0.6 : 1.15);
      wantYaw = Math.atan2(-(dx + t.move.vx * lead), -(dz + t.move.vz * lead)) + this.errY;
      wantPitch = Math.atan2(aimY - eye, dist) + this.errP;
      // Bogen ausgleichen
      if (w.proj) wantPitch += Math.asin(Math.min(1, w.proj.grav * dist / w.proj.speed ** 2)) / 2;
    } else {
      this.seenFor = 0;
      wantYaw = Math.atan2(-(tx - m.x), -(tz - m.z));
    }
    const turn = (t ? 2.2 + this.skill * 9.8 : 7) * DT;
    this.yaw = wrapAngle(this.yaw + clamp(wrapAngle(wantYaw - this.yaw), -turn, turn) * (t ? 0.85 : 1));
    this.pitch += clamp(wantPitch - this.pitch, -turn, turn) * 0.8;

    // Laufen: Weltrichtung in Tasten übersetzen
    let gx = tx - m.x, gz = tz - m.z;
    const gl = Math.hypot(gx, gz) || 1; gx /= gl; gz /= gl;
    if (t && dist < 30 && !room.shy(me, t) && !(reach && dist > reach * 0.6)) {
      this.strafeT -= DT;
      if (this.strafeT <= 0) { this.strafeT = 0.35 + this.rnd() * 0.8; this.strafe = this.rnd() < 0.5 ? -1 : 1; }
      const dx = (t.move.x - m.x) / (dist || 1), dz = (t.move.z - m.z) / (dist || 1);
      const sx = -dz * this.strafe, sz = dx * this.strafe;
      // nur strafen, wo auch Boden ist
      if (m.grounded && room.world.floor(m.x + sx * 1.6, m.y + 0.5, m.z + sz * 1.6) > m.y - 1.5) { gx = gx * 0.55 + sx; gz = gz * 0.55 + sz; }
      // Vor dem Messer weicht man rückwärts aus
      if (!w.melee && dist < 11 && WEAPONS[t.gun.weapons[t.gun.slot]].melee && room.world.floor(m.x - dx * 1.6, m.y + 0.5, m.z - dz * 1.6) > m.y - 1.5) { gx = sx * 0.4 - dx; gz = sz * 0.4 - dz; }
    }
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const fwd = -sin * gx - cos * gz, right = cos * gx - sin * gz;
    if (fwd > 0.38) b |= Btn.F; else if (fwd < -0.38) b |= Btn.B;
    if (right > 0.38) b |= Btn.R; else if (right < -0.38) b |= Btn.L;
    if (jump && m.grounded && gl < 1.9 && ty > m.y + 0.5) b |= Btn.JUMP;

    // Schwung auf langen Geraden
    const straight = !t && this.i + 4 < this.path.length && this.ahead(nav, m.x, m.z, gx, gz, m.y);
    if (straight && m.grounded && this.skill > 0.35) {
      const sp = Math.hypot(m.vx, m.vz);
      if (sp > 7.5 && m.slideCd === 0 && !m.sliding && this.rnd() < 0.05) b |= Btn.CROUCH;
      else if (m.sliding && sp > 9) b |= Btn.CROUCH;
    }

    // Tricks: Dash auf freier Strecke, Stampfer beim Runterspringen, danach manchmal hoch raus
    if (straight && m.grounded && m.spring > 0.8 && this.skill > 0.3 && fwd > 0.9 && this.rnd() < 0.03 && [3, 6, 9].every((d) => room.world.floor(m.x + gx * d, m.y + 0.5, m.z + gz * d) > m.y - 1.5)) b |= Btn.DASH;
    if (!m.grounded && m.vy < -3 && this.skill > 0.3 && !(m.prev & Btn.CROUCH) && this.rnd() < 0.1) b |= Btn.CROUCH;
    else if (!m.grounded && m.prev & Btn.CROUCH) b |= Btn.CROUCH;
    if (m.press > 0 && t && this.rnd() < 0.04) b |= Btn.JUMP;

    // Mit dem Messer in der Hand per Dash ran
    if (t && w.melee && m.spring > 0.5 && dist > 4 && dist < 13 && this.skill > 0.25 && Math.abs(wrapAngle(wantYaw - this.yaw)) < 0.25 && fwd > 0.8 && this.rnd() < 0.05) b |= Btn.DASH;

    // Schießen
    if (t && this.seenFor > lerp(1.3, 0.15, Math.sqrt(this.skill))) {
      const off = Math.hypot(wrapAngle(wantYaw - this.yaw), wantPitch - this.pitch);
      if (w.zoom < 0.5 || dist > 24) b |= Btn.AIM;
      this.burst -= DT;
      if (this.burst < -lerp(1.5, 0.1, Math.sqrt(this.skill))) this.burst = 0.25 + this.rnd() * (0.2 + this.skill * 0.4);
      // Was erst anlaufen muss, wird gehalten, sonst kommt nie ein Schuss
      if (w.windup && dist < w.far && off < 0.35) b |= Btn.FIRE;
      else if (off < (w.melee ? 0.4 : 0.09) && (this.burst > 0 || w.melee) && (w.auto || !(me.move.prev & Btn.FIRE)) && dist < (w.range ?? w.far) && (w.auto || this.tap(w.rate))) b |= Btn.FIRE;
    }
    if (!t && !w.melee && me.gun.ammo[me.gun.slot] < w.mag * 0.5) b |= Btn.RELOAD;

    // Festgefahren?
    this.lt += DT;
    if (this.lt > 0.6) {
      const moved = Math.hypot(m.x - this.lx, m.z - this.lz);
      this.stuck = moved < 0.7 && !t ? this.stuck + 1 : 0;
      this.lx = m.x; this.lz = m.z; this.lt = 0;
      if (this.stuck === 1) b |= Btn.JUMP;
      if (this.stuck > 1) { this.path = []; this.i = 0; this.stuck = 0; b |= Btn.JUMP; }
    }
    // Loch im Boden voraus: springen
    if (m.grounded && !t && Math.hypot(m.vx, m.vz) > 5) {
      const sp = Math.hypot(m.vx, m.vz), fl = room.world.floor(m.x + m.vx / sp, m.y + 0.3, m.z + m.vz / sp);
      if (fl < room.map.killY) b |= Btn.JUMP;
    }
    // Auf einem Flug vom Sprungfeld nicht lenken, sonst landet man daneben
    if (fly && !m.grounded) b &= ~(Btn.F | Btn.B | Btn.L | Btn.R | Btn.JUMP | Btn.CROUCH | Btn.DASH);
    return { seq: ++this.seq, buttons: b, yaw: this.yaw, pitch: clamp(this.pitch, -1.5, 1.5), slot: me.gun.ammo[0] === 0 && t && dist < 20 ? 1 : 0, viewTick: room.tick };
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
    this.hold = rate * lerp(2.2, 1, this.skill); return true;
  }

  private ahead(nav: Nav, x: number, z: number, gx: number, gz: number, y: number) {
    const n = nav.nodes[this.path[this.i + 3]], dx = n.x - x, dz = n.z - z, l = Math.hypot(dx, dz) || 1;
    return (dx * gx + dz * gz) / l > 0.95 && Math.abs(n.y - y) < 0.3;
  }

  private pick(me: Player, room: Room) {
    let best: Player | null = null, bd = Infinity;
    const m = me.move, ey = m.y + EYE, busy = new Map<Player, number>();
    for (const o of room.players.values()) { busy.set(o, busy.get(o) ?? 0); const q = o !== me && o.alive ? o.bot?.target : null; if (q) busy.set(q, (busy.get(q) ?? 0) + 1); }
    for (const p of room.players.values()) {
      if (p === me || !p.alive || p.shield > 0 || room.friends(p, me) || !room.foe(me, p)) continue;
      const dx = p.move.x - m.x, dz = p.move.z - m.z, d = Math.hypot(dx, dz);
      if (d > lerp(26, 60, this.skill) || d > bd) continue;
      const a = Math.abs(wrapAngle(Math.atan2(-dx, -dz) - this.yaw));
      // Schwache Bots gehen nicht zu mehreren auf denselben los
      if (p !== this.target && d > 5 && busy.get(p)! >= 1 + this.skill * 5) continue;
      if (a > 1.25 && d > 7 && p !== this.target) continue;
      if (!room.world.sees(m.x, ey, m.z, p.move.x, p.move.y + 1.2, p.move.z)) continue;
      best = p; bd = d;
    }
    if (best !== this.target) this.seenFor = 0;
    this.target = best;
  }

  private route(me: Player, room: Room, nav: Nav) {
    const from = nav.nearest(me.move.x, me.move.y, me.move.z);
    let to = nav.main[Math.floor(this.rnd() * nav.main.length)];
    const goal = room.botGoal(me);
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
