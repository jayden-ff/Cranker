import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/**
 * TAA: jedes Bild wird mit weniger Punkten und leicht verschobenem Raster gezeichnet und in ein volles Bild
 * einsortiert, das sich die letzten Bilder merkt. Steht etwas still, sammelt sich mehr Schärfe an als bei echter 1,5-facher Auflösung.
 * Für Bewegung wird jeder Punkt an seinen alten Platz zurückgerechnet: die Karte über die Tiefe, Figuren (sie tragen
 * eine Marke im Alphakanal) mit ihrem eigenen Versatz, die Waffe klebt am Bildschirm. Was nicht mehr passt, wird an die Nachbarn angeglichen.
 */
export const MAX_BODIES = 12;
/** Wo steht wer, und wie weit ist er seit dem letzten Bild gewandert? */
export interface Body { x: number; y: number; z: number; dx: number; dy: number; dz: number }

const halton = (i: number, b: number) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

export class Temporal {
  private hist: THREE.WebGLRenderTarget[]; private at = 0; private n = 0; private w = 1; private h = 1;
  private cur = new THREE.Matrix4(); private prev = new THREE.Matrix4(); private keep = new THREE.Matrix4(); private keepInv = new THREE.Matrix4(); private last = new THREE.Vector3(); private fresh = true; private jit = new THREE.Vector2();
  mat: THREE.ShaderMaterial; bodies: Body[] = [];

