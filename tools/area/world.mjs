// What every area has in common, so that areas built apart fit together later: one origin, one height above the sea, one grid of squares.
import fs from 'node:fs';
import { TILE, GRID } from '../../src/world/city/grid.js';
export { TILE, GRID };
export const ROOT = new URL('../../', import.meta.url),
  ORIGIN = { lon: 73.8463, lat: 18.5205 },
  KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180),
  KZ = 110574; // JM Road at Sambhaji Park; metres in a degree
export const ZERO = 556.2856978017348,
  STEP = 8,
  SCENE_PAD = 85; // ZERO: metres above the sea at the origin; SCENE_PAD: how far the city goes on past the barricades
export const toLL = (x, z) => [ORIGIN.lon + x / KX, ORIGIN.lat - z / KZ],
  toXZ = (lon, lat) => [(lon - ORIGIN.lon) * KX, -(lat - ORIGIN.lat) * KZ];
// Settings of an area. Whatever a new area does not have yet is simply empty.
const EMPTY = {
  auto: true,
  ready: false,
  joins: [],
  names: {},
  sites: [],
  rises: [],
  flyovers: [],
  special: { skip: [], kinds: [] },
  clear: [],
  widths: {},
  shops: {},
  chosen: { shops: [] },
  paved: [],
  lanes: [],
  islands: [],
  find: [],
  landmarks: [],
  public: [],
  lamps: [],
  stalls: [],
  busStops: null,
  parking: [],
  props: [],
  trees: [],
  crowds: [],
};
export const areaFile = (id) => new URL(`areas/${id}/area.json`, ROOT),
  dataDir = (id) => `data/areas/${id}/`,
  gameDir = (id) => `public/areas/${id}/`; // downloads and working files; what the game loads
export function readArea(id) {
  if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`"${id}" is not the id of an area`);
  if (!fs.existsSync(areaFile(id)))
    throw new Error(`There is no area "${id}" yet. Make it with: npm run area -- "Its name"`);
  const D = dataDir(id),
    a = JSON.parse(fs.readFileSync(areaFile(id), 'utf8')),
    own = new URL(`areas/${id}/shops.json`, ROOT); // boards chosen by hand, shop by shop
  return {
    ...EMPTY,
    raw: { osm: `${D}osm.json`, terrain: `${D}terrain`, heights: `${D}heights` },
    out: `${gameDir(id)}map`,
    ...a,
    id,
    ...(fs.existsSync(own) && { chosen: JSON.parse(fs.readFileSync(own, 'utf8')) }),
    special: { ...EMPTY.special, ...a.special },
  };
}
