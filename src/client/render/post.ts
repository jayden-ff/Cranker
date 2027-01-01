import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { PIC, type Gfx, type Pic } from '../settings';
import { gradeOf, type Mood } from './bild';
import { Bloom } from './leuchten';
import type { Glow } from './sparks';
import { Temporal, UNKLAR } from './temporal';
import type { Air } from './wetterlage';

const vs = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';

/** So viele Schüsse und Explosionen können gleichzeitig Licht werfen */
export const GLOWS = 8;

/** Nachbearbeitung nur auf Hoch und Ultra: Umgebungsverdeckung, Lichtstrahlen, Leuchten, Farbabstimmung. */
export class Post {
  private scene: THREE.WebGLRenderTarget; private half: THREE.WebGLRenderTarget; private comp: THREE.WebGLRenderTarget;
  /** Entfernung in halber Auflösung und Farbe samt Entfernung in viertel: die verstreuten Blicke der Umgebungsverdeckung und des Farblichts bleiben damit im schnellen Speicher der Grafikkarte */
  private lin: THREE.WebGLRenderTarget; private small: THREE.WebGLRenderTarget; private down: THREE.ShaderMaterial; private far: THREE.ShaderMaterial; private gi: boolean; private occ: boolean; /** Übersicht der Schattenkarte, siehe ShadowPatch */ grob: { value: THREE.Texture } = { value: UNKLAR };
  private quad = new FullScreenQuad(); private ao: THREE.ShaderMaterial; private mix: THREE.ShaderMaterial; private out: THREE.ShaderMaterial; private bloom: Bloom | null;
  private sun = new THREE.Vector3(); private useHalf: boolean;
  /** Bildeinstellungen aus dem Menü, gelten sofort */ pic: Pic = PIC; /** Lichter in diesem Bild */ glows: Glow[] = []; /** 0 bis 1: wie weit gezielt wird */ aim = 0; /** Spielzeit, für ziehende Schwaden */ time = 0; private blow: number; /** Stärke der Lichtblitze */ flash = 1; /** Entfernung, auf die beim Zielen scharf gestellt ist */ focus = 20; dt = 1 / 60;
  private lens: THREE.ShaderMaterial; private lensT: THREE.WebGLRenderTarget; private was = new THREE.Matrix4(); private vp = new THREE.Matrix4(); private film: boolean; private cut = true; private at = new THREE.Vector3(0, -99, 0); private duo: boolean;
  /** TAA statt Mehrfach-Abtastung; `part` ist der Anteil der Auflösung, der pro Bild wirklich gezeichnet wird */
  temporal: Temporal | null; part = 1; odd = true; private fresh = 3; private w = 1; private h = 1;

