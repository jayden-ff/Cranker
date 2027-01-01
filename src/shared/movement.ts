import { Btn, DT, EYE, EYE_CROUCH, HALF_W, HEIGHT, HEIGHT_CROUCH, LEAN_OUT, type Cmd } from './constants';
import { rampTop, type Solid, type World } from './collision';
import { clamp } from './math';
import type { Perks } from './weapons';

/**
 * Das Movement läuft auf Server und Client mit exakt demselben Code.
 *
 * Grundidee: Tempo ist eine Ressource. Rutschen, Springen und Wandsprünge halten den Schwung,
 * und Schwung lädt Energie. Die Energie entlädt sich als Dash.
 *
 * Vier Tricks bauen darauf auf:
 * - Abpraller: ein Dash gegen eine Wand wirft einen zurück, mit Tempo und einem Teil der Energie.
 * - Stampfer: Rutschen in der Luft lässt einen fallen und sammelt Wucht, der nächste Sprung oder Dash gibt sie zurück.
 * - Drehung: wer sich im Flug um sich selbst dreht, lädt Energie.
 * - Turbo: fünf verschiedene Tricks am Stück lösen für kurze Zeit die Bremse.
 */
export const Move = {
  RUN: 8.6,
  CROUCH_SPEED: 4.2,
  AIM_FACTOR: 0.72,
  ACCEL: 11,
  FRICTION: 8.5,
  GRAVITY: 23,
  JUMP: 8.3,
  AIR_ACCEL: 95,
  AIR_CAP: 1.25,
  AIR_TURN: 3.2,
  SOFT_CAP: 17,
  STEP: 0.55,
  SLIDE_MIN: 6.2,
  SLIDE_BOOST: 13,
  SLIDE_FRICTION: 0.55,
  SLIDE_CD: 0.75,
  COYOTE: 0.1,
  JUMP_BUFFER: 0.13,
  WALLJUMP_UP: 7.9,
  WALLJUMP_OUT: 7.2,
  WALLJUMPS: 2,
  VAULT: 1.35,
  DASH_SPEED: 17,
  DASH_COST: 0.5,
  DASH_CD: 0.35,
  /** so lange nach dem Dash prallt man noch ab */
  BOUNCE_TIME: 0.5,
  /** und so lange nach einem Abpraller den nächsten */
  BOUNCE_AGAIN: 0.7,
  BOUNCE_MIN: 5,
  BOUNCE_OUT: 14,
  BOUNCE_MAX: 22,
  BOUNCES: 3,
  DIVE: 9,
  DIVE_HEIGHT: 1.9,
  /** ab dieser Fallgeschwindigkeit sammelt die Landung Wucht; ein normaler Sprung bleibt darunter */
  PRESS_MIN: 9.5,
  PRESS_TIME: 0.5,
  PRESS_UP: 6,
  /** schneller als das zählt eine Drehung nicht (Radiant pro Schritt), sonst wäre ein Sprung im Winkel schon eine Umdrehung */
  SPIN_RATE: 0.3,
  CHAIN_TIME: 2.4,
  CHAIN_HOT: 5,
  HOT_TIME: 4,
  HOT_CAP: 20,
  HOT_RUN: 1.12,
  /** Lehnen: volle Neigung pro Sekunde und Tempo dabei */
  LEAN_RATE: 7,
  LEAN_RUN: 0.7,
  /** Tempo, solange man vereist ist */
  SLOW: 0.55,
} as const;

