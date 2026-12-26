// What every built area has to pass before it opens ("ready": true): nothing solid on a drivable road or in a lane, roads of different heights
// never joined, nothing low overhead, a way from every signal and start place to every other, and no tree through a flyover or the metro. Each fault: { kind, what, x, z }.
// Used by npm run area and tests/sanity.test.mjs.
import fs from 'node:fs';
import { ROOT, readArea, toXZ } from './world.mjs';
import { ROADLIKE } from './auto.mjs';
import { Ground, buildTile } from '../../src/world/city/tile.js';
import { CityMap } from '../../src/game/city.js';
import { NEIGHBOUR } from '../../src/world/city/grid.js';
import { Colliders } from '../../src/world/colliders.js';
import { UP } from '../../src/game/deck.js';
import { overDecks, overMetro, reaches } from './trees.mjs';

const EDGE = 0.5, // metres: a post or wall this little inside a road stands at its edge
  CAR = 1.9,
  CLEAR = 4.5, // metres free above a road
  // models that are meant to be lower: buses stand under the roofs of a bus stand, and a lane along the river ducks under the Z bridge
  LOWER = { busstand: 3.2, zbridge: 2, pul: 3.6 }; // an arch is lower at its sides, and a bus is 2.8 m high

export function world(json, bin, osm) {
  const ground = new Ground(json, bin),
    map = new CityMap(json, bin);
  return { json, bin, osm, ground, map };
}
// A built area, read from disk. osm: the map data it was built from, if it is here (downloads of drafts are not in git)
export function readWorld(id) {
  const a = readArea(id),
    at = (f) => new URL(f, ROOT),
    raw = fs.readFileSync(at(`${a.out}.bin`)),
    osm = at(a.raw.osm),
    json = JSON.parse(fs.readFileSync(at(`${a.out}.json`)));
  return world(
    { ...json, places: a.places ?? json.places }, // start places written by hand are the ones the game uses
    raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length),
    fs.existsSync(osm) ? JSON.parse(fs.readFileSync(osm)).elements : null,
  );
}
// everything the squares put up to be run into
const solids = (w) => (w.solids ??= w.json.tiles.flatMap((t) => buildTile(w.json, w.bin, t, w.ground).collide));
const onRoad = (w, x, z) => w.ground.kind(x, z) === 2 && w.map.inPlay(x, z) && (w.map.road(x, z)?.deep ?? 1e9) < -EDGE;
const along = ([ax, az, bx, bz], step, fn) => {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / step) || 1;
  for (let i = 0; i <= n; i++) fn(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n);
};
const ends = (c) => (c.length === 5 ? c : [c[0], c[1], c[0], c[1]]);
// one fault for what lies close together
const once = (list, gap = 12) =>
  list.filter((f, i) => !list.slice(0, i).some((q) => q.kind === f.kind && Math.hypot(q.x - f.x, q.z - f.z) < gap));
const street = (w, x, z) => w.map.road(x, z)?.name?.[1] || 'a lane';
const fault = (kind, x, z, what) => ({ kind, x: Math.round(x), z: Math.round(z), what });

const FINE = new Set(['barrier', 'car', 'bike', 'rail']); // barricades and parked cars belong on a road, and a rail stands up on a flyover
// The first metres of a flyover or a bridge: whoever drives there is on it already, meets its railing, and none of the walls below
const raised = (w, x, z) => !!w.map.deck(x, z, w.map.height(x, z));
// The wall of a flyover begins on the tarmac, where its ramp leaves the street. tests/flyover.test.mjs sees to it that the lanes beside it keep clear.
const fork = (w, x, z) =>
  (w.map.decks ?? []).some((d) =>
    [0, -1.5, 1.5, 0, 0].some((k, i) => {
      const s = d.at(x + k, z + [0, 0, 0, -1.5, 1.5][i]);
      return s && s.y - w.map.height(x, z) < 0.6 && Math.abs(Math.abs(s.o) - d.half) < 1;
    }),
  );
