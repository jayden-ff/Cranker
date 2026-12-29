import type { MapDef } from './builder';
import { federwerk } from './federwerk';
import { kesselschlucht } from './kesselschlucht';
import { salzhafen } from './salzhafen';

export type { MapDef, Decor, Zone, Spawn, MapLook } from './builder';

const makers = { federwerk, salzhafen, kesselschlucht };
export type MapId = keyof typeof makers;
export const MAP_IDS = Object.keys(makers) as MapId[];
export const isMap = (v: unknown): v is MapId => typeof v === 'string' && MAP_IDS.includes(v as MapId);

const cache = new Map<MapId, MapDef>();
export function getMap(id: MapId): MapDef {
  let m = cache.get(id);
  if (!m) cache.set(id, (m = makers[id]()));
  return m;
}
