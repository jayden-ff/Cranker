import * as THREE from 'three';
import type { Solid, World } from '../../shared/collision';
import type { Figure } from './fighter';
import { pushOut, Ragdoll, woundOf } from './ragdoll';
import { ENERGY } from './sparks';

/** 0 aus, 1 nur Blut, 2 auch abgetrennte Körperteile */
export type GoreLevel = 0 | 1 | 2;
const BLOOD = 0x8a0a08, ROTTEN = 0x5c1408, FLESH = 0x7c1512, BONE = 0xd8ccb0;
const GRAV = 13, DROPS = [90, 320, 900], MARKS = [40, 150, 340], MEAT = [10, 36, 70], STUMPS = 60;
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), q = new THREE.Quaternion(), m = new THREE.Matrix4(), ink = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const R = () => Math.random() * 2 - 1;
const quad = (n: number, w = 4) => {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0;
  const at = 'abcde'.slice(0, w).split('').map((k) => { const t = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); t.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, t); return t; }); return { g, at };
};
/** Einen Platz im Ringpuffer füllen und nur ihn hochladen */
const put = (at: THREE.InstancedBufferAttribute[], i: number, l: number[][]) => at.forEach((t, k) => { t.setXYZW(i, l[k][0], l[k][1], l[k][2], l[k][3]); t.addUpdateRange(i * 4, 4); t.needsUpdate = true; });

interface Chunk { p: Float32Array; v: THREE.Vector3; w: number; r: number; size: number; t: number; rest: boolean; marks: number; color: number }

/**
 * Blut: Tropfen fliegen auf der Grafikkarte (der Prozessor schreibt sie nur einmal hinein), Flecken färben den Untergrund ein,
 * statt ihn zu übermalen. So stimmen Licht und Schatten darauf von allein. Zusammen zwei Zeichenaufrufe, Fleischstücke ein dritter.
 */
export class Gore {
  group = new THREE.Group(); private time = 1; private u: Record<string, THREE.IUniform>;
  private drops: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private da: THREE.InstancedBufferAttribute[]; private dh = 0; private dn: number; private until = 0;
  private marks: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private ma: THREE.InstancedBufferAttribute[]; private mh = 0; /** große Flecken haben eigene Plätze, sonst verdrängen die vielen kleinen sie */ private bh = 0; private mn: number; private ends = 0;
  private meat: THREE.InstancedMesh; private chunks: Chunk[] = []; private ch = 0; private cn: number; private live = false;
  private due: { t: number; x: number; y: number; z: number; nx: number; ny: number; nz: number; size: number; s: Solid; rot: boolean }[] = [];

