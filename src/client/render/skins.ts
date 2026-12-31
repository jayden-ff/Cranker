import * as THREE from 'three';
import { COLORS, Deco, decoOf, SKINS, skinOf } from '../../shared/kits';

/**
 * Skins als Muster im Shader. Alle Waffen teilen sich ein Material, die Nummer des Skins steckt im Attribut `skin`
 * an den Ecken: 0 = keine Farbe, sonst Nummer des Skins, plus 0.5 für Akzentflächen. So kostet ein Skin keinen zusätzlichen Draw-Call.
 * Die zweite Zahl im Attribut sind die eigenen Farben und die Oberfläche. A und B sind die beiden Farben.
 * Reihenfolge wie SKINS in kits.ts.
 */
const PATTERNS: string[] = [
  /* Wüste */ 'a=cam(q*12.,h(.76,.64,.45),h(.56,.42,.27),h(.88,.79,.62));',
  /* Wald */ 'a=cam(q*12.,h(.29,.36,.2),h(.16,.19,.13),h(.45,.38,.24));',
  /* Winter */ 'a=cam(q*11.,h(.9,.93,.95),h(.62,.68,.74),h(.32,.37,.43));',
  /* Rennstreifen */ 'a=h(.1,.28,.72); float s=abs(fract(q.x*3.4-q.y*2.4)-.5); a=mix(a,h(.95,.95,.95),step(s,.13)); a=mix(a,h(.92,.16,.12),step(s,.045)); r=.22;',
  /* Bonbon */ 'a=mix(h(1.,.42,.7),h(1.,.95,.97),step(.5,fract((q.x+q.y)*9.))); r=.25;',
  /* Splitter */ 'vec2 g=q*vec2(9.,13.); vec2 c=floor(g),f=fract(g); float t=hs(c+step(f.x+f.y*(hs(c)>.5?1.:-1.)+(hs(c)>.5?0.:1.),1.)*17.); a=t<.33?h(.08,.12,.26):t<.62?h(.13,.27,.52):t<.86?h(.24,.5,.78):h(.75,.88,.96);',
  /* Comic */ 'a=h(1.,.8,.16); vec2 g=mat2(.7,-.7,.7,.7)*q*46.; float d=length(fract(g)-.5),k=smoothstep(-.12,.16,q.y); a=mix(h(.9,.16,.14),a,smoothstep(.0,.06,d-.52+.5*k)); r=.5;',
  /* Neon */ 'a=h(.05,.04,.1); vec2 g=abs(fract(q*13.)-.5); float l=smoothstep(.43,.48,max(g.x,g.y)); e=mix(h(.1,.95,1.),h(1.,.15,.8),smoothstep(-.5,.1,q.x))*l*1.6; r=.3;',
  /* Tiger */ 'float w=q.x*62.+q.y*14.+vn(q*vec2(16.,30.))*5.; float s=smoothstep(.2,.4,sin(w)+vn(q*24.)*1.1-.55); a=mix(h(.95,.5,.1),h(.06,.05,.05),s); a=mix(a,h(.98,.86,.66),smoothstep(-.02,-.1,q.y)*(1.-s)*.7);',
  /* Carbon */ 'vec2 g=q*70.; float c=mod(floor(g.x)+floor(g.y),2.); float t=c>.5?fract(g.x):fract(g.y); a=vec3(mix(.012,.075,t*c+(1.-c)*.35)); m=.5; r=.28;',
  /* Blitz */ 'float n=abs(vn(q*15.+vec2(floor(uT*7.)*3.7,0.))-.5),n2=abs(vn(q*27.+vec2(9.,floor(uT*7.)*2.3))-.5); a=h(.07,.09,.2); e=h(.45,.75,1.)*(smoothstep(.055,.0,n)*2.4+smoothstep(.035,.0,n2)*.9); r=.3;',
  /* Drache */ 'vec2 g=q*vec2(24.,30.); g.x+=mod(floor(g.y),2.)*.5; vec2 f=fract(g)-vec2(.5,.0); float d=length(f*vec2(1.,.9)); a=mix(h(.05,.42,.3),h(.02,.13,.12),smoothstep(.25,.62,d)); a=mix(a,h(.75,.62,.2),smoothstep(.04,.0,abs(d-.6))); m=.7; r=.3;',
  /* Lava */ 'vec2 g=q*15.; float n=vn(g+vec2(uT*.12,vn(g*1.7)*1.2)),k=smoothstep(.13,.0,abs(n-.5)); a=h(.09,.06,.06); e=mix(h(1.,.22,.02),h(1.,.8,.25),k*k)*k*2.4*(.8+.2*sin(uT*2.+q.x*9.)); r=.7;',
  /* Gold */ 'a=mix(h(1.,.78,.3),h(1.,.68,.2),vn(q*6.)); m=1.; r=.16+.12*vn(q*40.);',
  /* Galaxie */ 'float n=vn(q*4.+uT*.05)*.6+vn(q*9.-uT*.04)*.4; a=mix(h(.05,.03,.16),h(.36,.1,.55),smoothstep(.35,.75,n)); a=mix(a,h(.1,.45,.8),smoothstep(.6,.9,vn(q*5.+7.))); vec2 g=q*42.,c=floor(g); float s=step(.88,hs(c))*smoothstep(.3,.0,length(fract(g)-.5)); e=a*.5+vec3(s*(1.2+sin(uT*3.+hs(c)*60.))); r=.2;',
  /* Diamant */ 'vec2 g=q*vec2(17.,21.); g=vec2(g.x+g.y*.5,g.y); vec2 c=floor(g),f=fract(g); float t=hs(c+step(1.,f.x+f.y)*31.),z=fract(t+uT*.12+vV.x*.35+vV.y*.35); a=mix(h(.55,.85,.98),h(.97,.99,1.),t); e=vec3(.75,.93,1.)*pow(max(0.,sin(z*6.283)),14.)*1.5; m=.85; r=.08;',
  /* Ente */ 'a=h(1.,.82,.12); vec2 g=q*11.; float o=mod(floor(g.y),2.)*.5; vec2 f=fract(g+vec2(o,0.))-.5; float d=min(length(f-vec2(.0,-.06))-.17,length(f-vec2(.13,.13))-.105); a=mix(h(1.,.97,.85),a,smoothstep(.0,.05,d)); a=mix(a,h(.95,.45,.08),step(length((f-vec2(.26,.12))*vec2(1.,2.)),.06)); r=.25;',
  /* Streifen */ 'a=mix(A,B,step(.58,fract(q.x*8.-q.y*5.)));',
  /* Karo */ 'vec2 g=floor(q*18.); a=mix(A,B,mod(g.x+g.y,2.));',
  /* Verlauf */ 'a=mix(B,A,smoothstep(-.5,.12,q.x));',
  /* Punkte */ 'vec2 g=mat2(.7,-.7,.7,.7)*q*30.; a=mix(B,A,smoothstep(.27,.33,length(fract(g)-.5)));',
  /* Tarnung */ 'a=cam(q*12.,A,B,mix(A,B,.5)*.75);',
  /* Zickzack */ 'a=mix(A,B,step(.5,fract(q.y*16.+abs(fract(q.x*9.)-.5)*1.5)));',
  /* Waben */ 'vec2 g=q*vec2(22.,25.4),s=vec2(1.,1.732); vec2 u=mod(g,s)-s*.5,w=mod(g-s*.5,s)-s*.5; vec2 c=dot(u,u)<dot(w,w)?u:w; c=abs(c); float d=max(dot(c,normalize(s)),c.x); a=mix(A,B,smoothstep(.41,.45,d));',
  /* Flammen */ 'float n=vn(q*vec2(9.,26.))*.22+vn(q*vec2(22.,50.))*.08,k=q.x+.32+n-.15; a=mix(B,mix(A,B,.35),smoothstep(.0,.03,k)); a=mix(a,A,smoothstep(.05,.08,k));',
  /* Zebra */ 'float w=q.x*70.+vn(q*vec2(12.,22.))*9.; a=mix(h(.95,.95,.93),h(.05,.05,.06),smoothstep(-.1,.1,sin(w)+vn(q*20.)-.5));',
  /* Leopard */ 'vec2 g=q*17.,c=floor(g),f=fract(g)-.5; vec2 j=(vec2(hs(c),hs(c+9.))-.5)*.35; float d=length(f-j)+(vn(q*60.)-.5)*.2; a=h(.88,.62,.28); a=mix(a,h(.1,.06,.04),step(d,.36)); a=mix(a,h(.62,.36,.13),step(d,.2)); r=.5;',
  /* Pixel */ 'vec2 c=floor(q*44.); float t=vn(c*.17)*.75+hs(c)*.25; a=t<.36?h(.12,.16,.2):t<.52?h(.27,.35,.4):t<.68?h(.5,.6,.62):h(.8,.86,.84); r=.55;',
  /* Abendrot */ 'float t=clamp((q.y+.12)/.3,0.,1.); a=mix(h(1.,.72,.2),h(.95,.25,.35),smoothstep(.0,.45,t)); a=mix(a,h(.25,.1,.45),smoothstep(.45,1.,t)); float d=length(q-vec2(-.08,.05)); a=mix(a,h(1.,.93,.6),step(d,.032)*step(.3,fract(q.y*70.))); r=.28;',
  /* Schleim */ 'float n=vn(vec2(q.x*24.,1.)),d=q.y-.075+n*.09+sin(uT*.8+q.x*30.)*.004; a=h(.13,.12,.17); float k=smoothstep(.0,.008,d); a=mix(a,h(.35,.95,.12),k); e=h(.3,.9,.1)*k*(.25+.35*smoothstep(.75,.9,vn(q*30.+vec2(0.,uT*.4)))); r=mix(.6,.1,k);',
  /* Eis */ 'float n=abs(vn(q*13.)-.5),n2=abs(vn(q*29.+3.)-.5); a=mix(h(.55,.82,.96),h(.86,.96,1.),vn(q*7.)); a=mix(a,vec3(1.),smoothstep(.05,.0,n)*.9+smoothstep(.03,.0,n2)*.4); e=a*.1; r=.07;',
  /* Daten */ 'vec2 g=q*vec2(60.,46.),c=floor(g); float s=hs(vec2(c.x,3.)),t=fract(c.y*.07+uT*(.25+s*.5)+s*9.),b=step(.45,hs(c+floor(uT*3.)))*step(.2,fract(g.x))*step(.25,fract(g.y)); a=h(.02,.05,.04); e=mix(h(.05,.6,.2),h(.6,1.,.7),step(.93,t))*b*t*t*1.7; r=.35;',
  /* Hologramm */ 'float t=vV.x*.35+vV.y*.5+q.x*1.5+q.y*2.; a=.55+.45*cos(6.283*(t+vec3(0.,.33,.67))); vec2 g=floor(q*40.); e=vec3(pow(max(0.,sin(hs(g)*6.283+vV.x*4.+vV.y*4.)),24.))*.9; m=.8; r=.14;',
  /* Kirschblüte */ 'a=mix(h(.96,.68,.8),h(.78,.34,.54),smoothstep(-.5,.2,q.x)); vec2 g=q*13.,c=floor(g),f=fract(g)-.5; f-=(vec2(hs(c),hs(c+7.))-.5)*.4; float w=atan(f.y,f.x)+hs(c+2.)*6.,d=length(f)/(.2+.07*abs(cos(w*2.5))); if(hs(c+4.)>.35) a=mix(d<.3?h(.9,.7,.2):h(1.,.97,.98),a,smoothstep(.9,1.,d)); r=.35;',
  /* Regenbogen */ 'a=.5+.5*cos(6.283*(q.x*1.3+q.y*.8-uT*.12+vec3(0.,.33,.67))); a=a*a; e=a*.22; r=.2;',
];
/** Grundfarbe für Magazin, Griff und Leisten, dunkler Ton passend zum Muster */
const ACCENT = ['.24,.19,.13', '.11,.12,.09', '.2,.23,.27', '.05,.09,.22', '.75,.2,.46', '.05,.07,.15', '.12,.1,.1', '.1,.06,.2', '.09,.07,.06', '.05,.05,.06', '.1,.13,.3', '.1,.07,.04', '.07,.05,.05', '.12,.09,.05', '.08,.04,.2', '.3,.5,.62', '.9,.42,.08', '0.,0.,0.', '0.,0.,0.', '0.,0.,0.', '0.,0.,0.', '0.,0.,0.', '0.,0.,0.', '0.,0.,0.', '0.,0.,0.', '.08,.08,.09', '.2,.12,.06', '.14,.18,.2', '.2,.08,.32', '.1,.09,.13', '.2,.36,.48', '.03,.08,.06', '.2,.2,.26', '.42,.16,.26', '.13,.12,.16'];
const PLAIN = 63;
/** In Achterblöcken, damit die Grafikkarte nicht jedes Muster einzeln abfragen muss */
const choose = (l: string[]) => { const out: string[] = []; for (let i = 0; i < l.length; i += 8) out.push(`if(id<${Math.min(i + 9, l.length + 1)}){ ${l.slice(i, i + 8).map((p, k) => `if(id==${i + k + 1}){ ${p} }`).join('\n else ')} }`); return out.join('\n else '); };
const PAL = COLORS.map((c) => (c.hex ? new THREE.Color(c.hex) : new THREE.Color(0)));

