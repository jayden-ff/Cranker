import { EYE, EYE_CROUCH, LEAN_OUT, SERVER_HZ } from '../shared/constants';
import { clamp, lerp, wrapAngle } from '../shared/math';
import type { GameEvent, PlayerInfo, ProjState, RemoteState } from '../shared/protocol';
import { pace, type Clip, type ClipState } from '../shared/replay';

/** Weiche Kurve durch vier Werte: sonst sieht man in der Zeitlupe jeden Schritt des Servers */
const curve = (a: number, b: number, c: number, d: number, t: number) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

/** Spielt eine Aufnahme aus der Sicht des Schützen ab */
export class Reel {
  /** Zeit in Ticks seit dem ersten Bild, Sekunden seit dem Start, gerade gültiges Tempo */
  t = 0; age = 0; rate = 1; done = false; skipped = false;
  info: Map<number, PlayerInfo>;
  /** Auge, Blick und Bewegung des Schützen */
  eye = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }; me: ClipState | null = null; vx = 0; vy = 0; vz = 0; walk = 0; dx = 0; dy = 0;
  private tall = EYE; private next = 0; private gone = new Map<number, number>(); private fresh = true; private spot: { x: number; y: number; z: number } | null = null;

  constructor(readonly clip: Clip) { this.info = new Map(clip.who.map((p) => [p.id, p])); }

  private of(i: number, id: number) { return this.clip.frames[clamp(i, 0, this.clip.frames.length - 1)].players.find((p) => p.id === id); }

  step(dt: number) {
    const c = this.clip, last = c.frames.length - 1;
    this.rate = pace(c.k, c.from + this.t - c.at); this.age += dt; this.t = Math.min(last, this.t + dt * SERVER_HZ * this.rate); if (this.t >= last) this.done = true;
    const i = Math.min(last - 1, Math.floor(this.t)), k = this.t - i, b = this.of(i, c.by), d = this.of(i + 1, c.by), e = this.eye, yaw = e.yaw, pitch = e.pitch; this.dx = this.dy = 0;
    // Schütze nicht mehr da oder selbst raus: von dort, wo er zuletzt war, auf den Getroffenen schauen
    if (!b?.alive || !d) {
      this.me = null; const q = this.list().find((p) => p.id === c.id && p.alive); if (q) this.spot = { x: q.x, y: q.y + 1, z: q.z }; if (this.fresh && b) { e.x = b.x; e.y = b.y + EYE; e.z = b.z; }
      if (this.spot) { const x = this.spot.x - e.x, y = this.spot.y - e.y, z = this.spot.z - e.z, s = this.fresh ? 1 : 1 - Math.exp(-dt * 7); e.yaw += wrapAngle(Math.atan2(-x, -z) - e.yaw) * s; e.pitch += (Math.atan2(y, Math.hypot(x, z)) - e.pitch) * s; } this.fresh = false; return;
    }
    const a = this.of(i - 1, c.by) ?? b, f = this.of(i + 2, c.by) ?? d, jump = Math.hypot(d.x - b.x, d.y - b.y, d.z - b.z) > 3, w = (q: ClipState) => b.yaw + wrapAngle(q.yaw - b.yaw), wd = w(d), g = (n: 'x' | 'y' | 'z' | 'pitch') => (jump ? b[n] : curve(a[n], b[n], d[n], f[n], k));
    const lean = lerp(b.lean, d.lean, k); this.me = b; e.yaw = curve(w(a), b.yaw, wd, wd + wrapAngle(f.yaw - d.yaw), k); e.pitch = clamp(g('pitch'), -1.55, 1.55);
    this.tall += ((b.crouched ? EYE_CROUCH : EYE) - this.tall) * (this.fresh ? 1 : 1 - Math.exp(-dt * this.rate * 15));
    e.x = g('x') + Math.cos(e.yaw) * lean * LEAN_OUT; e.y = g('y') + this.tall - Math.abs(lean) * 0.1; e.z = g('z') - Math.sin(e.yaw) * lean * LEAN_OUT;
    const s = jump ? 0 : SERVER_HZ; this.vx = (d.x - b.x) * s; this.vy = (d.y - b.y) * s; this.vz = (d.z - b.z) * s; if (b.grounded && !b.sliding) this.walk += Math.hypot(this.vx, this.vz) * dt * this.rate / 2.4;
    if (!this.fresh) { this.dx = -wrapAngle(e.yaw - yaw) / 0.0022; this.dy = -(e.pitch - pitch) / 0.0022; } this.fresh = false;
  }

  /** Alle anderen, so verspätet, wie der Schütze sie gesehen hat */
  list(): RemoteState[] {
    const c = this.clip, at = Math.max(0, this.t - c.lag), i = Math.min(c.frames.length - 1, Math.floor(at)), k = at - i, next = c.frames[Math.min(i + 1, c.frames.length - 1)].players, out: RemoteState[] = [];
    for (const a of c.frames[i].players) {
      if (a.id === c.by && this.me) continue; const g = this.gone.get(a.id); if (g !== undefined && at <= g) { out.push({ ...a, alive: false }); continue; }
      const b = next.find((p) => p.id === a.id); if (!b?.alive || !a.alive || Math.hypot(b.x - a.x, b.z - a.z) > 4) { out.push(a); continue; }
      out.push({ ...a, x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k), yaw: a.yaw + wrapAngle(b.yaw - a.yaw) * k, pitch: lerp(a.pitch, b.pitch, k), lean: lerp(a.lean, b.lean, k) });
    }
    return out;
  }
  proj(): ProjState[] {
    const c = this.clip, at = Math.max(0, this.t - c.lag), i = Math.min(c.frames.length - 1, Math.floor(at)), k = at - i, next = c.frames[Math.min(i + 1, c.frames.length - 1)].proj;
    return c.frames[i].proj.map((a) => { const b = next.find((p) => p.id === a.id && p.w === a.w); return b ? { ...a, x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k) } : a; });
  }
  /** Was seit dem letzten Aufruf passiert ist */
  due(): GameEvent[] {
    const l = this.clip.ev, now = this.clip.from + this.t, out: GameEvent[] = [];
    while (this.next < l.length && l[this.next][0] <= now) { const [t, e] = l[this.next++]; if (e.e === 'kill') this.gone.set(e.id, t - this.clip.from); out.push(e); }
    return out;
  }
  /** Sekunden nach dem Abschuss, für Lava und Kreis */
  get late() { return (this.clip.from + this.t - this.clip.at) / SERVER_HZ; }
}
