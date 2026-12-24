// Tyres, brake discs and calipers for all cars, and the file they go into, used by build-retro.mjs, build-maval.mjs and strip-car.mjs. No textures: every ring, groove, letter and hole is a shape.
// Everything is made in the space of a wheel, axle along z with the outside at +z, and `frame(p, n)` puts it where it belongs.
import fs from 'node:fs';
import earcut from 'earcut';
const TURN = Math.PI * 2;
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len = (a) => Math.hypot(...a),
  unit = (a) => {
    const l = len(a) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
  lerp = (a, b, t) => a + (b - a) * t,
  mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
export const rev = (l) => [...l].reverse();
// where to cut a..b into n equal strips
export const ribs = (a, b, n) => Array.from({ length: n - 1 }, (_, i) => lerp(a, b, (i + 1) / n));
// splits triangles at a list of parallel cuts along f; returns [triangle, strip number]
export const strips = (T, f, cuts) => {
  let L = T.map((t) => [t, 0]);
  for (const [i, c] of cuts.entries())
    L = L.flatMap(([t, s]) => {
      if (s < i) return [[t, s]];
      const d = t.map((v) => f(v.p) - c);
      if (d.every((v) => v <= 1e-7)) return [[t, s]];
      if (d.every((v) => v >= -1e-7)) return [[t, i + 1]];
      const lo = [],
        hi = [];
      for (let k = 0; k < 3; k++) {
        const n = (k + 1) % 3,
          a = t[k],
          b = t[n];
        (d[k] <= 0 ? lo : hi).push(a);
        if (d[k] * d[n] < 0) {
          const w = d[k] / (d[k] - d[n]),
            m = { p: mix(a.p, b.p, w), n: unit(mix(a.n, b.n, w)) };
          lo.push(m);
          hi.push(m);
        }
      }
      const fan = (q, s) => q.slice(2).map((_, k) => [[q[0], q[k + 1], q[k + 2]], s]);
      return [...fan(lo, i), ...fan(hi, i + 1)];
    });
  return L;
};
// Gathers triangles by part of the car and material, and stores a corner only once
export function collector() {
  const out = new Map(),
    part = (node, mat) => {
      const k = `${node}|${mat}`;
      if (!out.has(k)) out.set(k, { node, mat, V: [], I: [], ids: new Map() });
      return out.get(k);
    };
  const vert = (g, p, n, c, uv) => {
    const k = [
      ...p.map((v) => Math.round(v * 2e4)),
      ...n.map((v) => Math.round(v * 400)),
      ...(c ?? []).map((v) => Math.round(v * 200)),
      ...(uv ?? []),
    ].join();
    let i = g.ids.get(k);
    if (i === undefined) {
      i = g.V.length;
      g.ids.set(k, i);
      g.V.push({ p, n, c, uv });
    }
    return i;
  };
  const tri = (g, a, b, c) => {
    for (const v of [a, b, c])
      if (!v.p.every(Number.isFinite) || !v.n.every(Number.isFinite))
        throw new Error(`bad vertex in ${g.node} ${g.mat}`);
    const i = [a, b, c].map((v) => vert(g, v.p, v.n, v.c, v.uv));
    if (i[0] !== i[1] && i[1] !== i[2] && i[0] !== i[2]) g.I.push(...i);
  };
  return { out, part, tri };
}

// tri(g, a, b, c) takes the triangles; a, b, c are { p, n, c }: place, normal, colour
export function carParts(tri) {
  const lathe = (g, prof, seg, frame, { c, cr = 0.75, a0 = 0, a1 = TURN } = {}) => {
    // prof: [[radius, along axis], ...]; the outside is on the right of the drawing direction, so rev() turns a profile round
    const S = prof.slice(1).map((p, i) => unit([p[1] - prof[i][1], prof[i][0] - p[0], 0])),
      N = (i, k) => {
        const s = S[i],
          o = S[i + (k ? 1 : -1)];
        return o && dot(s, o) > cr ? unit(add(s, o)) : s;
      },
      V = ([r, z], n, a) =>
        frame([r * Math.cos(a), r * Math.sin(a), z], [n[0] * Math.cos(a), n[0] * Math.sin(a), n[1]]);
    for (let i = 0; i < S.length; i++)
      for (let k = 0; k < seg; k++) {
        const u = lerp(a0, a1, k / seg),
          v = lerp(a0, a1, (k + 1) / seg),
          n0 = N(i, 0),
          n1 = N(i, 1),
          q = [V(prof[i], n0, u), V(prof[i + 1], n1, u), V(prof[i + 1], n1, v), V(prof[i], n0, v)];
        if (c)
          q.forEach(
            (w, j) =>
              (w.c = typeof c === 'function' ? c(prof[i + (j === 1 || j === 2 ? 1 : 0)], j > 1 ? k + 1 : k, k) : c),
          );
        if (prof[i + 1][0] > 1e-6) tri(g, q[0], q[2], q[1]);
        if (prof[i][0] > 1e-6) tri(g, q[0], q[3], q[2]);
      }
  };
  // A flat face that looks towards `to`, whichever way round its corners are given. ns: normals of the corners, if it is part of something round
  const face = (g, frame, pts, to, c, ns) => {
    let n = [0, 0, 0];
    for (let i = 1; i < pts.length - 1; i++) n = add(n, cross(sub(pts[i], pts[0]), sub(pts[i + 1], pts[0])));
    const turned = dot(n, to) < 0,
      m = unit(turned ? n.map((v) => -v) : n),
      L = pts.map((p, i) => ({ ...frame(p, ns?.[i] ?? m), c: Array.isArray(c?.[0]) ? c[i] : c }));
    if (turned) L.reverse();
    for (let i = 1; i < L.length - 1; i++) tri(g, L[0], L[i], L[i + 1]);
  };
  const polar = (r, a, z) => [r * Math.cos(a), r * Math.sin(a), z],
    grey = (k) => [k, k, k, 1];

  // One ring of rubber blocks with a cut between each two. P: [[radius, along axis, depth of the cut], ...] from one side to the other; the depth is 0 at both ends, so nothing stays open
  const blocks = (g, frame, P, count, { cut = 0.16, slant = 0, top, low }) => {
    const pitch = TURN / count,
      S = P.slice(1).map((p, i) => unit([p[1] - P[i][1], P[i][0] - p[0], 0])),
      out = S[0][0] < 0 ? -1 : 1,
      N = P.map((_, i) => unit(add(S[i - 1] ?? S[i], S[i] ?? S[i - 1])).map((v) => v * out)),
      at = (i, a, d) => polar(P[i][0] - N[i][0] * d, a + slant * (P[i][1] - P[0][1]), P[i][1] - N[i][1] * d),
      nm = (i, a) => polar(N[i][0], a + slant * (P[i][1] - P[0][1]), N[i][1]);
    for (let k = 0; k < count; k++) {
      const a = k * pitch,
        b = a + pitch * (1 - cut),
        e = a + pitch,
        m = (b + e) / 2,
        along = polar(1, m + Math.PI / 2, 0);
      for (let i = 0; i < P.length - 1; i++) {
        const j = i + 1,
          [c0, c1] = [top(i), top(j)],
          [d0, d1] = [P[i][2], P[j][2]];
        face(g, frame, [at(i, a, 0), at(j, a, 0), at(j, b, 0), at(i, b, 0)], nm(i, a), [c0, c1, c1, c0], [nm(i, a), nm(j, a), nm(j, b), nm(i, b)]); // prettier-ignore
        // both walls of the cut meet at its bottom
        const [l0, l1] = [d0 ? low : c0, d1 ? low : c1];
        face(g, frame, [at(i, b, 0), at(j, b, 0), at(j, m, d1), at(i, m, d0)], add(along, nm(i, m)), [c0, c1, l1, l0].map((c, n) => (n < 2 ? c.map((v, x) => (x < 3 ? v * 0.5 : v)) : c))); // prettier-ignore
        face(g, frame, [at(i, e, 0), at(j, e, 0), at(j, m, d1), at(i, m, d0)], add(nm(i, m), along, -1), [c0, c1, l1, l0].map((c, n) => (n < 2 ? c.map((v, x) => (x < 3 ? v * 0.5 : v)) : c))); // prettier-ignore
      }
    }
  };

  // Letters as strokes on a grid 4 wide and 6 high
  const FONT = {
    D: [[0, 0, 0, 6, 2.6, 6, 4, 4.6, 4, 1.4, 2.6, 0, 0, 0]],
    E: [[4, 0, 0, 0, 0, 6, 4, 6], [0, 3, 3.2, 3]],
    G: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0, 3, 0, 4, 1, 4, 3, 2.4, 3]],
    N: [[0, 0, 0, 6, 4, 0, 4, 6]],
    O: [[1, 0, 0, 1, 0, 5, 1, 6, 3, 6, 4, 5, 4, 1, 3, 0, 1, 0]],
    P: [[0, 0, 0, 6, 3, 6, 4, 5, 4, 3.8, 3, 2.8, 0, 2.8]],
    R: [[0, 0, 0, 6, 3, 6, 4, 5, 4, 3.8, 3, 2.8, 0, 2.8], [2, 2.8, 4, 0]],
    U: [[0, 6, 0, 1, 1, 0, 3, 0, 4, 1, 4, 6]],
    0: [[1, 0, 0, 1, 0, 5, 1, 6, 3, 6, 4, 5, 4, 1, 3, 0, 1, 0]],
    1: [[1, 5, 2, 6, 2, 0]],
    2: [[0, 5, 1, 6, 3, 6, 4, 5, 4, 4, 0, 0, 4, 0]],
    3: [[0, 6, 4, 6, 2, 3.6, 3, 3.6, 4, 2.6, 4, 1, 3, 0, 1, 0, 0, 1]],
    4: [[3, 0, 3, 6, 0, 2, 4, 2]],
    5: [[4, 6, 0, 6, 0, 3.4, 3, 3.4, 4, 2.6, 4, 1, 3, 0, 0, 0]],
    6: [[4, 6, 2, 6, 0, 4, 0, 1, 1, 0, 3, 0, 4, 1, 4, 2.4, 3, 3.4, 0, 3.4]],
    7: [[0, 6, 4, 6, 1.4, 0]],
    '/': [[0, 0, 4, 6]],
  }; // prettier-ignore
  // Raised lettering round the side wall. mid: its angle, r: radius of the baseline, z(r): the side wall there
  const letters = (g, frame, text, { mid, r, size, z, c, bold = 0.95 }) => {
    const k = size / 6,
      step = (5.8 * k) / (r + size / 2),
      w = bold * k * 0.5;
    [...text].forEach((ch, i) => {
      const a = mid - (i - (text.length - 1) / 2) * step;
      for (const line of ch === ' ' ? [] : FONT[ch])
        for (let q = 0; q < line.length - 2; q += 2) {
          const [x0, y0, x1, y1] = line.slice(q, q + 4),
            l = Math.hypot(x1 - x0, y1 - y0),
            dx = ((x1 - x0) / l) * w,
            dy = ((y1 - y0) / l) * w,
            on = (x, y) => {
              const R = r + y;
              return polar(R, a - (x - 2 * k) / (r + size / 2), z(R));
            },
            X0 = x0 * k - dx,
            Y0 = y0 * k - dy,
            X1 = x1 * k + dx,
            Y1 = y1 * k + dy;
          face(g, frame, [on(X0 - dy, Y0 + dx), on(X0 + dy, Y0 - dx), on(X1 + dy, Y1 - dx), on(X1 - dy, Y1 + dx)], [0, 0, 1], c); // prettier-ignore
        }
    });
  };

  // R: radius, q: radius of the rim, h: half the width. text: [[words, angle], ...]
  const tyre = (side, tread, frame, { R, q, h, seg = 72, pitches = 44, text = [], size = 0.0135 }) => {
    const H = R - q,
      bow = (r) => {
        const t = (r - q) / H;
        return h - (t < 0.45 ? 0.011 : 0.0125) * ((t - 0.45) / 0.55) ** 2;
      },
      edge = R - 0.017, // where the side wall ends and the shoulder begins
      wall = [
        [q - 0.004, h - 0.0165],
        [q + 0.002, h - 0.0085],
        [q + 0.007, bow(q + 0.007) - 0.0015],
        // a rib that keeps the kerb away from the rim
        [q + 0.0085, bow(q + 0.0085) + 0.0016],
        [q + 0.0125, bow(q + 0.0125) + 0.0016],
        [q + 0.0145, bow(q + 0.0145) - 0.0008],
        [q + 0.02, bow(q + 0.02) - 0.0008],
        // the raised band that carries the words
        [q + 0.0212, bow(q + 0.0212) + 0.0006],
        [lerp(q + 0.0212, edge - 0.0075, 0.5), bow(lerp(q + 0.0212, edge - 0.0075, 0.5)) + 0.0006],
        [edge - 0.0075, bow(edge - 0.0075) + 0.0006],
        [edge - 0.0062, bow(edge - 0.0062) - 0.0008],
        [edge - 0.0028, bow(edge - 0.0028) - 0.0008],
        [edge - 0.0016, bow(edge)],
        [edge + 0.0015, bow(edge) - 0.0012], // a little under the shoulder, so no gap can open
      ];
    // recesses hold dirt and shadow, raised rings are rubbed a little lighter
    const dark = wall.map((_, i) => [1, 0.8, 0.5, 1.25, 1.25, 0.55, 0.6, 1.05, 1.05, 1.05, 0.55, 0.6, 1.2, 1.05][i]),
      tone = (p) => grey(dark[wall.findIndex((w) => w[0] === p[0])] ?? 1);
    lathe(side, rev(wall), seg, frame, { c: tone, cr: 0.85 });
    lathe(side, [wall[0], wall[2], wall[7], wall[9], wall[13]].map(([r, z]) => [r, -z]), pitches, frame, { c: grey(0.8) }); // prettier-ignore
    const base = q + 0.0212 + (edge - 0.0287 - q - size) / 2;
    for (const [words, mid] of text)
      letters(side, frame, words, { mid, r: base, size, z: (r) => bow(r) + 0.0014, c: grey(2.1) });
    // tread: four grooves all the way round, three ribs between them, blocks with cuts on both shoulders
    const GROOVE = [0.155, 0.44].flatMap((t) => [t, -t]).map((t) => t * h * 1.28),
      half = 0.0052,
      deep = 0.0072,
      Z = [...GROOVE].sort((a, b) => a - b),
      ground = (z) => R - 0.0022 * (Math.abs(z) / h) ** 2;
    for (const z of Z)
      lathe(
        tread,
        [
          [ground(z - half), z - half],
          [R - deep, z - half * 0.62],
          [R - deep, z + half * 0.62],
          [ground(z + half), z + half],
        ],
        pitches,
        frame,
        { cr: 0.99, c: (p) => grey(p[0] < R - 0.004 ? 0.22 : 0.6) },
      );
    const cut = { low: grey(0.2), top: () => grey(1) };
    for (let i = 0; i < 3; i++) {
      const a = Z[i] + half,
        b = Z[i + 1] - half,
        m = (a + b) / 2;
      blocks(tread, frame, [[ground(a), a, 0], [ground(m), m, 0.0042], [ground(b), b, 0]], pitches, { ...cut, cut: 0.11, slant: i === 1 ? 5 : -5 }); // prettier-ignore
    }
    for (const s of [1, -1]) {
      const z0 = Z[3] + half;
      blocks(
        tread,
        frame,
        [
          [ground(z0), z0 * s, 0],
          [ground(h - 0.03), (h - 0.03) * s, 0.0058],
          [R - 0.0052, (h - 0.0135) * s, 0.005],
          [edge, bow(edge) * s, 0],
        ],
        pitches,
        { ...cut, cut: 0.17, slant: -3 * s, top: (i) => grey([1, 1, 1.25, 1.35][i]) },
      );
    }
  };

  // An aired disc: two plates with vanes between them, drilled through. r0..r1: the ring the pads press on, z0..z1: along the axle
  const disc = (g, frame, { r0, r1, z0, z1, sectors = 16, hat = 0.06, top = 0.012 }) => {
    const T = z1 - z0,
      plate = T * 0.33,
      A = TURN / sectors,
      hole = r1 * 0.021,
      sides = 5,
      worn = (r) => grey(r > r1 - 0.0035 ? 0.55 : r < r0 + 0.004 ? 0.5 : 1);
    for (let k = 0; k < sectors; k++) {
      const a0 = k * A,
        holes = [0.24, 0.5, 0.76].map((t, i) => {
          const r = lerp(r0, r1, t),
            a = a0 + A * (0.27 + 0.23 * i);
          return Array.from({ length: sides }, (_, n) => {
            const w = (n / sides) * TURN;
            return [r * Math.cos(a) + hole * Math.cos(w), r * Math.sin(a) + hole * Math.sin(w)];
          });
        }),
        rim = [];
      for (let i = 0; i <= 4; i++) rim.push([r1, a0 + (A * i) / 4]);
      for (let i = 4; i >= 0; i--) rim.push([r0, a0 + (A * i) / 4]);
      const flat = rim.map(([r, a]) => [r * Math.cos(a), r * Math.sin(a)]),
        pts = [...flat, ...holes.flat()],
        ids = earcut(pts.flat(), holes.map((_, i) => flat.length + i * sides)); // prettier-ignore
      for (let i = 0; i < ids.length; i += 3) face(g, frame, [0, 1, 2].map((n) => [...pts[ids[i + n]], z1]), [0, 0, 1], grey(1)); // prettier-ignore
      for (const H of holes)
        H.forEach(([x, y], n) => {
          const [X, Y] = H[(n + 1) % sides],
            m = H.reduce((s, p) => [s[0] + p[0] / sides, s[1] + p[1] / sides], [0, 0]);
          face(g, frame, [[x, y, z1], [X, Y, z1], [X, Y, z1 - plate], [x, y, z1 - plate]], [m[0] - x, m[1] - y, 0], grey(0.22)); // prettier-ignore
        });
      for (const t of [0.25, 0.75]) {
        const a = a0 + A * t;
        face(g, frame, [polar(r1 - 0.0004, a - 0.02, z0 + plate), polar(r1 - 0.0004, a + 0.02, z0 + plate), polar(r1 - 0.0004, a + 0.02, z1 - plate), polar(r1 - 0.0004, a - 0.02, z1 - plate)], polar(1, a, 0), grey(0.4)); // prettier-ignore
      }
    }
    const seg = sectors * 4;
    lathe(g, rev([[r1, z1], [r1, z1 - plate], [r1 - 0.012, z1 - plate]]), seg, frame, { cr: 0.99, c: (p) => grey(p[0] < r1 ? 0.08 : 0.9) }); // prettier-ignore
    lathe(g, rev([[r1 - 0.012, z0 + plate], [r1, z0 + plate], [r1, z0]]), seg, frame, { cr: 0.99, c: (p) => grey(p[0] < r1 ? 0.08 : 0.9) }); // prettier-ignore
    lathe(
      g,
      rev([
        [r0 - 0.004, z1 - plate],
        [r1 - 0.011, z1 - plate],
      ]),
      sectors * 2,
      frame,
      { c: grey(0.05) },
    ); // what is seen through the holes
    // the bell in the middle, and the step down to the ring
    lathe(g, rev([[0.02, z1 + top], [hat - 0.004, z1 + top], [hat, z1 + top - 0.004], [hat + 0.001, z1 - 0.003], [r0, z1 - 0.003], [r0, z1]]), 36, frame, { cr: 0.9, c: (p) => (p[0] < r0 ? grey(0.32) : worn(p[0])) }); // prettier-ignore
  };

  // A four-piston caliper round the edge of the disc. a: the angle it sits at. It is one closed shape with rounded edges, two lids and the screws that hold its halves together.
  const caliper = (g, frame, { a, r0, r1, z0, z1, wide = 0.44 }) => {
    const n = 12,
      E = 0.006,
      steel = [1.05, 22, 22, 1],
      ring = (t) => {
        // narrower towards both ends
        const s = Math.max(0, Math.abs(t * 2 - 1) - 0.62) / 0.38,
          lo = r0 + s * s * 0.012,
          hi = r1 - s * s * 0.012,
          out = z1 - s * s * 0.004,
          w = a + (t * 2 - 1) * wide;
        return [[lo, z0], [lo, out - E], [lo + E, out], [hi - E * 1.3, out], [hi, out - E * 1.3], [hi, z0]].map(([r, z]) => polar(r, w, z)); // prettier-ignore
      };
    for (let i = 0; i < n; i++) {
      const A = ring(i / n),
        B = ring((i + 1) / n),
        w = a + (((i + 0.5) / n) * 2 - 1) * wide,
        to = [polar(-1, w, 0), polar(-1, w, 1), [0, 0, 1], polar(1, w, 1), polar(1, w, 0)];
      for (let j = 0; j < 5; j++) face(g, frame, [A[j], B[j], B[j + 1], A[j + 1]], to[j], grey(j === 1 || j === 3 ? 1.25 : 1)); // prettier-ignore
    }
    for (const e of [0, 1]) face(g, frame, ring(e), polar(1, a + (e * 2 - 1) * (wide + Math.PI / 2), 0), grey(0.7));
    const lid = (r, w, size, high, c, seg) => {
      const m = polar(r, w, z1 - 0.0005);
      lathe(g, rev([[0, high], [size * 0.8, high], [size, high * 0.55], [size, 0]]), seg, (p, k) => frame(add(p, m), k), { c, cr: 0.8 }); // prettier-ignore
    };
    const mid = (r0 + r1) / 2 - 0.001,
      big = (r1 - r0) * 0.29;
    for (const s of [-1, 1]) {
      lid(mid, a + s * wide * 0.4, big, 0.0032, grey(1.15), 18);
      lid(mid, a + s * wide * 0.4, big * 0.5, 0.0045, grey(0.75), 12);
      lid(r1 - 0.0125, a + s * wide * 0.72, 0.0042, 0.004, steel, 6);
      lid(r0 + 0.0125, a + s * wide * 0.72, 0.0042, 0.004, steel, 6);
    }
    // a slot between the halves, where the pads are taken out
    face(g, frame, [polar(r1 - 0.004, a - 0.045, z1 + 0.0006), polar(r1 - 0.004, a + 0.045, z1 + 0.0006), polar(mid - 0.012, a + 0.055, z1 + 0.0006), polar(mid - 0.012, a - 0.055, z1 + 0.0006)], [0, 0, 1], grey(0.12)); // prettier-ignore
  };

  // A wheel nut or bolt head: six sides, a rounded top, a dark socket
  const nut = (g, frame, at, { size, high, socket = 0.5, c = grey(1) }) => {
    const F = (p, n) => frame(add(p, at), n);
    lathe(
      g,
      rev([
        [size * socket, high],
        [size * 0.86, high],
        [size, high * 0.82],
        [size, 0],
      ]),
      6,
      F,
      { cr: 0.95, c },
    );
    if (socket) lathe(g, rev([[0, high * 0.45], [size * socket, high * 0.45], [size * socket, high]]), 6, F, { cr: 0.9, c: grey(0.12) }); // prettier-ignore
  };
  // A lamp with depth: the outside as clear or coloured glass, and behind it a chamber for every cell with walls and a back that shines.
  // cells: triangles with their cell and rib, [[triangle, cell, rib], ...]. look(cell) gives { cover, mat, back(p, rib), wall }, or nothing for a bar between two cells
  const chambers = (part, cells, inward, depth, look) => {
    const shift = (p) => add(p, inward, depth),
      key = (p) => p.map((v) => Math.round(v * 2e4)).join(),
      by = new Map();
    for (const [t, cell, rib] of cells) {
      const l = look(cell);
      if (!l) {
        tri(part('Trim'), ...t);
        continue;
      }
      tri(part(l.cover), ...t);
      tri(part(l.mat), ...t.map((v) => ({ p: shift(v.p), n: v.n, c: l.back(v.p, rib) })));
      if (!by.has(cell)) by.set(cell, { l, edges: new Map(), mid: [0, 0, 0], n: 0 });
      const c = by.get(cell);
      for (let k = 0; k < 3; k++) {
        const a = t[k].p,
          b = t[(k + 1) % 3].p,
          [x, y] = [key(a), key(b)];
        c.mid = add(c.mid, a);
        c.n++;
        if (!c.edges.delete(y + x)) c.edges.set(x + y, [a, b]);
      }
    }
    for (const { l, edges, mid, n } of by.values())
      for (const [a, b] of edges.values()) {
        const to = sub(
          mid.map((v) => v / n),
          mix(a, b, 0.5),
        );
        face(part(l.mat), (p, q) => ({ p, n: q }), [a, b, shift(b), shift(a)], to, l.wall);
      }
  };
  return { lathe, facet: face, tyre, disc, caliper, nut, chambers, polar, grey };
}

