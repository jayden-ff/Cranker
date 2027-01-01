import { cleanKit, fit, looksOf } from './kits';

export interface Weapon {
  id: number;
  key: string;
  name: string;
  hint: string;
  auto: boolean;
  /** Sekunden zwischen zwei Schüssen */
  rate: number;
  damage: number;
  head: number;
  pellets: number;
  /** Streuung in Radiant: Hüfte / gezielt / zusätzlich pro Tempo */
  spread: number;
  aimSpread: number;
  moveSpread: number;
  /** voller Schaden bis near, danach linear bis min bei far */
  near: number; far: number; min: number;
  mag: number;
  reload: number;
  speed: number;
  zoom: number;
  kick: number;
  /** Geschosse statt Sofort-Treffer. radius 0 = nur direkter Treffer, fuse = Zeitzünder */
  proj?: { speed: number; radius: number; push: number; grav: number; bounce?: number; fuse?: number;
    /** so dick ist das Geschoss beim Treffen, in Metern */ fat?: number;
    /** lenkt von selbst auf Gegner zu, Radiant pro Sekunde */ home?: number;
    /** klebt an der Wand und zündet, sobald ein Gegner so nah kommt */ stick?: number;
    /** schneidet durch Gegner durch, nach jedem Abprall wieder scharf */ slice?: boolean;
    /** öffnet beim Aufprall ein Loch, das Gegner ansaugt, und explodiert erst danach */ pull?: { r: number; time: number; force: number } };
  /** feste Salve pro Abzug */
  burst?: { n: number; gap: number };
  /** maximale Reichweite in Metern */
  range?: number;
  /** schiebt Getroffene weg und den Schützen zurück */
  push?: number;
  /** geht durch Gegner durch */
  pierce?: boolean;
  /** Nahkampf, braucht keine Munition */
  melee?: boolean;
  /** springt nach dem Treffer auf bis zu n weitere Gegner im Umkreis r, jedes Mal mit k-fachem Schaden */
  chain?: { n: number; r: number; k: number };
  /** Getroffene sind so viele Sekunden langsamer */
  slow?: number;
  /** wer dasselbe Ziel weiter trifft, macht bis zu so viel mehr Schaden (0.6 = 60 %) */
  ramp?: number;
  /** so viel dicker als eine Kugel ist der Strahl, in Metern */
  wide?: number;
  /** Sekunden, die sie anläuft, bevor der erste Schuss fällt */
  windup?: number;
  /** Energiewaffe ohne normalen Lauf */
  sci?: boolean;
  /** Schalldämpfer: leise und ohne Mündungsfeuer */
  quiet?: boolean;
}

