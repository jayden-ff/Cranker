import { bahnhof } from './bahnhof';
import { burg } from './burg';
import type { MapDef } from './builder';
import { canyon } from './canyon';
import { daecher } from './daecher';
import { dschungel } from './dschungel';
import { freibad } from './freibad';
import { freizeitpark } from './freizeitpark';
import { hafen } from './hafen';
import { insel } from './insel';
import { marktplatz } from './marktplatz';
import { raumstation } from './raumstation';
import { winterdorf } from './winterdorf';

export type { MapDef, Decor, Zone, Spawn, MapLook } from './builder';

const makers = { marktplatz, freizeitpark, hafen, dschungel, raumstation, canyon, freibad, daecher, winterdorf, bahnhof, burg, insel };
export type MapId = keyof typeof makers;
export const MAP_IDS = Object.keys(makers) as MapId[];
export const isMap = (v: unknown): v is MapId => typeof v === 'string' && MAP_IDS.includes(v as MapId);

const cache = new Map<MapId, MapDef>();
export function getMap(id: MapId): MapDef {
  let m = cache.get(id);
  if (!m) cache.set(id, (m = makers[id]()));
  return m;
}