export interface MoveState {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  grounded: boolean;
  crouched: boolean;
  sliding: boolean;
  coyote: number;
  jumpBuf: number;
  slideCd: number;
  dashCd: number;
  wallT: number; wallX: number; wallZ: number; wallJumps: number;
  /** Energie 0..1 */
  spring: number;
  prev: number;
  /** Blickrichtung im letzten Schritt, Drehung seit dem Absprung und gezählte Vierteldrehungen */
  yaw: number; spin: number; spinQ: number;
  /** gesammelte Wucht 0..1 und wie lange sie noch hält */
  press: number; pressT: number;
  dashT: number; bounceT: number; bounces: number;
  /** Tricks am Stück, Restzeit, die letzten beiden Tricks und die Restzeit von Turbo */
  chain: number; chainT: number; last: number; last2: number; hot: number;
  /** Lehnen: -1 links, 1 rechts. Schon so begrenzt, dass das Auge nie in einer Wand steckt */
  lean: number;
  /** so lange noch vereist */
  slow: number;
  /** nur für Effekte: was in diesem Schritt passiert ist */
  fx: number;
}

export const Fx = { JUMP: 1, LAND: 2, SLIDE: 4, DASH: 8, WALLJUMP: 16, VAULT: 32, BOUNCE: 64, STAMP: 128, DIVE: 256, RELEASE: 512, CLICK: 1024, TWIST: 2048, LINK: 4096, HOT: 8192 } as const;

export const Trick = { SLIDE: 1, WALL: 2, VAULT: 3, DASH: 4, BOUNCE: 5, STAMP: 6, SPIN: 7 } as const;
export const TRICK_NAMES = ['', 'Rutscher', 'Wandsprung', 'Hochzieher', 'Dash', 'Abpraller', 'Stampfer', 'Drehung'];

export const newMove = (x = 0, y = 0, z = 0): MoveState => ({
  x, y, z, vx: 0, vy: 0, vz: 0, grounded: false, crouched: false, sliding: false,
  coyote: 0, jumpBuf: 0, slideCd: 0, dashCd: 0, wallT: 0, wallX: 0, wallZ: 0, wallJumps: 0,
  spring: 0.5, prev: 0, yaw: 0, spin: 0, spinQ: 0, press: 0, pressT: 0, dashT: 0, bounceT: 0, bounces: 0,
  chain: 0, chainT: 0, last: 0, last2: 0, hot: 0, lean: 0, slow: 0, fx: 0,
});

export const heightOf = (s: { crouched: boolean }) => (s.crouched ? HEIGHT_CROUCH : HEIGHT);

/** Von hier aus sieht und schießt eine Figur. */
export function eyeOf(s: { x: number; y: number; z: number; crouched: boolean; lean: number }, yaw: number): [number, number, number] {
  const o = s.lean * LEAN_OUT;
  return [s.x + Math.cos(yaw) * o, s.y + (s.crouched ? EYE_CROUCH : EYE) - Math.abs(s.lean) * 0.1, s.z - Math.sin(yaw) * o];
}

/** Lehnen geht nur mit festem Stand. An einer Wand hört es auf, bevor das Auge hineinragt. */
function lean(s: MoveState, b: number, yaw: number, w: World) {
  const to = s.grounded && !s.sliding ? (b & Btn.LEAN_R ? 1 : 0) - (b & Btn.LEAN_L ? 1 : 0) : 0;
  if (to === 0 && s.lean === 0) return;
  s.lean += clamp(to - s.lean, -Move.LEAN_RATE * DT, Move.LEAN_RATE * DT);
  const side = Math.sign(s.lean); if (side === 0) return;
  const far = w.ray(s.x, s.y + (s.crouched ? EYE_CROUCH : EYE) - 0.1, s.z, Math.cos(yaw) * side, 0, -Math.sin(yaw) * side, LEAN_OUT + 0.2).t;
  s.lean = side * Math.min(Math.abs(s.lean), Math.max(0, far - 0.2) / LEAN_OUT);
}

const wind = (s: MoveState, by: number) => { s.spring = clamp(s.spring + by, 0, 1); };

