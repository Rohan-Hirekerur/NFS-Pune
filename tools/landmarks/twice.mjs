// Finds places where two faces of one landmark lie in the same plane, overlap, differ in colour and can be seen. There the graphics chip shows one or the
// other, dot by dot, and the edge between them looks like saw teeth that no smoothing cures. All stations of the metro had it over 300 m2 each (#79).
//   node tools/landmarks/twice.mjs            every kind of landmark, the worst first
//   node tools/landmarks/twice.mjs station,pul   only these
import { readWorld } from '../area/sanity.mjs';
import { makeIndex } from '../area/index.mjs';
import { buildTile } from '../../src/world/city/tile.js';

const NEAR = 0.003, // metres between two faces that count as one plane
  LEAST = 0.02, // square metres
  EYE = 1.2, // nobody looks from lower than this above the ground
  sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  go = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  // directions spread evenly over a ball, and round the horizon
  BALL = Array.from({ length: 40 }, (_, i) => {
    const y = 1 - (2 * i + 1) / 40,
      r = Math.sqrt(1 - y * y);
    return [r * Math.cos(i * 2.39996), y, r * Math.sin(i * 2.39996)];
  }),
  ROUND = Array.from({ length: 8 }, (_, i) => [Math.cos(i * 0.785 + 0.3), 0.02, Math.sin(i * 0.785 + 0.3)]);

const weigh = (q) => q.area * q.diff,
  sum = (l, f) => l.reduce((s, q) => s + f(q), 0);

// all triangles of a model, seen from its middle
function faces(meshes, at) {
  const out = [];
  for (const m of meshes) {
    if (!/^tone/.test(m.mat)) continue;
    for (let k = 0; k < m.i.length; k += 3) {
      const ix = [m.i[k], m.i[k + 1], m.i[k + 2]],
        v = ix.map((q) => [0, 1, 2].map((d) => m.p[q * 3 + d] - at[d])),
        n = cross(sub(v[1], v[0]), sub(v[2], v[0])),
        L = Math.hypot(...n);
      if (L < 1e-7) continue;
      const big = n.reduce((a, x) => (Math.abs(x) > Math.abs(a) ? x : a)),
        up = n.map((x) => (x / L) * Math.sign(big)); // one direction for both sides of a plane
      const lo = [0, 1, 2].map((d) => Math.min(v[0][d], v[1][d], v[2][d])),
        hi = [0, 1, 2].map((d) => Math.max(v[0][d], v[1][d], v[2][d]));
      out.push({
        id: out.length,
        area: L / 2,
        lo,
        hi,
        v,
        n: up,
        o: dot(up, v[0]),
        c: ix.map((q) => [...m.c.slice(q * 4, q * 4 + 4)]),
      });
    }
  }
  return out;
}
// Is there anything within `far` metres of o in the direction r? With all triangles in a tree of boxes
function rays(all) {
  const tree = (l) => {
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (const t of l)
      for (const p of t.v)
        for (let d = 0; d < 3; d++) {
          b[d] = Math.min(b[d], p[d]);
          b[d + 3] = Math.max(b[d + 3], p[d]);
        }
    if (l.length < 9) return { b, l };
    const size = [0, 1, 2].map((d) => b[d + 3] - b[d]),
      d = size.indexOf(Math.max(...size)),
      mid = (t) => t.v[0][d] + t.v[1][d] + t.v[2][d];
    l.sort((p, q) => mid(p) - mid(q));
    return { b, two: [tree(l.slice(0, l.length >> 1)), tree(l.slice(l.length >> 1))] };
  };
  const root = tree([...all]);
  return (o, r, far) => {
    const todo = [root];
    while (todo.length) {
      const q = todo.pop();
      let from = 0,
        to = far;
      for (let d = 0; d < 3 && from <= to; d++) {
        const a = (q.b[d] - o[d]) / r[d],
          b = (q.b[d + 3] - o[d]) / r[d];
        from = Math.max(from, Math.min(a, b));
        to = Math.min(to, Math.max(a, b));
      }
      if (from > to) continue;
      if (q.two) {
        todo.push(...q.two);
        continue;
      }
      for (const { v } of q.l) {
        const e = sub(v[1], v[0]),
          f = sub(v[2], v[0]),
          p = cross(r, f),
          D = dot(e, p);
        if (Math.abs(D) < 1e-9) continue;
        const s = sub(o, v[0]),
          u = dot(s, p) / D,
          w = cross(s, e),
          y = dot(r, w) / D,
          x = dot(f, w) / D;
        if (u >= 0 && y >= 0 && u + y <= 1 && x > 1e-4 && x < far) return true;
      }
    }
    return false;
  };
}
// the colour of a triangle at p, roughly as bright as on the screen
function shown({ v, c }, p) {
  const e = sub(v[1], v[0]),
    f = sub(v[2], v[0]),
    q = sub(p, v[0]),
    [a, b, d, g, h] = [dot(e, e), dot(e, f), dot(f, f), dot(q, e), dot(q, f)],
    D = a * d - b * b,
    u = (d * g - b * h) / D,
    w = (a * h - b * g) / D,
    [x, y, z, l] = [0, 1, 2, 3].map((k) => (c[0][k] * (1 - u - w) + c[1][k] * u + c[2][k] * w) / 255);
  return [x, y, z].map((k) => {
    const s = k * k * (l > 0.002 ? l * 24 : 0.3);
    return s / (1 + s);
  });
}
// the part that two triangles share, looked at along the axis they face most: a polygon
function shared(a, b, U, V) {
  const q = b.v.map((p) => [p[U], p[V]]),
    side = ([p, r], [s, t], [x, y]) => (s - p) * (y - r) - (t - r) * (x - p),
    way = Math.sign(side(...q));
  let poly = a.v.map((p) => [p[U], p[V]]);
  for (let e = 0; e < 3; e++) {
    const f = (p) => way * side(q[e], q[(e + 1) % 3], p);
    poly = poly.flatMap((p, k) => {
      const r = poly[(k + 1) % poly.length],
        [x, y] = [f(p), f(r)],
        cut = x * y < 0 ? [[0, 1].map((d) => p[d] + ((r[d] - p[d]) * x) / (x - y))] : [];
      return x >= 0 ? [p, ...cut] : cut;
    });
  }
  return poly;
}

