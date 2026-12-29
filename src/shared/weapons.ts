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
  proj?: { speed: number; radius: number; push: number; grav: number; bounce?: number; fuse?: number };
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
}

export const WEAPONS: Weapon[] = [
  { id: 0, key: 'taktgeber', name: 'Taktgeber', hint: 'Allrounder, trifft auf jede Distanz', auto: true, rate: 0.105, damage: 20, head: 1.6, pellets: 1, spread: 0.02, aimSpread: 0.004, moveSpread: 0.012, near: 28, far: 70, min: 0.7, mag: 28, reload: 1.2, speed: 1, zoom: 0.72, kick: 0.011 },
  { id: 1, key: 'surrer', name: 'Surrer', hint: 'Schnellfeuer für den Nahkampf, macht dich flinker', auto: true, rate: 0.066, damage: 14, head: 1.5, pellets: 1, spread: 0.03, aimSpread: 0.016, moveSpread: 0.006, near: 14, far: 42, min: 0.5, mag: 36, reload: 1, speed: 1.08, zoom: 0.82, kick: 0.007 },
  { id: 2, key: 'nadel', name: 'Nadel', hint: 'Ein Schuss, ein Kopf. Gezielt exakt, aus der Hüfte nicht', auto: false, rate: 1.05, damage: 82, head: 2, pellets: 1, spread: 0.07, aimSpread: 0, moveSpread: 0.03, near: 200, far: 201, min: 1, mag: 4, reload: 1.5, speed: 0.96, zoom: 0.32, kick: 0.05 },
  { id: 3, key: 'streuer', name: 'Streuer', hint: 'Acht Kugeln auf einmal, tödlich um die Ecke', auto: false, rate: 0.72, damage: 13, head: 1.25, pellets: 8, spread: 0.062, aimSpread: 0.045, moveSpread: 0.004, near: 8, far: 26, min: 0.2, mag: 5, reload: 1.35, speed: 1.03, zoom: 0.85, kick: 0.045 },
  { id: 4, key: 'nietenwerfer', name: 'Nietenwerfer', hint: 'Explosive Nieten. Unter die Füße geschossen heben sie dich ab', auto: false, rate: 0.85, damage: 88, head: 1, pellets: 1, spread: 0.004, aimSpread: 0.001, moveSpread: 0, near: 200, far: 201, min: 1, mag: 4, reload: 1.5, speed: 0.98, zoom: 0.8, kick: 0.04, proj: { speed: 40, radius: 3.4, push: 13, grav: 5 } },
  { id: 5, key: 'bolzer', name: 'Bolzer', hint: 'Zweitwaffe, schnell gezogen', auto: false, rate: 0.16, damage: 27, head: 1.7, pellets: 1, spread: 0.014, aimSpread: 0.004, moveSpread: 0.01, near: 18, far: 50, min: 0.6, mag: 12, reload: 0.85, speed: 1.06, zoom: 0.8, kick: 0.018 },
  { id: 6, key: 'dreiklang', name: 'Dreiklang', hint: 'Drei Schüsse pro Abzug', auto: false, rate: 0.34, damage: 23, head: 1.6, pellets: 1, spread: 0.018, aimSpread: 0.003, moveSpread: 0.01, near: 32, far: 80, min: 0.7, mag: 24, reload: 1.3, speed: 1, zoom: 0.65, kick: 0.012, burst: { n: 3, gap: 0.058 } },
  { id: 7, key: 'kaffeemuehle', name: 'Kaffeemühle', hint: 'Mahlt ohne Ende, ist aber schwer', auto: true, rate: 0.082, damage: 17, head: 1.4, pellets: 1, spread: 0.034, aimSpread: 0.014, moveSpread: 0.02, near: 26, far: 70, min: 0.65, mag: 80, reload: 2.25, speed: 0.86, zoom: 0.8, kick: 0.008 },
  { id: 8, key: 'doppelkolben', name: 'Doppelkolben', hint: 'Zwei Ladungen, sofort hintereinander', auto: false, rate: 0.2, damage: 12, head: 1.2, pellets: 10, spread: 0.095, aimSpread: 0.075, moveSpread: 0.004, near: 6, far: 20, min: 0.15, mag: 2, reload: 1.15, speed: 1.05, zoom: 0.88, kick: 0.06 },
  { id: 9, key: 'pendel', name: 'Pendel', hint: 'Ruhiger Takt auf weite Distanz', auto: false, rate: 0.27, damage: 44, head: 1.9, pellets: 1, spread: 0.035, aimSpread: 0.001, moveSpread: 0.02, near: 60, far: 120, min: 0.8, mag: 10, reload: 1.35, speed: 0.98, zoom: 0.5, kick: 0.026 },
  { id: 10, key: 'funkenspritzer', name: 'Funkenspritzer', hint: 'Schleifscheibe auf Dauerlauf, nur ganz nah', auto: true, rate: 0.06, damage: 5.5, head: 1, pellets: 3, spread: 0.11, aimSpread: 0.08, moveSpread: 0, near: 6, far: 11, min: 0.4, mag: 60, reload: 1.3, speed: 1.08, zoom: 0.9, kick: 0.003, range: 11 },
  { id: 11, key: 'murmelschleuder', name: 'Murmelschleuder', hint: 'Glasmurmeln, die von Wänden abprallen', auto: true, rate: 0.24, damage: 48, head: 1, pellets: 1, spread: 0.012, aimSpread: 0.004, moveSpread: 0.004, near: 200, far: 201, min: 1, mag: 12, reload: 1.2, speed: 1.04, zoom: 0.8, kick: 0.012, proj: { speed: 46, radius: 0, push: 0, grav: 9, bounce: 3 } },
  { id: 12, key: 'weckerwerfer', name: 'Weckerwerfer', hint: 'Der Wecker rollt, tickt und klingelt laut', auto: false, rate: 0.7, damage: 105, head: 1, pellets: 1, spread: 0.004, aimSpread: 0.001, moveSpread: 0, near: 200, far: 201, min: 1, mag: 3, reload: 1.45, speed: 1, zoom: 0.85, kick: 0.03, proj: { speed: 23, radius: 4.4, push: 14, grav: 17, bounce: 9, fuse: 1.25 } },
  { id: 13, key: 'dampfhammer', name: 'Dampfhammer', hint: 'Druckstoß, der Gegner und dich selbst wegschiebt', auto: false, rate: 0.8, damage: 15, head: 1, pellets: 6, spread: 0.13, aimSpread: 0.11, moveSpread: 0, near: 6, far: 13, min: 0.3, mag: 4, reload: 1.3, speed: 1.05, zoom: 0.9, kick: 0.05, range: 13, push: 11 },
  { id: 14, key: 'zwilling', name: 'Zwilling', hint: 'Zwei Läufe, ein Abzug, flotter Finger', auto: false, rate: 0.13, damage: 15, head: 1.5, pellets: 2, spread: 0.022, aimSpread: 0.009, moveSpread: 0.008, near: 16, far: 45, min: 0.55, mag: 16, reload: 1.05, speed: 1.07, zoom: 0.82, kick: 0.014 },
  { id: 15, key: 'korkenknaller', name: 'Korkenknaller', hint: 'Ein Korken, ein lauter Knall, dann nachstopfen', auto: false, rate: 0.3, damage: 78, head: 1.6, pellets: 1, spread: 0.016, aimSpread: 0.003, moveSpread: 0.012, near: 20, far: 55, min: 0.6, mag: 1, reload: 0.75, speed: 1.08, zoom: 0.8, kick: 0.05 },
  { id: 16, key: 'drahtspule', name: 'Drahtspule', hint: 'Blitz, der durch alle Gegner geht', auto: false, rate: 0.95, damage: 72, head: 1.5, pellets: 1, spread: 0.012, aimSpread: 0, moveSpread: 0.012, near: 200, far: 201, min: 1, mag: 5, reload: 1.6, speed: 0.97, zoom: 0.6, kick: 0.035, pierce: true },
  { id: 17, key: 'stanze', name: 'Stanze', hint: 'Langsam, wuchtig, jeder Treffer zählt', auto: true, rate: 0.21, damage: 35, head: 1.5, pellets: 1, spread: 0.022, aimSpread: 0.005, moveSpread: 0.016, near: 30, far: 75, min: 0.7, mag: 16, reload: 1.45, speed: 0.95, zoom: 0.7, kick: 0.022 },
  { id: 18, key: 'brummkreisel', name: 'Brummkreisel', hint: 'Fliegt schnurgerade und hüpft um Ecken', auto: false, rate: 0.6, damage: 74, head: 1, pellets: 1, spread: 0.004, aimSpread: 0.001, moveSpread: 0, near: 200, far: 201, min: 1, mag: 5, reload: 1.35, speed: 1.02, zoom: 0.8, kick: 0.025, proj: { speed: 30, radius: 1.8, push: 7, grav: 0, bounce: 4 } },
  { id: 19, key: 'schraubenschluessel', name: 'Schraubenschlüssel', hint: 'Ganz nah ran und einmal kräftig zudrehen', auto: true, rate: 0.5, damage: 110, head: 1, pellets: 3, spread: 0.16, aimSpread: 0.16, moveSpread: 0, near: 3, far: 4, min: 1, mag: 1, reload: 0.4, speed: 1.2, zoom: 1, kick: 0.02, range: 2.7, melee: true },
];
export const PRIMARIES = [0, 1, 2, 3, 4];
export const SIDEARM = 5;
export const SWITCH_TIME = 0.18;
/** Reihenfolge im Gun Game: ein Abschuss pro Waffe, von handlich bis Handarbeit. */
export const LADDER = [0, 1, 6, 17, 7, 3, 8, 10, 13, 9, 5, 14, 4, 18, 12, 11, 16, 2, 15, 19];

