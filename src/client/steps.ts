import type { RemoteState } from '../shared/protocol';
import type { At, Sound } from './audio';

interface Gait { x: number; y: number; z: number; walk: number; ground: boolean; top: number; slide: boolean; seen: number }
/** Schritte, Sprünge und Rutschen der anderen. Alles kommt aus den Positionen, die ohnehin da sind: kein Byte mehr im Netz. */
export class Steps {
  private gaits = new Map<number, Gait>(); private n = 0;
  clear() { this.gaits.clear(); }
  /** mate: Mitspieler, die man leiser hört. mob: Größe eines Zombies oder 0 */
  update(list: RemoteState[], ear: At, sound: Sound, mate: (id: number) => boolean, mob: (id: number) => number) {
    const now = ++this.n;
    for (const p of list) {
      if (!p.alive) continue; const far = Math.abs(p.x - ear.x) > 30 || Math.abs(p.z - ear.z) > 30, g = this.gaits.get(p.id), d = g ? Math.hypot(p.x - g.x, p.z - g.z) : 9;
      // Neu, gerade weit weg oder gesprungen: nur merken
      if (!g || far || d > 3) { this.gaits.set(p.id, { x: p.x, y: p.y, z: p.z, walk: g?.walk ?? p.id * 0.37 % 1, ground: p.grounded, top: p.y, slide: p.sliding, seen: now }); continue; }
      const size = mob(p.id), vol = size ? 0.55 : mate(p.id) ? 0.35 : 1, soft = p.crouched && !p.sliding ? 0.25 : 1;
      if (!g.ground) g.top = Math.max(g.top, p.y);
      if (p.sliding && !g.slide && vol === 1) sound.slide(p);
      if (p.grounded && !g.ground) { const h = g.top - p.y; if (h > 0.5) sound.land(p, vol * soft * Math.min(1, 0.4 + h / 4)); g.walk = Math.floor(g.walk); }
      else if (!p.grounded && g.ground) { g.top = p.y; if (p.y > g.y && vol === 1 && soft === 1) sound.jump(p); }
      // Dieselbe Schrittlänge wie bei einem selbst, große Zombies machen größere
      if (p.grounded && !p.sliding) { const b = Math.floor(g.walk); g.walk += d / (2.4 * Math.max(1, size)); if (Math.floor(g.walk) !== b) sound.step(sound.under(p.x, p.y, p.z), p, vol * soft, size > 1.3 ? 0.75 : 1); }
      g.x = p.x; g.y = p.y; g.z = p.z; g.ground = p.grounded; g.slide = p.sliding; g.seen = now;
    }
    if (now % 120 === 0) for (const [id, g] of this.gaits) if (now - g.seen > 120) this.gaits.delete(id);
  }
}
