import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import type { MapDef } from '../../shared/maps';
import { rng } from '../../shared/math';
import type { Air } from './wetterlage';

/** Zufall für räumliches Rauschen: der zweite Kanal ist der erste, um (37, 17) verschoben. So liest ein Zugriff zwei Ebenen auf einmal */
function dice() {
  const n = 256, r = rng(811), d = new Uint8Array(n * n * 4), v = Uint8Array.from({ length: n * n }, () => r() * 256);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4; d[i] = v[y * n + x]; d[i + 1] = v[((y - 17 + n) % n) * n + ((x - 37 + n) % n)]; d[i + 2] = v[(y * 7 + x * 13 + 91) % v.length]; d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

const TILES = 16, /** s zwischen zwei Wolkenbildern */ SPAN = 24, EDGE = 1.07;
/** Himmelsrichtung auf eine Scheibe und zurück: der Zenit liegt in der Mitte, der Horizont am Rand */
const DISC = `vec2 toDisc(vec3 v){ return v.xz/(1.+max(v.y,-.06))/${EDGE}*.5+.5; } vec3 fromDisc(vec2 u){ vec2 p=(u*2.-1.)*${EDGE}; float q=dot(p,p); return vec3(2.*p.x,1.-q,2.*p.y)/(1.+q); }`;

/**
 * Räumliche Wolken, die beim Spielen fast nichts kosten: sie werden nicht pro Bildpunkt gerechnet, sondern in eine Karte des
 * ganzen Himmels gemalt, und zwar häppchenweise, ein Feld von 256 pro Bild. Der Himmel liest nur noch zwei fertige Karten,
 * schiebt sie mit dem Wind weiter und blendet langsam von einer zur nächsten.
 */
export class Clouds {
  private t: THREE.WebGLRenderTarget[]; private mat: THREE.ShaderMaterial; private quad: FullScreenQuad; private tile = TILES * TILES; private round = -1; private rnd = dice();
  readonly u = { cA: { value: null as THREE.Texture | null }, cB: { value: null as THREE.Texture | null }, cK: { value: new THREE.Vector3() }, tR: { value: this.rnd as THREE.Texture }, drift: { value: new THREE.Vector2() } };
  constructor(private r: THREE.WebGLRenderer, map: MapDef, air: Air, private moving: boolean, size: number) {
    const l = map.look, sun = new THREE.Vector3(...l.sun).normalize(), night = !!l.stars;
    this.t = Array.from({ length: moving ? 3 : 1 }, () => new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, depthBuffer: false }));
    this.u.drift.value.set(0.9, 0.4).multiplyScalar(0.0035 * (0.5 + air.wind * 1.6));
    this.mat = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, defines: { STEPS: 44 }, uniforms: { tR: { value: this.rnd }, sun: { value: sun }, sunC: { value: new THREE.Color(l.sunColor).multiplyScalar(night ? 0.22 : 0.55 + Math.min(1, l.sunPower / 3.2) * 0.75) }, top: { value: new THREE.Color(l.skyTop) }, hor: { value: new THREE.Color(l.skyHorizon) }, cover: { value: air.cover }, off: { value: new THREE.Vector3() }, size: { value: size } },
      vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `uniform sampler2D tR; uniform vec3 sun,sunC,top,hor,off; uniform float cover,size; ${DISC}
        float n3(vec3 x){ vec3 p=floor(x),f=fract(x); f=f*f*(3.-2.*f); vec2 uv=(p.xy+vec2(37.,17.)*p.z)+f.xy; vec2 g=textureLod(tR,(uv+.5)/256.,0.).yx; return mix(g.x,g.y,f.z); }
        // Dichte an einem Ort: große Ballen, daran mit feinerem Rauschen abgeknabbert. Unten flach, oben rund
        float dens(vec3 p,bool fine){ float h=(p.y-1.)/.95; if(h<0.||h>1.) return 0.; vec3 q=p*1.35+off; float big=n3(q*.9)*.6+n3(q*2.1+5.)*.4; float cv=mix(.14,.68,cover)+.3*(n3(vec3(q.xz*.21,3.).xzy)-.5);
          float shape=smoothstep(0.,.16,h)*smoothstep(1.,.35+.3*cover,h), d=big*shape-(1.-cv)*(.72+.1*h); if(d<=0.) return 0.; float e=n3(q*5.3)*.55+n3(q*11.7)*.3; if(fine) e+=n3(q*25.)*.15; else e+=.07; d-=(.5-.28*cover)*e*.42; return clamp(d*5.,0.,1.); }
        void main(){ vec3 v=fromDisc(gl_FragCoord.xy/size); if(v.y<-.03){ gl_FragColor=vec4(0.); return; }
          float y=max(v.y,0.)+.055, t0=1./y, t1=min(1.95/y,t0+9.), st=(t1-t0)/float(STEPS), no=.35+.3*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), T=1., mu=dot(v,sun);
          // Nach vorn gestreutes Licht macht den hellen Saum gegen die Sonne
          float ph=.55+.55*pow(max(mu,0.),8.)*2.2+.25*pow(max(mu,0.),40.)*3.; vec3 sum=vec3(0.), amb=mix(hor,top,.45); amb=mix(amb,vec3(dot(amb,vec3(.33))),.45)*(.84-.24*cover); vec3 sl=mix(sunC,vec3(dot(sunC,vec3(.33))),.62); vec3 ray=vec3(v.x,y,v.z); float far=0.,w=0.;
          for(int i=0;i<STEPS;i++){ float t=t0+(float(i)+no)*st; vec3 p=ray*t; float d=dens(p,t<9.); if(d<.01) continue;
            float s=0.; for(int k=1;k<4;k++) s+=dens(p+sun*.13*float(k*k)*.6,false)*float(k); float lit=max(exp(-s*1.15),.28*exp(-s*.28)), h=(p.y-1.)/.95;
            vec3 c=sl*lit*ph*(1.-exp(-d*5.)*.45)+amb*(.55+.65*h); float a=1.-exp(-d*st*9.); sum+=c*a*T; far+=t*a*T; w+=a*T; T*=1.-a; if(T<.02) break; }
          float a=1.-T; if(a>.001){ float f=1.-exp(-max(0.,far/max(w,1e-3)-2.5)*.085); sum=mix(sum,(hor+sunC*.06)*a,f*.92); }
          float e=smoothstep(.0,.07,v.y); gl_FragColor=vec4(sum*e,a*e); }`,
    });
    this.quad = new FullScreenQuad(this.mat);
  }
  private bake(to: THREE.WebGLRenderTarget, time: number, tile: number) {
    const r = this.r, was = r.getRenderTarget(), auto = r.autoClear, n = to.width / TILES; r.autoClear = false;
    const d = this.u.drift.value; (this.mat.uniforms.off.value as THREE.Vector3).set(17 - d.x * time * 1.35, 4 + time * 0.0016, 31 - d.y * time * 1.35);
    if (tile < 0) to.scissorTest = false; else { to.scissorTest = true; to.scissor.set((tile % TILES) * n, Math.floor(tile / TILES) * n, n, n); }
    r.setRenderTarget(to); this.quad.render(r); r.setRenderTarget(was); r.autoClear = auto;
  }
  /** Vor jedem Bild. Zu Beginn wird alles auf einmal gemalt, danach ein Feld pro Bild */
  update(time: number) {
    const u = this.u, t = this.t; if (!this.moving) { if (this.round < 0) { this.round = 0; this.bake(t[0], 0, -1); u.cA.value = u.cB.value = t[0].texture; } return; }
    const k = Math.floor(time / SPAN), n = TILES * TILES; let fresh = this.round < 0 || k > this.round + 1 || k < this.round;
    if (!fresh && k === this.round + 1) { if (this.tile < n) { while (this.tile < n) this.bake(t[(k + 1) % 3], (k + 1) * SPAN, this.tile++); } this.round = k; this.tile = 0; }
    if (fresh) { this.round = k; this.bake(t[k % 3], k * SPAN, -1); this.bake(t[(k + 1) % 3], (k + 1) * SPAN, -1); this.tile = 0; }
    if (this.tile < n) this.bake(t[(k + 2) % 3], (k + 2) * SPAN, this.tile++);
    const f = time / SPAN - k; u.cA.value = t[k % 3].texture; u.cB.value = t[(k + 1) % 3].texture; u.cK.value.set(f, f * SPAN, (f - 1) * SPAN);
  }
  dispose() { for (const t of this.t) t.dispose(); this.mat.dispose(); this.quad.dispose(); this.rnd.dispose(); }
}

