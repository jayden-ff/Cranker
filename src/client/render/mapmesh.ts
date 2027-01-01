import * as THREE from 'three';
import { World, type Mat, type Solid } from '../../shared/collision';
import type { MapDef } from '../../shared/maps';
import { rng } from '../../shared/math';
import type { Gfx } from '../settings';
import { drawDecor, glows, PARTY } from './deko';
import { details } from './details';
import { cells, Parts, tight } from './geo';
import { wearMap, wearParts, type Drops, type Mirror } from './realism';
import { DOPPEL } from './spiegel';
import { makeSurface } from './textures';

const HARD: Mat[] = ['blech', 'stahl'];

interface Bucket { p: number[]; n: number[]; u: number[]; c: number[]; e: number[]; i: number[] }

function shade(c: number, f: number) { const k = new THREE.Color(c); k.multiplyScalar(f); return k.getHex(); }

/** Zusätzliche Kanten, Rahmen und Sockel. Nur Optik, die Kollision bleibt der schlichte Quader. */
function trims(s: Solid, snow: boolean): Solid[] {
  if (s.ramp !== undefined || s.clip) return [];
  const w = s.x1 - s.x0, d = s.z1 - s.z0, h = s.y1 - s.y0, out: Solid[] = [];
  const add = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mat: Mat, color: number) => out.push({ x0, y0, z0, x1, y1, z1, mat, color });
  if ((s.mat === 'putz' || s.mat === 'ziegel') && h > 1) {
    const o = 0.07;
    add(s.x0 - o, s.y1 - 0.2, s.z0 - o, s.x1 + o, s.y1 + 0.015, s.z1 + o, 'beton', 0xcdbfa4);
    if (s.y0 >= -0.1) add(s.x0 - 0.05, s.y0, s.z0 - 0.05, s.x1 + 0.05, s.y0 + 0.35, s.z1 + 0.05, 'beton', 0x7f766a);
  } else if ((s.mat === 'blech' || s.mat === 'holz') && h >= 1 && w >= 1 && d >= 1) {
    const t = s.mat === 'blech' ? 0.16 : 0.14, o = 0.045, c = shade(s.color, 0.55), m: Mat = s.mat === 'blech' ? 'stahl' : 'holz';
    for (const x of [s.x0, s.x1]) for (const z of [s.z0, s.z1]) {
      const ax = x === s.x0 ? x - o : x - t, az = z === s.z0 ? z - o : z - t;
      add(ax, s.y0, az, ax + t + o, s.y1 + 0.01, az + t + o, m, c);
    }
    for (const y of [s.y0, s.y1 - t]) {
      const y1 = y + t + (y === s.y0 ? 0 : 0.01);
      for (const z of [s.z0 - o, s.z1 - t]) add(s.x0, y, z, s.x1, y1, z + t + o, m, c);
      for (const x of [s.x0 - o, s.x1 - t]) add(x, y, s.z0, x + t + o, y1, s.z1, m, c);
    }
  } else if (s.mat === 'fels' && h > 2) {
    const r = rng(Math.round(s.x0 * 31 + s.z0 * 17 + 999));
    for (let y = s.y1 - 0.5; y > Math.max(s.y0, s.y1 - 14); y -= 1.4 + r() * r() * 5) {
      const o = 0.04 + r() * 0.2, k = 0.3 + r() * r() * 2.4;
      add(s.x0 - o, y - k, s.z0 - o, s.x1 + o, y, s.z1 + o, 'fels', shade(s.color, 0.85 + r() * 0.3));
    }
  } else if (s.mat === 'stahl' && h < 0.7 && w > 2 && d > 2) {
    const c = shade(s.color, 0.6);
    for (const z of [s.z0 - 0.03, s.z1 - 0.1]) add(s.x0, s.y0 - 0.15, z, s.x1, s.y1 + 0.02, z + 0.13, 'stahl', c);
  }
  // Schneehaube auf allem, was oben offen liegt
  if (snow && s.mat !== 'schnee' && s.mat !== 'eis' && h > 0.35 && s.y1 > 1.25 && w > 1.1 && d > 1.1) add(s.x0 - 0.06, s.y1 - 0.05, s.z0 - 0.06, s.x1 + 0.06, s.y1 + 0.05, s.z1 + 0.06, 'schnee', 0xf2f6fa);
  return out;
}