// Writes the parts of a collector as a .glb. Parts called Body stand still; Wheel and Wheel/BrakePad are kept once and hung up four times.
// wheels: { WheelFrontL: { p: centre, s: 1 on the right, -1 on the left, where it is turned round } }. down: how far the body is lowered over its wheels
export function writeCar(file, out, wheels, { tool, down = 0 }) {
  const chunks = [],
    views = [],
    acc = [],
    mats = [],
    meshes = [],
    kids = new Map(),
    count = {};
  let off = 0,
    tris = 0;
  const put = (a, type, extra) => {
    const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength),
      pad = Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]);
    views.push({ buffer: 0, byteOffset: off, byteLength: b.length });
    chunks.push(pad);
    off += pad.length;
    acc.push({
      bufferView: views.length - 1,
      componentType: a instanceof Float32Array ? 5126 : a instanceof Uint16Array ? 5123 : 5125,
      count: a.length / { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[type],
      type,
      ...extra,
    });
    return acc.length - 1;
  };
  for (const g of out.values()) {
    const n = g.V.length,
      P = new Float32Array(n * 3),
      N = new Float32Array(n * 3);
    if (!g.I.length) continue;
    const y = g.node === 'Body' ? -down : 0;
    g.V.forEach((v, i) => {
      P.set([v.p[0], v.p[1] + y, v.p[2]], i * 3);
      N.set(v.n, i * 3);
    });
    const lo = [9, 9, 9],
      hi = [-9, -9, -9];
    for (let i = 0; i < n * 3; i++) {
      lo[i % 3] = Math.min(lo[i % 3], P[i]);
      hi[i % 3] = Math.max(hi[i % 3], P[i]);
    }
    const at = { POSITION: put(P, 'VEC3', { min: lo, max: hi }), NORMAL: put(N, 'VEC3') };
    if (g.V.some((v) => v.c)) {
      const C = new Float32Array(n * 4).fill(1);
      g.V.forEach((v, i) => v.c && C.set(v.c, i * 4));
      at.COLOR_0 = put(C, 'VEC4');
    }
    if (g.V[0].uv && g.mat === 'License') at.TEXCOORD_0 = put(new Float32Array(g.V.flatMap((v) => v.uv)), 'VEC2');
    if (!mats.includes(g.mat)) mats.push(g.mat);
    meshes.push({
      name: g.node,
      primitives: [
        {
          attributes: at,
          indices: put(n < 65536 ? new Uint16Array(g.I) : new Uint32Array(g.I), 'SCALAR'),
          material: mats.indexOf(g.mat),
        },
      ],
    });
    if (!kids.has(g.node)) kids.set(g.node, []);
    kids.get(g.node).push(meshes.length - 1);
    const all = (g.I.length / 3) * (g.node === 'Body' ? 1 : 4);
    tris += all;
    count[g.mat] = (count[g.mat] ?? 0) + all;
  }
  const nodes = [{ name: 'Car', children: [] }],
    node = (n) => nodes.push(n) - 1,
    hang = (to, ms, name) => ms.forEach((m) => nodes[to].children.push(node({ name, mesh: m })));
  hang(0, kids.get('Body'), 'Body');
  for (const [name, { p, s }] of Object.entries(wheels)) {
    const i = node({ name, translation: p, rotation: s > 0 ? [0, 0, 0, 1] : [0, 1, 0, 0], children: [] });
    nodes[0].children.push(i);
    hang(i, kids.get('Wheel'), 'Rim');
    hang(i, kids.get('Wheel/BrakePad'), 'BrakePad');
  }
  const j = {
    asset: { version: '2.0', generator: tool },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes,
    meshes,
    materials: mats.map((name) => ({ name })),
    accessors: acc,
    bufferViews: views,
    buffers: [{ byteLength: off }],
  };
  let js = Buffer.from(JSON.stringify(j));
  js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 32)]);
  const bin = Buffer.concat(chunks),
    h = Buffer.alloc(20),
    bh = Buffer.alloc(8);
  h.write('glTF', 0);
  h.writeUInt32LE(2, 4);
  h.writeUInt32LE(28 + js.length + bin.length, 8);
  h.writeUInt32LE(js.length, 12);
  h.write('JSON', 16);
  bh.writeUInt32LE(bin.length, 0);
  bh.write('BIN\0', 4);
  fs.writeFileSync(file, Buffer.concat([h, js, bh, bin]));
  return `${((28 + js.length + bin.length) / 1e6).toFixed(2)} MB, ${tris} triangles ${JSON.stringify(count)}`;
}