export const WEAPONS: Weapon[] = [
  { id: 0, key: 'sturmgewehr', name: 'Sturmgewehr', hint: 'Allrounder, trifft auf jede Distanz', auto: true, rate: 0.105, damage: 20, head: 1.6, pellets: 1, spread: 0.02, aimSpread: 0.004, moveSpread: 0.012, near: 28, far: 70, min: 0.7, mag: 28, reload: 1.2, speed: 1, zoom: 0.72, kick: 0.011 },
  { id: 1, key: 'mp', name: 'MP', hint: 'Schnellfeuer für den Nahkampf, macht dich flinker', auto: true, rate: 0.066, damage: 14, head: 1.5, pellets: 1, spread: 0.03, aimSpread: 0.016, moveSpread: 0.006, near: 14, far: 42, min: 0.5, mag: 36, reload: 1, speed: 1.08, zoom: 0.82, kick: 0.007 },
  { id: 2, key: 'sniper', name: 'Sniper', hint: 'Ein Schuss, ein Kopf. Gezielt exakt, aus der Hüfte nicht', auto: false, rate: 1.05, damage: 82, head: 2, pellets: 1, spread: 0.07, aimSpread: 0, moveSpread: 0.03, near: 200, far: 201, min: 1, mag: 4, reload: 1.5, speed: 0.96, zoom: 0.32, kick: 0.05 },
  { id: 3, key: 'schrotflinte', name: 'Schrotflinte', hint: 'Acht Kugeln auf einmal, tödlich um die Ecke', auto: false, rate: 0.72, damage: 13, head: 1.25, pellets: 8, spread: 0.062, aimSpread: 0.045, moveSpread: 0.004, near: 8, far: 26, min: 0.2, mag: 5, reload: 1.35, speed: 1.03, zoom: 0.85, kick: 0.045 },
  { id: 4, key: 'raketenwerfer', name: 'Raketenwerfer', hint: 'Explodiert beim Aufprall. Unter die Füße geschossen hebt er dich ab', auto: false, rate: 0.85, damage: 92, head: 1, pellets: 1, spread: 0.004, aimSpread: 0.001, moveSpread: 0, near: 200, far: 201, min: 1, mag: 4, reload: 1.5, speed: 0.98, zoom: 0.8, kick: 0.04, proj: { speed: 44, radius: 3.8, push: 13, grav: 5 } },
  { id: 5, key: 'pistole', name: 'Pistole', hint: 'Zweitwaffe, schnell gezogen', auto: false, rate: 0.16, damage: 27, head: 1.7, pellets: 1, spread: 0.014, aimSpread: 0.004, moveSpread: 0.01, near: 18, far: 50, min: 0.6, mag: 12, reload: 0.85, speed: 1.06, zoom: 0.8, kick: 0.018 },
  { id: 6, key: 'salvengewehr', name: 'Salvengewehr', hint: 'Drei Schüsse pro Abzug', auto: false, rate: 0.34, damage: 23, head: 1.6, pellets: 1, spread: 0.018, aimSpread: 0.003, moveSpread: 0.01, near: 32, far: 80, min: 0.7, mag: 24, reload: 1.3, speed: 1, zoom: 0.65, kick: 0.012, burst: { n: 3, gap: 0.058 } },
  { id: 7, key: 'mg', name: 'Maschinengewehr', hint: 'Schießt ohne Ende, ist aber schwer', auto: true, rate: 0.082, damage: 17, head: 1.4, pellets: 1, spread: 0.034, aimSpread: 0.014, moveSpread: 0.02, near: 26, far: 70, min: 0.65, mag: 80, reload: 2.25, speed: 0.86, zoom: 0.8, kick: 0.008 },
  { id: 8, key: 'doppelflinte', name: 'Doppelflinte', hint: 'Zwei Ladungen, sofort hintereinander', auto: false, rate: 0.2, damage: 12, head: 1.2, pellets: 10, spread: 0.095, aimSpread: 0.075, moveSpread: 0.004, near: 6, far: 20, min: 0.15, mag: 2, reload: 1.15, speed: 1.05, zoom: 0.88, kick: 0.06 },
  { id: 9, key: 'praezision', name: 'Präzisionsgewehr', hint: 'Ruhige Einzelschüsse auf weite Distanz', auto: false, rate: 0.27, damage: 44, head: 1.9, pellets: 1, spread: 0.035, aimSpread: 0.001, moveSpread: 0.02, near: 60, far: 120, min: 0.8, mag: 10, reload: 1.35, speed: 0.98, zoom: 0.5, kick: 0.026 },
  { id: 10, key: 'flammenwerfer', name: 'Flammenwerfer', hint: 'Dauerfeuer, aber nur ganz nah', auto: true, rate: 0.06, damage: 5.5, head: 1, pellets: 3, spread: 0.11, aimSpread: 0.08, moveSpread: 0, near: 6, far: 11, min: 0.4, mag: 60, reload: 1.3, speed: 1.08, zoom: 0.9, kick: 0.003, range: 11 },
  { id: 11, key: 'abprallgewehr', name: 'Abprallgewehr', hint: 'Kugeln, die von Wänden abprallen', auto: true, rate: 0.24, damage: 48, head: 1, pellets: 1, spread: 0.012, aimSpread: 0.004, moveSpread: 0.004, near: 200, far: 201, min: 1, mag: 12, reload: 1.2, speed: 1.04, zoom: 0.8, kick: 0.012, proj: { speed: 46, radius: 0, push: 0, grav: 9, bounce: 3 } },
  { id: 12, key: 'granatwerfer', name: 'Granatwerfer', hint: 'Die Granate rollt und explodiert nach kurzer Zeit', auto: false, rate: 0.7, damage: 105, head: 1, pellets: 1, spread: 0.004, aimSpread: 0.001, moveSpread: 0, near: 200, far: 201, min: 1, mag: 3, reload: 1.45, speed: 1, zoom: 0.85, kick: 0.03, proj: { speed: 23, radius: 4.4, push: 14, grav: 17, bounce: 9, fuse: 1.25 } },
  { id: 13, key: 'luftkanone', name: 'Luftkanone', hint: 'Druckstoß, der Gegner und dich selbst wegschiebt', auto: false, rate: 0.8, damage: 15, head: 1, pellets: 6, spread: 0.13, aimSpread: 0.11, moveSpread: 0, near: 6, far: 13, min: 0.3, mag: 4, reload: 1.3, speed: 1.05, zoom: 0.9, kick: 0.05, range: 13, push: 11 },
  { id: 14, key: 'doppelpistole', name: 'Doppelpistole', hint: 'Zwei Läufe, ein Abzug, flotter Finger', auto: false, rate: 0.13, damage: 15, head: 1.5, pellets: 2, spread: 0.022, aimSpread: 0.009, moveSpread: 0.008, near: 16, far: 45, min: 0.55, mag: 16, reload: 1.05, speed: 1.07, zoom: 0.82, kick: 0.014 },
  { id: 15, key: 'handkanone', name: 'Handkanone', hint: 'Ein Schuss, viel Schaden, dann nachladen', auto: false, rate: 0.3, damage: 78, head: 1.6, pellets: 1, spread: 0.016, aimSpread: 0.003, moveSpread: 0.012, near: 20, far: 55, min: 0.6, mag: 1, reload: 0.75, speed: 1.08, zoom: 0.8, kick: 0.05 },
  { id: 16, key: 'railgun', name: 'Railgun', hint: 'Strahl, der durch alle Gegner geht', auto: false, rate: 0.85, damage: 75, head: 1.5, pellets: 1, spread: 0.012, aimSpread: 0, moveSpread: 0.012, near: 200, far: 201, min: 1, mag: 5, reload: 1.6, speed: 0.97, zoom: 0.6, kick: 0.035, pierce: true },
  { id: 17, key: 'kampfgewehr', name: 'Kampfgewehr', hint: 'Langsam, wuchtig, jeder Treffer zählt', auto: true, rate: 0.21, damage: 35, head: 1.5, pellets: 1, spread: 0.022, aimSpread: 0.005, moveSpread: 0.016, near: 30, far: 75, min: 0.7, mag: 16, reload: 1.45, speed: 0.95, zoom: 0.7, kick: 0.022 },
  { id: 18, key: 'plasmawerfer', name: 'Plasmawerfer', hint: 'Fliegt schnurgerade und prallt von Wänden ab', auto: false, rate: 0.6, damage: 80, head: 1, pellets: 1, spread: 0.004, aimSpread: 0.001, moveSpread: 0, near: 200, far: 201, min: 1, mag: 5, reload: 1.35, speed: 1.02, zoom: 0.8, kick: 0.025, proj: { speed: 36, radius: 2.1, push: 7, grav: 0, bounce: 4 } },
  { id: 19, key: 'messer', name: 'Messer', hint: 'Ganz nah ran, ein Treffer reicht', auto: true, rate: 0.5, damage: 110, head: 1, pellets: 3, spread: 0.16, aimSpread: 0.16, moveSpread: 0, near: 3, far: 4, min: 1, mag: 1, reload: 0.4, speed: 1.2, zoom: 1, kick: 0.02, range: 2.7, melee: true },
  { id: 20, key: 'blitzgewehr', name: 'Blitzgewehr', hint: 'Der Blitz springt auf Gegner in der Nähe über', auto: true, rate: 0.17, damage: 25, head: 1.4, pellets: 1, spread: 0.018, aimSpread: 0.006, moveSpread: 0.008, near: 22, far: 45, min: 0.6, mag: 20, reload: 1.3, speed: 1.02, zoom: 0.78, kick: 0.012, range: 60, chain: { n: 2, r: 6, k: 0.6 }, sci: true },
  { id: 21, key: 'laserstrahler', name: 'Laserstrahler', hint: 'Dauerstrahl. Je länger du dranbleibst, desto heißer', auto: true, rate: 0.05, damage: 7.2, head: 1.4, pellets: 1, spread: 0.002, aimSpread: 0, moveSpread: 0.002, near: 30, far: 60, min: 0.6, mag: 70, reload: 1.5, speed: 0.98, zoom: 0.72, kick: 0.0015, range: 80, ramp: 0.5, sci: true },
  { id: 22, key: 'froststrahler', name: 'Froststrahler', hint: 'Eissplitter, die Getroffene langsam machen', auto: true, rate: 0.08, damage: 12, head: 1.4, pellets: 1, spread: 0.026, aimSpread: 0.012, moveSpread: 0.006, near: 16, far: 34, min: 0.5, mag: 40, reload: 1.2, speed: 1.05, zoom: 0.82, kick: 0.006, range: 50, slow: 0.9, sci: true },
  { id: 23, key: 'schwarmwerfer', name: 'Schwarmwerfer', hint: 'Vier kleine Raketen, die sich ihr Ziel selbst suchen', auto: false, rate: 0.75, damage: 24, head: 1, pellets: 1, spread: 0.09, aimSpread: 0.05, moveSpread: 0, near: 200, far: 201, min: 1, mag: 16, reload: 1.6, speed: 0.98, zoom: 0.8, kick: 0.012, burst: { n: 4, gap: 0.07 }, proj: { speed: 27, radius: 1.3, push: 3, grav: 0, home: 2.6 }, sci: true },
  { id: 24, key: 'schwerkraftwerfer', name: 'Schwerkraftwerfer', hint: 'Ein schwarzes Loch saugt alle an und platzt dann', auto: false, rate: 1, damage: 95, head: 1, pellets: 1, spread: 0.004, aimSpread: 0.001, moveSpread: 0, near: 200, far: 201, min: 1, mag: 2, reload: 2, speed: 0.96, zoom: 0.8, kick: 0.04, proj: { speed: 28, radius: 3.6, push: 10, grav: 5, pull: { r: 6.5, time: 1, force: 34 } }, sci: true },
  { id: 25, key: 'teilchenkanone', name: 'Teilchenkanone', hint: 'Dicker Strahl, quer durch alle Gegner', auto: false, rate: 1.1, damage: 80, head: 1.3, pellets: 1, spread: 0.01, aimSpread: 0, moveSpread: 0.008, near: 200, far: 201, min: 1, mag: 4, reload: 1.8, speed: 0.94, zoom: 0.65, kick: 0.05, pierce: true, wide: 0.22, sci: true },
  { id: 26, key: 'saeure', name: 'Säure', hint: 'Spuckt nur der Zombie', auto: false, rate: 1, damage: 16, head: 1, pellets: 1, spread: 0, aimSpread: 0, moveSpread: 0, near: 200, far: 201, min: 1, mag: 1, reload: 1, speed: 1, zoom: 1, kick: 0, proj: { speed: 19, radius: 1.7, push: 3, grav: 13 } },
  { id: 27, key: 'revolver', name: 'Revolver', hint: 'Sechs schwere Kugeln, auf den Kopf sofort vorbei', auto: false, rate: 0.29, damage: 53, head: 1.9, pellets: 1, spread: 0.02, aimSpread: 0.003, moveSpread: 0.012, near: 22, far: 60, min: 0.6, mag: 6, reload: 1.45, speed: 1.06, zoom: 0.75, kick: 0.036 },
  { id: 28, key: 'unterhebel', name: 'Unterhebelgewehr', hint: 'Nach jedem Schuss durchladen, dafür trifft es hart und weit', auto: false, rate: 0.44, damage: 62, head: 1.75, pellets: 1, spread: 0.026, aimSpread: 0.002, moveSpread: 0.014, near: 45, far: 100, min: 0.75, mag: 8, reload: 1.5, speed: 1.02, zoom: 0.6, kick: 0.032 },
  { id: 29, key: 'autoflinte', name: 'Automatikflinte', hint: 'Schrot im Dauerfeuer, streut aber stark', auto: true, rate: 0.27, damage: 7.5, head: 1.2, pellets: 7, spread: 0.082, aimSpread: 0.062, moveSpread: 0.006, near: 7, far: 22, min: 0.2, mag: 12, reload: 1.8, speed: 0.98, zoom: 0.85, kick: 0.03 },
  { id: 30, key: 'armbrust', name: 'Armbrust', hint: 'Fast lautlos. Ein Bolzen reicht, wenn er trifft', auto: false, rate: 0.3, damage: 100, head: 1, pellets: 1, spread: 0.012, aimSpread: 0, moveSpread: 0.006, near: 200, far: 201, min: 1, mag: 1, reload: 1, speed: 1.05, zoom: 0.55, kick: 0.014, quiet: true, proj: { speed: 115, radius: 0, push: 0, grav: 3, fat: 0.22 } },
  { id: 31, key: 'minigun', name: 'Minigun', hint: 'Muss kurz anlaufen, dann hört sie nicht mehr auf', auto: true, rate: 0.05, damage: 10.5, head: 1.3, pellets: 1, spread: 0.044, aimSpread: 0.026, moveSpread: 0.018, near: 22, far: 60, min: 0.6, mag: 120, reload: 2.6, speed: 0.8, zoom: 0.85, kick: 0.006, windup: 0.4 },
  { id: 32, key: 'kompaktmp', name: 'Kompakt-MP', hint: 'Winzig und rasend schnell, nur ganz nah gut', auto: true, rate: 0.05, damage: 10, head: 1.5, pellets: 1, spread: 0.04, aimSpread: 0.024, moveSpread: 0.004, near: 9, far: 28, min: 0.4, mag: 25, reload: 0.85, speed: 1.12, zoom: 0.85, kick: 0.009 },
  { id: 33, key: 'bullpup', name: 'Bullpup-Gewehr', hint: 'Kurz und wendig, auch im Laufen genau', auto: true, rate: 0.085, damage: 16.5, head: 1.6, pellets: 1, spread: 0.02, aimSpread: 0.006, moveSpread: 0.005, near: 24, far: 65, min: 0.65, mag: 30, reload: 1.4, speed: 1.05, zoom: 0.7, kick: 0.009 },
  { id: 34, key: 'schwert', name: 'Schwert', hint: 'Mehr Reichweite als das Messer, zwei Hiebe reichen', auto: true, rate: 0.34, damage: 75, head: 1, pellets: 5, spread: 0.2, aimSpread: 0.2, moveSpread: 0, near: 4, far: 5, min: 1, mag: 1, reload: 0.4, speed: 1.17, zoom: 1, kick: 0.02, range: 3.5, melee: true },
  { id: 35, key: 'axt', name: 'Axt', hint: 'Langsamer Schwung, der fast jeden sofort umhaut', auto: true, rate: 0.8, damage: 160, head: 1, pellets: 5, spread: 0.18, aimSpread: 0.18, moveSpread: 0, near: 4, far: 5, min: 1, mag: 1, reload: 0.4, speed: 1.1, zoom: 1, kick: 0.035, range: 3.2, melee: true },
  { id: 36, key: 'saegewerfer', name: 'Sägeblattwerfer', hint: 'Sägeblätter prallen ab und schneiden durch alle durch', auto: false, rate: 0.5, damage: 62, head: 1, pellets: 1, spread: 0.006, aimSpread: 0.001, moveSpread: 0, near: 200, far: 201, min: 1, mag: 6, reload: 1.5, speed: 1.02, zoom: 0.8, kick: 0.022, proj: { speed: 36, radius: 0, push: 0, grav: 0, bounce: 5, slice: true } },
  { id: 37, key: 'haftbomben', name: 'Haftbombenwerfer', hint: 'Bomben kleben an der Wand und warten auf Gegner', auto: false, rate: 0.62, damage: 96, head: 1, pellets: 1, spread: 0.004, aimSpread: 0.001, moveSpread: 0, near: 200, far: 201, min: 1, mag: 4, reload: 1.6, speed: 1, zoom: 0.85, kick: 0.03, proj: { speed: 27, radius: 3.8, push: 12, grav: 14, fuse: 7, stick: 2.2 } },
  { id: 38, key: 'pulsgewehr', name: 'Pulsgewehr', hint: 'Fünf Lichtpulse pro Abzug, fast ohne Streuung', auto: true, rate: 0.34, damage: 17.5, head: 1.5, pellets: 1, spread: 0.014, aimSpread: 0.002, moveSpread: 0.006, near: 30, far: 70, min: 0.65, mag: 35, reload: 1.4, speed: 1, zoom: 0.68, kick: 0.007, range: 120, burst: { n: 5, gap: 0.045 }, sci: true },
];
/** Was Upgrades an der Waffe und am Tempo ändern. Gehört zur Vorhersage, deshalb kennen es Server und Client. */
export interface Perks { speed: number; rate: number; reload: number; mag: number; /** Schwerkraft, 1 = normal */ grav?: number; /** leer bleibt leer: kein Nachladen */ dry?: boolean; /** eingefroren: keine Taste wirkt */ still?: boolean; /** ohne Waffe: Schießen und Laden bedeuten etwas anderes */ calm?: boolean; /** Absprung: gleitet, bis man den Boden berührt */ glide?: boolean; /** Cheats: fliegen, Magazin nie leer, Energie immer voll */ fly?: boolean; endless?: boolean; full?: boolean }
export const NO_PERKS: Perks = { speed: 1, rate: 1, reload: 1, mag: 1 };
export const magOf = (w: Weapon, k: Perks) => (k.mag === 1 || w.melee ? w.mag : Math.min(250, Math.ceil(w.mag * k.mag)));
export const PRIMARIES = [0, 1, 2, 3, 4, 20, 21, 22, 23, 24, 25, 16, 18, 33, 28, 29, 30, 31, 36, 37, 38];
export const SIDEARM = 5;
export const SWITCH_TIME = 0.18;
/** Reihenfolge im Gun Game: ein Abschuss pro Waffe, von handlich bis zum Messer. */
export const LADDER = [0, 1, 33, 20, 6, 17, 21, 31, 7, 38, 3, 29, 8, 22, 32, 10, 13, 9, 28, 23, 5, 14, 27, 4, 37, 18, 36, 24, 12, 11, 25, 16, 2, 30, 15, 35, 34, 19];