const dirs: [number, number, number][] = (() => {
  const r = rng(77), l: [number, number, number][] = [];
  for (let i = 0; i < 14; i++) { const u = (i + 0.5) / 14, a = i * 2.399963 + r() * 0.2, s = Math.sqrt(u); l.push([Math.cos(a) * s, Math.sin(a) * s, Math.sqrt(1 - u)]); }
  return l;
})();

/** Umgebungslicht und Sonnenschatten einmal beim Laden in die Ecken backen. Kostet später nichts mehr. */
function bake(w: World, x: number, y: number, z: number, nx: number, ny: number, nz: number, sun: THREE.Vector3): [number, number] {
  const ox = x + nx * 0.06, oy = y + ny * 0.06, oz = z + nz * 0.06;
  // Tangenten
  const tx = Math.abs(ny) > 0.9 ? 1 : 0, ty = Math.abs(ny) > 0.9 ? 0 : 1;
  let ax = ty * nz, ay = -tx * nz, az = tx * ny - ty * nx; const al = Math.hypot(ax, ay, az) || 1; ax /= al; ay /= al; az /= al;
  const bx = ny * az - nz * ay, by = nz * ax - nx * az, bz = nx * ay - ny * ax;
  let open = 0;
  for (const [a, b, c] of dirs) {
    const h = w.ray(ox, oy, oz, ax * a + bx * b + nx * c, ay * a + by * b + ny * c, az * a + bz * b + nz * c, 5);
    open += h.solid ? Math.min(1, h.t / 5) : 1;
  }
  const facing = nx * sun.x + ny * sun.y + nz * sun.z;
  const lit = facing > 0.02 && !w.ray(ox, oy, oz, sun.x, sun.y, sun.z, 90).solid ? 1 : 0;
  return [open / dirs.length, lit];
}

export interface MapMesh { group: THREE.Group; spin: { o: THREE.Object3D; speed: number; axis: 'y' | 'z' }[]; /** Kleinkram: ab der Entfernung r von c unsichtbar */ far: { o: THREE.Object3D; c: THREE.Vector3; r: number }[]; dispose(): void }

