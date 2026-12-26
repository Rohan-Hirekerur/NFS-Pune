// How well two joined parts of the city fit together, measured on the finished maps, for tests/join.test.mjs. Prints the same by hand: node tools/area/seamcheck.mjs <newer> <older>
import { CityMap } from '../../src/game/city.js';
import { NEIGHBOUR } from '../../src/world/city/grid.js';
import { readMap } from './join.mjs';
import { inside } from './seam.mjs';
import { SCENE_PAD } from './world.mjs';
import { grow } from '../city/cut.mjs';
const NEAR = 0.12; // metres: corners this close to the line are on it
const pairs = (p) => Array.from({ length: p.length / 2 }, (_, i) => [p[i * 2], p[i * 2 + 1]]);
// the pieces of the line that are road, footpath or land in one map, as [from, to] in metres along it. ring: the line
function along({ json, bin }, ring, layer) {
  const len = [0],
    out = [],
    N = ring.length;
  for (let i = 0; i < N; i++)
    len.push(len[i] + Math.hypot(ring[(i + 1) % N][0] - ring[i][0], ring[(i + 1) % N][1] - ring[i][1]));
  const spot = (x, z) => {
    let m = null;
    for (let i = 0; i < N; i++) {
      const [a, b] = [ring[i], ring[(i + 1) % N]],
        dx = b[0] - a[0],
        dz = b[1] - a[1],
        t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))),
        d = Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z);
      if (d < (m?.d ?? NEAR)) m = { d, s: len[i] + t * (len[i + 1] - len[i]) };
    }
    return m?.s;
  };
  for (const t of json.tiles) {
    const g = t.g[layer],
      v = new Int16Array(bin.buffer.slice(bin.byteOffset + g.v[0], bin.byteOffset + g.v[0] + g.v[1] * 2)),
      n = new Uint16Array(bin.buffer.slice(bin.byteOffset + g.i[0], bin.byteOffset + g.i[0] + g.i[1] * 2)),
      s = Array.from({ length: v.length / 2 }, (_, k) => spot(t.x + v[k * 2] / 200, t.z + v[k * 2 + 1] / 200));
    for (let k = 0; k < n.length; k += 3)
      for (const [a, b] of [
        [n[k], n[k + 1]],
        [n[k + 1], n[k + 2]],
        [n[k + 2], n[k]],
      ]) {
        if (s[a] === undefined || s[b] === undefined) continue;
        let [q, r] = s[a] < s[b] ? [s[a], s[b]] : [s[b], s[a]];
        // the line is closed: its first corner is also its last
        if (r - q > len[N] / 2) [q, r] = q < NEAR ? [r, len[N]] : [0, q];
        if (r - q > 0.01 && r - q < 20) out.push([q, r]);
      }
  }
  out.sort((a, b) => a[0] - b[0]);
  return out.reduce((l, q) => {
    if (l.length && q[0] < l.at(-1)[1] + 0.15) l.at(-1)[1] = Math.max(l.at(-1)[1], q[1]);
    else l.push([...q]);
    return l;
  }, []);
}
const point = (ring, s) => {
  for (let i = 0; ; i = (i + 1) % ring.length) {
    const [a, b] = [ring[i], ring[(i + 1) % ring.length]],
      L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (s <= L) return [a[0] + ((b[0] - a[0]) * s) / L, a[1] + ((b[1] - a[1]) * s) / L];
    s -= L;
  }
};
// the outline of everything that a part has built, as tools/build-city.mjs works it out
export const sceneOf = (play) => {
  const p = play.map(([x, z]) => ({ X: Math.round(x * 1000), Y: Math.round(z * 1000) })),
    area = p.reduce((s, q, i) => s + q.X * p[(i + 1) % p.length].Y - p[(i + 1) % p.length].X * q.Y, 0);
  return grow([area < 0 ? p.reverse() : p], SCENE_PAD).map((r) => r.map((q) => [q.X / 1000, q.Y / 1000]));
};
// Gives lists of what does not fit; all of them should be empty
export function seamOf(newer, older, scene = sceneOf(older.json.play)) {
  const N = new CityMap(newer.json, newer.bin),
    O = new CityMap(older.json, older.bin),
    out = { roads: [], heights: [], houses: [], bars: [], tight: [], crossings: 0 };
  for (const ring of scene) {
    const a = along(older, ring, 0),
      b = along(newer, ring, 0);
    // a street on one side of the line has the same street on the other
    for (const [mine, other, who] of [
      [b, a, 'only in the newer part'],
      [a, b, 'only in the older part'],
    ])
      for (const q of mine) {
        const [x, z] = point(ring, (q[0] + q[1]) / 2);
        // beyond the line a third part may have built, one that is older than this one
        const third = () => [[2, 0], [-2, 0], [0, 2], [0, -2]].every(([i, j]) => N.surface(x + i, z + j) === NEIGHBOUR); // prettier-ignore
        // and a street that the newer part cuts off at the end of its own scene has no other edge to compare
        const cut = q.some((s) => N.wall(...point(ring, s)).d < 1 - SCENE_PAD);
        if (q[1] - q[0] < 1 || (mine === a && (N.wall(x, z).d < 0 || third())) || cut) continue;
        const m = other.reduce(
            (l, o) =>
              Math.abs(o[0] - q[0]) + Math.abs(o[1] - q[1]) < l[0]
                ? [Math.abs(o[0] - q[0]) + Math.abs(o[1] - q[1]), o]
                : l,
            [1e9],
          )[1],
          off = m ? Math.max(Math.abs(m[0] - q[0]), Math.abs(m[1] - q[1])) : 1e9;
        if (mine === b) out.crossings++;
        if (off > 0.05)
          out.roads.push({
            x: Math.round(x),
            z: Math.round(z),
            off: off > 50 ? who : +off.toFixed(2),
            wide: +(q[1] - q[0]).toFixed(1),
          });
      }
    for (let s = 0; ; s += 2) {
      let L = 0;
      for (let i = 0; i < ring.length; i++)
        L += Math.hypot(ring[(i + 1) % ring.length][0] - ring[i][0], ring[(i + 1) % ring.length][1] - ring[i][1]);
      if (s > L) break;
      const [x, z] = point(ring, s),
        k = N.box;
      if (x < k.x0 || z < k.z0 || x > k.x1 || z > k.z1 || N.wall(x, z).d < -85) continue;
      const d = Math.abs(N.height(x, z) - O.height(x, z));
      if (d > 0.02) out.heights.push([Math.round(x), Math.round(z), +d.toFixed(2)]);
    }
  }
  const houses = (m) => m.json.tiles.flatMap((t) => t.b ?? []).map((b) => pairs(b.p)),
    mid = (p) => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length],
    old = houses(older).map((p) => ({ p, c: mid(p) }));
  for (const p of houses(newer)) {
    const c = mid(p);
    if (old.some((o) => inside(o.p, ...c) || inside(p, ...o.c))) out.houses.push(c.map(Math.round));
  }
  for (const b of newer.json.bars) if (O.inPlay(b.x, b.z)) out.bars.push([b.x, b.z]);
  // the barricades of the older part that go. The newer one has to reach well past them, or an edge would stay on the street
  const open = older.json.bars.filter((b) => N.inPlay(b.x, b.z));
  for (const b of open) {
    const { d } = N.wall(b.x, b.z);
    if (d < 10) out.tight.push([b.x, b.z, +d.toFixed(1)]);
  }
  out.open = open;
  // a bridge of the newer part that comes down in the older one is a way across as well, without any barricade
  out.bridges = (newer.json.decks ?? []).flatMap(({ p, half, walk }) => {
    const ends = [[p[0], p[1], p[2], p[3]], [p.at(-2), p.at(-1), p.at(-4), p.at(-3)]], // prettier-ignore
      feet = ends.filter(([x, z]) => ![0, NEIGHBOUR].includes(O.surface(x, z)));
    return walk && feet.length === 1
      ? feet.map(([x, z, i, j]) => ({ x, z, tx: (i - x) / Math.hypot(i - x, j - z), tz: (j - z) / Math.hypot(i - x, j - z), hw: half - walk })) // prettier-ignore
      : [];
  });
  return out;
}
if (import.meta.main) {
  const { makeIndex } = await import('./index.mjs'),
    l = makeIndex(),
    [n, o] = process.argv.slice(2).map((id) => readMap(l.find((a) => a.id === id)));
  console.log(seamOf(n, o));
}
