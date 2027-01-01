import * as THREE from 'three';
import type { Mat } from '../../shared/collision';
import { fbm } from './textures';

/**
 * Macht aus sauberen Flächen gebrauchte: Flecken, Schmutz, Rost, Pfützen, abgestoßene und gerundete Kanten.
 * Alles hängt an der Weltposition, deshalb wiederholt sich nichts sichtbar, und es kostet nur ein paar Texturzugriffe.
 */

/** Vier gestreckte Rauschbilder in einer kachelbaren Textur. */
export function noiseMap(): THREE.DataTexture {
  const n = 256, d = new Uint8Array(n * n * 4);
  [fbm(301, 4, 6), fbm(302, 5, 6), fbm(303, 32, 3), fbm(304, 9, 5)].forEach((f, k) => {
    const v = new Float32Array(n * n); let lo = 9, hi = -9;
    for (let i = 0; i < v.length; i++) { v[i] = f((i % n) / n, Math.floor(i / n) / n); lo = Math.min(lo, v[i]); hi = Math.max(hi, v[i]); }
    for (let i = 0; i < v.length; i++) d[i * 4 + k] = ((v[i] - lo) / (hi - lo)) * 255;
  });
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

/** 0, solange eine Spiegelung gezeichnet wird: dort ist das Relief zu klein, um es zu sehen */
export const NAH = { value: 1 };

/** Spiegelbild der Szene an der Bodenhöhe y, siehe spiegel.ts */
export interface Mirror { tex: { value: THREE.Texture | null }; mat: { value: THREE.Matrix4 }; y: number }
/** value: Zeit, Regen von 0 bis 1 und Breite der Dachkarte. roof: Höhe des Dachs über jedem Punkt */
export interface Drops { value: THREE.Vector3; roof: { value: THREE.Texture | null } }
/** Glatte Böden glänzen auch trocken */
const POLISH: Partial<Record<Mat, number>> = { kachel: 0.5, platte: 0.42, eis: 0.7 };
const polishOf = (m: Mat, clean: boolean) => POLISH[m] ?? (clean && m === 'stahl' ? 0.4 : 0);
export const shiny = (m: string, wet: number, clean = false) => wet > 0.3 || !!polishOf(m as Mat, clean);

/** rust: Rostneigung, wear: Farbe der abgestoßenen Kante, bevel: Rundung in m, grime: Schmutz am Fuß */
const KIND: Record<Mat, { rust: number; wear: [number, number, number]; metal: number; bevel: number; grime: number; macro: number }> = {
  putz: { rust: 0, wear: [0.5, 0.45, 0.38], metal: 0, bevel: 0.03, grime: 0.75, macro: 0.5 },
  ziegel: { rust: 0, wear: [0.42, 0.2, 0.13], metal: 0, bevel: 0.03, grime: 0.7, macro: 0.75 },
  beton: { rust: 0, wear: [0.5, 0.48, 0.44], metal: 0, bevel: 0.05, grime: 0.6, macro: 0.7 },
  blech: { rust: 1, wear: [0.24, 0.24, 0.25], metal: 0.9, bevel: 0.035, grime: 0.55, macro: 0.35 },
  stahl: { rust: 0.9, wear: [0.3, 0.3, 0.31], metal: 1, bevel: 0.03, grime: 0.4, macro: 0.5 },
  holz: { rust: 0, wear: [0.5, 0.36, 0.22], metal: 0, bevel: 0.03, grime: 0.6, macro: 0.7 },
  pflaster: { rust: 0, wear: [0.4, 0.38, 0.35], metal: 0, bevel: 0.03, grime: 0.3, macro: 0.7 },
  sand: { rust: 0, wear: [0.6, 0.42, 0.26], metal: 0, bevel: 0.12, grime: 0.2, macro: 0.55 },
  fels: { rust: 0, wear: [0.55, 0.34, 0.22], metal: 0, bevel: 0.1, grime: 0.4, macro: 0.55 },
  gras: { rust: 0, wear: [0.3, 0.3, 0.1], metal: 0, bevel: 0, grime: 0, macro: 0.8 },
  schnee: { rust: 0, wear: [0.85, 0.9, 0.96], metal: 0, bevel: 0.14, grime: 0, macro: 0.12 },
  platte: { rust: 0, wear: [0.62, 0.66, 0.7], metal: 0.6, bevel: 0.05, grime: 0.3, macro: 0.08 },
  kachel: { rust: 0, wear: [0.95, 0.96, 0.96], metal: 0, bevel: 0.05, grime: 0.25, macro: 0.1 },
  eis: { rust: 0, wear: [0.8, 0.9, 0.95], metal: 0, bevel: 0, grime: 0, macro: 0.3 },
  leucht: { rust: 0, wear: [1, 1, 1], metal: 0, bevel: 0, grime: 0, macro: 0 },
};
/** Zahl für den Shader. Negative in Klammern, sonst wird aus `y-${f(-1)}` ein `--` und der Boden schwarz. */
export const f = (n: number) => (n < 0 ? `(${n.toFixed(4)})` : n.toFixed(4));
const v3 = (a: number[]) => `vec3(${a.map(f).join(',')})`;

const VERT = (extra: string, set: string) => (s: string) => s
  .replace('#include <common>', `#include <common>\n varying vec3 vWp,vWn; ${extra}`)
  .replace('#include <project_vertex>', `#include <project_vertex>\n vWp=(modelMatrix*vec4(transformed,1.)).xyz; vWn=mat3(modelMatrix)*objectNormal; ${set}`);

/** Beim TAA darf jedes Einzelbild schärfere Texturstufen lesen, das Flimmern mittelt sich weg. */
const sharpen = (s: string, bias: number) => { if (!bias) return s; for (const [c, n] of [['map_fragment', 'map'], ['roughnessmap_fragment', 'roughnessMap'], ['normal_fragment_maps', 'normalMap']] as const) s = s.replace(`#include <${c}>`, `${THREE.ShaderChunk[c].replace(new RegExp(`texture2D\\( ${n}, (\\w+) \\)`), `texture2D( ${n}, $1, ${bias.toFixed(2)} )`)}`); return s; };

/** Wie tief Fugen und Mulden sind, in Metern. Fehlt eine Oberfläche, bleibt sie glatt. */
const DEEP: Partial<Record<Mat, number>> = { pflaster: 0.045, ziegel: 0.035, fels: 0.07, holz: 0.016, beton: 0.014, stahl: 0.012, sand: 0.03, putz: 0.012, platte: 0.014 };
/**
 * Räumliches Relief: der Blick wird ein Stück in die Oberfläche hinein verfolgt, bis er auf den Stein oder die Fuge trifft.
 * Die Höhe liegt im Blaukanal der Rauheit. Alle Flächen sind nach der Weltposition bemalt, deshalb braucht es keine Tangenten.
 */
const relief = (level: 1 | 2, deep: number, far: number, bias: number, sun: THREE.Vector3) => { const g = (2 ** bias).toFixed(3), n = level === 2 ? 20 : 6; return {
  head: `vec2 pUv=vMapUv, pDx=dFdx(vMapUv)*${g}, pDy=dFdy(vMapUv)*${g}; float pSh=1.;
    float pL=.5*log2(max(dot(pDx,pDx),dot(pDy,pDy))*float(textureSize(roughnessMap,0).x*textureSize(roughnessMap,0).x)+1e-8)-1.;
    if(vViewPosition.z<${f(far)}&&nah>.5){ vec3 V=cameraPosition-vWp, m=abs(vWn), N=normalize(vWn), S=${v3(sun.toArray())}; bool top=m.y>.5, swap_=top&&abs(vMapUv.x-vWp.x*.25)+abs(vMapUv.y-vWp.z*.25)>.002;
      vec2 vu=top?(swap_?V.zx:V.xz):(m.x>.5?V.zy:V.xy), su=top?(swap_?S.zx:S.xz):(m.x>.5?S.zy:S.xy); float H=${f(deep / 4)}*(1.-smoothstep(${f(far * 0.55)},${f(far)},vViewPosition.z)), vn=max(dot(V,N),.28*length(V));
      // Schritte, die kürzer sind als ein Bildpunkt, sieht niemand: beim Blick von oben reichen wenige
      vec2 way=vu/vn*H; float cnt=clamp(ceil(length(way)/sqrt(max(dot(pDx,pDx),dot(pDy,pDy))+1e-12))+1.,3.,${n}.), one=1./cnt; vec2 st=way*one; float lay=1.,h=textureLod(roughnessMap,pUv,pL).b,hp=h; 
      for(int i=0;i<${n};i++){ if(h>=lay) break; lay-=one; pUv-=st; hp=h; h=textureLod(roughnessMap,pUv,pL).b; }
      float a=h-lay,b=lay+one-hp; if(lay<1.) pUv+=st*clamp(a/max(a+b,1e-4),0.,1.);
      ${level === 2 ? `float sn=dot(S,N); if(sn>.05){ vec2 s=su/max(sn,.25)*H/7.; float h0=textureLod(roughnessMap,pUv,pL).b, r=0.; for(int i=1;i<7;i++) r=max(r,textureLod(roughnessMap,pUv+s*float(i),pL).b-h0-float(i)/7.); pSh=1.-clamp(r*3.,0.,.85); }` : ''} }
    `, use: (s: string) => { for (const [c, t, u] of [['map_fragment', 'map', 'vMapUv'], ['roughnessmap_fragment', 'roughnessMap', 'vRoughnessMapUv'], ['normal_fragment_maps', 'normalMap', 'vNormalMapUv']]) s = s.replace(`#include <${c}>`, THREE.ShaderChunk[c as 'map_fragment'].replace(`texture2D( ${t}, ${u} )`, `texture2D( ${t}, pUv, ${bias.toFixed(2)} )`)); return s; } }; };

/** Karte: Flächen mit bekanntem Abstand zu ihren vier Kanten (Attribut `edge`, +50 heißt: Kante liegt an etwas an). */
export function wearMap(m: THREE.MeshStandardMaterial, kind: Mat, noise: THREE.Texture, high: boolean, wet: number, mirror: Mirror | null, bias = 0, clean = false, level: 0 | 1 | 2 = 0, sun = new THREE.Vector3(0, 1, 0), drops: Drops | null = null) {
  const polish = mirror ? polishOf(kind, clean) : 0, tex = !!m.roughnessMap; if (!wet) drops = null; if (!wet && !polish) mirror = null;
  const deep = m.roughnessMap && level ? DEEP[kind] : 0, rel = deep ? relief(level as 1 | 2, deep, level === 2 ? 20 : 9, bias, sun) : null;
  const k = clean ? { ...KIND[kind], rust: 0 } : KIND[kind], coat = (m as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial;
  m.customProgramCacheKey = () => ['karte', kind, high, wet, mirror?.y, !!drops, tex, bias, clean, deep ? level + sun.toArray().map((n) => n.toFixed(4)).join() : 0].join();
  m.onBeforeCompile = (s) => {
    s.uniforms.tN = { value: noise }; s.uniforms.nah = NAH; if (mirror) { s.uniforms.tMir = mirror.tex; s.uniforms.mMir = mirror.mat; } if (drops) { s.uniforms.nass = drops; s.uniforms.tDach = drops.roof; }
    s.vertexShader = VERT('attribute vec4 edge; varying vec4 vE;', 'vE=edge;')(s.vertexShader);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWp,vWn; varying vec4 vE; uniform sampler2D tN; uniform float nah; ${mirror ? 'uniform sampler2D tMir; uniform mat4 mMir;' : ''}
        ${drops ? `uniform vec3 nass; uniform highp sampler2D tDach;
        // Regenringe: in jedem Feld läuft ein Tropfen auseinander, immer an einer anderen Stelle
        vec2 ringe(vec2 p,float t){ vec2 i=floor(p), h=fract(sin(vec2(dot(i,vec2(127.1,311.7)),dot(i,vec2(269.5,183.3))))*43758.5453); t+=h.x; float a=fract(t); h=fract(h*(17.+floor(t))); vec2 d=fract(p)-.5-(h-.5)*.5; float l=length(d)+1e-4, q=(l-a*.42)*34.; return d/l*sin(q)*exp(-q*q*.12)*(1.-a); }` : ''}
        float rust=0.,bare=0.,wet=0.,damp=0.;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 an=abs(vWn); float flat_=smoothstep(.6,.75,vWn.y), wall=1.-smoothstep(.3,.6,an.y);
        vec2 q=an.y>.6?vWp.xz:(an.x>an.z?vWp.zy:vWp.xy);
        vec4 n1=texture2D(tN,q*.037+.13), n2=texture2D(tN,q*.19+.37);
        float ed=min(min(vE.x,vE.y),min(vE.z,vE.w)), foot=vE.z>49.?vE.z-50.:50., fromTop=vE.w>49.?50.:vE.w;
        diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.3,.6,.1))),diffuseColor.rgb,${kind === 'fels' ? '.62' : '.96'})${kind === 'fels' ? '*1.45' : ''};
        diffuseColor.rgb*=1.+((n1.r*.6+n2.g*.4)-.5)*${f(k.macro * 1.3)};
        diffuseColor.rgb*=mix(vec3(1.05,1.,.93),vec3(.95,1.,1.05),n1.a);
        float streak=wall>0.&&fromTop<9.?smoothstep(.5,.8,textureLod(tN,vec2(q.x*.33,q.y*.018),max(0.,log2(vViewPosition.z*.3))).g)*wall*exp(-fromTop*.45):0.;
        float dirt=wall*smoothstep(1.1,0.,foot+(n2.r-.5)*1.3)+streak*.55;
        diffuseColor.rgb*=mix(vec3(1.),vec3(.4,.34,.27),clamp(dirt,0.,1.)*${f(k.grime)});
        bare=smoothstep(${f(k.bevel * 1.1)},0.,ed)*smoothstep(.45,.7,n2.g*.6+n2.b*.4)*step(.001,${f(k.bevel)});
        ${k.rust ? `float rn=n1.g*.42+n2.r*.36+n2.b*.22+(1.-smoothstep(0.,.3,ed))*.1+streak*.1+smoothstep(.5,0.,foot)*.09;
        rust=smoothstep(.66,.73,rn)*${f(k.rust)}; float halo=smoothstep(.57,.68,rn)*.4;
        diffuseColor.rgb*=mix(vec3(1.),vec3(.72,.5,.36),halo);` : ''}
        diffuseColor.rgb=mix(diffuseColor.rgb,${v3(k.wear)}*(.75+.5*n2.b)*${k.metal ? '1.' : 'mix(1.,.8,n2.g)'},bare*${k.metal ? '.7' : '.3'});
        ${k.rust ? 'diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.085,.032,.016),vec3(.34,.13,.045),n2.b*.6+n2.g*.4),rust);' : ''}
        ${wet ? `float low=n1.g*.7+n2.r*.3+(.45-sampledDiffuseColor.r)*.12;
        damp=smoothstep(${f(0.64 - wet * 0.13)},${f(0.73 - wet * 0.13)},low)*flat_; wet=smoothstep(${f(0.72 - wet * 0.13)},${f(0.76 - wet * 0.13)},low)*flat_;
        ${drops ? '{ float dach=textureLod(tDach,(vWp.xz+(n2.rb-.5)*.9)/nass.z+.5,0.).r, frei=smoothstep(.6,.2,dach-vWp.y); damp*=frei; wet*=frei; } // Unter Dächern bleibt es trocken' : ''}
        diffuseColor.rgb*=1.-damp*.34; diffuseColor.rgb*=1.-wet*.25;` : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor*(.8+.4*n2.g)+(n2.b-.5)*.12,.05,1.); roughnessFactor=mix(roughnessFactor,.92,rust);
        ${k.metal ? 'roughnessFactor=mix(roughnessFactor,.38,bare*(1.-rust));' : ''} roughnessFactor=mix(roughnessFactor,.42,damp*.8); roughnessFactor=mix(roughnessFactor,.035,wet);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n metalnessFactor=mix(metalnessFactor,${f(k.metal)},bare*.8)*(1.-rust); ${tex ? 'metalnessFactor=max(metalnessFactor,texelRoughness.a*(1.-rust)*(1.-wet));' : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 fn=normalize(vNormal), px=dFdx(-vViewPosition), py=dFdy(-vViewPosition), r1=cross(py,fn), r2=cross(fn,px); float det=dot(px,r1); det=abs(det)<1e-9?1e-9:det;
          ${high ? `if(vViewPosition.z<26.){ vec3 ax=an.y>.6?vec3(1,0,0):(an.x>an.z?vec3(0,0,1):vec3(1,0,0)), ay=an.y>.6?vec3(0,0,1):vec3(0,1,0); vec2 u=q*1.1, d=vec2(.004,0.);
          vec2 h0=texture2D(tN,u).bg, hx=texture2D(tN,u+d).bg-h0, hy=texture2D(tN,u+d.yx).bg-h0; vec2 w2=vec2(${kind === 'fels' ? '.9,1.3' : kind === 'sand' ? '.35,.5' : kind === 'blech' ? '.05,.12' : '.22,.25'})+rust*vec2(.6,.4);
          normal=normalize(normal-mat3(viewMatrix)*(ax*dot(hx,w2)+ay*dot(hy,w2))*(1.-smoothstep(12.,26.,vViewPosition.z))*(1.-wet)); }` : ''}
          ${k.bevel ? `vec4 b=1.-smoothstep(0.,${f(k.bevel)},vE); vec3 gx=(r1*dFdx(vE.x)+r2*dFdy(vE.x))/det, gz=(r1*dFdx(vE.z)+r2*dFdy(vE.z))/det;
          normal=normalize(normal-gx*(b.x-b.y)*.9-gz*(b.z-b.w)*.9);` : ''}
          normal=normalize(mix(normal,fn,wet*.97));
          ${drops ? 'if(nass.y>0.&&wet>.05&&nah>.5&&vViewPosition.z<15.){ vec2 rg=(ringe(vWp.xz*2.6,nass.x*1.7)+ringe(vWp.zx*3.7+5.,nass.x*2.1)*.7)*wet*nass.y*smoothstep(15.,8.,vViewPosition.z)*.3; normal=normalize(normal+mat3(viewMatrix)*vec3(rg.x,0.,rg.y)); }' : ''} }`)
      .replace('#include <emissivemap_fragment>', kind === 'leucht' ? 'totalEmissiveRadiance+=vColor.rgb*.8;' : '#include <emissivemap_fragment>')
      .replace('#include <clearcoat_normal_fragment_maps>', coat ? 'clearcoatNormal=normal;' : '')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n ${coat ? 'material.clearcoat*=(1.-rust)*(1.-bare)*(1.-clamp(dirt,0.,1.)*.7);' : ''}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        ${tex ? `{ float cav=mix(texelRoughness.r,1.,wet); reflectedLight.indirectDiffuse*=cav; reflectedLight.indirectSpecular*=cav; reflectedLight.directDiffuse*=mix(1.,cav,.45); }` : ''}
        ${mirror ? `{ float mk=max(wet,max(damp*.5,${f(polish)}*flat_*(1.-rust)))*smoothstep(.09,.05,abs(vWp.y-${f(mirror.y)})); if(mk>.01){
          // Glatt heißt scharfes Spiegelbild, rau heißt eine unschärfere Stufe davon
          vec4 mc=mMir*vec4(vWp,1.); vec2 rip=(normal-normalize(vNormal)).xy*vec2(.11,.16)+(n2.rg-.5)*.003; float matt=1.-max(wet,${f(polish * 0.9)}), fr=.04+.96*pow(1.-saturate(dot(normal,normalize(vViewPosition))),5.)*(1.-.55*matt);
          reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,textureLod(tMir,mc.xy/mc.w+rip,matt*3.6+.6).rgb*min(1.,fr*1.3+.04),mk); } }` : ''}`);
    if (rel) { s.fragmentShader = rel.use(s.fragmentShader.replace('#include <map_fragment>', rel.head + '#include <map_fragment>').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directDiffuse*=pSh; reflectedLight.directSpecular*=pSh;')); } else s.fragmentShader = sharpen(s.fragmentShader, bias);
  };
}