/** Hängt einen Trick an die Kette. Nur Abwechslung zählt: was unter den letzten beiden war, bringt nichts. */
function link(s: MoveState, k: number): boolean {
  if (s.chainT > 0 && (k === s.last || k === s.last2)) return false;
  s.chain = s.chainT > 0 ? Math.min(99, s.chain + 1) : 1;
  s.last2 = s.chain > 1 ? s.last : 0; s.last = k; s.chainT = Move.CHAIN_TIME;
  s.fx |= Fx.LINK;
  if (s.chain > 2) wind(s, 0.05);
  if (s.chain >= Move.CHAIN_HOT) { if (s.hot === 0) s.fx |= Fx.HOT; s.hot = Move.HOT_TIME; }
  return true;
}

/** Drehung im Flug: jede Vierteldrehung rastet einmal ein, ab der halben lädt sie Energie. */
function twist(s: MoveState, yaw: number) {
  let d = yaw - s.yaw; d -= Math.PI * 2 * Math.round(d / (Math.PI * 2));
  s.yaw = yaw;
  if (s.grounded) { s.spin = 0; s.spinQ = 0; return; }
  if (Math.hypot(s.vx, s.vz) < 5) return;
  s.spin += clamp(d, -Move.SPIN_RATE, Move.SPIN_RATE);
  if (s.spinQ >= 4 || Math.abs(s.spin) < (s.spinQ + 1) * Math.PI / 2) return;
  s.spinQ++; s.fx |= Fx.CLICK;
  if (s.spinQ === 2) { link(s, Trick.SPIN); wind(s, 0.08); }
  else if (s.spinQ === 3) wind(s, 0.06);
  else if (s.spinQ === 4) { wind(s, 0.12); s.fx |= Fx.TWIST; }
}

const slope = { x: 0, y: 1, z: 0 };

function setSlope(s: Solid | null) {
  slope.x = 0; slope.y = 1; slope.z = 0;
  if (!s || s.ramp === undefined) return;
  const H = s.y1 - s.y0, L = s.ramp < 2 ? s.x1 - s.x0 : s.z1 - s.z0, il = 1 / Math.hypot(H, L);
  slope.y = L * il;
  if (s.ramp === 0) slope.x = -H * il; else if (s.ramp === 1) slope.x = H * il;
  else if (s.ramp === 2) slope.z = -H * il; else slope.z = H * il;
}