export interface GunState {
  slot: number;
  weapons: [number, number];
  ammo: [number, number];
  cooldown: number;
  reload: number;
  prevFire: boolean;
  /** noch offene Schüsse einer Salve */
  burst: number;
  /** Aufsätze und Skin der beiden Waffen, siehe kits.ts */
  kits: [number, number];
}

/** Zusammenstellung pro Waffe, nach Waffennummer */
export type Kits = readonly number[];
const BARE: Kits = [];
export const cleanKits = (v: unknown): number[] => (Array.isArray(v) ? WEAPONS.map((w) => cleanKit(w, v[w.id])) : []);
/** Waffe in der Hand samt Aufsätzen */
export const held = (g: GunState, slot = g.slot): Weapon => fit(WEAPONS[g.weapons[slot]], g.kits[slot]);
/** Vom Spiel gestellte Waffen (Gun Game, Party-Modi) tragen den eigenen Skin, aber keine Aufsätze */
export function wear(g: GunState, kits: Kits) { for (let i = 0; i < 2; i++) if (!g.kits[i] && g.weapons[i] >= 0) g.kits[i] = looksOf(kits[g.weapons[i]] ?? 0); }
/** Beide Magazine voll */
export function topUp(g: GunState, k: Perks) { for (let i = 0; i < 2; i++) if (g.weapons[i] >= 0) g.ammo[i] = magOf(held(g, i), k); }

