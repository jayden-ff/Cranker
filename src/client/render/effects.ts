import * as THREE from 'three';
import { Deco, decoOf, TRACERS } from '../../shared/kits';
import { looseHelmet } from './fighter';
import { ENERGY, EnergyFx, Sparks } from './sparks';


const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 0, 1), c = new THREE.Color(), eul = new THREE.Euler();
/** Geschosse: welches Material und wie groß */
/** eigene Form und ihre Größe */
const FORMED = new Map([[30, 1.5], [36, 2.6], [37, 2.6]]);
const BALLS: Record<number, [number, number]> = { 11: [1, 0.6], 12: [2, 1.5], 18: [3, 1.3], 23: [4, 0.55], 24: [3, 1.6], 26: [6, 1.2] };
const RINGS = 24;
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; w: number; life: number; max: number; size: number; g: number }

/** Weicher Rauch und Staub: runde, dem Betrachter zugewandte Flecken, bewegt im Vertex-Shader. Ein Draw-Call. */
class Smoke {
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private head = 0; private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; private c: THREE.InstancedBufferAttribute;
  constructor(private n: number, light: THREE.Color, fog: THREE.Fog) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n;
    const at = () => new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    g.setAttribute('a', (this.a = at())); g.setAttribute('b', (this.b = at())); g.setAttribute('c', (this.c = at()));
    for (let i = 0; i < n; i++) this.a.setW(i, -99);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { time: { value: 0 }, sun: { value: light }, fogC: { value: fog.color }, fogR: { value: new THREE.Vector2(fog.near, fog.far) } },
      // a: Ort und Startzeit, b: Tempo und Dauer, c: Größe, Deckkraft, Helligkeit, Drehung
      vertexShader: `attribute vec4 a,b,c; uniform float time; varying vec2 u; varying vec4 k; void main(){ float t=time-a.w, f=t/b.w; if(f<0.||f>=1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
        vec3 p=a.xyz+b.xyz*(1.-exp(-t*1.6))/1.6+vec3(.12,.22,.05)*t; vec4 m=viewMatrix*vec4(p,1.); float r=c.w+t*.35,s=c.x*(.45+1.4*sqrt(f)); mat2 R=mat2(cos(r),sin(r),-sin(r),cos(r)); u=position.xy; m.xy+=R*position.xy*s; k=vec4(f,c.y*smoothstep(0.,.08,f)*(1.-f)*smoothstep(.3,1.4,-m.z),c.z,-m.z); gl_Position=projectionMatrix*m; }`,
      fragmentShader: `varying vec2 u; varying vec4 k; uniform vec3 sun,fogC; uniform vec2 fogR; float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ float d=dot(u,u); if(d>1.) discard; float t=n(u*2.3+k.z*40.)*.6+n(u*5.1+k.x*2.)*.4; float a=smoothstep(1.,.1,d+t*.7-.2)*k.y; gl_FragColor=vec4(mix(vec3(k.z)*(.55+.5*sun)*(.75+.35*u.y+.3*t),fogC,smoothstep(fogR.x,fogR.y,k.w)),a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  puff(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, alpha: number, bright: number) {
    const i = this.head; this.head = (i + 1) % this.n; this.a.setXYZW(i, x, y, z, this.time); this.b.setXYZW(i, vx, vy, vz, life); this.c.setXYZW(i, size, alpha, bright, Math.random() * 6);
    for (const q of [this.a, this.b, this.c]) q.needsUpdate = true;
  }
  get time() { return this.mesh.material.uniforms.time.value as number; }
  set time(t: number) { this.mesh.material.uniforms.time.value = t; }
}

/** Alle Partikel liegen in zwei Instanz-Meshes: zwei Draw-Calls, egal wie viel los ist. */
const HUE = new THREE.Color();
/** Farbe der Leuchtspur aus der Ausrüstung. Bunt heißt: jeder Schuss eine andere Farbe */
export function tracerColor(kit: number): number { const t = TRACERS[decoOf(kit, Deco.TRACER)] ?? TRACERS[0]; return t.hex ? HUE.set(t.hex).getHex() : HUE.setHSL(performance.now() / 700 % 1, 1, 0.55).getHex(); }

export class Effects {
  group = new THREE.Group();
  private bits: THREE.InstancedMesh; private data: Bit[]; private head = 0; private active = 0;
  private shine = 1; private ink = new THREE.Color(); private trace: THREE.InstancedMesh; private tr: { a: THREE.Vector3; b: THREE.Vector3; t: number; w: number }[] = []; private th = 0;
  private booms: { mesh: THREE.Mesh; t: number; r: number }[] = []; private balls: THREE.Mesh[] = [];
  private ballGeo = new THREE.SphereGeometry(0.14, 8, 6); private ballMats: THREE.MeshBasicMaterial[];

  private rings: THREE.InstancedMesh; private ring: { p: THREE.Vector3; n: THREE.Vector3; t: number; max: number; r0: number; r1: number; go: number }[] = []; private rh = 0;
  /** Helme, die bei einem Abschuss wegfliegen */
  private helmets: THREE.InstancedMesh | null = null; private fly: { x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; t: number }[] = []; private kh = 0;

  /** Leuchtpartikel und Strahlen der Energiewaffen, laufen auf der Grafikkarte */
  sparks: Sparks; energy: EnergyFx; private holes: { x: number; y: number; z: number; r: number; t: number }[] = [];
  private smoke: Smoke | null = null; private vents: [number, number, number, number][] = []; private ventT = 0;

  constructor(private level: 0 | 1 | 2, glow: boolean, private floor: (x: number, y: number, z: number) => number, air?: { sun: THREE.Color; fog: THREE.Fog; vents: [number, number, number, number][] }) {
    if (air && level > 0) { this.smoke = new Smoke(level === 2 ? 260 : 120, air.sun, air.fog); this.vents = air.vents; this.group.add(this.smoke.mesh); }
    if (level > 0) {
      this.helmets = new THREE.InstancedMesh(looseHelmet(), new THREE.MeshLambertMaterial({ vertexColors: true }), 6); this.helmets.frustumCulled = false; this.helmets.count = 0;
      for (let i = 0; i < 6; i++) { this.helmets.setMatrixAt(i, ZERO); this.helmets.setColorAt(i, c.set(0xffffff)); this.fly.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, t: 0 }); } this.group.add(this.helmets);
    }
    this.sparks = new Sparks(level, glow); this.energy = new EnergyFx(this.sparks); this.group.add(this.sparks.group);
    const n = [90, 320, 900][level];
    this.data = Array.from({ length: n }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, w: 0, life: 0, max: 1, size: 0, g: 0 }));
    this.bits = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), n);
    const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
    this.trace = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, ...add }), 64); this.shine = glow ? 2.2 : 1;
    for (let i = 0; i < n; i++) { this.bits.setMatrixAt(i, ZERO); this.bits.setColorAt(i, c.set(0xffffff)); }
    for (let i = 0; i < 64; i++) { this.trace.setMatrixAt(i, ZERO); this.trace.setColorAt(i, c.set(0xffd27a)); this.tr.push({ a: new THREE.Vector3(), b: new THREE.Vector3(), t: 0, w: 0 }); }
    this.bits.frustumCulled = this.trace.frustumCulled = false;
    for (let i = 0; i < 6; i++) { const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb35a).multiplyScalar(glow ? 2 : 1), ...add })); mesh.visible = false; this.booms.push({ mesh, t: 0, r: 3 }); this.group.add(mesh); }
    this.ballMats = [0xffa040, 0x59d0d6, 0x4d5a38, 0x8f7bff, 0xffc860, 0x05010a, 0x9dff3a].map((k, i) => new THREE.MeshBasicMaterial({ color: new THREE.Color(k).multiplyScalar(glow && i % 3 === 0 ? 2.4 : 1) }));
    // Druckwellen: Ringe, die bei Tricks aufgehen. Ein Draw-Call, und nur solange welche zu sehen sind
    this.rings = new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.028, level ? 5 : 3, level ? 26 : 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb545).multiplyScalar(glow ? 1.2 : 0.9), ...add }), RINGS);
    this.rings.frustumCulled = this.rings.visible = false;
    for (let i = 0; i < RINGS; i++) { this.rings.setMatrixAt(i, ZERO); this.ring.push({ p: new THREE.Vector3(), n: new THREE.Vector3(), t: 0, max: 1, r0: 0, r1: 0, go: 0 }); }
    this.group.add(this.bits, this.trace, this.rings);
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
  /** Ein einzelnes Teil mit fester Richtung: ausgeworfene Hülse */
  eject(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: number, size: number) {
    if (!this.level) return; const k = this.head, d = this.data[k]; this.head = (k + 1) % this.data.length;
    d.x = x; d.y = y; d.z = z; d.vx = vx; d.vy = vy; d.vz = vz; d.r = Math.random() * 6; d.w = 22; d.life = d.max = 0.8; d.size = size; d.g = 14; this.bits.setColorAt(k, c.set(color)); this.bits.instanceColor!.needsUpdate = true; this.active = 1;
  }
  /** Eine Figur zerspringt in Schussrichtung in bunte Würfel. mine = eigener Abschuss, dann etwas mehr davon */
  /** body: 2 zerspringt ganz, 1 fällt als Ragdoll um (wenige Würfel, Helm bleibt dran), 0 Blut übernimmt alles bis auf die Funken */
  wreck(x: number, y: number, z: number, color: number, dx: number, dz: number, head: boolean, mine: boolean, body: 0 | 1 | 2 = 2) {
    const l = Math.hypot(dx, dz) || 1, nx = dx / l * 0.9, nz = dz / l * 0.9, k = mine ? 1.3 : 0.9;
    if (body) { this.burst(x, y, z, (body > 1 ? 18 : 6) * k, color, 5.5, body > 1 ? 0.17 : 0.08, 1.5, nx, 0.7, nz); this.burst(x, y, z, body * 3, 0x2a2f36, 6, body * 0.05, 1.5, nx, 1, nz); this.burst(x, y, z, body * 3, 0xefe3c8, 4.5, body * 0.06, 1.5, nx, 0.6, nz); }
    if (mine) this.burst(x, y + (head ? 0.7 : 0), z, head ? 16 : 9, head ? 0xffe27a : 0xfff0c4, 9, 0.045, 0.35, 0, 0.4, 0, 6);
    if (this.smoke && body > 1) for (let i = 0; i < 3; i++) this.smoke.puff(x, y, z, nx * 2 + Math.random() - 0.5, 0.6, nz * 2 + Math.random() - 0.5, 0.6, 0.55, 0.35, 0.6);
    if (this.helmets && body > 1) { const f = this.fly[this.kh]; this.kh = (this.kh + 1) % 6; f.x = x; f.y = y + 0.5; f.z = z; f.vx = nx * 1.6; f.vy = mine ? 9 : 7; f.vz = nz * 1.6; f.r = 0; f.t = 1.3; this.helmets.setColorAt(this.fly.indexOf(f), c.set(color)); this.helmets.instanceColor!.needsUpdate = true; this.helmets.count = 6; }
  }
  /** Staubwolke am Einschlag */
  dust(x: number, y: number, z: number, nx: number, ny: number, nz: number, color: number) { const l = c.set(color); this.smoke?.puff(x, y, z, nx * 1.4, ny * 1.4 + 0.2, nz * 1.4, 0.7, 0.28, 0.4, 0.25 + (l.r + l.g + l.b) / 3 * 0.8); }
  /** Feuerstoß des Flammenwerfers in Richtung (dx, dy, dz) */
  flame(x: number, y: number, z: number, dx: number, dy: number, dz: number) { this.sparks.glow(x + dx, y + dy, z + dz, 0xff8a2a, 3, 9, 0.12); this.burst(x, y, z, 2, 0xff8a2a, 7, 0.17, 0.3, dx * 2.4, dy * 2.8, dz * 2.4, -3); this.burst(x, y, z, 1, 0xffdc6a, 8, 0.1, 0.22, dx * 2.4, dy * 2.8, dz * 2.4, -3); }
  tracer(ax: number, ay: number, az: number, bx: number, by: number, bz: number, w = 0.02, color = 0xffd27a) { const far = Math.hypot(bx - ax, by - ay, bz - az) || 1, k = Math.min(0.3, far) / far; this.sparks.glow(ax + (bx - ax) * k, ay + (by - ay) * k, az + (bz - az) * k, color === 0xffd27a ? 0xffb35a : color, w > 0.03 ? 3 : 1.6, 8, 0.06); const t = this.tr[this.th]; this.trace.setColorAt(this.th, this.ink.set(color).multiplyScalar(this.shine)); this.trace.instanceColor!.needsUpdate = true; this.th = (this.th + 1) % 64; t.a.set(ax, ay, az); t.b.set(bx, by, bz); t.t = 0.09; t.w = w; }
  /** Druckwelle: flache Ringe quer zu (nx, ny, nz) */
  wave(x: number, y: number, z: number, nx: number, ny: number, nz: number, r: number, reach = 0.15, life = 0.32, turns = 2) {
    for (let i = 0; i < turns; i++) { const o = this.ring[this.rh]; this.rh = (this.rh + 1) % RINGS; o.p.set(x, y, z); o.n.set(nx, ny, nz).normalize(); o.max = o.t = life * (1 + i * 0.12); o.r0 = r * 0.5; o.r1 = r * (1 - i * 0.35); o.go = reach * i; }
    this.rings.visible = true;
  }
  boom(x: number, y: number, z: number, r = 3.4) {
    if (r === 0) { this.burst(x, y, z, 9, 0x8fe3e6, 3, 0.05, 0.5); return; }
    this.sparks.glow(x, y + 0.4, z, 0xffa14a, 9, 6 + r * 2.6, 0.42); const b = this.booms.reduce((p, o) => (o.t < p.t ? o : p)); b.t = 0.28; b.r = r; b.mesh.position.set(x, y, z); b.mesh.visible = true;
    if (this.smoke) for (let i = 0; i < 12; i++) this.smoke.puff(x, y, z, (Math.random() - 0.5) * r * 2.4, Math.random() * r * 1.3, (Math.random() - 0.5) * r * 2.4, 1 + Math.random() * 0.8, r * 0.42, 0.5, 0.22 + Math.random() * 0.25);
    this.burst(x, y, z, 26, 0xf2b04a, 6, 0.12, 0.7); if (!this.smoke) this.burst(x, y, z, 18, 0x4a4540, 3.5, 0.26, 1.1, 0, 1, 0, 2);
  }
  /** Geschosse mit eigener Form: Bolzen, Sägeblatt, Haftbombe. Der View setzt, woher Form und Material kommen */
  shape: ((w: number) => THREE.BufferGeometry | undefined) | null = null; shapeMat: THREE.Material | null = null;
  hole(x: number, y: number, z: number, r: number, t: number) { this.holes.push({ x, y, z, r, t }); }
  projectiles(l: { id: number; w: number; x: number; y: number; z: number }[], dt: number) {
    while (this.balls.length < l.length) { const b = new THREE.Mesh(this.ballGeo, this.ballMats[0]); this.balls.push(b); this.group.add(b); }
    this.balls.forEach((b, i) => { b.visible = i < l.length; if (b.visible) { const p = l[i], h = p.w === 24 ? this.holes.find((q) => Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) < 0.6) : null, [k, big] = h ? [5, 3.2 + Math.sin(h.t * 25) * 0.4] : BALLS[p.w] ?? [0, 1]; const own = FORMED.has(p.w) ? this.shape?.(p.w) : undefined, was = b.userData.id === p.id; b.geometry = own ?? this.ballGeo; b.material = own ? this.shapeMat! : this.ballMats[k]; b.scale.setScalar(own ? FORMED.get(p.w)! : big);
      if (own) { const dx = p.x - b.position.x, dy = p.y - b.position.y, dz = p.z - b.position.z; if (was && dx * dx + dy * dy + dz * dz > 1e-5) { if (p.w === 36) b.rotation.set(0, b.rotation.y + dt * 34, 0); else b.lookAt(b.position.x - dx, b.position.y - dy, b.position.z - dz); } b.visible = was; }
      b.userData.id = p.id; b.position.set(p.x, p.y, p.z);
      if (own) { if (p.w === 30) { if (Math.random() < 0.7) this.burst(p.x, p.y, p.z, 1, 0xffffff, 0.1, 0.018, 0.22, 0, 0, 0, 0); } else if (p.w === 36 && Math.random() < 0.35) this.sparks.spray(p.x, p.y, p.z, 1, 0xffc46a, 1.2, 0.25, 0.025, 0, 0, 0, 5); return; }
      if (ENERGY[p.w]) { if (!h) this.energy.trail(p.w, p.x, p.y, p.z, dt); } else if (k !== 1 && Math.random() < 0.6) this.burst(l[i].x, l[i].y, l[i].z, 1, 0xd8cdb8, 0.4, 0.09, 0.4, 0, 0, 0, 0); } });
  }
  update(dt: number) {
    this.sparks.update(dt);
    if (this.holes.length) { for (const h of this.holes) { h.t -= dt; this.energy.hole(h.x, h.y, h.z, h.r, dt); } this.holes = this.holes.filter((h) => h.t > 0); }
    if (this.smoke) {
      this.smoke.time += dt; this.ventT -= dt;
      if (this.ventT <= 0) { this.ventT = 0.45; for (const [x, y, z, k] of this.vents) this.smoke.puff(x, y, z, 0.6, 2.6, 0.3, 9, k * 2.6, 0.4, 0.62); }
    }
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
    if (this.helmets?.count) {
      let any = false;
      this.fly.forEach((f, i) => { if (f.t <= 0) return; f.t -= dt; f.vy -= 15 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.r += dt * 17; any ||= f.t > 0; this.helmets!.setMatrixAt(i, f.t <= 0 ? ZERO : m.compose(v.set(f.x, f.y, f.z), q.setFromEuler(eul.set(f.r * 0.35, f.r, 0)), s.setScalar(1.1 * Math.min(1, f.t * 5)))); });
      this.helmets.instanceMatrix.needsUpdate = true; if (!any) this.helmets.count = 0;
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
    if (this.rings.visible) {
      let any = false;
      this.ring.forEach((o, i) => {
        if (o.t <= 0) return; o.t -= dt; if (o.t <= 0) { this.rings.setMatrixAt(i, ZERO); return; }
        any = true; const f = 1 - o.t / o.max, e = 1 - (1 - f) * (1 - f), k = o.r0 + (o.r1 - o.r0) * e;
        q.setFromUnitVectors(up, o.n); v.copy(o.p).addScaledVector(o.n, 0.05 + o.go * e); this.rings.setMatrixAt(i, m.compose(v, q, s.set(k, k, Math.max(0.01, k * (1 - f)))));
      });
      this.rings.instanceMatrix.needsUpdate = true; this.rings.visible = any;
      (this.rings.material as THREE.MeshBasicMaterial).opacity = 0.5;
    }
    for (const b of this.booms) if (b.t > 0) { b.t -= dt; const f = 1 - b.t / 0.28; b.mesh.visible = b.t > 0; b.mesh.scale.setScalar(0.4 + b.r * 0.9 * Math.sqrt(Math.min(1, f))); (b.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - f) * 0.7; }
  }
  dispose() { this.group.traverse((o) => { const k = o as THREE.Mesh; if (k.isMesh) { k.geometry.dispose(); (k.material as THREE.Material).dispose(); } }); this.balls.forEach((b) => (b.geometry = this.ballGeo)); this.ballGeo.dispose(); this.ballMats.forEach((q) => q.dispose()); }
}
