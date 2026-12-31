import { bahnhof } from './bahnhof';
import { bergwerk } from './bergwerk';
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

import type { ModeId } from '../modes';

export type { MapDef, Decor, Zone, Spawn, MapLook } from './builder';

const makers = { marktplatz, freizeitpark, hafen, dschungel, raumstation, canyon, freibad, daecher, winterdorf, bahnhof, burg, insel, bergwerk };
export type MapId = keyof typeof makers;
const ALL = Object.keys(makers) as MapId[];
/** Hier spielt nur die Zombie-Story, und die Zombie-Story nur hier */
export const STORY_MAP: MapId = 'bergwerk';
/** Maps zum Aussuchen */
export const MAP_IDS: MapId[] = ALL.filter((m) => m !== STORY_MAP);
export const isMap = (v: unknown): v is MapId => typeof v === 'string' && ALL.includes(v as MapId);
/** Die Map, auf der dieser Modus wirklich läuft */
export const mapFor = (mode: ModeId, map: MapId): MapId => (mode === 'story' ? STORY_MAP : map === STORY_MAP ? MAP_IDS[0] : map);

const cache = new Map<MapId, MapDef>();
export function getMap(id: MapId): MapDef {
  let m = cache.get(id);
  if (!m) cache.set(id, (m = makers[id]()));
  return m;
}
