// Builds public/car/retro.glb, the 1980s coupe. Usage: node tools/build-retro.mjs   (reads data/raw/retro_original.glb)
// The source is a low-poly car whose looks sit in textures. The game's car shader has none, so everything visible in them becomes geometry:
// the normal map is sampled into a finer mesh, dark lines and trim are traced and cut out as their own pieces, and lamps, grille and wheels are modelled here.
// Badges, lettering and the original plates are simply not carried over. Game space: +x front, +y up, +z right, metres.
import fs from 'node:fs';
import { PNG } from 'pngjs';
import ClipperLib from 'clipper-lib';
import earcut from 'earcut';
const T0 = performance.now(),
  stage = (n) => process.env.TIME && console.log(n, Math.round(performance.now() - T0));
const root = new URL('../', import.meta.url),
  LENGTH = 4.35,
  DROP = 0.028,
  WHEEL = { r: 0.306, rim: 0.222, front: 1.408, rear: -1.181, out: 0.838, w: 0.225 };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len = (a) => Math.hypot(...a),
  unit = (a) => {
    const l = len(a) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
  lerp = (a, b, t) => a + (b - a) * t,
  mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t)),
  clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  smooth = (a, b, v) => {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };

// ---------- source ----------
const src = fs.readFileSync(new URL('data/raw/retro_original.glb', root)),
  jl = src.readUInt32LE(12),
  J = JSON.parse(src.subarray(20, 20 + jl)),
  B0 = 28 + jl;
const read = (i) => {
  const a = J.accessors[i],
    v = J.bufferViews[a.bufferView],
    n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type],
    st = v.byteStride ?? n * 4,
    o = B0 + (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
    int = a.componentType === 5125;
  return Array.from({ length: a.count }, (_, k) => {
    const r = [];
    for (let c = 0; c < n; c++)
      r.push(int ? src.readUInt32LE(o + k * st + c * 4) : src.readFloatLE(o + k * st + c * 4));
    return n === 1 ? r[0] : r;
  });
};
const image = (i) => {
  const v = J.bufferViews[J.images[i].bufferView];
  return PNG.sync.read(src.subarray(B0 + v.byteOffset, B0 + v.byteOffset + v.byteLength));
};
const mesh = (mat) => {
  const p = J.meshes.map((m) => m.primitives[0]).find((q) => J.materials[q.material].name === mat),
    k = LENGTH / 4317.918,
    cx = 488.308,
    I = read(p.indices),
    at = p.attributes,
    dir = ([a, b, c]) => unit([-a, c, b]);
  const V = {
    P: read(at.POSITION).map(([x, y, z]) => [-(x - cx) * k, (z - 7.195) * k, y * k - 0.0212]),
    N: read(at.NORMAL).map(dir),
    T: at.TANGENT !== undefined ? read(at.TANGENT).map((t) => [...dir(t), t[3]]) : null,
    UV: read(at.TEXCOORD_0).map((u) => u.map((v) => v * 1024)),
  };
  return { ...V, tris: Array.from({ length: I.length / 3 }, (_, t) => [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]]) };
};
const body = mesh('Body'),
  glass = mesh('Glass'),
  base = image(0),
  bump = image(2);
const groups = (m, tris, keyOf) => {
  const id = new Map(),
    p = [],
    f = (a) => {
      while (p[a] !== a) a = p[a] = p[p[a]];
      return a;
    },
    of = (v) => {
      const k = keyOf(v);
      if (!id.has(k)) {
        id.set(k, p.length);
        p.push(p.length);
      }
      return id.get(k);
    };
  for (const t of tris) {
    const a = f(of(t[0]));
    p[f(of(t[1]))] = a;
    p[f(of(t[2]))] = a;
  }
  const g = new Map();
  for (const t of tris) {
    const r = f(of(t[0]));
    if (!g.has(r)) g.set(r, []);
    g.get(r).push(t);
  }
  return [...g.values()]
    .map((ts) => {
      const lo = [9, 9, 9],
        hi = [-9, -9, -9];
      for (const t of ts)
        for (const v of t)
          for (let c = 0; c < 3; c++) {
            lo[c] = Math.min(lo[c], m.P[v][c]);
            hi[c] = Math.max(hi[c], m.P[v][c]);
          }
      return { ts, lo, hi, mid: mix(lo, hi, 0.5), n: ts.length };
    })
    .sort((a, b) => b.n - a.n);
};
const byPos = (m) => (v) => m.P[v].map((c) => Math.round(c * 5000)).join(),
  byUv = (m) => (v) => `${byPos(m)(v)}|${m.UV[v].map((c) => Math.round(c * 8)).join()}`;
const comps = groups(body, body.tris, byPos(body)),
  isles = groups(body, comps[0].ts, byUv(body)),
  panes = groups(glass, glass.tris, byPos(glass));

stage('read');
// ---------- texture fields ----------
const SZ = 1024,
  field = (f) => {
    const a = new Float32Array(SZ * SZ);
    for (let i = 0; i < a.length; i++) a[i] = f(i);
    return a;
  };
const blur = (a, s) => {
  const r = Math.ceil(s * 2.6),
    k = new Float32Array(2 * r + 1);
  let sum = 0;
  for (let i = -r; i <= r; i++) sum += k[i + r] = Math.exp((-i * i) / (2 * s * s));
  for (let i = 0; i <= 2 * r; i++) k[i] /= sum;
  const pass = (q, step) => {
    const o = new Float32Array(q);
    for (let y = r; y < SZ - r; y++)
      for (let i = y * SZ + r, e = y * SZ + SZ - r; i < e; i++) {
        let v = 0;
        for (let n = 0, p = i - r * step; n <= 2 * r; n++, p += step) v += k[n] * q[p];
        o[i] = v;
      }
    return o;
  };
  return pass(pass(a, 1), SZ);
};
const at = (a, u, v) => {
  const x = clamp(u - 0.5, 0, SZ - 1.001),
    y = clamp(v - 0.5, 0, SZ - 1.001),
    i = Math.floor(x),
    j = Math.floor(y),
    s = x - i,
    t = y - j,
    q = j * SZ + i;
  return (a[q] * (1 - s) + a[q + 1] * s) * (1 - t) + (a[q + SZ] * (1 - s) + a[q + SZ + 1] * s) * t;
};
const lum = field((i) => base.data[i * 4]);
// roundels, boot lock, model lettering, screws, tow hook: colour and relief are replaced by what lies either side, along u or v
for (const [x0, y0, x1, y1, alongU] of [
  [136, 0, 168, 25, 1],
  [741, 767, 767, 794],
  [769, 769, 786, 792],
  [761, 869, 774, 912],
  [824, 636, 835, 656],
  [824, 904, 835, 925],
  [868, 846, 893, 882],
  [547, 698, 560, 714],
])
  for (let v = y0; v <= y1; v++)
    for (let u = x0; u <= x1; u++) {
      const [a, b, t] = alongU
          ? [v * SZ + x0 - 1, v * SZ + x1 + 1, (u - x0 + 1) / (x1 - x0 + 2)]
          : [(y0 - 1) * SZ + u, (y1 + 1) * SZ + u, (v - y0 + 1) / (y1 - y0 + 2)],
        i = v * SZ + u;
      lum[i] = 221;
      for (let c = 0; c < 3; c++)
        bump.data[i * 4 + c] = Math.round(lerp(bump.data[a * 4 + c], bump.data[b * 4 + c], t));
    }