const FUNCS = `varying float vSk,vFi; varying vec3 vSp,vV; varying vec4 vA,vB; uniform float uT; vec3 skE=vec3(0.),skC=vec3(0.); vec2 skM=vec2(-1.);
  vec3 h(float r,float g,float b){ return pow(vec3(r,g,b),vec3(2.2)); }
  float hs(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hs(i),hs(i+vec2(1.,0.)),f.x),mix(hs(i+vec2(0.,1.)),hs(i+1.),f.x),f.y); }
  vec3 cam(vec2 q,vec3 a,vec3 b,vec3 c){ float n=vn(q)*.65+vn(q*2.3+5.)*.35,k=vn(q*1.2+19.)*.65+vn(q*2.9+31.)*.35; return k>.62?c:n>.52?b:a; }
  vec3 tone(int id){ ${ACCENT.map((c, i) => `if(id==${i + 1}) return h(${c});`).join(' ')} return vec3(0.); }`;
/** Von welchem bis zu welchem Skin die eigenen Farben gelten */
const OWN = [SKINS.findIndex((s) => s.own), SKINS.length - 1 - [...SKINS].reverse().findIndex((s) => s.own)];

/** Hängt sich hinter das, was das Material schon tut */
export function skinParts(m: THREE.Material, clock: { value: number }) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey(), lit = (m as THREE.MeshStandardMaterial).isMeshStandardMaterial;
  m.customProgramCacheKey = () => key + 'skin';
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r); s.uniforms.uT = clock; s.uniforms.uPal = { value: PAL };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n attribute vec2 skin; uniform vec3 uPal[${PAL.length}]; varying float vSk,vFi; varying vec3 vSp,vV; varying vec4 vA,vB;`)
      .replace('#include <project_vertex>', '#include <project_vertex>\n vSk=skin.x; vSp=position; { float c1=mod(skin.y,32.),c2=mod(floor(skin.y/32.),32.); vFi=floor(skin.y/1024.); vA=vec4(uPal[int(c1)],step(.5,c1)); vB=vec4(uPal[int(c2)],step(.5,c2)); } vV=normalize(mvPosition.xyz)*3.+normalize(normalMatrix*objectNormal)*2.;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n ${FUNCS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if(vSk>.7){ int id=int(vSk+.1),fi=int(vFi+.5); bool second=fract(vSk+.1)>.4; vec2 q=vec2(vSp.z,vSp.y+abs(vSp.x)); vec3 a=vec3(0.),e=vec3(0.),A=vA.w>.5?vA.rgb:h(.9,.91,.92),B=vB.w>.5?vB.rgb:h(.13,.14,.16); float m=.05,r=.42;
          if(id==${PLAIN}) a=second?(vB.w>.5?B:diffuseColor.rgb):(vA.w>.5?A:diffuseColor.rgb);
          else { ${choose(PATTERNS)}
            if(second){ if(vB.w>.5||(id>=${OWN[0]}&&id<=${OWN[1]})){ a=B; e=vec3(0.); } else { a=mix(tone(id),a,id==14?.75:.12); e*=.35; } } }
          // Oberfläche. Ohne Spiegelungen (einfache Grafik) bekommt sie einen gemalten Glanz
          float gl=0.; if(fi==1){ m=0.; r=.88; e*=.6; } else if(fi==2){ m=0.; r=.1; gl=.35; } else if(fi==3){ m=1.; r=.3; gl=.5; } else if(fi==4){ a=mix(a,a*.35+.65*(.5+.5*cos(6.283*(vV.x*.3+vV.y*.42+vec3(0.,.33,.67)))),.5); m=.55; r=.2; gl=.25; } else if(fi==5){ m=1.; r=.05; gl=.9; } else if(fi==6) e+=a*.75;
          ${lit ? '' : 'if(gl>0.) e+=mix(a,vec3(1.),.35)*gl*pow(abs(sin(vV.y*2.6+vV.x*1.7+q.x*2.)),10.);'}
          diffuseColor.rgb=skC=a; skE=e; skM=vec2(m,r); }`)
      .replace('#include <normal_fragment_begin>', `// Kratzer und Schmutz nur ganz leicht, sonst sieht ein frischer Skin alt aus
 if(skM.y>0.) diffuseColor.rgb=mix(diffuseColor.rgb,skC,.8);
${lit ? 'if(skM.y>0.){ metalnessFactor=skM.x; roughnessFactor=skM.y; }' : ''}\n#include <normal_fragment_begin>`)
      .replace(/#include <lights_(lambert|physical)_fragment>/, 'totalEmissiveRadiance+=skE;\n$&');
  };
}

