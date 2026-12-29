import * as THREE from 'three';
import type { MapDef } from '../../shared/maps';
import { rng } from '../../shared/math';
import type { Gfx } from '../settings';
import { Parts } from './geo';

export function skyMesh(map: MapDef, clouds: boolean) {
  const l = map.look;
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: { top: { value: new THREE.Color(l.skyTop) }, hor: { value: new THREE.Color(l.skyHorizon) }, gnd: { value: new THREE.Color(l.fog) }, sunC: { value: new THREE.Color(l.sunColor) }, sun: { value: new THREE.Vector3(...l.sun).normalize() }, time: { value: 0 } },
    vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 d; uniform vec3 top,hor,gnd,sunC,sun; uniform float time;
      float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec3 v=normalize(d); float y=v.y; vec3 c=mix(hor,top,pow(clamp(y,0.,1.),.55)); c=mix(c,gnd,smoothstep(.0,-.12,y));
        float s=max(dot(v,sun),0.); c+=sunC*(pow(s,900.)*6.+pow(s,24.)*.28);
        ${clouds ? `if(y>.02){ vec2 p=v.xz/(y+.12)*1.3+time*.006; float f=n(p)*.5+n(p*2.1)*.27+n(p*4.3)*.15+n(p*8.7)*.08; float k=smoothstep(.5,.78,f)*smoothstep(.02,.22,y); c=mix(c,mix(hor*1.05,vec3(1.),.45)*(.88+.3*pow(s,4.)),k*.8); }` : ''}
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), mat); mesh.frustumCulled = false; mesh.renderOrder = -10;
  return mesh;
}

/** Silhouetten am Horizont, passend zur Map. */
export function skyline(map: MapDef) {
  const r = rng(map.id.length * 97), p = new Parts(), fog = new THREE.Color(map.look.fog), base = new THREE.Color(map.look.ground);
  for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + r() * 0.08, d = 95 + ring * 42 + r() * 18, x = Math.cos(a) * d, z = Math.sin(a) * d;
    const c = base.clone().lerp(fog, 0.5 + ring * 0.25 + r() * 0.08).getHex(), w = 9 + r() * 12;
    if (map.id === 'federwerk') { const h = 9 + r() * 13 + ring * 7; p.box(c, w, h, w, x, h / 2 - 2, z, 0, a, 0).add(new THREE.CylinderGeometry(0.01, w * 0.72, 4 + r() * 3, 4), c, x, h, z, 0, -a + 0.78, 0); if (r() < 0.2) p.cyl(c, 0.9, 1.4, h + 14, x + 4, h / 2 + 5, z); }
    else if (map.id === 'salzhafen') { if (r() < 0.45) continue; const h = 3 + r() * 11 * (ring + 0.6); p.add(new THREE.ConeGeometry(w * 1.7, h * 1.6, 6), c, x, h * 0.6 - 3.5, z, 0, r() * 3, 0); }
    else { const h = 16 + r() * 26; p.cyl(c, w * 0.8, w * 1.15, h, x, h / 2 - 14, z, 0, r() * 3, 0, 7).cyl(c, w * 0.95, w * 0.7, 3, x, h - 15, z, 0, r() * 3, 0, 7); }
  }
  return new THREE.Mesh(p.build(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
}

export function waterMesh(map: MapDef, g: Gfx, normals: THREE.Texture | null) {
  const w = map.look.water!;
  const mat = g.water === 0 ? new THREE.MeshLambertMaterial({ color: w.color })
    : new THREE.MeshStandardMaterial({ color: w.color, roughness: 0.12, metalness: 0.1, normalMap: normals, normalScale: new THREE.Vector2(0.55, 0.55), envMapIntensity: 1.4 });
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