export interface GunState {
  slot: number;
  weapons: [number, number];
  ammo: [number, number];
  cooldown: number;
  reload: number;
  prevFire: boolean;
  /** noch offene Schüsse einer Salve */
  burst: number;
}

/** second = -1: keine Zweitwaffe */
export const newGun = (primary: number, second = SIDEARM): GunState => ({
  slot: 0, weapons: [primary, second], ammo: [WEAPONS[primary].mag, second < 0 ? 0 : WEAPONS[second].mag], cooldown: 0, reload: 0, prevFire: false, burst: 0,
});

/** Rückstoß auf den Schützen. Gehört zur Vorhersage, deshalb auf beiden Seiten gleich. */
export function recoilPush(m: { vx: number; vy: number; vz: number; grounded: boolean }, yaw: number, pitch: number, w: Weapon) {
  if (!w.push) return;
  const c = Math.cos(pitch), up = -Math.sin(pitch) * w.push;
  m.vx += Math.sin(yaw) * c * w.push * 0.6; m.vz += Math.cos(yaw) * c * w.push * 0.6;
  if (up > 3) { m.vy = Math.max(m.vy, 0) + up * 0.75; m.grounded = false; }
}

/** Ein Abschuss dreht das halbe Magazin wieder auf. Läuft gerade das Nachladen dieser Waffe, ist es damit fertig. Gibt zurück, ob etwas dazukam. */
export function rewind(g: GunState, weapon: number): boolean {
  const i = g.weapons.indexOf(weapon), w = WEAPONS[weapon]; if (i < 0 || w.melee || g.ammo[i] >= w.mag) return false;
  g.ammo[i] = Math.min(w.mag, g.ammo[i] + Math.ceil(w.mag / 2)); if (g.slot === i) g.reload = 0; return true;
}

