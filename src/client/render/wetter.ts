import * as THREE from 'three';
import type { World } from '../../shared/collision';
import type { MapDef } from '../../shared/maps';
import { rng } from '../../shared/math';

/** Schneefall rund um die Kamera: ein Draw-Call, alles im Vertex-Shader. Unter Dächern schneit es nicht. */
export class Snow {
  mesh: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>; private roof: THREE.DataTexture;

  constructor(w: World, count: number) {
    // Höchste offene Fläche pro Feld, 72 m breit
    const n = 144, d = new Float32Array(n * n), r = rng(31);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * 72, z = ((j + 0.5) / n - 0.5) * 72; let top = 0;
      for (const s of w.near(x, z, x, z)) if (!s.clip && x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1) top = Math.max(top, s.ramp === undefined ? s.y1 : (s.y0 + s.y1) / 2);
      d[j * n + i] = top;
    }
    this.roof = new THREE.DataTexture(d, n, n, THREE.RedFormat, THREE.FloatType); this.roof.needsUpdate = true;
    const g = new THREE.BufferGeometry(), p = new Float32Array(count * 3); for (let i = 0; i < p.length; i++) p[i] = r();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { time: { value: 0 }, eye: { value: new THREE.Vector3() }, px: { value: 600 }, roof: { value: this.roof } },
      vertexShader: `uniform float time,px; uniform vec3 eye; uniform sampler2D roof; varying float k;
        void main(){ vec3 box=vec3(34.,18.,34.); float q=fract(position.x*91.7);
          vec3 w=position*box; w.y-=time*(1.1+q*.9); w.xz+=vec2(sin(time*.7+q*40.),cos(time*.6+q*70.))*.5+time*vec2(.35,.15);
          w=mod(w-eye+box*.5,box)+eye-box*.5; float top=texture2D(roof,w.xz/72.+.5).r;
          vec4 m=viewMatrix*vec4(w,1.); gl_Position=projectionMatrix*m; float z=-m.z; k=smoothstep(.6,2.,z)*smoothstep(17.,11.,z);
          if(w.y<top||z<.3){ gl_Position=vec4(2.,2.,2.,1.); } gl_PointSize=clamp((.05+q*.045)*px*projectionMatrix[1][1]*.5/z,1.,px*.02); }`,
      fragmentShader: `varying float k; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(.97,.98,1.),smoothstep(.5,.2,d)*k*.85);
        #include <colorspace_fragment>
      }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  update(time: number, cam: THREE.Camera, height: number) { const u = this.mesh.material.uniforms; u.time.value = time; u.px.value = height; (u.eye.value as THREE.Vector3).setFromMatrixPosition(cam.matrixWorld); }
  dispose() { this.roof.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

/** Glaskuppel: am Rand fast weiß, in der Mitte durchsichtig, dazu zwei weiche Fensterreflexe. */
export function domeMesh(map: MapDef) {
  const { r, y } = map.look.dome!;
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.55), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 n,w; void main(){ n=normalize(position); vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
    fragmentShader: `varying vec3 n,w; void main(){ vec3 v=normalize(w-cameraPosition); float f=pow(1.-abs(dot(v,normalize(n))),2.5); float a=atan(n.z,n.x);
      float s=smoothstep(.10,.04,abs(a-.7))*smoothstep(.16,.10,abs(n.y-.52))+smoothstep(.05,.01,abs(a-.92))*smoothstep(.16,.10,abs(n.y-.52))+smoothstep(.12,.05,abs(a+2.3))*smoothstep(.12,.07,abs(n.y-.42));
      gl_FragColor=vec4(1.,1.,1.,clamp(f*.5+s*.22+smoothstep(.2,.02,n.y)*.12,0.,.6));
      #include <colorspace_fragment>
    }`,
  }));
  m.position.y = y; m.renderOrder = 4; return m;
}