for (let v = 666; v <= 718; v++) for (let u = 868; u < 922; u++) lum[v * SZ + u] = 221; // pipe cut-out: colour only
{
  // the grille outline bulges round the maker's grille: carry the straight edges of its neighbours across
  const edge = (v) => {
      let a = 0,
        b = 0;
      for (let u = 488; u < 552; u++)
        if (lum[v * SZ + u] < 118) {
          a ||= u;
          b = u;
        }
      return [a, b];
    },
    [y0, y1] = [664, 750],
    A = edge(y0),
    B = edge(y1);
  for (let v = y0; v <= y1; v++) {
    const t = (v - y0) / (y1 - y0),
      l = lerp(A[0], B[0], t),
      r = lerp(A[1], B[1], t) + 1;
    for (let u = Math.floor(l) - 9; u <= r + 9; u++)
      lum[v * SZ + u] = 221 - 201 * clamp(u + 1 - l, 0, 1) * clamp(r - u, 0, 1);
  }
}
const soft = blur(lum, 0.85),
  round = blur(lum, 7),
  fine = blur(lum, 0.7),
  inked = field((i) => Math.min(soft[i] - 118, fine[i] - round[i] + 34)); // dark areas, plus lines clearly darker than what surrounds them
// normals count only where a panel covers the texel and no dark line runs through it, so gaps do not dent the reflections
const cover = new Float32Array(SZ * SZ);
for (const t of body.tris) {
  const [a, b, c] = t.map((v) => body.UV[v]),
    d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  if (Math.abs(d) < 1e-6) continue;
  for (let y = Math.floor(Math.min(a[1], b[1], c[1])); y <= Math.max(a[1], b[1], c[1]); y++)
    for (let x = Math.floor(Math.min(a[0], b[0], c[0])); x <= Math.max(a[0], b[0], c[0]); x++) {
      const px = x + 0.5,
        py = y + 0.5,
        u = ((px - a[0]) * (c[1] - a[1]) - (py - a[1]) * (c[0] - a[0])) / d,
        v = ((b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0])) / d;
      if (u >= -0.01 && v >= -0.01 && u + v <= 1.01) cover[y * SZ + x] = 1;
    }
}
const line = blur(
    field((i) => (inked[i] < 8 ? 1 : 0)),
    0.9,
  ),
  W = field((i) => cover[i] * (1 - smooth(0.02, 0.12, line[i])) + cover[i] * 1e-3),
  NS = 1.15,
  wS = blur(W, NS),
  nS = [0, 1, 2].map((c) =>
    blur(
      field((i) => (bump.data[i * 4 + c] / 127.5 - 1) * W[i]),
      NS,
    ),
  );
const normalAt = (u, v) => {
  const w = at(wS, u, v);
  return w < 1e-5 ? [0, 0, 1] : unit(nS.map((f) => at(f, u, v) / w));
};

