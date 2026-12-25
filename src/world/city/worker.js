// Builds the city off the main thread, one square at a time, in the order the page asks for. Several parts of the city can be open at once.
import { Ground, buildTile, cityLights, KERB } from './tile.js';
import { emitters } from './emitters.js';
import { panes } from './panes.js';
import { NEIGHBOUR, TILE, GRID, squareOf, bakeSquare, bakeLit, ownerOf, half, kerbs } from './grid.js';
import { LightFile, levels, AIR } from './light-file.js';
import { survey, within } from '../../game/survey.js';
let parts = [], // those that give way to others first: { id, rank, map, bin, G, lights: square of the city -> the lamps that stand in it, light: LightFile, if there is one }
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
// the lamps that can reach a square, from all parts together. No lamp shines farther than the next square
const near = (i, j) =>
  parts.flatMap((p) => [-1, 0, 1].flatMap((a) => [-1, 0, 1].flatMap((b) => p.lights.get(key(i + a, j + b)) ?? [])));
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
  // the lamps and kerbs of one square of the city
  ground(i, j) {
    const g = { ...bakeSquare(near(i, j), i, j), kerb: kerbs(kind, i, j) };
    return [{ ground: g }, [g.cells.buffer, g.lights.buffer, g.kerb.buffer]];
  },
  // the light of one square that was worked out beforehand, ready for the graphics chip, and the lamps that are still needed there. Nothing where there is none
  light(i, j) {
    const s = parts.find((p) => p.light?.has(i, j))?.light.square(i, j),
      few = s && bakeLit(near(i, j).filter((l) => !l.shop), i, j); // prettier-ignore
    if (!few) return [{ light: { i, j } }, []];
    const high = new Uint16Array(AIR * AIR), // how high the ground is
      step = TILE / AIR;
    for (let k = 0; k < high.length; k++) {
      const x = GRID.x0 + i * TILE + ((k % AIR) + 0.5) * step,
        z = GRID.z0 + j * TILE + (Math.floor(k / AIR) + 0.5) * step,
        { G } = ownerOf(parts, x, z);
      high[k] = half(G.y(x, z) + (G.kind(x, z) === 2 ? 0 : KERB));
    }
    const g = { i, j, few, ground: levels(s), air: s.air, high };
    return [{ light: g }, [few.cells, few.lights, ...g.ground, g.air, high].map((a) => a.buffer)];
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
  if (data.light) {
    const p = parts.find((q) => q.id === data.light.id);
    try {
      if (p) p.light = new LightFile(data.light.file);
    } catch (e) {
      postMessage({ error: `${data.light.id} has only its lamps: ${e.message}` });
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
