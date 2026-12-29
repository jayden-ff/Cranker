import { describe, expect, it } from 'vitest';
import { World } from '../src/shared/collision';
import { HEIGHT } from '../src/shared/constants';
import { getMap, MAP_IDS } from '../src/shared/maps';
import { Nav } from '../src/shared/nav';

describe.each(MAP_IDS)('Map %s', (id) => {
  const map = getMap(id), w = new World(map.solids, ...map.area), nav = new Nav(w, map.killY);
  const main = new Set(nav.main);

  it('Startpunkte sind frei, auf Boden und verbunden', () => {
    for (const s of map.spawns) {
      expect(w.free(s.x, s.y + 0.02, s.z, HEIGHT), `blockiert ${s.x},${s.z}`).toBe(true);
      expect(Math.abs(w.floor(s.x, s.y + 0.02, s.z) - s.y), `kein Boden ${s.x},${s.z}`).toBeLessThan(0.1);
      expect(main.has(nav.nearest(s.x, s.y, s.z)), `abgeschnitten ${s.x},${s.z}`).toBe(true);
    }
  });

  it('Zonen sind von jedem Start aus erreichbar', () => {
    for (const z of map.zones) {
      const near = nav.main.filter((n) => Math.hypot(nav.nodes[n].x - z.x, nav.nodes[n].z - z.z) < z.r && Math.abs(nav.nodes[n].y - z.y) < 1);
      expect(near.length, `Zone ${z.x},${z.z}`).toBeGreaterThan(6);
      for (const s of map.spawns) expect(nav.path(nav.nearest(s.x, s.y, s.z), near[0])).not.toBeNull();
    }
  });

  it('obere Etage ist zu Fuß erreichbar', () => {
    const high = nav.main.filter((n) => nav.nodes[n].y > 4);
    console.log(id, 'Knoten', nav.nodes.length, 'verbunden', nav.main.length, 'oben', high.length);
    expect(high.length).toBeGreaterThan(15);
  });
});
