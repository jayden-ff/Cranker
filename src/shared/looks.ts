/** Aussehen einer Figur. Rein optisch: Trefferflächen und Tempo bleiben für alle gleich. */
export interface Look { name: string; level: number; /** so viele goldene Enten muss man gefunden haben */ ducks?: number }
/** Reihenfolge nicht ändern, sie steckt in gespeicherten Profilen. Neues hinten anhängen. */
export const HEADS: Look[] = [
  { name: 'Helm', level: 1 }, { name: 'Kapuze', level: 2 }, { name: 'Cap', level: 3 }, { name: 'Crosshelm', level: 5 }, { name: 'Gasmaske', level: 7 },
  { name: 'Ninja', level: 9 }, { name: 'Roboter', level: 12 }, { name: 'Astronaut', level: 15 }, { name: 'Katzenhelm', level: 18 }, { name: 'Samurai', level: 22 },
];
export const OUTFITS: Look[] = [{ name: 'Jacke', level: 1 }, { name: 'Weste', level: 3 }, { name: 'Trainingsanzug', level: 8 }, { name: 'Rüstung', level: 14 }];
export const BACKS: Look[] = [{ name: 'Rucksack', level: 1 }, { name: 'Schwert', level: 4 }, { name: 'Jetpack', level: 6 }, { name: 'Lautsprecher', level: 10 }, { name: 'Flügel', level: 17 }, { name: 'Goldene Ente', level: 1, ducks: 15 }];
/** Kopf, Rücken und Outfit passen zusammen in eine Zahl, damit es im Netz fast nichts kostet. */
export const packLook = (head: number, back: number, outfit = 0) => head | (back << 4) | (outfit << 7);
export const headOf = (l: number) => l & 15;
export const backOf = (l: number) => (l >> 4) & 7;
export const outfitOf = (l: number) => (l >> 7) & 31;
export const cleanLook = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 4096 && headOf(v) < HEADS.length && backOf(v) < BACKS.length && outfitOf(v) < OUTFITS.length ? v : 0);
/** Für Bots: irgendein gültiges Aussehen */
export const anyLook = (rnd: () => number) => packLook(Math.floor(rnd() * HEADS.length), Math.floor(rnd() * BACKS.length), Math.floor(rnd() * OUTFITS.length));

// ---- Gestalt ----
/** Manche Modi verändern die Figur. Das steht im Aussehen ab Bit 16 und kommt immer vom Server, nie vom Spieler. */
export const Form = { NONE: 0, GIANT: 1, MINI: 2, HEAD: 3, ICE: 4, /** ab hier ist man ein Gegenstand aus PROPS */ PROP: 8 } as const;
/** Gegenstände fürs Verstecken: halbe Breite und Höhe der Trefferfläche */
export const PROPS = [{ name: 'Kiste', w: 0.5, h: 1 }, { name: 'Fass', w: 0.38, h: 1.1 }, { name: 'Topfpflanze', w: 0.36, h: 1.25 }, { name: 'Verkehrshütchen', w: 0.27, h: 0.78 }, { name: 'Mülltonne', w: 0.4, h: 1.2 }, { name: 'Kartons', w: 0.5, h: 0.95 }];
const SIZES = [1, 1.7, 0.6, 1, 1];
export const formOf = (l = 0) => l >> 16;
/** Nummer des Gegenstands, -1 = normale Figur */
export const propOf = (l = 0) => (formOf(l) >= Form.PROP ? formOf(l) - Form.PROP : -1);
export const sizeOf = (l = 0) => SIZES[formOf(l)] ?? 1;
/** So viel größer ist der Kopf */
export const skullOf = (l = 0) => (formOf(l) === Form.HEAD ? 2 : 1);