stage('fields');
// ---------- output ----------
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
    if (!v.p.every(Number.isFinite) || !v.n.every(Number.isFinite)) throw new Error(`bad vertex in ${g.node} ${g.mat}`);
  const i = [a, b, c].map((v) => vert(g, v.p, v.n, v.c, v.uv));
  if (i[0] !== i[1] && i[1] !== i[2] && i[0] !== i[2]) g.I.push(...i);
};
const quad = (g, a, b, c, d) => {
  tri(g, a, b, c);
  tri(g, a, c, d);
};
const flat = (g, pts, c) => {
  const n = unit(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
  for (let i = 1; i < pts.length - 1; i++) tri(g, { p: pts[0], n, c }, { p: pts[i], n, c }, { p: pts[i + 1], n, c });
};

// ---------- finer mesh with the normal map worked in ----------
const corner = (m, t, b) => {
  const w = (a, n) => {
    const r = Array(n).fill(0);
    for (let k = 0; k < 3; k++) for (let c = 0; c < n; c++) r[c] += a[t[k]][c] * b[k];
    return r;
  };
  const p = w(m.P, 3),
    uv = w(m.UV, 2);
  let n = unit(w(m.N, 3));
  if (m.T) {
    const T = w(m.T, 3),
      h = m.T[t[0]][3],
      tn = unit(add(T, n, -dot(T, n))),
      bt = cross(n, tn).map((v) => v * h),
      s = normalAt(...uv);
    n = unit([0, 1, 2].map((c) => tn[c] * s[0] + bt[c] * s[1] + n[c] * s[2]));
  }
  return { p, n, uv, t, b };
};
function refine(m, tris, { min = 0.016, max = 0.12, bend = 1.7, levels = 5, also = null } = {}) {
  let T = tris.map((t) =>
    [0, 1, 2].map((k) =>
      corner(
        m,
        t,
        [0, 1, 2].map((q) => +(q === k)),
      ),
    ),
  );
  const key = (a, b) => {
      const f = (v) => v.p.map((c) => Math.round(c * 1e4)).join(),
        x = f(a),
        y = f(b);
      return x < y ? x + y : y + x;
    },
    cosBend = Math.cos((bend * Math.PI) / 180),
    midOf = (a, b, t = 0.5) => corner(m, a.t, mix(a.b, b.b, t)),
    calm = new Map();
  for (let L = 0; L < levels; L++) {
    const cut = new Set();
    for (const t of T)
      for (let k = 0; k < 3; k++) {
        const a = t[k],
          b = t[(k + 1) % 3],
          l = len(sub(a.p, b.p));
        if (l > max || (l > 0.026 && also?.(a.p, b.p))) {
          cut.add(key(a, b));
          continue;
        }
        if (l <= min) continue;
        const e = key(a, b),
          seen = calm.get(e);
        if (seen === a.t || cut.has(e)) continue;
        let bent = false;
        for (const s of l > min * 2.5 ? [0.25, 0.5, 0.75] : [0.5])
          if (dot(corner(m, a.t, mix(a.b, b.b, s)).n, unit(mix(a.n, b.n, s))) < cosBend) {
            bent = true;
            break;
          }
        if (bent) cut.add(e);
        else calm.set(e, a.t);
      }
    if (!cut.size) break;
    const N = [];
    for (const t of T) {
      const c = [0, 1, 2].map((k) => cut.has(key(t[k], t[(k + 1) % 3]))),
        n = c.filter(Boolean).length;
      if (!n) {
        N.push(t);
        continue;
      }
      const M = [0, 1, 2].map((k) => (c[k] ? midOf(t[k], t[(k + 1) % 3]) : null));
      if (n === 3) N.push([t[0], M[0], M[2]], [M[0], t[1], M[1]], [M[2], M[1], t[2]], M);
      else if (n === 1) {
        const k = c.indexOf(true);
        N.push([t[k], M[k], t[(k + 2) % 3]], [M[k], t[(k + 1) % 3], t[(k + 2) % 3]]);
      } else {
        const k = c.indexOf(false),
          a = t[k],
          b = t[(k + 1) % 3],
          d = t[(k + 2) % 3],
          x = M[(k + 1) % 3],
          y = M[(k + 2) % 3];
        N.push([x, d, y]);
        if (len(sub(a.p, x.p)) < len(sub(b.p, y.p))) N.push([a, b, x], [a, x, y]);
        else N.push([a, b, y], [b, x, y]);
      }
    }
    T = N;
  }
  return T;
}
// neighbouring charts sampled slightly different normals: average them where they already nearly agree
const weld = (T, deg = 24) => {
  const g = new Map(),
    c = Math.cos((deg * Math.PI) / 180);
  for (const t of T)
    for (const v of t) {
      const k = v.p.map((x) => Math.round(x * 1e4)).join();
      if (!g.has(k)) g.set(k, []);
      g.get(k).push(v);
    }
  for (const vs of g.values()) {
    const ns = vs.map((v) => v.n);
    vs.forEach((v, i) => {
      let s = [0, 0, 0];
      for (const n of ns) if (dot(n, ns[i]) > c) s = add(s, n);
      v.m = unit(s);
    });
  }
  for (const t of T) for (const v of t) v.n = v.m;
  return T;
};

// ---------- traced trim ----------
function trace(f, level, [x0, y0, x1, y1]) {
  const segs = new Map(),
    P = (x, y) => (x <= x0 || y <= y0 || x >= x1 || y >= y1 ? level + 60 : f[y * SZ + x]),
    E = (x, y, d) => `${x},${y},${d}`,
    pt = new Map(),
    cross1 = (x, y, d) => {
      const a = P(x, y),
        b = d ? P(x, y + 1) : P(x + 1, y),
        t = (level - a) / (b - a),
        k = E(x, y, d);
      pt.set(k, d ? [x + 0.5, y + 0.5 + t] : [x + 0.5 + t, y + 0.5]);
      return k;
    };
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const a = P(x, y) < level,
        b = P(x + 1, y) < level,
        c = P(x + 1, y + 1) < level,
        d = P(x, y + 1) < level,
        n = a + b * 2 + c * 4 + d * 8;
      if (!n || n === 15) continue;
      const e = [() => cross1(x, y, 0), () => cross1(x + 1, y, 1), () => cross1(x, y + 1, 0), () => cross1(x, y, 1)],
        T = {
          1: [[3, 0]],
          2: [[0, 1]],
          3: [[3, 1]],
          4: [[1, 2]],
          5: [
            [3, 0],
            [1, 2],
          ],
          6: [[0, 2]],
          7: [[3, 2]],
          8: [[2, 3]],
          9: [[2, 0]],
          10: [
            [0, 1],
            [2, 3],
          ],
          11: [[2, 1]],
          12: [[1, 3]],
          13: [[1, 0]],
          14: [[0, 3]],
        }[n];
      for (const [i, j] of T) segs.set(e[i](), e[j]());
    }
  const loops = [];
  while (segs.size) {
    const [s] = segs.keys(),
      l = [];
    let k = s;
    while (segs.has(k)) {
      l.push(pt.get(k));
      const n = segs.get(k);
      segs.delete(k);
      k = n;
    }
    if (l.length > 5) loops.push(l);
  }
  return loops
    .map((l) => {
      for (let q = 0; q < 5; q++)
        l = l.map((p, i) => {
          const a = l[(i + l.length - 1) % l.length],
            b = l[(i + 1) % l.length];
          return Math.hypot(b[0] - a[0], b[1] - a[1]) > 4
            ? p
            : [p[0] * 0.5 + (a[0] + b[0]) * 0.25, p[1] * 0.5 + (a[1] + b[1]) * 0.25];
        });
      return thin(l, 0.07);
    })
    .filter((l) => l.length > 2);
}
const thin = (l, tol) => {
  const keep = new Uint8Array(l.length);
  keep[0] = 1;
  const far = l.reduce(
    (b, p, i) =>
      Math.hypot(p[0] - l[0][0], p[1] - l[0][1]) > Math.hypot(l[b][0] - l[0][0], l[b][1] - l[0][1]) ? i : b,
    0,
  );
  keep[far] = 1;
  const go = (a, b) => {
    const A = l[a],
      B = l[b % l.length],
      d = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
    let m = 0,
      k = -1;
    for (let i = a + 1; i < b; i++) {
      const e = Math.abs((l[i][0] - A[0]) * (B[1] - A[1]) - (l[i][1] - A[1]) * (B[0] - A[0])) / d;
      if (e > m) {
        m = e;
        k = i;
      }
    }
    if (m > tol) {
      keep[k] = 1;
      go(a, k);
      go(k, b);
    }
  };
  go(0, far);
  go(far, l.length);
  return l.filter((_, i) => keep[i]);
};
const CS = 4096,
  toC = (l) => l.map(([x, y]) => ({ X: Math.round(x * CS), Y: Math.round(y * CS) })),
  boxOf = (l) => [
    Math.min(...l.map((p) => p[0])),
    Math.min(...l.map((p) => p[1])),
    Math.max(...l.map((p) => p[0])),
    Math.max(...l.map((p) => p[1])),
  ];
