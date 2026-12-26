// Turns one square of the map into triangles. Runs in a worker, so no three.js and no page access here.
import earcut from 'earcut';
import { GeoCore, rng } from '../geo-core.js';
import { LANDMARKS, addLetters } from './landmarks.js';
import { moods, MAIN, WINDOWS } from './mood.js';
import { GIVES } from '../give.js';
import { lives } from '../folk.js';
import { waterLevel } from './grid.js';
import { paving, pave, placed, Paving, CONCRETE, TURNS, DECK } from './paving.js';
export const KERB = 0.15,
  GLOW = 64,
  FL = 3.2,
  SIGN_COLS = 5,
  SIGN_ROWS = 42;
export const UPSTAIRS = Array.from({ length: 28 }, (_, i) => 73 + i); // the boards that may hang over the shops where none were chosen
const TONES = [
  [0.58, 0.52, 0.42],
  [0.66, 0.6, 0.5],
  [0.5, 0.46, 0.42],
  [0.68, 0.58, 0.4],
  [0.55, 0.4, 0.32],
  [0.6, 0.62, 0.62],
  [0.42, 0.5, 0.47],
  [0.7, 0.66, 0.6],
  [0.6, 0.44, 0.44],
  [0.46, 0.52, 0.6],
  [0.7, 0.55, 0.36],
  [0.32, 0.48, 0.5],
  [0.62, 0.3, 0.22],
  [0.34, 0.46, 0.3],
  [0.74, 0.73, 0.7],
  [0.55, 0.32, 0.4],
  [0.72, 0.6, 0.2],
  [0.3, 0.38, 0.58],
];
const BLUE = [0.05, 0.28, 0.42],
  DARK = [0.03, 0.03, 0.035],
  STEEL = [0.32, 0.33, 0.35],
  STONE = [0.17, 0.165, 0.17],
  U4 = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ],
  glow = (r, g, b) => [GLOW + r, GLOW + g, GLOW + b],
  mul = (t, k) => t.map((v) => v * k);

export class Ground {
  constructor(map, bin) {
    Object.assign(this, { b: map.box, s: map.step, w: map.hw, h: map.hh });
    this.d = new Float32Array(bin, map.heights[0], map.heights[1]);
    this.map = map;
    this.bin = bin;
    if (map.letters) addLetters(map.letters);
  }
  // what lies at a point: 0 open land, 1 footpath, 2 road, 3 building, 4 grass, 5 campus
  kind(x, z) {
    const W = Math.round(this.b.x1 - this.b.x0);
    if (!this.cells) {
      this.cells = new Uint8Array(W * Math.round(this.b.z1 - this.b.z0));
      const r = new Uint16Array(this.bin, this.map.surface[0], this.map.surface[1]);
      for (let i = 0, o = 0; i < r.length; i += 2) {
        if (r[i]) this.cells.fill(r[i], o, o + r[i + 1]);
        o += r[i + 1];
      }
    }
    return this.cells[Math.floor(z - this.b.z0) * W + Math.floor(x - this.b.x0)] ?? 0;
  }
  y(x, z) {
    const fx = Math.max(0, Math.min(this.w - 1.001, (x - this.b.x0) / this.s)),
      fz = Math.max(0, Math.min(this.h - 1.001, (z - this.b.z0) / this.s)),
      i = Math.floor(fx),
      j = Math.floor(fz),
      u = fx - i,
      v = fz - j,
      k = j * this.w + i,
      d = this.d;
    return (d[k] * (1 - u) + d[k + 1] * u) * (1 - v) + (d[k + this.w] * (1 - u) + d[k + this.w + 1] * u) * v;
  }
  n(x, z) {
    const gx = (this.y(x + 4, z) - this.y(x - 4, z)) / 8,
      gz = (this.y(x, z + 4) - this.y(x, z - 4)) / 8,
      l = Math.hypot(gx, 1, gz);
    return [-gx / l, 1 / l, -gz / l];
  }
}
// smaller vertices: colours as square roots in a byte each, the fourth byte is glow
const i8 = (a, thin) => {
  const n = a.length / 3,
    o = new Int8Array(n * 4);
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 3; k++) o[i * 4 + k] = Math.max(-127, Math.min(127, Math.round(a[i * 3 + k] * 127)));
  if (thin) for (let i = 0; i < n; i++) o[i * 4 + 3] = thin[i];
  return o;
};
const b = (v) => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(Math.sqrt(v) * 255)),
  col = (a) => {
    const n = a.length / 3,
      o = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      let r = a[i * 3],
        g = a[i * 3 + 1],
        c = a[i * 3 + 2],
        e = 0;
      if (r >= GLOW / 2) {
        r -= GLOW;
        g -= GLOW;
        c -= GLOW;
        const m = Math.max(r, g, c, 0.1);
        e = Math.max(1, Math.min(255, Math.round((m / 24) * 255)));
        r /= m;
        g /= m;
        c /= m;
      }
      o[i * 4] = b(r);
      o[i * 4 + 1] = b(g);
      o[i * 4 + 2] = b(c);
      o[i * 4 + 3] = e;
    }
    return o;
  };
export { col, u8 };
const u8 = (a) => {
    const o = new Uint8Array(a.length);
    for (let i = 0; i < a.length; i++) o[i] = Math.max(0, Math.min(255, Math.round(a[i] * 255)));
    return o;
  },
  index = (a, n) => (n < 65536 ? Uint16Array.from(a) : Uint32Array.from(a));
// the ball that holds all points: x, y, z and its radius, as three.js would work it out
const ball = (p) => {
  const c = [0, 1, 2].map((k) => {
    let lo = 1e9,
      hi = -1e9;
    for (let i = k; i < p.length; i += 3) {
      if (p[i] < lo) lo = p[i];
      if (p[i] > hi) hi = p[i];
    }
    return (lo + hi) / 2;
  });
  let r = 0;
  for (let i = 0; i < p.length; i += 3)
    r = Math.max(r, (p[i] - c[0]) ** 2 + (p[i + 1] - c[1]) ** 2 + (p[i + 2] - c[2]) ** 2);
  return [...c, Math.sqrt(r)];
};
const PLAIN = new Set(['tone0', 'tone1', 'fine', 'show']); // toneMaterial draws them, which looks at the fourth byte of the normal (geo-core.js)
export const pack = (mat, g, extra = {}) => ({
  mat,
  ball: ball(g.pos),
  p: Float32Array.from(g.pos),
  n: i8(g.nor, PLAIN.has(mat) && g.thin),
  i: index(g.idx, g.n),
  ...extra,
});

const BULBS = [
  [9, 5.4, 1.8],
  [9, 5.4, 1.8],
  [9, 1.2, 0.5],
  [1.2, 3.2, 9],
  [9, 6.6, 3.4],
  [1.4, 7, 2.2],
];
// where the strings of lights hang: every 27 m from Goodluck Chowk to the college gate
const strings = (map) =>
  (map.strings ??= (() => {
    const out = [],
      n = map.names.findIndex((q) => q[1] === 'FC Road');
    if (n < 0) return out;
    let k = 0;
    for (const { n: name, w, p } of map.roads) {
      if (name !== n) continue;
      let acc = 13;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const dx = p[i + 2] - p[i],
          dz = p[i + 3] - p[i + 1],
          L = Math.hypot(dx, dz);
        while (acc < L) {
          const x = p[i] + (dx * acc) / L,
            z = p[i + 1] + (dz * acc) / L;
          if (z < 300 && z > -215 && map.signals.every((s) => Math.hypot(s.x - x, s.z - z) > 22))
            out.push([x, z, -dz / L, dx / L, w, k++]);
          acc += 27;
        }
        acc -= L;
      }
    }
    return out;
  })());
