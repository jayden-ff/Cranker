import type { Mat, RampDir, Solid } from '../collision';
import type { StoryMap } from '../story';
import type { Chest } from '../truhen';

export interface Spawn { x: number; y: number; z: number; yaw: number; team: 0 | 1 }
export interface Zone { x: number; y: number; z: number; r: number }

/** Reine Deko ohne Kollision. Der Client weiß, wie sie aussieht. */
export interface Decor {
  kind: 'chimney' | 'pipe' | 'lamp' | 'tree' | 'sign' | 'window' | 'crane' | 'tank' | 'flag' | 'ship' | 'tanne' | 'gleis' | 'lok'
    | 'dach' | 'markise' | 'girlande' | 'lichterkette' | 'neon' | 'lichter' | 'riesenrad' | 'zelt' | 'schiene' | 'rutsche' | 'achterbahn' | 'kaktus' | 'palme' | 'urwaldbaum' | 'ranke' | 'farn'
    | 'schirm' | 'liege' | 'schuessel' | 'antenne' | 'luefter' | 'reaktor' | 'wasserturm' | 'brunnen'
    | 'fackel' | 'banner' | 'truhe' | 'windrad' | 'plane' | 'katapult' | 'wasserfall' | 'segel' | 'ballon' | 'pilz';
  x: number; y: number; z: number;
  /** Drehung um y in Vierteln */
  rot?: number;
  s?: number;
  h?: number;
  /** Länge entlang der Wand oder des Wegs */
  w?: number;
  color?: number;
  text?: string;
}

export interface MapLook {
  skyTop: number; skyHorizon: number; ground: number;
  sun: [number, number, number]; sunColor: number; sunPower: number;
  ambient: number; ambientGround: number; ambientPower: number;
  fog: number; fogNear: number; fogFar: number;
  water?: { y: number; color: number };
  /** Silhouetten in der Ferne */
  horizon: 'stadt' | 'nachtstadt' | 'hochhaus' | 'berge' | 'fels' | 'mond' | 'wald' | 'inseln';
  /** Schneefall und Schneehauben */
  snow?: boolean;
  stars?: boolean;
  /** Alles gepflegt: kein Rost auf Blech und Stahl */
  clean?: boolean;
  /** Stärke des Lampenlichts, das beim Laden in die Flächen gebacken wird */
  lamps?: number;
  /** Planet am Himmel: Richtung, Größe, Farbe */
  planet?: { dir: [number, number, number]; r: number; color: number };
  /** Dunst in der Tiefe, für Maps mit Abgrund */
  mist?: number;
  /** Lavameer in der Tiefe, auf dieser Höhe */
  lava?: number;
  /** Schwebt: man sieht auch von unten dagegen, der Dunst liegt tiefer, Gras wächst auf jeder Höhe */
  float?: boolean;
  /** Wo es geregnet hat: 0 trocken, 1 viele Pfützen */
  wet?: Partial<Record<Mat, number>>;
  /** Pfützen auf dem Pflaster spiegeln auf Ultra die Szene */
  mirror?: boolean;
  /** Gras: worauf es wächst, ob auch auf freier Fläche, trocken oder grün */
  grass?: { on: Mat; open: boolean; dry: boolean; n: number };
}

export interface MapDef {
  /** Türen und Aufgaben, nur für die Zombie-Story */
  story?: StoryMap;
  id: string;
  name: string;
  blurb: string;
  /** Farbe des Menüs, solange die Map gewählt ist */
  accent: string;
  solids: Solid[];
  decor: Decor[];
  spawns: Spawn[];
  zones: Zone[];
  look: MapLook;
  /** Riesige Map: Startpunkte liegen näher beieinander, damit man auch zu zweit schnell im Gefecht ist */
  big?: boolean;
  /** Extras zum Einsammeln, siehe loot.ts */
  loot?: { kind: number; x: number; y: number; z: number }[];
  /** Truhen für Skyblock und Battle Royale, siehe truhen.ts */
  chests?: Chest[];
  /** Namen der großen Orte, für die Übersichtskarte */
  labels?: { name: string; x: number; z: number }[];
  /** Geheime Orte: der Name erscheint beim ersten Betreten. Reihenfolge nicht ändern, sie steckt in gespeicherten Profilen */
  places?: { name: string; x: number; y: number; z: number; r: number }[];
  /** halbe Breite und Tiefe des Spielfelds: Innenseite der Außenmauern, oder ein Stück hinter dem letzten Steg */
  area: [number, number];
  /** darunter ist man raus */
  killY: number;
}

export class Builder {
  solids: Solid[] = [];
  decor: Decor[] = [];
  spawns: Spawn[] = [];
  zones: Zone[] = [];
  private flip = false;

  /** Quader über Mittelpunkt x/z, Breite w (x), Tiefe d (z), Unterkante y, Höhe h */
  box(x: number, z: number, w: number, d: number, y: number, h: number, mat: Mat, color: number, clip = false) {
    if (this.flip) { x = -x; z = -z; }
    this.solids.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0: y, y1: y + h, mat, color, ...(clip ? { clip } : {}) });
    return this;
  }

  ramp(x: number, z: number, w: number, d: number, y: number, h: number, dir: RampDir, mat: Mat, color: number) {
    if (this.flip) { x = -x; z = -z; dir = (dir ^ 1) as RampDir; }
    this.solids.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0: y, y1: y + h, mat, color, ramp: dir });
    return this;
  }

  /** Sprungfeld auf dem Boden, Tempo in m/s */
  pad(x: number, z: number, w: number, y: number, v: [number, number, number], color: number) {
    this.box(x, z, w, w, y, 0.12, 'leucht', color); this.solids[this.solids.length - 1].pad = this.flip ? [-v[0], v[1], -v[2]] : v; return this;
  }

  /** Unsichtbarer Körper, damit man in runde Deko weder hineinläuft noch hindurchschießt */
  clip(x: number, z: number, w: number, y: number, h: number) { return this.box(x, z, w, w, y, h, 'holz', 0, true); }

  /** Zeltdach: gestreifter Kegel mit abgestuftem Körper darin */
  zelt(x: number, z: number, y: number, r: number, h: number, color: number) {
    for (let k = 0; k < 4; k++) this.clip(x, z, r * 1.65 * (1 - k / 4), y + (h * k) / 4, h / 4);
    return this.deco({ kind: 'zelt', x, y, z, s: r, h, color });
  }

  deco(d: Decor) {
    this.decor.push(this.flip ? { ...d, x: -d.x, z: -d.z, rot: (d.rot ?? 0) + 2 } : d);
    return this;
  }

  /** yaw in Grad, 0 schaut nach -z */
  spawn(x: number, z: number, deg: number, y = 0) {
    const yaw = ((deg + (this.flip ? 180 : 0)) * Math.PI) / 180;
    this.spawns.push({ x: this.flip ? -x : x, y, z: this.flip ? -z : z, yaw, team: this.flip ? 1 : 0 });
    return this;
  }

  zone(x: number, z: number, r: number, y = 0) {
    this.zones.push({ x, y, z, r });
    return this;
  }

  /** Baut etwas und dasselbe noch einmal um 180° gedreht. So sind beide Seiten fair. */
  both(fn: (b: Builder) => void) {
    fn(this);
    this.flip = true; fn(this); this.flip = false;
    return this;
  }
}