// pieces of a mesh triangle inside (or outside) the traced shapes, as corner triples
function cutTri(m, t, loops, inside) {
  const uv = t.map((v) => (v.uv ? v.uv : m.UV[v])),
    b = boxOf(uv),
    near = loops.filter(({ box }) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]);
  if (!near.length) return inside ? [] : null;
  const c = new ClipperLib.Clipper(),
    tree = new ClipperLib.PolyTree();
  let tr = toC(uv);
  if (!ClipperLib.Clipper.Orientation(tr)) tr = tr.reverse();
  c.AddPath(tr, ClipperLib.PolyType.ptSubject, true);
  c.AddPaths(
    near.map((l) => l.c),
    ClipperLib.PolyType.ptClip,
    true,
  );
  c.Execute(
    inside ? ClipperLib.ClipType.ctIntersection : ClipperLib.ClipType.ctDifference,
    tree,
    ClipperLib.PolyFillType.pftNonZero,
    ClipperLib.PolyFillType.pftEvenOdd,
  );
  const [A, B, C] = uv,
    d = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]),
    res = [],
    src3 = t.map((v) => (v.uv ? v : { t, b: null })),
    bary = (x, y) => {
      const u = ((x - A[0]) * (C[1] - A[1]) - (y - A[1]) * (C[0] - A[0])) / d,
        v = ((B[0] - A[0]) * (y - A[1]) - (B[1] - A[1]) * (x - A[0])) / d;
      return [1 - u - v, u, v];
    };
  if (Math.abs(d) < 1e-7) return inside ? [] : null;
  const lin = (w) => ({
    p: [0, 1, 2].map((q) => src3[0].p[q] * w[0] + src3[1].p[q] * w[1] + src3[2].p[q] * w[2]),
    n: unit([0, 1, 2].map((q) => src3[0].n[q] * w[0] + src3[1].n[q] * w[1] + src3[2].n[q] * w[2])),
  });
  for (const ex of ClipperLib.JS.PolyTreeToExPolygons(tree)) {
    const pts = [],
      holes = [];
    for (const [i, r] of [ex.outer, ...ex.holes].entries()) {
      if (i) holes.push(pts.length / 2);
      for (const q of r) pts.push(q.X / CS, q.Y / CS);
    }
    const id = earcut(pts, holes, 2),
      V = [];
    for (let i = 0; i < pts.length; i += 2) V.push({ ...lin(bary(pts[i], pts[i + 1])), uv: [pts[i], pts[i + 1]] });
    const s0 = Math.sign(d);
    for (let i = 0; i < id.length; i += 3) {
      const [x, y, z] = [id[i], id[i + 1], id[i + 2]].map((q) => V[q]),
        s = (y.uv[0] - x.uv[0]) * (z.uv[1] - x.uv[1]) - (y.uv[1] - x.uv[1]) * (z.uv[0] - x.uv[0]);
      if (Math.abs(s) < 1e-7) continue;
      res.push(s * s0 > 0 ? [x, y, z] : [x, z, y]);
    }
  }
  return res;
}
const shapes = (box, level = 0, f = inked) => trace(f, level, box).map((l) => ({ l, c: toC(l), box: boxOf(l) }));

// ---------- body panels ----------
const [top, nose, tail, sideL, sideR, face, under] = isles,
  uvBox = (g) => {
    const b = boxOf(g.ts.flatMap((t) => t.map((v) => body.UV[v])));
    return [
      Math.max(1, Math.floor(b[0]) - 3),
      Math.max(1, Math.floor(b[1]) - 3),
      Math.min(SZ - 3, Math.ceil(b[2]) + 3),
      Math.min(SZ - 3, Math.ceil(b[3]) + 3),
    ];
  };
// wheel arches are polygons in the source: find the lip where outer panels meet the liner and bow each straight piece into a curve
const liner0 = new Set(under.ts.flat().map(byPos(body))),
  arches = [
    [WHEEL.front, -1],
    [WHEEL.front, 1],
    [WHEEL.rear, -1],
    [WHEEL.rear, 1],
  ].map(([x, s]) => {
    const seen = new Map();
    for (const g of [sideL, sideR, nose])
      for (const v of g.ts.flat()) {
        const p = body.P[v],
          r = Math.hypot(p[0] - x, p[1] - WHEEL.r);
        if (liner0.has(byPos(body)(v)) && p[2] * s > 0.5 && r > 0.28 && r < 0.45 && p[1] > 0.2)
          seen.set(byPos(body)(v), [Math.atan2(p[1] - WHEEL.r, p[0] - x), r, p[2]]);
      }
    return { x, s, l: [...seen.values()].sort((a, b) => a[0] - b[0]) };
  });
const bow = (p) => {
  for (const { x, s, l } of arches) {
    if (p[2] * s < 0.5 || Math.abs(p[0] - x) > 0.5) continue;
    const dx = p[0] - x,
      dy = p[1] - WHEEL.r,
      r = Math.hypot(dx, dy),
      a = Math.atan2(dy, dx),
      i = l.findIndex((q, k) => k < l.length - 1 && a >= q[0] && a <= l[k + 1][0]);
    if (i < 1 || i > l.length - 3) continue;
    const [A, B, C, D] = [l[i - 1], l[i], l[i + 1], l[i + 2]],
      w = C[0] - B[0],
      t = (a - B[0]) / w;
    if (w < 1e-4) continue;
    const chord = (B[1] * C[1] * Math.sin(w)) / (B[1] * Math.sin(a - B[0]) + C[1] * Math.sin(C[0] - a)),
      mB = ((C[1] - A[1]) / (C[0] - A[0])) * w,
      mC = ((D[1] - B[1]) / (D[0] - B[0])) * w,
      t2 = t * t,
      t3 = t2 * t,
      curve = (2 * t3 - 3 * t2 + 1) * B[1] + (t3 - 2 * t2 + t) * mB + (3 * t2 - 2 * t3) * C[1] + (t3 - t2) * mC,
      d = clamp(curve - chord, 0, 0.009) * clamp(1 - Math.abs(r - chord) / 0.07, 0, 1);
    return [p[0] + (dx / r) * d, p[1] + (dy / r) * d, p[2]];
  }
  return p;
};
const onLip = (p) =>
  arches.some(
    ({ x, s, l }) =>
      p[2] * s > 0.5 &&
      l.some((q) => {
        const a = Math.atan2(p[1] - WHEEL.r, p[0] - x),
          r = Math.hypot(p[0] - x, p[1] - WHEEL.r);
        return Math.abs(a - q[0]) < 0.35 && Math.abs(r - q[1]) < 0.02;
      }),
  );
const panels = [top, nose, tail, sideL, sideR, face].map((g) => ({
  g,
  T: refine(body, g.ts, { also: g === sideL || g === sideR || g === nose ? (a, b) => onLip(a) && onLip(b) : null }),
  dark: shapes(uvBox(g)),
}));
weld(panels.flatMap((p) => p.T));
for (const v of new Set(panels.flatMap((p) => p.T.flat()))) v.p = bow(v.p);
stage('panels');
const paint = part('Body', 'Paint 1'),
  trim = part('Body', 'Trim'),
  lift = (v, d) => ({ p: add(v.p, v.n, d), n: v.n, c: v.c });