export function stepMove(s: MoveState, cmd: Cmd, w: World, speedMul: number, grav = 1) {
  const b = cmd.buttons, pressed = b & ~s.prev;
  s.prev = b; s.fx = 0;
  s.slideCd = Math.max(0, s.slideCd - DT);
  s.dashCd = Math.max(0, s.dashCd - DT);
  s.wallT = Math.max(0, s.wallT - DT);
  s.dashT = Math.max(0, s.dashT - DT);
  s.bounceT = Math.max(0, s.bounceT - DT);
  s.hot = Math.max(0, s.hot - DT);
  s.slow = Math.max(0, s.slow - DT);
  if ((s.chainT = Math.max(0, s.chainT - DT)) === 0) s.chain = 0;
  if (s.grounded && (s.pressT = Math.max(0, s.pressT - DT)) === 0) s.press = 0;
  twist(s, cmd.yaw);
  s.coyote = s.grounded ? Move.COYOTE : Math.max(0, s.coyote - DT);
  s.jumpBuf = pressed & Btn.JUMP ? Move.JUMP_BUFFER : Math.max(0, s.jumpBuf - DT);

  // Wunschrichtung
  const sin = Math.sin(cmd.yaw), cos = Math.cos(cmd.yaw);
  const f = (b & Btn.F ? 1 : 0) - (b & Btn.B ? 1 : 0), r = (b & Btn.R ? 1 : 0) - (b & Btn.L ? 1 : 0);
  let wx = -sin * f + cos * r, wz = -cos * f - sin * r;
  const wl = Math.hypot(wx, wz);
  if (wl > 0) { wx /= wl; wz /= wl; }

  // Boden bestimmen (für Hangneigung)
  let ground: Solid | null = null;
  if (s.grounded) {
    const c = w.near(s.x - HALF_W, s.z - HALF_W, s.x + HALF_W, s.z + HALF_W);
    let top = -Infinity;
    for (const o of c) {
      if (!w.hits(o, s.x, s.y - 0.06, s.z, 0.1)) continue;
      const t = o.ramp === undefined ? o.y1 : rampTop(o, s.x, s.z, HALF_W);
      if (t > top) { top = t; ground = o; }
    }
  }
  setSlope(ground);
  // Sprungfeld: der Flug gehört ganz dem Feld, bis man selbst lenkt
  if (ground?.pad) { [s.vx, s.vy, s.vz] = ground.pad; s.grounded = false; s.coyote = 0; s.jumpBuf = 0; s.sliding = false; s.fx |= Fx.RELEASE; }

  // Ducken und Rutschen
  let speed = Math.hypot(s.vx, s.vz);
  const wantCrouch = (b & Btn.CROUCH) !== 0;
  if (pressed & Btn.CROUCH && !s.grounded && s.coyote === 0 && s.vy > -Move.DIVE) {
    // Stampfer: nur mit genug Luft nach unten, damit Ducken kurz vor der Landung weiter zum Rutschen führt
    const drop = s.y - w.floor(s.x, s.y + 0.02, s.z);
    if (drop > Move.DIVE_HEIGHT && drop < 40) { s.vy = -Move.DIVE; s.dashT = 0; s.fx |= Fx.DIVE; }
  }
  if (wantCrouch) {
    s.crouched = true;
    if (s.grounded && !s.sliding && speed > Move.SLIDE_MIN) {
      s.sliding = true;
      if (s.slideCd === 0) {
        const to = Math.max(speed, Math.min(Move.SLIDE_BOOST, speed + 4.5) + s.press * 3);
        s.vx *= to / speed; s.vz *= to / speed; speed = to;
        s.slideCd = Move.SLIDE_CD;
        s.fx |= Fx.SLIDE; link(s, Trick.SLIDE);
      }
    }
  } else if (s.crouched && w.free(s.x, s.y, s.z, HEIGHT)) s.crouched = false;
  if (s.sliding && (!wantCrouch || speed < 3.6)) s.sliding = false;

  // Dash
  if (pressed & Btn.DASH && s.dashCd === 0 && s.spring >= Move.DASH_COST) {
    let dx = wx, dz = wz;
    if (wl === 0) { dx = -sin; dz = -cos; }
    const along = Math.max(0, s.vx * dx + s.vz * dz);
    const v = Math.max(Move.DASH_SPEED, Math.min(along + 5, 21)) + s.press * 3;
    s.vx = dx * v; s.vz = dz * v;
    s.vy = Math.max(s.vy, s.grounded ? 2.2 : 3.4);
    s.spring -= Move.DASH_COST;
    s.dashCd = Move.DASH_CD;
    s.grounded = false; s.coyote = 0; s.sliding = false;
    s.dashT = Move.BOUNCE_TIME; s.bounceT = 0;
    if (s.press > 0) { s.press = 0; s.fx |= Fx.RELEASE; }
    s.fx |= Fx.DASH; link(s, Trick.DASH);
  }

  const max = Move.RUN * speedMul * (b & Btn.AIM ? Move.AIM_FACTOR : 1) * (s.hot > 0 ? Move.HOT_RUN : 1) * (1 - Math.abs(s.lean) * (1 - Move.LEAN_RUN)) * (s.slow > 0 ? Move.SLOW : 1);
  if (s.grounded) {
    // Wer im Moment der Landung springt, verliert keinen Schwung.
    const hop = s.jumpBuf > 0 || (b & Btn.JUMP) !== 0;
    if (s.sliding) {
      const k = Math.max(0, 1 - Move.SLIDE_FRICTION * DT);
      s.vx = s.vx * k + slope.x * Move.GRAVITY * 0.9 * DT;
      s.vz = s.vz * k + slope.z * Move.GRAVITY * 0.9 * DT;
      // leicht lenkbar
      const sp = Math.hypot(s.vx, s.vz);
      if (wl > 0 && sp > 0) {
        s.vx += wx * 9 * DT; s.vz += wz * 9 * DT;
        const n = Math.hypot(s.vx, s.vz);
        if (n > sp && n > 0) { s.vx *= sp / n; s.vz *= sp / n; }
      }
    } else if (!hop) {
      const target = s.crouched ? Move.CROUCH_SPEED : max;
      const sp = Math.hypot(s.vx, s.vz);
      if (sp > 0) {
        const drop = Math.max(sp, 2.5) * Move.FRICTION * DT * (sp > target * 1.08 && wl > 0 ? 0.35 : 1);
        const k = Math.max(0, sp - drop) / sp;
        s.vx *= k; s.vz *= k;
      }
      if (wl > 0) {
        const add = target - (s.vx * wx + s.vz * wz);
        if (add > 0) {
          const a = Math.min(add, Move.ACCEL * target * DT);
          s.vx += wx * a; s.vz += wz * a;
        }
      }
    }
  } else if (wl > 0) {
    // Luftsteuerung: seitlich strafen bringt Tempo, geradeaus lässt sich die Richtung sanft ziehen.
    const cur = s.vx * wx + s.vz * wz;
    const sp = Math.hypot(s.vx, s.vz);
    const cap = sp < max * 0.8 ? max * 0.8 : Move.AIR_CAP;
    const add = cap - cur;
    // Nach einem Abpraller drückt man meist noch zur Wand: das soll den Schwung nicht auffressen
    if (add > 0 && !(s.bounceT > 0 && cur < 0)) {
      const a = Math.min(add, (sp < max * 0.8 ? 28 : Move.AIR_ACCEL) * DT);
      s.vx += wx * a; s.vz += wz * a;
    }
    if (f > 0 && r === 0 && sp > 0.5) {
      const k = Move.AIR_TURN * DT;
      const nx = s.vx + wx * sp * k, nz = s.vz + wz * sp * k, n = Math.hypot(nx, nz);
      if (n > 0 && cur > 0) { s.vx = nx / n * sp; s.vz = nz / n * sp; }
    }
  }

  // weiche Obergrenze
  speed = Math.hypot(s.vx, s.vz);
  const soft = s.hot > 0 ? Move.HOT_CAP : Move.SOFT_CAP;
  if (speed > soft) {
    const k = 1 - (1 - soft / speed) * 3 * DT;
    s.vx *= k; s.vz *= k;
  }

  // Springen. Gedrückt halten reicht zum Weiterhüpfen.
  let jumped = false;
  if ((s.jumpBuf > 0 || (b & Btn.JUMP && s.grounded)) && (s.grounded || s.coyote > 0)) {
    // Rampen geben Höhe mit: die Bewegung den Hang hinauf wird zum Teil in Sprungkraft umgesetzt.
    const climb = s.grounded ? Math.max(0, -(s.vx * slope.x + s.vz * slope.z) / slope.y) : 0;
    s.vy = Math.min(15, Move.JUMP + Math.min(5, climb * 0.55) + s.press * Move.PRESS_UP);
    if (s.press > 0) { s.press = 0; s.fx |= Fx.RELEASE; }
    s.grounded = false; s.coyote = 0; s.jumpBuf = 0; s.sliding = false;
    s.fx |= Fx.JUMP; jumped = true;
  } else if (s.jumpBuf > 0 && s.wallT > 0 && s.wallJumps < Move.WALLJUMPS) {
    const into = s.vx * s.wallX + s.vz * s.wallZ;
    if (into < 0) { s.vx -= s.wallX * into; s.vz -= s.wallZ * into; }
    s.vx += s.wallX * Move.WALLJUMP_OUT + wx * 1.5; s.vz += s.wallZ * Move.WALLJUMP_OUT + wz * 1.5;
    s.vy = Move.WALLJUMP_UP;
    s.wallJumps++; s.wallT = 0; s.jumpBuf = 0;
    s.fx |= Fx.WALLJUMP; jumped = true; link(s, Trick.WALL);
  }

  if (!s.grounded) s.vy = Math.max(-40, s.vy - Move.GRAVITY * grav * DT);
  else s.vy = 0;

  const wasGrounded = s.grounded, fall = s.vy;
  collide(s, w, wasGrounded, f > 0 || wl > 0, wx, wz, cmd.pitch);
  if (!wasGrounded && s.grounded && !jumped) {
    s.wallJumps = 0; s.bounces = 0; s.bounceT = 0;
    if (fall < -5) s.fx |= Fx.LAND;
    if (wantCrouch && fall < -Move.PRESS_MIN) {
      s.press = clamp((-fall - Move.PRESS_MIN) / 10, 0.15, 1); s.pressT = Move.PRESS_TIME;
      s.fx |= Fx.STAMP; link(s, Trick.STAMP);
    }
  }

  lean(s, b, cmd.yaw, w);

  // Schwung lädt Energie
  speed = Math.hypot(s.vx, s.vz);
  wind(s, (0.045 + Math.max(0, speed - Move.RUN) * 0.055 + (s.hot > 0 ? 0.12 : 0)) * DT);
}

