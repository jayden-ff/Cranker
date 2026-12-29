import * as THREE from 'three';

const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 0, 1), c = new THREE.Color();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; w: number; life: number; max: number; size: number; g: number }

/** Alle Partikel liegen in zwei Instanz-Meshes: zwei Draw-Calls, egal wie viel los ist. */
export class Effects {
  group = new THREE.Group();
  private bits: THREE.InstancedMesh; private data: Bit[]; private head = 0; private active = 0;
  private trace: THREE.InstancedMesh; private tr: { a: THREE.Vector3; b: THREE.Vector3; t: number; w: number }[] = []; private th = 0;
  private booms: { mesh: THREE.Mesh; t: number; r: number }[] = []; private balls: THREE.Mesh[] = [];
  private ballGeo = new THREE.SphereGeometry(0.14, 8, 6); private ballMats: THREE.MeshBasicMaterial[];

  constructor(private level: 0 | 1 | 2, glow: boolean, private floor: (x: number, y: number, z: number) => number) {
    const n = [90, 320, 900][level];
    this.data = Array.from({ length: n }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, w: 0, life: 0, max: 1, size: 0, g: 0 }));
    this.bits = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), n);
    const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
    this.trace = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd27a).multiplyScalar(glow ? 2.2 : 1), ...add }), 64);
    for (let i = 0; i < n; i++) { this.bits.setMatrixAt(i, ZERO); this.bits.setColorAt(i, c.set(0xffffff)); }
    for (let i = 0; i < 64; i++) { this.trace.setMatrixAt(i, ZERO); this.tr.push({ a: new THREE.Vector3(), b: new THREE.Vector3(), t: 0, w: 0 }); }
    this.bits.frustumCulled = this.trace.frustumCulled = false;
    for (let i = 0; i < 6; i++) { const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb35a).multiplyScalar(glow ? 2 : 1), ...add })); mesh.visible = false; this.booms.push({ mesh, t: 0, r: 3 }); this.group.add(mesh); }
    this.ballMats = [0xffa040, 0x59d0d6, 0xf1e4c4, 0xe8573d].map((k, i) => new THREE.MeshBasicMaterial({ color: new THREE.Color(k).multiplyScalar(glow && i === 0 ? 2.4 : 1) }));
    this.group.add(this.bits, this.trace);
  }

  burst(x: number, y: number, z: number, n: number, color: number, speed: number, size: number, life: number, nx = 0, ny = 0.4, nz = 0, g = 16) {
    n = Math.ceil(n * [0.35, 0.7, 1.4][this.level]);
    for (let i = 0; i < n; i++) {
      const k = this.head; this.head = (this.head + 1) % this.data.length; const d = this.data[k];
      d.x = x; d.y = y; d.z = z; d.vx = (Math.random() - 0.5 + nx * 0.6) * 2 * speed; d.vy = (Math.random() - 0.3 + ny * 0.5) * 1.6 * speed; d.vz = (Math.random() - 0.5 + nz * 0.6) * 2 * speed;
      d.r = Math.random() * 6; d.w = (Math.random() - 0.5) * 16; d.max = d.life = life * (0.5 + Math.random()); d.size = size * (0.5 + Math.random()); d.g = g;
      this.bits.setColorAt(k, c.set(color).multiplyScalar(0.75 + Math.random() * 0.5));
    }
    this.bits.instanceColor!.needsUpdate = true; this.active = 1;
  }
  tracer(ax: number, ay: number, az: number, bx: number, by: number, bz: number, w = 0.02) { const t = this.tr[this.th]; this.th = (this.th + 1) % 64; t.a.set(ax, ay, az); t.b.set(bx, by, bz); t.t = 0.09; t.w = w; }
  boom(x: number, y: number, z: number, r = 3.4) {
    if (r === 0) { this.burst(x, y, z, 9, 0x8fe3e6, 3, 0.05, 0.5); return; }
    const b = this.booms.reduce((p, o) => (o.t < p.t ? o : p)); b.t = 0.28; b.r = r; b.mesh.position.set(x, y, z); b.mesh.visible = true;
    this.burst(x, y, z, 26, 0xf2b04a, 6, 0.12, 0.7); this.burst(x, y, z, 18, 0x4a4540, 3.5, 0.26, 1.1, 0, 1, 0, 2);
  }
  projectiles(l: { w: number; x: number; y: number; z: number }[]) {
    while (this.balls.length < l.length) { const b = new THREE.Mesh(this.ballGeo, this.ballMats[0]); this.balls.push(b); this.group.add(b); }
    this.balls.forEach((b, i) => { b.visible = i < l.length; if (b.visible) { const k = l[i].w === 11 ? 1 : l[i].w === 12 ? 2 : l[i].w === 18 ? 3 : 0; b.material = this.ballMats[k]; b.scale.setScalar([1, 0.6, 1.5, 1.3][k]); b.position.set(l[i].x, l[i].y, l[i].z); if (k !== 1 && Math.random() < 0.6) this.burst(l[i].x, l[i].y, l[i].z, 1, 0xd8cdb8, 0.4, 0.09, 0.4, 0, 0, 0, 0); } });
  }
  update(dt: number) {
    if (this.active) {
      let any = 0;
      for (let i = 0; i < this.data.length; i++) {
        const d = this.data[i]; if (d.life <= 0) continue; any = 1;
        d.life -= dt; if (d.life <= 0) { this.bits.setMatrixAt(i, ZERO); continue; }
        d.vy -= d.g * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.r += d.w * dt;
        if (this.level > 0 && d.vy < 0 && d.g > 5) { const f = this.floor(d.x, d.y + 0.4, d.z); if (d.y < f + 0.03) { d.y = f + 0.03; d.vy *= -0.35; d.vx *= 0.6; d.vz *= 0.6; d.w *= 0.5; } }
        const k = d.size * Math.min(1, d.life / d.max * 2);
        this.bits.setMatrixAt(i, m.compose(v.set(d.x, d.y, d.z), q.set(Math.sin(d.r / 2) * 0.7, Math.sin(d.r / 2) * 0.7, 0, Math.cos(d.r / 2)), s.setScalar(k)));
      }
      this.bits.instanceMatrix.needsUpdate = true; this.active = any;
    }
    let moved = false;
    this.tr.forEach((t, i) => {
      if (t.t <= 0) return; moved = true; t.t -= dt;
      if (t.t <= 0) { this.trace.setMatrixAt(i, ZERO); return; }
      const f = 1 - t.t / 0.09, len = t.a.distanceTo(t.b), l = Math.min(len, 14) * (1 - f * 0.4), p = Math.max(l / 2, (len - l / 2) * Math.min(1, f * 1.4 + 0.15));
      s.copy(t.b).sub(t.a).divideScalar(len || 1); q.setFromUnitVectors(up, s); v.copy(t.a).addScaledVector(s, Math.min(p, len - l / 2));
      this.trace.setMatrixAt(i, m.compose(v, q, s.set(t.w * (1 - f), t.w * (1 - f), l)));
    });
    if (moved) this.trace.instanceMatrix.needsUpdate = true;
    for (const b of this.booms) if (b.t > 0) { b.t -= dt; const f = 1 - b.t / 0.28; b.mesh.visible = b.t > 0; b.mesh.scale.setScalar(0.4 + b.r * 0.9 * Math.sqrt(Math.min(1, f))); (b.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - f) * 0.7; }
  }
  dispose() { this.group.traverse((o) => { const k = o as THREE.Mesh; if (k.isMesh) { k.geometry.dispose(); (k.material as THREE.Material).dispose(); } }); this.ballGeo.dispose(); this.ballMats.forEach((q) => q.dispose()); }
}