for (const { g, T, dark } of panels)
  for (const t of T) {
    const inside = cutTri(body, t, dark, true);
    if (!inside.length) {
      tri(paint, ...t);
      continue;
    }
    const area = (a) => len(cross(sub(a[1].p, a[0].p), sub(a[2].p, a[0].p))),
      full = area(t),
      cov = inside.reduce((s, x) => s + area(x), 0) / (full || 1);
    if (g === face) {
      for (const x of cutTri(body, t, dark, false) ?? [t]) tri(paint, ...x);
      continue;
    } // the grille opening is a real hole
    if (cov < 0.995) tri(paint, ...t);
  }
// trim is cut from the coarse source triangles, which lie in the same planes, and sits just proud of the paint
for (const { g, dark } of panels)
  if (g !== face)
    for (const t of g.ts)
      for (const x of cutTri(
        body,
        [0, 1, 2].map((k) =>
          corner(
            body,
            t,
            [0, 1, 2].map((q) => +(q === k)),
          ),
        ),
        dark,
        true,
      ))
        tri(trim, ...x.map((v) => lift({ ...v, p: bow(v.p) }, 0.0011)));
for (const c of panes)
  if (Math.abs(c.mid[0]) < 1.9)
    for (const t of c.ts) tri(part('Body', 'Glass'), ...t.map((v) => ({ p: glass.P[v], n: glass.N[v] })));

