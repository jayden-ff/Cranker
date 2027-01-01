import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { Water } from 'three/addons/objects/Water.js';
import type { World } from '../../shared/collision';
import type { MapDef } from '../../shared/maps';
import type { PlayerInfo, RemoteState } from '../../shared/protocol';
import { PIC, type Gfx, type Pic } from '../settings';
import { cssOf } from './bild';
import { Sharp } from './scharf';
import { sunShadows } from './schatten';
import { atTime } from './tageszeit';
import { Effects } from './effects';
import { Figure } from './fighter';
import { clearShapes } from './figures';
import { grass } from './foliage';
import { Items } from './items';
import { KoopProps } from './koop';
import { StoryProps } from './story';
import { Decoys } from './props';
import { setFine } from './geo';
import { buildMap, type MapMesh } from './mapmesh';
import { painted } from './textures';
import { GLOWS, Post } from './post';
import { NAH, noiseMap, wearParts, type Mirror } from './realism';
import { Seen, ShadowPatch, UNKLAR, type Body } from './temporal';
import { ViewModel } from './viewmodel';
import { Snow } from './wetter';
import { kitShapes } from './attachments';
import { gunModel, tryOn } from './guns';
import { skinParts } from './skins';
import { lavaMesh, shoreMap, skyline, skyMesh, WATER_FRAGMENT, waterMesh, waveNormals } from './sky';

/** Alles, was gezeichnet wird. Wird bei neuer Map oder neuen Grafikoptionen komplett neu aufgebaut. */
export class View {
  renderer: THREE.WebGLRenderer; scene!: THREE.Scene; cam = new THREE.PerspectiveCamera(75, 1, 0.04, 420);
  fx!: Effects; items!: Items; private team = -1; gun!: ViewModel; private map: MapMesh | null = null; private post: Post | null = null; private figs = new Map<number, Figure>(); private figMat!: THREE.Material; private bodyMat!: THREE.Material;
  private zone!: THREE.Mesh; private sky!: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>; private water: THREE.Object3D | null = null; private waves: THREE.Texture | null = null; private light!: THREE.DirectionalLight; private env: THREE.WebGLRenderTarget | null = null;
  private gfx!: Gfx; private dyn = 1; private ema = 16; private hold = 0; private time = 0; private antialias: boolean; private low = false;
  private noise: THREE.Texture | null = null; private shore: THREE.Texture | null = null; private mirror: { r: Reflector; u: Mirror; hide: THREE.Object3D[] } | null = null; private clock = { value: 0 }; private snow: Snow | null = null;
  private patch: ShadowPatch | null = null; private sharp: Sharp | null = null; /** gezeichnete Höhe in Punkten */ private ph = 1; private seen: Seen | null = null; private reflectWater: (() => void) | null = null; private bodies: Body[] = []; private lastPos = new Map<number, THREE.Vector3>(); private movers: { x: number; y: number; z: number; r: number }[] = []; private n = 0; private ceil = 1; private ceilT = 0; private dir = new THREE.Vector3(); private turn = 0;
  private pic: Pic = PIC; private flash = 1; private ray: World['ray'] | null = null; /** gewünschte Bilder pro Sekunde, danach richtet sich die Auflösung */ goal = 60;
  /** Bildeinstellungen übernehmen, wirkt sofort */
  look(p: Pic, flash: number) { this.pic = p; this.flash = flash; const c = this.post ? { filter: '', tint: '' } : cssOf(p); this.canvas.style.filter = c.filter; const s = this.canvas.parentElement; if (s) s.style.setProperty('--tint', c.tint || 'transparent'), s.classList.toggle('tint', !!c.tint); }
  calls = 0; tris = 0;
  /** false, solange der Browser im Hintergrund Shader übersetzt */
  ready = false; onReady: () => void = () => {}; private key = ''; private run = 0; private building: Promise<unknown> = Promise.resolve(); private late: THREE.Material[] = []; private doll: Figure | null = null;