  constructor(public world: World, private level: 0 | 1 | 2, fog: THREE.Fog, light: number) {
    this.u = { time: { value: 1 }, lit: { value: light }, fogC: { value: fog.color }, fogR: { value: new THREE.Vector2(fog.near, fog.far) } };
    this.dn = DROPS[level]; const d = quad(this.dn, 3); this.da = d.at;
    // a: Ort, Startzeit. b: Tempo, Dauer. c: Farbe, Größe
    this.drops = new THREE.Mesh(d.g, new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 a,b,c; uniform float time; varying vec2 k; varying vec4 o; void main(){ float t=time-a.w,f=t/b.w; if(f<0.||f>=1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
        vec3 v=b.xyz-vec3(0.,${GRAV}.*t,0.); vec4 m=viewMatrix*vec4(a.xyz+b.xyz*t-vec3(0.,${GRAV / 2}*t*t,0.),1.); vec2 w=(mat3(viewMatrix)*v).xy; float l=length(w); vec2 d=l>.05?w/l:vec2(0.,1.); float s=c.w*(1.-f*f*.6);
        m.xy+=d*position.y*s*(1.+min(l*.35,3.2))+vec2(-d.y,d.x)*position.x*s; k=position.xy; o=vec4(c.rgb,-m.z); gl_Position=projectionMatrix*m; }`,
      fragmentShader: `varying vec2 k; varying vec4 o; uniform float lit; uniform vec3 fogC; uniform vec2 fogR; void main(){ float d=dot(k,k); if(d>1.) discard; vec3 c=o.rgb*lit*(.7+.5*k.y)+vec3(.5,.35,.3)*lit*pow(max(0.,1.-length(k-vec2(.25,.35))*2.2),2.)*.5; gl_FragColor=vec4(mix(c,fogC,smoothstep(fogR.x,fogR.y,o.w)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
    this.mn = MARKS[level]; const k = quad(this.mn); this.ma = k.at;
    // a: Ort, Startzeit. b: Richtung der Fläche, Größe. c: Drehung, Zufall, Dauer, Art (0 Spritzer, 1 Lache, 2 läuft herunter, 3 altes Blut). d: wie weit die Fläche reicht
    this.marks = new THREE.Mesh(k.g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `attribute vec4 a,b,c,d; uniform float time; varying vec2 p; varying vec4 k; varying float far; void main(){ float t=time-a.w; if(t<0.||t>=c.z){ gl_Position=vec4(2.,2.,2.,1.); return; }
        vec3 n=b.xyz,u=abs(n.y)>.5?normalize(vec3(n.y,-n.x,0.)):normalize(cross(vec3(0.,1.,0.),n)),v=cross(n,u); vec2 e=clamp(position.xy*b.w,-d.xz,d.yw); p=e/b.w; float s=sin(c.x),o=cos(c.x); p=mat2(o,s,-s,o)*p;
        k=vec4(c.y,c.w,t,1.-smoothstep(c.z*.8,c.z,t)); vec4 m=viewMatrix*vec4(a.xyz+u*e.x+v*e.y+n*.012,1.); far=-m.z; gl_Position=projectionMatrix*m; }`,
      fragmentShader: `varying vec2 p; varying vec4 k; varying float far; uniform vec2 fogR; float h(vec2 q){ return fract(sin(dot(q,vec2(41.3,289.1))+k.x*17.)*43758.5453); } float n(vec2 q){ vec2 i=floor(q),f=fract(q); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ bool pool=k.y>.5&&k.y<1.5,run=k.y>1.5&&k.y<2.5; float g=pool?1.-exp(-k.z*.55):min(1.,.45+k.z*7.),r=length(p),w=n(p*3.+k.x*9.)*.6+n(p*7.+k.x*5.)*.4,x=0.;
          float A=atan(p.y,p.x),z1=n(vec2(cos(A),sin(A))*2.6+k.x*7.),R=pool?(.5+.42*w)*g:(.1+.34*z1*z1+.2*w)*g; x=smoothstep(R,R-(pool?.05:.06),r);
          // Strahlen und abgesprengte Tropfen rund um den Fleck
          if(!pool){ float ray=h(vec2(floor(A*3.5),4.)),d=abs(fract(A*3.5)-.5)*r; if(ray>.5) x=max(x,smoothstep(.05,.02,d+r*.03)*smoothstep((.25+ray*.5)*g,(.2+ray*.45)*g,r));
            for(int i=0;i<2;i++){ float z=i==0?5.:9.; vec2 q=p*z,c=floor(q),f=fract(q)-.5; float s=h(c+3.1); if(h(c+9.7)<.3+r*.75||length(c+.5)>z*.82) continue; vec2 o=(vec2(h(c),h(c+7.3))-.5)*.5; x=max(x,smoothstep(.06+.22*s*s,.03+.12*s*s,length(f-o))); } }
          // Blut läuft an der Wand in dünnen Bahnen herunter
          if(run){ float z=15.,c=floor(p.x*z),f=fract(p.x*z)-.5,l=h(vec2(c,2.))*(.95-abs(p.x)*2.2)*(1.-exp(-k.z*.5)),t=(.3-.16*(-p.y/max(l,.01)))*step(.45,h(vec2(c,5.))); if(abs(p.x)<.24&&p.y<0.&&p.y>-l) x=max(x,smoothstep(t,t*.4,abs(f+.12*sin(p.y*14.+c)))); }
          x*=k.w*(1.-smoothstep(fogR.x,fogR.y,far)); if(x<.01) discard; float dick=pool?smoothstep(R,R*.35,r):smoothstep(R,R*.2,r); vec3 t=mix(vec3(.5,.028,.022),vec3(.2,.006,.005),dick); if(k.y>2.5) t=mix(t,vec3(.2,.07,.02),.45);
          gl_FragColor=vec4(mix(vec3(1.),t,x),1.);
          #include <colorspace_fragment>
        }` }));
    this.cn = MEAT[level]; const g = new THREE.IcosahedronGeometry(1, level ? 1 : 0), o = g.getAttribute('position'); for (let i = 0; i < o.count; i++) { a.fromBufferAttribute(o, i); a.multiplyScalar(1 + 0.22 * Math.sin(a.x * 7 + a.y * 5) + 0.16 * Math.sin(a.z * 9 - a.y * 4)); o.setXYZ(i, a.x, a.y * 0.8, a.z); } g.computeVertexNormals();
    this.meat = new THREE.InstancedMesh(g, level > 1 ? new THREE.MeshStandardMaterial({ roughness: 0.28 }) : new THREE.MeshLambertMaterial(), this.cn + STUMPS); this.meat.count = 0; for (let i = 0; i < this.cn + STUMPS; i++) this.meat.setColorAt(i, ink.set(FLESH));
    this.clear(); for (const e of [this.drops, this.marks, this.meat]) { e.frustumCulled = false; e.visible = false; this.group.add(e); } this.marks.renderOrder = 1;
  }

  /** Ein Tropfen. Mit `mark` wird seine Bahn bis zur nächsten Fläche verfolgt, dort bleibt ein Fleck */
  drop(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, rot: boolean, mark = 0) {
    let life = 0.35 + Math.random() * 0.45;
    if (mark) {
      let px = x, py = y, pz = z, t = 0; life = 1.3;
      while (t < 1.3) {
        const n = t + 0.1, ex = x + vx * n, ey = y + vy * n - GRAV / 2 * n * n, ez = z + vz * n, l = Math.hypot(ex - px, ey - py, ez - pz) || 1e-4, h = this.world.ray(px, py, pz, (ex - px) / l, (ey - py) / l, (ez - pz) / l, l);
        if (h.solid) { life = t + 0.1 * h.t / l + 0.01; if (!h.solid.clip && h.t > 0) { const k = h.t / l; this.due.push({ t: this.time + life, x: px + (ex - px) * k, y: py + (ey - py) * k, z: pz + (ez - pz) * k, nx: h.nx, ny: h.ny, nz: h.nz, size: mark, s: h.solid, rot }); } break; }
        px = ex; py = ey; pz = ez; t = n;
      }
    }
    const i = this.dh, k = 0.7 + Math.random() * 0.6; this.dh = (i + 1) % this.dn; ink.set(rot ? ROTTEN : BLOOD).multiplyScalar(k); put(this.da, i, [[x, y, z, this.time], [vx, vy, vz, life], [ink.r, ink.g, ink.b, size]]);
    this.drops.geometry.instanceCount = Math.max(this.drops.geometry.instanceCount, i + 1); this.drops.visible = true; this.until = Math.max(this.until, this.time + life);
  }
  /** Fleck auf eine Fläche. kind: 0 Spritzer, 1 Lache, 2 läuft herunter */
  mark(x: number, y: number, z: number, nx: number, ny: number, nz: number, size: number, s: Solid, kind = 0, rot = false) {
    // Nicht über Kanten hinaus: an jeder Seite nachsehen, ob es dort weitergeht
    const ext = [size, size, size, size];
    if (s.ramp === undefined || Math.abs(ny) < 0.5) {
      const flat = Math.abs(ny) > 0.5; a.set(nx, ny, nz); if (flat) b.set(ny, -nx, 0).normalize(); else b.crossVectors(UP, a).normalize(); c.crossVectors(a, b);
      [b, c].forEach((d, k) => { for (let j = 0; j < 2; j++) { const g = j ? 1 : -1, h = this.world.ray(x + d.x * size * g + nx * 0.08, y + d.y * size * g + ny * 0.08, z + d.z * size * g + nz * 0.08, -nx, -ny, -nz, 0.14); if (h.solid && h.t > 0.01) continue;
        const e = d.x * g > 0.5 ? s.x1 - x : d.x * g < -0.5 ? x - s.x0 : d.y * g > 0.5 ? s.y1 - y : d.y * g < -0.5 ? y - s.y0 : d.z * g > 0.5 ? s.z1 - z : z - s.z0; ext[k * 2 + j] = Math.max(0, Math.min(size, e)); } });
    }
    const few = this.mn >> 2, big = size > 0.45, i = big ? this.bh : few + this.mh, life = [14, 26, 45][this.level] * (kind === 1 ? 1.3 : 1); if (big) this.bh = (this.bh + 1) % few; else this.mh = (this.mh + 1) % (this.mn - few); put(this.ma, i, [[x, y, z, this.time], [nx, ny, nz, size], [kind === 2 ? 0 : Math.random() * 6.28, Math.random() * 9, life, rot && kind !== 2 && kind !== 1 ? 3 : kind], ext]);
    this.marks.geometry.instanceCount = Math.max(this.marks.geometry.instanceCount, i + 1); this.marks.visible = true; this.ends = Math.max(this.ends, this.time + life);
  }
  /** Lache unter einem Punkt */
  pool(x: number, y: number, z: number, size: number, rot: boolean) { const h = this.world.ray(x, y + 0.15, z, 0, -1, 0, 1.4); if (h.solid && !h.solid.clip && h.ny > 0.6) this.mark(x, y + 0.15 - h.t, z, h.nx, h.ny, h.nz, size, h.solid, 1, rot); }
  /** Spritzer an der Wand hinter dem Getroffenen */
  wall(x: number, y: number, z: number, dx: number, dy: number, dz: number, size: number, rot: boolean) {
    const l = Math.hypot(dx, dy, dz) || 1, h = this.world.ray(x, y, z, dx / l, dy / l, dz / l, 3.6); if (!h.solid || h.solid.clip || h.t <= 0) return;
    this.mark(x + dx / l * h.t, y + dy / l * h.t, z + dz / l * h.t, h.nx, h.ny, h.nz, size * (1 - h.t * 0.1), h.solid, Math.abs(h.ny) < 0.5 ? 2 : 0, rot);
  }
  /** Blut spritzt in Richtung (dx, dy, dz). heavy = wie viele Tropfen Flecken machen */
  spray(x: number, y: number, z: number, dx: number, dy: number, dz: number, n: number, speed: number, rot: boolean, heavy = 1, wide = 0.45) {
    const l = Math.hypot(dx, dy, dz) || 1; n = Math.ceil(n * [0.35, 0.7, 1.2][this.level]); heavy = Math.ceil(heavy * [0.5, 1, 1.5][this.level]);
    for (let i = 0; i < n; i++) { const k = speed * (0.25 + Math.random() * 0.95); this.drop(x + R() * 0.05, y + R() * 0.05, z + R() * 0.05, (dx / l + R() * wide) * k, (dy / l + R() * wide + 0.16) * k, (dz / l + R() * wide) * k, 0.008 + Math.random() ** 2 * 0.02, rot, i < heavy ? 0.14 + Math.random() * 0.2 : 0); }
  }
  /** Fleischstücke, prallen ab und hinterlassen Flecken */
  gibs(x: number, y: number, z: number, n: number, vx: number, vy: number, vz: number, k: number) {
    n = Math.ceil(n * [0.4, 0.8, 1.3][this.level]);
    for (let i = 0; i < n; i++) {
      const o: Chunk = { p: new Float32Array([x + R() * 0.12, y + R() * 0.15, z + R() * 0.12]), v: new THREE.Vector3(vx + R() * 3.4, vy + Math.random() * 3.5, vz + R() * 3.4), w: R() * 14, r: Math.random() * 6, size: (0.022 + Math.random() ** 2 * 0.05) * k, t: 7 + Math.random() * 4, rest: false, marks: 2, color: i % 5 === 4 ? BONE : FLESH };
      this.meat.setColorAt(this.ch, ink.set(o.color).multiplyScalar(0.6 + Math.random() * 0.6)); this.chunks[this.ch] = o; this.ch = (this.ch + 1) % this.cn;
    }
    this.meat.instanceColor!.needsUpdate = true; this.live = true;
  }

  update(dt: number, dead: Ragdoll[]) {
    this.u.time.value = this.time += dt; if (this.time > this.until) this.drops.visible = false; if (this.time > this.ends) this.marks.visible = false;
    if (this.due.length) this.due = this.due.filter((o) => { if (o.t > this.time) return true; this.mark(o.x, o.y, o.z, o.nx, o.ny, o.nz, o.size, o.s, 0, o.rot); return false; });
    const cut = dead.some((d) => d.stumps.length); if (!this.live && !cut) { this.meat.visible = false; return; }
    this.live = false; let n = 0;
    for (let i = 0; i < this.cn; i++) {
      const o = this.chunks[i]; if (!o || o.t <= 0) { this.meat.setMatrixAt(i, ZERO); continue; } this.live = true; o.t -= dt;
      if (!o.rest) {
        const [x, y, z] = o.p; o.v.y -= GRAV * dt; o.p[0] += o.v.x * dt; o.p[1] += o.v.y * dt; o.p[2] += o.v.z * dt; o.r += o.w * dt;
        const e = pushOut(o.p, 0, x, y, z, o.size * 0.7, this.world.near(o.p[0] - 0.1, o.p[2] - 0.1, o.p[0] + 0.1, o.p[2] + 0.1));
        if (e.hit) { const d = o.v.x * e.x + o.v.y * e.y + o.v.z * e.z; if (o.marks-- > 0 && d < -2) { const h = this.world.ray(o.p[0], o.p[1], o.p[2], -e.x, -e.y, -e.z, 0.3); if (h.solid && !h.solid.clip) this.mark(o.p[0] - e.x * h.t, o.p[1] - e.y * h.t, o.p[2] - e.z * h.t, h.nx, h.ny, h.nz, 0.1 + o.size * 2.5, h.solid); }
          o.v.addScaledVector(a.set(e.x, e.y, e.z), -d * 1.25).multiplyScalar(0.55); o.w *= 0.5; if (e.y > 0.5 && o.v.lengthSq() < 0.5) o.rest = true; } if (o.p[1] < -30) o.t = 0;
      }
      this.meat.setMatrixAt(i, m.compose(a.fromArray(o.p), q.setFromAxisAngle(b.set(0.6, 0.64, 0.48), o.r), c.setScalar(o.size * Math.min(1, o.t))));
    }
    // Wunden an abgetrennten Stellen: Fleisch und ein Stück Knochen
    for (const d of dead) for (const s of d.stumps) {
      if (n + 2 > STUMPS) break; d.at(s.at, a); a.y -= d.sink * 0.5; b.subVectors(d.at(s.to, b), d.at(s.at, c)).normalize(); if (!s.limb) { d.at(s.at, b).sub(d.mid).normalize(); } const k = s.r * d.s, side = s.limb ? -1 : 1; q.setFromUnitVectors(UP, b); a.addScaledVector(b, side * k * 0.35);
      const i = this.cn + n; this.meat.setColorAt(i, ink.set(FLESH)); this.meat.setMatrixAt(i, m.compose(a, q, c.set(k, k * 0.55, k))); a.addScaledVector(b, side * k * 0.45); this.meat.setColorAt(i + 1, ink.set(BONE)); this.meat.setMatrixAt(i + 1, m.compose(a, q, c.set(k * 0.3, k * 0.5, k * 0.3))); n += 2;
    }
    if (n) this.meat.instanceColor!.needsUpdate = true; this.meat.count = this.cn + n; this.meat.visible = this.live || n > 0; this.meat.instanceMatrix.needsUpdate = true;
  }
  clear() { this.due = []; this.chunks = []; this.live = false; this.drops.geometry.instanceCount = this.marks.geometry.instanceCount = this.dh = this.mh = this.bh = this.meat.count = 0; this.until = this.ends = 0; for (const [t, n] of [[this.da[0], this.dn], [this.ma[0], this.mn]] as const) { for (let i = 0; i < n; i++) t.setW(i, 1e9); t.clearUpdateRanges(); t.needsUpdate = true; } }
}

/** Wer gerade ausgeschaltet wurde und wie */
export interface Death { x: number; y: number; z: number; /** Schussrichtung */ dx: number; dz: number; w: number; head: boolean; mob: boolean; boss: boolean; gore: GoreLevel; ragdoll: boolean }
const MOST = [3, 7, 12], STAY = [5, 10, 16];

/** Alle Liegenden samt Blut */
export class Corpses {
  list: Ragdoll[] = []; readonly gore: Gore; private bled = new Map<Ragdoll, { rot: boolean; t: number; pool: boolean }>(); private boom = { x: 0, y: 0, z: 0, r: 0, t: 9 };
  constructor(private world: World, private level: 0 | 1 | 2, fog: THREE.Fog, light: number) { this.gore = new Gore(world, level, fog, light); }

  /** fig: die Figur, wie sie gerade im Bild steht. Gibt zurück, ob sie jetzt ein Ragdoll ist */
  die(fig: Figure | null, d: Death): boolean {
    const l = Math.hypot(d.dx, d.dz) || 1, nx = d.dx / l, nz = d.dz / l, w = woundOf(d.w, d.head, d.mob, d.boss), g = this.gore, rag = !!fig && d.ragdoll && !fig.thing; let body: Ragdoll | null = null;
    if (d.gore < 2 || !rag) { w.cut = 0; w.burst = false; if (d.gore < 2) w.chunks = 0; }
    if (rag) {
      const v = fig.speed; fig.letGo(); body = new Ragdoll(fig, this.world, w.cut, w.burst, ENERGY[d.w] ? 3 : STAY[this.level] + Math.random() * 2); this.list.push(body); const p = w.power;
      body.kick(v.x * 0.75 + nx * 1.9 * p, v.y * 0.5 + 0.9 * w.lift, v.z * 0.75 + nz * 1.9 * p, 0.7);
      if (d.head) body.kick(nx * 4.5 * p, 1.2, nz * 4.5 * p, 1, w.cut & 1 ? 16 : 5); if (w.cut & 1) body.kick(R(), 2.6, R(), 1.5, 5);
      else if (!d.head) { body.kick(nx * 2.4 * p, 0.4, nz * 2.4 * p, 0.6, 2); body.kick(nx * 1.6 * p, 0.4, nz * 1.6 * p, 0.6, 3); }
      for (let i = 0; i < 4; i++) if (w.cut & (2 << i)) body.kick(R() * 2.5 + nx * 2, 2.5 + Math.random() * 2, R() * 2.5 + nz * 2, 1.5, 17 + i);
      const o = this.boom; if (w.blast && o.t < 0.25) body.blast(o.x, o.y, o.z, o.r);
      if (d.gore) this.bled.set(body, { rot: d.mob, t: 0, pool: false }); let n = this.list.filter((q) => !q.sink).length; for (const q of this.list) if (n > MOST[this.level] && q.life > q.t) { q.life = q.t; n--; }
    }
    if (d.gore) {
      const s = fig?.root.scale.x ?? 1, y = d.y + (d.head ? 1.55 : 1.15) * s; g.spray(d.x, y, d.z, nx, 0.12, nz, d.mob ? 20 : 34, 6.5, d.mob, 5); g.spray(d.x, y, d.z, -nx, 0.3, -nz, 10, 3, d.mob, 1, 0.8); g.wall(d.x, y, d.z, nx, -0.04 + R() * 0.08, nz, 0.75 + w.power * 0.25, d.mob);
      if (w.chunks) { g.gibs(d.x, d.y + (w.burst && !w.blast ? 1.6 : 1) * s, d.z, w.chunks, nx * 2.5, w.blast ? 3 : 2, nz * 2.5, s); g.spray(d.x, y, d.z, 0, 1, 0, 26, 5, d.mob, 4, 1); }
    }
    return rag;
  }
  blast(x: number, y: number, z: number, r: number) { if (r <= 0) return; this.boom = { x, y, z, r, t: 0 }; for (const d of this.list) d.blast(x, y, z, r); }
  /** Lebender wird getroffen */
  hit(x: number, y: number, z: number, dx: number, dy: number, dz: number, dmg: number, rot: boolean) { const k = Math.min(2, 0.6 + dmg / 40); this.gore.spray(x, y, z, dx, dy, dz, 7 * k, 4.5, rot, 1); this.gore.spray(x, y, z, -dx, -dy, -dz, 3 * k, 2, rot, 0, 0.9); if (Math.random() < 0.35 * k) this.gore.wall(x, y, z, dx, dy, dz, 0.35 + 0.15 * k, rot); }

  update(dt: number, eye: THREE.Vector3, zoom: number) {
    this.boom.t += dt;
    this.list = this.list.filter((d) => {
      if (!d.update(dt)) { d.fig.dispose(); this.bled.delete(d); return false; } d.fig.detail(d.mid.distanceTo(eye) * zoom);
      const o = this.bled.get(d); if (!o) return true; o.t += dt;
      // Aus frischen Wunden pumpt es noch kurz, danach sickert es in eine Lache
      if (!d.sink) for (const s of d.stumps) if (!s.limb && o.t < 1.8 && Math.random() < dt * 34 * (0.5 + 0.5 * Math.sin(o.t * 13))) { d.at(s.at, a); b.copy(a).sub(d.mid).normalize().multiplyScalar(2.6 * (1.3 - o.t * 0.5)); this.gore.drop(a.x, a.y, a.z, b.x + R() * 0.5, b.y + 0.9 + R() * 0.4, b.z + R() * 0.5, 0.014 + Math.random() * 0.016, o.rot, Math.random() < 0.3 ? 0.13 : 0); }
      if (!o.pool && d.settled) { o.pool = true; this.gore.pool(d.mid.x, d.mid.y, d.mid.z, (0.6 + Math.random() * 0.3) * Math.min(1.8, d.s), o.rot); } return true;
    });
    this.gore.update(dt, this.list);
  }
  /** Nur die Körper weg, Flecken bleiben */
  drop() { for (const d of this.list) d.fig.dispose(); this.list = []; this.bled.clear(); }
  clear() { this.drop(); this.gore.clear(); }
  /** Gleiche Map, neue Runde */
  move(w: World) { this.world = this.gore.world = w; }
}