// ---------- parts modelled here ----------
const lathe = (g, prof, seg, frame, { c, cr = 0.75, a0 = 0, a1 = Math.PI * 2 } = {}) => {
  // prof: [[radius, along axis], ...]; the outside is on the right of the drawing direction, so rev() turns a profile round
  const S = prof.slice(1).map((p, i) => unit([p[1] - prof[i][1], prof[i][0] - p[0], 0])),
    N = (i, k) => {
      const s = S[i],
        o = S[i + (k ? 1 : -1)];
      return o && dot(s, o) > cr ? unit(add(s, o)) : s;
    },
    V = ([r, z], n, a) => frame([r * Math.cos(a), r * Math.sin(a), z], [n[0] * Math.cos(a), n[0] * Math.sin(a), n[1]]);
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
const rev = (l) => [...l].reverse();
const facing = (o, z, y = [0, 1, 0]) => {
  z = unit(z);
  const x = unit(cross(y, z)),
    yy = cross(z, x),
    R = (v) => [0, 1, 2].map((i) => x[i] * v[0] + yy[i] * v[1] + z[i] * v[2]);
  return (p, n) => ({ p: add(o, R(p)), n: R(n) });
};
const box = (
  g,
  c,
  h,
  ax = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  col,
) => {
  const P = (i, j, k) => add(add(add(c, ax[0], h[0] * i), ax[1], h[1] * j), ax[2], h[2] * k);
  for (const [u, v, w] of [
    [0, 1, 2],
    [1, 2, 0],
    [2, 0, 1],
  ])
    for (const s of [1, -1]) {
      const q = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([a, b]) => {
        const r = [0, 0, 0];
        r[u] = s;
        r[v] = a * s;
        r[w] = b;
        return P(...r);
      });
      flat(g, q, col);
    }
};
const rod = (g, pts, r, seg = 6, col) => {
  for (let i = 0; i < pts.length - 1; i++) {
    const d = sub(pts[i + 1], pts[i]);
    lathe(
      g,
      [
        [r, 0],
        [r, len(d)],
      ],
      seg,
      facing(pts[i], d, Math.abs(unit(d)[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]),
      { c: col },
    );
  }
};
const finder = (g) => (u, v) => {
  for (const t of g.ts) {
    const [A, B, C] = t.map((i) => body.UV[i]),
      d = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]),
      x = ((u - A[0]) * (C[1] - A[1]) - (v - A[1]) * (C[0] - A[0])) / d,
      y = ((B[0] - A[0]) * (v - A[1]) - (B[1] - A[1]) * (u - A[0])) / d;
    if (x >= -1e-3 && y >= -1e-3 && x + y <= 1.002) return corner(body, t, [1 - x - y, x, y]);
  }
  return null;
};
const hitX = (m, ts) => (y, z) => {
  for (const t of ts) {
    const [a, b, c] = t.map((i) => m.P[i]),
      d = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    if (Math.abs(d) < 1e-9) continue;
    const u = ((y - a[1]) * (c[2] - a[2]) - (z - a[2]) * (c[1] - a[1])) / d,
      v = ((b[1] - a[1]) * (z - a[2]) - (b[2] - a[2]) * (y - a[1])) / d;
    if (u >= -1e-3 && v >= -1e-3 && u + v <= 1.002)
      return {
        p: [a[0] + u * (b[0] - a[0]) + v * (c[0] - a[0]), y, z],
        n: unit(mix(mix(m.N[t[0]], m.N[t[1]], u / (u + v || 1)), m.N[t[2]], v)),
      };
  }
  return null;
};
// splits triangles at a list of parallel cuts along f; returns [triangle, strip number]
const strips = (T, f, cuts) => {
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
const paneTris = (c) => c.ts.map((t) => t.map((v) => ({ p: glass.P[v], n: glass.N[v] })));

for (const t of refine(body, under.ts, { bend: 12, max: 0.4, min: 0.05 })) tri(part('Body', 'Mechanical'), ...t);
// grille: a real opening with full-width slats and four round lamps, in place of the maker's badge-shaped one
const LAMP = [0.4128, 0.5885]
  .flatMap((z) => [z, -z])
  .map((z) => {
    const c = panes.find((p) => p.mid[0] > 1.9 && p.mid[1] > 0.5 && Math.abs(p.mid[2] - z) < 0.03);
    let n = [0, 0, 0];
    for (const t of c.ts) for (const v of t) n = add(n, glass.N[v]);
    return { z, y: c.mid[1], x: c.lo[0], n: unit(n), outer: Math.abs(z) > 0.5, r: 0.0845 };
  });
{
  const hole = panels.find((p) => p.g === face),
    dark = hole.T.flatMap((t) => cutTri(body, t, hole.dark, true)),
    at = finder(face),
    back = 0.045,
    sh = part('Body', 'Trim'),
    k = [0.25, 0.25, 0.25, 1];
  for (const { l } of hole.dark) {
    const mid = at(...l.reduce((s, p) => [s[0] + p[0] / l.length, s[1] + p[1] / l.length], [0, 0]))?.p ?? [2, 0.61, 0];
    for (let i = 0; i < l.length; i++) {
      const a = at(...l[i]),
        b = at(...l[(i + 1) % l.length]);
      if (!a || !b) continue;
      const a2 = add(a.p, [1, 0, 0], -back),
        b2 = add(b.p, [1, 0, 0], -back),
        n = unit(cross(sub(b.p, a.p), [1, 0, 0])),
        into = [0, mid[1] - a.p[1], (mid[2] - a.p[2]) * 0.1];
      flat(sh, dot(n, into) > 0 ? [a.p, a2, b2, b.p] : [a.p, b.p, b2, a2], [0.5, 0.5, 0.5, 1]);
    }
  }
  const pts = dark.flat().map((v) => v.p),
    feat = ([, y, z]) => [1, y - 0.6, (y - 0.6) ** 2, z * z, z ** 4],
    n = 5,
    A = Array.from({ length: n }, () => Array(n + 1).fill(0));
  for (const p of pts) {
    const f = feat(p);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) A[i][j] += f[i] * f[j];
      A[i][n] += f[i] * p[0];
    }
  }
  for (let i = 0; i < n; i++) {
    let m = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[m][i])) m = r;
    [A[i], A[m]] = [A[m], A[i]];
    for (let r = 0; r < n; r++)
      if (r !== i) {
        const q = A[r][i] / A[i][i];
        for (let j = i; j <= n; j++) A[r][j] -= q * A[i][j];
      }
  }
  const X = (y, z) => feat([0, y, z]).reduce((s, v, i) => s + (v * A[i][n]) / A[i][i], 0);
  for (const t of dark) tri(sh, ...t.map((v) => ({ p: [X(v.p[1], v.p[2]) - back, v.p[1], v.p[2]], n: v.n, c: k })));
  const lo = Math.min(...pts.map((p) => p[1])),
    hi = Math.max(...pts.map((p) => p[1])),
    rows = 9;
  for (let i = 0; i < rows; i++) {
    const y = lerp(lo, hi, (i + 0.75) / (rows + 0.5)),
      zm = Math.max(...pts.filter((p) => Math.abs(p[1] - y) < 0.012).map((p) => Math.abs(p[2]))) - 0.004,
      blocked = (z) => LAMP.some((l) => Math.hypot(l.z - z, l.y - y) < l.r + 0.003);
    let run = [];
    const step = 0.012,
      flush = () => {
        for (let q = 0; q < run.length - 1; q++) {
          const [a, b] = [run[q], run[q + 1]],
            f = (z, d, h) => [X(y, z) - 0.006 - d, y + h - d * 0.12, z],
            m = part('Body', 'Trim'),
            c = [2.4, 2.4, 2.5, 1];
          flat(m, [f(a, 0, -0.0032), f(a, 0, 0.0032), f(b, 0, 0.0032), f(b, 0, -0.0032)], c);
          flat(m, [f(a, 0.03, 0.0032), f(b, 0.03, 0.0032), f(b, 0, 0.0032), f(a, 0, 0.0032)], [1.4, 1.4, 1.4, 1]);
          flat(m, [f(b, 0.03, -0.0032), f(a, 0.03, -0.0032), f(a, 0, -0.0032), f(b, 0, -0.0032)], [0.3, 0.3, 0.3, 1]);
        }
        run = [];
      };
    for (let z = -zm; z <= zm + 1e-6; z += (zm * 2) / Math.ceil((zm * 2) / step))
      if (blocked(z)) flush();
      else run.push(z);
    flush();
  }
}
for (const l of LAMP) {
  const F = facing([l.x - 0.004, l.y, l.z], l.n),
    r = l.r;
  lathe(
    part('Body', 'Trim'),
    rev([
      [r - 0.004, 0.012],
      [r, 0.008],
      [r, -0.05],
    ]),
    36,
    F,
    { c: [1.5, 1.5, 1.5, 1] },
  );
  lathe(
    part('Body', 'Chrome'),
    rev([
      [r - 0.0095, 0.004],
      [r - 0.007, 0.0125],
      [r - 0.004, 0.012],
    ]),
    36,
    F,
  );
  const R = r - 0.0095,
    glow = (d, k) => {
      const e = d / R,
        rib = 0.78 + 0.44 * (k & 1);
      return l.outer
        ? (0.2 + 0.72 * Math.exp(-((e / 0.5) ** 2))) * rib
        : (0.035 + 0.09 * Math.exp(-((e / 0.45) ** 2))) * rib;
    },
    n = 14,
    dome = (d) => 0.004 + 0.012 * (1 - (d / R) ** 2);
  // vertical flutes across the glass: alternate strips glow a little more and less
  for (let i = 0; i < n; i++) {
    const x0 = lerp(-R, R, i / n),
      x1 = lerp(-R, R, (i + 1) / n),
      m = 8,
      Y = (x, j) => Math.sqrt(Math.max(0, R * R - x * x)) * lerp(-1, 1, j / m),
      V = (x, y) => ({
        ...F([x, y, dome(Math.hypot(x, y))], unit([(x / R) * 0.35, (y / R) * 0.35, 1])),
        c: [1, 1, 1, glow(Math.hypot(x, y), i)],
      });
    for (let j = 0; j < m; j++)
      quad(part('Body', 'Headlight'), V(x0, Y(x0, j)), V(x1, Y(x1, j)), V(x1, Y(x1, j + 1)), V(x0, Y(x0, j + 1)));
  }
}
// front indicators and fog lamps keep their shape from the source
for (const c of panes.filter((p) => p.mid[0] > 1.9 && p.mid[1] < 0.5))
  for (const t of paneTris(c))
    c.mid[1] > 0.38
      ? tri(part('Body', 'Signallight'), ...t.map((v) => ({ ...v, c: [1, 1, 1, 0.7] })))
      : tri(part('Body', 'Lens'), ...t.map((v) => ({ ...v, c: [1, 0.72, 0.18, 1] })));
