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

export interface Mirror { tex: { value: THREE.Texture | null }; mat: { value: THREE.Matrix4 } }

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
const f = (n: number) => n.toFixed(4), v3 = (a: number[]) => `vec3(${a.map(f).join(',')})`;

const VERT = (extra: string, set: string) => (s: string) => s
  .replace('#include <common>', `#include <common>\n varying vec3 vWp,vWn; ${extra}`)
  .replace('#include <project_vertex>', `#include <project_vertex>\n vWp=(modelMatrix*vec4(transformed,1.)).xyz; vWn=mat3(modelMatrix)*objectNormal; ${set}`);

/** Beim TAA darf jedes Einzelbild schärfere Texturstufen lesen, das Flimmern mittelt sich weg. */
const sharpen = (s: string, bias: number) => { if (!bias) return s; for (const [c, n] of [['map_fragment', 'map'], ['roughnessmap_fragment', 'roughnessMap'], ['normal_fragment_maps', 'normalMap']] as const) s = s.replace(`#include <${c}>`, `${THREE.ShaderChunk[c].replace(new RegExp(`texture2D\\( ${n}, (\\w+) \\)`), `texture2D( ${n}, $1, ${bias.toFixed(2)} )`)}`); return s; };

/** Karte: Flächen mit bekanntem Abstand zu ihren vier Kanten (Attribut `edge`, +50 heißt: Kante liegt an etwas an). */
export function wearMap(m: THREE.MeshStandardMaterial, kind: Mat, noise: THREE.Texture, high: boolean, wet: number, mirror: Mirror | null, bias = 0, clean = false) {
  const k = clean ? { ...KIND[kind], rust: 0 } : KIND[kind], coat = (m as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial;
  m.customProgramCacheKey = () => ['karte', kind, high, wet, !!mirror, bias, clean].join();
  m.onBeforeCompile = (s) => {
    s.uniforms.tN = { value: noise }; if (mirror) { s.uniforms.tMir = mirror.tex; s.uniforms.mMir = mirror.mat; }
    s.vertexShader = VERT('attribute vec4 edge; varying vec4 vE;', 'vE=edge;')(s.vertexShader);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWp,vWn; varying vec4 vE; uniform sampler2D tN; ${mirror ? 'uniform sampler2D tMir; uniform mat4 mMir;' : ''}
        float rust=0.,bare=0.,wet=0.,damp=0.;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 an=abs(vWn); float flat_=smoothstep(.6,.75,vWn.y), wall=1.-smoothstep(.3,.6,an.y);
        vec2 q=an.y>.6?vWp.xz:(an.x>an.z?vWp.zy:vWp.xy);
        vec4 n1=texture2D(tN,q*.037+.13), n2=texture2D(tN,q*.19+.37);
        float ed=min(min(vE.x,vE.y),min(vE.z,vE.w)), foot=vE.z>49.?vE.z-50.:50., fromTop=vE.w>49.?50.:vE.w;
        diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.3,.6,.1))),diffuseColor.rgb,${kind === 'fels' ? '.62' : '.96'})${kind === 'fels' ? '*1.45' : ''};
        diffuseColor.rgb*=1.+((n1.r*.6+n2.g*.4)-.5)*${f(k.macro * 1.3)};
        diffuseColor.rgb*=mix(vec3(1.05,1.,.93),vec3(.95,1.,1.05),n1.a);
        float streak=smoothstep(.5,.8,texture2D(tN,vec2(q.x*.33,q.y*.018)).g)*wall*exp(-fromTop*.45);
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
        diffuseColor.rgb*=1.-damp*.45; diffuseColor.rgb*=1.-wet*.3;` : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor*(.8+.4*n2.g)+(n2.b-.5)*.12,.05,1.); roughnessFactor=mix(roughnessFactor,.92,rust);
        ${k.metal ? 'roughnessFactor=mix(roughnessFactor,.38,bare*(1.-rust));' : ''} roughnessFactor=mix(roughnessFactor,.42,damp*.8); roughnessFactor=mix(roughnessFactor,.035,wet);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n metalnessFactor=mix(metalnessFactor,${f(k.metal)},bare*.8)*(1.-rust);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 fn=normalize(vNormal), px=dFdx(-vViewPosition), py=dFdy(-vViewPosition), r1=cross(py,fn), r2=cross(fn,px); float det=dot(px,r1); det=abs(det)<1e-9?1e-9:det;
          ${high ? `if(vViewPosition.z<26.){ vec3 ax=an.y>.6?vec3(1,0,0):(an.x>an.z?vec3(0,0,1):vec3(1,0,0)), ay=an.y>.6?vec3(0,0,1):vec3(0,1,0); vec2 u=q*1.1, d=vec2(.004,0.);
          vec2 h0=texture2D(tN,u).bg, hx=texture2D(tN,u+d).bg-h0, hy=texture2D(tN,u+d.yx).bg-h0; vec2 w2=vec2(${kind === 'fels' ? '.9,1.3' : kind === 'sand' ? '.35,.5' : kind === 'blech' ? '.05,.12' : '.22,.25'})+rust*vec2(.6,.4);
          normal=normalize(normal-mat3(viewMatrix)*(ax*dot(hx,w2)+ay*dot(hy,w2))*(1.-smoothstep(12.,26.,vViewPosition.z))*(1.-wet)); }` : ''}
          ${k.bevel ? `vec4 b=1.-smoothstep(0.,${f(k.bevel)},vE); vec3 gx=(r1*dFdx(vE.x)+r2*dFdy(vE.x))/det, gz=(r1*dFdx(vE.z)+r2*dFdy(vE.z))/det;
          normal=normalize(normal-gx*(b.x-b.y)*.9-gz*(b.z-b.w)*.9);` : ''}
          normal=normalize(mix(normal,fn,wet*.97)); }`)
      .replace('#include <clearcoat_normal_fragment_maps>', coat ? 'clearcoatNormal=normal;' : '')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n ${coat ? 'material.clearcoat*=(1.-rust)*(1.-bare)*(1.-clamp(dirt,0.,1.)*.7);' : ''}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        ${mirror ? `if(wet>.01){ vec4 mc=mMir*vec4(vWp,1.); vec2 rip=(n2.rg-.5)*.012; float fr=.03+.97*pow(1.-saturate(dot(normal,normalize(vViewPosition))),5.);
          reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,texture2D(tMir,mc.xy/mc.w+rip).rgb*min(1.,fr*1.35+.05),wet); }` : ''}`);
    s.fragmentShader = sharpen(s.fragmentShader, bias);
  };
}

/** Figuren, Waffen und Deko: Metall und Rauheit kommen pro Ecke aus `Parts`, dazu Kratzer und Schmutz. */
export function wearParts(m: THREE.MeshStandardMaterial, noise: THREE.Texture, world: boolean, skin = false) {
  const coat = (m as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial;
  m.customProgramCacheKey = () => 'teile' + world + skin;
  m.onBeforeCompile = (s) => {
    s.uniforms.tN = { value: noise };
    s.vertexShader = VERT('attribute vec2 pbr; varying vec2 vP; varying vec3 vOp,vOn;', 'vP=pbr; vOp=position; vOn=normal;')(s.vertexShader);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n varying vec3 vWp,vWn,vOp,vOn; varying vec2 vP; uniform sampler2D tN; float chip=0.;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 an=abs(vOn); vec3 op=vOp*${world ? '.16' : '.9'}; vec2 q=an.y>.6?op.xz:(an.x>an.z?op.zy:op.xy);
        vec4 n1=texture2D(tN,q+.2), n2=texture2D(tN,q*4.7+.6); float scr=smoothstep(.72,.8,texture2D(tN,vec2(q.x*9.+q.y*3.,q.y*.7)).b);
        diffuseColor.rgb*=1.+((n1.r*.5+n2.g*.5)-.5)*${world ? '.8' : skin ? '.28' : '.45'};
        chip=smoothstep(.71,.76,n1.g*.45+n2.r*.55)*(1.-max(vP.x,0.))*step(.2,vP.y)${skin ? '*step(vP.y,.4)*.6' : ''};
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.42,.36,.3),smoothstep(.5,.8,n2.a)*${world ? '.5' : skin ? '.12' : '.3'}*step(.2,vP.y));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.3,.28,.26),chip*.7);
        if(vP.y>.65&&vP.y<.75){ float gr=texture2D(tN,vec2(op.z*.35,op.y*3.1+op.x*2.3)).g*.65+texture2D(tN,vec2(op.z*.9,op.y*9.+op.x*7.)).b*.35; diffuseColor.rgb*=mix(.32,1.15,smoothstep(.25,.75,gr)); chip=0.; }
        ${skin ? `if(vP.y>.83){ vec2 w=q*760.; float near=smoothstep(3.2,1.2,vViewPosition.z); diffuseColor.rgb*=1.+(sin(w.x+w.y)*sin(w.x-w.y))*.13*near; diffuseColor.rgb*=.84+.32*smoothstep(.3,.7,n1.b*.4+n1.a*.6); }` : ''}`)
      // Falten im Stoff: das grobe Rauschen als Höhe gelesen
      .replace('#include <normal_fragment_maps>', skin ? `#include <normal_fragment_maps>
        if(vP.y>.55&&vP.x<.1){ vec2 fq=vec2(op.x+op.z*.8,op.y*1.6+op.z*.5); float fh=(texture2D(tN,fq*.6).g*.7+texture2D(tN,fq*1.1+.3).r*.4)*.03*smoothstep(.5,.85,vP.y+.12); vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition),r1=cross(py,normal),r2=cross(normal,px); float det=dot(px,r1); det=abs(det)<1e-9?1e-9:det; vec3 g=(r1*dFdx(fh)+r2*dFdy(fh))/det; normal=normalize(normal-g*min(1.,1.6/max(length(g),.01))*smoothstep(16.,7.,vViewPosition.z)); }` : '#include <normal_fragment_maps>')
      .replace('#include <emissivemap_fragment>', !world ? 'if(vP.x<-.5) totalEmissiveRadiance+=vColor.rgb*2.1;' : '#include <emissivemap_fragment>')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(vP.y*(.75+.5*n2.g)+scr*.12*vP.x+chip*.2,.04,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=max(max(vP.x,0.),chip*.8);')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n ${coat ? 'material.clearcoat*=(1.-max(vP.x,0.))*(1.-chip)*step(vP.y,.6);' : ''}`)
      // Marke für das TAA: hier ist eine Figur, sie hat ihre eigene Bewegung
      .replace('#include <dithering_fragment>', world ? '#include <dithering_fragment>' : 'gl_FragColor.a=.5;');
  };
}
