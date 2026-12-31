import { describe, expect, it } from 'vitest';
import { Profile } from '../src/client/profile';
import { World } from '../src/shared/collision';
import { BACKS } from '../src/shared/looks';
import { getMap, MAP_IDS } from '../src/shared/maps';
import { Nav } from '../src/shared/nav';
import { DUCKS, DUCKS_PER_MAP } from '../src/shared/secrets';

describe('Goldene Enten', () => {
  it.each(MAP_IDS)('auf %s stehen fünf, alle zu Fuß erreichbar und nicht direkt am Start', (id) => {
    const map = getMap(id), w = new World(map.solids, ...map.area), nav = new Nav(w, map.killY), main = new Set(nav.main); expect(DUCKS[id]).toHaveLength(DUCKS_PER_MAP);
    for (const [x, y, z] of DUCKS[id]) {
      const n = nav.nodes[nav.nearest(x, y, z)]; expect(main.has(nav.nodes.indexOf(n)), `${x},${z}`).toBe(true); expect(Math.hypot(n.x - x, n.y - y, n.z - z), `${x},${z}`).toBeLessThan(1.4);
      for (const s of map.spawns) expect(Math.hypot(s.x - x, s.z - z)).toBeGreaterThan(4);
    }
  });
  it('zählen einmal, bringen Erfahrung und schalten das Rückenteil frei', () => {
    const me = new Profile(), prize = BACKS.find((b) => b.ducks)!; expect(me.has(prize)).toBe(false); let n = 0, last = '';
    for (const m of MAP_IDS) for (let i = 0; i < DUCKS_PER_MAP && n < prize.ducks!; i++, n++) last = me.duck(m, i).text;
    expect(me.ducks()).toBe(prize.ducks); expect(me.hasDuck(MAP_IDS[0], 0)).toBe(true); expect(me.has(prize)).toBe(true); expect(last).toContain(prize.name); expect(me.d.xp).toBeGreaterThan(900);
  });
});