// Posts, walls and parts of landmarks on the tarmac. Pillars on a divider do not stand on tarmac, barricades are meant to close a road,
// and parked cars and two-wheelers are part of the street.
function solid(w) {
  const out = [];
  for (const c of solids(w)) {
    const tag = c.at(-1);
    if (FINE.has(tag)) continue;
    let hit = null;
    along(ends(c), 0.5, (x, z) => (hit ??= onRoad(w, x, z) && !raised(w, x, z) && !(tag === 'wall' && fork(w, x, z)) ? [x, z] : null)); // prettier-ignore
    if (hit) out.push(fault('solid', ...hit, `Something solid (${tag}) stands on ${street(w, ...hit)}`));
  }
  return once(out);
}

// Where cars really drive on main and secondary streets and on flyovers: a house whose corner stands in a lane counts there as no road at all, so the
// check above does not see it. A street so tight that no car fits is a fault too.
function lane(w) {
  const net = w.map.net,
    walls = new Colliders(),
    out = [];
  for (const c of solids(w))
    if (!FINE.has(c.at(-1)) || c.at(-1) === 'rail') c.length === 5 ? walls.segment(...c) : walls.post(...c);
  for (const d of net.dirs) {
    if (d.imp > 1) continue;
    const { left, right } = d,
      name = (x, z) => w.map.road(x, z, {}, d.up ? UP : undefined)?.name?.[1] || 'a lane',
      shut = left ? left.findIndex((v, i) => right[i] - v < 0.5 && w.map.inPlay(d.x[i], d.z[i])) : -1; // the middle of a car has no room left
    if (shut >= 0) {
      const [x, z] = [d.x[shut], d.z[shut]];
      out.push(fault('lane', x, z, `No car gets through ${name(x, z)}`));
    }
    if (d.shut) continue; // tight at one side: the traffic stays away, a player gets past
    let hit = null;
    for (let i = 0; i < d.n && !hit; i++)
      for (const l of d.lanes) {
        const o = left ? Math.max(left[i], Math.min(right[i], l)) : l,
          x = d.x[i] - d.tz[i] * o,
          z = d.z[i] + d.tx[i] * o;
        if (w.map.inPlay(x, z)) walls.query(x, z, CAR / 2 - 0.05, (nx, nz, deep, c) => (hit ??= [x, z, c.tag]), !!d.up || raised(w, x, z)); // prettier-ignore
      }
    if (hit)
      out.push(
        fault('lane', hit[0], hit[1], `Something solid (${hit[2]}) stands where cars drive on ${name(hit[0], hit[1])}`),
      );
  }
  return once(out);
}

// Trees that grow through a flyover or the metro, or over the lanes up there. The build turns or swaps them (tools/area/trees.mjs), so this finds what was put there later.
function crowns(w) {
  const { json, ground } = w,
    y = (x, z) => ground.y(x, z),
    metro = json.landmarks.filter((l) => l.k === 'metro'),
    spans = [...overDecks(json.decks ?? [], 0.2), ...overMetro(metro, y, 0.2)],
    out = [];
  for (const t of spans.length ? json.tiles : [])
    for (const [x, z, kind, v] of t.tree)
      if (reaches(spans, x, y(x, z) + 0.15, z, v, kind))
        out.push(fault('crowns', x, z, 'A tree reaches into a flyover or the metro'));
  return once(out, 3);
}

// Roads that cross at different heights in the map data must not both be streets on the ground where they cross
// a passage through a building is on the ground, whatever its layer says
const level = (g) =>
  g.tunnel === 'building_passage'
    ? 0
    : Number(g.layer) || (g.bridge && g.bridge !== 'no' ? 1 : g.tunnel === 'yes' ? -1 : 0);
