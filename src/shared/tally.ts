import type { ModeId } from './modes';
import type { Player } from './room';
import { WEAPONS } from './weapons';

/** Stand der Waffenwerte. Nach jeder Änderung an der Balance um eins erhöhen, dann zählt die Datenbank getrennt weiter. */
export const BALANCE = 1;
/** Kürzere Runden sagen nichts aus */
const MIN_SECS = 30;

export interface WeaponRow { weapon: number; /** in der Hand */ secs: number; shots: number; hits: number; damage: number; heads: number; /** gegen Menschen */ kills: number; deaths: number; /** gegen Bots und Zombies */ botkills: number; botdeaths: number }
export interface Result { /** Seite 0, Seite 1 oder 2 = unentschieden. Ohne Teams 1 = ein Mensch gewinnt, zusammen 1 = geschafft */ win: 0 | 1 | 2; /** Abstand als Anteil vom Ziel */ gap: number }
export interface Report { mode: ModeId; map: string; secs: number; /** höchstens so viele Menschen gleichzeitig */ humans: number; /** null = vorher verlassen */ result: Result | null; weapons: WeaponRow[]; /** dasselbe für die Bots, nur zum Nachrechnen */ bots: WeaponRow[] }

const rows = (): WeaponRow[] => WEAPONS.map((w) => ({ weapon: w.id, secs: 0, shots: 0, hits: 0, damage: 0, heads: 0, kills: 0, deaths: 0, botkills: 0, botdeaths: 0 }));
const human = (p: Player) => !p.bot && !p.mob;

/** Zählt eine Runde mit: nur Summen pro Waffe, nichts über einzelne Spieler. */
export class Tally {
  private people = rows(); private bots = rows(); private secs = 0; private humans = 0; private done = false;
  constructor(private mode: ModeId, private map: string) {}
  private of(p: Player, w: number): WeaponRow | undefined { return this.done || p.mob ? undefined : (p.bot ? this.bots : this.people)[w]; }

  step(dt: number, humans: number) { if (!this.done && humans) { this.secs += dt; this.humans = Math.max(this.humans, humans); } }
  hold(p: Player, dt: number) { const r = this.of(p, p.gun.weapons[p.gun.slot]); if (r) r.secs += dt; }
  shot(p: Player, w: number) { const r = this.of(p, w); if (r) r.shots++; }
  hit(by: Player, w: number, damage: number) { const r = this.of(by, w); if (r) { r.hits++; r.damage += damage; } }
  kill(o: Player, by: Player, w: number, head: boolean) {
    const a = this.of(by, w), d = this.of(o, o.gun.weapons[o.gun.slot]);
    if (a) { if (human(o)) a.kills++; else a.botkills++; if (head) a.heads++; }
    if (d) { if (human(by)) d.deaths++; else d.botdeaths++; }
  }
  /** Runde zu Ende oder verlassen. Gibt es nur einmal, und nur wenn lang genug gespielt wurde */
  close(result: Result | null): Report | null {
    if (this.done) return null; this.done = true; if (this.secs < MIN_SECS) return null;
    const used = (l: WeaponRow[]) => l.filter((r) => r.secs >= 1 || r.shots || r.hits || r.botkills || r.kills);
    return { mode: this.mode, map: this.map, secs: this.secs, humans: this.humans, result, weapons: used(this.people), bots: used(this.bots) };
  }
}
