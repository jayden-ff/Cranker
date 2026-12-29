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
  /** Geschosse statt Sofort-Treffer */
  proj?: { speed: number; radius: number; push: number };
}

export const WEAPONS: Weapon[] = [
  { id: 0, key: 'taktgeber', name: 'Taktgeber', hint: 'Allrounder, trifft auf jede Distanz', auto: true, rate: 0.105, damage: 20, head: 1.6, pellets: 1, spread: 0.02, aimSpread: 0.004, moveSpread: 0.012, near: 28, far: 70, min: 0.7, mag: 28, reload: 1.5, speed: 1, zoom: 0.72, kick: 0.011 },
  { id: 1, key: 'surrer', name: 'Surrer', hint: 'Schnellfeuer für den Nahkampf, macht dich flinker', auto: true, rate: 0.066, damage: 14, head: 1.5, pellets: 1, spread: 0.03, aimSpread: 0.016, moveSpread: 0.006, near: 14, far: 42, min: 0.5, mag: 36, reload: 1.25, speed: 1.08, zoom: 0.82, kick: 0.007 },
  { id: 2, key: 'nadel', name: 'Nadel', hint: 'Ein Schuss, ein Kopf. Gezielt exakt, aus der Hüfte nicht', auto: false, rate: 1.05, damage: 82, head: 2, pellets: 1, spread: 0.07, aimSpread: 0, moveSpread: 0.03, near: 200, far: 201, min: 1, mag: 4, reload: 1.9, speed: 0.96, zoom: 0.32, kick: 0.05 },
  { id: 3, key: 'streuer', name: 'Streuer', hint: 'Acht Kugeln auf einmal, tödlich um die Ecke', auto: false, rate: 0.72, damage: 13, head: 1.25, pellets: 8, spread: 0.062, aimSpread: 0.045, moveSpread: 0.004, near: 8, far: 26, min: 0.2, mag: 5, reload: 1.7, speed: 1.03, zoom: 0.85, kick: 0.045 },
  { id: 4, key: 'nietenwerfer', name: 'Nietenwerfer', hint: 'Explosive Nieten. Unter die Füße geschossen heben sie dich ab', auto: false, rate: 0.85, damage: 88, head: 1, pellets: 1, spread: 0.004, aimSpread: 0.001, moveSpread: 0, near: 200, far: 201, min: 1, mag: 4, reload: 1.9, speed: 0.98, zoom: 0.8, kick: 0.04, proj: { speed: 40, radius: 3.4, push: 13 } },
  { id: 5, key: 'bolzer', name: 'Bolzer', hint: 'Zweitwaffe, schnell gezogen', auto: false, rate: 0.16, damage: 27, head: 1.7, pellets: 1, spread: 0.014, aimSpread: 0.004, moveSpread: 0.01, near: 18, far: 50, min: 0.6, mag: 12, reload: 1.05, speed: 1.06, zoom: 0.8, kick: 0.018 },
];
export const PRIMARIES = [0, 1, 2, 3, 4];
export const SIDEARM = 5;
export const SWITCH_TIME = 0.28;
/** Reihenfolge im Modus Waffenkette */
export const LADDER = [0, 1, 3, 4, 2, 5];

export interface GunState {
  slot: number;
  weapons: [number, number];
  ammo: [number, number];
  cooldown: number;
  reload: number;
  prevFire: boolean;
}

export const newGun = (primary: number): GunState => ({
  slot: 0, weapons: [primary, SIDEARM], ammo: [WEAPONS[primary].mag, WEAPONS[SIDEARM].mag], cooldown: 0, reload: 0, prevFire: false,
});

/** Ein Schritt Waffenlogik, gleich auf Server und Client. true = in diesem Schritt fällt ein Schuss. */
export function stepGun(g: GunState, fire: boolean, reload: boolean, slot: number, dt: number): boolean {
  if (slot !== g.slot && (slot === 0 || slot === 1) && g.weapons[slot] >= 0) {
    g.slot = slot; g.reload = 0; g.cooldown = SWITCH_TIME; g.prevFire = fire;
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
  if (pull && g.cooldown <= 0 && g.reload <= 0 && g.ammo[g.slot] > 0) {
    g.prevFire = true;
    g.ammo[g.slot]--;
    g.cooldown = w.rate;
    return true;
  }
  if (g.reload <= 0 && g.cooldown <= 0 && ((reload && g.ammo[g.slot] < w.mag) || g.ammo[g.slot] === 0)) g.reload = w.reload;
  return false;
}