function crossings(osm) {
  const nodes = new Map(osm.filter((e) => e.type === 'node').map((e) => [e.id, toXZ(e.lon, e.lat)])),
    segs = (w) => w.nodes.slice(1).map((n, i) => [w.nodes[i], n]),
    ways = osm.filter((e) => e.type === 'way' && ROADLIKE.test(e.tags?.highway)),
    high = ways.filter((w) => level(w.tags)),
    out = [];
  for (const a of high)
    for (const [m, n] of segs(a))
      for (const b of ways) {
        if (level(b.tags) === level(a.tags) || (level(b.tags) && b.id < a.id)) continue;
        for (const [j, k] of segs(b)) {
          const [p, q, r, s] = [m, n, j, k].map((v) => nodes.get(v));
          if (!p || !q || !r || !s || j === m || j === n || k === m || k === n) continue; // they meet there on the map
          const d = [q[0] - p[0], q[1] - p[1]],
            e = [s[0] - r[0], s[1] - r[1]],
            den = d[0] * e[1] - d[1] * e[0],
            t = ((r[0] - p[0]) * e[1] - (r[1] - p[1]) * e[0]) / den,
            u = ((r[0] - p[0]) * d[1] - (r[1] - p[1]) * d[0]) / den;
          if (t > 0 && t < 1 && u > 0 && u < 1) out.push({ x: p[0] + d[0] * t, z: p[1] + d[1] * t, d, e });
        }
      }
  return out;
}
// is there a street in the finished map that runs through (x, z) the way d does?
const runs = (json, x, z, [dx, dz]) =>
  json.roads.some(({ p, up }) => {
    if (up) return false; // on a flyover
    for (let i = 2; i < p.length; i += 2) {
      const ex = p[i] - p[i - 2],
        ez = p[i + 1] - p[i - 1],
        L = Math.hypot(ex, ez) || 1,
        t = Math.max(0, Math.min(1, ((x - p[i - 2]) * ex + (z - p[i - 1]) * ez) / (L * L)));
      if (
        Math.hypot(p[i - 2] + ex * t - x, p[i - 1] + ez * t - z) < 4 &&
        Math.abs(ex * dx + ez * dz) > 0.94 * L * Math.hypot(dx, dz)
      )
        return true;
    }
    return false;
  });
function levels(w) {
  const out = [];
  for (const { x, z, d, e } of crossings(w.osm ?? [])) {
    const flat = Math.abs(d[0] * e[0] + d[1] * e[1]) > 0.87 * Math.hypot(...d) * Math.hypot(...e); // too alike to tell apart
    if (!flat && onRoad(w, x, z) && runs(w.json, x, z, d) && runs(w.json, x, z, e))
      out.push(fault('levels', x, z, `Roads of different heights are joined on ${street(w, x, z)}`));
  }
  return once(out);
}

// The underside of a deck or beam too low over a road. Every landmark is built by itself, so that it is known whose it is.
function low(w) {
  const out = [],
    { json } = w,
    none = [0, 0],
    size = json.tile;
  for (const l of json.landmarks) {
    const i = Math.floor((l.x - json.box.x0) / size),
      j = Math.floor((l.z - json.box.z0) / size),
      tile = { i, j, x: json.box.x0 + i * size, z: json.box.z0 + j * size, kerb: none, mark: none, b: [] };
    for (const k of ['lamp', 'tree', 'prop', 'wall', 'sig', 'misc']) tile[k] = [];
    tile.g = [0, 1, 2].map(() => ({ v: none, i: none, t: none }));
    const clear = LOWER[l.k] ?? CLEAR,
      { meshes } = buildTile({ ...json, landmarks: [l], bars: [], signals: [] }, w.bin, tile, w.ground);
    let worst = null;
    for (const m of meshes) {
      if (m.mat === 'shade' || m.mat === 'haze') continue;
      for (let k = 0; k < m.i.length; k += 3) {
        const v = [m.i[k], m.i[k + 1], m.i[k + 2]];
        if (v.some((q) => m.n[q * 4 + 1] > -100)) continue; // only what faces down
        const [a, b, c] = v.map((q) => [m.p[q * 3], m.p[q * 3 + 1], m.p[q * 3 + 2]]),
          side = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]),
          n = Math.ceil(Math.max(side(a, b), side(b, c), side(c, a))) || 1;
        for (let s = 0; s <= n; s++)
          for (let t = 0; t <= n - s; t++) {
            const [x, y, z] = [0, 1, 2].map((d) => a[d] + ((b[d] - a[d]) * s + (c[d] - a[d]) * t) / n),
              h = y - w.ground.y(x, z);
            if (h > 1.5 && h < (worst?.h ?? clear) && onRoad(w, x, z)) worst = { x, z, h };
          }
      }
    }
    if (worst)
      out.push(
        fault(
          'low',
          worst.x,
          worst.z,
          `A ${l.k} leaves only ${worst.h.toFixed(1)} m above ${street(w, worst.x, worst.z)}`,
        ),
      );
  }
  return once(out, 40);
}

