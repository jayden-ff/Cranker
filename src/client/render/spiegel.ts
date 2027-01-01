import * as THREE from 'three';
import type { MapDef } from '../../shared/maps';

/** Hier liegen die vereinfachten Doppel der Map, die nur in Spiegelbildern zu sehen sind */
export const DOPPEL = 5;

/**
 * Ebene Spiegelung: die Szene wird einmal an einer waagerechten Fläche umgeklappt gezeichnet.
 * Der Shader schlägt das Ergebnis über die Weltposition nach. Unscharfe Stufen für rauere Böden sind gleich dabei.
 */
export class Planar {
  readonly rt: THREE.WebGLRenderTarget; readonly mat = { value: new THREE.Matrix4() }; private cam = new THREE.PerspectiveCamera(); private plane = new THREE.Plane(); private v = new THREE.Vector4(); private q = new THREE.Vector4(); private m = new THREE.Matrix4(); private flip = new THREE.Matrix4();
  constructor(w: number, h: number, private y: number, blur: boolean, /** so weit über der Fläche beginnt das Spiegelbild, damit der Boden selbst fehlt */ private gap = 0.02) {
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: blur, minFilter: blur ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter });
    this.cam.matrixAutoUpdate = this.cam.matrixWorldAutoUpdate = false; this.cam.layers.enable(DOPPEL);
  }
  get tex() { return this.rt.texture; }
  /** false, wenn die Kamera darunter steht oder nur nach oben schaut: dann ist von der Fläche nichts zu sehen */
  needed(cam: THREE.PerspectiveCamera) {
    const e = cam.matrixWorld.elements, t = 1 / cam.projectionMatrix.elements[5], s = 1 / cam.projectionMatrix.elements[0];
    if (e[13] <= this.y + 0.05) return false;
    // tiefste der vier Ecken des Bilds
    return -e[9] - Math.abs(e[5]) * t - Math.abs(e[1]) * s < -0.004;
  }
  /** hide: was im Spiegelbild fehlen soll */
  draw(r: THREE.WebGLRenderer, sc: THREE.Scene, cam: THREE.PerspectiveCamera, hide: THREE.Object3D[]) {
    const c = this.cam, y = this.y, p = c.projectionMatrix;
    // Kamera an der Fläche umklappen. Die zweite Spiegelung links gegen rechts hält die Vorderseiten vorn
    this.flip.set(1, 0, 0, 0, 0, -1, 0, 2 * y, 0, 0, 1, 0, 0, 0, 0, 1); c.matrixWorld.multiplyMatrices(this.flip, cam.matrixWorld).multiply(this.m.makeScale(-1, 1, 1)); c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.position.setFromMatrixPosition(c.matrixWorld);
    p.copy(cam.projectionMatrix); p.elements[8] *= -1; p.elements[12] *= -1;
    this.mat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(p).multiply(c.matrixWorldInverse);
    // Schräge Schnittebene: alles unterhalb der Fläche fällt weg, ohne dass ein Shader davon weiß
    this.plane.normal.set(0, 1, 0); this.plane.constant = -(y + this.gap); this.plane.applyMatrix4(c.matrixWorldInverse); const e = p.elements, v = this.v.set(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant), q = this.q;
    q.set((Math.sign(v.x) + e[8]) / e[0], (Math.sign(v.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); v.multiplyScalar(2 / v.dot(q)); e[2] = v.x; e[6] = v.y; e[10] = v.z + 1; e[14] = v.w; c.projectionMatrixInverse.copy(p).invert();
    const was = hide.map((o) => o.visible), to = r.getRenderTarget(), auto = r.shadowMap.autoUpdate; for (const o of hide) o.visible = false; r.shadowMap.autoUpdate = false;
    r.setRenderTarget(this.rt); r.render(sc, c); r.setRenderTarget(to); r.shadowMap.autoUpdate = auto; hide.forEach((o, i) => (o.visible = was[i]));
  }
  dispose() { this.rt.dispose(); }
}

/** Höhe, auf der die meiste spiegelnde Bodenfläche liegt, oder null. Ein Spiegelbild gilt immer nur für eine Höhe. Dächer und Mauerkronen zählen nicht */
export function floorLevel(map: MapDef, shiny: (mat: string) => boolean): number | null {
  const area = new Map<number, number>(); for (const s of map.solids) if (!s.clip && s.ramp === undefined && s.y1 < 5 && Math.min(s.x1 - s.x0, s.z1 - s.z0) > 2.5 && shiny(s.mat)) { const k = Math.round(s.y1 * 50) / 50; area.set(k, (area.get(k) ?? 0) + (s.x1 - s.x0) * (s.z1 - s.z0)); }
  let best: number | null = null, most = 120; for (const [y, a] of area) if (a > most) { most = a; best = y; } return best;
}
