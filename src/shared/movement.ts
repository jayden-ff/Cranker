import { Btn, DT, HALF_W, HEIGHT, HEIGHT_CROUCH, type Cmd } from './constants';
import { rampTop, type Solid, type World } from './collision';
import { clamp } from './math';

/**
 * Das Movement läuft auf Server und Client mit exakt demselben Code.
 *
 * Grundidee: Tempo ist eine Ressource. Rutschen, Springen und Wandsprünge halten den Schwung,
 * und Schwung zieht die Feder auf. Eine aufgezogene Feder entlädt sich als Federstoß.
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
  /** Federspannung 0..1 */
  spring: number;
  prev: number;
  /** nur für Effekte: was in diesem Schritt passiert ist */
  fx: number;
}

export const Fx = { JUMP: 1, LAND: 2, SLIDE: 4, DASH: 8, WALLJUMP: 16, VAULT: 32 } as const;

export const newMove = (x = 0, y = 0, z = 0): MoveState => ({
  x, y, z, vx: 0, vy: 0, vz: 0, grounded: false, crouched: false, sliding: false,
  coyote: 0, jumpBuf: 0, slideCd: 0, dashCd: 0, wallT: 0, wallX: 0, wallZ: 0, wallJumps: 0,
  spring: 0.5, prev: 0, fx: 0,
});

export const heightOf = (s: { crouched: boolean }) => (s.crouched ? HEIGHT_CROUCH : HEIGHT);

const slope = { x: 0, y: 1, z: 0 };

function setSlope(s: Solid | null) {
  slope.x = 0; slope.y = 1; slope.z = 0;
  if (!s || s.ramp === undefined) return;
  const H = s.y1 - s.y0, L = s.ramp < 2 ? s.x1 - s.x0 : s.z1 - s.z0, il = 1 / Math.hypot(H, L);
  slope.y = L * il;
  if (s.ramp === 0) slope.x = -H * il; else if (s.ramp === 1) slope.x = H * il;
  else if (s.ramp === 2) slope.z = -H * il; else slope.z = H * il;
}

export function stepMove(s: MoveState, cmd: Cmd, w: World, speedMul: number) {
  const b = cmd.buttons, pressed = b & ~s.prev;
  s.prev = b; s.fx = 0;
  s.slideCd = Math.max(0, s.slideCd - DT);
  s.dashCd = Math.max(0, s.dashCd - DT);
  s.wallT = Math.max(0, s.wallT - DT);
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

  // Ducken und Rutschen
  let speed = Math.hypot(s.vx, s.vz);
  const wantCrouch = (b & Btn.CROUCH) !== 0;
  if (wantCrouch) {
    s.crouched = true;
    if (s.grounded && !s.sliding && speed > Move.SLIDE_MIN) {
      s.sliding = true;
      if (s.slideCd === 0) {
        const to = Math.max(speed, Math.min(Move.SLIDE_BOOST, speed + 4.5));
        s.vx *= to / speed; s.vz *= to / speed; speed = to;
        s.slideCd = Move.SLIDE_CD;
        s.fx |= Fx.SLIDE;
      }
    }
  } else if (s.crouched && w.free(s.x, s.y, s.z, HEIGHT)) s.crouched = false;
  if (s.sliding && (!wantCrouch || speed < 3.6)) s.sliding = false;

  // Federstoß
  if (pressed & Btn.DASH && s.dashCd === 0 && s.spring >= Move.DASH_COST) {
    let dx = wx, dz = wz;
    if (wl === 0) { dx = -sin; dz = -cos; }
    const along = Math.max(0, s.vx * dx + s.vz * dz);
    const v = Math.max(Move.DASH_SPEED, Math.min(along + 5, 21));
    s.vx = dx * v; s.vz = dz * v;
    s.vy = Math.max(s.vy, s.grounded ? 2.2 : 3.4);
    s.spring -= Move.DASH_COST;
    s.dashCd = Move.DASH_CD;
    s.grounded = false; s.coyote = 0; s.sliding = false;
    s.fx |= Fx.DASH;
  }

  const max = Move.RUN * speedMul * (b & Btn.AIM ? Move.AIM_FACTOR : 1);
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
    if (add > 0) {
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
  if (speed > Move.SOFT_CAP) {
    const k = 1 - (1 - Move.SOFT_CAP / speed) * 3 * DT;
    s.vx *= k; s.vz *= k;
  }

  // Springen. Gedrückt halten reicht zum Weiterhüpfen.
  let jumped = false;
  if ((s.jumpBuf > 0 || (b & Btn.JUMP && s.grounded)) && (s.grounded || s.coyote > 0)) {
    // Rampen geben Höhe mit: die Bewegung den Hang hinauf wird zum Teil in Sprungkraft umgesetzt.
    const climb = s.grounded ? Math.max(0, -(s.vx * slope.x + s.vz * slope.z) / slope.y) : 0;
    s.vy = Move.JUMP + Math.min(5, climb * 0.55);
    s.grounded = false; s.coyote = 0; s.jumpBuf = 0; s.sliding = false;
    s.fx |= Fx.JUMP; jumped = true;
  } else if (s.jumpBuf > 0 && s.wallT > 0 && s.wallJumps < Move.WALLJUMPS) {
    const into = s.vx * s.wallX + s.vz * s.wallZ;
    if (into < 0) { s.vx -= s.wallX * into; s.vz -= s.wallZ * into; }
    s.vx += s.wallX * Move.WALLJUMP_OUT + wx * 1.5; s.vz += s.wallZ * Move.WALLJUMP_OUT + wz * 1.5;
    s.vy = Move.WALLJUMP_UP;
    s.wallJumps++; s.wallT = 0; s.jumpBuf = 0;
    s.fx |= Fx.WALLJUMP; jumped = true;
  }

  if (!s.grounded) s.vy = Math.max(-40, s.vy - Move.GRAVITY * DT);
  else s.vy = 0;

  const wasGrounded = s.grounded, fall = s.vy;
  collide(s, w, wasGrounded, f > 0 || wl > 0, wx, wz);
  if (!wasGrounded && s.grounded && !jumped) {
    s.wallJumps = 0;
    if (fall < -5) s.fx |= Fx.LAND;
  }

  // Schwung zieht die Feder auf
  speed = Math.hypot(s.vx, s.vz);
  s.spring = clamp(s.spring + (0.045 + Math.max(0, speed - Move.RUN) * 0.055) * DT, 0, 1);
}

function collide(s: MoveState, w: World, wasGrounded: boolean, pushing: boolean, wx: number, wz: number) {
  const h = heightOf(s);
  const dist = Math.max(Math.abs(s.vx), Math.abs(s.vy), Math.abs(s.vz)) * DT;
  const n = Math.max(1, Math.ceil(dist / 0.28)), dt = DT / n;
  let grounded = false;
  for (let i = 0; i < n; i++) {
    axis(s, w, 0, s.vx * dt, h, wasGrounded, pushing, wx, wz);
    axis(s, w, 1, s.vz * dt, h, wasGrounded, pushing, wx, wz);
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

function axis(s: MoveState, w: World, ax: 0 | 1, d: number, h: number, wasGrounded: boolean, pushing: boolean, wx: number, wz: number) {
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
      s.fx |= Fx.VAULT;
      return; // Geschwindigkeit in Laufrichtung bleibt erhalten
    }
    if (rise > 0.9) { s.wallT = 0.16; s.wallX = nx; s.wallZ = nz; }
    if (s.vy > 0 && rise <= Move.VAULT && toward > 0.35) return;
  }
  if (ax === 0) s.vx = 0; else s.vz = 0;
}