export function buildTile(map, bin, t, G = new Ground(map, bin), goesOn = () => false) {
  const out = [],
    props = [],
    trees = [],
    collide = [],
    y = (x, z) => G.y(x, z),
    I16 = (r) => new Int16Array(bin, r[0], r[1]),
    streets = paving(map);
  // --- ground: three skins cut from the same cells
  const flat = (part, lift) => {
    const v = I16(part.v),
      n = v.length / 2,
      p = new Float32Array(n * 3),
      nr = new Int8Array(n * 4),
      pk = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      const x = t.x + v[i * 2] / 200,
        z = t.z + v[i * 2 + 1] / 200,
        k = G.n(x, z);
      p[i * 3] = x;
      p[i * 3 + 1] = y(x, z) + lift;
      p[i * 3 + 2] = z;
      nr[i * 4] = k[0] * 127;
      nr[i * 4 + 1] = k[1] * 127;
      nr[i * 4 + 2] = k[2] * 127;
    }
    const src = new Uint16Array(bin, part.i[0], part.i[1]),
      idx = new Uint32Array(src.length);
    for (let i = 0; i < src.length; i += 3) {
      const [a, b, c] = [src[i], src[i + 1], src[i + 2]],
        up =
          (p[b * 3] - p[a * 3]) * (p[c * 3 + 2] - p[a * 3 + 2]) -
            (p[b * 3 + 2] - p[a * 3 + 2]) * (p[c * 3] - p[a * 3]) <
          0;
      idx[i] = a;
      idx[i + 1] = up ? b : c;
      idx[i + 2] = up ? c : b;
    }
    return { p, n: nr, pk, i: idx };
  };
  // more: { p, n, pk, i }, whose corners are counted from 0
  const join = (a, more) => {
    const both = (T, x, y) => {
        const r = new T(x.length + y.length);
        r.set(x);
        r.set(y, x.length);
        return r;
      },
      first = a.p.length / 3,
      all = first + more.p.length / 3;
    return {
      p: both(Float32Array, a.p, more.p),
      n: both(Int8Array, a.n, more.n),
      pk: both(Uint8Array, a.pk, more.pk),
      i: both(
        all < 65536 ? Uint16Array : Uint32Array,
        a.i,
        more.i.map((q) => q + first),
      ),
    };
  };
  const M = { n: 0, pos: [], nor: [], pk: [], idx: [] },
    mk = I16(t.mark); // painted lines lie a finger above the asphalt
  for (let i = 0; i < mk.length; i += 7) {
    const x = t.x + mk[i] / 200,
      z = t.z + mk[i + 1] / 200,
      tx = mk[i + 2] / 16384,
      tz = mk[i + 3] / 16384,
      a = mk[i + 4] / 200,
      b = mk[i + 5] / 200,
      kind = mk[i + 6],
      seg = Math.max(1, Math.round(a / 2)),
      // what shows through worn paint
      under = streets.road(x, z)?.q.road ?? 0,
      base = M.n,
      lift = kind === 2 ? 0.07 : kind === 3 ? 0.008 : 0.014;
    for (let k = 0; k <= seg; k++)
      for (const s of [-1, 1]) {
        const u = -a + (2 * a * k) / seg,
          px = x + tx * u - tz * b * s,
          pz = z + tz * u + tx * b * s,
          nn = G.n(px, pz);
        M.pos.push(px, y(px, pz) + (kind === 2 && (k === 0 || k === seg) ? 0.012 : lift), pz);
        M.nor.push(nn[0] * 127, nn[1] * 127, nn[2] * 127, 0);
        M.pk.push((s + 1) * 127.5, (k / seg) * 255, kind + 1, under);
        M.n++;
      }
    for (let k = 0; k < seg; k++) {
      const q = base + k * 2;
      M.idx.push(q, q + 1, q + 3, q, q + 3, q + 2);
    }
  }
  if (t.g[0].i[1])
    out.push({
      mat: 'road',
      ...join(pave(streets, flat(t.g[0], 0), false), { p: M.pos, n: M.nor, pk: M.pk, i: M.idx }),
    });
  let paved = t.g[1].i[1]
    ? pave(streets, flat(t.g[1], KERB), true)
    : { p: new Float32Array(0), n: new Int8Array(0), pk: new Uint8Array(0), i: new Uint32Array(0) };
  // shopkeepers pave the strip between their door and the footpath, each house as it likes
  {
    const at = (x, z) => G.kind(x, z),
      P = [],
      N = [],
      K = [],
      I = [];
    for (const b of t.b ?? [])
      for (const [e, k, n] of b.f ?? []) {
        const m = b.p.length / 2,
          j = (e + 1) % m,
          ax = b.p[e * 2],
          az = b.p[e * 2 + 1],
          bx = b.p[j * 2],
          bz = b.p[j * 2 + 1],
          L = Math.hypot(bx - ax, bz - az),
          nx = (bz - az) / L,
          nz = -(bx - ax) / L,
          q = (s) => [bx + (ax - bx) * s, bz + (az - bz) * s],
          [cx, cz] = q((k + 0.5) / n),
          look = Paving.shop(b.id),
          turn = Math.round((Math.atan2(az - bz, ax - bx) / Math.PI) * 127);
        let d = 0.4;
        while (d < 8 && ![1, 2, 3].includes(at(cx + nx * (d + 0.4), cz + nz * (d + 0.4)))) d += 0.4;
        if (d >= 8) d = 2.4;
        else d += 0.5;
        if (at(cx + nx * d, cz + nz * d) === 2) d -= 0.7;
        const o = P.length / 3,
          at4 = [];
        for (let v = 0; v < 4; v++)
          for (const s of [k / n, (k + 1) / n]) {
            const [x, z] = q(s),
              X = x + (nx * d * v) / 3,
              Z = z + (nz * d * v) / 3,
              u = G.n(X, Z);
            P.push(X, y(X, Z) + KERB + 0.025, Z);
            N.push(u[0] * 127, u[1] * 127, u[2] * 127, turn);
            at4.push({ s: s * L, l: (d * v) / 3 });
          }
        for (const [l, s] of placed(at4).at) K.push(l, s, 128 + look, 0);
        for (let v = 0; v < 3; v++) {
          const c = o + v * 2;
          I.push(c, c + 2, c + 1, c + 1, c + 2, c + 3);
        }
      }
    if (I.length) {
      const f = (i) =>
        (P[I[i + 1] * 3 + 2] - P[I[i] * 3 + 2]) * (P[I[i + 2] * 3] - P[I[i] * 3]) -
        (P[I[i + 1] * 3] - P[I[i] * 3]) * (P[I[i + 2] * 3 + 2] - P[I[i] * 3 + 2]);
      for (let i = 0; i < I.length; i += 3) if (f(i) < 0) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]];
      paved = join(paved, { p: P, n: N, pk: K, i: I });
    }
  }
  if (paved.i.length) out.push({ mat: 'walk', ...paved, i: index(paved.i, paved.p.length / 3) });
  if (t.g[2].i[1]) {
    const l = flat(t.g[2], KERB - 0.01),
      ty = new Uint8Array(bin, t.g[2].t[0], t.g[2].t[1]);
    for (let i = 0; i < ty.length; i++) {
      l.pk[i * 4] = ty[i] === 1 ? 255 : 0;
      l.pk[i * 4 + 1] = ty[i] === 2 ? 255 : 0;
    }
    l.i = index(l.i, l.p.length / 3);
    out.push({ mat: 'land', ...l });
  }
  if (t.water) {
    const v = new Int16Array(bin, ...t.water.v),
      level = waterLevel(map.river),
      p = new Float32Array((v.length / 2) * 3);
    for (let i = 0; i < v.length / 2; i++) {
      const x = t.x + v[i * 2] / 200,
        z = t.z + v[i * 2 + 1] / 200;
      p.set([x, level(x, z), z], i * 3);
    }
    // seen from above, whichever way round the builder has cut it
    const i = Uint16Array.from(new Uint16Array(bin, ...t.water.i));
    for (let k = 0; k < i.length; k += 3) {
      const [a, b, c] = [i[k] * 3, i[k + 1] * 3, i[k + 2] * 3];
      if ((p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2]) < 0)
        [i[k + 1], i[k + 2]] = [i[k + 2], i[k + 1]];
    }
    out.push({ mat: 'water', p, i });
  }

  // S: seen in wet reflections, D: detail that is not, F: fine detail drawn only near the car, show: light that changes its colour (shows.js). All use the plain material.
  const S = new GeoCore({ tone: 3 }),
    D = new GeoCore({ tone: 3 }),
    F = new GeoCore({ tone: 3 }),
    show = new GeoCore({ tone: 3 }),
    wall = new GeoCore({ info: 4, tone: 3 }),
    shop = new GeoCore({ info: 4 }),
    sign = new GeoCore({ glow: 1 }),
    board = new GeoCore({ glow: 1 }),
    sig = new GeoCore({ sg: 4 }),
    haze = new GeoCore(),
    shade = new GeoCore();
  const seg = (ax, az, bx, bz, tag) => collide.push([ax, az, bx, bz, tag]),
    post = (x, z, r, tag) => collide.push([x, z, r, tag]);
  // What gives way when a car hits it (src/world/give.js) and who leaps aside (src/world/folk.js), each { kind, x, y, z, posts, tris, ... }: which of `collide` are its posts, and for each mesh from where to where
  // the corners of its triangles are listed in `i`. prop: its number in `props`. light: where its light on the ground comes from. ropes: what hangs between it and
  // another post, { a, b: where its two ends are, posts: the numbers of the things that hold them, tris }
  const things = [],
    parts = { tone0: S, tone1: D, fine: F, sig, board, haze, shade },
    drawn = (make) => {
      const from = Object.entries(parts).map(([k, g]) => [k, g, g.idx.length]);
      make();
      return Object.fromEntries(from.filter(([, g, n]) => g.idx.length > n).map(([k, g, n]) => [k, [n, g.idx.length]]));
    },
    own = (kind, x, y, z, make, more) => {
      const n = collide.length,
        tris = drawn(make);
      things.push({ kind, x, y, z, posts: [n, collide.length], tris, ...more });
      return things.length - 1;
    },
    ropes = [];
  // a lettered board: key into the atlas, centre, size, and the way it faces
  const put = (key, cx, cy, cz, w, h, head, g = 0.8, both) => {
    const r = map.boards?.items[key];
    if (!r) return;
    const [W, H] = map.boards.size,
      n = [Math.cos(head), 0, Math.sin(head)],
      q = (n, s) => {
        const t = [n[2], -n[0]],
          e = 0.012;
        const P = (a, b) => [cx + (t[0] * a * w) / 2 + n[0] * e, cy + (b * h) / 2, cz + (t[1] * a * w) / 2 + n[2] * e];
        board.quad(
          P(-1, -1),
          P(1, -1),
          P(1, 1),
          P(-1, 1),
          [
            [r[0] / W, 1 - (r[1] + r[3]) / H],
            [(r[0] + r[2]) / W, 1 - (r[1] + r[3]) / H],
            [(r[0] + r[2]) / W, 1 - r[1] / H],
            [r[0] / W, 1 - r[1] / H],
          ],
          { glow: g },
          n,
        );
      };
    q(n);
    if (both) q([-n[0], 0, -n[2]]);
  };

  const bar = (x, h0, h1, z, r, tone) => {
    const mid = [x, (h0 + h1) / 2, z];
    for (let k = 0; k < 3; k++) {
      const a = k * 2.0944 + 0.4,
        c = a + 2.0944,
        q = (w, h) => [x + Math.cos(w) * r * 1.3, h, z + Math.sin(w) * r * 1.3];
      F.quad(
        q(c, h0),
        q(a, h0),
        q(a, h1),
        q(c, h1),
        U4,
        { tone },
        [Math.cos(a + 1.0472), 0, Math.sin(a + 1.0472)],
        [r, mid],
      );
    }
  }; // a thin upright, three sides

  // the soft dark patch under anything that stands on the ground
  const under = (x, z, h, l, w, lift) => {
    const c = Math.cos(h),
      q = Math.sin(h),
      P = (a, b) => {
        const px = x + c * a * l - q * b * w,
          pz = z + q * a * l + c * b * w;
        return [px, y(px, pz) + lift, pz];
      };
    shade.quad(P(-1, 1), P(1, 1), P(1, -1), P(-1, -1), U4, {}, [0, 1, 0]);
  };

  // --- kerbs
  const kb = I16(t.kerb);
  for (let i = 0; i < kb.length; i += 5) {
    const ax = t.x + kb[i] / 200,
      az = t.z + kb[i + 1] / 200,
      bx = t.x + kb[i + 2] / 200,
      bz = t.z + kb[i + 3] / 200,
      c = kb[i + 4],
      L = Math.hypot(bx - ax, bz - az);
    if (L < 0.01) continue;
    const nx = (bz - az) / L,
      nz = -(bx - ax) / L,
      ya = y(ax, az),
      yb = y(bx, bz),
      w = 0.2,
      tone = { tone: c === 0 ? [0.27, 0.26, 0.24] : c === 1 ? [0.62, 0.33, 0.015] : [0.03, 0.03, 0.03] };
    const P = (x, z, h) => [x, h, z];
    D.quad(
      P(bx, bz, yb - 0.03),
      P(ax, az, ya - 0.03),
      P(ax, az, ya + KERB + 0.012),
      P(bx, bz, yb + KERB + 0.012),
      U4,
      tone,
      [-nx, 0, -nz],
    );
    D.quad(
      P(bx, bz, yb + KERB + 0.012),
      P(ax, az, ya + KERB + 0.012),
      P(ax + nx * w, az + nz * w, ya + KERB + 0.012),
      P(bx + nx * w, bz + nz * w, yb + KERB + 0.012),
      U4,
      tone,
      [0, 1, 0],
    );
  }

  // --- buildings
  for (const b of t.b ?? []) building(b);
  function building(b) {
    const r = rng(b.id + 7),
      n = b.p.length / 2,
      near = Math.min(...b.d),
      H = b.lv * FL + 0.35,
      y0 = b.y - 0.5 - (b.o ?? 0);
    if (near < 90)
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        seg(b.p[i * 2], b.p[i * 2 + 1], b.p[j * 2], b.p[j * 2 + 1], 'building');
      }
    if (b.k && LANDMARKS[b.k]) return;
    const main = b.f?.some((f) => f[6] === 0),
      tone = TONES[Math.floor(r() * TONES.length)],
      seed = r(),
      glassy = b.lv >= 4 && main && r() < 0.35,
      wada = !glassy && b.lv <= 3 && r() < 0.16,
      style = glassy ? 1 : wada ? 2 : 0,
      lit = (main ? 0.4 + r() * 0.25 : 0.26 + r() * 0.3) * WINDOWS[Math.min(2, ...(b.f ?? []).map((f) => f[6]))],
      info = [seed, b.lv / 32, style / 2, lit],
      shops = new Map();
    (b.f ?? []).forEach((f) => {
      if (!shops.has(f[0])) shops.set(f[0], []);
      shops.get(f[0]).push(f);
    });
    const W2 = wada ? [0.62, 0.52, 0.36] : tone;
    let u = 0;
    const acs = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n,
        ax = b.p[i * 2],
        az = b.p[i * 2 + 1],
        bx = b.p[j * 2],
        bz = b.p[j * 2 + 1],
        L = Math.hypot(bx - ax, bz - az),
        nx = (bz - az) / L,
        nz = -(bx - ax) / L,
        tx = -(bx - ax) / L,
        tz = -(bz - az) / L,
        d = b.d[i],
        here = shops.get(i),
        at = (s, o, h) => [bx + tx * s + nx * o, b.y + h, bz + tz * s + nz * o],
        open = here ? 4.05 : -0.5 - (b.o ?? 0); /* o: how far the ground falls away behind the shopfront */
      wall.quad(
        [bx, b.y + open, bz],
        [ax, b.y + open, az],
        [ax, b.y + H, az],
        [bx, b.y + H, bz],
        [
          [0, open],
          [L, open],
          [L, H],
          [0, H],
        ],
        { info: [seed, b.lv / 32, style / 2, lit], tone: W2 },
        [nx, 0, nz],
      );
      u += L;
      const box = (s0, s1, o0, o1, h0, h1, c, g = D) =>
        g.box(
          [
            bx + (tx * (s0 + s1)) / 2 + (nx * (o0 + o1)) / 2,
            b.y + (h0 + h1) / 2,
            bz + (tz * (s0 + s1)) / 2 + (nz * (o0 + o1)) / 2,
          ],
          [Math.abs(s1 - s0) / 2, (h1 - h0) / 2, Math.abs(o1 - o0) / 2],
          [tx, tz],
          { tone: c, info: [seed, 0, 0.5, 0] }, // info: for walls.js, as the edge of a roof or a balcony
        );
      if (near > 70 || (d > 45 && !here)) {
        if (near < 70) box(-0.1, L + 0.1, -0.12, 0.12, H - 0.1, H + 0.75, W2, wall);
        continue;
      }
      box(-0.12, L + 0.12, -0.14, 0.16, H - 0.35, H + 0.75, W2, wall);
      const dark = mul(W2, 0.6);
      if (L > 2.6)
        for (let f = 1; f < b.lv; f++) {
          if (f > 1 || !shops.has(i)) box(0, L, 0, style === 1 ? 0.12 : 0.42, f * FL + 0.22, f * FL + 0.35, dark);
          /* over shops this ledge would cut across the name boards */ if (
            style === 1 ||
            L < 4.2 ||
            f * FL < open - 0.5
          )
            continue;
          const w = 3.1,
            cnt = Math.floor(L / w);
          for (let k = 0; k < cnt; k++) {
            const q = rng(b.id + k * 31 + i * 7)();
            const s = k * w + 0.2 + (L - cnt * w) / 2;
            if (q < 0.55) {
              box(s, s + w - 0.4, 0, 1.15, f * FL + 0.2, f * FL + 0.36, dark);
              if (wada || q < 0.2) {
                for (let e = 0; e <= 6; e++) {
                  const p = at(s + 0.07 + e * 0.43, 1.08, 0);
                  bar(p[0], b.y + f * FL + 0.36, b.y + f * FL + 1.2, p[2], 0.022, wada ? [0.16, 0.07, 0.03] : STEEL);
                }
                box(s, s + w - 0.4, 1.03, 1.13, f * FL + 1.18, f * FL + 1.26, wada ? [0.16, 0.07, 0.03] : STEEL);
              } else box(s, s + w - 0.4, 1.06, 1.15, f * FL + 0.36, f * FL + 1.25, tone, wall);
              if (q > 0.3 && q < 0.36)
                for (let e = 0; e < 4; e++)
                  box(
                    s + 0.2 + e * 0.6,
                    s + 0.6 + e * 0.6,
                    1.17,
                    1.2,
                    f * FL + 0.5,
                    f * FL + 1.2,
                    [
                      [0.5, 0.05, 0.08],
                      [0.1, 0.2, 0.5],
                      [0.6, 0.55, 0.5],
                      [0.5, 0.35, 0.05],
                    ][(e + b.id) % 4],
                    F,
                  ); /* washing */
            } else if (q > 0.72) acs.push([s + 1.3, f * FL + 1, at, nx, nz]);
          }
        }
      if (style === 1)
        for (let s = 0; s <= L + 0.01; s += L / Math.max(1, Math.round(L / 6)))
          box(s - 0.18, s + 0.18, 0, 0.3, 4.2, H, mul(tone, 0.7));
      if (!here) {
        if (b.lv <= 2 && r() < 0.4 && d < 12) {
          const p = at(L / 2, 0.1, 2.7);
          if (y(p[0], p[2]) < p[1]) box(L / 2 - 0.14, L / 2 + 0.14, 0.02, 0.2, 2.6, 2.72, glow(6, 4.2, 2.2), S);
        }
        continue;
      }
      // --- shopfronts: a real recess with a lit room behind, a deep box sign, steps, pillars and shutters
      const cnt = here[0][2],
        w = L / cnt,
        base = (s, o) => {
          const p = at(s, o, 0);
          return y(p[0], p[2]) + KERB;
        };
      box(0, L, -0.75, 0.05, 3.98, 4.12, dark);
      for (let k = 0; k <= cnt; k++)
        box(Math.max(0, k * w - 0.14), Math.min(L, k * w + 0.14), -0.75, 0.06, -0.5 - (b.o ?? 0), 4, mul(W2, 0.72));
      for (let k = 0; k < cnt; k++) {
        const f = here.find((q) => q[1] === k),
          s0 = k * w + 0.14,
          s1 = (k + 1) * w - 0.14,
          floor = 0.02 + (base((s0 + s1) / 2, 0.3) - b.y);
        if (!f) {
          wall.quad(
            at(s0, -0.1, -0.5),
            at(s1, -0.1, -0.5),
            at(s1, -0.1, 4),
            at(s0, -0.1, 4),
            [
              [0, FL + 0.3],
              [s1 - s0, FL + 0.3],
              [s1 - s0, 2 * FL],
              [0, 2 * FL],
            ],
            { info: [seed, b.lv / 32, 0, 0.2], tone: W2 },
            [nx, 0, nz],
          );
          continue;
        }
        const [, , , cell, room, isOpen] = f,
          q = rng(b.id * 3 + k * 17 + i * 5),
          top = Math.max(2.55, floor + 2.5);
        const lum = isOpen ? 0.7 + q() * 0.3 : 0.05;
        box(s0, s1, -0.75, 0.28, floor - 0.5, floor + 0.06, [0.24, 0.22, 0.2]);
        if (q() < 0.5) box(s0 + 0.5, s1 - 0.5, 0.28, 0.6, floor - 0.4, floor - 0.05, [0.2, 0.19, 0.18]);
        shop.quad(
          at(s0, -0.6, floor + 0.06),
          at(s1, -0.6, floor + 0.06),
          at(s1, -0.6, top + 0.15),
          at(s0, -0.6, top + 0.15),
          U4,
          { info: [(room + 0.5) / 16, isOpen ? 1 : 0, q(), (s1 - s0) / 8] },
          [nx, 0, nz],
        );
        const h0 = top + 0.1,
          h1 = h0 + Math.min(1.25, (s1 - s0) / 4.2),
          c = cell % SIGN_COLS,
          rw = Math.floor(cell / SIGN_COLS);
        box(s0 - 0.1, s1 + 0.1, -0.7, 0.34, h0 - 0.02, h1 + 0.06, [0.04, 0.04, 0.045], S);
        const e = 0.004;
        sign.quad(
          at(s0 - 0.06, 0.36, h0 + 0.02),
          at(s1 + 0.06, 0.36, h0 + 0.02),
          at(s1 + 0.06, 0.36, h1 + 0.02),
          at(s0 - 0.06, 0.36, h1 + 0.02),
          [
            [(c + e) / SIGN_COLS, 1 - (rw + 1 - e * 4) / SIGN_ROWS],
            [(c + 1 - e) / SIGN_COLS, 1 - (rw + 1 - e * 4) / SIGN_ROWS],
            [(c + 1 - e) / SIGN_COLS, 1 - (rw + e * 4) / SIGN_ROWS],
            [(c + e) / SIGN_COLS, 1 - (rw + e * 4) / SIGN_ROWS],
          ],
          { glow: isOpen ? 0.55 + q() * 0.4 : 0.14 },
          [nx, 0, nz],
        );
        if (h1 < 3.9) box(s0 - 0.1, s1 + 0.1, -0.1, 0.02, h1, 4, mul(W2, 0.9));
        if (isOpen) box(s0 + 0.3, s1 - 0.3, -0.2, -0.14, top + 0.02, top + 0.07, glow(9, 9.6, 10), S);
        const aw = q();
        if (aw < 0.2 && isOpen) {
          const cc = [
              [0.45, 0.03, 0.03],
              [0.03, 0.16, 0.4],
              [0.03, 0.25, 0.1],
              [0.55, 0.38, 0.02],
            ][Math.floor(q() * 4)],
            N = 6,
            a0 = at(0, 0, 0);
          for (let e2 = 0; e2 < N; e2++) {
            const u0 = s0 + ((s1 - s0) * e2) / N,
              u1 = s0 + ((s1 - s0) * (e2 + 1)) / N;
            D.quad(
              at(u0, 1.5, top - 0.25),
              at(u1, 1.5, top - 0.25),
              at(u1, 0.36, top + 0.1),
              at(u0, 0.36, top + 0.1),
              U4,
              { tone: e2 % 2 ? cc : [0.5, 0.48, 0.44] },
            );
          }
        }
        if (aw > 0.72 && b.lv > 1) {
          const key = `blade${Math.floor(q() * 12)}`,
            hh = 3.0,
            p = at(s1 - 0.1, 0.95, h1 + 0.4 + hh / 2);
          if (h1 + 0.4 + hh < H + 0.6) {
            D.box(p, [0.09, hh / 2 + 0.05, 0.42], [tx, tz], { tone: DARK });
            for (const sd of [1, -1])
              put(key, p[0] + tx * 0.1 * sd, p[1], p[2] + tz * 0.1 * sd, 0.76, hh, Math.atan2(tz * sd, tx * sd), 1);
            D.box(at(s1 - 0.1, 0.4, h1 + 1), [0.03, 0.03, 0.5], [tx, tz], { tone: STEEL });
          }
        }
        if (b.lv > 2 && f[6] < 2 && q() < 0.3) {
          const h = 4.5 + (q() < 0.5 ? FL : 0);
          if (h + 1 < b.lv * FL) {
            const up = map.upstairs, // chosen for this area: areas/<id>/shops.json, or what boards.mjs left
              n2 = q(),
              g2 = (up ?? UPSTAIRS)[Math.floor(n2 * (up ?? UPSTAIRS).length)],
              c2 = g2 % SIGN_COLS,
              r2 = Math.floor(g2 / SIGN_COLS);
            box(s0, s1, 1.16, 1.27, h, h + (s1 - s0) / 4.2, DARK);
            sign.quad(
              at(s0, 1.29, h),
              at(s1, 1.29, h),
              at(s1, 1.29, h + (s1 - s0) / 4.2),
              at(s0, 1.29, h + (s1 - s0) / 4.2),
              [
                [(c2 + e) / SIGN_COLS, 1 - (r2 + 1 - e * 4) / SIGN_ROWS],
                [(c2 + 1 - e) / SIGN_COLS, 1 - (r2 + 1 - e * 4) / SIGN_ROWS],
                [(c2 + 1 - e) / SIGN_COLS, 1 - (r2 + e * 4) / SIGN_ROWS],
                [(c2 + e) / SIGN_COLS, 1 - (r2 + e * 4) / SIGN_ROWS],
              ],
              { glow: 0.35 + q() * 0.4 },
              [nx, 0, nz],
            );
          }
        }
      }
      if (main && b.lv > 2 && r() < 0.45) {
        const c = [
            [6, 0.4, 1],
            [0.5, 3.4, 6],
            [0.6, 6, 2.6],
            [6, 2.7, 0.3],
            [5, 0.7, 6],
          ][Math.floor(r() * 5)],
          g = glow(...c);
        box(0, L, 0.18, 0.24, H - 0.3, H - 0.22, g, S);
        if (r() < 0.6) for (const s of [0.1, L - 0.1]) box(s - 0.03, s + 0.03, 0.18, 0.24, 4.6, H - 0.3, g, S);
      }
    }
    for (const [s, h, at, nx, nz] of acs) {
      const p = at(s, 0.28, h);
      props.push(['ac', p[0], p[1], p[2], Math.atan2(nz, nx), 1, 0]);
    }
    // --- roof
    const flat = b.p,
      cx = flat.reduce((a, v, i) => a + (i % 2 ? 0 : v), 0) / n,
      cz = flat.reduce((a, v, i) => a + (i % 2 ? v : 0), 0) / n,
      top = b.y + H;
    const tiled = n === 4 && b.lv <= 3 && !b.f && (wada || r() < 0.5);
    if (tiled) {
      const P = [0, 1, 2, 3].map((i) => [flat[i * 2], flat[i * 2 + 1]]),
        len = (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1]),
        o = len(P[0], P[1]) > len(P[1], P[2]) ? 0 : 1,
        Q = [0, 1, 2, 3].map((i) => P[(i + o) % 4]),
        mid = (a, c, e) => [
          (a[0] + c[0]) / 2 + (cx - (a[0] + c[0]) / 2) * e,
          (a[1] + c[1]) / 2 + (cz - (a[1] + c[1]) / 2) * e,
        ],
        w = len(Q[1], Q[2]),
        hR = Math.min(3, w * 0.3),
        e0 = Math.min(0.9, w / len(Q[0], Q[1])),
        R0 = mid(Q[3], Q[0], e0 * 0.8),
        R1 = mid(Q[1], Q[2], e0 * 0.8),
        ov = (q) => {
          const l = Math.hypot(q[0] - cx, q[1] - cz);
          return [q[0] + ((q[0] - cx) / l) * 0.6, top + 0.05, q[1] + ((q[1] - cz) / l) * 0.6];
        },
        rr = (q) => [q[0], top + hR, q[1]],
        cc = { tone: [0.23 + r() * 0.08, 0.075, 0.04] },
        E = Q.map(ov);
      D.quad(E[1], E[0], rr(R0), rr(R1), U4, cc);
      D.quad(E[3], E[2], rr(R1), rr(R0), U4, cc);
      const tri = (a, c, d) => D.quad(a, c, d, d, U4, cc);
      {
        const nrm = (a, c, d) => {
          const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
            v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]],
            q = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
            l = Math.hypot(...q) || 1;
          return q.map((k) => k / l);
        };
        for (const [a, c, d] of [
          [E[2], E[1], rr(R1)],
          [E[0], E[3], rr(R0)],
        ]) {
          const nn = nrm(a, c, d),
            k = [a, c, d].map((q) => D.v(q, nn, [0, 0], cc));
          D.idx.push(...k);
        }
      }
    } else {
      const v0 = wall.n;
      for (let i = 0; i < n; i++)
        wall.v([flat[i * 2], top, flat[i * 2 + 1]], [0, 1, 0], [flat[i * 2], 0], {
          info: [seed, 0, 0, 0],
          tone: mul(tone, 0.5),
        });
      const T = earcut(flat);
      for (let i = 0; i < T.length; i += 3) {
        const [a, c, d] = [T[i], T[i + 1], T[i + 2]],
          up =
            (flat[c * 2] - flat[a * 2]) * (flat[d * 2 + 1] - flat[a * 2 + 1]) -
              (flat[c * 2 + 1] - flat[a * 2 + 1]) * (flat[d * 2] - flat[a * 2]) <
            0;
        wall.idx.push(v0 + a, v0 + (up ? c : d), v0 + (up ? d : c));
      }
      if (near < 60) {
        for (let k = 0; k < 2; k++)
          props.push(['tank', cx + (r() - 0.5) * 4, top, cz + (r() - 0.5) * 4, r() * 6, 1, 0]);
        if (b.lv > 1) D.box([cx + 2.6, top + 1.2, cz], [1.6, 1.2, 1.4], [1, 0], { tone });
        if (r() < 0.5) props.push(['dish', cx - 2 + r(), top + 0.6, cz + 2, r() * 6, 1, 0]);
      }
      // --- a hoarding on the roof edge
      if (b.f && main && b.lv >= 2 && b.lv <= 6 && r() < 0.42) {
        const e = b.f[0][0],
          j = (e + 1) % n,
          ax = flat[e * 2],
          az = flat[e * 2 + 1],
          bx = flat[j * 2],
          bz = flat[j * 2 + 1],
          L = Math.hypot(bx - ax, bz - az);
        if (L > 7) {
          const w = Math.min(L - 0.6, 10),
            h = w / 2,
            nx = (bz - az) / L,
            nz = -(bx - ax) / L,
            mx = (ax + bx) / 2 - nx * 0.4,
            mz = (az + bz) / 2 - nz * 0.4,
            hd = Math.atan2(nz, nx),
            cy = top + 1.5 + h / 2;
          put(`hoarding${b.id % 6}`, mx, cy, mz, w, h, hd, 0.75);
          for (let k = 0; k <= 3; k++) {
            const s = (k / 3 - 0.5) * w * 0.96,
              px = mx + nz * s,
              pz = mz - nx * s;
            D.tube(
              [
                [px - nx * 0.12, top - 0.1, pz - nz * 0.12, 0.07],
                [px - nx * 0.12, cy + h / 2, pz - nz * 0.12, 0.07],
              ],
              5,
              { tone: [0.12, 0.12, 0.13] },
            );
          }
          D.box([mx - nx * 0.08, cy, mz - nz * 0.08], [w / 2, h / 2, 0.04], [nz, -nx], { tone: [0.05, 0.05, 0.05] });
          for (let k = 0; k < 3; k++) {
            const s = (k / 2 - 0.5) * w * 0.8;
            S.box([mx + nx * 1.1 + nz * s, cy - h / 2 - 0.25, mz + nz * 1.1 - nx * s], [0.22, 0.05, 0.1], [nz, -nx], {
              tone: glow(10, 9.4, 8),
            });
          }
        }
      }
    }
  }

  // --- compound walls, park railings, campus walls and gates
  for (const [ax, az, bx, bz, kind, no] of t.wall) {
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 0.2) continue;
    const tx = (bx - ax) / L,
      tz = (bz - az) / L,
      mx = (ax + bx) / 2,
      mz = (az + bz) / 2,
      g = y(mx, mz) + KERB,
      r = rng(Math.round(no) * 77 + 5),
      rr = rng(Math.abs(Math.round(mx * 13 + mz * 7)) + 1),
      T = [tx, tz],
      front = Math.atan2(tx, -tz); // walls face the road
    if (kind === 10) {
      // the old stone wall above the river: courses of basalt, a coping, and a pillar where two pieces meet
      const low = Math.min(y(ax, az), y(bx, bz), g) - 0.7,
        top = g + 0.72;
      wall.box([mx, (low + top) / 2, mz], [L / 2 + 0.03, (top - low) / 2, 0.24], T, { info: [rr(), 0, 1, 0], tone: STONE }); // prettier-ignore
      wall.box([mx, top + 0.07, mz], [L / 2 + 0.05, 0.08, 0.32], T, { info: [rr(), 0, 0.5, 0], tone: [0.24, 0.23, 0.22] }); // prettier-ignore
      if (Math.round(no) % 2 === 0)
        wall.box([ax, (low + top) / 2 + 0.12, az], [0.36, (top - low) / 2 + 0.14, 0.36], T, { info: [rr(), 0, 1, 0], tone: [0.2, 0.195, 0.2] }); // prettier-ignore
      seg(ax, az, bx, bz, 'wall');
      continue;
    }
    if (kind === 9) {
      const w = L / 2,
        r0 = (Math.round(no) % 16) / 16;
      for (const s of [-1, 1]) {
        const px = mx + tx * (w - 0.18) * s,
          pz = mz + tz * (w - 0.18) * s;
        wall.box([px, g + 0.95, pz], [0.2, 0.97, 0.2], T, { info: [r0, 0, 0.5, 0], tone: [0.42, 0.4, 0.36] });
        D.box([px, g + 1.96, pz], [0.27, 0.06, 0.27], T, { tone: [0.3, 0.28, 0.26] });
        if (r() < 0.75) S.box([px, g + 2.12, pz], [0.11, 0.11, 0.11], T, { tone: glow(5, 3.6, 2) });
        post(px, pz, 0.25, 'wall');
      }
      for (let k = 0; k < 11; k++)
        bar(
          mx + tx * (w - 0.4) * (k / 5 - 1),
          g + 0.06,
          g + 1.54,
          mz + tz * (w - 0.4) * (k / 5 - 1),
          0.018,
          [0.03, 0.04, 0.05],
        );
      for (const h of [0.15, 0.85, 1.5])
        D.box([mx, g + h, mz], [w - 0.36, 0.025, 0.025], T, { tone: [0.03, 0.04, 0.05] });
      seg(ax, az, bx, bz, 'wall');
      const px = mx - tx * (w + 0.55),
        pz = mz - tz * (w + 0.55),
        k = Math.round(no);
      put(
        `house${k % 12}`,
        px + Math.cos(front) * 0.17,
        g + 1.18,
        pz + Math.sin(front) * 0.17,
        0.82,
        0.24,
        front,
        0.35,
      );
      if (k % 3 === 0) {
        const q = mx + tx * (w + 0.6),
          z2 = mz + tz * (w + 0.6);
        put(
          `patya${Math.floor(k / 3) % 8}`,
          q + Math.cos(front) * 0.17,
          g + 1.2,
          z2 + Math.sin(front) * 0.17,
          0.72,
          0.48,
          front,
          0.35,
        );
      }
      continue;
    }
    seg(ax, az, bx, bz, 'wall');
    if (kind === 1) {
      wall.box([mx, g + 0.22, mz], [L / 2 + 0.02, 0.26, 0.14], T, { info: [rr(), 0, 1, 0], tone: STONE });
      for (let k = -L / 2 + 0.1; k < L / 2; k += 0.32)
        bar(mx + tx * k, g + 0.45, g + 1.67, mz + tz * k, 0.016, [0.03, 0.1, 0.07]);
      for (const h of [0.6, 1.6]) D.box([mx, g + h, mz], [L / 2, 0.022, 0.022], T, { tone: [0.03, 0.1, 0.07] });
      D.box([ax, g + 0.9, az], [0.13, 0.95, 0.15], T, { tone: STONE });
    } else {
      const tone =
          kind === 2
            ? STONE
            : [
                [0.42, 0.38, 0.3],
                [0.5, 0.46, 0.4],
                [0.36, 0.2, 0.15],
                [0.3, 0.3, 0.31],
                [0.46, 0.4, 0.22],
                [0.2, 0.3, 0.32],
              ][Math.floor(r() * 6)],
        h = kind === 2 ? 1.5 : 1.15 + r() * 0.6;
      const id = rr();
      wall.box([mx, g + h / 2 - 0.05, mz], [L / 2 + 0.02, h / 2 + 0.05, 0.12], T, {
        info: [id, 0, kind === 2 ? 1 : 0, 0],
        tone,
      });
      wall.box([mx, g + h + 0.04, mz], [L / 2 + 0.03, 0.05, 0.17], T, { info: [id, 0, 0.5, 0], tone });
      if (rr() < 0.05)
        put(
          `poster${Math.floor(rr() * 8)}`,
          mx + Math.cos(front) * 0.13,
          g + 0.72,
          mz + Math.sin(front) * 0.13,
          0.5,
          0.75,
          front,
          0.3,
        );
    }
    if (rr() < 0.45) {
      const s = 0.7 + rr() * 0.9,
        o = 0.5 + rr() * 0.6,
        px = mx - Math.cos(front) * o,
        pz = mz - Math.sin(front) * o;
      bush(px, g + 0.55 + rr() * 0.7, pz, s, rr);
    }
  }
  function bush(x, h, z, s, r) {
    trees.push([x, h - s * 0.9, z, r(), s * 0.9, r() < 0.3 ? 2 : 1]);
  } // 1 = green, 2 = bougainvillea

  // --- lamps: Pune's blue posts on the main roads, older plain ones in the lanes
  const mood = moods(map, G),
    posts = []; // where the posts of the lamps begin and end among the triangles of D: they do not shade their own light (tools/area/light.mjs)
  // g: where it stands, H: how tall it is
  const lantern = (x, z, tx, tz, reach, kind, { level, head, haze: air }, g, H) => {
    posts.push(D.idx.length);
    const c = kind >= 2 ? [0.3, 0.3, 0.29] : BLUE,
      ex = x + tx * (reach + 0.6),
      ez = z + tz * (reach + 0.6);
    D.tube(
      [
        [x, g - 0.1, z, 0.13],
        [x, g + 1.1, z, 0.1],
        [x, g + H - 0.4, z, 0.06],
      ],
      7,
      { tone: c },
    );
    D.tube(
      [
        [x, g + H - 0.7, z, 0.045],
        [(x + ex) / 2, g + H + 0.05, (z + ez) / 2, 0.04],
        [ex, g + H, ez, 0.035],
      ],
      5,
      { tone: c },
    );
    if (kind < 2 && H > 5) D.box([x, g + 0.55, z], [0.16, 0.55, 0.16], [tz, -tx], { tone: [0.03, 0.17, 0.27] });
    posts.push(D.idx.length);
    S.box([ex, g + H - 0.08, ez], [0.34, 0.045, 0.16], [tx, tz], { tone: level ? glow(...head) : [0.05, 0.05, 0.055] });
    if (!level) return;
    // the cone of light in the haze: its colour is a whole number on top of u, and a thinner one begins lower in the fade (hazeMaterial)
    const w = kind >= 2 ? 2.4 : 3.6,
      v = air[1] ** (1 / 2.2),
      uv = U4.map(([a, b]) => [air[0] + a, b * v]);
    for (const a of [0, 1.05, 2.1]) {
      const dx = Math.cos(a),
        dz = Math.sin(a);
      haze.quad(
        [ex - dx * w, g, ez - dz * w],
        [ex + dx * w, g, ez + dz * w],
        [ex + dx * 0.3, g + H - 0.1, ez + dz * 0.3],
        [ex - dx * 0.3, g + H - 0.1, ez - dz * 0.3],
        uv,
      );
    }
  };
  const standing = new Map(); // a lamp -> its number among the things
  for (const lamp of t.lamp) {
    const [x, z, , , , kind] = lamp;
    const [, , tx, tz, reach] = lamp,
      m = mood.get(lamp),
      make = () => {
        lantern(...lamp, m, y(x, z) + KERB, kind >= 2 ? 5.6 : 7.8);
        post(x, z, 0.16, 'lamp');
      };
    standing.set(
      lamp,
      own(
        'lamp',
        x,
        y(x, z) + KERB,
        z,
        make,
        m.level ? { light: [x + tx * (reach + 0.6), z + tz * (reach + 0.6)] } : {},
      ),
    );
  }

  // --- sagging cable bundles between the poles of the lanes
  const poles = t.lamp.filter((l) => l[5] === 2),
    used = new Set();
  for (let i = 0; i < poles.length; i++) {
    const a = poles[i];
    let best = -1,
      bd = 46;
    for (let j = 0; j < poles.length; j++) {
      const c = poles[j];
      if (j === i || used.has(`${j}|${i}`) || a[2] * c[2] + a[3] * c[3] < 0.85) continue;
      const d = Math.hypot(a[0] - c[0], a[1] - c[1]);
      if (d < bd) {
        bd = d;
        best = j;
      }
    }
    if (best < 0) continue;
    used.add(`${i}|${best}`);
    const c = poles[best],
      ya = y(a[0], a[1]),
      yc = y(c[0], c[1]);
    const hang = () => {
      for (const [h, sag, rad, o] of [
        [5.2, 0.7, 0.022, 0],
        [4.9, 1.05, 0.035, 0.12],
        [5.0, 0.45, 0.012, -0.1],
      ]) {
        const P = [];
        for (let k = 0; k <= 7; k++) {
          const f = k / 7;
          P.push([
            a[0] + (c[0] - a[0]) * f + a[2] * o,
            ya + (yc - ya) * f + h - sag * 4 * f * (1 - f),
            a[1] + (c[1] - a[1]) * f + a[3] * o,
            rad,
          ]);
        }
        F.tube(P, 3, { tone: [0.012, 0.012, 0.013] });
      }
    };
    ropes.push({
      a: [a[0], ya + 5, a[1]],
      b: [c[0], yc + 5, c[1]],
      posts: [standing.get(a), standing.get(c)],
      tris: drawn(hang),
    });
  }

  // --- strings of lights over the busy part of FC Road, one colour to a string
  for (const [x, z, nx, nz, w, k] of strings(map)) {
    if (Math.floor((x - map.box.x0) / map.tile) !== t.i || Math.floor((z - map.box.z0) / map.tile) !== t.j) continue;
    const g = y(x, z),
      W = w + 1.4,
      c = BULBS[k % 6],
      at = (f) => [x + nx * W * f, g + 6.4 - 1.1 * (1 - f * f), z + nz * W * f],
      P = [],
      N = Math.round((W * 2) / 0.72);
    for (let q = 0; q <= 10; q++) P.push([...at(q / 5 - 1), 0.014]);
    const held = [-1, 1].map((f) => {
      const p = at(f);
      return own(
        'string',
        p[0],
        g,
        p[2],
        () => {
          D.tube(
            [
              [p[0], g, p[2], 0.05],
              [p[0], g + 6.6, p[2], 0.035],
            ],
            5,
            { tone: STEEL },
          );
          post(p[0], p[2], 0.12, 'post');
        },
        { light: [x, z] },
      );
    });
    const bulbs = () => {
      F.tube(P, 3, { tone: [0.01, 0.01, 0.01] });
      for (let q = 1; q < N; q++) {
        const p = at((q / N) * 2 - 1),
          e = 0.055,
          C = glow(...c);
        for (const [ux, uz] of [
          [nx, nz],
          [-nz, nx],
        ])
          S.quad(
            [p[0] - ux * e, p[1] - 0.17, p[2] - uz * e],
            [p[0] + ux * e, p[1] - 0.17, p[2] + uz * e],
            [p[0] + ux * e, p[1] - 0.03, p[2] + uz * e],
            [p[0] - ux * e, p[1] - 0.03, p[2] - uz * e],
            U4,
            { tone: C },
          );
      }
    };
    ropes.push({ a: at(-1), b: at(1), posts: held, tris: drawn(bulbs) });
  }

  // --- traffic signals: black-and-yellow posts, one mast arm, three lamps and a countdown
  for (const [x, z, tx, tz, id, k, sd, off] of t.sig) {
    const s = map.signals[id],
      g = y(x, z) + KERB,
      rx = -tz,
      rz = tx,
      hd = Math.atan2(-tz, -tx);
    own('signal', x, g, z, () => {
      for (let q = 0; q < 6; q++)
        D.tube(
          [
            [x, g + q * 0.5, z, 0.085],
            [x, g + q * 0.5 + 0.5, z, 0.085],
          ],
          7,
          { tone: q % 2 ? [0.6, 0.4, 0.02] : [0.02, 0.02, 0.02] },
        );
      const tall = sd < 0 ? 6 : 3.4;
      D.tube(
        [
          [x, g + 3, z, 0.075],
          [x, g + tall, z, 0.065],
        ],
        7,
        { tone: STEEL },
      );
      post(x, z, 0.16, 'signal');
      const head = (cx, cy, cz, big) => {
        const r = big ? 0.15 : 0.115,
          p = r * 2.35;
        S.box([cx, cy, cz], [0.13, p * 1.62, r * 1.45], [tx, tz], { tone: [0.012, 0.012, 0.012] });
        for (let c = 0; c < 3; c++) {
          const yy = cy + (1 - c) * p,
            q = (n, e) => {
              const a = (n / 12) * 6.283;
              return [cx - tx * e + rx * Math.cos(a) * r, yy + Math.sin(a) * r, cz - tz * e + rz * Math.cos(a) * r];
            },
            at = { sg: [c, k, s.app.length, s.off] },
            m = sig.v([cx - tx * 0.145, yy, cz - tz * 0.145], [-tx, 0, -tz], [0, 0], at);
          const ringV = [];
          for (let n = 0; n < 12; n++) ringV.push(sig.v(q(n, 0.145), [-tx, 0, -tz], [1, 0], at));
          for (let n = 0; n < 12; n++) sig.idx.push(m, ringV[n], ringV[(n + 1) % 12]);
          for (let n = 0; n < 6; n++)
            F.quad(q(n, 0.13), q(n + 1, 0.13), q(n + 1, 0.3), q(n, 0.3), U4, { tone: [0.015, 0.015, 0.015] });
        }
      };
      head(x - tx * 0.02, g + 2.95, z - tz * 0.02);
      if (sd < 0) {
        const L = Math.min(5.2, off * 0.75),
          ax = x + rx * L,
          az = z + rz * L;
        D.tube(
          [
            [x, g + 5.75, z, 0.06],
            [ax, g + 5.95, az, 0.045],
          ],
          6,
          { tone: STEEL },
        );
        head(ax, g + 5.45, az, 1);
        const cx = ax - rx * 0.75,
          cz = az - rz * 0.75;
        D.box([cx, g + 5.55, cz], [0.08, 0.3, 0.36], [tx, tz], { tone: DARK });
        for (let d = 0; d < 2; d++) {
          const o = (d - 0.5) * 0.3,
            P = (a, b) => [
              cx - tx * 0.1 + rx * (o + a * 0.13),
              g + 5.55 + b * 0.22,
              cz - tz * 0.1 + rz * (o + a * 0.13),
            ],
            at = { sg: [3 + d, k, s.app.length, s.off] };
          sig.quad(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), U4, at, [-tx, 0, -tz]);
        }
      }
    });
  }

  // --- road name boards
  for (const [kind, x, z, h, key] of t.misc)
    if (kind === 'road') {
      const g = y(x, z) + KERB,
        dx = Math.sin(h),
        dz = -Math.cos(h);
      own(
        'board',
        x,
        g,
        z,
        () => {
          for (const s of [-0.85, 0.85])
            D.tube(
              [
                [x + dx * s, g - 0.1, z + dz * s, 0.035],
                [x + dx * s, g + 2.25, z + dz * s, 0.035],
              ],
              6,
              { tone: [0.05, 0.12, 0.3] },
            );
          D.box([x, g + 1.95, z], [0.98, 0.31, 0.02], [dx, dz], { tone: [0.02, 0.08, 0.25] });
          put(`road_${key}`, x + Math.cos(h) * 0.02, g + 1.95, z + Math.sin(h) * 0.02, 1.9, 0.59, h, 0.45);
          put(`road_${key}`, x - Math.cos(h) * 0.02, g + 1.95, z - Math.sin(h) * 0.02, 1.9, 0.59, h + Math.PI, 0.45);
          post(x, z, 0.3, 'post');
        },
        { h },
      );
    }

  // --- barricades where roads close
  for (const b of map.bars) {
    if (Math.floor((b.x - map.box.x0) / map.tile) !== t.i || Math.floor((b.z - map.box.z0) / map.tile) !== t.j)
      continue;
    if (goesOn(b.x, b.z)) continue;
    const nx = -b.tz,
      nz = b.tx,
      n = Math.max(2, Math.ceil((b.hw * 2) / 1.95));
    seg(b.x - nx * (b.hw + 1), b.z - nz * (b.hw + 1), b.x + nx * (b.hw + 1), b.z + nz * (b.hw + 1), 'barrier');
    for (let k = 0; k < n; k++) {
      const l = -b.hw + ((k + 0.5) * b.hw * 2) / n,
        x = b.x + nx * l,
        z = b.z + nz * l;
      props.push(['barrier', x, y(x, z), z, Math.atan2(-b.tz, -b.tx) + Math.sin(k * 7) * 0.05, 1, 0]);
      if (k % 2 === 0)
        S.box([x, y(x, z) + 1.12, z], [0.05, 0.05, 0.07], [b.tx, b.tz], {
          tone: k % 4 ? glow(0.4, 1.4, 12) : glow(12, 0.6, 0.3),
        });
    }
  }

  // --- landmarks
  // up: the road of a flyover. A quarter of pk.w says that the kerb is not the one of the street below, and the rest how far it is
  const up = { n: 0, pos: [], nor: [], pk: [], idx: [] },
    road = (q, kind = 0) => {
      // flyovers are of concrete, with joints that lie on their own line
      const own = kind ? null : streets.road(q[0].p[0], q[0].p[2], true),
        at = own && q.map((v) => streets.on(own.q, v.p[0], v.p[2])),
        place = own && placed(at),
        way = own ? Math.round((Math.atan2(at[0].g.tz, at[0].g.tx) / Math.PI) * 127) : 0;
      q.forEach(({ p, n, edge }, k) => {
        up.pos.push(...p);
        up.nor.push(...n.map((v) => Math.round(v * 127)), way);
        up.pk.push(
          ...(place ? [...place.at[k], 128 + CONCRETE * TURNS + place.slab] : [0, 0, kind]),
          DECK + Math.round((Math.max(0, Math.min(7.97, edge)) / 7.97) * 191),
        );
      });
      // seen from above
      const [a, b, c] = q.map((v) => v.p),
        turn = (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]) < 0;
      for (const [i, j, k] of [
        [0, 1, 2],
        [0, 2, 3],
      ])
        up.idx.push(up.n + i, up.n + (turn ? j : k), up.n + (turn ? k : j));
      up.n += 4;
    };
  for (const l of map.landmarks)
    if (Math.floor((l.x - map.box.x0) / map.tile) === t.i && Math.floor((l.z - map.box.z0) / map.tile) === t.j)
      landmark(l.k === 'theka' ? D : S, l, {
        y,
        fine: F,
        show,
        collide: { segment: seg, post },
        road,
        lamp: (x, g, z, tx, tz, reach, H) => lantern(x, z, tx, tz, reach, 0, MAIN, g, H),
        board: (key, cx, cy, cz, w, h, hd, g) => put(key, cx, cy, cz, w, h, hd, g ?? 0.8),
        prop: (kind, x, z, h, s = 1, hue = 0.5, yy = null) => props.push([kind, x, yy ?? y(x, z) + KERB, z, h, s, hue]),
      });

  if (up.n)
    out.push({
      mat: 'road',
      ball: ball(up.pos),
      p: Float32Array.from(up.pos),
      n: Int8Array.from(up.nor),
      pk: Uint8Array.from(up.pk),
      i: index(up.idx, up.n),
    });

  // --- things from the shared prop pack
  const first = props.length;
  for (const [kind, x, z, h, s, hue] of t.prop) props.push([kind, x, y(x, z) + KERB, z, h, s, hue]);
  const WIDE = { bench: 0.5, bin: 0.45, postbox: 0.4, dpbox: 0.6, bhel: 0.9, stall: 1 },
    stand = (kind, x, z, h) => {
      if (kind === 'busstop')
        for (const k of [-1.4, 0, 1.4])
          post(x - Math.sin(h) * k - Math.cos(h) * 0.5, z + Math.cos(h) * k - Math.sin(h) * 0.5, 0.3, 'post');
      else if (WIDE[kind]) post(x, z, WIDE[kind], 'post');
      else if (/^person/.test(kind)) {
        under(x, z, h, 0.5, 0.45, KERB + 0.02);
        post(x, z, 0.24, 'person');
      } else if (kind !== 'dog') {
        const two = GIVES[kind]?.of === 'bike';
        under(x, z, h, two ? 1.15 : 2.65, two ? 0.5 : 1.3, KERB + 0.02);
        if (two) post(x, z, 0.38, 'bike');
        else for (const k of [-1.1, 0, 1.1]) post(x + Math.cos(h) * k, z + Math.sin(h) * k, 0.82, 'car');
      }
    };
  t.prop.forEach(([kind, x, z, h], i) => {
    if (GIVES[kind] || lives(kind)) own(kind, x, y(x, z) + KERB, z, () => stand(kind, x, z, h), { h, prop: first + i });
    else stand(kind, x, z, h);
  });
  for (const [x, z, kind, v] of t.tree) {
    const g = y(x, z) + KERB;
    if (kind === 1) props.push(['palm', x, g, z, v * 6.28, 0.8 + v * 0.4, 0]);
    else trees.push([x, g, z, v]);
    under(x, z, v * 6, 1.5, 1.5, KERB + 0.018);
    post(x, z, kind === 1 ? 0.25 : 0.45, 'tree');
  }

  for (const [name, g] of [
    ['tone0', S],
    ['tone1', D],
    ['fine', F],
    ['show', show],
  ])
    if (g.n) out.push(pack(name, g, { c: col(g.extra.tone.d) }));
  if (wall.n)
    out.push(
      pack('wall', wall, { uv: Float32Array.from(wall.uv), c: col(wall.extra.tone.d), a: u8(wall.extra.info.d) }),
    );
  if (shop.n) out.push(pack('shop', shop, { uv: Float32Array.from(shop.uv), a: u8(shop.extra.info.d) }));
  for (const [name, g] of [
    ['sign', sign],
    ['board', board],
  ])
    if (g.n) out.push(pack(name, g, { uv: Float32Array.from(g.uv), g: Float32Array.from(g.extra.glow.d) }));
  if (sig.n) out.push(pack('sig', sig, { uv: Float32Array.from(sig.uv), s: Float32Array.from(sig.extra.sg.d) }));
  for (const [name, g] of [
    ['haze', haze],
    ['shade', shade],
  ])
    if (g.n) out.push(pack(name, g, { uv: Float32Array.from(g.uv) }));
  return { key: `${t.i},${t.j}`, meshes: out, props, trees, collide, posts, things, ropes };
}

