import { WEAPONS, type Perks } from './weapons';

/** Cheats eines Admins. Der Raum vergibt sie nur an geprüfte Konten, der Browser zeigt an und sagt vorher, was dabei herauskommt. */
export interface Cheats {
  /** unverwundbar */ god: boolean; /** Magazin wird nie leer */ ammo: boolean; /** Energie immer voll */ energy: boolean; /** fliegen, auch durch Wände */ fly: boolean;
  /** ohne Streuung und Rückstoß */ sharp: boolean; /** jeder Treffer schaltet aus */ kill: boolean; /** zielt von selbst */ aim: boolean; /** Gegner durch Wände sehen */ see: boolean;
  /** Bots und Zombies stehen still */ freeze: boolean; /** Bots und Zombies greifen einen nicht an */ ghost: boolean;
  speed: number; grav: number; rate: number; /** Waffe in der Hand, -1 = wie im Modus */ gun: number;
}
export const NO_CHEATS: Cheats = { god: false, ammo: false, energy: false, fly: false, sharp: false, kill: false, aim: false, see: false, freeze: false, ghost: false, speed: 1, grav: 1, rate: 1, gun: -1 };
/** Was zur Wahl steht. Alles andere lehnt der Server ab */
export const SPEEDS = [1, 1.5, 2, 3], GRAVS = [1, 0.5, 0.2], RATES = [1, 2, 4], CHEAT_GUNS = WEAPONS.map((w) => w.id).filter((i) => WEAPONS[i].key !== 'saeure');
const LISTS: Partial<Record<keyof Cheats, readonly number[]>> = { speed: SPEEDS, grav: GRAVS, rate: RATES, gun: [-1, ...CHEAT_GUNS] };

/** Einmal drücken: heilen oder aufstehen, Bots und Zombies ausschalten, Upgrade-Karte, Welle überspringen, Punkte für die Zombie-Story, Runde beenden */
export type CheatAct = 'heal' | 'bots' | 'card' | 'wave' | 'pot' | 'end';

/** Nimmt nur an, was es gibt. Eingaben aus dem Netz sind nie vertrauenswürdig */
export function setCheats(now: Cheats, v: unknown): Cheats {
  const out: Cheats = { ...now }, o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>, put = out as unknown as Record<string, unknown>;
  for (const k of Object.keys(NO_CHEATS) as (keyof Cheats)[]) { const x = o[k], l = LISTS[k]; if (l ? l.includes(x as number) : typeof x === 'boolean') put[k] = x; }
  return out;
}
export const cheating = (c: Cheats) => (Object.keys(NO_CHEATS) as (keyof Cheats)[]).some((k) => c[k] !== NO_CHEATS[k]);

/** Werte aus Modus und Upgrades, dazu die Cheats. Gehört zur Vorhersage, deshalb auf beiden Seiten gleich */
export function cheated(k: Perks, c: Cheats | null | undefined): Perks {
  return c ? { ...k, speed: k.speed * c.speed, grav: (k.grav ?? 1) * c.grav, rate: k.rate * c.rate, fly: c.fly, endless: c.ammo, full: c.energy } : k;
}
