import { DT, HALF_W, HEIGHT } from './constants';
import type { Solid, World } from './collision';
import { newMove, stepMove } from './movement';

/** Wegenetz für Bots. Wird beim Laden aus der Map-Geometrie berechnet, nichts von Hand gesetzt. */
export interface NavNode { x: number; y: number; z: number; links: { to: number; cost: number; jump: boolean; /** durchgehender Boden, auch für Räder */ walk?: boolean; /** Flug von einem Sprungfeld */ fly?: boolean }[] }

const GRID = 1.5;
/** Fertige Netze, hängen an der Liste der Körper ihrer Map */
const BUILT = new WeakMap<Solid[], { pads: boolean; nodes: NavNode[]; cols: Map<number, number[]>; main: number[] }>();

export class Nav {
  nodes: NavNode[] = [];
  /** Knoten, die untereinander alle erreichbar sind */
  main: number[] = [];
  /** Knoten, auf denen gerade eine geschlossene Tür steht */
  shut!: Uint8Array;
  private cols = new Map<number, number[]>();
  private g!: Float32Array; private from!: Int32Array; private seen!: Int32Array; private run = 0;

  /** pads: Sprungfelder als Wege benutzen. Dafür muss jeder Flug auf festem Boden enden */
  constructor(private w: World, killY: number, pads = false) {
    // Dieselbe Map noch einmal (nächste Runde, anderer Raum): das fertige Netz übernehmen. Es ändert sich nach dem Bauen nie, Türen stehen extra in `shut`
    const old = BUILT.get(w.solids); if (old && old.pads === pads) { this.nodes = old.nodes; this.cols = old.cols; this.main = old.main; this.ready(); return; }
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const s of w.solids) { x0 = Math.min(x0, s.x0); x1 = Math.max(x1, s.x1); z0 = Math.min(z0, s.z0); z1 = Math.max(z1, s.z1); }
    // Hinter dem Spielfeldrand kommt niemand hin, auch nicht oben auf der Mauer
    x0 = Math.max(x0, HALF_W - w.limX); x1 = Math.min(x1, w.limX - HALF_W); z0 = Math.max(z0, HALF_W - w.limZ); z1 = Math.min(z1, w.limZ - HALF_W);
    const ax = Math.ceil(x0 / GRID), bx = Math.floor(x1 / GRID), az = Math.ceil(z0 / GRID), bz = Math.floor(z1 / GRID);
    for (let i = ax; i <= bx; i++) for (let j = az; j <= bz; j++) {
      const x = i * GRID, z = j * GRID, list: number[] = [];
      let y = 30;
      for (let k = 0; k < 6; k++) {
        const f = w.floor(x, y, z);
        if (f === -Infinity || f < killY + 1) break;
        // oberhalb von 7 m (Mauerkronen, Felswände) sollen Bots nicht herumlaufen
        // Zierleisten an der Außenmauer sind kein Weg: da fänden nur die Zehenspitzen Halt
        const trim = f > 2 && (Math.abs(x) > w.limX - 1.2 || Math.abs(z) > w.limZ - 1.2) && w.floor(x, f + 0.01, z, 0.37) < f - 0.6;
        if (f < 7 && !trim && w.free(x, f + 0.01, z, HEIGHT)) { list.push(this.nodes.length); this.nodes.push({ x, y: f, z, links: [] }); }
        y = f - 0.3;
      }
      this.cols.set(this.key(i, j), list);
    }
    for (let i = ax; i <= bx; i++) for (let j = az; j <= bz; j++) {
      for (const a of this.cols.get(this.key(i, j))!) {
        for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
          if (!di && !dj) continue;
          for (const b of this.cols.get(this.key(i + di, j + dj)) ?? []) this.link(a, b);
        }
      }
    }
    if (pads) for (const s of w.solids) if (s.pad) this.flight(s, killY);
    this.ready(); this.main = this.biggestComponent(); BUILT.set(w.solids, { pads, nodes: this.nodes, cols: this.cols, main: this.main });
  }
  private ready() { const n = this.nodes.length; this.g = new Float32Array(n); this.from = new Int32Array(n); this.seen = new Int32Array(n); this.shut = new Uint8Array(n); }

  /** Rechnet den Flug von einem Sprungfeld aus. Von dort führt dann nur noch ein Weg weg: in die Luft */
  private flight(s: Solid, killY: number) {
    const x = (s.x0 + s.x1) / 2, z = (s.z0 + s.z1) / 2, m = newMove(x, s.y1, z); m.grounded = true; let n = 0;
    do { stepMove(m, { seq: 0, buttons: 0, yaw: 0, pitch: 0, slot: 0, viewTick: 0 }, this.w, 1); n++; } while (!m.grounded && m.y > killY && n < 360);
    const to = m.grounded ? this.nearest(m.x, m.y, m.z) : -1; if (to < 0) return;
    for (let i = Math.ceil((s.x0 - 0.3) / GRID); i * GRID < s.x1 + 0.3; i++) for (let j = Math.ceil((s.z0 - 0.3) / GRID); j * GRID < s.z1 + 0.3; j++) for (const a of this.cols.get(this.key(i, j)) ?? []) if (Math.abs(this.nodes[a].y - s.y1) < 0.2) this.nodes[a].links = [{ to, cost: n * DT * 8, jump: false, fly: true }];
  }

  /** Geschlossene Türen sperren die Knoten, auf denen sie stehen. Türen liegen auf dem Raster, vorbei kommt man also nicht */
  close(l: Solid[]) { this.nodes.forEach((n, i) => { this.shut[i] = l.some((s) => this.w.hits(s, n.x, n.y + 0.01, n.z, HEIGHT)) ? 1 : 0; }); }

  private key(i: number, j: number) { return (i + 500) * 1000 + j + 500; }

  private link(ia: number, ib: number) {
    const a = this.nodes[ia], b = this.nodes[ib], w = this.w, dy = b.y - a.y;
    if (dy > 1.35 && dy > GRID * 1.2 || dy < -7) return;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    // durchgehender Boden?
    let walk = true, prev = a.y;
    for (let k = 1; k <= 6; k++) {
      const t = k / 6, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
      const f = w.floor(x, prev + 0.55, z);
      if (prev - f > 0.55 || !w.free(x, f + 0.01, z, HEIGHT)) { walk = false; break; }
      prev = f;
    }
    if (walk && Math.abs(prev - b.y) < 0.3) { a.links.push({ to: ib, cost: len + Math.abs(dy) * 0.5, jump: false, walk: true }); return; }
    if (dy > 1.3) return;
    const top = Math.max(a.y, b.y) + 0.05;
    if (!w.free(a.x, top, a.z, HEIGHT)) return;
    for (let k = 1; k <= 4; k++) if (!w.free(a.x + (b.x - a.x) * k / 4, top, a.z + (b.z - a.z) * k / 4, HEIGHT)) return;
    // Runter geht es nur, wenn dort nicht noch ein Boden dazwischen liegt
    if (dy < 0 && w.floor(b.x, top, b.z) > b.y + 0.3) return;
    a.links.push({ to: ib, cost: len + (dy > 0 ? 2 : 0.6), jump: dy > 0.5 });
  }

  /** Von einem Startknoten aus alles, was hin und zurück erreichbar ist. */
  private biggestComponent(): number[] {
    const n = this.nodes.length, back: number[][] = Array.from({ length: n }, () => []);
    this.nodes.forEach((a, i) => a.links.forEach((l) => back[l.to].push(i)));
    const flood = (s: number, next: (i: number) => Iterable<number>) => {
      const seen = new Uint8Array(n); seen[s] = 1; const st = [s];
      while (st.length) for (const t of next(st.pop()!)) if (!seen[t]) { seen[t] = 1; st.push(t); }
      return seen;
    };
    const tried = new Uint8Array(n); let best: number[] = [];
    for (let i = 0; i < n; i++) if (!tried[i]) {
      const f = flood(i, (q) => this.nodes[q].links.map((l) => l.to)), b = flood(i, (q) => back[q]);
      const c: number[] = [];
      for (let k = 0; k < n; k++) if (f[k] && b[k]) { c.push(k); tried[k] = 1; }
      if (c.length > best.length) best = c;
      if (best.length > n / 2) break;
    }
    return best;
  }

  nearest(x: number, y: number, z: number): number {
    let best = -1, bd = Infinity;
    const i = Math.round(x / GRID), j = Math.round(z / GRID);
    // Steht der nächste Knoten eine Etage höher, lieber noch einen Ring weiter suchen, sonst läuft man gegen die Wand darunter
    for (let r = 0; r <= 3 && (best < 0 || bd > 2.5); r++) for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) {
      for (const n of this.cols.get(this.key(i + di, j + dj)) ?? []) {
        if (this.shut?.[n]) continue; const q = this.nodes[n], dy = q.y - y;
        const d = Math.hypot(q.x - x, q.z - z) + (dy > 0.6 ? dy * 4 : -dy * 1.5);
        if (d < bd) { bd = d; best = n; }
      }
    }
    return best;
  }

  /** A* mit Binärheap. Gibt Knoten vom Start bis zum Ziel zurück. */
  path(a: number, b: number): number[] | null {
    if (a < 0 || b < 0) return null;
    const run = ++this.run, goal = this.nodes[b];
    const heap: [number, number][] = [[0, a]];
    this.g[a] = 0; this.from[a] = -1; this.seen[a] = run;
    while (heap.length) {
      const [f, c] = pop(heap);
      if (c === b) { const out: number[] = []; for (let k = b; k >= 0; k = this.from[k]) out.push(k); return out.reverse(); }
      const nc = this.nodes[c];
      if (f - Math.hypot(nc.x - goal.x, nc.y - goal.y, nc.z - goal.z) > this.g[c] + 1e-3) continue;
      for (const l of nc.links) {
        if (this.shut[l.to]) continue; const g = this.g[c] + l.cost;
        if (this.seen[l.to] === run && g >= this.g[l.to]) continue;
        this.seen[l.to] = run; this.g[l.to] = g; this.from[l.to] = c;
        const q = this.nodes[l.to];
        push(heap, [g + Math.hypot(q.x - goal.x, q.y - goal.y, q.z - goal.z), l.to]);
      }
    }
    return null;
  }
}

function push(h: [number, number][], v: [number, number]) {
  let i = h.length; h.push(v);
  while (i > 0) { const p = (i - 1) >> 1; if (h[p][0] <= v[0]) break; h[i] = h[p]; i = p; }
  h[i] = v;
}
function pop(h: [number, number][]) {
  const r = h[0], v = h.pop()!;
  if (h.length) {
    let i = 0;
    for (;;) {
      let c = i * 2 + 1; if (c >= h.length) break;
      if (c + 1 < h.length && h[c + 1][0] < h[c][0]) c++;
      if (h[c][0] >= v[0]) break;
      h[i] = h[c]; i = c;
    }
    h[i] = v;
  }
  return r;
}
