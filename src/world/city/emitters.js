// Finds everything that glows in a square of the city, from its triangles: lamp heads, bulbs, neon strips, tube lights, signal lamps. Each becomes one short line with a size and a colour, from which the streaks in the wet road are worked out.
// Runs in the worker, and knows nothing about what a thing is, so whatever is added to the city later is found as well.
export const E = 18; // numbers per light: ends of the line (6), which way its open side faces times that area (3), whole area, colour (3), seen from both sides, and for signal lamps: kind, start, cycle, offset
export const CAP = 1.2; // the mirror picture shows lights only up to this brightness, and the streaks add the rest
const PIECE = 6,
  over = (r, g, b) => {
    const m = Math.max(r, g, b);
    return m > CAP ? 1 - CAP / m : 0;
  };
export function emitters(meshes) {
  const out = [];
  for (const m of meshes) {
    const sig = m.mat === 'sig';
    if (!sig && m.mat !== 'tone0' && m.mat !== 'tone1') continue;
    const { p, i: ix, c, s } = m;
    // the glowing triangles, joined into things by the corners they share
    const ids = new Map(), // place -> number of the corner. Corners closer than 4 cm are one
      of = new Int32Array(p.length / 3).fill(-1),
      up = [],
      root = (k) => {
        while (up[k] !== k) k = up[k] = up[up[k]];
        return k;
      },
      corner = (v) => {
        if (of[v] >= 0) return of[v];
        const k = `${Math.round(p[v * 3] * 25)},${Math.round(p[v * 3 + 1] * 25)},${Math.round(p[v * 3 + 2] * 25)}`;
        let id = ids.get(k);
        if (id === undefined) {
          ids.set(k, (id = up.length));
          up.push(id);
        }
        return (of[v] = id);
      },
      T = [];
    for (let i = 0; i < ix.length; i += 3) {
      const v = [ix[i], ix[i + 1], ix[i + 2]];
      if (sig ? s[v[0] * 4] > 2.5 : !c[v[0] * 4 + 3]) continue;
      const L = sig ? [7, 7, 7] : [0, 1, 2].map((k) => (c[v[0] * 4 + k] / 255) ** 2 * (c[v[0] * 4 + 3] / 255) * 24),
        x = over(...L);
      if (!x) continue;
      const P = v.map((q) => [p[q * 3], p[q * 3 + 1], p[q * 3 + 2]]),
        a = P[1].map((q, k) => q - P[0][k]),
        b = P[2].map((q, k) => q - P[0][k]),
        V = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]].map((q) => q / 2),
        S = Math.hypot(...V);
      if (S < 1e-6) continue;
      const K = v.map(corner),
        r = root(K[0]);
      up[root(K[1])] = r;
      up[root(K[2])] = r;
      T.push({ P, V, S, L: L.map((q) => q * x), k: K[0], sg: sig ? s.subarray(v[0] * 4, v[0] * 4 + 4) : null });
    }
    const things = new Map();
    for (const t of T) {
      const r = t.sg ? `${root(t.k)} ${t.sg[0]}` : root(t.k);
      things.get(r)?.push(t) ?? things.set(r, [t]);
    }
    const put = (l, A, B) => {
      let S = 0;
      const V = [0, 0, 0],
        L = [0, 0, 0];
      for (const t of l) {
        S += t.S;
        for (let k = 0; k < 3; k++) {
          V[k] += t.V[k];
          L[k] += t.L[k] * t.S;
        }
      }
      const n = Math.max(1, Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]) / PIECE)),
        at = (f) => A.map((q, k) => q + (B[k] - q) * f);
      for (let i = 0; i < n; i++)
        out.push(
          ...at(i / n),
          ...at((i + 1) / n),
          ...V.map((q) => q / n),
          S / n,
          ...L.map((q) => q / S),
          sig ? 0 : 1,
          ...(l[0].sg ?? [-1, 0, 0, 0]),
        );
    };
    for (const l of things.values()) {
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9],
        mid = (g) => {
          const C = [0, 0, 0];
          let S = 0;
          for (const t of g) {
            S += t.S;
            for (let k = 0; k < 3; k++) C[k] += ((t.P[0][k] + t.P[1][k] + t.P[2][k]) / 3) * t.S;
          }
          return C.map((q) => q / S);
        };
      for (const t of l)
        for (const q of t.P)
          for (let k = 0; k < 3; k++) {
            lo[k] = Math.min(lo[k], q[k]);
            hi[k] = Math.max(hi[k], q[k]);
          }
      if (sig || Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) < 0.9) {
        const C = mid(l);
        put(l, C, C);
        continue;
      }
      // longer things fall apart into straight lines: a triangle runs along its second longest side (the longest is the diagonal)
      const runs = new Map();
      for (const t of l) {
        const e = [
            [0, 1],
            [1, 2],
            [2, 0],
          ]
            .map(([a, b]) => t.P[b].map((q, k) => q - t.P[a][k]))
            .sort((a, b) => Math.hypot(...b) - Math.hypot(...a))[1],
          n = Math.hypot(...e);
        if (n < 0.3) continue;
        let d = e.map((q) => q / n);
        const w = d.findIndex((q) => Math.abs(q) > 0.3);
        if (d[w] < 0) d = d.map((q) => -q);
        const M = [0, 1, 2].map((k) => (t.P[0][k] + t.P[1][k] + t.P[2][k]) / 3),
          f = M[0] * d[0] + M[1] * d[1] + M[2] * d[2],
          g = (r) =>
            r.d.every((q, k) => Math.abs(q - d[k]) < 0.12) &&
            Math.hypot(...r.o.map((q, k) => M[k] - r.d[k] * (M[0] * r.d[0] + M[1] * r.d[1] + M[2] * r.d[2]) - q)) <
              0.35;
        let r = [...runs.values()].find(g);
        if (!r) runs.set(runs.size, (r = { d, o: M.map((q, k) => q - d[k] * f), l: [], a: 1e9, b: -1e9 }));
        r.l.push(t);
        for (const q of t.P) {
          const s = q[0] * r.d[0] + q[1] * r.d[1] + q[2] * r.d[2];
          r.a = Math.min(r.a, s);
          r.b = Math.max(r.b, s);
        }
      }
      for (const r of runs.values())
        put(
          r.l,
          r.o.map((q, k) => q + r.d[k] * r.a),
          r.o.map((q, k) => q + r.d[k] * r.b),
        );
    }
  }
  return Float32Array.from(out);
}
