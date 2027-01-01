import * as THREE from 'three';
import type { World } from '../../shared/collision';
import { rng } from '../../shared/math';
import type { Air } from './wetterlage';

/** Höchste offene Fläche pro halben Meter. Unter Dächern bleibt es trocken */
export function roofMap(w: World, half: number): THREE.DataTexture {
  const n = Math.min(512, Math.ceil(half * 4)), d = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * half * 2, z = ((j + 0.5) / n - 0.5) * half * 2; let top = -60;
    for (const s of w.near(x, z, x, z)) if (!s.clip && x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1) top = Math.max(top, s.ramp === undefined ? s.y1 : (s.y0 + s.y1) / 2);
    d[j * n + i] = top;
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RedFormat, THREE.FloatType); t.needsUpdate = true; return t;
}

/** Gemeinsamer Anfang: jedes Teilchen lebt in einem Kasten, der mit der Kamera wandert und sich an den Rändern wiederholt */
const HEAD = `uniform float time,px,wide,base; uniform vec3 eye; uniform vec2 wind; uniform sampler2D roof; varying float k;
  float dach(vec2 p){ vec2 u=p/wide+.5; return u.x<0.||u.y<0.||u.x>1.||u.y>1.?base:max(base,texture2D(roof,u).r); }`;

/** Alles, was vom Himmel fällt oder durch die Luft weht: Regen, Schnee oder Sand. Ein Draw-Call, gerechnet wird nur im Vertex-Shader. */
export class Fall {
  group = new THREE.Group(); readonly roof: THREE.DataTexture; private u: Record<string, THREE.IUniform>; private trash: { dispose(): void }[] = [];

  /** base: Höhe von Wasser oder Abgrund, tiefer fällt nichts */
  constructor(w: World, half: number, air: Air, level: 0 | 1 | 2, base: number, light: THREE.Color) {
    this.roof = roofMap(w, half); this.trash.push(this.roof);
    this.u = { time: { value: 0 }, eye: { value: new THREE.Vector3() }, px: { value: 600 }, roof: { value: this.roof }, wide: { value: half * 2 }, base: { value: base }, wind: { value: new THREE.Vector2(0.9, 0.4).multiplyScalar(air.wind) }, tint: { value: light } };
    if (air.snow) this.points([160, 700, 1800][level] * air.snow, false); if (air.dust) this.points([120, 500, 1300][level], true); if (air.rain) this.rain(Math.round([260, 900, 2400][level] * air.rain), Math.round([0, 160, 420][level] * air.rain));
  }
  private put(o: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material) { o.frustumCulled = false; o.renderOrder = 5; o.name = 'wetter'; this.trash.push(g, m); this.group.add(o); }