  constructor(public canvas: HTMLCanvasElement, g: Gfx) {
    this.antialias = g.msaa > 0 && !View.wantsPost(g);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.antialias, powerPreference: 'high-performance', stencil: false });
    this.renderer.info.autoReset = false; this.cam.rotation.order = 'YXZ';
  }
  static wantsPost(g: Gfx) { return g.bloom || g.gi || g.lights || g.ao > 0 || g.shafts || g.film || g.msaa === 1; }
  /** Direkte Kantenglättung lässt sich nur mit einer frischen Zeichenfläche umschalten. */
  needsNewCanvas(g: Gfx) { return (g.msaa > 0 && !View.wantsPost(g)) !== this.antialias && !View.wantsPost(g); }

  load(map: MapDef, world: World, g: Gfx) {
    const def = atTime(map, g.time);
    // Vom Menü ins Spiel und zurück bleibt alles stehen, wenn sich nichts geändert hat
    const key = def.id + JSON.stringify(g); if (key === this.key) { for (const f of this.figs.values()) f.dispose(); this.figs.clear(); this.lastPos.clear(); this.setZone(null, 0); this.setLava(null); this.setRing(null); this.decoys.set(undefined); this.story?.reset(); this.koop.update(0, '', undefined, 0, () => null); this.items.update(0, []); this.show(null); return; }
    this.key = key; this.ready = false; this.calls = 0; const run = ++this.run;
    this.clear(); this.gfx = g; this.dyn = 1; this.ceil = 1; this.n = 0; this.ema = 16; this.hold = 2; this.low = g.material === 0;
    const r = this.renderer, l = def.look, sc = (this.scene = new THREE.Scene());
    const real = g.material > 0;
    if (setFine(real)) clearShapes(); if (real) this.noise ??= noiseMap();
    r.toneMapping = real ? THREE.ACESFilmicToneMapping : THREE.NeutralToneMapping; r.toneMappingExposure = real ? 1.12 : 1; r.shadowMap.enabled = g.shadows > 0; r.shadowMap.type = THREE.PCFShadowMap;
    sc.fog = new THREE.Fog(l.fog, l.fogNear, l.fogFar);
    this.sky = skyMesh(def, !this.low && !l.planet, View.wantsPost(g)); sc.add(this.sky);
    if (g.decor) sc.add(skyline(def));
    if (l.snow) sc.add((this.snow = new Snow(world, [160, 700, 1800][g.particles])).mesh);
    sc.add(new THREE.HemisphereLight(l.ambient, real ? new THREE.Color(l.ambientGround).lerp(new THREE.Color(0x8a8a8a), 0.4) : l.ambientGround, l.ambientPower * (this.low ? 2.3 : 0.62)));
    const sun = (this.light = new THREE.DirectionalLight(real ? new THREE.Color(l.sunColor).lerp(new THREE.Color(0xfff6ea), 0.35) : l.sunColor, l.sunPower * (this.low ? 0.72 : 1.3))); sun.position.set(...l.sun).normalize().multiplyScalar(80); sc.add(sun);
    // Lichter auch im Schattenbild zählen lassen: sonst wechselt three.js zweimal pro Bild die Lichtliste und prüft jedes Material neu
    sc.traverse((o) => { if ((o as THREE.Light).isLight) o.layers.enableAll(); });
    if (g.shadows) {
      const b = new THREE.Box3(); for (const s of def.solids) if (!s.clip) { b.expandByPoint(new THREE.Vector3(s.x0, Math.max(-1, s.y0), s.z0)); b.expandByPoint(new THREE.Vector3(s.x1, s.y1, s.z1)); }
      const cam = sun.shadow.camera; sun.updateMatrixWorld(); const m = new THREE.Matrix4().lookAt(sun.position, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)); m.setPosition(sun.position); b.applyMatrix4(m.invert());
      cam.left = b.min.x; cam.right = b.max.x; cam.bottom = b.min.y; cam.top = b.max.y; cam.near = -b.max.z; cam.far = -b.min.z; cam.updateProjectionMatrix();
      sun.castShadow = true; const s = Math.min([0, 1536, 2048, 4096][g.shadows], r.capabilities.maxTextureSize); sun.shadow.mapSize.set(s, s); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.035; sun.shadow.radius = g.shadows === 3 ? 2.2 : 1.5;
      sun.shadow.autoUpdate = g.shadows > 1; sun.shadow.needsUpdate = true;
    }
    if (g.material === 2 && l.mirror) {
      // Pfützen auf Ultra: die Szene wird einmal an der Hoffläche gespiegelt gezeichnet
      const m = new Reflector(new THREE.PlaneGeometry(1, 1), { textureWidth: 960, textureHeight: 540, clipBias: 0.003, multisample: 0 }); m.rotation.x = -Math.PI / 2; m.updateMatrixWorld();
      this.mirror = { r: m, hide: [], u: { tex: { value: m.getRenderTarget().texture }, mat: (m.material as THREE.ShaderMaterial).uniforms.textureMatrix as { value: THREE.Matrix4 } } };
    }
    this.map = buildMap(def, g, g.textures > 1 ? r.capabilities.getMaxAnisotropy() : 2, real ? this.noise : null, this.mirror?.u ?? null); if (this.mirror) this.mirror.hide = this.map.group.children.filter((o) => o.name === 'pflaster' || o.name === 'tiefe-pflaster'); sc.add(this.map.group);
    const parts = (skin: boolean) => {
      const m = g.material === 0 ? new THREE.MeshLambertMaterial({ vertexColors: true }) : g.material === 1 ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.05 }) : new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.12 });
      if (real) wearParts(m as THREE.MeshStandardMaterial, this.noise!, false, skin); if (!skin) skinParts(m, this.clock); if (g.msaa === 1) m.defines = { ...m.defines, MARKE: 1 }; return m;
    };
    this.figMat = parts(false); this.bodyMat = parts(true);
    // Unsichtbare Figur, damit ihr Shader schon übersetzt ist, wenn der erste Gegner auftaucht
    const dummy = new Figure(this.bodyMat, this.figMat, 0x3aa6a6, g.shadows > 1); dummy.root.visible = false; sc.add(dummy.root);
    if (g.grass) { const l = grass(def, world, g.grass, this.clock); if (l) { sc.add(l); if (g.msaa === 1) this.mirror?.hide.push(l); } }
    if (g.material > 0) {
      const pm = new THREE.PMREMGenerator(r), only = new THREE.Scene(), k = skyMesh(def, false); k.material.toneMapped = false; only.add(k); this.env = pm.fromScene(only, 0.02, 0.1, 50); sc.environment = this.env.texture; sc.environmentIntensity = 0.62; k.geometry.dispose(); k.material.dispose();
      pm.dispose();
    }
    if (l.water) {
      if (g.water > 0) this.waves = waveNormals(g.water === 2 ? 512 : 256);
      if (g.water === 2) {
        this.waves!.repeat.set(1, 1);
        const w = new Water(new THREE.PlaneGeometry(420, 420), { textureWidth: 1024, textureHeight: 1024, waterNormals: this.waves!, sunDirection: new THREE.Vector3(...l.sun).normalize(), sunColor: l.sunColor, waterColor: 0x0a3a42, fog: true });
        const wm = w.material as THREE.ShaderMaterial; wm.fragmentShader = WATER_FRAGMENT; wm.uniforms.tShore = { value: (this.shore = shoreMap(def)) }; wm.uniforms.tN = { value: this.noise ??= noiseMap() };
        w.rotation.x = -Math.PI / 2; w.position.y = l.water.y; this.water = w;
        // Der Spiegel wird vor der Szene gezeichnet statt mitten darin: verschachtelt müsste three.js danach jedes Material neu prüfen.
        // Mit TAA genügt er jedes zweite Bild und wird dazwischen an seiner alten Stelle abgelesen.
        const f = w.onBeforeRender, tm = g.msaa === 1, seen = tm ? (this.seen = new Seen(r.getContext() as WebGL2RenderingContext)) : null; let at = -9;
        this.reflectWater = () => {
          // Die Grafikkarte zählt mit, ob vom Wasser ein Punkt zu sehen war. Steckt es hinter Wänden, wird der Spiegel nur selten aufgefrischt
          if (seen && this.n >= 3 && !(this.n % 2 && (seen.now || this.n - at > 12))) return;
          at = this.n; NAH.value = 0; this.cam.updateMatrixWorld(); w.updateMatrixWorld(); f.call(w, r, sc, this.cam, w.geometry, wm, null as never); NAH.value = 1;
        };
        w.onBeforeRender = (...a) => {
          wm.uniforms.eye.value.copy(this.cam.position); if (a[2] === this.cam) seen?.begin(); // nicht im Pfützenspiegel mitzählen
          // Beim Aufnehmen der Umgebung landet alles nach dem Wasser auf einer Seite des Würfels. Das war früher ein Versehen, aber der satte Look der Wasser-Maps hängt daran
          if (this.taking) r.setRenderTarget(r.getRenderTarget());
        };
        w.onAfterRender = () => seen?.end();
      } else this.water = waterMesh(def, g, this.waves);
      sc.add(this.water);
    }
    if (l.mist !== undefined) for (const [y, o] of [[-15.5, 1], [-11, 0.4], [-7.5, 0.22]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshBasicMaterial({ color: l.mist, transparent: o < 1, opacity: o, depthWrite: o === 1, fog: false })); m.rotation.x = -Math.PI / 2; m.position.y = y; sc.add(m); }
    this.fx = new Effects(g.particles, g.bloom, (x, y, z) => world.floor(x, y, z, 0.01), real ? { sun: new THREE.Color(l.sunColor), fog: sc.fog as THREE.Fog, vents: def.decor.filter((d) => d.kind === 'chimney').map((d) => [d.x, d.y + (d.h ?? 1) + 0.5, d.z, d.s ?? 1]) } : undefined); sc.add(this.fx.group); this.fx.shape = (w) => gunModel(w).round; this.fx.shapeMat = this.figMat; this.items = new Items(); sc.add(this.items.group);
    this.gun = new ViewModel(this.figMat, this.bodyMat); this.cam.add(this.gun.root); sc.add(this.cam);
    this.zone = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 48, 1, true), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })); this.zone.visible = false; sc.add(this.zone);
    this.ring = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 72, 1, true), new THREE.MeshBasicMaterial({ color: 0xff4a2a, transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false })); this.ring.visible = false; sc.add(this.ring);
    this.decoys = new Decoys(this.figMat, g.shadows > 0); sc.add(this.decoys.group);
    this.story = def.story ? new StoryProps(def.story, this.figMat, g.shadows > 0, g.bloom ? 2.2 : 1.15) : null; if (this.story) { sc.add(this.story.group); this.story.onMove = (x, y, z, r) => { this.movers.push({ x, y, z, r }); if (g.shadows === 1) sun.shadow.needsUpdate = true; }; }
    this.koop = new KoopProps(this.figMat, g.shadows > 0, g.bloom ? 2.2 : 1.15); sc.add(this.koop.group);
    this.lava = lavaMesh(sc.fog as THREE.Fog); sc.add(this.lava);
    this.post = View.wantsPost(g) ? new Post(r, g, l.sun, l.sunColor, l.skyHorizon, sun, l.water?.y ?? (l.mist !== undefined ? -6 : 0)) : null; r.autoClear = true;
    this.sharp = !this.post && !this.antialias && g.sharp && g.scale < 1.5 ? new Sharp() : null;
    this.patch = g.shadows > 1 ? new ShadowPatch(r, sun, g.soft > 0) : null;
    sunShadows(sc, sun, g, !l.planet && !l.stars, this.patch?.grob ?? { value: UNKLAR }); if (this.post && this.patch) this.post.grob = this.patch.grob; this.ray = (...a) => world.ray(...a); this.look(this.pic, this.flash);
    this.resize();
    // Shader im Hintergrund übersetzen lassen, statt das Fenster einzufrieren. Alte Materialien erst danach wegwerfen, dann werden gleiche Shader weiterbenutzt.
    const old = this.late, before = this.building; this.late = [];
    r.setRenderTarget(this.post?.target ?? this.sharp?.target ?? null); const now = (this.building = r.compileAsync(sc, this.cam).catch(() => {})); r.setRenderTarget(null);
    void Promise.all([before, now, painted()]).then(() => {
      if (this.gone) return; for (const m of old) m.dispose();
      if (run !== this.run) return;
      if (g.material === 2) this.reflect(sc);
      this.ready = true; this.hold = 2; this.ema = 16; this.onReady();
    });
  }
  private gone = false; private taking = false;
  /** Ultra: Spiegelungen zeigen die echte Umgebung der Map statt nur den Himmel */
  private reflect(sc: THREE.Scene) {
    const r = this.renderer, pm = new THREE.PMREMGenerator(r), rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }), cc = new THREE.CubeCamera(0.1, 300, rt), gun = this.gun.root.visible; this.gun.root.visible = false; cc.position.set(-15, 5, 14); this.taking = true; cc.update(r, sc); this.taking = false; this.gun.root.visible = gun;
    const e = pm.fromCubemap(rt.texture); this.env?.dispose(); this.env = e; sc.environment = e.texture; sc.environmentIntensity = 0.85; rt.dispose(); pm.dispose();
  }
  /** Ausstellungsstück für die Profil im Menü */
  show(o: { look: number; color: number; x: number; y: number; z: number; yaw: number } | null) {
    if (this.doll && (!o || this.doll.look !== o.look || this.doll.color !== o.color || !this.doll.root.parent)) { this.doll.dispose(); this.doll = null; }
    if (!o) return; if (!this.doll) { this.doll = new Figure(this.bodyMat, this.figMat, o.color, this.gfx.shadows > 1, o.look); this.scene.add(this.doll.root); }
    this.doll.update({ id: 0, x: o.x, y: o.y, z: o.z, yaw: o.yaw, pitch: 0, grounded: true, crouched: false, sliding: false, alive: true, aim: false, shield: false, hot: false, cold: false, weapon: 0, kit: 0, hp: 100, lean: 0 }, 0.016);
    this.bodies = [{ x: o.x, y: o.y, z: o.z, dx: 0, dy: 0, dz: 0 }]; this.movers.push({ x: o.x, y: o.y + 1, z: o.z, r: 1.9 });
  }

  private piece: THREE.Mesh | null = null;
  /** Waffe auf der Werkbank im Arsenal. Gibt ihre Länge zurück */
  showGun(o: { weapon: number; kit: number; x: number; y: number; z: number; yaw: number; tip: number } | null): number {
    if (!o) { this.piece?.removeFromParent(); this.piece = null; return 0; }
    if (this.piece?.parent !== this.scene) { this.piece = new THREE.Mesh(undefined, this.figMat); this.piece.rotation.order = 'YXZ'; this.scene.add(this.piece); }
    const p = this.piece!; p.geometry = tryOn(o.weapon, kitShapes(o.weapon, o.kit), this.gfx.material > 0); if (!p.geometry.boundingBox) p.geometry.computeBoundingBox(); const b = p.geometry.boundingBox!;
    // um die Mitte der Waffe drehen, nicht um den Griff
    p.rotation.set(0, o.yaw, 0); p.rotation.z = o.tip;
    p.position.set(o.x, o.y, o.z).sub(new THREE.Vector3(0, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2).applyEuler(p.rotation)); return b.max.z - b.min.z;
  }

  private lava!: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  /** eigene Figur von außen (als Gegenstand): ohne Namensschild */ self = -1;
  /** Generator, Roboter, Kanister und Hubschrauber der Koop-Modi */ koop!: KoopProps;
  private ring!: THREE.Mesh; decoys!: Decoys; /** Tore und Aufgaben der Zombie-Story */ story: StoryProps | null = null;
  /** Wand um den Kreis, der enger wird */
  setRing(o: { x: number; y: number; z: number } | null, r = 1) { this.ring.visible = !!o; if (o) { this.ring.position.set(o.x, o.y + 14, o.z); this.ring.scale.set(r, 40, r); } }
  setLava(y: number | null) { this.lava.visible = y !== null; if (y !== null) { this.lava.position.y = y; this.lava.material.uniforms.time.value = this.time; } }
  setZone(z: { x: number; y: number; z: number; r: number } | null, color: number) { this.zone.visible = !!z; if (z) { this.zone.position.set(z.x, z.y + 0.6, z.z); this.zone.scale.set(z.r, 1.2, z.r); (this.zone.material as THREE.MeshBasicMaterial).color.set(color); } }

  players(list: RemoteState[], info: Map<number, PlayerInfo>, team: number, dt: number) {
    // Nach einem Seitenwechsel stimmen die Namensschilder nicht mehr
    if (team !== this.team) { this.team = team; for (const f of this.figs.values()) f.dispose(); this.figs.clear(); }
    const seen = new Set<number>(); let fresh = 0; this.bodies = []; this.movers = [];
    for (const p of list) {
      seen.add(p.id); const i = info.get(p.id); if (!i) continue;
      let f = this.figs.get(p.id);
      const look = i.look ?? 0; if (f && (f.color !== i.color || f.look !== look)) { f.dispose(); this.figs.delete(p.id); f = undefined; }
      // Formen bauen kostet Zeit: höchstens eine neue Figur pro Bild, dann ruckelt nichts
      if (!f && fresh++) continue;
      if (!f) { f = new Figure(this.bodyMat, this.figMat, i.color, this.gfx.shadows > 1, look); if (team >= 0 && i.team === team && p.id !== this.self) f.root.add((f.tag = nameTag(i.name))); this.figs.set(p.id, f); this.scene.add(f.root); }
      f.update(p, dt); f.detail(Math.hypot(p.x - this.cam.position.x, p.y - this.cam.position.y, p.z - this.cam.position.z) * this.cam.fov / 75); if (!p.alive) { this.lastPos.delete(p.id); continue; }
      const o = this.lastPos.get(p.id); this.bodies.push({ x: p.x, y: p.y, z: p.z, dx: o ? p.x - o.x : 0, dy: o ? p.y - o.y : 0, dz: o ? p.z - o.z : 0 }); if (o) o.set(p.x, p.y, p.z); else this.lastPos.set(p.id, new THREE.Vector3(p.x, p.y, p.z));
      this.movers.push({ x: p.x, y: p.y + 1, z: p.z, r: 1.9 });
    }
    for (const [id, f] of this.figs) if (!seen.has(id)) { f.dispose(); this.figs.delete(id); }
  }
  /** Harter Schnitt: niemand ist zu seinem neuen Platz gelaufen */
  cut() { this.lastPos.clear(); for (const f of this.figs.values()) f.cut(); }
  jolt(id: number, k: number) { this.figs.get(id)?.hit(k); }
  shot(id: number) { this.figs.get(id)?.shot(); }
  color(id: number) { return this.figs.get(id)?.color ?? 0xefe3c8; }

  resize() {
    if (!this.gfx) return;
    const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, this.gfx.scale > 1 ? 3 : 2), k = dpr * this.gfx.scale * (this.post?.temporal ? 1 : this.dyn);
    // Mit dem Hochrechnen bleibt die Zeichenfläche groß, nur die Szene wird kleiner gezeichnet. Mehr als doppelt so fein bringt der Filter nichts
    const out = this.sharp ? Math.max(k, Math.min(dpr, dpr * this.gfx.scale * 2)) : k, px = (f: number) => [Math.max(160, Math.round(w * f)), Math.max(90, Math.round(h * f))] as const, [pw, ph] = px(k), [W, H] = px(out);
    this.ph = ph; this.renderer.setPixelRatio(1); const c = this.canvas; if (c.width !== W || c.height !== H) this.renderer.setSize(W, H, false); this.sharp?.size(pw, ph); this.post?.size(pw, ph); this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }

  /** slow = Zeitlupe für Teilchen und Rauch */
  render(dt: number, slow = 1) {
    if (!this.ready) { this.movers = []; return; }
    // Auflösung automatisch anpassen, wenn die Bilder nicht mehr hinterherkommen.
    // Muss vor dem Zeichnen passieren, sonst bleibt die Zeichenfläche ein Bild lang leer.
    const tm = this.post?.temporal;
    if (this.gfx.autoScale && dt < 0.25) {
      this.ema += (dt * 1000 - this.ema) * 0.05; this.hold -= dt; this.ceilT -= dt;
      const low = tm ? 0.58 : 0.5, f = 60 / Math.min(60, this.goal), slow = (tm ? 17.6 : 20) * f;
      if (this.hold <= 0) {
        // Eine Stufe, die gerade zu teuer war, wird erst nach einer Weile wieder probiert
        // Immer noch zu langsam, obwohl schon kleiner gezeichnet wird: dann ist das Hochrechnen selbst zu teuer
        if (this.ema > slow && this.sharp && this.dyn < 0.85) { this.sharp.dispose(); this.sharp = null; this.dyn = 1; this.hold = 1.5; this.resize(); }
        else if (this.ema > slow && this.dyn > low) { this.ceil = Math.max(low, this.dyn - 0.04); this.ceilT = 25; this.dyn = Math.max(low, this.dyn - (this.ema > 22 * f ? 0.14 : 0.07)); this.hold = 0.7; if (!tm) this.resize(); }
        else if (this.ema < 17.2 * f && this.dyn < (tm && this.ceilT > 0 ? this.ceil : 1)) { this.dyn = Math.min(1, this.dyn + (tm ? 0.03 : 0.05)); this.hold = tm ? 1.5 : 4; if (!tm) this.resize(); }
      }
    }
    if (tm) {
      // Bei schnellen Drehungen sieht niemand einzelne Punkte: kurz sparen, beim Anhalten sofort wieder voll zeichnen
      this.cam.updateMatrixWorld(); const d = this.cam.getWorldDirection(new THREE.Vector3()), sp = d.angleTo(this.dir) / Math.max(dt, 0.004); this.dir.copy(d); this.turn = Math.max(Math.min(1, Math.max(0, sp - 1.5) / 4), this.turn - dt * 6);
      this.post!.part = Math.max(0.5, this.dyn * (1 - 0.2 * this.turn)); tm.bodies = this.bodies; this.post!.odd = (this.n % 2 === 0) !== !!this.water;
    }
    this.time += dt; this.clock.value = this.time; this.sky.material.uniforms.time.value = this.time;
    for (const s of this.map!.spin) s.o.rotation.z += s.speed * dt;
    if (this.water) { if (this.gfx.water === 2) ((this.water as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.time.value = this.time; else this.waves?.offset.set(this.time * 0.02, this.time * 0.013); }
    this.snow?.update(this.time, this.cam, this.ph);
    this.fx.update(dt * slow); this.renderer.info.reset();
    if (this.patch) { const l = this.movers; for (const q of this.map!.spin) { if (!q.o.userData.r) continue; const p = q.o.getWorldPosition(new THREE.Vector3()); l.push({ x: p.x, y: p.y, z: p.z, r: q.o.userData.r }); } if (this.light.shadow.map) this.patch.update(this.scene, l); }
    this.movers = []; this.n++;
    if (this.mirror && (!tm || this.n < 3 || this.n % 2 === 0)) { const m = this.mirror, gun = this.gun.root.visible; this.cam.updateMatrixWorld(); for (const o of m.hide) o.visible = false; this.gun.root.visible = false; NAH.value = 0; m.r.onBeforeRender(this.renderer, this.scene, this.cam, m.r.geometry, m.r.material as THREE.Material, null as never); NAH.value = 1; for (const o of m.hide) o.visible = true; this.gun.root.visible = gun; }
    if (this.gfx.shadows) this.light.shadow.radius = this.time;
    this.reflectWater?.();
    if (this.post) {
      const p = this.post, c = this.cam.position, l = this.gfx.lights && this.flash > 0 ? this.fx.sparks.glows : []; p.pic = this.pic; p.dt = dt; p.aim = this.gun.root.visible ? this.gun.aim : 0;
      p.glows = l.length > GLOWS ? [...l].sort((a, b) => b.now / (4 + c.distanceToSquared(b as unknown as THREE.Vector3)) - a.now / (4 + c.distanceToSquared(a as unknown as THREE.Vector3))).slice(0, GLOWS) : l; p.flash = this.flash;
      if (this.pic.dof && p.aim > 0 && this.ray) { const d = this.cam.getWorldDirection(new THREE.Vector3()); p.focus += (Math.max(3, this.ray(c.x, c.y, c.z, d.x, d.y, d.z, 90).t) - p.focus) * (1 - Math.exp(-dt * 10)); }
    }
    if (this.post) this.post.render(this.scene, this.cam); else if (this.sharp && this.ph < this.canvas.height) this.sharp.render(this.renderer, this.scene, this.cam); else this.renderer.render(this.scene, this.cam);
    this.calls = this.renderer.info.render.calls; this.tris = this.renderer.info.render.triangles;
  }

  private clear() {
    this.doll = null; this.snow?.dispose(); this.snow = null; this.patch?.dispose(); this.patch = null; this.seen?.dispose(); this.seen = null; this.reflectWater = null; this.lastPos.clear(); this.bodies = []; this.movers = []; this.post?.dispose(); this.post = null; this.sharp?.dispose(); this.sharp = null; this.map?.dispose(); this.map = null; this.fx?.dispose(); this.env?.dispose(); this.env = null; this.waves?.dispose(); this.waves = null; this.shore?.dispose(); this.shore = null; this.mirror?.r.dispose(); this.mirror?.r.geometry.dispose(); this.mirror = null; this.water = null; this.figs.clear(); this.light?.dispose();
    if (this.gun) this.cam.remove(this.gun.root);
    this.scene?.traverse((o) => { const m = o as THREE.Mesh; if ((m as THREE.SkinnedMesh).isSkinnedMesh) (m as THREE.SkinnedMesh).skeleton.dispose(); if (m.isMesh) { m.geometry.dispose(); if (m.material && !Array.isArray(m.material)) this.late.push(m.material); } });
  }
  dispose() { this.gone = true; this.clear(); this.noise?.dispose(); this.noise = null; this.renderer.dispose(); this.renderer.forceContextLoss(); }
}

function nameTag(name: string) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 48; const q = c.getContext('2d')!;
  q.font = '600 30px Barlow, sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.lineWidth = 6; q.strokeStyle = '#14262a'; q.fillStyle = '#efe3c8'; q.strokeText(name, 128, 24); q.fillText(name, 128, 24);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false })); s.scale.set(2.1, 0.4, 1); s.position.y = 2.2; return s;
}
