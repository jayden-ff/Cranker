import * as THREE from 'three';
import type { World } from '../../shared/collision';
import type { MapDef } from '../../shared/maps';
import { rng } from '../../shared/math';

/** Gras und Unkraut am Fuß von Wänden, auf Wiesen auch frei: ein Draw-Call, der Wind läuft im Vertex-Shader. */
export function grass(map: MapDef, w: World, amount: 1 | 2 | 3, time: { value: number }): THREE.Group | null {
  const cfg = map.look.grass; if (!cfg) return null; const { dry, open, on: ground } = cfg;
  const r = rng(4711), pos: number[] = [], nor: number[] = [], tip: number[] = [];
  for (let b = 0; b < 9; b++) {
    const a = r() * 6.28, d = r() * 0.09, h = 0.6 + r() * 0.4, lean = 0.15 + r() * 0.35, x = Math.cos(a) * d, z = Math.sin(a) * d, cx = Math.cos(a), cz = Math.sin(a), wd = 0.011 + r() * 0.006;
    const at = (t: number, s: number) => { const k = lean * t * t * h, q = wd * (1 - t) * s; pos.push(x + cx * k - cz * q, h * t, z + cz * k + cx * q); nor.push(cx * 0.35, 0.9, cz * 0.35); tip.push(t); };
    at(0, -1); at(0, 1); at(0.55, 1); at(0, -1); at(0.55, 1); at(0.55, -1); at(0.55, -1); at(0.55, 1); at(1, 0);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('tip', new THREE.Float32BufferAttribute(tip, 1));
  const spots: THREE.Matrix4[] = [], want = cfg.n * [0, 1, 2, 4][amount], q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), hosts = map.solids.filter((s) => !s.clip && s.ramp === undefined && (map.look.float ? s.mat !== ground && s.y1 > 0.8 : s.y0 <= 0.01 && s.y1 > 0.8 && s.y0 > -5)), floors = map.solids.filter((s) => s.mat === ground);
  for (let tries = 0; spots.length < want && tries < want * 8; tries++) {
    let x: number, z: number, y = 0;
    if (open && r() < (dry ? 0.35 : 0.7)) { const s = floors[Math.floor(r() * floors.length)]; x = s.x0 + r() * (s.x1 - s.x0); z = s.z0 + r() * (s.z1 - s.z0); if (map.look.float) y = s.y1; if (Math.sin(x * 0.7) * Math.cos(z * 0.6) + r() * 0.4 < (dry ? 0.75 : 0.1)) continue; }
    else {
      const s = hosts[Math.floor(r() * hosts.length)]; if (map.look.float) y = s.y0; const o = 0.03 + r() * r() * (open ? 0.8 : 0.22), X = s.x1 - s.x0, Z = s.z1 - s.z0;
      if (r() < X / (X + Z)) { x = s.x0 + r() * X; z = r() < 0.5 ? s.z0 - o : s.z1 + o; } else { z = s.z0 + r() * Z; x = r() < 0.5 ? s.x0 - o : s.x1 + o; }
      if (Math.sin(x * 1.3 + 2) * Math.sin(z * 1.1) < (open ? -0.35 : 0.05)) continue;
    }
    if (!floors.some((f) => x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1) || Math.abs(w.floor(x, y + 0.3, z, 0.01) - y) > 0.02 || w.ray(x, y + 0.02, z, 0, 1, 0, 0.6).solid) continue;
    const k = (open ? 0.3 : 0.15) * (0.6 + r() * 0.8);
    spots.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, r() * 6.28), new THREE.Vector3(k * 1.5, k, k * 1.5)));
  }
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, side: THREE.DoubleSide });
  // In Felder von 12 m aufgeteilt, damit alles außerhalb des Bilds gar nicht erst gerechnet wird
  const group = new THREE.Group(), cells = new Map<string, { m: THREE.Matrix4; c: THREE.Color }[]>(), box = new THREE.Vector3();
  for (const m of spots) { box.setFromMatrixPosition(m); const k = `${Math.floor(box.x / 12)},${Math.floor(box.z / 12)}`, c = dry ? new THREE.Color().setHSL(0.1 + r() * 0.05, 0.4, 0.3 + r() * 0.14) : new THREE.Color().setHSL(0.2 + r() * 0.08, open ? 0.5 : 0.38, (open ? 0.22 : 0.17) + r() * 0.09); let l = cells.get(k); if (!l) cells.set(k, (l = [])); l.push({ m, c }); }
  for (const l of cells.values()) { const mesh = new THREE.InstancedMesh(geo, mat, l.length); l.forEach(({ m, c }, i) => { mesh.setMatrixAt(i, m); mesh.setColorAt(i, c); }); mesh.computeBoundingSphere(); mesh.receiveShadow = true; group.add(mesh); }
  mat.customProgramCacheKey = () => 'gras';
  mat.onBeforeCompile = (s) => {
    s.uniforms.time = time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute float tip; varying float vT; uniform float time;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vT=tip; { vec3 o=instanceMatrix[3].xyz; float g=sin(time*1.7+o.x*.5+o.z*.35)+.5*sin(time*3.9+o.x*1.9); transformed.xz+=vec2(.09,.05)*g*tip*tip; }`);
    // Halme lassen Licht durch: gegen die Sonne leuchten die Spitzen
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying float vT;').replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb*=mix(.45,1.25,vT);')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal=normalize(vNormal);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.1,1.,.5)*directionalLights[0].color*pow(saturate(dot(-normalize(vViewPosition),directionalLights[0].direction)),3.)*vT*.35;
        #endif`);
  };
  return group;
}
