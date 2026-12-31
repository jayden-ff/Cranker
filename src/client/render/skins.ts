import * as THREE from 'three';

/**
 * Skins als Muster im Shader. Alle Waffen teilen sich ein Material, die Nummer des Skins steckt im Attribut `skin`
 * an den Ecken: 0 = keine Farbe, sonst Nummer des Skins, plus 0.5 für Akzentflächen. So kostet ein Skin keinen zusätzlichen Draw-Call.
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
];
/** Grundfarbe für Magazin, Griff und Leisten, dunkler Ton passend zum Muster */
const ACCENT = ['.24,.19,.13', '.11,.12,.09', '.2,.23,.27', '.05,.09,.22', '.75,.2,.46', '.05,.07,.15', '.12,.1,.1', '.1,.06,.2', '.09,.07,.06', '.05,.05,.06', '.1,.13,.3', '.1,.07,.04', '.07,.05,.05', '.12,.09,.05', '.08,.04,.2', '.3,.5,.62', '.9,.42,.08'];

const FUNCS = `varying float vSk; varying vec3 vSp,vV; uniform float uT; vec3 skE=vec3(0.),skC=vec3(0.); vec2 skM=vec2(-1.);
  vec3 h(float r,float g,float b){ return pow(vec3(r,g,b),vec3(2.2)); }
  float hs(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hs(i),hs(i+vec2(1.,0.)),f.x),mix(hs(i+vec2(0.,1.)),hs(i+1.),f.x),f.y); }
  vec3 cam(vec2 q,vec3 a,vec3 b,vec3 c){ float n=vn(q)*.65+vn(q*2.3+5.)*.35,k=vn(q*1.2+19.)*.65+vn(q*2.9+31.)*.35; return k>.62?c:n>.52?b:a; }`;

/** Hängt sich hinter das, was das Material schon tut */
export function skinParts(m: THREE.Material, clock: { value: number }) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey(), lit = (m as THREE.MeshStandardMaterial).isMeshStandardMaterial;
  m.customProgramCacheKey = () => key + 'skin';
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r); s.uniforms.uT = clock;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute float skin; varying float vSk; varying vec3 vSp,vV;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n vSk=skin; vSp=position; vV=normalize(mvPosition.xyz)*3.+normalize(normalMatrix*objectNormal)*2.;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n ${FUNCS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if(vSk>.7){ int id=int(vSk+.1); vec2 q=vec2(vSp.z,vSp.y+abs(vSp.x)); vec3 a=vec3(0.),e=vec3(0.); float m=.05,r=.42;
          ${PATTERNS.map((p, i) => `${i ? 'else ' : ''}if(id==${i + 1}){ ${p} if(fract(vSk+.1)>.4){ a=mix(h(${ACCENT[i]}),a,${i === 13 ? '.75' : '.12'}); e*=.35; } }`).join('\n          ')}
          diffuseColor.rgb=skC=a; skE=e; skM=vec2(m,r); }`)
      .replace('#include <normal_fragment_begin>', `// Kratzer und Schmutz nur ganz leicht, sonst sieht ein frischer Skin alt aus
 if(skM.y>0.) diffuseColor.rgb=mix(diffuseColor.rgb,skC,.8);
${lit ? 'if(skM.y>0.){ metalnessFactor=skM.x; roughnessFactor=skM.y; }' : ''}\n#include <normal_fragment_begin>`)
      .replace(/#include <lights_(lambert|physical)_fragment>/, 'totalEmissiveRadiance+=skE;\n$&');
  };
}

/** Schreibt den Skin an die Ecken. zone: 0 = bleibt, 1 = Hauptfläche, 2 = Akzent */
export function paintSkin(g: THREE.BufferGeometry, skin: number) {
  const zone = g.getAttribute('zone'), n = g.getAttribute('position').count, a = new Float32Array(n);
  if (skin && zone) for (let i = 0; i < n; i++) { const z = zone.getX(i); a[i] = z > 1.5 ? skin + 0.5 : z > 0.5 ? skin : 0; }
  g.setAttribute('skin', new THREE.BufferAttribute(a, 1)); return g;
}