const none = () => {},
  landmark = (g, l, ctx) =>
    LANDMARKS[l.k]?.(g, l, {
      side: l.side ?? 1,
      rnd: rng(Math.abs(Math.round(l.x * 3 + l.z)) + 1),
      light: none,
      lamp: none,
      road: none,
      collide: { segment: none, post: none },
      board: none,
      prop: none,
      ...ctx,
    });
class Nothing extends GeoCore {
  v() {
    return 0;
  }
  quad() {
    return this;
  }
  box() {
    return this;
  }
  tube() {
    return this;
  }
}

// The ground of a square is lit by lamps of the squares around it too, so all light sources are worked out at once and apart from the triangles.
export function cityLights(map, G) {
  const L = [];
  const add = (x, y, z, r, g, b, i, range, decay = 1.7) =>
    L.push({ x, y, z, r: r * i, g: g * i, b: b * i, range, decay });
  for (const l of map.landmarks)
    landmark(new Nothing({ tone: 3 }), l, {
      y: (x, z) => G.y(x, z),
      light: (x, y, z, c, range = 14) => L.push({ x, y, z, r: c[0], g: c[1], b: c[2], range, decay: 1.7 }),
      lamp: (x, g, z, tx, tz, reach, H) =>
        add(x + tx * (reach + 0.6), g + H - 0.5, z + tz * (reach + 0.6), ...MAIN.light, 0.62, 21, 1.8),
    });
  for (const [x, z, , , , k] of strings(map)) {
    const c = BULBS[k % 6];
    add(x, G.y(x, z) + 5, z, c[0] / 9, c[1] / 9, c[2] / 9, 46, 13);
  }
  const mood = moods(map, G);
  // where several roads meet, each brings its own lamps; dim them together so a junction is about as bright as a street
  const lamps = new Map(),
    box = (v) => Math.floor(v / 19),
    crowd = (x, z) => {
      let n = 0;
      for (let a = box(x) - 1; a <= box(x) + 1; a++)
        for (let b = box(z) - 1; b <= box(z) + 1; b++)
          for (const l of lamps.get(`${a},${b}`) ?? []) n += Math.max(0, 1 - Math.hypot(l[0] - x, l[1] - z) / 19);
      return 1 / (1 + 0.55 * Math.max(0, n - 1.45));
    };
  for (const t of map.tiles)
    for (const l of t.lamp) {
      if (!mood.get(l).level) continue;
      const k = `${box(l[0])},${box(l[1])}`;
      if (!lamps.has(k)) lamps.set(k, []);
      lamps.get(k).push(l);
    }
  for (const t of map.tiles) {
    for (const lamp of t.lamp) {
      const [x, z, tx, tz, reach, kind] = lamp,
        { level, light } = mood.get(lamp);
      if (!level) continue;
      const h = G.y(x, z) + KERB,
        dim = crowd(x, z),
        ex = x + tx * (reach + 0.6),
        ez = z + tz * (reach + 0.6);
      if (kind >= 2) add(ex, h + 5.2, ez, ...light, dim, 17, 1.8);
      else add(ex, h + 7.3, ez, ...light, dim, 21, 1.8);
    }
    for (const b of t.b ?? [])
      for (const [e, k, n, , , open, imp] of b.f ?? []) {
        if (!open || (k % 2 && imp < 3) || (imp > 1 && k % 2 === 0 && n > 2 && k)) continue;
        const m = b.p.length / 2,
          j = (e + 1) % m,
          ax = b.p[e * 2],
          az = b.p[e * 2 + 1],
          bx = b.p[j * 2],
          bz = b.p[j * 2 + 1],
          l = Math.hypot(bx - ax, bz - az),
          s = (k + 0.5) / n,
          nx = (bz - az) / l,
          nz = -(bx - ax) / l,
          r = rng(b.id + k * 11 + e)(),
          c = [
            [1, 0.65, 0.35],
            [0.7, 0.82, 1],
            [1, 0.45, 0.2],
            [1, 0.8, 0.6],
            [0.28, 0.63, 1],
          ][Math.floor(r * 5)];
        add(bx + (ax - bx) * s + nx * 2.4, b.y + 2.8, bz + (az - bz) * s + nz * 2.4, ...c, 42, 10);
        L.at(-1).shop = true; // the baked light has the shops themselves instead (tools/area/light.mjs)
      }
  }
  return L;
}
