import { HALF_W } from './constants';

/** Material-Namen steuern nur die Optik, nicht die Physik. */
export type Mat =
  | 'putz' | 'ziegel' | 'beton' | 'blech' | 'stahl' | 'holz'
  | 'pflaster' | 'sand' | 'fels' | 'gras' | 'leucht' | 'schnee' | 'eis' | 'kachel' | 'platte';

/** 0: +x, 1: -x, 2: +z, 3: -z (Richtung, in die die Rampe ansteigt) */
export type RampDir = 0 | 1 | 2 | 3;

export interface Solid {
  x0: number; y0: number; z0: number;
  x1: number; y1: number; z1: number;
  mat: Mat;
  color: number;
  ramp?: RampDir;
  /** unsichtbar, nur Kollision */
  clip?: boolean;
  /** Sprungfeld: wer darauf tritt, fliegt mit diesem Tempo los */
  pad?: [number, number, number];
  mark?: number;
}

export interface RayHit { t: number; nx: number; ny: number; nz: number; solid: Solid | null }

const CELL = 4;
const EPS = 1e-4;

/** Oberkante einer Rampe an der Stelle, an der die Spielerbox am höchsten steht. */
export function rampTop(s: Solid, x: number, z: number, hw: number): number {
  let t: number;
  switch (s.ramp) {
    case 0: t = (x + hw - s.x0) / (s.x1 - s.x0); break;
    case 1: t = (s.x1 - (x - hw)) / (s.x1 - s.x0); break;
    case 2: t = (z + hw - s.z0) / (s.z1 - s.z0); break;
    case 3: t = (s.z1 - (z - hw)) / (s.z1 - s.z0); break;
    default: return s.y1;
  }
  return s.y0 + Math.min(1, Math.max(0, t)) * (s.y1 - s.y0);
}

export class World {
  readonly solids: Solid[];
  private cells: Solid[][] = [];
  private gx0 = 0; private gz0 = 0; private nx = 0; private nz = 0;
  private stamp = 0;
  private found: Solid[] = [];
  private hit: RayHit = { t: 0, nx: 0, ny: 0, nz: 0, solid: null };