export const KNIFE = 19;
/** second = -1: keine Zweitwaffe. kits nur mitgeben, wenn der Spieler die Waffe selbst ausgesucht hat */
export function newGun(primary: number, second = SIDEARM, kits: Kits = BARE): GunState {
  const g: GunState = { slot: 0, weapons: [primary, second], ammo: [0, 0], cooldown: 0, reload: 0, prevFire: false, burst: 0, kits: [kits[primary] ?? 0, kits[second] ?? 0] };
  topUp(g, NO_PERKS); return g;
}

/** Rückstoß auf den Schützen. Gehört zur Vorhersage, deshalb auf beiden Seiten gleich. */
export function recoilPush(m: { vx: number; vy: number; vz: number; grounded: boolean }, yaw: number, pitch: number, w: Weapon) {
  if (!w.push) return;
  const c = Math.cos(pitch), up = -Math.sin(pitch) * w.push;
  m.vx += Math.sin(yaw) * c * w.push * 0.6; m.vz += Math.cos(yaw) * c * w.push * 0.6;
  if (up > 3) { m.vy = Math.max(m.vy, 0) + up * 0.75; m.grounded = false; }
}

/** Ein Abschuss füllt das halbe Magazin (part = 0.5). Läuft gerade das Nachladen dieser Waffe, ist es damit fertig. Gibt zurück, ob etwas dazukam. */
export function rewind(g: GunState, weapon: number, part = 0.5, k = NO_PERKS): boolean {
  const i = g.weapons.indexOf(weapon); if (i < 0) return false; const w = held(g, i), mag = magOf(w, k); if (w.melee || g.ammo[i] >= mag) return false;
  g.ammo[i] = Math.min(mag, g.ammo[i] + Math.ceil(mag * part)); if (g.slot === i) g.reload = 0; return true;
}