// Can a car get from every signal and start place to every other one? Over tarmac, past everything solid, on a grid of half metres.
function cutoff(w) {
  const { box, play, places = [] } = w.json,
    S = 0.5,
    W = Math.ceil((box.x1 - box.x0) / S),
    H = Math.ceil((box.z1 - box.z0) / S),
    open = new Uint8Array(W * H), // 1: a car can be here; then the number of the piece it belongs to, from 2 on
    xs = play.map((p) => p[0]),
    zs = play.map((p) => p[1]),
    cell = (x, z) => [Math.floor((x - box.x0) / S), Math.floor((z - box.z0) / S)];
  const [i0, j0] = cell(Math.min(...xs), Math.min(...zs)),
    [i1, j1] = cell(Math.max(...xs), Math.max(...zs));
  for (let j = Math.max(0, j0); j <= Math.min(H - 1, j1); j++)
    for (let i = Math.max(0, i0); i <= Math.min(W - 1, i1); i++) {
      const c = w.map.surface(box.x0 + (i + 0.5) * S, box.z0 + (j + 0.5) * S);
      if (c === 2 || c === NEIGHBOUR) open[j * W + i] = 1;
    }
  for (const c of solids(w)) {
    if (c.at(-1) === 'rail') continue;
    const r = CAR / 2 + (c.length === 4 ? c[2] : 0);
    along(ends(c), S, (x, z) => {
      const [a, b] = cell(x - r, z - r),
        [d, e] = cell(x + r, z + r);
      for (let j = Math.max(0, b); j <= Math.min(H - 1, e); j++)
        for (let i = Math.max(0, a); i <= Math.min(W - 1, d); i++)
          if (Math.hypot(box.x0 + (i + 0.5) * S - x, box.z0 + (j + 0.5) * S - z) < r) open[j * W + i] = 0;
    });
  }
  const sizes = [0, 0],
    stack = new Int32Array(W * H);
  const piece = (k) => {
    if (open[k] !== 1) return open[k];
    const no = Math.min(255, sizes.length); // the last number is shared by all the small rest
    let n = 0,
      size = 0;
    const add = (q) => {
      if (open[q] === 1) {
        open[q] = no;
        stack[n++] = q;
      }
    };
    add(k);
    while (n) {
      const q = stack[--n];
      size++;
      if (q % W) add(q - 1);
      if (q % W < W - 1) add(q + 1);
      if (q >= W) add(q - W);
      if (q + W < W * H) add(q + W);
    }
    sizes.push(size);
    return no;
  };
  const targets = [
    ...places.map((p) => ({ ...p, name: `the start place ${p.en}` })),
    ...w.json.signals.map((s) => ({ ...s, name: `the signals near ${street(w, s.x, s.z)}` })),
  ].filter((t) => w.map.inPlay(t.x, t.z));
  for (const t of targets) {
    // the largest piece within 8 m
    const [a, b] = cell(t.x - 8, t.z - 8),
      [d, e] = cell(t.x + 8, t.z + 8);
    for (let j = Math.max(0, b); j <= Math.min(H - 1, e); j++)
      for (let i = Math.max(0, a); i <= Math.min(W - 1, d); i++) {
        const no = open[j * W + i] && piece(j * W + i);
        if (no && (!t.piece || sizes[no] > sizes[t.piece])) t.piece = no;
      }
  }
  const main = targets.reduce((m, t) => ((sizes[t.piece] ?? 0) > (sizes[m] ?? 0) ? t.piece : m), 0);
  return targets
    .filter((t) => t.piece !== main || !main)
    .map((t) => fault('cutoff', t.x, t.z, `There is no way to ${t.name}`));
}

export const CHECKS = { solid, lane, levels, low, cutoff, crowns };
export const sanity = (w) => Object.values(CHECKS).flatMap((f) => f(w));
export const refusal = (id, faults) =>
  `"${id}" cannot be "ready": true while ${faults.length === 1 ? 'a fault is' : `${faults.length} faults are`} open. Put them right, or set "ready": false in areas/${id}/area.json.\n${faults.map((f) => `  - ${f.what} (x ${f.x}, z ${f.z})`).join('\n')}`;
// for the to-do list of an area (tools/area/todo.mjs)
export const asFindings = (faults) =>
  faults.map((f) => ({
    id: `sanity-${f.kind}-${f.x}-${f.z}`,
    part: 'roads',
    weight: 10,
    what: f.what,
    now: 'The area cannot open like this.',
    fix: 'Look at it in the game. The checks are in tools/area/sanity.mjs.',
    at: [f.x, f.z],
  }));