/** Ein Schritt eines Spielers mit allem, was Modus, Upgrades und Cheats daran ändern */
export function stepBody(s: MoveState, cmd: Cmd, w: World, gun: number, k: Perks) {
  if (k.full) s.spring = 1;
  if (k.fly) stepFly(s, cmd, w, k.speed); else if (k.glide && !s.grounded) stepGlide(s, cmd, w); else stepMove(s, cmd, w, gun * k.speed, k.grav);
}
/** So weit kommt man beim Gleiten und so schnell sinkt man dabei, in m/s */
export const GLIDE = { SPEED: 19, SINK: 8.5, DIVE: 24 };
/** Absprung: langsam sinken und dabei weit kommen. Ducken taucht steil nach unten */
function stepGlide(s: MoveState, cmd: Cmd, w: World) {
  const b = cmd.buttons, on = (k: number) => (b & k ? 1 : 0), f = on(Btn.F) - on(Btn.B), r = on(Btn.R) - on(Btn.L), sin = Math.sin(cmd.yaw), cos = Math.cos(cmd.yaw), dive = on(Btn.CROUCH), l = Math.max(1, Math.hypot(f, r));
  const v = GLIDE.SPEED * (dive ? 0.6 : 1) / l, k = 1.8 * DT;
  s.prev = b; s.fx = 0; s.crouched = s.sliding = false; s.lean = s.press = s.jumpBuf = s.coyote = s.dashT = 0;
  s.vx += ((-sin * f + cos * r) * v - s.vx) * k; s.vz += ((-cos * f - sin * r) * v - s.vz) * k; s.vy += ((dive ? -GLIDE.DIVE : -GLIDE.SINK) - s.vy) * 2.5 * DT;
  collide(s, w, false, false, 0, 0, cmd.pitch);
}
/** Fliegen: dahin, wohin man schaut, Springen hoch, Ducken runter. Wände halten einen nicht auf */
function stepFly(s: MoveState, cmd: Cmd, w: World, speed: number) {
  const b = cmd.buttons, on = (k: number) => (b & k ? 1 : 0), f = on(Btn.F) - on(Btn.B), r = on(Btn.R) - on(Btn.L), sin = Math.sin(cmd.yaw), cos = Math.cos(cmd.yaw), flat = Math.cos(cmd.pitch);
  const x = -sin * flat * f + cos * r, y = Math.sin(cmd.pitch) * f + on(Btn.JUMP) - on(Btn.CROUCH), z = -cos * flat * f - sin * r, v = 15 * speed / Math.max(1, Math.hypot(x, y, z)), k = Math.min(1, 10 * DT);
  s.prev = b; s.fx = 0; s.grounded = s.crouched = s.sliding = false; s.lean = s.press = s.jumpBuf = s.coyote = s.dashT = 0;
  s.vx += (x * v - s.vx) * k; s.vy += (y * v - s.vy) * k; s.vz += (z * v - s.vz) * k;
  const lx = w.limX - HALF_W, lz = w.limZ - HALF_W; s.x = clamp(s.x + s.vx * DT, -lx, lx); s.y = clamp(s.y + s.vy * DT, -20, 60); s.z = clamp(s.z + s.vz * DT, -lz, lz);
}