/** Ein Schritt Waffenlogik, gleich auf Server und Client. true = in diesem Schritt fällt ein Schuss. */
export function stepGun(g: GunState, fire: boolean, reload: boolean, slot: number, dt: number, k = NO_PERKS): boolean {
  if (k.calm) return false;
  if (slot !== g.slot && (slot === 0 || slot === 1) && g.weapons[slot] >= 0) {
    g.slot = slot; g.reload = 0; g.burst = 0; g.cooldown = SWITCH_TIME; g.prevFire = fire;
  }
  const w = held(g), mag = magOf(w, k);
  if (k.endless) { g.ammo[g.slot] = mag; g.reload = 0; }
  // Mit schnellerer Feuerrate zählt der angebrochene Schritt mit, sonst ginge das Upgrade bei schnellen Waffen im Raster unter
  g.cooldown = Math.max(k.rate === 1 ? 0 : -dt, g.cooldown - dt); const rest = Math.min(0, g.cooldown);
  if (g.reload > 0) {
    g.reload -= dt;
    if (g.reload <= 0) { g.reload = 0; g.ammo[g.slot] = mag; }
  }
  const pull = fire && (w.auto || !g.prevFire);
  // Einzelschuss-Waffen merken sich einen zu frühen Klick, solange gehalten wird
  if (!fire) g.prevFire = false;
  if (g.burst > 0 && g.cooldown <= 0) {
    if (g.ammo[g.slot] > 0) {
      g.burst--; if (!k.endless) g.ammo[g.slot]--;
      g.cooldown = rest + (g.burst > 0 ? w.burst!.gap : w.rate) / k.rate;
      return true;
    }
    g.burst = 0;
  }
  if (pull && g.cooldown <= 0 && g.reload <= 0 && g.ammo[g.slot] > 0) {
    // Anlaufen: der erste Druck dreht nur die Läufe hoch
    if (w.windup && !g.prevFire) { g.prevFire = true; g.cooldown = w.windup / k.rate; return false; }
    g.prevFire = true;
    if (!w.melee && !k.endless) g.ammo[g.slot]--;
    if (w.burst) { g.burst = w.burst.n - 1; g.cooldown = rest + w.burst.gap / k.rate; } else g.cooldown = rest + w.rate / k.rate;
    return true;
  }
  if (!k.dry && g.reload <= 0 && g.cooldown <= 0 && ((reload && g.ammo[g.slot] < mag) || g.ammo[g.slot] === 0)) g.reload = w.reload / k.reload;
  return false;
}
