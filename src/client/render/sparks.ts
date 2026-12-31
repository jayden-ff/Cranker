import * as THREE from 'three';
import type { Aura } from '../../shared/protocol';

/**
 * Leuchtpartikel und Strahlen, die komplett auf der Grafikkarte laufen.
 *
 * Beim Entstehen wird ein Partikel einmal in den Puffer geschrieben (Ort, Tempo, Farbe, Startzeit), danach rechnet
 * der Vertex-Shader seine Bahn nur noch aus der Zeit aus. Pro Bild fasst der Prozessor nichts an, hochgeladen wird
 * nur, was neu ist. Alle Partikel zusammen sind ein Zeichenaufruf, alle Strahlen ein zweiter, und wenn nichts
 * leuchtet, fallen beide weg.
 */
const SIZE = 16, SEG = 28, BEAMS = 40;
/** Additiv, aber ohne den Alphakanal anzufassen: dort steht die Figurenmarke fürs TAA */
const glow = (vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({
  vertexShader, fragmentShader: fragmentShader.replace('END', '#include <tonemapping_fragment>\n#include <colorspace_fragment>'), uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
});

/** Ringpuffer: schreibt vorn, vergisst hinten, merkt sich, was hochgeladen werden muss */
class Ring<B extends THREE.InterleavedBuffer> {
  head = 0; until = 0;
  constructor(readonly n: number, readonly buf: B) { for (let i = 0; i < n; i++) buf.array[i * SIZE + 3] = -999; buf.setUsage(THREE.DynamicDrawUsage); }
  /** Stelle für den nächsten Eintrag */
  next() { const o = this.head * SIZE; this.head = (this.head + 1) % this.n; this.buf.addUpdateRange(o, SIZE); this.buf.needsUpdate = true; return o; }
}
const attrs = (g: THREE.BufferGeometry, b: THREE.InterleavedBuffer) => ['a', 'b', 'c', 'd'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(b, 4, i * 4)));
const col = new THREE.Color(), px = new THREE.Vector2();
const R = () => Math.random() * 2 - 1;

/** Kurzes Licht für die Umgebung: Mündungsfeuer, Explosion, Leuchtgeschoss */
export interface Glow { x: number; y: number; z: number; r: number; g: number; b: number; reach: number; power: number; now: number; t: number; max: number }

export class Sparks {
  glows: Glow[] = [];
  /** Licht an eine Stelle setzen. Mehrere Kugeln aus derselben Mündung zählen nur einmal. */
  glow(x: number, y: number, z: number, color: number, power: number, reach: number, life: number) {
    const o = this.glows.find((q) => q.t === q.max && Math.abs(q.x - x) + Math.abs(q.y - y) + Math.abs(q.z - z) < 0.05); if (o && o.power >= power) return; if (this.glows.length > 23) this.glows.shift();
    col.set(color); this.glows.push({ x, y, z, r: col.r, g: col.g, b: col.b, reach, power, now: power, t: life, max: life });
  }
  group = new THREE.Group(); time = 0;
  private dots: THREE.Points; private rays: THREE.Mesh; private p: Ring<THREE.InterleavedBuffer>; private r: Ring<THREE.InstancedInterleavedBuffer>; private u = { time: { value: 0 }, high: { value: 500 } }; private k: number;
  /** wie viele Partikel gleichzeitig leben können */
  readonly room: number;

