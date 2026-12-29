import * as THREE from 'three';

const tmp = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();

/** Sammelt viele kleine Formen in einer Geometrie mit Farbe pro Ecke. So bleibt alles bei wenigen Draw-Calls. */
export class Parts {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private uv: number[] = [];

  add(g: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const s = g.index ? g.toNonIndexed() : g;
    s.applyMatrix4(tmp.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
    const p = s.getAttribute('position'), n = s.getAttribute('normal'), c = new THREE.Color(color);
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i)); this.nor.push(n.getX(i), n.getY(i), n.getZ(i)); this.col.push(c.r, c.g, c.b);
      // einfache Weltprojektion für Texturen
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      if (ay > ax && ay > az) this.uv.push(p.getX(i) / 4, p.getZ(i) / 4); else if (ax > az) this.uv.push(p.getZ(i) / 4, p.getY(i) / 4); else this.uv.push(p.getX(i) / 4, p.getY(i) / 4);
    }
    g.dispose(); if (s !== g) s.dispose();
    return this;
  }
  box(color: number, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz); }
  cyl(color: number, r0: number, r1: number, h: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, seg = 12) { return this.add(new THREE.CylinderGeometry(r0, r1, h, seg), color, x, y, z, rx, ry, rz); }
  get empty() { return this.pos.length === 0; }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    return g;
  }
}

export function gearShape(r: number, teeth: number, depth: number): THREE.BufferGeometry {
  const s = new THREE.Shape(), n = teeth * 4;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2, k = i % 4, rr = k === 1 || k === 2 ? r : r * 0.84;
    if (i === 0) s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  const holes = 5;
  for (let i = 0; i < holes; i++) {
    const a = (i / holes) * Math.PI * 2, h = new THREE.Path();
    h.absarc(Math.cos(a) * r * 0.48, Math.sin(a) * r * 0.48, r * 0.19, 0, Math.PI * 2, true);
    s.holes.push(h);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 8 });
  g.translate(0, 0, -depth / 2);
  return g;
}