/** Schreibt Skin, Farben und Oberfläche an die Ecken. zone: 0 = bleibt, 1 = Hauptfläche, 2 = Akzent. Geht auch zum Umfärben. */
export function paintSkin(g: THREE.BufferGeometry, kit: number) {
  const zone = g.getAttribute('zone'), n = g.getAttribute('position').count, skin = skinOf(kit), c1 = decoOf(kit, Deco.MAIN), c2 = decoOf(kit, Deco.SECOND), fin = decoOf(kit, Deco.FINISH), old = g.getAttribute('skin') as THREE.BufferAttribute | undefined, a = (old?.array as Float32Array | undefined) ?? new Float32Array(n * 2);
  // Ohne Skin wird nur angefasst, was eine eigene Farbe oder Oberfläche hat
  const main = skin || (c1 || fin ? PLAIN : 0), second = skin ? skin + 0.5 : c2 || fin ? PLAIN + 0.5 : 0, ink = c1 + c2 * 32 + fin * 1024;
  if (zone) for (let i = 0; i < n; i++) { const z = zone.getX(i), v = z > 1.5 ? second : z > 0.5 ? main : 0; a[i * 2] = v; a[i * 2 + 1] = v ? ink : 0; }
  if (old) old.needsUpdate = true; else g.setAttribute('skin', new THREE.BufferAttribute(a, 2)); return g;
}
/** Muss die Waffe überhaupt gefärbt werden? */
export const painted = (kit: number) => !!(skinOf(kit) || decoOf(kit, Deco.MAIN) || decoOf(kit, Deco.SECOND) || decoOf(kit, Deco.FINISH));