  constructor(level: 0 | 1 | 2, bloom: boolean) {
    this.room = [360, 1400, 4000][level]; this.k = [0.3, 0.65, 1][level]; const gain = { value: bloom ? 1.7 : 1 };
    const g = new THREE.BufferGeometry(), b = new THREE.InterleavedBuffer(new Float32Array(this.room * SIZE), SIZE); this.p = new Ring(this.room, b); attrs(g, b); g.setDrawRange(0, this.room);
    g.setAttribute('position', g.getAttribute('a'));
    // a: Ort, Startzeit. b: Tempo, Dauer. c: Farbe, Größe. d: Schwerkraft, Bremse, Wirbel, Sog (1 = kreist um den Ort und fällt hinein)
    this.dots = new THREE.Points(g, glow(`attribute vec4 a,b,c,d; uniform float time,high; varying vec4 k; void main(){ float t=time-a.w,f=t/b.w; if(f<0.||f>=1.){ gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=0.; return; }
      vec3 p; if(d.w>.5){ float r=pow(1.-f,.7), w=d.z*t*(1.+2.*f), s=sin(w), q=cos(w); p=a.xyz+vec3(b.x*q-b.z*s,b.y*r,b.x*s+b.z*q)*r; }
      else { p=a.xyz+b.xyz*(1.-exp(-d.y*t))/d.y; p.y-=.5*d.x*t*t; float w=a.w*91.+b.x*7.; p+=d.z*t*vec3(sin(t*11.+w),cos(t*9.+w*1.7),sin(t*10.+w*2.3)); }
      vec4 m=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; float s=c.w*(1.-f*f)*high*projectionMatrix[1][1]/max(.3,-m.z); gl_PointSize=clamp(s,1.5,high*.09); k=vec4(c.rgb*min(1.,s/1.5)*(.12+.88*smoothstep(.5,2.6,-m.z)),f); }`,
    `varying vec4 k; uniform float gain; void main(){ vec2 u=gl_PointCoord*2.-1.; float e=1.-dot(u,u); if(e<=0.) discard; e*=e; gl_FragColor=vec4((k.rgb*e+vec3(e*e*e*.6)*k.rgb)*gain*(1.-k.w*k.w),1.);\nEND }`, { ...this.u, gain }));
    const ribbon = new THREE.InstancedBufferGeometry(), pos: number[] = [], ix: number[] = [];
    for (let i = 0; i <= SEG; i++) { pos.push(i / SEG, -1, 0, i / SEG, 1, 0); if (i) ix.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); }
    ribbon.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ribbon.setIndex(ix); ribbon.instanceCount = BEAMS;
    const rb = new THREE.InstancedInterleavedBuffer(new Float32Array(BEAMS * SIZE), SIZE); this.r = new Ring(BEAMS, rb); attrs(ribbon, rb);
    // a: Anfang, Startzeit. b: Ende, Dauer. c: Farbe, Breite. d: Zacken, Zufall, Spiralradius, Windungen
    this.rays = new THREE.Mesh(ribbon, glow(`attribute vec4 a,b,c,d; uniform float time; varying vec4 k; float h(float n){ return fract(sin(n*127.1)*43758.5453)*2.-1.; }
      void main(){ float f=(time-a.w)/b.w; if(f<0.||f>=1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
      vec3 q=b.xyz-a.xyz; float l=length(q); vec3 z=q/max(l,.001), x=normalize(cross(z,abs(z.y)>.95?vec3(1.,0.,0.):vec3(0.,1.,0.))), y=cross(x,z); float t=position.x, i=t*${SEG}., n=d.y+floor(time*28.)*3.7, end=smoothstep(0.,.08,t)*smoothstep(1.,.94,t);
      vec3 p=a.xyz+q*t+(x*h(i+n)+y*h(i*1.7+n+9.))*min(d.x,l*.14)*end; float w=t*d.w*6.283+d.y; p+=(x*cos(w)+y*sin(w))*d.z*(.4+f)*smoothstep(0.,.05,t);
      vec3 e=normalize(cross(z,p-cameraPosition)+1e-5); float o=smoothstep(.4,2.6,distance(p,cameraPosition)), s=c.w*(1.-f*.7)*(.45+.55*o); gl_Position=projectionMatrix*viewMatrix*vec4(p+e*position.y*s,1.); k=vec4(c.rgb*(1.-f)*(.2+.8*o),position.y); }`,
    `varying vec4 k; uniform float gain; void main(){ float e=1.-abs(k.w), c=smoothstep(.55,.95,e); gl_FragColor=vec4((k.rgb*e*e+vec3(dot(k.rgb,vec3(.33)))*c)*gain,1.);\nEND }`, { time: this.u.time, gain }));
    this.dots.onBeforeRender = (r) => { const t = r.getRenderTarget(); this.u.high.value = (t ? t.viewport.w : r.getDrawingBufferSize(px).y) * 0.5; };
    for (const o of [this.dots, this.rays]) { o.frustumCulled = false; o.visible = false; o.renderOrder = 6; this.group.add(o); }
  }

  /** Ein Partikel. Alle Angaben in Metern und Sekunden */
  dot(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, color: number, g = 0, drag = 1.5, swirl = 0, suck = 0) {
    const o = this.p.next(), a = this.p.buf.array; col.set(color);
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = this.time; a[o + 4] = vx; a[o + 5] = vy; a[o + 6] = vz; a[o + 7] = life; a[o + 8] = col.r; a[o + 9] = col.g; a[o + 10] = col.b; a[o + 11] = size; a[o + 12] = g; a[o + 13] = drag; a[o + 14] = swirl; a[o + 15] = suck;
    this.p.until = Math.max(this.p.until, this.time + life); this.dots.visible = true;
  }
  private count(n: number) { const c = n * this.k; return Math.floor(c) + (Math.random() < c % 1 ? 1 : 0); }
  /** Funkenstoß in alle Richtungen, mit nx, ny, nz bevorzugt dorthin */
  spray(x: number, y: number, z: number, n: number, color: number, speed: number, life: number, size: number, nx = 0, ny = 0, nz = 0, g = 6, drag = 3, swirl = 0) {
    for (let i = this.count(n); i > 0; i--) { const s = speed * (0.35 + Math.random()); this.dot(x, y, z, (R() * 0.8 + nx) * s, (R() * 0.8 + ny) * s, (R() * 0.8 + nz) * s, life * (0.5 + Math.random() * 0.7), size * (0.6 + Math.random() * 0.8), color, g, drag, swirl); }
  }
  /** Kugelschale, die aufgeht */
  nova(x: number, y: number, z: number, n: number, color: number, r: number, life: number, size: number, flat = 1) {
    for (let i = this.count(n); i > 0; i--) { const w = Math.random() * 6.283, h = R(), q = Math.sqrt(1 - h * h), s = r * 3.2 * (0.85 + Math.random() * 0.2); this.dot(x, y, z, Math.cos(w) * q * s, h * s * flat, Math.sin(w) * q * s, life * (0.7 + Math.random() * 0.5), size, color, 0, 3.2); }
  }
  /** Partikel kreisen um einen Punkt und stürzen hinein */
  suck(x: number, y: number, z: number, n: number, color: number, r: number, life: number, size: number) {
    for (let i = this.count(n); i > 0; i--) { const w = Math.random() * 6.283, d = r * (0.35 + Math.random() * 0.65); this.dot(x, y, z, Math.cos(w) * d, R() * d * 0.35, Math.sin(w) * d, life * (0.6 + Math.random() * 0.4), size * (0.5 + Math.random()), color, 0, 1, 5, 1); }
  }
  /** Funken entlang einer Strecke, höchstens auf den ersten `far` Metern */
  along(ax: number, ay: number, az: number, bx: number, by: number, bz: number, n: number, color: number, speed: number, life: number, size: number, far = 40) {
    const l = Math.hypot(bx - ax, by - ay, bz - az) || 1, k = Math.min(1, far / l);
    for (let i = this.count(n); i > 0; i--) { const t = Math.random() * k; this.dot(ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t, R() * speed, R() * speed, R() * speed, life * (0.5 + Math.random() * 0.8), size * (0.5 + Math.random()), color, 0, 2, 0.4); }
  }
  /** Strahl. zig = Zacken in Metern, coil = Radius einer Spirale mit so vielen Windungen */
  ray(ax: number, ay: number, az: number, bx: number, by: number, bz: number, color: number, width: number, life: number, zig = 0, coil = 0, turns = 0) {
    const o = this.r.next(), a = this.r.buf.array; col.set(color);
    a[o] = ax; a[o + 1] = ay; a[o + 2] = az; a[o + 3] = this.time; a[o + 4] = bx; a[o + 5] = by; a[o + 6] = bz; a[o + 7] = life; a[o + 8] = col.r; a[o + 9] = col.g; a[o + 10] = col.b; a[o + 11] = width; a[o + 12] = zig; a[o + 13] = Math.random() * 99; a[o + 14] = coil; a[o + 15] = turns;
    this.r.until = Math.max(this.r.until, this.time + life); this.rays.visible = true;
  }
  update(dt: number) { if (this.glows.length) { for (const o of this.glows) { o.now = o.power * (o.t / o.max) ** 1.5; o.t -= dt; } this.glows = this.glows.filter((o) => o.t > -dt); } this.u.time.value = this.time += dt; if (this.time > this.p.until) this.dots.visible = false; if (this.time > this.r.until) this.rays.visible = false; }
}