// tail lamps: reversing lamp, two rows of red, indicator round the corner; ribbed like moulded lenses of the time
for (const c of panes.filter((p) => p.mid[0] < -1.9)) {
  const Y = [],
    y0 = c.lo[1],
    y1 = c.hi[1],
    n = 17;
  for (let i = 1; i < n; i++) Y.push(lerp(y0, y1, i / n));
  const Z = [0.336, 0.343, 0.612, 0.619];
  for (const [t, z] of strips(paneTris(c), (p) => Math.abs(p[2]), Z))
    for (const [u, y] of strips([t], (p) => p[1], Y)) {
      if (z === 1 || z === 3 || (y === 7 && z < 4)) {
        tri(part('Body', 'Trim'), ...u);
        continue;
      }
      const rib = y & 1 ? 0.8 : 1.1,
        bulb = (p) => Math.exp(-(((Math.abs(p[2]) - 0.48) / 0.1) ** 2) - ((p[1] - lerp(y0, y1, 0.72)) / 0.05) ** 2);
      tri(
        part('Body', z === 0 ? 'Lens' : z === 2 ? 'Brakelight' : 'Signallight'),
        ...u.map((v) => ({
          ...v,
          c:
            z === 0
              ? [rib, rib, rib * 1.02, 1]
              : [1, 1, 1, z === 4 ? 0.55 * rib : rib * (y > 7 ? 0.28 + 0.42 * bulb(v.p) : 0.2)],
        })),
      );
    }
}
// wing, mirrors, cabin. The steering wheel moves to the right-hand side.
const [, seatL, seatR, mirL, mirR, binnacle, liner, wheel, wing, stalk, dash] = comps,
  shade = (v) => {
    const l = 0.35 + at(soft, ...v.uv) / 70;
    return [l, l, l, 1];
  };
for (const t of weld(refine(body, wing.ts))) tri(paint, ...t);
for (const c of [mirL, mirR])
  for (const t of weld(refine(body, c.ts, { bend: 3 })))
    tri(t.every((v) => v.n[0] < -0.8) ? part('Body', 'Mirror') : paint, ...t);
for (const [c, k, name] of [
  [seatL, 2.6, 'Interior 1'],
  [seatR, 2.6, 'Interior 1'],
  [binnacle, 1],
  [liner, 2],
  [wheel, 1],
  [stalk, 1],
  [dash, 1.2],
  ...comps
    .slice(11)
    .filter((c) => c.lo[0] > -1.8 && c.hi[0] < 1.9)
    .map((c) => [c, 1]),
]) {
  const flip = c === wheel || c === binnacle || c === stalk;
  for (const t of c.ts) {
    const q = t.map((_, i) => {
      const v = corner(
          body,
          t,
          [0, 1, 2].map((j) => +(j === i)),
        ),
        s = shade(v).map((x, j) => (j < 3 ? x * k : 1));
      return flip ? { p: [v.p[0], v.p[1], -v.p[2]], n: [v.n[0], v.n[1], -v.n[2]], c: s } : { ...v, c: s };
    });
    flip ? tri(part('Body', 'Interior 1'), q[0], q[2], q[1]) : tri(part('Body', 'Interior 1'), ...q);
  }
}
// plates, wipers, exhaust, aerial
const plate = (x, y, tilt, dir) => {
  const w = 0.25,
    h = 0.06,
    t = [Math.sin(tilt) * -dir, Math.cos(tilt), 0],
    n = [Math.cos(tilt) * dir, Math.sin(tilt), 0],
    P = (a, b, d, uv) => ({
      p: add(add([x, y, 0], t, b * h), n, d).map((v, i) => (i === 2 ? -dir * a * w : v)),
      n,
      uv,
    });
  quad(
    part('Body', 'License'),
    P(-1, -1, 0.006, [0, 1]),
    P(1, -1, 0.006, [1, 1]),
    P(1, 1, 0.006, [1, 0]),
    P(-1, 1, 0.006, [0, 0]),
  );
  box(part('Body', 'Trim'), [x, y, 0], [0.005, h + 0.005, w + 0.005], [n, t, [0, 0, 1]]);
};
plate(2.166, 0.415, 0, 1);
plate(-2.058, 0.64, 0.12, -1);
{
  const screen = hitX(glass, panes.find((c) => c.mid[0] > 0.4 && c.mid[0] < 0.9 && c.n > 100).ts);
  for (const [z0, z1, y0, y1] of [
    [-0.5, 0.02, 0.945, 0.915],
    [0.02, 0.52, 0.93, 0.95],
  ]) {
    const L = [];
    for (let i = 0; i <= 10; i++) {
      const h = screen(lerp(y0, y1, i / 10), lerp(z0, z1, i / 10));
      if (h) L.push(add(h.p, h.n, 0.011));
    }
    if (L.length > 2) {
      rod(part('Body', 'Trim'), L, 0.0055, 5);
      const m = L[Math.floor(L.length / 2)];
      rod(part('Body', 'Trim'), [add(m, [0, 0.004, 0]), add(m, [0.12, -0.05, z0 < 0 ? 0.16 : 0.16])], 0.006, 5);
    }
  }
}
for (const z of [-0.47, -0.395]) {
  const F = facing([-2.02, 0.235, z], [-1, -0.04, 0]);
  lathe(
    part('Body', 'Chrome'),
    rev([
      [0.026, 0.1],
      [0.0275, 0.112],
      [0.0305, 0.112],
      [0.0315, 0.106],
      [0.0315, -0.12],
    ]),
    20,
    F,
  );
  lathe(
    part('Body', 'Trim'),
    rev([
      [0, 0.02],
      [0.026, 0.02],
      [0.026, 0.1],
    ]),
    20,
    F,
    { c: [0.3, 0.3, 0.3, 1] },
  );
}

// ---------- wheels: cross-spoke centres in deep polished rims ----------
const WHEELS = {};
for (const [e, x] of [
  ['Front', WHEEL.front],
  ['Rear', WHEEL.rear],
])
  for (const s of [-1, 1])
    WHEELS['Wheel' + e + (s > 0 ? 'R' : 'L')] = { p: [x, WHEEL.r, s * (WHEEL.out - WHEEL.w / 2)], s };
