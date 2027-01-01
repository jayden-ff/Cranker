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
import { himmelsinseln } from './himmelsinseln';
import { insel } from './insel';
import { marktplatz } from './marktplatz';
import { luftschiffe } from './luftschiffe';
import { pilzinseln } from './pilzinseln';
import { raumstation } from './raumstation';
import { schneeinseln } from './schneeinseln';
import { vulkaninseln } from './vulkaninseln';
import { weitesland } from './weitesland';
import { winterdorf } from './winterdorf';

import type { ModeId } from '../modes';

export type { MapDef, Decor, Zone, Spawn, MapLook } from './builder';

const makers = { himmelsinseln, vulkaninseln, schneeinseln, luftschiffe, pilzinseln, weitesland, marktplatz, freizeitpark, hafen, dschungel, raumstation, canyon, freibad, daecher, winterdorf, bahnhof, burg, insel, bergwerk };
export type MapId = keyof typeof makers;
const ALL = Object.keys(makers) as MapId[];
/** Diese Modi haben ihre eigenen Maps, und auf denen läuft nichts anderes */
export const OWN_MAPS: Partial<Record<ModeId, MapId[]>> = { story: ['bergwerk'], skyblock: ['himmelsinseln', 'vulkaninseln', 'schneeinseln', 'luftschiffe', 'pilzinseln'], royale: ['weitesland'] };
export const STORY_MAP: MapId = 'bergwerk';
const owned = Object.values(OWN_MAPS).flat();
/** Maps für alle normalen Modi */
export const MAP_IDS: MapId[] = ALL.filter((m) => !owned.includes(m));
/** Maps, die es in diesem Modus zum Aussuchen gibt */
export const mapsFor = (mode: ModeId): MapId[] => OWN_MAPS[mode] ?? MAP_IDS;
export const isMap = (v: unknown): v is MapId => typeof v === 'string' && ALL.includes(v as MapId);
/** Die Map, auf der dieser Modus wirklich läuft */
export const mapFor = (mode: ModeId, map: MapId): MapId => { const l = mapsFor(mode); return l.includes(map) ? map : l[0]; };

const cache = new Map<MapId, MapDef>();
export function getMap(id: MapId): MapDef {
  let m = cache.get(id);
  if (!m) cache.set(id, (m = makers[id]()));
  return m;
}
