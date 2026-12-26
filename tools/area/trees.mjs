// Keeps the crowns of trees out of flyovers and the metro. Where a tree may stand was once asked of its trunk alone, and a rain tree reaches up to 19 m to every side. Which kind of tree it is comes from species.js.
import { Deck } from '../../src/game/deck.js';
import { SHAPES, makeTree } from '../../src/world/city/tree-shape.js';
import { treeAt } from '../../src/world/city/species.js';
const MARGIN = 0.6, // metres free beside a deck
  HEAD = 6.5, // and above the foot of a ramp, where a crown may hang over the road as it does over every street
  PALM = { r: 4.6, high: 13 }; // the model of the palm, at size 1
// every half metre of a shape that has wood or leaves in it
const points = SHAPES.map((_, i) => {
  const t = makeTree(i),
    seen = new Map();
  for (const g of [t.leaf, t.wood]) {
    const p = g.attributes.position.array;
    for (let j = 0; j < p.length; j += 3) {
      const q = [p[j], p[j + 1], p[j + 2]].map((c) => Math.round(c * 2) / 2);
      seen.set(q.join(), q);
    }
  }
  return [...seen.values()];
});
// spans: { box: [x0, z0, x1, z1], at(x, z, ground) -> { y, low, high } or null }: nothing may hang between y - low and y + high. decks: as in the map
export const overDecks = (decks, margin = MARGIN) =>
  decks.map((q) => {
    const d = new Deck({ ...q, half: q.half + margin });
    return {
      box: d.box,
      at(x, z, ground) {
        const s = d.at(x, z);
        return s && { y: s.y, low: 0.9 + margin, high: s.y - ground < 2.5 ? HEAD - MARGIN + margin : 99 };
      },
    };
  });
// a footbridge (`half`, and `up` for its height in the middle): over the river its strings hang above it, at its feet a crown may
export const overWalks = (models, margin = MARGIN) =>
  models.map(({ p, half, up }) => {
    const flat = Array(p.length / 2).fill(0),
      d = new Deck({ p, half: half + margin, top: flat, tilt: flat });
    return {
      box: d.box,
      at(x, z, ground) {
        if (!d.at(x, z)) return null;
        const y = Math.max(up, ground);
        return y - ground < 3 ? { y, low: y - ground + 1, high: HEAD } : { y, low: 1.6, high: 99 };
      },
    };
  });
// where a piece has no height of its own, it follows the ground, as in landmarks.js
export const overMetro = (pieces, height, margin = MARGIN) =>
  pieces.map(({ p, top: own }) => {
    const xs = p.filter((_, i) => i % 2 === 0),
      zs = p.filter((_, i) => i % 2),
      top = own ?? xs.map((x, i) => Math.max(5.2, height(x, zs[i]) + 11.5));
    return {
      box: [Math.min(...xs) - 5, Math.min(...zs) - 5, Math.max(...xs) + 5, Math.max(...zs) + 5],
      at(x, z) {
        for (let i = 2; i < p.length; i += 2) {
          const [ax, az] = [p[i - 2], p[i - 1]],
            [bx, bz] = [p[i] - ax, p[i + 1] - az],
            l = bx * bx + bz * bz || 1,
            u = ((x - ax) * bx + (z - az) * bz) / l;
          if (u < 0 || u > 1 || Math.abs((z - az) * bx - (x - ax) * bz) / Math.sqrt(l) > 4.4 + margin) continue;
          const y = top[i / 2 - 1] + (top[i / 2] - top[i / 2 - 1]) * u;
          return { y, low: 1.8 + margin, high: 4.9 + margin }; // the viaduct, and a train on it
        }
        return null;
      },
    };
  });
// Does the tree v at (x, z), standing at height y, reach into one of them?
export function reaches(spans, x, y, z, v, kind = 0) {
  const R = 24,
    near = spans.filter(({ box: b }) => x > b[0] - R && x < b[2] + R && z > b[1] - R && z < b[3] + R),
    hit = (X, Y, Z) =>
      near.some((s) => {
        const q = s.at(X, Z, y);
        return q && Y > q.y - q.low && Y < q.y + q.high;
      });
  if (!near.length) return false;
  if (kind === 1) {
    const s = 0.8 + v * 0.4;
    for (let a = 0; a < 12; a++)
      for (const r of [0, PALM.r * 0.5, PALM.r])
        for (let h = r ? 5 : 0; h <= PALM.high; h++)
          if (hit(x + Math.cos(a * 0.5236) * r * s, y + h * s, z + Math.sin(a * 0.5236) * r * s)) return true;
    return false;
  }
  const { shape, turn, size, high } = treeAt(x, z, v),
    c = Math.cos(turn) * size,
    n = Math.sin(turn) * size;
  return points[shape].some(([a, b, d]) => hit(x + a * c + d * n, y + b * high, z - a * n + d * c));
}
// The trees [x, z, kind, v] of the map, with those that reach in turned or swapped until they do not, or a palm in their place, or none. ground(x, z): height
export function prune(trees, spans, ground) {
  const said = { turned: 0, palms: 0, gone: 0 },
    r2 = (q) => Math.round(q * 100) / 100, // as the map keeps it
    out = trees.flatMap(([x, z, kind, v0]) => {
      const y = ground(x, z) + 0.15,
        v = r2(v0),
        ok = (u, k) => !reaches(spans, x, y, z, u, k);
      if (ok(v, kind)) return [[x, z, kind, v0]];
      for (let i = 1; i < 100 && kind === 0; i++) {
        const u = r2((v + i * 0.37) % 1);
        if (u < 1 && ok(u, 0)) return (said.turned++, [[x, z, 0, u]]);
      }
      for (const u of [v, 0.5, 0]) if (ok(u, 1)) return (said.palms++, [[x, z, 1, u]]);
      said.gone++;
      return [];
    });
  return { trees: out, said };
}