/** Ein Schritt Waffenlogik, gleich auf Server und Client. true = in diesem Schritt fällt ein Schuss. */
export function stepGun(g: GunState, fire: boolean, reload: boolean, slot: number, dt: number): boolean {
  if (slot !== g.slot && (slot === 0 || slot === 1) && g.weapons[slot] >= 0) {
    g.slot = slot; g.reload = 0; g.burst = 0; g.cooldown = SWITCH_TIME; g.prevFire = fire;
  }
  const w = WEAPONS[g.weapons[g.slot]];
  g.cooldown = Math.max(0, g.cooldown - dt);
  if (g.reload > 0) {
    g.reload -= dt;
    if (g.reload <= 0) { g.reload = 0; g.ammo[g.slot] = w.mag; }
  }
  const pull = fire && (w.auto || !g.prevFire);
  // Einzelschuss-Waffen merken sich einen zu frühen Klick, solange gehalten wird
  if (!fire) g.prevFire = false;
  if (g.burst > 0 && g.cooldown <= 0) {
    if (g.ammo[g.slot] > 0) {
      g.burst--; g.ammo[g.slot]--;
      g.cooldown = g.burst > 0 ? w.burst!.gap : w.rate;
      return true;
    }
    g.burst = 0;
  }
  if (pull && g.cooldown <= 0 && g.reload <= 0 && g.ammo[g.slot] > 0) {
    g.prevFire = true;
    if (!w.melee) g.ammo[g.slot]--;
    if (w.burst) { g.burst = w.burst.n - 1; g.cooldown = w.burst.gap; } else g.cooldown = w.rate;
    return true;
  }
  if (g.reload <= 0 && g.cooldown <= 0 && ((reload && g.ammo[g.slot] < w.mag) || g.ammo[g.slot] === 0)) g.reload = w.reload;
  return false;
}