/** Wie die Energiewaffen aussehen: Haupt- und Zweitfarbe */
export const ENERGY: Record<number, [number, number]> = { 16: [0x46d9ff, 0xffffff], 18: [0x9a6bff, 0xff7bf0], 20: [0x5aa8ff, 0xd9f0ff], 21: [0xff2a4d, 0xffa23a], 22: [0x7fe9ff, 0xffffff], 23: [0xffb02e, 0xff4a7a], 24: [0x8a3dff, 0xff8a3c], 25: [0x38ffb0, 0xfff36b], 26: [0x9dff2e, 0xe6ff7a], 38: [0xff5ad0, 0xffe0ff] };

/** Alles, was die Energiewaffen auslösen. Die Zahlen hier dürfen groß sein, ein Partikel kostet nach dem Start nichts mehr. */
export class EnergyFx {
  constructor(readonly s: Sparks) {}
  /** Schuss von der Mündung bis zum Einschlag. hit = auf einer Wand, dann mit Flächenrichtung */
  shot(w: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, first: boolean, nx = 0, ny = 0, nz = 0) {
    const s = this.s, [c, d] = ENERGY[w];
    if (w === 20) { s.ray(ax, ay, az, bx, by, bz, c, 0.05, 0.13, 0.22); s.ray(ax, ay, az, bx, by, bz, d, 0.022, 0.09, 0.4); s.along(ax, ay, az, bx, by, bz, 10, c, 1.2, 0.35, 0.035); s.spray(bx, by, bz, 12, d, 5, 0.4, 0.035, nx, ny, nz, 12); }
    else if (w === 21) { s.ray(ax, ay, az, bx, by, bz, c, 0.055, 0.075); s.spray(bx, by, bz, 5, d, 6, 0.4, 0.03, nx, ny, nz, 14); s.spray(bx, by, bz, 1, c, 0.6, 0.22, 0.16, nx, ny, nz, 0); if (Math.random() < 0.4) s.along(ax, ay, az, bx, by, bz, 4, c, 0.5, 0.3, 0.025, 20); }
    else if (w === 22) { s.ray(ax, ay, az, bx, by, bz, c, 0.02, 0.1, 0.03); s.along(ax, ay, az, bx, by, bz, 6, d, 0.5, 0.6, 0.03, 26); s.spray(bx, by, bz, 7, c, 2.6, 0.7, 0.045, nx, ny, nz, 5, 3, 0.3); }
    else if (w === 38) { s.ray(ax, ay, az, bx, by, bz, c, 0.03, 0.1); s.ray(ax, ay, az, bx, by, bz, d, 0.012, 0.13); s.spray(bx, by, bz, 7, c, 4, 0.35, 0.035, nx, ny, nz, 8); }
    else if (w === 25) { s.ray(ax, ay, az, bx, by, bz, c, 0.17, 0.34); const l = Math.hypot(bx - ax, by - ay, bz - az); s.ray(ax, ay, az, bx, by, bz, d, 0.045, 0.5, 0, 0.3, Math.min(9, l / 2.4)); s.ray(ax, ay, az, bx, by, bz, 0xff5ad0, 0.045, 0.5, 0, -0.3, Math.min(9, l / 2.4)); s.along(ax, ay, az, bx, by, bz, 70, c, 1.5, 0.9, 0.05, 50); s.along(ax, ay, az, bx, by, bz, 40, d, 0.7, 1.1, 0.035, 50); s.spray(bx, by, bz, 40, c, 9, 0.7, 0.05, nx, ny, nz); s.nova(bx, by, bz, 40, d, 1.2, 0.4, 0.045); }
    else if (w === 16) { s.ray(ax, ay, az, bx, by, bz, c, 0.07, 0.24); s.ray(ax, ay, az, bx, by, bz, c, 0.025, 0.45, 0, 0.14, Math.min(9, Math.hypot(bx - ax, by - ay, bz - az) / 1.6)); s.along(ax, ay, az, bx, by, bz, 30, c, 0.5, 0.8, 0.03, 50); s.spray(bx, by, bz, 22, d, 7, 0.5, 0.04, nx, ny, nz); }
    if (first) this.muzzle(w, ax, ay, az, (bx - ax), (by - ay), (bz - az));
  }
  muzzle(w: number, x: number, y: number, z: number, dx: number, dy: number, dz: number) { const l = Math.hypot(dx, dy, dz) || 1; this.s.glow(x + dx / l * 0.3, y + dy / l * 0.3, z + dz / l * 0.3, ENERGY[w][0], 2.4, 7, 0.09); const big = (w >= 23 && w < 38) || w === 18 ? 14 : w === 21 ? 1 : 4; this.s.spray(x, y, z, big, ENERGY[w][Math.random() < 0.5 ? 0 : 1], 4, 0.22, 0.03, dx / l * 1.4, dy / l * 1.4, dz / l * 1.4, 0, 5); }
  /** Spur eines fliegenden Geschosses, einmal pro Bild. dt macht sie unabhängig von der Bildrate */
  trail(w: number, x: number, y: number, z: number, dt: number) {
    const s = this.s, [c, d] = ENERGY[w], n = dt * 60; s.glow(x, y, z, c, 1.7, 7, Math.max(dt, 0.02));
    if (w === 23) { s.spray(x, y, z, 2.4 * n, c, 0.5, 0.4, 0.06, 0, 0, 0, 0, 2); s.spray(x, y, z, 1.2 * n, d, 0.9, 0.5, 0.03, 0, 0, 0, 0, 2, 0.6); }
    else if (w === 24) { s.suck(x, y, z, 5 * n, c, 0.8, 0.35, 0.05); s.spray(x, y, z, 1.4 * n, d, 0.5, 0.5, 0.035, 0, 0, 0, 0); }
    else { s.spray(x, y, z, 2.6 * n, c, 0.7, 0.45, 0.06, 0, 0, 0, 0, 2, 0.5); s.spray(x, y, z, 1 * n, d, 1.4, 0.4, 0.03, 0, 0, 0, 0); }
  }
  boom(w: number, x: number, y: number, z: number, r: number) {
    const s = this.s, [c, d] = ENERGY[w]; s.glow(x, y + 0.3, z, c, 7, 5 + r * 2.4, 0.45);
    s.nova(x, y, z, 26 * r, c, r, 0.45, 0.07); s.spray(x, y, z, 16 * r, d, r * 4, 0.7, 0.045); s.dot(x, y, z, 0, 0, 0, 0.16, r * 0.5, d);
    if (w === 24) { s.nova(x, y, z, 160, d, r * 1.5, 0.7, 0.06, 0.12); s.spray(x, y, z, 80, c, 16, 1.1, 0.06, 0, 0.4, 0, 9); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; s.ray(x, y, z, x + Math.cos(a) * r, y + R() * r * 0.6, z + Math.sin(a) * r, c, 0.08, 0.3, 0.5); } }
  }
  /** Zombie steigt aus dem Boden */
  rise(x: number, y: number, z: number, r: number) { const s = this.s; s.glow(x, y + 0.6, z, 0x9dff2e, 2.5, 6, 0.6); for (let i = 0; i < 4; i++) s.spray(x, y + 0.1 + i * 0.3 * r, z, 14 * r, i % 2 ? 0x9dff2e : 0x3fbf4a, 2.2, 0.9, 0.06 * r, 0, 0.9, 0, -1, 2, 0.8); s.nova(x, y + 0.1, z, 30 * r, 0x5fd05a, 1.1 * r, 0.6, 0.05, 0.1); }
  /** Fähigkeiten der Zombies */
  aura(k: Aura, x: number, y: number, z: number, r: number) {
    const s = this.s;
    if (k === 'scream') { s.nova(x, y + 1.4, z, 70, 0xff4a5a, r * 0.8, 0.6, 0.06, 0.15); s.spray(x, y + 1.6, z, 20, 0xffb0a0, 6, 0.5, 0.05); }
    else if (k === 'frost') { s.nova(x, y + 0.3, z, 60, 0x9fefff, r, 0.7, 0.06, 0.2); s.spray(x, y + 0.8, z, 30, 0xffffff, 4, 0.9, 0.05, 0, 0.5, 0, 6); }
    else if (k === 'blink') { s.suck(x, y + 0.9, z, 40, 0xb56bff, 1.4, 0.45, 0.06); s.spray(x, y + 0.9, z, 24, 0xff7bf0, 3, 0.6, 0.045, 0, 0.4, 0, -2); }
    else if (k === 'brood') { s.nova(x, y + 0.2, z, 60, 0xff5a8a, r, 0.7, 0.07, 0.1); s.spray(x, y + 1, z, 30, 0xff9ab8, 4, 0.8, 0.06); }
    else if (k === 'shield') { s.nova(x, y + 0.4, z, 120, 0x5ac8ff, r, 0.8, 0.08, 0.1); s.spray(x, y + 2.4, z, 60, 0xbfeaff, 7, 0.8, 0.06); }
    else if (k === 'mark') return;
    else s.spray(x, y + 1, z, 26, 0xffd890, 6, 0.5, 0.04);
  }
  /** Entdeckung */
  found(x: number, y: number, z: number) { const s = this.s; s.nova(x, y, z, 50, 0xffd23f, 1.4, 0.7, 0.06); s.spray(x, y, z, 40, 0xfff0a0, 3, 1.1, 0.05, 0, 1, 0, 5); }
  /** Heilstrahlen: immer zwei Punkte */
  heal(p: number[]) { for (let i = 0; i + 5 < p.length; i += 6) { const q = p.slice(i, i + 6) as [number, number, number, number, number, number]; this.s.ray(...q, 0x5dff8a, 0.06, 0.45, 0, 0.12, 3); this.s.spray(q[3], q[4], q[5], 10, 0x9dffb4, 1.4, 0.8, 0.05, 0, 0.8, 0, -2); } }
  /** Druckwelle am Boden */
  stomp(x: number, y: number, z: number, r: number) { const s = this.s; s.nova(x, y + 0.25, z, 30 * r, 0xffb02e, r * 0.95, 0.55, 0.08, 0.04); s.nova(x, y + 0.15, z, 18 * r, 0xffffff, r * 0.8, 0.4, 0.05, 0.1); }
  /** Schwarzes Loch, einmal pro Bild, solange es offen ist */
  hole(x: number, y: number, z: number, r: number, dt: number) {
    const s = this.s, [c, d] = ENERGY[24], n = dt * 60; s.glow(x, y, z, c, 5, 12, Math.max(dt, 0.02)); s.suck(x, y, z, 14 * n, c, r, 0.75, 0.06); s.suck(x, y, z, 7 * n, d, r * 0.55, 0.5, 0.045); if (Math.random() < 0.25 * n) { const a = Math.random() * 6.283; s.ray(x, y, z, x + Math.cos(a) * r * 0.7, y + R(), z + Math.sin(a) * r * 0.7, c, 0.04, 0.14, 0.45); }
  }
  /** Kettenblitz über mehrere Punkte */
  arc(p: number[], w = 20) { for (let i = 3; i < p.length; i += 3) { const q = p.slice(i - 3, i + 3) as [number, number, number, number, number, number]; this.s.ray(...q, ENERGY[w][0], 0.07, 0.24, 0.35); this.s.glow(q[3], q[4], q[5], ENERGY[w][0], 3, 7, 0.2); this.s.ray(...q, ENERGY[w][1], 0.03, 0.17, 0.5); this.s.spray(q[3], q[4], q[5], 16, ENERGY[w][1], 5, 0.45, 0.04); } }
  /** Mit einer Energiewaffe ausgeschaltet: die Figur löst sich in Licht auf */
  dissolve(w: number, x: number, y: number, z: number) {
    const s = this.s, [c, d] = ENERGY[w]; for (let i = 0; i < 5; i++) { const h = y - 0.8 + i * 0.36; s.spray(x, h, z, 16, i % 2 ? d : c, 2.4, 1.3, 0.055, 0, 0.5, 0, w === 22 ? 7 : -2.5, 2.2, 0.7); } s.nova(x, y, z, 40, c, 1.4, 0.4, 0.05);
  }
}
