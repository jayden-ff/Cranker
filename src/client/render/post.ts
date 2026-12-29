import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { Gfx } from '../settings';
import { Temporal } from './temporal';

const vs = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';

/** Nachbearbeitung nur auf Hoch und Ultra: Umgebungsverdeckung, Lichtstrahlen, Leuchten, Farbabstimmung. */
export class Post {
  private scene: THREE.WebGLRenderTarget; private half: THREE.WebGLRenderTarget; private comp: THREE.WebGLRenderTarget;
  private quad = new FullScreenQuad(); private ao: THREE.ShaderMaterial; private mix: THREE.ShaderMaterial; private out: THREE.ShaderMaterial; private bloom: UnrealBloomPass | null;
  private sun = new THREE.Vector3(); private useHalf: boolean;
  /** Gedächtnisbild statt Mehrfach-Abtastung; `part` ist der Anteil der Auflösung, der pro Bild wirklich gezeichnet wird */
  temporal: Temporal | null; part = 1; odd = true; private fresh = 3; private w = 1; private h = 1;

  constructor(private r: THREE.WebGLRenderer, g: Gfx, sunDir: [number, number, number], sunColor: number, haze: number, private light: THREE.DirectionalLight, base: number) {
    // Mit echten Schatten wird die Luft abgetastet, sonst reicht der alte Trick im Bildraum
    const vol = g.shafts && g.shadows > 0;
    const tm = g.msaa === 1; this.temporal = tm ? new Temporal() : null;
    const hdr = { type: THREE.HalfFloatType };
    this.scene = new THREE.WebGLRenderTarget(1, 1, { ...hdr, samples: g.msaa > 1 ? g.msaa : 0, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
    this.half = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }); this.comp = new THREE.WebGLRenderTarget(1, 1, { ...hdr, depthBuffer: false });
    this.sun.set(...sunDir).normalize(); this.useHalf = true;
    this.ao = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, defines: { N: tm ? 7 : g.ao === 2 ? 18 : 10, AO: g.ao > 0 ? 1 : 0, SHAFTS: g.shafts && !vol ? 1 : 0, VOL: vol ? 1 : 0, STEPS: tm ? 6 : 20 },
      uniforms: { tD: { value: null }, inv: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, sun: { value: new THREE.Vector3() }, sunW: { value: this.sun }, camW: { value: new THREE.Matrix4() }, smM: { value: new THREE.Matrix4() }, tS: { value: null }, R: { value: new THREE.Vector2(1, 1) }, roll: { value: 0 }, base: { value: base } }, vertexShader: vs,
      fragmentShader: `varying vec2 vUv; uniform sampler2D tD; uniform mat4 inv,proj,camW,smM; uniform vec2 px,R; uniform vec3 sun,sunW; uniform float base,roll;
        #if VOL
        uniform highp sampler2DShadow tS;
        #endif
        float dep(vec2 u){ return textureLod(tD,clamp(u,px*.5,1.-px*.5)*R,0.).x; }
        vec3 vp(vec2 u){ vec4 p=inv*vec4(vec3(u,dep(u))*2.-1.,1.); return p.xyz/p.w; }
        float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
        void main(){ float d=dep(vUv), occ=1., sh=0., no=fract(ign(gl_FragCoord.xy)+roll);
          #if AO
          if(d<1.){ vec3 p=vp(vUv); if(p.z<-.9){ vec3 dx1=vp(vUv+vec2(px.x,0.))-p,dx2=p-vp(vUv-vec2(px.x,0.)),dy1=vp(vUv+vec2(0.,px.y))-p,dy2=p-vp(vUv-vec2(0.,px.y));
            vec3 n=normalize(cross(abs(dx1.z)<abs(dx2.z)?dx1:dx2,abs(dy1.z)<abs(dy2.z)?dy1:dy2)); float R=.75,s=0.,rad=R*proj[1][1]*.5/-p.z;
            for(int i=0;i<N;i++){ float f=(float(i)+no)/float(N),a=(float(i)+no)*2.399963; vec2 u=vUv+vec2(cos(a)*proj[0][0]/proj[1][1],sin(a))*rad*sqrt(f); vec3 v=vp(u)-p; float l=length(v)+1e-4; s+=max(0.,dot(n,v)/l-.12)*smoothstep(R*1.6,0.,l); }
            occ=clamp(1.-s*2.1/float(N),0.,1.); } }
          #endif
          #if SHAFTS
          if(sun.z>0.){ vec2 st=(sun.xy-vUv)/20.,u=vUv+st*no; float w=1.; for(int i=0;i<20;i++){ sh+=step(1.,dep(u))*w; w*=.94; u+=st; } sh=sh/11.8*exp(-length((sun.xy-vUv)*vec2(1.6,1.))*2.6)*sun.z; }
          #endif
          // Dunst: unten dichter als oben, zur Sonne hin heller
          vec3 e=vp(vUv), o=camW[3].xyz, D=mat3(camW)*e; float L=min(length(D),160.); D=normalize(D); float mu=max(dot(D,sunW),0.), ph=.22+.5*pow(mu,3.)+1.3*pow(mu,14.);
          float yk=D.y*.11, h0=exp(-max(o.y-base,0.)*.11), hz=1.-exp(-.0034*h0*(abs(yk)<1e-3?L:(1.-exp(-min(yk*L,60.)))/yk));
          #if VOL
          float M=min(L,70.), st=M/float(STEPS), t=st*no, a=0.; for(int i=0;i<STEPS;i++){ vec3 w=o+D*t; vec3 q=(smM*vec4(w,1.)).xyz; float l=(q.x<0.||q.x>1.||q.y<0.||q.y>1.||q.z>1.)?1.:texture(tS,vec3(q.xy,q.z-.001)); a+=l*exp(-max(w.y-base,0.)*.09)*st; t+=st; }
          sh=min(1.,a*.0085*ph);
          #else
          sh+=hz*ph*.3;
          #endif
          gl_FragColor=vec4(occ,sh,hz,1.); }`,
    });
    this.mix = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, defines: { HALF: this.useHalf ? 1 : 0, FEW: tm ? 1 : 0 }, uniforms: { tC: { value: null }, tH: { value: null }, px: { value: new THREE.Vector2() }, RH: { value: new THREE.Vector2(1, 1) }, sunC: { value: new THREE.Color(sunColor) }, hazeC: { value: new THREE.Color(haze) } }, vertexShader: vs,
      fragmentShader: `varying vec2 vUv; uniform sampler2D tC,tH; uniform vec2 px,RH; uniform vec3 sunC,hazeC;
        void main(){ vec4 t=texelFetch(tC,ivec2(gl_FragCoord.xy),0); vec3 c=t.rgb;
          #if HALF
          vec3 a=vec3(0.);
          #if FEW
          for(int y=0;y<2;y++) for(int x=0;x<2;x++) a+=textureLod(tH,min(vUv*RH+(vec2(x,y)*2.-1.)*px,RH-px*.5),0.).rgb*4.;
          #else
          for(int y=-1;y<=2;y++) for(int x=-1;x<=2;x++) a+=textureLod(tH,min(vUv*RH+(vec2(x,y)-.5)*px,RH-px*.5),0.).rgb;
          #endif
          a/=16.; c*=mix(vec3(.1,.09,.11),vec3(1.),a.x); c=mix(c,hazeC,a.z*.62)+sunC*a.y*.55;
          #endif
          gl_FragColor=vec4(min(c,vec3(40.)),t.a); }`,
    });
    this.out = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, defines: { FILM: g.film ? 1 : 0, GLOW: tm && g.bloom ? 1 : 0, // Frisch aufgedeckte Stellen haben noch kein Gedächtnis (Alpha), die werden nicht nachgeschärft
        SHARP: tm ? 'mix(.2,.75,clamp((t.a-1.)*.25,0.,1.))' : '.35' }, uniforms: { tC: { value: null }, tG: { value: null }, px: { value: new THREE.Vector2() }, time: { value: 0 } }, vertexShader: vs,
      fragmentShader: `varying vec2 vUv; uniform sampler2D tC,tG; uniform vec2 px; uniform float time;
        void main(){ vec2 q=vUv-.5; float r2=dot(q,q); vec4 t=texture2D(tC,vUv); vec3 c=t.rgb;
        #if FILM
        // Farbsaum nur ganz am Rand, die Bildmitte bleibt zum Zielen scharf
        vec2 o=q*smoothstep(.12,.5,r2)*.0035; c.r=texture2D(tC,vUv+o).r; c.b=texture2D(tC,vUv-o).b;
        vec3 m=(texture2D(tC,vUv+vec2(px.x,0.)).rgb+texture2D(tC,vUv-vec2(px.x,0.)).rgb+texture2D(tC,vUv+vec2(0.,px.y)).rgb+texture2D(tC,vUv-vec2(0.,px.y)).rgb)*.25; c=max(vec3(0.),c+clamp((c-m)*SHARP,-.12,.12));
        #endif
        #if GLOW
        c+=texture2D(tG,vUv).rgb;
        #endif
        c*=1.-r2*.5; float l=dot(c,vec3(.2126,.7152,.0722)); c=max(vec3(0.),mix(vec3(l),c,1.16)); gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #if FILM
        { vec3 g=gl_FragColor.rgb; float k=dot(g,vec3(.2126,.7152,.0722)); g*=mix(vec3(.9,1.,1.1),vec3(1.05,1.,.93),smoothstep(.02,.5,k)); g=mix(g,g*g*(3.-2.*g),.3); gl_FragColor.rgb=g; }
        #endif
        #include <colorspace_fragment>
        #if FILM
        gl_FragColor.rgb+=(fract(52.9829189*fract(dot(gl_FragCoord.xy+time*61.,vec2(.06711056,.00583715))))-.5)*.022;
        #endif
      }`,
    });
    this.bloom = g.bloom ? new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.6, 1.25) : null;
  }
  /** Wohin die Szene gezeichnet wird. Damit übersetzt der Browser vorab genau die Shader, die später gebraucht werden. */
  get target() { return this.scene; }
  size(w: number, h: number) {
    this.fresh = 3;
    this.w = w; this.h = h; this.scene.setSize(w, h); this.comp.setSize(w, h); this.half.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1)); this.bloom?.setSize(w, h); this.temporal?.size(w, h); this.out.uniforms.px.value.set(1 / w, 1 / h);
  }
  render(s: THREE.Scene, cam: THREE.PerspectiveCamera) {
    const r = this.r, tm = this.temporal, W = this.w, H = this.h, HW = this.half.width, HH = this.half.height;
    // Weniger Punkte heißt nur kleinerer Ausschnitt in denselben Texturen, deshalb darf sich der Anteil jedes Bild ändern
    const w = tm ? Math.max(16, Math.round(W * this.part)) : W, h = tm ? Math.max(16, Math.round(H * this.part)) : H, hw = Math.min(HW, Math.max(1, w >> 1)), hh = Math.min(HH, Math.max(1, h >> 1));
    this.scene.viewport.set(0, 0, w, h); this.comp.viewport.set(0, 0, w, h); this.half.viewport.set(0, 0, hw, hh);
    tm?.begin(cam, w, h);
    r.setRenderTarget(this.scene); r.clear(); r.render(s, cam);
    if (this.useHalf) {
      const u = this.ao.uniforms; u.tD.value = this.scene.depthTexture; u.px.value.set(1 / w, 1 / h); u.R.value.set(w / W, h / H); u.roll.value = tm ? (tm.frame * 0.618034) % 1 : 0; u.inv.value.copy(cam.projectionMatrixInverse); u.proj.value.copy(cam.projectionMatrix); u.camW.value.copy(cam.matrixWorld); u.smM.value.copy(this.light.shadow.matrix); u.tS.value = this.light.shadow.map?.depthTexture ?? null;
      const p = this.sun.clone().multiplyScalar(500).add(cam.position), f = cam.getWorldDirection(new THREE.Vector3()).dot(this.sun); p.project(cam); u.sun.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, Math.max(0, Math.min(1, f * 2)));
      this.pass(this.ao, this.half);
    }
    const m = this.mix.uniforms; m.tC.value = this.scene.texture; m.tH.value = this.half.texture; m.px.value.set(1 / HW, 1 / HH); m.RH.value.set(hw / HW, hh / HH); this.pass(this.mix, this.comp);
    let img = this.comp; const o = this.out.uniforms;
    if (tm) { img = tm.resolve(this.comp.texture, this.scene.depthTexture!, (q, t) => this.pass(q, t)); tm.end(cam); }
    if (this.bloom) {
      // Das Leuchten darf nicht ins Gedächtnis geraten, sonst schaukelt es sich auf
      this.bloom.blendMaterial.colorWrite = !tm;
      // Weiches Leuchten ändert sich langsam: jedes zweite Bild genügt, im Wechsel mit dem Pfützenspiegel
      if (!tm || this.fresh > 0 || this.odd) { this.fresh--; this.bloom.render(r, img, img, 0, false); }
      o.tG.value = this.bloom.renderTargetsHorizontal[0].texture;
    }
    o.tC.value = img.texture; o.time.value = (o.time.value + 0.37) % 7; this.pass(this.out, null);
  }
  private pass(m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget | null) { this.quad.material = m; this.r.setRenderTarget(t); this.quad.render(this.r); }
  dispose() { this.scene.depthTexture?.dispose(); for (const t of [this.scene, this.half, this.comp]) t.dispose(); for (const m of [this.ao, this.mix, this.out]) m.dispose(); this.temporal?.dispose(); this.bloom?.dispose(); this.quad.dispose(); }
}
