// Builds the city off the main thread, one square at a time, in the order the page asks for. Several parts of the city can be open at once.
import { Ground, buildTile, cityLights } from './tile.js';
import { emitters } from './emitters.js';
import { panes } from './panes.js';
import { NEIGHBOUR, squareOf, bakeSquare, kerbs } from './grid.js';
import { survey, within } from '../../game/survey.js';
let parts = [], // those that give way to others first: { id, rank, map, bin, G, lights: square of the city -> the lamps that stand in it }
  queue = [],
  busy = false;
const key = (i, j) => `${i},${j}`;
function open({ id, rank, json, bin, boards }) {
  if (!boards?.items) throw Error('its boards are missing'); // the city would stand there without road boards, notices and hoardings, and say nothing
  const map = { ...JSON.parse(new TextDecoder().decode(json)), boards },
    G = new Ground(map, bin),
    lights = new Map();
  for (const l of cityLights(map, G)) {
    const k = key(...squareOf(l.x, l.z));
    if (!lights.has(k)) lights.set(k, []);
    lights.get(k).push(l);
  }
  parts = [...parts.filter((p) => p.id !== id), { id, rank, map, bin, G, lights }].sort((a, b) => b.rank - a.rank);
  // the page gets it without what stands on the squares and without the streets of the traffic, which are most of it
  const { graph, tiles, ...rest } = map,
    land = survey({ ...rest, graph }, bin);
  return [
    { map: { ...rest, tiles: tiles.map(({ i, j, x, z }) => ({ i, j, x, z })) }, land },
    Object.values(land).flatMap((v) => (v.buffer ? [v.buffer] : [])),
  ];
}
// what lies at a point, whichever part it belongs to
const kind = (x, z) => {
  for (const { map, G } of parts) {
    const b = map.box;
    if (x < b.x0 || z < b.z0 || x >= b.x1 || z >= b.z1) continue;
    const k = G.kind(x, z);
    if (k && k !== NEIGHBOUR) return k;
  }
  return 0;
};
const make = {
  // the houses, streets and everything else of one square of one part
  tile(id, k) {
    const { map, bin, G } = parts.find((p) => p.id === id),
      // where another part goes on, there is no barricade
      t = buildTile(map, bin, map.tiles[k], G, (x, z) => parts.some((p) => p.id !== id && within(p.map.play, x, z))),
      buffers = t.meshes.flatMap((m) =>
        Object.values(m)
          .filter((v) => v?.buffer)
          .map((v) => v.buffer),
      );
    t.part = id;
    t.index = k;
    t.glow = emitters(t.meshes);
    t.panes = panes(t.meshes, map);
    t.bytes = buffers.reduce((n, b) => n + b.byteLength, 0);
    return [{ tile: t }, [t.glow.buffer, t.panes.buffer, ...buffers]];
  },
  // the lamps and kerbs of one square of the city, from all parts together. No lamp shines farther than the next square
  ground(i, j) {
    const near = parts.flatMap((p) =>
        [-1, 0, 1].flatMap((a) => [-1, 0, 1].flatMap((b) => p.lights.get(key(i + a, j + b)) ?? [])),
      ),
      g = { ...bakeSquare(near, i, j), kerb: kerbs(kind, i, j) };
    // where the light was worked out beforehand, the shops are in it already
    g.few = bakeSquare(near.filter((l) => !l.shop), i, j); // prettier-ignore
    return [{ ground: g }, [g.cells.buffer, g.lights.buffer, g.kerb.buffer, g.few.cells.buffer, g.few.lights.buffer]];
  },
};
const next = () => {
  const job = queue.shift();
  if (!job) {
    busy = false;
    return postMessage({ done: true });
  }
  const [what, ...at] = job;
  try {
    const from = performance.now(),
      [m, buffers] = make[what](...at);
    m[what].ms = performance.now() - from;
    postMessage(m, buffers);
  } catch (e) {
    postMessage({ error: `${what} ${at}: ${e.stack}`, job });
  }
  setTimeout(next);
};
onmessage = ({ data }) => {
  if (data.open) {
    const from = performance.now();
    try {
      const [m, buffers] = open(data.open);
      postMessage({ open: data.open.id, ...m, ms: performance.now() - from }, buffers);
    } catch (e) {
      postMessage({ open: data.open.id, error: `${data.open.id} does not open: ${e.stack}` });
    }
  }
  if (data.close) {
    const box = parts.find((p) => p.id === data.close)?.map.box;
    parts = parts.filter((p) => p.id !== data.close);
    queue = queue.filter(([what, id]) => what !== 'tile' || id !== data.close);
    if (box) postMessage({ closed: box });
  }
  if (data.order) {
    queue = data.order;
    if (!busy) {
      busy = true;
      next();
    }
  }
};