// meshes: what buildTile gives for one landmark that stands at (x, z). ground(x, z): height there. -> [{ area, diff, x, y, z }], the worst first.
// enough: when all of them together weigh less, it is not worked out which of them can be seen, and the answer is empty
export function twice(meshes, { x, z }, ground, enough = 0) {
  const all = faces(meshes, [x, 0, z]),
    planes = new Map(),
    seen = new Set(),
    out = [];
  let hit;
  for (const t of all) {
    if (t.area < LEAST) continue;
    const keys = new Set();
    for (const e of [-0.004, 0.004])
      for (const f of [-0.004, 0.004])
        for (const g of [-0.004, 0.004]) keys.add([t.n[0] + e, t.n[1] + f, t.n[2] + g].map((k) => Math.round(k * 25)).join()); // prettier-ignore
    for (const k of keys) (planes.get(k) ?? planes.set(k, []).get(k)).push(t);
  }
  // Can one look at p from the side s points to? A view from below counts when somebody can stand there, and not inside a closed room
  const free = (p, s) => {
    hit ??= rays(all);
    const o = go(p, s, 0.005);
    return BALL.filter((r) => {
      if (dot(r, s) < 0.1) return false;
      if (r[1] > -0.03) return !hit(o, r, 60);
      const h = o[1] - ground(o[0] + x, o[2] + z) - EYE,
        far = Math.min(60, h / -r[1]);
      return h > 0.05 && !hit(o, r, far) && ROUND.filter((q) => !hit(go(o, r, far - 0.01), q, 25)).length > 1;
    }).length;
  };
  for (const l of planes.values()) {
    l.sort((a, b) => a.o - b.o);
    for (let i = 0; i < l.length; i++)
      for (let j = i + 1; j < l.length && l[j].o - l[i].o < 0.02; j++) {
        const a = l[i],
          b = l[j];
        if (a.lo[0] > b.hi[0] + NEAR || b.lo[0] > a.hi[0] + NEAR || a.lo[1] > b.hi[1] + NEAR || b.lo[1] > a.hi[1] + NEAR || a.lo[2] > b.hi[2] + NEAR || b.lo[2] > a.hi[2] + NEAR) continue; // prettier-ignore
        const key = Math.min(a.id, b.id) * 1e6 + Math.max(a.id, b.id);
        if (dot(a.n, b.n) < 0.9999 || seen.has(key)) continue;
        seen.add(key);
        const size = a.n.map(Math.abs),
          D = size.indexOf(Math.max(...size)),
          [U, V] = [(D + 1) % 3, (D + 2) % 3],
          poly = shared(a, b, U, V);
        if (poly.length < 3) continue;
        const next = (k) => poly[(k + 1) % poly.length],
          area = Math.abs(poly.reduce((s, p, k) => s + p[0] * next(k)[1] - p[1] * next(k)[0], 0)) / 2 / size[D];
        if (area < LEAST) continue;
        const mid = [0, 1].map((d) => poly.reduce((s, p) => s + p[d], 0) / poly.length),
          on = (t) => {
            const p = [];
            p[U] = mid[0];
            p[V] = mid[1];
            p[D] = (t.o - t.n[U] * mid[0] - t.n[V] * mid[1]) / t.n[D];
            return p;
          },
          [p, q] = [on(a), on(b)];
        if (Math.abs(dot(sub(p, q), a.n)) > NEAR) continue;
        const other = shown(b, q),
          diff = Math.max(...shown(a, p).map((k, d) => Math.abs(k - other[d])));
        if (diff < 0.03) continue; // nobody sees that
        out.push({ area, diff, x: p[0] + x, y: p[1], z: p[2] + z, p, n: a.n });
      }
  }
  out.sort((a, b) => weigh(b) - weigh(a));
  let left = sum(out, weigh),
    sure = 0;
  const visible = [];
  for (const { p, n, ...q } of out) {
    if (sure + left < enough) return [];
    left -= weigh(q);
    if (free(p, n) + free(p, n.map((k) => -k)) < 2) continue; // prettier-ignore
    visible.push(q);
    sure += weigh(q);
  }
  return visible;
}

