// Builds the city off the main thread, one square at a time, in the order the page asks for.
import { Ground, buildTile, cityLights } from './tile.js';
import { emitters } from './emitters.js';
import { TILE, squareOf, bakeSquares } from './grid.js';
let map,
  bin,
  G,
  kerbs, // for each square metre of the map: how far it is from the kerb
  lamps, // square of the city -> the lamps that light its ground
  queue = [],
  busy = false;
// how far each square metre of road is from its kerb, for gutters, puddles and grime
function edges() {
  const w = map.box.x1 - map.box.x0,
    h = map.box.z1 - map.box.z0,
    rle = new Uint16Array(bin, map.surface[0], map.surface[1]),
    d = new Float32Array(w * h);
  let i = 0;
  for (let k = 0; k < rle.length; k += 2) {
    if (rle[k] === 2) d.fill(99, i, i + rle[k + 1]);
    i += rle[k + 1];
  }
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const k = y * w + x;
      if (d[k]) d[k] = Math.min(d[k], d[k - 1] + 1, d[k - w] + 1, d[k - w - 1] + 1.41, d[k - w + 1] + 1.41);
    }
  for (let y = h - 2; y > 0; y--)
    for (let x = w - 2; x > 0; x--) {
      const k = y * w + x;
      if (d[k]) d[k] = Math.min(d[k], d[k + 1] + 1, d[k + w] + 1, d[k + w + 1] + 1.41, d[k + w - 1] + 1.41);
    }
  const o = new Uint8Array(w * h);
  for (let k = 0; k < o.length; k++) o[k] = Math.min(255, d[k] * 32);
  return o;
}
// the part of `kerbs` that belongs to one square
function kerb(x, z) {
  const w = map.box.x1 - map.box.x0,
    h = map.box.z1 - map.box.z0,
    a = x - map.box.x0,
    b = z - map.box.z0,
    o = new Uint8Array(TILE * TILE),
    lo = Math.max(0, -a),
    hi = Math.min(TILE, w - a);
  if (hi > lo)
    for (let r = Math.max(0, -b); r < Math.min(TILE, h - b); r++)
      o.set(kerbs.subarray((b + r) * w + a + lo, (b + r) * w + a + hi), r * TILE + lo);
  return o;
}
// Light also falls where no square is built, on whatever reaches out over the edge of the map. Those patches come with a square next to them.
function share(list) {
  const at = (t) => squareOf(t.x + 1, t.z + 1).join(),
    have = new Set(map.tiles.map(at)),
    by = new Map(list.map((l) => [`${l.i},${l.j}`, [l]]));
  for (const [k, [l]] of by) {
    if (have.has(k)) continue;
    by.delete(k);
    for (const [a, b] of [-1, 0, 1].flatMap((a) => [-1, 0, 1].map((b) => [a, b]))) {
      const q = `${l.i + a},${l.j + b}`;
      if (!have.has(q)) continue;
      if (!by.has(q)) by.set(q, []);
      by.get(q).push(l);
      break;
    }
  }
  return by;
}
const next = () => {
  const k = queue.shift();
  if (k === undefined) {
    busy = false;
    return postMessage({ done: true });
  }
  try {
    const from = performance.now(),
      s = map.tiles[k],
      t = buildTile(map, bin, s, G),
      [i, j] = squareOf(s.x + 1, s.z + 1),
      buffers = t.meshes.flatMap((m) =>
        Object.values(m)
          .filter((v) => v?.buffer)
          .map((v) => v.buffer),
      );
    t.index = k;
    t.glow = emitters(t.meshes);
    t.bytes = buffers.reduce((n, b) => n + b.byteLength, 0);
    const near = lamps.get(`${i},${j}`) ?? [],
      own = near.find((l) => l.i === i && l.j === j);
    t.ground = [{ i, j, ...own, kerb: kerb(s.x, s.z) }, ...near.filter((l) => l !== own)];
    t.ms = performance.now() - from;
    postMessage({ tile: t }, [t.glow.buffer, t.ground[0].kerb.buffer, ...buffers]);
  } catch (e) {
    postMessage({ error: `square ${k}: ${e.stack}`, index: k });
  }
  setTimeout(next);
};
onmessage = ({ data }) => {
  if (data.map) {
    const from = performance.now();
    ({ map, bin } = data);
    G = new Ground(map, bin);
    kerbs = edges();
    lamps = share(bakeSquares(cityLights(map, G)));
    postMessage({ open: true, ms: performance.now() - from });
  }
  if (data.order) {
    queue = data.order;
    if (!busy) {
      busy = true;
      next();
    }
  }
};