/** Der Himmel: Luft mit Streuung, Sonne oder Mond, Sterne mit Milchstraße, Planet und die fertigen Wolken */
export function skyMesh(map: MapDef, clouds: Clouds | null, bolt: { value: THREE.Vector4 } | null = null) {
  const l = map.look, moon = l.stars && !l.planet;
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(l.skyTop) }, hor: { value: new THREE.Color(l.skyHorizon) }, gnd: { value: new THREE.Color(l.fog) }, sunC: { value: new THREE.Color(l.sunColor) }, sun: { value: new THREE.Vector3(...l.sun).normalize() }, time: { value: 0 }, pd: { value: new THREE.Vector3(...(l.planet?.dir ?? [0, 1, 0])).normalize() }, pc: { value: new THREE.Color(l.planet?.color ?? 0) }, glow: { value: Math.min(1, l.sunPower / 3) }, ...(bolt ? { bolt } : {}), ...(clouds?.u ?? {}) },
    vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 d; uniform vec3 top,hor,gnd,sunC,sun,pd,pc; uniform float time,glow; ${DISC}
      ${clouds ? `uniform sampler2D cA,cB; uniform vec3 cK; uniform vec2 drift;
      vec4 wolke(sampler2D t,vec3 v,float s){ float y=max(v.y,0.)+.055; v.xz-=drift*s*y; return textureLod(t,toDisc(normalize(v)),0.); }` : ''}
      ${bolt ? 'uniform vec4 bolt;' : ''}
      float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fb(vec2 p){ float a=.5,r=0.; mat2 m=mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<4;i++){ r+=a*n(p); p=m*p+3.1; a*=.5; } return r; }
      void main(){ vec3 v=normalize(d); float y=v.y, s=max(dot(v,sun),0.), up=max(y,0.);
        // Farbe der Luft: am Horizont viel Dunst, darüber schnell klar, im Zenit am tiefsten
        vec3 c=mix(hor,top,1.-exp(-up*3.4)); c*=1.-.16*up; c=mix(c,gnd,smoothstep(.01,-.1,y));
        float low=1.-clamp(sun.y*1.3,0.,1.), az=dot(normalize(v.xz+1e-4),normalize(sun.xz+1e-4)), band=exp(-abs(y-.02)*8.);
        c+=sunC*glow*(pow(s,5.)*.1+pow(s,40.)*.2+band*pow(max(az,0.),3.)*.22*low); c=mix(c,c*vec3(.93,.9,1.07),band*max(-az,0.)*low*.8);
        vec3 disc=${moon ? 'vec3(0.)' : 'sunC*(smoothstep(.99955,.9998,s)*16.+pow(s,1500.)*3.)*glow'};
        ${l.stars ? `if(y>.02){ vec2 g=v.xz/(y+.35)*46., id=floor(g); float a=h(id); if(a>.9){ vec2 o=fract(g)-.5-(vec2(h(id+7.),h(id+13.))-.5)*.6; disc+=vec3(.8,.88,1.)*smoothstep(.11,.0,length(o))*(a-.9)*9.*(.7+.3*sin(time*2.+a*90.))*smoothstep(.02,.3,y); }
          // Milchstraße: ein Band quer über den Himmel
          float m=dot(v,normalize(vec3(.55,.38,-.74))), mw=exp(-m*m*26.); if(mw>.02){ vec2 q=vec2(atan(v.x,v.y+.3)*3.,m*6.); float f=fb(q*1.6), dust=smoothstep(.42,.7,fb(q*2.7+9.)); disc+=mix(vec3(.22,.3,.55),vec3(.6,.5,.48),f*f)*mw*(f*f*.9)*(1.-dust*.75)*smoothstep(.0,.35,y)*.62; } }` : ''}
        ${moon ? `{ vec3 a=normalize(cross(sun,vec3(0.,1.,0.))), b=cross(a,sun); vec2 q=vec2(dot(v,a),dot(v,b))/.034; float r=length(q); if(dot(v,sun)>0.){ if(r<1.05){ float sea=smoothstep(.42,.62,fb(q*1.3+2.)); disc=mix(disc,vec3(1.05,1.08,1.15)*(1.55-.75*sea)*sqrt(max(0.,1.-r*r*.55)),smoothstep(1.,.94,r)); } c+=vec3(.5,.62,.9)*exp(-max(0.,r-1.)*.42)*.3; } }` : ''}
        ${l.planet ? `float pk=dot(v,pd); vec3 off=(v-pd*pk)/${l.planet.r.toFixed(3)}; float pr=length(off);
          if(pk>0.){ if(pr<1.){ vec3 nn=normalize(off-pd*sqrt(1.-pr*pr)); float li=clamp(dot(nn,sun)*1.15+.12,0.,1.); vec2 sp=vec2(atan(nn.x,-dot(nn,pd))*1.6+time*.003,nn.y*2.); float ld=smoothstep(.5,.56,fb(sp*1.7+4.)), cw=smoothstep(.5,.75,fb(sp*vec2(2.2,4.)+11.));
            vec3 pl=mix(pc,vec3(.34,.42,.2),ld*.8); pl=mix(pl,vec3(1.),cw*.8); pl=mix(pl,vec3(.45,.75,1.),pow(pr,6.)*.6); c=mix(c,pl*(li*1.25+.015),smoothstep(1.,.985,pr)); disc*=0.; }
            else c+=vec3(.25,.5,1.)*exp(-(pr-1.)*14.)*.35*clamp(dot(normalize(off),sun)+.7,0.,1.); }` : ''}
        ${clouds ? `if(y>-.03){ vec4 k=mix(wolke(cA,v,cK.y),wolke(cB,v,cK.z),cK.x); ${bolt ? 'if(bolt.w>0.) k.rgb+=vec3(.55,.66,1.)*k.a*bolt.w*(.1+1.1*exp(-3.*distance(v,bolt.xyz)));' : ''} c=c*(1.-k.a)+k.rgb; disc*=(1.-k.a)*(1.-k.a); }` : ''}
        c+=disc;
        ${bolt ? `if(bolt.w>.25&&y>0.&&y<.5){ vec2 u=vec2(dot(normalize(v.xz),vec2(-bolt.z,bolt.x)/length(bolt.xz)),y); if(dot(v.xz,bolt.xz)>0.){ float j=(n(vec2(y*16.,bolt.x*90.))-.5)*.16+(n(vec2(y*70.,bolt.z*90.))-.5)*.03; float q=abs(u.x-j)*720.; c+=vec3(.8,.88,1.)*bolt.w*(3.5*exp(-q*q*.16)+.28*exp(-q*.07)); } }` : ''}
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), mat); mesh.frustumCulled = false; mesh.renderOrder = 3; // zuletzt: gerechnet wird nur, wo man den Himmel sieht
  return mesh;
}