  constructor(private r: THREE.WebGLRenderer, g: Gfx, sunDir: [number, number, number], sunColor: number, haze: number, private light: THREE.DirectionalLight, base: number, air: Air, noise: THREE.Texture | null, private mood: Mood) {
    // Mit echten Schatten wird die Luft abgetastet, sonst reicht der alte Trick im Bildraum
    const vol = g.shafts && g.shadows > 0, mist = g.fog && noise ? 1 : 0;
    this.blow = 0.006 + air.wind * 0.02; const tm = g.msaa === 1, duo = (this.duo = g.gi || (g.soft > 0 && g.shadows > 0)); this.film = g.film; this.temporal = tm ? new Temporal() : null;
    const hdr = { type: THREE.HalfFloatType };
    this.scene = new THREE.WebGLRenderTarget(1, 1, { ...hdr, samples: g.msaa > 1 ? g.msaa : 0, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
    this.half = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, count: duo ? 2 : 1 }); if (duo) this.half.textures[1].type = THREE.HalfFloatType; this.lensT = new THREE.WebGLRenderTarget(1, 1, { ...hdr, depthBuffer: false }); this.comp = new THREE.WebGLRenderTarget(1, 1, { ...hdr, depthBuffer: false });
    this.gi = g.gi; this.occ = g.ao > 0; const near = { depthBuffer: false, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter } as const;
    this.lin = new THREE.WebGLRenderTarget(1, 1, { ...near, format: THREE.RedFormat, type: r.extensions.has('EXT_color_buffer_float') ? THREE.FloatType : THREE.HalfFloatType }); this.small = new THREE.WebGLRenderTarget(1, 1, { ...near, ...hdr });
    const dist = 'varying vec2 vUv; uniform sampler2D tC,tD; uniform vec2 px,R; uniform vec4 zz; float far(){ return 1./(zz.x*(textureLod(tD,clamp(vUv,px*.5,1.-px*.5)*R,0.).x*2.-1.)+zz.y); }', u = () => ({ tC: { value: null }, tD: { value: null }, px: { value: new THREE.Vector2() }, R: { value: new THREE.Vector2() }, zz: { value: new THREE.Vector4() } });
    this.far = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: u(), vertexShader: vs, fragmentShader: `${dist} void main(){ gl_FragColor=vec4(far(),0.,0.,1.); }` });
    this.down = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: u(), vertexShader: vs, fragmentShader: `${dist} vec3 at(float x,float y){ return min(textureLod(tC,clamp(vUv+vec2(x,y)*px,px*.5,1.-px*.5)*R,0.).rgb,vec3(2.)); } void main(){ gl_FragColor=vec4((at(-1.,-1.)+at(1.,-1.)+at(-1.,1.)+at(1.,1.))*.25,far()); }` });
    this.sun.set(...sunDir).normalize(); this.useHalf = true;
    this.ao = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, glslVersion: duo ? THREE.GLSL3 : null, defines: { GI: g.gi ? (tm ? 6 : 14) : 0, CT: g.soft && g.shadows ? g.soft * 5 : 0, N: tm ? 7 : g.ao === 2 ? 18 : 10, AO: g.ao > 0 ? 1 : 0, SHAFTS: g.shafts && !vol ? 1 : 0, VOL: vol ? 1 : 0, STEPS: tm ? (vol ? 6 : 3) : vol ? 16 : 10, MIST: mist, REACH: mist ? '60.' : '70.' },
      uniforms: { tC: { value: null }, tD: { value: null }, inv: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, sun: { value: new THREE.Vector3() }, sunW: { value: this.sun }, camW: { value: new THREE.Matrix4() }, smM: { value: new THREE.Matrix4() }, tS: { value: null }, R: { value: new THREE.Vector2(1, 1) }, roll: { value: 0 }, tL: { value: null }, tQ: { value: null }, tK: { value: UNKLAR }, hs: { value: new THREE.Vector4() }, base: { value: base }, tN: { value: noise }, air: { value: new THREE.Vector4(0.0034 * (0.55 + air.fog * 2.9), 0.16 * air.fog, 0, 0) } }, vertexShader: vs,
      fragmentShader: `${duo ? 'layout(location=0) out vec4 out0; layout(location=1) out vec4 out1;' : '#define out0 gl_FragColor'}
        varying vec2 vUv; uniform sampler2D tD,tC; uniform mat4 inv,proj,camW,smM; uniform vec2 px,R; uniform vec3 sun,sunW; uniform float base,roll; uniform highp sampler2D tL; uniform sampler2D tQ,tK; uniform vec4 hs,air;
        #if MIST
        uniform sampler2D tN;
        // Schwaden ziehen mit dem Wind. Zwei Kanäle derselben Stelle: grob und fein mit einem einzigen Zugriff
        float schwaden(vec3 w){ vec4 n=textureLod(tN,w.xz*.025+vec2(air.z,air.z*.4)+w.y*.03,0.); return smoothstep(.28,.86,n.r*.6+n.g*.4); }
        #endif
        #if VOL
        uniform highp sampler2DShadow tS;
        #endif
        float dep(vec2 u){ return textureLod(tD,clamp(u,px*.5,1.-px*.5)*R,0.).x; }
        // Die Kamera ist symmetrisch genug, um den Ort aus der Entfernung direkt hinzuschreiben, ohne ganze Matrix
        vec3 ort(vec2 u,float z){ u=u*2.-1.; return vec3(inv[0][0]*u.x+inv[3][0],inv[1][1]*u.y+inv[3][1],-1.)*z; }
        float weit(float d){ return 1./(inv[2][3]*(d*2.-1.)+inv[3][3]); }
        vec3 vp(vec2 u){ return ort(u,weit(dep(u))); }
        float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
        void main(){ float d=dep(vUv), occ=1., sh=0., no=fract(ign(gl_FragCoord.xy)+roll);
          vec3 gi=vec3(0.); float ct=1.;
          #if AO || GI > 0 || CT > 0
          if(d<1.){ vec3 p=vp(vUv); if(p.z<-.9){ vec3 dx1=vp(vUv+vec2(px.x,0.))-p,dx2=p-vp(vUv-vec2(px.x,0.)),dy1=vp(vUv+vec2(0.,px.y))-p,dy2=p-vp(vUv-vec2(0.,px.y));
            vec3 n=normalize(cross(abs(dx1.z)<abs(dx2.z)?dx1:dx2,abs(dy1.z)<abs(dy2.z)?dy1:dy2));
            #if AO
            float R=.75,s=0.,rad=R*proj[1][1]*.5/-p.z;
            for(int i=0;i<N;i++){ float f=(float(i)+no)/float(N),a=(float(i)+no)*2.399963; vec2 u=vUv+vec2(cos(a)*proj[0][0]/proj[1][1],sin(a))*rad*sqrt(f); vec2 k=clamp(floor(u*hs.xy),vec2(0.),hs.xy-1.); vec3 v=ort((k+.5)/hs.xy,texelFetch(tL,ivec2(k),0).x)-p; float l=length(v)+1e-4; s+=max(0.,dot(n,v)/l-.12)*smoothstep(R*1.6,0.,l); }
            occ=clamp(1.-s*2.1/float(N),0.,1.);
            #endif
            #if GI > 0
            // Was hell beleuchtet ist, färbt seine Nachbarn: ein paar Blicke in die Umgebung, gewichtet nach Winkel und Abstand
            { float Q=3.2, q=min(Q*proj[1][1]*.5/-p.z,.42); for(int i=0;i<GI;i++){ float f=(float(i)+no)/float(GI),a=(float(i)+no*3.)*2.399963+1.7; vec2 u=vUv+vec2(cos(a)*proj[0][0]/proj[1][1],sin(a))*q*f; if(u.x<0.||u.y<0.||u.x>1.||u.y>1.) continue; vec2 k=min(floor(u*hs.zw),hs.zw-1.); vec4 t=texelFetch(tQ,ivec2(k),0); vec3 v=ort((k+.5)/hs.zw,t.a)-p; float l=length(v)+1e-3; gi+=t.rgb*max(0.,dot(n,v)/l-.05)*smoothstep(Q*1.5,.3,l); } gi*=2.6/float(GI); }
            #endif
            #if CT > 0
            // Kontaktschatten: ein kurzer Blick Richtung Sonne füllt die Ritzen, für die die Schattenkarte zu grob ist
            { vec3 s=sunW*mat3(camW); if(dot(n,s)>.02&&p.z>-28.){ vec3 o=p+n*.012*(1.-p.z*.12); for(int i=0;i<CT;i++){ vec3 q=o+s*.42*(float(i)+no)/float(CT); vec4 h=proj*vec4(q,1.); float g=-weit(dep(h.xy/h.w*.5+.5))-q.z; if(g>.012&&g<.22){ ct=smoothstep(18.,28.,-p.z); break; } } } }
            #endif
            } }
          #endif
          #if SHAFTS
          if(sun.z>0.){ vec2 st=(sun.xy-vUv)/20.,u=vUv+st*no; float w=1.; for(int i=0;i<20;i++){ sh+=step(1.,dep(u))*w; w*=.94; u+=st; } sh=sh/11.8*exp(-length((sun.xy-vUv)*vec2(1.6,1.))*2.6)*sun.z; }
          #endif
          // Dunst: unten dichter als oben, zur Sonne hin heller
          vec3 e=vp(vUv), o=camW[3].xyz, D=mat3(camW)*e; float L=min(length(D),160.); D=normalize(D); float mu=max(dot(D,sunW),0.), ph=.22+.5*pow(mu,3.)+1.3*pow(mu,14.);
          float yk=D.y*.11, h0=exp(-max(o.y-base,0.)*.11), hz=1.-exp(-air.x*h0*(abs(yk)<1e-3?L:(1.-exp(-min(yk*L,60.)))/yk));
          #if VOL || MIST
          // Ein Blick durch die Luft: an wenigen Stellen nachsehen, wie dicht es ist und ob die Sonne hinkommt. Das Rauschen mittelt sich im TAA weg
          float M=min(L,REACH), st=M/float(STEPS), t=st*no, a=0., tr=1.; for(int i=0;i<STEPS;i++){ vec3 w=o+D*t; float hh=max(w.y-base,0.), l=1.;
            #if VOL
            vec3 q=(smM*vec4(w,1.)).xyz; if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.&&q.z<1.){ vec2 g=textureLod(tK,q.xy,0.).xy; q.z-=.001; l=g.x>=q.z?1.:g.y<q.z?0.:texture(tS,q); }
            #endif
            #if MIST
            float d=air.y*.3*exp(-hh*.42)*schwaden(w)*smoothstep(.5,5.,t); a+=l*(exp(-hh*.09)*.0085+d*.34)*tr*st; tr*=exp(-d*st);
            #else
            a+=l*exp(-hh*.09)*.0085*st;
            #endif
            t+=st; }
          #if VOL
          sh=min(1.,a*ph);
          #endif
          #if MIST
          // Obergrenze, damit niemand ganz im Nebel verschwindet
          hz=1.-(1.-hz)*max(tr,.42);
          #endif
          #if !VOL
          sh+=hz*ph*.3;
          #endif
          #else
          sh+=hz*ph*.3;
          #endif
          out0=vec4(occ,sh,hz,1.);
          ${duo ? 'out1=vec4(gi,ct);' : ''} }`,
    });
    this.mix = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, defines: { HALF: this.useHalf ? 1 : 0, FEW: tm ? 1 : 0, DUO: duo ? 1 : 0, GLOW: g.lights ? 1 : 0 }, uniforms: { tC: { value: null }, tH: { value: null }, tG: { value: null }, tD: { value: null }, isz: { value: new THREE.Vector2() }, inv: { value: new THREE.Matrix4() }, camW: { value: new THREE.Matrix4() }, nl: { value: 0 }, lp: { value: Array.from({ length: GLOWS }, () => new THREE.Vector4()) }, lc: { value: Array.from({ length: GLOWS }, () => new THREE.Vector3()) }, amt: { value: new THREE.Vector2(1, 1) }, ink: { value: 0 }, px: { value: new THREE.Vector2() }, RH: { value: new THREE.Vector2(1, 1) }, sunC: { value: new THREE.Color(sunColor) }, hazeC: { value: new THREE.Color(haze) } }, vertexShader: vs,
      fragmentShader: `varying vec2 vUv; uniform sampler2D tC,tH,tG,tD; uniform vec2 px,RH,isz,amt; uniform vec3 sunC,hazeC; uniform mat4 inv,camW; uniform int nl; uniform vec4 lp[${GLOWS}]; uniform vec3 lc[${GLOWS}]; uniform float ink;
        vec3 at(ivec2 q){ vec4 p=inv*vec4(vec3((vec2(q)+.5)/isz,texelFetch(tD,clamp(q,ivec2(0),ivec2(isz)-1),0).x)*2.-1.,1.); return p.xyz/p.w; }
        void main(){ vec4 t=texelFetch(tC,ivec2(gl_FragCoord.xy),0); vec3 c=t.rgb;
          #if HALF
          vec3 a=vec3(0.);
          #if FEW
          for(int y=0;y<2;y++) for(int x=0;x<2;x++) a+=textureLod(tH,min(vUv*RH+(vec2(x,y)*2.-1.)*px,RH-px*.5),0.).rgb*4.;
          #else
          for(int y=-1;y<=2;y++) for(int x=-1;x<=2;x++) a+=textureLod(tH,min(vUv*RH+(vec2(x,y)-.5)*px,RH-px*.5),0.).rgb;
          #endif
          a/=16.; vec3 base=c/(dot(c,vec3(.2126,.7152,.0722))+.16);
          #if DUO
          { vec4 b=vec4(0.); for(int y=0;y<2;y++) for(int x=0;x<2;x++) b+=textureLod(tG,min(vUv*RH+(vec2(x,y)*2.-1.)*px,RH-px*.5),0.)*.25; c*=mix(.5,1.,b.a); c=c*mix(vec3(.1,.09,.11),vec3(1.),a.x)+base*b.rgb*.5; }
          #else
          c*=mix(vec3(.1,.09,.11),vec3(1.),a.x);
          #endif
          #if GLOW
          // Lichtblitze: wirken auf das fertige Bild, deshalb kostet ein Licht fast nichts und keine Oberfläche muss davon wissen
          if(nl>0){ ivec2 q=ivec2(gl_FragCoord.xy); vec3 p=at(q); if(texelFetch(tD,q,0).x<1.){ vec3 l1=p-at(q-ivec2(1,0)),l2=at(q+ivec2(1,0))-p,m1=p-at(q-ivec2(0,1)),m2=at(q+ivec2(0,1))-p; vec3 n=mat3(camW)*normalize(cross(abs(l1.z)<abs(l2.z)?l1:l2,abs(m1.z)<abs(m2.z)?m1:m2)), P=(camW*vec4(p,1.)).xyz, sum=vec3(0.);
            for(int i=0;i<${GLOWS};i++){ if(i>=nl) break; vec3 L=lp[i].xyz-P; float d2=dot(L,L),w=max(0.,1.-d2/(lp[i].w*lp[i].w)); sum+=lc[i]*w*w/(.6+d2*.35)*(.2+.8*max(0.,dot(n,L)/sqrt(d2+1e-4))); }
            c+=base*sum*(p.z>-.9?.35:1.); } }
          #endif
          c=mix(c,hazeC,min(1.,a.z*.62*amt.x))+sunC*a.y*.55*amt.y;
          #endif
          if(ink>0.){ ivec2 q=ivec2(gl_FragCoord.xy); float z=-at(q).z; int k=z<.9?1:max(1,int(isz.y/620.)); float e=0.; for(int i=0;i<4;i++){ ivec2 o=i==0?ivec2(k,0):i==1?ivec2(-k,0):i==2?ivec2(0,k):ivec2(0,-k); float y=-at(q+o).z,y2=-at(q-o).z; e=max(e,abs(y+y2-2.*z)/(z*.05+.02)); } c*=1.-ink*smoothstep(.6,1.6,e)*smoothstep(120.,40.,z); }
          gl_FragColor=vec4(min(c,vec3(40.)),t.a); }`,
    });
    // Linse: Bewegungsunschärfe und unscharfer Hintergrund beim Zielen. Läuft nur, wenn eins davon an ist
    this.lens = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms: { tC: { value: null }, tD: { value: null }, inv: { value: new THREE.Matrix4() }, was: { value: this.was }, R: { value: new THREE.Vector2(1, 1) }, blur: { value: 0 }, dof: { value: 0 }, focus: { value: 20 }, asp: { value: 1 } }, vertexShader: vs,
      fragmentShader: `varying vec2 vUv; uniform sampler2D tC,tD; uniform mat4 inv,was; uniform vec2 R; uniform float blur,dof,focus,asp;
        float raw(vec2 u){ return textureLod(tD,clamp(u,.001,.999)*R,0.).x; }
        float dist(float d){ vec4 p=inv*vec4(0.,0.,d*2.-1.,1.); return 1./max(p.w,1e-5); }
        void main(){ vec4 c=texture2D(tC,vUv); float d=raw(vUv), no=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          vec4 p=inv*vec4(vec3(vUv,d)*2.-1.,1.); float z=dist(d);
          if(z>.9){
            vec4 o=was*vec4(p.xyz/p.w,1.); vec2 v=o.w>.1?(vUv-(o.xy/o.w*.5+.5))*blur:vec2(0.); float l=length(v); v*=min(1.,.05/max(l,1e-5));
            if(l>.0006){ vec3 s=c.rgb; float w=1.; for(int i=0;i<9;i++){ vec2 u=vUv+v*((float(i)+no)/9.-.5); float k=dist(raw(u))>.9?1.:0.; s+=texture2D(tC,u).rgb*k; w+=k; } c.rgb=s/w; }
            // Rund um das Fadenkreuz bleibt alles scharf
            vec2 q=(vUv-.5)*vec2(asp,1.); float r=dof*clamp(1.-focus/z,0.,1.)*smoothstep(.05,.3,length(q))*.011;
            if(r>.0008){ vec3 s=c.rgb; float w=1.; for(int i=0;i<20;i++){ float f=sqrt((float(i)+no)/20.),a=(float(i)+no)*2.399963; vec2 u=vUv+vec2(cos(a)/asp,sin(a))*f*r; float k=dist(raw(u))>focus*1.05?1.:0.; vec3 t=min(texture2D(tC,u).rgb,vec3(6.)); k*=1.+dot(t,vec3(.3)); s+=t*k; w+=k; } c.rgb=s/w; }
          } gl_FragColor=c; }`,
    });
    this.out = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, defines: { FILM: g.film ? 1 : 0, GLOW: g.bloom ? 1 : 0, // Frisch aufgedeckte Stellen haben noch kein Gedächtnis (Alpha), die werden nicht nachgeschärft
        SHARP: tm ? 'mix(.2,.75,clamp((t.a-1.)*.25,0.,1.))' : '.35' }, uniforms: { tC: { value: null }, tG: { value: null }, px: { value: new THREE.Vector2() }, time: { value: 0 }, sh: { value: new THREE.Vector3(1, 1, 1) }, hi: { value: new THREE.Vector3(1, 1, 1) }, lift: { value: new THREE.Vector3() }, k: { value: new THREE.Vector4() }, m: { value: new THREE.Vector4() }, steps: { value: 0 } }, vertexShader: vs,
      // k: Belichtung, Kontrast, Sättigung, S-Kurve. m: Schärfe, Korn, Randabdunkelung, Farbsaum. bl: Stärke des Leuchtens
      fragmentShader: `varying vec2 vUv; uniform sampler2D tC,tG; uniform vec2 px; uniform float time,steps; uniform vec3 sh,hi,lift; uniform vec4 k,m; uniform float bl;
        void main(){ vec2 q=vUv-.5; float r2=dot(q,q); vec4 t=texture2D(tC,vUv); vec3 c=t.rgb;
        #if FILM
        // Farbsaum nur ganz am Rand, die Bildmitte bleibt zum Zielen scharf
        vec2 o=q*smoothstep(.12,.5,r2)*.0025*m.w; c.r=texture2D(tC,vUv+o).r; c.b=texture2D(tC,vUv-o).b;
        vec3 a=(texture2D(tC,vUv+vec2(px.x,0.)).rgb+texture2D(tC,vUv-vec2(px.x,0.)).rgb+texture2D(tC,vUv+vec2(0.,px.y)).rgb+texture2D(tC,vUv-vec2(0.,px.y)).rgb)*.25; c=max(vec3(0.),c+clamp((c-a)*SHARP*m.x,-.12*max(1.,m.x),.12*max(1.,m.x)));
        #endif
        #if GLOW
        c+=texture2D(tG,vUv).rgb*bl;
        #endif
        c*=k.x*(1.-min(.95,r2*.5*m.z)); float l=dot(c,vec3(.2126,.7152,.0722)); c=max(vec3(0.),mix(vec3(l),c,1.16)); gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        { vec3 g=max(gl_FragColor.rgb,0.); g=.18*pow(g/.18,vec3(k.y)); float y=dot(g,vec3(.2126,.7152,.0722)); g=max(vec3(0.),mix(vec3(y),g,k.z)); g*=mix(sh,hi,smoothstep(.02,.5,y)); g=min(g,1.); g=mix(g,g*g*(3.-2.*g),k.w); if(steps>0.){ float v=sqrt(dot(g,vec3(.2126,.7152,.0722)))+1e-4,f=v*steps,w=(floor(f)+smoothstep(.42,.58,fract(f)))/steps; g*=mix(1.,w*w/(v*v),.75); } gl_FragColor.rgb=g+lift*(1.-g); }
        #include <colorspace_fragment>
        #if FILM
        gl_FragColor.rgb+=(fract(52.9829189*fract(dot(gl_FragCoord.xy+time*61.,vec2(.06711056,.00583715))))-.5)*.022*m.y;
        #endif
      }`,
    });
    this.out.uniforms.bl = { value: 1 };
    this.bloom = g.bloom ? new Bloom() : null;
  }
  /** Wohin die Szene gezeichnet wird. Damit übersetzt der Browser vorab genau die Shader, die später gebraucht werden. */
  get target() { return this.scene; }
  size(w: number, h: number) {
    this.fresh = 3;
    this.w = w; this.h = h; this.scene.setSize(w, h); this.comp.setSize(w, h); this.lensT.setSize(1, 1); this.half.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1)); if (this.occ) this.lin.setSize(this.half.width, this.half.height); if (this.gi) this.small.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2)); this.bloom?.size(w, h); this.temporal?.size(w, h); this.out.uniforms.px.value.set(1 / w, 1 / h);
  }
  render(s: THREE.Scene, cam: THREE.PerspectiveCamera) {
    const r = this.r, tm = this.temporal, W = this.w, H = this.h, HW = this.half.width, HH = this.half.height;
    // Weniger Punkte heißt nur kleinerer Ausschnitt in denselben Texturen, deshalb darf sich der Anteil jedes Bild ändern
    const w = tm ? Math.max(16, Math.round(W * this.part)) : W, h = tm ? Math.max(16, Math.round(H * this.part)) : H, hw = Math.min(HW, Math.max(1, w >> 1)), hh = Math.min(HH, Math.max(1, h >> 1));
    this.scene.viewport.set(0, 0, w, h); this.comp.viewport.set(0, 0, w, h); this.half.viewport.set(0, 0, hw, hh);
    cam.updateMatrixWorld(); this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const view = new THREE.Matrix4().copy(this.vp).invert();
    tm?.begin(cam, w, h);
    r.setRenderTarget(this.scene); r.clear(); r.render(s, cam);
    if (this.useHalf) {
      const u = this.ao.uniforms; u.tD.value = this.scene.depthTexture; u.tC.value = this.scene.texture; u.px.value.set(1 / w, 1 / h); u.R.value.set(w / W, h / H); u.roll.value = tm ? (tm.frame * 0.618034) % 1 : 0; u.inv.value.copy(cam.projectionMatrixInverse); u.proj.value.copy(cam.projectionMatrix); u.camW.value.copy(cam.matrixWorld); u.smM.value.copy(this.light.shadow.matrix); u.air.value.z = this.time * this.blow; u.tS.value = this.light.shadow.map?.depthTexture ?? null;
      const p = this.sun.clone().multiplyScalar(500).add(cam.position), f = cam.getWorldDirection(new THREE.Vector3()).dot(this.sun); p.project(cam); u.sun.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, Math.max(0, Math.min(1, f * 2)));
      const qw = Math.min(this.small.width, Math.max(1, w >> 2)), qh = Math.min(this.small.height, Math.max(1, h >> 2)), e = cam.projectionMatrixInverse.elements;
      for (const [on, m, t, a, b] of [[this.occ, this.far, this.lin, hw, hh], [this.gi, this.down, this.small, qw, qh]] as const) {
        if (!on) continue; const v = m.uniforms; v.tC.value = this.scene.texture; v.tD.value = this.scene.depthTexture; v.px.value.copy(u.px.value); v.R.value.copy(u.R.value); v.zz.value.set(e[11], e[15], 0, 0); t.viewport.set(0, 0, a, b); this.pass(m, t);
      }
      u.tL.value = this.lin.texture; u.tQ.value = this.small.texture; u.tK.value = this.grob.value; u.hs.value.set(hw, hh, qw, qh);
      this.pass(this.ao, this.half);
    }
    const m = this.mix.uniforms; m.tC.value = this.scene.texture; m.tH.value = this.half.texture; m.tG.value = this.duo ? this.half.textures[1] : null; m.tD.value = this.scene.depthTexture; m.isz.value.set(w, h); m.inv.value.copy(cam.projectionMatrixInverse); m.camW.value.copy(cam.matrixWorld); m.amt.value.set(this.pic.haze, this.pic.rays);
    const l = this.glows, G = gradeOf(this.pic, this.film, this.mood); m.nl.value = Math.min(GLOWS, l.length); for (let i = 0; i < m.nl.value; i++) { const a = l[i]; m.lp.value[i].set(a.x, a.y, a.z, a.reach); m.lc.value[i].set(a.r, a.g, a.b).multiplyScalar(a.now * this.flash); } m.ink.value = G.ink; m.px.value.set(1 / HW, 1 / HH); m.RH.value.set(hw / HW, hh / HH); this.pass(this.mix, this.comp);
    let img = this.comp; const o = this.out.uniforms;
    if (tm) { img = tm.resolve(this.comp.texture, this.scene.depthTexture!, (q, t) => this.pass(q, t)); tm.end(cam); }
    // Weiches Leuchten ändert sich langsam: mit TAA genügt jedes zweite Bild, im Wechsel mit dem Bodenspiegel. Es wird erst ganz am Ende aufgelegt, sonst schaukelt es sich im Gedächtnis auf
    if (this.bloom) { if (!tm || this.fresh > 0 || this.odd) { this.fresh--; this.bloom.render(img, (q, t) => this.pass(q, t), r); } o.tG.value = this.bloom.tex; }
    this.cut = this.at.distanceToSquared(cam.position) > 9; const blur = this.pic.blur * Math.min(2, 1 / 60 / Math.max(this.dt, 1e-3)), dof = this.pic.dof ? this.aim : 0;
    if (blur > 0 || dof > 0.02) {
      if (this.lensT.width !== W || this.lensT.height !== H) this.lensT.setSize(W, H); const q = this.lens.uniforms; q.tC.value = img.texture; q.tD.value = this.scene.depthTexture; q.inv.value.copy(view); q.R.value.set(w / W, h / H); q.blur.value = this.cut ? 0 : blur; q.dof.value = dof; q.focus.value = this.focus; q.asp.value = cam.aspect; this.pass(this.lens, this.lensT); img = this.lensT;
    }
    this.was.copy(this.vp); this.at.copy(cam.position);
    o.sh.value.fromArray(G.sh); o.hi.value.fromArray(G.hi); o.lift.value.fromArray(G.lift); o.k.value.set(G.exp, G.con, G.sat, G.curve); o.m.value.set(this.pic.sharp, this.pic.grain, this.pic.vig, this.pic.fringe); o.bl.value = this.pic.bloom * 0.075; o.steps.value = G.steps;
    o.tC.value = img.texture; o.time.value = (o.time.value + 0.37) % 7; this.pass(this.out, null);
  }
  private pass(m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget | null) { this.quad.material = m; this.r.setRenderTarget(t); this.quad.render(this.r); }
  dispose() { this.scene.depthTexture?.dispose(); for (const t of [this.scene, this.lin, this.small, this.half, this.comp, this.lensT]) t.dispose(); for (const m of [this.far, this.down, this.ao, this.mix, this.out, this.lens]) m.dispose(); this.temporal?.dispose(); this.bloom?.dispose(); this.quad.dispose(); }
}
