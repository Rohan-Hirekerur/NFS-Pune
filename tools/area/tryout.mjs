// Lets the evening's traffic run through a draft for a while, and notes where it gets stuck, leaves the road or meets a wall. No screen needed.
import fs from 'node:fs';
import { City, CityMap } from '../../src/game/city.js';
import { Colliders } from '../../src/world/colliders.js';
import { NEIGHBOUR } from '../../src/world/city/grid.js';
export function tryout(file, secs = 45) {
  const json = JSON.parse(fs.readFileSync(`${file}.json`)),
    raw = fs.readFileSync(`${file}.bin`),
    bin = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length),
    map = new CityMap(json, bin),
    solid = new Colliders(),
    DT = 1 / 30,
    spots = [],
    out = [],
    note = (k, x, z, t) => {
      const s = spots.find((q) => q.k === k && Math.hypot(q.x - x, q.z - z) < 25);
      if (s) s.n++;
      else spots.push({ k, x, z, t, n: 1 });
    };
  for (const t of json.tiles) for (const b of t.b ?? []) solid.polygon(b.p, 'building');
  for (const p of json.places) {
    const c = map.surface(p.x, p.z);
    if (c !== 2 || !map.inPlay(p.x, p.z))
      out.push({
        id: `place-off-${p.id}`,
        part: 'roads',
        weight: 9,
        what: `The start place ${p.en} is not on a road`,
        now: 'The car starts beside it.',
        fix: 'Change its x, z and h in `"places"`, or delete `"places"` from area.json to have them chosen again.',
        at: [Math.round(p.x), Math.round(p.z)],
      });
  }
  for (const p of json.places.slice(0, 5)) {
    const c = new City(map, solid, { seed: 3, start: p });
    for (let k = 0; k < secs / DT; k++) {
      c.update(DT, { throttle: 0, brake: 1, steer: 0, handbrake: 1, nitro: 0 });
      if (k % 15) continue;
      for (const t of c.traffic) {
        if (!t.d) continue;
        const s = map.surface(t.x, t.z, t.y);
        if (s === NEIGHBOUR) continue; // its streets end here only because the older part is not loaded
        if (s === 3) note('wall', t.x, t.z, t.kind);
        else if (s !== 2 && !t.seg) note('kerb', t.x, t.z, t.kind);
        if (t.stuck > 12 && !t.lead?.player) note('stuck', t.x, t.z, t.kind);
      }
    }
  }
  const name = (x, z) => {
      const r = map.road(x, z);
      return r?.name?.[1] || 'a lane';
    },
    SAY = {
      wall: [
        'Traffic drives into a building',
        8,
        'A house stands in the road on the map. Remove it with `"clear": [["house", x, z, radius]]`.',
      ],
      stuck: [
        'Traffic gets stuck',
        6,
        'Often a very short piece of road between two junctions, or a street that ends. Look at it on the map.',
      ],
      kerb: [
        'Traffic cuts over the footpath',
        2,
        'A sharp bend or a very narrow lane. `"widths"` in area.json makes a street wider.',
      ],
    };
  for (const s of spots
    .sort((a, b) => b.n - a.n)
    .filter((q) => q.n > (q.k === 'kerb' ? 12 : 3))
    .slice(0, 12)) {
    const [what, w, fix] = SAY[s.k];
    out.push({
      id: `${s.k}-${Math.round(s.x / 20)}-${Math.round(s.z / 20)}`,
      part: 'roads',
      weight: w,
      what: `${what} on ${name(s.x, s.z)}`,
      now: `Seen while trying it out for ${secs} seconds from each of five start places.`,
      fix,
      at: [Math.round(s.x), Math.round(s.z)],
    });
  }
  return out;
}