// Each kind of landmark, where it is worst: { kind, weight, area, worst: { area, diff, x, y, z }, id }. weight: square metres times difference in colour
export function look(only, enough) {
  const kinds = new Map(),
    none = [0, 0];
  for (const { id } of makeIndex()) {
    const w = readWorld(id),
      { json } = w,
      size = json.tile;
    for (const l of json.landmarks) {
      const kind = l.look ? `${l.k}:${l.look}` : l.k;
      if (only && !only.some((k) => kind.startsWith(k))) continue;
      const i = Math.floor((l.x - json.box.x0) / size),
        j = Math.floor((l.z - json.box.z0) / size),
        tile = { i, j, x: json.box.x0 + i * size, z: json.box.z0 + j * size, kerb: none, mark: none, b: [] };
      for (const k of ['lamp', 'tree', 'prop', 'wall', 'sig', 'misc']) tile[k] = [];
      tile.g = [0, 1, 2].map(() => ({ v: none, i: none, t: none }));
      const { meshes } = buildTile({ ...json, landmarks: [l], bars: [], signals: [] }, w.bin, tile, w.ground),
        found = twice(meshes, l, (x, z) => w.ground.y(x, z), enough),
        weight = sum(found, weigh),
        area = sum(found, (q) => q.area);
      if (weight >= (kinds.get(kind)?.weight ?? 0)) kinds.set(kind, { kind, weight, area, worst: found[0], id });
    }
  }
  return [...kinds.values()].sort((a, b) => b.weight - a.weight);
}

if (process.argv[1] === import.meta.filename)
  for (const { kind, weight, area, worst: q, id } of look(process.argv[2]?.split(',')))
    if (q)
      console.log(
        `${kind.padEnd(18)} ${weight.toFixed(2)}  ${area.toFixed(1)} m2, the worst ${q.area.toFixed(2)} m2 at x ${q.x.toFixed(1)} y ${q.y.toFixed(1)} z ${q.z.toFixed(1)} in ${id}`,
      );