/** Figuren, Waffen und Deko: Metall und Rauheit kommen pro Ecke aus `Parts`, dazu Kratzer und Schmutz. */
export function wearParts(m: THREE.MeshStandardMaterial, noise: THREE.Texture, world: boolean, skin = false, leafy = false) {
  const coat = (m as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial;
  if (leafy) m.defines = { ...m.defines, LAUB: 1 };
  m.customProgramCacheKey = () => 'teile' + world + skin + leafy;
  m.onBeforeCompile = (s) => {
    s.uniforms.tN = { value: noise };
    s.vertexShader = VERT('attribute vec2 pbr; varying vec2 vP; varying vec3 vOp,vOn;', 'vP=pbr; vOp=position; vOn=normal;')(s.vertexShader);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n varying vec3 vWp,vWn,vOp,vOn; varying vec2 vP; uniform sampler2D tN; float chip=0.; vec3 leaf=vec3(0.);')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 an=abs(vOn); vec3 op=vOp*${world ? '.16' : '.9'}; vec2 q=an.y>.6?op.xz:(an.x>an.z?op.zy:op.xy);
        vec4 n1=texture2D(tN,q+.2), n2=texture2D(tN,q*4.7+.6); float scr=smoothstep(.72,.8,texture2D(tN,vec2(q.x*9.+q.y*3.,q.y*.7)).b);
        diffuseColor.rgb*=1.+((n1.r*.5+n2.g*.5)-.5)*${world ? '.8' : skin ? '.28' : '.45'};
        chip=smoothstep(.71,.76,n1.g*.45+n2.r*.55)*(1.-max(vP.x,0.))*step(.2,vP.y)${skin ? '*step(vP.y,.4)*.6' : ''};
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.42,.36,.3),smoothstep(.5,.8,n2.a)*${world ? '.5' : skin ? '.12' : '.3'}*step(.2,vP.y));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.3,.28,.26),chip*.7);
        ${leafy ? `if(vP.y>.9&&vP.y<.94){ // Laub: Blätter als Zellmuster, am Rand der Krone fransen sie aus
          vec2 lq=q*32.; vec2 li=floor(lq); float bd=9.; vec2 bo=vec2(0.); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=li+vec2(x,y), r=fract(sin(vec2(dot(g,vec2(127.1,311.7)),dot(g,vec2(269.5,183.3))))*43758.5453); vec2 w=(g+r-lq)*mat2(cos(r.x*6.),sin(r.x*6.),-sin(r.x*6.),cos(r.x*6.)); float e=length(w*vec2(1.,1.9)); if(e<bd){ bd=e; bo=r-.5; } }
          float rim=dot(normalize(vNormal),normalize(vViewPosition)), gap=smoothstep(.35,.95,bd), clump=n1.g*.5+n2.r*.5; if(rim<.46&&gap>.4&&rim<.62-bd*.5||rim<.24&&clump<.45) discard;
          leaf=vec3(bo,1.); diffuseColor.rgb*=(.55+.9*(bo.x+.5))*(1.-gap*.6)*(.65+.7*clump); diffuseColor.rgb*=mix(vec3(1.),vec3(1.25,1.08,.6),smoothstep(.2,.5,bo.y)); }` : ''}
        if(vP.y>.65&&vP.y<.75){ float gr=texture2D(tN,vec2(op.z*.35,op.y*3.1+op.x*2.3)).g*.65+texture2D(tN,vec2(op.z*.9,op.y*9.+op.x*7.)).b*.35; diffuseColor.rgb*=mix(.32,1.15,smoothstep(.25,.75,gr)); chip=0.; }
        ${skin ? `if(vP.y>.83){ vec2 w=q*760.; float near=smoothstep(3.2,1.2,vViewPosition.z); diffuseColor.rgb*=1.+(sin(w.x+w.y)*sin(w.x-w.y))*.13*near; diffuseColor.rgb*=.84+.32*smoothstep(.3,.7,n1.b*.4+n1.a*.6); }` : ''}`)
      // Falten im Stoff: das grobe Rauschen als Höhe gelesen
      .replace('#include <normal_fragment_maps>', skin ? `#include <normal_fragment_maps>
        if(vP.y>.55&&vP.x<.1){ vec2 fq=vec2(op.x+op.z*.8,op.y*1.6+op.z*.5); float fh=(texture2D(tN,fq*.6).g*.7+texture2D(tN,fq*1.1+.3).r*.4)*.03*smoothstep(.5,.85,vP.y+.12); vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition),r1=cross(py,normal),r2=cross(normal,px); float det=dot(px,r1); det=abs(det)<1e-9?1e-9:det; vec3 g=(r1*dFdx(fh)+r2*dFdy(fh))/det; normal=normalize(normal-g*min(1.,1.6/max(length(g),.01))*smoothstep(16.,7.,vViewPosition.z)); }` : leafy ? '#include <normal_fragment_maps>\n if(leaf.z>0.) normal=normalize(normal+vec3(leaf.xy*1.5,.2));' : '#include <normal_fragment_maps>')
      .replace('#include <lights_fragment_end>', leafy ? `#include <lights_fragment_end>\n if(leaf.z>0.) reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(.9,1.,.35)*directLight.color*pow(saturate(dot(-normalize(vViewPosition),directLight.direction)),2.)*.3;` : '#include <lights_fragment_end>')
      .replace('#include <emissivemap_fragment>', !world ? 'if(vP.x<-.5) totalEmissiveRadiance+=vColor.rgb*2.1;' : '#include <emissivemap_fragment>')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(vP.y*(.75+.5*n2.g)+scr*.12*vP.x+chip*.2,.04,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=max(max(vP.x,0.),chip*.8);')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n ${coat ? 'material.clearcoat*=(1.-max(vP.x,0.))*(1.-chip)*step(vP.y,.6);' : ''}`)
      // Marke für das TAA (ohne TAA landete sie als Durchsicht auf der Zeichenfläche): hier ist eine Figur, sie hat ihre eigene Bewegung
      .replace('#include <dithering_fragment>', world ? '#include <dithering_fragment>' : '#ifdef MARKE\n gl_FragColor.a=.5;\n #endif');
  };
}