function collide(s: MoveState, w: World, wasGrounded: boolean, pushing: boolean, wx: number, wz: number, pitch: number) {
  const h = heightOf(s);
  const dist = Math.max(Math.abs(s.vx), Math.abs(s.vy), Math.abs(s.vz)) * DT;
  const n = Math.max(1, Math.ceil(dist / 0.28)), dt = DT / n;
  let grounded = false;
  for (let i = 0; i < n; i++) {
    axis(s, w, 0, s.vx * dt, h, wasGrounded, pushing, wx, wz, pitch);
    axis(s, w, 1, s.vz * dt, h, wasGrounded, pushing, wx, wz, pitch);
    // senkrecht
    const dy = s.vy * dt;
    s.y += dy;
    const c = w.near(s.x - HALF_W, s.z - HALF_W, s.x + HALF_W, s.z + HALF_W);
    if (s.vy <= 0) {
      let top = -Infinity;
      for (const o of c) if (w.hits(o, s.x, s.y, s.z, h)) {
        const t = o.ramp === undefined ? o.y1 : rampTop(o, s.x, s.z, HALF_W);
        if (t - s.y <= Move.STEP + 0.3 && t > top) top = t;
      }
      if (top > -Infinity) { s.y = top; s.vy = 0; grounded = true; }
    } else {
      for (const o of c) if (w.hits(o, s.x, s.y, s.z, h)) {
        if (o.y0 > s.y + h * 0.5) { s.y = o.y0 - h; s.vy = 0; }
        else if (o.ramp !== undefined) { s.y = rampTop(o, s.x, s.z, HALF_W); }
      }
    }
  }
  // am Boden kleben bleiben (Rampen und kleine Stufen abwärts)
  if (!grounded && wasGrounded && s.vy <= 0) {
    const fl = w.floor(s.x, s.y + 0.02, s.z);
    if (s.y - fl <= Move.STEP) { s.y = fl; grounded = true; s.vy = 0; }
  }
  s.grounded = grounded;
}

