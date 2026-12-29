import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { Gfx } from '../settings';

const vs = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';

/** Nachbearbeitung nur auf Hoch und Ultra: Umgebungsverdeckung, Lichtstrahlen, Leuchten, Farbabstimmung. */
export class Post {
  private scene: THREE.WebGLRenderTarget; private half: THREE.WebGLRenderTarget; private comp: THREE.WebGLRenderTarget;
  private quad = new FullScreenQuad(); private ao: THREE.ShaderMaterial; private mix: THREE.ShaderMaterial; private out: THREE.ShaderMaterial; private bloom: UnrealBloomPass | null;
  private sun = new THREE.Vector3(); private useHalf: boolean;

  constructor(private r: THREE.WebGLRenderer, g: Gfx, sunDir: [number, number, number], sunColor: number) {
    const hdr = { type: THREE.HalfFloatType };
    this.scene = new THREE.WebGLRenderTarget(1, 1, { ...hdr, samples: g.msaa, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
    this.half = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }); this.comp = new THREE.WebGLRenderTarget(1, 1, { ...hdr, depthBuffer: false });
    this.sun.set(...sunDir).normalize(); this.useHalf = g.ao > 0 || g.shafts;
    this.ao = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, defines: { N: g.ao === 2 ? 18 : 10, AO: g.ao > 0 ? 1 : 0, SHAFTS: g.shafts ? 1 : 0 },
      uniforms: { tD: { value: null }, inv: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, sun: { value: new THREE.Vector3() } }, vertexShader: vs,
      fragmentShader: `varying vec2 vUv; uniform sampler2D tD; uniform mat4 inv,proj; uniform vec2 px; uniform vec3 sun;
        vec3 vp(vec2 u){ vec4 p=inv*vec4(vec3(u,texture2D(tD,u).x)*2.-1.,1.); return p.xyz/p.w; }
        float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
        void main(){ float d=texture2D(tD,vUv).x, occ=1., sh=0., no=ign(gl_FragCoord.xy);
          #if AO
          if(d<1.){ vec3 p=vp(vUv); if(p.z<-.9){ vec3 dx1=vp(vUv+vec2(px.x,0.))-p,dx2=p-vp(vUv-vec2(px.x,0.)),dy1=vp(vUv+vec2(0.,px.y))-p,dy2=p-vp(vUv-vec2(0.,px.y));
            vec3 n=normalize(cross(abs(dx1.z)<abs(dx2.z)?dx1:dx2,abs(dy1.z)<abs(dy2.z)?dy1:dy2)); float R=.75,s=0.,rad=R*proj[1][1]*.5/-p.z;
            for(int i=0;i<N;i++){ float f=(float(i)+no)/float(N),a=(float(i)+no)*2.399963; vec2 u=vUv+vec2(cos(a)*proj[0][0]/proj[1][1],sin(a))*rad*sqrt(f); vec3 v=vp(u)-p; float l=length(v)+1e-4; s+=max(0.,dot(n,v)/l-.12)*smoothstep(R*1.6,0.,l); }
            occ=clamp(1.-s*2.1/float(N),0.,1.); } }
          #endif
          #if SHAFTS
          if(sun.z>0.){ vec2 st=(sun.xy-vUv)/20.,u=vUv+st*no; float w=1.; for(int i=0;i<20;i++){ sh+=step(1.,texture2D(tD,clamp(u,0.,1.)).x)*w; w*=.94; u+=st; } sh=sh/11.8*exp(-length((sun.xy-vUv)*vec2(1.6,1.))*2.6)*sun.z; }
          #endif
          gl_FragColor=vec4(occ,sh,0.,1.); }`,
    });
    this.mix = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, defines: { HALF: this.useHalf ? 1 : 0 }, uniforms: { tC: { value: null }, tH: { value: null }, px: { value: new THREE.Vector2() }, sunC: { value: new THREE.Color(sunColor) } }, vertexShader: vs,
      fragmentShader: `varying vec2 vUv; uniform sampler2D tC,tH; uniform vec2 px; uniform vec3 sunC;
        void main(){ vec3 c=texture2D(tC,vUv).rgb;
          #if HALF
          vec2 a=vec2(0.); for(int y=-1;y<=2;y++) for(int x=-1;x<=2;x++) a+=texture2D(tH,vUv+(vec2(x,y)-.5)*px).rg; a/=16.; c=c*mix(vec3(.16,.13,.14),vec3(1.),a.x)+sunC*a.y*.34;
          #endif
          gl_FragColor=vec4(min(c,vec3(40.)),1.); }`,
    });
    this.out = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms: { tC: { value: null } }, vertexShader: vs,
      fragmentShader: `varying vec2 vUv; uniform sampler2D tC; void main(){ vec3 c=texture2D(tC,vUv).rgb; vec2 q=vUv-.5; c*=1.-dot(q,q)*.42; float l=dot(c,vec3(.2126,.7152,.0722)); c=max(vec3(0.),mix(vec3(l),c,1.1)); gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    this.bloom = g.bloom ? new UnrealBloomPass(new THREE.Vector2(256, 256), 0.28, 0.55, 1.15) : null;
  }
  size(w: number, h: number) {
    this.scene.setSize(w, h); this.comp.setSize(w, h); const a = Math.max(1, w >> 1), b = Math.max(1, h >> 1); this.half.setSize(a, b); this.bloom?.setSize(w, h);
    this.ao.uniforms.px.value.set(1 / w, 1 / h); this.mix.uniforms.px.value.set(1 / a, 1 / b);
  }
  render(s: THREE.Scene, cam: THREE.PerspectiveCamera) {
    const r = this.r;
    r.setRenderTarget(this.scene); r.clear(); r.render(s, cam);
    if (this.useHalf) {
      const u = this.ao.uniforms; u.tD.value = this.scene.depthTexture; u.inv.value.copy(cam.projectionMatrixInverse); u.proj.value.copy(cam.projectionMatrix);
      const p = this.sun.clone().multiplyScalar(500).add(cam.position), f = cam.getWorldDirection(new THREE.Vector3()).dot(this.sun); p.project(cam); u.sun.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, Math.max(0, Math.min(1, f * 2)));
      this.pass(this.ao, this.half);
    }
    this.mix.uniforms.tC.value = this.scene.texture; this.mix.uniforms.tH.value = this.half.texture; this.pass(this.mix, this.comp);
    this.bloom?.render(r, this.comp, this.comp, 0, false);
    this.out.uniforms.tC.value = this.comp.texture; this.pass(this.out, null);
  }
  private pass(m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget | null) { this.quad.material = m; this.r.setRenderTarget(t); this.quad.render(this.r); }
  dispose() { this.scene.depthTexture?.dispose(); for (const t of [this.scene, this.half, this.comp]) t.dispose(); for (const m of [this.ao, this.mix, this.out]) m.dispose(); this.bloom?.dispose(); this.quad.dispose(); }
}
