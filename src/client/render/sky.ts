import * as THREE from 'three';
import type { MapDef } from '../../shared/maps';
import { rng } from '../../shared/math';
import type { Gfx } from '../settings';
import { Parts } from './geo';
import { fbm } from './textures';

export function skyMesh(map: MapDef, clouds: boolean, rich = false) {
  const l = map.look;
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(l.skyTop) }, hor: { value: new THREE.Color(l.skyHorizon) }, gnd: { value: new THREE.Color(l.fog) }, sunC: { value: new THREE.Color(l.sunColor) }, sun: { value: new THREE.Vector3(...l.sun).normalize() }, time: { value: 0 }, pd: { value: new THREE.Vector3(...(l.planet?.dir ?? [0, 1, 0])).normalize() }, pc: { value: new THREE.Color(l.planet?.color ?? 0) } },
    vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 d; uniform vec3 top,hor,gnd,sunC,sun,pd,pc; uniform float time;
      float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fb(vec2 p){ float a=.5,r=0.; mat2 m=mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<${rich ? 6 : 4};i++){ r+=a*n(p); p=m*p+3.1; a*=.5; } return r; }
      void main(){ vec3 v=normalize(d); float y=v.y, s=max(dot(v,sun),0.);
        vec3 c=mix(hor,top,1.-exp(-max(y,0.)*3.2)); c=mix(c,gnd,smoothstep(.0,-.12,y));
        // Streuung: rund um die Sonne und am Horizont darunter wird die Luft heller und wärmer
        c+=sunC*(pow(s,6.)*.1+pow(s,48.)*.22)*(1.-.5*clamp(y,0.,1.)); vec3 disc=sunC*(smoothstep(.99955,.9998,s)*14.+pow(s,1200.)*3.);
        ${clouds ? `if(y>.015){ vec2 p=v.xz/(y+.16)*1.05+vec2(time*.005,time*.002); vec2 wp=p+vec2(fb(p*.7),fb(p*.7+9.))*.9; float f=fb(wp*1.25);
          float k=smoothstep(.47,.72,f)*smoothstep(.015,.2,y); vec2 ld=normalize(sun.xz+1e-4)*.16; float f2=fb((wp+ld)*1.25); float lit=clamp(.62+(f-f2)*3.4,0.,1.), thick=smoothstep(.55,.85,f);
          vec3 dark=mix(hor,top,.45)*.62, bright=mix(hor,vec3(1.),.55)*1.12+sunC*.12; vec3 cl=mix(dark,bright,lit*(1.-thick*.45)); cl+=sunC*pow(s,10.)*(1.-thick)*.55;
          ${l.stars ? 'cl*=.42;' : ''} c=mix(c,cl,k*.9); disc*=1.-k; }` : ''}
        ${l.stars ? `if(y>.02){ vec2 g=v.xz/(y+.35)*46., id=floor(g); float a=h(id); if(a>.9){ vec2 o=fract(g)-.5-(vec2(h(id+7.),h(id+13.))-.5)*.6; c+=vec3(.8,.88,1.)*smoothstep(.11,.0,length(o))*(a-.9)*9.*(.7+.3*sin(time*2.+a*90.))*smoothstep(.02,.3,y); } }` : ''}
        ${l.planet ? `float pk=dot(v,pd); vec3 off=(v-pd*pk)/${l.planet.r.toFixed(3)}; float pr=length(off);
          if(pk>0.){ if(pr<1.){ vec3 nn=normalize(off-pd*sqrt(1.-pr*pr)); float li=clamp(dot(nn,sun)*1.15+.12,0.,1.); vec2 sp=vec2(atan(nn.x,-dot(nn,pd))*1.6+time*.003,nn.y*2.); float ld=smoothstep(.5,.56,fb(sp*1.7+4.)), cw=smoothstep(.5,.75,fb(sp*vec2(2.2,4.)+11.));
            vec3 pl=mix(pc,vec3(.34,.42,.2),ld*.8); pl=mix(pl,vec3(1.),cw*.8); pl=mix(pl,vec3(.45,.75,1.),pow(pr,6.)*.6); c=mix(c,pl*(li*1.25+.015),smoothstep(1.,.985,pr)); disc*=0.; }
            else c+=vec3(.25,.5,1.)*exp(-(pr-1.)*14.)*.35*clamp(dot(normalize(off),sun)+.7,0.,1.); }` : ''}
        c+=disc;
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), mat); mesh.frustumCulled = false; mesh.renderOrder = 3; // zuletzt, dann werden die Wolken nur dort gerechnet, wo man sie sieht
  return mesh;
}