  private points(count: number, sand: boolean) {
    const g = new THREE.BufferGeometry(), r = rng(31), p = new Float32Array(Math.round(count) * 3); for (let i = 0; i < p.length; i++) p[i] = r(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.u,
      vertexShader: `${HEAD}
        void main(){ vec3 box=vec3(34.,${sand ? '9.' : '18.'},34.); float q=fract(position.x*91.7);
          vec3 w=position*box; ${sand ? 'w.y+=sin(time*1.3+q*40.)*.5-time*.2; w.xz+=time*wind*(7.+q*7.)+vec2(sin(time*2.+q*50.),cos(time*1.7+q*30.))*.3;' : 'w.y-=time*(1.1+q*.9); w.xz+=vec2(sin(time*.7+q*40.),cos(time*.6+q*70.))*.5+time*wind*(.8+q);'}
          w=mod(w-eye+box*.5,box)+eye-box*.5; float top=dach(w.xz);
          vec4 m=viewMatrix*vec4(w,1.); gl_Position=projectionMatrix*m; float z=-m.z; k=smoothstep(.6,2.,z)*smoothstep(17.,11.,z);
          if(w.y<top||z<.3){ gl_Position=vec4(2.,2.,2.,1.); } gl_PointSize=clamp((${sand ? '.03+q*.05' : '.05+q*.045'})*px*projectionMatrix[1][1]*.5/z,1.,px*.02); }`,
      fragmentShader: `varying float k; uniform vec3 tint; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(${sand ? 'vec3(.72,.5,.3)*(.5+.5*tint)' : 'vec3(.97,.98,1.)'},smoothstep(.5,.2,d)*k*${sand ? '.75' : '.85'});
        #include <colorspace_fragment>
      }` });
    this.put(new THREE.Points(g, m), g, m);
  }

  /** Streifen in der Luft und kleine Kronen, wo sie aufschlagen */
  private rain(drops: number, splashes: number) {
    const g = new THREE.InstancedBufferGeometry(), r = rng(57), n = drops + splashes, seed = new Float32Array(n * 4); for (let i = 0; i < n; i++) { seed[i * 4] = r(); seed[i * 4 + 1] = r(); seed[i * 4 + 2] = r(); seed[i * 4 + 3] = i < drops ? 0 : 1; }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = n;
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u,
      vertexShader: `${HEAD} attribute vec4 seed; varying vec2 c; varying float sp;
        void main(){ c=position.xy; sp=seed.w; float q=fract(seed.x*91.7+seed.z*13.1);
          if(seed.w<.5){ vec3 box=vec3(26.,16.,26.), v=vec3(wind.x*3.,-15.-q*5.,wind.y*3.), w=seed.xyz*box+v*time;
            w=mod(w-eye+box*.5,box)+eye-box*.5; float z=distance(w,eye); k=smoothstep(1.2,4.,z)*smoothstep(13.,8.,z)*(.5+.5*q);
            vec3 dir=normalize(v), side=normalize(cross(dir,w-eye)); float len=.38+.3*q, top=dach(w.xz);
            // Weit weg wird der Streifen breiter und dafür blasser, sonst flimmert er
            float wd=max(.009,z*1.1/px/projectionMatrix[1][1]*2.); k*=min(1.,.009/wd*3.2)*1.3; vec3 p=w-dir*len*position.y+side*position.x*wd;
            gl_Position=w.y<top?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.); }
          else { float t=time*2.6+seed.y*40., id=floor(t), a=fract(t); vec2 h=fract(sin(vec2(id*12.9+seed.x*78.2,id*39.3+seed.z*37.7))*43758.5), box=vec2(20.); vec2 s=mod(h*box-eye.xz+box*.5,box)+eye.xz-box*.5; float top=dach(s);
            vec3 w=vec3(s.x,top+.01,s.y); float z=distance(w,eye); k=(1.-a)*smoothstep(11.,6.,z)*.55; vec3 side=normalize(cross(vec3(0.,1.,0.),w-eye));
            vec3 p=w+side*position.x*(.05+.16*a)+vec3(0.,position.y*(.03+.11*sin(a*3.14)),0.); gl_Position=top<=base&&base<-3.?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.); } }`,
      fragmentShader: `varying vec2 c; varying float k,sp; uniform vec3 tint; void main(){ float a=sp<.5?(1.-abs(c.x)*2.)*smoothstep(0.,.3,c.y)*smoothstep(1.,.6,c.y)*.8:(smoothstep(.13,.0,length(vec2(abs(c.x)-.3,c.y*.8-.45)))+smoothstep(.15,0.,length(vec2(c.x,c.y*.8-.62)))+smoothstep(.5,.2,abs(c.x))*smoothstep(.2,0.,c.y)*.5); gl_FragColor=vec4(tint,a*min(k,1.));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    this.put(new THREE.Mesh(g, m), g, m);
  }
  update(time: number, cam: THREE.Camera, height: number) { const u = this.u; u.time.value = time; u.px.value = height; (u.eye.value as THREE.Vector3).setFromMatrixPosition(cam.matrixWorld); }
  dispose() { for (const t of this.trash) t.dispose(); }
}

/** Lichthof um jede Lampe: je dichter Nebel oder Regen, desto größer. Ein Draw-Call für alle Lampen der Map */
export function halos(l: { x: number; y: number; z: number; c: number[]; k: number }[], fog: number, time: { value: number }): THREE.Points | null {
  if (!l.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(l.flatMap((a) => [a.x, a.y, a.z]), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(l.flatMap((a) => a.c.map((v) => v * a.k)), 3));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time, px: { value: 600 }, fog: { value: fog } },
    vertexShader: `attribute vec3 color; varying vec3 c; uniform float px,fog; void main(){ vec4 m=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; float z=-m.z; float size=(.9+2.6*fog)*px*projectionMatrix[1][1]/max(z,.3); gl_PointSize=min(size,px*.55); c=color*smoothstep(.6,2.5,z)*smoothstep(90.,40.,z)*(.16+.3*fog)*min(1.,px*.55/size); if(z<.3) gl_Position=vec4(2.,2.,2.,1.); }`,
    fragmentShader: 'varying vec3 c; void main(){ float d=length(gl_PointCoord-.5)*2., a=max(0.,1.-d); gl_FragColor=vec4(c*(a*a*.55+a*a*a*a*a*a*.9),1.); }',
  });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 6; o.name = 'wetter'; return o;
}