for (const [name, { p: o, s }] of Object.entries(WHEELS)) {
  const F = (p, n) => ({ p: [o[0] + p[0] * s, o[1] + p[1], o[2] + p[2] * s], n: [n[0] * s, n[1], n[2] * s] }),
    R = WHEEL.r,
    q = WHEEL.rim,
    h = WHEEL.w / 2,
    side = part(name, 'Tireside'),
    tread = part(name, 'Tiretread'),
    lip = part(name, 'Rim'),
    spoke = part(name, 'Spoke');
  const wall = [
    [q - 0.004, h - 0.016],
    [q + 0.004, h - 0.006],
    [q + 0.012, h - 0.004],
    [q + 0.014, h - 0.0015],
    [q + 0.03, h],
    [q + 0.034, h - 0.0012],
    [q + 0.052, h - 0.003],
    [R - 0.012, h - 0.011],
    [R - 0.003, h - 0.024],
  ];
  const T = [
    [R - 0.003, h - 0.024],
    [R, h - 0.04],
  ];
  for (const g of [0.044, 0.0, -0.044])
    T.push([R, g + 0.0055], [R - 0.007, g + 0.0035], [R - 0.007, g - 0.0035], [R, g - 0.0055]);
  T.push([R, 0.04 - h], [R - 0.003, 0.024 - h]);
  lathe(side, rev(wall), 48, F);
  lathe(tread, rev(T), 48, F, { cr: 0.6 });
  lathe(
    side,
    wall.map(([r, z]) => [r, -z]).filter((_, i) => i % 2 === 0),
    32,
    F,
  );
  lathe(
    lip,
    rev([
      [0.178, -0.09],
      [0.19, -0.02],
      [0.192, 0.012],
      [0.2, 0.018],
      [q - 0.0165, 0.022],
      [q - 0.0135, 0.03],
      [q - 0.0115, h - 0.03],
      [q - 0.008, h - 0.019],
      [q - 0.006, h - 0.0125],
      [q - 0.002, h - 0.0105],
      [q + 0.0015, h - 0.0115],
      [q + 0.001, h - 0.018],
    ]),
    48,
    F,
    { cr: 0.8 },
  );
  const N = 16,
    Zs = (r) => 0.026 + 0.03 * (1 - Math.max(0, (r - 0.05) / 0.155) ** 1.6),
    at2 = (r, a, z) => [r * Math.cos(a), r * Math.sin(a), z];
  for (let k = 0; k < N; k++)
    for (const d of [-1, 1]) {
      const a0 = (k / N) * Math.PI * 2,
        a1 = a0 + (d * 1.32 * Math.PI * 2) / N,
        p0 = at2(0.045, a0, 0),
        p1 = at2(0.2, a1, 0),
        dir = unit(sub(p1, p0)),
        n = [-dir[1], dir[0], 0],
        L = 3,
        ring = (t) => {
          const c = mix(p0, p1, t),
            z = Zs(Math.hypot(c[0], c[1])),
            w = lerp(0.0052, 0.0042, t),
            g = (x, dz) => add([c[0], c[1], z + dz], n, x);
          return [
            g(-w * 1.35, -0.016),
            g(-w, -0.003),
            g(-w * 0.45, 0),
            g(w * 0.45, 0),
            g(w, -0.003),
            g(w * 1.35, -0.016),
          ];
        };
      for (let i = 0; i < L; i++) {
        const A = ring(i / L),
          B = ring((i + 1) / L);
        for (let j = 0; j < 5; j++) {
          const nn = unit(cross(sub(B[j], A[j]), sub(A[j + 1], A[j]))),
            v = (p) => F(p, nn[2] < 0 && j === 2 ? nn.map((x) => -x) : nn);
          quad(spoke, v(A[j]), v(B[j]), v(B[j + 1]), v(A[j + 1]));
        }
      }
    }
  lathe(
    spoke,
    rev(
      [
        [0, 0.066],
        [0.0, 0.066],
        [0.036, 0.064],
        [0.047, 0.058],
        [0.051, 0.05],
        [0.053, 0.03],
      ].slice(1),
    ),
    30,
    F,
  );
  lathe(
    lip,
    rev([
      [0, 0.079],
      [0.017, 0.0785],
      [0.02, 0.076],
      [0.0265, 0.076],
      [0.0285, 0.073],
      [0.0285, 0.062],
    ]),
    6,
    F,
    { cr: 0.97 },
  );
  for (let k = 0; k < 30; k++) {
    const a = ((k + 0.5) / 30) * Math.PI * 2,
      c = at2(0.2025, a, 0.0195);
    lathe(
      lip,
      rev([
        [0, 0.0042],
        [0.0022, 0.0036],
        [0.0034, 0.001],
        [0.0034, 0],
      ]),
      6,
      (p, n) => F(add(p, c), n),
    );
  }
  lathe(
    part(name, 'Disc'),
    rev([
      [0.07, -0.02],
      [0.074, -0.012],
      [0.148, -0.012],
      [0.148, -0.034],
    ]),
    40,
    F,
  );
  lathe(
    part(name, 'Mechanical'),
    rev([
      [0, -0.03],
      [0.186, -0.045],
    ]),
    28,
    F,
    { c: [0.2, 0.2, 0.2, 1] },
  );
  lathe(
    part(name, 'Disc'),
    rev([
      [0, 0.0],
      [0.055, 0.0],
      [0.07, -0.014],
    ]),
    24,
    F,
    { c: [0.5, 0.5, 0.5, 1] },
  );
  {
    const g = part(name + '/BrakePad', 'Brake'),
      a = Math.PI * (/Front/.test(name) === s > 0 ? 1 : 0);
    lathe(
      g,
      rev([
        [0.1, -0.03],
        [0.1, 0.004],
        [0.108, 0.009],
        [0.152, 0.009],
        [0.16, 0.002],
        [0.16, -0.03],
      ]),
      8,
      F,
      { a0: a - 0.42, a1: a + 0.42 },
    );
  }
}

stage('cut');
// ---------- file ----------
const writeGlb = (file) => {
  const chunks = [],
    views = [],
    acc = [],
    names = [],
    mats = [],
    meshes = [],
    kids = new Map();
  let off = 0;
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
  let tris = 0;
  const count = {};
  for (const g of out.values()) {
    const o = WHEELS[g.node.split('/')[0]]?.p ?? [0, 0, 0],
      n = g.V.length,
      P = new Float32Array(n * 3),
      N = new Float32Array(n * 3);
    if (!g.I.length) continue;
    const y = g.node === 'Body' ? -DROP : 0;
    g.V.forEach((v, i) => {
      P.set([v.p[0] - o[0], v.p[1] + y - o[1], v.p[2] - o[2]], i * 3);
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
    tris += g.I.length / 3;
    count[g.mat] = (count[g.mat] ?? 0) + g.I.length / 3;
  }
  const nodes = [{ name: 'Car', children: [] }],
    node = (n) => {
      nodes.push(n);
      return nodes.length - 1;
    };
  for (const [name, ms] of kids) {
    const [w, sub] = name.split('/'),
      W = WHEELS[w];
    let parent = 0;
    if (W) {
      let i = nodes.findIndex((x) => x.name === w);
      if (i < 0) {
        i = node({ name: w, translation: W.p, children: [] });
        nodes[0].children.push(i);
      }
      parent = i;
    }
    for (const m of ms) nodes[parent].children.push(node({ name: W ? (sub ?? 'Rim') : name, mesh: m }));
  }
  const j = {
    asset: { version: '2.0', generator: 'tools/build-retro.mjs' },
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
  fs.writeFileSync(new URL(file, root), Buffer.concat([h, js, bh, bin]));
  stage('done');
  console.log(
    'arch lip points',
    arches.map((a) => a.l.length).join(),
    file,
    `${((28 + js.length + bin.length) / 1e6).toFixed(2)} MB, ${tris} triangles`,
    count,
  );
};
writeGlb('public/car/retro.glb');
