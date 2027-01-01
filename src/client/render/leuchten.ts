import * as THREE from 'three';

const vs = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';

/**
 * Leuchten: alles, was heller ist als weißes Papier in der Sonne (Lampen, Neon, Mündungsfeuer, Funken, Sonne im Wasser), strahlt aus.
 * Das Bild wird stufenweise halbiert und auf dem Rückweg wieder aufaddiert. Jede Stufe ist ein Viertel der vorigen,
 * deshalb kostet auch ein sehr weiter Schein fast nichts. Ersetzt den UnrealBloomPass mit seinen zehn großen Unschärfen.
 */
export class Bloom {
  private t: THREE.WebGLRenderTarget[]; private down: THREE.ShaderMaterial; private first: THREE.ShaderMaterial; private up: THREE.ShaderMaterial;
  constructor(private levels = 6) {
    this.t = Array.from({ length: levels }, () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
    const u = () => ({ t: { value: null }, px: { value: new THREE.Vector2() } }), mat = (frag: string, o: object = {}) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: u(), vertexShader: vs, fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; ${frag}`, ...o });
    // Erste Stufe: nur Helles durchlassen und einzelne grelle Punkte dämpfen, sonst flimmert der Schein
    this.first = mat(`vec4 g(float x,float y){ vec3 c=min(texture2D(t,vUv+vec2(x,y)*px).rgb,vec3(24.)); float l=max(c.r,max(c.g,c.b)), s=clamp(l-.85,0.,.8); s=s*s*.625; c*=max(s,l-1.25)/max(l,1e-3); return vec4(c,1.)/(1.+max(c.r,max(c.g,c.b))); }
      void main(){ vec4 s=g(-1.,-1.)+g(1.,-1.)+g(-1.,1.)+g(1.,1.); gl_FragColor=vec4(s.rgb/s.a,1.); }`);
    this.down = mat('void main(){ vec3 c=texture2D(t,vUv).rgb*.5; c+=(texture2D(t,vUv-px).rgb+texture2D(t,vUv+px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv-vec2(px.x,-px.y)).rgb)*.125; gl_FragColor=vec4(c,1.); }');
    this.up = mat(`void main(){ vec3 c=(texture2D(t,vUv+vec2(-1.,0.)*px*2.).rgb+texture2D(t,vUv+vec2(1.,0.)*px*2.).rgb+texture2D(t,vUv+vec2(0.,-1.)*px*2.).rgb+texture2D(t,vUv+vec2(0.,1.)*px*2.).rgb)+(texture2D(t,vUv-px).rgb+texture2D(t,vUv+px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv-vec2(px.x,-px.y)).rgb)*2.; gl_FragColor=vec4(c/12.,1.); }`, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation });
  }
  get tex() { return this.t[0].texture; }
  size(w: number, h: number) { for (const t of this.t) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); t.setSize(w, h); } }
  render(img: THREE.WebGLRenderTarget, pass: (m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget) => void, r: THREE.WebGLRenderer) {
    const run = (m: THREE.ShaderMaterial, from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget) => { m.uniforms.t.value = from.texture; (m.uniforms.px.value as THREE.Vector2).set(1 / from.width, 1 / from.height); pass(m, to); };
    run(this.first, img, this.t[0]); for (let i = 1; i < this.levels; i++) run(this.down, this.t[i - 1], this.t[i]);
    const auto = r.autoClear; r.autoClear = false; for (let i = this.levels - 1; i > 0; i--) run(this.up, this.t[i], this.t[i - 1]); r.autoClear = auto;
  }
  dispose() { for (const t of this.t) t.dispose(); for (const m of [this.first, this.down, this.up]) m.dispose(); }
}