  constructor() {
    this.hist = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
    this.mat = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: {
        tC: { value: null }, tD: { value: null }, tP: { value: null }, isz: { value: new THREE.Vector2() }, osz: { value: new THREE.Vector2() }, texSz: { value: new THREE.Vector2() }, jit: { value: this.jit },
        inv: { value: new THREE.Matrix4() }, now: { value: this.cur }, old: { value: this.prev }, nb: { value: 0 }, fresh: { value: 1 },
        bp: { value: Array.from({ length: MAX_BODIES }, () => new THREE.Vector3()) }, bd: { value: Array.from({ length: MAX_BODIES }, () => new THREE.Vector3()) },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D tC,tP; uniform highp sampler2D tD; uniform vec2 isz,osz,jit; uniform mat4 inv,now,old; uniform int nb; uniform float fresh; uniform vec3 bp[${MAX_BODIES}],bd[${MAX_BODIES}];
        vec3 enc(vec3 c){ c/=1.+max(c.r,max(c.g,c.b)); return vec3(dot(c,vec3(.25,.5,.25)),(c.r-c.b)*.5,dot(c,vec3(-.25,.5,-.25))); }
        vec3 dec(vec3 y){ float t=y.x-y.z; vec3 c=max(vec3(0.),vec3(t+y.y,y.x+y.z,t-y.y)); return c/max(1e-3,1.-max(c.r,max(c.g,c.b))); }
        // Catmull-Rom mit fünf Zugriffen: das Gedächtnis bleibt beim Verschieben scharf
        vec4 hist(vec2 u){ vec2 p=u*osz,c=floor(p-.5)+.5,f=p-c; vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2; vec2 a=(c-1.)/osz,m=(c+w2/w12)/osz,z=(c+2.)/osz;
          vec4 r=texture2D(tP,m)*w12.x*w12.y; float s=w12.x*w12.y; vec4 k=vec4(w12.x*w0.y,w0.x*w12.y,w3.x*w12.y,w12.x*w3.y);
          r+=texture2D(tP,vec2(m.x,a.y))*k.x+texture2D(tP,vec2(a.x,m.y))*k.y+texture2D(tP,vec2(z.x,m.y))*k.z+texture2D(tP,vec2(m.x,z.y))*k.w; s+=k.x+k.y+k.z+k.w; return max(vec4(0.),r/s); }
        void main(){ vec2 p=vUv*isz+jit; ivec2 hi=ivec2(isz)-1, c=ivec2(floor(p)); vec2 up=osz/isz;
          vec3 m1=vec3(0.),m2=vec3(0.),sum=vec3(0.); float ws=0.,best=0.,dmin=2.,mark=1.; vec2 dq=vec2(.5);
          for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ ivec2 q=clamp(c+ivec2(x,y),ivec2(0),hi); vec4 t=texelFetch(tC,q,0); vec3 s=enc(t.rgb); vec2 d=vec2(c+ivec2(x,y))+.5-p; float r=dot(d,d),w=exp(-3.2*r);
            m1+=s; m2+=s*s; sum+=s*w; ws+=w; best=max(best,exp(-1.1*dot(d*up,d*up)));
            if(x==0||y==0){ float z=texelFetch(tD,q,0).x; if(z<dmin){ dmin=z; dq=vec2(q)+.5; mark=t.a; } } }
          vec3 col=sum/ws; m1/=9.; m2=sqrt(max(vec3(0.),m2/9.-m1*m1));
          vec4 wp=inv*vec4(vec3(dq/isz,dmin)*2.-1.,1.); vec3 P=wp.xyz/wp.w,O=P; float cap=12.;
          vec4 a=now*vec4(P,1.); vec2 vel=vec2(0.);
          if(a.w>.9){ if(mark<.7){ float near=6.; for(int i=0;i<${MAX_BODIES};i++){ if(i>=nb) break; vec3 e=P-bp[i]; e.y-=.9; float q=dot(e,e); if(q<near){ near=q; O=P-bd[i]; } } cap=5.; }
            vec4 b=old*vec4(O,1.); vel=(a.xy/a.w-b.xy/b.w)*.5; } else cap=5.;
          vec2 u=vUv-vel; float mv=length(vel*osz); cap=mix(cap,min(cap,6.),smoothstep(.5,12.,mv));
          vec4 h=hist(u); float W=h.a; if(fresh>.5||u.x<0.||u.y<0.||u.x>1.||u.y>1.) W=0.;
          vec3 ho=enc(h.rgb); float g=mix(1.35,1.,smoothstep(0.,4.,mv)); vec3 lo=min(m1-m2*g,col),up2=max(m1+m2*g,col),hc=clamp(ho,lo,up2); W*=1.-.6*smoothstep(.04,.25,length(ho-hc));
          best=max(best,.06); W=min(W+best,cap); gl_FragColor=vec4(dec(mix(hc,col,clamp(best/W,0.,1.))),W); }`,
    });
  }
  size(w: number, h: number) { this.w = w; this.h = h; for (const t of this.hist) t.setSize(w, h); this.fresh = true; }
  get frame() { return this.n; }

  /** Vor dem Zeichnen: Kamera um einen Bruchteil eines Punkts verschieben. */
  begin(cam: THREE.PerspectiveCamera, iw: number, ih: number) {
    cam.updateMatrixWorld(); this.n = (this.n + 1) % 1024; this.keep.copy(cam.projectionMatrix); this.keepInv.copy(cam.projectionMatrixInverse);
    if (cam.position.distanceToSquared(this.last) > 9) this.fresh = true; this.last.copy(cam.position);
    this.cur.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); if (this.fresh) this.prev.copy(this.cur);
    const i = (this.n % 32) + 1; this.jit.set(halton(i, 2) - 0.5, halton(i, 3) - 0.5);
    const e = cam.projectionMatrix.elements; e[8] -= 2 * this.jit.x / iw; e[9] -= 2 * this.jit.y / ih; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    const u = this.mat.uniforms; u.inv.value.copy(cam.matrixWorld).multiply(cam.projectionMatrixInverse); u.isz.value.set(iw, ih); u.osz.value.set(this.w, this.h);
  }
  end(cam: THREE.PerspectiveCamera) { cam.projectionMatrix.copy(this.keep); cam.projectionMatrixInverse.copy(this.keepInv); }

  resolve(color: THREE.Texture, depth: THREE.Texture, pass: (m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget) => void): THREE.WebGLRenderTarget {
    const u = this.mat.uniforms, next = this.hist[1 - this.at]; u.tC.value = color; u.tD.value = depth; u.tP.value = this.hist[this.at].texture; u.fresh.value = this.fresh ? 1 : 0;
    const l = this.bodies, k = Math.min(MAX_BODIES, l.length); u.nb.value = k; for (let i = 0; i < k; i++) { u.bp.value[i].set(l[i].x, l[i].y, l[i].z); u.bd.value[i].set(l[i].dx, l[i].dy, l[i].dz); }
    pass(this.mat, next); this.at = 1 - this.at; this.prev.copy(this.cur); this.fresh = false; return next;
  }
  dispose() { for (const t of this.hist) t.dispose(); this.mat.dispose(); }
}

/** Was sich bewegt und Schatten wirft, liegt zusätzlich auf dieser Ebene */
export const MOVING = 1;
const STILL = 2;

/** Steht für „überall unklar“, solange es noch keine Übersicht gibt */
export const UNKLAR = new THREE.DataTexture(new Uint8Array([0, 255, 0, 255]), 1, 1); UNKLAR.needsUpdate = true;

/**
 * Schatten-Flicken: die 4096er-Schattenkarte der Map wird genau einmal gezeichnet. Danach werden pro Bild nur die kleinen
 * Rechtecke repariert, in denen sich etwas bewegt hat, und nur die beweglichen Teile neu hineingezeichnet.
 */
export class ShadowPatch {
  private still: THREE.WebGLRenderTarget | null = null; private cam: THREE.OrthographicCamera; private depth = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.BackSide }); private quad = new FullScreenQuad(); private copy: THREE.ShaderMaterial;
  /** Übersicht: je Feld der nächste (r) und fernste (g) Schattenwerfer der Umgebung. 0 und 1 heißt: unklar, bitte genau nachsehen */
  readonly grob = { value: UNKLAR as THREE.Texture }; private over: { fest: THREE.WebGLRenderTarget; live: THREE.WebGLRenderTarget; kx: number; ky: number; put: THREE.ShaderMaterial } | null = null;
  private old: THREE.Vector4[] = []; private v = new THREE.Vector3(); private all = true;
  constructor(private r: THREE.WebGLRenderer, private light: THREE.DirectionalLight, private soft: boolean) {
    this.cam = light.shadow.camera.clone() as THREE.OrthographicCamera; light.shadow.autoUpdate = false; light.shadow.needsUpdate = true;
    this.copy = new THREE.ShaderMaterial({ colorWrite: false, depthFunc: THREE.AlwaysDepth, uniforms: { t: { value: null } }, vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'uniform highp sampler2D t; void main(){ gl_FragDepth=texelFetch(t,ivec2(gl_FragCoord.xy),0).x; gl_FragColor=vec4(0.); }' });
  }
  /** movers: Mittelpunkt und Radius von allem, was sich bewegt */
  update(sc: THREE.Scene, movers: { x: number; y: number; z: number; r: number }[]) {
    const map = this.light.shadow.map as THREE.WebGLRenderTarget | null; if (!map) return;
    const r = this.r, n = map.width, auto = r.autoClear, over = sc.overrideMaterial, c = this.cam; r.autoClear = false; sc.overrideMaterial = this.depth;
    c.matrixWorld.copy(this.light.shadow.camera.matrixWorld); c.matrixWorldInverse.copy(this.light.shadow.camera.matrixWorldInverse); c.matrixAutoUpdate = false; c.matrixWorldAutoUpdate = false;
    if (!this.still) {
      this.still = new THREE.WebGLRenderTarget(n, n, { depthTexture: new THREE.DepthTexture(n, n, THREE.UnsignedIntType), format: THREE.RedFormat, generateMipmaps: false }); this.copy.uniforms.t.value = this.still.depthTexture;
      sc.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.castShadow && !o.layers.isEnabled(MOVING)) o.layers.enable(STILL); });
      c.layers.set(STILL); r.setRenderTarget(this.still); r.clear(); r.render(sc, c); this.survey(n);
    }
    const now = movers.map((m) => { this.v.set(m.x, m.y, m.z).applyMatrix4(c.matrixWorldInverse).applyMatrix4(c.projectionMatrix); const rx = m.r / (c.right - c.left) * n + 3, ry = m.r / (c.top - c.bottom) * n + 3, x = (this.v.x * 0.5 + 0.5) * n, y = (this.v.y * 0.5 + 0.5) * n; const x0 = Math.max(0, Math.floor(x - rx)), y0 = Math.max(0, Math.floor(y - ry)); return new THREE.Vector4(x0, y0, Math.max(0, Math.min(n, Math.ceil(x + rx)) - x0), Math.max(0, Math.min(n, Math.ceil(y + ry)) - y0)); });
    const o = this.over!, m = o.live.width, live = (l: THREE.Vector4[], set: number) => { o.put.uniforms.set.value = set; for (const q of l) {
      if (!q.z || !q.w) continue; const x = Math.max(0, Math.floor(q.x / 8) - o.kx), y = Math.max(0, Math.floor(q.y / 8) - o.ky);
      o.live.scissor.set(x, y, Math.min(m, Math.ceil((q.x + q.z) / 8) + o.kx) - x, Math.min(m, Math.ceil((q.y + q.w) / 8) + o.ky) - y); r.setRenderTarget(o.live); this.quad.render(r);
    } };
    this.quad.material = o.put; live(this.all ? [new THREE.Vector4(0, 0, n, n)] : this.old, 0); live(now, 1);
    this.quad.material = this.copy; map.scissorTest = true;
    for (const q of this.all ? [new THREE.Vector4(0, 0, n, n)] : [...this.old, ...now]) { if (!q.z || !q.w) continue; map.scissor.copy(q); r.setRenderTarget(map); this.quad.render(r); }
    map.scissorTest = false; map.scissor.set(0, 0, n, n); this.old = now; this.all = false;
    c.layers.set(MOVING); r.setRenderTarget(map); if (movers.length) r.render(sc, c);
    r.setRenderTarget(null); r.autoClear = auto; sc.overrideMaterial = over;
  }
  /** Übersichtskarte einmal berechnen: Felder aus 8 x 8 Punkten, danach um die größte Streuung der Schattenstrahlen verbreitert */
  private survey(n: number) {
    const r = this.r, c = this.cam, m = n / 8, rt = () => new THREE.WebGLRenderTarget(m, m, { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter });
    const reach = this.soft ? 0.48 : 0, kx = Math.ceil((reach / (c.right - c.left) + 4 / n) * m) + 1, ky = Math.ceil((reach / (c.top - c.bottom) + 4 / n) * m) + 1;
    const mat = (body: string, u: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, ...u }, vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `uniform highp sampler2D t; uniform ivec2 d; uniform float set; void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec2 m=vec2(1.,0.); ${body} gl_FragColor=vec4(m,0.,1.); }` });
    // Der Rand von 0,0004 fängt die Rundung der halben Genauigkeit ab
    const pick = mat('for(int y=0;y<8;y++) for(int x=0;x<8;x++){ float z=texelFetch(t,p*8+ivec2(x,y),0).x; m=vec2(min(m.x,z),max(m.y,z)); } m+=vec2(-.0004,.0004);', {});
    const wide = mat(`for(int i=-${Math.max(kx, ky)};i<=${Math.max(kx, ky)};i++){ if(i<-d.x-d.y||i>d.x+d.y) continue; vec2 z=texelFetch(t,clamp(p+(d.x>0?ivec2(i,0):ivec2(0,i)),ivec2(0),ivec2(${m - 1})),0).xy; m=vec2(min(m.x,z.x),max(m.y,z.y)); }`, { d: { value: new THREE.Vector2(kx, 0) } });
    const put = mat('m=set>.5?vec2(0.,1.):texelFetch(t,p,0).xy;', { set: { value: 0 } }), a = rt(), b = rt(), live = rt(); live.scissorTest = true;
    const go = (q: THREE.ShaderMaterial, from: THREE.Texture, to: THREE.WebGLRenderTarget) => { q.uniforms.t.value = from; this.quad.material = q; r.setRenderTarget(to); this.quad.render(r); };
    go(pick, this.still!.depthTexture!, a); go(wide, a.texture, b); wide.uniforms.d.value = new THREE.Vector2(0, ky); go(wide, b.texture, a);
    put.uniforms.t.value = a.texture; b.dispose(); pick.dispose(); wide.dispose(); this.over = { fest: a, live, kx, ky, put }; this.grob.value = live.texture;
  }
  dispose() { this.over?.fest.dispose(); this.over?.live.dispose(); this.over?.put.dispose(); this.still?.depthTexture?.dispose(); this.still?.dispose(); this.depth.dispose(); this.copy.dispose(); this.quad.dispose(); }
}

/** Fragt die Grafikkarte, ob ein Gegenstand sichtbar ist. Die Antwort kommt ein, zwei Bilder später, gewartet wird nie. */
export class Seen {
  /** Im Zweifel sichtbar */ now = true; private q: WebGLQuery | null; private state: 'frei' | 'läuft' | 'fragt' = 'frei';
  constructor(private gl: WebGL2RenderingContext) { this.q = gl.createQuery(); }
  begin() {
    const gl = this.gl; if (!this.q) return;
    if (this.state === 'fragt' && gl.getQueryParameter(this.q, gl.QUERY_RESULT_AVAILABLE)) { this.now = !!gl.getQueryParameter(this.q, gl.QUERY_RESULT); this.state = 'frei'; }
    if (this.state === 'frei') { gl.beginQuery(gl.ANY_SAMPLES_PASSED, this.q); this.state = 'läuft'; }
  }
  end() { if (this.state === 'läuft') { this.gl.endQuery(this.gl.ANY_SAMPLES_PASSED); this.state = 'fragt'; } }
  dispose() { this.end(); this.gl.deleteQuery(this.q); this.q = null; }
}