/** Eine Achse bewegen, danach der Spielfeldrand: über die Außenmauern kommt niemand, egal wie hoch er fliegt. */
function axis(s: MoveState, w: World, ax: 0 | 1, d: number, h: number, wasGrounded: boolean, pushing: boolean, wx: number, wz: number, pitch: number) {
  slideAxis(s, w, ax, d, h, wasGrounded, pushing, wx, wz, pitch);
  if (ax === 0) { const lim = w.limX - HALF_W; if (Math.abs(s.x) > lim + 1e-6) { s.x = Math.sign(s.x) * lim; s.vx = 0; } }
  else { const lim = w.limZ - HALF_W; if (Math.abs(s.z) > lim + 1e-6) { s.z = Math.sign(s.z) * lim; s.vz = 0; } }
}

function slideAxis(s: MoveState, w: World, ax: 0 | 1, d: number, h: number, wasGrounded: boolean, pushing: boolean, wx: number, wz: number, pitch: number) {
  if (d === 0) return;
  if (ax === 0) s.x += d; else s.z += d;
  const c = w.near(s.x - HALF_W, s.z - HALF_W, s.x + HALF_W, s.z + HALF_W);
  let top = -Infinity, block: Solid | null = null, allRamp = true;
  for (const o of c) if (w.hits(o, s.x, s.y, s.z, h)) {
    const t = o.ramp === undefined ? o.y1 : rampTop(o, s.x, s.z, HALF_W);
    if (o.ramp === undefined) allRamp = false;
    if (t > top) { top = t; block = o; }
  }
  if (!block) return;
  const rise = top - s.y;
  if (rise <= Move.STEP && (wasGrounded || allRamp || s.vy <= 0) && w.free(s.x, top, s.z, h)) {
    s.y = top;
    return;
  }
  // zurück an die Kante des vordersten Hindernisses
  const c2 = w.near(s.x - HALF_W, s.z - HALF_W, s.x + HALF_W, s.z + HALF_W);
  const from = ax === 0 ? s.x - d : s.z - d;
  let to = ax === 0 ? s.x : s.z;
  for (const o of c2) if (w.hits(o, s.x, s.y, s.z, h)) {
    const edge = ax === 0 ? (d > 0 ? o.x0 - HALF_W : o.x1 + HALF_W) : (d > 0 ? o.z0 - HALF_W : o.z1 + HALF_W);
    to = d > 0 ? Math.min(to, edge) : Math.max(to, edge);
  }
  // nie weiter zurück als zum Ausgangspunkt
  to = d > 0 ? Math.max(to, from) : Math.min(to, from);
  if (ax === 0) s.x = to; else s.z = to;

  const nx = ax === 0 ? -Math.sign(d) : 0, nz = ax === 1 ? -Math.sign(d) : 0;
  if (!wasGrounded) {
    // Hochziehen: niedrige Kanten im Sprung überwinden, ohne den Schwung zu verlieren
    const toward = -(wx * nx + wz * nz);
    if (pushing && toward > 0.35 && rise > 0 && rise <= Move.VAULT && s.vy < 4.5 && w.free(s.x - nx * 0.15, top + 0.02, s.z - nz * 0.15, h)) {
      s.vy = Math.sqrt(2 * Move.GRAVITY * (rise + 0.12));
      s.fx |= Fx.VAULT; link(s, Trick.VAULT);
      return; // Geschwindigkeit in Laufrichtung bleibt erhalten
    }
    if (rise > 0.9) { s.wallT = 0.16; s.wallX = nx; s.wallZ = nz; }
    if (s.vy > 0 && rise <= Move.VAULT && toward > 0.35) return;
  }
  const into = Math.abs(ax === 0 ? s.vx : s.vz);
  if (s.dashT > 0 && rise > 0.9 && into > Move.BOUNCE_MIN && s.bounces < Move.BOUNCES) { bounce(s, nx, nz, into, pitch); return; }
  if (ax === 0) s.vx = 0; else s.vz = 0;
}

/** Abpraller: Einfallswinkel gleich Ausfallswinkel, etwas schneller als vorher. Wer nach oben schaut, prallt höher ab. */
function bounce(s: MoveState, nx: number, nz: number, into: number, pitch: number) {
  if (nx) s.vx = nx * into; else s.vz = nz * into;
  const sp = Math.hypot(s.vx, s.vz), k = Math.max(sp, Move.BOUNCE_OUT, Math.min(sp + 1.5, Move.BOUNCE_MAX)) / sp;
  s.vx *= k; s.vz *= k;
  s.vy = Math.max(s.vy, 5.6 + Math.max(0, Math.sin(pitch)) * 5);
  wind(s, [0.25, 0.15, 0.1][s.bounces]);
  s.bounces++; s.dashT = Move.BOUNCE_AGAIN; s.bounceT = 0.45; s.wallX = nx; s.wallZ = nz; s.wallT = 0;
  s.fx |= Fx.BOUNCE; link(s, Trick.BOUNCE);
}
