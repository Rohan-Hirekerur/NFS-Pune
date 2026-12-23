// Builds the city off the main thread, nearest squares first.
import { Ground, buildTile, cityLights } from './tile.js';
import { emitters } from './emitters.js';
let map,
  bin,
  G,
  queue = [];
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
const next = () => {
  const k = queue.shift();
  if (k === undefined) return postMessage({ done: true });
  try {
    const t = buildTile(map, bin, map.tiles[k], G);
    t.index = k;
    t.glow = emitters(t.meshes);
    postMessage(
      { tile: t },
      [t.glow.buffer].concat(
        t.meshes.flatMap((m) =>
          Object.values(m)
            .filter((v) => v?.buffer)
            .map((v) => v.buffer),
        ),
      ),
    );
  } catch (e) {
    postMessage({ error: `square ${k}: ${e.stack}` });
  }
  setTimeout(next);
};
onmessage = ({ data }) => {
  if (data.map) {
    ({ map, bin } = data);
    G = new Ground(map, bin);
    const e = edges();
    postMessage({ edges: e, lights: cityLights(map, G) }, [e.buffer]);
  }
  if (data.order) {
    const idle = !queue.length;
    queue = data.order;
    if (idle) next();
  }
};