const shade = (c: number, f: number) => new THREE.Color(c).multiplyScalar(f).getHex();

/** Silhouetten am Horizont, passend zur Map. */
export function skyline(map: MapDef) {
  if (map.look.horizon === 'berge' || map.look.horizon === 'mond') return mountains(map);
  const r = rng(map.id.length * 97), p = new Parts(), fog = new THREE.Color(map.look.fog), base = new THREE.Color(map.look.ground);
  for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + r() * 0.08, d = 95 + ring * 42 + r() * 18, x = Math.cos(a) * d, z = Math.sin(a) * d;
    const c = base.clone().lerp(fog, 0.5 + ring * 0.25 + r() * 0.08).getHex(), w = 9 + r() * 12;
    if (map.look.horizon === 'wald') {
      const h = 9 + r() * 7 + ring * 7; for (let k = 0; k < 3; k++) p.add(new THREE.IcosahedronGeometry(w * (0.5 + r() * 0.3), 1), shade(c, 0.9 + r() * 0.2), x + (r() - 0.5) * w, h - 4 + r() * 4, z + (r() - 0.5) * w, r() * 3, r() * 3, 0, 1, 0.75, 1); p.box(c, w * 1.6, h, w * 0.6, x, h / 2 - 5, z, 0, -a + Math.PI / 2, 0);
    } else if (map.look.horizon === 'hochhaus') {
      const h = 14 + r() * r() * 55 + ring * 10; p.add(new THREE.BoxGeometry(w * 1.1, h + 40, w * 1.1), c, x, h / 2 - 20, z, 0, -a, 0); if (r() < 0.3) p.add(new THREE.BoxGeometry(0.5, 12, 0.5), c, x, h + 5, z);
      for (let k = 0; k < 16; k++) if (r() < 0.6) { const o = (Math.floor(r() * 5) - 2) * w * 0.19; p.add(new THREE.PlaneGeometry(1.1, 1.3), r() < 0.8 ? 0xffd79a : 0xbfe0ff, x - Math.cos(a) * w * 0.56 - Math.sin(a) * o, Math.floor(r() * h / 2.8) * 2.8 - 3, z - Math.sin(a) * w * 0.56 + Math.cos(a) * o, 0, -a - Math.PI / 2, 0); }
    } else if (map.look.horizon === 'nachtstadt') {
      const h = 10 + r() * 16 + ring * 9; p.box(c, w, h, w, x, h / 2 - 2, z, 0, -a, 0).add(new THREE.ConeGeometry(w * 0.72, 4 + r() * 4, 4), c, x, h, z, 0, -a + 0.78, 0);
      for (let k = 0; k < 9; k++) if (r() < 0.55) { const o = (Math.floor(r() * 4) - 1.5) * w * 0.2; p.add(new THREE.BoxGeometry(0.2, 1.3, 0.9), 0xffcf78, x - Math.cos(a) * w * 0.51 - Math.sin(a) * o, 7 + Math.floor(r() * (h - 8) / 2.6) * 2.6, z - Math.sin(a) * w * 0.51 + Math.cos(a) * o, 0, -a, 0); }
    } else if (map.look.horizon === 'stadt') { const h = 9 + r() * 13 + ring * 7; p.box(c, w, h, w, x, h / 2 - 2, z, 0, a, 0).add(new THREE.CylinderGeometry(0.01, w * 0.72, 4 + r() * 3, 4), c, x, h, z, 0, -a + 0.78, 0); if (r() < 0.2) p.cyl(c, 0.9, 1.4, h + 14, x + 4, h / 2 + 5, z); }
    else { const h = 16 + r() * 26; p.cyl(c, w * 0.8, w * 1.15, h, x, h / 2 - 14, z, 0, r() * 3, 0, 7).cyl(c, w * 0.95, w * 0.7, 3, x, h - 15, z, 0, r() * 3, 0, 7); }
  }
  return new THREE.Mesh(p.build(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
}

/** Drei Bergketten hintereinander, je weiter weg, desto mehr verschwinden sie im Dunst. */
function mountains(map: MapDef) {
  const pos: number[] = [], col: number[] = [], fog = new THREE.Color(map.look.skyHorizon), base = new THREE.Color(map.look.snow ? 0xc4d4e4 : map.look.horizon === 'mond' ? 0xb9bcc4 : 0x3d5f5a), sun = new THREE.Vector3(...map.look.sun).normalize(), n = 260;
  for (let ring = 0; ring < 3; ring++) {
    const f = fbm(400 + ring, 9, 6), R = 120 + ring * 55, y0 = -6, H = (16 + ring * 17) * (map.look.horizon === 'mond' ? 0.7 : 1), h = (i: number, k: number) => { const u = (((i % n) + n) % n) / n; return Math.max(0, (f(u, 0.13 + k * 0.05) - 0.4) * 2.3) * H * k; };
    const pt = (i: number, k: number) => { const a = (i / n) * Math.PI * 2, d = R + k * 14 + (f((((i % n) + n) % n) / n, 0.5 + k * 0.1) - 0.5) * 10; return new THREE.Vector3(Math.cos(a) * d, y0 + h(i, k) * 1.35, Math.sin(a) * d); };
    const rows = [0, 0.35, 0.65, 0.85, 1];
    for (let i = 0; i < n; i++) for (let j = 0; j < rows.length - 1; j++) {
      const A = pt(i, rows[j]), B = pt(i + 1, rows[j]), C = pt(i + 1, rows[j + 1]), D = pt(i, rows[j + 1]);
      for (const t of [[A, C, B], [A, D, C]]) {
        const nn = t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0])).normalize(); if (nn.y < 0) nn.negate();
        const c = base.clone().multiplyScalar(0.55 + Math.max(0, nn.dot(sun)) * 1.1).lerp(fog, 0.38 + ring * 0.2);
        for (const v of t) { pos.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); }
      }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
}