  /** limX, limZ: halbe Größe des Spielfelds um den Nullpunkt, dahinter ist für Figuren Schluss */
  constructor(solids: Solid[], readonly limX = Infinity, readonly limZ = Infinity) {
    this.solids = solids;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const s of solids) {
      x0 = Math.min(x0, s.x0); z0 = Math.min(z0, s.z0);
      x1 = Math.max(x1, s.x1); z1 = Math.max(z1, s.z1);
      s.mark = 0;
    }
    this.gx0 = Math.floor(x0 / CELL); this.gz0 = Math.floor(z0 / CELL);
    this.nx = Math.floor(x1 / CELL) - this.gx0 + 1;
    this.nz = Math.floor(z1 / CELL) - this.gz0 + 1;
    for (let i = 0; i < this.nx * this.nz; i++) this.cells.push([]);
    for (const s of solids) this.at(s, (c) => c.push(s));
  }
  private at(s: Solid, f: (cell: Solid[]) => void) {
    const ax = Math.floor(s.x0 / CELL) - this.gx0, bx = Math.floor(s.x1 / CELL) - this.gx0;
    const az = Math.floor(s.z0 / CELL) - this.gz0, bz = Math.floor(s.z1 / CELL) - this.gz0;
    for (let z = az; z <= bz; z++) for (let x = ax; x <= bx; x++) f(this.cells[z * this.nx + x]);
  }

  private gates: Solid[] = [];
  /** Genau diese Türen sind zu, alle vorherigen weg. Gehören nur zu dieser Welt und stehen nicht in `solids`. Müssen innerhalb der Map liegen */
  close(l: Solid[]) { for (const s of this.gates) this.at(s, (c) => { c.splice(c.indexOf(s), 1); }); this.gates = l; for (const s of l) { s.mark = 0; this.at(s, (c) => c.push(s)); } }

  /** Alle Körper in der Nähe. Das Array wird wiederverwendet, also nicht behalten. */
  near(x0: number, z0: number, x1: number, z1: number): Solid[] {
    const out = this.found; out.length = 0;
    const m = ++this.stamp;
    const ax = Math.max(0, Math.floor(x0 / CELL) - this.gx0), bx = Math.min(this.nx - 1, Math.floor(x1 / CELL) - this.gx0);
    const az = Math.max(0, Math.floor(z0 / CELL) - this.gz0), bz = Math.min(this.nz - 1, Math.floor(z1 / CELL) - this.gz0);
    for (let z = az; z <= bz; z++) for (let x = ax; x <= bx; x++) {
      const c = this.cells[z * this.nx + x];
      for (let i = 0; i < c.length; i++) if (c[i].mark !== m) { c[i].mark = m; out.push(c[i]); }
    }
    return out;
  }

  hits(s: Solid, x: number, y: number, z: number, h: number, hw = HALF_W): boolean {
    if (x + hw <= s.x0 + EPS || x - hw >= s.x1 - EPS) return false;
    if (z + hw <= s.z0 + EPS || z - hw >= s.z1 - EPS) return false;
    if (y + h <= s.y0 + EPS) return false;
    const top = s.ramp === undefined ? s.y1 : rampTop(s, x, z, hw);
    return y < top - EPS;
  }

  free(x: number, y: number, z: number, h: number, hw = HALF_W): boolean {
    const c = this.near(x - hw, z - hw, x + hw, z + hw);
    for (let i = 0; i < c.length; i++) if (this.hits(c[i], x, y, z, h, hw)) return false;
    return true;
  }

  /** Höchste Standfläche unter (x, y, z), oder -Infinity. */
  floor(x: number, y: number, z: number, hw = HALF_W): number {
    const c = this.near(x - hw, z - hw, x + hw, z + hw);
    let best = -Infinity;
    for (let i = 0; i < c.length; i++) {
      const s = c[i];
      if (x + hw <= s.x0 + EPS || x - hw >= s.x1 - EPS || z + hw <= s.z0 + EPS || z - hw >= s.z1 - EPS) continue;
      const top = s.ramp === undefined ? s.y1 : rampTop(s, x, z, hw);
      if (top <= y + EPS && top > best) best = top;
    }
    return best;
  }

  /** Strahl gegen die Welt. Richtung muss normiert sein. Ergebnis-Objekt wird wiederverwendet. */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): RayHit {
    const h = this.hit; h.t = max; h.solid = null;
    const m = ++this.stamp;
    let cx = Math.floor(ox / CELL), cz = Math.floor(oz / CELL);
    const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    const tdx = dx !== 0 ? CELL / Math.abs(dx) : Infinity, tdz = dz !== 0 ? CELL / Math.abs(dz) : Infinity;
    let tx = dx !== 0 ? ((dx > 0 ? (cx + 1) * CELL : cx * CELL) - ox) / dx : Infinity;
    let tz = dz !== 0 ? ((dz > 0 ? (cz + 1) * CELL : cz * CELL) - oz) / dz : Infinity;
    let t = 0;
    for (let guard = 0; guard < 256 && t <= h.t; guard++) {
      const ix = cx - this.gx0, iz = cz - this.gz0;
      if (ix >= 0 && iz >= 0 && ix < this.nx && iz < this.nz) {
        const c = this.cells[iz * this.nx + ix];
        for (let i = 0; i < c.length; i++) if (c[i].mark !== m) { c[i].mark = m; this.raySolid(c[i], ox, oy, oz, dx, dy, dz, h); }
      } else if ((ix < 0 && sx < 0) || (ix >= this.nx && sx > 0) || (iz < 0 && sz < 0) || (iz >= this.nz && sz > 0)) break;
      if (tx < tz) { t = tx; tx += tdx; cx += sx; } else { t = tz; tz += tdz; cz += sz; }
    }
    return h;
  }

  private raySolid(s: Solid, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, h: RayHit) {
    let t0 = 0, t1 = h.t, nx = 0, ny = 0, nz = 0;
    // Quader
    if (dx !== 0) {
      let a = (s.x0 - ox) / dx, b = (s.x1 - ox) / dx; if (a > b) { const q = a; a = b; b = q; }
      if (a > t0) { t0 = a; nx = -Math.sign(dx); ny = 0; nz = 0; } if (b < t1) t1 = b;
    } else if (ox < s.x0 || ox > s.x1) return;
    if (dy !== 0) {
      let a = (s.y0 - oy) / dy, b = (s.y1 - oy) / dy; if (a > b) { const q = a; a = b; b = q; }
      if (a > t0) { t0 = a; nx = 0; ny = -Math.sign(dy); nz = 0; } if (b < t1) t1 = b;
    } else if (oy < s.y0 || oy > s.y1) return;
    if (dz !== 0) {
      let a = (s.z0 - oz) / dz, b = (s.z1 - oz) / dz; if (a > b) { const q = a; a = b; b = q; }
      if (a > t0) { t0 = a; nx = 0; ny = 0; nz = -Math.sign(dz); } if (b < t1) t1 = b;
    } else if (oz < s.z0 || oz > s.z1) return;
    if (t0 > t1) return;
    if (s.ramp !== undefined) {
      const H = s.y1 - s.y0, L = s.ramp < 2 ? s.x1 - s.x0 : s.z1 - s.z0;
      const il = 1 / Math.hypot(H, L);
      const px = s.ramp === 0 ? -H * il : s.ramp === 1 ? H * il : 0;
      const pz = s.ramp === 2 ? -H * il : s.ramp === 3 ? H * il : 0;
      const py = L * il;
      // Punkt auf der unteren Kante
      const qx = s.ramp === 0 ? s.x0 : s.x1, qz = s.ramp === 2 ? s.z0 : s.z1;
      const dist = (ox - qx) * px + (oy - s.y0) * py + (oz - qz) * pz;
      const den = dx * px + dy * py + dz * pz;
      if (den < 0) { const a = -dist / den; if (a > t0) { t0 = a; nx = px; ny = py; nz = pz; } }
      else if (den > 0) { const b = -dist / den; if (b < t1) t1 = b; }
      else if (dist > 0) return;
      if (t0 > t1) return;
    }
    if (t0 < h.t) { h.t = t0; h.nx = nx; h.ny = ny; h.nz = nz; h.solid = s; }
  }

  sees(ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
    const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz);
    if (l < 1e-3) return true;
    return this.ray(ax, ay, az, dx / l, dy / l, dz / l, l).solid === null;
  }
}