export function buildMap(map: MapDef, g: Gfx, aniso: number, noise: THREE.Texture | null, mirror: Mirror | null, drops: Drops | null = null, /** vereinfachte Doppel der Map für Spiegelbilder mitbauen */ doubles = false): MapMesh {
  const real = map.solids.filter((s) => !s.clip), w = new World(real), sun = new THREE.Vector3(...map.look.sun).normalize();
  const buckets = new Map<Mat, Bucket>(), cell = g.textures === 0 && g.shadows === 0 ? 1.6 : 1.25, baked = g.shadows === 0;
  const bucket = (m: Mat) => { let b = buckets.get(m); if (!b) buckets.set(m, (b = { p: [], n: [], u: [], c: [], e: [], i: [] })); return b; };

  const lamps = map.look.lamps ? map.decor.flatMap(glows) : [], warm = [0, 0, 0], power = map.look.lamps ?? 0;
  /** Lampenlicht an einem Punkt, mit der Farbe jeder Lampe. Steckt danach in den Eckfarben und kostet beim Spielen nichts. */
  const lampAt = (x: number, y: number, z: number, n: number[]) => {
    warm[0] = warm[1] = warm[2] = 0;
    for (const { x: a, y: b, z: c, c: col, k: str } of lamps) {
      const dx = a - x, dy = b - y, dz = c - z, q = dx * dx + dy * dy + dz * dz; if (q > 100) continue;
      const l = Math.sqrt(q) || 1, k = Math.max(0, (dx * n[0] + dy * n[1] + dz * n[2]) / l); if (!k) continue;
      if (l > 0.6 && !w.sees(x + n[0] * 0.06, y + n[1] * 0.06, z + n[2] * 0.06, a, b, c)) continue;
      const f = str * power * (0.25 + 0.75 * k) * (1 - l / 10) ** 2 / (1 + q * 0.05); for (let i = 0; i < 3; i++) warm[i] += f * col[i];
    }
  };

  /** Fläche aus Ursprung + zwei Kanten, in Zellen unterteilt. Verdeckte Zellen entfallen. */
  const face = (s: Solid, o: number[], a: number[], b: number[], n: number[], fine: boolean) => {
    const la = Math.hypot(a[0], a[1], a[2]), lb = Math.hypot(b[0], b[1], b[2]);
    if (la < 1e-3 || lb < 1e-3) return;
    const st = fine ? cell : 6, na = Math.max(1, Math.min(60, Math.ceil(la / st))), nb = Math.max(1, Math.min(60, Math.ceil(lb / st)));
    const k = bucket(s.mat), base = k.p.length / 3, tint = new THREE.Color(s.color);
    // Kanten, an denen etwas anliegt, bekommen +50 und damit weder Rundung noch Abrieb
    const off = [0, 0, 0, 0];
    if (noise && fine) for (let e = 0; e < 4; e++) {
      let hit = 0;
      for (const t of [0.1, 0.3, 0.5, 0.7, 0.9]) {
        const u = e === 0 ? -0.03 / la : e === 1 ? 1 + 0.03 / la : t, v = e === 2 ? -0.03 / lb : e === 3 ? 1 + 0.03 / lb : t, p = [0, 1, 2].map((k) => o[k] + a[k] * u + b[k] * v - n[k] * 0.03);
        for (const q of w.near(p[0], p[2], p[0], p[2])) if (q !== s && p[0] > q.x0 && p[0] < q.x1 && p[1] > q.y0 && p[1] < q.y1 && p[2] > q.z0 && p[2] < q.z1) { hit++; break; }
      }
      if (hit > 2) off[e] = 50;
    }
    for (let j = 0; j <= nb; j++) for (let i = 0; i <= na; i++) {
      const u = i / na, v = j / nb, x = o[0] + a[0] * u + b[0] * v, y = o[1] + a[1] * u + b[1] * v, z = o[2] + a[2] * u + b[2] * v;
      k.p.push(x, y, z); k.n.push(n[0], n[1], n[2]);
      if (Math.abs(n[1]) > 0.5) { const along = s.ramp !== undefined && s.ramp >= 2 || (s.ramp === undefined && s.x1 - s.x0 < s.z1 - s.z0); if (along) k.u.push(z / 4, x / 4); else k.u.push(x / 4, z / 4); }
      else k.u.push((Math.abs(n[0]) > 0.5 ? z : x) / 4, y / 4);
      if (noise) k.e.push(u * la + off[0], (1 - u) * la + off[1], v * lb + off[2], (1 - v) * lb + off[3]);
      let l = 1;
      if (fine) { const [ao, lit] = bake(w, x, y, z, n[0], n[1], n[2], sun); l = 0.5 + 0.5 * ao; if (baked) l *= 0.66 + 0.34 * lit; }
      if (lamps.length) lampAt(x, y, z, n);
      k.c.push(tint.r * (l + warm[0]), tint.g * (l + warm[1]), tint.b * (l + warm[2]));
    }
    for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) {
      if (fine) {
        const u = (i + 0.5) / na, v = (j + 0.5) / nb;
        if (buried(w, s, o[0] + a[0] * u + b[0] * v + n[0] * 0.03, o[1] + a[1] * u + b[1] * v + n[1] * 0.03, o[2] + a[2] * u + b[2] * v + n[2] * 0.03, la / na / 2, lb / nb / 2, a, b, la, lb)) continue;
      }
      const q = base + j * (na + 1) + i;
      // Diagonale so legen, dass Schatten nicht ausfransen
      const l00 = k.c[q * 3], l11 = k.c[(q + na + 2) * 3], l10 = k.c[(q + 1) * 3], l01 = k.c[(q + na + 1) * 3];
      if (Math.abs(l00 - l11) < Math.abs(l10 - l01)) k.i.push(q, q + 1, q + na + 2, q, q + na + 2, q + na + 1);
      else k.i.push(q, q + 1, q + na + 1, q + 1, q + na + 2, q + na + 1);
    }
  };

  const solid = (s: Solid, fine: boolean) => {
    const { x0, x1, y0, y1, z0, z1 } = s, X = x1 - x0, Y = y1 - y0, Z = z1 - z0;
    if (s.ramp === undefined) {
      face(s, [x0, y1, z1], [X, 0, 0], [0, 0, -Z], [0, 1, 0], fine);
      if (y0 > 0.3 || !fine || map.look.float) face(s, [x0, y0, z0], [X, 0, 0], [0, 0, Z], [0, -1, 0], fine);
      const yb = fine ? Math.max(y0, map.look.float || map.killY < -5 && y0 < -10 ? y0 : Math.min(y0, 0)) : y0, H = y1 - yb;
      face(s, [x0, yb, z1], [X, 0, 0], [0, H, 0], [0, 0, 1], fine);
      face(s, [x1, yb, z0], [-X, 0, 0], [0, H, 0], [0, 0, -1], fine);
      face(s, [x1, yb, z1], [0, 0, -Z], [0, H, 0], [1, 0, 0], fine);
      face(s, [x0, yb, z0], [0, 0, Z], [0, H, 0], [-1, 0, 0], fine);
      return;
    }
    // Rampe: Deckfläche, Rückwand, zwei Dreiecke
    const L = s.ramp < 2 ? X : Z, il = 1 / Math.hypot(Y, L), up = L * il, k = Y * il;
      if (s.ramp === 0) { face(s, [x0, y0, z1], [X, Y, 0], [0, 0, -Z], [-k, up, 0], fine); face(s, [x1, y0, z1], [0, 0, -Z], [0, Y, 0], [1, 0, 0], fine); }
    if (s.ramp === 1) { face(s, [x0, y1, z1], [X, -Y, 0], [0, 0, -Z], [k, up, 0], fine); face(s, [x0, y0, z0], [0, 0, Z], [0, Y, 0], [-1, 0, 0], fine); }
    if (s.ramp === 2) { face(s, [x0, y1, z1], [X, 0, 0], [0, -Y, -Z], [0, up, -k], fine); face(s, [x0, y0, z1], [X, 0, 0], [0, Y, 0], [0, 0, 1], fine); }
    if (s.ramp === 3) { face(s, [x0, y0, z1], [X, 0, 0], [0, Y, -Z], [0, up, k], fine); face(s, [x1, y0, z0], [-X, 0, 0], [0, Y, 0], [0, 0, -1], fine); }
    const b = bucket(s.mat), c = new THREE.Color(s.color).multiplyScalar(0.72);
    const tri = (p: number[][], n: number[]) => { const q = b.p.length / 3; for (const v of p) { b.p.push(...v); b.n.push(...n); b.u.push((n[0] ? v[2] : v[0]) / 4, v[1] / 4); b.c.push(c.r, c.g, c.b); if (noise) b.e.push(9, 9, 9, 9); } b.i.push(q, q + 1, q + 2); };
    if (s.ramp < 2) {
      const hi = s.ramp === 0 ? x1 : x0, lw = s.ramp === 0 ? x0 : x1, f = s.ramp === 0;
      const A = [lw, y0, z1], B = [hi, y0, z1], C = [hi, y1, z1], D = [lw, y0, z0], E = [hi, y0, z0], F = [hi, y1, z0];
      tri(f ? [A, B, C] : [B, A, C], [0, 0, 1]); tri(f ? [E, D, F] : [D, E, F], [0, 0, -1]);
      if (y0 > 0.3) face(s, [x0, y0, z0], [X, 0, 0], [0, 0, Z], [0, -1, 0], fine);
    } else {
      const hi = s.ramp === 2 ? z1 : z0, lw = s.ramp === 2 ? z0 : z1, f = s.ramp === 2;
      const A = [x0, y0, lw], B = [x0, y0, hi], C = [x0, y1, hi], D = [x1, y0, lw], E = [x1, y0, hi], F = [x1, y1, hi];
      tri(f ? [A, B, C] : [B, A, C], [-1, 0, 0]); tri(f ? [E, D, F] : [D, E, F], [1, 0, 0]);
      if (y0 > 0.3) face(s, [x0, y0, z0], [X, 0, 0], [0, 0, Z], [0, -1, 0], fine);
    }
  };

  for (const s of real) { solid(s, true); if (g.decor) for (const t of trims(s, !!map.look.snow)) solid(t, false); }

  const group = new THREE.Group(), trash: { dispose(): void }[] = [], size = [0, 256, 512, 1024][g.textures];
  const plainOf = new Map<THREE.Material, THREE.Material>();
  const material = (m: Mat): THREE.Material => {
    const surf = size && m !== 'leucht' ? makeSurface(m, size, g.material > 0, aniso) : null;
    if (surf) { trash.push(surf.map); if (surf.normal) trash.push(surf.normal); if (surf.rough) trash.push(surf.rough); }
    const common = { vertexColors: true, map: surf?.map ?? null };
    const hard = HARD.includes(m);
    if (g.material === 0) return new THREE.MeshLambertMaterial(common);
    const std = { ...common, normalMap: surf?.normal ?? null, normalScale: new THREE.Vector2(1, 1).multiplyScalar(m === 'gras' && g.material === 2 ? 0.3 : 0.8), roughnessMap: surf?.rough ?? null, roughness: surf ? 1 : 0.8, metalness: m === 'stahl' ? 0.55 : 0, envMapIntensity: hard ? 1 : 0.55 };
    const mat = g.material === 2 && m === 'blech' ? new THREE.MeshPhysicalMaterial({ ...std, clearcoat: 0.6, clearcoatRoughness: 0.2 }) : new THREE.MeshStandardMaterial(std);
    if (noise) wearMap(mat, m, noise, g.material === 2, map.look.wet?.[m] ?? 0, mirror, g.msaa === 1 ? -0.8 : 0, map.look.clean, g.relief, sun, drops);
    plainOf.set(mat, new THREE.MeshLambertMaterial(common)); return mat;
  };
  const first = g.msaa === 1 ? new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }) : null;
  for (const [m, b] of buckets) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); geo.setIndex(b.i); if (noise) geo.setAttribute('edge', new THREE.Float32BufferAttribute(b.e, 4));
    const mesh = new THREE.Mesh(geo, material(m)); mesh.name = m; mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
    group.add(mesh); trash.push(geo); // Materialien räumt die View weg, sobald die nächste Map ihre Shader hat
    // Erst nur die Tiefe, dann die teure Oberfläche: jeder Punkt der Wand wird genau einmal gerechnet, Verdecktes gar nicht
    // Im Spiegelbild reicht dieselbe Map ohne Relief und Glanz: das ist ein Bruchteil der Arbeit und auf nassem Boden nicht zu unterscheiden
    const lean = doubles && plainOf.get(mesh.material); if (lean) { const d = new THREE.Mesh(geo, lean); d.name = 'doppel'; d.receiveShadow = true; d.matrixAutoUpdate = false; d.layers.set(DOPPEL); group.add(d); } else if (!doubles) plainOf.get(mesh.material)?.dispose();
    if (first) { const d = new THREE.Mesh(geo, first); d.name = 'tiefe-' + m; d.renderOrder = -5; d.matrixAutoUpdate = false; group.add(d); }
  }

  const spin: MapMesh['spin'] = [];
  const plain = g.material === 0 ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.1 });
  if (noise) wearParts(plain as THREE.MeshStandardMaterial, noise, true, false, g.material === 2);
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd890).multiplyScalar(g.bloom ? 3.4 : 1) });
  const shine = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(0xffffff).multiplyScalar(g.bloom ? 2.6 : 1) });
  const deco = new Parts(true), bulbs = new Parts(), bulbs2 = new Parts();
  for (const d of map.decor) {
    const s = d.s ?? 1, c = d.color ?? 0x888888, rot = (d.rot ?? 0) * Math.PI / 2, dark = shade(c, 0.55), h = d.h ?? 1, x = d.x, y = d.y, z = d.z;
    const big = ['sign', 'reaktor', 'windrad', 'wasserfall', 'lok', 'riesenrad', 'zelt', 'wasserturm', 'urwaldbaum'].includes(d.kind);
    if (!g.decor && !big) continue;
    if (drawDecor(d, deco, bulbs2)) continue;
    switch (d.kind) {
      case 'riesenrad': case 'reaktor': case 'windrad': {
        // Dreht sich als Ganzes. Wirft keinen Schatten, der sich bewegen müsste.
        const p = new Parts(), l = new Parts(), o = new THREE.Group(); let at = 0;
        if (d.kind === 'windrad') {
          p.cyl(dark, 0.3, 0.3, 0.9, 0, 0, 0.3, Math.PI / 2, 0, 0, 12); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; p.add(new THREE.BoxGeometry(s, 0.16, 0.12).translate(s / 2, 0, 0), dark, 0, 0, 0, 0, 0, a).add(new THREE.BoxGeometry(s * 0.72, 1.1, 0.04).translate(s * 0.6, 0.5, 0.05), 0xf3ead6, 0, 0, 0, 0, 0, a); for (let k = 0; k < 5; k++) p.add(new THREE.BoxGeometry(0.06, 1.1, 0.09).translate(s * (0.27 + k * 0.165), 0.5, 0.05), dark, 0, 0, 0, 0, 0, a); }
        } else if (d.kind === 'riesenrad') {
          const n = 14; for (const q of [-0.9, 0.9]) { p.add(new THREE.TorusGeometry(s, 0.16, 5, 42), c, 0, 0, q).add(new THREE.TorusGeometry(s * 0.55, 0.09, 4, 28), 0xf3ead6, 0, 0, q); for (let i = 0; i < n; i++) p.add(new THREE.BoxGeometry(s, 0.12, 0.12).translate(s / 2, 0, 0), 0xf3ead6, 0, 0, q, 0, 0, i / n * 6.2832); }
          p.cyl(dark, 0.9, 0.9, 2.6, 0, 0, 0, Math.PI / 2, 0, 0, 16);
          for (let i = 0; i < n; i++) { const a = i / n * 6.2832, X = Math.cos(a) * s, Y = Math.sin(a) * s; p.add(new THREE.SphereGeometry(1, 12, 8), PARTY[i % 5], X, Y, 0).add(new THREE.TorusGeometry(1.01, 0.1, 4, 12), 0xf3ead6, X, Y, 0, Math.PI / 2, 0, 0); for (let k = 0; k < 5; k++) for (const R of [s, s * 0.55]) l.add(new THREE.OctahedronGeometry(0.17), PARTY[(i + k) % 5], Math.cos(a + k / 5 * 6.2832 / n) * R, Math.sin(a + k / 5 * 6.2832 / n) * R, 1.12); for (let k = 1; k < 7; k++) l.add(new THREE.OctahedronGeometry(0.13), 0xfff0c0, Math.cos(a) * s * k / 7, Math.sin(a) * s * k / 7, 1.05); }
          for (const q of [-1.7, 1.7]) for (const k of [-1, 1]) { const H = y + 1, W = s * 0.42; deco.add(new THREE.BoxGeometry(0.5, Math.hypot(H, W), 0.4), 0xdfe3e6, x + k * W / 2, y - H / 2, z + q, 0, 0, k * Math.atan2(W, H)); }
        } else {
          const w = d.w ?? 10; at = Math.PI / 2;
          for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832; p.add(new THREE.BoxGeometry(0.3, 0.22, w * 0.96), i % 2 ? 0xe9edf0 : 0xe2712c, Math.cos(a) * s * 0.86, Math.sin(a) * s * 0.86, 0, 0, 0, a); }
          bulbs2.add(new THREE.CylinderGeometry(s * 0.62, s * 0.62, w * 0.94, 24, 1, true), c, x, y, z, 0, 0, at);
          for (let k = 0; k < 7; k++) deco.add(new THREE.TorusGeometry(s * 0.97, 0.13, 8, 32), k % 3 ? 0x5a636a : 0xe9edf0, x + (k / 6 - 0.5) * w * 0.96, y, z, 0, at, 0);
        }
        for (const [q, m] of [[p, plain], [l, shine]] as const) if (!q.empty) { const geo = tight(q.build()); trash.push(geo); o.add(new THREE.Mesh(geo, m)); }
        const holder = new THREE.Group(); holder.position.set(x, y, z); holder.rotation.y = at || rot; holder.add(o); group.add(holder); spin.push({ o, speed: at ? 0.5 : d.kind === 'windrad' ? 0.35 : 0.07, axis: 'z' });
        break;
      }
      case 'tanne': deco.cyl(0x6a4a30, 0.14 * s, 0.2 * s, h + 0.6 * s, x, y + (h + 0.6 * s) / 2, z); for (let k = 0; k < 4; k++) { const r = (1.55 - k * 0.33) * s, yy = y + h + (0.55 + k * 0.85) * s; deco.add(new THREE.ConeGeometry(r, 1.35 * s, 9), shade(c, 0.8 + k * 0.1), x, yy, z, 0, k * 0.5 + x, 0).add(new THREE.ConeGeometry(r * 0.74, 0.98 * s, 9), 0xeef4f8, x, yy + 0.24 * s, z, 0, k * 0.5 + x, 0); } break;
      case 'gleis': {
        for (const q of [-0.95, 0.95]) deco.box(0x7b868c, h, 0.1, 0.1, x, y + 0.1, z + q);
        for (let k = -h / 2 + 0.6; k < h / 2; k += 1.2) deco.add(new THREE.BoxGeometry(0.36, 0.1, 2.9), shade(c, 0.7), x + k, y + 0.02, z);
        break;
      }
      case 'chimney': deco.cyl(c, s * 0.7, s, h, x, y + h / 2, z).cyl(0xe9dcc0, s * 0.8, s * 0.8, 0.7, x, y + h - 1.6, z).cyl(dark, s * 0.85, s * 0.75, 0.6, x, y + h, z); break;
      case 'tank': deco.cyl(c, s, s, h, x, y + h / 2, z, 0, 0, 0, 20).add(new THREE.SphereGeometry(s, 20, 8, 0, 6.3, 0, 1.57), c, x, y + h, z, 0, 0, 0, 1, 0.4, 1); for (const k of [0.1, 0.5, 0.9]) deco.cyl(dark, s * 1.03, s * 1.03, 0.25, x, y + h * k, z, 0, 0, 0, 20); break;
      case 'pipe': deco.cyl(c, s, s, h, x, y, z, Math.PI / 2, rot - Math.PI / 2, 0); for (const k of [-0.45, 0, 0.45]) deco.cyl(dark, s * 1.35, s * 1.35, 0.18, x, y, z + k * h, Math.PI / 2, 0, 0); break;
      case 'lamp': deco.cyl(0x26343a, 0.06, 0.09, h, x, y + h / 2, z).cyl(0x26343a, 0.08, 0.36, 0.22, x, y + h + 0.24, z); bulbs.add(new THREE.SphereGeometry(0.16, 10, 8), 0xffffff, x, y + h + 0.1, z); break;
      case 'window': {
        const f = Math.sin(rot), co = Math.cos(rot), px = (q: number, o: number) => [x + co * q + f * o, z - f * q + co * o] as const;
        const put = (col: number, ww: number, hh: number, q: number, yy: number, o: number) => { const [a, b] = px(q, o); deco.box(col, ww, hh, 0.08, a, y + yy, b, 0, rot, 0); };
        if (g.time === 'nacht' && Math.sin(x * 12.9 + y * 4.1 + z * 7.7) > -0.2) { const [a, b] = px(0, 0.02); bulbs2.add(new THREE.BoxGeometry(s * 1.5, s * 1.9, 0.08), 0xffb24a, a, y, b, 0, rot, 0); } else put(0x2a4b54, s * 1.5, s * 1.9, 0, 0, 0.02); put(0xe9dcc0, s * 1.7, 0.16, 0, s, 0.07); put(0xe9dcc0, s * 1.8, 0.2, 0, -s, 0.1);
        for (const q of [-0.8, 0, 0.8]) put(0xe9dcc0, 0.1, s * 2, q * s, 0, 0.06); put(0xe9dcc0, s * 1.6, 0.08, 0, 0.2 * s, 0.06); if (d.color !== undefined) for (const q of [-1.28, 1.28]) put(c, s * 0.72, s * 2, q * s, 0, 0.05); break;
      }
      case 'flag': deco.cyl(0x26343a, 0.06, 0.08, h, x, y + h / 2, z).box(c, 1.7, 1, 0.04, x + 0.88, y + h - 0.6, z, 0, 0.2, 0).box(0xf0e6cf, 1.7, 0.25, 0.05, x + 0.88, y + h - 0.6, z, 0, 0.2, 0); break;
      case 'tree': deco.cyl(0x6a4a30, 0.12, 0.2, 1.6 * s, x, y + 0.8 * s, z); for (let k = 0; k < 4; k++) deco.add(new THREE.IcosahedronGeometry((0.95 - k * 0.12) * s, g.material === 2 ? 2 : 0), shade(c, 0.85 + k * 0.1), x + Math.sin(k * 2.2) * 0.5 * s, y + (1.7 + k * 0.42) * s, z + Math.cos(k * 2.2) * 0.5 * s, k, k * 2, 0, 1, 0.75, 1); break;
      case 'crane': {
        for (const k of [-1, 1]) deco.box(c, 0.35, h, 0.35, x + k * 1.2, y - 6.7 + h / 2, z);
        for (let k = 0; k < 6; k++) deco.box(c, 0.16, 3, 0.16, x, y - 5.4 + k * 2.1, z, 0, 0, k % 2 ? 0.95 : -0.95);
        deco.box(c, 0.5, 0.6, 22, x, y - 6.4 + h, z + 2).box(0x24405a, 2.6, 2.2, 2.6, x, y - 8 + h, z - 1).box(0xf0e6cf, 2.7, 0.3, 2.7, x, y - 7 + h, z - 1);
        deco.box(0x26343a, 0.06, 5, 0.06, x, y - 9 + h, z + 9).box(c, 0.8, 0.8, 0.5, x, y - 11.5 + h, z + 9); break;
      }
      case 'ship': {
        const f = d.z < 0 ? 1 : -1;
        deco.box(c, 26, 4, 7, x, y + 1.6, z).add(new THREE.CylinderGeometry(3.5, 3.5, 4, 3), c, x + 13 * f, y + 1.6, z, 0, Math.PI / 2 * f, 0, 1, 1, 1).box(0xf0e6cf, 26.2, 0.5, 7.2, x, y + 3.7, z).box(0x24405a, 26.1, 1, 7.1, x, y + 0.2, z);
        deco.box(0xf0e6cf, 6, 4.5, 5, x - 8 * f, y + 6, z).box(0x24405a, 6.1, 0.8, 5.1, x - 8 * f, y + 7, z).cyl(0xe8b23a, 0.9, 1, 3.5, x - 8 * f, y + 9.6, z).box(0x2d8c86, 7, 3, 5, x + 2 * f, y + 5.3, z).box(0xe8b23a, 6, 3, 5, x + 9 * f, y + 5.3, z); break;
      }
      case 'sign': {
        const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 224; const q = cv.getContext('2d')!;
        q.fillStyle = '#' + c.toString(16).padStart(6, '0'); q.fillRect(0, 0, 1024, 224); q.strokeStyle = '#efe3c8'; q.lineWidth = 10; q.strokeRect(18, 18, 988, 188);
        q.fillStyle = '#efe3c8'; q.font = '118px "Bowlby One", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(d.text ?? '', 512, 120, 920);
        const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
        const mat = map.look.lamps ? new THREE.MeshBasicMaterial({ map: t }) : new THREE.MeshLambertMaterial({ map: t }), geo = new THREE.BoxGeometry(s * 7, s * 1.53, 0.12), mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(x, y, z); mesh.rotation.y = rot; group.add(mesh); trash.push(t, mat, geo); break;
      }
    }
  }
  // Auch von der Deko gibt es ein einfaches Doppel für Spiegelbilder, und zwar ohne die feinen Bauteile
  if (doubles && !deco.empty) { const geo = tight(deco.build()), d = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true })); d.name = 'deko-doppel'; d.receiveShadow = true; d.layers.set(DOPPEL); group.add(d); trash.push(geo); }
  const tiny = new Parts(true), far: MapMesh['far'] = []; if (g.detail) details(map, w, g.detail, deco, tiny);
  for (const [p, m, small] of [[deco, plain, false], [tiny, plain, true], [bulbs, glow, false], [bulbs2, shine, false]] as const) if (!p.empty) for (const geo of m === plain ? cells(p.build(), 20) : [tight(p.build())]) {
    const mesh = new THREE.Mesh(geo, m); mesh.name = m === plain ? 'deko' : 'licht'; mesh.renderOrder = -2; mesh.castShadow = m === plain && !small; mesh.receiveShadow = m === plain; group.add(mesh); trash.push(geo);
    if (small) { geo.computeBoundingSphere(); far.push({ o: mesh, c: geo.boundingSphere!.center, r: geo.boundingSphere!.radius + 20 }); }
  }
  return { group, spin, far, dispose() { for (const t of trash) t.dispose(); } };
}

/** true, wenn die Zelle komplett in einem anderen Körper steckt */
function buried(w: World, self: Solid, x: number, y: number, z: number, ha: number, hb: number, a: number[], b: number[], la: number, lb: number) {
  const inside = (px: number, py: number, pz: number) => {
    for (const o of w.near(px, pz, px, pz)) if (o !== self && o.ramp === undefined && px >= o.x0 - 1e-3 && px <= o.x1 + 1e-3 && py >= o.y0 - 1e-3 && py <= o.y1 + 1e-3 && pz >= o.z0 - 1e-3 && pz <= o.z1 + 1e-3) return true;
    return false;
  };
  for (const [p, q] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) {
    const u = p * ha / la * 0.98, v = q * hb / lb * 0.98;
    if (!inside(x + a[0] * u + b[0] * v, y + a[1] * u + b[1] * v, z + a[2] * u + b[2] * v)) return false;
  }
  return true;
}