/** Abstand jedes Wasserpunkts zum nächsten Bauwerk, für Gischt und flaches Türkis. 160 m, Mitte im Ursprung. */
export function shoreMap(map: MapDef) {
  const n = 192, d = new Uint8Array(n * n), y = map.look.water!.y, l = map.solids.filter((s) => s.y0 < y && s.y1 > y);
  for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i++) {
    const x = ((k + 0.5) / n - 0.5) * 160, z = ((j + 0.5) / n - 0.5) * 160; let m = 8;
    for (const s of l) m = Math.min(m, Math.hypot(Math.max(s.x0 - x, 0, x - s.x1), Math.max(s.z0 - z, 0, z - s.z1)));
    d[i] = (m / 8) * 255;
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RedFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

/** Eigenes Wasser auf dem Spiegel-Durchgang von three: Fresnel, drei Wellengrößen, Gischt, Lichtnetze im Flachen. */
export const WATER_FRAGMENT = `
  uniform sampler2D mirrorSampler,normalSampler,tShore,tN; uniform float time; uniform vec3 sunColor,sunDirection,eye,waterColor; varying vec4 mirrorCoord,worldPosition;
  #include <common>
  #include <packing>
  #include <bsdfs>
  #include <fog_pars_fragment>
  #include <logdepthbuf_pars_fragment>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>
  vec2 nm(vec2 u){ return texture2D(normalSampler,u).xy*2.-1.; }
  void main(){ vec2 p=worldPosition.xz; vec3 toEye=eye-worldPosition.xyz; float dist=length(toEye); vec3 V=toEye/dist;
    float calm=1./(1.+dist*.02);
    vec2 w=nm(p*.021+time*vec2(.011,.007))*.55+nm(p*.067-time*vec2(.017,-.013))*.6+nm(p.yx*.23+time*vec2(.03,.041))*.45*calm;
    vec3 N=normalize(vec3(w.x*.42*calm,1.,w.y*.42*calm)); float sh=getShadowMask();
    vec2 tilt=vec2(N.x*viewMatrix[0][0]+N.z*viewMatrix[2][0],N.z*viewMatrix[0][0]-N.x*viewMatrix[2][0]);
    vec3 refl=texture2D(mirrorSampler,mirrorCoord.xy/mirrorCoord.w-tilt*vec2(.10,.16)*(.25+2./(2.+dist))).rgb;
    float fr=.02+.98*pow(1.-max(dot(V,N),0.),5.); fr=min(fr,.82);
    float shore=texture2D(tShore,p/160.+.5).r*8.; float shallow=exp(-shore*.55);
    vec3 body=mix(waterColor,vec3(.035,.23,.2),shallow*.7)*(.35+.65*sh)*(1.+w.x*.5);
    vec2 cq=p*.32+w*.35; float ca=pow(1.-abs(texture2D(tN,cq+time*.02).a-texture2D(tN,cq.yx*1.13-time*.017).a),14.); body+=vec3(.25,.4,.3)*ca*shallow*sh*.35;
    vec3 H=normalize(V+sunDirection); float sp=pow(max(dot(N,H),0.),900.)*9.+pow(max(dot(N,H),0.),90.)*.16;
    vec3 c=mix(body,refl,fr)+sunColor*sp*sh;
    float fn=texture2D(tN,p*.19+w*.12+time*.004).g*.6+texture2D(tN,p*.71-time*.008).b*.4;
    float lap=.5+.5*sin(shore*3.4-time*1.6+fn*5.); float foam=smoothstep(.45,.75,fn+exp(-shore*2.2)*.42+lap*exp(-shore*1.2)*.16-.14)*exp(-shore*.75);
    c=mix(c,vec3(.78,.86,.86)*(.45+.55*sh),clamp(foam,0.,1.)*.85);
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

export function waterMesh(map: MapDef, g: Gfx, normals: THREE.Texture | null) {
  const w = map.look.water!;
  const mat = g.water === 0 ? new THREE.MeshLambertMaterial({ color: w.color })
    : new THREE.MeshStandardMaterial({ color: new THREE.Color(w.color).multiplyScalar(0.3), roughness: 0.12, metalness: 0.1, normalMap: normals, normalScale: new THREE.Vector2(0.55, 0.55), envMapIntensity: 1.4 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), mat); m.rotation.x = -Math.PI / 2; m.position.y = w.y; m.receiveShadow = g.shadows > 0;
  return m;
}

export function waveNormals(size: number) {
  const d = new Uint8Array(size * size * 4), r = rng(5);
  const waves = Array.from({ length: 26 }, () => ({ x: Math.round((r() - 0.5) * 22), y: Math.round((r() - 0.5) * 22), p: r() * 6.28 })).filter((k) => k.x || k.y);
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i += 4) {
    let dx = 0, dy = 0;
    for (const k of waves) { const c = Math.cos((x / size * k.x + y / size * k.y) * 6.2832 + k.p); dx += k.x * c * 0.014; dy += k.y * c * 0.014; }
    const l = 1 / Math.hypot(dx, dy, 1); d[i] = (dx * l * 0.5 + 0.5) * 255; d[i + 1] = (dy * l * 0.5 + 0.5) * 255; d[i + 2] = (l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(46, 46); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

/** Glühende Fläche für „Boden ist Lava“. Dunkle Schollen auf hellen Rissen, alles aus Rauschen gerechnet, ohne Textur. */
export function lavaMesh(fog: THREE.Fog) {
  const m = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, fogC: { value: fog.color }, fogN: { value: fog.near }, fogF: { value: fog.far } },
    vertexShader: 'varying vec3 w; void main() { vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `varying vec3 w; uniform float time, fogN, fogF; uniform vec3 fogC;
      vec2 h2(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
      float cells(vec2 p) { vec2 i = floor(p), f = fract(p); float a = 8.0, b = 8.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = h2(i + g); o = 0.5 + 0.38 * sin(time * 0.5 + 6.28 * o); float d = length(g + o - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return b - a; }
      void main() {
        vec2 p = w.xz * 0.42 + vec2(sin(w.z * 0.21 + time * 0.3), cos(w.x * 0.19 + time * 0.24)) * 0.5;
        float c = cells(p), f = cells(p * 2.7 + 3.0), crack = 1.0 - smoothstep(0.02, 0.34, c), fine = 1.0 - smoothstep(0.0, 0.3, f), pulse = 0.85 + 0.15 * sin(time * 1.7 + w.x * 0.3 + w.z * 0.2);
        vec3 col = mix(vec3(0.16, 0.02, 0.008), vec3(0.55, 0.07, 0.012), fine * 0.7); col = mix(col, vec3(1.9, 0.5, 0.05), crack * pulse); col += vec3(1.2, 0.8, 0.2) * pow(crack, 6.0);
        col = mix(col, fogC, smoothstep(fogN, fogF, distance(w, cameraPosition)) * 0.8);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(320, 320), m); o.rotation.x = -Math.PI / 2; o.visible = false; return o;
}
