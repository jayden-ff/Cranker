import type { MapDef } from './maps';
import type { Player, Room } from './room';

/** Extras auf den riesigen Maps: liegen an versteckten Stellen und kommen nach einer Weile wieder */
export const Loot = { HEAL: 10, POWER: 11, ENERGY: 12 } as const;
export const LOOT_NAMES: Record<number, string> = { 10: 'Volles Leben', 11: 'Doppelter Schaden', 12: 'Volle Energie' };
export const POWER_TIME = 12;
const BACK: Record<number, number> = { 10: 25, 11: 60, 12: 25 };

export class LootBox {
  /** Sekunden, bis es wieder daliegt. 0 = liegt da */
  private wait: number[]; private strong = new Map<number, number>();
  constructor(private room: Room, private list: NonNullable<MapDef['loot']>) { this.wait = list.map((l) => (l.kind === Loot.POWER ? 20 : 0)); }

  /** Ein Bit pro Extra, das gerade daliegt */
  get bits() { return this.wait.reduce((a, w, i) => (w > 0 ? a : a | 1 << i), 0); }
  power(p: Player) { return this.strong.has(p.id) ? 2 : 1; }

  step(dt: number) {
    for (const [id, t] of this.strong) if (t <= dt || !this.room.players.get(id)?.alive) this.strong.delete(id); else this.strong.set(id, t - dt);
    this.list.forEach((l, i) => {
      if (this.wait[i] > 0) { if ((this.wait[i] -= dt) <= 0) this.room.touch(); return; }
      for (const p of this.room.players.values()) {
        if (!p.alive || p.mob || Math.hypot(p.move.x - l.x, p.move.z - l.z) > 1.3 || Math.abs(p.move.y - l.y) > 1.7 || !this.take(p, l.kind)) continue;
        this.wait[i] = BACK[l.kind]; this.room.news('loot', p.id, l.kind); break;
      }
    });
  }

  /** false = braucht er gerade nicht, dann bleibt es liegen */
  private take(p: Player, kind: number) {
    if (kind === Loot.POWER) { this.strong.set(p.id, POWER_TIME); return true; }
    if (kind === Loot.HEAL) { if (p.hp >= p.maxHp) return false; p.hp = p.maxHp; return true; }
    if (p.move.spring > 0.9) return false; p.move.spring = 1; return true;
  }
}
