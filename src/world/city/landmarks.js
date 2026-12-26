// Pune landmarks modelled in code. Runs in a worker: plain triangles only, no three.js and no page access.
// Everything is written the way you see it from the front: u = to your right, v = up, w = towards you.
import earcut from 'earcut';
import { rod, thinAt } from '../geo-core.js';
const GLOW = 64,
  PI = Math.PI,
  U4 = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ],
  lit = (r, g, b) => [GLOW + r, GLOW + g, GLOW + b],
  mul = (t, k) => (t[0] >= GLOW / 2 ? t : [t[0] * k, t[1] * k, t[2] * k]),
  lerp = (a, b, k) => a + (b - a) * k,
  mixT = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)],
  sum = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const BASALT = [0.15, 0.135, 0.12],
  TRIM = [0.36, 0.32, 0.25],
  CREAMST = [0.6, 0.5, 0.33],
  TILE = [0.3, 0.1, 0.055],
  WOOD = [0.1, 0.052, 0.032],
  DARK = [0.012, 0.013, 0.017],
  SAFFRON = [0.95, 0.2, 0.015],
  WHITE = [0.72, 0.7, 0.66],
  BLACK = [0.02, 0.021, 0.024],
  STEEL = [0.34, 0.35, 0.37],
  CONC = [0.4, 0.38, 0.34],
  GREEN = [0.03, 0.075, 0.025],
  BRONZE = [0.36, 0.13, 0.065],
  BROWN = [0.13, 0.065, 0.045],
  CREAM = [0.62, 0.47, 0.2],
  GOLD = [0.75, 0.5, 0.14];
const LAMP = [300, 160, 70],
  TUBE = [150, 180, 200],
  WARM = lit(1.35, 0.74, 0.27),
  ROOM = lit(0.8, 0.42, 0.15),
  COOL = lit(3.4, 4, 4.4),
  DIYA = lit(9, 4.2, 0.9);

// --- arches: q = { u, s: sill, sp: spring line, hw: half width, k: 'p' pointed | 'r' round | 's' shallow, fl: how much for each metre of hw | 'f' flat }
const rise = (q) =>
    q.k === 'p' ? q.hw * (q.pt ?? 1.32) : q.k === 'r' ? q.hw : q.k === 's' ? q.hw * (q.fl ?? 0.34) : 0,
  crown = (q) => q.sp + rise(q);
const half = (q, v) => {
  const y = Math.max(0, v - q.sp),
    a = q.hw,
    H = rise(q);
  if (y <= 0) return a;
  if (q.k === 's') {
    const R = (a * a + H * H) / (2 * H);
    return Math.sqrt(Math.max(0, R * R - (y + R - H) ** 2));
  }
  const R = (a * a + H * H) / (2 * a);
  return Math.max(0, Math.sqrt(Math.max(0, R * R - y * y)) - (R - a));
};
const arc = (q, grow = 0, n = 5) => {
  const a = q.hw,
    H = rise(q);
  if (q.k === 'f')
    return [
      [q.u - a - grow, q.sp + grow],
      [q.u + a + grow, q.sp + grow],
    ];
  if (q.k === 's') {
    const R = (a * a + H * H) / (2 * H),
      t = Math.asin(Math.min(1, a / R));
    return range(2 * n + 1, (i) => {
      const k = -t + (t * i) / n;
      return [q.u + (R + grow) * Math.sin(k), q.sp + H - R + (R + grow) * Math.cos(k)];
    });
  }
  const R = (a * a + H * H) / (2 * a),
    G = R + grow,
    end = Math.acos((R - a) / G),
    l = range(n + 1, (i) => {
      const t = (end * i) / n;
      return [-(G * Math.cos(t) - (R - a)), G * Math.sin(t)];
    });
  return [
    ...l,
    ...l
      .slice(0, -1)
      .reverse()
      .map(([x, y]) => [-x, y]),
  ].map(([x, y]) => [q.u + x, q.sp + y]);
};

export class Fr {
  constructor(g, x, y, z, h, rnd = Math.random) {
    this.g = g;
    this.o = [x, y, z];
    this.h = h;
    this.N = [Math.cos(h), Math.sin(h)];
    this.U = [Math.sin(h), -Math.cos(h)];
    this.rnd = rnd;
    this.part = null; // while a rod is drawn, see rod() in geo-core.js
  }
  P(u, v, w) {
    return [this.o[0] + this.U[0] * u + this.N[0] * w, this.o[1] + v, this.o[2] + this.U[1] * u + this.N[1] * w];
  }
  at(u, v, w, turn = 0) {
    return new Fr(this.g, ...this.P(u, v, w), this.h + turn, this.rnd);
  } // turn: +90° faces your left, -90° your right
  // four corners, counter-clockwise from the front; the last two may have another colour
  q(a, b, c, d, t, t2 = t, n) {
    const [A, B, C, D] = [this.P(...a), this.P(...b), this.P(...c), this.P(...d)];
    if (!n) {
      const x = [C[0] - A[0], C[1] - A[1], C[2] - A[2]],
        y = [D[0] - B[0], D[1] - B[1], D[2] - B[2]];
      n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
      const L = Math.hypot(...n);
      if (L < 1e-9) return this;
      n = n.map((v) => v / L);
    }
    const g = this.g,
      thin = (p) => (this.part ? thinAt(this.part, n, p) : 0),
      i = g.v(A, n, U4[0], { tone: t }, thin(A));
    g.v(B, n, U4[1], { tone: t }, thin(B));
    g.v(C, n, U4[2], { tone: t2 }, thin(C));
    g.v(D, n, U4[3], { tone: t2 }, thin(D));
    g.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    return this;
  }
  tri(a, b, c, t, t2 = t) {
    const [A, B, C] = [this.P(...a), this.P(...b), this.P(...c)],
      x = [B[0] - A[0], B[1] - A[1], B[2] - A[2]],
      y = [C[0] - A[0], C[1] - A[1], C[2] - A[2]],
      n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]],
      L = Math.hypot(...n);
    if (L < 1e-9) return this;
    const m = n.map((v) => v / L),
      g = this.g,
      i = g.v(A, m, U4[0], { tone: t });
    g.v(B, m, U4[1], { tone: t });
    g.v(C, m, U4[2], { tone: t2 });
    g.idx.push(i, i + 1, i + 2);
    return this;
  }
  // a flat patch facing you
  f(u0, u1, v0, v1, w, t, t2 = t) {
    return this.q([u0, v0, w], [u1, v0, w], [u1, v1, w], [u0, v1, w], t, t2);
  }
  // box between limits; skip: any of f(ront) k(back) l r t b
  bx(u0, u1, v0, v1, w0, w1, t, skip = 'b', t2 = t) {
    const s = (c) => !skip.includes(c);
    this.part = rod((u1 - u0) / 2, (v1 - v0) / 2, (w1 - w0) / 2, this.P((u0 + u1) / 2, (v0 + v1) / 2, (w0 + w1) / 2));
    if (s('f')) this.f(u0, u1, v0, v1, w1, t, t2);
    if (s('k')) this.q([u1, v0, w0], [u0, v0, w0], [u0, v1, w0], [u1, v1, w0], t, t2);
    if (s('l')) this.q([u0, v0, w0], [u0, v0, w1], [u0, v1, w1], [u0, v1, w0], t, t2);
    if (s('r')) this.q([u1, v0, w1], [u1, v0, w0], [u1, v1, w0], [u1, v1, w1], t, t2);
    if (s('t')) this.q([u0, v1, w1], [u1, v1, w1], [u1, v1, w0], [u0, v1, w0], t2);
    if (s('b')) this.q([u0, v0, w0], [u1, v0, w0], [u1, v0, w1], [u0, v0, w1], t);
    this.part = null;
    return this;
  }
  // sloping bar in the plane of the wall, thickness th above the line a-b
  bar(a, b, th, w0, w1, t, ends = true) {
    const [au, av] = a,
      [bu, bv] = b,
      L = Math.hypot(bu - au, bv - av),
      n = [(-(bv - av) / L) * th, ((bu - au) / L) * th],
      c = [bu + n[0], bv + n[1]],
      d = [au + n[0], av + n[1]];
    this.q([au, av, w1], [bu, bv, w1], [...c, w1], [...d, w1], t);
    this.q([bu, bv, w0], [au, av, w0], [...d, w0], [...c, w0], t);
    this.q([...d, w1], [...c, w1], [...c, w0], [...d, w0], t);
    this.q([au, av, w0], [bu, bv, w0], [bu, bv, w1], [au, av, w1], t);
    if (ends) {
      this.q([au, av, w0], [au, av, w1], [...d, w1], [...d, w0], t);
      this.q([bu, bv, w1], [bu, bv, w0], [...c, w0], [...c, w1], t);
    }
    return this;
  }
  // turned shape round a vertical axis: prof [[radius, height], ...] from the bottom; t may be a list, one per step
  lathe(u, w, prof, n, t, flat = false, spin = 0, a0 = 0, a1 = 2 * PI) {
    const g = this.g,
      O = this.P(u, 0, w),
      full = a1 - a0 > 6.28;
    for (let k = 0; k + 1 < prof.length; k++) {
      const [r0, v0] = prof[k],
        [r1, v1] = prof[k + 1],
        tone = { tone: Array.isArray(t[0]) ? t[k % t.length] : t },
        L = Math.hypot(r1 - r0, v1 - v0) || 1,
        ny = (r0 - r1) / L,
        nr = (v1 - v0) / L,
        dir = (a) => [Math.cos(a), Math.sin(a)],
        p = (a, r, v) => {
          const d = dir(a);
          return [O[0] + d[0] * r, O[1] + v, O[2] + d[1] * r];
        };
      let prev = null;
      for (let i = 0; i <= n; i++) {
        const a = this.h + spin + a0 + ((a1 - a0) * i) / n,
          mk = (b) => {
            const d = dir(b);
            return [d[0] * nr, ny, d[1] * nr];
          };
        if (flat) {
          if (i === n) break;
          const b = this.h + spin + a0 + ((a1 - a0) * (i + 1)) / n,
            m = mk((a + b) / 2),
            j = g.v(p(b, r0, v0), m, U4[0], tone);
          g.v(p(a, r0, v0), m, U4[1], tone);
          g.v(p(a, r1, v1), m, U4[2], tone);
          g.v(p(b, r1, v1), m, U4[3], tone);
          if (r0 > 1e-4) g.idx.push(j, j + 1, j + 2);
          if (r1 > 1e-4) g.idx.push(j, j + 2, j + 3);
          continue;
        }
        const m = mk(a),
          j = g.v(p(a, r0, v0), m, U4[0], tone);
        g.v(p(a, r1, v1), m, U4[3], tone);
        if (prev !== null) {
          if (r0 > 1e-4) g.idx.push(prev, prev + 1, j);
          if (r1 > 1e-4) g.idx.push(j, prev + 1, j + 1);
        }
        prev = j;
      }
    }
    return this;
  }
  ball(u, v, w, r, t, n = 6, sy = 1, m = 4) {
    return this.lathe(
      u,
      w,
      range(m + 1, (i) => [Math.sin((PI * i) / m) * r, v - Math.cos((PI * i) / m) * r * sy]),
      n,
      t,
    );
  }
  tube(pts, n, t) {
    this.g.tube(
      pts.map(([u, v, w, r]) => [...this.P(u, v, w), r]),
      n,
      { tone: t },
    );
    return this;
  }
  // flat outline [[u,v],...] facing you
  poly(p, w, t, holes = []) {
    const a = [...p, ...holes.flat()],
      cut = [];
    let n = p.length;
    for (const h of holes) {
      cut.push(n);
      n += h.length;
    }
    const g = this.g,
      m = [this.N[0], 0, this.N[1]],
      i0 = g.n;
    for (const [u, v] of a) g.v(this.P(u, v, w), m, [u, v], { tone: t });
    const id = earcut(a.flat(), cut.length ? cut : null);
    for (let i = 0; i < id.length; i += 3) {
      const [x, y, z] = [a[id[i]], a[id[i + 1]], a[id[i + 2]]],
        cw = (y[0] - x[0]) * (z[1] - x[1]) - (y[1] - x[1]) * (z[0] - x[0]) < 0;
      g.idx.push(i0 + id[i], i0 + id[cw ? i + 2 : i + 1], i0 + id[cw ? i + 1 : i + 2]);
    }
    return this;
  }
  // coursed stone or plain wall with real openings; each course is darker at its foot, which reads as a joint
  wall(u0, u1, v0, v1, o = {}) {
    const { w = 0, op = [], t = BASALT, course = 0.45, block = 1.7, gable, vary = 0.62, joint = 0.8 } = o,
      top = gable ? gable[1] : v1,
      lim = (v) => {
        if (!gable || v <= v1) return [u0, u1];
        const k = (v - v1) / (top - v1);
        return [lerp(u0, gable[0], k), lerp(u1, gable[0], k)];
      },
      cut = new Set([top, v1, v0]);
    for (const q of op) {
      cut.add(q.s);
      cut.add(q.sp);
      const H = rise(q);
      if (H) for (const k of [0.6, 1]) cut.add(q.sp + H * k);
    }
    const fixed = [...cut];
    for (let v = v0 + course; v < top - 0.1; v += course)
      if (!fixed.some((x) => Math.abs(x - v) < course * 0.27)) cut.add(v);
    const vs = [...cut].filter((v) => v >= v0 && v <= top).sort((a, b) => a - b);
    for (let i = 0; i + 1 < vs.length; i++) {
      const a = vs[i],
        b = vs[i + 1];
      if (b - a < 0.004) continue;
      const m = (a + b) / 2,
        row = i,
        k0 = joint,
        k1 = Math.min(1.07, joint + (1.07 - joint) * ((b - a) / course + 0.35)),
        A = lim(a),
        B = lim(b),
        act = op.filter((q) => m > q.s && m < crown(q)).sort((x, y) => x.u - y.u);
      const run = (p, r) => {
        const L = r[0] - p[0];
        if (L < 0.01 && r[1] - p[1] < 0.01) return;
        const n = Math.max(1, Math.round(L / block)),
          s = n > 1 ? (row % 2 ? 0.28 : -0.12) : 0;
        let e = 0;
        for (let j = 0; j < n; j++) {
          const f = j === n - 1 ? 1 : (j + 1 + s * (0.6 + this.rnd() * 0.8)) / n,
            c = 1 - vary / 2 + vary * this.rnd();
          this.q(
            [lerp(p[0], r[0], e), a, w],
            [lerp(p[0], r[0], f), a, w],
            [lerp(p[1], r[1], f), b, w],
            [lerp(p[1], r[1], e), b, w],
            mul(t, c * k0),
            mul(t, c * k1),
          );
          e = f;
        }
      };
      let cur = [A[0], B[0]];
      for (const q of act) {
        run(cur, [q.u - half(q, a), q.u - half(q, b)]);
        cur = [q.u + half(q, a), q.u + half(q, b)];
      }
      run(cur, [A[1], B[1]]);
    }
    return this;
  }
  // raised arch ring, optionally of two alternating stones
  band(q, wd, w0, w1, t, t2 = t, n = 5, legs = 0) {
    const a = arc(q, 0, n),
      b = arc(q, wd, n);
    for (let i = 0; i + 1 < a.length; i++) {
      const c = i % 2 ? t2 : t;
      this.q([...a[i], w1], [...a[i + 1], w1], [...b[i + 1], w1], [...b[i], w1], c);
      this.q([...b[i], w1], [...b[i + 1], w1], [...b[i + 1], w0], [...b[i], w0], mul(c, 0.9));
    }
    if (legs)
      for (const s of [-1, 1]) {
        const x = q.u + s * q.hw,
          y = x + s * wd;
        this.bx(Math.min(x, y), Math.max(x, y), q.sp - legs, q.sp, w0, w1, t, 'kb');
      }
    return this;
  }
  // sides of an opening, going in by d
  reveal(q, d, t, w = 0, n = 5) {
    const a = arc(q, 0, n),
      l = q.u - q.hw,
      r = q.u + q.hw;
    for (let i = 0; i + 1 < a.length; i++)
      this.q([...a[i + 1], w], [...a[i], w], [...a[i], w - d], [...a[i + 1], w - d], mul(t, 0.7));
    this.q([l, q.s, w], [l, q.s, w - d], [l, q.sp, w - d], [l, q.sp, w], t);
    this.q([r, q.s, w - d], [r, q.s, w], [r, q.sp, w], [r, q.sp, w - d], t);
    this.q([l, q.s, w], [r, q.s, w], [r, q.s, w - d], [l, q.s, w - d], mul(t, 1.25));
    return this;
  }
  fan(q, w, t, n = 5, t2 = t) {
    const a = arc(q, 0, n);
    for (let i = 0; i + 1 < a.length; i++) this.tri([q.u, q.sp, w], [...a[i + 1], w], [...a[i], w], t, t2);
    return this;
  }
  pane(q, w, t, t2 = t, n = 5) {
    this.f(q.u - q.hw, q.u + q.hw, q.s, q.sp, w, t, t2);
    return q.k === 'f' ? this : this.fan(q, w, t2, n);
  }
  // window with frame bars; tr: pale stone tracery in the arch head
  win(
    q,
    { d = 0.28, glass = DARK, frame = WOOD, stone = TRIM, bars = 3, ring = 0.2, stripe, tr, n = 4, out = 0.07 } = {},
  ) {
    const g2 = glass[0] >= 32 ? glass.map((v) => GLOW + (v - GLOW) * 0.55) : glass;
    this.reveal(q, d, mul(stone, 0.75), 0, n);
    this.pane(q, -d, g2, glass, n);
    const w = -d + 0.05,
      x = 0.035;
    this.f(q.u - x, q.u + x, q.s, tr ? q.sp : crown(q), w, frame);
    for (let i = 1; i <= bars; i++) {
      const v = lerp(q.s, q.sp, i / bars);
      this.f(q.u - q.hw, q.u + q.hw, v - 0.03, v + (i === bars ? 0.06 : 0.03), w, frame);
    }
    if (tr) {
      this.fan(q, -d * 0.35, tr, n);
      const r = q.hw * 0.34,
        c = q.sp + rise(q) * 0.36;
      this.poly(
        range(6, (i) => [q.u + Math.cos((i / 6) * 2 * PI + 0.52) * r, c + Math.sin((i / 6) * 2 * PI + 0.52) * r]),
        -d * 0.35 + 0.012,
        glass,
      );
    }
    if (ring) this.band(q, ring, 0, out, stone, stripe ?? stone, n);
    return this;
  }
  // ring of stone with a flower-shaped hole
  rose(u, v, r, t, hole = DARK, w = 0.05, n = 8) {
    const c = (R, z) => range(n, (i) => [u + Math.cos((i / n) * 2 * PI) * R, v + Math.sin((i / n) * 2 * PI) * R, z]),
      a = c(r, w),
      b = c(r * 0.66, w),
      e = c(r, 0);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.q(a[i], a[j], b[j], b[i], t);
      this.q(e[i], e[j], a[j], a[i], t);
    }
    this.poly(
      b.map((p) => [p[0], p[1]]),
      w * 0.3 + 0.004,
      mul(t, 0.8),
    );
    this.poly(
      range(10, (i) => {
        const k = r * (i % 2 ? 0.2 : 0.5);
        return [u + Math.cos((i / 10) * 2 * PI) * k, v + Math.sin((i / 10) * 2 * PI) * k];
      }),
      w * 0.3 + 0.012,
      hole,
    );
    return this;
  }
  // rows of clay tiles or sheets between the lower edge a-b and the upper edge d-c
  tiles(a, b, c, d, rows, t = TILE, joint = 0.45, vary = 0.2) {
    const m = (p, q, k) => [lerp(p[0], q[0], k), lerp(p[1], q[1], k), lerp(p[2], q[2], k)];
    for (let i = 0; i < rows; i++) {
      const k = 1 - vary / 2 + vary * this.rnd();
      this.q(
        m(a, d, i / rows),
        m(b, c, i / rows),
        m(b, c, (i + 1) / rows),
        m(a, d, (i + 1) / rows),
        mul(t, 1.15 * k),
        mul(t, joint * k),
      );
    }
    return this;
  }
  // railing along u: flat upright bars, seen from both sides
  rail(u0, u1, v, h, w, t, step = 0.16, bw = 0.05, top = 0.07) {
    this.bx(u0, u1, v + h - top, v + h, w - 0.05, w + 0.05, t);
    this.bx(u0, u1, v + 0.06, v + 0.12, w - 0.03, w + 0.03, t);
    const n = Math.max(1, Math.round((u1 - u0) / step));
    for (let i = 0; i < n; i++) {
      const u = lerp(u0, u1, (i + 0.5) / n);
      this.f(u - bw / 2, u + bw / 2, v + 0.1, v + h - top, w, t);
    }
    return this;
  }
  // letters baked from real type; size = em in metres; R bends the line round a circle whose centre is (u, v), tilt turns it (radians)
  txt(key, u, v, w, size, t, { al = 0, R = 0, fit, tilt = 0 } = {}) {
    const L = letters(key);
    if (!L) return 0;
    let k = size / 200;
    if (fit && L.w * k > fit) k = fit / L.w;
    const x0 = al === 0 ? -L.w / 2 : al > 0 ? -L.w : 0,
      m = ([x, y]) => {
        const X = (x + x0) * k,
          Y = y * k;
        if (tilt) return [u + X * Math.cos(tilt) - Y * Math.sin(tilt), v + X * Math.sin(tilt) + Y * Math.cos(tilt)];
        if (!R) return [u + X, v + Y];
        const a = X / R;
        return [u + Math.sin(a) * (R + Y), v + Math.cos(a) * (R + Y)];
      },
      nn = [this.N[0], 0, this.N[1]],
      g = this.g;
    for (const s of R ? L.raw.map((c) => tess(c.map((l) => dense(l).map(m)))) : L.shapes) {
      const i0 = g.n;
      for (const p of s.p) g.v(this.P(...(R ? p : m(p)), w), nn, [0, 0], { tone: t });
      for (let i = 0; i < s.i.length; i += 3) g.idx.push(i0 + s.i[i], i0 + s.i[i + 1], i0 + s.i[i + 2]);
    }
    return L.w * k;
  }
  // string of little lights hanging between points
  string(pts, step, sag, t = lit(7, 4.2, 1.5), r = 0.035) {
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i],
        b = pts[i + 1],
        L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
        n = Math.max(1, Math.round(L / step));
      for (let j = 0; j < n; j++) {
        const k = j / n;
        this.spark(lerp(a[0], b[0], k), lerp(a[1], b[1], k) - sag * 4 * k * (1 - k), lerp(a[2], b[2], k), r, t);
      }
    }
    return this;
  }
  spark(u, v, w, r, t) {
    const p = [u, v + r * 1.4, w],
      q = [u, v - r * 1.4, w],
      c = [
        [u - r, v, w + r],
        [u + r, v, w + r],
        [u, v, w - r * 1.3],
      ];
    for (let i = 0; i < 3; i++) {
      this.tri(c[i], c[(i + 1) % 3], p, t);
      this.tri(c[(i + 1) % 3], c[i], q, t);
    }
    return this;
  }
  // swallow-tailed saffron dhwaj on a pole, flying to your right
  flag(u, w, v, h, s = 1, dir = 1, t = SAFFRON) {
    this.tube(
      [
        [u, v, w, 0.045],
        [u, v + h, w, 0.03],
      ],
      5,
      [0.3, 0.2, 0.1],
    );
    this.ball(u, v + h + 0.06, w, 0.08, GOLD, 5);
    const y = v + h - 0.1,
      f = (k) => Math.sin(k * 5) * 0.12 * s;
    const T = range(6, (i) => {
      const k = i / 5;
      return [
        [u + dir * k * 1.5 * s, y - k * 0.42 * s, w + f(k)],
        [u + dir * k * (i === 5 ? 1.5 : 1.35) * s, y - (1.25 - k * 0.5) * s - k * 0.1 * s, w + f(k)],
      ];
    });
    const mid = [u + dir * 0.85 * s, y - 0.72 * s, w + f(0.6)];
    for (let i = 0; i < 3; i++) this.q(T[i][1], T[i + 1][1], T[i + 1][0], T[i][0], mul(t, 0.85 + 0.15 * i), mul(t, 1));
    this.tri(T[3][0], mid, T[5][0], t);
    this.tri(T[3][1], T[5][1], mid, t);
    this.tri(T[3][1], mid, T[3][0], t);
    return this;
  }
  steps(u0, u1, v0, v1, w0, w1, n, t) {
    for (let i = 0; i < n; i++)
      this.bx(u0, u1, v0, lerp(v0, v1, (i + 1) / n), w0, lerp(w1, w0, i / n), mul(t, 1 - 0.06 * i), 'kb');
    return this;
  }
  // sweep a cross-section [[across, up], ...] along points [u, v, w]: across = right of travel, list it clockwise as seen looking along
  sweep(pts, sec, t, close = false) {
    const n = pts.length,
      F = pts.map((p, i) => {
        const a = pts[Math.max(0, i - 1)],
          b = pts[Math.min(n - 1, i + 1)],
          x = b[0] - a[0],
          y = b[2] - a[2],
          l = Math.hypot(x, y) || 1,
          e =
            i && i < n - 1
              ? (() => {
                  const c = pts[i],
                    l1 = Math.hypot(c[0] - a[0], c[2] - a[2]) || 1,
                    l2 = Math.hypot(b[0] - c[0], b[2] - c[2]) || 1,
                    d = ((c[0] - a[0]) * (b[0] - c[0]) + (c[2] - a[2]) * (b[2] - c[2])) / l1 / l2;
                  return 1 / Math.sqrt(Math.max(0.3, (1 + d) / 2));
                })()
              : 1;
        return [(-y / l) * e, (x / l) * e];
      }),
      at = (i, s) => [pts[i][0] + F[i][0] * s[0], pts[i][1] + s[1], pts[i][2] + F[i][1] * s[0]],
      m = close ? sec.length : sec.length - 1;
    for (let i = 0; i + 1 < n; i++)
      for (let k = 0; k < m; k++) {
        const a = sec[k],
          b = sec[(k + 1) % sec.length];
        this.q(at(i, a), at(i, b), at(i + 1, b), at(i + 1, a), Array.isArray(t[0]) ? t[k % t.length] : t);
      }
    return this;
  }
}
// outline and holes -> points and triangles, counter-clockwise
const tess = (c) => {
  const p = c.flat(),
    cut = [];
  let n = 0;
  c.forEach((l, i) => {
    if (i) cut.push(n);
    n += l.length;
  });
  const id = earcut(p.flat(), cut.length ? cut : null);
  for (let i = 0; i < id.length; i += 3) {
    const [a, b, e] = [p[id[i]], p[id[i + 1]], p[id[i + 2]]];
    if ((b[0] - a[0]) * (e[1] - a[1]) - (b[1] - a[1]) * (e[0] - a[0]) < 0)
      [id[i + 1], id[i + 2]] = [id[i + 2], id[i + 1]];
  }
  return { p, i: id };
};
const dense = (l) =>
  l.flatMap((a, i) => {
    const b = l[(i + 1) % l.length],
      n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 30) || 1;
    return range(n, (k) => [lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]);
  });
const dec = new Map(); // key -> { w, shapes: [{ p: [[x, y]], i: [triangles] }] }, units 1/200 em
function letters(key) {
  let r = dec.get(key);
  if (r !== undefined) return r;
  const s = LETTERS[key];
  if (!s) {
    dec.set(key, null);
    return null;
  }
  const B = Uint8Array.from(atob(s), (c) => c.charCodeAt(0)),
    D = new DataView(B.buffer);
  let o = 2;
  const sh = [];
  while (o < B.length) {
    const n = D.getUint16(o, true),
      hole = n >> 15,
      m = n & 32767;
    let x = D.getInt16(o + 2, true),
      y = D.getInt16(o + 4, true);
    o += 6;
    const L = [[x, y]];
    for (let i = 1; i < m; i++, o += 2) L.push([(x += D.getInt8(o)), (y += D.getInt8(o + 1))]);
    if (hole) sh.at(-1).push(L);
    else sh.push([L]);
  }
  r = { w: D.getInt16(0, true), raw: sh, shapes: sh.map(tess) };
  dec.set(key, r);
  return r;
}
export const addLetters = (o) => {
  for (const k in o) {
    LETTERS[k] = o[k];
    dec.delete(k);
  }
}; // lettering that comes with the map of another area
const frame = (g, l, ctx, dy = 0.15, h = l.h) => new Fr(g, l.x, ctx.y(l.x, l.z) + dy, l.z, h, ctx.rnd),
  glowAt = (F, ctx, u, v, w, c, r = 14) => ctx.light(...F.P(u, v, w), c, r),
  wallOf = (F, ctx, u0, w0, u1, w1, tag = 'wall') => {
    const a = F.P(u0, 0, w0),
      b = F.P(u1, 0, w1);
    ctx.collide.segment(a[0], a[2], b[0], b[2], tag);
  },
  postAt = (F, ctx, u, w, r, tag = 'post') => {
    const a = F.P(u, 0, w);
    ctx.collide.post(a[0], a[2], r, tag);
  },
  ground = (F, ctx, u, w) => {
    const p = F.P(u, 0, w);
    return ctx.y(p[0], p[2]) - F.o[1] + 0.15;
  },
  block = (F, ctx, u0, u1, w0, w1) => {
    wallOf(F, ctx, u0, w1, u1, w1);
    wallOf(F, ctx, u1, w1, u1, w0);
    wallOf(F, ctx, u1, w0, u0, w0);
    wallOf(F, ctx, u0, w0, u0, w1);
  };

// ===== Fergusson College main building, 1895: basalt with pale trim, gabled wings, porch tower towards the avenue =====
// The footprint is OSM way 282003231. Origin: middle of the porch on the front wall line; the front looks north on to the avenue.
const FC = { x: -777.45, z: -262.5, h: -1.376 },
  W1 = 1.05,
  W2 = 6.35;
function fergusson(g, l, ctx) {
  const O = { ...l, ...FC },
    y = ctx.y(FC.x, FC.z) + 0.62,
    F = new Fr(g, FC.x, y, FC.z, FC.h, ctx.rnd),
    r = ctx.rnd,
    pick = (p) => (r() < p ? (r() < 0.5 ? ROOM : WARM) : DARK),
    LACE = [0.5, 0.46, 0.38],
    S = 5.25,
    E = 8.9;
  const lower = (u, hw = 0.5) => ({ u, s: W1, sp: 3.05, hw, k: 'p' }),
    upper = (u, hw = 0.46, sp = 7.9, s = W2) => ({ u, s, sp, hw, k: 'p', pt: 1.2 }),
    door = (u, hw = 0.6) => ({ u, s: 0, sp: 2.5, hw, k: 's' });
  const string = (f, u0, u1, v, d = 0.12, h = 0.2) => f.bx(u0, u1, v, v + h, 0, d, TRIM, 'k'),
    plinth = (f, u0, u1) => {
      f.bx(u0, u1, -2.4, 0.55, 0, 0.14, mul(BASALT, 0.8), 'kb');
      f.bx(u0, u1, 0.55, 0.68, 0, 0.18, TRIM, 'kb');
    };
  const corbels = (f, u0, u1, v, d = 0.2, step = 0.42) => {
    const n = Math.round((u1 - u0) / step);
    for (let i = 0; i < n; i++) {
      const u = lerp(u0, u1, (i + 0.5) / n);
      f.bx(u - 0.09, u + 0.09, v - 0.22, v, 0, d, TRIM, 'kt');
    }
  };
  // --- a gabled pavilion, seen from its own front
  const pavilion = (cu, hw) => {
    const f = F.at(cu, 0, 0.6),
      d = hw * 0.47,
      lo = [-d - 0.62, -d + 0.62, d - 0.62, d + 0.62].map((u) => lower(u, 0.48)),
      up = [upper(-hw * 0.6), upper(-0.62, 0.46, 8.35), upper(0.62, 0.46, 8.35), upper(hw * 0.6)],
      apex = E + hw * 0.8;
    f.wall(-hw, hw, 0, E, { op: [...lo, ...up], gable: [0, apex], block: 2.2 });
    plinth(f, -hw - 0.05, hw + 0.05);
    for (const q of lo) f.win(q, { glass: pick(0.55), tr: LACE, ring: 0.17 });
    for (const q of up) f.win(q, { glass: pick(0.6), ring: 0.2, stripe: CREAMST });
    string(f, -hw, hw, S - 0.1);
    string(f, -hw * 0.6 - 0.8, hw * 0.6 + 0.8, W2 - 0.16, 0.14, 0.14);
    for (const s of [-d, d]) string(f, s - 1.35, s + 1.35, W1 - 0.14, 0.16, 0.14);
    f.rose(0, 4.55, 0.34, CREAMST);
    f.rose(0, 9.65, 0.32, CREAMST);
    f.rose(0, apex - 1.65, 0.44, CREAMST);
    for (const s of [-1, 1]) {
      f.at(s * hw, 0, 0, s > 0 ? -PI / 2 : PI / 2).wall(s > 0 ? 0 : -0.6, s > 0 ? 0.6 : 0, 0, E, { block: 3 });
    }
    // timber bargeboards under deep eaves
    const k = 0.8,
      o = hw + 0.75,
      e = apex - k * o;
    for (const s of [-1, 1]) {
      const a = [s * o, e - 0.02],
        b = [0, apex - 0.02];
      s < 0 ? f.bar(b, a, 0.3, 0.72, 0.8, WOOD) : f.bar(a, b, 0.3, 0.72, 0.8, WOOD);
      for (let i = 1; i < 13; i++) {
        const u = (s * o * i) / 13,
          v = apex - k * Math.abs(u);
        f.tri([u - 0.13, v - 0.3, 0.77], [u, v - 0.52, 0.77], [u + 0.13, v - 0.3, 0.77], WOOD);
      }
    }
    f.lathe(
      0,
      0.76,
      [
        [0.09, apex - 0.1],
        [0.05, apex + 0.35],
        [0.1, apex + 0.5],
        [0, apex + 1.1],
      ],
      5,
      WOOD,
    );
    return { cu, hw, apex, k, o };
  };
  // --- verandah: pale timber posts and balusters on brackets, tiled lean-to above
  const verandah = (f, u0, u1, n, d = 1.5, white = false) => {
    const v = S - 0.32,
      P = white ? [0.62, 0.5, 0.26] : [0.36, 0.3, 0.24],
      R = white ? [0.7, 0.68, 0.6] : [0.44, 0.38, 0.32];
    f.bx(u0, u1, v - 0.16, v + 0.06, 0, d, WOOD, '');
    for (let i = 0; i <= n; i++) {
      const u = lerp(u0 + 0.1, u1 - 0.1, i / n);
      f.bx(u - 0.09, u + 0.09, v, 7.45, d - 0.24, d - 0.06, P, 'btk');
      f.q(
        [u - 0.06, v - 0.95, 0.02],
        [u + 0.06, v - 0.95, 0.02],
        [u + 0.06, v - 0.16, d - 0.1],
        [u - 0.06, v - 0.16, d - 0.1],
        WOOD,
      );
      f.q([u, v - 0.95, 0], [u, v - 0.16, d - 0.1], [u, v - 0.16, 0], [u, v - 0.16, 0], WOOD);
      if (i < n) {
        const u2 = lerp(u0 + 0.1, u1 - 0.1, (i + 1) / n);
        f.rail(u + 0.09, u2 - 0.09, v + 0.06, 0.95, d - 0.15, R, 0.2, 0.095);
        for (const [a, b] of [
          [u + 0.09, 1],
          [u2 - 0.09, -1],
        ])
          f.tri(
            [a, 7.45, d - 0.15],
            b > 0 ? [a, 7, d - 0.15] : [a - 0.42, 7.45, d - 0.15],
            b > 0 ? [a + 0.42, 7.45, d - 0.15] : [a, 7, d - 0.15],
            P,
          );
      }
    }
    f.bx(u0, u1, 7.4, 7.56, d - 0.26, d - 0.04, WOOD, '');
    if (!white) {
      f.tiles(
        [u0 - 0.1, 7.32, d + 0.35],
        [u1 + 0.1, 7.32, d + 0.35],
        [u1 + 0.1, 8.02, 0.02],
        [u0 - 0.1, 8.02, 0.02],
        4,
      );
      f.f(u0 - 0.1, u1 + 0.1, 7.2, 7.34, d + 0.34, WOOD);
    }
    f.q([u0, v + 0.065, d], [u1, v + 0.065, d], [u1, v + 0.065, 0], [u0, v + 0.065, 0], [0.12, 0.09, 0.07]);
  };
  const flats = (u0, u1, n, p = 0.45) =>
    range(n, (i) => ({
      u: lerp(u0, u1, (i + 0.5) / n),
      s: 5.15,
      sp: 7.15,
      hw: Math.min(0.5, ((u1 - u0) / n) * 0.36),
      k: 'f',
      p,
    }));
  const link = (u0, u1, n) => {
    const f = F,
      c = (u0 + u1) / 2,
      w = u1 - u0,
      big = w > 7,
      lo = big
        ? [c - 2.6, c - 1.5, c + 0.2, c + 1.3].map((u) => lower(u, 0.44))
        : [c - 0.95, c + 0.15].map((u) => lower(u, 0.44)),
      dr = door(big ? c + 3.0 : c + 1.75, 0.5),
      up = flats(u0 + 0.2, u1 - 0.2, n);
    f.wall(u0, u1, 0, E, { op: [...lo, dr, ...up], block: 2.6 });
    plinth(f, u0, dr.u - 0.6);
    for (const q of lo) f.win(q, { glass: pick(0.5), tr: LACE, ring: 0.17 });
    f.win(dr, { glass: [0.035, 0.018, 0.012], bars: 2, ring: 0.18 });
    for (const q of up) f.win(q, { glass: pick(0.45), ring: 0, bars: 4, d: 0.2 });
    f.rose(dr.u, 3.75, 0.3, CREAMST);
    verandah(f, u0, u1, n);
    for (let i = 0; i < 2 + big; i++) f.rose(lerp(u0, u1, (i + 0.6) / (2.2 + big)), 8.45, 0.2, TRIM);
    string(f, u0, u1, E - 0.12, 0.16, 0.14);
  };
  const lowBay = (u0, u1) => {
    const c = (u0 + u1) / 2,
      d = door(c, 0.62),
      q = upper(c, 0.42, 7, 5.9);
    F.wall(u0, u1, 0, 8, { op: [d, q], block: 1.2 });
    F.win(d, { glass: [0.03, 0.016, 0.012], bars: 2, ring: 0.2 });
    F.win(q, { glass: pick(0.5), ring: 0.2 });
    string(F, u0, u1, S - 0.1);
    F.steps(c - 0.9, c + 0.9, -2, 0, 0.1, 1.5, 5, TRIM);
  };
  // --- porch tower
  const T = 4.3,
    D = 5.3,
    TE = 11.7,
    TA = 14.3,
    tower = F.at(0, 0, D),
    big = { u: 0, s: 5.75, sp: 8.55, hw: 2.9, k: 'r' };
  {
    const f = tower,
      arches = [
        { u: 0, s: 0, sp: 3.1, hw: 1.12, k: 'r' },
        { u: -2.32, s: 0, sp: 3.1, hw: 0.6, k: 'r' },
        { u: 2.32, s: 0, sp: 3.1, hw: 0.6, k: 'r' },
      ];
    f.wall(-T, T, 0, TE, { op: [...arches, big], gable: [0, TA], block: 1.5, course: 0.45 });
    for (const q of arches) {
      f.reveal(q, 0.8, TRIM);
      f.band(q, q.hw > 1 ? 0.34 : 0.26, 0, 0.09, TRIM, CREAMST, 6);
    }
    for (const u of [-3.35, -1.42, 1.42, 3.35]) {
      f.bx(u - 0.42, u + 0.42, 2.92, 3.14, -0.8, 0.12, TRIM, 'k');
      f.bx(u - 0.4, u + 0.4, 0, 0.35, -0.8, 0.1, TRIM, 'kb');
    }
    f.reveal(big, 0.34, TRIM, 0, 9);
    const up = [
        { u: 0, s: 6.35, sp: 8.75, hw: 0.72, k: 'p' },
        { u: -1.75, s: 6.35, sp: 8.3, hw: 0.45, k: 'p' },
        { u: 1.75, s: 6.35, sp: 8.3, hw: 0.45, k: 'p' },
      ],
      b = f.at(0, 0, -0.34);
    b.wall(-2.9, 2.9, 5.75, 11.45, { op: up, block: 1.3, course: 0.45 });
    up.forEach((q, i) =>
      b.win(q, { glass: i ? ROOM : lit(1.7, 0.95, 0.36), ring: 0.22, bars: 5, stripe: CREAMST, d: 0.22 }),
    );
    b.rose(0, 10.62, 0.42, CREAMST, ROOM);
    b.rose(-1.2, 10, 0.24, CREAMST);
    b.rose(1.2, 10, 0.24, CREAMST);
    f.band(big, 0.56, 0, 0.12, TRIM, CREAMST, 9);
    for (const s of [-1, 1]) {
      f.lathe(
        s * 3.18,
        0.12,
        [
          [0.2, 5.55],
          [0.13, 5.75],
          [0.13, 8.2],
          [0.26, 8.5],
          [0.26, 8.6],
        ],
        6,
        CREAMST,
      );
      f.lathe(
        s * (T - 0.12),
        0.05,
        [
          [0.26, 0],
          [0.2, 0.4],
          [0.2, 9.4],
          [0.32, 9.8],
          [0.32, 9.95],
          [0.18, 10],
          [0.18, TE - 0.6],
        ],
        6,
        TRIM,
      );
    }
    string(f, -T - 0.12, T + 0.12, 5.3, 0.18, 0.26);
    string(f, -T, -2.9, 8.5, 0.12, 0.18);
    string(f, 2.9, T, 8.5, 0.12, 0.18);
    f.rose(0, 13.05, 0.34, CREAMST);
    // stepped cornice, corner blocks and the stone fleur-de-lis
    const a = [T + 0.1, TE],
      c = [0, TA],
      z = [-T - 0.1, TE];
    f.bar(a, c, 0.34, -0.5, 0.3, CREAMST);
    f.bar(c, z, 0.34, -0.5, 0.3, CREAMST);
    for (const s of [-1, 1]) {
      for (let i = 1; i < 11; i++) {
        const u = (s * T * (i - 0.3)) / 10.4,
          v = TA - (Math.abs(u) / T) * (TA - TE);
        f.bx(u - 0.1, u + 0.1, v - 0.3, v + 0.02, 0, 0.22, CREAMST, 'kt');
      }
      f.bx(s * (T - 0.35) - 0.65, s * (T - 0.35) + 0.65, TE - 0.35, TE + 0.42, -0.95, 0.34, CREAMST, '');
    }
    f.bx(-0.45, 0.45, TA + 0.1, TA + 0.62, -0.55, 0.35, CREAMST, 'b');
    f.lathe(
      0,
      -0.1,
      [
        [0.36, TA + 0.6],
        [0.2, TA + 0.75],
        [0.16, TA + 1.0],
        [0.3, TA + 1.1],
        [0.12, TA + 1.25],
        [0.2, TA + 1.6],
        [0, TA + 2.15],
      ],
      7,
      CREAMST,
    );
    for (const s of [-1, 1])
      f.tube(
        [
          [0, TA + 1.2, -0.1, 0.1],
          [s * 0.34, TA + 1.55, -0.1, 0.12],
          [s * 0.52, TA + 1.42, -0.1, 0.05],
        ],
        5,
        CREAMST,
      );
    // sides with the carriage arch
    for (const s of [-1, 1]) {
      const q = f.at(s * T, 0, -D / 2, s < 0 ? PI / 2 : -PI / 2),
        H = D / 2,
        arch = { u: 0, s: 0, sp: 2.75, hw: 1.62, k: 'r' },
        rel = { u: 0, s: 6.3, sp: 8.8, hw: 1.7, k: 'r' },
        w2 = [-0.68, 0.68].map((u) => ({ u, s: 6.35, sp: 8.35, hw: 0.42, k: 'p' }));
      q.wall(-H, H, 0, TE + 0.1, { op: [arch, ...w2], block: 1.5, course: 0.45 });
      q.reveal(arch, 0.8, TRIM);
      q.band(arch, 0.36, 0, 0.09, TRIM, CREAMST, 7);
      for (const q2 of w2) q.win(q2, { glass: WARM, ring: 0.18, bars: 4, stripe: CREAMST });
      q.band(rel, 0.44, 0, 0.12, TRIM, CREAMST, 8);
      q.rose(0, 9.75, 0.3, CREAMST);
      string(q, -H, H, 5.3, 0.18, 0.26);
      string(q, -H, H, 8.62, 0.1, 0.16);
      q.bx(-H, H, TE - 0.05, TE + 0.35, -0.5, 0.26, CREAMST, '');
      corbels(q, -H, H, TE - 0.05, 0.22);
      q.lathe(
        0,
        0,
        [
          [0.2, TE + 0.35],
          [0.12, TE + 0.6],
          [0.22, TE + 0.72],
          [0, TE + 1.05],
        ],
        6,
        CREAMST,
      );
      const col = s < 0 ? 1 : -1;
      q.bx(col * 0.62 - 1.35, col * 0.62 + 1.35, 4.68, 5.22, 0, 0.12, [0.62, 0.6, 0.54], 'kb');
      q.txt('main', col * 0.62, 4.84, 0.135, 0.34, BLACK, { fit: 2.5 });
    }
    f.tiles([-T, TE + 0.05, -D - 3.5], [-T, TE + 0.05, -0.5], [0, TA + 0.02, -0.5], [0, TA + 0.02, -D - 3.5], 9);
    f.tiles([T, TE + 0.05, -0.5], [T, TE + 0.05, -D - 3.5], [0, TA + 0.02, -D - 3.5], [0, TA + 0.02, -0.5], 9);
    // inside: floor, ceiling, lit doorway into the hall
    f.q([-T, 0.015, 0], [T, 0.015, 0], [T, 0.015, -D], [-T, 0.015, -D], [0.2, 0.18, 0.16]); // just above the thresholds of the arches
    f.q([-T, 5, -D], [T, 5, -D], [T, 5, 0], [-T, 5, 0], [0.42, 0.37, 0.29]);
    f.bx(-T, T, -2.4, 0, -D, 0.12, mul(BASALT, 0.8), 'kbt');
    const hall = F.at(0, 0, 0.03);
    hall.pane({ u: 0, s: 0, sp: 2.6, hw: 1, k: 'r' }, 0.06, lit(1.0, 0.58, 0.23), lit(1.6, 0.95, 0.38), 6);
    hall.band({ u: 0, s: 0, sp: 2.6, hw: 1, k: 'r' }, 0.25, 0, 0.1, TRIM, CREAMST, 6, 2.6);
    for (const u of [-0.33, 0.33]) hall.f(u - 0.03, u + 0.03, 0, 3.4, 0.08, WOOD);
    hall.f(-1, 1, 2.56, 2.66, 0.08, WOOD);
    F.bx(-0.7, 0.7, 4.86, 4.92, D * 0.5 - 0.05, D * 0.5 + 0.05, COOL, 't');
    f.steps(-T, T, -1.2, 0, 0.12, 1.5, 4, TRIM);
    for (const s of [-1, 1])
      f.at(s * T, 0, -D / 2, s < 0 ? PI / 2 : -PI / 2).steps(-1.7, 1.7, -1.6, 0, 0.1, 2, 5, TRIM);
  }
  F.wall(-T, T, 0, E, { block: 2.2 });
  link(-9.9, -T, 4);
  link(T, 12.4, 6);
  const pe = pavilion(-14.4, 4.5),
    pw = pavilion(17.4, 5);
  lowBay(-21.5, -18.9);
  lowBay(22.4, 25.9);
  // --- long sides: white arcade below, balcony with white balustrade above
  const side = (f, L, bays, w = 0) => {
    const solid = 4.6,
      m = (L - solid - 0.6) / bays,
      A = range(bays, (i) => ({ u: solid + m * (i + 0.5), s: 0, sp: 2.55, hw: m * 0.36, k: 'r' })),
      front = [lower(1.4, 0.44), lower(3.1, 0.44)],
      up = [upper(1.4, 0.4, 7, 5.9), upper(3.1, 0.4, 7, 5.9)],
      fl = flats(solid + 0.2, L - 0.8, bays, 0.4);
    f.wall(0, L, 0, 8, { op: [...front, ...up, ...A, ...fl], block: 3, w });
    plinth(f, 0, solid);
    for (const q of front) f.win(q, { glass: pick(0.5), tr: LACE });
    for (const q of up) f.win(q, { glass: pick(0.5) });
    A.forEach((q, i) => {
      f.reveal(q, 0.45, TRIM);
      f.band(q, 0.26, 0, 0.1, CREAMST, TRIM, 6);
      const mid = i === Math.floor(bays / 2),
        wh = [0.6, 0.56, 0.46];
      f.pane(q, -0.45, mid ? [0.02, 0.018, 0.018] : wh, mid ? WOOD : wh, 6);
      if (!mid) {
        const x = q.hw * 0.42,
          on = pick(0.55);
        f.f(q.u - x, q.u + x, 1.1, 2.35, -0.43, on);
        f.f(q.u - 0.03, q.u + 0.03, 1.1, 2.35, -0.41, WOOD);
        f.bx(q.u - x - 0.08, q.u + x + 0.08, 2.35, 2.45, -0.45, -0.38, WOOD, 'kt');
      }
      f.bx(q.u - m / 2 - 0.13, q.u - q.hw, 2.4, 2.6, 0, 0.12, CREAMST, 'k');
      f.bx(q.u + q.hw, q.u + m / 2 + 0.13, 2.4, 2.6, 0, 0.12, CREAMST, 'k');
    });
    for (const q of fl) f.win(q, { glass: pick(q.p), ring: 0, bars: 4, d: 0.2, frame: [0.5, 0.4, 0.2] });
    f.bx(solid, L, -2.4, 0, 0, 0.12, mul(BASALT, 0.8), 'kb');
    string(f, 0, L, S - 0.1);
    verandah(f, solid, L - 0.4, bays, 1.25, true);
  };
  side(F.at(-21.5, 0, 0, PI / 2).at(-25.5, 0, 0), 25.5, 7); // east: its left end is the back
  const ws = F.at(25.9, 0, 0, -PI / 2);
  side(ws, 25.9, 7);
  // --- plain backs round the courtyard
  const back = (f, L, n) => {
    const o = [
      ...range(n, (i) => ({ u: (L * (i + 0.5)) / n, s: 1.2, sp: 2.9, hw: 0.45, k: 's' })),
      ...range(n, (i) => ({ u: (L * (i + 0.5)) / n, s: 5.9, sp: 7.2, hw: 0.45, k: 's' })),
    ];
    f.wall(0, L, -2.4, 8, { op: o, course: 0.8, block: 3.4 });
    for (const q of o) f.pane(q, -0.02, pick(0.35), undefined, 2);
  };
  back(F.at(-10.5, 0, -25.5, PI), 11, 4);
  back(F.at(25.9, 0, -25.9, PI), 17.3, 5);
  back(F.at(8.6, 0, -13.3, PI), 19.1, 6);
  back(F.at(-10.5, 0, -13.3, -PI / 2), 12.2, 4);
  back(F.at(8.6, 0, -25.9, PI / 2), 12.6, 4);
  // --- tiled roofs
  const ridge = 12.35;
  F.tiles([-21.5, E - 0.1, 0.5], [25.9, E - 0.1, 0.5], [25.9, ridge, -6.6], [-21.5, ridge, -6.6], 9);
  F.tiles([25.9, 7.9, -13.9], [-21.5, 7.9, -13.9], [-21.5, ridge, -6.6], [25.9, ridge, -6.6], 7);
  F.bx(-19, 23, ridge - 0.05, ridge + 0.16, -6.75, -6.45, mul(TILE, 1.3), 'b');
  const arm = (p, uo, ui, wb) => {
    const { cu, apex, k, o } = p,
      s = Math.sign(uo - cu),
      eo = 7.86,
      f0 = 1.45,
      hip = wb + 5,
      gA = apex + 0.12,
      ev = gA - k * o,
      lo = (a, b, c, d, n) => (s < 0 ? F.tiles(a, b, c, d, n) : F.tiles(b, a, d, c, n)); // outer slope is steep over the gable and eases out over the side
    lo([cu + s * o, ev, -4.2], [cu + s * o, ev, f0], [cu, gA, f0], [cu, gA, -4.2], 9);
    const ux = uo + s * 1.25,
      ex = 7.42;
    lo([ux, ex, wb - 0.6], [ux, ex, -4.2], [cu, gA, -4.2], [cu, gA, hip], 10);
    F.bx(Math.min(ux, ux - s * 0.1), Math.max(ux, ux - s * 0.1), ex - 0.22, ex + 0.02, wb - 0.6, -4.2, WOOD, '');
    F.tri(
      ...(s < 0
        ? [
            [ux, ex, -4.2],
            [uo, eo, -4.2],
            [cu, gA, -4.2],
          ]
        : [
            [uo, eo, -4.2],
            [ux, ex, -4.2],
            [cu, gA, -4.2],
          ]),
      WOOD,
    );
    lo([uo, eo, -4.2], [uo, eo, 0.6], [cu + s * (o - 0.35), ev + 0.35, 0.6], [cu + s * (o - 0.35), ev + 0.35, -4.2], 4);
    F.bx(Math.min(uo, uo - s * 0.12), Math.max(uo, uo - s * 0.12), eo - 0.2, eo + 0.02, -4.2, 0.62, WOOD, '');
    F.f(Math.min(uo, cu + s * o), Math.max(uo, cu + s * o), eo - 0.2, eo + 0.02, 0.61, WOOD);
    lo([ui, 7.86, f0 - 1.4], [ui, 7.86, wb - 0.6], [cu, gA, hip], [cu, gA, f0 - 1.4], 9);
    lo([cu - s * o, ev, f0], [cu - s * o, ev, -3], [cu, gA, -3], [cu, gA, f0], 9);
    F.tiles(
      [Math.max(ux, ui), s > 0 ? ex : 7.86, wb - 0.6],
      [Math.min(ux, ui), s > 0 ? 7.86 : ex, wb - 0.6],
      [cu, gA, hip],
      [cu, gA, hip],
      8,
    );
    F.bx(cu - 0.14, cu + 0.14, gA - 0.06, gA + 0.14, hip, f0, mul(TILE, 1.3), 'b');
    F.lathe(
      cu,
      hip,
      [
        [0.1, gA],
        [0.05, gA + 0.5],
        [0, gA + 1],
      ],
      5,
      WOOD,
    );
  };
  arm(pe, -22.2, -10, -25.5);
  arm(pw, 26.6, 8.1, -25.9);
  // --- hedges along the wings and warm floodlights in them
  for (const [a, b] of [
    [-18.4, -10.6],
    [-9.6, -5],
    [5, 11.6],
    [13, 21.8],
  ]) {
    F.bx(
      a - 0.3,
      b + 0.3,
      -3,
      Math.max(0.12, ground(F, ctx, (a + b) / 2, 2.2) + 0.22),
      1.3,
      2.9,
      mul(BASALT, 0.9),
      'kb',
    );
    const n = Math.round((b - a) / 1.05);
    for (let i = 0; i < n; i++) {
      const u = lerp(a, b, (i + 0.5) / n),
        v = Math.max(0.1, ground(F, ctx, u, 2.2) + 0.2),
        q = 0.5 + r() * 0.24;
      F.ball(u, v + q * 0.55, 1.9 + r() * 0.5, q, mul(GREEN, 0.35 + r() * 0.55), 5, 0.9 + r() * 0.5, 3);
    }
  }
  for (const u of [-14.4, 17.4]) glowAt(F, ctx, u, 1.6, 6.5, [150, 98, 51], 19);
  glowAt(F, ctx, 0, 2.2, D + 6, [165, 109, 58], 20);
  glowAt(F, ctx, 0, 3.8, D * 0.5, [70, 62, 46], 11);
  glowAt(F, ctx, -29, 1.4, -11, [105, 68, 36], 18);
  ctx.prop?.(
    'postbox',
    ...(() => {
      const p = F.P(2.9, 0, D + 1.7);
      return [p[0], p[2]];
    })(),
    FC.h,
  );
  wallOf(F, ctx, -21.5, 0.2, -T, 0.2);
  wallOf(F, ctx, T, 0.2, 25.9, 0.2);
  wallOf(F, ctx, 25.9, 0.2, 25.9, -25.9);
  wallOf(F, ctx, -21.5, -25.5, -21.5, 0.2);
  wallOf(F, ctx, -10.5, -25.5, -21.5, -25.5);
  wallOf(F, ctx, 25.9, -25.9, 8.6, -25.9);
  block(F, ctx, -T, T, 0, D - 0.6);
  void O;
}
// ===== the white arch on FC Road, letters bent along it =====
function fcgate(g, l, ctx) {
  // l.h points along the road into the campus or out of it; the arch spans the road
  const out = Math.cos(l.h) > 0 ? l.h : l.h + PI,
    F = frame(g, l, ctx, 0, out),
    HW = 3.9,
    V = 3.5,
    Ri = 3.55,
    Ro = 5.32,
    W = [0.56, 0.55, 0.52],
    n = 22,
    A = (R, i) => {
      const a = -PI / 2 + (PI * i) / n;
      return [Math.sin(a) * R * (R === Ri ? 1.02 : 1), V + Math.cos(a) * R * (R === Ri ? 0.98 : 1)];
    };
  for (const s of [-1, 1]) {
    const u = s * (HW + 0.35),
      gy = ground(F, ctx, u, 0) - 0.15;
    F.bx(u - 0.62, u + 0.62, gy - 1, gy + 0.5, -0.55, 0.55, mul(W, 0.75));
    F.bx(u - 0.52, u + 0.52, gy, V - 0.32, -0.45, 0.45, W);
    for (const z of [0.46, -0.46])
      for (let i = 0; i < 5; i++) {
        const x = u - 0.38 + i * 0.19;
        F.bx(
          x - 0.04,
          x + 0.04,
          gy + 0.7,
          V - 0.5,
          Math.min(z, z * 1.1),
          Math.max(z, z * 1.1),
          mul(W, 0.62),
          'bt' + (z > 0 ? 'k' : 'f'),
        );
      }
    F.bx(u - 0.7, u + 0.7, V - 0.32, V + 0.06, -0.6, 0.6, [0.55, 0.5, 0.4]);
    postAt(F, ctx, u, 0, 0.75, 'pier');
  }
  for (let i = 0; i < n; i++) {
    const a = A(Ri, i),
      b = A(Ri, i + 1),
      c = A(Ro, i + 1),
      d = A(Ro, i);
    F.q([...a, 0.3], [...b, 0.3], [...c, 0.3], [...d, 0.3], W, W);
    F.q([...b, -0.3], [...a, -0.3], [...d, -0.3], [...c, -0.3], W);
    F.q([...d, 0.3], [...c, 0.3], [...c, -0.3], [...d, -0.3], mul(W, 0.9));
    F.q([...b, 0.3], [...a, 0.3], [...a, -0.3], [...b, -0.3], mul(W, 0.6));
    const m = [((a[0] + b[0]) / 2) * 0.955, V + ((a[1] + b[1]) / 2 - V) * 0.955];
    F.tri([a[0], a[1], 0.05], [m[0], m[1], 0.05], [b[0], b[1], 0.05], [0.12, 0.05, 0.035]);
  }
  const INK = [0.012, 0.011, 0.02];
  for (const [f, all] of [
    [F.at(0, V, 0.31), 1],
    [F.at(0, V, -0.31, PI), 0],
  ]) {
    if (all) {
      f.txt('fcs', 0, 0, 0, 0.26, INK, { R: 4.98 });
      f.txt('fcsE', 0, 0, 0, 0.15, INK, { R: 4.11 });
    }
    f.txt('fc', 0, 0, 0, 0.66, INK, { R: 4.4 });
    f.txt('fcE', 0, 0, 0, 0.52, INK, { R: 3.72 });
  }
  F.poly(
    [
      [-0.36, V + 6.05],
      [-0.36, V + 5.55],
      [0, V + 5.25],
      [0.36, V + 5.55],
      [0.36, V + 6.05],
    ],
    0.06,
    [0.6, 0.58, 0.52],
  );
  F.poly(
    [
      [-0.24, V + 5.96],
      [-0.24, V + 5.62],
      [0, V + 5.4],
      [0.24, V + 5.62],
      [0.24, V + 5.96],
    ],
    0.075,
    [0.32, 0.03, 0.03],
  );
  F.bx(-0.36, 0.36, V + 5.28, V + 6.05, -0.04, 0.05, W, 'f');
  // open gate leaves, side gates and the green tin wall
  for (const s of [-1, 1]) {
    const f = F.at(s * 3.72, ground(F, ctx, s * 3.7, -1.6) - 0.15, -0.5, s < 0 ? -PI / 2 : PI / 2),
      a = s < 0 ? 0 : -3,
      b = a + 3;
    f.bx(a, b, 1.9, 1.97, -0.03, 0.03, STEEL, '');
    f.bx(a, b, 0.15, 0.22, -0.03, 0.03, STEEL, '');
    for (let i = 0; i <= 14; i++) {
      const u = lerp(a, b, i / 14);
      f.f(u - 0.018, u + 0.018, 0.15, 1.97, 0, STEEL);
    }
    for (let i = 1; i < 8; i++) f.f(a, b, 0.15 + i * 0.22, 0.175 + i * 0.22, 0.005, STEEL);
    wallOf(F, ctx, s * 3.75, -0.5, s * 3.75, -3.5, 'gate');
    const k = s < 0 ? F.at(-6.45, 0, 0) : F.at(6.45, 0, 0),
      gy = ground(k, ctx, 0, 0);
    k.at(-1.1, gy, 0).rail(0, 2.2, 0, 1.9, 0, STEEL, 0.16, 0.035, 0.05);
    const a2 = s < 0 ? -15 : 7.7,
      b2 = s < 0 ? -7.7 : 15;
    for (let i = 0; i < 24; i++) {
      const u0 = lerp(a2, b2, i / 24),
        u1 = lerp(a2, b2, (i + 1) / 24),
        um = (u0 + u1) / 2,
        y0 = ground(F, ctx, um, 0) - 0.2,
        c = [0.05, 0.2, 0.1];
      F.q([u0, y0, 0], [um, y0, 0.07], [um, y0 + 2.5, 0.07], [u0, y0 + 2.5, 0], mul(c, 0.7), c);
      F.q([um, y0, 0.07], [u1, y0, 0], [u1, y0 + 2.5, 0], [um, y0 + 2.5, 0.07], mul(c, 0.5), mul(c, 0.8));
    }
    F.bx(s < 0 ? -7.85 : 7.45, s < 0 ? -7.45 : 7.85, gy - 1, gy + 2.7, -0.2, 0.2, W);
    wallOf(F, ctx, s * 5.2, 0, s * 15, 0);
  }
  // watchman's hut just inside
  {
    const f = F.at(-6.6, ground(F, ctx, -6.6, -4), -4);
    const w = [0.5, 0.42, 0.26];
    f.bx(-1, 1, -0.6, 0.95, -1, 1, w);
    f.bx(-1, 1, 2.05, 2.5, -1, 1, w, 'b');
    for (const [u, z] of [
      [-0.94, 0.94],
      [0.94, 0.94],
      [-0.94, -0.94],
      [0.94, -0.94],
    ])
      f.bx(u - 0.06, u + 0.06, 0.95, 2.05, z - 0.06, z + 0.06, w, 'bt');
    f.bx(-0.9, 0.9, 0.95, 2.05, -0.9, 0.9, lit(1.25, 0.86, 0.42), 'bt');
    f.bx(-1.25, 1.25, 2.5, 2.62, -1.25, 1.25, TILE, '');
    f.bx(-0.5, 0.5, 2.44, 2.49, 1.02, 1.1, COOL, '');
    block(f, ctx, -1.05, 1.05, -1.05, 1.05);
  }
  for (const s of [-1, 1]) {
    F.bx(s * 4.25 - 0.14, s * 4.25 + 0.14, V + 0.06, V + 0.2, 0.7, 0.9, BLACK, '');
    F.q(
      [s * 4.25 - 0.11, V + 0.205, 0.88],
      [s * 4.25 + 0.11, V + 0.205, 0.88],
      [s * 4.25 + 0.11, V + 0.205, 0.72],
      [s * 4.25 - 0.11, V + 0.205, 0.72],
      lit(12, 11, 9),
    );
  }
  glowAt(F, ctx, 0, V + 1.5, 6, [44, 37, 27], 17);
  glowAt(F, ctx, 0, V + 1, -4.5, [38, 30, 19], 13);
}

// ===== Bal Gandharva Rangmandir: olive box on dark columns, musicians' mural to the garden, jaali and drive-through porch at the entrance end =====
function balgandharva(g, l, ctx) {
  const P = l.p,
    n = P.length / 2;
  let best = null;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n,
      ax = P[i * 2],
      az = P[i * 2 + 1],
      bx = P[j * 2],
      bz = P[j * 2 + 1],
      L = Math.hypot(bx - ax, bz - az),
      m = [(ax + bx) / 2, (az + bz) / 2],
      h = Math.atan2(m[1] - l.z, m[0] - l.x);
    if (!best || L * 1 - m[1] * 0.4 > best.s)
      best = { s: L - m[1] * 0.4, L, m, d: Math.hypot(m[0] - l.x, m[1] - l.z), h };
  }
  const HW = best.L / 2,
    D = best.d * 2,
    F = new Fr(g, best.m[0], ctx.y(...best.m) + 0.15, best.m[1], best.h, ctx.rnd),
    OL = [0.3, 0.235, 0.05],
    V0 = 3.3,
    V1 = 9.6,
    TR = [0.5, 0.42, 0.14],
    GRAN = [0.028, 0.028, 0.032],
    glowWin = lit(0.85, 0.5, 0.2);
  // hexagonal pierced screen, lit from behind
  const jaali = (f, u0, u1, v0, v1) => {
    f.f(u0, u1, v0, v1, 0.02, lit(1.5, 0.95, 0.42), lit(0.85, 0.5, 0.2));
    const s = 0.62,
      h = 0.54,
      c = Math.round((u1 - u0) / s),
      r = Math.round((v1 - v0) / h),
      T = [0.5, 0.44, 0.24];
    for (let j = 0; j <= r; j++) {
      const v = lerp(v0, v1, j / r);
      f.f(u0, u1, v - 0.055, v + 0.055, 0.06, T);
      if (j < r)
        for (let i = 0; i <= c; i++) {
          const u = lerp(u0, u1, (i + (j % 2) * 0.5) / c);
          if (u > u1) continue;
          f.f(Math.max(u0, u - 0.075), Math.min(u1, u + 0.075), v, v + h, 0.06, T);
        }
    }
    for (const [a, b, c2, d] of [
      [u0 - 0.1, u0 + 0.06, v0, v1],
      [u1 - 0.06, u1 + 0.1, v0, v1],
    ])
      f.bx(a, b, c2, d, 0, 0.14, T, 'kb');
  };
  const shell = (f, hw, op) => {
    f.wall(-hw, hw, V0, V1, { op, t: OL, course: 3.2, block: 40, vary: 0, joint: 0.94 });
    f.bx(-hw - 0.1, hw + 0.1, V0 - 0.22, V0 + 0.02, -0.4, 0.12, mul(OL, 1.35), '');
    f.bx(-hw - 0.1, hw + 0.1, V1, V1 + 0.32, -0.5, 0.16, mul(OL, 1.25), 'b');
  };
  // --- garden side
  const cl = { u: 0, s: 7.75, sp: 8.75, hw: HW - 1.6, k: 'f' };
  shell(F, HW, [cl]);
  F.reveal(cl, 0.5, mul(OL, 0.8));
  F.f(-HW + 1.6, HW - 1.6, 7.75, 8.75, -0.5, glowWin, lit(0.5, 0.3, 0.13));
  for (let i = 0; i <= 6; i++) {
    const u = lerp(-HW + 1.6, HW - 1.6, i / 6);
    F.bx(u - 0.12, u + 0.12, 7.75, 8.75, -0.5, 0, mul(OL, 0.9), 'kbt');
  }
  {
    const BR = [0.55, 0.13, 0.05],
      BL = [0.03, 0.14, 0.42],
      W = [0.7, 0.62, 0.45],
      f = F.at(0, 5.55, 0.04),
      r = ctx.rnd;
    for (let i = 0; i < 15; i++) {
      const u = -13.5 + i * 1.92,
        k = 1 - Math.abs(u) / 19,
        h = 0.28 + k * 0.7 * (0.5 + r() * 0.7),
        v = (r() - 0.5) * 0.7;
      f.f(u - 1.15, u + 1.15, v - h, v + h, 0.002 * (i % 3), mul(BR, 0.8 + r() * 0.4));
    } // brick relief with instruments
    const veena = (u) => {
        f.lathe(
          u,
          0.05,
          [
            [0, -1.15],
            [0.42, -0.95],
            [0.5, -0.7],
            [0.3, -0.35],
            [0.08, -0.2],
            [0.08, 1.5],
            [0.16, 1.55],
            [0.1, 1.75],
          ],
          7,
          BL,
        );
      },
      tabla = (u, s) =>
        f.lathe(
          u,
          0.08,
          [
            [0.22 * s, -0.55],
            [0.4 * s, -0.25],
            [0.36 * s, 0.12 * s],
            [0.3 * s, 0.14 * s],
            [0, 0.15 * s],
          ],
          8,
          [BL, W, W, BLACK],
        ),
      mask = (u, v, s, c) => {
        f.poly(
          range(12, (i) => {
            const a = (i / 12) * 2 * PI;
            return [u + Math.sin(a) * 0.42 * s, v + Math.cos(a) * 0.55 * s - (Math.cos(a) < -0.5 ? 0.12 * s : 0)];
          }),
          0.1,
          c,
        );
        for (const e of [-1, 1])
          f.poly(
            [
              [u + e * 0.08 * s, v + 0.1 * s],
              [u + e * 0.28 * s, v + 0.06 * s],
              [u + e * 0.28 * s, v + 0.18 * s],
              [u + e * 0.08 * s, v + 0.2 * s],
            ],
            0.115,
            BLACK,
          );
        f.poly(
          [
            [u - 0.2 * s, v - 0.2 * s],
            [u, v - 0.34 * s],
            [u + 0.2 * s, v - 0.2 * s],
            [u, v - 0.26 * s],
          ],
          0.115,
          BLACK,
        );
      };
    veena(-8.6);
    veena(-6.4);
    tabla(-7.5, 1.3);
    tabla(4.4, 1.5);
    tabla(5.8, 1.15);
    mask(-4.4, -0.1, 1.5, W);
    mask(8.4, -0.1, 1.3, BL);
    f.bx(6.9, 10.6, 0.55, 0.95, 0, 0.12, BL, 'k');
    f.bx(-11.5, -9.4, 0.3, 0.75, 0, 0.12, BL, 'k');
    const sun = [0.72, 0.33, 0.05];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 2 * PI,
        c = Math.cos,
        s = Math.sin;
      f.tri(
        [c(a - 0.09) * 0.55, s(a - 0.09) * 0.55, 0.07],
        [c(a + 0.09) * 0.55, s(a + 0.09) * 0.55, 0.07],
        [c(a) * 1.3, s(a) * 1.05, 0.07],
        sun,
      );
    } // dancer in front of the sun
    f.ball(0, 0.5, 0.12, 0.17, GOLD, 6);
    f.tube(
      [
        [0, 0.35, 0.12, 0.1],
        [0, -0.05, 0.14, 0.15],
        [0.05, -0.3, 0.14, 0.2],
      ],
      6,
      GOLD,
    );
    f.tube(
      [
        [0.05, -0.3, 0.14, 0.13],
        [0.42, -0.5, 0.16, 0.1],
        [0.16, -0.95, 0.14, 0.06],
      ],
      5,
      GOLD,
    );
    f.tube(
      [
        [0, -0.3, 0.12, 0.13],
        [-0.4, -0.45, 0.12, 0.1],
        [-0.42, -0.95, 0.12, 0.06],
      ],
      5,
      GOLD,
    );
    f.tube(
      [
        [0, 0.25, 0.12, 0.06],
        [-0.4, 0.3, 0.14, 0.055],
        [-0.5, 0.75, 0.12, 0.04],
      ],
      5,
      GOLD,
    );
    f.tube(
      [
        [0, 0.25, 0.12, 0.06],
        [0.42, 0.12, 0.16, 0.055],
        [0.62, 0.45, 0.16, 0.04],
      ],
      5,
      GOLD,
    );
  }
  F.txt('bal', HW - 4.6, 8.95, 0.05, 0.62, BLACK); // rooftop letters on their steel frame
  {
    const v = V1 + 0.7,
      NEON = lit(2.5, 1.7, 0.8),
      w = F.txt('bal', 0, v + 1.35, -0.6, 2.5, NEON),
      k = w / 2 + 0.3;
    F.txt('pmc', 0, v + 0.1, -0.6, 1.25, lit(1.7, 1.2, 0.6));
    for (const h of [v + 0.02, v + 1.22, v + 2.9]) F.bx(-k, k, h - 0.03, h + 0.03, -0.72, -0.66, STEEL, 'kb');
    for (let i = 0; i <= 6; i++) {
      const u = lerp(-k, k, i / 6);
      F.bx(u - 0.03, u + 0.03, V1, v + 3.4, -0.75, -0.69, STEEL, 'b');
      F.bar([u, V1 + 0.3], [u + 0.02, v + 2.6], 0.03, -1.7, -1.66, STEEL, false);
    }
  }
  // --- open ground floor: dark granite columns, lit foyer with play posters
  const foyer = (f, hw, step) => {
    const m = Math.round((hw * 2) / step);
    for (let i = 0; i <= m; i++) {
      const u = lerp(-hw + 0.5, hw - 0.5, i / m);
      f.bx(u - 0.3, u + 0.3, -1.6, V0, -0.85, -0.2, GRAN, 'bt');
    }
    f.f(-hw + 0.3, hw - 0.3, 0, V0 - 0.2, -4, lit(0.42, 0.25, 0.1), lit(0.75, 0.48, 0.22));
    for (let i = 0; i < m * 2; i++) {
      const u = lerp(-hw + 1, hw - 1, (i + 0.5) / (m * 2));
      if (i % 3 === 1) {
        f.f(
          u - 0.75,
          u + 0.75,
          0.8,
          2.6,
          -3.94,
          [
            [0.6, 0.08, 0.05],
            [0.75, 0.5, 0.08],
            [0.08, 0.2, 0.5],
          ][(i % 9) % 3 ? 1 : i % 2 ? 0 : 2],
        );
        f.f(u - 0.6, u + 0.6, 1.9, 2.4, -3.92, WHITE);
        f.f(u - 0.5, u + 0.5, 1.1, 1.65, -3.92, [0.8, 0.6, 0.3]);
      } else f.f(u - 0.06, u + 0.06, 0, V0 - 0.2, -3.95, GRAN);
      if (i % 2) f.bx(u - 0.6, u + 0.6, V0 - 0.3, V0 - 0.24, -2.1, -2, COOL, '');
    }
  };
  foyer(F, HW, 4.2);
  F.q([-HW, V0 - 0.2, -D], [HW, V0 - 0.2, -D], [HW, V0 - 0.2, 0], [-HW, V0 - 0.2, 0], [0.4, 0.36, 0.28]);
  F.q([-HW, 0.01, 0], [HW, 0.01, 0], [HW, 0.01, -D], [-HW, 0.01, -D], [0.16, 0.12, 0.1]);
  F.bx(-HW, HW, -2.6, 0.02, -D + 0.05, 0.05, [0.2, 0.18, 0.15], 'bt');
  // --- entrance end, towards the bridge chowk
  const end = (s) => F.at(s * HW, 0, -D / 2, s > 0 ? -PI / 2 : PI / 2),
    A = end(eastSide(F, HW)),
    hw = D / 2;
  shell(A, hw, []);
  foyer(A, hw, 3.6);
  jaali(A, -hw + 2.2, -hw + 5, 3.95, 9.1);
  jaali(A, hw - 7.4, hw - 0.8, 3.95, 9.1);
  const cx = (-hw + 5 + hw - 7.4) / 2;
  A.txt('bal', cx, 5.0, 0.06, 1.62, lit(1.9, 1.3, 0.6), { fit: 9.6 });
  A.txt('pmc', cx, 6.55, 0.06, 0.95, lit(1.8, 1.25, 0.6));
  for (const [u, v, t] of [
    [cx - 5, 7.2, -0.3],
    [cx + 5, 4.6, 0.3],
  ]) {
    const f = A.at(u, v, 0.08);
    f.poly(
      range(10, (i) => {
        const a = (i / 10) * 2 * PI;
        return [Math.sin(a + t) * 0.36, Math.cos(a) * 0.46];
      }),
      0,
      WHITE,
    );
    for (const q of [-0.13, 0.13]) f.f(q - 0.07, q + 0.07, 0.03, 0.13, 0.02, BLACK);
    f.f(-0.14, 0.14, -0.2, -0.13, 0.02, BLACK);
  }
  A.bx(-hw, hw, V0 - 0.3, V0 - 0.02, 0, 3.2, mul(OL, 1.1), '');
  for (const u of [-hw + 0.5, 0, hw - 0.5]) A.bx(u - 0.25, u + 0.25, -1.6, V0 - 0.3, 2.5, 3, GRAN, 'bt');
  for (let i = 0; i < 4; i++)
    A.bx(
      lerp(-hw, hw, (i + 0.5) / 4) - 0.6,
      lerp(-hw, hw, (i + 0.5) / 4) + 0.6,
      V0 - 0.36,
      V0 - 0.3,
      1.5,
      1.6,
      COOL,
      '',
    );
  const B = end(-eastSide(F, HW));
  shell(B, hw, []);
  foyer(B, hw, 5);
  F.at(0, 0, -D, PI).wall(-HW, HW, -3, V1, { t: mul(OL, 0.9), course: 3.2, block: 40, vary: 0, joint: 0.9 });
  F.q([-HW, V1 + 0.1, 0], [HW, V1 + 0.1, 0], [HW, V1 + 0.1, -D], [-HW, V1 + 0.1, -D], [0.16, 0.15, 0.14]);
  F.bx(-HW * 0.45, HW * 0.45, V1, V1 + 4.2, -D + 2, -D + 11, mul(OL, 0.8)); // fly tower over the stage
  // --- garden: blue mosaic fountain, white wall, cast-iron lamps
  const base = (u, w) => ground(F, ctx, u, w);
  {
    const bl = [0.03, 0.3, 0.6],
      gy = base(0, 7) + 0.05,
      c = range(13, (i) => {
        const a = PI * (0.88 - (0.76 * i) / 12);
        return [Math.cos(a) * 9, 3.5 + Math.sin(a) * 4.6];
      });
    for (let i = 0; i < 12; i++) {
      const [a, b] = [c[i], c[i + 1]],
        o = (p, k) => [p[0] * k, 3.5 + (p[1] - 3.5) * k];
      for (const [k0, k1] of [
        [1, 1.05],
        [0.72, 0.77],
      ]) {
        const [p, q, r2, s] = [o(a, k1), o(b, k1), o(b, k0), o(a, k0)];
        F.q(
          [p[0], gy + 0.4, p[1]],
          [q[0], gy + 0.4, q[1]],
          [r2[0], gy + 0.4, r2[1]],
          [s[0], gy + 0.4, s[1]],
          bl,
          bl,
          [0, 1, 0],
        );
        F.q(
          [p[0], gy - 0.4, p[1]],
          [q[0], gy - 0.4, q[1]],
          [q[0], gy + 0.4, q[1]],
          [p[0], gy + 0.4, p[1]],
          mul(bl, 0.8),
        );
      }
      const [p, q, r2, s] = [o(a, 1), o(b, 1), o(b, 0.77), o(a, 0.77)];
      F.q(
        [p[0], gy + 0.22, p[1]],
        [q[0], gy + 0.22, q[1]],
        [r2[0], gy + 0.22, r2[1]],
        [s[0], gy + 0.22, s[1]],
        lit(0.15, 0.75, 1.15),
        lit(0.1, 0.4, 0.8),
        [0, 1, 0],
      );
      if (i % 2)
        F.tube(
          [
            [lerp(p[0], s[0], 0.5), gy + 0.2, lerp(p[1], s[1], 0.5), 0.03],
            [lerp(p[0], s[0], 0.5), gy + 1.5, lerp(p[1], s[1], 0.5), 0.08],
          ],
          4,
          lit(0.6, 0.9, 1.1),
        );
    }
  }
  for (const u of [-15, -5, 5, 15]) {
    const w = 5.2,
      gy = base(u, w);
    F.lathe(
      u,
      w,
      [
        [0.16, gy],
        [0.09, gy + 0.5],
        [0.05, gy + 0.6],
        [0.05, gy + 3],
        [0.12, gy + 3.05],
      ],
      6,
      BLACK,
    );
    F.lathe(
      u,
      w,
      [
        [0.1, gy + 3.05],
        [0.2, gy + 3.45],
      ],
      6,
      lit(6, 4.6, 2.6),
    );
    F.lathe(
      u,
      w,
      [
        [0.24, gy + 3.45],
        [0.05, gy + 3.65],
        [0, gy + 3.8],
      ],
      6,
      BLACK,
    );
  }
  for (const u of [-13, 0, 13]) glowAt(F, ctx, u, 1.2, 5.5, [120, 88, 48], 15);
  glowAt(A, ctx, 0, 1.4, 6, [120, 86, 46], 17);
  wallOf(F, ctx, -HW, 0, HW, 0);
  wallOf(F, ctx, HW, 0, HW, -D);
  wallOf(F, ctx, HW, -D, -HW, -D);
  wallOf(F, ctx, -HW, -D, -HW, 0);
}
const eastSide = (F, HW) => (F.P(HW, 0, 0)[0] > F.P(-HW, 0, 0)[0] ? 1 : -1);

// ===== Chhatrapati Sambhaji Maharaj, Deccan: standing bronze with talwar, one foot on a rock, black granite plinth =====
function statue(g, l, ctx) {
  const F = frame(g, l, ctx),
    GR = [0.018, 0.019, 0.023],
    EDGE = [0.05, 0.052, 0.06],
    gold = [0.6, 0.4, 0.11],
    TP = 3.9;
  const taper = (hu0, hw0, v0, hu1, hw1, v1, t, z = 0) => {
    for (const [a, b] of [
      [
        [-1, 1],
        [1, 1],
      ],
      [
        [1, 1],
        [1, -1],
      ],
      [
        [1, -1],
        [-1, -1],
      ],
      [
        [-1, -1],
        [-1, 1],
      ],
    ]) {
      const n = 4;
      for (let i = 0; i < n; i++) {
        const k0 = i / n,
          k1 = (i + 1) / n,
          e = (c, k) => [c[0] * lerp(hu0, hu1, k), lerp(v0, v1, k), z + c[1] * lerp(hw0, hw1, k)];
        F.q(e(a, k0), e(b, k0), e(b, k1), e(a, k1), mul(t, 1.9), mul(t, 1));
      }
    }
    F.q([-hu1, v1, z + hw1], [hu1, v1, z + hw1], [hu1, v1, z - hw1], [-hu1, v1, z - hw1], mul(t, 1.6));
  };
  F.bx(-3.2, 3.2, -1, 0.2, -3.6, 3.6, [0.2, 0.19, 0.18]);
  F.bx(-2.7, 2.7, 0.2, 0.42, -3.1, 3.1, [0.26, 0.24, 0.22]);
  F.bx(-2.25, 2.25, 0.42, 0.64, -2.65, 2.65, EDGE);
  taper(1.75, 2.1, 0.64, 1.3, 1.7, TP, GR);
  F.bx(-1.36, 1.36, TP, TP + 0.12, -1.76, 1.76, EDGE);
  F.bx(-1.55, 1.55, 2.55, 3.55, 1.2, 2.35, GR, '');
  F.bx(-1.58, 1.58, 3.55, 3.6, 1.2, 2.38, EDGE);
  F.txt('chh', 0, 3.1, 2.37, 0.5, gold);
  F.txt('samb', 0, 2.68, 2.37, 0.46, gold, { fit: 2.8 }); // name block
  F.f(-0.75, 0.75, 0.95, 2.2, 1.99, mul(GR, 2.6));
  for (let i = 0; i < 6; i++) F.f(-0.58, 0.58 - (i % 3) * 0.12, 1.98 - i * 0.16, 2.02 - i * 0.16, 2.02, mul(gold, 0.6)); // inscription
  for (const s of [-1, 1]) {
    const f = F.at(s * 1.53, 2.15, -0.2, s > 0 ? -PI / 2 : PI / 2),
      c = (r) => range(16, (i) => [Math.cos((i / 16) * 2 * PI) * r, Math.sin((i / 16) * 2 * PI) * r * 1.1]);
    f.poly(c(0.58), 0.1, BRONZE);
    f.poly(c(0.5), 0.13, mul(BRONZE, 0.55));
    f.poly(
      [
        [-0.2, -0.3],
        [0.1, -0.34],
        [0.24, -0.1],
        [0.28, 0.08],
        [0.2, 0.3],
        [0.05, 0.4],
        [-0.16, 0.34],
        [-0.26, 0.1],
        [-0.2, -0.08],
      ],
      0.16,
      mul(BRONZE, 1.5),
    );
  }
  const M = statueMesh(),
    S = F.at(0, TP + 0.1, 0),
    n0 = g.n;
  for (let i = 0; i < M.p.length; i += 3) {
    const c = M.p[i + 2],
      v = M.p[i + 1],
      N = [M.n[i], M.n[i + 1], M.n[i + 2]],
      y = M.p[i + 1];
    g.v(S.P(M.p[i], v, c), [S.U[0] * N[0] + S.N[0] * N[2], N[1], S.U[1] * N[0] + S.N[1] * N[2]], [0, 0], {
      tone:
        y < 0.42 && c > 0.12 && M.p[i] > 0 && M.r[i / 3]
          ? [0.2, 0.085, 0.045]
          : mul(BRONZE, 1 + 0.35 * Math.max(0, N[1])),
    });
  }
  for (const i of M.i) g.idx.push(n0 + i);
  // talwar in the right hand, scabbard under the left
  {
    const b = M.blade,
      w = [0.04, 0.055, 0.058, 0.05, 0.004],
      e = range(b.length, (i) => {
        const a = b[Math.max(0, i - 1)],
          c = b[Math.min(b.length - 1, i + 1)],
          l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1,
          n = [-(c[1] - a[1]) / l, (c[0] - a[0]) / l];
        return [-1, 1].map((s) => [b[i][0] + n[0] * w[i] * s, b[i][1] + n[1] * w[i] * s, b[i][2]]);
      }),
      t = mul(BRONZE, 1.5);
    for (let i = 0; i + 1 < b.length; i++) {
      S.q(e[i][0], e[i + 1][0], e[i + 1][1], e[i][1], t);
      S.q(
        e[i][1].with(2, b[i][2] - 0.03),
        e[i + 1][1].with(2, b[i + 1][2] - 0.03),
        e[i + 1][0].with(2, b[i + 1][2] - 0.03),
        e[i][0].with(2, b[i][2] - 0.03),
        t,
      );
    }
    S.tube(
      [
        [b[0][0] - 0.1, b[0][1] + 0.17, b[0][2] - 0.05, 0.035],
        [b[0][0], b[0][1], b[0][2], 0.03],
      ],
      5,
      BRONZE,
    );
    S.ball(b[0][0] - 0.1, b[0][1] + 0.18, b[0][2] - 0.05, 0.085, BRONZE, 6, 0.5);
    S.tube(
      [
        [b[0][0] - 0.14, b[0][1] - 0.1, b[0][2], 0.02],
        [b[0][0] + 0.12, b[0][1] + 0.03, b[0][2], 0.02],
      ],
      4,
      BRONZE,
    );
    S.tube(
      M.sheath.map((q, i) => [...q, [0.045, 0.055, 0.052, 0.045, 0.025][i]]),
      6,
      mul(BRONZE, 1.15),
    );
    S.tube([M.sheath[0].map((v, i) => v + [-0.14, 0.13, 0.08][i]).concat(0.03), [...M.sheath[0], 0.035]], 5, BRONZE);
  }
  // marigold garlands, floodlights, saffron flags
  const gl = (pts, r, cs, n = 26) => {
    for (let i = 0; i < n; i++) {
      const k = (i / (n - 1)) * (pts.length - 1),
        a = Math.min(pts.length - 2, Math.floor(k)),
        f = k - a,
        p = range(3, (j) => lerp(pts[a][j], pts[a + 1][j], f));
      S.ball(p[0], p[1], p[2], r, cs[Math.floor(i / 2) % cs.length], 4, 1, 3);
    }
  };
  if (M.garland)
    for (const q of M.garland)
      gl(
        q.p,
        q.r,
        q.c === 1
          ? [
              [0.95, 0.62, 0.35],
              [0.85, 0.82, 0.7],
            ]
          : [
              [0.95, 0.3, 0.01],
              [0.95, 0.52, 0.02],
            ],
        q.n,
      );
  for (const s of [-1, 1]) {
    F.bx(s * 1.75 - 0.22, s * 1.75 + 0.22, 3.62, 3.95, 1.75, 1.95, BLACK, '');
    F.q(
      [s * 1.75 + 0.18, 3.92, 1.74],
      [s * 1.75 - 0.18, 3.92, 1.74],
      [s * 1.75 - 0.18, 3.66, 1.74],
      [s * 1.75 + 0.18, 3.66, 1.74],
      lit(14, 12, 9),
    );
    F.tube(
      [
        [s * 1.3, 3.5, 1.7, 0.03],
        [s * 1.75, 3.62, 1.85, 0.03],
      ],
      4,
      BLACK,
    );
    F.flag(s * 2.5, -2.3, 0.2, 8.8, 1.15, 1);
  }
  glowAt(F, ctx, 0.6, TP + 1.6, 4, [92, 68, 42], 11);
  glowAt(F, ctx, 0, 3, 7, [74, 51, 28], 14);
  glowAt(F, ctx, -2.8, TP + 3, -2.2, [46, 36, 26], 10);
  for (const s of [-1, 1]) {
    for (const [a, b] of [[-3.9, 3.9]]) {
      for (let i = 0; i <= 6; i++)
        F.lathe(
          s * 3.7,
          lerp(a, b, i / 6),
          [
            [0.05, -0.6],
            [0.05, 0.85],
            [0.08, 0.88],
            [0, 0.96],
          ],
          5,
          i % 2 ? BLACK : [0.42, 0.28, 0.02],
        );
      for (const v of [0.45, 0.8])
        F.tube(
          [
            [s * 3.7, v, a, 0.035],
            [s * 3.7, v, b, 0.035],
          ],
          4,
          [0.42, 0.28, 0.02],
        );
    }
  }
  for (const v of [0.45, 0.8])
    for (const w of [-3.9, 3.9])
      F.tube(
        [
          [-3.7, v, w, 0.035],
          [3.7, v, w, 0.035],
        ],
        4,
        [0.42, 0.28, 0.02],
      );
  F.at(-4.6, ground(F, ctx, -4.6, 4.4) - 0.1, 4.4).bx(-0.05, 0.05, 0, 0.9, -0.05, 0.05, BLACK);
  {
    const f = F.at(-3.2, 0, 4.9);
    f.bx(-1.35, 1.35, 0.7, 1.55, -0.05, 0.05, GR, '');
    f.txt('nagar', 0, 1.06, 0.06, 0.52, WHITE);
    f.txt('pune4', 0, 0.8, 0.06, 0.24, WHITE);
    for (const s of [-1.1, 1.1]) f.bx(s - 0.04, s + 0.04, -0.6, 0.7, -0.04, 0.04, BLACK, 'bt');
  }
  block(F, ctx, -3.75, 3.75, -3.95, 3.95);
}
// the round concrete sign where the flyover starts
function deccansign(g, l, ctx) {
  const F = frame(g, l, ctx),
    C = [0.62, 0.52, 0.34];
  F.lathe(
    0,
    0,
    [
      [1.15, -1],
      [1.15, 0.25],
      [0.62, 0.3],
      [0.55, 4],
      [0.8, 4.7],
    ],
    14,
    [mul(C, 0.6), mul(C, 0.6), C, C],
  );
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 2 * PI;
    F.at(0, 0, 0, a).tri([0, 4.0, 0.5], [0, 4.75, 2.7], [0, 4.75, 0.5], mul(C, 0.8));
  }
  F.lathe(
    0,
    0,
    [
      [0.5, 4.75],
      [2.85, 4.78],
      [2.95, 4.9],
      [2.95, 6],
      [2.8, 6.08],
      [0, 6.1],
    ],
    28,
    [mul(C, 0.6), C, mul(C, 1.15), C, mul(C, 0.6)],
  );
  for (const t of [0, (2 * PI) / 3, (-2 * PI) / 3])
    for (const [k, s, dv] of [['dekE', 0.95, 5.1]]) {
      const L = letters(k),
        q = s / 200,
        i0 = g.n,
        R = 2.99;
      for (const sh of L.shapes) {
        const b = g.n;
        for (const [x, y] of sh.p) {
          const a = F.h + t - ((x - L.w / 2) * q) / R,
            d = [Math.cos(a), Math.sin(a)];
          g.v([F.o[0] + d[0] * R, F.o[1] + dv + y * q, F.o[2] + d[1] * R], [d[0], 0, d[1]], [0, 0], {
            tone: [0.5, 0.03, 0.03],
          });
        }
        for (const i of sh.i) g.idx.push(b + i);
      }
      void i0;
    }
  glowAt(F, ctx, 0, 2.6, 4.2, [48, 36, 21], 13);
  postAt(F, ctx, 0, 0, 1.2, 'pier');
}

// ===== Sadguru Jangli Maharaj Mandir: open timber hall in blue paint under tin roofs, big bell in front =====
function temple(g, l, ctx) {
  const F = frame(g, l, ctx, 0.15, l.h || -0.148),
    B = [0.04, 0.25, 0.55],
    B2 = [0.05, 0.3, 0.3],
    TIN = [0.42, 0.44, 0.47],
    RED = [0.42, 0.09, 0.06],
    X = 7.4,
    Z = 6.3,
    x = 4.6,
    z = 3.9,
    PL = 0.55,
    corr = (a, b, c, d, n, t) => {
      const m = (p, q, k) => range(3, (i) => lerp(p[i], q[i], k));
      for (let i = 0; i < n; i++)
        F.q(
          m(a, b, i / n),
          m(a, b, (i + 1) / n),
          m(d, c, (i + 1) / n),
          m(d, c, i / n),
          mul(t, i % 2 ? 0.72 : 1),
          mul(t, i % 2 ? 0.62 : 0.9),
        );
    };
  F.bx(-X, X, -1.6, 0.16, -Z, Z, [0.3, 0.24, 0.2]);
  F.bx(-x, x, 0.16, PL, -z, z, B2, 'b');
  F.bx(-x - 0.05, x + 0.05, PL - 0.08, PL, -z - 0.05, z + 0.05, [0.2, 0.42, 0.36], 'b');
  F.q([-x, PL + 0.01, z], [x, PL + 0.01, z], [x, PL + 0.01, -z], [-x, PL + 0.01, -z], [0.42, 0.4, 0.36]);
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 8; j++)
      F.bx(
        -0.95 + j * 0.24,
        -0.71 + j * 0.24,
        0.16,
        0.16 + (3 - i) * 0.13,
        z,
        z + 0.3 + i * 0.28,
        (i + j) % 2 ? [0.55, 0.6, 0.55] : [0.02, 0.22, 0.16],
        'kblr',
      );
  const post = (u, w, h, s = 0.1, c = B) => {
    F.bx(u - s, u + s, 0.16, h, w - s, w + s, c, 'bt');
    F.bx(u - s * 1.7, u + s * 1.7, 0.16, 0.42, w - s * 1.7, w + s * 1.7, c, 'b');
  };
  for (let i = 0; i <= 6; i++)
    for (const w of [-Z + 0.4, Z - 0.4]) {
      const u = lerp(-X + 0.4, X - 0.4, i / 6);
      if (w > 0 && i === 3) continue;
      post(u, w, 2.75);
      for (const s of [-1, 1])
        if (Math.abs(u + s * 0.7) < X)
          F.bar(
            s > 0 ? [u, 2.05] : [u - 0.7, 2.72],
            s > 0 ? [u + 0.7, 2.72] : [u, 2.05],
            0.09,
            w - 0.05,
            w + 0.05,
            B,
            false,
          );
    }
  for (let i = 1; i < 5; i++) for (const u of [-X + 0.4, X - 0.4]) post(u, lerp(-Z + 0.4, Z - 0.4, i / 5), 2.75);
  for (const w of [-Z + 0.4, Z - 0.4]) {
    F.bx(-X + 0.3, X - 0.3, 2.69, 2.88, w - 0.08, w + 0.08, B, '');
    for (const [a, b] of w > 0
      ? [
          [-X + 0.4, -1.5],
          [1.5, X - 0.4],
        ]
      : [[-X + 0.4, X - 0.4]])
      F.bx(a, b, 1.02, 1.12, w - 0.05, w + 0.05, B, '');
  }
  for (const u of [-X + 0.4, X - 0.4]) {
    F.bx(u - 0.08, u + 0.08, 2.69, 2.88, -Z + 0.4, Z - 0.4, B, '');
    F.bx(u - 0.05, u + 0.05, 1.02, 1.12, -Z + 0.4, Z - 0.4, B, '');
  }
  for (let i = 0; i <= 4; i++)
    for (const w of [-z + 0.25, z - 0.25])
      F.lathe(
        lerp(-x + 0.3, x - 0.3, i / 4),
        w,
        [
          [0.17, PL],
          [0.13, PL + 0.3],
          [0.11, 3.2],
          [0.2, 3.4],
        ],
        6,
        B2,
      );
  // lean-to all round, then the tall tin gable of the hall
  const e = 2.72,
    t = 3.75,
    a = X + 0.5,
    b = Z + 0.5;
  corr([-a, e, b], [a, e, b], [x, t, z], [-x, t, z], 44, RED);
  corr([a, e, b], [a, e, -b], [x, t, -z], [x, t, z], 36, RED);
  corr([a, e, -b], [-a, e, -b], [-x, t, -z], [x, t, -z], 44, RED);
  corr([-a, e, -b], [-a, e, b], [-x, t, z], [-x, t, -z], 36, RED);
  F.q([-a, e, -b], [a, e, -b], [a, e, b], [-a, e, b], [0.1, 0.12, 0.14], undefined, [0, -1, 0]);
  for (const [p, q] of [
    [
      [-a, b],
      [a, b],
    ],
  ])
    F.f(p[0], q[0], e - 0.09, e + 0.02, b, mul(RED, 0.5));
  const G0 = 3.75,
    Ge = 4.35,
    Ga = 7.6;
  for (const s of [1, -1]) {
    const f = s > 0 ? F : F.at(0, 0, 0, PI);
    for (let i = 0; i < 30; i++) {
      const u0 = lerp(-x, x, i / 30),
        u1 = lerp(-x, x, (i + 1) / 30),
        c = Math.abs((u0 + u1) / 2),
        h = c < 1.2 ? 6.4 : c < 2.6 ? 5.6 : c < 3.9 ? 5 : 4.5;
      f.f(u0, u1, G0, h, z - 0.1, mul(TIN, i % 2 ? 0.7 : 1), mul(TIN, i % 2 ? 0.7 : 1));
    }
    f.bar([-x - 0.7, Ge - 0.45], [0, Ga], 0.16, z + 0.45, z + 0.6, WOOD);
    f.bar([0, Ga], [x + 0.7, Ge - 0.45], 0.16, z + 0.45, z + 0.6, WOOD);
    f.bx(-0.07, 0.07, 5.6, Ga, z - 0.05, z + 0.05, WOOD, '');
  }
  F.tiles(
    [-x - 0.7, Ge - 0.4, -z - 0.6],
    [-x - 0.7, Ge - 0.4, z + 0.6],
    [0, Ga + 0.12, z + 0.6],
    [0, Ga + 0.12, -z - 0.6],
    9,
    [0.16, 0.075, 0.05],
  );
  F.tiles(
    [x + 0.7, Ge - 0.4, z + 0.6],
    [x + 0.7, Ge - 0.4, -z - 0.6],
    [0, Ga + 0.12, -z - 0.6],
    [0, Ga + 0.12, z + 0.6],
    9,
    [0.16, 0.075, 0.05],
  );
  for (const u of [-x, x]) F.bx(u - 0.05, u + 0.05, G0, Ge + 0.1, -z, z, mul(TIN, 0.6), '');
  // inside: samadhi under marigolds, lattice screens, brass bells, lamps
  F.bx(-2.1, 2.1, PL, 3.3, -z + 0.4, -z + 0.5, lit(1.6, 1, 0.42), 'kb');
  F.bx(-1.6, 1.6, PL, PL + 0.5, -2.6, -0.9, WHITE);
  F.bx(-1.1, 1.1, PL + 0.5, PL + 1, -2.4, -1.1, [0.8, 0.25, 0.02]);
  F.ball(0, PL + 1.15, -1.75, 0.42, [0.95, 0.45, 0.02], 7, 0.6);
  for (let i = 0; i < 9; i++)
    F.ball(-1 + i * 0.25, PL + 1.03, -1.08, 0.1, i % 2 ? [0.95, 0.35, 0.01] : [0.95, 0.65, 0.05], 5);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 7; j++)
        if ((i + j) % 2)
          F.f(s * 3.3 - 0.9 + i * 0.3, s * 3.3 - 0.6 + i * 0.3, PL + 0.3 + j * 0.3, PL + 0.6 + j * 0.3, -z + 0.45, B2);
    F.lathe(
      s * 1.8,
      -0.7,
      [
        [0.18, PL],
        [0.05, PL + 0.1],
        [0.04, PL + 1],
        [0.2, PL + 1.05],
        [0.02, PL + 1.1],
      ],
      6,
      GOLD,
    );
    F.spark(s * 1.8, PL + 1.2, -0.7, 0.06, DIYA);
  }
  const bell = (u, v, w, s, c = GOLD) =>
    F.lathe(
      u,
      w,
      [
        [s, v],
        [s * 0.86, v + s * 0.35],
        [s * 0.6, v + s * 1.2],
        [s * 0.42, v + s * 1.7],
        [0, v + s * 1.85],
      ],
      8,
      c,
    );
  for (const u of [-1.1, 0, 1.1]) {
    bell(u, 2.35, z - 0.6, 0.17);
    F.bx(u - 0.012, u + 0.012, 2.6, 3.6, z - 0.61, z - 0.59, STEEL, 'bt');
  }
  {
    const f = F.at(-3.2, ground(F, ctx, -3.2, Z + 4.2), Z + 4.2);
    for (const s of [-1, 1]) f.bx(s * 1.05 - 0.11, s * 1.05 + 0.11, -0.5, 4, -0.11, 0.11, B, 'b');
    f.bx(-1.25, 1.25, 3.72, 3.95, -0.13, 0.13, B, '');
    f.lathe(
      0,
      0,
      [
        [0.62, 2.1],
        [0.5, 2.28],
        [0.4, 2.7],
        [0.34, 3.1],
        [0.1, 3.25],
        [0.06, 3.7],
      ],
      12,
      [0.3, 0.17, 0.11],
    );
    f.ball(0, 2.08, 0, 0.09, [0.12, 0.07, 0.05], 6);
    postAt(f, ctx, 0, 0, 1.2);
  }
  F.flag(4.4, Z + 1.4, 0, 9.2, 1.1);
  F.string(
    [
      [-a, e + 0.02, b + 0.05],
      [-a / 2, e + 0.02, b + 0.05],
      [0, e + 0.02, b + 0.05],
      [a / 2, e + 0.02, b + 0.05],
      [a, e + 0.02, b + 0.05],
    ],
    0.42,
    0.14,
  );
  F.string(
    [
      [-x - 0.6, Ge - 0.4, z + 0.62],
      [0, Ga, z + 0.62],
      [x + 0.6, Ge - 0.4, z + 0.62],
    ],
    0.4,
    0,
  );
  for (let i = 0; i < 12; i++) F.spark(lerp(-X + 0.6, X - 0.6, i / 11), 0.24, Z - 0.12, 0.05, DIYA);
  for (const u of [-3.4, 3.4]) F.bx(u - 0.6, u + 0.6, 2.6, 2.65, 4.95, 5.05, COOL, '');
  glowAt(F, ctx, 0, 2.4, 1.2, [66, 41, 20], 12);
  glowAt(F, ctx, 0, 2.3, Z + 1.8, [74, 49, 27], 13);
  block(F, ctx, -X, X, -Z, Z);
}
// the white gate tower on JM Road with the name in red
function jmgate(g, l, ctx) {
  const F = frame(g, l, ctx),
    W = [0.72, 0.7, 0.66],
    R = [0.5, 0.035, 0.025],
    o = [-0.85, 0.85].map((u) => ({ u, s: 5.45, sp: 7.1, hw: 0.42, k: 'r' })),
    d = { u: 0, s: 0.3, sp: 3.0, hw: 1.0, k: 'f' },
    fl = { u: 0, s: 3.2, sp: 3.22, hw: 1.25, k: 's' },
    slot = range(5, (i) => ({ u: -1.5 + i * 0.75, s: 8.5, sp: 8.85, hw: 0.14, k: 'p' })),
    H = 2.45;
  void fl;
  F.wall(-H, H, -1, 9.2, { op: [d, ...o, ...slot], t: W, course: 5, block: 20, vary: 0.05, joint: 0.8 });
  for (const s of [-1, 1])
    F.at(s * H, 0, -1.9, s < 0 ? PI / 2 : -PI / 2).wall(-1.9, 1.9, -1, 9.2, {
      t: W,
      course: 5,
      block: 20,
      vary: 0.05,
      joint: 0.8,
    });
  F.at(0, 0, -3.8, PI).wall(-H, H, -1, 9.2, { t: W, course: 5, block: 20, joint: 0.8 });
  F.q([-H, 8.2, 0], [H, 8.2, 0], [H, 8.2, -3.8], [-H, 8.2, -3.8], [0.3, 0.28, 0.26]);
  F.reveal(d, 0.35, R);
  for (const q of o) {
    F.reveal(q, 0.2, W);
    F.pane(q, -0.2, [0.3, 0.17, 0.1]);
    F.fan(q, -0.17, W);
    for (let i = 0; i < 9; i++)
      F.f(q.u - 0.36, q.u + 0.36, 5.55 + i * 0.17, 5.6 + i * 0.17, -0.17, [0.16, 0.09, 0.055]);
    F.f(q.u - 0.02, q.u + 0.02, 5.45, 7.1, -0.16, WOOD);
  }
  for (const q of slot) F.reveal(q, 0.25, W);
  for (const [v, k] of [
    [5.0, 0.2],
    [8.1, 0.2],
    [9.2, 0.18],
  ])
    for (const f of [F, F.at(-H, 0, -1.9, PI / 2), F.at(H, 0, -1.9, -PI / 2)])
      f.bx(f === F ? -H - 0.14 : -2.04, f === F ? H + 0.14 : 2.04, v, v + k, -0.05, 0.14, R, '');
  // yellow panelled door in a red frame, pierced half-moon above
  F.f(-1, 1, 0.3, 3.0, -0.35, [0.09, 0.03, 0.02]);
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++)
      F.bx(s * 0.5 - 0.36, s * 0.5 + 0.36, 0.42 + i * 0.65, 0.95 + i * 0.65, -0.35, -0.28, [0.62, 0.36, 0.05], 'kb');
  F.bx(-1.24, -1, 0.15, 3.0, -0.02, 0.1, R, 'kb');
  F.bx(1, 1.24, 0.15, 3.0, -0.02, 0.1, R, 'kb');
  F.bx(-1.3, 1.3, 3.0, 3.24, -0.02, 0.14, R, 'k');
  const half0 = { u: 0, s: 3.24, sp: 3.24, hw: 1.2, k: 'r' };
  F.fan(half0, 0.03, [0.62, 0.6, 0.56], 6);
  F.band(half0, 0.18, 0, 0.09, W, W, 6);
  for (const [u, v, r] of [
    [0, 3.72, 0.3],
    [-0.62, 3.56, 0.2],
    [0.62, 3.56, 0.2],
  ])
    F.poly(
      range(12, (i) => {
        const k = r * (i % 2 ? 0.45 : 1),
          a = (i / 12) * 2 * PI;
        return [u + Math.cos(a) * k, v + Math.sin(a) * k];
      }),
      0.045,
      lit(1.3, 0.8, 0.3),
    );
  F.steps(-1.6, 1.6, -0.6, 0.3, 0.05, 0.9, 3, [0.3, 0.28, 0.26]);
  F.txt('jm', 0, 4.52, 0.06, 0.62, R, { fit: 4.5 });
  F.bx(-0.2, 0.2, 7.35, 7.85, 0.35, 0.5, BLACK, '');
  F.q([-0.17, 7.32, 0.36], [0.17, 7.32, 0.36], [0.17, 7.32, 0.5], [-0.17, 7.32, 0.5], lit(12, 11, 9));
  F.string(
    [
      [-H, 9.4, 0.18],
      [0, 9.4, 0.18],
      [H, 9.4, 0.18],
    ],
    0.3,
    0,
  );
  for (const s of [-1, 1])
    F.string(
      [
        [s * H, 9.4, 0.18],
        [s * H, 4.6, 0.18],
      ],
      0.34,
      0,
    );
  for (const s of [-1, 1]) {
    const a = s < 0 ? -9 : H,
      b = s < 0 ? -H : 9;
    F.bx(a, b, -1.4, 1.3, -1.2, -0.95, [0.34, 0.08, 0.05]);
    F.bx(a, b, 1.3, 1.42, -1.25, -0.9, W);
    wallOf(F, ctx, a, -1, b, -1);
  }
  F.string(
    [
      [-H, 4.4, 0.2],
      [0, 4.4, 0.2],
      [H, 4.4, 0.2],
    ],
    0.16,
    0.12,
    [0.95, 0.35, 0.01],
    0.07,
  ); // marigold toran
  F.flag(-H + 0.3, -3.4, 9.2, 3.6, 1);
  glowAt(F, ctx, 0, 1.7, 6, [74, 62, 44], 16);
  block(F, ctx, -H, H, -3.8, 0.1);
}

// ===== shrines on FC Road =====
const kalash = (F, u, w, v, s, t = GOLD) =>
  F.lathe(
    u,
    w,
    [
      [0.1 * s, v],
      [0.34 * s, v + 0.12 * s],
      [0.38 * s, v + 0.32 * s],
      [0.12 * s, v + 0.55 * s],
      [0.2 * s, v + 0.66 * s],
      [0.08 * s, v + 0.8 * s],
      [0, v + 1.25 * s],
    ],
    7,
    t,
  );
function shrine(g, l, ctx) {
  // Dnyaneshwar Paduka Mandir: terracotta-pink hall with cusped arches and a tiered shikhara. For other small temples: n is the name over the door, wall and trim the colours
  const F = frame(g, l, ctx, 0.15, l.h || 0.3),
    K = l.wall ?? [0.62, 0.24, 0.17],
    R = l.trim ?? [0.36, 0.06, 0.045],
    X = 3.1,
    D = 7.6,
    H = 3.9,
    inner = lit(2.2, 1.3, 0.5);
  F.bx(-X - 0.5, X + 0.5, -1.2, 0.43, -D - 0.5, 0.9, [0.4, 0.13, 0.1]);
  F.steps(-1.1, 1.1, -0.4, 0.45, 0.9, 1.7, 3, [0.3, 0.26, 0.24]);
  const bay = (f, u, hw, open) => {
    const q = { u, s: 0.45, sp: 2.35, hw, k: 'p', pt: 0.85 };
    f.reveal(q, 0.3, K);
    if (open) f.pane(q, -1.2, inner, lit(1.2, 0.65, 0.25));
    else {
      f.pane(q, -0.3, K, mul(K, 0.8));
      const x = hw * 0.62;
      f.f(u - x, u + x, 0.75, 2.3, -0.27, ctx.rnd() < 0.6 ? inner : DARK);
      for (let i = -2; i <= 2; i++) f.f(u + i * x * 0.4 - 0.015, u + i * x * 0.4 + 0.015, 0.75, 2.3, -0.25, WOOD);
      for (const s of [-1, 1])
        f.bx(
          u + s * x - (s > 0 ? 0 : 0.3),
          u + s * x + (s > 0 ? 0.3 : 0),
          0.75,
          2.3,
          -0.25,
          -0.2,
          [0.32, 0.16, 0.07],
          'kb',
        );
    }
    f.band(q, 0.17, 0, 0.1, R, R, 5);
    for (const [x, y] of arc(q, -0.06, 3))
      f.poly(
        range(6, (i) => [x + Math.cos((i / 6) * 2 * PI) * 0.12, y + Math.sin((i / 6) * 2 * PI) * 0.12]),
        0.05,
        R,
      );
    return q;
  };
  const col = (f, u) =>
    f.lathe(
      u,
      0.12,
      [
        [0.24, 0.45],
        [0.24, 0.62],
        [0.14, 0.75],
        [0.2, 1.35],
        [0.13, 1.95],
        [0.13, 2.1],
        [0.27, 2.3],
        [0.27, 2.42],
      ],
      8,
      [R, R, R, R, R, K, K],
    );
  const face = (f, w, n, open) => {
    const m = (w * 2) / n,
      qs = range(n, (i) => bay(f, -w + m * (i + 0.5), m * 0.34, open?.(i)));
    f.wall(-w, w, 0.45, H, { op: qs, t: K, course: 4, block: 20, vary: 0, joint: 0.86 });
    for (let i = 0; i <= n; i++) col(f, lerp(-w + 0.12, w - 0.12, i / n));
    f.bx(-w - 0.1, w + 0.1, 3.35, 3.5, 0, 0.12, R, 'k');
    for (let i = 0; i < n * 5; i++) {
      const u = lerp(-w, w, (i + 0.5) / (n * 5));
      f.poly(
        [
          [u - 0.13, 3.62],
          [u, 3.52],
          [u + 0.13, 3.62],
          [u + 0.13, 3.8],
          [u - 0.13, 3.8],
        ],
        0.05,
        i % 2 ? R : mul(K, 1.2),
      );
    }
  };
  face(F, X, 3, (i) => i === 1);
  face(F.at(-X, 0, -D / 2, PI / 2), D / 2, 3);
  face(F.at(X, 0, -D / 2, -PI / 2), D / 2, 3);
  F.at(0, 0, -D, PI).wall(-X, X, 0.45, H, { t: K, course: 4, block: 20 });
  // sloping eave slab
  const a = X + 0.75,
    z0 = 0.75,
    z1 = -D - 0.75,
    E = H + 0.32;
  for (const [p, q, r, s] of [
    [
      [-a, H - 0.08, z0],
      [a, H - 0.08, z0],
      [X, E, 0],
      [-X, E, 0],
    ],
    [
      [a, H - 0.08, z0],
      [a, H - 0.08, z1],
      [X, E, -D],
      [X, E, 0],
    ],
    [
      [a, H - 0.08, z1],
      [-a, H - 0.08, z1],
      [-X, E, -D],
      [X, E, -D],
    ],
    [
      [-a, H - 0.08, z1],
      [-a, H - 0.08, z0],
      [-X, E, 0],
      [-X, E, -D],
    ],
  ]) {
    F.q(p, q, r, s, R, mul(K, 0.9));
    F.q([p[0], p[1] - 0.12, p[2]], [q[0], q[1] - 0.12, q[2]], q, p, K);
  }
  F.q([-a, H - 0.2, z1], [a, H - 0.2, z1], [a, H - 0.2, z0], [-a, H - 0.2, z0], mul(K, 0.7), undefined, [0, -1, 0]);
  F.q([-X, E, 0], [X, E, 0], [X, E, -D], [-X, E, -D], [0.3, 0.2, 0.17]);
  F.bx(-2.5, 2.5, E - 0.1, E + 0.62, 0.02, 0.1, [0.72, 0.68, 0.6], 'b');
  F.txt(l.n ?? 'dny', 0, E + 0.14, 0.12, 0.46, R[0] + R[1] * 2 < K[0] + K[1] * 2 ? R : mul(K, 0.6), { fit: 4.7 }); // the darker colour, on a light board
  const c = -D + 2.6,
    tier = (r, v0, v1, n, rr, t) => {
      F.lathe(
        0,
        c,
        [
          [r + 0.14, v0],
          [r + 0.14, v0 + 0.14],
          [r, v0 + 0.16],
          [rr, v1],
        ],
        n,
        [R, R, t],
        true,
        PI / n,
      );
      for (let i = 0; i < n; i++) {
        const f = F.at(0, 0, c, (i * 2 * PI) / n + (n === 4 ? 0 : 0)),
          w = r * Math.cos(PI / n),
          hh = v1 - v0,
          qw = r * Math.tan(PI / n) * 0.42,
          m = n === 4 ? [-0.55, 0.55].map((k) => k * r * 0.72) : [0];
        for (const u of m) {
          const q = { u, s: v0 + 0.3, sp: v0 + hh * 0.55, hw: Math.max(0.16, Math.min(0.32, qw)), k: 'p' };
          f.pane(q, w - 0.02, ctx.rnd() < 0.55 ? lit(1.6, 0.8, 0.3) : R, undefined, 3);
          f.band(q, 0.1, w - 0.1, w + 0.05, mul(K, 1.3), K, 3);
        }
        f.at(0, 0, 0, PI / n).ball(0, v1 + 0.12, r * 0.95, 0.13, mul(K, 1.3), 5, 1.5);
      }
    };
  F.bx(-1.75, 1.75, E, E + 0.55, c - 1.75, c + 1.75, K, 'b');
  tier(1.95, E + 0.55, E + 1.9, 4, 1.75, K);
  tier(1.35, E + 1.95, E + 3.2, 8, 1.2, K);
  tier(1.05, E + 3.25, E + 4.4, 8, 0.92, K);
  tier(0.78, E + 4.45, E + 5.3, 8, 0.6, K);
  F.lathe(
    0,
    c,
    [
      [0.5, E + 5.35],
      [0.85, E + 5.6],
      [0.82, E + 5.95],
      [0.45, E + 6.3],
      [0.2, E + 6.4],
    ],
    12,
    [R, mul(K, 1.1), R, K],
  );
  kalash(F, 0, c, E + 6.4, 0.75);
  F.flag(-X - 1.2, -1.6, -0.2, 7.2, 0.9, -1);
  for (let i = 0; i < 16; i++) F.spark(lerp(-X - 0.3, X + 0.3, i / 15), 0.52, 0.72, 0.045, DIYA);
  F.string(
    [
      [-a, H - 0.1, z0 + 0.04],
      [0, H - 0.1, z0 + 0.04],
      [a, H - 0.1, z0 + 0.04],
    ],
    0.34,
    0.1,
  );
  for (const s of [-1, 1])
    F.string(
      [
        [s * a, H - 0.1, z0],
        [s * 0.3, E + 6.2, c],
      ],
      0.45,
      0.5,
    );
  F.lathe(
    0,
    0.35,
    [
      [0.17, 2.35],
      [0.14, 2.45],
      [0.1, 2.65],
      [0, 2.72],
    ],
    8,
    GOLD,
  );
  F.bx(-0.01, 0.01, 2.7, H, 0.34, 0.36, GOLD, 'bt');
  glowAt(F, ctx, 0, 1.6, 5.2, [84, 52, 27], 14);
  glowAt(F, ctx, 2.6, E + 2.4, c + 3.6, [60, 39, 22], 11);
  block(F, ctx, -X - 0.5, X + 0.5, -D - 0.5, 0.9);
}
function tukaram(g, l, ctx) {
  // Sant Tukaram Paduka Mandir: eight-sided, stone-tiled, ribbed cone with saffron petals
  const F = frame(g, l, ctx, 0.15, l.h || 3.24),
    R = 3.05,
    ap = R * Math.cos(PI / 8),
    hw = R * Math.sin(PI / 8),
    C = [0.58, 0.52, 0.42],
    S = [0.62, 0.17, 0.05],
    H = 5.2,
    SC = [0.42, 0.05, 0.03];
  F.lathe(
    0,
    0,
    [
      [R + 0.25, -1.4],
      [R + 0.25, 0.3],
      [R, 0.32],
    ],
    8,
    mul(C, 0.6),
    true,
    -PI / 8,
  );
  for (let i = 0; i < 8; i++) {
    const f = F.at(0, 0, 0, (i * PI) / 4).at(0, 0, ap),
      op = i === 0 ? [{ u: 0, s: 0.3, sp: 2.45, hw: 0.55, k: 'f' }] : [];
    f.wall(-hw, hw, 0.3, H, { op, t: C, course: 0.3, block: 0.62, vary: 0.16, joint: 0.72 });
    for (const [v, h] of [[4.45, 0.45], ...(i === 0 || i === 7 ? [] : [[2.75, 0.4]])]) {
      f.f(-hw * 0.72, hw * 0.72, v, v + h, 0.02, SC);
      for (let j = 0; j < 9; j++)
        for (let k = 0; k < 2; k++)
          if ((j + k) % 2)
            f.f(
              lerp(-hw * 0.7, hw * 0.7, j / 9),
              lerp(-hw * 0.7, hw * 0.7, (j + 1) / 9),
              v + 0.03 + k * h * 0.47,
              v + 0.03 + (k + 1) * h * 0.45,
              0.03,
              lit(1.1, 0.6, 0.22),
            );
    }
    if (i === 0) {
      f.pane(op[0], -0.5, lit(2.4, 1.45, 0.6), lit(1.5, 0.85, 0.35));
      f.reveal(op[0], 0.5, C);
      f.ball(0, 0.85, -0.45, 0.26, [0.9, 0.35, 0.02], 7);
      f.tiles([-0.95, 2.62, 0.85], [0.95, 2.62, 0.85], [0.95, 2.95, 0], [-0.95, 2.95, 0], 3, SC);
      f.steps(-0.9, 0.9, -0.5, 0.3, 0, 0.9, 3, C);
      f.txt('tuk1', 0, 3.72, 0.04, 0.36, SC, { fit: 2.2 });
      f.txt('tuk2', 0, 3.32, 0.04, 0.36, SC);
      for (const s of [-1, 1]) f.at(s * 1.0, 2.9, 0.12).flag(0, 0, 0, 0.5, 0.3, s);
      f.lathe(
        0.95,
        0.75,
        [
          [0.22, -0.4],
          [0.2, 0.35],
          [0.28, 0.4],
          [0.28, 0.85],
          [0.2, 0.9],
        ],
        6,
        WHITE,
      );
      f.ball(0.95, 1.08, 0.75, 0.24, [0.05, 0.14, 0.03], 6);
    }
    if (i === 1 || i === 7) {
      f.bx(-0.8, 0.8, 0.95, 2.6, 0, 0.05, WHITE, 'kb');
      f.f(-0.74, 0.74, 1.01, 2.54, 0.06, [0.05, 0.22, 0.12], [0.08, 0.3, 0.36]);
      f.poly(
        range(12, (k) => [Math.cos((k / 12) * 2 * PI) * 0.3, 2.12 + Math.sin((k / 12) * 2 * PI) * 0.3]),
        0.07,
        [0.85, 0.45, 0.05],
      );
      f.poly(
        [
          [-0.5, 1.02],
          [-0.42, 1.5],
          [-0.25, 1.62],
          [-0.1, 1.5],
          [-0.02, 1.02],
        ],
        0.075,
        WHITE,
      );
      f.poly(
        range(8, (k) => [-0.26 + Math.cos((k / 8) * 2 * PI) * 0.1, 1.72 + Math.sin((k / 8) * 2 * PI) * 0.12]),
        0.08,
        [0.4, 0.2, 0.1],
      );
      f.poly(
        [
          [-0.38, 1.76],
          [-0.14, 1.76],
          [-0.2, 1.88],
          [-0.32, 1.88],
        ],
        0.085,
        WHITE,
      );
      f.bx(0.18, 0.21, 1.05, 2.2, 0.06, 0.08, [0.3, 0.15, 0.05], 'kb');
      f.tri([0.21, 2.18, 0.08], [0.58, 1.98, 0.08], [0.21, 1.78, 0.08], SAFFRON);
    }
    // petals over the eave
    for (let j = 0; j < 4; j++) {
      const u = lerp(-hw, hw, (j + 0.5) / 4) * 1.13,
        w = 0.36,
        e = 0.32;
      f.q(
        [u - w * 0.5, H - 0.05, e + 0.06],
        [u + w * 0.5, H - 0.05, e + 0.06],
        [u + w * 0.42, H + 0.5, e - 0.08],
        [u - w * 0.42, H + 0.5, e - 0.08],
        S,
        mul(S, 1.35),
      );
      f.tri(
        [u - w * 0.42, H + 0.5, e - 0.08],
        [u + w * 0.42, H + 0.5, e - 0.08],
        [u, H + 0.72, e - 0.18],
        mul(S, 1.35),
      );
    }
  }
  F.lathe(
    0,
    0,
    [
      [R, H - 0.12],
      [R + 0.45, H - 0.06],
      [R + 0.45, H + 0.06],
    ],
    24,
    S,
  );
  const n = 24,
    prof = [
      [R + 0.28, H + 0.06],
      [R - 0.35, H + 1],
      [R - 1.15, H + 2],
      [R - 1.95, H + 2.9],
      [0.62, H + 3.55],
    ];
  for (let k = 0; k + 1 < prof.length; k++)
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * 2 * PI,
        a1 = ((i + 1) / n) * 2 * PI,
        m = (a0 + a1) / 2,
        p = (a, [r, v], o = 0) => [Math.sin(a) * (r + o), v, Math.cos(a) * (r + o)],
        c = mixT([0.6, 0.52, 0.42], S, ctx.rnd() * 0.3);
      F.q(p(a0, prof[k]), p(m, prof[k], 0.09), p(m, prof[k + 1], 0.07), p(a0, prof[k + 1]), mul(c, 0.7), c);
      F.q(p(m, prof[k], 0.09), p(a1, prof[k]), p(a1, prof[k + 1]), p(m, prof[k + 1], 0.07), c, mul(c, 1.1));
    }
  F.lathe(
    0,
    0,
    [
      [0.72, H + 3.5],
      [0.8, H + 3.62],
      [0.45, H + 3.8],
      [0.4, H + 4.0],
      [0.62, H + 4.12],
      [0.62, H + 4.38],
      [0.34, H + 4.55],
      [0.3, H + 4.7],
      [0.46, H + 4.85],
      [0.4, H + 5.1],
      [0.16, H + 5.3],
    ],
    10,
    [S, mul(S, 0.7), S, mul(S, 1.2)],
  );
  kalash(F, 0, 0, H + 5.25, 0.55, [0.12, 0.1, 0.09]);
  F.flag(-R - 0.1, 0.9, 1, H + 1.7, 0.7, -1);
  F.string(
    range(17, (i) => {
      const a = (i / 16) * 2 * PI;
      return [Math.sin(a) * (R + 0.5), H - 0.05, Math.cos(a) * (R + 0.5)];
    }),
    0.36,
    0.05,
  );
  glowAt(F, ctx, 0.4, 1.7, R + 4.6, [80, 54, 30], 14);
  glowAt(F, ctx, -5.2, H + 1.2, 4, [55, 37, 21], 11);
  const c = range(8, (i) => {
    const a = ((i + 0.5) * PI) / 4;
    return [Math.sin(a) * (R + 0.25), Math.cos(a) * (R + 0.25)];
  });
  for (let i = 0; i < 8; i++) wallOf(F, ctx, ...c[i], ...c[(i + 1) % 8]);
}

// ===== Pataleshwar: round Nandi mandapa in a rock-cut court, lit with diyas as on Tripuri Pournima =====
function cave(g, l, ctx) {
  const F = frame(g, l, ctx, 0.1, 0),
    K = [0.2, 0.165, 0.13],
    r = ctx.rnd,
    R = 6.9,
    ring = (n, rad, f) => {
      for (let i = 0; i < n; i++) f(F.at(0, 0, 0, (i / n) * 2 * PI + 0.0001), i, rad);
    };
  F.lathe(
    0,
    0,
    [
      [9.5, -1.2],
      [9.5, 0.1],
      [R + 0.2, 0.14],
      [R + 0.2, 0.42],
      [R, 0.45],
      [0, 0.45],
    ],
    28,
    [mul(K, 0.7), mul(K, 0.85), K, K, mul(K, 0.8)],
  );
  ring(12, 5.75, (f, i, d) => {
    const s = 0.4 + r() * 0.04;
    f.at(0, 0, d).bx(-s, s, 0.4, 2.55, -s, s, mul(K, 1.1 + r() * 0.3), 'bt', mul(K, 0.9));
    f.at(0, 0, d).bx(-s - 0.18, s + 0.18, 2.5, 2.85, -s - 0.1, s + 0.1, K, 't');
  });
  ring(4, 3, (f, i, d) => f.at(0, 0, d, 0).bx(-0.42, 0.42, 0.4, 2.85, -0.42, 0.42, mul(K, 1.2), 'bt'));
  F.lathe(
    0,
    0,
    [
      [0, 2.84],
      [R - 0.2, 2.82],
      [R + 0.35, 2.72],
      [R + 0.4, 3.1],
      [R + 0.1, 3.42],
      [R - 1.2, 3.62],
      [3.4, 3.8],
      [0, 3.86],
    ],
    28,
    [mul(K, 0.6), K, mul(K, 1.15), mul(K, 0.95), mul(K, 0.9), K, K],
  );
  // Nandi on his pedestal, looking at the shrine
  {
    const N = F.at(0, 0.45, 0, PI),
      B = [0.085, 0.075, 0.068];
    N.bx(-0.75, 0.75, 0, 0.3, -1.2, 1.2, mul(K, 0.8));
    N.bx(-0.6, 0.6, 0.3, 0.75, -1.05, 1.05, K);
    N.ball(0, 1.25, -0.25, 0.55, B, 8, 0.85, 5);
    N.ball(0, 1.3, -0.75, 0.48, B, 7, 0.8);
    N.ball(0, 1.55, 0.35, 0.42, B, 8, 1.05, 5);
    N.tube(
      [
        [0, 1.6, 0.4, 0.3],
        [0, 1.95, 0.62, 0.26],
        [0, 2.0, 0.85, 0.2],
        [0, 1.88, 1.08, 0.13],
      ],
      7,
      B,
    );
    for (const s of [-1, 1]) {
      N.tube(
        [
          [s * 0.15, 2.1, 0.6, 0.07],
          [s * 0.26, 2.35, 0.62, 0.045],
          [s * 0.18, 2.5, 0.66, 0.01],
        ],
        5,
        mul(B, 1.6),
      );
      N.tube(
        [
          [s * 0.2, 2.05, 0.6, 0.06],
          [s * 0.45, 1.98, 0.58, 0.02],
        ],
        4,
        B,
      );
      N.tube(
        [
          [s * 0.38, 1.0, 0.3, 0.17],
          [s * 0.42, 0.88, 0.85, 0.12],
        ],
        5,
        B,
      );
    }
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 2 * PI;
      N.ball(
        Math.sin(a) * 0.42,
        1.55 + Math.cos(a) * 0.32,
        0.62 - Math.cos(a) * 0.2,
        0.07,
        i % 2 ? [0.95, 0.4, 0.02] : [0.9, 0.85, 0.7],
        4,
        1,
        3,
      );
    }
  }
  // rows of diyas round the roof and the platform
  for (const [n, d, v] of [
    [34, R + 0.15, 3.42],
    [28, 5.6, 3.68],
    [18, 3.6, 3.84],
    [36, R + 0.06, 0.5],
  ])
    for (let i = 0; i < n; i++) {
      if (r() < 0.12) continue;
      const a = (i / n) * 2 * PI;
      F.spark(Math.sin(a) * d, v + 0.03, Math.cos(a) * d, 0.05, DIYA);
    }
  // rim of cut rock round the court, open to the east where the path comes in
  const n = 44,
    rad = (i) => 15 + Math.sin(i * 1.7) * 0.8 + Math.sin(i * 0.6) * 0.9,
    hh = range(n + 1, (i) => 1.5 + Math.sin(i * 0.9) * 0.35 + r() * 0.35),
    p = (i, d, v) => {
      const a = (i / n) * 2 * PI,
        q = [Math.sin(a) * (rad(i % n) + d), Math.cos(a) * (rad(i % n) + d)];
      return [q[0], v === null ? ground(F, ctx, ...q) - 0.05 : v, q[1]];
    };
  for (let i = 0; i < n; i++) {
    const f = i / n;
    if (f < 0.045 || f > 0.955 || (f > 0.38 && f < 0.62)) continue;
    const c = mul(K, 0.8 + r() * 0.45),
      a = p(i, 0, null),
      b = p(i + 1, 0, null),
      h0 = hh[i],
      h1 = hh[i + 1];
    F.q(
      [b[0], b[1] - 0.6, b[2]],
      [a[0], a[1] - 0.6, a[2]],
      [a[0] * 1.02, a[1] + h0, a[2] * 1.02],
      [b[0] * 1.02, b[1] + h1, b[2] * 1.02],
      mul(c, 0.7),
      mul(c, 1.2),
    );
    const a2 = p(i, 2.2, null),
      b2 = p(i + 1, 2.2, null),
      a3 = p(i, 6, null),
      b3 = p(i + 1, 6, null),
      G2 = [0.05, 0.08, 0.03];
    F.q(
      [b[0] * 1.02, b[1] + h1, b[2] * 1.02],
      [a[0] * 1.02, a[1] + h0, a[2] * 1.02],
      [a2[0], a2[1] + h0 * 0.8, a2[2]],
      [b2[0], b2[1] + h1 * 0.8, b2[2]],
      c,
      G2,
    );
    F.q(
      [b2[0], b2[1] + h1 * 0.8, b2[2]],
      [a2[0], a2[1] + h0 * 0.8, a2[2]],
      [a3[0], a3[1] - 0.1, a3[2]],
      [b3[0], b3[1] - 0.1, b3[2]],
      G2,
      mul(G2, 0.7),
    );
    if (i % 3 === 0) F.spark(a[0] * 1.03, a[1] + h0 + 0.08, a[2] * 1.03, 0.05, DIYA);
  }
  // cave front to the west
  {
    const f = F.at(0, 0, -14.5),
      top = 4.6,
      op = [-6, -4.3, -2.6, 0, 2.6, 4.3, 6].map((u, i) => ({
        u,
        s: 0.35,
        sp: 2.75,
        hw: i === 3 ? 1.35 : 0.58,
        k: 'f',
      }));
    f.wall(-8.5, 8.5, -0.5, top, { op, t: K, course: 0.95, block: 3.2, vary: 0.4, joint: 0.8 });
    for (const q of op) {
      f.reveal(q, 1, mul(K, 0.9));
      f.pane(q, -1, lit(0.8, 0.42, 0.15), lit(0.35, 0.18, 0.07));
    }
    f.bx(-1.9, 1.9, -0.4, 0.35, 0, 1.6, K, 'kb');
    f.bx(-8.5, 8.5, 2.85, 3.15, 0, 0.7, mul(K, 0.8), 'k');
    f.q([-8.5, top, 0], [8.5, top, 0], [9.5, top - 0.6, -7], [-9.5, top - 0.6, -7], [0.05, 0.08, 0.03]);
    for (const s of [-1, 1]) {
      f.at(s * 8.5, 0, 0, s < 0 ? PI / 2 : -PI / 2).wall(s < 0 ? -7 : 0, s < 0 ? 0 : 7, -0.6, top - 0.3, {
        t: K,
        course: 0.95,
        block: 2.5,
        vary: 0.4,
      });
      for (let i = 0; i < 5; i++) f.spark(s * (1.7 + i * 0.05), 0.42, 0.2 + i * 0.3, 0.05, DIYA);
    }
    f.f(-0.6, 0.6, 0.35, 2.5, -0.95, lit(2.4, 1.3, 0.45), lit(1.3, 0.7, 0.25));
    f.string(
      [
        [-8, 4.5, 0.1],
        [-4, 4.4, 0.1],
        [0, 4.5, 0.1],
        [4, 4.4, 0.1],
        [8, 4.5, 0.1],
      ],
      0.5,
      0.2,
    );
  }
  {
    const f = F.at(3.6, ground(F, ctx, 3.6, 17), 17);
    for (const s of [-1, 1]) f.bx(s * 1.1 - 0.04, s * 1.1 + 0.04, -0.4, 2.2, -0.04, 0.04, STEEL);
    f.bx(-1.2, 1.2, 1.2, 2.2, -0.03, 0.03, [0.02, 0.09, 0.33], '');
    f.txt('patal', 0, 1.6, 0.05, 0.4, WHITE, { fit: 2.2 });
    f.f(-0.8, 0.8, 1.38, 1.42, 0.05, WHITE);
  }
  for (const s of [-1, 1])
    for (const w of [10.5, 14, 18]) {
      const gy = ground(F, ctx, s * 1.9, w);
      F.lathe(
        s * 1.9,
        w,
        [
          [0.1, gy - 0.2],
          [0.08, gy + 0.75],
        ],
        6,
        BLACK,
      );
      F.lathe(
        s * 1.9,
        w,
        [
          [0.1, gy + 0.75],
          [0.1, gy + 0.98],
        ],
        6,
        lit(5.5, 3.6, 1.5),
      );
      F.lathe(
        s * 1.9,
        w,
        [
          [0.15, gy + 0.98],
          [0, gy + 1.08],
        ],
        6,
        BLACK,
      );
    }
  glowAt(F, ctx, 0, 1.9, 4.4, [80, 46, 20], 11);
  glowAt(F, ctx, 0, 5.2, 0, [60, 34, 14], 12);
  glowAt(F, ctx, 0, 2.2, -10.8, [95, 54, 24], 12);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 2 * PI;
    postAt(F, ctx, Math.sin(a) * 5.75, Math.cos(a) * 5.75, 0.6, 'pier');
  }
  wallOf(F, ctx, -8.5, -14.5, 8.5, -14.5);
}

// ===== petrol pumps, two invented brands. ctx.side: +1 when the road is to the right of l.h, else -1 =====
export const PUMP_UNITS = [
  { x: -3.6, z: -2.1, h: 1.5708 },
  { x: 3.6, z: -2.1, h: 1.5708 },
  { x: -3.6, z: 2.1, h: 1.5708 },
  { x: 3.6, z: 2.1, h: 1.5708 },
]; // x along l.h, z to its right; machines have two faces
function pump(g, l, ctx) {
  const side = l.side ?? ctx.side ?? 1,
    F = frame(g, l, ctx, 0.02, l.h + (side * PI) / 2),
    v = l.v ?? 0,
    on = l.o ?? 3,
    [tu, tw] = l.t ?? [9.9, 6.1],
    [A, B, tA] = v
      ? [[0.92, 0.55, 0.01], [0.01, 0.09, 0.4], lit(3.2, 2.1, 0.2)]
      : [[0.01, 0.08, 0.42], [0.62, 0.02, 0.02], lit(0.35, 1.1, 3.6)],
    X = 7.5,
    Z = 4.5,
    H = 5.1,
    T = 1.05; // front faces the road, u runs along it
  {
    const G = (i, j) => {
      const u = lerp(-X - 1.5, X + 1.5, i / 7),
        w = lerp(-Z - 1.8, Z + 2.2, j / 5);
      return [u, ground(F, ctx, u, w) + 0.035, w];
    };
    for (let i = 0; i < 7; i++)
      for (let j = 0; j < 5; j++)
        F.q(G(i, j + 1), G(i + 1, j + 1), G(i + 1, j), G(i, j), mul([0.17, 0.17, 0.165], (i + j) % 2 ? 1 : 0.88));
  }
  for (const [u, w] of [
    [-3.6, -2.1],
    [3.6, -2.1],
    [-3.6, 2.1],
    [3.6, 2.1],
  ]) {
    F.bx(u - 1.5, u + 1.5, -0.2, 0.2, w - 0.55, w + 0.55, [0.5, 0.49, 0.46], 'b');
    F.bx(u - 1.52, u + 1.52, 0.08, 0.17, w - 0.57, w + 0.57, v ? A : [0.75, 0.55, 0.02], 'bt');
    for (const s of [-1, 1])
      F.tube(
        [
          [u + s * 1.35, 0.2, w - 0.35, 0.045],
          [u + s * 1.35, 0.85, w - 0.35, 0.045],
          [u + s * 1.35, 0.85, w + 0.35, 0.045],
          [u + s * 1.35, 0.2, w + 0.35, 0.045],
        ],
        5,
        [0.8, 0.55, 0.02],
      );
  }
  for (const u of [-5.4, 5.4])
    for (const w of [-2.1, 2.1]) {
      F.bx(u - 0.2, u + 0.2, -0.3, H, w - 0.2, w + 0.2, [0.4, 0.4, 0.39], 'bt');
      F.bx(u - 0.24, u + 0.24, 0, 1.1, w - 0.24, w + 0.24, B, 'b');
      postAt(F, ctx, u, w, 0.35);
    }
  for (const [u, w] of [
    [-3.6, -2.1],
    [3.6, -2.1],
    [-3.6, 2.1],
    [3.6, 2.1],
  ])
    block(F, ctx, u - 1.5, u + 1.5, w - 0.55, w + 0.55);
  // canopy with banded fascia, glowing edge and white panels underneath
  F.q([-X, H, -Z], [X, H, -Z], [X, H, Z], [-X, H, Z], [0.62, 0.62, 0.6]);
  for (let i = 0; i < 5; i++)
    for (const w of [-2.9, 0, 2.9]) {
      const u = lerp(-X + 1.5, X - 1.5, i / 4);
      F.q(
        [u - 0.55, H - 0.03, w - 0.3],
        [u + 0.55, H - 0.03, w - 0.3],
        [u + 0.55, H - 0.03, w + 0.3],
        [u - 0.55, H - 0.03, w + 0.3],
        lit(4.6, 5, 5.2),
      );
    }
  for (const f of [F.at(0, H, Z), F.at(0, H, -Z, PI), F.at(X, H, 0, -PI / 2), F.at(-X, H, 0, PI / 2)]) {
    const w = f.h === F.h || Math.abs(f.h - F.h - PI) < 0.01 ? X : Z;
    f.bx(-w, w, -0.06, 0.3, -0.12, 0.06, B, 'k');
    f.bx(-w, w, 0.3, 0.42, -0.12, 0.09, WHITE, 'k');
    f.bx(-w, w, 0.42, T, -0.12, 0.06, A, 'k');
    f.f(-w, w, 0.33, 0.39, 0.1, tA);
  }
  F.q([-X, H + T - 0.1, Z], [X, H + T - 0.1, Z], [X, H + T - 0.1, -Z], [-X, H + T - 0.1, -Z], [0.3, 0.3, 0.3]);
  const name = v ? 'bh1' : 'pp1',
    ink = v ? [0.01, 0.05, 0.3] : lit(1.7, 1.75, 1.85);
  for (const f of [F.at(0, H, Z + 0.07), F.at(X + 0.07, H, 0, -PI / 2), F.at(-X - 0.07, H, 0, PI / 2)])
    f.txt(name, f.o === undefined ? 0 : 0, 0.54, 0.01, 0.56, ink);
  const badge = (f, s) => {
    f.poly(
      range(18, (i) => [Math.cos((i / 18) * 2 * PI) * s, Math.sin((i / 18) * 2 * PI) * s]),
      0,
      WHITE,
    );
    f.poly(
      range(18, (i) => [Math.cos((i / 18) * 2 * PI) * s * 0.88, Math.sin((i / 18) * 2 * PI) * s * 0.88]),
      0.015,
      v ? B : A,
    );
    f.txt(
      v ? 'bh' : 'pp',
      0,
      v ? -s * 0.3 : -s * 0.32,
      0.03,
      s * (v ? 1.35 : 1.02),
      v ? lit(2, 1.3, 0.1) : lit(1.7, 1.7, 1.8),
    );
  };
  badge(F.at(-X + 1.2, H + 0.72, Z + 0.1), 0.62);
  badge(F.at(X - 1.2, H + 0.72, Z + 0.1), 0.62);
  for (const [u, w] of [
    [-3.6, -2.1],
    [3.6, -2.1],
    [-3.6, 2.1],
    [3.6, 2.1],
  ]) {
    const p = F.P(u, 0.2, w);
    ctx.prop?.('pumpunit', p[0], p[2], F.h, 1.08, 0.5, p[1]);
  }
  // price totem by the road
  {
    const gy = ground(F, ctx, tu, tw) - 0.15,
      f = F.at(tu, gy, tw),
      rows = [
        ['petrol', 'd1'],
        ['diesel', 'd2'],
        ['power', 'd3'],
      ];
    for (const s of [0, PI]) {
      const k = F.at(tu, gy, tw, PI / 2 + s);
      k.f(-0.95, 0.95, 0.9, 6.3, 0.2, A);
      k.f(-0.95, 0.95, 4.6, 4.7, 0.21, B);
      badge(k.at(0, 5.5, 0.21), 0.66);
      rows.forEach(([a, b], i) => {
        const y = 3.55 - i * 0.92;
        k.f(-0.85, 0.85, y, y + 0.8, 0.21, [0.015, 0.016, 0.02]);
        k.txt(a, -0.78, y + 0.5, 0.22, 0.28, lit(0.7, 0.72, 0.75), { al: -1 });
        k.txt(b, 0.78, y + 0.1, 0.22, 0.48, i === 1 ? lit(0.5, 2.4, 0.6) : lit(3, 0.6, 0.15), { al: 1 });
      });
    }
    f.at(0, 0, 0, PI / 2).bx(-0.95, 0.95, 0, 6.3, -0.2, 0.2, A, 'fkb');
    f.at(0, 0, 0, PI / 2).bx(-0.8, 0.8, -0.8, 0.9, -0.18, 0.18, B, 'b');
    postAt(F, ctx, tu, tw, 0.9);
  }
  // office behind, air and PUC booth beside it
  {
    const w = -Z - 4.2;
    if (on & 1) {
      const f = F.at(-0.6, ground(F, ctx, 0, w) - 0.1, w),
        W = [0.6, 0.58, 0.52];
      const op = [
        { u: -2.2, s: 0.75, sp: 2.5, hw: 1.1, k: 'f' },
        { u: 0.6, s: 0.1, sp: 2.5, hw: 0.55, k: 'f' },
        { u: 2.5, s: 0.75, sp: 2.5, hw: 0.8, k: 'f' },
      ];
      f.wall(-3.8, 3.8, -0.8, 3.2, { op, t: W, course: 4, block: 20, joint: 0.8 });
      for (const q of op) {
        f.pane(q, -0.06, lit(0.6, 0.62, 0.58), lit(1.05, 1.1, 1.05));
        f.f(q.u - 0.03, q.u + 0.03, q.s, q.sp, -0.03, STEEL);
        f.f(q.u - q.hw, q.u + q.hw, 1.7, 1.75, -0.03, STEEL);
      }
      f.bx(-3.8, 3.8, -0.8, 3.2, -3.4, 0, W, 'fbt');
      f.bx(-4, 4, 3.2, 3.55, -3.6, 0.5, A, 'b');
      f.f(-4, 4, 3.17, 3.24, 0.51, tA);
      f.txt(name, 0, 3.26, 0.52, 0.3, v ? BLACK : WHITE);
      block(f, ctx, -3.9, 3.9, -3.5, 0.1);
    }
    if (on & 2) {
      const k = F.at(6.6, ground(F, ctx, 6.6, w) - 0.1, w + 0.8);
      k.bx(-1.1, 1.1, -0.8, 2.5, -1.8, 0, [0.7, 0.55, 0.05], 'b');
      k.f(-0.85, 0.25, 1, 1.95, 0.01, lit(1.7, 1.7, 1.5));
      k.f(0.4, 0.95, 0.05, 1.95, 0.01, [0.12, 0.13, 0.15]);
      k.bx(-1.3, 1.3, 2.5, 2.62, -2, 0.4, [0.2, 0.2, 0.22], '');
      k.bx(-1.1, 1.1, 2.05, 2.45, 0, 0.06, [0.02, 0.25, 0.08], 'k');
      k.txt('puc', 0, 2.15, 0.07, 0.34, WHITE);
      k.lathe(
        1.7,
        0.4,
        [
          [0.3, -0.3],
          [0.3, 1.2],
          [0.2, 1.35],
          [0, 1.4],
        ],
        8,
        [0.55, 0.02, 0.02],
      );
      k.bx(1.35, 3.6, 1.7, 2.15, 0.1, 0.16, [0.01, 0.12, 0.4], '');
      k.txt('hava', 2.47, 1.82, 0.17, 0.25, WHITE, { fit: 2.1 });
      for (const u of [1.45, 3.5]) k.bx(u - 0.03, u + 0.03, -0.5, 1.7, 0.1, 0.16, STEEL, 'bt');
      block(k, ctx, -1.2, 1.2, -1.9, 0.1);
    }
  }
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 2; j++)
      F.bx(
        -5.4 + i * 0.34 + 0.34,
        -5.4 + i * 0.34 + 0.6,
        0,
        0.32,
        -2.1 + j * 0.3 + 0.35,
        -2.1 + j * 0.3 + 0.6,
        [0.6, 0.02, 0.02],
      ); // fire buckets
  for (const u of [-3.7, 3.7]) glowAt(F, ctx, u, H - 0.9, 0, [70, 74, 77], 17);
  if (on & 1) glowAt(F, ctx, -1, 2.3, -Z - 2, [30, 32, 31], 9);
}

// ===== Pune Metro along the river. World frame: u = x, w = z =====
const world = (g, ctx) => new Fr(g, 0, 0, 0, PI / 2, ctx.rnd),
  pairs = (p) => range(p.length / 2, (i) => [p[i * 2], p[i * 2 + 1]]),
  MET = [0.52, 0.42, 0.25],
  deckY = (ctx, x, z) => Math.max(5.2, ctx.y(x, z) + 11.5);
const along = (P) => {
  const s = [0];
  for (let i = 1; i < P.length; i++) s.push(s[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const L = s.at(-1);
  return {
    L,
    at: (d) => {
      let i = 1;
      while (i < P.length - 1 && s[i] < d) i++;
      const k = (d - s[i - 1]) / (s[i] - s[i - 1] || 1),
        a = P[i - 1],
        b = P[i],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return { x: lerp(a[0], b[0], k), z: lerp(a[1], b[1], k), tx: (b[0] - a[0]) / l, tz: (b[1] - a[1]) / l, i, k };
    },
  };
};
function metro(g, l, ctx) {
  // l.p polyline of the middle of the two tracks, l.pier [[x, z], ...] optional, l.top height of the track at each point of l.p (tools/area/auto.mjs), or it follows the ground
  const W = world(g, ctx),
    P = pairs(l.p),
    A = along(P),
    rail = (q) => (l.top ? lerp(l.top[q.i - 1], l.top[q.i], q.k) : deckY(ctx, q.x, q.z)),
    n = Math.max(2, Math.round(A.L / 9)),
    pts = range(n + 1, (i) => {
      const q = A.at((A.L * i) / n),
        e = l.auto ? (i === n) - !i : 0; // a hand's breadth into the next piece, or a crack shows in a bend
      return [q.x + q.tx * e * 0.32, rail(q), q.z + q.tz * e * 0.32];
    }),
    C = MET;
  W.sweep(
    pts,
    [
      [-4.5, 1.1],
      [-4.25, 1.1],
      [-4.25, 0],
      [4.25, 0],
      [4.25, 1.1],
      [4.5, 1.1],
      [4.5, -0.25],
      [2.3, -0.5],
      [1.7, -2.1],
      [-1.7, -2.1],
      [-2.3, -0.5],
      [-4.5, -0.25],
    ],
    [C, C, mul(C, 0.5), C, C, C, C, mul(C, 0.6), mul(C, 0.5), mul(C, 0.6), C, C],
    true,
  );
  for (const s of [-1, 1]) {
    W.sweep(
      pts,
      [
        [s * 4.53 - 0.02, 0.62],
        [s * 4.53 + 0.02, 0.62],
        [s * 4.53 + 0.02, 0.5],
        [s * 4.53 - 0.02, 0.5],
      ],
      lit(0.5, 1.5, 4.2),
      true,
    );
    W.sweep(
      pts,
      [
        [s * 2.1 - 0.75, 0.16],
        [s * 2.1 - 0.68, 0.16],
      ],
      STEEL,
    );
    W.sweep(
      pts,
      [
        [s * 2.1 + 0.68, 0.16],
        [s * 2.1 + 0.75, 0.16],
      ],
      STEEL,
    );
  }
  const piers =
    l.pier ??
    range(Math.max(1, Math.round(A.L / 28)), (i, m = Math.max(1, Math.round(A.L / 28))) => {
      const q = A.at((A.L * (i + 0.5)) / m);
      return [q.x, q.z];
    });
  for (const [x, z] of piers) {
    let q = null;
    for (let d = 0; d <= A.L; d += 2) {
      const c = A.at(d),
        e = Math.hypot(c.x - x, c.z - z);
      if (!q || e < q.e) q = { ...c, e };
    }
    const y0 = ctx.y(x, z),
      y1 = (l.top ? rail(q) : deckY(ctx, x, z)) - 2.1,
      f = new Fr(g, x, y0, z, Math.atan2(q.tz, q.tx), ctx.rnd),
      h = y1 - y0,
      // where the map leaves no room for a divider, the pillar stands on the footpath and an arm reaches under the track
      off = l.auto && q.e > 2.2 ? (q.x - x) * f.U[0] + (q.z - z) * f.U[1] : 0;
    f.lathe(
      0,
      0,
      [
        [1.05, -1.5],
        [1.05, 2.4],
        [1.05, 2.4],
        [1.0, h - 2.2],
      ],
      12,
      [BLACK, C, C],
    );
    if (off) {
      const s = Math.sign(off),
        ends = [
          [-s * 1.1, 2.3],
          [off + s * 1.9, 1],
        ].sort((a, b) => a[0] - b[0]),
        [[u0, d0], [u1, d1]] = ends;
      f.q([u0, h - d0, 0.95], [u1, h - d1, 0.95], [u1, h, 0.95], [u0, h, 0.95], C);
      f.q([u1, h - d1, -0.95], [u0, h - d0, -0.95], [u0, h, -0.95], [u1, h, -0.95], C);
      f.q([u0, h - d0, -0.95], [u0, h - d0, 0.95], [u0, h, 0.95], [u0, h, -0.95], C);
      f.q([u1, h - d1, 0.95], [u1, h - d1, -0.95], [u1, h, -0.95], [u1, h, 0.95], C);
      f.q([u0, h - d0, -0.95], [u1, h - d1, -0.95], [u1, h - d1, 0.95], [u0, h - d0, 0.95], mul(C, 0.7));
      f.q([u0, h, 0.95], [u1, h, 0.95], [u1, h, -0.95], [u0, h, -0.95], C);
    } else {
      f.q([-1, h - 2.2, 0.95], [1, h - 2.2, 0.95], [2.1, h, 0.95], [-2.1, h, 0.95], C);
      f.q([1, h - 2.2, -0.95], [-1, h - 2.2, -0.95], [-2.1, h, -0.95], [2.1, h, -0.95], C);
    }
    for (const s of off ? [] : [-1, 1]) {
      const a = [
        [s * 1, h - 2.2, 0.95],
        [s * 1, h - 2.2, -0.95],
        [s * 2.1, h, -0.95],
        [s * 2.1, h, 0.95],
      ];
      f.q(...(s > 0 ? a : [a[1], a[0], a[3], a[2]]), C);
    }
    f.tube(
      [
        [off - 4.2, h + 2.4, 0, 0.09],
        [off - 4.2, h + 8.2, 0, 0.08],
        [off - 3.6, h + 8.9, 0, 0.06],
        [off - 1.9, h + 9, 0, 0.05],
      ],
      5,
      STEEL,
    );
    f.tube(
      [
        [off + 4.2, h + 2.4, 0, 0.09],
        [off + 4.2, h + 8.2, 0, 0.08],
        [off + 3.6, h + 8.9, 0, 0.06],
        [off + 1.9, h + 9, 0, 0.05],
      ],
      5,
      STEEL,
    );
    ctx.collide.post(x, z, 1.15, 'pier');
  }
  for (const s of [-2.1, 2.1])
    W.sweep(
      pts.map((p) => [p[0], p[1] + 6.1, p[2]]),
      [
        [s - 0.02, 0],
        [s + 0.02, 0],
      ],
      BLACK,
    );
}
function station(g, l, ctx) {
  if (l.auto) return stationPlain(g, l, ctx); // built from map data: the usual roof, in h.js
  // silver tube with the scarlet Mavala pagdi wrapped round its middle; l.h along the track, l.n = letters
  const d = deckY(ctx, l.x, l.z),
    F = new Fr(g, l.x, d, l.z, l.h - PI / 2, ctx.rnd),
    gy = ctx.y(l.x, l.z) - d,
    half1 = [
      [12, -7.6],
      [13.3, -4],
      [13.9, 0],
      [13.3, 4.4],
      [10.8, 8.4],
      [6, 10.8],
      [0, 11.6],
    ],
    prof = [
      ...half1
        .map(([w, v]) => [-w, v])
        .reverse()
        .slice(0, 0),
      ...half1.map(([w, v]) => [w, v]),
      ...half1
        .slice(0, -1)
        .reverse()
        .map(([w, v]) => [-w, v]),
    ],
    m = prof.length - 1,
    wAt = (v) => {
      for (let i = 0; i < 6; i++)
        if (v <= half1[i + 1][1])
          return lerp(half1[i][0], half1[i + 1][0], (v - half1[i][1]) / (half1[i + 1][1] - half1[i][1]));
      return 0;
    }; // u runs along the track
  const flare = (u) => 1 + 0.06 * Math.max(0, (Math.abs(u) - 30) / 36) ** 2,
    N = 27,
    S = [0.42, 0.44, 0.47];
  for (const s of [-1, 1])
    for (let i = 0; i < N; i++) {
      const a = s * lerp(12, 66, i / N),
        b = s * lerp(12, 66, (i + 1) / N),
        [u0, u1] = s > 0 ? [a, b] : [b, a];
      for (let k = 0; k < m; k++) {
        const [w0, v0] = prof[k],
          [w1, v1] = prof[k + 1],
          P = (u, w, v) => [u, v * (v > 0 ? flare(u) : 1), w],
          sh = (0.12 + 0.5 * Math.max(0, 1 - (Math.min(v0, v1) + 8) / 13)) * (i % 2 ? 0.8 : 1),
          c = [GLOW + 0.62 * sh, GLOW + 0.74 * sh, GLOW + 0.95 * sh];
        F.q(
          P(u0, w0, v0),
          P(u1, w0, v0),
          P(u1, w1, v1),
          P(u0, w1, v1),
          Math.min(v0, v1) > 3 ? mul(S, i % 2 ? 0.75 : 1) : c,
        );
      }
    }
  // louvred slits with the platform lights behind, perforated darker triangles at the ends
  for (const s of [-1, 1])
    for (const z of [-1, 1]) {
      for (const [v0, v1, a, b, c] of [
        [1.2, 2.5, 20, 62, lit(3.2, 2.9, 2.2)],
        [-5.3, -4.3, 24, 50, lit(2.4, 2.1, 1.5)],
      ])
        for (let i = 0; i < 9; i++) {
          const p = lerp(a, b, i / 9),
            q = lerp(a, b, (i + 0.86) / 9),
            P = (u, v) => [s * u, v, z * (wAt(v) + 0.09)],
            o = [P(p, v0), P(q, v0), P(q, v1), P(p + (i ? 0 : 1.6), v1)];
          F.q(...(s * z > 0 ? o : [o[1], o[0], o[3], o[2]]), c);
          for (const v of [0.33, 0.66]) {
            const w = lerp(v0, v1, v),
              O = [P(p, w), P(q, w), P(q, w + 0.12), P(p, w + 0.12)].map((e) => [e[0], e[1], e[2] + z * 0.03]);
            F.q(...(s * z > 0 ? O : [O[1], O[0], O[3], O[2]]), S);
          }
        }
      const T = [
        [s * 44, -7.5],
        [s * 66, -7.5],
        [s * 66, 0.4],
      ].map(([u, v]) => [u, v, z * (wAt(v) + 0.12)]);
      s * z > 0 ? F.tri(...T, [0.13, 0.14, 0.155]) : F.tri(T[1], T[0], T[2], [0.13, 0.14, 0.155]);
    }
  // the pagdi
  const M = 26;
  for (let i = 0; i < M; i++)
    for (let k = 0; k < m; k++) {
      const P = (i, k) => {
          const [w, v] = prof[k],
            h = Math.max(0, (v + 7.6) / 19.2),
            s = (i / M) * 2 - 1,
            len = lerp(12, 35, h ** 0.85),
            sw = 1.05 + 0.05 * s * s;
          return [
            s * len,
            v * (v > 0 ? 1 : 1.03) + (v > 4 ? s * s * 3.2 * ((v - 4) / 7.6) - 0.3 : 0) + (v > 0 ? 0.6 : -0.3),
            w * sw + Math.sign(w) * 0.5,
          ];
        },
        v = prof[k][1],
        u = Math.max(0, 1 - (Math.min(v, prof[k + 1][1]) + 8) / 17),
        q = (0.1 + 0.95 * u) * (i % 2 ? 0.78 : 1);
      F.q(P(i, k), P(i + 1, k), P(i + 1, k + 1), P(i, k + 1), [GLOW + 1.35 * q, GLOW + 0.045 * q, GLOW + 0.085 * q]);
    }
  // open ends: ribs, platforms, screens, lights
  for (const s of [-1, 1]) {
    const u = s * 66;
    F.tube(
      prof.map(([w, v]) => [u, v * (v > 0 ? flare(u) : 1), w, 0.32]),
      5,
      [0.6, 0.6, 0.58],
    );
    F.tube(
      prof.map(([w, v]) => [u - s * 2.4, v * 0.96, w * 0.96, 0.16]),
      4,
      STEEL,
    );
    for (const w of [-9, 9]) F.bx(u - 0.25, u + 0.25, -7, 8, w - 0.25, w + 0.25, S);
    for (let i = 1; i < 6; i++) {
      const f = u - s * i * 4.4;
      F.bx(f - 0.1, f + 0.1, 8, 8.35, -10, 10, STEEL, '');
    }
  }
  for (const w of [-1, 1]) {
    F.bx(-68, 68, -0.6, 0.9, w > 0 ? 4.7 : -12.8, w > 0 ? 12.8 : -4.7, CONC, '');
    F.bx(-64, 64, 4.4, 4.5, w * 8 - 0.12, w * 8 + 0.12, COOL, '');
    F.bx(-60, 60, 0.9, 3.4, w * 12.2 - 0.05, w * 12.2 + 0.05, lit(0.7, 0.66, 0.52), 'tb');
  }
  F.bx(-67, 67, -7.4, -6.9, -12, 12, CONC, '');
  F.bx(-66, 66, -1.6, -1.5, -5, 5, COOL, 't');
  for (const z of [-1, 1]) {
    const f = z > 0 ? F : F.at(0, 0, 0, PI),
      t = l.n ?? 'mdek';
    for (const c of [-41]) {
      const w = wAt(-2) + 0.22;
      f.txt(t, c, -1.5, w, 2.1, lit(2.2, 1.7, 2.5), { fit: 24 });
      f.txt(t + 'E', c, -3.1, w, 1.35, lit(1.7, 1.3, 2.1), { fit: 24 });
    }
  }
  if (l.legs)
    for (const u of l.legs) {
      F.bx(u - 1, u + 1, gy - 1.5, -8.6, -1, 1, MET, 'tb');
      F.bx(u - 1.04, u + 1.04, gy - 1.5, gy + 2.4, -1.04, 1.04, BLACK, 'tb');
      F.bx(u - 0.9, u + 0.9, -8.6, -7.4, -11, 11, MET, 't');
      postAt(F, ctx, u, 0, 1.15, 'pier');
    }
  else
    for (let u = -60; u <= 60; u += 15)
      for (const w of [-9.5, 9.5]) {
        F.bx(u - 0.8, u + 0.8, gy - 1.5, -7.4, w - 0.6, w + 0.6, MET, 'tb');
        F.bx(u - 0.84, u + 0.84, gy - 1.5, gy + 2.4, w - 0.64, w + 0.64, BLACK, 'tb');
        postAt(F, ctx, u, w, 1.1, 'pier');
      }
}

// ===== brown covered skywalk. l.p path (world), l.v deck height above the road, l.st = [[x, z], ...] foot of each stair, l.pier; or l.x, l.z, l.h and l.w for a straight crossing =====
function skywalk(g, l, ctx) {
  const W = world(g, ctx),
    hd = l.v ?? 5.75,
    P = l.p
      ? pairs(l.p)
      : (() => {
          const w = l.w ?? 16,
            c = [-Math.sin(l.h), Math.cos(l.h)];
          return [
            [l.x - c[0] * w, l.z - c[1] * w],
            [l.x + c[0] * w, l.z + c[1] * w],
          ];
        })(),
    A = along(P),
    top = Math.max(
      ...range(12, (i) => {
        const q = A.at((A.L * i) / 11);
        return ctx.y(q.x, q.z);
      }),
    ),
    Y = l.y0 ?? top + hd,
    pts = P.map(([x, z]) => [x, Y, z]),
    RED = [0.3, 0.09, 0.06];
  const sec = (a, b, v0, v1) => [
    [a, v1],
    [b, v1],
    [b, v0],
    [a, v0],
  ];
  W.sweep(pts, sec(-1.5, 1.5, -0.22, 0.22), [0.2, 0.19, 0.18], true);
  W.sweep(pts, sec(-1.95, 1.95, 2.9, 3.1), BROWN, true);
  for (const s of [-1, 1]) {
    W.sweep(pts, sec(s * 1.9 - 0.06, s * 1.9 + 0.06, 2.62, 3.12), BROWN, true);
    W.sweep(pts, sec(s * 1.5 - 0.1, s * 1.5 + 0.1, -0.3, 0.3), RED, true);
    W.sweep(pts, sec(s * 1.5 - 0.03, s * 1.5 + 0.03, 1.17, 1.23), STEEL, true);
    W.sweep(pts, sec(s * 1.5 - 0.03, s * 1.5 + 0.03, 0.47, 0.53), STEEL, true);
  }
  for (let i = 0; i + 1 < P.length; i++) {
    const [a, b] = [P[i], P[i + 1]],
      L = Math.hypot(b[0] - a[0], b[1] - a[1]),
      f = new Fr(g, a[0], Y, a[1], Math.atan2(b[1] - a[1], b[0] - a[0]) + PI / 2, ctx.rnd),
      n = Math.max(1, Math.round(L / 1.6));
    for (let j = 0; j <= n; j++)
      for (const s of [-1, 1])
        f.bx((L * j) / n - 0.13, (L * j) / n + 0.13, 0.2, 2.95, s * 1.5 - 0.09, s * 1.5 + 0.09, BROWN, 'bt');
    const m = Math.round(L / 0.32);
    for (let j = 0; j < m; j++)
      for (const s of [-1, 1]) {
        const u = (L * (j + 0.5)) / m;
        f.f(u - 0.016, u + 0.016, 0.25, 1.2, s * 1.5, STEEL);
      }
    for (let u = 1.6; u < L; u += 3.2) f.bx(u - 0.5, u + 0.5, 2.8, 2.86, -0.06, 0.06, lit(6, 6.5, 7), 't');
  }
  const pier =
    l.pier ??
    [0.12, 0.88].map((k) => {
      const q = A.at(A.L * k);
      return [q.x, q.z];
    });
  for (const [x, z] of pier) {
    let q = null;
    for (let d = 0; d <= A.L; d += 1) {
      const c = A.at(d),
        e = Math.hypot(c.x - x, c.z - z);
      if (!q || e < q.e) q = { ...c, e };
    }
    const y0 = ctx.y(x, z),
      f = new Fr(g, x, y0, z, Math.atan2(q.tz, q.tx), ctx.rnd),
      h = Y - y0;
    f.lathe(
      0,
      0,
      [
        [0.55, -0.6],
        [0.5, h - 0.85],
      ],
      12,
      CREAM,
    );
    {
      const o = (q.x - x) * f.U[0] + (q.z - z) * f.U[1];
      f.bx(Math.min(-0.7, o - 1.55), Math.max(0.7, o + 1.55), h - 0.88, h - 0.2, -0.75, 0.75, CREAM, '');
    }
    ctx.collide.post(x, z, 0.62, 'pier');
  }
  // covered stair flights with a landing half way
  (l.st ?? []).forEach(([x, z, e], i) => {
    const E =
        e === 0
          ? P[0]
          : e === 1
            ? P.at(-1)
            : Math.hypot(x - P[0][0], z - P[0][1]) < Math.hypot(x - P.at(-1)[0], z - P.at(-1)[1])
              ? P[0]
              : P.at(-1),
      L = Math.hypot(E[0] - x, E[1] - z),
      y0 = ctx.y(x, z) + 0.12,
      H = Y + 0.22 - y0,
      f = new Fr(g, x, y0, z, Math.atan2(E[1] - z, E[0] - x) + PI / 2, ctx.rnd),
      n = 26,
      w = 1.15,
      ld = 0.09,
      vv = (k) =>
        (k < 0.5 - ld / 2
          ? (k / (0.5 - ld / 2)) * 0.5
          : k < 0.5 + ld / 2
            ? 0.5
            : 0.5 + ((k - 0.5 - ld / 2) / (0.5 - ld / 2)) * 0.5) * H;
    for (let j = 0; j < n; j++) {
      const a = (L * j) / n,
        b = (L * (j + 1)) / n,
        v = vv((j + 1) / n),
        p = vv(j / n);
      f.q([a, p, w], [a, p, -w], [a, v, -w], [a, v, w], [0.3, 0.29, 0.27]);
      f.q([a, v, w], [b, v, w], [b, v, -w], [a, v, -w], [0.42, 0.4, 0.37]);
    }
    const pr = [0, 0.5 - ld / 2, 0.5 + ld / 2, 1];
    for (let j = 0; j < 3; j++) {
      const a = [L * pr[j], vv(pr[j])],
        b = [L * pr[j + 1], vv(pr[j + 1])];
      for (const s of [-1, 1]) {
        f.bar([a[0], a[1] - 0.45], [b[0], b[1] - 0.45], 0.55, s * w - 0.07, s * w + 0.07, [0.5, 0.42, 0.28], false);
        f.bar([a[0], a[1] + 1], [b[0], b[1] + 1], 0.07, s * w - 0.03, s * w + 0.03, STEEL, false);
        f.bar([a[0], a[1] + 0.55], [b[0], b[1] + 0.55], 0.04, s * w - 0.02, s * w + 0.02, STEEL, false);
      }
      f.bar([a[0], a[1] + 2.7], [b[0], b[1] + 2.7], 0.12, -w - 0.25, w + 0.25, BROWN);
    }
    f.q([0, -0.3, -w], [L, H - 0.45, -w], [L, H - 0.45, w], [0, -0.3, w], [0.3, 0.27, 0.2]);
    for (let j = 0; j <= 6; j++) {
      const k = j / 6;
      for (const s of [-1, 1])
        f.bx(L * k - 0.05, L * k + 0.05, vv(k) - 0.1, vv(k) + 2.75, s * w - 0.05, s * w + 0.05, BROWN, 'bt');
      if (j % 2) f.bx(L * k - 0.4, L * k + 0.4, vv(k) + 2.6, vv(k) + 2.66, -0.05, 0.05, lit(5, 5.5, 6), 't');
    }
    f.bx(L * 0.5 - 0.3, L * 0.5 + 0.3, -0.8, H * 0.5 - 0.45, -0.8, 0.8, CREAM, 'bt');
    wallOf(f, ctx, 0, -w, L, -w);
    wallOf(f, ctx, 0, w, L, w);
  });
  if (l.n) {
    const q = A.at(A.L * 0.5),
      f = new Fr(g, q.x, Y, q.z, Math.atan2(q.tz, q.tx) + PI / 2, ctx.rnd);
    for (const k of [f, f.at(0, 0, 0, PI)]) {
      k.bx(-4, 4, -0.36, 0.36, 1.62, 1.68, [0.12, 0.02, 0.16], '');
      k.txt(l.n, -1.9, -0.12, 1.7, 0.5, lit(1.9, 1.7, 2.1), { fit: 3.7 });
      k.txt(l.n + 'E', 2, -0.1, 1.7, 0.36, lit(1.6, 1.4, 1.8), { fit: 3.7 });
    }
  }
  const c = A.at(A.L * (l.at ?? 0.5));
  for (const s of l.p ? [-9, 9] : [-3.6, 3.6]) ctx.light(c.x + c.tx * s, Y + 2.2, c.z + c.tz * s, [54, 56, 60], 14);
}

// ===== Deccan bus stand: concrete slab over the lanes, offices above, hoarding on the roof. l.p footprint, first edge = long side to JM Road =====
function busstand(g, l, ctx) {
  const P = l.p ? pairs(l.p) : null,
    L = P ? Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]) : (l.w ?? 46),
    D = P ? Math.hypot(P[2][0] - P[1][0], P[2][1] - P[1][1]) : (l.d ?? 16),
    h = P ? Math.atan2(P[1][0] - P[0][0], -(P[1][1] - P[0][1])) : l.h,
    c = P ? [(P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2] : [l.x, l.z],
    h2 = P && Math.cos(h) * (l.x - c[0]) + Math.sin(h) * (l.z - c[1]) > 0 ? h + PI : h,
    y0 = Math.max(ctx.y(...c), ctx.y(l.x, l.z)),
    F = new Fr(g, c[0], y0, c[1], h2, ctx.rnd),
    X = L / 2,
    R = l.rows ?? range(6, (i) => lerp(-L / 2 + 0.6, L / 2 - 0.6, i / 5)),
    n = R.length - 1,
    H = 4.9,
    C = [0.42, 0.38, 0.32],
    stain = (u0, u1, v0, v1, w) => {
      const m = Math.round((u1 - u0) / 1.6);
      for (let i = 0; i < m; i++) {
        const k = 0.7 + ctx.rnd() * 0.5;
        F.f(lerp(u0, u1, i / m), lerp(u0, u1, (i + 1) / m), v0, v1, w, mul(C, k), mul(C, k * (0.45 + ctx.rnd() * 0.4)));
      }
    };
  F.bx(-X, X, H, H + 1.7, -D, 0, C, 'f');
  stain(-X, X, H, H + 1.7, 0);
  for (let i = 0; i <= n; i++) {
    const u = R[i];
    for (const w of [-0.7, -D * 0.5, -D + 0.7]) {
      F.bx(u - 0.32, u + 0.32, -1.5, H, w - 0.32, w + 0.32, mul(C, 0.9), 'bt');
      const gw = ground(F, ctx, u, w) - 0.15;
      F.bx(
        u - 0.34,
        u + 0.34,
        gw - 0.3,
        gw + 1.1,
        w - 0.34,
        w + 0.34,
        i % 2 ? [0.42, 0.05, 0.04] : [0.75, 0.55, 0.03],
        'bt',
      );
      postAt(F, ctx, u, w, 0.45, 'pier');
    }
    const e = Math.max(...[-1.6, -D / 2, -D + 1.6].map((w) => ground(F, ctx, u, w))) - 0.13;
    F.bx(u - 0.75, u + 0.75, e - 1, e + 0.22, -D + 1.6, -1.6, [0.34, 0.31, 0.28], 'b');
    for (const s of [-1, 1]) {
      const f = F.at(u + s * 0.68, e + 0.22, -D / 2, s > 0 ? -PI / 2 : PI / 2);
      f.rail(-D * 0.36, -0.6, 0, 0.95, 0, STEEL, 0.45, 0.04);
      f.rail(0.6, D * 0.36, 0, 0.95, 0, STEEL, 0.45, 0.04);
    }
    for (const w of [-D * 0.3, -D * 0.7]) {
      F.bx(u - 0.22, u + 0.22, e + 0.62, e + 0.68, w - 1.6, w + 1.6, [0.45, 0.06, 0.05], '');
    }
    wallOf(F, ctx, u, -1.6, u, -D + 1.6);
    if (i < n) {
      const m = (u + R[i + 1]) / 2;
      for (const w of [-2.2, -D * 0.5, -D + 2.2])
        F.bx(m - 0.9, m + 0.9, H - 0.1, H - 0.04, w - 0.06, w + 0.06, COOL, 't');
      F.bx(m - 1.9, m + 1.9, H - 0.95, H - 0.1, -0.35, -0.25, [0.02, 0.05, 0.16], '');
      F.txt('bays', m, H - 0.62, -0.23, 0.36, lit(2.2, 1.05, 0.1), { fit: 3.4 });
    }
  }
  F.bx(-X, -X + 11, H + 0.1, H + 1.6, 0.02, 0.14, [0.02, 0.16, 0.1], 'k');
  F.txt('bus', -X + 5.5, H + 0.62, 0.16, 1.15, lit(1.9, 1.9, 1.7), { fit: 10 });
  F.q(
    [-X, H - 0.02, -D],
    [X, H - 0.02, -D],
    [X, H - 0.02, 0],
    [-X, H - 0.02, 0],
    [0.4, 0.37, 0.32],
    undefined,
    [0, -1, 0],
  );
  // offices over the far half: white bands and strip windows
  const a = X * 0.05,
    b = X,
    z = -D * 0.12;
  for (let k = 0; k < 4; k++) {
    const v = H + 1.7 + k * 3.2;
    F.bx(a, b, v, v + 1.35, -D, z, WHITE, 'b');
    F.bx(a, b, v + 1.35, v + 3.2, -D, z - 0.25, DARK, 'btf');
    const m = 13;
    for (let i = 0; i < m; i++) {
      const u0 = lerp(a, b, i / m),
        u1 = lerp(a, b, (i + 1) / m),
        on = ctx.rnd();
      F.f(
        u0 + 0.05,
        u1 - 0.05,
        v + 1.35,
        v + 3.2,
        z - 0.25,
        on < 0.22 ? lit(1.4, 1.5, 1.4) : on < 0.3 ? ROOM : [0.05, 0.055, 0.06],
      );
    }
  }
  F.bx(a - 0.2, b + 0.2, H + 14.5, H + 15.4, -D, z + 0.2, WHITE, '');
  {
    const w = -D * 0.3,
      u0 = -X + 2,
      u1 = a - 2;
    for (let i = 0; i <= 3; i++) {
      const u = lerp(u0, u1, i / 3);
      F.bx(u - 0.08, u + 0.08, H + 1.7, H + 9.4, w - 0.3, w - 0.14, STEEL);
      F.tube(
        [
          [u, H + 8, w - 0.3, 0.05],
          [u, H + 1.7, w - 2.6, 0.05],
        ],
        4,
        STEEL,
      );
    }
    F.f(u0, u1, H + 3.2, H + 9.2, w - 0.02, [0.06, 0.14, 0.09]);
    const q = F.P((u0 + u1) / 2, H + 6.2, w + 0.02);
    ctx.board?.('hoarding1', ...q, Math.min(u1 - u0, 12), 6, F.h);
    for (const u of [0.25, 0.75])
      F.bx(lerp(u0, u1, u) - 0.3, lerp(u0, u1, u) + 0.3, H + 2.9, H + 3.05, w + 0.9, w + 1.2, lit(9, 8.4, 7), '');
  }
  glowAt(F, ctx, -X * 0.5, H - 0.6, -D * 0.4, [130, 142, 150], 15);
  glowAt(F, ctx, X * 0.5, H - 0.6, -D * 0.4, [130, 142, 150], 15);
}

// ===== small ones =====
function chowk(g, l, ctx) {
  // Kalakar Katta at Goodluck Chowk: stepped stone seat, letters, old lamp, plants
  const F = frame(g, l, ctx, l.dy ?? 0.02),
    R = l.r ?? 3,
    S = [0.24, 0.22, 0.2];
  for (let i = 0; i < 16; i++) {
    const a0 = (i / 16) * 2 * PI,
      a1 = ((i + 1) / 16) * 2 * PI,
      p = (a, r, v) => [Math.sin(a) * r, v, Math.cos(a) * r],
      c = i % 2 ? BLACK : [0.85, 0.6, 0.03];
    F.q(p(a0, R, -0.3), p(a1, R, -0.3), p(a1, R, 0.3), p(a0, R, 0.3), c);
    F.q(p(a0, R, 0.3), p(a1, R, 0.3), p(a1, R - 0.3, 0.3), p(a0, R - 0.3, 0.3), c);
  }
  F.lathe(
    0,
    0,
    [
      [R - 0.3, 0.3],
      [R - 0.3, 0.26],
      [0, 0.26],
    ],
    16,
    [0.07, 0.1, 0.04],
  );
  const k = R / 3;
  F.bx(-1.7 * k, 1.7 * k, 0.2, 0.62, -0.9 * k, 0.9 * k, S);
  F.bx(-1.4 * k, 1.4 * k, 0.62, 1.0, -0.9 * k, 0.35 * k, mul(S, 1.2));
  F.bx(-1.6 * k, 1.6 * k, 1.0, 1.95, -0.9 * k, -0.6 * k, [0.4, 0.07, 0.05]);
  F.bx(-1.68 * k, 1.68 * k, 1.95, 2.05, -0.95 * k, -0.55 * k, mul(S, 1.6), '');
  F.txt('katta', 0, 1.34, -0.59 * k, 0.62, lit(1.9, 1.35, 0.55), { fit: 2.9 * k });
  F.at(0, 0, -0.91 * k, PI).txt('good', 0, 1.34, 0, 0.62, lit(1.9, 1.35, 0.55), { fit: 2.9 * k });
  for (let i = 0; i < 9; i++) {
    const a = 1.9 + (i / 8) * 2.5,
      r = R * 0.72,
      u = Math.sin(a) * r,
      w = Math.cos(a) * r;
    for (let j = 0; j < 5; j++) {
      const b = j * 1.26 + i,
        q = 0.35 + ctx.rnd() * 0.2;
      F.tri(
        [u - 0.05, 0.26, w],
        [u + 0.05, 0.26, w],
        [u + Math.sin(b) * q, 0.75 + ctx.rnd() * 0.35, w + Math.cos(b) * q],
        mul(GREEN, 1 + ctx.rnd() * 1.4),
      );
    }
  }
  F.lathe(
    1.95 * k,
    -0.5,
    [
      [0.18, 0.2],
      [0.12, 0.8],
      [0.06, 0.95],
      [0.05, 3.7],
      [0.1, 3.75],
    ],
    7,
    BLACK,
  );
  F.tube(
    [
      [1.35 * k, 3.6, -0.5, 0.03],
      [1.95 * k, 3.45, -0.5, 0.035],
      [2.55 * k, 3.6, -0.5, 0.03],
    ],
    4,
    BLACK,
  );
  for (const u of [1.35 * k, 1.95 * k, 2.55 * k]) {
    const v = u === 1.95 * k ? 3.8 : 3.6;
    F.lathe(
      u,
      -0.5,
      [
        [0.09, v],
        [0.18, v + 0.3],
      ],
      6,
      lit(6.5, 4.6, 2.4),
    );
    F.lathe(
      u,
      -0.5,
      [
        [0.21, v + 0.3],
        [0.04, v + 0.45],
        [0, v + 0.55],
      ],
      6,
      BLACK,
    );
  }
  glowAt(F, ctx, 1.4 * k, 3.4, 2.4, [84, 55, 29], 14);
  postAt(F, ctx, 0, 0, R, 'island');
}
function wada(g, l, ctx) {
  // old Peth townhouse front: stone foot, studded door, carved timber balcony, clay tiles. l.w width
  const F = frame(g, l, ctx, 0.12),
    X = (l.w ?? 11) / 2,
    D = l.d ?? 7,
    W = [0.6, 0.47, 0.32],
    T = [0.13, 0.055, 0.03],
    T2 = [0.2, 0.09, 0.045],
    H1 = 3.5,
    H2 = 6.5,
    dr = { u: 0, s: 0.25, sp: 2.35, hw: 0.85, k: 's' },
    lo = [-X * 0.66, X * 0.66].map((u) => ({ u, s: 1.2, sp: 2.3, hw: 0.5, k: 'p', pt: 0.7 })),
    up = range(5, (i) => ({
      u: lerp(-X * 0.78, X * 0.78, i / 4),
      s: H1 + 0.85,
      sp: H1 + 1.95,
      hw: 0.5,
      k: 'p',
      pt: 0.75,
    }));
  F.wall(-X, X, -1, 1, { op: [dr], t: BASALT, course: 0.4, block: 0.9 });
  F.wall(-X, X, 1, H2, { op: [dr, ...lo, ...up], t: W, course: 3, block: 20, vary: 0.05, joint: 0.8 });
  for (const s of [-1, 1])
    F.at(s * X, 0, -D / 2, s < 0 ? PI / 2 : -PI / 2).wall(-D / 2, D / 2, -1, H2, {
      t: W,
      course: 3,
      block: 20,
      joint: 0.75,
    });
  F.at(0, 0, -D, PI).wall(-X, X, -1, H2, { t: W, course: 3, block: 20 });
  for (const q of [...lo, ...up]) {
    F.win(q, { glass: ctx.rnd() < 0.7 ? WARM : DARK, frame: T, stone: T2, ring: 0.16, bars: 2, d: 0.2 });
    for (let i = -2; i <= 2; i++) F.f(q.u + i * 0.18 - 0.012, q.u + i * 0.18 + 0.012, q.s, q.sp, -0.1, T);
  }
  F.reveal(dr, 0.35, T2);
  F.pane(dr, -0.35, T, T2);
  F.band(dr, 0.28, 0, 0.12, T2, T, 6, 2.1);
  for (const s of [-1, 1])
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 3; j++) F.spark(s * (0.16 + j * 0.26), 0.55 + i * 0.4, -0.32, 0.035, GOLD);
  F.f(-0.02, 0.02, 0.25, 2.5, -0.33, BLACK);
  F.f(0.14, 0.72, 0.35, 1.75, -0.335, mul(T, 0.7));
  F.steps(-1.2, 1.2, -0.5, 0.25, 0, 0.75, 3, BASALT);
  F.bx(-X, X, H1, H1 + 0.2, -0.1, 0.95, T2, '');
  for (let i = 0; i <= 8; i++) {
    const u = lerp(-X + 0.15, X - 0.15, i / 8);
    F.bx(u - 0.08, u + 0.08, H1 + 0.2, H2 - 0.35, 0.7, 0.86, T, 'bt');
    F.tube(
      [
        [u, H1 - 0.8, 0.05, 0.05],
        [u, H1 - 0.45, 0.32, 0.09],
        [u, H1 - 0.02, 0.85, 0.07],
      ],
      5,
      T,
    );
    if (i % 2 === 0) F.bx(u - 0.12, u + 0.12, 0.1, H1, 0, 0.16, T, 'k');
    if (i < 8) {
      const v = lerp(-X + 0.15, X - 0.15, (i + 1) / 8),
        m = (u + v) / 2;
      F.rail(u + 0.08, v - 0.08, H1 + 0.2, 0.8, 0.78, T2, 0.13, 0.07);
      const q = { u: m, s: H1 + 2.1, sp: H1 + 2.1, hw: (v - u) / 2 - 0.08, k: 'p', pt: 0.6 };
      F.wall(u + 0.08, v - 0.08, H1 + 2.1, H2 - 0.35, { op: [q], t: T2, w: 0.78, course: 1, block: 9, vary: 0 });
    }
  }
  F.bx(-X, X, H2 - 0.35, H2 - 0.15, 0.62, 0.92, T, '');
  F.tiles(
    [-X - 0.4, H2 - 0.45, 1.5],
    [X + 0.4, H2 - 0.45, 1.5],
    [X + 0.4, H2 + 1.9, -D * 0.45],
    [-X - 0.4, H2 + 1.9, -D * 0.45],
    10,
  );
  F.tiles(
    [X + 0.4, H2 - 0.45, -D - 0.6],
    [-X - 0.4, H2 - 0.45, -D - 0.6],
    [-X - 0.4, H2 + 1.9, -D * 0.45],
    [X + 0.4, H2 + 1.9, -D * 0.45],
    8,
  );
  for (const s of [-1, 1]) {
    const a = [s * X, H2, 0],
      b = [s * X, H2, -D],
      c = [s * X, H2 + 1.85, -D * 0.45];
    s > 0 ? F.tri(a, b, c, W) : F.tri(b, a, c, W);
  }
  F.string(
    [
      [-0.95, 2.95, 0.16],
      [0, 2.95, 0.16],
      [0.95, 2.95, 0.16],
    ],
    0.13,
    0.12,
    [0.95, 0.35, 0.01],
    0.06,
  );
  F.string(
    [
      [-X, H2 - 0.5, 1.5],
      [0, H2 - 0.5, 1.5],
      [X, H2 - 0.5, 1.5],
    ],
    0.4,
    0.12,
  );
  for (const s of [-1, 1]) {
    F.bx(s * 1.35 - 0.12, s * 1.35 + 0.12, 1.3, 1.65, 0, 0.2, T, 'k');
    F.spark(s * 1.35, 1.75, 0.12, 0.06, DIYA);
  }
  F.flag(X - 0.4, 0.4, H2, 3.4, 0.7);
  glowAt(F, ctx, 0, 2.4, 3.2, [84, 52, 26], 12);
  block(F, ctx, -X, X, -D, 0.1);
}
function postoffice(g, l, ctx) {
  // Deccan Gymkhana post office, 1923: rubble stone, shuttered windows, tin roof with a carved gable
  const F = frame(g, l, ctx),
    X = 7.2,
    D = 7,
    K = [0.24, 0.19, 0.145],
    P = [0.42, 0.19, 0.15],
    H = 7.1,
    lo = [-5.2, -2.6, 2.6, 5.2].map((u) => ({ u, s: 0.3, sp: 2.5, hw: 0.85, k: 'f' })),
    up = [-5.4, -2.8, 0, 2.8, 5.4].map((u) => ({ u, s: 4.7, sp: 6.0, hw: 0.55, k: 's' })),
    d = { u: 0, s: 0.1, sp: 2.5, hw: 0.7, k: 's' };
  F.wall(-X, X, -1, H, { op: [...lo, d, ...up], t: K, course: 0.36, block: 0.8, vary: 0.5 });
  for (const s of [-1, 1])
    F.at(s * X, 0, -D / 2, s < 0 ? PI / 2 : -PI / 2).wall(-D / 2, D / 2, -1, H, {
      t: K,
      course: 0.6,
      block: 1.6,
      vary: 0.5,
    });
  F.at(0, 0, -D, PI).wall(-X, X, -1, H, { t: K, course: 0.9, block: 3 });
  for (const q of up) {
    F.reveal(q, 0.2, TRIM);
    F.pane(q, -0.2, [0.32, 0.13, 0.09]);
    F.f(q.u - 0.02, q.u + 0.02, q.s, 6.1, -0.18, WOOD);
    F.band(q, 0.2, 0, 0.08, CREAMST, TRIM, 5);
    F.bx(q.u - 0.7, q.u + 0.7, 4.55, 4.7, 0, 0.16, TRIM, 'k');
  }
  for (const q of lo) F.win(q, { glass: ctx.rnd() < 0.7 ? lit(1.6, 1.4, 1) : DARK, ring: 0, bars: 3 });
  F.win(d, { glass: lit(1.4, 1.2, 0.8), ring: 0.2 });
  F.bx(-X * 0.86, X * 0.86, 3.35, 4.2, 0.05, 0.16, [0.5, 0.02, 0.02], '');
  F.txt('post', 0, 3.6, 0.18, 0.62, lit(1.7, 1.6, 1.4), { fit: 11 });
  F.bx(-X, X, 3.0, 3.15, 0, 0.12, TRIM, 'k');
  const e = H - 0.1,
    r = H + 2.5;
  F.tiles([-X - 0.6, e, 0.8], [X + 0.6, e, 0.8], [X - 2, r, -D / 2], [-X + 2, r, -D / 2], 6, P, 0.75);
  F.tiles([X + 0.6, e, -D - 0.6], [-X - 0.6, e, -D - 0.6], [-X + 2, r, -D / 2], [X - 2, r, -D / 2], 6, P, 0.75);
  F.tiles([X + 0.6, e, 0.8], [X + 0.6, e, -D - 0.6], [X - 2, r, -D / 2], [X - 2, r, -D / 2], 6, P, 0.75);
  F.tiles([-X - 0.6, e, -D - 0.6], [-X - 0.6, e, 0.8], [-X + 2, r, -D / 2], [-X + 2, r, -D / 2], 6, P, 0.75);
  F.bx(-X - 0.6, X + 0.6, e - 0.15, e + 0.01, 0.7, 0.82, WOOD, '');
  {
    const f = F.at(0, 0, 0.55);
    f.poly(
      [
        [-1.9, H - 0.1],
        [1.9, H - 0.1],
        [0, H + 2],
      ],
      0,
      mul(K, 1.2),
    );
    f.bar([-2.2, H - 0.35], [0, H + 2.05], 0.2, -0.1, 0.25, WOOD);
    f.bar([0, H + 2.05], [2.2, H - 0.35], 0.2, -0.1, 0.25, WOOD);
    f.rose(0, H + 0.65, 0.42, CREAMST);
    F.tiles([-2.3, H - 0.25, 0.75], [-2.3, H - 0.25, -1.8], [0, H + 2.25, -3], [0, H + 2.25, 0.75], 5, P, 0.75);
    F.tiles([2.3, H - 0.25, -1.8], [2.3, H - 0.25, 0.75], [0, H + 2.25, 0.75], [0, H + 2.25, -3], 5, P, 0.75);
  }
  glowAt(F, ctx, -3, 3, 3, [78, 53, 29], 13);
  glowAt(F, ctx, 3, 3, 3, [78, 53, 29], 13);
  block(F, ctx, -X, X, -D, 0.1);
}

const KINDS = {
  balgandharva,
  fergusson,
  fcgate,
  statue,
  deccansign,
  temple,
  jmgate,
  shrine,
  tukaram,
  cave,
  pump,
  metro,
  station,
  pul,
  tanpura,
  skywalk,
  busstand,
  chowk,
  wada,
  postoffice,
  theka,
  hklane,
  garware,
  naav,
  natyagruha,
  kstand,
  karve,
  metrogate,
  mrutyunjay,
  flyover,
  dashabhuja,
  prashala,
  church,
  odha,
  gate,
  savarkar,
  garwareclg,
  depot,
  tilaktank,
  sportshall,
  mandir,
  sndthall,
  shivaji,
  shivdarshan,
};
// the list below is the last word on where a landmark stands, so a correction here works before the map is built again
export const LANDMARKS = Object.fromEntries(
  Object.entries(KINDS).map(([k, f]) => [
    k,
    // what is said here wins, so that a model can be tried without building the map. Only its pillars are where the map has them: it may have moved some ("late" in area.json)
    (g, l, ctx) => f(g, { ...l, ...SITES.find((s) => s.k === k && Math.hypot(s.x - l.x, s.z - l.z) < 25), ...(l.pier && { pier: l.pier }) }, ctx), // prettier-ignore
  ]),
);
// ===== figures sculpted as distance fields offline (statue.mjs, karve.mjs, shivaji.mjs), about 1.7k vertices each, front = +w =====
// packed by sculpt.mjs -> points and normals in metres, triangles
function unpackFigure(data, S) {
  const B = Uint8Array.from(atob(data), (c) => c.charCodeAt(0)),
    D = new DataView(B.buffer),
    nv = D.getUint16(0, true),
    nt = D.getUint16(2, true),
    p = [],
    n = [],
    ix = [];
  let o = 4;
  for (let i = 0; i < nv * 3; i++, o += 2) p.push(((D.getUint16(o, true) / 65535) * 2.8 - 0.7) * S);
  for (let i = 0; i < nv * 3; i++, o++) n.push(D.getInt8(o) / 127);
  let hw = 0;
  for (let i = 0; i < nt * 3; i++) {
    let d = 0,
      s = 0,
      b;
    do {
      b = B[o++];
      d |= (b & 127) << s;
      s += 7;
    } while (b & 128);
    const v = hw - d;
    if (d === 0) hw++;
    ix.push(v);
  }
  return { p, n, i: ix };
}
let statueCache = null;
function statueMesh() {
  if (statueCache) return statueCache;
  const S = 1.72,
    { p, n, i: ix } = unpackFigure(STATUE, S),
    r = [];
  for (let i = 0; i < p.length / 3; i++) r.push(p[i * 3 + 1] < 0.26 * S && p[i * 3] > 0.05 * S ? 1 : 0);
  const q = (l) => l.map((v) => v.map((k) => k * S));
  return (statueCache = {
    p,
    n,
    r,
    i: ix,
    garland: [
      {
        p: q([
          [-0.095, 1.5, 0.05],
          [-0.115, 1.38, 0.15],
          [-0.08, 1.2, 0.17],
          [-0.01, 1.06, 0.18],
          [0.07, 1.19, 0.17],
          [0.115, 1.38, 0.15],
          [0.095, 1.5, 0.05],
        ]),
        r: 0.05,
        c: 0,
        n: 34,
      },
      {
        p: q([
          [-0.075, 1.52, 0.05],
          [-0.075, 1.4, 0.155],
          [0, 1.27, 0.175],
          [0.08, 1.4, 0.155],
          [0.075, 1.52, 0.05],
        ]),
        r: 0.042,
        c: 1,
        n: 24,
      },
    ],
    blade: q([
      [-0.478, 0.93, 0.165],
      [-0.4, 0.8, 0.24],
      [-0.29, 0.63, 0.32],
      [-0.17, 0.47, 0.38],
      [-0.04, 0.34, 0.41],
    ]),
    sheath: q([
      [0.29, 1.02, 0.25],
      [0.36, 0.92, 0.19],
      [0.54, 0.76, 0.02],
      [0.7, 0.66, -0.15],
      [0.84, 0.6, -0.3],
    ]),
  });
}
// --- street shopping: the women's stalls on FC Road and in Hongkong Lane. v: 0 kurtis, 1 dupattas, 2 earrings and bangles, 3 bags, 4 footwear, 5 phone covers and sunglasses
const SILK = [
    [0.62, 0.02, 0.09],
    [0.75, 0.2, 0.01],
    [0.02, 0.2, 0.3],
    [0.65, 0.42, 0.02],
    [0.28, 0.02, 0.3],
    [0.02, 0.26, 0.11],
    [0.72, 0.62, 0.5],
    [0.7, 0.08, 0.28],
    [0.05, 0.08, 0.38],
    [0.02, 0.35, 0.36],
    [0.4, 0.05, 0.03],
    [0.5, 0.5, 0.52],
  ],
  TARP = [
    [0.02, 0.1, 0.42],
    [0.7, 0.18, 0.01],
    [0.03, 0.22, 0.12],
    [0.6, 0.45, 0.03],
    [0.35, 0.02, 0.05],
  ],
  GILT = [0.8, 0.52, 0.12];
function theka(g, l, ctx) {
  const F = frame(g, l, ctx),
    r = ctx.rnd,
    W = 1.12,
    v = l.v ?? 0,
    pick = (A) => A[Math.floor(r() * A.length)],
    S = ctx.fine ? new Fr(ctx.fine, ...F.o, F.h, r) : F; // S: small things, drawn only near the car
  const both = (u0, u1, v0, v1, w, t, t2 = t) => {
    F.f(u0, u1, v0, v1, w + 0.006, t, t2);
    F.q([u1, v0, w - 0.006], [u0, v0, w - 0.006], [u0, v1, w - 0.006], [u1, v1, w - 0.006], t, t2);
  };
  // bamboo, a sagging sheet of plastic, and bare bulbs on a wire
  const top = pick(TARP),
    hi = 2.42,
    lo = 2.12;
  for (const s of [-1, 1])
    for (const [w, h] of [
      [0.55, hi],
      [-0.5, lo],
    ])
      F.tube(
        [
          [s * W, -0.2, w, 0.024],
          [s * (W + 0.02), h, w, 0.02],
        ],
        4,
        [0.3, 0.2, 0.09],
      );
  for (const [a, b] of [
    [-1, 0],
    [0, 1],
  ]) {
    const y0 = a ? 0 : -0.09,
      y1 = b ? 0 : -0.09,
      A = [a * 1.3, hi + y0, 0.85],
      B = [b * 1.3, hi + y1, 0.85],
      C = [b * 1.3, lo + y1, -0.72],
      D = [a * 1.3, lo + y0, -0.72];
    F.q(A, B, C, D, top, mul(top, 0.7));
    F.q(B, A, D, C, mul(top, 0.5));
    F.q([a * 1.3, hi + y0 - 0.2, 0.86], [b * 1.3, hi + y1 - 0.2, 0.86], B, A, mul(top, 1.3), top);
  }
  F.tube(
    [
      [-W, hi - 0.16, 0.5, 0.006],
      [0, hi - 0.24, 0.5, 0.006],
      [W, hi - 0.16, 0.5, 0.006],
    ],
    3,
    BLACK,
  );
  const cool = v === 5 || (v === 2 && r() < 0.5);
  for (const u of [-0.62, 0.62]) F.ball(u, hi - 0.27, 0.5, 0.048, cool ? lit(7, 8.2, 9) : lit(12, 7.2, 2.6), 5, 1.2, 3);
  const d = l.d ?? 0.7;
  if (d)
    glowAt(
      F,
      ctx,
      0,
      hi - 0.3,
      0.75,
      (cool ? [24, 29, 33] : [40, 25, 12]).map((q) => q * d),
      7,
    );
  postAt(F, ctx, 0, 0, 1);
  const table = (h, cloth, w0 = -0.42, w1 = 0.42) => {
    F.bx(-W + 0.05, W - 0.05, 0, h, w0, w1, mul(cloth, 0.55), 'b', cloth);
  };
  if (v === 0) {
    // kurtis: a front row laid flat to the street, more on hangers behind, folded ones on the table
    const kurti = (u, y, w, c, trim, len) => {
      const p = [
        [-0.13, 0],
        [-0.3, -0.07],
        [-0.42, -0.36],
        [-0.32, -0.41],
        [-0.22, -0.2],
        [-0.24, -len],
        [0.24, -len],
        [0.22, -0.2],
        [0.32, -0.41],
        [0.42, -0.36],
        [0.3, -0.07],
        [0.13, 0],
        [0, -0.17],
      ].map(([a, b]) => [u + a, y + b]);
      F.poly([...p].reverse(), w, c);
      F.at(0, 0, w, PI).poly(p.map(([a, b]) => [-a, b]).slice(), 0.012, mul(c, 0.8));
      S.f(u - 0.24, u + 0.24, y - len, y - len + 0.07, w + 0.006, trim);
      S.f(u - 0.035, u + 0.035, y - 0.52, y - 0.17, w + 0.006, trim);
    };
    F.tube(
      [
        [-W, 2.05, 0.46, 0.014],
        [W, 2.05, 0.46, 0.014],
      ],
      4,
      STEEL,
    );
    for (let i = 0; i < 3; i++) {
      const c = pick(SILK);
      kurti(-0.76 + i * 0.76, 2.03, 0.46, c, r() < 0.6 ? GILT : pick(SILK), 0.98 + r() * 0.18);
    }
    F.tube(
      [
        [-W, 1.86, -0.42, 0.014],
        [W, 1.86, -0.42, 0.014],
      ],
      4,
      STEEL,
    );
    for (let i = 0; i < 15; i++) {
      const u = -1 + i * 0.143,
        c = pick(SILK);
      F.bx(u - 0.03, u + 0.03, 0.8 + r() * 0.15, 1.8, -0.62, -0.2, mul(c, 0.7), 'tb', c);
    }
    table(0.62, pick(SILK), -0.1, 0.42);
    for (let i = 0; i < 7; i++) {
      let y = 0.62;
      for (let k = 0, n = 2 + Math.floor(r() * 3); k < n; k++, y += 0.055)
        S.bx(-0.98 + i * 0.29, -0.74 + i * 0.29, y, y + 0.05, 0.02, 0.36, pick(SILK));
    }
  } else if (v === 1) {
    // dupattas: a curtain of them, dyed darker towards the end, with a gold border
    for (const [w, y] of [
      [0.46, 2.06],
      [-0.44, 1.92],
    ]) {
      F.tube(
        [
          [-W, y, w, 0.014],
          [W, y, w, 0.014],
        ],
        4,
        STEEL,
      );
      for (let i = 0; i < 13; i++) {
        const u = -1.06 + i * 0.165,
          c = pick(SILK),
          e = 0.55 + r() * 0.35,
          z = w + (i % 2) * 0.03;
        both(u, u + 0.15, e, y, z, mul(c, 0.55), mul(c, 1.25));
        both(u, u + 0.15, e - 0.07, e, z, GILT);
      }
    }
    table(0.5, pick(SILK), -0.3, 0.3);
  } else if (v === 2) {
    // earrings on black velvet, bangles by the dozen
    table(0.74, [0.36, 0.015, 0.05]);
    for (let i = 0; i < 3; i++) {
      const b = F.at(-0.72 + i * 0.72, 0.76, 0.02),
        s = S.at(-0.72 + i * 0.72, 0.76, 0.02);
      b.q([-0.32, 0, 0.18], [0.32, 0, 0.18], [0.32, 1.02, -0.2], [-0.32, 1.02, -0.2], [0.012, 0.01, 0.016]);
      b.q([0.32, 0, 0.16], [-0.32, 0, 0.16], [-0.32, 1.02, -0.22], [0.32, 1.02, -0.22], [0.1, 0.07, 0.04]);
      for (let a = 0; a < 6; a++)
        for (let c = 0; c < 6; c++) {
          const u = -0.265 + a * 0.106,
            y = 0.09 + c * 0.16,
            w = 0.192 - (y / 1.02) * 0.38,
            z = 0.014 + r() * 0.012,
            t =
              r() < 0.5
                ? lit(2.4, 1.5, 0.45)
                : r() < 0.5
                  ? lit(1.7, 1.8, 2)
                  : pick([lit(1.8, 0.15, 0.3), lit(0.1, 1.2, 0.9), lit(0.3, 0.5, 2.2)]);
          s.q([u - z, y, w], [u, y - z * 1.9, w + 0.004], [u + z, y, w], [u, y + z * 1.5, w], t);
        }
    }
    for (let i = 0; i < 8; i++) {
      const c = pick(SILK);
      S.lathe(
        -0.92 + i * 0.262,
        0.32,
        range(5, (k) => [0.036, 0.75 + k * 0.039]),
        5,
        range(4, (k) => (k % 2 ? GILT : mul(c, 1.3))),
      );
    }
  } else if (v === 3) {
    // bags: three rows on hooks, totes in front
    for (let k = 0; k < 2; k++)
      for (let i = 0; i < 6; i++) {
        const u = -0.92 + i * 0.368,
          y = 1.42 - k * 0.52,
          c = pick(SILK),
          w = 0.13 + r() * 0.03,
          q = 0.42 - k * 0.05;
        F.bx(u - w, u + w, y - 0.17, y + 0.12, q - 0.06, q + 0.06, mul(c, 0.8), 'b', c);
        for (const s of [-1, 1])
          S.q(
            [u + s * w * 0.6 - 0.012, y + 0.12, q],
            [u + s * w * 0.6 + 0.012, y + 0.12, q],
            [u + 0.012, y + 0.34, q],
            [u - 0.012, y + 0.34, q],
            mul(c, 0.5),
          );
        S.f(u - 0.04, u + 0.04, y - 0.01, y + 0.03, q + 0.066, GILT);
      }
    F.bx(-W, W, 0.66, 1.92, -0.5, -0.46, [0.05, 0.05, 0.06], 'b');
    table(0.55, [0.08, 0.08, 0.1], -0.3, 0.42);
    for (let i = 0; i < 5; i++) {
      const u = -0.84 + i * 0.42,
        c = pick(SILK);
      F.bx(u - 0.16, u + 0.16, 0.55, 0.83 + r() * 0.06, 0.08, 0.3, mul(c, 0.8), 'b', c);
    }
  } else if (v === 4) {
    // footwear on a sloping board, a lone pair hung up as the sign
    F.q([-W, 0.35, 0.62], [W, 0.35, 0.62], [W, 1.12, -0.42], [-W, 1.12, -0.42], [0.2, 0.13, 0.07]);
    F.q([W, 0.33, 0.62], [-W, 0.33, 0.62], [-W, 1.1, -0.44], [W, 1.1, -0.44], [0.1, 0.07, 0.04]);
    F.f(-W, W, 0, 0.35, 0.62, [0.25, 0.03, 0.05]);
    for (let a = 0; a < 5; a++)
      for (let c = 0; c < 7; c++) {
        const k = a / 5 + 0.09,
          y = 0.36 + k * 0.77,
          w = 0.6 - k * 1.04,
          u = -0.96 + c * 0.32,
          t = r() < 0.45 ? [0.42, 0.19, 0.06] : pick(SILK);
        for (const s of [-0.058, 0.058])
          S.bx(u + s - 0.04, u + s + 0.04, y, y + 0.05, w - 0.2, w, mul(t, 0.7), 'bk', t);
      }
  } else {
    // phone covers and sunglasses on a lit white panel
    table(0.7, [0.1, 0.1, 0.12]);
    F.bx(-W + 0.06, W - 0.06, 0.78, 1.98, -0.12, -0.06, lit(1.25, 1.35, 1.45), 'b');
    for (let a = 0; a < 4; a++)
      for (let c = 0; c < 11; c++) {
        const u = -0.95 + c * 0.19,
          y = 0.86 + a * 0.28,
          t = pick(SILK);
        S.f(u - 0.052, u + 0.052, y, y + 0.21, -0.05, t, mul(t, 1.5));
        S.f(u - 0.04, u - 0.012, y + 0.155, y + 0.19, -0.044, BLACK);
      }
    for (let c = 0; c < 9; c++)
      for (const s of [-0.045, 0.045])
        S.lathe(
          -0.92 + c * 0.23 + s,
          0.2,
          [
            [0.038, 0.71],
            [0.036, 0.725],
            [0, 0.73],
          ],
          6,
          [0.02, 0.02, 0.03],
        );
  }
  // the price, on a card
  const [key, wide] = [
      ['th4', 0.86],
      ['th1', 0.6],
      ['th3', 0.72],
      ['th5', 0.8],
      ['th5', 0.8],
      ['th2', 0.5],
    ][r() < 0.6 ? v : Math.floor(r() * 6)],
    C = F.at((r() - 0.5) * 0.7, hi - 0.03, 0.89);
  C.bx(-wide / 2, wide / 2, -0.15, 0.17, 0, 0.012, r() < 0.5 ? [0.85, 0.62, 0.03] : [0.8, 0.78, 0.72], 'b');
  new Fr(S.g, ...C.o, C.h, r).txt(key, 0, -0.07, 0.018, 0.22, [0.5, 0.01, 0.01], { fit: wide - 0.1 });
}
function hklane(g, l, ctx) {
  // the way in: a lit board over the lane, and strings of bulbs along it
  const F = frame(g, l, ctx),
    H = 3.5,
    W = 2.5;
  for (const s of [-1, 1]) {
    F.tube(
      [
        [s * W, -0.3, 0, 0.06],
        [s * W, H + 1, 0, 0.05],
      ],
      7,
      STEEL,
    );
    postAt(F, ctx, s * W, 0, 0.2);
  }
  for (const [w, t] of [
    [0.1, 0],
    [-0.1, PI],
  ]) {
    const B = F.at(0, 0, w, t);
    B.bx(-W - 0.1, W + 0.1, H, H + 1.05, -0.05, 0, [0.2, 0.004, 0.02], 'bk');
    B.bx(-W - 0.1, W + 0.1, H + 1.0, H + 1.06, 0, 0.03, lit(3.2, 1.9, 0.45), 'k');
    B.bx(-W - 0.1, W + 0.1, H - 0.02, H + 0.04, 0, 0.03, lit(3.2, 1.9, 0.45), 'k');
    B.txt('hkl', 0, H + 0.42, 0.02, 0.56, lit(1.9, 1.6, 0.9), { fit: 4.6 });
    B.txt('hklE', 0, H + 0.13, 0.02, 0.24, lit(1.5, 1.35, 1.05), { fit: 4 });
  }
  glowAt(F, ctx, 0, H - 1, 1.8, [22, 12, 6], 8);
  const n = Math.floor((l.len ?? 0) / 1.1),
    dy = l.drop ?? 0;
  for (let i = 0; i <= n; i++) {
    const k = i / Math.max(1, n),
      s = i % 2 ? 1 : -1,
      w = -k * l.len,
      c = [lit(11, 6.4, 2.2), lit(10, 1.3, 0.8), lit(1.2, 7, 2.2), lit(1.6, 3.4, 10)][i % 4];
    F.ball(
      s * 1.9 * (0.5 + 0.5 * Math.abs(Math.cos(i * 0.4))),
      3.35 + dy * k - Math.abs(Math.sin(i * 0.52)) * 0.3,
      w,
      0.05,
      c,
      4,
      1,
      2,
    );
  }
}
function garware(g, l, ctx) {
  // Garware Bridge at Deccan: the parapet on its open side, and the municipal plaque
  const p = range(l.p.length / 2, (i) => [l.p[i * 2], l.p[i * 2 + 1]]),
    ST = [0.3, 0.27, 0.23];
  let run = 0;
  for (let i = 0; i + 1 < p.length; i++) {
    const [a, b] = [p[i], p[i + 1]],
      L = Math.hypot(b[0] - a[0], b[1] - a[1]),
      t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L],
      n = Math.max(1, Math.round(L / 2.4));
    ctx.collide.segment(a[0], a[1], b[0], b[1], 'wall');
    for (let k = 0; k < n; k++, run++) {
      const x = a[0] + (b[0] - a[0]) * ((k + 0.5) / n),
        z = a[1] + (b[1] - a[1]) * ((k + 0.5) / n),
        y = ctx.y(x, z) + 0.15,
        h = L / n / 2;
      g.box([x, y - 0.6, z], [h + 0.02, 0.98, 0.14], t, { tone: ST });
      g.box([x, y + 0.42, z], [h + 0.02, 0.055, 0.2], t, { tone: mul(ST, 1.6) });
      g.box([x - t[0] * h, y + 0.1, z - t[1] * h], [0.17, 0.62, 0.21], t, { tone: mul(ST, 1.25) });
      for (const v of [0.66, 0.86]) g.box([x, y + v, z], [h, 0.022, 0.022], t, { tone: STEEL });
      for (const u of [-0.5, 0, 0.5])
        g.box([x + t[0] * h * 2 * u, y + 0.68, z + t[1] * h * 2 * u], [0.022, 0.22, 0.022], t, { tone: STEEL });
    }
  }
  const F = frame(g, l, ctx),
    G = lit(0.95, 0.6, 0.18);
  F.bx(-1.75, 1.75, -0.5, 0.75, -0.32, 0.32, ST);
  F.bx(-1.6, 1.6, 0.75, 2.2, -0.2, 0.2, mul(ST, 1.2));
  F.bx(-1.75, 1.75, 2.2, 2.34, -0.3, 0.3, mul(ST, 1.6), '');
  for (const [w, t] of [
    [0.2, 0],
    [-0.2, PI],
  ]) {
    const B = F.at(0, 0, w, t);
    B.bx(-1.48, 1.48, 0.86, 2.1, 0, 0.03, [0.016, 0.017, 0.02], 'k');
    B.txt('pmc', 0, 1.79, 0.036, 0.19, G, { fit: 1.7 });
    B.txt('garware', 0, 1.38, 0.036, 0.38, lit(1.3, 0.82, 0.24), { fit: 2.75 });
    B.txt('g82', 0, 1.04, 0.036, 0.18, G, { fit: 1.6 });
  }
  postAt(F, ctx, -1, 0, 0.6);
  postAt(F, ctx, 1, 0, 0.6);
  glowAt(
    F,
    ctx,
    0,
    2.6,
    1.2,
    LAMP.map((c) => c * 0.06),
    6,
  );
}
function naav(g, l, ctx) {
  // the name board of a public place, real name, Marathi first. c: 0 municipal blue, 1 maroon, 2 police, 3 garden green, 4 post office red
  const F = frame(g, l, ctx),
    W = l.w ?? 2.3,
    bg = [
      [0.01, 0.07, 0.3],
      [0.26, 0.012, 0.03],
      [0.02, 0.03, 0.16],
      [0.01, 0.12, 0.045],
      [0.5, 0.012, 0.01],
    ][l.c ?? 0],
    T = l.c === 4 ? lit(1.5, 1.1, 0.2) : lit(1.25, 1.2, 1.1),
    y = 2.15;
  for (const s of [-1, 1]) {
    F.tube(
      [
        [s * (W - 0.35), -0.3, -0.06, 0.055],
        [s * (W - 0.35), y + 1.2, -0.06, 0.05],
      ],
      6,
      STEEL,
    );
    postAt(F, ctx, s * (W - 0.35), 0, 0.15);
  }
  for (const [w, t] of [
    [0, 0],
    [-0.12, PI],
  ]) {
    const B = F.at(0, 0, w, t);
    B.bx(-W, W, y, y + 1.18, -0.05, 0, bg, 'k');
    for (const [a, b] of [
      [y + 0.05, y + 0.08],
      [y + 1.1, y + 1.13],
    ])
      B.f(-W + 0.06, W - 0.06, a, b, 0.006, T);
    B.txt(l.t, 0, y + 0.55, 0.012, 0.52, T, { fit: W * 2 - 0.35 });
    B.txt(l.t + 'E', 0, y + 0.2, 0.012, 0.23, T, { fit: W * 2 - 0.4 });
  }
  for (const u of [-W * 0.5, W * 0.5]) {
    F.tube(
      [
        [u, y + 1.2, -0.05, 0.018],
        [u, y + 1.42, 0.4, 0.018],
      ],
      4,
      STEEL,
    );
    F.bx(u - 0.16, u + 0.16, y + 1.38, y + 1.42, 0.32, 0.46, lit(4, 3.7, 3), 't');
  }
  glowAt(F, ctx, 0, y + 0.9, 1.1, [20, 18, 15], 7);
}
// ===== Kothrud: the theatre and the bus stand =====
const PEACH = [0.72, 0.315, 0.19],
  SPAN = [0.5, 0.14, 0.028],
  TOWER = [0.6, 0.43, 0.27],
  RUST = [0.2, 0.1, 0.045];
// rain has run down from the top edge: narrow streaks, dark above and gone below
const streaks = (f, u0, u1, v, len, w, t, n) => {
  for (let i = 0; i < n; i++) {
    const u = lerp(u0, u1 - 0.3, f.rnd()),
      l = len * (0.35 + f.rnd() * 0.65);
    f.f(u, u + 0.12 + f.rnd() * 0.3, v - l, v, w + 0.02, t, mul(t, 0.4 + f.rnd() * 0.25));
  }
};
// a line on the ground in map positions [[x, z], ...] cut into pieces of about `step` metres
const pieces = (P, step) =>
  P.slice(1).flatMap((b, i) => {
    const a = P[i],
      n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)),
      at = (k) => [lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)];
    return range(n, (k) => [at(k), at(k + 1)]);
  });

// Yashwantrao Chavan Natyagruha, Kothrud. l is the corner of the blank wall beside the ticket window; the rest of the building goes to the right (east) and back.
// Measured from the photos: the camera stood 41 m before the wall, 4 m left of the corner, turned 20 degrees to the right.
function natyagruha(g, l, ctx) {
  const F = frame(g, l, ctx),
    M = world(g, ctx),
    H = 11.1, // top of the parapet
    X = 40.9, // end of the windows
    E = 44.6, // east wall
    LEDGE = mul(PEACH, 1.12),
    GLASS = [0.02, 0.022, 0.026],
    BAR = [0.3, 0.29, 0.28],
    GRANITE = [0.055, 0.022, 0.018],
    NAVY = [0.012, 0.022, 0.12],
    warm = [
      [lit(1.5, 0.86, 0.34), lit(0.95, 0.52, 0.2)],
      [lit(1.15, 0.64, 0.24), lit(0.7, 0.37, 0.14)],
      [lit(0.75, 0.85, 0.82), lit(0.45, 0.52, 0.5)],
    ];
  // two rows of windows between thin piers; the wall itself stands at w = 0 of f
  const windows = (f, u0, n, b, rows, glow, d = 0.55) => {
    const u1 = u0 + n * b;
    f.f(u0, u1, -1.6, 2.95, 0, mul(SPAN, 0.7), SPAN);
    f.f(u0, u1, 5.4, 7.2, 0, mul(SPAN, 0.8), SPAN);
    f.f(u0, u1, 9.6, 9.95, 0, mul(SPAN, 0.35));
    f.bx(u0, u1, 9.95, H, 0, d, PEACH, '', mul(PEACH, 1.05));
    f.bx(u0, u1, 5.45, 5.68, 0, d * 0.9, LEDGE, 'k');
    f.bx(u0, u1, 2.8, 2.95, 0, d * 0.4, LEDGE, 'k');
    streaks(f, u0, u1, H, 1.1, d, PEACH, n);
    for (let i = 0; i <= n; i++) f.bx(u0 + i * b - 0.2, u0 + i * b + 0.2, -1.6, 9.95, 0, d, PEACH, 'kbt');
    for (let i = 0; i < n; i++)
      for (const [k, v0, v1] of rows) {
        const a = u0 + i * b + 0.2,
          c = a + b - 0.4,
          on = f.rnd() < glow[k],
          t = on ? warm[Math.floor(f.rnd() * 2.6)] : [GLASS, mul(GLASS, 2.2)],
          h = v1 - v0;
        f.f(a, c, v0, v1, 0.02, t[1], t[0]);
        if (on && f.rnd() < 0.6)
          f.f(a, lerp(a, c, 0.3 + f.rnd() * 0.3), v0, v0 + h * 0.68, 0.03, mixT(t[1], lit(0, 0, 0), 0.6)); // half a curtain
        f.f(a, c, v0 + h * 0.68, v0 + h * 0.68 + 0.07, 0.06, BAR);
        for (const q of [0.34, 0.68]) f.f(lerp(a, c, q) - 0.03, lerp(a, c, q) + 0.03, v0, v1, 0.06, BAR);
        for (const q of [0.12, 0.24, 0.36, 0.48]) f.f(a, c, v0 + h * q, v0 + h * q + 0.025, 0.07, BLACK);
      }
  };
  const TWO = [
    [0, 2.95, 5.4],
    [1, 7.2, 9.6],
  ];
  // --- the front: blank wall, pier, windows, stair at the end
  F.f(0, 11, -1.6, H, 0, mul(PEACH, 0.86), PEACH);
  streaks(F, 0, 10.8, H, 1.6, 0, PEACH, 9);
  F.f(10.9, 12.3, -1.6, 10.2, 0.45, mul(TOWER, 0.7), TOWER);
  F.q([10.9, 10.2, 0.45], [12.3, 10.2, 0.45], [12.3, H + 0.15, -0.5], [10.9, H + 0.15, -0.5], mul(TOWER, 0.8));
  for (const [u, s] of [
    [10.9, -1],
    [12.3, 1],
  ])
    F.at(u, 0, -2, (-s * PI) / 2).poly(
      s < 0
        ? [
            [0, -1.6],
            [2.45, -1.6],
            [2.45, 10.2],
            [1.5, H + 0.15],
            [0, H + 0.15],
          ]
        : [
            [0, -1.6],
            [0, H + 0.15],
            [-1.5, H + 0.15],
            [-2.45, 10.2],
            [-2.45, -1.6],
          ],
      0,
      mul(PEACH, 0.75),
    );
  windows(F.at(0, 0, -2), 11.7, 8, 3.65, TWO, [0.75, 0.4]);
  F.bx(X, E, -1.6, H, -8, -3.6, PEACH, 'bk');
  F.bx(41.4, 45.2, H - 0.6, 13, -9, -4.4, PEACH, 'b', mul(PEACH, 1.06));
  streaks(F, X, E, H, 1.4, -3.6, PEACH, 4);
  // --- the two sides and the back
  const west = F.at(0, 0, 0, PI / 2); // u runs from the back to the street
  for (const [a, b, v0, v1] of [
    [-38, 0, 9.7, H],
    [-38, 0, 4.9, 7.1],
    [-38, 0, -1.6, 2.6],
    [-2.2, 0, 2.6, 9.7],
    [-38, -14.6, 2.6, 9.7],
  ])
    west.f(a, b, v0, v1, 0, PEACH);
  for (const [v0, v1] of [
    [2.6, 4.9],
    [7.1, 9.7],
  ]) {
    west.f(-14.6, -2.2, v0, v1, -0.7, v0 < 5 ? warm[1][1] : GLASS, v0 < 5 ? warm[0][0] : mul(GLASS, 2));
    west.q([-14.6, v0, 0], [-2.2, v0, 0], [-2.2, v0, -0.7], [-14.6, v0, -0.7], SPAN);
    west.q([-14.6, v1, -0.7], [-2.2, v1, -0.7], [-2.2, v1, 0], [-14.6, v1, 0], mul(PEACH, 0.5));
    for (let i = 0; i <= 8; i++) {
      const u = -14.6 + i * 1.55;
      west.bx(u - 0.09, u + 0.09, v0, v1, -0.7, i % 4 ? -0.55 : 0, i % 4 ? BAR : PEACH, 'kbt');
    }
  }
  streaks(west, -36, -1, H, 1.5, 0, PEACH, 12);
  windows(F.at(E - 0.5, 0, -8, -PI / 2), 0, 8, 3.7, TWO, [0.45, 0.15]);
  F.bx(7.5, 48.5, -2.6, 9.6, -47, -37.6, mul(PEACH, 0.92), 'b');
  F.bx(0.5, 44, -2.6, 8.4, -56.5, -47, mul(PEACH, 0.88), 'bf');
  for (let i = 0; i < 6; i++) {
    const f = F.at(5 + i * 7, 0, -56.5, PI);
    f.f(-1, 1, 5.2, 6.6, 0.03, i % 3 ? GLASS : warm[1][1]);
    f.f(-1.2, 1.2, 6.6, 6.75, 0.3, mul(PEACH, 0.7));
  }
  F.f(27, 30.5, -0.4, 3, -56.47, [0.09, 0.1, 0.11]);
  // roof and parapet
  for (const [a, b, w] of [
    [0, 11, -0.1],
    [11, E, -2],
  ])
    F.q([a, H - 0.7, w], [b, H - 0.7, w], [b, H - 0.7, -38], [a, H - 0.7, -38], [0.17, 0.15, 0.13]);
  F.bx(0, 11, H - 0.7, H, -0.3, -0.01, PEACH, 'b');
  F.bx(0.01, 0.3, H - 0.7, H, -38, 0, PEACH, 'b');
  // --- box over the ticket hall, with the big sign standing half on it
  F.bx(6, 12.6, H - 0.7, 14.8, -6.2, -1.4, PEACH, 'b', mul(PEACH, 1.04));
  streaks(F, 6, 12.4, 14.8, 1.2, -1.4, PEACH, 5);
  {
    const w = -1.7,
      K = [0.03, 0.03, 0.034],
      leg = (u, v0, v1) => {
        for (const s of [-0.32, 0.32]) F.bx(u + s - 0.045, u + s + 0.045, v0, v1, w - 0.25, w - 0.16, K, 'b');
        for (let v = v0 + 0.45, i = 0; v < v1; v += 0.62, i++)
          F.bar([u - 0.32, i % 2 ? v : v + 0.18], [u + 0.32, i % 2 ? v + 0.18 : v], 0.05, w - 0.22, w - 0.18, K, false);
        F.tube(
          [
            [u, v1 - 0.4, w - 0.2, 0.045],
            [u, v0, w - 2.2, 0.045],
          ],
          4,
          K,
        );
      };
    for (const [u, v] of [
      [0.9, H - 0.7],
      [3.9, H - 0.7],
      [6.6, 14.8],
      [9.2, 14.8],
      [11.8, 14.8],
    ])
      leg(u, v, 17.6);
    for (const [a, b, v] of [
      [-0.3, 13.4, 16.2],
      [-0.3, 13.4, 17.42],
      [2.9, 10.6, 14.86],
    ])
      F.bx(a, b, v - 0.04, v + 0.04, w - 0.14, w - 0.06, K);
    F.txt('ycn', 6.55, 16.45, w, 1.4, lit(6.2, 0.42, 0.26), { fit: 13.4 });
    F.txt('pmcM', 6.7, 14.98, w + 0.02, 0.98, lit(0.25, 3, 0.75), { fit: 7.4 });
  }
  // --- the hall behind: eight sides, beige, on a stained ledge that carries the seven masks
  {
    const P = [
        [21.2, -10],
        [38.9, -10],
        [43.6, -18.6],
        [43.6, -36],
        [38, -45],
        [21, -45],
        [16, -36],
        [16, -18.6],
      ],
      O = P.map(([u, w]) => [29.8 + (u - 29.8) * 1.07, -27.5 + (w + 27.5) * 1.045]),
      ring = (A, B, v0, v1, t, t2 = t) =>
        A.forEach((a, i) => {
          const j = (i + 1) % 8;
          F.q([a[0], v0, a[1]], [A[j][0], v0, A[j][1]], [B[j][0], v1, B[j][1]], [B[i][0], v1, B[i][1]], t, t2);
        });
    ring(P, P, 8, 14.7, mul(PEACH, 0.8), mul(SPAN, 0.9));
    ring(P, O, 14.7, 14.7, mul(RUST, 0.6));
    ring(O, O, 14.7, 15.4, mul(PEACH, 0.62), RUST);
    ring(O, P, 15.4, 15.4, mul(TOWER, 0.7));
    ring(P, P, 15.4, 20.5, mul(TOWER, 0.86), TOWER);
    for (const q of [
      [7, 0, 1, 2],
      [7, 2, 3, 6],
      [6, 3, 4, 5],
    ])
      F.q(...q.map((k) => [P[k][0], 20.5, P[k][1]]), mul(TOWER, 0.4));
    P.forEach(([u, w], i) => {
      const b = P[(i + 1) % 8],
        L = Math.hypot(b[0] - u, b[1] - w);
      streaks(F.at(u, 0, w, Math.atan2(b[1] - w, b[0] - u)), 0.2, L - 0.4, 20.5, 2.4, 0, TOWER, Math.round(L / 1.5));
    });
    F.txt('ycn', 30.2, 18, -9.9, 1.36, lit(1.05, 0.2, 0.09), { fit: 12.9 });
    F.tube(
      [
        [40.6, 15.4, -13, 0.05],
        [40.6, 23, -13, 0.03],
      ],
      4,
      STEEL,
    );
    // the seven masks: horse, green demon, blue god, red demon, pale queen, dark demon, grey horse
    const W = [0.75, 0.72, 0.66];
    [
      [[0.72, 0.72, 0.7], [0.2, 0.2, 0.22], 1],
      [[0.05, 0.26, 0.06], [0.75, 0.5, 0.05], 0],
      [[0.03, 0.2, 0.62], [0.8, 0.5, 0.08], 0],
      [[0.5, 0.02, 0.02], [0.04, 0.03, 0.03], 0],
      [[0.75, 0.45, 0.34], [0.6, 0.06, 0.06], 0],
      [[0.03, 0.1, 0.06], [0.7, 0.7, 0.62], 0],
      [[0.3, 0.32, 0.36], [0.1, 0.1, 0.12], 1],
    ].forEach(([t, crown, horse], i) => {
      const f = F.at(22.4 + i * 2.6, 15.4, -9.75);
      f.ball(0, 0.52, 0, 0.4, t, 7, 1.25);
      if (horse) {
        f.tube(
          [
            [0, 0.5, 0.2, 0.26],
            [0.05, 0.18, 0.62, 0.17],
          ],
          6,
          t,
        );
        for (const s of [-1, 1]) f.tri([s * 0.32, 0.8, 0.1], [s * 0.08, 0.9, 0.1], [s * 0.26, 1.25, 0.05], t);
        f.bx(-0.07, 0.07, 0.5, 1.2, -0.1, 0.12, crown);
      } else {
        f.lathe(
          0,
          0,
          [
            [0.44, 0.78],
            [0.4, 0.98],
            [0.16, 1.18],
            [0, 1.4],
          ],
          6,
          crown,
        );
        f.tri([-0.09, 0.42, 0.38], [0.09, 0.42, 0.38], [0, 0.66, 0.5], mul(t, 1.3));
        f.f(-0.2, 0.2, 0.24, 0.33, 0.42, i % 2 ? W : [0.55, 0.03, 0.03]);
      }
      for (const s of [-1, 1]) {
        f.f(s * 0.17 - 0.09, s * 0.17 + 0.09, 0.6, 0.72, 0.4, W);
        f.f(s * 0.17 - 0.04, s * 0.17 + 0.04, 0.61, 0.71, 0.42, BLACK);
      }
    });
  }
  // white water tanks behind the parapet
  for (const u of [19.6, 23.5, 31.1, 35.4])
    F.lathe(
      u,
      -5.4,
      [
        [1.15, H - 0.7],
        [1.15, H + 0.9],
        [1.2, H + 1],
        [1.12, H + 1.2],
        [0.45, H + 1.6],
        [0.4, H + 1.75],
        [0, H + 1.8],
      ],
      10,
      [0.72, 0.73, 0.72],
    );

  // --- porch: a slab round the corner, over the drive; the name and two masks on its edge
  {
    const a = -4.4,
      b = 5.4,
      V = 4.85,
      T = 5.9,
      under = lit(0.62, 0.43, 0.24);
    F.bx(a, b, V, T, 0, 5.4, mul(PEACH, 0.95), 'kb', PEACH);
    F.bx(a, 0, V, T, -9.5, 0, mul(PEACH, 0.95), 'frb', PEACH);
    F.q([a, V, 0], [b, V, 0], [b, V, 5.4], [a, V, 5.4], under);
    F.q([a, V, -9.5], [0, V, -9.5], [0, V, 0], [a, V, 0], under);
    streaks(F, a, b, T, 0.5, 5.4, PEACH, 12);
    for (const [u, w] of [
      [-2.2, 3],
      [2.2, 3],
      [-2.2, -2],
      [-2.2, -6.5],
    ])
      F.bx(u - 0.62, u + 0.62, V - 0.1, V - 0.03, w - 0.07, w + 0.07, COOL, 't');
    F.txt('ycn', 0.6, 5.36, 5.45, 0.55, NAVY, { fit: 5.6 });
    F.txt('pmcM', 0.6, 5.02, 5.45, 0.3, NAVY);
    for (const u of [-1.6, 0.6, 2.8]) {
      F.bx(u - 0.02, u + 0.02, T, T + 0.1, 5.2, 6.05, BLACK, 'b');
      F.bx(u - 0.16, u + 0.16, T + 0.02, T + 0.1, 5.95, 6.12, lit(7, 5.6, 3.4), 't'); // lamps that light the name
    }
    for (const [u, s] of [
      [-3.65, 1],
      [4.75, -1],
    ]) {
      const f = F.at(u, 5.38, 5.42);
      f.bx(-0.44, 0.44, -0.46, 0.5, 0, 0.05, [0.42, 0.22, 0.03], 'kb');
      f.poly(
        [
          [-0.34, 0.4],
          [0.34, 0.4],
          [0.33, -0.05],
          [0.18, -0.36],
          [0, -0.44],
          [-0.18, -0.36],
          [-0.33, -0.05],
        ].reverse(),
        0.07,
        lit(0.95, 0.72, 0.3),
      );
      for (const q of [-1, 1])
        f.bar([q * 0.17 - 0.11, 0.12 - s * q * 0.03], [q * 0.17 + 0.11, 0.12 + s * q * 0.03], 0.07, 0.08, 0.09, BLACK);
      f.f(-0.03, 0.03, -0.1, 0.12, 0.09, [0.3, 0.16, 0.03]);
      f.poly(
        [
          [-0.2, -0.13 + s * 0.07],
          [0, -0.13 - s * 0.07],
          [0.2, -0.13 + s * 0.07],
          [0.17, -0.23 + s * 0.05],
          [0, -0.23 - s * 0.07],
          [-0.17, -0.23 + s * 0.05],
        ],
        0.09,
        BLACK,
      );
    }
    F.bx(-0.5, 0.25, -1.6, V, 0.01, 0.75, GRANITE, 'bt');
    // glass doors of the foyer, along the drive
    west.f(-9.2, -2.4, 0, 2.6, 0.02, lit(1.5, 0.95, 0.42), lit(1.9, 1.2, 0.55));
    for (let i = 0; i <= 6; i++) west.f(-9.24 + i * 1.13, -9.16 + i * 1.13, 0, 2.6, 0.05, BLACK);
    west.f(-9.2, -2.4, 2.05, 2.13, 0.05, BLACK);
    F.at(0, 0, -5.8).steps(-0.9, 0, -0.6, 0.02, -3.4, 3.4, 2, [0.3, 0.27, 0.24]);
  }
  // --- bronze reliefs over dark granite, the ticket window with its white boards
  F.f(0.25, 10.9, -1.6, 2.2, 0.04, mul(GRANITE, 0.8), GRANITE);
  for (const v of [0.55, 1.1, 1.65]) F.f(0.25, 10.9, v, v + 0.025, 0.05, [0.13, 0.06, 0.05]);
  for (let i = 0; i < 6; i++) {
    const u = 0.4 + i * 1.75,
      f = F.at(u + 0.86, 3.5, 0.04),
      B = [0.17, 0.1, 0.045],
      G = [0.4, 0.24, 0.09];
    f.bx(-0.84, 0.84, -1.25, 1.25, 0, 0.06, mul(B, 0.75 + f.rnd() * 0.5), 'k', B);
    if (i % 3 === 1) {
      f.rose(0, 0.1, 0.62, G, B, 0.16, 12);
      f.rose(0, 0.1, 0.3, mul(G, 1.2), B, 0.24, 8);
    } else {
      // a dancer: head, body, two arms, two legs
      const s = i % 2 ? 1 : -1;
      f.ball(0.05 * s, 0.75, 0.12, 0.17, G, 6);
      for (const [p, r] of [
        [
          [
            [0, 0.55],
            [0.08, -0.05],
          ],
          0.17,
        ],
        [
          [
            [0.08, -0.05],
            [0.42, -0.4],
            [0.1, -0.95],
          ],
          0.1,
        ],
        [
          [
            [0.05, -0.05],
            [-0.42, -0.35],
            [-0.3, -1.0],
          ],
          0.1,
        ],
        [
          [
            [0, 0.45],
            [0.5, 0.35],
            [0.6, 0.85],
          ],
          0.06,
        ],
        [
          [
            [0, 0.45],
            [-0.5, 0.2],
            [-0.62, 0.6],
          ],
          0.06,
        ],
      ])
        f.tube(
          p.map(([x, y]) => [x * s, y, 0.1, r]),
          4,
          G,
        );
    }
  }
  {
    const f = F.at(3.2, 0, 0.06);
    f.bx(-2.15, 2.15, 1.05, 1.15, 0, 0.35, [0.4, 0.38, 0.35], 'k');
    f.f(-2.05, 2.05, 1.15, 2.1, 0.01, lit(1.5, 1.25, 0.8), lit(1.1, 0.9, 0.55));
    for (let i = 0; i <= 12; i++) f.f(-2.07 + i * 0.342, -2.03 + i * 0.342, 1.15, 2.1, 0.03, BLACK);
    for (const v of [1.4, 1.75]) f.f(-2.05, 2.05, v, v + 0.03, 0.03, BLACK);
    f.bx(-2.15, 2.15, 2.12, 2.52, 0, 0.12, lit(1.5, 1.55, 1.5), 'k');
    for (const u of [-1.5, -0.4, 0.75, 1.6])
      for (const v of [2.24, 2.36]) f.f(u - 0.38, u + 0.34, v, v + 0.05, 0.13, NAVY);
    // tonight's play
    F.at(8.6, 0.25, 0.5).f(-0.75, 0.75, 0, 1.75, 0, [0.5, 0.05, 0.04], [0.7, 0.42, 0.06]);
    F.at(8.6, 0.25, 0.51).f(-0.6, 0.6, 1.15, 1.5, 0, WHITE);
  }
  F.tube(
    [
      [5.5, 5.0, 0.14, 0.05],
      [10.5, 4.55, 0.14, 0.05],
      [10.5, 0, 0.14, 0.05],
    ],
    4,
    mul(PEACH, 1.1),
  );

  // --- the yard: lawn with a painted kerb, the round fountain
  {
    const at = (u, w, up) => [u, ground(F, ctx, u, w) + up, w],
      G = [0.045, 0.12, 0.022];
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 3; j++) {
        const [a, b, c, d] = [
          lerp(9, 39, i / 6),
          lerp(9, 39, (i + 1) / 6),
          lerp(5.5, 20.5, j / 3),
          lerp(5.5, 20.5, (j + 1) / 3),
        ];
        F.q(at(a, d, 0.04), at(b, d, 0.04), at(b, c, 0.04), at(a, c, 0.04), mul(G, 0.8 + 0.4 * F.rnd()));
      }
    const kerb = (a, b, c, d) => {
      const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.9);
      for (let i = 0; i < n; i++) {
        const p = [lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n)],
          q = [lerp(a[0], b[0], (i + 1) / n), lerp(a[1], b[1], (i + 1) / n)],
          t = i % 2 ? [0.72, 0.46, 0.02] : BLACK,
          lift = (r, v) => at(r[0], r[1], v);
        F.q(lift(p, -0.1), lift(q, -0.1), lift(q, 0.26), lift(p, 0.26), t);
        F.q(lift(p, 0.26), lift(q, 0.26), at(q[0] + c, q[1] + d, 0.26), at(p[0] + c, p[1] + d, 0.26), t);
      }
    };
    kerb([9, 5.5], [9, 20.5], 0.25, 0);
    kerb([9, 20.5], [39, 20.5], 0, -0.25);
    const [fu, fw] = [14.1, 15.7],
      gy = ground(F, ctx, fu, fw);
    F.lathe(
      fu,
      fw,
      [
        [3.7, gy - 0.3],
        [3.7, gy + 0.5],
        [3.35, gy + 0.5],
        [3.35, gy + 0.3],
      ],
      16,
      [0.42, 0.38, 0.33],
    );
    F.lathe(
      fu,
      fw,
      [
        [3.35, gy + 0.34],
        [0.5, gy + 0.36],
      ],
      16,
      [0.02, 0.05, 0.07],
    );
    F.lathe(
      fu,
      fw,
      [
        [0.5, gy],
        [0.35, gy + 1.1],
        [1.2, gy + 1.35],
        [1.25, gy + 1.45],
        [0.2, gy + 1.45],
        [0.12, gy + 2],
      ],
      10,
      [0.5, 0.45, 0.4],
    );
    postAt(F, ctx, fu, fw, 3.7);
  }

  // --- the street front: gates and wall, in map positions
  const Y = (x, z) => ctx.y(x, z) + 0.15,
    wallPeach = mul(PEACH, 0.8),
    fence = (P, fine) => {
      for (const [a, b] of pieces(P, fine ? 3.4 : 9)) {
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]),
          ya = Y(...a),
          f = new Fr(g, a[0], 0, a[1], Math.atan2(b[0] - a[0], -(b[1] - a[1])), F.rnd), // seen from outside, a is on the left
          yb = Y(...b),
          k = 0.75 + F.rnd() * 0.35,
          n = fine ? 3 : 1;
        for (let i = 0; i < n; i++)
          f.q(
            [0, ya - 0.4 * !i + (1.85 * i) / n, 0],
            [L, yb - 0.4 * !i + (1.85 * i) / n, 0],
            [L, yb + (1.85 * (i + 1)) / n, 0],
            [0, ya + (1.85 * (i + 1)) / n, 0],
            mul(wallPeach, k * 0.55),
            mul(wallPeach, k),
          );
        f.q(
          [L, yb - 0.4, -0.24],
          [0, ya - 0.4, -0.24],
          [0, ya + 1.85, -0.24],
          [L, yb + 1.85, -0.24],
          mul(wallPeach, k * 0.7),
        );
        f.q([0, ya + 1.85, 0.04], [L, yb + 1.85, 0.04], [L, yb + 1.85, -0.28], [0, ya + 1.85, -0.28], mul(PEACH, 0.6));
        ctx.collide.segment(a[0], a[1], b[0], b[1], 'wall');
      }
    },
    pillar = (x, z, h) => {
      const f = new Fr(g, x, Y(x, z), z, h, F.rnd),
        s = 0.4;
      f.bx(-s, s, -0.4, 2.35, -s, s, mul(PEACH, 0.62), 'bt', mul(PEACH, 0.95));
      f.bx(-s - 0.1, s + 0.1, 2.35, 2.52, -s - 0.1, s + 0.1, mul(TOWER, 0.75), '');
      f.lathe(
        0,
        0,
        [
          [0.7, 2.52],
          [0.3, 2.86],
          [0, 2.9],
        ],
        4,
        mul(TOWER, 0.6),
        true,
        PI / 4,
      );
      f.lathe(
        0,
        0,
        [
          [0.05, 2.86],
          [0.05, 3.08],
          [0.1, 3.12],
        ],
        5,
        BLACK,
      );
      f.lathe(
        0,
        0,
        [
          [0.09, 3.12],
          [0.27, 3.34],
        ],
        6,
        lit(8, 6.2, 3.6),
      );
      f.lathe(
        0,
        0,
        [
          [0.3, 3.34],
          [0.09, 3.46],
          [0.03, 3.62],
        ],
        6,
        STEEL,
      );
      ctx.collide.post(x, z, 0.5, 'pier');
    },
    // a leaf of black bars from its hinge at a towards b
    leaf = (a, b) => {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]),
        f = new Fr(g, a[0], Y(...a), a[1], Math.atan2(b[0] - a[0], -(b[1] - a[1])), F.rnd),
        K = [0.014, 0.014, 0.017];
      for (const v of [0.12, 0.85, 1.92]) f.bx(0, L, v, v + 0.07, -0.03, 0.03, K, '');
      for (const u of [0, L - 0.06]) f.bx(u, u + 0.06, 0.1, 2.05, -0.03, 0.03, K, 'b');
      for (let i = 1, n = Math.round(L / 0.15); i < n; i++)
        f.f((L * i) / n - 0.012, (L * i) / n + 0.012, 0.15, 1.95, 0, K);
      ctx.collide.segment(a[0], a[1], b[0], b[1], 'fence');
    },
    // x of the four pillars, z; the two middle ones stand beside the drive
    gate = (X, z) => {
      for (const x of X) pillar(x, z, PI / 2);
      leaf([X[0] + 0.45, z], [X[1] - 0.45, z]);
      leaf([X[2] + 0.45, z], [X[3] - 0.45, z]);
      leaf([X[1] + 0.35, z - 0.45], [X[1] + 0.1, z - 3.3]);
      leaf([X[2] - 0.35, z - 0.45], [X[2] - 0.1, z - 3.3]);
      ctx.light((X[1] + X[2]) / 2, Y((X[1] + X[2]) / 2, z) + 3, z + 0.6, [70, 54, 32], 11);
    };
  gate([-3603.4, -3600.9, -3593.9, -3591.6], 2012.8);
  gate([-3560.9, -3556.6, -3547.6, -3545.6], 2011.6); // wide enough for the drive as the map has it
  fence(
    [
      [-3628.4, 1924],
      [-3623.7, 2018.4],
      [-3604.6, 2017.6],
      [-3603.4, 2015.4],
      [-3603.4, 2012.9],
    ],
    true,
  );
  fence(
    [
      [-3591.4, 2012.9],
      [-3589.3, 2014.9],
      [-3586.5, 2016.3],
      [-3565, 2015.4],
      [-3562.3, 2013.6],
      [-3561.2, 2011.9],
    ],
    true,
  );
  fence(
    [
      [-3545.4, 2011.9],
      [-3545.4, 2014.3],
      [-3541, 2014.4],
      [-3543.6, 1913.5],
      [-3628.7, 1918.1],
      [-3628.4, 1924],
    ],
    false,
  );

  // --- light and walls to bump into
  const L1 = [120, 84, 46];
  glowAt(F, ctx, -2.2, 3.6, 1.5, L1, 15);
  glowAt(F, ctx, 3, 5.2, 9.5, [120, 90, 54], 15); // the name on the porch
  glowAt(F, ctx, 6.5, 13.4, 3.5, [120, 14, 10], 15); // the sign colours the wall below it
  glowAt(F, ctx, 30, 16.5, -5.5, [110, 74, 40], 15);
  for (const u of [16, 25, 34]) glowAt(F, ctx, u, 2.2, 5, [95, 64, 32], 15);
  for (const [a, b, c, d] of [
    [0, 0.1, 12.3, 0.1],
    [12.3, 0.1, 12.3, -1.4],
    [12.3, -1.4, X, -1.4],
    [X, -1.4, E, -3.6],
    [E, -3.6, E, -38],
    [E, -38, 48.5, -38],
    [48.5, -38, 48.5, -47],
    [48.5, -47, 44, -56.5],
    [44, -56.5, 0, -56.5],
    [0, -56.5, 0, 0.1],
  ])
    wallOf(F, ctx, a, b, c, d);
}

// Kothrud Stand (kai. Dhondiba Sutar bus stand): a hall bent round more than a quarter circle, open at both ends for the buses, shops towards Karve Road.
// l is the middle of the circle, h looks at Karve Road. The hall lies behind it, 18 to 30 m away, 70 degrees to each side.
function kstand(g, l, ctx) {
  const F = frame(g, l, ctx),
    A = (70 * PI) / 180,
    N = 14,
    R0 = 18,
    R1 = 30,
    H = 6.2, // ceiling
    T = 8.4, // roof
    WASH = [0.56, 0.46, 0.38],
    MUST = [0.46, 0.25, 0.035],
    DADO = [0.12, 0.018, 0.02],
    SILVER = [0.5, 0.53, 0.57],
    SEAM = [0.06, 0.065, 0.075],
    CEIL = [0.4, 0.36, 0.3],
    GRILL = [0.025, 0.022, 0.02],
    pol = (r, a) => [r * Math.sin(a), -r * Math.cos(a)],
    // a piece of floor from r0 to r1; seen from above when r0 is the inner one, from below when it is the outer one
    flat = (r0, r1, a, b, v, t) => {
      const [p, q, s, o] = [pol(r0, a), pol(r0, b), pol(r1, b), pol(r1, a)];
      F.q([p[0], v, p[1]], [q[0], v, q[1]], [s[0], v, s[1]], [o[0], v, o[1]], t);
    };
  // --- the hall, in 14 straight pieces: outer wall with two rows of barred openings, inner wall, ceiling, beams, tube lights
  for (let i = 0; i < N; i++) {
    const a = -A + (2 * A * i) / N,
      b = -A + (2 * A * (i + 1)) / N,
      m = (a + b) / 2,
      c = Math.cos((b - a) / 2),
      s = Math.sin((b - a) / 2),
      f = F.at(0, 0, 0, m + PI), // w is now the distance from the middle, seen from outside
      x = R1 * s,
      o = x - 0.55,
      w = R1 * c,
      k = 0.9 + F.rnd() * 0.15;
    for (const [v0, v1] of [
      [-1.2, 2.3],
      [3.7, 4.5],
    ]) {
      f.f(-o, o, v0, v1, w, mul(WASH, k * 0.72), mul(WASH, k));
      f.q([o, v0, w - 0.3], [-o, v0, w - 0.3], [-o, v1, w - 0.3], [o, v1, w - 0.3], v0 < 0 ? DADO : MUST);
      f.q([-o, v1, w], [o, v1, w], [o, v1, w - 0.3], [-o, v1, w - 0.3], mul(WASH, 0.8));
    }
    for (const e of [-1, 1]) {
      const [p, q] = e < 0 ? [-x, -o] : [o, x];
      f.f(p, q, -1.2, 6.1, w, mul(WASH, 0.7 * k), mul(WASH, k));
      f.q([q, -1.2, w - 0.3], [p, -1.2, w - 0.3], [p, H, w - 0.3], [q, H, w - 0.3], mul(MUST, 0.7), MUST);
      f.q([e * o, -1.2, w], [e * o, -1.2, w - 0.3], [e * o, 6.1, w - 0.3], [e * o, 6.1, w], mul(WASH, 0.6));
    }
    f.f(-x - 0.012, x + 0.012, 6.1, T, w + 0.12, mul(WASH, 0.95 * k), mul(WASH, 1.1 * k));
    f.q([-x, 6.1, w - 0.3], [x, 6.1, w - 0.3], [x, 6.1, w + 0.12], [-x, 6.1, w + 0.12], mul(WASH, 0.5));
    f.bx(-x - 0.03, x + 0.03, T, T + 0.2, w - 0.2, w + 0.3, mul(WASH, 1.1), 'lrb');
    streaks(f, -x, x, T, 1.3, w + 0.12, mul(WASH, 1.05 * k), 2);
    for (const [v0, v1] of [
      [2.3, 3.7],
      [4.5, 6.1],
    ]) {
      for (let j = 1; j < 10; j++) f.f(lerp(-o, o, j / 10) - 0.02, lerp(-o, o, j / 10) + 0.02, v0, v1, w - 0.12, GRILL);
      for (const q of [0.33, 0.67]) f.f(-o, o, lerp(v0, v1, q) - 0.02, lerp(v0, v1, q) + 0.02, w - 0.12, GRILL);
    }
    const y = R0 * s;
    f.f(-y, y, -1.2, 1.7, R0 * c, mul(DADO, 0.7), DADO);
    f.f(-y, y, 1.7, H, R0 * c, mul(MUST, 0.8), MUST);
    flat(R1, R0, a, b, H, CEIL);
    flat(R0 - 0.5, R1, a, b, T, [0.15, 0.14, 0.13]);
    // where people wait, along both walls
    for (const [r0, r1] of [
      [R0, 21.9],
      [28.85, R1 - 0.3],
    ]) {
      const e = Math.max(...[a, b].flatMap((q) => [r0, r1].map((r) => ground(F, ctx, ...pol(r, q))))) + 0.12;
      flat(r0, r1, a, b, e, [0.24, 0.22, 0.2]);
      const r = r0 === R0 ? r1 : r0,
        [p, q] = r0 === R0 ? [pol(r, b), pol(r, a)] : [pol(r, a), pol(r, b)];
      F.q([p[0], e - 0.9, p[1]], [q[0], e - 0.9, q[1]], [q[0], e, q[1]], [p[0], e, p[1]], [0.6, 0.42, 0.04]);
    }
    if (i) {
      const d = F.at(0, 0, 0, a + PI);
      d.bx(-0.22, 0.22, H - 0.75, H, R0, R1 - 0.3, mul(CEIL, 0.62), 'fktb');
      d.q(
        [-0.22, H - 0.75, R0],
        [0.22, H - 0.75, R0],
        [0.22, H - 0.75, R1 - 0.3],
        [-0.22, H - 0.75, R1 - 0.3],
        mul(CEIL, 1.25),
      );
    }
    for (const r of [21.6, 26.6]) f.bx(-0.62, 0.62, H - 0.86, H - 0.8, r - 0.05, r + 0.05, COOL, 't');
    wallOf(F, ctx, ...pol(R1, a), ...pol(R1, b));
    wallOf(F, ctx, ...pol(R0, a), ...pol(R0, b));
  }
  for (const a of [0.95, 0.35, -0.35, -0.95]) {
    const [u, w] = pol(24, a);
    glowAt(F, ctx, u, H - 1.4, w, [120, 134, 142], 15);
  }
  for (const [r, a, k] of [
    [19.6, 0.62, 'person3'],
    [19.9, 0.56, 'person1'],
    [19.2, 0.12, 'bench'],
    [20.1, 0.02, 'person4'],
    [19.7, -0.3, 'person2'],
    [19.2, -0.5, 'bench'],
    [20, -0.72, 'person5'],
  ]) {
    const [u, w] = pol(r, a),
      p = F.P(u, 0, w);
    ctx.prop(k, p[0], p[2], F.h + PI + a, 1, F.rnd(), F.o[1] + ground(F, ctx, u, w) + 0.12);
  }
  // --- the two mouths: silver pillars and a deep silver board with the name
  for (const e of [-1, 1]) {
    const [u, w] = pol((R0 + R1) / 2, e * A),
      f = F.at(u, 0, w, e * (A - PI / 2)),
      panel = (u0, u1, v0, v1, w0, w1, n, t = SILVER) => {
        f.bx(u0, u1, v0, v1, w0, w1, mul(t, 0.8), 'b', t);
        for (let i = 1; i < n; i++)
          f.f(lerp(u0, u1, i / n) - 0.02, lerp(u0, u1, i / n) + 0.02, v0, v1, w1 + 0.015, SEAM);
      };
    for (const s of [-1, 1]) {
      const far = s === -e ? 8.1 : 7, // beside the shops the pillar is wider
        [p, q] = s < 0 ? [-far, -5.6] : [5.6, far];
      panel(p, q, -1.2, 6.1, -0.6, 0.7, 2);
      for (const v of [1.4, 3.8]) f.f(p, q, v, v + 0.04, 0.72, SEAM);
      postAt(f, ctx, s * 6.4, 0, 0.75, 'pier');
    }
    panel(-7.4, 7.4, 6, 8.9, -0.8, 1.7, 11);
    f.q([-7.4, 6, -0.8], [7.4, 6, -0.8], [7.4, 6, 1.7], [-7.4, 6, 1.7], mul(SILVER, 0.5));
    for (let i = 1; i < 11; i++) {
      const x = -7.4 + (14.8 * i) / 11;
      f.q([x - 0.02, 5.985, -0.8], [x + 0.02, 5.985, -0.8], [x + 0.02, 5.985, 1.7], [x - 0.02, 5.985, 1.7], SEAM);
    }
    f.bx(-7.5, 7.5, 8.9, 9, -0.9, 1.8, mul(SILVER, 1.15), 'b');
    const gold = lit(0.95, 0.62, 0.2),
      dark = [0.05, 0.035, 0.015];
    for (const [t, x, v, z] of [
      ['kst', 0.1, 7.6, 1.12],
      ['kot', 0.9, 6.45, 1.0],
    ]) {
      f.txt(t, x + 0.05, v - 0.05, 1.74, z, dark);
      f.txt(t, x, v, 1.82, z, gold);
    }
    glowAt(f, ctx, 0, 6.8, 6, [92, 88, 80], 14);
  }
  // --- shops towards Karve Road: raised terrace, blank lit fronts, glass above, a white wave of a roof
  {
    const W = -6,
      X = 15.4,
      n = 6,
      b = (2 * X) / n,
      boards = [
        lit(0.85, 0.1, 0.08),
        lit(0.7, 0.68, 0.6),
        lit(0.08, 0.42, 0.2),
        lit(0.85, 0.52, 0.1),
        lit(0.1, 0.22, 0.75),
        lit(0.7, 0.68, 0.6),
      ];
    F.bx(-X, X, -1.2, 0.7, W, W + 2.3, [0.07, 0.1, 0.085], 'bk', [0.12, 0.16, 0.14]);
    F.rail(-X, -2, 0.7, 0.95, W + 2.2, STEEL, 0.9, 0.05);
    F.rail(2, X, 0.7, 0.95, W + 2.2, STEEL, 0.9, 0.05);
    F.steps(-2, 2, -0.6, 0.55, W + 2.3, W + 3.7, 4, [0.2, 0.23, 0.21]);
    F.f(-X, X, 0.7, T, W, [0.1, 0.1, 0.11]);
    for (let i = 0; i < n; i++) {
      const a = -X + i * b,
        shut = i === 1 || i === 4;
      if (shut) {
        for (let k = 0; k < 7; k++)
          F.f(a + 0.3, a + b - 0.3, 0.7 + k * 0.36, 1.06 + k * 0.36, W + 0.04, mul(STEEL, 0.35), mul(STEEL, 0.75));
      } else {
        F.f(a + 0.3, a + b - 0.3, 0.7, 3.2, W + 0.04, lit(1.1, 0.95, 0.68), lit(1.9, 1.65, 1.2));
        for (const q of [0.34, 0.67])
          F.f(lerp(a, a + b, q) - 0.03, lerp(a, a + b, q) + 0.03, 0.7, 3.2, W + 0.08, BLACK);
        for (let k = 0; k < 3; k++)
          F.f(a + 0.7 + k * 1.6, a + 1.5 + k * 1.6, 0.7, 1.6 + F.rnd() * 0.8, W + 0.06, [0.12, 0.08, 0.07]);
      }
      F.bx(
        a + 0.2,
        a + b - 0.2,
        3.2,
        4.35,
        W,
        W + 0.75,
        shut ? boards[i].map((v) => GLOW + (v - GLOW) * 0.3) : boards[i],
        '',
      );
      // upstairs: glass, a few rooms lit
      for (let k = 0; k < 3; k++) {
        const c = a + (k * b) / 3,
          on = F.rnd() < 0.35;
        F.f(
          c + 0.05,
          c + b / 3 - 0.05,
          4.6,
          7,
          W + 0.05,
          on ? lit(0.55, 0.62, 0.6) : [0.03, 0.05, 0.06],
          on ? lit(0.95, 1.02, 0.95) : [0.07, 0.1, 0.12],
        );
      }
      F.f(a, a + b, 5.75, 5.82, W + 0.09, STEEL);
    }
    for (let i = 0; i <= n; i++) F.bx(-X + i * b - 0.25, -X + i * b + 0.25, 0.7, 4.6, W, W + 0.55, SILVER, 'kbt');
    // the wave, as a section [w, v]
    const S = [
        [W, 7.1],
        [W + 1.3, 6.85],
        [W + 2.6, 7.1],
        [W + 3.7, 7.9],
        [W + 4.5, 9.2],
      ],
      WH = [0.62, 0.62, 0.6];
    for (let j = 0; j < 6; j++) {
      const p = lerp(-X, X, j / 6),
        q = lerp(-X, X, (j + 1) / 6);
      for (let i = 0; i < 4; i++) {
        const [a, c] = [S[i], S[i + 1]];
        F.q(
          [p, a[1], a[0]],
          [q - 0.04, a[1], a[0]],
          [q - 0.04, c[1], c[0]],
          [p, c[1], c[0]],
          mul(WH, 0.9 - 0.1 * i),
          mul(WH, 0.8 - 0.1 * i),
        );
      }
      for (const u of [0.25, 0.75])
        F.bx(lerp(p, q, u) - 0.12, lerp(p, q, u) + 0.12, 6.8, 6.86, W + 1.3, W + 1.54, lit(8, 7, 5), 't');
      F.f(p, q, 9.15, 9.35, S[4][0] + 0.02, WH);
    }
    F.q([-X, 9.3, W + 4.5], [X, 9.3, W + 4.5], [X, 9.3, W], [-X, 9.3, W], mul(WH, 0.5));
    for (const u of [-X, X])
      F.at(u, 0, 0, u < 0 ? PI / 2 : -PI / 2).poly(
        [...S, [W, 9.3]].map(([w, v]) => [u < 0 ? w : -w, v]),
        0,
        mul(WH, 0.6),
      );
    F.q([-X, T, W], [X, T, W], [X, T, -18], [-X, T, -18], [0.15, 0.14, 0.13]);
    F.bx(-X, X, T, 9.3, W - 0.3, W, WASH, 'b');
    for (const u of [-11, 0, 11]) glowAt(F, ctx, u, 3.4, W + 4, [105, 92, 68], 14);
    wallOf(F, ctx, -X, W + 2.3, X, W + 2.3);
    for (const u of [-X, X]) wallOf(F, ctx, u, W + 2.3, u, W);
  }
}
// ===== Karve Putala, the usual metro station with its street entrance, and the gate of Mrutyunjayeshwar Mandir =====
// a frame whose wall is bent round an upright axis: u runs along the wall, the middle lies where it did. R > 0: hollow towards you, R < 0: bulging
const bent = (F, R) =>
  Object.assign(Object.create(F), { P: (u, v, w) => F.P(Math.sin(u / R) * (R - w), v, R - Math.cos(u / R) * (R - w)) });
// a figure from sculpt.mjs, standing at the origin of the frame, brighter where polished metal faces you
function placeFigure(F, M, t) {
  const n0 = F.g.n;
  for (let i = 0; i < M.p.length; i += 3) {
    const [x, y, z] = [M.n[i], M.n[i + 1], M.n[i + 2]];
    F.g.v(F.P(M.p[i], M.p[i + 1], M.p[i + 2]), [F.U[0] * x + F.N[0] * z, y, F.U[1] * x + F.N[1] * z], [0, 0], {
      tone: mul(t, 0.85 + 0.25 * y + 0.8 * Math.max(0, 0.45 * y + 0.89 * z) ** 6),
    });
  }
  for (const i of M.i) F.g.idx.push(n0 + i);
}
const pipe = (F, pts, r, t, n = 5) =>
  F.tube(
    pts.map((p) => [...p, r]),
    n,
    t,
  );
// a shrub: loose leaves in a ball, seen from both sides
const shrub = (F, ctx, u, v, w, r, h, n, t) => {
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + ctx.rnd(),
      y = ctx.rnd(),
      q = r * Math.sqrt(Math.max(0.1, 1 - (y * 1.7 - 0.75) ** 2)) * (0.6 + ctx.rnd() * 0.5),
      b = 0.07 + ctx.rnd() * 0.07,
      c = [u + Math.sin(a) * q, v + y * h, w + Math.cos(a) * q],
      k = mul(t, (0.5 + y) * (0.6 + ctx.rnd() * 0.9)),
      p = [
        [c[0] - Math.cos(a) * b, c[1] - b * 0.5, c[2] + Math.sin(a) * b],
        [c[0] + Math.cos(a) * b, c[1] - b * 0.2, c[2] - Math.sin(a) * b],
        [c[0] + Math.sin(a) * b, c[1] + b * 1.5, c[2] + Math.cos(a) * b],
      ];
    F.tri(...p, k);
    F.tri(p[1], p[0], p[2], k);
  }
};

// Maharshi Karve at the head of Karve Road. Photographs show Borse Building behind the wall, so he looks east, at the traffic coming down Karve Road
let karveCache = null;
function karve(g, l, ctx) {
  const F = frame(g, l, ctx),
    COPPER = [0.3, 0.125, 0.075],
    OCHRE = [0.35, 0.19, 0.055],
    SLATE = [0.035, 0.085, 0.078],
    CAP = [0.24, 0.27, 0.26],
    GR = [0.011, 0.011, 0.013],
    gold = [0.7, 0.47, 0.13],
    YEL = [0.72, 0.45, 0.02],
    TP = 1.95, // top of the podium
    WT = 6.35, // top of the wall
    R = 4.3,
    A = 3.05; // the wall: radius, half its length
  // the wall: narrow upright slabs of green stone, two nested frames of ochre stone
  const W = bent(F.at(0, 0, -2.35), R),
    n = 30,
    at = (i) => lerp(-A, A, i / n);
  for (let i = 0; i < n; i++)
    for (const [a, b] of [
      [TP - 0.05, 2.9],
      [2.9, 4.35],
      [4.35, WT],
    ])
      W.f(at(i), at(i + 1), a, b, 0, mul(SLATE, 0.62 + ctx.rnd() * 0.5), mul(SLATE, 0.85 + ctx.rnd() * 0.5));
  for (let i = 0; i < 10; i++) {
    const [a, b] = [lerp(-A, A, i / 10), lerp(-A, A, (i + 1) / 10)];
    W.q([b, -1, -0.32], [a, -1, -0.32], [a, WT, -0.32], [b, WT, -0.32], mul(SLATE, 0.7), mul(SLATE, 1.1));
    W.f(a, b, WT - 0.02, WT + 0.05, 0.03, CAP);
    W.q([a, WT - 0.02, -0.02], [b, WT - 0.02, -0.02], [b, WT - 0.02, 0.03], [a, WT - 0.02, 0.03], CAP);
    W.q([a, WT + 0.05, 0.03], [b, WT + 0.05, 0.03], [b, WT + 0.05, -0.35], [a, WT + 0.05, -0.35], CAP);
  }
  for (const s of [-1, 1]) {
    const e = [
      [s * A, -1, s * 0.0],
      [s * A, -1, -0.32],
      [s * A, WT + 0.05, -0.32],
      [s * A, WT + 0.05, 0],
    ];
    W.q(...(s > 0 ? e : [e[1], e[0], e[3], e[2]]), mul(CAP, 0.8), CAP);
  }
  for (const [i0, top] of [
    [3, 5.5],
    [8, 4.35],
  ]) {
    const j = n - i0;
    for (const i of [i0, j - 1])
      for (const [a, b] of [
        [TP, 3.3],
        [3.3, top],
      ])
        W.f(at(i) - 0.02, at(i + 1) + 0.02, a, b, 0.03, mul(OCHRE, 0.75 + ctx.rnd() * 0.2), mul(OCHRE, 1.05));
    for (let i = i0; i < j; i++)
      W.f(at(i), at(i + 1), top - 0.26, top, 0.032, mul(OCHRE, 0.85 + ctx.rnd() * 0.3), mul(OCHRE, 1.05));
  }
  // joints between the slabs; the name in white, left and right of his head, which would hide a syllable from Karve Road
  for (let i = 1; i < n; i++) W.f(at(i) - 0.012, at(i) + 0.012, TP, WT - 0.02, 0.012, mul(SLATE, 0.3));
  for (const [k, u, al] of [
    ['kar4', -0.64, 1],
    ['kar5', 0.64, -1],
  ])
    W.txt(k, u, 5.78, 0.06, 0.44, lit(1.15, 1.15, 1.1), { al, fit: 2.2 });
  // podium: courses of ochre tiles over green stone
  const PW = 2.3,
    PF = 1.15;
  F.bx(-PW, PW, -1, TP - 0.72, -2.6, PF - 0.06, SLATE, 'bkt');
  for (let i = 0; i < 6; i++)
    F.bx(-PW, PW, TP - 0.72 + i * 0.12, TP - 0.615 + i * 0.12, -2.6, PF, mul(OCHRE, 0.8 + ctx.rnd() * 0.3), 'bkt');
  F.f(-PW, PW, TP - 0.72, TP, PF - 0.02, [0.6, 0.42, 0.12]);
  F.bx(-PW - 0.04, PW + 0.04, TP - 0.01, TP + 0.04, -2.6, PF + 0.05, CAP, 'k');
  for (let i = 0; i < 16; i++) {
    const u = lerp(-PW, PW, (i + 0.5) / 16);
    F.f(u - 0.03, u + 0.03, -0.3, TP - 0.74, PF - 0.05, OCHRE);
  }
  // plinth of polished black stone, in two tiers
  const tier = (a, b, v0, v1) => {
    for (let k = 0; k < 4; k++) {
      const f = F.at(0, 0, 0, (k * PI) / 2);
      f.q([-a, v0, a], [a, v0, a], [b, v1, b], [-b, v1, b], mul(GR, 1.8), mul(GR, 1.1));
    }
    F.q([-b, v1, b], [b, v1, b], [b, v1, -b], [-b, v1, -b], mul(GR, 2.2));
  };
  tier(1.02, 0.84, TP + 0.04, TP + 0.68);
  tier(0.87, 0.8, TP + 0.68, TP + 0.99);
  F.txt('kar1', 0, TP + 0.83, 0.862, 0.145, gold, { fit: 1.36 });
  F.txt('kar2', -0.42, TP + 0.725, 0.872, 0.08, gold, { fit: 0.62 });
  F.txt('kar3', 0.42, TP + 0.725, 0.872, 0.08, gold, { fit: 0.62 });
  // the figure on its slab, 2.8 m tall; glasses, buttons and stick
  const S = 1.55,
    B = F.at(0, TP + 0.99, 0);
  B.bx(-0.45, 0.45, 0, 0.12, -0.38, 0.42, mul(COPPER, 0.75), 'b', COPPER);
  const f = B.at(0, 0.12, 0),
    M = (karveCache ??= unpackFigure(KARVE, S)),
    k = (p) => p.map((v) => v * S);
  placeFigure(f, M, COPPER);
  for (const s of [-1, 1]) {
    const c = [s * 0.038, 1.632, 0.16];
    pipe(
      f,
      range(11, (i) => k([c[0] + Math.cos(i * 0.2 * PI) * 0.028, c[1] + Math.sin(i * 0.2 * PI) * 0.028, c[2]])),
      0.007,
      mul(COPPER, 0.3),
      3,
    );
    pipe(f, [k([s * 0.066, 1.64, 0.158]), k([s * 0.094, 1.64, 0.04])], 0.007, mul(COPPER, 0.3), 3);
  }
  pipe(f, [k([-0.011, 1.64, 0.164]), k([0.011, 1.64, 0.164])], 0.007, mul(COPPER, 0.3), 3);
  for (const [y, z] of [
    [1.36, 0.136],
    [1.25, 0.151],
    [1.14, 0.17],
    [1.03, 0.177],
    [0.92, 0.178],
  ])
    f.ball(...k([0.012, y, z]), 0.017, mul(COPPER, 0.6), 5, 1, 3);
  pipe(f, [k([-0.213, 1.08, 0.286]), k([-0.262, 0.0, 0.25])], 0.021, mul(COPPER, 0.8));
  // stairs on both sides, black rails, a low gate
  for (const s of [-1, 1]) {
    const [u0, u1] = s > 0 ? [PW + 0.05, PW + 1.2] : [-PW - 1.2, -PW - 0.05],
      m = 10,
      z0 = -1.2,
      z1 = 2.1;
    for (let i = 0; i < m; i++) {
      const v = (TP * (i + 1)) / m,
        z = lerp(z1, z0, i / m);
      F.f(u0, u1, v - TP / m, v - 0.03, z, OCHRE);
      F.f(u0, u1, v - 0.03, v, z + 0.02, CAP);
      F.q([u0, v, z + 0.02], [u1, v, z + 0.02], [u1, v, z - 0.34], [u0, v, z - 0.34], CAP);
    }
    F.bx(u0, u1, -1, TP, -2.2, z0 - 0.33, SLATE, 'b', CAP);
    const o = s > 0 ? u1 : u0,
      e = [
        [o, -1, z1],
        [o, -1, z0],
        [o, TP, z0],
        [o, 0.05, z1],
      ];
    F.q(...(s > 0 ? e : [e[1], e[0], e[3], e[2]]), SLATE);
    for (const u of [u0 + 0.04, u1 - 0.04]) {
      for (const h of [0.45, 0.95])
        pipe(
          F,
          [
            [u, h, z1 + 0.1],
            [u, TP + h, z0],
          ],
          0.032,
          BLACK,
          4,
        );
      for (const q of [0, 0.5, 1])
        pipe(
          F,
          [
            [u, TP * q, lerp(z1 + 0.1, z0, q)],
            [u, TP * q + 0.95, lerp(z1 + 0.1, z0, q)],
          ],
          0.032,
          BLACK,
          4,
        );
    }
    F.rail(u0 + 0.05, u1 - 0.05, 0.02, 0.92, z1 + 0.14, BLACK, 0.24, 0.03, 0.05);
  }
  // planter in front: bulging low wall with ochre pinstripes, yellow pipe fence, shrubs
  const Q = bent(F.at(0, 0, 3.6), -8),
    E = 3.6,
    H = 1.0,
    m = 18;
  for (let i = 0; i < m; i++) {
    const [a, b] = [lerp(-E, E, i / m), lerp(-E, E, (i + 1) / m)];
    Q.f(a, b, -0.8, H, 0, mul(SLATE, 0.8), mul(SLATE, 1.1 + ctx.rnd() * 0.3));
    Q.f(b - 0.07, b, -0.4, H, 0.015, OCHRE);
    if (i % 2) continue;
    const c = b + E / 9;
    Q.f(a, c, H, H + 0.05, 0.05, CAP);
    Q.q([a, H + 0.05, 0.05], [c, H + 0.05, 0.05], [c, H + 0.05, -0.3], [a, H + 0.05, -0.3], CAP);
    Q.q([a, H - 0.1, -0.3], [c, H - 0.1, -0.3], [c, H - 0.1, -2.6], [a, H - 0.1, -2.6], [0.05, 0.04, 0.03]);
  }
  for (const s of [-1, 1]) {
    const p = Q.P(s * E, 0, 0),
      w = (p[0] - F.o[0]) * F.N[0] + (p[2] - F.o[2]) * F.N[1],
      u = (p[0] - F.o[0]) * F.U[0] + (p[2] - F.o[2]) * F.U[1],
      e = [
        [u, -0.8, w],
        [u, -0.8, 2.15],
        [u, H, 2.15],
        [u, H, w],
      ];
    F.q(...(s > 0 ? e : [e[1], e[0], e[3], e[2]]), SLATE);
  }
  for (let i = 0; i < 4; i++) {
    const u = -2.75 + i * 1.8,
      hi = 0.72,
      lo = 0.44,
      a = u - 0.52,
      b = u + 0.52,
      v = H + 0.05;
    pipe(
      Q,
      [
        [a, v, -0.12],
        [a, v + hi, -0.12],
        [b, v + hi, -0.12],
        [b, v, -0.12],
      ],
      0.055,
      YEL,
    );
    if (i === 3) break;
    pipe(
      Q,
      [
        [b + 0.2, v, -0.12],
        [b + 0.2, v + lo, -0.12],
        [b + 0.58, v + lo, -0.12],
        [b + 0.58, v, -0.12],
      ],
      0.045,
      YEL,
      4,
    );
    for (const y of [0.1, 0.28])
      for (const [c, d] of [
        [b, b + 0.2],
        [b + 0.58, b + 0.76],
      ])
        pipe(
          Q,
          [
            [c, v + y, -0.12],
            [d, v + y, -0.12],
          ],
          0.035,
          YEL,
          4,
        );
  }
  for (let i = 0; i < 14; i++)
    shrub(
      F,
      ctx,
      lerp(-3.1, 3.1, i / 13),
      H - 0.1,
      2 + (i % 3) * 0.42,
      0.36,
      0.45 + ctx.rnd() * 0.6,
      26,
      i % 4 === 1 ? [0.12, 0.16, 0.02] : [0.04, 0.11, 0.03],
    );
  // warm lamps at his feet, turned up at him and at the wall
  for (const u of [-1.75, 1.75]) {
    F.bx(u - 0.16, u + 0.16, TP + 0.04, TP + 0.24, 0.72, 0.9, BLACK, 'b');
    F.q(
      [u - 0.14, TP + 0.245, 0.89],
      [u + 0.14, TP + 0.245, 0.89],
      [u + 0.14, TP + 0.245, 0.73],
      [u - 0.14, TP + 0.245, 0.73],
      lit(14, 9.5, 5),
    );
    glowAt(F, ctx, u * 0.9, TP + 1.1, 3.4, [44, 30, 17], 9);
  }
  glowAt(F, ctx, 0, TP + 1.1, -1.1, [20, 13, 7], 8);
  glowAt(F, ctx, 0, 3.4, 6.4, [50, 34, 19], 13);
  block(F, ctx, -3.6, 3.6, -2.7, 3.2);
}

// ===== metro stations from map data: two shells of blue-green corrugated metal that rise past the platforms into the roof =====
const MTEAL = [0.012, 0.2, 0.19],
  NAVY = [0.012, 0.022, 0.09],
  METRO_RING = [
    [0.75, 0.2, 0.02],
    [0.85, 0.36, 0.02],
    [0.13, 0.42, 0.06],
    [0.05, 0.4, 0.16],
    [0.05, 0.38, 0.75],
    [0.05, 0.16, 0.6],
    [0.2, 0.05, 0.4],
    [0.5, 0.04, 0.3],
  ];
// a plain ring in the colours of the lines, no company's mark
const metroRing = (F, u, v, w, r, k = 1) => {
  for (let i = 0; i < 16; i++) {
    const p = (j, q) => {
      const a = PI - (j / 16) * 2 * PI - PI / 2;
      return [u + Math.cos(a) * q, v + Math.sin(a) * q, w];
    };
    F.q(
      p(i, r * 0.74),
      p(i + 1, r * 0.74),
      p(i + 1, r),
      p(i, r),
      lit(...METRO_RING[(7 - (i >> 1)) % 8].map((c) => c * k)),
    );
  }
};
// navy board: ring on a teal square, name in white, Marathi over English
const metroBoard = (F, n, u, v, w, W, H, k = 1) => {
  F.bx(u - W / 2, u + W / 2, v - H / 2, v + H / 2, w - 0.12, w, lit(...NAVY.map((c) => c * 1.5 * k)), 'k');
  F.f(u - W / 2, u - W / 2 + H, v - H / 2 + H * 0.08, v + H / 2, w + 0.02, lit(...MTEAL.map((c) => c * 1.3 * k)));
  metroRing(F, u - W / 2 + H * 0.5, v + H * 0.04, w + 0.04, H * 0.34, 1.6 * k);
  const c = u + H / 2,
    t = lit(1.7 * k, 1.7 * k, 1.75 * k);
  F.txt(n, c, v + H * 0.06, w + 0.04, H * 0.42, t, { fit: (W - H) * 0.86 });
  F.txt(n + 'E', c, v - H * 0.32, w + 0.04, H * 0.27, t, { fit: (W - H) * 0.86 });
};
// The inside of a shell, d metres behind its outline prof, measured at a right angle to each panel. Moved sideways and down by a fixed amount instead,
// a panel that slopes just that way lies in the same plane as its outside, and the two show in turns, dot by dot.
const within = (prof, d) => {
  const n = prof.slice(1).map(([w, v], i) => {
    const [a, b] = [w - prof[i][0], v - prof[i][1]],
      L = Math.hypot(a, b);
    return [-b / L, a / L];
  });
  return prof.map(([w, v], i) => {
    const p = n[Math.max(0, i - 1)],
      q = n[Math.min(n.length - 1, i)],
      k = d / (1 + p[0] * q[0] + p[1] * q[1]);
    return [w + (p[0] + q[0]) * k, v + (p[1] + q[1]) * k];
  });
};
function stationPlain(g, l, ctx) {
  const d = l.top ?? deckY(ctx, l.x, l.z),
    F = new Fr(g, l.x, d, l.z, l.h - PI / 2, ctx.rnd),
    X = 66,
    CRM = [0.55, 0.4, 0.17],
    BL = [0.36, 0.34, 0.3],
    WS = lit(0.5, 0.53, 0.54),
    prof = [
      [10.6, -7.0],
      [11.6, -6.2],
      [12.3, -4.4],
      [12.6, -1.4],
      [12.5, 2.4],
      [12.0, 5.8],
      [11.1, 7.7],
      [9.4, 8.7],
      [7.0, 8.95],
      [1.7, 8.5],
    ],
    N = 28;
  for (const s of [0, 1]) {
    const f = F.at(0, 0, 0, s * PI),
      skin = SKIN[l.look]; // j.js
    skin?.(f, s, X, prof);
    const back = within(prof, 0.1);
    for (let k = 0; k + 1 < prof.length && !LINED.includes(l.look); k++) {
      const [w0, v0] = prof[k],
        [w1, v1] = prof[k + 1],
        up = (v) => 0.3 + 0.9 * Math.max(0, 1 - (v + 7) / 14);
      for (let i = 0; i < N && !skin; i++) {
        const a = lerp(-X, X, i / N),
          b = lerp(-X, X, (i + 1) / N),
          q = i % 2 ? 0.84 : 1,
          c = (v) =>
            k > 5 ? [0.05 * q, 0.2 * q, 0.24 * q] : lit(0.035 * up(v) * q, 0.21 * up(v) * q, 0.27 * up(v) * q);
        f.q([a, v0, w0], [b, v0, w0], [b, v1, w1], [a, v1, w1], c(v0), c(v1));
      }
      // the inside, lit by the tubes over the platforms
      for (let i = 0; i < 6; i++) {
        const a = lerp(-X, X, i / 6),
          b = lerp(-X, X, (i + 1) / 6),
          c = (v) => lit(0.05 + 0.018 * (v + 7), 0.06 + 0.02 * (v + 7), 0.062 + 0.021 * (v + 7));
        f.q(
          [b, back[k][1], back[k][0]],
          [a, back[k][1], back[k][0]],
          [a, back[k + 1][1], back[k + 1][0]],
          [b, back[k + 1][1], back[k + 1][0]],
          c(v0),
          c(v1),
        );
      }
    }
    // pale edge of each shell, seen from down the road
    for (const u of skin ? [] : [-X, X])
      f.tube(
        prof.map(([w, v]) => [u, v, w, 0.17]),
        3,
        lit(0.22, 0.62, 0.72),
      );
    f.bx(-X, X, 7.9, 8.4, 1.6, 1.85, WS, '');
    // platform, its lights, glass at its back; white columns that branch like trees
    f.bx(-X + 1, X - 1, -0.5, 0.95, 4.7, 11, BL, 'k');
    f.bx(-X + 4, X - 4, 6.9, 7.0, 6.9, 7.1, COOL, '');
    f.q([X - 2, 0.95, 11.1], [-X + 2, 0.95, 11.1], [-X + 2, 2.1, 11.1], [X - 2, 2.1, 11.1], lit(0.1, 0.24, 0.3));
    for (let i = 0; i < 8; i++) {
      const u = lerp(-X + 1.5, X - 1.5, i / 7);
      f.bx(u - 0.17, u + 0.17, 0.95, 5, 8, 8.35, WS, 'tb');
      for (const [w, v] of [
        [11.3, 7.2],
        [3.4, 8.3],
      ])
        f.tube(
          [
            [u, 3.4, 8.2, 0.14],
            [u, 5.8, lerp(8.2, w, 0.35), 0.12],
            [u, v, w, 0.09],
          ],
          3,
          WS,
        );
    }
    // on the street side, over the traffic
    if (l.look === 'film') metroBoard(f, l.n, 0, -7.75, 11.2, 11, 1.6);
    else metroBoard(f, l.n, 0, -2.8, 12.8, 15, 3.1);
    // the end below the platform is blank concrete round the girder
    const e = F.at(s ? -X + 2 : X - 2, 0, 0, s ? PI / 2 : -PI / 2);
    for (const [a, b] of [
      [-10.5, -3.5],
      [-3.5, 3.5],
      [3.5, 10.5],
    ])
      for (const [c, h, k] of [
        [-6.1, -3.2, 0.85],
        [-3.2, -0.5, 1],
      ])
        e.f(a, b, c, h, 0, mul(BL, k * (0.88 + ctx.rnd() * 0.2)), mul(BL, k * 1.05));
    for (const u of [-1, 1]) {
      e.bx(u * 9 - 1.4, u * 9 + 1.4, -5.1, -4.7, 0, 0.4, BL, 'k');
      e.bx(u * 7.8 - 3, u * 7.8 + 3, -0.6, 0.97, -1, 0.35, CRM, 'k');
      e.f(u * 7.8 - 3, u * 7.8 + 3, 0.95, 2, 0.2, lit(0.1, 0.24, 0.3));
      e.bx(u * 7.8 - 3, u * 7.8 + 3, 2, 2.08, 0.15, 0.25, WS, 'k');
    }
    e.bx(-1.9, 1.9, -3.2, -2.1, 0, 1.5, CRM, 'k');
    metroBoard(e, l.n, -7.6, 3.3, 0.3, 5.6, 1.6);
    for (const u of [-9.2, -6]) e.bx(u - 0.07, u + 0.07, 0.95, 2.5, 0.02, 0.16, WS, 'tb');
  }
  // floor of the concourse, seen from the road below: cream beams, tubes between them
  F.bx(-X + 1, X - 1, -6.75, -6.1, -10.6, 10.6, CRM, 'bt');
  F.q([-X + 1, -6.75, -10.6], [X - 1, -6.75, -10.6], [X - 1, -6.75, 10.6], [-X + 1, -6.75, 10.6], [0.2, 0.18, 0.15]);
  const beam = (u) => F.bx(u - 0.8, u + 0.8, -7.5, -6.7, -10.2, 10.2, CRM, 't'),
    leg = (u, w, a, b) => {
      const gy = ground(F, ctx, u, w); // the building is level, the street is not
      F.bx(u - a, u + a, gy - 1.5, -7.4, w - b, w + b, CRM, 'tb');
      F.bx(u - a - 0.04, u + a + 0.04, gy - 1.5, gy + 1.5, w - b - 0.04, w + b + 0.04, BLACK, 'tb');
      postAt(F, ctx, u, w, 1.15, 'pier');
    };
  for (let u = -52.5; u <= 53; u += 15)
    for (const w of [-6, 6]) F.bx(u - 1.1, u + 1.1, -6.95, -6.85, w - 0.07, w + 0.07, COOL, 't');
  // one row of legs between the two halves of the street, or two rows wherever there was room. The map counts along the track, this frame against it
  for (const u of l.legs ?? new Set(l.posts.map((p) => p[0]))) beam(-u);
  for (const u of l.legs ?? []) leg(-u, 0, 1, 1);
  for (const [u, w] of l.posts ?? []) leg(-u, -w, 0.8, 0.6);
  for (const u of [-45, -15, 15, 45]) glowAt(F, ctx, u, -7.6, 0, [58, 64, 68], 15);
}

// street entrance of a station: stone portal with scalloped brackets, white panel with the name, stairs going up behind. l.n name, l.w half its width, l.side where the road runs: 1 right, -1 left
function metrogate(g, l, ctx) {
  const F = frame(g, l, ctx),
    X = l.w ?? 2.5,
    P = X > 2.2 ? 0.7 : 0.45,
    I = X - P,
    H = 3.5,
    T = 5.45,
    Z = -7.2,
    G = [0.2, 0.2, 0.18],
    W = [0.62, 0.62, 0.6],
    MAG = lit(0.62, 0.02, 0.34);
  // two steps, floor, stone posts in courses
  F.bx(-X, X, -1, 0.16, -1.5, 0.75, mul(G, 1.5), 'kb');
  F.bx(-X, X, 0.16, 0.32, -1.5, 0.35, mul(G, 1.5), 'kb');
  F.f(-X, X, 0.03, 0.13, 0.76, BLACK);
  F.f(-X, X, 0.19, 0.29, 0.36, BLACK);
  F.q([-I, 0.33, 0], [I, 0.33, 0], [I, 0.33, -3], [-I, 0.33, -3], mul(G, 1.7));
  for (const s of [-1, 1])
    for (let i = 0; i < 6; i++) {
      const a = s > 0 ? I : -X;
      F.bx(
        a,
        a + P,
        0.3 + (i * (H - 0.3)) / 6,
        0.3 + ((i + 1) * (H - 0.3)) / 6,
        -1.5,
        0,
        mul(G, 0.82 + ctx.rnd() * 0.4),
        'kbt',
      );
    }
  // brackets: three hollow scallops from the post out to the lintel
  for (const s of [-1, 1]) {
    const e = [
        [0, 1.35],
        [0.1, 1.33],
        [0.2, 1.2],
        [0.16, 1.05],
        [0.22, 0.75],
        [0.36, 0.52],
        [0.5, 0.42],
        [0.52, 0.32],
        [0.72, 0.24],
        [0.92, 0.22],
        [0.98, 0.12],
        [1.0, 0],
      ].map(([x, y]) => [s * (I - x * Math.min(1.05, I * 0.42)), H - y]),
      o = [...e, [s * I, H]];
    F.poly(s > 0 ? o : o.toReversed(), -0.12, mul(G, 1.25));
    for (let i = 0; i + 1 < e.length; i++) {
      const [a, b] = s > 0 ? [e[i + 1], e[i]] : [e[i], e[i + 1]];
      F.q([...a, -0.4], [...b, -0.4], [...b, -0.12], [...a, -0.12], mul(G, 0.8));
    }
  }
  // the white panel: name in magenta, a plain ring in colours
  F.bx(-X - 0.06, X + 0.06, H, T, -1.55, 0.08, W, '', lit(0.5, 0.5, 0.48));
  F.f(-X - 0.06, X + 0.06, H, T, 0.09, lit(0.34, 0.34, 0.33), lit(0.62, 0.62, 0.6));
  const c = -X * 0.3,
    fit = X * 1.12;
  F.txt(l.n, c, T - 0.98, 0.11, 0.8, MAG, { fit });
  F.f(c - fit * 0.36, c - fit * 0.1, T - 1.24, T - 1.17, 0.11, MAG);
  F.txt(l.n + 'E', c, T - 1.72, 0.11, 0.46, MAG, { fit });
  metroRing(F, X * 0.66, (H + T) / 2, 0.11, X * 0.22, 0.7);
  // hanging sign over the way in, in front of the brackets, which would hide its ends at narrow entrances
  {
    const w = Math.min(1.35, I * 0.72),
      a = H - 0.52,
      b = H - 0.08,
      t = lit(1.5, 1.5, 1.55);
    F.bx(-w, w, a, b, -0.1, 0, lit(...NAVY.map((v) => v * 1.6)), 'k');
    F.f(-w, -w + 0.75, a, b, 0.01, lit(...MTEAL.map((v) => v * 1.5)));
    F.poly(
      [
        [-w + 0.34, a + 0.08],
        [-w + 0.42, a + 0.08],
        [-w + 0.42, a + 0.22],
        [-w + 0.52, a + 0.22],
        [-w + 0.38, a + 0.37],
        [-w + 0.24, a + 0.22],
        [-w + 0.34, a + 0.22],
      ],
      0.02,
      t,
    );
    const m = (w + -w + 0.75) / 2 + 0.02,
      f = { fit: 2 * w - 0.85 };
    F.txt('ment', m, a + 0.22, 0.02, 0.23, t, f);
    F.txt('mentE', m, a + 0.06, 0.02, 0.14, t, f);
  }
  // inside: rolled-up shutter, white walls, a flight of stairs between steel rails, tubes on the ceiling
  for (let i = 0; i < 4; i++)
    F.f(-I, I, H - 0.6 + i * 0.15, H - 0.45 + i * 0.15, -0.62, [0.12, 0.12, 0.12], [0.3, 0.3, 0.3]);
  for (const s of [-1, 1])
    F.at(s * I, 0, (Z - 1.5) / 2, s > 0 ? PI / 2 : -PI / 2).f(
      Z / 2 + 0.75,
      -Z / 2 - 0.75,
      0.3,
      T - 0.3,
      0,
      [0.34, 0.34, 0.33],
      [0.5, 0.5, 0.48],
    );
  F.q(
    [-I, T - 0.3, Z],
    [I, T - 0.3, Z],
    [I, T - 0.3, -0.6],
    [-I, T - 0.3, -0.6],
    [0.4, 0.4, 0.39],
    undefined,
    [0, -1, 0],
  );
  const n = 15,
    z0 = -2.2,
    st = (k) => [lerp(0.33, 3.3, k), lerp(z0, Z + 0.4, k)];
  for (let i = 0; i < n; i++) {
    const [v, z] = st(i / n),
      [v1, z1] = st((i + 1) / n);
    F.f(-I, I, v, v1, z, [0.05, 0.05, 0.05]);
    F.q([-I, v1, z], [I, v1, z], [I, v1, z1], [-I, v1, z1], [0.3, 0.3, 0.28]);
  }
  F.f(-I, I, 3.2, T - 0.3, Z + 0.3, lit(0.55, 0.6, 0.62));
  for (const u of [-I + 0.12, I * 0.25])
    for (const h of [0.5, 0.95])
      pipe(
        F,
        [
          [u, 0.33 + h, z0 + 0.3],
          [u, 0.4 + h, z0],
          [u, 3.3 + h, Z + 0.4],
        ],
        0.03,
        [0.5, 0.5, 0.5],
        3,
      );
  for (const w of [-1.6, -3.4, -5.2]) F.bx(-0.7, 0.7, T - 0.42, T - 0.34, w - 0.05, w + 0.05, COOL, 't');
  // the housing over the stairs: stone below, dark pierced panels above, blue-green roof
  for (const s of [-1, 1]) {
    const f = F.at(s * (X - 0.08), 0, (Z - 1.5) / 2, s > 0 ? -PI / 2 : PI / 2),
      a = (-1.5 - Z) / 2;
    f.f(-a, a, -1, 1.3, 0, G, mul(G, 1.2));
    f.f(-a, a, 1.3, T - 0.35, 0, [0.03, 0.05, 0.06], [0.05, 0.09, 0.1]);
    for (let i = 0; i <= 4; i++)
      f.bx(lerp(-a, a, i / 4) - 0.05, lerp(-a, a, i / 4) + 0.05, 1.3, T - 0.35, 0, 0.06, STEEL, 'kbt');
  }
  // the name once more for the traffic that passes
  if (l.side)
    metroBoard(
      F.at(l.side * (X - 0.02), 0, (Z - 1.5) / 2, l.side > 0 ? -PI / 2 : PI / 2),
      l.n,
      0,
      3.7,
      0.12,
      4.4,
      1.25,
      0.8,
    );
  // the back is a bare wall, so it asks for no bills: "Do not stick advertisements here. If you must, at least stick them straight." Somebody could not
  const b = F.at(0, 0, Z, PI),
    paint = [0.36, 0.03, 0.02],
    wide = { fit: X * 2 - 0.7 };
  b.f(-X + 0.08, X - 0.08, -1, T - 0.35, 0, G, mul(G, 1.2));
  b.txt('bill1', 0, 2.62, 0.02, 0.56, paint, wide);
  b.txt('bill2', 0, 2.12, 0.02, 0.32, paint, wide);
  const lean = 0.2,
    turn = ([u, v]) => [
      -0.75 + u * Math.cos(lean) - v * Math.sin(lean),
      1.35 + u * Math.sin(lean) + v * Math.cos(lean),
    ];
  b.poly(
    [
      [-0.48, -0.3],
      [0.48, -0.3],
      [0.48, 0.3],
      [-0.48, 0.3],
    ].map(turn),
    0.02,
    [0.62, 0.55, 0.2],
  );
  b.txt('bill3', ...turn([0, -0.06]), 0.035, 0.2, [0.02, 0.04, 0.3], { fit: 0.84, tilt: lean });
  F.bx(-X - 0.1, X + 0.1, T - 0.35, T - 0.1, Z - 0.15, -1.5, [0.05, 0.2, 0.24], '');
  glowAt(F, ctx, 0, 2.9, -1.7, [46, 50, 52], 9);
  glowAt(F, ctx, 0, 3.6, 2.8, [40, 38, 35], 9);
  block(F, ctx, -X, X, Z, 0.2);
}

// Mrutyunjayeshwar Mandir: the steel gateway on the street and, at the end of its paved way, the open hall of dark pillars. Origin in the gateway, w < 0 is inside
function mrutyunjay(g, l, ctx) {
  const F = frame(g, l, ctx),
    gr = (u, w) => ground(F, ctx, u, w),
    PALE = [0.36, 0.56, 0.4],
    NET = [0.01, 0.2, 0.13],
    RED = [0.42, 0.045, 0.035],
    STONE = [0.075, 0.105, 0.11],
    BLUEGREY = [0.23, 0.33, 0.35],
    CREST = [0.62, 0.6, 0.54],
    O = 2.3; // half the opening
  // two lattice posts, the white board between them
  for (const s of [-1, 1]) {
    for (const u of [O, O + 0.42]) F.bx(s * u - 0.045, s * u + 0.045, -0.3, 4.95, -0.045, 0.045, PALE, 'bt');
    for (let i = 0; i < 11; i++) {
      const a = s * (O + 0.21);
      F.bx(a - 0.17, a + 0.17, 0.35 + i * 0.32, 0.39 + i * 0.32, -0.02, 0.02, PALE, 'blr');
    }
    postAt(F, ctx, s * (O + 0.2), 0, 0.3);
  }
  const B = O + 0.5;
  F.bx(-B, B, 3.85, 5.0, -0.09, 0.07, PALE, '');
  F.f(-B + 0.05, B - 0.05, 3.9, 4.95, 0.08, lit(0.62, 0.62, 0.6));
  F.txt('mru1', 0, 4.66, 0.1, 0.25, lit(0.03, 0.035, 0.3), { fit: 3.7 });
  F.txt('mru', 0, 4.12, 0.1, 0.58, lit(0.62, 0.01, 0.03), { fit: B * 2 - 0.45 });
  F.f(-B + 0.05, B - 0.05, 3.9, 3.94, 0.1, PALE);
  // paved way, a rail that parts those who come from those who go, railings hung with green net
  const W1 = -17,
    path = (a, b, c, d, t, up = 0.03) =>
      F.q([a, gr(a, d) + up, d], [b, gr(b, d) + up, d], [b, gr(b, c) + up, c], [a, gr(a, c) + up, c], t);
  for (let i = 0; i < 8; i++)
    path(-2.1, 2.1, lerp(0.2, W1, (i + 1) / 8), lerp(0.2, W1, i / 8), mul([0.26, 0.13, 0.1], i % 2 ? 0.9 : 1.1));
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const w = -1.6 - i * 3.1,
        f = F.at(s * 2.2, gr(s * 2.2, w), w, s > 0 ? PI / 2 : -PI / 2);
      for (const e of [f, f.at(0, 0, -0.02, PI)]) e.f(-1.5, 1.5, 0.12, 1.25, 0.02, mul(NET, 0.7), NET);
      f.rail(-1.55, 1.55, 0, 1.5, 0, PALE, 0.52, 0.04, 0.05);
    }
    wallOf(F, ctx, s * 2.2, 0, s * 2.2, -9.5);
  }
  for (let i = 0; i < 3; i++) F.bx(0.27, 0.33, gr(0.3, -4) + 0.02, 1, -3 - i * 2.4, -2.94 - i * 2.4, STEEL, 'bt');
  pipe(
    F,
    [
      [0.3, 1, -2.95],
      [0.3, 1, -7.8],
    ],
    0.035,
    STEEL,
    4,
  );
  // left of the gate: green railing with spear tops, the white board with the rules of the temple, a blue sheet fence
  F.rail(-4.6, -O - 0.45, 0, 1.75, 0, PALE, 0.22, 0.04, 0.05);
  for (let i = 0; i < 8; i++) {
    const u = lerp(-4.5, -O - 0.55, i / 7);
    F.tri([u - 0.05, 1.75, 0], [u + 0.05, 1.75, 0], [u, 2, 0], PALE);
  }
  F.bx(-4.55, -3.15, 0.5, 2.35, 0.3, 0.36, [0.62, 0.62, 0.6], 'b');
  F.f(-4.55, -3.15, 2.05, 2.35, 0.37, RED);
  for (let i = 0; i < 9; i++)
    F.f(-4.42, -3.3 - (i % 3) * 0.12, 1.88 - i * 0.14, 1.93 - i * 0.14, 0.37, i ? [0.1, 0.1, 0.12] : RED);
  for (const u of [-4.4, -3.3]) F.bx(u - 0.03, u + 0.03, -0.2, 0.5, 0.31, 0.35, STEEL, 'bt');
  for (let i = 0; i < 16; i++)
    for (const f of [F, F.at(0, 0, 0, PI)]) {
      const a = lerp(-12.8, -4.6, i / 16),
        b = lerp(-12.8, -4.6, (i + 1) / 16);
      if (f === F) f.f(a, b, -0.4, 2.5, 0, mul([0.02, 0.09, 0.26], i % 2 ? 0.75 : 1.1));
      else f.f(-b, -a, -0.4, 2.5, 0, [0.015, 0.06, 0.18]);
    }
  wallOf(F, ctx, -12.8, 0, -O - 0.4, 0);
  // right of the gate: the flower seller under a yellow sheet
  {
    const u0 = O + 0.75,
      u1 = u0 + 4.1,
      m = u0 + 2.7,
      Y = [0.8, 0.5, 0.01],
      sheet = (a, b, c, d) => {
        F.q(a, b, c, d, mul(Y, 0.85), Y);
        F.q(b, a, d, c, mul(Y, 0.5), mul(Y, 0.7));
      };
    sheet([u0 - 0.25, 2.55, 1.0], [m, 2.75, 1.25], [m, 4.0, -0.5], [u0 - 0.1, 2.9, -0.6]);
    sheet([m, 2.75, 1.25], [u1 + 0.3, 2.5, 1.0], [u1 + 0.2, 3.1, -0.6], [m, 4.0, -0.5]);
    sheet([m, 4.0, -0.5], [u1 + 0.2, 3.1, -0.6], [u1 + 0.1, 2.3, -1.7], [m, 2.6, -1.8]);
    sheet([u0 - 0.1, 2.9, -0.6], [m, 4.0, -0.5], [m, 2.6, -1.8], [u0, 2.3, -1.7]);
    for (const [u, w, h] of [
      [u0, 0.85, 2.6],
      [u1, 0.85, 2.55],
      [u0, -1.6, 2.35],
      [u1, -1.6, 2.35],
      [m, -0.5, 4.0],
    ])
      F.bx(u - 0.035, u + 0.035, -0.2, h, w - 0.035, w + 0.035, [0.16, 0.09, 0.05], 'bt');
    F.f(u0, u1, 0, 2.3, -1.65, [0.03, 0.09, 0.07], [0.05, 0.14, 0.1]);
    F.bx(u0 + 0.1, u1 - 0.1, 0, 0.75, -1.4, -0.1, [0.2, 0.17, 0.14], 'kb', [0.3, 0.26, 0.2]);
    pipe(
      F,
      [
        [u0, 2.25, 0.7],
        [u1, 2.25, 0.7],
      ],
      0.03,
      STEEL,
      3,
    );
    // garlands: marigold, jasmine, roses
    const MG = [
        [0.9, 0.42, 0.01],
        [0.85, 0.22, 0.005],
        [0.75, 0.72, 0.6],
        [0.75, 0.5, 0.02],
        [0.5, 0.02, 0.05],
        [0.45, 0.12, 0.5],
        [0.03, 0.2, 0.04],
      ],
      hang = (u, v, L, w, r, cs) =>
        cs.forEach((c, i) => {
          const a = v - (L * i) / cs.length,
            b = v - (L * (i + 1)) / cs.length;
          F.tube(
            [
              [u, b, w, r * 0.75],
              [u, (a + b) / 2, w, r],
              [u, a, w, r * 0.75],
            ],
            4,
            MG[c],
          );
        });
    for (let i = 0; i < 11; i++) {
      const u = lerp(u0 + 0.25, u1 - 0.2, i / 10);
      if (i === 5) continue;
      hang(
        u,
        2.2,
        0.75 + (i % 3) * 0.18,
        0.7,
        0.075,
        [
          [0, 2, 0],
          [2, 4, 2],
          [1, 3, 1],
          [3, 2, 3],
        ][i % 4],
      );
    }
    hang((u0 + u1) / 2, 2.22, 1.6, 0.74, 0.12, [5, 3, 6, 4, 4, 6, 5, 2]);
    for (let i = 0; i < 5; i++) {
      const u = lerp(u0 + 0.5, u1 - 0.5, i / 4);
      F.lathe(
        u,
        -0.55,
        [
          [0.16, 0.75],
          [0.27, 0.9],
          [0, 1.02],
        ],
        7,
        [[0.35, 0.14, 0.07], MG[[0, 4, 2, 3, 1][i]]],
      );
    }
    for (const [u, w, r, h, t] of [
      [u0 + 0.3, 0.5, 0.17, 0.42, [0.5, 0.52, 0.5]],
      [u0 + 0.85, 0.55, 0.2, 0.46, [0.02, 0.35, 0.22]],
      [u0 + 1.4, 0.45, 0.21, 0.6, [0.05, 0.16, 0.5]],
    ])
      F.lathe(
        u,
        w,
        [
          [r * 0.85, 0],
          [r, h],
          [0, h],
        ],
        7,
        t,
      );
    F.ball(u0 + 1.4, 2.4, 0.2, 0.07, lit(12, 8.5, 4.6), 6);
    F.ball(u1 - 0.8, 2.4, 0.2, 0.07, lit(12, 8.5, 4.6), 6);
    const s = F.P(u0 + 3.1, 0, 0.25);
    ctx.prop?.('person2', s[0], s[2], F.h);
    glowAt(F, ctx, (u0 + u1) / 2, 2, 1.7, [74, 50, 26], 11);
    block(F, ctx, u0, u1, -1.7, 0.8);
  }
  // the hall. Its long side with the name looks at the gate
  {
    const H = F.at(-1.2, gr(-1.2, -20), -19.5),
      X = 6.6,
      D = 8.8,
      Y0 = 0.75, // floor
      Y1 = 4.15, // underside of the beam
      Y2 = 4.75,
      us = [-X, -4.3, -1.75, 1.75, 4.3, X],
      ws = [0, -2.9, -5.9, -D];
    H.bx(-X - 0.45, X + 0.45, -0.8, Y0, -D - 0.45, 0.45, STONE, 'b', [0.05, 0.07, 0.07]);
    H.bx(-X - 0.5, X + 0.5, Y0 - 0.14, Y0 - 0.02, -D - 0.5, 0.5, mul(STONE, 1.5), 'bt');
    H.steps(-1.5, 1.5, -0.3, Y0, 0.45, 1.55, 4, mul(BLUEGREY, 0.8));
    for (const s of [-1, 1])
      pipe(
        H,
        [
          [s * 1.55, 0.1, 1.6],
          [s * 1.55, 1.15, 1.35],
          [s * 1.55, 1.65, 0.4],
          [s * 1.55, 0.75, 0.3],
        ],
        0.035,
        [0.5, 0.52, 0.54],
        4,
      );
    const pillar = (u, w) => {
      H.bx(u - 0.38, u + 0.38, Y0, Y0 + 0.55, w - 0.38, w + 0.38, mul(STONE, 1.15), 'b');
      H.bx(u - 0.27, u + 0.27, Y0 + 0.55, Y1, w - 0.27, w + 0.27, STONE, 'bt', mul(STONE, 1.25));
    };
    us.forEach((u, i) => ws.forEach((w, j) => pillar(u, w, i, j)));
    // cusped arch between two pillars: [across, down] from the crown to the foot, white edge outside
    const CUSP = [
        [0, 0],
        [0.32, 0.03],
        [0.56, 0.12],
        [0.7, 0.27],
        [0.71, 0.4],
        [0.86, 0.42],
        [0.96, 0.56],
        [0.98, 0.74],
        [0.9, 0.9],
        [0.78, 0.98],
      ],
      cusped = (f, a, b, back) => {
        const c = (a + b) / 2,
          h = (b - a) / 2 - 0.27,
          rise = Math.min(1.5, 0.75 + h * 0.4),
          top = Y1 - 0.12,
          e = [
            ...CUSP.slice(1)
              .map(([x, y]) => [c - x * h, top - y * rise])
              .reverse(),
            ...CUSP.map(([x, y]) => [c + x * h, top - y * rise]),
          ],
          out = [...e, [c + h, e.at(-1)[1]], [c + h, Y1], [c - h, Y1], [c - h, e[0][1]]];
        f.poly(out.toReversed(), 0.14, STONE);
        if (back)
          f.at(0, 0, 0, PI).poly(
            out.map(([u, v]) => [-u, v]),
            0.14,
            STONE,
          );
        for (let i = 0; i + 1 < e.length; i++) {
          const [p, q] = [e[i], e[i + 1]],
            n = (k) => {
              const m = e[Math.max(0, k - 1)],
                o = e[Math.min(e.length - 1, k + 1)],
                L = Math.hypot(o[0] - m[0], o[1] - m[1]) || 1;
              return [e[k][0] - ((o[1] - m[1]) / L) * 0.12, e[k][1] + ((o[0] - m[0]) / L) * 0.12];
            };
          f.q([...p, 0.17], [...q, 0.17], [...n(i + 1), 0.17], [...n(i), 0.17], CREST);
          f.q([...q, 0.17], [...p, 0.17], [...p, -0.14], [...q, -0.14], mul(STONE, 0.8));
        }
      };
    for (let i = 0; i < 5; i++) {
      cusped(H, us[i], us[i + 1], true);
      cusped(H.at(0, 0, -D, PI), -us[i + 1], -us[i]);
    }
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const f = H.at(s * X, 0, 0, s > 0 ? -PI / 2 : PI / 2);
        cusped(f, ...(s > 0 ? [-ws[i], -ws[i + 1]] : [ws[i + 1], ws[i]]), s < 0);
      }
    H.bx(-X - 0.3, X + 0.3, Y1, Y2, -D - 0.3, 0.3, STONE, 't');
    H.q(
      [-X, Y1 - 0.01, -D],
      [X, Y1 - 0.01, -D],
      [X, Y1 - 0.01, 0],
      [-X, Y1 - 0.01, 0],
      [0.42, 0.38, 0.35],
      undefined,
      [0, -1, 0],
    );
    // red eave leaning out all round, pale underneath; the parapet with its cornice
    const E = 1.55,
      [a, b, c, d] = [-X - E, X + E, E, -D - E],
      ring = (p, q) => {
        const R = (o, v) => [
          [a - o, v, c + o],
          [b + o, v, c + o],
          [b + o, v, d - o],
          [a - o, v, d - o],
        ];
        return R(p, q);
      },
      lo = ring(0, Y2 - 0.5),
      hi = ring(0, Y2 - 0.22),
      inn = ring(-E + 0.25, Y2 + 0.06);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      H.q(lo[i], lo[j], hi[j], hi[i], RED);
      H.q(hi[i], hi[j], inn[j], inn[i], [0.2, 0.17, 0.16]);
      H.q(lo[j], lo[i], [inn[i][0], Y2 - 0.12, inn[i][2]], [inn[j][0], Y2 - 0.12, inn[j][2]], [0.5, 0.46, 0.44]);
    }
    H.bx(-X - 0.25, X + 0.25, Y2, Y2 + 1.05, -D - 0.25, 0.25, BLUEGREY, 'b');
    H.bx(-X - 0.38, X + 0.38, Y2 + 1.0, Y2 + 1.18, -D - 0.38, 0.38, mul(BLUEGREY, 1.2), '');
    H.txt('mru2', 0, Y2 + 0.4, 0.28, 0.62, lit(0.6, 0.02, 0.03), { fit: 7 });
    // the shrine at the back, its lamp burning, and the small orange spire over it
    H.bx(-1.6, 1.6, Y0, Y1, -D + 0.1, -D + 2.4, mul(STONE, 0.9), 'bt');
    H.f(-0.75, 0.75, Y0 + 0.1, Y0 + 2.3, -D + 2.42, lit(1.7, 0.85, 0.25), lit(0.7, 0.3, 0.08));
    H.bx(-0.95, -0.75, Y0, Y0 + 2.5, -D + 2.4, -D + 2.5, GOLD, 'bk');
    H.bx(0.75, 0.95, Y0, Y0 + 2.5, -D + 2.4, -D + 2.5, GOLD, 'bk');
    H.bx(-0.95, 0.95, Y0 + 2.3, Y0 + 2.5, -D + 2.4, -D + 2.5, GOLD, 'k');
    H.spark(0, Y0 + 1.7, -D + 2.7, 0.07, DIYA);
    const S = Y2 + 1.15,
      z = -D + 1.8,
      OR = [0.72, 0.2, 0.05];
    H.lathe(
      0,
      z,
      [
        [1.5, S],
        [1.5, S + 0.35],
        [1.3, S + 0.45],
        [1.2, S + 1.1],
        [1.28, S + 1.18],
        [1.02, S + 1.3],
        [0.9, S + 1.9],
        [0.97, S + 1.98],
        [0.72, S + 2.1],
        [0.5, S + 2.75],
        [0.62, S + 2.85],
        [0.5, S + 3.1],
        [0.15, S + 3.2],
      ],
      8,
      [OR, mul(OR, 1.2), OR, [0.75, 0.42, 0.2], OR],
      true,
      PI / 8,
    );
    kalash(H, 0, z, S + 3.15, 0.6);
    H.flag(1.7, z, S - 0.1, 3.6, 0.7);
    // tubes on the ceiling, a red lantern over the steps
    for (const u of [-4.2, 0, 4.2]) H.bx(u - 0.6, u + 0.6, Y1 - 0.12, Y1 - 0.05, -4.45, -4.37, COOL, 't');
    H.lathe(
      0,
      0.55,
      [
        [0.1, 2.95],
        [0.2, 3.1],
        [0.2, 3.45],
        [0.1, 3.6],
      ],
      8,
      lit(2.6, 0.35, 0.12),
    );
    H.bx(-0.008, 0.008, 3.6, Y1, 0.54, 0.56, BLACK, 'bt');
    glowAt(H, ctx, 0, 3.4, -4.4, [92, 84, 68], 13);
    glowAt(H, ctx, 0, 3.2, 3.6, [62, 44, 26], 13);
    block(H, ctx, -X - 0.5, X + 0.5, -D - 0.5, 1.5);
  }
  glowAt(F, ctx, 0, 3.6, 2.6, [62, 56, 46], 11);
}
// A road up on a deck, here and on the bridges (o.js): everything that is measured along its line. l.p, l.top, l.tilt, l.half and l.n as below
const onDeck = (g, l, ctx) => {
  const W = world(g, ctx),
    P = pairs(l.p),
    A = along(P),
    N = l.n, // the last point is only there to close the bend
    H = l.half,
    tilt = l.tilt ?? P.map(() => 0),
    way = P.map((_, i) => {
      const a = P[i - 1] ?? l.before ?? P[0], // where the line comes from and goes on to, when this is only a piece of it
        b = P[i + 1] ?? l.after ?? P[i],
        m = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(b[0] - a[0]) / m, (b[1] - a[1]) / m];
    }),
    topAt = (q, o = 0) => lerp(l.top[q.i - 1] + tilt[q.i - 1] * o, l.top[q.i] + tilt[q.i] * o, q.k),
    spot = (i, o, v = 0) => [P[i][0] - way[i][1] * o, l.top[i] + tilt[i] * o + v, P[i][1] + way[i][0] * o];
  return {
    W,
    P,
    A,
    N,
    H,
    tilt,
    topAt,
    spot, // at point i of the line, o metres to the right and v above the road
    // a cross-section along the deck, as Fr.sweep does it, but it leans with the road
    run(sec, t, close = false) {
      for (let i = 0; i + 1 < P.length; i++)
        for (let k = 0; k < (close ? sec.length : sec.length - 1); k++) {
          const [a, b] = [sec[k], sec[(k + 1) % sec.length]];
          W.q(
            spot(i, ...a),
            spot(i, ...b),
            spot(i + 1, ...b),
            spot(i + 1, ...a),
            Array.isArray(t[0]) ? t[k % t.length] : t,
          );
        }
    },
    // Wet asphalt like on any street, with lane paint. IN: metres from the middle to the kerb, MID: half the divider.
    // How far the kerb is decides where puddles and grit gather
    tarmac(IN, MID) {
      const nor = P.map((_, i) => {
          const a = Math.max(0, i - 1),
            b = Math.min(P.length - 1, i + 1),
            m = (l.top[b] - l.top[a]) / (Math.hypot(P[b][0] - P[a][0], P[b][1] - P[a][1]) || 1),
            [tx, tz] = way[i],
            n = [-(m * tx - tilt[i] * tz), 1, -(m * tz + tilt[i] * tx)],
            k = Math.hypot(...n);
          return n.map((v) => v / k);
        }),
        edge = (o) => Math.min(IN - Math.abs(o), MID ? Math.max(0, Math.abs(o) - MID) : 99),
        // kind: 0 asphalt, 1 white, 2 yellow (materials.js)
        lay = (i, o0, o1, v, kind) =>
          ctx.road(
            [
              [i, o0],
              [i, o1],
              [i + 1, o1],
              [i + 1, o0],
            ].map(([k, o]) => ({ p: spot(k, o, v), n: nor[k], edge: edge(o) })),
            kind,
          ),
        half = (IN + MID) / 2,
        cols = MID ? [-IN, -half, -MID, MID, half, IN] : [-IN, 0, IN],
        dashes = MID ? (IN - MID > 5 ? [-half, half] : []) : [0];
      for (let i = 0; i < N; i++) {
        for (let k = 1; k < cols.length; k++) if (cols[k] !== MID || !MID) lay(i, cols[k - 1], cols[k], 0.012, 0);
        for (const g of [-1, 1]) {
          lay(i, g * (IN - 0.4) - 0.07, g * (IN - 0.4) + 0.07, 0.026, 1);
          if (MID) lay(i, g * (MID + 0.4) - 0.07, g * (MID + 0.4) + 0.07, 0.026, 2);
        }
        if (i % 3 === 0) for (const o of dashes) lay(i, o - 0.06, o + 0.06, 0.026, 1);
      }
    },
  };
};
// ===== flyovers to drive over and under (tools/area/flyover.mjs). World frame: u = x, w = z =====
// l.p, l.top, l.tilt: middle line, height of the road up there, and how much it climbs for each metre to the right; l.half: half its width;
// l.solid: [n, m] = ramps on earth up to point n and from point m on; l.piers: metres along where its own pillars stand; l.arms: pillars of the metro that carry it;
// l.posts: those that come up through the road; l.signs: [[lettering, metres along, side, size]]; l.foot, l.end: here it begins or ends;
// l.ways: 1 for a lane that runs along the line, -1 for one that comes back; l.board: the two lines over the way up
function flyover(g, l, ctx) {
  const { W, P, A, N, H, tilt, topAt, spot, run, tarmac } = onDeck(g, l, ctx),
    END = (A.L * N) / (P.length - 1),
    // a frame on its side, facing outwards. s: 1 right of the line, -1 left
    face = (d, s, o = H) => {
      const q = A.at(d);
      return new Fr(
        g,
        q.x - q.tz * o * s,
        topAt(q, o * s),
        q.z + q.tx * o * s,
        Math.atan2(q.tx * s, -q.tz * s),
        ctx.rnd,
      );
    },
    steel = l.own,
    C = steel ? [0.27, 0.3, 0.34] : [0.5, 0.45, 0.36], // grey paint, or pale concrete
    TAR = [0.045, 0.047, 0.052],
    D = steel ? 1.75 : 1.5,
    IN = H - 0.42, // the foot of the wall at each side
    MID = H > 6 ? 0.4 : 0; // half the divider
  // the road up there with its walls. The tarmac itself lies on top of it
  run(
    [
      [-H, 0.95],
      [-H + 0.3, 0.95],
      [-H + 0.42, -0.05],
      [H - 0.42, -0.05],
      [H - 0.3, 0.95],
      [H, 0.95],
      [H, -0.35],
      ...(steel
        ? [
            [H - 0.35, -0.4],
            [H - 0.35, -D],
            [H - 0.9, -D],
            [H - 0.9, -0.5],
            [-H + 0.9, -0.5],
            [-H + 0.9, -D],
            [-H + 0.35, -D],
            [-H + 0.35, -0.4],
          ]
        : [
            [H - 1.7, -0.62],
            [H - 2.5, -D],
            [-H + 2.5, -D],
            [-H + 1.7, -0.62],
          ]),
      [-H, -0.35],
    ],
    [
      C,
      C,
      TAR,
      C,
      C,
      C,
      mul(C, 0.6),
      ...(steel
        ? [C, mul(C, 0.4), mul(C, 0.5), mul(C, 0.35), mul(C, 0.5), mul(C, 0.4), C]
        : [mul(C, 0.55), mul(C, 0.45), mul(C, 0.55)]),
      mul(C, 0.6),
      C,
    ],
    true,
  );
  tarmac(IN, MID);
  if (MID)
    run(
      [
        [-0.4, 0],
        [-0.3, 0.45],
        [0.3, 0.45],
        [0.4, 0],
      ],
      [0.4, 0.37, 0.3],
    );
  // a thin red rail on the wall of the steel one, a line of light on the other
  for (const s of [-1, 1]) {
    const o = s * (H - 0.15);
    run(
      [
        [o - 0.04, steel ? 1.34 : 0.62],
        [o - 0.04, steel ? 1.42 : 0.68],
        [o + 0.04, steel ? 1.42 : 0.68],
        [o + 0.04, steel ? 1.34 : 0.62],
      ].map(([a, b]) => (steel ? [a, b] : [a + s * 0.13, b])),
      steel ? [0.45, 0.07, 0.03] : lit(2.6, 1.5, 0.5),
      true,
    );
    if (steel)
      for (let d = 1; d < END; d += 2.4)
        face(d, s, H - 0.15).bx(-0.03, 0.03, 0.95, 1.36, -0.03, 0.03, [0.45, 0.07, 0.03], 'bt');
  }
  // ramps: walls down to the road, with a foot painted black and yellow
  const [n0, n1] = l.solid,
    edge = (i, s) => {
      const a = P[Math.max(0, i - 1)],
        b = P[Math.min(P.length - 1, i + 1)],
        m = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
        x = P[i][0] - ((b[1] - a[1]) / m) * H * s,
        z = P[i][1] + ((b[0] - a[0]) / m) * H * s;
      return { x, z, y: ctx.y(x, z) - 0.1, top: l.top[i] + tilt[i] * H * s - 0.3 };
    },
    // a piece of wall between two points of the line, seen from outside
    piece = (i, s, lo, hi, t, t2, out = 0) => {
      const [a, b] = s > 0 ? [edge(i, s), edge(i + 1, s)] : [edge(i + 1, s), edge(i, s)],
        m = Math.hypot(b.x - a.x, b.z - a.z) || 1,
        ox = (-(b.z - a.z) / m) * out,
        oz = ((b.x - a.x) / m) * out,
        q = (e, v) => [e.x + ox, v(e), e.z + oz];
      W.q(q(a, lo), q(b, lo), q(b, hi), q(a, hi), t, t2);
    };
  for (const [a, b] of [
    [0, n0],
    [n1, N],
  ])
    for (let i = a; i < b; i++)
      for (const s of [-1, 1]) {
        const k = i % 2 ? 0.9 : 1,
          up = (e) => Math.max(e.y, e.top);
        piece(i, s, (e) => e.y, up, mul(C, 0.6 * k), mul(C, 0.95 * k));
        piece(
          i,
          s,
          (e) => e.y,
          (e) => Math.min(up(e) + 0.02, e.y + 0.62),
          i % 2 ? BLACK : [0.6, 0.4, 0.03],
          undefined,
          0.03,
        );
        const e = edge(i, s),
          f = edge(i + 1, s);
        ctx.collide.segment(e.x, e.z, f.x, f.z, 'wall');
      }
  // what one can run into up there: the walls, the divider and the pillars. 'rail': only for a car that is on the deck (src/world/colliders.js)
  for (let i = 0; i < N; i++)
    for (const o of [-H + 0.35, H - 0.35, ...(MID ? [-0.35, 0.35] : [])]) {
      const [a, b] = [spot(i, o), spot(i + 1, o)];
      ctx.collide.segment(a[0], a[2], b[0], b[2], 'rail');
    }
  for (const [x, z] of l.posts ?? []) ctx.collide.post(x, z, 1.15, 'rail');
  if (MID)
    for (const [on, i] of [
      [l.foot, 0],
      [l.end, N],
    ])
      if (on) ctx.collide.post(P[i][0], P[i][1], 0.4, 'wall');
  // the end of the earth, under the first span
  for (const [i, s] of [
    [n0, 1],
    [n1, -1],
  ]) {
    if (i <= 0 || i >= N) continue;
    const q = A.at((END * i) / N),
      f = new Fr(g, q.x, 0, q.z, Math.atan2(q.tz * s, q.tx * s), ctx.rnd);
    f.f(-H + 0.1, H - 0.1, ctx.y(q.x, q.z) - 0.2, topAt(q) - 0.4, 0, mul(C, 0.4), mul(C, 0.7));
  }
  // its own pillars: two square ones with a beam across, on a striped foot
  for (const d of l.piers) {
    const q = A.at(d),
      y0 = ctx.y(q.x, q.z),
      f = new Fr(g, q.x, y0, q.z, Math.atan2(q.tz, q.tx), ctx.rnd),
      h = topAt(q) - y0 - D;
    f.bx(-H + 0.25, H - 0.25, h - 1.15, h, -0.7, 0.7, mul(CONC, 0.9), '');
    for (const s of [-1, 1]) {
      const u = s * (H - 1.5);
      f.bx(u - 0.55, u + 0.55, -0.6, h - 1.15, -0.55, 0.55, mul(CONC, 0.62), 'tb', CONC);
      for (let k = 0; k < 4; k++)
        f.bx(u - 0.6, u + 0.6, k * 0.32 - 0.05, k * 0.32 + 0.27, -0.6, 0.6, k % 2 ? [0.62, 0.42, 0.03] : BLACK, 'b');
      const c = f.P(u, 0, 0);
      ctx.collide.post(c[0], c[2], 0.75, 'pier');
    }
  }
  // arms from the pillars of the metro, with a lamp under each
  for (const [x, z] of l.arms) {
    let q = null;
    for (let d = 0; d <= END; d += 1) {
      const c = A.at(d),
        e = Math.hypot(c.x - x, c.z - z);
      if (!q || e < q.e) q = { ...c, e };
    }
    const f = new Fr(g, x, topAt(q) - D, z, Math.atan2(q.tz, q.tx), ctx.rnd),
      off = (q.x - x) * f.U[0] + (q.z - z) * f.U[1],
      R = H - 1.2,
      // a slim beam, so that 5 m stay free over the street on either side, and a deep head only on the pillar itself
      a = Math.max(0.05, Math.min(0.7, f.o[1] - ctx.y(x, z) - 5.3)),
      out = [
        [-R, -a],
        [R, -a],
        [R, 0],
        [-R, 0],
      ].map(([u, v]) => [off + u, v]),
      head = [
        [-1.1, -2.1],
        [1.1, -2.1],
        [1.5, -a],
        [-1.5, -a],
      ];
    for (const w of [1.05, -1.05]) {
      const b = f.at(0, 0, 0, w > 0 ? 0 : PI);
      for (const p of [out, head]) b.poly(w > 0 ? p : p.map(([u, v]) => [-u, v]).reverse(), 1.05, C);
    }
    const under = (u0, v0, u1, v1) =>
      f.q([u0, v0, 1.05], [u0, v0, -1.05], [u1, v1, -1.05], [u1, v1, 1.05], mul(C, 0.6));
    under(off - R, -a, off + R, -a);
    under(-1.1, -2.1, 1.1, -2.1);
    under(1.1, -2.1, 1.5, -a);
    under(-1.5, -a, -1.1, -2.1);
    for (const s of [-1, 1]) f.bx(off + s * 3.2 - 0.75, off + s * 3.2 + 0.75, -0.08, 0.02, 1.5, 1.72, COOL, 't');
  }
  // lamps on the wall, left and right in turn: like those of the street, only shorter, because the metro hangs over the middle
  if (!steel)
    for (let d = 7, s = 1; d < END; d += 14, s = -s) {
      const q = A.at(d),
        o = s * (H - 0.15);
      ctx.lamp(q.x - q.tz * o, topAt(q, o) + 0.9, q.z + q.tx * o, q.tz * s, -q.tx * s, 0.7, 5);
    }
  // lamps on the steel one: blue posts with two lanterns, on the side away from the metro
  if (steel)
    for (let d = 10; d < END; d += 24) {
      const f = face(d, -1, H - 0.15),
        blue = [0.03, 0.09, 0.24];
      ctx.light(...f.P(0, 5.7, -0.6), [250, 118, 40], 24);
      f.tube(
        [
          [0, 0.9, 0, 0.09],
          [0, 6.6, 0, 0.06],
        ],
        6,
        blue,
      );
      for (const s of [-1, 1]) {
        f.tube(
          [
            [0, 5.9, 0, 0.045],
            [0, 6.7, s * 0.5, 0.04],
            [0, 6.7, s * 1.1, 0.04],
            [0, 6.35, s * 1.3, 0.04],
          ],
          4,
          blue,
        );
        f.lathe(
          0,
          s * 1.3,
          [
            [0.02, 5.75],
            [0.2, 5.9],
            [0.24, 6.2],
          ],
          6,
          LAMP.map((v) => GLOW + v / 26),
        );
        f.lathe(
          0,
          s * 1.3,
          [
            [0.3, 6.2],
            [0.04, 6.45],
          ],
          6,
          blue,
        );
      }
    }
  // lettering on its side, on a white panel
  for (const [key, d, s, size] of l.signs) {
    const f = face(d, s),
      n = letters(key).w * (size / 200) + 1.1,
      v = steel ? -0.95 : 0.28;
    f.bx(-n / 2, n / 2, v - size * 0.62, v + size * 0.72, 0.02, 0.14, lit(1.5, 1.45, 1.3), '');
    f.txt(key, 0, v - size * 0.3, 0.17, size, [0.5, 0.02, 0.015]);
  }
  // the way up: a beam that keeps lorries out, in black and yellow, and a board over the lane that goes up
  for (const [on, d, s] of [
    [l.foot, 5, -1],
    [l.end, END - 5, 1],
  ]) {
    if (!on || !(l.ways ?? []).includes(-s)) continue;
    const q = A.at(d),
      f = new Fr(g, q.x, topAt(q), q.z, Math.atan2(q.tz * s, q.tx * s), ctx.rnd),
      n = Math.round((2 * H + 0.4) / 0.6);
    for (const u of [-H - 0.05, H + 0.05]) f.bx(u - 0.1, u + 0.1, -0.6, 5.3, -0.1, 0.1, STEEL, 'b');
    for (let i = 0; i < n; i++) {
      const u = (k) => lerp(-H - 0.15, H + 0.15, k / n);
      f.bx(u(i), u(i + 1), 4.95, 5.3, -0.12, 0.12, i % 2 ? BLACK : [0.62, 0.42, 0.03], '');
    }
    if (!l.board) continue;
    // whoever goes up keeps left, so the board hangs over the left half
    const w = Math.min(2.6, H - 0.6),
      e = f.at(l.ways.length > 1 ? -H / 2 - 0.2 : 0, 5.3, 0);
    e.bx(-w, w, 0.05, 1.95, -0.06, 0.06, [0.02, 0.1, 0.05], '');
    e.bx(-w + 0.08, w - 0.08, 0.13, 1.87, 0.06, 0.08, lit(0.05, 0.3, 0.13), '');
    e.txt(l.board[0], 0, 1.16, 0.11, 0.56, lit(2.6, 2.6, 2.3), { fit: 2 * w - 0.5 });
    e.txt(l.board[1], 0, 0.42, 0.11, 0.56, lit(2.6, 2.6, 2.3), { fit: 2 * w - 0.5 });
  }
}
// ===== stations with a face of their own: the film strip at Nal Stop, the copper and silver shell at Garware College, the blue pieces at Paud Phata, the openings at Vanaz and Anand Nagar =====
// Each skin draws one long side of stationPlain (h.js), from the foot of the concourse to the roof: f is its frame, s the side, X half its length.
// pictures on a wavy wall: at(u, v, out) is a point of the wall, everything drawn is one flat colour
const onWall = (f, at, out, t) => {
  const P = ([u, v]) => at(u, v, out),
    d = {
      tone: (c) => onWall(f, at, out + 0.03, c), // the next layer, a little nearer
      shape(p) {
        const s = tess([p]);
        for (let i = 0; i < s.i.length; i += 3) f.tri(P(s.p[s.i[i]]), P(s.p[s.i[i + 1]]), P(s.p[s.i[i + 2]]), t);
        return d;
      },
      // a stroke through [u, v, width] points
      line(p, w) {
        const n = p.map((q, i) => {
            const a = p[Math.max(0, i - 1)],
              b = p[Math.min(p.length - 1, i + 1)],
              L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
            return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
          }),
          e = (i, k) => {
            const h = ((p[i][2] ?? w) / 2) * k;
            return [p[i][0] + n[i][0] * h, p[i][1] + n[i][1] * h];
          };
        for (let i = 0; i + 1 < p.length; i++) f.q(P(e(i, -1)), P(e(i + 1, -1)), P(e(i + 1, 1)), P(e(i, 1)), t);
        return d;
      },
      oval: (u, v, a, b = a, tilt = 0, n = 14) =>
        d.shape(
          range(n, (i) => {
            const c = Math.cos((i / n) * 2 * PI) * a,
              s = Math.sin((i / n) * 2 * PI) * b;
            return [u + c * Math.cos(tilt) - s * Math.sin(tilt), v + c * Math.sin(tilt) + s * Math.cos(tilt)];
          }),
        ),
      ring: (u, v, r, w, n = 18) =>
        d.line(
          range(n + 1, (i) => [u + Math.cos((i / n) * 2 * PI) * r, v + Math.sin((i / n) * 2 * PI) * r]),
          w,
        ),
      note(u, v, k = 1, pair = 0) {
        const one = (x) =>
          d.oval(x, v, 0.3 * k, 0.21 * k, 0.5, 8).line(
            [
              [x + 0.26 * k, v],
              [x + 0.26 * k, v + 1.5 * k],
            ],
            0.09 * k,
          );
        one(u);
        if (pair) {
          one(u + 0.95 * k);
          return d.line(
            [
              [u + 0.22 * k, v + 1.45 * k],
              [u + 1.25 * k, v + 1.45 * k],
            ],
            0.24 * k,
          );
        }
        return d.line([
          [u + 0.26 * k, v + 1.5 * k, 0.2 * k],
          [u + 0.62 * k, v + 1.05 * k, 0.16 * k],
          [u + 0.55 * k, v + 0.7 * k, 0.05 * k],
        ]);
      },
    };
  return d;
};
// the five pictures, each round the middle of its frame, about 20 m wide and 9 m high. D: dark, L: the light of the panel
const FILM = {
  // Ganpati dancing in a ring of flames
  dance(D, L) {
    D.ring(0, 0, 4.05, 0.42, 30);
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * 2 * PI,
        p = (r, b) => [Math.cos(a + b) * r, Math.sin(a + b) * r];
      D.shape([p(4.2, -0.085), p(4.42, -0.06), p(4.85, 0.05), p(4.42, 0.07), p(4.2, 0.085)]);
    }
    // legs: one carries him, the other swings out
    D.line([
      [0.35, -0.6, 1.0],
      [0.95, -1.5, 0.75],
      [0.62, -2.4, 0.5],
      [0.5, -3.15, 0.34],
    ]).line([
      [0.3, -3.2, 0.26],
      [1.2, -3.3, 0.2],
    ]);
    D.line([
      [-0.3, -0.7, 1.0],
      [-1.5, -0.95, 0.75],
      [-2.1, -1.75, 0.45],
      [-2.75, -2.35, 0.3],
    ]).line([
      [-2.65, -2.45, 0.26],
      [-3.2, -1.95, 0.16],
    ]);
    D.oval(0, 0.2, 0.98, 1.02).oval(0, -0.62, 0.9, 0.5);
    // arms with bracelets, a lotus and an axe in the upper hands
    D.line([
      [0.6, 0.95, 0.5],
      [1.55, 1.0, 0.38],
      [2.15, 1.75, 0.3],
      [2.3, 2.15, 0.2],
    ]).oval(2.38, 2.45, 0.34, 0.3);
    D.line([
      [-0.6, 0.95, 0.5],
      [-1.55, 0.95, 0.38],
      [-2.1, 1.7, 0.3],
      [-2.2, 2.05, 0.2],
    ]).line([
      [-2.3, 1.6, 0.12],
      [-2.15, 2.95, 0.12],
    ]);
    D.shape([
      [-2.1, 2.3],
      [-1.65, 2.2],
      [-1.6, 2.9],
      [-2.05, 2.75],
    ]);
    D.line([
      [0.7, 0.6, 0.46],
      [1.7, 0.2, 0.36],
      [2.75, 0.55, 0.26],
      [3.1, 0.95, 0.16],
    ]);
    D.line([
      [-0.7, 0.6, 0.46],
      [-1.75, 0.35, 0.36],
      [-1.35, -0.25, 0.28],
      [-0.75, -0.2, 0.2],
    ]);
    // ears, head, crown
    D.oval(-0.78, 1.95, 0.5, 0.58, 0.3).oval(0.98, 1.95, 0.5, 0.58, -0.3).oval(0.1, 1.85, 0.66, 0.7);
    D.shape([
      [-0.46, 2.3],
      [0.66, 2.3],
      [0.5, 2.75],
      [0.28, 2.95],
      [0.1, 3.45],
      [-0.08, 2.95],
      [-0.3, 2.75],
    ]);
    // sashes flying
    D.line([
      [0.75, -0.45, 0.24],
      [1.7, -0.75, 0.2],
      [2.5, -0.4, 0.14],
      [3.1, -0.75, 0.05],
    ]);
    D.line([
      [-0.7, -0.2, 0.22],
      [-2.2, -0.15, 0.18],
      [-2.9, 0.25, 0.05],
    ]);
    // what is cut out again: trunk, eyes, belt, necklace
    const c = L;
    c.line(
      [
        [-0.2, 1.62],
        [-0.25, 1.1],
        [-0.05, 0.55],
        [0.4, 0.3],
        [0.8, 0.45],
        [0.85, 0.8],
      ],
      0.07,
    );
    c.line(
      [
        [0.38, 1.62],
        [0.32, 1.15],
        [0.4, 0.8],
        [0.58, 0.78],
        [0.62, 0.92],
      ],
      0.07,
    );
    c.line(
      [
        [-0.85, -0.42],
        [0, -0.7],
        [0.85, -0.42],
      ],
      0.09,
    ).line(
      [
        [-0.75, 0.9],
        [-0.35, 0.75],
      ],
      0.07,
    );
    c.oval(-0.18, 1.95, 0.09, 0.07, 0, 6).oval(0.38, 1.95, 0.09, 0.07, 0, 6);
    c.line(
      [
        [-0.4, 2.32],
        [0.6, 2.32],
      ],
      0.07,
    );
    D.note(-8.6, -2.4, 1.1).note(7.2, 1.4, 1.2, 1).note(6.4, -2.9, 1).note(-7.6, 1.9, 1, 1);
  },
  // the camera on its tripod, the gramophone
  camera(D, L) {
    D.line([
      [-5, 0.3, 0.3],
      [-7.1, -4.1, 0.16],
    ])
      .line([
        [-5, 0.3, 0.3],
        [-4.7, -4.3, 0.16],
      ])
      .line([
        [-5, 0.3, 0.3],
        [-2.9, -4.0, 0.16],
      ]);
    D.line(
      [
        [-6.05, -1.9],
        [-4, -1.9],
      ],
      0.09,
    );
    D.shape([
      [-6.3, 0.35],
      [-3.9, 0.85],
      [-4.2, 2.3],
      [-6.6, 1.8],
    ])
      .oval(-5.75, 2.75, 0.85, 0.85)
      .oval(-4.1, 3.05, 0.72, 0.72);
    D.shape([
      [-6.5, 0.75],
      [-7.6, 0.2],
      [-7.95, 1.75],
      [-6.75, 1.55],
    ]).line(
      [
        [-3.95, 1.5],
        [-3.2, 1.65],
      ],
      0.4,
    );
    L.ring(-5.75, 2.75, 0.5, 0.1, 12)
      .ring(-4.1, 3.05, 0.4, 0.1, 12)
      .line(
        [
          [-6.0, 0.8],
          [-4.35, 1.15],
        ],
        0.1,
      );
    // horn of petals, record, box
    const h = [3.6, 1.7],
      n = 11;
    for (let i = 0; i < n; i++) {
      const a = 0.62 + (i / (n - 1)) * 2.75,
        w = 0.15,
        p = (r, b) => [h[0] + Math.cos(b) * r * 1.02, h[1] + Math.sin(b) * r * 1.12];
      D.shape([p(0.35, a - w * 0.6), p(2.15, a - w), p(2.55, a), p(2.15, a + w), p(0.35, a + w * 0.6)]);
    }
    D.line([
      [3.6, 1.7, 0.9],
      [4.6, 0.75, 0.55],
      [5.4, 0.1, 0.36],
      [5.5, -0.6, 0.26],
      [4.9, -1.05, 0.2],
    ]);
    D.oval(4.3, -1.35, 1.95, 0.62, 0.06);
    D.shape([
      [2, -1.75],
      [4.5, -2.35],
      [7, -1.6],
      [7, -3.1],
      [4.5, -3.95],
      [2, -3.3],
    ]);
    L.line(
      [
        [2.05, -1.9],
        [4.5, -2.5],
        [6.95, -1.76],
      ],
      0.09,
    ).line(
      [
        [4.5, -2.5],
        [4.5, -3.9],
      ],
      0.09,
    );
    L.ring(4.3, -1.35, 0.3, 0.07, 10);
    D.line(
      [
        [7, -2.4],
        [7.7, -2.4],
        [7.7, -3.1],
      ],
      0.14,
    );
    D.note(-9.3, -2.2, 1.05, 1).note(-1.6, 1.7, 1.15).note(-1.2, -3.4, 1.1, 1).note(8.2, 1.6, 1.1).note(0.2, 3.1, 0.8);
  },
  // tanpura and drums
  drums(D, L) {
    D.oval(-6.4, -2.6, 1.5, 1.35)
      .line([
        [-6.25, -1.4, 1.1],
        [-5.95, 0.2, 0.5],
        [-5.6, 4.0, 0.36],
      ])
      .line(
        [
          [-6.1, 3.4],
          [-5.15, 3.5],
        ],
        0.16,
      )
      .line(
        [
          [-6.05, 2.8],
          [-5.2, 2.9],
        ],
        0.16,
      );
    L.oval(-6.35, -1.9, 0.62, 0.12, 0.1, 10)
      .line(
        [
          [-6.3, -1.9],
          [-5.62, 3.7],
        ],
        0.06,
      )
      .ring(-6.4, -2.75, 0.9, 0.05, 14);
    D.oval(1.6, -2.2, 1.85, 1.85, 0, 20).oval(0.2, 0.55, 0.95, 0.62, 0.15).oval(2.7, 0.65, 0.95, 0.62, -0.15);
    D.shape([
      [-2.6, -1.2],
      [-0.5, -1.0],
      [-0.6, -2.4],
      [-2.4, -2.6],
    ]).shape([
      [3.9, -1.0],
      [6, -1.2],
      [5.8, -2.9],
      [4.1, -2.7],
    ]);
    for (const [u, b, v, t] of [
      [-3, -3.2, 2.3, 0.18],
      [5.2, 5.9, 2.7, -0.2],
    ])
      D.line(
        [
          [b, -4.1],
          [u, v],
        ],
        0.12,
      ).oval(u, v, 1.55, 0.13, t, 12);
    for (const [a, b] of [
      [-2.3, -2.9],
      [-0.8, -0.4],
      [4.3, 3.9],
      [5.6, 6.2],
    ])
      D.line(
        [
          [a, -2.5],
          [b, -4.1],
        ],
        0.12,
      );
    L.ring(1.6, -2.2, 1.4, 0.09, 20)
      .line(
        [
          [-2.55, -1.42],
          [-0.52, -1.22],
        ],
        0.07,
      )
      .line(
        [
          [3.95, -1.22],
          [5.95, -1.42],
        ],
        0.07,
      );
    D.note(8, -1.2, 1.2, 1).note(-9.2, 1.5, 1.1).note(7.4, 2.6, 0.9);
  },
  // two guitars
  guitars(D, L) {
    for (const [u, v, k, a] of [
      [-4.6, -1.5, 1.15, 0.62],
      [3.7, -1.9, 0.95, 0.38],
    ]) {
      const p = (x, y, w) => [
        u + (x * Math.cos(a) + y * Math.sin(a)) * k,
        v + (y * Math.cos(a) - x * Math.sin(a)) * k,
        ...(w ? [w * k] : []),
      ];
      D.oval(...p(0, -0.6), 1.75 * k, 1.5 * k, -a, 18).oval(...p(0, 1.15), 1.25 * k, 1.05 * k, -a, 16);
      D.line([p(0, 1.6, 0.42), p(0, 5.2, 0.34)]).line([p(0, 5.1, 0.62), p(0, 6.1, 0.5)]);
      for (const y of [5.3, 5.8]) D.line([p(-0.55, y), p(0.55, y)], 0.12 * k);
      L.ring(...p(0, 0.75), 0.5 * k, 0.1 * k, 12)
        .line([p(-0.55, -1.05), p(0.55, -1.05)], 0.16 * k)
        .line([p(0, -1.0), p(0, 5.0)], 0.05 * k);
    }
    D.note(-9, 1.4, 1.2, 1).note(0.1, -3.2, 1.2).note(8.2, 0.8, 1.2).note(7.2, -3.4, 1.1, 1).note(-1.2, 2.8, 0.9);
  },
  // a tune that blows across the wall
  tune(D) {
    const y = (u, i) => 1.3 * Math.sin(u * 0.42) + (i - 2) * (0.52 + 0.2 * Math.sin(u * 0.3 + 1));
    for (let i = 0; i < 5; i++)
      D.line(
        range(19, (j) => [-9.6 + (j * 19.2) / 18, y(-9.6 + (j * 19.2) / 18, i)]),
        0.09,
      );
    const c = [-6.3, y(-6.3, 2) - 0.2];
    D.line(
      [
        [0.1, -2.6, 0.5],
        [0.5, -2.7, 0.22],
        [0.65, -2.2, 0.18],
        [0.1, 2.2, 0.18],
        [0.3, 3.1, 0.22],
        [0.75, 3.3, 0.26],
        [0.85, 2.5, 0.3],
        [0.1, 1.2, 0.34],
        [-0.85, 0.2, 0.34],
        [-0.95, -0.8, 0.3],
        [-0.2, -1.45, 0.26],
        [0.75, -1.15, 0.26],
        [0.95, -0.3, 0.24],
        [0.3, 0.2, 0.22],
        [-0.2, -0.2, 0.14],
      ].map(([u, v, w]) => [c[0] + u * 1.05, c[1] + v * 1.05, w]),
    );
    for (const [u, i, k, p] of [
      [-3.6, 0, 1.25, 1],
      [-0.6, 3, 1.2, 0],
      [1.9, 1, 1.25, 0],
      [4.2, 2, 1.25, 1],
      [7.4, 0, 1.2, 0],
    ])
      D.note(u, y(u, i), k, p);
  },
};
// a piece of the corrugated shell with its pale inside, from u0 to u1. k0 and k1 count along the outline prof: 0 is its foot, 5.5 lies halfway between points 5 and 6
const shellAt = (prof, k) => {
  const i = Math.min(prof.length - 2, Math.floor(k));
  return [lerp(prof[i][0], prof[i + 1][0], k - i), lerp(prof[i][1], prof[i + 1][1], k - i)];
};
const kOf = (prof, v) => {
  const i = prof.findIndex((p, j) => v <= prof[j + 1][1]);
  return i + (v - prof[i][1]) / (prof[i + 1][1] - prof[i][1]);
};
const sheets = (f, prof, u0, u1, k0, k1, n, c, { out = 0, inside = 0.055 } = {}) => {
  const ks = [k0, ...range(prof.length, (i) => i).filter((i) => i > k0 && i < k1), k1],
    up = (v) => 0.3 + 0.9 * Math.max(0, 1 - (v + 7) / 14),
    pale = (v) => lit(...[0.9, 1, 1.02].map((x) => x * (inside + inside * 0.36 * (v + 7)))),
    back = within(prof, 0.1);
  for (let j = 0; j + 1 < ks.length; j++) {
    const [w0, v0] = shellAt(prof, ks[j]),
      [w1, v1] = shellAt(prof, ks[j + 1]),
      at = (u, v, w) => [u, v, w + out];
    for (let i = 0; i < n; i++) {
      const a = lerp(u0, u1, i / n),
        b = lerp(u0, u1, (i + 1) / n),
        q = i % 2 ? 0.8 : 1,
        t = (v) => (ks[j] >= 6 ? c.map((x) => x * 0.85 * q) : lit(...c.map((x) => x * up(v) * q)));
      f.q(at(a, v0, w0), at(b, v0, w0), at(b, v1, w1), at(a, v1, w1), t(v0), t(v1));
    }
    const m = Math.max(1, Math.round((u1 - u0) / 12)),
      [i0, y0] = shellAt(back, ks[j]),
      [i1, y1] = shellAt(back, ks[j + 1]);
    for (let i = 0; i < m; i++) {
      const a = lerp(u0, u1, i / m),
        b = lerp(u0, u1, (i + 1) / m);
      f.q(at(b, y0, i0), at(a, y0, i0), at(a, y1, i1), at(b, y1, i1), pale(v0), pale(v1));
    }
  }
};
// the edge of a shell: a strip that follows the outline
const rim = (f, prof, u, r, t) =>
  f.tube(
    prof.map(([w, v]) => [u, v, w, r]),
    3,
    t,
  );
// the steel frame in an opening of the shell: posts at us, rails at the heights rs
const frames = (f, prof, us, v0, v1, rs) => {
  const at = (v) => shellAt(prof, kOf(prof, v))[0];
  for (const u of us)
    f.tube(
      [v0, (v0 + v1) / 2, v1].map((v) => [u, v, at(v) - 0.12, 0.16]),
      4,
      GREYSTEEL,
    );
  for (const v of rs) f.bx(us[0], us.at(-1), v - 0.08, v + 0.08, at(v) - 0.2, at(v) - 0.05, GREYSTEEL, 'lr');
};
const TEAL = [0.035, 0.21, 0.27],
  TEALRIM = lit(0.22, 0.62, 0.72),
  GREYSTEEL = lit(0.17, 0.165, 0.155);
// skins that draw their inside themselves, because the light of the platforms shows through them
const LINED = ['film', 'pieces', 'windows', 'open'];
const SKIN = {
  // a strip of film that waves above the road: dark frame, two rows of holes, five pictures in pierced sheet metal with the lights of the station behind
  film(f, s, X) {
    const wave = (u) => 12.1 + 0.7 * Math.sin((u / 47) * 2 * PI + s * 1.7),
      at = (u, v, out = 0) => [u, v, wave(u) + out],
      INK = lit(0.012, 0.016, 0.034),
      SHADE = lit(0.04, 0.043, 0.045),
      glow = (v, k) =>
        lit(
          ...[0.3, 0.325, 0.32].map(
            (c) =>
              c * k * (0.62 + 0.75 * Math.exp(-(((v + 2.6) / 1.5) ** 2)) + 0.6 * Math.exp(-(((v - 4.6) / 1.7) ** 2))),
          ),
        ),
      patch = (a, b, v0, v1, out, t, t2 = t) =>
        f.q(at(a, v0, out), at(b, v0, out), at(b, v1, out), at(a, v1, out), t, t2),
      N = 44,
      B = -7,
      T = 8.7;
    for (let i = 0; i < N; i++) {
      const a = lerp(-X, X, i / N),
        b = lerp(-X, X, (i + 1) / N);
      patch(a, b, B, T, 0, INK);
      f.q(
        at(b, B, -0.15),
        at(a, B, -0.15),
        at(a, T, -0.15),
        at(b, T, -0.15),
        lit(0.07, 0.08, 0.085),
        lit(0.12, 0.135, 0.14),
      );
      f.q(at(a, T), at(b, T), [b, 8.8, 9.4], [a, 8.8, 9.4], [0.1, 0.12, 0.13]);
      f.q([a, 8.8, 9.4], [b, 8.8, 9.4], [b, 8.5, 1.7], [a, 8.5, 1.7], [0.1, 0.12, 0.13]);
      f.q([b, 8.7, 9.4], [a, 8.7, 9.4], [a, 8.4, 1.7], [b, 8.4, 1.7], lit(0.16, 0.18, 0.18));
      f.q(at(b, B), at(a, B), [a, B, 10.4], [b, B, 10.4], INK);
    }
    // the holes along both edges
    for (let i = 0; i < 60; i++) {
      const u = lerp(-X, X, (i + 0.5) / 60),
        k = 0.8 + 0.35 * f.rnd();
      patch(u - 0.72, u + 0.72, 6.65, 8.15, 0.06, glow(5.4, k), glow(7, k));
      patch(u - 0.72, u + 0.72, -6.55, -5.05, 0.06, glow(-4, k * 0.8), glow(-3.2, k * 0.8));
    }
    const W = (2 * X) / 5,
      half = W / 2 - 1.75,
      order = ['drums', 'camera', 'dance', 'guitars', 'tune'];
    for (let j = 0; j < 5; j++) {
      const c = -X + W * (j + 0.5),
        n = 9;
      for (let i = 0; i < n; i++) {
        const a = c + lerp(-half, half, i / n),
          b = c + lerp(-half, half, (i + 1) / n),
          vs = [-4.55, -3.4, -2.3, -0.9, 1.4, 3.4, 4.8, 6.1];
        for (let k = 0; k + 1 < vs.length; k++) {
          const q = 0.88 + 0.24 * f.rnd();
          patch(a, b, vs[k], vs[k + 1], 0.06, glow(vs[k], q), glow(vs[k + 1], q));
        }
        // the frame of the building shows through
        if (i % 2) patch(a - 0.13, a + 0.13, -4.55, 6.1, 0.09, glow(0, 0.62));
      }
      // slats between the pictures
      for (const [v0, v1] of [
        [-4.2, -1.2],
        [1.8, 5],
      ])
        for (let i = 0; i < 6; i++)
          patch(
            c + W / 2 - 1.1,
            c + W / 2 + (j < 4 ? 1.1 : -0.1),
            lerp(v0, v1, i / 6),
            lerp(v0, v1, (i + 0.55) / 6),
            0.06,
            glow(v0 + 1, 0.55),
          );
      const local = (u, v, out) => at(c + u, v + 0.78, out),
        name = order[s ? 4 - j : j];
      const D = onWall(f, local, 0.13, SHADE);
      FILM[name](D, D.tone(glow(0.6, 1.05)));
    }
    for (const u of [-X, X])
      f.tube(
        [
          [...at(u, B), 0.14],
          [...at(u, T), 0.14],
        ],
        4,
        lit(0.3, 0.33, 0.34),
      );
  },
  // copper and silver sheets that meet in slanting seams, with long slits for the air
  copper(f, s, X, prof) {
    const COPPER = [0.46, 0.125, 0.03],
      SILVER = [0.21, 0.19, 0.165],
      cut = [-X, -47, -25, -4, 21, 43, X],
      lean = [0, 1, -1, 1, -1, 1, 0],
      at = (j, v) => cut[j] + lean[j] * (v - 1) * 0.34 * (s ? -1 : 1),
      up = (v) => 0.3 + 0.95 * Math.max(0, 1 - (v + 7) / 15),
      w = (v) => {
        for (let k = 0; k + 1 < prof.length; k++)
          if (v <= prof[k + 1][1])
            return lerp(prof[k][0], prof[k + 1][0], (v - prof[k][1]) / (prof[k + 1][1] - prof[k][1]));
        return prof[7][0];
      };
    for (let j = 0; j + 1 < cut.length; j++) {
      const n = Math.round((cut[j + 1] - cut[j]) / 1.7),
        c = (j + s) % 2 ? SILVER : COPPER,
        u = (v, i) => lerp(at(j, v), at(j + 1, v), i / n);
      for (let k = 0; k + 1 < prof.length; k++) {
        const [w0, v0] = prof[k],
          [w1, v1] = prof[k + 1];
        for (let i = 0; i < n; i++) {
          const q = (i % 2 ? 0.76 : 1) * (0.94 + 0.12 * f.rnd()),
            t = (v) => (k > 6 ? c.map((x) => x * 0.4 * q) : lit(...c.map((x) => x * up(v) * q)));
          f.q([u(v0, i), v0, w0], [u(v0, i + 1), v0, w0], [u(v1, i + 1), v1, w1], [u(v1, i), v1, w1], t(v0), t(v1));
        }
      }
      // slits: light behind them, a steel louvre across
      for (const [a, b, v0, v1] of [
        [0.14, 0.86, -1.1, 0.35],
        [0.22, 0.62, 3.0, 4.4],
      ]) {
        const p = (k, v, o) => [lerp(at(j, v), at(j + 1, v), k), v, w(v) + o],
          m = (v0 + v1) / 2 + 0.1;
        f.q(p(a, v0, 0.05), p(b, v0, 0.05), p(b, m, 0.05), p(a, m, 0.05), lit(0.05, 0.055, 0.06), lit(0.3, 0.32, 0.31));
        f.q(p(a, m, 0.05), p(b, m, 0.05), p(b, v1, 0.05), p(a, v1, 0.05), lit(0.95, 0.98, 0.92), lit(0.4, 0.42, 0.4));
        f.q(p(a, m - 0.12, 0.16), p(b, m - 0.12, 0.16), p(b, m + 0.06, 0.2), p(a, m + 0.06, 0.2), lit(0.3, 0.31, 0.32));
      }
      if (j)
        f.tube(
          prof.slice(0, 8).map(([x, v]) => [at(j, v), v, x + 0.02, 0.09]),
          3,
          lit(0.3, 0.27, 0.24),
        );
    }
  },
  // Paud Phata: ribbed steel-blue sheets in pieces with pale blue edges, a slit with rungs beside each edge, and a narrow sand-coloured piece between two of them
  pieces(f, s, X, prof) {
    const BLUE = [0.055, 0.15, 0.285],
      SAND = [0.3, 0.215, 0.125],
      EDGE = lit(0.17, 0.42, 0.72),
      SLIT = 1.1,
      lo = kOf(prof, -5.4),
      hi = kOf(prof, 6.2);
    // from the middle of one blue piece to its edges, with an open slit beside each edge that is not the end of the station
    for (const [a, b] of [
      [-X, -30],
      [-21, 21],
      [30, X],
    ]) {
      const l = a > -X ? a + 0.7 : a,
        r = b < X ? b - 0.7 : b,
        l1 = a > -X ? l + SLIT : l,
        r1 = b < X ? r - SLIT : r;
      sheets(f, prof, l1, r1, 0, prof.length - 1, Math.round((r1 - l1) / 1.9), BLUE);
      for (const [p, q, open] of [
        [a, l, l > a],
        [l, l1, l > a],
        [r1, r, r < b],
        [r, b, r < b],
      ]) {
        if (!open) continue;
        if (q - p < 1) sheets(f, prof, p, q, 0, prof.length - 1, 1, BLUE);
        else {
          sheets(f, prof, p, q, 0, lo, 1, BLUE);
          sheets(f, prof, p, q, hi, prof.length - 1, 1, BLUE);
          for (let i = 1; i < 12; i++) {
            const [w, v] = shellAt(prof, lerp(lo, hi, i / 12));
            f.bx(p, q, v - 0.09, v + 0.09, w - 0.12, w, EDGE, 'klr');
          }
        }
      }
      for (const u of [a, b]) rim(f, prof, u, 0.2, EDGE);
    }
    for (const u of [-25.5, 25.5]) {
      sheets(f, prof, u - 2.7, u + 2.7, 0, prof.length - 1, 3, SAND, { out: 0.25 });
      for (const e of [-2.7, 2.7])
        rim(
          f,
          prof.map(([w, v]) => [w + 0.25, v]),
          u + e,
          0.14,
          lit(0.16, 0.2, 0.25),
        );
    }
  },
  // Anand Nagar: every second bay beside the platform is open between grey posts, with one rail across; pale grey sheets inside
  windows(f, s, X, prof) {
    const N = 22,
      W = (2 * X) / N,
      lo = kOf(prof, 1.0),
      hi = kOf(prof, 4.0),
      top = prof.length - 1;
    sheets(f, prof, -X, X, 0, lo, N * 2, TEAL, { inside: 0.1 });
    sheets(f, prof, -X, X, hi, top, N * 2, TEAL, { inside: 0.1 });
    for (let i = 0; i < N; i++) {
      const a = -X + W * i,
        b = a + W;
      if (i % 2 === s) {
        sheets(f, prof, a, b, lo, hi, 2, TEAL, { inside: 0.1 });
        continue;
      }
      frames(f, prof, [a, b], 1.0, 4.0, [2.7]);
    }
    for (const u of [-X, X]) rim(f, prof, u, 0.17, TEALRIM);
  },
  // Vanaz: beside the platforms there is only the grey steel frame and a glass railing, and the hills behind
  open(f, s, X, prof) {
    const lo = kOf(prof, 1.0),
      hi = kOf(prof, 5.6),
      top = prof.length - 1,
      E = 54;
    sheets(f, prof, -X, X, 0, lo, 44, TEAL, { inside: 0.1 });
    sheets(f, prof, -X, X, hi, top, 44, TEAL, { inside: 0.1 });
    for (const [a, b] of [
      [-X, -E],
      [E, X],
    ])
      sheets(f, prof, a, b, lo, hi, 4, TEAL, { inside: 0.1 });
    frames(
      f,
      prof,
      range(19, (i) => lerp(-E, E, i / 18)),
      1.0,
      5.6,
      [3.4, 4.9],
    );
    f.bx(-E, E, 2.12, 2.2, 11.05, 11.15, lit(0.42, 0.42, 0.4), 'kb');
    for (const u of [-X, X]) rim(f, prof, u, 0.17, TEALRIM);
  },
};
// ===== Karve Road: Dashabhuja Ganpati Mandir, Vimlabai Garware Prashala, St. Crispin's Church =====
// flat arch of small scallops between two uprights, its foot at height s, with the wall above it up to top. back: seen from behind too
const cusp = (f, a, b, s, rise, top, t, edge, { w = 0.1, d = 0.2, n = 9, back = 0 } = {}) => {
  const c = (a + b) / 2,
    h = (b - a) / 2,
    p = (k, o) => {
      const g = k * PI,
        e = (v) => Math.sign(v) * Math.abs(v) ** 0.55;
      return [c - e(Math.cos(g)) * h * o, s + e(Math.sin(g)) * rise * o];
    },
    e = range(2 * n + 1, (i) => p(i / (2 * n), i % 2 ? 1 : 0.94)),
    out = [[a, s], ...e, [b, s], [b, top], [a, top]];
  f.poly(out, w, t);
  if (back)
    f.at(0, 0, 0, PI).poly(
      out.map(([u, v]) => [-u, v]),
      d - w,
      t,
    );
  for (let i = 0; i + 1 < e.length; i++) {
    const [x, y] = [e[i], e[i + 1]],
      o = (q) => [c + (q[0] - c) * 1.05, s + (q[1] - s) * 1.09];
    f.q([...x, w + 0.03], [...y, w + 0.03], [...o(y), w + 0.03], [...o(x), w + 0.03], edge);
    f.q([...y, w + 0.03], [...x, w + 0.03], [...x, w - d], [...y, w - d], mul(t, 0.6));
  }
};
// a feathery palm in a clump, as in front of many old houses
const areca = (F, ctx, u, w, h, n = 11) => {
  const y = ground(F, ctx, u, w);
  for (const [a, b, k] of [
    [0, 0, 1],
    [0.35, 0.1, 0.7],
    [-0.25, 0.3, 0.8],
  ]) {
    const H = h * k * 0.55;
    F.tube(
      [
        [u + a, y - 0.2, w + b, 0.07],
        [u + a * 1.6, y + H, w + b * 1.6, 0.045],
      ],
      4,
      [0.2, 0.22, 0.09],
    );
    for (let i = 0; i < n; i++) {
      const g = (i / n) * 2 * PI + ctx.rnd(),
        L = h * k * (0.42 + 0.16 * ctx.rnd()),
        up = 0.75 + ctx.rnd() * 0.7,
        c = [0.05 + ctx.rnd() * 0.05, 0.13 + ctx.rnd() * 0.07, 0.02],
        P = range(5, (j) => {
          const x = j / 4;
          return [
            u + a * 1.6 + Math.cos(g) * L * x,
            y + H + L * (up * x - 1.05 * x * x),
            w + b * 1.6 + Math.sin(g) * L * x,
          ];
        });
      for (let j = 0; j < 4; j++)
        for (const s of [-1, 1]) {
          const r = (q) => 0.36 * k * (q < 1 ? 0.5 : q < 4 ? 1 : 0.1),
            e = (q) => [P[q][0] - Math.sin(g) * r(q) * s, P[q][1] - r(q) * 0.45, P[q][2] + Math.cos(g) * r(q) * s];
          F.q(P[j], P[j + 1], e(j + 1), e(j), c);
          F.q(P[j + 1], P[j], e(j), e(j + 1), mul(c, 0.7));
        }
    }
  }
};
// Dashabhuja Ganpati Mandir at Paud Phata: a dusty pink hall with scalloped arches, and behind it the tall spire of niches and little domes. w = 0 is the front of the hall
function dashabhuja(g, l, ctx) {
  const F = frame(g, l, ctx),
    gr = (u, w) => ground(F, ctx, u, w),
    ROSE = [0.4, 0.2, 0.18],
    MAROON = [0.2, 0.05, 0.05],
    PALE = [0.5, 0.42, 0.38],
    MARBLE = [0.56, 0.5, 0.43],
    RED = [0.42, 0.02, 0.03],
    // the spire is lit from the roof: strong at its foot, fading upwards
    flood = (v, k = 1) => {
      const q = k * (0.16 + 0.95 * Math.exp(-Math.max(0, v - 5) / 4.2));
      return lit(0.4 * q, 0.165 * q, 0.15 * q);
    },
    X = 4.6,
    D = 6.4,
    Y0 = 0.7,
    Y1 = 3.75,
    us = [-X, -2.35, 2.35, X],
    ws = [0, -3.2, -D];
  // plinth, marble floor, steps
  F.bx(-X - 0.5, X + 0.5, -1.4, Y0, -12.2, 0.5, mul(MAROON, 1.2), 'b', MAROON);
  F.q(
    [-X - 0.5, Y0 + 0.01, 0.5],
    [X + 0.5, Y0 + 0.01, 0.5],
    [X + 0.5, Y0 + 0.01, -D],
    [-X - 0.5, Y0 + 0.01, -D],
    MARBLE,
  );
  F.steps(-1.7, 1.7, -0.4, Y0, 0.5, 1.7, 4, mul(PALE, 0.8));
  F.q(
    [-0.7, Y0 + 0.03, 0.45],
    [0.7, Y0 + 0.03, 0.45],
    [0.7, Y0 + 0.03, -D + 0.1],
    [-0.7, Y0 + 0.03, -D + 0.1],
    [0.4, 0.015, 0.03],
  );
  // fluted columns on maroon feet, a square post above each
  const column = (u, w) => {
    F.bx(u - 0.3, u + 0.3, Y0, Y0 + 0.5, w - 0.3, w + 0.3, MAROON, 'b');
    for (const [r, k] of [
      [0.2, 1],
      [0.185, 0.72],
    ])
      F.lathe(
        u,
        w,
        [
          [r, Y0 + 0.5],
          [r * 0.9, Y0 + 1.75],
        ],
        8,
        mul(PALE, k),
        true,
        k < 1 ? PI / 8 : 0,
      );
    F.lathe(
      u,
      w,
      [
        [0.18, Y0 + 1.72],
        [0.27, Y0 + 1.86],
        [0.22, Y0 + 1.94],
        [0.32, Y0 + 2.12],
      ],
      8,
      [MAROON, mul(ROSE, 0.7), MAROON],
      true,
    );
    F.bx(u - 0.2, u + 0.2, Y0 + 2.1, Y1, w - 0.2, w + 0.2, ROSE, 'bt');
  };
  for (const w of ws) for (const u of w === -D ? [-X, X] : us) column(u, w);
  const arch = (f, a, b, back) =>
    cusp(f, a + 0.2, b - 0.2, Y0 + 2.2, Math.min(0.72, (b - a) * 0.3), Y1, ROSE, PALE, {
      back,
      w: 0.12,
      d: 0.24,
      n: b - a > 4 ? 11 : 6,
    });
  for (let i = 0; i < 3; i++) arch(F, us[i], us[i + 1], 1);
  for (const s of [-1, 1]) {
    const f = F.at(s * X, 0, 0, s > 0 ? -PI / 2 : PI / 2);
    for (let i = 0; i < 2; i++) arch(f, ...(s > 0 ? [-ws[i], -ws[i + 1]] : [ws[i + 1], ws[i]]), 1);
  }
  // beam, a dark hollow under the eave, the slab with its row of small blocks
  F.bx(-X - 0.25, X + 0.25, Y1, Y1 + 0.2, -D - 0.1, 0.25, PALE, 't');
  F.q(
    [-X, Y1 - 0.02, -D],
    [X, Y1 - 0.02, -D],
    [X, Y1 - 0.02, 0],
    [-X, Y1 - 0.02, 0],
    lit(0.3, 0.26, 0.2),
    undefined,
    [0, -1, 0],
  );
  {
    const E = 0.85,
      z = -12,
      at = (o, v) => [
        [-X - o, v, o],
        [X + o, v, o],
        [X + o, v, z - o],
        [-X - o, v, z - o],
      ],
      lo = at(0.25, Y1 + 0.2),
      hi = at(E, Y1 + 0.62),
      up = at(E, Y1 + 0.9);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      F.q(lo[i], lo[j], hi[j], hi[i], lit(0.11, 0.045, 0.045), lit(0.04, 0.018, 0.018));
      F.q(hi[i], hi[j], up[j], up[i], mul(ROSE, 0.55), ROSE);
    }
    F.q(...up, mul(ROSE, 0.6));
    for (let i = 0; i < 34; i++) {
      const u = lerp(-X - E + 0.1, X + E - 0.1, (i + 0.5) / 34);
      F.bx(u - 0.07, u + 0.07, Y1 + 0.5, Y1 + 0.64, E - 0.16, E + 0.05, PALE, 'kt');
    }
  }
  // the shrine: walls of pale marble, a frieze of brown rings, wooden doors folded back, the god behind them
  const S = 2.75,
    Z = -D - 0.1;
  F.bx(-X, X, Y0, Y1 + 0.3, -12, Z - 0.01, ROSE, 'bt');
  F.f(-X + 0.3, X - 0.3, Y0, Y1, Z, MARBLE);
  for (let i = 0; i < 9; i++)
    F.f(lerp(-4.2, 4.1, i / 9), lerp(-4.2, 4.1, i / 9) + 0.12, Y0, Y1 - 0.9, Z + 0.01, mul(MARBLE, 0.84));
  F.f(-X + 0.3, X - 0.3, Y1 - 0.62, Y1 - 0.18, Z + 0.02, [0.6, 0.52, 0.4]);
  for (let i = 0; i < 20; i++) {
    const u = lerp(-4.1, 4.1, i / 19);
    for (const [r, w, c] of [
      [0.17, 0.03, [0.2, 0.08, 0.035]],
      [0.11, 0.04, [0.6, 0.52, 0.4]],
      [0.05, 0.05, [0.2, 0.08, 0.035]],
    ])
      F.poly(
        range(8, (k) => [u + Math.cos(k * 0.785) * r, Y1 - 0.4 + Math.sin(k * 0.785) * r]),
        Z + w,
        c,
      );
  }
  F.f(-0.8, 0.8, Y0, Y0 + 2.35, Z + 0.02, lit(2.1, 1.15, 0.42), lit(1.1, 0.55, 0.18));
  for (const s of [-1, 1]) {
    F.bx(s * 0.86 - 0.07, s * 0.86 + 0.07, Y0, Y0 + 2.45, Z, Z + 0.1, [0.24, 0.1, 0.04], 'kb');
    F.bx(s * 1.35 - 0.42, s * 1.35 + 0.42, Y0 + 0.1, Y0 + 2.3, Z + 0.1, Z + 0.15, [0.28, 0.12, 0.05], 'k');
    F.f(s * 1.35 - 0.3, s * 1.35 + 0.3, Y0 + 0.3, Y0 + 2.1, Z + 0.16, [0.3, 0.26, 0.2]);
  }
  F.bx(-0.93, 0.93, Y0 + 2.35, Y0 + 2.5, Z, Z + 0.1, [0.24, 0.1, 0.04], 'kb');
  {
    const w = Z + 0.05,
      SILVER = lit(1.3, 1.25, 1.15);
    F.f(-0.55, 0.55, Y0, Y0 + 0.55, w, [0.6, 0.52, 0.45]);
    F.band({ u: 0, s: 0, sp: Y0 + 1.35, hw: 0.42, k: 'r' }, 0.16, w, w + 0.03, SILVER, undefined, 5, 0.8);
    F.ball(0, Y0 + 0.95, w + 0.1, 0.36, lit(1.5, 0.28, 0.04), 8, 1.1);
    F.ball(0, Y0 + 1.42, w + 0.14, 0.2, lit(1.6, 0.32, 0.05), 7);
    F.lathe(
      0,
      w + 0.14,
      [
        [0.17, Y0 + 1.56],
        [0.11, Y0 + 1.7],
        [0.02, Y0 + 1.88],
      ],
      7,
      lit(2.2, 1.5, 0.35),
    );
    for (const [r, c] of [
      [0.3, lit(1.6, 1.0, 0.05)],
      [0.24, lit(1.3, 0.04, 0.05)],
      [0.18, lit(1.6, 1.5, 1.2)],
    ])
      for (let i = 0; i <= 8; i++)
        F.spark(Math.cos(PI + (i / 8) * PI) * r, Y0 + 1.3 + Math.sin(PI + (i / 8) * PI) * r * 1.9, w + 0.42, 0.045, c);
    for (const s of [-1, 1]) F.spark(s * 0.62, Y0 + 0.7, w + 0.3, 0.05, DIYA);
  }
  F.rail(-1.5, -0.8, Y0, 0.95, Z + 1.6, RED, 0.12);
  F.rail(0.8, 1.5, Y0, 0.95, Z + 1.6, RED, 0.12);
  // the spire
  const zc = -9.2,
    T = F.at(0, 0, zc),
    B = Y1 + 0.9;
  T.bx(-S, S, B, B + 0.95, -S, S, flood(B, 0.8), 'b', flood(B + 1, 0.95));
  T.bx(-S - 0.12, S + 0.12, B + 0.85, B + 1.0, -S - 0.12, S + 0.12, flood(B + 1, 1.15), '');
  for (let k = 0; k < 4; k++) {
    const f = T.at(0, 0, 0, (k * PI) / 2);
    for (let i = 0; i < 9; i++) {
      const u = lerp(-S + 0.3, S - 0.3, i / 8);
      f.poly(
        [
          [u - 0.2, B + 0.72],
          [u - 0.22, B + 0.42],
          [u, B + 0.1],
          [u + 0.22, B + 0.42],
          [u + 0.2, B + 0.72],
        ],
        S + 0.02,
        flood(B, i % 2 ? 0.42 : 0.55),
      );
    }
  }
  const N = 12,
    face = (r0, r1, v0, v1, k, t0 = N) => {
      for (let i = 0; i < t0; i++) {
        const f = T.at(0, 0, 0, ((i + 0.5) / t0) * 2 * PI),
          q = Math.tan(PI / t0),
          c = k * (i % 2 ? 0.8 : 1);
        f.q([-r0 * q, v0, r0], [r0 * q, v0, r0], [r1 * q, v1, r1], [-r1 * q, v1, r1], flood(v0, c), flood(v1, c));
      }
    },
    domes = (r, v, s, n = N) => {
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) / n) * 2 * PI;
        T.lathe(
          Math.sin(a) * r,
          Math.cos(a) * r,
          [
            [0.5 * s, v],
            [0.72 * s, v + 0.32 * s],
            [0.62 * s, v + 0.72 * s],
            [0.22 * s, v + 1.05 * s],
            [0.03 * s, v + 1.45 * s],
          ],
          6,
          [flood(v, 0.7), flood(v, 1.25), flood(v, 0.95), flood(v, 1.2)],
          true,
        );
      }
    },
    tier = (r, v0, v1) => {
      const h = v1 - v0;
      face(r, r * 0.95, v0, v1, 0.7);
      for (let i = 0; i < N; i++) {
        const f = T.at(0, 0, 0, ((i + 0.5) / N) * 2 * PI),
          hw = r * 0.155,
          q = { u: 0, s: v0 + h * 0.16, sp: v0 + h * 0.56, hw, k: 'r' };
        f.pane(q, r * 0.99, flood(v0, 0.16), flood(v1, 0.3), 3);
        f.band(q, r * 0.055, r * 0.95, r + 0.09, flood(v0 + h / 2, 1.3), undefined, 4, h * 0.4);
        f.bx(-hw * 1.5, hw * 1.5, v0 + h * 0.08, v0 + h * 0.16, r * 0.9, r + 0.14, flood(v0, 1.1), 'kb');
      }
      face(r * 0.99, r * 1.13, v1, v1 + h * 0.09, 1.15);
      face(r * 1.13, r * 1.13, v1 + h * 0.09, v1 + h * 0.15, 0.85);
      face(r * 1.13, r * 0.7, v1 + h * 0.15, v1 + h * 0.2, 0.6);
    };
  let v = B + 1;
  for (const r of [2.5, 2.35, 2.2]) {
    face(r, r, v, v + 0.17, 1, 8);
    face(r, r - 0.15, v + 0.17, v + 0.23, 0.6, 8);
    v += 0.23;
  }
  for (const [r, h, s] of [
    [1.98, 1.65, 0.46],
    [1.48, 1.45, 0.37],
    [1.05, 1.15, 0.27],
  ]) {
    tier(r, v, v + h);
    v += h * 1.17;
    domes(r * 1.0, v, s);
    if (s > 0.4) domes(r * 0.86, v + 0.3, s * 0.8);
    v += s * 0.45;
  }
  face(0.72, 0.9, v, v + 0.35, 1.1);
  face(0.9, 0.78, v + 0.35, v + 0.75, 1.3);
  face(0.78, 0.35, v + 0.75, v + 1.1, 1.1);
  face(0.35, 0.12, v + 1.1, v + 1.2, 0.9);
  kalash(T, 0, 0, v + 1.15, 1.0, lit(1.5, 0.95, 0.24));
  T.flag(0.5, 0.2, v + 0.9, 2.9, 0.75);
  // in front: a small vault with a ribbed finial like a pumpkin, a red stand with bells, two lamps of brass
  {
    const f = F.at(X + 1.7, gr(X + 1.7, 0.6), 0.6),
      W = [0.62, 0.58, 0.54];
    f.bx(-0.85, 0.85, -0.3, 0.75, -0.8, 0.8, mul(MAROON, 1.3), 'b');
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI,
        b = ((i + 1) / 6) * PI,
        p = (x, z) => [Math.cos(x) * 0.75, 0.75 + Math.sin(x) * 0.62, z];
      f.q(p(a, 0.7), p(a, -0.7), p(b, -0.7), p(b, 0.7), W);
      f.tri([0, 0.75, 0.7], p(a, 0.7), p(b, 0.7), i % 2 ? lit(0.8, 0.4, 0.1) : lit(0.7, 0.34, 0.08));
    }
    f.lathe(
      0,
      0,
      [
        [0.16, 1.34],
        [0.4, 1.5],
        [0.42, 1.68],
        [0.2, 1.9],
        [0.26, 1.98],
        [0.08, 2.08],
        [0.02, 2.4],
      ],
      10,
      [[0.5, 0.26, 0.15], [0.62, 0.32, 0.18], [0.55, 0.28, 0.16], MAROON, [0.55, 0.28, 0.16], [0.3, 0.14, 0.1]],
      true,
    );
    postAt(F, ctx, X + 1.7, 0.6, 0.9);
  }
  for (const s of [-1, 1]) {
    F.bx(-X - 1.7 + s * 0.6 - 0.05, -X - 1.7 + s * 0.6 + 0.05, gr(-X - 1.7, 0.8), 2.5, 0.75, 0.85, RED, 'b');
    F.lathe(
      -X - 1.7 + s * 0.25,
      0.8,
      [
        [0.17, 1.75],
        [0.14, 1.83],
        [0.1, 2.02],
        [0, 2.08],
      ],
      8,
      GOLD,
    );
    F.lathe(
      s * 2.35,
      1.0,
      [
        [0.2, gr(s * 2.35, 1)],
        [0.06, 0.15],
        [0.05, 1.05],
        [0.22, 1.12],
        [0.03, 1.2],
      ],
      7,
      GOLD,
    );
    F.spark(s * 2.35, 1.3, 1.0, 0.06, DIYA);
  }
  F.bx(-X - 2.35, -X - 1.05, 2.45, 2.55, 0.74, 0.86, RED, '');
  // the way in from the street: paving, a low wall with red railings, two posts and the board with the name
  const G = l.gate ?? 6.2,
    span = l.span ?? 8;
  for (let i = 0; i < 6; i++) {
    const [a, b] = [lerp(1.6, G + 0.6, i / 6), lerp(1.6, G + 0.6, (i + 1) / 6)];
    F.q(
      [-2, gr(-2, b) + 0.03, b],
      [2, gr(2, b) + 0.03, b],
      [2, gr(2, a) + 0.03, a],
      [-2, gr(-2, a) + 0.03, a],
      mul([0.36, 0.31, 0.28], i % 2 ? 0.8 : 1.1),
    );
  }
  for (const s of [-1, 1]) {
    const f = F.at(s * 2.35, gr(s * 2.35, G), G);
    f.bx(-0.3, 0.3, -0.4, 2.9, -0.3, 0.3, ROSE, 'b');
    f.bx(-0.4, 0.4, 2.9, 3.05, -0.4, 0.4, PALE, '');
    f.lathe(
      0,
      0,
      [
        [0.2, 3.05],
        [0.33, 3.2],
        [0.28, 3.42],
        [0.08, 3.6],
        [0, 3.85],
      ],
      10,
      [MAROON, ROSE, PALE, MAROON],
      true,
    );
    postAt(F, ctx, s * 2.35, G, 0.45);
    for (let i = 0; i < 3; i++) {
      const a = s * lerp(2.65, span, i / 3),
        b = s * lerp(2.65, span, (i + 1) / 3),
        r = F.at((a + b) / 2, gr((a + b) / 2, G), G),
        w = Math.abs(b - a) / 2;
      r.bx(-w, w, -0.5, 0.62, -0.14, 0.14, mul(ROSE, 0.8), 'b', ROSE);
      r.rail(-w + 0.05, w - 0.05, 0.62, 0.95, 0, RED, 0.17, 0.045);
      r.at(0, 0, 0, PI).rail(-w + 0.05, w - 0.05, 0.62, 0.95, 0, RED, 0.17, 0.045);
      r.bx(w - 0.1, w + 0.1, 0.62, 1.7, -0.1, 0.1, MAROON, 'b');
    }
    wallOf(F, ctx, s * 2.35, G, s * span, G);
  }
  {
    const y = gr(0, G) + 3.0,
      f = F.at(0, y, G);
    f.bx(-2.35, 2.35, 0.1, 1.15, -0.1, 0.08, MAROON, '');
    f.f(-2.27, 2.27, 0.18, 1.07, 0.09, lit(0.55, 0.045, 0.03));
    f.txt('das', 0, 0.44, 0.11, 0.62, lit(1.9, 1.35, 0.3), { fit: 4.2 });
    f.at(0, 0, -0.1, PI).txt('das2', 0, 0.44, 0.02, 0.5, lit(1.2, 0.9, 0.25), { fit: 3.6 });
    F.string(
      [
        [-2.35, y + 0.08, G + 0.14],
        [0, y + 0.08, G + 0.14],
        [2.35, y + 0.08, G + 0.14],
      ],
      0.2,
      0.05,
      lit(6, 3.2, 0.4),
      0.04,
    );
    // "Footwear at your own risk."
    const n = F.at(3.7, gr(3.7, G), G + 0.16);
    n.f(-0.75, 0.75, 0.12, 0.56, 0, [0.05, 0.09, 0.3]);
    n.txt('das1', 0, 0.27, 0.015, 0.19, lit(0.7, 0.7, 0.68), { fit: 1.36 });
  }
  F.string(
    range(7, (i) => [lerp(-X - 0.8, X + 0.8, i / 6), Y1 + 0.55, 0.92]),
    0.34,
    0.16,
  );
  for (const u of [-3.5, 3.5]) F.bx(u - 0.6, u + 0.6, Y1 - 0.12, Y1 - 0.05, -3.24, -3.16, COOL, 't');
  F.bx(-0.7, 0.7, Y1 - 0.78, Y1 - 0.72, Z + 0.06, Z + 0.14, COOL, 'k');
  for (const [u, w] of [
    [-1.4, 3.6],
    [2.9, 2.6],
  ]) {
    const s = F.P(u, 0, w);
    ctx.prop?.('person2', s[0], s[2], F.h + PI);
  }
  glowAt(F, ctx, 0, 3.2, -3, [96, 74, 48], 13);
  glowAt(F, ctx, 0, 3.4, 4, [70, 48, 27], 13);
  block(F, ctx, -X - 0.5, X + 0.5, -12.2, 0.6);
}
// Vimlabai Garware Prashala: white plaster front of three bays between wings of grey stone, red walls behind the balcony. w = 0 is the white front, the street lies in front of it
function prashala(g, l, ctx) {
  const F = frame(g, l, ctx),
    gr = (u, w) => ground(F, ctx, u, w),
    WH = [0.6, 0.55, 0.53],
    TOP = [0.56, 0.6, 0.58],
    SHUT = [0.27, 0.24, 0.23],
    RED = [0.44, 0.035, 0.04],
    GREY = [0.2, 0.25, 0.32],
    STONE = [0.19, 0.18, 0.165],
    GLASS = [0.06, 0.09, 0.1],
    INK = lit(0.24, 0.012, 0.02),
    L = 15,
    M = 8.4, // half the white front
    BACK = -29,
    V1 = 9.6, // floor of the balcony
    V2 = 13.1;
  // a window on the wall of f: frame, shutters or glass, above it the small panes
  const sash = (f, u, s, hw, h, { on, shut = 1, w = 0 } = {}) => {
    f.bx(u - hw, u + hw, s, s + h, w, w + 0.07, SHUT, 'k');
    f.bx(u - hw - 0.12, u + hw + 0.12, s - 0.14, s - 0.02, w, w + 0.16, GREY, 'k');
    const c = on ? lit(1.0, 0.72, 0.4) : GLASS,
      m = s + h * 0.76;
    f.f(u - hw + 0.09, u + hw - 0.09, m + 0.06, s + h - 0.08, w + 0.08, c);
    for (const k of [-1, 1]) {
      const a = k < 0 ? u - hw + 0.09 : u + 0.04,
        b = k < 0 ? u - 0.04 : u + hw - 0.09;
      if (shut && !on)
        for (const [p, q] of [
          [0.08, 0.36],
          [0.42, 0.7],
        ])
          f.f(a + 0.06, b - 0.06, s + h * p, s + h * q, w + 0.08, mul(SHUT, 1.25), mul(SHUT, 1.4));
      else {
        f.f(a, b, s + 0.08, m, w + 0.08, c);
        f.f((a + b) / 2 - 0.02, (a + b) / 2 + 0.02, s + 0.08, m, w + 0.09, SHUT);
        for (const x of [0.33, 0.66]) f.f(a, b, lerp(s, m, x) - 0.02, lerp(s, m, x) + 0.02, w + 0.09, SHUT);
      }
    }
  };
  // pierced stone of six-pointed stars, one every half metre, with a rail above
  const lattice = (f, a, b, v, h, w, t = WH) => {
    f.bx(a, b, v, v + 0.1, w - 0.07, w + 0.07, t, 'b');
    f.bx(a, b, v + h - 0.14, v + h, w - 0.1, w + 0.1, t, '');
    const n = Math.max(1, Math.round((b - a) / 0.56)),
      m = (b - a) / n,
      y = v + h / 2 - 0.02,
      r = (h - 0.24) / 2,
      bar = (p, q) => {
        const dx = q[0] - p[0],
          dy = q[1] - p[1],
          k = 0.035 / Math.hypot(dx, dy);
        f.q(
          [p[0] + dy * k, p[1] - dx * k, w],
          [q[0] + dy * k, q[1] - dx * k, w],
          [q[0] - dy * k, q[1] + dx * k, w],
          [p[0] - dy * k, p[1] + dx * k, w],
          t,
        );
      };
    for (let i = 0; i < n; i++) {
      const u = a + m * (i + 0.5);
      bar([u - m / 2, y - r], [u + m / 2, y + r]);
      bar([u - m / 2, y + r], [u + m / 2, y - r]);
      bar([u - m / 2, y - r], [u - m / 2, y + r]);
      f.poly(
        range(6, (k) => [u + Math.cos(k * 1.047) * 0.12, y + Math.sin(k * 1.047) * 0.12]),
        w + 0.01,
        t,
      );
    }
  };
  // --- the white front
  F.f(-M, M, -1.2, 1.2, 0, mul(GREY, 0.9), GREY);
  F.f(-M, M, 1.2, 8.5, 0, WH);
  F.f(-M, M, 8.5, 9.35, 0, RED);
  for (const s of [-1, 1]) F.at(s * M, 0, -0.45, s > 0 ? -PI / 2 : PI / 2).f(-0.45, 0.45, -1.2, 9.35, 0, WH);
  const pil = [-7.95, -6.85, -2.3, 2.3, 6.85, 7.95];
  for (const u of pil) {
    F.bx(u - 0.4, u + 0.4, -1.2, 1.2, 0, 0.34, STONE, 'kb');
    F.bx(u - 0.31, u + 0.31, 1.2, 8.0, 0, 0.26, WH, 'kbt');
    for (const v of [1.2, 4.25, 6.0, 7.3]) F.bx(u - 0.36, u + 0.36, v, v + 0.15, 0, 0.32, mul(WH, 1.1), 'k');
    for (const x of [-0.13, 0.13]) F.f(u + x - 0.03, u + x + 0.03, 1.5, 7.2, 0.27, mul(WH, 0.72));
    F.bx(u - 0.38, u + 0.38, 8.0, 8.2, 0, 0.34, WH, 'k');
    F.bx(u - 0.46, u + 0.46, 8.2, 8.42, 0, 0.42, mul(WH, 1.1), 'k');
    // the double brackets that carry the balcony
    for (const x of [-0.2, 0.2])
      for (const [v, w] of [
        [8.42, 0.45],
        [8.78, 0.72],
        [9.1, 1.0],
      ])
        F.bx(u + x - 0.1, u + x + 0.1, v, v + 0.38, 0, w, WH, 'kt');
  }
  const bays = [-4.58, 0, 4.58];
  // ground floor: wide windows on a panel of grey arches, in the middle the way in
  for (const u of [-4.58, 4.58]) {
    F.bx(u - 1.85, u + 1.85, 1.35, 4.1, 0, 0.1, SHUT, 'k');
    for (let i = 0; i < 3; i++) {
      const a = u - 1.78 + i * 1.2,
        c = u > 0 ? lit(0.85, 0.66, 0.4) : GLASS;
      F.f(a, a + 1.12, 3.32, 4.0, 0.11, c);
      F.f(a, a + 1.12, 1.45, 3.22, 0.11, c);
      for (const x of [0.28, 0.56, 0.84]) F.f(a + x - 0.025, a + x + 0.025, 1.45, 4.0, 0.12, SHUT);
      for (const v of [2.0, 2.6]) F.f(a, a + 1.12, v, v + 0.05, 0.12, SHUT);
    }
    F.f(u - 1.85, u + 1.85, 0.05, 1.05, 0.02, mul(GREY, 0.8));
    for (let i = 0; i < 7; i++)
      F.fan({ u: u - 1.56 + i * 0.52, s: 0, sp: 0.55, hw: 0.21, k: 'p' }, 0.04, mul(GREY, 1.35), 3);
    // above them a book, a pen and an inkpot in plaster
    F.bx(u - 1.7, u + 1.7, 4.55, 5.75, 0, 0.04, mul(WH, 1.08), 'k');
    F.f(u - 1.6, u + 1.6, 4.63, 5.67, 0.045, mul(WH, 0.86));
    const s = u > 0 ? -1 : 1,
      E = mul(WH, 1.15),
      leaf = (p, c) =>
        F.poly(s > 0 ? p.map(([x, y]) => [u + x, 5.15 + y]) : p.map(([x, y]) => [u - x, 5.15 + y]), 0.1, c);
    leaf(
      [
        [0, -0.3],
        [0.5, -0.24],
        [0.5, 0.3],
        [0, 0.22],
      ],
      E,
    );
    leaf(
      [
        [0, -0.3],
        [0, 0.22],
        [-0.5, 0.3],
        [-0.5, -0.24],
      ],
      mul(E, 0.86),
    );
    leaf(
      [
        [0.62, -0.34],
        [0.72, -0.36],
        [1.2, 0.3],
        [1.12, 0.32],
      ],
      E,
    );
    leaf(
      [
        [-1.25, -0.3],
        [-0.8, -0.3],
        [-0.88, 0],
        [-1.17, 0],
      ],
      E,
    );
    leaf(
      [
        [-1.05, -0.02],
        [-0.98, -0.02],
        [-1.3, 0.38],
        [-1.36, 0.3],
      ],
      mul(E, 0.9),
    );
  }
  F.bx(-1.75, 1.75, 0.62, 4.15, 0, 0.12, mul(WH, 0.9), 'k');
  F.f(-1.5, 1.5, 0.62, 3.95, 0.13, lit(0.42, 0.3, 0.16), lit(0.85, 0.68, 0.42));
  F.f(-0.85, 0.85, 0.62, 3.1, 0.135, lit(0.16, 0.11, 0.06), lit(0.3, 0.23, 0.14));
  F.f(-0.7, 0.7, 2.7, 3.0, 0.14, lit(1.6, 1.5, 1.2));
  for (const s of [-1, 1])
    for (let i = 0; i < 5; i++)
      F.f(s * (1.46 - i * 0.075) - 0.018, s * (1.46 - i * 0.075) + 0.018, 0.62, 3.9, 0.15, [0.16, 0.14, 0.14]);
  F.steps(-2.1, 2.1, -1.2, 0.62, 0.1, 2.2, 5, mul(STONE, 1.25));
  // Saraswati in her frame, a tube light over her
  F.bx(-0.68, 0.68, 4.45, 5.85, 0, 0.12, [0.16, 0.03, 0.025], 'k');
  F.f(-0.56, 0.56, 4.57, 5.73, 0.13, lit(0.05, 0.1, 0.07), lit(0.12, 0.16, 0.1));
  F.band({ u: 0, s: 0, sp: 5.2, hw: 0.36, k: 'r' }, 0.08, 0.13, 0.14, lit(0.6, 0.36, 0.08), undefined, 5, 0.5);
  F.poly(
    [
      [-0.3, 4.62],
      [0.34, 4.62],
      [0.26, 4.95],
      [0.12, 5.25],
      [-0.13, 5.25],
      [-0.24, 4.95],
    ],
    0.145,
    lit(0.85, 0.82, 0.74),
  );
  F.poly(
    range(8, (i) => [Math.cos(i * 0.785) * 0.11, 5.38 + Math.sin(i * 0.785) * 0.13]),
    0.15,
    lit(0.72, 0.42, 0.22),
  );
  F.poly(
    [
      [-0.42, 4.86],
      [-0.36, 4.8],
      [0.34, 5.28],
      [0.3, 5.34],
    ],
    0.155,
    lit(0.42, 0.16, 0.05),
  );
  F.bx(-1.0, 1.0, 5.94, 6.0, 0.1, 0.2, COOL, 'k');
  // band of arches, in the middle the name
  for (const u of bays) {
    F.bx(u - 1.95, u + 1.95, 6.05, 6.15, 0, 0.12, mul(WH, 1.1), 'k');
    F.bx(u - 1.95, u + 1.95, 7.1, 7.22, 0, 0.16, mul(WH, 1.1), 'k');
    if (!u) continue;
    F.f(u - 1.9, u + 1.9, 6.15, 7.1, 0.01, mul(WH, 0.66));
    for (let i = 0; i < 9; i++) {
      const x = u - 1.68 + i * 0.42;
      F.poly(
        [
          [x - 0.15, 6.5],
          [x, 6.42],
          [x + 0.15, 6.5],
          [x + 0.13, 6.8],
          [x, 7.03],
          [x - 0.13, 6.8],
        ],
        0.04,
        WH,
      );
      F.f(x - 0.17, x + 0.17, 6.18, 6.34, 0.04, WH);
    }
  }
  F.f(-1.9, 1.9, 6.15, 7.1, 0.02, lit(0.34, 0.31, 0.29));
  F.txt('vg1', 0, 6.8, 0.04, 0.22, INK, { fit: 1.2 });
  F.txt('vg2', 0, 6.33, 0.04, 0.47, INK, { fit: 3.6 });
  // first floor: shutters in the middle, bars left and right, small flaps above
  for (const u of bays) {
    F.bx(u - 1.8, u + 1.8, 7.22, 8.5, 0, 0.06, SHUT, 'k');
    for (const x of [-0.42, 0.42]) F.f(u + x - 0.38, u + x + 0.38, 7.28, 8.12, 0.07, mul(SHUT, 1.35), mul(SHUT, 1.55));
    for (const s of [-1, 1]) {
      F.f(u + s * 1.28 - 0.38, u + s * 1.28 + 0.38, 7.28, 8.12, 0.07, u === 0 ? lit(0.5, 0.34, 0.16) : GLASS);
      for (let i = 0; i < 5; i++)
        F.f(u + s * 1.28 - 0.32 + i * 0.16, u + s * 1.28 - 0.3 + i * 0.16, 7.28, 8.12, 0.08, BLACK);
    }
    F.f(u - 1.72, u + 1.72, 8.18, 8.44, 0.075, mul(SHUT, 1.2));
  }
  // --- balcony: slab with a row of small teeth, pierced parapet, round columns, scalloped arches, red wall behind
  F.bx(-M - 0.35, M + 0.35, 9.35, V1, -0.9, 1.2, WH, '', mul(WH, 1.08));
  for (let i = 0; i < 40; i++) {
    const u = lerp(-M - 0.2, M + 0.2, (i + 0.5) / 40);
    F.tri([u - 0.18, 9.53, 1.21], [u + 0.18, 9.53, 1.21], [u, 9.4, 1.21], mul(WH, 0.6));
  }
  F.f(-M, M, V1, V2, -1.15, lit(0.2, 0.018, 0.02), lit(0.36, 0.034, 0.038));
  F.q(
    [-M, V2 - 0.02, -1.15],
    [M, V2 - 0.02, -1.15],
    [M, V2 - 0.02, 1],
    [-M, V2 - 0.02, 1],
    mul(WH, 0.7),
    undefined,
    [0, -1, 0],
  );
  for (const [a, b] of [
    [-6.85, -2.3],
    [-2.3, 2.3],
    [2.3, 6.85],
  ]) {
    lattice(F, a + 0.2, b - 0.2, V1, 1.1, 0.85);
    cusp(F, a + 0.16, b - 0.16, 11.75, 0.95, V2, WH, mul(WH, 0.86), { w: 0.95, d: 0.25, n: 11 });
    F.f(a - 0.16, a + 0.16, 11.75, V2, 0.95, WH);
  }
  F.f(6.69, 7.01, 11.75, V2, 0.95, WH);
  for (const s of [-1, 1]) {
    cusp(F, s > 0 ? 7.0 : -7.8, s > 0 ? 7.8 : -7.0, 11.75, 0.5, V2, WH, mul(WH, 0.86), { w: 0.95, d: 0.25, n: 3 });
    F.f(s > 0 ? 7.8 : -8.12, s > 0 ? 8.12 : -7.8, 11.75, V2, 0.95, WH);
    F.bx(s * 7.4 - 0.4, s * 7.4 + 0.4, V1, V1 + 1.25, 0.75, 0.9, WH, 'b');
    F.at(s * (M - 0.28), 0, 0, s > 0 ? -PI / 2 : PI / 2).f(-0.95, 1.15, V1, V2, 0, WH);
  }
  for (const u of pil)
    F.lathe(
      u,
      0.82,
      [
        [0.2, V1],
        [0.28, V1 + 0.18],
        [0.14, V1 + 0.42],
        [0.19, V1 + 0.6],
        [0.15, 11.2],
        [0.17, 11.35],
        [0.29, 11.62],
        [0.29, 11.78],
      ],
      8,
      WH,
    );
  for (const u of [-4.58, -0.85, 0.85, 4.58])
    sash(F, u, V1 + 0.25, u === 0.85 || u === -0.85 ? 0.62 : 0.72, 1.75, { w: -1.14, on: u === 4.58 });
  F.bx(-0.16, 0.16, V1, V2, -1.14, -1.0, WH, 'kbt');
  for (const u of bays) F.bx(u - 0.55, u + 0.55, V2 - 0.32, V2 - 0.26, -1.1, -1.0, COOL, 'k');
  F.bx(-M - 0.2, M + 0.2, V2, V2 + 0.32, -1.2, 1.05, WH, 'tb');
  for (const u of pil) F.bx(u - 0.13, u + 0.13, V2 - 0.08, V2 + 0.34, 0.9, 1.5, WH, 'k');
  F.bx(-M - 0.7, M + 0.7, V2 + 0.32, V2 + 0.5, -1.2, 1.75, WH, '', mul(WH, 1.1));
  F.bx(-M + 0.5, M - 0.5, V2 + 0.5, V2 + 1.15, 0.2, 0.6, mul(WH, 0.92), 'b', WH);
  // --- the wings and the rest of the house: grey stone, the top floor white, tiles over all of it
  const deep = -0.9 - BACK,
    stoneWall = (f, a, b, near) => {
      f.wall(a, b, -1.2, V1, {
        t: STONE,
        course: near ? 0.46 : 1.6,
        block: near ? 1.0 : 4,
        vary: 0.34,
        joint: near ? 1.35 : 1,
      });
      f.f(a, b, V1, 12.9, 0, TOP);
      f.bx(a, b, 0.95, 1.12, 0, 0.09, GREY, 'k');
      f.bx(a, b, 5.05, 5.25, 0, 0.1, GREY, 'k');
      f.bx(a, b, V1 - 0.05, V1 + 0.2, 0, 0.16, mul(WH, 0.9), 'k');
    },
    small = (f, u, v) => {
      for (const s of [-1, 1])
        for (let i = 0; i < 2; i++)
          f.bx(
            u + s * 1.05 - 0.13,
            u + s * 1.05 + 0.13,
            v - 0.62 + i * 0.3,
            v - 0.3 + i * 0.3,
            0,
            0.4 + i * 0.35,
            WH,
            'kt',
          );
      f.bx(u - 1.5, u + 1.5, v, v + 0.2, 0, 1.0, WH, 'k');
      lattice(f, u - 1.45, u + 1.45, v + 0.2, 0.95, 0.92);
      for (const s of [-1, 1]) {
        const e = f.at(u + s * 1.45, 0, 0.46, s > 0 ? -PI / 2 : PI / 2);
        lattice(e, -0.46, 0.46, v + 0.2, 0.95, 0);
      }
    };
  for (const s of [-1, 1]) {
    const f = F.at(0, 0, -0.9),
      [a, b] = s > 0 ? [M, L] : [-L, -M];
    stoneWall(f, a, b, 1);
    for (const u of [9.9, 11.7, 13.5]) {
      sash(f, s * u, 1.35, 0.55, 2.1, { shut: u !== 11.7, on: s > 0 && u === 13.5 });
      sash(f, s * u, 5.95, u === 11.7 ? 0.62 : 0.5, u === 11.7 ? 2.3 : 1.85);
      sash(f, s * u, 10.35, u === 11.7 ? 0.62 : 0.5, 1.75, { on: s < 0 && u === 9.9 });
    }
    small(f, s * 11.7, 5.5);
    small(f, s * 11.7, V1 + 0.15);
    const e = F.at(s * L, 0, -0.9 - deep / 2, s > 0 ? -PI / 2 : PI / 2);
    stoneWall(e, -deep / 2, deep / 2, 0);
    for (let i = 0; i < 7; i++)
      for (const v of [1.35, 5.95, 10.35])
        sash(e, lerp(-deep / 2 + 2, deep / 2 - 2, i / 6), v, 0.6, 1.9, { on: (i * 5 + v * 20) % 11 < 1.5 });
  }
  {
    // the side of Karve Road and the playground: a long white gallery on each floor
    const e = F.at(0, 0, BACK, PI);
    stoneWall(e, -L, L, 0);
    for (const v of [1.3, 5.6, 10.0])
      for (let i = 0; i < 9; i++) {
        const u = lerp(-L + 1.8, L - 1.8, i / 8),
          q = { u, s: v, sp: v + 1.7, hw: 1.15, k: 's' },
          c = (i * 7 + v * 10) % 5 < 1.2;
        e.pane(
          q,
          0.02,
          c ? lit(0.62, 0.42, 0.2) : lit(0.05, 0.05, 0.055),
          c ? lit(1, 0.74, 0.42) : lit(0.09, 0.09, 0.09),
          3,
        );
        e.band(q, 0.16, 0, 0.09, WH, undefined, 3, 1.7);
      }
    const c = e.at(4, 0, 0.05);
    c.bx(-4.4, 4.4, 8.35, 9.5, 0, 0.12, [0.012, 0.022, 0.12], 'k');
    c.txt('vg2', 0, 8.72, 0.14, 0.72, lit(1.3, 1.1, 0.5), { fit: 8.2 });
  }
  const eave = 12.8,
    ridge = 16.6,
    o = 0.9,
    A = [-L - o, eave, -0.9 + o],
    B = [L + o, eave, -0.9 + o],
    C = [L + o, eave, BACK - o],
    E = [-L - o, eave, BACK - o],
    R1 = [0, ridge, -L - 0.2],
    R2 = [0, ridge, BACK + L - 0.2];
  F.tiles(A, B, R1, R1, 7);
  F.tiles(B, C, R2, R1, 7);
  F.tiles(C, E, R2, R2, 7);
  F.tiles(E, A, R1, R2, 7);
  F.q(E, C, B, A, [0.12, 0.1, 0.09], undefined, [0, -1, 0]);
  for (const [p, q] of [
    [A, B],
    [B, C],
    [C, E],
    [E, A],
  ])
    F.q([p[0], eave - 0.16, p[2]], [q[0], eave - 0.16, q[2]], q, p, [0.14, 0.05, 0.03]);
  // the lower wing towards the river road
  {
    const f = F.at(-27, 0, -24.2),
      e = f.at(0, 0, -9, PI);
    for (const [k, w] of [
      [f, 12],
      [e, 12],
    ]) {
      k.f(-w, w, -1.4, 8.2, 0, mul(TOP, 0.9), TOP);
      k.bx(-w, w, 4.2, 4.4, 0, 0.1, GREY, 'k');
      for (let i = 0; i < 8; i++)
        for (const v of [1.3, 5.3])
          sash(k, lerp(-w + 1.6, w - 1.6, i / 7), v, 0.65, 1.8, { on: (i * 3 + v * 10) % 7 < 1.5 });
    }
    f.at(-12, 0, -4.5, PI / 2).f(-4.5, 4.5, -1.4, 8.2, 0, TOP);
    f.tiles([-12.7, 8.1, 0.7], [12, 8.1, 0.7], [12, 10.8, -4.5], [-8, 10.8, -4.5], 5);
    f.tiles([12, 8.1, -9.7], [-12.7, 8.1, -9.7], [-8, 10.8, -4.5], [12, 10.8, -4.5], 5);
    f.tiles([-12.7, 8.1, -9.7], [-12.7, 8.1, 0.7], [-8, 10.8, -4.5], [-8, 10.8, -4.5], 5);
    block(F, ctx, -39, -15, -33.2, -24.2);
  }
  // --- forecourt of striped paving, red wall, the two gate posts with their round caps, the blue board of the society
  const G = l.gate ?? 9.4,
    RD = [0.46, 0.05, 0.05];
  for (let i = 0; i < 9; i++) {
    const [a, b] = [lerp(2.2, G + 0.5, i / 9), lerp(2.2, G + 0.5, (i + 1) / 9)];
    F.q(
      [-2.2, gr(-2.2, b) + 0.03, b],
      [2.2, gr(2.2, b) + 0.03, b],
      [2.2, gr(2.2, a) + 0.03, a],
      [-2.2, gr(-2.2, a) + 0.03, a],
      i % 2 ? [0.1, 0.1, 0.1] : [0.27, 0.25, 0.23],
    );
  }
  for (const s of [-1, 1]) {
    const f = F.at(s * 2.75, gr(s * 2.75, G), G);
    f.bx(-0.5, 0.5, -0.5, 2.25, -0.5, 0.5, RD, 'b');
    f.bx(-0.6, 0.6, 2.25, 2.4, -0.6, 0.6, RD, '');
    f.lathe(
      0,
      0,
      [
        [0.52, 2.4],
        [0.5, 2.62],
        [0.36, 2.9],
        [0.14, 3.02],
        [0, 3.04],
      ],
      10,
      RD,
    );
    postAt(F, ctx, s * 2.75, G, 0.7);
    for (let i = 0; i < 4; i++) {
      const a = lerp(3.25, l.wall ?? 14, i / 4),
        b = lerp(3.25, l.wall ?? 14, (i + 1) / 4),
        m = (s * (a + b)) / 2,
        r = F.at(m, gr(m, G), G),
        w = (b - a) / 2;
      r.bx(-w, w, -0.6, 1.75, -0.14, 0.14, RD, 'b');
      r.bx(-w, w, 1.75, 1.9, -0.2, 0.2, mul(RD, 1.2), '');
    }
    wallOf(F, ctx, s * 2.75, G, s * (l.wall ?? 14), G);
    // the leaf of the gate stands open
    const d = F.at(s * 2.2, gr(s * 2.2, G), G - 1.35, s > 0 ? PI / 2 : -PI / 2);
    for (const e of [d, d.at(0, 0, 0, PI)])
      for (let i = 0; i < 9; i++) e.f(-1.2, 1.2, 0.15 + i * 0.2, 0.31 + i * 0.2, 0.02, [0.07, 0.03, 0.025]);
    areca(F, ctx, s * 4.2, G - 2.2, 5.4);
  }
  {
    const f = F.at(6.6, gr(6.6, G) + 1.95, G),
      Y = lit(1.5, 1.05, 0.3),
      W = lit(0.95, 0.95, 0.98);
    for (const u of [-2.6, 2.6]) f.bx(u - 0.05, u + 0.05, -0.2, 0.3, -0.05, 0.05, STEEL, 'bt');
    f.bx(-3.1, 3.1, 0.15, 2.05, -0.06, 0.06, [0.01, 0.02, 0.1], '');
    f.f(-3.04, 3.04, 0.2, 2.0, 0.07, lit(0.02, 0.035, 0.24));
    // our own emblem: a book under a lamp
    f.poly(
      [
        [-2.8, 0.75],
        [-2.35, 0.62],
        [-1.9, 0.75],
        [-1.9, 1.15],
        [-2.35, 1.02],
        [-2.8, 1.15],
      ],
      0.08,
      W,
    );
    f.f(-2.37, -2.33, 0.62, 1.02, 0.09, lit(0.02, 0.035, 0.24));
    f.poly(
      [
        [-2.45, 1.2],
        [-2.25, 1.2],
        [-2.35, 1.62],
      ],
      0.08,
      Y,
    );
    f.txt('vg3', 0.55, 1.62, 0.09, 0.27, W, { fit: 3.6 });
    f.txt('vg2', 0.55, 1.1, 0.09, 0.5, Y, { fit: 4.5 });
    f.txt('vg4', 0.55, 0.73, 0.09, 0.27, W, { fit: 4.2 });
    f.txt('vg5', 0.55, 0.35, 0.09, 0.22, W, { fit: 3.6 });
  }
  glowAt(F, ctx, 0, 5.6, 2.2, [78, 84, 88], 15);
  glowAt(F, ctx, 0, V2 - 0.6, 1.8, [50, 46, 42], 12);
  for (const s of [-1, 1]) glowAt(F, ctx, s * 11, 4.5, 2.6, [42, 35, 26], 12);
  glowAt(F, ctx, 5, 3.6, BACK - 3, [52, 42, 30], 15);
  block(F, ctx, -L, L, BACK, 0.2);
}
// St. Crispin's Church: black stone with pale joints, red brick round every pointed arch, sloping black buttresses. w = 0 is the gabled front with the three doors
function church(g, l, ctx) {
  const F = frame(g, l, ctx),
    gr = (u, w) => ground(F, ctx, u, w),
    ST = [0.11, 0.1, 0.095],
    BK = [0.035, 0.034, 0.036],
    BRICK = [0.42, 0.065, 0.04],
    ROOF = [0.13, 0.085, 0.045],
    DOOR = [0.085, 0.045, 0.035],
    W = 4.6, // half the gabled front
    L = 17, // half the whole length
    A = -1.3, // front of the aisles
    N = -5.0, // front of the nave
    B = -15,
    stone = { t: ST, course: 0.42, block: 1.05, vary: 0.5, joint: 1.75 },
    rough = { ...stone, course: 0.9, block: 2.4, joint: 1.2 };
  // pointed opening with its ring of brick; two brick posts divide the large ones
  const point = (f, q, { posts, glass = lit(0.24, 0.13, 0.05), legs = 0, d = 0.35 } = {}) => {
    f.reveal(q, d, mul(ST, 0.8), 0, 5);
    f.pane(q, -d, glass, mul(glass, 0.7), 5);
    f.band(q, 0.34, -0.05, 0.07, BRICK, mul(BRICK, 0.8), 6, legs);
    if (posts)
      for (const s of [-1, 1]) {
        const x = q.hw * 0.42;
        f.bx(q.u + s * x - 0.14, q.u + s * x + 0.14, q.s, q.sp + rise(q) * 0.8, -d, 0.02, BRICK, 'kbt');
      }
    for (let i = 1; i < 6; i++)
      f.f(
        q.u - q.hw * 0.94,
        q.u + q.hw * 0.94,
        lerp(q.s, q.sp, i / 6) - 0.015,
        lerp(q.s, q.sp, i / 6) + 0.015,
        -d + 0.03,
        BLACK,
      );
  };
  // a buttress: outline [[out, up], ...] from its foot to where it meets the wall
  const fin = (f, u, hw, p, t = BK) => {
    for (let i = 0; i + 1 < p.length; i++) {
      const [a, b] = [p[i], p[i + 1]];
      f.q(
        [u - hw, a[1], a[0]],
        [u + hw, a[1], a[0]],
        [u + hw, b[1], b[0]],
        [u - hw, b[1], b[0]],
        mul(t, 0.9),
        mul(t, 1.3),
      );
    }
    for (const s of [-1, 1])
      f.at(u + s * hw, 0, 0, s > 0 ? -PI / 2 : PI / 2).poly(
        [...p, [0, p.at(-1)[1]], [0, p[0][1]]].map(([x, y]) => [s > 0 ? -x : x, y]),
        0,
        t,
      );
  };
  // --- the gable
  const doors = range(3, (i) => ({ u: (i - 1) * 2.35, s: 0.1, sp: 2.75, hw: 0.88, k: 'p', pt: 1.15 })),
    big = { u: 0, s: 6.7, sp: 6.75, hw: 1.9, k: 'p', pt: 1.25 };
  F.wall(-W, W, -1, 9.4, { ...stone, op: [...doors, big], gable: [0, 11.6] });
  for (const q of doors) {
    point(F, q, { glass: DOOR, legs: 0.25, d: 0.4 });
    for (const x of [-0.42, 0.42])
      for (const v of [0.35, 1.5])
        F.f(q.u + x - 0.32, q.u + x + 0.32, v, v + 0.95, -0.37, mul(DOOR, 1.5), mul(DOOR, 1.9));
    F.f(q.u - 0.02, q.u + 0.02, 0.1, 2.75, -0.36, BLACK);
  }
  F.pane({ u: 0, s: 2.8, sp: 2.8, hw: 0.8, k: 'p', pt: 1.15 }, -0.36, lit(1.1, 0.6, 0.2), lit(0.6, 0.3, 0.1));
  point(F, big, { posts: 1, glass: lit(0.95, 0.52, 0.17) });
  F.bar([-W - 0.35, 9.25], [0, 11.78], 0.14, 0.02, 0.3, BK);
  F.bar([0, 11.78], [W + 0.35, 9.25], 0.14, 0.02, 0.3, BK);
  for (const s of [-1, 1]) {
    const f = F.at(s * W, 0, N / 2, s > 0 ? -PI / 2 : PI / 2);
    f.wall(N / 2, -N / 2, -1, 9.4, stone);
    const e = [
        [W + 0.35, 9.25],
        [0, 11.78],
      ],
      a = s > 0 ? [s * e[0][0], e[0][1], 0.3] : [s * e[0][0], e[0][1], B / 2],
      b = s > 0 ? [s * e[0][0], e[0][1], B / 2] : [s * e[0][0], e[0][1], 0.3];
    F.tiles(a, b, [0, e[1][1], b[2]], [0, e[1][1], a[2]], 8, ROOF, 0.6, 0.4);
    // three steps of black stone, widest at the foot
    fin(F, s * (W + 0.1), 0.62, [
      [1.9, gr(s * W, 1.9) - 0.4],
      [1.75, 2.0],
      [1.35, 3.1],
      [1.25, 4.6],
      [0.75, 5.5],
      [0.65, 6.6],
      [0, 7.9],
    ]);
    postAt(F, ctx, s * (W + 0.1), 0.9, 1.0);
    // pinnacles behind the gable
    const t = F.at(s * (W - 0.2), 0, N - 0.8);
    t.bx(-0.6, 0.6, 8.6, 12.4, -0.6, 0.6, BK, 'b', mul(BK, 1.5));
    t.bx(-0.68, 0.68, 12.0, 12.15, -0.68, 0.68, mul(BK, 1.6), '');
    t.lathe(
      0,
      0,
      [
        [0.72, 12.4],
        [0.5, 13.1],
        [0, 14.6],
      ],
      4,
      mul(BK, 1.5),
      true,
      PI / 4,
    );
  }
  F.bx(-1.75, 1.75, 4.25, 4.95, 0, 0.1, BLACK, 'k');
  F.txt('cri', 0, 4.43, 0.12, 0.5, lit(1.5, 1.5, 1.45), { fit: 3.3 });
  F.bx(-0.6, 0.6, 5.2, 5.26, 0.3, 0.38, COOL, '');
  // --- on both sides the long nave: low aisles with a roof of old tiles leaning on it, pointed windows above
  for (const s of [-1, 1]) {
    const m = (s * (L + W)) / 2,
      w = (L - W) / 2,
      f = F.at(m, 0, A),
      n = F.at(m, 0, N),
      low = range(4, (i) => ({ u: lerp(-w + 1.8, w - 1.8, i / 3), s: 1.9, sp: 2.35, hw: 1.05, k: 'p', pt: 1.1 })),
      high = [-0.5, 0.5].map((k) => ({ u: k * w * 1.05, s: 6.65, sp: 6.7, hw: 1.35, k: 'p', pt: 1.2 }));
    f.wall(-w, w, -1, 4.3, { ...stone, op: low });
    for (const q of low) point(f, q, { glass: lit(0.1, 0.055, 0.025) });
    f.f(-w, w, 1.75, 1.9, 0.03, mul(ST, 1.6));
    n.wall(-w, w, 5.6, 9.1, { ...stone, op: high });
    for (const q of high) point(n, q, { posts: 1, glass: lit(0.55, 0.3, 0.1) });
    F.tiles([m - w, 4.15, A + 0.5], [m + w, 4.15, A + 0.5], [m + w, 6.0, N], [m - w, 6.0, N], 7, ROOF, 0.55, 0.5);
    F.q([m + w, 4.1, A + 0.5], [m - w, 4.1, A + 0.5], [m - w, 4.1, A], [m + w, 4.1, A], [0.03, 0.03, 0.03]);
    F.tiles(
      [m - w, 9.0, N + 0.35],
      [m + w, 9.0, N + 0.35],
      [m + w, 12.2, (N + B) / 2 - 1],
      [m - w, 12.2, (N + B) / 2 - 1],
      8,
      ROOF,
      0.6,
      0.4,
    );
    for (const u of [-w + 0.2, 0, w - 0.3])
      if (u > -w + 1 || s > 0)
        fin(f, u, 0.35, [
          [1.1, -0.8],
          [1.0, 2.2],
          [0.5, 3.0],
          [0, 4.0],
        ]);
    // the end of the house: nave gable between two lean-to aisles
    const e = F.at(s * L, 0, (N + B) / 2, s > 0 ? -PI / 2 : PI / 2),
      hw = (N - B) / 2,
      eye = { u: 0, s: 6.2, sp: 6.3, hw: 1.7, k: 'p', pt: 1.25 };
    e.wall(-hw, hw, -1, 9.1, { ...rough, gable: [0, 12.2], op: [eye] });
    point(e, eye, { posts: 1, glass: lit(0.75, 0.4, 0.14) });
    for (const k of [-1, 1]) {
      const p = [
        [k * hw, -1],
        [k * (hw - A + N < 0 ? hw + 3.7 : hw + 3.7), -1],
        [k * (hw + 3.7), 4.15],
        [k * hw, 6],
      ];
      e.poly(p, 0, ST);
      fin(e, k * hw, 0.5, [
        [1.5, -0.8],
        [1.35, 3.0],
        [0.8, 4.2],
        [0.7, 6.0],
        [0, 7.4],
      ]);
    }
  }
  // the far side, plainer
  {
    const e = F.at(0, 0, B, PI),
      f = F.at(0, 0, B - 3.7, PI);
    f.wall(-L, L, -1, 4.3, rough);
    e.wall(-L, L, 5.6, 9.1, rough);
    F.tiles([L, 4.15, B - 4.1], [-L, 4.15, B - 4.1], [-L, 6, B], [L, 6, B], 6, ROOF, 0.6, 0.5);
    F.tiles(
      [L, 9.0, B - 0.35],
      [-L, 9.0, B - 0.35],
      [-L, 12.2, (N + B) / 2 - 1],
      [L, 12.2, (N + B) / 2 - 1],
      8,
      ROOF,
      0.6,
      0.4,
    );
    for (let i = 0; i < 6; i++) {
      const u = lerp(-L + 3, L - 3, i / 5),
        q = { u, s: 6.6, sp: 6.9, hw: 0.95, k: 'p', pt: 1.2 },
        c = { u, s: 1.7, sp: 2.4, hw: 0.8, k: 'p', pt: 1.1 };
      e.pane(q, 0.02, lit(0.4, 0.22, 0.08), lit(0.25, 0.13, 0.05), 3);
      e.band(q, 0.3, 0, 0.08, BRICK, mul(BRICK, 0.8), 4);
      f.pane(c, 0.02, lit(0.05, 0.03, 0.02), lit(0.08, 0.05, 0.03), 3);
      f.band(c, 0.28, 0, 0.08, BRICK, mul(BRICK, 0.8), 4);
    }
  }
  // paved court, pots along the wall
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 4; j++) {
      const a = lerp(-W, W, i / 5),
        b = lerp(-W, W, (i + 1) / 5),
        c = lerp(0, 7.6, j / 4),
        d = lerp(0, 7.6, (j + 1) / 4);
      F.q(
        [a, gr(a, d) + 0.025, d],
        [b, gr(b, d) + 0.025, d],
        [b, gr(b, c) + 0.025, c],
        [a, gr(a, c) + 0.025, c],
        mul([0.24, 0.17, 0.11], 0.75 + ctx.rnd() * 0.5),
      );
    }
  for (const [u, w, h] of [
    [-3.55, 0.7, 1.7],
    [-1.18, 0.5, 1.2],
    [1.18, 0.5, 1.2],
    [3.55, 0.7, 1.5],
    [-7, 0.2, 1.3],
    [7.4, 0.2, 1.6],
    [9.2, 0.1, 1.2],
    [-9.5, 0.1, 1.5],
  ]) {
    const y = gr(u, w);
    F.lathe(
      u,
      w,
      [
        [0.17, y],
        [0.26, y + 0.38],
        [0.28, y + 0.42],
      ],
      7,
      [0.34, 0.1, 0.05],
    );
    shrub(F, ctx, u, y + 0.4, w, 0.42, h, 34, [0.05, 0.11, 0.03]);
  }
  glowAt(F, ctx, 0, 5, 2.6, [66, 56, 42], 14);
  for (const s of [-1, 1]) glowAt(F, ctx, s * 11, 4.4, 1.6, [38, 26, 14], 12);
  block(F, ctx, -L, L, B - 3.7, 0);
}
// ===== the small bridge over a stream (odha), as one sees it from a car: a parapet at the edge of the footpath, painted posts, and what the municipality wants to say =====
// h: towards the street. w: half its length. t: which of the notices, or none
function odha(g, l, ctx) {
  const F = frame(g, l, ctx, 0.12),
    W = l.w ?? 3.2,
    ST = [0.2, 0.185, 0.16],
    YEL = [0.62, 0.36, 0.015],
    INK = [0.012, 0.012, 0.013],
    low = Math.min(ground(F, ctx, -W, 0), ground(F, ctx, W, 0)) - 0.4;
  F.bx(-W, W, low, 0.78, -0.17, 0.17, ST);
  F.bx(-W, W, 0.78, 0.9, -0.23, 0.23, mul(ST, 1.5), '');
  for (const s of [-1, 1]) {
    // the posts at both ends, in the colours of every kerb in the city
    const P = F.at(s * (W + 0.2), 0, 0);
    for (let i = 0; i < 5; i++)
      P.bx(-0.24, 0.24, i ? i * 0.25 : low, (i + 1) * 0.25, -0.24, 0.24, i % 2 ? INK : YEL, 'bt');
    P.bx(-0.28, 0.28, 1.25, 1.34, -0.28, 0.28, mul(ST, 1.7), '');
    P.f(-0.07, 0.07, 1.04, 1.18, 0.25, lit(2.2, 0.25, 0.05)); // a reflector
  }
  wallOf(F, ctx, -W - 0.45, 0, W + 0.45, 0);
  if (l.t) {
    // a tin board on two pipes, that says it once and for all
    for (const u of [-0.75, 0.75]) F.bx(u - 0.03, u + 0.03, 0.9, 2.2, -0.03, 0.03, STEEL);
    F.bx(-1.2, 1.2, 1.3, 2.2, 0.03, 0.06, YEL, '');
    F.f(-1.14, 1.14, 1.35, 2.15, 0.066, lit(0.95, 0.6, 0.05));
    F.txt(l.t + '1', 0, 1.84, 0.075, 0.34, INK, { fit: 2.05 });
    F.txt(l.t + '2', 0, 1.47, 0.075, 0.34, INK, { fit: 2.05 });
  }
}
// ===== public places of Karve Road and Kothrud: gates that take their lettering from the map, Savarkar Smarak, Garware College, the bus depot, Tilak Tank, small roadside temples =====
const INKW = lit(1.3, 1.25, 1.15), // letters of a painted board under its lamps, as on naav
  INKY = lit(1.4, 0.95, 0.12),
  PLASTER = [0.6, 0.55, 0.46];
// a painted board: ground, a thin line round it, a frame of angle iron. Seen from behind it is bare tin
const plate = (F, u0, u1, v0, v1, w, bg, ink) => {
  F.bx(u0, u1, v0, v1, w - 0.1, w, [0.16, 0.17, 0.18], 'f');
  F.f(u0, u1, v0, v1, w, bg);
  for (const [a, b, c, d] of [
    [u0 + 0.07, u1 - 0.07, v0 + 0.06, v0 + 0.09],
    [u0 + 0.07, u1 - 0.07, v1 - 0.09, v1 - 0.06],
    [u0 + 0.07, u0 + 0.1, v0 + 0.06, v1 - 0.06],
    [u1 - 0.1, u1 - 0.07, v0 + 0.06, v1 - 0.06],
  ])
    F.f(a, b, c, d, w + 0.008, ink);
};
// lamps on arms over a board
const armLamps = (F, us, v, w) => {
  for (const u of us) {
    F.tube(
      [
        [u, v, w - 0.05, 0.02],
        [u, v + 0.25, w + 0.5, 0.02],
      ],
      3,
      STEEL,
    );
    F.bx(u - 0.2, u + 0.2, v + 0.2, v + 0.26, w + 0.38, w + 0.56, lit(4, 3.7, 3), '');
  }
};
// two leaves of bars, shut for the night, seen from both sides
const leaves = (F, ctx, hw, h, t, step = 0.3, w = -0.12) => {
  for (const s of [-1, 1]) {
    const a = s < 0 ? -hw + 0.04 : 0.03,
      b = s < 0 ? -0.03 : hw - 0.04;
    for (const v of [0.12, h * 0.48, h]) F.bx(a, b, v, v + 0.06, w - 0.03, w + 0.03, t, 'b');
    for (const u of [a, b - 0.06]) F.bx(u, u + 0.06, 0.05, h + 0.05, w - 0.03, w + 0.03, t, 'b');
    const n = Math.round((b - a) / step);
    for (let i = 1; i < n; i++) {
      const u = lerp(a, b, i / n);
      for (const f of [F, F.at(0, 0, 0, PI)]) {
        const x = f === F ? u : -u,
          z = f === F ? w : -w;
        f.f(x - 0.02, x + 0.02, 0.15, h + 0.12, z, t);
      }
    }
  }
  wallOf(F, ctx, -hw, w, hw, w);
};
// from the opening out to both sides: a wall with a coping, on request with railings on it. It follows the ground
const stubs = (
  F,
  ctx,
  a,
  b,
  h,
  t,
  { cap = mul(t, 1.3), rail = 0, rt = STEEL, stone = 0, sides = [-1, 1], w = 0 } = {},
) => {
  for (const s of sides) {
    const n = Math.max(1, Math.round((b - a) / 2.6));
    for (let i = 0; i < n; i++) {
      const p = lerp(a, b, i / n),
        q = lerp(a, b, (i + 1) / n),
        [u0, u1] = s > 0 ? [p, q] : [-q, -p],
        y = ground(F, ctx, (u0 + u1) / 2, w),
        f = F.at(0, y, 0);
      if (stone)
        for (let k = 0; k < 3; k++)
          f.bx(
            u0,
            u1,
            k ? (h * k) / 3 : -0.5,
            (h * (k + 1)) / 3,
            w - 0.14,
            w + 0.14,
            mul(t, 0.75 + ctx.rnd() * 0.5),
            'btlr',
          );
      else f.bx(u0, u1, -0.5, h, w - 0.12, w + 0.12, mul(t, 0.7), 'btlr', t);
      f.bx(u0, u1, h, h + 0.08, w - 0.18, w + 0.18, cap, 'lr');
      f.f(s > 0 ? u1 - 0.12 : u0, s > 0 ? u1 : u0 + 0.12, 0, h, w + 0.15, mul(t, 0.6)); // the pillar where one length ends
      if (rail) f.rail(u0, u1, h + 0.08, rail, w, rt, 0.34, 0.04, 0.05);
    }
    wallOf(F, ctx, s * a, w, s * b, w);
  }
};
// a paved way in, up to len metres
const way = (F, ctx, hw, len, t, from = 0.2) => {
  const n = Math.ceil(len / 2),
    g = (u, w) => ground(F, ctx, u, w) + 0.03;
  for (let i = 0; i < n; i++) {
    const c = from - (len * i) / n,
      d = from - (len * (i + 1)) / n;
    F.q([-hw, g(-hw, d), d], [hw, g(hw, d), d], [hw, g(hw, c), c], [-hw, g(-hw, c), c], mul(t, i % 2 ? 0.88 : 1.08));
  }
};
// what a gate has over its name: an open book, a leaf, masks, a lotus, a kite, a plus
const emblem = (F, k, u, v, w, s, a, b) => {
  const P = (p, t, z = 0) =>
      F.poly(
        p.map(([x, y]) => [u + x * s, v + y * s]),
        w + z,
        t,
      ),
    O = (x, y, r, t, z = 0, n = 10) =>
      P(
        range(n, (i) => [x + Math.cos((i / n) * 2 * PI) * r, y + Math.sin((i / n) * 2 * PI) * r]),
        t,
        z,
      ),
    flip = (p) => p.map(([x, y]) => [-x, y]).reverse();
  if (k === 'book') {
    const L = [
      [-1, 0.05],
      [-0.05, -0.2],
      [-0.05, 0.4],
      [-0.55, 0.62],
      [-1, 0.6],
    ];
    P(L, a);
    P(flip(L), a);
    for (const y of [0.12, 0.28])
      for (const q of [0, 1]) {
        const l = [
          [-0.88, y + 0.1],
          [-0.18, y - 0.08],
          [-0.18, y - 0.01],
          [-0.88, y + 0.17],
        ];
        P(q ? flip(l) : l, b, 0.01);
      }
    P(
      [
        [-0.07, 0.5],
        [0.07, 0.5],
        [0.14, 0.78],
        [0, 1.1],
        [-0.14, 0.78],
      ],
      DIYA,
      0.01,
    ); // the lamp over it
  } else if (k === 'leaf' || k === 'lotus') {
    const n = k === 'leaf' ? 3 : 5,
      sp = k === 'leaf' ? 0.75 : 0.55;
    for (let i = 0; i < n; i++) {
      const g = (i - (n - 1) / 2) * sp,
        L = k === 'leaf' ? 1.1 : 0.95 - Math.abs(g) * 0.12,
        m = (x, y) => [x * Math.cos(g) + y * Math.sin(g), y * Math.cos(g) - x * Math.sin(g)];
      P([m(0, 0), m(0.24, L * 0.45), m(0, L), m(-0.24, L * 0.45)], i % 2 ? b : a, 0.004 * (i % 2));
    }
  } else if (k === 'mask') {
    // for an actor: the laughing mask and the crying one
    for (const e of [-1, 1]) {
      const y = e * 0.14 + 0.35,
        x = e * 0.52;
      P(
        range(9, (i) => {
          const g = PI + (i / 8) * PI;
          return [x + Math.cos(g) * 0.42, y + Math.sin(g) * 0.55];
        }).concat([
          [x + 0.42, y + 0.32],
          [x - 0.42, y + 0.32],
        ]),
        e < 0 ? a : b,
      );
      for (const q of [-0.18, 0.18]) O(x + q, y + 0.06, 0.08, BLACK, 0.01, 6);
      const c = y - (e < 0 ? 0.2 : 0.34);
      F.band(
        { u: u + x * s, s: 0, sp: v + c * s, hw: 0.2 * s, k: 's' },
        0.07 * s * (e < 0 ? -1 : 1),
        w + 0.01,
        w + 0.012,
        BLACK,
        BLACK,
        3,
      );
    }
  } else if (k === 'plus') {
    O(0, 0.4, 0.62, a, 0, 14);
    P(
      [
        [-0.13, 0],
        [0.13, 0],
        [0.13, 0.8],
        [-0.13, 0.8],
      ],
      b,
      0.01,
    );
    P(
      [
        [-0.4, 0.27],
        [0.4, 0.27],
        [0.4, 0.53],
        [-0.4, 0.53],
      ],
      b,
      0.012,
    );
  } else if (k === 'shuttle') {
    // a shuttlecock on its way down
    P(
      [
        [-0.16, 0.1],
        [0.16, 0.1],
        [0.5, 1.05],
        [0.25, 0.96],
        [0, 1.08],
        [-0.25, 0.96],
        [-0.5, 1.05],
      ],
      a,
    );
    for (const y of [0.42, 0.68])
      F.f(u - (0.13 + y * 0.3) * s, u + (0.13 + y * 0.3) * s, v + y * s, v + (y + 0.05) * s, w + 0.01, b);
    O(0, 0, 0.18, b, 0.01, 8);
  }
};
// The gate of a public place. n and en are its name, h the way to the street. style: board (a long board on two posts), arch (school or college), park, ground, clinic.
// w half the opening, v the height that stays free, wall/trim/ink/bg colours, mark an emblem, sub a small line over the name
function gate(g, l, ctx) {
  const F = frame(g, l, ctx),
    W = l.w ?? 2.4,
    E = l.n + 'E',
    K = l.wall ?? PLASTER,
    R = l.trim ?? [0.3, 0.05, 0.04],
    BG = lit(...(l.bg ?? [0.01, 0.05, 0.34])),
    ink = l.ink === 'gold' ? INKY : INKW,
    out = W + (l.side ?? 3.4),
    glowW = (k = 1) => glowAt(F, ctx, 0, (l.v ?? 3) + 0.8, 2.6, [58 * k, 53 * k, 44 * k], 11);
  if (l.style === 'board') {
    // two steel posts, far apart, and the long board of a university between them
    const v = l.v ?? 3.3,
      H = l.H ?? 1.25,
      P = W + 0.35;
    for (const s of [-1, 1]) {
      const y = ground(F, ctx, s * P, 0);
      F.tube(
        [
          [s * P, y - 0.4, -0.1, 0.13],
          [s * P, v + H * 1.6 + 0.2, -0.1, 0.1],
        ],
        8,
        [0.42, 0.5, 0.55],
      );
      postAt(F, ctx, s * P, -0.1, 0.25);
    }
    plate(F, -P - 0.3, P + 0.3, v + (l.one ? 0 : H * 0.62), v + H * 1.55, 0.05, BG, ink);
    const b = v + (l.one ? 0.1 : H * 0.62),
      room = P * 2;
    if (l.one) {
      // Marathi, English and the society above them, all on one board
      F.txt(l.sub, 0, v + H * 1.27, 0.07, H * 0.19, INKW, { fit: room * 0.7 });
      F.txt(l.n, 0, v + H * 0.72, 0.07, H * 0.56, ink, { fit: room - 0.6 });
      F.txt(E, 0, v + H * 0.2, 0.07, H * 0.42, ink, { fit: room - 0.6 });
    } else {
      F.txt(l.n, 0, b + H * 0.4, 0.07, H * 0.46, INKW, { fit: room - 0.7 });
      F.txt(l.sub, 0, b + H * 0.14, 0.07, H * 0.24, INKW, { fit: room * 0.8 });
      plate(F, -P - 0.3, P + 0.3, v - H * 0.08, v + H * 0.54, 0.05, BG, INKW);
      F.txt(E, 0, v + H * 0.1, 0.07, H * 0.42, INKW, { fit: room - 0.7 });
    }
    armLamps(F, [-P * 0.6, 0, P * 0.6], v + H * 1.55, 0);
    if (l.shut) {
      for (const s of [-1, 1]) {
        F.bx(s * W - 0.35, s * W + 0.35, -0.5, 2.1, -0.35, 0.35, mul(BASALT, 1.2), 'b', mul(BASALT, 1.7));
        F.bx(s * W - 0.42, s * W + 0.42, 2.1, 2.25, -0.42, 0.42, TRIM, 'b');
        F.ball(s * W, 2.42, 0, 0.2, lit(2.6, 2.3, 1.7), 8);
      }
      leaves(F, ctx, W - 0.35, 1.75, [0.03, 0.035, 0.04]);
      stubs(F, ctx, W + 0.35, out, 1.5, BASALT, { stone: 1, cap: TRIM });
      way(F, ctx, W - 0.4, 14, [0.2, 0.19, 0.18]);
      if (l.short) {
        // the name that everybody says, on the wall
        const u = W + 0.7,
          y = ground(F, ctx, u + 1.6, 0);
        F.f(u, out - 0.2, y + 0.42, y + 1.28, 0.17, lit(0.3, 0.29, 0.26));
        F.txt(l.short, (u + out - 0.2) / 2, y + 0.68, 0.18, 0.5, lit(0.02, 0.05, 0.3), { fit: out - u - 0.5 });
      }
    }
    return void glowW(l.one ? 1.6 : 1.2);
  }
  if (l.style === 'arch') {
    // school or college: plastered pillars, a round arch with the name on it, an emblem on top
    const v = l.v ?? 3.1,
      q = { u: 0, s: 0, sp: v, hw: W, k: 's' },
      th = 1.05,
      top = v + rise(q);
    for (const s of [-1, 1]) {
      const a = s > 0 ? W : -W - 0.75;
      F.bx(a, a + 0.75, -0.6, 0.7, -0.45, 0.42, mul(R, 1.1), 'b');
      F.bx(a + 0.05, a + 0.7, 0.7, v + 0.35, -0.4, 0.37, mul(K, 0.75), 'b', K);
      F.f(a + 0.22, a + 0.53, 1.0, v - 0.15, 0.38, R);
      F.bx(a - 0.06, a + 0.81, v + 0.35, v + 0.52, -0.5, 0.48, R, '');
      F.lathe(
        a + 0.375,
        0,
        [
          [0.3, v + 0.52],
          [0.36, v + 0.68],
          [0.12, v + 0.95],
          [0.16, v + 1.05],
          [0, v + 1.3],
        ],
        8,
        K,
      );
      postAt(F, ctx, a + 0.375, 0, 0.45);
    }
    for (const [f, z] of [
      [F, 0.3],
      [F.at(0, 0, 0, PI), 0.3],
    ]) {
      f.band(q, th, -0.3, z, K, K, 8);
      f.band(q, 0.12, z, z + 0.05, R, R, 8);
    }
    F.band({ ...q, sp: v + th - 0.1, hw: W * 1.02 }, 0.14, -0.36, 0.38, R, R, 8);
    for (let i = 0; i < 16; i++) {
      // underside
      const a = arc(q, 0, 8);
      if (i + 1 < a.length) F.q([...a[i + 1], 0.3], [...a[i], 0.3], [...a[i], -0.3], [...a[i + 1], -0.3], mul(K, 0.6));
    }
    const Rr = (W * W + rise(q) ** 2) / (2 * rise(q)),
      cy = top - Rr;
    F.txt(l.n, 0, cy, 0.32, l.size ?? 0.62, lit(...R.map((c) => c * 1.5)), { R: Rr + 0.3, fit: W * 2.05 });
    F.bx(-W * 0.62, W * 0.62, v - 0.42, v + 0.02, -0.03, 0.06, [0.1, 0.1, 0.1], 'fb');
    F.f(-W * 0.62, W * 0.62, v - 0.42, v + 0.02, 0.06, BG);
    F.txt(E, 0, v - 0.28, 0.07, 0.26, INKW, { fit: W * 1.12 });
    for (const s of [-1, 1]) F.bx(s * W * 0.55 - 0.02, s * W * 0.55 + 0.02, v, top + 0.1, -0.02, 0.02, STEEL, 'tb');
    F.poly(
      range(12, (i) => [Math.cos((i / 12) * 2 * PI) * 0.72, top + th + 0.42 + Math.sin((i / 12) * 2 * PI) * 0.72]),
      0.2,
      lit(0.36, 0.34, 0.29),
    );
    F.at(0, 0, 0, PI).poly(
      range(12, (i) => [Math.cos((i / 12) * 2 * PI) * 0.72, top + th + 0.42 + Math.sin((i / 12) * 2 * PI) * 0.72]),
      0.1,
      K,
    );
    emblem(
      F,
      l.mark ?? 'book',
      0,
      top + th + 0.18,
      0.23,
      0.52,
      lit(...R.map((c) => c * 1.6 + 0.02)),
      lit(0.36, 0.34, 0.29),
    );
    leaves(F, ctx, W, 1.9, mul(R, 0.8), 0.26);
    stubs(F, ctx, W + 0.75, out, 1.55, K, { cap: R });
    if (l.way) way(F, ctx, W, l.way, [0.24, 0.2, 0.17]);
    return void glowW();
  }
  if (l.style === 'park') {
    // a garden of the PMC: low basalt wall with railings, two banded round pillars, a painted sheet bent over the way in
    const v = l.v ?? 2.75,
      q = { u: 0, s: 0, sp: v, hw: W, k: 's' },
      Rr = (W * W + rise(q) ** 2) / (2 * rise(q)),
      top = v + rise(q),
      th = 0.92;
    for (const s of [-1, 1]) {
      const u = s * (W + 0.28);
      for (let i = 0; i < 6; i++)
        F.lathe(
          u,
          0,
          [
            [0.28, i ? (v * i) / 6 : -0.5],
            [0.28, (v * (i + 1)) / 6],
          ],
          10,
          i % 2 ? K : R,
        );
      F.lathe(
        u,
        0,
        [
          [0.36, v],
          [0.36, v + 0.14],
          [0, v + 0.14],
        ],
        10,
        K,
      );
      // a flower of painted iron on each
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * 2 * PI,
          c = [u + Math.cos(a) * 0.3, v + 0.75 + Math.sin(a) * 0.3];
        F.poly(
          range(6, (j) => [c[0] + Math.cos((j / 6) * 2 * PI) * 0.19, c[1] + Math.sin((j / 6) * 2 * PI) * 0.19]),
          0.03,
          i % 2 ? R : mul(R, 1.5),
        );
      }
      F.poly(
        range(8, (j) => [u + Math.cos((j / 8) * 2 * PI) * 0.17, v + 0.75 + Math.sin((j / 8) * 2 * PI) * 0.17]),
        0.05,
        lit(1.3, 0.85, 0.1),
      );
      F.bx(u - 0.02, u + 0.02, v + 0.14, v + 0.6, -0.02, 0.02, [0.03, 0.16, 0.05], 'tb');
      postAt(F, ctx, u, 0, 0.35);
    }
    const bg = lit(...(l.bg ?? [0.012, 0.16, 0.06]));
    F.band(q, th, 0, 0.1, bg, bg, 8);
    F.at(0, 0, 0, PI).band(q, th, 0, 0.02, [0.2, 0.22, 0.2], [0.2, 0.22, 0.2], 8);
    F.band(q, 0.06, 0.1, 0.12, INKW, INKW, 8);
    const o = arc(q, th - 0.06, 8),
      o2 = arc(q, th, 8);
    for (let i = 0; i + 1 < o.length; i++)
      F.q([...o[i], 0.115], [...o[i + 1], 0.115], [...o2[i + 1], 0.115], [...o2[i], 0.115], INKW);
    F.txt(l.n, 0, top - Rr, 0.12, l.size ?? 0.58, ink, { R: Rr + 0.26, fit: W * 1.9 });
    if (l.mark)
      emblem(
        F,
        l.mark,
        0,
        top + th + (l.mark === 'mask' ? 0.32 : 0.05),
        0.05,
        0.6,
        lit(...R.map((c) => c * 1.7)),
        lit(0.75, 0.62, 0.3),
      );
    leaves(F, ctx, W, 1.7, mul(R, 0.9), 0.24);
    stubs(F, ctx, W + 0.5, out, 0.75, BASALT, { stone: 1, cap: TRIM, rail: 0.95, rt: mul(R, 0.9) });
    // the English name and the corporation on a board on the railings, on the other side the rule that nobody keeps
    const u = W + 0.9,
      y = ground(F, ctx, u + 1, 0) + 0.72;
    plate(F, u, u + 2.3, y, y + 0.92, 0.24, BG, INKW);
    F.txt('pmcM', u + 1.15, y + 0.55, 0.26, 0.26, INKW, { fit: 2 });
    F.txt(E, u + 1.15, y + 0.2, 0.26, 0.23, INKW, { fit: 2 });
    const y2 = ground(F, ctx, -u - 1, 0) + 0.8;
    if (l.rule) plate(F, -u - 1.9, -u, y2, y2 + 0.62, 0.24, lit(0.5, 0.42, 0.06), [0.03, 0.03, 0.03]);
    if (l.rule) F.txt(l.rule, -u - 0.95, y2 + 0.22, 0.26, 0.3, [0.03, 0.03, 0.03], { fit: 1.6 });
    if (l.way) way(F, ctx, W, l.way, [0.3, 0.13, 0.09]);
    return void glowW();
  }
  if (l.style === 'ground') {
    // an open ground of a society: stone pillars, a flat board from post to post, pipes that keep the scooters out
    const v = l.v ?? 2.9;
    for (const s of [-1, 1]) {
      F.bx(s * W - 0.3, s * W + 0.3, -0.5, 1.9, -0.3, 0.3, mul(K, 0.8), 'b', K);
      F.bx(s * W - 0.36, s * W + 0.36, 1.9, 2.02, -0.36, 0.36, R, '');
      F.bx(s * W - 0.05, s * W + 0.05, 2.02, v + 1.05, -0.05, 0.05, STEEL, 'b');
      postAt(F, ctx, s * W, 0, 0.4);
    }
    plate(F, -W - 0.2, W + 0.2, v, v + 1.12, 0.07, BG, ink);
    F.txt(l.n, 0, v + 0.5, 0.09, 0.5, ink, { fit: W * 2 - 0.1 });
    F.txt(E, 0, v + 0.18, 0.09, 0.23, ink, { fit: W * 2 - 0.3 });
    armLamps(F, [-W * 0.5, W * 0.5], v + 1.12, 0);
    for (const u of [-0.75, 0.75]) {
      F.tube(
        [
          [u * W * 0.75, -0.3, 0, 0.05],
          [u * W * 0.75, 0.95, 0, 0.05],
        ],
        6,
        [0.75, 0.6, 0.05],
      );
      postAt(F, ctx, u * W * 0.75, 0, 0.12);
    }
    F.tube(
      [
        [-W * 0.56, 0.95, 0, 0.05],
        [W * 0.56, 0.95, 0, 0.05],
      ],
      6,
      [0.7, 0.05, 0.03],
    );
    wallOf(F, ctx, -W, 0, W, 0);
    stubs(F, ctx, W + 0.3, out, 1.0, K, { cap: R, rail: 0.8, rt: [0.05, 0.12, 0.2] });
    if (l.way) way(F, ctx, W * 0.9, l.way, [0.27, 0.17, 0.1]);
    return void glowW();
  }
  // clinic of the corporation: white wall with a blue band, a flat slab over the way in, the plus lit up
  const v = l.v ?? 2.9;
  for (const s of [-1, 1]) {
    F.bx(s * W - 0.28, s * W + 0.28, -0.5, v, -0.35, 0.35, mul(K, 0.8), 'b', K);
    F.bx(s * W - 0.3, s * W + 0.3, 0.7, 1.15, -0.37, 0.37, R, 'tb');
    postAt(F, ctx, s * W, 0, 0.42);
  }
  F.bx(-W - 0.7, W + 0.7, v, v + 0.16, -0.7, 0.9, mul(K, 1.1), '');
  plate(F, -W - 0.5, W + 0.5, v + 0.2, v + 1.5, 0.62, BG, INKW);
  F.txt('pmcM', 0, v + 1.18, 0.64, 0.24, INKW, { fit: W });
  F.txt(l.n, 0, v + 0.62, 0.64, 0.6, INKW, { fit: W * 2 - 0.2 });
  F.txt(E, 0, v + 0.32, 0.64, 0.2, INKW, { fit: W * 2 - 0.2 });
  F.bx(W + 0.72, W + 0.9, v - 0.2, v + 1.4, -0.4, -0.3, STEEL, '');
  emblem(F, 'plus', W + 1.3, v + 0.55, 0.62, 0.72, lit(1.2, 1.2, 1.15), lit(0.05, 0.75, 0.2));
  F.bx(-0.5, 0.5, v - 0.1, v - 0.04, 0.05, 0.13, COOL, 't');
  leaves(F, ctx, W - 0.28, 1.7, [0.34, 0.36, 0.38], 0.24);
  stubs(F, ctx, W + 0.28, out, 1.45, K, { cap: R });
  glowW();
}

// Swatantryaveer Savarkar Smarak on Karve Road: an open pavilion under a wide pale roof in steps, a bronze flame on top; inside, before black granite, the bronze relief of the crowd round the flame. Origin in its middle
function savarkar(g, l, ctx) {
  const F = frame(g, l, ctx, 0.55),
    PEACH = [0.66, 0.47, 0.34],
    PALE = [0.62, 0.56, 0.48],
    GRAN = [0.018, 0.022, 0.024],
    GREEN2 = [0.05, 0.075, 0.07],
    BRZ = [0.2, 0.09, 0.045],
    PINK = lit(0.75, 0.04, 0.07),
    GILD = lit(0.75, 0.5, 0.12),
    T = 4.15, // under the roof
    oct = (k, o = 0) => [
      [-4.7 * k - o * 0.4, 5.3 * k + o],
      [4.7 * k + o * 0.4, 5.3 * k + o],
      [7.3 * k + o, 2.5 * k + o * 0.4],
      [7.3 * k + o, -2.5 * k - o * 0.4],
      [4.7 * k + o * 0.4, -5.3 * k - o],
      [-4.7 * k - o * 0.4, -5.3 * k - o],
      [-7.3 * k - o, -2.5 * k - o * 0.4],
      [-7.3 * k - o, 2.5 * k + o * 0.4],
    ],
    belt = (a, va, b, vb, t, t2 = t) => {
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8;
        F.q([a[i][0], va, a[i][1]], [a[j][0], va, a[j][1]], [b[j][0], vb, b[j][1]], [b[i][0], vb, b[i][1]], t, t2);
      }
    },
    disc = (a, v, t, up = 1) => {
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8,
          [p, q] = up > 0 ? [a[i], a[j]] : [a[j], a[i]];
        F.tri([p[0], v, p[1]], [q[0], v, q[1]], [0, v, 0], t);
      }
    };
  // steps of dark stone all round, its floor
  for (let i = 0; i < 4; i++) {
    const a = oct(0.98, 1.05 - i * 0.35),
      v = 0.16 * i;
    belt(a, i ? v - 0.02 : -1.6, a, v + 0.14, mul(GREEN2, 0.8), mul(GREEN2, 1.5));
    if (i < 3) belt(a, v + 0.14, oct(0.98, 0.7 - i * 0.35), v + 0.14, mul(GREEN2, 1.7));
    else disc(a, v + 0.14, [0.06, 0.075, 0.075]);
  }
  const Y = 0.62;
  // two black pillars with their caps, the wall behind them
  for (const s of [-1, 1]) {
    F.bx(s * 2.7 - 0.24, s * 2.7 + 0.24, Y, T - 0.35, 3.1, 3.58, GRAN, 'bt', mul(GRAN, 1.6));
    F.bx(s * 2.7 - 0.32, s * 2.7 + 0.32, Y, Y + 0.25, 3.02, 3.66, mul(GRAN, 2), 'b');
    F.bx(s * 2.7 - 0.42, s * 2.7 + 0.42, T - 0.35, T - 0.2, 2.9, 3.76, mul(GRAN, 2.4), '');
    F.bx(s * 2.7 - 0.3, s * 2.7 + 0.3, T - 0.2, T, 3.02, 3.66, GRAN, 'bt');
    postAt(F, ctx, s * 2.7, 3.34, 0.35);
    // the slabs beside the relief, his words in gold
    F.bx(s * 3.75 - 0.95, s * 3.75 + 0.95, Y, T, -2.7, -2.35, GRAN, 'b');
    for (let i = 0; i < 13; i++) {
      const e = i % 4 === 3 ? 0.42 : 0.7;
      F.f(
        s * 3.75 - 0.7,
        s * 3.75 - 0.7 + e * 2,
        3.35 - i * 0.17,
        3.42 - i * 0.17,
        -2.34,
        mul(GILD, 1).map((c) => GLOW + (c - GLOW) * 0.45),
      );
    }
  }
  F.bx(-2.8, 2.8, Y, T, -2.8, -2.5, mul(GRAN, 1.4), 'b');
  F.f(-2.8, 2.8, 3.42, T, -2.48, lit(0.3, 0.29, 0.26));
  F.txt('sav3', 0, 3.62, -2.46, 0.4, PINK, { fit: 5.1 });
  // the relief: rough bronze, the crowd with arms raised, the flame in the middle
  F.bx(-2.55, 2.55, Y, Y + 0.42, -2.5, -1.75, mul(BRZ, 1.5), 'b');
  const B0 = Y + 0.42,
    warm = (k) => lit(0.42 * k, 0.17 * k, 0.07 * k);
  for (let i = 0; i < 12; i++)
    for (let j = 0; j < 5; j++) {
      const c = (a, b) => [
        lerp(-2.55, 2.55, (i + a) / 12),
        lerp(B0, 3.4, (j + b) / 5),
        -2.42 + (((i + a) * 7 + (j + b) * 5) % 3) * 0.05,
      ];
      F.q(c(0, 0), c(1, 0), c(1, 1), c(0, 1), warm(0.22 + ctx.rnd() * 0.3), warm(0.3 + ctx.rnd() * 0.3));
    }
  const man = (u, v, w, h, arm, k) => {
    const t = warm(k),
      d = warm(k * 0.55);
    F.lathe(
      u,
      w,
      [
        [0.2 * h, v],
        [0.13 * h, v + 0.4 * h],
        [0.19 * h, v + 0.62 * h],
        [0.17 * h, v + 0.8 * h],
        [0.05 * h, v + 0.86 * h],
      ],
      6,
      [d, t, t, d],
    );
    F.ball(u, v + 0.95 * h, w, 0.095 * h, t, 6, 1.15, 3);
    if (arm)
      F.tube(
        [
          [u + arm * 0.14 * h, v + 0.76 * h, w, 0.05 * h],
          [u + arm * 0.3 * h, v + 0.98 * h, w + 0.05, 0.04 * h],
          [u + arm * 0.26 * h, v + 1.26 * h, w + 0.05, 0.03 * h],
        ],
        4,
        t,
      );
  };
  for (let i = 0; i < 6; i++)
    for (const s of [-1, 1]) {
      man(s * (0.78 + i * 0.32), B0 + 0.62 + (i % 2) * 0.12, -2.3, 1.25, i % 3 === 1 ? s : 0, 0.42);
      if (i < 5) man(s * (0.8 + i * 0.4), B0, -1.98, 1.35 - (i % 2) * 0.1, i % 2 ? -s : i === 2 ? s : 0, 0.95);
    }
  const flame = (u, v, w, r, h, t, n = 5) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * PI + 0.4,
        k = i % 2 ? 0.72 : 1,
        x = u + Math.cos(a) * r * 0.42,
        z = w + Math.sin(a) * r * 0.42;
      F.tube(
        [
          [x, v, z, r * 0.5],
          [x + Math.cos(a) * r * 0.22, v + h * 0.3 * k, z + Math.sin(a) * r * 0.22, r * 0.52],
          [x - Math.cos(a) * r * 0.1, v + h * 0.68 * k, z - Math.sin(a) * r * 0.1, r * 0.27],
          [u + Math.sin(a * 3) * r * 0.12, v + h * k, w, 0.01],
        ],
        6,
        i % 2 ? t[0] : t[1],
      );
    }
  };
  flame(0, B0, -2.05, 0.62, 2.35, [warm(0.6), warm(1.15)]);
  man(0, B0 + 0.35, -1.5, 1.3, 0, 1.3); // he himself, before the flame
  // the roof: white underneath with its beams, a deep fascia with the name, mouldings, then steps up to the flame
  const f0 = oct(0.985),
    f1 = oct(1, 0.05);
  disc(f0, T, [0.5, 0.48, 0.44], -1);
  for (const u of [-2.7, 0, 2.7]) F.bx(u - 0.14, u + 0.14, T - 0.22, T, -4.6, 4.6, [0.42, 0.4, 0.37], 't');
  for (const u of [-1.35, 1.35]) F.bx(u - 0.55, u + 0.55, T - 0.09, T - 0.02, 0.9, 1.02, COOL, 't');
  belt(f0, T, f1, T + 1.15, mul(PEACH, 0.95), mul(PEACH, 1.15));
  let v = T + 1.15,
    o = 0.05;
  for (const d of [0.14, 0.14, 0.14]) {
    belt(oct(1, o), v, oct(1, o + d), v + 0.05, mul(PEACH, 0.6));
    belt(oct(1, o + d), v + 0.05, oct(1, o + d), v + 0.2, PEACH, mul(PEACH, 1.2));
    o += d;
    v += 0.2;
  }
  belt(oct(1, o), v, oct(0.93), v + 0.12, mul(PALE, 0.9));
  v += 0.12;
  for (let i = 0; i < 6; i++) {
    const a = oct(0.93 - i * 0.115),
      b = oct(0.93 - (i + 1) * 0.115);
    belt(a, v, a, v + 0.13, mul(PALE, 0.55), mul(PALE, 0.8));
    belt(a, v + 0.13, b, v + 0.27, PALE, mul(PALE, 0.85));
    v += 0.27;
  }
  F.bx(-1.75, 1.75, v - 0.05, v + 0.2, -1.4, 1.4, PALE, 'b');
  flame(0, v + 0.15, 0, 0.62, 2.1, [lit(0.3, 0.12, 0.05), lit(0.62, 0.27, 0.1)], 6);
  // the name on the fascia, his medal between the two halves
  const z = 5.3 + 0.1;
  F.txt('sav1', -2.65, T + 0.38, z, 0.62, PINK, { fit: 3.7 });
  F.txt('sav2', 2.6, T + 0.38, z, 0.62, PINK, { fit: 3.7 });
  F.poly(
    range(14, (i) => [Math.cos((i / 14) * 2 * PI) * 0.4, T + 0.58 + Math.sin((i / 14) * 2 * PI) * 0.46]),
    z + 0.01,
    mul(BRZ, 0.7),
  );
  F.poly(
    range(14, (i) => [Math.cos((i / 14) * 2 * PI) * 0.33, T + 0.58 + Math.sin((i / 14) * 2 * PI) * 0.39]),
    z + 0.03,
    BRZ,
  );
  F.poly(
    [
      [-0.2, T + 0.28],
      [0.16, T + 0.28],
      [0.1, T + 0.48],
      [0.16, T + 0.6],
      [0.1, T + 0.8],
      [-0.1, T + 0.82],
      [-0.14, T + 0.6],
      [-0.08, T + 0.45],
    ],
    z + 0.05,
    lit(0.4, 0.18, 0.08),
  );
  // forecourt, and on the street the orange gate between two posts with floodlights; left of it the name in gold on black granite
  const Z = l.d ?? 10.6,
    gr = (u, w) => ground(F, ctx, u, w),
    OR = [0.5, 0.13, 0.03];
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 3; j++) {
      const a = -6 + i * 1.5,
        b = a + 1.5,
        c = lerp(6.3, Z, j / 3),
        d = lerp(6.3, Z, (j + 1) / 3),
        p = (u, w) => [u, gr(u, w) + 0.03, w];
      F.q(p(a, d), p(b, d), p(b, c), p(a, c), mul([0.24, 0.235, 0.22], (i + j) % 2 ? 0.9 : 1.1));
    }
  const G = F.at(0, 0, Z);
  for (const s of [-1, 1]) {
    const y = gr(s * 3.6, Z);
    G.bx(s * 3.6 - 0.14, s * 3.6 + 0.14, y - 0.4, y + 3.3, -0.14, 0.14, OR, 'b');
    G.bx(s * 3.6 - 0.4, s * 3.6 + 0.4, y + 3.3, y + 3.75, -0.35, 0.1, BLACK, 'k');
    G.q(
      [s * 3.6 - 0.34, y + 3.36, -0.36],
      [s * 3.6 - 0.34, y + 3.7, -0.36],
      [s * 3.6 + 0.34, y + 3.7, -0.36],
      [s * 3.6 + 0.34, y + 3.36, -0.36],
      lit(6, 5.6, 4.8),
    );
    postAt(G, ctx, s * 3.6, 0, 0.25);
    const f = G.at(0, gr(s * 1.7, Z), 0),
      [a, b] = s > 0 ? [0.05, 3.42] : [-3.42, -0.05];
    for (const q of [0.25, 1.35]) f.bx(a, b, q, q + 0.09, -0.04, 0.04, OR, '');
    for (let i = 0; i < 4; i++) {
      const p = lerp(a, b, i / 4),
        q = lerp(a, b, (i + 1) / 4);
      f.bar([p, 0.3], [q, 1.3], 0.05, -0.03, 0.03, OR, false);
      f.bar([p, 1.3], [q, 0.3], 0.05, -0.03, 0.03, OR, false);
      f.bx(p, p + 0.07, 0.25, 1.42, -0.04, 0.04, OR, 'tb');
    }
  }
  wallOf(G, ctx, -3.5, 0, 3.5, 0);
  for (const s of [-1, 1]) {
    const y = gr(s * 7.4, Z),
      [a, b] = s > 0 ? [3.9, 11] : [-11, -3.9];
    G.bx(a, b, y - 0.6, y + 1.75, -0.16, 0.16, GRAN, 'b', mul(GRAN, 1.8));
    G.bx(a - 0.05, b + 0.05, y + 1.75, y + 1.85, -0.22, 0.22, mul(GRAN, 3), '');
    wallOf(G, ctx, a, 0, b, 0);
  }
  const yl = gr(-7.4, Z),
    yr = gr(7.4, Z);
  G.txt(l.n, -7.45, yl + 0.92, 0.18, 0.72, GILD, { fit: 6.6 });
  G.txt(l.n + 'E', -7.45, yl + 0.42, 0.18, 0.36, GILD, { fit: 5.6 });
  for (let i = 0; i < 7; i++)
    G.f(
      6.2,
      6.2 + (i % 3 === 2 ? 2.6 : 4),
      yr + 1.5 - i * 0.17,
      yr + 1.55 - i * 0.17,
      0.17,
      mul(GILD, 1).map((c) => GLOW + (c - GLOW) * 0.5),
    );
  G.poly(
    range(12, (i) => [5.2 + Math.cos((i / 12) * 2 * PI) * 0.45, yr + 1.0 + Math.sin((i / 12) * 2 * PI) * 0.52]),
    0.18,
    lit(0.34, 0.15, 0.07),
  );
  G.poly(
    [
      [5.0, yr + 0.62],
      [5.4, yr + 0.62],
      [5.32, yr + 0.9],
      [5.36, yr + 1.05],
      [5.28, yr + 1.3],
      [5.08, yr + 1.3],
      [5.04, yr + 1.05],
      [5.1, yr + 0.9],
    ],
    0.2,
    lit(0.16, 0.07, 0.035),
  );
  glowAt(F, ctx, 0, T - 0.7, 0.6, [104, 88, 62], 12);
  glowAt(F, ctx, 0, T + 0.4, 8.6, [84, 70, 50], 13);
  block(F, ctx, -7.3, 7.3, -5.3, 5.6);
}

// Main building of Abasaheb Garware College: three long rows of windows between bands of dark stone, the blue board, the flat porch. It stands before the house of the map, which is taller now. Origin at the main entrance
function garwareclg(g, l, ctx) {
  const F = frame(g, l, ctx, 0.3),
    MINT = [0.38, 0.5, 0.42],
    CREAM2 = [0.55, 0.49, 0.38],
    ST = [0.13, 0.115, 0.1],
    [A, B] = [l.a ?? -31, l.b ?? 28],
    N = Math.round((B - A) / 2.65),
    m = (B - A) / N,
    D = -2.6,
    TOP = 11.2;
  // bands of stone with a joint line, pale ledges between
  for (const [a, b] of [
    [-1.4, 0.5],
    [3.5, 5.0],
    [6.9, 8.4],
    [10.2, TOP],
  ])
    F.wall(A, B, a, b, { t: ST, course: 0.38, block: 5, vary: 0.4 });
  for (const v of [3.4, 5.0, 6.8, 8.4, 10.1]) F.bx(A, B, v, v + 0.12, 0, 0.22, CREAM2, 'k');
  for (const [r, a, b] of [
    [0, 0.5, 3.4],
    [1, 5.12, 6.8],
    [2, 8.52, 10.1],
  ]) {
    F.f(A, B, a, b, 0, mul(MINT, 0.8), MINT);
    for (let i = 0; i < N; i++) {
      const u = A + m * (i + 0.5);
      if (!r && Math.abs(u) < 5.2) continue;
      const on = ctx.rnd(),
        c = on < 0.3 ? lit(0.72, 0.8, 0.78) : on < 0.42 ? lit(0.9, 0.62, 0.3) : [0.04, 0.05, 0.055],
        lo = r ? a : 1.1,
        dim = c[0] >= 32 ? c.map((q) => GLOW + (q - GLOW) * 0.6) : mul(c, 0.6);
      F.f(u - 0.62, u + 0.62, lo + 0.08, b - 0.06, 0.03, dim, c);
      for (const x of [-0.62, 0, 0.58]) F.f(u + x - 0.02, u + x + 0.05, lo + 0.08, b - 0.06, 0.05, [0.2, 0.18, 0.16]);
      F.f(u - 0.62, u + 0.62, lerp(lo, b, 0.66), lerp(lo, b, 0.66) + 0.05, 0.05, [0.2, 0.18, 0.16]);
      F.f(u - 0.68, u + 0.68, lo, lo + 0.08, 0.06, CREAM2);
      if (r === 2)
        for (const y of [0.35, 0.95])
          F.bx(u + m / 2 - 0.26, u + m / 2 + 0.26, a + y, a + y + 0.34, 0, 0.05, mul(MINT, 1.15), 'k');
    }
  }
  F.bx(A - 0.3, B + 0.3, TOP, TOP + 0.35, D, 0.6, CREAM2, '');
  F.q([A, TOP + 0.36, 0], [B, TOP + 0.36, 0], [B, TOP + 0.36, D], [A, TOP + 0.36, D], [0.12, 0.12, 0.12]);
  for (const s of [0, 1])
    F.at(s ? B : A, 0, D / 2, s ? -PI / 2 : PI / 2).f(D / 2, -D / 2, -1.4, TOP, 0, mul(MINT, 0.7), mul(MINT, 0.9));
  // solar panels along the edge
  for (let i = 0; i < 14; i++) {
    const u = lerp(A + 6, B - 6, (i + 0.5) / 14);
    F.q(
      [u - 1.5, TOP + 0.4, -0.3],
      [u + 1.5, TOP + 0.4, -0.3],
      [u + 1.5, TOP + 1.1, -1.5],
      [u - 1.5, TOP + 1.1, -1.5],
      [0.02, 0.03, 0.06],
      [0.03, 0.05, 0.1],
    );
  }
  // the board
  const BL = lit(0.02, 0.12, 0.5);
  plate(F, -4.6, 4.6, 6.95, 8.45, 0.3, BL, INKW);
  F.txt(l.sub, 0, 8.12, 0.32, 0.26, INKW, { fit: 3.6 });
  F.txt(l.n, 0, 7.6, 0.32, 0.6, INKW, { fit: 8.4 });
  F.txt(l.n + 'E', 0, 7.12, 0.32, 0.44, INKW, { fit: 8.2 });
  // the porch: a thin slab with grooves on two pairs of columns, behind it the open door
  F.bx(-6.3, 6.3, 3.42, 3.9, 0, 4.2, CREAM2, 'k', mul(CREAM2, 1.2));
  for (const v of [3.53, 3.66, 3.79]) F.f(-6.3, 6.3, v, v + 0.03, 4.21, mul(CREAM2, 0.45));
  F.q([-6.3, 3.41, 0], [6.3, 3.41, 0], [6.3, 3.41, 4.2], [-6.3, 3.41, 4.2], [0.42, 0.4, 0.36], undefined, [0, -1, 0]);
  F.bx(-1.25, 1.25, 3.5, 3.88, 4.2, 4.28, lit(0.02, 0.2, 0.55), 'k');
  F.txt('main', 0, 3.6, 4.3, 0.26, INKW, { fit: 2.2 });
  F.f(-5.2, 5.2, 0.5, 3.4, 0.02, [0.05, 0.06, 0.06], [0.09, 0.1, 0.1]);
  F.f(-1.7, 1.7, 0.3, 3.0, 0.04, lit(0.5, 0.34, 0.16), lit(1.2, 0.85, 0.45));
  for (const u of [-0.57, 0.57]) F.f(u - 0.03, u + 0.03, 0.3, 3.0, 0.06, WOOD);
  for (const s of [-1, 1]) {
    for (const u of [2.35, 4.0]) {
      F.bx(s * u - 0.2, s * u + 0.2, -0.6, 3.42, 3.1, 3.5, mul(CREAM2, 0.8), 'bt', CREAM2);
      postAt(F, ctx, s * u, 3.3, 0.3);
    }
    for (let i = 0; i < 6; i++)
      F.f(
        Math.min(s * 2.55, s * 3.8),
        Math.max(s * 2.55, s * 3.8),
        0.7 + i * 0.42,
        0.82 + i * 0.42,
        3.3,
        [0.03, 0.03, 0.035],
      );
    F.bx(s * 1.2 - 0.6, s * 1.2 + 0.6, 3.33, 3.39, 2.0, 2.08, COOL, 't');
  }
  F.steps(-2.2, 2.2, -0.9, 0.3, 0.1, 3.0, 4, [0.3, 0.27, 0.24]);
  // the round basin before it, pale blue, with its pots
  const y = ground(F, ctx, 0, 13);
  F.lathe(
    0,
    13,
    [
      [4.3, y - 0.4],
      [4.3, y + 0.75],
      [4.0, y + 0.75],
      [4.0, y + 0.3],
      [0, y + 0.3],
    ],
    20,
    [
      [0.2, 0.3, 0.38],
      [0.3, 0.4, 0.46],
      [0.15, 0.25, 0.32],
      [0.02, 0.05, 0.05],
    ],
  );
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 2 * PI,
      u = Math.cos(a) * 4.15,
      w = 13 + Math.sin(a) * 4.15;
    F.lathe(
      u,
      w,
      [
        [0.13, y + 0.75],
        [0.2, y + 1.05],
        [0, y + 1.05],
      ],
      6,
      [0.4, 0.1, 0.05],
    );
    shrub(F, ctx, u, y + 1.05, w, 0.25, 0.4, 14, [0.06, 0.16, 0.03]);
  }
  for (const u of [-9, 9, -6.8, 6.8]) shrub(F, ctx, u, ground(F, ctx, u, 5), 5, 0.8, 1.5, 110, [0.05, 0.14, 0.03]);
  glowAt(F, ctx, 0, 2.9, 2.4, [84, 80, 70], 12);
  glowAt(F, ctx, 0, 7.6, 5.4, [70, 66, 58], 15);
}

// A bus depot of the PMPML: a board over the way in, a shed of trusses and tin with buses in it, more of them beside it. Origin on the edge of the street
function depot(g, l, ctx) {
  const F = frame(g, l, ctx),
    gr = (u, w) => ground(F, ctx, u, w),
    RED2 = lit(0.55, 0.015, 0.02),
    WALL = [0.55, 0.47, 0.3],
    BAND = [0.4, 0.03, 0.025],
    TIN = [0.24, 0.27, 0.29],
    E = l.n + 'E',
    W = 4.2; // half the way in
  // the yard: oily concrete
  for (let i = 0; i < 9; i++)
    for (let j = 0; j < 2; j++) {
      const a = lerp(-24, 25, i / 9),
        b = lerp(-24, 25, (i + 1) / 9),
        c = -j * 5.8,
        d = -(j + 1) * 5.8,
        p = (u, w) => [u, gr(u, w) + 0.03, w];
      F.q(p(a, d), p(b, d), p(b, c), p(a, c), mul([0.13, 0.125, 0.12], 0.8 + ctx.rnd() * 0.4));
    }
  // the wall on the street, cream with a red band
  for (const [a, b] of [
    [-24, -W - 0.4],
    [W + 0.4, 25],
  ]) {
    const n = Math.round((b - a) / 3);
    for (let i = 0; i < n; i++) {
      const p = lerp(a, b, i / n),
        q = lerp(a, b, (i + 1) / n),
        f = F.at(0, gr((p + q) / 2, 0), 0);
      f.bx(p, q, -0.5, 1.15, -0.1, 0.1, mul(WALL, 0.7), 'btlr', WALL);
      f.bx(p, q, 0.5, 0.8, -0.11, 0.11, BAND, 'btlr');
      f.bx(p, q, 1.15, 1.24, -0.16, 0.16, mul(WALL, 0.8), 'lr');
      f.rail(p, q, 1.24, 0.75, 0, BAND, 0.5, 0.04, 0.05);
      f.bx(p - 0.14, p + 0.14, -0.4, 2.1, -0.16, 0.16, WALL, 'b');
    }
    wallOf(F, ctx, a, 0, b, 0);
  }
  for (const u of [-24, 25]) wallOf(F, ctx, u, 0, u, -11.6);
  wallOf(F, ctx, -W - 0.4, -0.2, W + 0.4, -0.2);
  // the board on two lattice posts
  const v = 4.9;
  for (const s of [-1, 1]) {
    const u = s * (W + 0.4),
      y = gr(u, 0);
    for (const x of [-0.18, 0.18]) F.bx(u + x - 0.05, u + x + 0.05, y - 0.4, v + 1.9, -0.05, 0.05, BAND, 'bt');
    for (let i = 0; i < 9; i++)
      F.bar([u - 0.18, y + 0.2 + i * 0.55], [u + 0.18, y + 0.2 + (i + 1) * 0.55], 0.04, -0.02, 0.02, BAND, false);
    postAt(F, ctx, u, 0, 0.35);
  }
  plate(F, -W - 1.1, W + 1.1, v, v + 1.95, 0.12, RED2, INKY);
  F.txt(l.sub, 0, v + 1.52, 0.14, 0.3, INKW, { fit: W * 1.7 });
  F.txt(l.n, 0, v + 0.76, 0.14, 0.84, INKY, { fit: W * 2 + 1.4 });
  F.txt(E, 0, v + 0.24, 0.14, 0.4, INKW, { fit: W * 2 });
  armLamps(F, [-W * 0.7, 0, W * 0.7], v + 1.95, 0.05);
  // a striped barrier across, the cabin of the watchman beside it
  const yb = gr(0, -0.2);
  for (let i = 0; i < 8; i++)
    F.bx(
      -W + (i * W) / 4,
      -W + ((i + 1) * W) / 4,
      yb + 1.0,
      yb + 1.12,
      -0.26,
      -0.14,
      i % 2 ? [0.65, 0.63, 0.58] : [0.55, 0.02, 0.02],
      'lr',
    );
  F.bx(-W + 0.05, -W + 0.25, yb, yb + 1.15, -0.3, -0.1, [0.6, 0.45, 0.03], 'b');
  {
    const c = F.at(-W - 2.3, gr(-W - 2.3, -2), -2.1);
    c.bx(-1.1, 1.1, -0.4, 2.5, -1, 1, mul(WALL, 0.8), 'b', WALL);
    c.f(-0.8, 0.8, 1.05, 2.1, 1.01, lit(0.9, 0.95, 0.9), lit(1.5, 1.6, 1.5));
    for (const u of [-0.28, 0.25]) c.f(u, u + 0.05, 1.05, 2.1, 1.02, STEEL);
    c.at(1.1, 0, 0, -PI / 2).f(-0.6, 0.4, 0, 2.05, 0.01, [0.05, 0.12, 0.2]);
    c.bx(-1.35, 1.35, 2.5, 2.62, -1.25, 1.35, mul(TIN, 0.9), '');
  }
  // the shed: posts, trusses, tin roof with a raised ridge, tube lights
  const S0 = 6.2,
    S1 = 23.6,
    ZF = -0.9,
    ZB = -11.6,
    H = 5.0,
    RG = 6.9,
    zm = (ZF + ZB) / 2,
    n = 4;
  for (let i = 0; i <= n; i++) {
    const u = lerp(S0, S1, i / n);
    for (const z of [ZF, ZB]) {
      F.bx(u - 0.1, u + 0.1, gr(u, z) - 0.4, H, z - 0.1, z + 0.1, mul(STEEL, 0.6), 'bt');
      postAt(F, ctx, u, z, 0.2);
    }
    const f = F.at(u, 0, zm, PI / 2),
      d = (ZF - ZB) / 2;
    for (const e of [f, f.at(0, 0, 0, PI)]) {
      e.f(-d, d, H - 0.1, H, 0.05, STEEL);
      for (const s of [-1, 1]) {
        const top = [0, RG - 0.05],
          foot = [s * d, H];
        const [a, b] = s > 0 ? [top, foot] : [foot, top];
        e.q([...a, 0.05], [...b, 0.05], [b[0], b[1] + 0.12, 0.05], [a[0], a[1] + 0.12, 0.05], STEEL);
        for (const k of [0.33, 0.66]) {
          const x = s * d * k,
            y = lerp(RG, H, k);
          e.f(x - 0.04, x + 0.04, H, y, 0.05, STEEL);
        }
      }
    }
  }
  const slope = (z0, v0, z1, v1) => {
    for (let i = 0; i < 12; i++) {
      const a = lerp(S0 - 0.7, S1 + 0.7, i / 12),
        b = lerp(S0 - 0.7, S1 + 0.7, (i + 1) / 12),
        t = mul(i % 5 === 2 ? [0.3, 0.14, 0.07] : TIN, 0.8 + ctx.rnd() * 0.4); // some sheets have rusted
      F.q([a, v0, z0], [b, v0, z0], [b, v1, z1], [a, v1, z1], t, mul(t, 0.8));
      F.q([b, v0 - 0.05, z0], [a, v0 - 0.05, z0], [a, v1 - 0.05, z1], [b, v1 - 0.05, z1], mul(TIN, 0.45));
    }
  };
  slope(ZF + 0.9, H - 0.2, zm, RG + 0.15);
  slope(ZB - 0.6, H - 0.15, zm, RG + 0.15);
  F.at(0, 0, 0, PI).f(-S1, -S0, -0.5, H, -ZB, mul(WALL, 0.6)); // back wall, seen from the lane behind
  F.f(S0, S1, -0.5, H, ZB + 0.12, mul(WALL, 0.55), mul(WALL, 0.75));
  F.f(S0, S1, 0.6, 1.0, ZB + 0.14, BAND);
  F.f(S0, S1, H - 0.65, H - 0.1, ZF + 0.92, mul(BAND, 0.8), BAND);
  F.txt(l.rule, (S0 + S1) / 2, H - 0.52, ZF + 0.95, 0.36, INKY, { fit: 9 });
  for (const u of [8.4, 12.9, 17.3, 21.6])
    for (const z of [-3.2, -8.2]) F.bx(u - 0.62, u + 0.62, H - 0.2, H - 0.13, z - 0.04, z + 0.04, COOL, 't');
  wallOf(F, ctx, S0, ZB, S1, ZB);
  // the buses that sleep here
  for (const [u, w, a, hue] of [
    [8.6, -6.6, 0, 0.1],
    [13.0, -7, 0, 0.55],
    [17.4, -6.5, 0, 0.3],
    [-14, -6.2, 0.16, 0.8],
    [-18.2, -6.4, 0.16, 0.2],
  ]) {
    const p = F.P(u, 0, w);
    ctx.prop('bus', p[0], p[2], F.h + a, 1, hue, F.o[1] + gr(u, w) + 0.02);
  }
  for (const [u, w, k] of [
    [2.6, -2.2, 'person2'],
    [3.4, -2.6, 'person4'],
  ]) {
    const p = F.P(u, 0, w);
    ctx.prop(k, p[0], p[2], F.h + (k === 'person2' ? 1.4 : -1.7), 1, 0.4, F.o[1] + gr(u, w) + 0.03);
  }
  glowAt(F, ctx, 14.5, H - 0.8, -4, [120, 134, 142], 15);
  glowAt(F, ctx, 0, v + 0.6, 3, [74, 58, 46], 13);
  glowAt(F, ctx, -15, 4.6, -3, [66, 62, 52], 13);
}

// Tilak Tank, the pool of the Deccan Gymkhana: a wall with painted waves, blue water under floodlights, the diving boards. Origin at the gate, the pool behind it
function tilaktank(g, l, ctx) {
  const F = frame(g, l, ctx),
    gr = (u, w) => ground(F, ctx, u, w),
    AQUA = lit(0.03, 0.62, 0.78),
    BLUE = [0.02, 0.2, 0.42],
    WH = [0.62, 0.64, 0.64],
    W = 1.9,
    [A, B] = [-20, 20],
    [P0, P1, Q0, Q1] = [-17, 17, -6, -20], // the pool: from, to, near and far edge
    Y = Math.max(...[P0 - 1.5, 0, P1 + 1.5].flatMap((u) => [-3, -13, -22].map((w) => gr(u, w)))) + 0.12; // level deck above the highest corner
  // wall and railing on the street, low enough to look over
  for (const s of [-1, 1]) {
    const n = 7;
    for (let i = 0; i < n; i++) {
      const p = lerp(W + 0.4, B, i / n),
        q = lerp(W + 0.4, B, (i + 1) / n),
        [a, b] = s > 0 ? [p, q] : [-q, -p],
        f = F.at(0, gr((a + b) / 2, 0), 0);
      f.bx(a, b, -0.5, 0.95, -0.1, 0.1, mul(WH, 0.75), 'btlr', WH);
      f.bx(a, b, 0.95, 1.03, -0.15, 0.15, BLUE, 'lr');
      f.poly([[a, 0.05], [b, 0.05], ...range(7, (k) => [lerp(b, a, k / 6), 0.42 + (k % 2 ? 0.16 : 0)])], 0.115, BLUE);
      f.poly(
        [[a, 0.05], [b, 0.05], ...range(7, (k) => [lerp(b, a, k / 6), 0.26 + (k % 2 ? 0 : 0.12)])],
        0.13,
        [0.03, 0.4, 0.55],
      );
      f.rail(a, b, 1.03, 0.75, 0, BLUE, 0.36, 0.035, 0.05);
    }
    wallOf(F, ctx, s * (W + 0.4), 0, s * B, 0);
  }
  // the gate: a slab on two round pillars, the board on it
  const v = 2.9;
  for (const s of [-1, 1]) {
    F.lathe(
      s * (W + 0.15),
      0,
      [
        [0.26, -0.5],
        [0.26, v],
      ],
      10,
      WH,
    );
    for (const y of [0.5, 1.2, 1.9])
      F.lathe(
        s * (W + 0.15),
        0,
        [
          [0.275, y],
          [0.275, y + 0.3],
        ],
        10,
        BLUE,
      );
    postAt(F, ctx, s * (W + 0.15), 0, 0.35);
  }
  F.bx(-W - 0.9, W + 0.9, v, v + 0.18, -0.9, 0.7, WH, '');
  plate(F, -W - 1.0, W + 1.0, v + 0.22, v + 1.75, 0.5, lit(0.01, 0.1, 0.38), INKW);
  F.txt(l.sub, 0, v + 1.42, 0.52, 0.24, INKW, { fit: W * 1.8 });
  F.txt(l.n, 0, v + 0.72, 0.52, 0.86, INKW, { fit: W * 2 + 1.2 });
  F.txt(l.n + 'E', 0, v + 0.36, 0.52, 0.3, INKW, { fit: W * 2 });
  F.bx(-0.5, 0.5, v - 0.09, v - 0.03, -0.05, 0.05, COOL, 't');
  leaves(F, ctx, W - 0.1, 1.7, BLUE, 0.22);
  // the deck with its coping, the water, the lines of the lanes
  const deck = [0.36, 0.33, 0.28];
  F.bx(P0 - 2, P1 + 2, Y - 2.2, Y, Q1 - 2, Q0 + 2, mul(deck, 0.7), 'bt', deck);
  for (const [a, b, c, d] of [
    [P0 - 2, P1 + 2, Q0, Q0 + 2],
    [P0 - 2, P1 + 2, Q1 - 2, Q1],
    [P0 - 2, P0, Q1, Q0],
    [P1, P1 + 2, Q1, Q0],
  ])
    F.q([a, Y, d], [b, Y, d], [b, Y, c], [a, Y, c], deck);
  F.q([P0, Y - 0.08, Q0], [P1, Y - 0.08, Q0], [P1, Y - 0.08, Q1], [P0, Y - 0.08, Q1], AQUA, lit(0.02, 0.34, 0.56));
  for (let i = 1; i < 6; i++) {
    const z = lerp(Q0, Q1, i / 6);
    F.q(
      [P0, Y - 0.06, z + 0.05],
      [P1, Y - 0.06, z + 0.05],
      [P1, Y - 0.06, z - 0.05],
      [P0, Y - 0.06, z - 0.05],
      i % 2 ? lit(0.6, 0.1, 0.05) : lit(0.7, 0.7, 0.6),
    );
  }
  for (const [a, b, c, d] of [
    [P0, P1, Q0, Q0 - 0.25],
    [P0, P1, Q1 + 0.25, Q1],
  ])
    F.q([a, Y + 0.02, c], [b, Y + 0.02, c], [b, Y + 0.02, d], [a, Y + 0.02, d], WH);
  // the tower at the end: three boards one above the other
  const T = F.at(P1 + 0.9, Y, (Q0 + Q1) / 2, 0);
  for (const z of [-0.8, 0.8]) for (const u of [0, 1.0]) T.bx(u - 0.09, u + 0.09, 0, 5.2, z - 0.09, z + 0.09, WH, 'b');
  for (const y of [1.2, 3.0, 5.0]) {
    T.bx(-2.6, 1.1, y, y + 0.14, -0.55, 0.55, BLUE, '', [0.05, 0.4, 0.55]);
    T.rail(-0.6, 1.1, y + 0.14, 0.9, 0.5, WH, 0.6, 0.04);
    T.rail(-0.6, 1.1, y + 0.14, 0.9, -0.5, WH, 0.6, 0.04);
  }
  for (let i = 0; i < 12; i++) T.bx(1.12, 1.2, 0.3 + i * 0.4, 0.35 + i * 0.4, -0.3, 0.3, STEEL, 'b');
  // changing rooms on the far side with a clock, two floodlights
  F.bx(-9, 9, Y, Y + 3.1, Q1 - 5.2, Q1 - 2, mul(WH, 0.75), 'b', WH);
  F.bx(-9.4, 9.4, Y + 3.1, Y + 3.3, Q1 - 5.5, Q1 - 1.3, BLUE, '');
  for (let i = 0; i < 8; i++) {
    const u = -7.7 + i * 2.2;
    F.f(u - 0.45, u + 0.45, Y, Y + 2.1, Q1 - 1.98, i % 3 ? [0.03, 0.22, 0.36] : lit(0.8, 0.86, 0.84));
  }
  for (const u of [P0 - 1.3, P1 + 0.2]) {
    F.tube(
      [
        [u, Y, Q1 - 1.4, 0.1],
        [u, Y + 8, Q1 - 1.4, 0.07],
      ],
      6,
      STEEL,
    );
    F.bx(u - 0.7, u + 0.7, Y + 8, Y + 8.5, Q1 - 1.5, Q1 - 1.3, lit(7, 7.4, 7.6), 'k');
  }
  glowAt(F, ctx, 0, v + 0.9, 2.6, [60, 64, 66], 12);
  glowAt(F, ctx, 0, Y + 3.4, -12, [40, 96, 118], 18);
  for (const u of [A, B]) wallOf(F, ctx, u, 0, u, -24);
}

// Badminton hall: brick and plaster, a round roof of tin, a strip of lit glass under it. Origin in the middle of the front
function sportshall(g, l, ctx) {
  const F = frame(g, l, ctx),
    X = l.w ?? 5.4,
    D = l.d ?? 15.5,
    H = 5.6,
    UP = 2.3,
    K = l.wall ?? [0.52, 0.46, 0.33],
    R = l.trim ?? [0.03, 0.22, 0.1],
    BG = lit(...(l.bg ?? [0.015, 0.16, 0.07])),
    E = l.n + 'E',
    n = 10,
    cur = (k) => [lerp(-X - 0.35, X + 0.35, k), H + UP * (1 - (2 * k - 1) ** 2)];
  for (const [f, z, a] of [
    [F, 0, X],
    [F.at(0, 0, -D, PI), 0, X],
  ]) {
    f.f(-a, a, -1.2, 1.1, z, mul(R, 0.7), R);
    f.f(-a, a, 1.1, H, z, mul(K, 0.8), K);
    f.poly(
      [
        [-a, H],
        [a, H],
        ...range(n - 1, (i) => cur(1 - (i + 1) / n)).map(([u, v]) => [Math.max(-a, Math.min(a, u)), v]),
      ],
      z,
      mul(K, 0.95),
    );
  }
  for (const s of [-1, 1]) {
    const f = F.at(s * X, 0, -D / 2, s > 0 ? -PI / 2 : PI / 2),
      d = D / 2;
    f.f(-d, d, -1.2, 1.1, 0, mul(R, 0.7), R);
    f.f(-d, d, 1.1, H, 0, mul(K, 0.75), K);
    for (let i = 0; i < 5; i++) {
      const u = lerp(-d, d, (i + 0.5) / 5);
      f.f(u - 1.15, u + 1.15, 4.2, 5.2, 0.03, lit(1.0, 1.1, 0.95), lit(1.5, 1.6, 1.4));
      for (const x of [-0.4, 0.4]) f.f(u + x - 0.03, u + x + 0.03, 4.2, 5.2, 0.05, [0.1, 0.1, 0.1]);
      f.bx(u + d / 5 - 0.18, u + d / 5 + 0.18, -1.2, H, 0, 0.22, mul(K, 0.85), 'kbt');
    }
    // its name once more on the long side, where the street ends
    plate(f, -3.6, 3.6, 2.2, 3.7, 0.1, BG, INKW);
    f.txt(l.n, 0, 2.9, 0.12, 0.66, INKW, { fit: 6.6 });
    f.txt(E, 0, 2.42, 0.12, 0.34, INKW, { fit: 6 });
  }
  for (let i = 0; i < n; i++) {
    const [a, b] = [cur(i / n), cur((i + 1) / n)],
      t = mul([0.2, 0.25, 0.28], 0.85 + ctx.rnd() * 0.3);
    F.q([...a, 0.7], [...b, 0.7], [...b, -D - 0.4], [...a, -D - 0.4], t);
    F.q([...b, 0.7], [...a, 0.7], [...a, -0.02], [...b, -0.02], mul(t, 0.5));
    F.q([a[0], a[1] - 0.16, 0.71], [b[0], b[1] - 0.16, 0.71], [b[0], b[1], 0.71], [a[0], a[1], 0.71], R);
  }
  // front: the door, light on the court inside, board and shuttlecock
  F.f(-1.3, 1.3, 0.1, 2.6, 0.03, lit(1.0, 1.0, 0.75), lit(1.9, 1.95, 1.6));
  F.f(-0.03, 0.03, 0.1, 2.6, 0.05, [0.1, 0.1, 0.1]);
  for (const v of [0.9, 1.7]) F.f(-1.3, 1.3, v, v + 0.05, 0.05, [0.1, 0.1, 0.1]);
  F.bx(-1.9, 1.9, 2.75, 2.9, 0, 1.3, R, 'k');
  F.steps(-1.6, 1.6, -0.8, 0.1, 0.02, 1.2, 3, [0.3, 0.28, 0.25]);
  plate(F, -4.7, 4.7, 3.15, 4.75, 0.12, BG, INKW);
  F.txt(l.n, 0, 3.92, 0.14, 0.78, INKW, { fit: 8.6 });
  F.txt(E, 0, 3.4, 0.14, 0.38, INKW, { fit: 7.6 });
  emblem(F, 'shuttle', 0, 5.35, 0.05, 1.35, lit(1.1, 1.1, 1.0), lit(0.75, 0.3, 0.05));
  armLamps(F, [-2.8, 2.8], 4.75, 0.05);
  glowAt(F, ctx, 0, 3.4, 3.2, [70, 68, 56], 13);
  glowAt(F, ctx, l.lamp ?? -X - 3, 3.6, -D / 2, [58, 58, 48], 12);
  block(F, ctx, -X, X, -D, 0.1);
}

// A small temple of a lane or of a mandal: one room of marble or painted plaster behind a grille, bells, a spire of curved ribs. size: half its width. style 'jain': white marble, three spires, stone elephants beside the steps
function mandir(g, l, ctx) {
  const F = frame(g, l, ctx),
    jain = l.style === 'jain',
    X = l.w ?? (jain ? 4.6 : 1.75),
    D = l.d ?? (jain ? 9 : 4),
    H = jain ? 4.4 : 3.1,
    Y = jain ? 1.0 : 0.42, // floor
    K = l.wall ?? (jain ? [0.74, 0.73, 0.7] : [0.62, 0.42, 0.3]),
    R = l.trim ?? (jain ? [0.62, 0.55, 0.42] : [0.55, 0.08, 0.03]),
    inner = lit(2.1, 1.35, 0.6),
    n = jain ? 3 : 1;
  F.bx(-X - 0.4, X + 0.4, -1.2, Y, -D - 0.3, 0.7, mul(K, 0.55), 'b', mul(K, 0.8));
  F.steps(-(jain ? 1.7 : 1), jain ? 1.7 : 1, -0.5, Y, 0.7, jain ? 2.1 : 1.3, jain ? 5 : 3, mul(K, 0.75));
  const f0 = Y,
    m = (X * 2) / n,
    qs = range(n, (i) => ({
      u: -X + m * (i + 0.5),
      s: f0,
      sp: f0 + (H - f0) * 0.56,
      hw: jain ? m * 0.36 : X * 0.62,
      k: 'p',
      pt: 0.8,
    }));
  F.wall(-X, X, f0, H, { op: qs, t: K, course: 4, block: 20, vary: 0, joint: 0.86 });
  for (const s of [-1, 1]) {
    const f = F.at(s * X, 0, -D / 2, s > 0 ? -PI / 2 : PI / 2);
    f.f(-D / 2, D / 2, f0, H, 0, mul(K, 0.75), K);
    for (let i = 0; i < (jain ? 3 : 1); i++) {
      const q = { u: jain ? (i - 1) * 2.7 : 0, s: f0 + 0.7, sp: f0 + 1.7, hw: 0.55, k: 'p', pt: 0.8 };
      f.pane(q, 0.02, lit(1.0, 0.6, 0.25), undefined, 4);
      f.band(q, 0.12, 0, 0.08, R, R, 4, 1);
      for (const x of [-0.27, 0, 0.27]) f.f(q.u + x - 0.02, q.u + x + 0.02, q.s, q.sp + 0.35, 0.05, WOOD);
    }
  }
  F.at(0, 0, -D, PI).f(-X, X, f0, H, 0, mul(K, 0.7), mul(K, 0.9));
  for (const q of qs) {
    F.reveal(q, 0.3, mul(K, 0.9));
    F.pane(q, -0.9, inner, lit(1.2, 0.7, 0.3), 4);
    F.band(q, 0.16, 0, 0.1, R, jain ? mul(R, 1.2) : R, 5);
    if (jain && q.u)
      for (let i = -3; i <= 3; i++) F.f(q.u + i * 0.26 - 0.015, q.u + i * 0.26 + 0.015, f0, q.sp + 0.3, -0.2, GOLD);
    // the god, seen from the street: a dark figure in its frame, flowers, a flame
    if (!q.u) {
      F.poly(
        range(9, (i) => [Math.cos((i / 8) * PI) * 0.45, f0 + 1.0 + Math.sin((i / 8) * PI) * 0.75]),
        -0.84,
        jain ? lit(1.5, 1.45, 1.35) : lit(0.95, 0.25, 0.03),
      );
      F.bx(-0.7, 0.7, f0, f0 + 0.95, -0.9, -0.6, jain ? K : R, 'b');
      F.spark(-0.5, f0 + 1.1, -0.65, 0.05, DIYA);
      F.spark(0.5, f0 + 1.1, -0.65, 0.05, DIYA);
    }
  }
  for (let i = 0; i <= n; i++) {
    const u = lerp(-X + 0.16, X - 0.16, i / n);
    F.lathe(
      u,
      0.16,
      [
        [0.2, f0],
        [0.2, f0 + 0.18],
        [0.12, f0 + 0.3],
        [0.14, f0 + 1.1],
        [0.1, f0 + 1.9],
        [0.22, f0 + 2.1],
        [0.22, f0 + 2.2],
      ],
      7,
      [R, R, K, K, R, R],
    );
  }
  // eave, board, spires
  F.bx(-X - 0.45, X + 0.45, H, H + 0.16, -D - 0.3, 0.6, R, '');
  F.bx(-X * 0.92, X * 0.92, H + 0.16, H + (jain ? 0.95 : 0.78), 0.3, 0.42, lit(...(l.bg ?? [0.34, 0.31, 0.25])), 'b');
  F.txt(
    l.n,
    0,
    H + (jain ? 0.4 : 0.33),
    0.44,
    jain ? 0.62 : 0.44,
    lit(...(l.ink ?? (jain ? [0.4, 0.2, 0.03] : [0.42, 0.02, 0.015]))),
    { fit: X * 1.7 },
  );
  const spire = (u, w, r, v, h) => {
    F.bx(u - r, u + r, v, v + r * 0.5, w - r, w + r, K, 'b');
    const p = [
      [1, 0],
      [1.0, 0.12],
      [0.94, 0.3],
      [0.82, 0.5],
      [0.62, 0.72],
      [0.38, 0.9],
      [0.24, 0.96],
    ].map(([a, b]) => [a * r * 1.22, v + r * 0.5 + b * h]);
    F.lathe(
      u,
      w,
      p,
      8,
      range(6, (i) => (i % 2 ? mul(K, 0.86) : K)),
      true,
      PI / 8,
    );
    for (let i = 0; i < 4; i++) {
      // a niche on each side, lit from inside, under a small spire of its own
      const f = F.at(u, v + r * 0.5, w, (i * PI) / 2),
        q = { u: 0, s: h * 0.06, sp: h * 0.2, hw: r * 0.3, k: 'p' };
      f.pane(q, r * 1.15, lit(1.5, 0.8, 0.3), undefined, 3);
      f.band(q, r * 0.12, r * 1.0, r * 1.2, R, R, 3, h * 0.12);
    }
    F.lathe(
      u,
      w,
      [
        [r * 0.25, v + r * 0.5 + h * 0.95],
        [r * 0.52, v + r * 0.5 + h * 1.0],
        [r * 0.5, v + r * 0.5 + h * 1.06],
        [r * 0.12, v + r * 0.5 + h * 1.1],
      ],
      10,
      R,
    );
    kalash(F, u, w, v + r * 0.5 + h * 1.09, r * 0.45);
  };
  if (jain) {
    spire(0, -D * 0.62, 1.7, H + 0.16, 5.6);
    for (const s of [-1, 1]) spire(s * (X - 1.25), -D * 0.5, 0.95, H + 0.16, 3.1);
    F.flag(2.3, -D * 0.62, H + 0.2, 6.4, 0.9, 1, [0.75, 0.74, 0.7]);
    // two elephants of stone
    for (const s of [-1, 1]) {
      const f = F.at(s * 2.6, -0.1, 1.5),
        t = mul(K, 0.92);
      f.bx(-0.42, 0.42, -0.4, 0.25, -0.75, 0.75, mul(K, 0.7), 'b');
      for (const [a, b] of [
        [-0.2, -0.45],
        [0.2, -0.45],
        [-0.2, 0.3],
        [0.2, 0.3],
      ])
        f.lathe(
          a,
          b,
          [
            [0.13, 0.25],
            [0.12, 0.75],
          ],
          6,
          t,
        );
      f.tube(
        [
          [0, 0.95, -0.62, 0.15],
          [0, 1.0, -0.3, 0.4],
          [0, 1.0, 0.2, 0.4],
          [0, 1.1, 0.5, 0.26],
        ],
        8,
        t,
      );
      f.tube(
        [
          [0, 1.3, 0.45, 0.2],
          [0, 1.25, 0.72, 0.24],
          [0, 0.95, 0.98, 0.1],
          [0, 0.5, 0.95, 0.06],
          [0, 0.42, 1.1, 0.04],
        ],
        7,
        t,
      );
      for (const e of [-1, 1])
        f.poly(
          range(8, (i) => [e * 0.3 + Math.cos((i / 8) * 2 * PI) * 0.17, 1.2 + Math.sin((i / 8) * 2 * PI) * 0.27]),
          0.6,
          mul(t, 0.85),
        );
    }
  } else {
    spire(0, -D * 0.55, X * 0.62, H + 0.16, l.up ?? 2.7);
    F.flag(-X - 0.1, -D * 0.4, H, 3.6, 0.7, -1, l.flag ?? SAFFRON);
  }
  F.lathe(
    0,
    0.32,
    [
      [0.13, H - 0.95],
      [0.1, H - 0.85],
      [0.07, H - 0.68],
      [0, H - 0.62],
    ],
    7,
    GOLD,
  );
  F.bx(-0.01, 0.01, H - 0.64, H, 0.31, 0.33, GOLD, 'bt');
  F.string(
    [
      [-X - 0.4, H - 0.05, 0.62],
      [0, H - 0.05, 0.62],
      [X + 0.4, H - 0.05, 0.62],
    ],
    0.36,
    0.14,
    jain ? lit(6, 5, 3.4) : undefined,
  );
  glowAt(F, ctx, 0, jain ? 3 : 2, jain ? 4.6 : 3.2, jain ? [92, 80, 60] : [62, 40, 21], jain ? 15 : 10);
  block(F, ctx, -X - 0.4, X + 0.4, -D - 0.3, 0.7);
}

// The old building of the women's college on the campus of the SNDT, after a photograph of its early years: a white portico of four columns with the name in the gable, left and right wings with a veranda, a balustrade and a tiled roof. Origin under the front columns
function sndthall(g, l, ctx) {
  const F = frame(g, l, ctx, 0.2),
    WH = [0.66, 0.63, 0.55],
    ST = [0.2, 0.17, 0.14],
    Y = 0.95,
    H = 5.9, // under the beam
    X = 5.4,
    E = 11.2, // end of the wings
    B = -3.4, // the wall behind the columns
    LET = [0.09, 0.075, 0.06];
  F.bx(-X - 0.3, X + 0.3, -1.4, Y, B, 0.6, mul(WH, 0.5), 'b', mul(WH, 0.75));
  F.steps(-2.6, 2.6, -0.8, Y, 0.6, 2.4, 5, mul(WH, 0.7));
  for (const s of [-1, 1]) F.bx(s * 2.9 - 0.3, s * 2.9 + 0.3, -0.8, Y + 0.25, 0.6, 2.2, mul(WH, 0.8), 'kb');
  for (const u of [-5, -1.75, 1.75, 5]) {
    F.bx(u - 0.42, u + 0.42, Y, Y + 0.18, -0.42, 0.42, WH, 'b');
    F.lathe(
      u,
      0,
      [
        [0.38, Y + 0.18],
        [0.33, Y + 0.34],
        [0.33, Y + 1.6],
        [0.26, H - 0.45],
        [0.32, H - 0.36],
        [0.29, H - 0.28],
        [0.4, H - 0.14],
      ],
      12,
      WH,
    );
    F.bx(u - 0.43, u + 0.43, H - 0.14, H, -0.43, 0.43, WH, '');
    postAt(F, ctx, u, 0, 0.45);
  }
  // beam, gable with its mouldings, urns on the corners
  F.bx(-X, X, H, H + 1.0, B, 0.45, WH, '', mul(WH, 1.08));
  F.f(-X, X, H + 0.42, H + 0.47, 0.46, mul(WH, 0.6));
  const V = H + 1.0,
    R = 2.35,
    a = X + 0.45;
  F.bx(-a, a, V, V + 0.16, B, 0.85, mul(WH, 1.05), '');
  F.poly(
    [
      [-a + 0.3, V + 0.16],
      [a - 0.3, V + 0.16],
      [0, V + R - 0.1],
    ],
    0.46,
    lit(0.2, 0.185, 0.155),
  );
  for (const s of [-1, 1]) {
    const [p, q] =
      s < 0
        ? [
            [-a, V + 0.1],
            [0, V + R],
          ]
        : [
            [0, V + R],
            [a, V + 0.1],
          ];
    F.bar(p, q, 0.22, B, 0.85, WH);
    F.q(
      [p[0], p[1] + 0.24, 0.85],
      [q[0], q[1] + 0.24, 0.85],
      [q[0], q[1] + 0.24, B - 3],
      [p[0], p[1] + 0.24, B - 3],
      TILE,
    );
    F.bx(s * (a - 0.45) - 0.42, s * (a - 0.45) + 0.42, V + 0.16, V + 0.95, -2.4, -1.6, WH, 'b');
    F.lathe(
      s * (a - 0.45),
      -2,
      [
        [0.16, V + 0.95],
        [0.36, V + 1.3],
        [0.24, V + 1.55],
        [0.3, V + 1.62],
        [0, V + 1.7],
      ],
      8,
      mul(WH, 0.9),
    );
    shrub(F, ctx, s * (a - 0.45), V + 1.6, -2, 0.26, 0.5, 14, [0.06, 0.14, 0.03]);
  }
  F.txt(l.sub, 0, V + 1.12, 0.48, 0.34, LET, { fit: 3.6 });
  F.txt(l.n + 'E', 0, V + 0.78, 0.48, 0.3, LET, { fit: 4.6 });
  F.txt(l.n, 0, V + 0.32, 0.48, 0.42, LET, { fit: 7.4 });
  // the hall behind the columns: doors with light over them, small windows high up
  const wall = (f, u0, u1, v1, w) => f.f(u0, u1, Y, v1, w, mul(ST, 0.8), ST);
  wall(F, -X, X, H, B);
  F.q(
    [-X, H - 0.01, B],
    [X, H - 0.01, B],
    [X, H - 0.01, 0.4],
    [-X, H - 0.01, 0.4],
    mul(WH, 0.8),
    undefined,
    [0, -1, 0],
  );
  const door = (u, w) => {
    F.bx(u - 0.72, u + 0.72, Y, Y + 3.0, w, w + 0.08, WH, 'kb');
    F.f(u - 0.6, u + 0.6, Y, Y + 2.1, w + 0.09, lit(0.5, 0.33, 0.14), lit(0.95, 0.62, 0.28));
    F.f(u - 0.6, u + 0.6, Y + 2.25, Y + 2.88, w + 0.09, lit(1.2, 0.8, 0.38));
    for (const x of [-0.3, 0, 0.3]) F.f(u + x - 0.02, u + x + 0.02, Y, Y + 2.88, w + 0.1, WOOD);
    for (const y of [0.7, 1.4]) F.f(u - 0.6, u + 0.6, Y + y, Y + y + 0.04, w + 0.1, WOOD);
  };
  for (const u of [-3.3, 0, 3.3]) {
    door(u, B);
    F.bx(u - 0.55, u + 0.55, Y + 3.7, Y + 4.35, B, B + 0.06, WH, 'k');
    F.f(u - 0.45, u + 0.45, Y + 3.8, Y + 4.25, B + 0.07, [0.03, 0.04, 0.05]);
  }
  // the wings
  for (const s of [-1, 1]) {
    const [u0, u1] = s > 0 ? [X, E] : [-E, -X],
      w = -1.7,
      T = 4.1;
    F.bx(u0, u1, -1.4, Y, B - 1.2, w, mul(WH, 0.5), 'b', mul(WH, 0.7));
    wall(F, u0, u1, T, B - 0.8);
    door(lerp(u0, u1, 0.3), B - 0.8);
    door(lerp(u0, u1, 0.72), B - 0.8);
    for (const u of [s * 8.3, s * (E - 0.25)]) F.bx(u - 0.22, u + 0.22, Y, T, w - 0.44, w, WH, 'bt');
    F.bx(u0, u1, T, T + 0.55, B - 1, w + 0.12, WH, '');
    F.bx(u0, u1, T + 1.2, T + 1.34, w - 0.2, w + 0.1, WH, '');
    for (let i = 0; i < 11; i++)
      F.lathe(
        lerp(u0, u1, (i + 0.5) / 11),
        w - 0.06,
        [
          [0.08, T + 0.55],
          [0.14, T + 0.75],
          [0.06, T + 1.0],
          [0.1, T + 1.2],
        ],
        6,
        WH,
      );
    F.tiles([u0, T + 0.9, w - 1.6], [u1, T + 0.9, w - 1.6], [u1, T + 3.2, w - 5], [u0, T + 3.2, w - 5], 9);
    F.at(s * E, 0, (w + B - 6) / 2, s > 0 ? -PI / 2 : PI / 2).f(
      -3.4,
      3.4,
      Y - 2,
      T + 0.6,
      0,
      mul(WH, 0.6),
      mul(WH, 0.8),
    );
  }
  glowAt(F, ctx, 0, 4.6, 6.5, [104, 88, 62], 15);
  glowAt(F, ctx, 0, 4.4, -1.4, [58, 44, 26], 11);
  block(F, ctx, -E, E, B - 3, B - 0.5);
}
// ===== Chhatrapati Shivaji Maharaj, Kothrud: bronze rider on a stone plinth, on the island of Balbhim Mokate Path =====
// OSM way 218697382: an oval of 21 x 6.6 m, 8 m high, with a saffron flag at its west end. The look follows the statues that Pune shares, see CREDITS.md
let shivajiCache = null;
function shivaji(g, l, ctx) {
  const F = frame(g, l, ctx),
    COPPER = [0.165, 0.083, 0.046],
    STONE = [0.15, 0.139, 0.124],
    CAPST = [0.24, 0.22, 0.19],
    GR = [0.016, 0.016, 0.019],
    gold = [0.8, 0.55, 0.16],
    SOIL = [0.03, 0.045, 0.018],
    TP = 4.25, // top of the plinth
    HL = 9.1, // the garden: half its length, half its width
    HW = 1.85,
    WH = 0.5,
    S = 1.35; // the figure is a third larger than life
  // the garden: an oval of low stone wall, black posts with brass points, two rails
  const N = 28,
    oval = (i, a = HL, b = HW) => {
      const t = (i / N) * 2 * PI,
        p = (v) => Math.sign(v) * Math.abs(v) ** 0.62;
      return [p(Math.sin(t)) * b, p(Math.cos(t)) * a];
    };
  for (let i = 0; i < N; i++) {
    const [a, b, c, d] = [oval(i + 1), oval(i), oval(i + 1, HL - 0.26, HW - 0.26), oval(i, HL - 0.26, HW - 0.26)],
      at = (p, v) => [p[0], v, p[1]],
      k = 0.8 + ctx.rnd() * 0.3;
    F.q(at(b, -0.4), at(a, -0.4), at(a, WH - 0.08), at(b, WH - 0.08), mul(STONE, 0.6 * k), mul(STONE, k));
    F.q(at(b, WH - 0.08), at(a, WH - 0.08), at(a, WH), at(b, WH), CAPST);
    F.q(at(b, WH), at(a, WH), at(c, WH), at(d, WH), CAPST);
    F.q(at(c, WH - 0.12), at(d, WH - 0.12), at(d, WH), at(c, WH), CAPST);
    F.tri(at(d, WH - 0.12), at(c, WH - 0.12), [0, WH - 0.12, 0], SOIL);
    wallOf(F, ctx, ...a, ...b);
    const e = oval(i, HL - 0.13, HW - 0.13),
      f = oval(i + 1, HL - 0.13, HW - 0.13);
    for (const v of [WH + 0.25, WH + 0.47]) pipe(F, [at(e, v), at(f, v)], 0.017, BLACK, 3);
    pipe(F, [at(e, WH), at(e, WH + 0.55)], 0.024, BLACK, 4);
    F.spark(e[0], WH + 0.6, e[1], 0.035, gold);
  }
  // the plinth: steps, a body of stone courses that leans inwards, a cornice
  const ring = (hu0, hw0, v0, hu1, hw1, v1, t, t2 = t) => {
      const c = [
        [-1, 1],
        [1, 1],
        [1, -1],
        [-1, -1],
      ];
      for (let i = 0; i < 4; i++) {
        const [a, b] = [c[i], c[(i + 1) % 4]];
        F.q(
          [a[0] * hu0, v0, a[1] * hw0],
          [b[0] * hu0, v0, b[1] * hw0],
          [b[0] * hu1, v1, b[1] * hw1],
          [a[0] * hu1, v1, a[1] * hw1],
          t,
          t2,
        );
      }
    },
    flat = (hu, hw, v, t) => F.q([-hu, v, hw], [hu, v, hw], [hu, v, -hw], [-hu, v, -hw], t),
    B0 = 1.18, // foot of the body
    B1 = 3.55,
    hu = (v) => lerp(0.98, 0.86, (v - B0) / (B1 - B0)),
    hw = (v) => hu(v) + 1.02;
  for (const [a, b, v0, v1] of [
    [1.42, 2.46, 0.2, 0.62],
    [1.26, 2.3, 0.62, 0.86],
  ]) {
    ring(a, b, v0, a, b, v1, mul(STONE, 0.6), STONE);
    flat(a, b, v1, CAPST);
  }
  ring(1.14, 2.18, 0.86, hu(B0), hw(B0), B0, CAPST, mul(STONE, 0.9));
  for (let i = 0; i < 6; i++) {
    const [v0, v1] = [lerp(B0, B1, i / 6), lerp(B0, B1, (i + 1) / 6)];
    ring(hu(v0), hw(v0), v0, hu(v1), hw(v1), v1, mul(STONE, 0.72 + (i % 2) * 0.08), mul(STONE, 1.02 + (i % 2) * 0.1));
  }
  ring(hu(B1), hw(B1), B1, 1.08, 2.1, B1 + 0.2, mul(CAPST, 0.7), CAPST);
  ring(1.08, 2.1, B1 + 0.2, 1.08, 2.1, B1 + 0.33, CAPST);
  ring(1.08, 2.1, B1 + 0.33, 0.8, 1.86, B1 + 0.45, mul(CAPST, 1.15));
  ring(0.8, 1.86, B1 + 0.45, 0.76, 1.82, TP, STONE, CAPST);
  flat(0.76, 1.82, TP, STONE);
  // his name on both long sides and behind, in gold on black stone, framed in bronze
  const lean = 0.12 / (B1 - B0),
    plate = (turn, off, half, name) => {
      const f = F.at(0, 0, 0, turn),
        y0 = 1.55,
        y1 = 3.2,
        w = (v) => off + (B1 - v) * lean;
      const face = (u, a, b, d, t, t2) =>
        f.q([-u, a, w(a) + d], [u, a, w(a) + d], [u, b, w(b) + d], [-u, b, w(b) + d], t, t2);
      face(half + 0.07, y0 - 0.07, y1 + 0.07, 0.025, mul(COPPER, 0.8), mul(COPPER, 1.2));
      face(half, y0, y1, 0.035, mul(GR, 2), GR);
      for (const [key, v, size] of name) f.txt(key, 0, v, w(v) + 0.045, size, gold, { fit: half * 1.82 });
    };
  for (const s of [-1, 1])
    plate((s * PI) / 2, hw(B1) - 1.02, 1.6, [
      ['chh', 2.55, 0.6],
      ['shiv1', 1.86, 0.62],
    ]);
  plate(PI, hw(B1), 0.72, [
    ['chh', 2.52, 0.42],
    ['shiv1', 2.02, 0.42],
  ]);
  // in front his royal seal, eight-sided, with its verse
  {
    const c = (r) =>
        range(8, (i) => [Math.cos(((i + 0.5) / 8) * 2 * PI) * r, 2.42 + Math.sin(((i + 0.5) / 8) * 2 * PI) * r]),
      w = hw(B0) + 0.03;
    for (const [r, d, t] of [
      [0.86, 0, mul(COPPER, 0.55)],
      [0.8, 0.035, mul(COPPER, 1.25)],
      [0.74, 0.045, mul(COPPER, 0.32)],
    ])
      F.poly(c(r), w + d, t);
    const o = c(0.86),
      p = c(0.86);
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      F.q([...o[i], w - 0.14], [...o[j], w - 0.14], [...p[j], w], [...p[i], w], mul(COPPER, 0.6));
    }
    ['mudra1', 'mudra2', 'mudra3', 'mudra4'].forEach((k, i) =>
      F.txt(k, 0, 2.7 - i * 0.235, w + 0.055, 0.2, gold, { fit: i % 3 ? 1.24 : 1.08 }),
    );
    F.f(-1.12, 1.12, 0.27, 0.57, 2.475, GR);
    F.txt('shiv2', 0, 0.355, 2.485, 0.22, gold, { fit: 2 });
  }
  // the figure
  const T = F.at(0, TP + 0.03, 0),
    M = (shivajiCache ??= [
      unpackFigure(SHIVAJI_HORSE, S / 0.47),
      unpackFigure(SHIVAJI_RIDER, S * 1.12),
      unpackFigure(SHIVAJI_HEAD, S * 1.12),
    ]),
    R = T.at(0, 0.51 * S, 0),
    hk = (p) => p.map((v) => v * S),
    rk = (p) => p.map((v) => v * S * 1.12);
  placeFigure(T, M[0], COPPER);
  placeFigure(R, M[1], COPPER);
  placeFigure(R, M[2], COPPER);
  // talwar: a curved blade, pointing forwards and up, with guard and disc
  {
    const n = 6,
      p = (i) => {
        const t = i / n;
        return [-0.404 + 0.05 * t, 1.0 + 0.44 * t + 0.1 * t * t, 0.13 + 0.82 * t];
      },
      e = range(n + 1, (i) => {
        const a = p(Math.max(0, i - 1)),
          b = p(Math.min(n, i + 1)),
          L = Math.hypot(b[1] - a[1], b[2] - a[2]),
          w = [0.021, 0.023, 0.024, 0.025, 0.026, 0.021, 0.002][i],
          q = p(i);
        return [-1, 1].map((s) => [q[0], q[1] + ((b[2] - a[2]) / L) * w * s, q[2] - ((b[1] - a[1]) / L) * w * s]);
      }),
      t = [0.5, 0.42, 0.34];
    for (let i = 0; i < n; i++)
      for (const s of [-1, 1]) {
        const o = (v) => rk([v[0] + s * 0.005, v[1], v[2]]),
          q = [e[i][0], e[i + 1][0], e[i + 1][1], e[i][1]].map(o);
        R.q(...(s < 0 ? q : q.reverse()), t);
      }
    pipe(R, [rk([-0.406, 0.93, 0.075]), rk([-0.403, 1.012, 0.15])], 0.026, COPPER, 5);
    pipe(R, [rk([-0.406, 1.05, 0.105]), rk([-0.402, 0.955, 0.175])], 0.02, COPPER, 4);
    R.ball(...rk([-0.406, 0.915, 0.055]), 0.075, COPPER, 6, 0.45);
  }
  // scabbard on his left, reins, straps of the stirrups
  R.tube(
    [
      [0.17, 1.04, 0.07, 0.03],
      [0.31, 0.96, -0.14, 0.036],
      [0.4, 0.86, -0.36, 0.034],
      [0.44, 0.79, -0.54, 0.03],
      [0.45, 0.77, -0.63, 0.012],
    ].map(([a, b, c, r]) => [...rk([a, b, c]), r * 1.4]),
    6,
    mul(COPPER, 0.8),
  );
  for (const s of [-1, 1]) {
    pipe(
      T,
      [
        [s * 0.055 - 0.034, 1.49, 1.2],
        [s * 0.15 - 0.03, 1.6, 0.92],
        [s * 0.19 + 0.01, 1.7, 0.66],
        [0.146 + s * 0.02, 1.71, 0.36],
      ].map(hk),
      0.014,
      mul(COPPER, 0.6),
      3,
    );
    pipe(
      R,
      [rk([s * 0.335, 0.62, 0.17]), rk([s * 0.41, 0.36, 0.13]), rk([s * 0.41, 0.17, 0.13])],
      0.014,
      mul(COPPER, 0.6),
      3,
    );
    pipe(R, [rk([s * 0.41, 0.17, 0.13]), rk([s * 0.3, 0.17, 0.13])], 0.02, mul(COPPER, 0.7), 4);
  }
  // tassel under the horse's throat
  pipe(T, [hk([-0.03, 1.62, 0.99]), hk([-0.02, 1.36, 1.0])], 0.018, mul(COPPER, 0.8), 4);
  T.at(...hk([-0.02, 0, 1.0])).lathe(
    0,
    0,
    [
      [0.02, 1.13],
      [0.085, 1.14],
      [0.055, 1.27],
      [0.03, 1.31],
      [0.05, 1.35],
      [0, 1.39],
    ].map(([r, v]) => [r * S, v * S]),
    6,
    COPPER,
  );
  // marigold round his neck, jasmine and roses round that of the horse
  const garland = (f, k, pts, n, r, cs) => {
    for (let i = 0; i < n; i++) {
      const t = (i / n) * (pts.length - 1),
        a = Math.floor(t),
        p = k(range(3, (j) => lerp(pts[a][j], pts[a + 1][j], t - a)));
      f.ball(...p, r, cs[i % cs.length], 4, 1, 3);
    }
  };
  const MARI = [
      [0.95, 0.3, 0.01],
      [0.95, 0.5, 0.02],
    ],
    JAS = [0.8, 0.76, 0.62];
  garland(
    R,
    rk,
    [
      [-0.085, 1.5, 0.03],
      [-0.12, 1.4, 0.115],
      [-0.105, 1.24, 0.155],
      [0, 1.115, 0.165],
      [0.105, 1.24, 0.155],
      [0.12, 1.4, 0.115],
      [0.085, 1.5, 0.03],
    ],
    28,
    0.05,
    MARI,
  );
  garland(
    T,
    hk,
    [
      [0, 1.86, 0.46],
      [-0.2, 1.66, 0.58],
      [-0.23, 1.42, 0.72],
      [-0.12, 1.2, 0.85],
      [0, 1.12, 0.87],
      [0.12, 1.2, 0.85],
      [0.23, 1.42, 0.72],
      [0.2, 1.66, 0.58],
      [0, 1.86, 0.46],
    ],
    36,
    0.055,
    [JAS, JAS, JAS, [0.5, 0.02, 0.03]],
  );
  // beds of marigold along the plinth, clipped shrubs at both ends
  for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++)
      shrub(F, ctx, s * 1.57, WH - 0.14, -2 + i * 0.5, 0.17, 0.24, 9, i % 2 ? [0.85, 0.24, 0.01] : [0.8, 0.42, 0.02]);
    for (let i = 0; i < 4; i++) shrub(F, ctx, 0, WH - 0.14, s * (3.5 + i * 1.05), 0.42, 0.62, 22, [0.04, 0.11, 0.03]);
    for (let i = 0; i < 6; i++)
      shrub(
        F,
        ctx,
        i % 2 ? 0.8 : -0.8,
        WH - 0.14,
        s * (3.4 + (i >> 1) * 1.1),
        0.26,
        0.24,
        10,
        i % 3 ? [0.85, 0.3, 0.01] : [0.8, 0.45, 0.02],
      );
  }
  // the saffron flag, where the map has it
  F.at(0, 0, -8.05, -0.9).flag(0, 0, 0, 10.6, 1.55);
  // floodlights in the garden, turned up at him
  for (const [u, w] of [
    [-1.2, 5.6],
    [1.2, 5.6],
    [-1.2, -5.6],
    [1.2, -5.6],
  ]) {
    const f = F.at(u, WH, w, w > 0 ? PI + u * 0.15 : -u * 0.15);
    f.bx(-0.2, 0.2, 0.12, 0.4, -0.12, 0.08, BLACK, '');
    f.q([-0.17, 0.14, 0.1], [0.17, 0.14, 0.1], [0.17, 0.4, 0.02], [-0.17, 0.4, 0.02], lit(13, 9.5, 5.6));
    pipe(
      f,
      [
        [0, -0.15, 0],
        [0, 0.14, 0],
      ],
      0.03,
      BLACK,
      4,
    );
  }
  for (const s of [-1, 1]) glowAt(F, ctx, s * 3.6, TP + 0.5, 1.1, [46, 34, 22], 12);
  glowAt(F, ctx, 0, TP + 0.4, 5.4, [56, 39, 23], 12);
  glowAt(F, ctx, 0, TP + 3.6, -5, [40, 28, 16], 12);
}
// ===== bridges over the river, to drive over and to look at from the bank (tools/area/river.mjs) =====
// One model is a piece of a bridge of up to 60 m. l.look: which one, in PUL. l.p, l.top, l.tilt, l.half, l.n: as for a flyover. l.walk: footpath with its parapet, l.mid: half the divider.
// In metres from where the piece begins: l.piers: middles of its pillars, l.bays: from pillar to pillar, l.ends: where the abutments stop, l.open: from where on somebody can get under it.
// l.foot, l.end: the bridge begins or ends here. l.s: metres along the whole bridge at which the piece begins
const wash = (c, k = 1) => lit(c[0] * k, c[1] * k, c[2] * k), // painted with light
  // Light that changes its colour, only for triangles in ctx.show: how bright, which show (src/world/city/shows.js), and where in it, from 0 to 1
  play = (k, which, at = 0) => lit(k, k * which, k * Math.max(0, Math.min(1, at))),
  KERB_UP = 0.15,
  IVORY = [0.5, 0.46, 0.36],
  RUSTY = [0.2, 0.07, 0.035],
  IN_BLUE = [0.05, 0.6, 2.6],
  IN_CYAN = [0.05, 1.5, 1.9],
  IN_GREEN = [0.08, 1.9, 0.5],
  IN_RED = [2.2, 0.12, 0.08],
  IN_PINK = [2.3, 0.25, 1.7],
  IN_AMBER = [2.3, 1.15, 0.32],
  IN_WHITE = [1.35, 1.55, 2.3];
// The deck as a wall that can be painted on: u metres along it, v above the road, w outwards from a line `off` metres to one side of the middle (s: 1 right, -1 left).
// Bends and climbs with the bridge, so a parapet needs no steps
class Bent extends Fr {
  constructor(g, D, s, off, d = 0, rnd) {
    const q = D.A.at(d);
    super(g, 0, 0, 0, Math.atan2(q.tx * s, -q.tz * s), rnd);
    Object.assign(this, { D, s, off, d });
    this.o = this.P(0, 0, 0);
  }
  P(u, v, w) {
    const { D, s, off, d } = this,
      q = D.A.at(d + s * u),
      o = s * (off + w),
      a = D.spot(q.i - 1, o, v),
      b = D.spot(q.i, o, v);
    return [lerp(a[0], b[0], q.k), lerp(a[1], b[1], q.k), lerp(a[2], b[2], q.k)];
  }
}
// what each of them is made of
const PUL = {
  // The Z bridge: cream panels with small arched openings between blue-grey posts, red footpaths, round pillars with heads like hammers
  gadgil: {
    side: 'slots',
    in: 0.24,
    deep: 1.55,
    girders: 3,
    stand: 'hammer',
    paint: [0.1, 0.14, 0.17],
    panel: IVORY,
    body: [0.4, 0.37, 0.3],
    pave: [
      [0.23, 0.07, 0.045],
      [0.19, 0.055, 0.04],
    ],
    lamps: [27, 'both'],
  },
  chavan: {
    side: 'slots',
    in: 0.24,
    deep: 1.7,
    girders: 4,
    stand: 'hammer',
    paint: [0.1, 0.13, 0.18],
    panel: IVORY,
    body: [0.42, 0.38, 0.27],
    pave: [
      [0.3, 0.27, 0.22],
      [0.25, 0.23, 0.19],
    ],
    lamps: [30, 'both'],
    dots: [IN_RED, IN_AMBER], // lamps along its side
    glow: [IN_GREEN, IN_BLUE, IN_AMBER], // its pillars at night
  },
  // Balgandharva: ribbons like waves over arches with fans
  shinde: {
    side: 'waves',
    in: 0.2,
    deep: 1.75,
    girders: 5,
    stand: 'pair',
    paint: [0.05, 0.16, 0.36],
    body: [0.42, 0.4, 0.36],
    pave: [
      [0.36, 0.13, 0.1],
      [0.42, 0.3, 0.1],
    ],
    lamps: [30, 'both'],
    wash: [IN_PINK, [1.5, 0.3, 2.4]],
    under: IN_BLUE,
    glow: [IN_GREEN, IN_CYAN],
  },
  tilak: {
    side: 'pipes',
    in: 0.16,
    deep: 1.35,
    girders: 5,
    stand: 'row',
    paint: [0.035, 0.06, 0.085],
    body: [0.33, 0.31, 0.27],
    pave: [
      [0.26, 0.24, 0.2],
      [0.22, 0.2, 0.17],
    ],
    lamps: [30, 'both'],
  },
  // low, so that the river runs over it after heavy rain
  bhide: {
    side: 'pipes',
    in: 0.14,
    deep: 0.75,
    girders: 0,
    stand: 'wall',
    paint: [0.02, 0.12, 0.13],
    body: [0.3, 0.28, 0.24],
    pave: [
      [0.27, 0.25, 0.21],
      [0.24, 0.22, 0.19],
    ],
    lamps: [30, 'left'],
  },
  // Lakdi Pul: shallow arches of basalt with pale rings, and a black truss that carries the footpaths outside
  sambhaji: {
    side: 'bars',
    in: 0.14,
    arches: {
      pier: 2.5,
      fl: 0.56,
      crown: -1.75,
      ring: 0.62,
      ringed: [0.42, 0.38, 0.3],
      bore: IN_BLUE,
      face: 2.05,
      holes: 1,
    },
    truss: 1,
    paint: [0.3, 0.27, 0.2],
    body: [0.25, 0.24, 0.22],
    pave: [
      [0.3, 0.26, 0.19],
      [0.26, 0.22, 0.17],
    ],
    lamps: [30, 'side'],
  },
  // Shivaji bridge: wide arches of black basalt, and one narrow pointed one between two round towers
  shivaji: {
    side: 'stone',
    in: 0.5,
    arches: {
      pier: 3,
      fl: 0.82,
      crown: -2.1,
      ring: 0.85,
      ringed: [0.22, 0.2, 0.175],
      bore: IN_AMBER,
      face: 0,
      rosettes: 1,
    },
    paint: BLACK,
    body: BASALT,
    pave: [
      [0.24, 0.225, 0.2],
      [0.2, 0.185, 0.165],
    ],
    lamps: [21, 'lantern'],
    gold: 1,
    glow: [IN_RED, IN_WHITE, IN_BLUE, IN_RED, IN_CYAN], // lamps under the ledge of each pillar. Night photos of February 2024: red, white, red, blue; of January: teal, green, blue
  },
};
function pul(g, l, ctx) {
  const L = PUL[l.look],
    D = onDeck(g, l, ctx),
    { A, N, H, spot } = D,
    LEN = A.L,
    spotAt = (d, o, v = 0) => {
      const q = A.at(d),
        a = spot(q.i - 1, o, v),
        b = spot(q.i, o, v);
      return [lerp(a[0], b[0], q.k), lerp(a[1], b[1], q.k), lerp(a[2], b[2], q.k)];
    },
    B = {
      ...D,
      D,
      g,
      l,
      ctx,
      L,
      LEN,
      K: H - l.walk, // the kerb
      IN: H - L.in, // the inside of the parapet
      spotAt,
      // one side of it, off metres from the middle, from its left end as seen from outside; fine: for what is only drawn near the car
      side: (s, off, d = s > 0 ? 0 : LEN) => new Bent(g, D, s, off, d, ctx.rnd),
      fine: (s, off, d = s > 0 ? 0 : LEN) => new Bent(ctx.fine ?? g, D, s, off, d, ctx.rnd),
      u: (s, d) => (s > 0 ? d : LEN - d), // where a place is on such a side
      // the ground there, as seen from the road
      low(d, o) {
        const p = spotAt(d, o);
        return ctx.y(p[0], p[2]) - p[1];
      },
      // a wall in somebody's way, from one place to another, both [metres along, to the right]
      stop(a, b, tag = 'wall') {
        const [p, q] = [spotAt(...a), spotAt(...b)];
        ctx.collide.segment(p[0], p[2], q[0], q[2], tag);
      },
    };
  D.tarmac(B.K, l.mid);
  floor(B);
  for (const s of [-1, 1]) {
    PARAPET[L.side](B, s);
    for (let i = 0; i < N; i++) {
      const [a, b] = [spot(i, s * (B.IN - 0.04)), spot(i + 1, s * (B.IN - 0.04))];
      ctx.collide.segment(a[0], a[2], b[0], b[2], 'rail');
    }
    if (L.truss) truss(B, s);
  }
  if (L.arches) vaults(B);
  else beams(B);
  abutments(B);
  lamps(B);
  if (l.foot) names(B, -1);
  if (l.end) names(B, 1);
}
// footpaths, kerbs in black and white, and a divider that a car can climb
function floor({ l, L, ctx, side, H, IN, K, LEN }) {
  const n = Math.max(1, Math.round(LEN / 1.25)),
    WHITES = [0.5, 0.49, 0.45],
    blocks = (F, w0, w1, v0) => {
      const face = (a, b, c, d, t) => (w0 > w1 ? F.q(b, a, d, c, t) : F.q(a, b, c, d, t));
      for (let i = 0; i < n; i++) {
        const [a, b] = [(LEN * i) / n, (LEN * (i + 1)) / n],
          t = mul((i + (F.s > 0 ? 0 : n + 1)) % 2 ? BLACK : WHITES, 0.8 + 0.35 * ctx.rnd());
        // its face towards the road, and its top
        face([a, v0, w1], [b, v0, w1], [b, KERB_UP, w1], [a, KERB_UP, w1], t);
        face([a, KERB_UP, w1], [b, KERB_UP, w1], [b, KERB_UP, w0], [a, KERB_UP, w0], mul(t, 1.1));
      }
    };
  for (const s of [-1, 1]) {
    const F = side(s, 0),
      m = Math.max(1, Math.round(LEN / 1.1)),
      o0 = K + 0.22,
      half = (o0 + IN) / 2;
    blocks(F, K + 0.22, K, -0.02);
    for (let i = 0; i < m; i++)
      for (const [k, a, b] of [
        [0, o0, half],
        [1, half, H], // under the parapet as well: railings let one look through
      ]) {
        const [u0, u1] = [(LEN * i) / m, (LEN * (i + 1)) / m],
          t = mul(L.pave[(i + k) % 2], 0.85 + 0.3 * ctx.rnd());
        F.q([u0, KERB_UP, b], [u1, KERB_UP, b], [u1, KERB_UP, a], [u0, KERB_UP, a], t);
      }
    if (l.mid) blocks(side(s, 0), 0, l.mid, -0.02);
  }
}
// parapets. One side at a time, s: 1 right, -1 left
const PARAPET = {
  slots({ L, side, fine, H, LEN, l }, s) {
    const F = side(s, H - 0.12),
      S = fine(s, H - 0.12),
      n = Math.max(1, Math.round(LEN / 2.3)),
      v0 = KERB_UP,
      lo = v0 + 0.2,
      hi = v0 + 0.86,
      top = v0 + 0.98,
      e = 0.055;
    for (let i = 0; i < n; i++) {
      const a = (LEN * i) / n + 0.13,
        b = (LEN * (i + 1)) / n - 0.13,
        k = Math.round((b - a) / 0.34),
        gap = 0.17,
        w = (b - a - k * gap) / (k + 1);
      F.bx(a - 0.26, a, -0.45, v0 + 1.16, -0.14, 0.14, L.paint, 'b');
      F.bx(a, b, top - 0.04, top + 0.07, -0.1, 0.1, mul(L.paint, 1.15), 'lr');
      F.bx(a, b, v0 - 0.02, lo, -e, e, L.panel, 'lrb');
      F.bx(a, b, hi, top - 0.04, -e, e, L.panel, 'lrt');
      for (let j = 0; j <= k; j++) {
        const u = a + j * (w + gap),
          t = mul(L.panel, 0.92);
        F.bx(u, u + w, lo, hi, -e, e, L.panel, 'lrtb');
        S.bx(u, u + w, lo, hi, -e, e, mul(L.panel, 0.7), 'fktb');
        if (j === k) continue;
        // the opening ends in small round lobes
        const [x0, x1] = [u + w, u + w + gap];
        for (const [x, d] of [
          [x0, 1],
          [x1, -1],
        ])
          for (const z of [e, -e]) {
            S.q([x, hi - 0.15, z], [x + d * 0.035, hi - 0.11, z], [x + d * 0.035, hi, z], [x, hi, z], t);
            S.tri([x + d * 0.035, hi - 0.065, z], [x + d * 0.075, hi - 0.02, z], [x + d * 0.035, hi, z], t);
          }
      }
    }
    if (l.end && s > 0) F.bx(LEN - 0.13, LEN + 0.13, -0.45, v0 + 1.16, -0.14, 0.14, L.paint, 'b');
  },
  waves({ L, side, fine, H, LEN }, s) {
    const F = side(s, H - 0.1),
      S = fine(s, H - 0.1),
      m = Math.max(1, Math.round(LEN / 2.6)),
      p = LEN / m / 2, // one wave
      v0 = KERB_UP,
      R = 8,
      SKY = [0.12, 0.42, 0.72],
      LEAF = [0.12, 0.55, 0.36],
      SUN = [0.72, 0.46, 0.04],
      ribbon = (u, f, h, w, t) => {
        for (let j = 0; j < R; j++) {
          const [a, b] = [j / R, (j + 1) / R],
            [x, y] = [f(a), f(b)];
          F.q(
            [u + a * p, x - h, w],
            [u + b * p, y - h, w],
            [u + b * p, y + h, w],
            [u + a * p, x + h, w],
            mul(t, 0.8 + 0.25 * Math.sin(a * PI)),
          );
        }
      };
    for (let i = 0; i < m; i++) {
      const a = (LEN * i) / m;
      F.bx(a - 0.045, a + 0.045, -0.3, v0 + 1.62, -0.06, 0.06, BLACK, 'b');
      for (const v of [0.02, 0.84, 1.55]) F.bx(a, a + LEN / m, v0 + v, v0 + v + 0.05, -0.03, 0.03, BLACK, 'lr');
      for (const k of [0, 1]) {
        const u = a + k * p;
        ribbon(u, (x) => v0 + 1.2 + 0.23 * Math.sin(x * 2 * PI), 0.065, 0.035, SKY);
        ribbon(u, (x) => v0 + 1.2 - 0.23 * Math.sin(x * 2 * PI), 0.065, -0.035, LEAF);
        ribbon(u, (x) => v0 + 0.2 + 0.5 * Math.sin(x * PI), 0.085, 0.03, SUN);
        // a fan under each arch
        const at = (x, r) => [u + p / 2 - Math.cos(x * PI) * p * 0.42 * r, v0 + 0.06 + 0.52 * Math.sin(x * PI) * r];
        for (let j = 0; j < 9; j++)
          S.tri(
            [u + p / 2, v0 + 0.06, 0],
            [...at((j + 0.12) / 9, 1), 0],
            [...at((j + 0.88) / 9, 1), 0],
            j % 2 ? [0.03, 0.3, 0.17] : [0.05, 0.42, 0.26],
          );
      }
    }
  },
  pipes({ L, side, run, H, LEN }, s) {
    const F = side(s, H - 0.08),
      n = Math.max(1, Math.round(LEN / 2)),
      o = s * (H - 0.08),
      t = L.paint;
    for (let i = 0; i < n; i++) {
      const u = (LEN * (i + 0.5)) / n;
      F.bx(u - 0.045, u + 0.045, -0.2, KERB_UP + 1.12, -0.045, 0.045, t, 'b');
      F.bx(u - 0.16, u + 0.16, KERB_UP, KERB_UP + 0.16, -0.14, 0.08, i % 2 ? BLACK : [0.5, 0.49, 0.45], 'b');
    }
    for (const v of [0.42, 0.76, 1.08])
      run(
        [
          [o - 0.03, KERB_UP + v],
          [o, KERB_UP + v + 0.04],
          [o + 0.03, KERB_UP + v],
          [o, KERB_UP + v - 0.04],
        ],
        [mul(t, 1.2), mul(t, 1.2), mul(t, 0.7), mul(t, 0.7)],
        true,
      );
  },
  bars({ L, side, fine, H, LEN }, s) {
    const F = side(s, H - 0.07),
      n = Math.max(1, Math.round(LEN / 2.4));
    for (let i = 0; i < n; i++) {
      const [a, b] = [(LEN * i) / n, (LEN * (i + 1)) / n],
        m = Math.round((b - a) / 0.15);
      F.bx(a - 0.04, a + 0.04, -0.2, KERB_UP + 1.16, -0.04, 0.04, L.paint, 'b');
      for (const [v, h] of [
        [0.08, 0.04],
        [1.04, 0.07],
      ])
        F.bx(a, b, KERB_UP + v, KERB_UP + v + h, -0.03, 0.03, L.paint, 'lr');
      for (let j = 1; j < m; j++) {
        const u = lerp(a, b, j / m);
        F.f(u - 0.018, u + 0.018, KERB_UP + 0.1, KERB_UP + 1.06, 0, L.paint);
      }
    }
  },
  // solid, of black stone, over two bands
  stone({ L, side, run, H, IN, LEN }, s) {
    side(s, H).wall(0, LEN, -0.3, 1.02, { t: BASALT, course: 0.44, block: 1.3 });
    const box = (a, b, v0, v1, t) =>
      run(
        [
          [s * a, v0],
          [s * a, v1],
          [s * b, v1],
          [s * b, v0],
        ],
        [mul(t, 0.8), mul(t, 1.25), t, mul(t, 0.5)],
        true,
      );
    run(
      [
        [s * IN, 0.1],
        [s * IN, 1.02],
      ],
      mul(BASALT, 1.1),
    );
    box(IN - 0.06, H + 0.1, 1.02, 1.2, [0.21, 0.19, 0.165]);
    box(H, H + 0.3, -0.62, -0.3, [0.19, 0.17, 0.145]);
    box(H, H + 0.15, -1, -0.8, [0.17, 0.15, 0.13]);
    if (L.gold)
      run(
        [
          [s * (H + 0.31), -0.56],
          [s * (H + 0.31), -0.42],
        ],
        lit(3.4, 1.75, 0.5),
      );
  },
};

// --- what carries them
// Coursed stone in coloured light from a lamp at its top: every block catches it differently, the joints hardly. at(j, v): a point of it, j from 0 to m across, v its height
function downlit(F, at, m, v0, v1, c, { course = 0.4, reach = 2.1 } = {}) {
  const n = Math.max(1, Math.round((v1 - v0) / course)),
    far = (v) => 0.05 + 0.95 * Math.exp(-Math.max(0, v1 - v - 0.7) / reach) * Math.min(1, 0.45 + (v1 - v) / 1.3);
  for (let i = 0; i < n; i++) {
    const [a, b] = [lerp(v0, v1, i / n), lerp(v0, v1, (i + 1) / n)],
      s = i % 2 ? 0.5 : 0;
    for (let j = -s; j < m; j++) {
      const k = 0.28 + 0.62 * F.rnd() ** 1.6,
        [x, y] = [Math.max(0, j), Math.min(m, j + 1)];
      F.q(at(x, a), at(y, a), at(y, b), at(x, b), wash(c, far(a) * k * 0.6), wash(c, far(b) * k));
    }
  }
}
// girders and pillars of concrete
function beams({ g, l, L, ctx, A, H, run, side, spotAt, stop, topAt, LEN }) {
  const C = L.body,
    D = L.deep,
    n = L.girders,
    paths = Array.from({ length: n }, (_, i) => lerp(H - 0.75, -H + 0.75, n > 1 ? i / (n - 1) : 0.5)),
    sec = [
      [H, KERB_UP],
      [H, -0.42],
      ...(n
        ? paths.flatMap((o) => [
            [o + 0.3, -0.58],
            [o + 0.24, -D],
            [o - 0.24, -D],
            [o - 0.3, -0.58],
          ])
        : [
            [H - 0.5, -D],
            [-H + 0.5, -D],
          ]),
      [-H, -0.42],
      [-H, KERB_UP],
    ];
  run(sec, [
    L.paint,
    ...(n ? paths.flatMap(() => [mul(C, 0.5), mul(C, 0.75), mul(C, 0.45), mul(C, 0.75)]) : [mul(C, 0.6), mul(C, 0.45)]),
    mul(C, 0.5),
    L.paint,
  ]);
  for (const s of [-1, 1]) {
    // the outermost girder is what one sees from the bank
    const F = side(s, H - 0.45),
      m = Math.round(LEN / 2);
    if (n) F.f(0, LEN, -D, -0.45, 0, C, mul(C, 1.1));
    if (L.wash)
      for (let i = 0; i < m; i++) {
        const c = mixT(...L.wash, 0.5 + 0.5 * Math.sin((l.s + (s > 0 ? i : m - i) * 2) * 0.045)),
          [a, b] = [(LEN * i) / m, (LEN * (i + 1)) / m];
        F.f(a, b, -D, -0.45, 0.02, wash(c, 0.8), wash(c, 0.36));
        F.f(a, b, -0.4, KERB_UP - 0.08, 0.47, wash(c, 0.42), wash(c, 0.16));
      }
    if (L.under) F.bx(0, LEN, -D - 0.07, -D + 0.01, -0.1, 0.05, wash(L.under, 1.6), 'lrk');
    if (L.dots)
      for (let i = 0; i < m; i++) {
        const u = (LEN * (i + 0.5)) / m,
          k = Math.floor((l.s + (s > 0 ? u : LEN - u)) / 14) % L.dots.length;
        F.bx(u - 0.24, u + 0.24, -0.72, -0.58, 0, 0.07, wash(L.dots[k], 2.6), 'k');
        F.f(u - 0.6, u + 0.6, -D, -0.74, 0.02, wash(L.dots[k], 0.1), wash(L.dots[k], 0.5));
      }
  }
  l.piers.forEach((d, i) => {
    const q = A.at(d),
      y0 = ctx.y(q.x, q.z),
      f = new Fr(g, q.x, y0, q.z, Math.atan2(q.tz, q.tx), ctx.rnd), // u: across the bridge
      h = topAt(q) - y0 - D,
      glow = L.glow?.[(i + Math.round(l.s / 14)) % L.glow.length],
      rows = [-1.6, 0.6, h * 0.4, h * 0.7, h],
      // a round pillar, at night in coloured light from its foot
      round = (u, r, top) => {
        const v = rows.map((k) => (k > 0.6 ? 0.6 + ((k - 0.6) * (top - 0.6)) / (h - 0.6) : k));
        f.lathe(
          u,
          0,
          v.map((k) => [r, k]),
          12,
          glow ? [0.9, 0.62, 0.36, 0.2].map((k) => wash(glow, k)) : [0.5, 0.62, 0.8, 0.95].map((k) => mul(C, k)),
        );
        const p = f.P(u, 0, 0);
        ctx.collide.post(p[0], p[2], r + 0.15, 'pier');
      };
    if (L.stand === 'hammer') {
      const r = 0.72 + H * 0.045,
        e = H - 0.95,
        foot = h - 1.75,
        head = [
          [-r, foot],
          [r, foot],
          [e, h - 0.5],
          [e, h],
          [-e, h],
          [-e, h - 0.5],
        ],
        t = mul(C, 0.85);
      round(0, r, foot);
      for (const w of [0.85, -0.85]) f.at(0, 0, 0, w > 0 ? 0 : PI).poly(head, 0.85, t);
      for (const [a, b, k] of [
        [head[5], head[0], 0.55],
        [head[0], head[1], 0.4],
        [head[1], head[2], 0.55],
        [head[2], head[3], 0.9],
        [head[4], head[5], 0.9],
      ])
        f.q([...a, 0.85], [...a, -0.85], [...b, -0.85], [...b, 0.85], glow ? wash(glow, k * 0.3) : mul(C, k));
    } else if (L.stand === 'pair')
      for (const u of [-H * 0.45, H * 0.45]) {
        round(u, 0.95, h - 0.9);
        f.bx(u - 1.9, u + 1.9, h - 0.9, h, -0.95, 0.95, mul(C, 0.85), '');
      }
    else if (L.stand === 'row') {
      for (const u of [-H * 0.62, 0, H * 0.62]) round(u, 0.62, h - 0.85);
      f.bx(-H + 0.8, H - 0.8, h - 0.85, h, -0.65, 0.65, mul(C, 0.85), '');
    } else {
      f.bx(-H + 0.35, H - 0.35, -1.6, h, -0.3, 0.3, mul(C, 0.55), 'tb', mul(C, 0.85));
      for (const s of [-1, 1]) stop([d + s * 0.35, -H + 0.35], [d + s * 0.35, H - 0.35]);
    }
  });
}
// vaults of stone: the bays from pillar to pillar, with everything that hangs on their faces
function vaults({ l, L, ctx, side, fine, u: along, low, stop, H, LEN }) {
  const a = L.arches,
    off = H - a.face,
    S = L.gold ? BASALT : [0.2, 0.17, 0.13],
    top = -0.3,
    arch = (F, [d0, d1]) => {
      const len = d1 - d0,
        tower = len < 14, // the narrow one, between two towers
        hw = (len - (tower ? 4.6 : a.pier)) / 2,
        at = [0.1, 0.35, 0.65, 0.9].flatMap((k) => [-off, off].map((o) => low(lerp(d0, d1, k), o))),
        q = { u: along(F.s, (d0 + d1) / 2), hw, k: tower ? 'p' : 's', fl: a.fl, s: Math.min(...at) - 0.4 };
      q.sp = a.crown - rise(q);
      return q;
    };
  for (const s of [-1, 1]) {
    const F = side(s, off),
      X = fine(s, off);
    for (const bay of l.bays) {
      const q = arch(F, bay),
        [u0, u1] = [along(s, bay[0]), along(s, bay[1])].sort((x, y) => x - y);
      F.wall(u0, u1, q.s, top, { op: [q], t: S, course: 0.52, block: 1.5 });
      F.band(q, a.ring, 0, 0.07, a.ringed, L.gold ? mul(a.ringed, 0.8) : a.ringed, 9);
      if (a.rosettes && q.k === 's')
        for (const e of [-1, 1]) {
          const u = q.u + e * (q.hw - 1.1);
          eye(F, u, -2.15, 0.62, 0.86, [0.26, 0.235, 0.2], [0.17, 0.15, 0.13]);
          for (let k = 0; k < 6; k++) {
            const t = (k / 6) * 2 * PI + 0.5,
              p = (r, b, w) => [u + Math.cos(t + b) * r, -2.15 + Math.sin(t + b) * r, w];
            X.q(p(0.1, 0, 0.09), p(0.36, -0.36, 0.07), p(0.55, 0, 0.12), p(0.36, 0.36, 0.07), [0.3, 0.27, 0.23]);
          }
        }
    }
    l.piers.forEach((d, i) => {
      const u = along(s, d),
        glow = L.glow?.[(i + Math.round(l.s / 9) + (s > 0 ? 0 : 1)) % L.glow.length],
        deep = Math.min(low(d - 1, s * off), low(d + 1, s * off)) - 0.4,
        near = l.bays.filter((b) => Math.abs(b[0] - d) < 0.2 || Math.abs(b[1] - d) < 0.2);
      // what falls on the bank in front of it
      if (L.gold) ctx.light(...F.P(u, deep + 1.6, 3.4), glow.map((v) => v * 62), 13); // prettier-ignore
      if (L.gold && near.some((b) => b[1] - b[0] < 14)) {
        // a round tower, up to the parapet
        const m = 8;
        downlit(F, (j, v) => [u + 2.35 * Math.sin((j / m - 0.5) * PI), v, 0.2 + 2.35 * Math.cos((j / m - 0.5) * PI)], m, deep, -1.05, glow); // prettier-ignore
        F.lathe(
          u,
          0.2,
          [
            [2.35, -1.05],
            [2.65, -0.85],
            [2.65, -0.55],
            [2.4, -0.45],
            [2.4, 1.02],
            [2.6, 1.02],
            [2.6, 1.24],
            [0.02, 1.24],
          ],
          16,
          [mul(TRIM, 0.6), mul(TRIM, 0.5), mul(TRIM, 0.6), BASALT, mul(TRIM, 0.5), mul(TRIM, 0.6), mul(TRIM, 0.4)],
          false,
          0,
          -PI / 2,
          PI / 2,
        );
        F.lathe(u, 0.2, [[2.68, -0.72], [2.68, -0.6]], 16, lit(3.4, 1.75, 0.5), false, 0, -PI / 2, PI / 2); // prettier-ignore
      } else if (L.gold) {
        // a flat pillar on the wall
        downlit(F, (j, v) => [u - 1.1 + 1.1 * j, v, 0.6], 2, deep, -1.05, glow);
        F.bx(u - 1.1, u + 1.1, deep, -1.05, 0, 0.59, mul(S, 0.9), 'fkb');
        F.bx(u - 1.25, u + 1.25, -1.05, 1.24, -0.45, 0.72, mul(BASALT, 1.15), 'b');
        F.bx(u - 1.32, u + 1.32, 1.12, 1.3, -0.5, 0.78, mul(TRIM, 0.6), '');
      } else {
        const v = a.crown - ((14.2 - a.pier) / 2) * a.fl,
          w = a.pier / 2;
        F.bx(u - w - 0.12, u + w + 0.12, v - 0.4, v, -0.2, 0.62, a.ringed, '');
        F.wall(u - w, u + w, deep, v - 0.4, { w: 0.5, t: mul(S, 0.85), course: 0.42, block: 0.9 });
        F.bx(u - w, u + w, deep, v - 0.4, 0, 0.49, mul(S, 0.7), 'fkbt');
        eye(F, u, v + 1.35, 0.62, 0.9, a.ringed, DARK);
      }
    });
  }
  // the undersides, from one face to the other, in the light of lamps on the pillars
  const F = side(1, off),
    W = 2 * off;
  for (const bay of l.bays) {
    const q = arch(F, bay),
      off1 = L.gold && q.k === 's' && Math.round((l.s + bay[0]) / 9) % 4 === 1, // in every photo the lamps of some arches are out
      c = q.k === 'p' ? [1.35, 0.9, 2.3] : a.bore,
      p = arc(q, 0, 9),
      jamb = (e) => [
        [q.u + e * q.hw, q.s],
        [q.u + e * q.hw, lerp(q.s, q.sp, 0.5)],
      ],
      line = [...jamb(-1), ...p, ...jamb(1).reverse()],
      light = (v, mid) => (mid ? 0.16 : 0.44) * Math.max(0.3, 1 - Math.abs(v - q.sp - 0.6) / 7);
    for (let i = 0; i + 1 < line.length; i++)
      for (const [w0, w1, mid] of [
        [0, 1.6, 0],
        [1.6, W - 1.6, 1],
        [W - 1.6, W, 0],
      ])
        F.q(
          [...line[i + 1], -w0],
          [...line[i], -w0],
          [...line[i], -w1],
          [...line[i + 1], -w1],
          wash(c, light(line[i][1], mid) * (i % 2 ? 0.94 : 1.04) * (off1 ? 0.08 : L.gold ? 0.62 : 1)),
        );
  }
  // pillars that one can run into
  for (const d of l.piers) {
    const w = a.pier / 2;
    for (const e of [-1, 1]) {
      stop([d + e * w, -off - 0.5], [d + e * w, off + 0.5]);
      stop([d - w, e * (off + 0.5)], [d + w, e * (off + 0.5)]);
    }
  }
}
// a round stone ring with a hollow
function eye(F, u, v, r0, r1, t, hole, n = 14) {
  const at = (r, i, w) => [u + Math.cos((i / n) * 2 * PI) * r, v + Math.sin((i / n) * 2 * PI) * r, w];
  for (let i = 0; i < n; i++) {
    F.q(at(r0, i, 0.09), at(r1, i, 0.09), at(r1, i + 1, 0.09), at(r0, i + 1, 0.09), mul(t, i % 2 ? 1 : 0.88));
    F.q(at(r1, i, 0.09), at(r1, i, 0), at(r1, i + 1, 0), at(r1, i + 1, 0.09), mul(t, 0.7));
    F.tri([u, v, 0.03], at(r0, i, 0.03), at(r0, i + 1, 0.03), hole);
  }
}
// the black steel that carries the footpaths of Lakdi Pul, and the coloured lamps behind it
function truss({ g, l, L, D, ctx, side, fine, run, low, u: along, H, LEN }, s) {
  const o = H - 0.2,
    F = side(s, o),
    E = new Bent(ctx.show ?? g, D, s, o, s > 0 ? 0 : LEN, ctx.rnd),
    X = fine(s, o),
    IRON = [0.028, 0.029, 0.033],
    n = Math.max(2, Math.round(LEN / 1.25)),
    [v0, v1] = [-1.62, -0.5],
    back = L.arches.face - 0.2; // to the stone
  run(
    [
      [s * H, KERB_UP],
      [s * H, -0.22],
      [s * (H - L.arches.face - 0.1), -0.3],
    ],
    [L.paint, mul(L.body, 0.45)],
  );
  F.bx(0, LEN, v1, v1 + 0.13, -0.07, 0.07, IRON, 'lr');
  F.bx(0, LEN, v0, v0 + 0.13, -0.07, 0.07, IRON, 'lr');
  for (let i = 0; i < n; i++) {
    const [a, b] = [(LEN * i) / n, (LEN * (i + 1)) / n],
      m = (a + b) / 2,
      far = ((l.s + (s > 0 ? m : LEN - m)) / 90) % 2,
      at = far > 1 ? 2 - far : far;
    F.bar([a, v0 + 0.13], [m, v1], 0.085, -0.03, 0.03, IRON, false);
    F.bar([m, v1], [b, v0 + 0.13], 0.085, -0.03, 0.03, IRON, false);
    if (i % 2) X.bx(m - 0.04, m + 0.04, v1 - 0.03, v1 + 0.05, -back, 0, IRON, 'b');
    // a lamp on the stone behind, and the fan of light above and below it
    const k = 0.8 + 0.4 * F.rnd();
    E.f(m - 0.09, m + 0.09, -0.62, -0.5, -back + 0.12, play(5, 1, at));
    E.q([m - 0.5, -1.55, 0.04 - back], [m + 0.5, -1.55, 0.04 - back], [m + 0.14, -0.62, 0.04 - back], [m - 0.14, -0.62, 0.04 - back], play(0.2 * k, 1, at), play(1.9 * k, 1, at)); // prettier-ignore
  }
  // sloping struts from the pillars
  for (const d of l.piers) {
    const u = along(s, d);
    for (const e of [-0.75, 0.75])
      F.tube(
        [
          [u + e * 0.4, -3.6, -back, 0.09],
          [u + e, v0 + 0.06, 0, 0.09],
        ],
        4,
        IRON,
      );
    F.bx(u - 0.11, u + 0.11, -3.7, v1, -back - 0.02, -back + 0.16, IRON, 'kb');
  }
}
// Where a bridge still stands on earth: walls of stone on both sides, and the end of the earth under its first span
function abutments({ l, L, ctx, side, u: along, low, stop, H, LEN, spotAt, g, A, topAt }) {
  const a = L.arches,
    off = H - (a?.face ?? 0),
    t = L.gold ? BASALT : [0.2, 0.175, 0.145],
    first = l.bays[0]?.[0] ?? LEN,
    last = l.bays.at(-1)?.[1] ?? LEN,
    fit = (v) => Math.max(0, Math.min(LEN, v)),
    solid = a
      ? [
          [0, first],
          [last, LEN],
        ]
      : [
          [0, fit(l.ends[0])],
          [fit(l.ends[1]), LEN],
        ],
    shut = [
      [0, Math.max(fit(l.open[0]), a && l.foot ? first : 0)],
      [Math.min(fit(l.open[1]), a && l.end ? last : LEN), LEN],
    ];
  for (const [i, [d0, d1]] of solid.entries()) {
    if (d1 - d0 < 0.3) continue;
    const n = Math.max(1, Math.round((d1 - d0) / 4));
    for (const s of [-1, 1])
      for (let k = 0; k < n; k++) {
        const [b, c] = [lerp(d0, d1, k / n), lerp(d0, d1, (k + 1) / n)],
          deep = Math.min(low(b, s * off), low(c, s * off)) - 0.4,
          [u0, u1] = [along(s, b), along(s, c)].sort((x, y) => x - y);
        if (deep < -0.45)
          side(s, off).wall(u0, u1, -0.3 - 0.46 * Math.ceil((-0.3 - deep) / 0.46), -0.3, {
            t,
            course: 0.46,
            block: 1.35,
          });
        if (a) stop([b, s * off], [c, s * off]);
      }
    if (a) continue;
    const d = i ? d0 : d1;
    if (d <= 0 || d >= LEN) continue;
    const q = A.at(d),
      y = ctx.y(q.x, q.z),
      f = new Fr(g, q.x, topAt(q), q.z, Math.atan2(q.tz, q.tx) + (i ? PI : 0), ctx.rnd);
    f.wall(-H + 0.1, H - 0.1, y - topAt(q) - 1.4, -0.4, { t, course: 0.46, block: 1.35 });
  }
  for (const [i, [d0, d1]] of shut.entries()) {
    if (d1 - d0 < 0.3) continue;
    const n = Math.max(1, Math.round((d1 - d0) / 4));
    if (!a)
      for (const s of [-1, 1])
        for (let k = 0; k < n; k++) stop([lerp(d0, d1, k / n), s * H], [lerp(d0, d1, (k + 1) / n), s * H]);
    const d = i ? d0 : d1;
    if (d > 0 && d < LEN) stop([d, -H], [d, H]);
  }
}
function lamps({ g, l, L, ctx, A, H, IN, LEN, topAt }) {
  const [pitch, kind] = L.lamps;
  for (let i = Math.ceil((l.s - pitch / 2) / pitch); ; i++) {
    const d = pitch * (i + 0.5) - l.s;
    if (d >= LEN) break;
    const q = A.at(d),
      at = (o) => [q.x - q.tz * o, topAt(q, o), q.z + q.tx * o];
    if (kind === 'lantern') {
      for (const s of [-1, 1]) {
        const f = new Fr(g, ...at(s * (H - 0.22)), Math.atan2(q.tx * s, -q.tz * s), ctx.rnd);
        f.lathe(0, 0, [[0.16, 1.2], [0.16, 1.36], [0.07, 1.42], [0.05, 3.5], [0.13, 3.56]], 6, BLACK); // prettier-ignore
        f.lathe(0, 0, [[0.12, 3.56], [0.21, 3.95]], 6, lit(8, 6.4, 4.2)); // prettier-ignore
        f.lathe(0, 0, [[0.27, 3.95], [0.05, 4.2], [0.02, 4.34]], 6, BLACK); // prettier-ignore
        ctx.light(...f.P(0, 3.7, -0.8), [230, 170, 100], 17);
      }
      continue;
    }
    const both = kind === 'both' && l.mid,
      s = kind === 'left' ? -1 : i % 2 ? 1 : -1,
      p = at(both ? 0 : s * (IN - 0.28)),
      arm = (e) => ctx.lamp(p[0], p[1] + KERB_UP, p[2], q.tz * e, -q.tx * e, both ? 1.7 : 1.5, both ? 8.4 : 7.4);
    if (both) arm(-1);
    arm(both ? 1 : s);
    ctx.collide.post(p[0], p[2], 0.2, 'rail');
  }
}
// The name at the foot, on the left of those who arrive, and across from it what else there is to say. e: -1 where the line begins, 1 where it ends
function names({ g, l, L, ctx, A, H, LEN }, e) {
  const q = A.at(e < 0 ? 0 : LEN),
    at = (o, d) => {
      const x = q.x - q.tz * o + q.tx * d,
        z = q.z + q.tx * o + q.tz * d;
      return new Fr(g, x, ctx.y(x, z) + KERB_UP, z, Math.atan2(q.tz * e, q.tx * e), ctx.rnd);
    },
    F = at(e * (H + (L.arches ? 1.15 : 1.5)), -e * 1.2),
    key = `pul_${l.look}`,
    legs = (f, w) => {
      for (const u of [-w, w]) postAt(f, ctx, u, 0, 0.16);
    };
  if (L.arches) {
    // a stone with a marble plate
    F.poly(
      [
        [-1.05, -0.2],
        [1.05, -0.2],
        [1.12, 1.75],
        [0, 2.05],
        [-1.12, 1.75],
      ],
      0.2,
      [0.52, 0.45, 0.3],
    );
    F.at(0, 0, 0, PI).poly([[-1.05, -0.2], [1.05, -0.2], [1.12, 1.75], [0, 2.05], [-1.12, 1.75]], 0.2, [0.4, 0.35, 0.24]); // prettier-ignore
    for (const s of [-1, 1]) F.q([s * 1.05, -0.2, 0.2], [s * 1.05, -0.2, -0.2], [s * 1.12, 1.75, -0.2], [s * 1.12, 1.75, 0.2], [0.42, 0.37, 0.25]); // prettier-ignore
    for (const s of [-1, 1]) F.q([s * 1.12, 1.75, 0.2], [s * 1.12, 1.75, -0.2], [0, 2.05, -0.2], [0, 2.05, 0.2], [0.55, 0.48, 0.33]); // prettier-ignore
    F.bx(-0.92, 0.92, 0.35, 1.6, 0.2, 0.24, [0.16, 0.02, 0.025], 'kb');
    F.f(-0.82, 0.82, 0.44, 1.51, 0.25, lit(0.62, 0.58, 0.5));
    F.txt(key, 0, 1.12, 0.27, 0.27, BLACK, { fit: 1.5 });
    F.txt(`${key}2`, 0, 0.78, 0.27, 0.17, BLACK, { fit: 1.45 });
    wallOf(F, ctx, -1.05, 0.2, 1.05, 0.2);
    wallOf(F, ctx, -1.05, -0.2, 1.05, -0.2);
  } else {
    // black with yellow letters in a rusty frame
    for (const s of [-1, 1]) F.bx(s * 1.3 - 0.045, s * 1.3 + 0.045, -0.2, 2.1, -0.045, 0.045, RUSTY, 'b');
    F.bx(-1.3, 1.3, 1.2, 2.05, -0.03, 0.03, RUSTY, '');
    F.f(-1.22, 1.22, 1.28, 1.97, 0.035, [0.012, 0.013, 0.02]);
    F.txt(key, 0, 1.53, 0.045, 0.42, lit(1.5, 1, 0.12), { fit: 2.25 });
    legs(F, 1.3);
  }
  // a notice of the kind that this city is known for
  if (!letters(`${key}n1`)) return;
  const N = at(-e * (H + 1.3), -e * 1.2);
  for (const s of [-1, 1]) N.bx(s * 0.85 - 0.035, s * 0.85 + 0.035, -0.2, 1.95, -0.035, 0.035, [0.05, 0.12, 0.3], 'b');
  N.bx(-0.95, 0.95, 1.05, 1.95, -0.025, 0.025, [0.05, 0.12, 0.3], '');
  N.f(-0.9, 0.9, 1.1, 1.9, 0.03, lit(0.95, 0.72, 0.1));
  N.txt(`${key}n1`, 0, 1.59, 0.04, 0.24, BLACK, { fit: 1.65 });
  N.txt(`${key}n2`, 0, 1.24, 0.04, 0.24, BLACK, { fit: 1.65 });
  legs(N, 0.85);
}

// ===== the footbridge by Sambhaji Udyan station, shaped like a tanpura: a leaning mast with strings, and a gourd of steel hoops round its foot =====
// l.p: its middle line from the Peth side, l.half: half its width, l.up: height of the deck over the river, l.at: metres along where the mast stands, l.piers: its other pillars
function tanpura(g, l, ctx) {
  const line = along(pairs(l.p)),
    n = Math.round(line.L / 4),
    P = range(n + 1, (i) => line.at((line.L * i) / n)),
    foot = (q) => ctx.y(q.x, q.z) + 0.16,
    ease = (t) => {
      t = Math.max(0, Math.min(1, t));
      return t * t * (3 - 2 * t);
    },
    top = P.map((_, i) => {
      const d = (line.L * i) / n;
      return d < line.L / 2 ? lerp(foot(P[0]), l.up, ease(d / 32)) : lerp(foot(P[n]), l.up, ease((line.L - d) / 28));
    }),
    H = l.half,
    D = onDeck(g, { ...l, p: P.flatMap((q) => [q.x, q.z]), top, n }, ctx),
    { A, run, topAt, spot } = D,
    side = (s, off, d = s > 0 ? 0 : A.L) => new Bent(g, D, s, off, d, ctx.rnd),
    CON = [0.46, 0.45, 0.42],
    STRING = [0.5, 0.3, 0.17], // copper, with only a hint of the colour
    // One colour at a time for mast, hoops and the edge of the deck. It starts at the mast and runs outwards
    E = ctx.show ?? g,
    from = (d) => 0.1 + Math.abs(d - l.at) / 150,
    // a cross-section along the deck in that light
    glowRun = (sec, k) => {
      for (let i = 0; i < n; i++)
        for (let j = 0; j + 1 < sec.length; j++) {
          const [a, b] = [i, i + 1].map((q) => play(k[j], 0, from((A.L * q) / n)));
          world(E, ctx).q(spot(i, ...sec[j]), spot(i, ...sec[j + 1]), spot(i + 1, ...sec[j + 1]), spot(i + 1, ...sec[j]), a, b); // prettier-ignore
        }
    };
  // the deck: tiles with a yellow line to follow, a smooth edge in blue light
  const m = Math.round(A.L / 1.2);
  for (const s of [-1, 1]) {
    const F = side(s, 0);
    for (let i = 0; i < m; i++) {
      const [a, b] = [(A.L * i) / m, (A.L * (i + 1)) / m];
      for (const [w0, w1, k] of [
        [0.2, H / 2, 0],
        [H / 2, H - 0.12, 1],
      ])
        F.q([a, 0, w1], [b, 0, w1], [b, 0, w0], [a, 0, w0], mul((i + k) % 2 ? [0.2, 0.085, 0.055] : [0.27, 0.22, 0.17], 0.85 + 0.3 * ctx.rnd())); // prettier-ignore
      F.q([a, 0, 0.2], [b, 0, 0.2], [b, 0, 0], [a, 0, 0], mul([0.55, 0.36, 0.05], 0.85 + 0.2 * ctx.rnd()));
    }
  }
  run(
    [
      [H - 0.12, 0],
      [H, 0.1],
      [H + 0.3, -0.2],
      [H + 0.1, -0.62],
      [H - 1.6, -0.95],
      [-H + 1.6, -0.95],
      [-H - 0.1, -0.62],
      [-H - 0.3, -0.2],
      [-H, 0.1],
      [-H + 0.12, 0],
    ],
    [CON, ...range(3, () => mul(CON, 0.4)), mul(CON, 0.4), ...range(3, () => mul(CON, 0.4)), CON],
  );
  for (const s of [-1, 1]) glowRun([[s * (H + 0.02), 0.11], [s * (H + 0.32), -0.2], [s * (H + 0.12), -0.64], [s * (H - 1.6), -0.97]], [1.3, 0.95, 0.28]); // prettier-ignore
  for (const s of [-1, 1]) {
    const F = side(s, H - 0.05),
      k = Math.round(A.L / 1.9);
    glowRun([[s * (H + 0.34), -0.24], [s * (H + 0.34), -0.16]], [4.6]); // prettier-ignore
    // silver railing
    for (const v of [0.35, 0.6, 0.85, 1.14])
      run(
        [
          [s * (H - 0.05) - 0.022, v],
          [s * (H - 0.05), v + 0.03],
          [s * (H - 0.05) + 0.022, v],
        ],
        [0.5, 0.51, 0.53],
      );
    for (let i = 0; i <= k; i++) {
      const u = (A.L * i) / k;
      F.bx(u - 0.025, u + 0.025, 0, 1.16, -0.03, 0.03, [0.42, 0.43, 0.45], 'tb');
    }
    // slim black posts with a tube of light
    for (let d = s > 0 ? 6 : 10; d < A.L - 3; d += 8) {
      const q = A.at(d),
        o = s * (H - 0.3),
        f = new Fr(g, q.x - q.tz * o, topAt(q), q.z + q.tx * o, 0, ctx.rnd);
      f.lathe(0, 0, [[0.05, 0], [0.045, 1.5]], 5, BLACK); // prettier-ignore
      f.lathe(0, 0, [[0.055, 1.5], [0.055, 2.75], [0.01, 2.78]], 6, lit(9, 6.6, 3.7)); // prettier-ignore
      if (Math.round(d / 8) % 3 === 1) ctx.light(...f.P(0, 2.2, 0), [240, 165, 90], 15);
    }
  }
  // the mast stands with one leg on each side of the deck and leans back to the Peths
  const q = A.at(l.at),
    F = new Fr(g, q.x, topAt(q), q.z, Math.atan2(q.tz, q.tx), ctx.rnd), // u: across, w: along the line
    Q = new Fr(E, q.x, topAt(q), q.z, Math.atan2(q.tz, q.tx), ctx.rnd),
    G = ctx.y(q.x, q.z) - F.o[1] - 0.8,
    lean = (v) => -0.364 * v,
    JOIN = 16,
    TOP = l.top ?? 38,
    beam = (a, b, t, t2) => {
      const c = ([u, v, w, x, y]) => [
          [u - x, v, w + y],
          [u + x, v, w + y],
          [u + x, v, w - y],
          [u - x, v, w - y],
        ],
        [p, r] = [c(a), c(b)];
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4,
          k = [1, 0.62, 0.85, 0.62][i];
        Q.q(p[i], p[j], r[j], r[i], play(2.3 * t * k, 0, a[1] / 60), play(2.3 * t2 * k, 0, b[1] / 60));
      }
    },
    glowing = (v) => 0.42 + 0.5 * Math.exp(-Math.max(0, v) / 9);
  for (const s of [-1, 1]) {
    const at = (v) => {
      const k = (v - G) / (JOIN - G);
      return [s * lerp(H + 2.1, 0.62, k), v, lean(v), lerp(0.85, 0.62, k), lerp(1.35, 1.1, k)];
    };
    const v = [G, 0, 4, 8, 12, JOIN];
    for (let i = 0; i + 1 < v.length; i++) beam(at(v[i]), at(v[i + 1]), i ? glowing(v[i]) : 0.3, glowing(v[i + 1]));
    const p = F.P(s * (H + 1.9), 0, lean(G));
    ctx.collide.post(p[0], p[2], 1.5, 'pier');
  }
  for (let i = 0; i < 6; i++) {
    const at = (k) => [
        0,
        lerp(JOIN - 1.5, TOP, k),
        lean(lerp(JOIN - 1.5, TOP, k)),
        lerp(1.24, 0.8, k),
        lerp(1.12, 0.78, k),
      ],
      [a, b] = [at(i / 6), at((i + 1) / 6)];
    beam(a, b, glowing(a[1]), glowing(b[1]));
    // the dark slots in which the strings end
    if (i) for (const e of [-1, 1]) F.bx(-0.42, 0.42, a[1] - 0.14, a[1] + 0.14, a[2] + e * (a[4] + 0.02) - 0.02, a[2] + e * (a[4] + 0.02) + 0.02, DARK, ''); // prettier-ignore
  }
  F.bx(-0.8, 0.8, TOP, TOP + 0.05, lean(TOP) - 0.78, lean(TOP) + 0.78, mul(CON, 0.6), 'b');
  for (const [u, w] of [[-0.75, -0.7], [0.75, -0.7], [-0.75, 0.7], [0.75, 0.7]]) Q.bx(u - 0.03, u + 0.03, TOP, TOP + 1.1, lean(TOP) + w - 0.03, lean(TOP) + w + 0.03, play(1.1, 0, 0.6), 'b'); // prettier-ignore
  for (const v of [0.6, 1.1]) for (const w of [-0.7, 0.7]) Q.bx(-0.78, 0.78, TOP + v - 0.03, TOP + v + 0.03, lean(TOP) + w - 0.03, lean(TOP) + w + 0.03, play(1.1, 0, 0.6), ''); // prettier-ignore
  F.spark(0, TOP + 1.5, lean(TOP), 0.14, lit(12, 0.6, 0.3));
  // strings: seven on each side to the station, three back
  for (const s of [-1, 1])
    for (const [count, dir, first, step] of [
      [7, 1, 17, 9.6],
      [3, -1, 16, 11],
    ])
      for (let i = 0; i < count; i++) {
        const d = l.at + dir * (first + step * i),
          [x, y, z] = ((e) => [e.x - e.tz * s * (H + 0.05), topAt(e) + 0.05, e.z + e.tx * s * (H + 0.05)])(A.at(d)),
          v = lerp(20.5, TOP - 1.4, count > 3 ? i / 6 : (i + 1.5) / 3.6),
          a = F.P(s * 0.45, v, lean(v) + dir * 0.9),
          at = (k) => [lerp(x, a[0], k), lerp(y, a[1], k), lerp(z, a[2], k)],
          k = 3.4 / Math.hypot(a[0] - x, a[1] - y, a[2] - z);
        world(E, ctx).tube([[...at(0), 0.15], [...at(k), 0.12]], 6, play(1.9, 0, from(d))); // prettier-ignore
        D.W.tube([[...at(k), 0.05], [...at(0.5), 0.05]], 4, wash(STRING, 0.5)); // prettier-ignore
        D.W.tube([[...at(0.5), 0.05], [...at(1), 0.05]], 4, wash(STRING, 0.8)); // prettier-ignore
      }
  // the gourd
  const HOOPS = 6,
    M = 24,
    hoop = (j) => {
      const e = (j - (HOOPS - 1) / 2) / (HOOPS / 2), // -1 to 1
        W = 9.2 * Math.sqrt(1 - 0.62 * e * e),
        T = 14.6 - 2.6 * Math.abs(e),
        B = 3.9 * Math.sqrt(1 - 0.55 * e * e),
        w0 = e * 7.2;
      return range(M + 1, (i) => {
        const t = (i / M) * 2 * PI,
          c = Math.cos(t),
          up = Math.max(0, c),
          v = c > 0 ? T * c ** 1.25 : B * c;
        return [
          W * Math.sin(t) * (1 - 0.3 * up * up),
          v,
          lerp(w0 + lean(2), lean(T) * 0.96, (Math.max(0, v) / T) ** 1.4),
        ];
      });
    },
    all = range(HOOPS, hoop);
  all.forEach((p, j) => {
    Q.tube(p.map((q) => [...q, 0.17]), 5, play(0.95, 0, 0.1 + j / 40)); // prettier-ignore
    Q.tube(p.map(([u, v, w]) => [u * 1.018, v * 1.018, w + 0.2, 0.05]), 3, play(5.2, 0, 0.1 + j / 40)); // prettier-ignore
    if (j + 1 === HOOPS) return;
    const r = all[j + 1];
    for (let i = 1; i < M; i++) Q.tube([[...p[i], 0.06], [...r[i % 2 ? i + 1 : i], 0.06]], 3, play(0.45, 0, 0.1 + j / 40)); // prettier-ignore
  });
  // the light on the ground cannot change its colour, so it is what all of them have in common
  for (const w of [9, -9]) ctx.light(...F.P(0, 5, w), [92, 70, 120], 30);
  // its other pillars, and what keeps cars out where it comes down
  for (const d of l.piers) {
    const e = A.at(d),
      y = ctx.y(e.x, e.z),
      f = new Fr(g, e.x, y, e.z, Math.atan2(e.tz, e.tx), ctx.rnd),
      h = topAt(e) - y - 0.95;
    if (h < 0.8) continue;
    f.bx(-1.9, 1.9, h - 0.55, h, -0.55, 0.55, mul(CON, 0.8), '');
    new Fr(E, e.x, y, e.z, Math.atan2(e.tz, e.tx), ctx.rnd).lathe(0, 0, [[0.7, -1.6], [0.7, 0.8], [0.66, h - 0.55]], 12, [play(1.15, 0, from(d)), play(0.55, 0, from(d))]); // prettier-ignore
    ctx.collide.post(e.x, e.z, 0.9, 'pier');
  }
  for (let i = 0; i < n; i++)
    for (const s of [-1, 1]) {
      const [a, b] = [spot(i, s * (H + 0.1)), spot(i + 1, s * (H + 0.1))],
        high = Math.min(a[1] - ctx.y(a[0], a[2]), b[1] - ctx.y(b[0], b[2]));
      if (high > 3.2) continue;
      ctx.collide.segment(a[0], a[2], b[0], b[2], 'wall');
      if (high > 0.2) D.W.q([a[0], ctx.y(a[0], a[2]) - 0.3, a[2]], [b[0], ctx.y(b[0], b[2]) - 0.3, b[2]], [b[0], b[1] - 0.4, b[2]], [a[0], a[1] - 0.4, a[2]], mul(BASALT, 1.2), mul(BASALT, 1.6)); // prettier-ignore
    }
  for (const i of [0, n]) {
    for (const o of [-2.4, -0.8, 0.8, 2.4]) {
      const [x, y, z] = spot(i, o);
      new Fr(g, x, y, z, 0, ctx.rnd).lathe(0, 0, [[0.09, -0.3], [0.09, 0.75], [0.02, 0.82]], 7, [0.5, 0.51, 0.53]); // prettier-ignore
    }
    const [a, b] = [spot(i, -H), spot(i, H)];
    ctx.collide.segment(a[0], a[2], b[0], b[2], 'wall');
  }
  // people who came to look at it, most of them by the railing
  for (let i = 0; i < 18; i++) {
    const d = 24 + ((A.L - 48) * (i + 0.7 * ctx.rnd())) / 18,
      s = ctx.rnd() < 0.5 ? -1 : 1,
      e = A.at(d),
      by = ctx.rnd() < 0.65,
      o = s * (by ? H - 0.42 : ctx.rnd() * (H - 1)),
      out = Math.atan2(e.tx * s, -e.tz * s);
    ctx.prop(`person${1 + Math.floor(ctx.rnd() * 5)}`, e.x - e.tz * o, e.z + e.tx * o, by ? out : Math.atan2(e.tz * s, e.tx * s), 1, ctx.rnd(), topAt(e) + 0.02); // prettier-ignore
  }
}
// ===== Shivdarshan, the Art Deco house on the wedge between FC Road and JM Road: a front that curves inwards, thin slabs with pointed corners, ribbed balconies =====
// Measured from four photos together, to a few pixels: the front is 6.6 m from corner to corner, the flanks spread by 26 degrees each, as the two roads do.
// Origin: the middle between the two front corners. a runs along a flank from its front corner, o outwards from it
function shivdarshan(g, l, ctx) {
  const F = frame(g, l, ctx),
    CR = [0.64, 0.61, 0.53],
    TEAL = [0.125, 0.25, 0.23],
    EDGE = mul(TEAL, 0.55),
    RUST = [0.13, 0.065, 0.03],
    [HW, SAG, SPREAD] = [3.28, 0.85, 0.45],
    [SIDE, OUT, BACK, REAR, STEP] = [2.46, 1.42, 4.43, 12.08, 0.77], // where the balcony begins, how far it stands out, where it ends; the end of the flank, and how far that part stands out
    WALL0 = 3.55, // the part behind the balcony begins here
    [V0, V1, S1, V2, S2, TOP] = [2.9, 5.25, 7.16, 9.04, 10.97, 12.75], // canopy, sill, slab, sill, slab, edge of the roof
    [sn, cs] = [Math.sin(SPREAD), Math.cos(SPREAD)],
    pl = (s, a, o) => [s * (HW + sn * a + cs * o), sn * o - cs * a],
    cw = (u, sag = SAG) => -sag * (1 - (u / HW) ** 2),
    // a line round the front from the left flank to the right one: along the flanks [a, o] from the front corner backwards, between them the curve
    round = (flank, tip = [0, 0], sag = SAG, n = 14) => {
      const [tu, tw] = [HW + tip[0], tip[1]];
      return [
        ...flank.map(([a, o]) => pl(-1, a, o)).reverse(),
        ...range(n + 1, (i) => [lerp(-tu, tu, i / n), tw + cw(lerp(-HW, HW, i / n), sag)]),
        ...flank.map(([a, o]) => pl(1, a, o)),
      ];
    },
    at = (line, v) => line.map(([u, w]) => [u, v, w]),
    skin = (line, sec, t) => F.sweep(at(line, 0), sec, t),
    // what lies flat between two lines with as many points; down: seen from below
    flat = (A, B, va, vb, t, down) => {
      for (let i = 0; i + 1 < A.length; i++) {
        const [a, b, c, d] = [A[i], A[i + 1], B[i + 1], B[i]].map(([u, w], k) => [u, k < 2 ? va : vb, w]);
        if (down) F.q(d, c, b, a, t);
        else F.q(a, b, c, d, t);
      }
    },
    band = (v, h = 0.17, d = 0.07) => [
      [-0.16, v + h],
      [d, v + h],
      [d, v],
      [0, v],
    ],
    // a stretch of wall with joints cut into it
    grooved = (v0, v1, n) => [
      [0, v1],
      ...range(n, (i) => {
        const v = lerp(v1, v0, (i + 1) / (n + 1));
        return [
          [0, v + 0.025],
          [-0.03, v],
          [0, v - 0.025],
        ];
      }).flat(),
      [0, v0],
    ],
    groovedT = (n) => [CR, ...range(n, () => [mul(CR, 0.3), mul(CR, 0.45), CR]).flat()],
    // half round ribs, one above the other
    ribs = (v0, v1, n) =>
      range(n, (i) => {
        const [a, b] = [lerp(v1, v0, i / n), lerp(v1, v0, (i + 1) / n)];
        return [
          [0, a],
          [0.07, lerp(a, b, 0.25)],
          [0.07, lerp(a, b, 0.75)],
        ];
      })
        .flat()
        .concat([[0, v0]]),
    ribsT = (n) => range(n, () => [mul(CR, 1.08), CR, mul(CR, 0.42)]).flat();

  // --- the front and the fore part of the flanks
  const wall = round([[SIDE, 0]]),
    slab = round([[SIDE, 0.87]], [0.45, 1.07], 0.95),
    canopy = round([[SIDE, 1.15]], [0.72, 1.4], 0.95);
  for (const [a, b] of [
    [V0 - 0.35, V1],
    [S1, V2],
    [S2, TOP],
  ])
    skin(wall, [[0, b], [0, a]], CR); // prettier-ignore
  for (const [v0, v1] of [
    [V1, S1],
    [V2, S2],
  ]) {
    // piers with their joints, at both corners
    const n = 4;
    for (const s of [-1, 1]) {
      const line = [pl(s, SIDE, 0), [s * HW, 0], ...[0.9, 0.8].map((k) => [s * k * HW, cw(k * HW)])];
      F.sweep(at(s < 0 ? line : line.reverse(), 0), grooved(v0, v1, n), groovedT(n));
    }
    // behind windows and panel the wall steps back a little
    const mid = range(9, (i) => {
      const u = lerp(-0.86, 0.86, i / 8) * HW;
      return [u, cw(u) - 0.16];
    });
    for (const s of [-1, 1]) {
      const [u, w] = [s * 0.8 * HW, cw(0.8 * HW)];
      F.q(...((c) => (s > 0 ? c : c.reverse()))([[u, v0, w], [u, v1, w], [u, v1, w - 0.4], [u, v0, w - 0.4]]), mul(CR, 0.8)); // prettier-ignore
    }
    F.sweep(at(mid, 0), [[0, v1], [0, v0]], CR); // prettier-ignore
  }
  for (const v of [V1, V2]) skin(wall, band(v), TEAL);
  skin(wall, band(TOP, 0.2, 0.08), TEAL);
  for (const v of [S1, S2]) {
    // the edge of a slab: two thin teal lines, one above the other
    skin(
      slab,
      [
        [-0.05, v + 0.03],
        [0, v + 0.03],
        [0, v - 0.05],
        [-0.03, v - 0.06],
        [-0.03, v - 0.09],
        [-0.01, v - 0.1],
        [-0.01, v - 0.2],
      ],
      [TEAL, TEAL, EDGE, EDGE, EDGE, mul(TEAL, 0.85)],
    );
    flat(slab, wall, v - 0.2, v - 0.3, mul(CR, 0.95), true);
    flat(slab, wall, v + 0.03, v + 0.06, mul(CR, 0.7));
  }
  skin(
    canopy,
    [
      [-0.3, V0 + 0.12],
      [0, V0 + 0.12],
      [0, V0 - 0.2],
      [-0.12, V0 - 0.22],
      [-0.12, V0 - 0.38],
    ],
    [TEAL, TEAL, EDGE, mul(TEAL, 0.8)],
  );
  flat(canopy, wall, V0 - 0.38, V0 - 0.38, mul(CR, 0.9), true);
  flat(canopy, wall, V0 + 0.1, V0 + 0.1, mul(CR, 0.6));

  // --- windows of three casements with a small light above each, two on every floor; between them a panel of frames within frames
  const FRAME = [0.5, 0.47, 0.39],
    casement = (f, hw, v0, v1, on, n = 3) => {
      const t = lerp(v0, v1, 0.66),
        pane = (a, b, c, d) => {
          const k = on ? 0.75 + 0.5 * ctx.rnd() : 1;
          f.f(
            a,
            b,
            c,
            d,
            0.02,
            on ? lit(...on.map((x) => x * k * 0.8)) : DARK,
            on ? lit(...on.map((x) => x * k)) : [0.03, 0.036, 0.045],
          );
        };
      for (let i = 0; i < n; i++) {
        const [a, b] = [lerp(-hw, hw, i / n), lerp(-hw, hw, (i + 1) / n)];
        pane(a + 0.05, b - 0.05, v0 + 0.06, t - 0.05);
        pane(a + 0.05, b - 0.05, t + 0.05, v1 - 0.06);
      }
      for (let i = 0; i <= n; i++) {
        const u = lerp(-hw, hw, i / n);
        f.bx(u - 0.045, u + 0.045, v0, v1, 0, 0.09, FRAME, 'kbt');
      }
      for (const v of [v0 + 0.03, t, v1 - 0.03]) f.bx(-hw, hw, v - 0.045, v + 0.045, 0, 0.08, FRAME, 'klr');
    },
    on = (u) => F.at(u, 0, cw(u) - 0.15, Math.atan((2 * SAG * u) / HW ** 2)); // stands in the curve, square to it
  const LIT = [1.5, 0.98, 0.46],
    COLD = [0.95, 1.1, 1.05];
  [
    [V1 + 0.17, S1 - 0.32, null, LIT],
    [V2 + 0.17, S2 - 0.32, LIT, null],
  ].forEach(([v0, v1, left, right]) => {
    casement(on(-0.585 * HW), 0.62, v0, v1, left);
    casement(on(0.585 * HW), 0.62, v0, v1, right);
    for (const s of [-1, 1]) F.lathe(s * 0.32 * HW, cw(0.32 * HW) - 0.12, [[0.17, v0], [0.17, v1 + 0.12]], 8, CR); // prettier-ignore
    const f = on(0),
      m = (v0 + v1) / 2,
      h = (v1 - v0) / 2;
    for (const [w, k, d] of [
      [0.78, 0.98, 0.05],
      [0.62, 0.8, 0.09],
      [0.13, 0.12, 0.13],
    ])
      f.bx(-w, w, m - h * k, m + h * k, 0, d, mul(CR, d < 0.06 ? 0.8 : d < 0.1 ? 1.02 : 0.7), 'kb');
  });

  // --- the name, in raised letters as on the house
  F.txt('shd', 0, (S1 + V2) / 2 - 0.13, cw(0) + 0.1, 0.62, EDGE);
  F.txt('shd', 0, (S1 + V2) / 2 - 0.12, cw(0) + 0.13, 0.62, mul(TEAL, 0.8));

  // --- the ground floor of the front: pillars, and iron bars before the dark
  {
    const low = -0.9,
      line = round([[SIDE, -0.35]], [-0.12, -0.4], SAG, 6);
    skin(line, [[0, V0 - 0.3], [0, low]], [0.035, 0.03, 0.026]); // prettier-ignore
    const bars = line.map(([u, w]) => [u, w + 0.07]);
    for (let i = 0; i < 6; i++) {
      const v = 0.5 + i * 0.36;
      F.sweep(at(bars, 0), [[0, v + 0.035], [0, v]], [0.1, 0.075, 0.055]); // prettier-ignore
    }
    for (const u of [-3.12, -1.05, 1.05, 3.12])
      F.at(u, 0, cw(u) - 0.12, Math.atan((2 * SAG * u) / HW ** 2)).bx(
        -0.18,
        0.18,
        low,
        V0 - 0.3,
        -0.25,
        0.12,
        mul(CR, 0.85),
        'kbt',
        CR,
      );
    skin(line.map(([u, w]) => [u, w + 0.12]), [[-0.1, 0.35], [0, 0.35], [0, low]], mul(CR, 0.6)); // prettier-ignore
  }

  // --- both flanks. K looks at one of them from outside: there s * a is what lies to the right
  for (const s of [-1, 1]) {
    const K = F.at(s * HW, 0, 0, -s * (PI / 2 - SPREAD)),
      bx = (a0, a1, v0, v1, o0, o1, t, skip = 'b', t2) =>
        K.bx(Math.min(s * a0, s * a1), Math.max(s * a0, s * a1), v0, v1, o0, o1, t, skip, t2),
      face = (a0, a1, v0, v1, o, t, t2) => K.f(Math.min(s * a0, s * a1), Math.max(s * a0, s * a1), v0, v1, o, t, t2),
      ring = [
        [SIDE, 0],
        [SIDE, OUT],
        [BACK, OUT],
        [BACK, STEP],
      ].map(([a, o]) => [s * a, 0, o]);
    if (s < 0) ring.reverse();
    for (const [v0, v1, n] of [
      [V0 + 0.1, V1, 13],
      [S1, V2, 10],
      [S2, TOP, 9],
    ])
      K.sweep(ring, ribs(v0, v1, n), ribsT(n));
    for (const v of [V1, V2]) K.sweep(ring, band(v, 0.17, 0.09), TEAL);
    K.sweep(ring, band(TOP, 0.2, 0.1), TEAL);
    for (const [v, h] of [
      [V0 + 0.12, 0.42],
      [S1 + 0.03, 0.23],
      [S2 + 0.03, 0.23],
    ])
      K.sweep(ring, band(v - h, h, 0.1), TEAL);
    // from below: the floor of each balcony
    const under = (v, t) => {
      const c = [
        [SIDE, -0.75],
        [SIDE, OUT + 0.1],
        [BACK, OUT + 0.1],
        [BACK, -0.75],
      ].map(([a, o]) => [s * a, v, o]);
      K.q(...(s > 0 ? c.reverse() : c), t);
    };
    under(V0 - 0.3, mul(CR, 0.8));
    // the open balconies: a door at the back, a window in the wall that looks forward, a bulb
    [
      [V1, S1],
      [V2, S2],
    ].forEach(([v0, v1], i) => {
      const light = (i === 0) === s > 0,
        t = light ? lit(0.62, 0.4, 0.19) : mul(CR, 0.55),
        IN = -0.75;
      face(SIDE, WALL0, v0 - 1, v1, IN, t);
      const f = K.at(s * WALL0, 0, 0, s * (PI / 2)); // looks to the front
      f.f(
        Math.min(IN * s, STEP * s),
        Math.max(IN * s, STEP * s),
        v0 - 1,
        v1,
        0.0,
        light ? lit(0.5, 0.33, 0.16) : mul(CR, 0.75),
      );
      casement(f.at(s * 0.15, 0, 0.01), 0.3, v0 + 0.1, v1 - 0.4, light ? LIT : null, 1);
      const d = K.at(s * (SIDE + 0.52), 0, IN + 0.01);
      d.bx(-0.45, 0.45, v0 - 1, v1 - 0.35, 0, 0.05, FRAME, 'kb');
      d.f(-0.37, 0.37, v1 - 0.85, v1 - 0.43, 0.06, light ? lit(1.5, 1, 0.5) : DARK);
      for (const x of [-0.19, 0.19]) d.f(x - 0.13, x + 0.13, v0 - 0.4, v1 - 1.0, 0.065, mul(FRAME, 0.7));
      // the ceiling, and the wall towards the front room
      under(v1 - 0.2, light ? lit(0.55, 0.36, 0.17) : mul(CR, 0.7));
      K.bx(s * SIDE - 0.02, s * SIDE + 0.02, v0 - 1, v1, IN, 0, mul(CR, 0.8), 'kbt');
      if (light) K.ball(s * (SIDE + 0.55), v1 - 0.5, 0.35, 0.07, lit(9, 6, 2.6), 5, 1, 3);
    });

    // the part behind: a plain wall with a slit, a pair of windows on each floor under tin awnings, teal lines above and below them
    face(WALL0, REAR, -1.2, TOP + 0.15, STEP, mul(CR, 0.94), CR);
    bx(WALL0 + 0.1, REAR + 0.06, TOP + 0.15, TOP + 0.33, STEP - 0.2, STEP + 0.08, TEAL, '');
    for (const [v0, v1] of [
      [V1, S1],
      [V2, S2],
    ]) {
      face(4.98, 5.14, v0 - 0.3, v1 - 0.2, STEP + 0.012, mul(CR, 0.22));
      bx(5.95, REAR + 0.05, v0, v0 + 0.15, STEP, STEP + 0.09, TEAL, 'k');
      bx(5.95, REAR + 0.05, v1 - 0.1, v1 + 0.05, STEP, STEP + 0.09, TEAL, 'k');
      for (let i = 0; i < 4; i++) {
        const v = lerp(v0 + 0.15, v1 - 0.1, (i + 1) / 5);
        face(9.55, REAR, v - 0.02, v + 0.02, STEP + 0.012, mul(CR, 0.3));
      }
      const m = v0 === V1;
      casement(K.at(s * 6.95, 0, STEP), 0.62, v0 + 0.15, v1 - 0.1, m === s < 0 ? COLD : null);
      casement(K.at(s * 8.65, 0, STEP), 0.62, v0 + 0.15, v1 - 0.1, m && s > 0 ? LIT : null);
      const [p, q] = [s * 6.15, s * 9.5].sort((a, b) => a - b),
        [y, z] = [v1 + 0.02, v1 - 0.32],
        tin = m ? [0.4, 0.36, 0.29] : [0.09, 0.1, 0.11];
      K.q([p, z, STEP + 1.0], [q, z, STEP + 1.0], [q, y, STEP + 0.1], [p, y, STEP + 0.1], tin, mul(tin, 0.7));
      K.q(
        [p, y - 0.02, STEP + 0.02],
        [q, y - 0.02, STEP + 0.02],
        [q, z - 0.02, STEP + 1.0],
        [p, z - 0.02, STEP + 1.0],
        mul(tin, 0.4),
      );
    }
    // the teal wedge at the edge of the roof
    K.poly([[s * 5.06 - 0.13, TOP - 1.05], [s * 5.06 + 0.13, TOP - 1.05], [s * 5.06 + 0.26, TOP + 0.1], [s * 5.06 - 0.26, TOP + 0.1]], STEP + 0.03, TEAL); // prettier-ignore
    // the thin roof over the head of the stairs, on two round columns
    bx(3.2, 6.5, TOP + 1.75, TOP + 1.99, -2.2, 1.05, CR, '');
    bx(3.14, 6.56, TOP + 1.83, TOP + 1.97, -2.26, 1.11, TEAL, 'b');
    for (const a of [3.75, 5.95]) K.lathe(s * a, 0.35, [[0.15, TOP], [0.15, TOP + 1.76]], 8, CR); // prettier-ignore
    bx(3.7, 6.2, TOP - 0.3, TOP + 1.76, -2.1, -0.9, mul(CR, 0.8));

    // --- the shops under it. On FC Road an optician, on JM Road the dentist whose board hung here before; the rest has its shutters down
    const [a0, a1] = [5.0, 11.9],
      [b0, b1] = [s * a0, s * a1].sort((a, b) => a - b),
      o = STEP + 0.5,
      gr = Math.min(...[a0, a1].map((a) => ground(K, ctx, s * a, o))) - 0.3,
      shutter = (u0, u1, v1, t) => {
        const n = 9;
        for (let i = 0; i < n; i++)
          K.f(u0, u1, lerp(gr, v1, i / n), lerp(gr, v1, (i + 1) / n), o - 0.24, mul(t, 0.5), mul(t, 1.1));
      },
      mid = (b0 + b1) / 2;
    K.bx(b0 + 0.02, b1 - 0.02, gr, 4.45, STEP, o - 0.3, [0.05, 0.045, 0.04], 'kb');
    for (const u of [b0 + 0.14, mid, b1 - 0.14]) K.bx(u - 0.14, u + 0.14, gr, 2.75, STEP, o, mul(CR, 0.7), 'kbt');
    // a tin roof over the boards
    K.q(
      [b0 - 0.2, 4.5, o + 0.55],
      [b1 + 0.2, 4.5, o + 0.55],
      [b1 + 0.2, 4.75, STEP],
      [b0 - 0.2, 4.75, STEP],
      [0.2, 0.19, 0.18],
    );
    K.q(
      [b0 - 0.2, 4.73, STEP],
      [b1 + 0.2, 4.73, STEP],
      [b1 + 0.2, 4.48, o + 0.55],
      [b0 - 0.2, 4.48, o + 0.55],
      [0.1, 0.095, 0.09],
    );
    const open = s < 0 ? [mid + 0.2, b1 - 0.3] : [b0 + 0.3, mid - 0.2],
      shut = s < 0 ? [b0 + 0.3, mid - 0.2] : [mid + 0.2, b1 - 0.3];
    shutter(...shut, 2.7, s < 0 ? [0.17, 0.2, 0.21] : [0.2, 0.12, 0.08]);
    // behind glass: shelves, a counter
    K.f(open[0], open[1], gr, 2.7, o - 0.25, lit(0.75, 0.72, 0.6), lit(1.9, 1.8, 1.5));
    for (const v of [0.95, 1.45, 1.95]) K.f(open[0] + 0.1, open[1] - 0.1, v, v + 0.05, o - 0.22, [0.12, 0.09, 0.06]);
    K.bx(open[0] + 0.2, open[1] - 1.1, gr, 0.75, o - 0.24, o - 0.1, [0.16, 0.09, 0.05], 'kb');
    for (const u of [open[0], lerp(open[0], open[1], 0.66), open[1]])
      K.f(u - 0.035, u + 0.035, gr, 2.7, o - 0.06, STEEL);
    if (s < 0) {
      plate(K, b0 + 0.1, b1 - 0.1, 2.85, 4.3, o + 0.06, lit(0.5, 0.49, 0.45), [0.03, 0.03, 0.06]);
      K.txt('shdO', mid - 1.4, 3.32, o + 0.08, 0.95, [0.02, 0.02, 0.09], { fit: 2.8 });
      K.txt('shdOE', mid + 1.5, 3.4, o + 0.08, 0.6, [0.3, 0.02, 0.02], { fit: 2.8 });
      // the air conditioner, on its bracket
      K.bx(s * 5.4 - 0.45, s * 5.4 + 0.45, 4.95, 5.6, STEP, STEP + 0.38, [0.55, 0.54, 0.5], 'k');
      K.at(0, 0, STEP + 0.38).rose(s * 5.4 - 0.12, 5.28, 0.24, [0.3, 0.3, 0.28], DARK, 0.03);
    } else {
      plate(K, b0 + 0.1, b1 - 0.1, 2.85, 4.3, o + 0.06, lit(0.62, 0.64, 0.6), [0.01, 0.2, 0.26]);
      K.txt('shdD', mid, 3.62, o + 0.08, 0.72, [0.01, 0.17, 0.22], { fit: 5.6 });
      K.txt('shdDE', mid, 3.06, o + 0.08, 0.44, [0.01, 0.17, 0.22], { fit: 5.2 });
    }
    armLamps(K, [mid - 2, mid + 2], 4.35, o + 0.1);
    glowAt(K, ctx, (open[0] + open[1]) / 2, 2.3, o + 1.5, [74, 68, 54], 11);
    // under the balcony a rusty shutter, beside it the wall of the part behind
    face(SIDE - 0.05, WALL0, -1.2, V0 - 0.3, -0.36, mul(RUST, 0.7), RUST);
    K.at(s * WALL0, 0, 0, (s * PI) / 2).f(
      Math.min(-0.36 * s, STEP * s),
      Math.max(-0.36 * s, STEP * s),
      -1.2,
      V0 - 0.3,
      0,
      mul(CR, 0.7),
      mul(CR, 0.85),
    );
    wallOf(F, ctx, ...pl(s, 0, 0), ...pl(s, SIDE, 0));
    wallOf(F, ctx, ...pl(s, SIDE, 0), ...pl(s, a0, STEP));
    wallOf(F, ctx, ...pl(s, a0, STEP), ...pl(s, a0, o));
    wallOf(F, ctx, ...pl(s, a0, o), ...pl(s, REAR, o));
    wallOf(F, ctx, ...pl(s, REAR, o), ...pl(s, REAR, STEP));

    // one of the two old iron rings that stand on the footpath beside the house
    {
      const [u, w, turn] = s < 0 ? [-6.55, -1.1, 0.9] : [8.0, -0.6, -0.9],
        R = F.at(u, 0, w, turn),
        y = ground(F, ctx, u, w),
        G2 = [0.12, 0.1, 0.035],
        arch = (r) => [[-r, y - 0.2], ...range(11, (i) => [-Math.cos((PI * i) / 10) * r, y + 1.35 + Math.sin((PI * i) / 10) * r]), [r, y - 0.2]]; // prettier-ignore
      const [big, small] = [arch(0.78), arch(0.55)];
      for (let i = 0; i < 12; i++) {
        R.q(
          [...small[i], 0.09],
          [...small[i + 1], 0.09],
          [...big[i + 1], 0.09],
          [...big[i], 0.09],
          mul(G2, 0.9 + 0.2 * (i % 2)),
        );
        R.q([...small[i + 1], -0.09], [...small[i], -0.09], [...big[i], -0.09], [...big[i + 1], -0.09], G2);
        R.q([...big[i], 0.09], [...big[i + 1], 0.09], [...big[i + 1], -0.09], [...big[i], -0.09], mul(G2, 1.3));
        R.q([...small[i + 1], 0.09], [...small[i], 0.09], [...small[i], -0.09], [...small[i + 1], -0.09], mul(G2, 0.6));
      }
      for (const k of [-0.66, 0.66]) postAt(R, ctx, k, 0, 0.14);
    }
  }

  // --- small things: lamps under the canopy, two enamel plates, the water tank on the canopy
  for (const [u, w] of [
    [-2.6, 0.55],
    [-0.9, -0.05],
    [0.9, -0.05],
    [2.6, 0.55],
  ]) {
    F.lathe(u, w, [[0.02, V0 - 0.4], [0.16, V0 - 0.62]], 6, BLACK); // prettier-ignore
    F.ball(u, V0 - 0.63, w, 0.08, lit(8, 5.4, 2.4), 5, 1, 3);
  }
  const enamel = (f, two) => {
    f.f(-0.95, 0.95, 4.0, 5.05, 0.02, [0.24, 0.21, 0.16]);
    f.bx(-0.6, 0.6, 4.18, 4.98, 0.02, 0.05, [0.01, 0.1, 0.42], 'kb');
    f.txt('shdC', 0, two ? 4.62 : 4.5, 0.06, 0.3, WHITE, { fit: 1.05 });
    if (two) f.txt('shdC2', 0, 4.34, 0.06, 0.14, WHITE, { fit: 1.05 });
  };
  enamel(F.at(0, 0, cw(0) + 0.05), true);
  enamel(F.at(...((p) => [p[0], 0, p[1]])(pl(1, 1.2, 0.02)), -(PI / 2 - SPREAD)));
  {
    const [u, w] = pl(1, 1.5, 0.62);
    F.lathe(u, w, [[0.42, V0 + 0.12], [0.45, V0 + 0.45], [0.42, V0 + 0.5], [0.45, V0 + 0.85], [0.42, V0 + 0.9], [0.4, V0 + 1.1], [0.16, V0 + 1.25], [0.16, V0 + 1.32], [0, V0 + 1.32]], 10, [0.018, 0.018, 0.02]); // prettier-ignore
  }

  // --- the back, and the roof
  {
    const [u, w] = pl(1, REAR, STEP),
      B = F.at(0, 0, w, PI),
      tar = [0.1, 0.095, 0.09];
    B.f(-u, u, -1.6, TOP + 0.15, 0, mul(CR, 0.6), mul(CR, 0.75));
    B.bx(-u, u, TOP + 0.15, TOP + 0.33, -0.2, 0.06, TEAL, '');
    for (const v of [V1, V2])
      for (const x of [-6, -2, 2, 6])
        casement(B.at(x, 0, 0.01), 0.6, v + 0.15, S1 - V1 + v - 0.1, x === 2 && v === V1 ? COLD : null, 2);
    wallOf(F, ctx, -u, w, u, w);
    const front = wall.slice(1, -1),
      back = front.map((_, i) => [lerp(-1, 1, i / (front.length - 1)) * (HW + sn * SIDE), -cs * SIDE]);
    flat(front, back, TOP - 0.5, TOP - 0.5, tar);
    F.q(
      [back[0][0], TOP - 0.5, back[0][1]],
      [back.at(-1)[0], TOP - 0.5, back[0][1]],
      [u, TOP - 0.5, w],
      [-u, TOP - 0.5, w],
      tar,
    );
    // the hoarding that stands over it, on its scaffold, with lamps on long arms
    const [bw, bh, bz] = [9.6, 4.8, -4.4],
      bv = TOP + 0.75 + bh / 2,
      p = F.P(0, bv, bz + 0.06);
    F.bx(-bw / 2, bw / 2, bv - bh / 2, bv + bh / 2, bz - 0.06, bz, [0.05, 0.05, 0.05], '');
    ctx.board('hoarding5', ...p, bw, bh, F.h, 0.75);
    for (const x of [-4.4, -1.5, 1.5, 4.4]) {
      F.bx(x - 0.05, x + 0.05, TOP - 0.5, bv + bh / 2, bz - 0.2, bz - 0.1, RUST, 'bt');
      F.tube([[x, TOP - 0.5, bz - 2.2, 0.05], [x, bv + 1, bz - 0.2, 0.05]], 3, RUST); // prettier-ignore
    }
    for (const x of [-3.2, 0, 3.2]) {
      F.tube([[x, bv - bh / 2, bz, 0.025], [x, bv - bh / 2 + 0.3, bz + 1.7, 0.025]], 3, STEEL); // prettier-ignore
      F.bx(x - 0.22, x + 0.22, bv - bh / 2 + 0.3, bv - bh / 2 + 0.37, bz + 1.6, bz + 1.85, lit(8, 7.4, 6.2), '');
    }
  }
  // the light on it: warm from under the canopy, softer from the slabs, so that the curve shows
  glowAt(F, ctx, 0, V0 - 0.7, 1.9, [54, 35, 17], 12);
  // little of it: the walls are nearly white, and a car in the chowk shines at them too
  glowAt(F, ctx, 0, S1 + 1.1, 3.6, [18, 13, 7], 11);
  glowAt(F, ctx, 0, S2 + 0.6, 3.8, [13, 9, 5], 9);
  const line = round([], [0, 0], SAG, 4);
  for (let i = 0; i + 1 < line.length; i++) wallOf(F, ctx, ...line[i], ...line[i + 1]);
}
// ===== researched places. h = way the front faces, except: pump, metro, station = along the road or track, fcgate = along the road through it =====
export const SITES = [
  { k: 'fergusson', x: -777.45, z: -262.5, h: -1.376 }, // OSM way 282003231, porch to the avenue (north)
  { k: 'fcgate', x: -578.5, z: -241.9, h: -2.99 }, // behind the footpath of FC Road
  { k: 'pump', x: -389.42, z: -750.33, h: 2.05, v: 1, side: 1, o: 2 }, // o: 1 office, 2 air and PUC booth; the building behind serves as the office
  { k: 'pump', x: 476.2, z: -676.5, h: -0.985, v: 0, side: -1, o: 0, t: [-9.9, 4.5] }, // on the wedge, facing JM Road; t: price board
  { k: 'balgandharva', x: 252.75, z: -164.88, h: 0, p: [269.58, -182.3, 275.98, -157.78, 235.94, -147.45, 229.52, -171.98] }, // OSM way 121898482
  { k: 'statue', x: -438.4, z: 529, h: -0.75 }, // on the island, looking up JM Road at the traffic coming down it
  { k: 'deccansign', x: -418.2, z: 533.2, h: -1.1 },
  { k: 'temple', x: 389.2, z: -650.39, h: -0.148 }, // OSM way 269501567
  { k: 'jmgate', x: 422, z: -650, h: 0.551 }, // gate of the mandir on JM Road
  { k: 'cave', x: 375, z: -711, h: 0 }, // OSM way 264412179 is the round mandapa
  { k: 'shrine', x: -490.6, z: -698.4, h: 0.3 }, // Dnyaneshwar Paduka Mandir
  { k: 'tukaram', x: -512.45, z: -446.8, h: 3.24 }, // OSM way 360320605, stands in for that building
  { k: 'station', x: -196.2, z: 448.3, h: 2.182, n: 'mdek' }, // Deccan Gymkhana
  { k: 'station', x: 117.4, z: 42.8, h: 2.351, n: 'msam' }, // Chhatrapati Sambhaji Udyan
  { k: 'busstand', x: -321.5, z: 462.7, h: 2.219, p: [-348.6, 455.3, -307, 486.8, -294.3, 470.1, -335.9, 438.6], rows: [-25.3, -11.1, 0.1, 13.1, 25.3] }, // OSM way 202299532, lanes 2-5 pass between the rows
  { k: 'postoffice', x: -448.5, z: 588, h: -0.249 },
  { k: 'chowk', x: -469.5, z: 342.8, h: -2.76, r: 2.6, dy: 0.15 }, // Kalakar Katta at Goodluck Chowk
  { k: 'garware', x: -447.5, z: 580.2, h: 1.32, p: [-456.2, 547.6, -454.6, 554.5, -452.6, 562.5, -449.7, 571.4, -447.9, 579] }, // the open side of Garware Bridge; the plaque faces the traffic coming up from Lakdi Pul
  { k: 'shivdarshan', x: -439.58, z: 505.1, h: 1.815 }, // OSM way 819329845, only its front; the axis lies between the two roads, as its flanks do. The house of the map goes under "late" in area.json
  {k: 'metro', x: 637.6, z: -201, h: 2.736, p: [687.7,-222.7,675.2,-217.1,662.7,-211.7,650.1,-206.3,637.6,-201,625.1,-195.5,612.6,-190.1,600.1,-184.6,587.6,-179.1], pier: [[675.2,-217.1],[650.1,-206.3],[625.1,-195.5],[600.1,-184.6]]},
  {k: 'metro', x: 537.8, z: -156.9, h: 2.715, p: [587.6,-179.1,575.1,-173.6,562.6,-168.1,550.2,-162.5,537.8,-156.9,525.3,-151.2,512.9,-145.6,499.9,-141.5,486.8,-137.7], pier: [[575.1,-173.6],[550.2,-162.5],[525.3,-151.2],[499.9,-141.5]]},
  {k: 'metro', x: 434, z: -123.9, h: 2.918, p: [486.8,-137.7,473.7,-133.9,460.6,-130.1,447.3,-126.9,434,-123.9,420.7,-120.9,407.4,-117.8,394.1,-114.8,380.8,-111.8], pier: [[473.7,-133.9],[447.3,-126.9],[420.7,-120.9],[394.1,-114.8]]},
  {k: 'metro', x: 327.9, z: -98.6, h: 2.868, p: [380.8,-111.8,367.5,-108.8,354.2,-105.8,341,-102.3,327.9,-98.6,314.7,-94.9,301.7,-90.9,289.2,-85.4,276.7,-80], pier: [[367.5,-108.8],[341,-102.3],[314.7,-94.9],[289.2,-85.4]]},
  {k: 'metro', x: 228.3, z: -54.7, h: 2.594, p: [276.7,-80,264.5,-73.9,252.4,-67.6,240.3,-61.3,228.3,-54.7,216.7,-47.6,205.3,-40.1,194.2,-32.2,183.8,-23.3], pier: [[264.5,-73.9],[240.3,-61.3],[216.7,-47.6],[194.2,-32.2]]},
  {k: 'metro', x: 145, z: 15, h: 2.351, p: [183.8,-23.3,173.8,-14,164.2,-4.4,154.6,5.3,145,15,135.4,24.7,125.8,34.4,116.2,44.1,106.6,53.8], pier: [[173.8,-14],[154.6,5.3],[135.4,24.7],[116.2,44.1]]},
  {k: 'metro', x: 68.2, z: 92.6, h: 2.351, p: [106.6,53.8,97,63.5,87.4,73.2,77.8,82.9,68.2,92.6,58.6,102.3,49.2,112.2,40.1,122.3,31.3,132.8], pier: [[97,63.5],[77.8,82.9],[58.6,102.3],[40.1,122.3]]},
  {k: 'metro', x: -0.2, z: 177.4, h: 2.186, p: [31.3,132.8,23.4,143.9,15.6,155.1,7.7,166.2,-0.2,177.4,-8.1,188.4,-16.3,199.4,-24.4,210.3,-32.6,221.3], pier: [[23.4,143.9],[7.7,166.2],[-8.1,188.4],[-24.4,210.3]]},
  {k: 'metro', x: -66.2, z: 264.3, h: 2.237, p: [-32.6,221.3,-40.9,232.1,-49.3,242.8,-57.7,253.6,-66.2,264.3,-74.5,275.1,-82.9,285.9,-91.2,296.7,-99.1,307.8], pier: [[-40.9,232.1],[-57.7,253.6],[-74.5,275.1],[-91.2,296.7]]},
  {k: 'metro', x: -130.2, z: 352.6, h: 2.179, p: [-99.1,307.8,-106.9,319,-114.7,330.2,-122.5,341.4,-130.2,352.6,-138,363.8,-145.8,375.1,-153.4,386.4,-161,397.7], pier: [[-106.9,319],[-122.5,341.4],[-138,363.8],[-153.4,386.4]]},
  {k: 'metro', x: -192.2, z: 442.5, h: 2.182, p: [-161,397.7,-168.7,409,-176.5,420.1,-184.3,431.3,-192.2,442.5,-200.1,453.6,-208,464.7,-216,475.8,-223.9,486.9], pier: []},
  {k: 'metro', x: -255.7, z: 531.3, h: 2.19, p: [-223.9,486.9,-231.9,498,-239.8,509.1,-247.8,520.1,-255.7,531.3,-263.6,542.4,-271.3,553.6,-279.1,564.9,-286.8,576.1], pier: [[-253,527.5],[-263.6,542.4],[-279.1,564.9]]},
  {k: 'metro', x: -316.3, z: 622, h: 2.134, p: [-286.8,576.1,-294.5,587.4,-301.8,598.9,-309,610.5,-316.3,622,-323.6,633.5,-331,645,-338.3,656.6,-345.8,667.9], pier: [[-294.5,587.4],[-309,610.5],[-323.6,633.5],[-338.3,656.6]]},
  {k: 'metro', x: -382.1, z: 708.1, h: 2.437, p: [-345.8,667.9,-353.7,679.1,-361.5,690.2,-371.7,699.3,-382.1,708.1,-392.5,717,-402.9,725.8,-413.9,733.8,-426.2,739.7], pier: []},
  {k: 'metro', x: -476.1, z: 761.7, h: 2.751, p: [-426.2,739.7,-438.5,745.5,-450.9,751.3,-463.5,756.5,-476.1,761.7,-488.7,766.9,-501.4,772.1,-514,777.3,-526.6,782.5], pier: [[-438.5,745.5],[-463.5,756.5],[-488.7,766.9],[-514,777.3]]},
  {k: 'skywalk', x: -220.7, z: 316, h: 0, p: [-255.8,290.7,-241.5,302.1,-222.8,314.9,-205.8,323.6,-195.6,327.5,-165.4,346.5,-141.6,340.9,-130.7,348.8], pier: [[-254.7,291.6],[-237.5,300.1],[-225.1,308.5],[-213,316.6],[-199.6,322.7],[-189.7,336],[-175.4,341.4],[-161.6,349.9],[-147.1,342.2],[-134,346.4]], st: [[-236.2,267.3,0],[-267.5,304.6,0]], n: 'mdek', k2: 0},
  {k: 'skywalk', x: -337.8, z: 478.8, h: 0, p: [-378.2,475.9,-354.7,479.9,-348.5,474.7,-306.7,490.9,-272.9,507.8,-259.1,520.9,-253,512], pier: [[-376.9,477.2],[-362.6,482.6],[-304.7,487.4],[-294.4,501.5],[-280.5,508.5],[-265.2,520.7],[-255.7,510.7]], st: [[-384.7,485.3,0]], n: 'mdek'},
];
// the map's own list wins; everything it does not have yet is added from SITES
export function placeLandmarks(have = []) {
  return [...have, ...SITES.filter((s) => !have.some((l) => l.k === s.k && Math.hypot(l.x - s.x, l.z - s.z) < 25))];
}

// ===== baked data: lettering outlines (Mukta, Yatra One, Rozha One; units 1/200 em) and the statues =====
const LETTERS = {
  fc: '8wWjADkBuAD1/Pr8/Pv89//4AfcE9wX6/wCdAJwAnQD/6wr+AN0D8Qj1C/oV/g0EAdccAAA7BAMJBAgAB/0D+wH3/Pr5/Pb9BekQAhAICg0DD/0R+wj4B/IF9wH0/vb9ARdaAAb0Avn/7f799wb3/vr5//cC+Ab5B/wJ/wkBCQQHBwYLAgkAFPoVJAAD+wL5/fb2+/H9AfEF8gryD/gU/RMDAerz+v3+Af4K8QcDBgEH/QP6/vz7/fr/9wH0Be0O8fEM9A/3EPsS/wsCDAYJCgML/wv8CPMKAWkyAAP8BPD/9v78+vz8APsD+wb4//f7//gG8iXJGQ7iJQ0DFPsK/w8CAdMcAABqUQEA5NH/+P76+/78//kB+AP5BfoH/Qj/BgEFAwASHQABxxsAAWoPAQEVpQClAaUA/QP8CP4HAgcDBAcDBgAI/gYT8gUIgCMAawAdAADX+vv3//sB/AL9BA2AGAFrABIAAMr6/Pr+8wD1BfwF/wUPBgkKAw7+CgiAmAFrAB8BAN30+/AAAgoAC/4KwAC8A64A7vvz9/nzAO+iAKL/ogAA6xL/ANz5/Pz6//cC9wT6BvsH/Qj/BgEHAwEQGwAB0RwAAWtF///14f/2+/v6/fkA9QP4Bvf59f3zAfkD9Qb2BfsO9xb6D/8FFusE8gf9BP0HAAgCBQQEBQIGAQn+BP0D+//5/foW9gMDBQsADvsM9gn3BPUC9AD2/v4EAAUCBAUBKgEBIR7/AJYcAAFrGv8BlhsAAWtOAADw9wPyAfD99vr39P3vAfUD+Aj2B/sK/A7+CQEJAwHrHAAAagEBNv//9u7/+v75+/z6/vYE9Qr4+Pn9+v/5AvYF+AX8EPkT/gsBEwUB9R0AAW4b/wCWAQAbAAFrcgAB/wDx///xAPH59AbzAvT/9fz29/v3/vUB7wbxBvcP8w/4EhTvC/UM/AsACAIGCAUKAAX+/eUcAAUXBAUHAgH/ALwcAABqKAEF+AD2/vz2+/H9Au0I8Ar2EPkX/ggBCQMB5RwAAGoQAQAVjACLAYwAiwDyDvUJ6A3oBwmAyQOYAA3/EfsM+g72sgAACQQHBwQEgKoCawAcAQDa5QATgHYEawANAAC3+fz3/fD+9gP7BQAEAwMdAgAS/wLkAPsEAAcCAggCGQANgLAFawAYAADL+Pv5/vIA+AL4CP4FDwYJCgMO/goNgPEDSQAMAAn7APD++/r7+//3AfoD/QX+BwIHAwU=',
  fcs: 'GAlyABgAtgDw+wnoDwML/Qv3CvK+AP/rQv8B9eH/8/z29v7tCPIO9R4BCf0D+/r48v7sBO0J9e0P9xT6Hf8RBAwJBQoBC/0L+QnsCOEA/AcCBQUBMQEBIU0AAO74A/QC7Pv5+/n2/e8D7wj0B/sV+xIEAuoaAAE5AgcGBgsA//MC8gX2CPgK+wv+CgALBAHqGwABOQQKBwQK/gb7Avn++P38+v32///rFAARBwoMBBH8EvMO7AXr+wATQwBCAADk0f/4/vj3APEI8w/8CwQAEh0AAcccAABqDwEAFp4AngCdAJ4A8Bz2DO8KB4DGAGsATAEA7usF7/znAvT8CICZAEgAC/8H/P7t+PrzAvoKAgwIgAEBSAAL/wf8/u34+vMC+goCDH0AYgO2APD7CegPAwv9C/cJ8qEAoACh/6AAAOwO/gDUBucG9Qr1EPYP+xD9CRXiC/EQ/A8ALx3//t/79/j6DuwPCAoOBA8BID8APgAG9/3z6wO8AQDrEP0I+wP4/vX3+vQB+Af4C+72AvkN8A35Ev4QAg0HChAAEvkLDwEK5xHyGPsWBAHp8PcL8AwECfsA+vv78QDwB/EN8PEC/RDyFfcW/hMFDg4DDfsP8wsBaUsAAO70BPEA+P70+ffuAO4J7g33Ef0SAwDrGwABNgUNBgML/wX8Avn/+Pv68v3+6xUAEggJDAMQ/RH4C+4I7wD0/QARQwIAFLkB8Bz2DO8KCoAMA2sAFAD/y/P57QL5Bv0HDwYJCwISCIB4A0gACAAJ+//v+Pj0AfkJAQ1zAIgFtgDw+wnoDwMM/Qv2CfOyALH/AOsnAAX3Au/79vj+9gn8APb9/PYG8SXJGQ7iJQ0DFPsZAQHTHAABaxr/AJYcAAFrMgAD/ATw/fL2/PYJ+P/3+//4BvIlyRkO4iUNAxT7GQEB0xwAAWsa/wCWHAABaycAAv4E9f339vvx/QHyBPML8RD3Gv0SBALlGwABa0sAAO7f+O/y+vEB7AfyBvoS9hf9GgMNBfkW8/vy/u4D9Qn/DwQHCwYnCAElGQABlRwAAGoQAQAV6wH5E/gN+Aj0B+gB7/j38AHongCdAJ4AnQDuHvUM8ggHgHIHnAAIAAf8C+riAP0QAgYGgFkFawAfAQDd9PvwAAIVBoAeBmsAHwEA3fT78AACFQuA2AZrABgAAMvx+fIA+AL4CP4FDwYJCgMOOQDGCLYA8PsI6A8DDP0M9Qj0lQCU/wDsCv4B1QP3CPYK+xP+DwMB3PD3C/ANBAb+A/r6+PEA8gbvDfDxEvAV9xf+EgUODgMN/gr5CvcGAWkU/wHPBfIM9hX8FgQMCQYUACwTAQGVHAAAahABABXrAfAd8w7zBweAPAhrAB0AANb9/vT99QX+BweApwhrABYA/9P++vz99wD7BiEAFASDAO/79vf79QDzCPER+AwR9wb+CgUFCQAH9/7t9vLv9/MK+v/5+f/2BvQI+wr+It4WEeIYEg0KDQYPARL7EfcK9AYXAEkEgQD/7Af+AJYcAAFrUAAA5NH/+P749wDxCPMP/AsEABIdAAHHHAAAag8BARWwAA8A0QciAPb9+fUC8wb6Cfz69fX2CPQLBwkLCBMADv0J+gc=',
  fcE: 'aQcnAIIBgQDv/PX79fj28/ry/vQA7ATwB/MI9wv4DPsP/RcAGwYDAgA//wLP/wDqFP//5fAA9gL1CPsI/A8AEwMMBgoIBw4FFP8P/AYSAAL+Ae8FJQB0AoEA7frz9vrxAPEF9Aj4DPkY9wn7BPr/+vr69P7xAu0H+ekM+xL8GAATBgwLBg4AD/sM9wn2Bt8N/AX/BwYGDAMQ/Q/7Bxb4BPIEJwDeAoEA7fr09vrz//cB9gT2CPgN+R/zBPwB+f77+/30/vEC7Qf56Qz7EvwYABMGDAoGDgAR/Ar4CfQH6An2Bf0FAAYHBwoCDf4S+gcW+ATyBBwAXAOBAPD89Pr3+fn3+vX88v/yAfEE8gX2CPYJ+RT4Gv8QBAoFCggICgUKBA0BDv8P/Qz5DvEP9Ab2AxKAXQNpAA0AC/sJ9QTzAe7+9P34+Pb1+/MA9gT4CvsP/wwBDAQNCAskAKAEgQDv/PT69vj49vv2/O8A7QL0BfQH9Qr3CvoL/Az+FgALAgwF+hX0/fH+9gL2BPYK/An+CAATAggGCwgHBgMKAgoAFPoHF+4GHQAMBYEA8Pz2+/j69/b58/32/u8B8gfrBvcJ9wz5DPwb/w8ECgUJBwgJBgsEDQEP/xD9DPoM+Qn3B/cF8wQRgA4FaQAMAAz7CPYF7wDu++/49vX69AD1BvcL/A7/FQUOBAcFBScAwQaBAO/89fv1+Pbz+vL+9ADsBPAH8wj3C/gM+w/9FwAbBgMCAD//As//AOoU///l8AD2AvUI+wj8DwATAwwGCggHDgUU/w/8BhIAAv4B7wUNAA0AfwAAwf/BHwAAMC8BAQH/FtIAAB4zAQAW/wEPAHEAfwAAwQDBVQAAFv8BywEAHS8BAQEAFtABABg1AAAYEgDaAH8A//8AwgDBHwAALAsBAf8W1CQA4zILCAcJAwcBFPoP9grwBgmA+ABnABAAB/4E/gX3//n9+fb77v8aAM4BfwD//wCwA/AI8Q/1EvscARIICgsECAMNAVfhAP6o/Pf9/Pj9+v/6AfkD/AT7Cf8NAEr/AQ8AuQN/AADB/8EdAABTD+IkyxwAAD8AP+UA//8ArvYT10AHAGkFfwAAwQDBUAAAGM8A/2YJAMgFfwD//wDCAMFQAAAY0AD/Zf8BDgAmBn8AAMH/wVUAABfKAQEeLwABAf8W0QAAGTUBABcPAA0HfwD//wDCAMFVAAAXygEBHi8AAQH/FtEAABk0AAAY',
  fcsE: 'aQwZACsBgQDo+fX59fT25QLfDOkS8hj5IQIMBfoW9fzz/vQC9gT5BvkM/h0GEBAMFAIU+gcX7gYYAJgBgQDk9+3u9+gB3wzoE/EY+SECDAX6FvX88v7rBvgH+gr9GQYUCQkIBBECFvoHF+8GFwCzBIEA7/z0+u7u9+UC4QzpFPEX+iECDAX6FeX77Ab2CvwJ/hsIEw4KFAIU+gcX7gYQADoGgQDm9+/w9un/4QfrD+4Y9Rv/GQkREAoYAB/3GPAQ6gkQgDwGaQAMAAz7CPYF7wDu++/49vX69AD1BvcL/A7/FQUOCQwhAGwHgQDt+vT2+vMA7QT2CPgs7AT8Afn5+PT+8QLtB/npHvcYABMGDAoGDgAR/Ar4CfQH3g79BQAGBwcKAg3+EvoHFuoIEQDqB4EA8Pz0+vDw9ucA4wnoEe8U+Br/GgkSEgkXAB32GvEP6gkQgOsHaQANAAv7CfUE8wHu++z49vX78wD2BPgK+w8AGAQNCAsYAHoIgQDk9+3u9+gB3wzoE/EY+SECDAX6FvX88v7rBvgH+gr9GQYUCQkIBBECFvoHF+8GDAANAH8AAMH/wToBEQUOCA8RBxQAHfcW8Q7sCAqALABnABP/DPwK9wT4Au798Pjz8/no/g0AkQB/AADB/8FVAAAXygEAHTACABbQAQEYNAAAGAoA+wF/AOnB6cEgAAobKAAK5SAA6j/pPwOACwJeAA3U5QEOAFoCfwAAwQDBHAAAUxDhI8wdAAA/AD/jAAGr9BfYPg0ADwN/AADB/8FVAAAXygEAHTACABbQAQEYNAAAGAwAdwN/AADBAME5ARQGDgkPFAUV/hz2FPAN7wYKgJYDZwAT/wr9CfoH9QPq/PL49PP56f4RAPsDfwAAqgjpD/MT+hgAFggMDQYSAVnhAP6n+vXy+/EF+Qz+WAoAFwV/AOnB6cEgAAkaKQAJ5iAA6j/qPgOAJgVdAA3V5gEIAF8FfwAA6CH/AJsfAABlIgEAGAYA0QV/AADB/8EeAAE/AD4OAJcGfwAAwQDBHAAAUxDhI8wdAAA/AD/jAAGr9BfYPgYAugh/AADB/8EfAAA/AD4NAPIIfwAAwf/BVQAAF8oBAB0wAgAW0AEBGDQAABgIAE8JfwAA6CH/AJsfAABlIgEAGAkAugl/ACu2AMwfAAE0K0rfAObT5y0NAI8KfwAAwf/BHwABLCADEQgNEgEY+Q75BvMG6wMHgK0KZwAQAAz8BfT89PX77/8SAAILfwD/rwPwCPEP9RL7HAESCAoLBxUBV+EA/qj58/L88wT3Df9XDgCHC38AAMH/wR0AAFMP4iTLHAAAPwA/5P8ArvYT10ANAA0MfwAAwf/BVQAAF8oBAR4wAf8W0QAAGTUBABcPADkKIgD2/fr2APcD+Q74+vX09gn0ExEHDQIK/w78CfoF',
  main: 'SwUQANoAcwDSk/P///wjAP8E8gELGiYADub1/wD8NQAABPYCzmsDgM8ASwAS2t4BKAACBXMA6vj29/r2/PT+6wLsBPUN8BL4Gv4aDQf9AvkEAAExCQH/BNEAAPwM///n/PL5+fb/9wT6CPsWACUEFQcLDAUT+g7yBu0FAf8o/AD7+eUJGQAGAHEAAPwL/wCa9f8A/CAA/wTxAQFeK5sFACZiAaX2/wD8MwD/BPcBAGYJAQAE2ADjt+FJDAAlAXEAAPwK/wCa9v8A/DIAAAT2AQBmCgEABBQAYwFxAAD8DPYAo/T/APwgAAAE8AEBV0yiBQAAbQ4BAATd/wH9D/8AxMlBFAAKAnEAAPwJ/wCa9////EoAEQQJBQcMAQj9DfQM7gUOBAgJAg/6DfYH8QQIgDICbAAR/gv2Afb/9vz5+vzu/gqAMgI5ABT+CPwF+wL4APD9+fn59/7wAB0AfQJxAAD8Cf8BugPzB/QM9xT6FwENBgoLBQ4CTgoBAAThAAD8D///t/js9vj2/fkB9gX6Cf0K/k8KAQAEDAD6AnEAAPwJ/wCa9////DMAAAT2AQBmCgEABBAAPANxAAD8Cf8Amvf///xfAP8m/QD87Pn39PzlAABmDAEABA8ApANxAAD8Cf8Amvf///xFAQ4EDggLEgQZ/BX1EvMJ7AcKgMwDbAAQ/Q32CO8D6f7s+e/09/L9+wAMAB8EcQAA/An/AJr3///8MwAABPYBAGYKAQAEFABdBHEA//wM9gCj9f///CEA/wTxAQFXS6MG/wBtDQEABN7/Af0P///FyUA=',
  bal: 'bgVZAKQCtAD2/vf79/j8+QD4AvsH+A/1//+4ALcA//8I7Q///9T69vPz9/ry+vj/+gP9BQIGDQsOBgkDAQHxD/j/9Pv4Bw4DCwYJCwEJ+AruDPX+8/n09f36//oC+wT7GOzw7//7AfsX6Qj6BP8NAAsDDgcHBQHrGfUBc10AAOfpDvX/7vb19vv3APcP6Aj4CvoK/gkBCQUHBgDmGvUAcg8BABP/Ae8A8BD9CQQJBgYH/xL4BAXtDgiA6wFtAAMABP78+fX59f0BBgUHDIB+AkcADgAL/AD09PT1+vf/9AP7BQAEAwcJCqcAiQStAPT7+gL9//T1//0E+QH1BvSkAKUApACkAADsMgAE8f/t/Pn8/Pn8+w/3BvsB+vn78wrtDfAX7hnwBgjoEPASCQUJBwUGBg0BCP8O+BU0AAT6BPcD8/7z/PX+/P4G/gP2Bv0B+/r99AH2BPoK9gb+DAIJBQgLBA0ADv0N+Q/3DC4BAZgZ9ABzMQEB0P//8v72+v37/vkA+gP6C/UL+Az/CAMFBQQKAg0nAAH/AN8Z9AFzGAEB/wCZGfQBc1MBAPba/ff6+PP89P7zAvkH9gr1GO0K/AoACgIMBhfkCAbqHAoLAgQACfsJ9gj7Afr/9vn6+AD9BvX0+/MA9gb6C/8MAxAHCgYDKAEBHEwAA/gC8v7z+/j8/fr+/A73BvoB+vj89wD8Ce8N8BnsGPEFCOoP9Qr5CQ8IBwgFCAQO/w39CvoMGQEAFLoBugDIIeoLCYCQBJYACwAP/BX3FPW3//oI/wcFBwSAGQRoACkAANDY/weA+QMjAAcA/ff8/PwC/gUBAwgAzQGqAPX4/PkH9gn6CgcGCfgKCAAzA6oA9fj8+Qf2CfoKBwYJ+ApdAP7/fQAA7FD/AOjpDvX/8vn19/f0//cG9AvxCPkI+wr+CQEIBAgHAeYZ9QFzG/8AmRn0AXR2AADp7/nv9OsR+QT7APf99/r3+Pr3//oB+wrvFecR8AUH9A35CvoL/QkADAMGBAMMAQ76+vb/+xDzEBQRDgHEGfUBcywABPoF8gH3//X89P78/AjzCPv6/fUA9wP6CfYI/A0CCAUHCAUMARD9D/oN9g4uAQGYF/UCAAByEAEAE/8BkACQAJAAB4A5AEgADP8J/AD09/fpFQICCYAlAD4AAgAW6vn9+f/3AfoD/QQABg==',
  pmc: 'PAboALkErQDt9/Lz//YH8IkAiACJAIkAiQCIAIkAAOwj/wDR8f34/Pr2//cD+Q/yCvoIAAkDBQUECQINKAEB3hj0AXNOAQD12/72+Pv1APQO8PHw/fcD9Af3DvIh6AYH7BD0DfsLAgsLDA0ICQMIAAT7APn7+fT3D/EJBQgIBQkBCPET7Q7z/+r2/AX/BgULCAMuAQEcIAABmBn0AXRqAADptgD6/fz5/+8I9BfsB/4NBQkMAQr7Dh0AAcMY9QJzKQAG9gT2APH67f/+/QjzCPv7/PQC8wvzB/0NAgkFCAsEDQAO/Q35D/cMLgEBmBn0AHNAAQXq/vX8+PX4+w/3BvsB+vn78wrtDfAX7hnwBgjoEPASEgwLEwAW+BUhAALJGecO9w8ADwgB6Rj1AXIaAQGYGfQBcxwBAZgY9AJ0dQAB6u747/PqE/oD+gD1+/H0+vYA9xPjHeIFCPIP9RP8CwMNBAQIAxH6Av758xHyDxMRDwHEGfUBc1gAAObpD/b/8vny9Pr3//YP6BLyCf4LAQ8LAeYZ9AE5AwcJChAIC/8F/AH4+vT3+e/3Eu8JAw4KCQsEC/4I+QruFPcG8gDv+AAVUwABmBn0AHMPAQAUqQCpAKkApCYHgMEElQAj+zvumf/7Cf8IBQUEgJgBaAAoAQDO2AEHgAkEaAAuAP/T9fTw+PUA+QQLgIwFRwAMAAz8APT29fT59P/2A/sHBAoJCQeArgI+AA0A/fH5+fcD+gkEBwaAdwEjAAcA/vj8+/sC/gU/AMMApwDm+w3wFQQM/wz5D++vAK8ArwAA7Az/AcoX6RH1DgAQCP/r8Pj3+RDyGAwG/gf4Afj69/j79/7tBfII8A79/v38Bfoe5hH6FQEPBwcHAwcACPwJ7hMAcBcAA8kd5Qr6Cf4UBhIQAwgAOw8BAZgZ9QByDwIAEuYC7xXwEPcEB4AkAGgALgAA1Pb07vf2APkEB4CdAGgAKQD/0fbz9Pr3APgE',
  chh: 'DwJkAMYBswD1/vr9+vz7+vz2//kC75YAlgCVAJYA/+sM/v75AfAE+Qz49fn79/71AvUE+Af4DfgJ/Q/9EwAXBQ8ICgoHDAQMAQ3/C/kP9wgBDVgAAODyC/IF6//w+QzoEAcLAAn8CvjQ5Q7qKRwB3xsAAWoTAQH/AdUG8gr4Cf0S/wwDAdgcAAFrVgAA7OUA8f74/fb4/Pn98wD0A/IJ6gf1FwkCAfkN+RL+CwIIBgcGAhkBAb8bAAFqGgEBlRwAAGoQAQAV6wH2GfQP8gcJgMcBnAAIAAf8BfgG8uIA/gf/CQIGGIAqAGsAMAAA9vT8+Pj9+f/1BPQJ9wr7Df35+fL66v/yBPkG/QkDCAcFDAIAFfID+QcACgiAHQFrABwAANb9/vT9+QL7BP8ICIBiAEwABQAD/QL4//j4AvoGAAc=',
  samb: 'bwR4AMsBswD1/vn99vf78wDzAveYAJf/AOsP///X6QD/H/0Q+Qr1BvIC8/71+vr4/w64AbcAAOonAAbxAPL8+fj+/AL5B/j/+v39/AD3BvQkyhkO4yUNBBP6Cv8PAgHTHAAAag4AAPQD9gX4B/oRDfkKAAkEBQYBBPoB3Pb7/Pr/9gX1BfsH/Ar+CAEIBAEPFwAB1RsAAQEAaRsBAJUcAAFrcgAA7rn/AesR/gb9BPsB9f77/Pz2/fYD+gX4De31AP8D+Qf2DPcQ+xUBDAQGBAkMAgcADPoPEwABvRsAAQAAahsBAJUcAAFqDwEBFesB9Rr1DfIICYDMAZwABwAH/Ab3BfPjAP0JAAkCBQiAQwBrAB8BAd7//vX88AACD/8KDgBtAK0A+v38+/76AfkD+wb8DAAFAwMEAgj/Bf0F+wSCAD8CgQAA6xL//9v5/fz4APUE9wb6Bv0K/gcBBwQBDxsAAdEcAABqRQEA9OH/9vv6+f76APQE9wX5+PP/7QbwDfMU9xn9BhbrBPQG+Qj/DQQHBgMHAQn+BP0C+wD6/fkW9gUHAwkACf4J+Az3Be4E7P79BwIFBQIrAQAgAQEd/wGWHAAAazQABvAA9f35+v38APYJ/AD2/P38//sF8ybGGQ7jJg8FCQgFCAIIAA3+Cv0HAQEf/wCXAf8bAAFrcgAA7rn/AOwS/Qb9BPoB9v77/Pz2/fYD+Qb5C+73//4J8A32EPsVARAHBwcEBwIQ/Qr8BhQBAb0bAAFqDwEBAf8VkACQAI//kAAEgG0CawAcAQDa5QA=',
  nagar: 'UQO/AMsBswD1/vn99vf78wDzAveYAJf/AOsP///X6QD/H/0Q+Qr1BvIC8/71+vr4/w64AbcAAOonAAbxAPL8+fj+/AL5B/j/+v39/AD3BvQkyhkO4yUNBBP6Cv8PAgHTHAAAag4AAPQD9gX4B/oRDfkKAAkEBQYBBPoB3Pb7/Pr/9gX1BfsH/Ar+CAEIBAEPFwAB1RsAAQEAaRsBAJUcAAFrcgAA7rn/AesR/gb9BPsB9f77/Pz2/fYD+gX4De31AP8D+Qf2DPcQ+xUBDAQGBAkMAgcADPoPEwABvRsAAQAAahsBAJUcAAFrUQAA5NH/+P76+/78//kB+AP5BfoH/Qj/BgEFAwASHQABxxsAAWojAQT6BPUB+P7x/v/3B/n++vv99gL3BfkJ+wn/DAIHBAUFBgsCCAEP/RH8ChkBAZUbAAEAAGo0AQbyAff+9/z8+f/7A/oG+P/4+v/3B/IkyhgP4yULAwYDCAcEBwIHAQ3+CvwJFQEAFY8AkAGPAPUa9Q3yCAmAzAGcAAcAB/wG9wXz4wD9CQAJAgUIgEMAawAfAQHe//71/PAAAg//Cg4AbQCtAPr9/Pv++gH5A/sG/AwABQMDBAII/wX9BfsE',
  pune4: 'OQI9AK0AtgDw+wjoDwMM/Qz1CPSVAJT/AOwK/gHVA/cI9gr7E/4PAwHc8/r9/QvwDQQG/gP6/vv8/fEA8gbvDfDxEvAV9xf+EgUIBQYJAw3+CvkK9wYBaRT/Ac8F8gz2FfwWBAwJBQwBCAAsEwEBlRwAAGoQAQAV6wHwHfMO8wcHgCMAawAdAADW/f70/fUF/gcHgI4AawAWAP/T/vr8/fcA+wYkABsChADs9QfzAfT69fL18gn5CQENBgznDPfy/e8D8gvzD/b2+Pr4/fQB9wnxDvgR/RIDDQcJCwMN/Qz4CvQIFhAGCQIIAAr8DfgLCYD6AS8AAwAG/AX3/fb3/PkC+gcCCgQAMwE5AADtVgH/Eg==',
  dek: 'MgKLABwAqADn+w3wFQQM/wz5EO+x/wDsR/8A+dv9+fz48v/2Avof5QoAIQwH/wL6/ff1+PL78v/0A/UF5Bf9/BDrDfUV9Qn+DgARBBALBwwBB/4G9Q/zDfL+4/j5AP0EAAkGCi4AARttAADm7A76Afn/8vn2+Pf1/voA+wb0CvIG+gv5Cf4LAQYDCQgB5hn0AT0HCQwHDQII/AH2Cu8L8wv5B/4KAAsFCAcA5hn0AQEAOAYKCAgLBggCB/4F+wD3+vX4+u73E+8KBA0JCQwDCQAG+grxEfML+wL1/+/5ARRPAE8AAOm3APn8/fv++QH0A/oI+BTvB/4MBQkLAQ38DR3/AMMa9QByDwIAEv8BiQCJAIkAiQDtGPIO9gUOgOUAaABsAQH/AOj/AOwN+wH5//f88PX0C/UF8/3x9gyAswBHAAsADPwB9PT09fr0//YD/AT/BAQJCQkMgDoBRwAMAAz8//P19fX69P/2A/wFAAUDBggJCYDUAT4ADgD98v37/P74AfsE/gUCBw==',
  dekE: '1AIiACsBgQD1/vP79fn19Pr0/PH/8wPsBfMH9gf5C/kN+wv+FgALAgwF+hb1/PP+9AL2BPkG+Qz9EgELBhAICAgEFAIU+gcX7gYkAJgBgQDy/fL69fj49vv2/PL/7wLwBfMH9Qn3CvoN+wv+FgALAgwF+hb1/PL++AHzBfgH+gr+CP8RAgsECQkJCAQRAgz+CvwHF+8GEgANAH8AAMH/wTAACgERBQ4IBwYICwcUAQ7/D/wN+wn4CfkF7AjuAguALABnABP/DPwK9wT4Au798Pjz8/n0/vQADwCRAH8A//8AwgDBVQAAF8oBAB0wAQABABbQAQEYNAAAGAoA+wF/AOnB6cEgAAobKAAK5SAA6j/pPwOACwJeAA3U5QEOAFoCfwAAwQDBHAAAUxDhI8wdAAA/AD/jAAGr9BfYPg==',
  jm: 'LwkwAEECrgD1/vX69/j69gP1CPX5/gfvAf4K/wDe9fry/wwPAgv4DfAS+Qb5APf89fb59f32AfsE+hHz3e4S8RYLEgwS+wwAwtgQ7zIjAOMZ9QFyEwAAmRn1AXIPAQAT5gLiJvcICIA6ApoABwAM+hTp2AH6CP0KAwYJgAkCagAFAAX8Avj59PX4+QsACQUIaABtBK4A9v72+/HwAPUK8v//ngCfAJ4AngD/7T8AP/8A6LMAFe0P/wP5//j8+/f79v/zBfAM6xj6/CbOCfgI/QkAFQYQDAQIAAbzEhoBAcMZ9AF0LQAE+gXyAff/9fz0/vz8CPMI+/r99QD3A/oJ9gj8DQIIBQcIBQwBEP0P+g32Di4BAZgY9AEBAXN2AAHq7vjv8+oT9QPu9/Lw//UG9BLpGOgFCO0W9xYCDgQECAMJ/gr7+fIR8g8TEQ8BxBr1AHITAQGYGfUBcg8CABLmAt8p+AYIgGcEmgAK/wr6E+rYAPgM/gcEBl4ASgitAPT7+gL9//T1//0E+QH1BvS1ALX/Ae0j/wDR6/r6+v34AvQM9Av4Df8IBAUGBRUnAAHeGfQBcxgBAZgZ9AFzUwEA9tr99/r48/z0AOwR6xjtCvwKABYIF+QIBuocDA8ACfsJ9gj1APb5+vgG8vT78wD2BvoL/wwDEAcKBgMoAQEcTAAD+ALy/vP7+Pb7/A73BvoB+vj88w/nEPAm5gQCAwXqD+4TDwgMEAQO/w33FhkBABS6AboAyCHqCwiAUQiWAAsAD/wp7Lf/+gj/BwUHBIDaB2gAKQAA0Nj/B4C6ByMABwD99/z8/AL+BQEDCACCA6oA9fn7+Af2CvoKBwUJ+gmMAP//fQAA7DD/A/IA8fny9/r7EPgG+gH6+fv0Ce4M8RPwH+sGCOMY9Q0LBQoID/cJ/QoBDAQB2Rn1AHJPAP/34f32+/fy/u0D9wb4GugC7fMB/f0A+Ab2B/oKAPr8EPEYDAj9BfoB+fz3+fr1/fUC8QbpE/n7D+8Q8xX3EAAOBAoHBgkADPsJ8BD0CfcD+//r9wUGAwgBCf0ODAIIBBPdDQbqJA4OAQv2D/oD+gH2+/b1B+/y/PMD+Af9CgIOAwcHCAkDIQEBGk0AA/gC8v7z+/j2+/wO9wb6Afr4/PMJ7w3wFu4a7wYI6g/uEw8JExMPBgv+A/wC+v75+/nt9A7wCQQMCQoP/g3zEO0Q7P/3FUUBARP+AZwAnQCcAAmAPgBoAC4BANz6+O/47wIDCwAN/A+BAPgEfQAA7CT//9Dy/vX5+/MB+gX5EvEF/gkACQQEBQYWJwAB3hj0AQEAck8AAPfb/fv++vn79AD3AvsM9PPy+/UF8gr0Kt8HB+4O8g77CgEMBwkMCQ4GCf8E+wD6+vj1+A/xBwQLCwQJAAfxEvAN9AHn9fsHAAgFCAYCMAEBHCD/AJkZ9AFzPwAE6f71+/j2+/wO9wb6Afr4/PMJ7w3wGewY8QUI6g/uExMMChECCv8M+Bck/wCZGPQBAQFzRQBFAADoswAV7Q//A/n/+Pz79/v2//MF8AzrGPr8Js4J+Aj9CQAVBhAMBAgABvMSGgEBwxn0AHMRAgAS/wGbAJoAmwCaAJsABIA1BWgAKAEAztgBB4AUBSMABwD++Pz7+wL+AwEE',
  dny: '5QkvAGwArgD2/vb79fb7+AH3CvL5/gfvAf4K/wDe9Pry/w0PAgf/Bukd+Ab6APf89PX37gH5BPoR893uEvEUChQNEfsNAMLYEO8yIwDjGfUBchIBAZgZ9QFyDwIAEuYC3yn4BgiAZgCaAAr/CvoT6tgA+Az+BwQGCIA1AGoACf0D9/z48vT5Cv8IBQpcAAEJrQD0+/cB9PX//QT5AfUG9LUAtQAA7CT//9Dt/Pr7/PcC8w3zCvkM/wkEBAUGFicAAd4Z9ABzGQEBmBn0AXNTAQD22v33+vjz/PQA7BHrGO0K/AoAFggX5AgG6hwMDwAJ+wn2CPUA9vn6+Aby9PvzAPYG+gv/DAMQBwoGAygBARxMAAXq/vP7+Pb7/A73BvoB+vj88w/nEPAm5gQCAwXqD+4TDwgMEAQO/w33FhkBABS6AboAyCHqCwiACAmWAAsAD/wp7Lf/+gj/BwUHBICRCGgAKAEBz9cAB4BwCCMABwD+9/z8+wL/BAEEPwDyAacA5vsN8BYEC/8P9wzxmQCaAJkAAOx4///qov8W7RH/CfMC9fj09PzvDPsB9PYC9Q7zHAAn3wcJ3BwQDQkR/wjtEycBAcMZ9ABzHAEBmBn0AXRqAADptwD29/7wB/MZ6wb+DQUJCwEM+w0dAAHDGfUAcg8BARPkAekc9Qr3BAeA6AE+AA0A/vH4+fkC+QgCCDsAbAJ+APj99vj59v33BfUS8uTxEvEiEwn93+739wD8BfkP8Qz6DAAKBQkIAfUZ9gByPQEF6v70/Pj1+fsP8gf8/PnxCe4R7B3qD/cDAQQG6BDwEg8JDBADCgAO9xgZAQAUuAC3AP//CO0K/wDg7/v7AQoOAA3pGvkFCIB1Am4AB/wD9vr29/j3Cv8JBQkIgJ0CLgAA+/v48vPw/fYEAgUHBXkAXwN9AADsJP//0PL+9fn78wH6BfkS8Q7+CQQEBQYWJwAB3hj0AXNPAAD32/37/vr5+/QA9w7v8/L79QXyCvQq3wcH4Bz7CgEMBwkMCQ4GCf8E+wD6+vj1+A/xEg8ECQAH8RLwDfQB5/X7BwAIBQgGAjABARwg/wCZGfQBcz8ABOn+9fv49vv8DvcG+gH6+PzzCe8N8BnsGPEFCOoP7hMTDAoRARb4FyT/AJkY9AJ0RQBFAADoswAV7Q//A/n/+Pz79/v2//MF8AzrGPr8Js4J+Aj9CQAVBhAMBAgABvMSGgEBwxn0AHMRAv8TmwCaAJsAmgCbAASAnANoACgBAM7YAQeAewMjAAcA/vj8+/sC/gMBBHQABgZ9AP/tDP4CyhbpEfUOABAIAOkZ9QJzGv8AmRn0AXRTAAD22v34+/Xt/egN7R3oCvwKABYIE+jy/+jzEfEUDAUABv0G+AD6/fn4+fT98ATwCfAO+fsW6Q72DPsU/w4ECwgGC/0O9A7xDQUG6hwMD/8L8g/1APb5+vgG8vT79AD3BPsG/BMEEgkKKwIBHGcAAObrDvQA8Pjz9Pr2APgO6RLxEf4LBQgHAOYZ9AE5BgoICAsGCAIH/gX7APb69ubxE+8KBA0JCg0DCf4I+wfkHPEB7vkAE1QBAZgZ9QByDwEAFJgAlwCYAJcAB4ArBmgALQAA1Pb07vf2APkEC4BhB0cADAAM/AD08/P2+/T/9wP7BQMLCAk=',
  tuk1: 'lQYxAHkAswD2/vb7+fn79ADxB+//yOkFCg8CEPsP9Qr1BOwA8fn39f73AfQL8RML+wwECAkBBPwC+v349vfw+OT2DegoDw/5zuYQ6T4mAd0cAAFrGv8AlhwAAGoQAQAV6wH2GfQP8wcIgHoAnAAIAAf8BvgF8uIA/ggACwoAXQGtAPb4/voB+QP7BvwMAAgHAQ34CS0A7gCCAADqJwAE+ALs/Pj4/vUJ/AD2/Pz4BPQnxRkO4yUNBBP6GQEB0xwAAWtWAADs1v74/fb4/Pn98wPmCeoH9RcJAgHyHwATBgcGAhkBAb8cAABqDwEAFqkAqgAGgDMBawAfAQDc9fzwAAEZ8AAdAoEAAOtL///t3P/1/ff7+PP+6QXrDuYZCvIe/hACBgYFBgIZAADE9fv7/AvwCwQI/gP7//v3+/IC9AbxDPDxDPQN+A37Ef4RAgwGCQoDCv8M/Aj0CgBpTAAA7vgD9ALs+/n7+fb97wPvCPQH+xX7EgQB6gEAGgABOQIHBAQFAwr+BvsC+f74/fz6/fb//+sUAA4FCgkGDgAR/Qn6CfkF9ATuAPX8ABNN/wGWGwABazMABfcC9wD4/fj2/fYJ+P/3+v/5BvIlyBkO4iYRBgwOAxX7EyD/AJYcAAFrHf8A3Pf7/fgC8Qj2CfwOAAcEAQ8bAAHRAQAbAABqHQEA2vj8/fkA9QT3DPcQ/wcDARAcAADRHAABa0UAAPTh//f8+vr9+f/2BPUG+Pj0/vAG7QzzFvYZ/QYW6wTyB/oJAAwEBgYDDwAF+wL7/fQW9gUIAwv9EfgK+AXuBOz+/QcCBQUCKgEBIR7/AZYbAAFrNP8G7gD5/fj2/fYJ+P/3+v/5BvIlyBkO4iYRBgwOAxX7EyD/AJYbAAJrcQAA7rr/AOsS/gr3APT8+vn89AL3B/gL7/f//QjyD/QP/BkCDgcFBgULABD6DRMAAb0cAABqEAIAFI4AjQCOAI0AjgCNAI4AjQCOAASAIARrABwBANrlAASAkwRrABwBANrkAAiAwAJIAAv/B/z+7fj68wL6CgIM',
  tuk2: 'egNTAK0CrgDv+/P2+vQB78EAwf8A6xL/ANz3+v34AvIG+Av6DgAHBAEPGwAB0RwAAGobAQCVHAABa0YAAPLn/vf89ff58QDrB/AO9Bn6EwII5gMAFwjzHQQL/g/7BvoD8P/4+wTu8//3BPsH/w4CBQQFCQQlAgEjOQAE/AP1APP++/z8+gD1CfX++vkB9SnAGQ7jJg8FDAwECgEJ/g38ChQBARWNAekX7gzoCAiAuAKYAAz/D/sX8LwA/wkDBQUFBIA6AmsAHAEA2uUACgBhAq0A9/r9+gD5A/oG+w0ACAgBC/kJcQD+/4IA/+sK/gHVA/cI9gr7E/4PAwHYHAABaxr/AZYcAABrSAAA8uf+8Pf38/3vBO0F+Av2EvoP/w0CBfHy9wrwDQQJ+wD7/Pv5/vYB8QfxDPDyEPAX9hP+EQMPCgYNAAv9CPsH9gfzGwQKAAr7C/sD9wLy/Pz9Be/6/vED+wT9CAENCQoLAh8BASNS///v9ATxAPj+9fr49P3wBO4N8RT6FQMB6xsAATwHCQoCBv0E+wL5/vr7+vL9/usVAAwECwkGDQAU9xH5BfUE7gD0/QARTQEBlRwAAGoQAv8VnwCgAJ8AoAAHgCMAawAdAADW/f70/fUF/gcKgDsBSAAIAAn7/+/9+/v99AH5CQENBQU=',
  patal: 'gARJADkErgD2/vb78fAA9Qry///AAL8A5x7xC+4B5fsN8BgEDf4L+AzxkgD//wDuav8B6u747vPpFPoC+P/z+PT0/PgC9hXiGuYFB/ER9Bf+DgQHBAMHAgj+Cvv68RDzDxISEAHEGfUBcxcAA8kd5Qr6Cf4MAggEEhADCAA7DwEBmBn1AHITAQGYGfUBcg8CABLmAt8p+AYIgDMEmgAK/wr6E+rYAPgM/gcEBgeA2QNoACkA/9H28/T69wD4BFMAqwGnAOf7DfAVBAz/DfgO8IkAigCJAIkA//8A7gz+AcwI9hDwEPYOABAIAOkZ9QFzG/8AmRn0AXRkAADpyP/x9fXs//QF9hXqE+8HB+sX+wr+CwIJBAYHBQsCJP8AxBn1AXMa/wCZGPQBAQFzPQA8AADp5uffGfUD9/zx8vjzAPgV5RHxCPsGAiAdIeYK/g0HCgkIDQII9BHpGP8YJwEBE9sB7hfyDvYFB4AkAGgALgAA1Pb07vf2APkECICLAT8ADP8S8u/u9/r2BfkLAw8LgNsBPgAFAAj8BPwD+f3x+vr3/fUE8Q0ODz4AMAJ+APf89vf47wX1EfLl8RLxEgkQCwn83+739wH6EO4M+Q7/CwUICAH2GfUBcjwBBPUB8f/5+/f2+fsP9wb6Afr4/PQK7RTqJuYD/gMEAwTpD+4TEgsJDQMIAQ79DvkNGQEAFLgAtwAH7Qv+AOD6/fX++wEKDgEJ/gXrGPcGCYA1Am0ABQEG/QT3+/b29vgI/QcDCgqAXwItAAMAAP38+fHx+P33APcEAQQIBg==',
  pp: '5gARAA0AfwAAwf/BHwABLBwCDQQIBQcHBgoCCv8Q/Qf5CfcG+APrAwuAKwBnABEAB/4G/AL8Afn/+v37+/36/u//EwCAAH8A//8AwgDBHgABAAEsFgEKAhEIBgYGCgMQ/wn9CPwH+gXyB+sDCICeAGcAEAAL/AX4APf9+vX67/8=',
  pp1: 'dwRnAK0AtgD1/vv9COgPAwz9DPUI9JUAlP8A7Ar+AdUD9wj2CvsT/g8DAdzz+v39C/AHAwYBBv4D+v77/P3xAPIG7w3w8gr1FvMM/Q7/DwIHAwgFBgkDDf4K+Qr3BgFpFP8BzwXyDPYV/BYEDAkFDAEIACwTAQGVAQAbAAFrNP8E+AL2APn9+Pr9/AD2Cfj/9/r/+QbyJcgZDuImEQYIBwQHAwsACvsSHQEBlRwAAGoOAgAU7QH1FvEQ8gjtA+v89/v7+vz3//kB+AX20QDvHfMO8wcJgDwBnAAJAAn8CfcH89oA+woACAMFCIAjAGsAHQAA1v3+9P37AfoE/gcHgI4AawAWAP/T/vr8/fcA+waWANABtgD1/vv9COgPAwz9C/cK8r3/AOwK/gHTB/II+g78DgAMAgHZHAAAa0z//+/o+/D59/f68gDrCPAO9RL6HwANAwkE+hXt++sA+AP6BP0F/ggDCggHDAQhBwEkGf8BlhwAAGoBARr/AJYcAAFrdP//8PEA8fnvB+wA8Pn28/75//AC9gbzD+8T9AIAERTqD/cP/wsCBgUFBwIL/f7tAPgBABsABBcEBQgCAbscAABqAQEo/wT1/fb6/O38Au8F8wvzD/gZ/RIEAuUbAABqHQEB2/j7/PgB9AT4C/gR/wcEAQ8bAAHRHAAAahABABWqAKkBqgDpFOYO4QnkA+X98fv2+vv7+/cA7uMA8Bz3C/MJ7ATx/vr9COkB/woCCQEH/Qv3CfK9ALwA7x3zDvMHCoAAA5gAFAAU/Rf4FPWVAP8CAQYEBggFB4DbAWsAHAAA1v399P75AvwEDYDBA2sAGAAAzPr7+P3tAfkE+ggAAwgCCQUGCAMOBIAvBGsAHAEA2uUABwBdAvz/2N4O8hwWH+sKDAAC',
  bh: 'iwAnABgAfgD4/Pf2/fYB+wf4F+wI/wD18f32+v37/vgB+AL9CvYM9wz/CAMFBQQJAg4dAAH/AN8Z9AFzDgEAFLQACOwc/wDQ4///AQAm9AzqEvoCCYAiAGwABAAE/QHv///0APoD/wYDBQeAJAAjAAcA/vj8+/sC/gUCBA==',
  bh1: 'pgSUAP8BtgD2/vr9CegPAwz9CvcK8r4A/+sK/gHUBvMI+Qv8Ev8NAgDZHAABa0z//+/n+/H59vb68QHsB/IN9RT5HwAWB/kW7vrrAPIH/Af/BgIJCQgQBR0GACMBARn/AJYcAAFrG/8AlhwAAWtz///w8QDx+e8H7AD1/Pr8+PX99wDuB+0N8BbyEhTrD/YQAAwCBQUEBgIH/wX9/vQA8hsAAg4DCgQEBwIBuxwAAWsnAAL+BPX99/b78f0B8gTzC/EQ9xr9EgQB5QEAGwAAah0BAdv3+/35APUE9wz3Ef8HBAEPGwAB0RwAAGoQAv8VqgCpAKoA6hTmDuAJ5APm/fH79/v5+fz5//cB9uMA8Bv2DfEJ7wP0//f9COcPAwz9C/YJ870AvADuHvUM8QgJgC8DmAAVABP9GPgU9ZQAAAYFCAgFCIAKAmsAHQAA1v3+9P37AfoE/gcMgPEDawAYAADL+Pv5/vIA+AL4CP4FDwYJCgMOBIBfBGsAHAEA2uUAfgAdAIMA8Pv19P3zBO8H9gT9AgAPDfkKAAYCBgYDBf4C+ADg+Pz7+v74A/YK9Qj9Cf8JAgQDAQ8YAAHVHAAAazQABvAA9f35+v38APYJ/AD2/P38//sF8ybGGQ7jJg8FCQgFCAIIAA37EQEBDgAA9gP0BvYH+xAN+QsBCgYEBf4D9wDh+Pz7+/74AvYL9BD8BwEHBAEPFwAC1RsAAWs0/wT4AvYA+f34+v38APYJ+P/3+v/5BvIlyBkP4iURBggHBAcDCwAK+xMUAQAUtwC3AADsD/4A2P//6QD/IP4N+Qz0BvMC9v/2/Pj5/wu4ALcA/+sP/gDY6P//JvsO+gb3BQcAjQL8/9jg//4O8h0WH+sKDQ==',
  petrol: 'mgFiABgAtgDw+wnoDwMM/Qr3CvK+AP/rCv4B1AbzCPkL/BL/DQIA2RwAAWtLAADu5/vx+fPw/O8E7gzxEfcX/RYCEQb6FP8C8/vx/u8D9Qn+CAEHAwYJBisKACQa/wCWGwACa3MAAO/xAPH58wbwAvP+9fr6+vrz//AC9QbzC/IO9gv7ERTvC/QO/QsCCwgGDf8D/v3mGwAFFwQFCAIBuxwAAGoPAQAWrgCtAPEb9g3xCe8D6/wI5w8DDP0L9gnzvAC8APEb8w/xCAeAIwBrAB0AANb9/vT99QX+BwYApgD8/9feDvIdFh/rCg0=',
  diesel: '1QGBAPIAtgDw+wjpEAIL/Qr4CvG6ALoA6RjjEO0E7QD0/vL6+fr69gDs8f4A7RD+AJYcAAFrTf8A9uH/7/n6+P7xBvIP8wT+EQIP/wb9Afn3+u0A8gTwCfXtB/oN+g78E/4VAw0GCg0BEfsL9QnxBOP//AYBBgcCLwEBIUr/APfc/Pb6+/UC7gX4CvcH/BkBCfr++PX88P/xDvf++vkA9gL8CPkO+hLlFg3xDxUFDAgGDAAODP8LAQHbHAAAa3MAAO/xAPH58wbwAvT+8/n6+fv0AecN6Qz1EfcRFO4M9wr7DwIKCAYN/wP+/eYbAAYYBAUHAQG7HAAAahACABSuAa0A8BzxEPQGCIA9AJgAF/wR9wv3uAAACQQHBwQKgPoAawAfAQDU+P3y/toD7f/9BwQGLwI=',
  power: 'EgNdAJABtgDw+wjoDwMM/Qv3CvK9/wDsCv4B0wfyCPoO/BoCAdkcAABrTP8A8OT58vn08f3wBOwL8hH3F/0XAhAG+hXk+u4D9Qr/DgYJCQQoCQEkGf8BlhwAAGtzAADv8QDx+fMG8AL0/vP5+vn79AHnDekM9RH3ERTuDPcK+w8CCggGDf8D/v3mGwAGGAQFBwEBuxwAAGoQAgAUrgGtAPAc9wvzCewE8f76/QjpFAIH/Qv3CfK9ALwA7x3zDvMHB4CbAWsAHAAA1v399P75AvwESQD5ALMA7Pv19vvwAfgF9rkAuf8A7A/+ANfoAP8j/gv5C/UG6QHx+ffxAe0I8gf8Dw36Cf8HAwcIAQT3AOD4/Pr4APUF9gz4Ev8HBAEPGAAA1RwAAWoaAQGVGwABajQBBfcC9wD4/fj2/fYJ+P/3+v/5BvIlyBkO4iYRBgwOAxX7Eh0BAZUcAABqDgIAFO0B8hrsEfMFCYD8AJwACQAJ/An3B/PaAPsKAAgDBQYAHQL8/9jeDvIcFh/rCg4=',
  d1: 'TAIjAC8BhADs9QfyAfX69fL28Qn6CQAJBhDoC/fz/e4D8grzEPb1+Pv4/fcB9AnxDvgS/REDDQcJDAIM/gv5CvMJFA4JEAEM/A74CwiADgEvAAb+B/gA9/n59wD5BgEMIwCBAYQA+O/88f/uA/II8w/3Ef0WBgTz//X59vP4DOwJAhILBQcECwEL/gz0GAQL/w38BvkE8P/7/Pz4BvD3/PUC+Qn/DgMNCBMaADIAgwDs+vf4/Pn99AL0BvUN9ez4/+0T9Q32B/YA9hn2BA78EfgK6w8XDQ0MCRIAEfsM9grxBgiANQBtAAf+Bfj/9Pf29Qn9CQMJLAAWAoMA7Pv2+Pz5/fQD8wb4Cvr2+vn3/fYB8QbzDfYR+xYBCOUCABUH9RwFC/4Q+wX6AvH++/wE8/f+9AT9Bf4HAwkIBh8DABXhAvkF/gkDBwgECgAP/QYU7wUQAJgAagDt+vLz+u4B6gfxDfUQ+xsCDwgKDwMO/hb6DPQL8QUOgJwAVAAJ/wX9BPkC+P7u+/r5/fkA+QP8B/4IAxMFBgsAYAEiAPj++vv9+QD4A/kF/A7+CgcCDvkL',
  d2: '8QEXACcAgwDz+/X2+/QA8QntJNoD+QD3+PUT7Q4OBQ0ACvkR7BYOBgoKBAoAEPsL9AvyBQmALgBtAAr/A/wC+fz19fv7Bv0KAwgbAJsAgwD1/vX79PL99APyB/UL9+z4/+0Y8gv2BPkA9hn2AwUCCfsR9wvsDhYMDw4IEAAT+wz1CvIFCICdAG0ACf0E9f73+Pf2B/wIAgwdAH4BgAD45P3hA+kJ7A7yFfgZABQIDQ4IFwAX+BP0CfAD7vz3+PvyAPQD9w3yE/j0+PAB9Aj7CPsOAiIJIAeAvQFRAAf/BPoB7PgD+Qf/DBAAKwFqAOz68/T57AHsBvIO8xD7EwAQBQ0MBxIAE/kS9QvwBg6ALwFUAAz9BfkC+AD2/fb8+/n8+QH6A/oM/wkDDQUGCwDlACIA+P76+/35APgD+QX8Dv4KBwIO+Qs=',
  d3: 'KAIaADIAgwDs+vf4/Pn99AL0BvUN9ez4/+0T9Q32B/YA9hn2BA78EfgK6w8XDQ0MCRIAEfsM9grxBgiANQBtAAf+Bfj/9Pf29Qn9CQMJGwCcAIMA9f71+/Ty/fQD8gf1C/fs+P/tGPIL9gT5APYZ9gMFAgn7EfcL7A4WDA8OCBAAE/sM9QryBQiAngBtAAn9BPX+9/j39gf8CAIMLAD6AIMA8P3y+QrtEAYKAQf8BPr/9fv7+f3r/gDrF/8I/gb7AfX59vT+/AHzDfj/9/r+9gT2B/sM/BnhFA/vDwwECwcFBgULAQv8DfoI9QcJBgUHAxH8DPcK8QcYAIMBgwDx+vb2+/IB8QruI9sD9//5+PYU7QoJBgkCBwAO+RDsFRAHCAgFDQAM+g72CfAGCYCJAW0ABwAE/gX3/PX1+voH/gkCBxgA6QGDAPH69vb78gHxCu4j2wP3//n49hTtCgkGCQIHAA75EOwVEAcICAUNAAz6DvYJ8AYJgO8BbQAHAAT+Bff89fX6+gf+CQIHDABQASIA+f76+/36APcC+gX7Dv4KBgMHAAj6Cg==',
  puc: 'qANWAGADswDu+/b2+/EC7ZYAlQCW/5UAAetd/wDI+fzr/vgE/QcBBgUGEwIAFrYAAOsY/vz3APUG8wj5DPsN/g0ADwQB5xsAAWoaAQGVHAABa2gAAcf5/Ov++AT9BwEGBQYTAgAWtgAA6xj+/PcA9QbzCPkM+w3+DQAPBAHnGwACaxT/Ac8F8gz2FfwWBAwJBQwBCAAsEwEBlRwAAGobAQGVGwABahACABTrAfUa9A7zBweAYQOcAAcAB/wM6uIA/REBBQeAAANrABYA/9P++vz99wD7Bh0AOAGBAOj59fn19Pr0/PH/8wPsDOkS8hj5IQIMBfoW9fzz/vQC9gT5BvkM/RIBCwYQCAgIBBQCFPoHF+4GDQANAH8AAMH/wR8AASwcAhUJDRECCv8Q9hDvCesDB4ArAGcAEQAN+gP1/PX1++//EgCAAH8A/68D8AjxD/US+xwBEggKCwcVAVfhAP6o+fPy/PME9w3/Vw==',
  hava: 'RgZWAI8BtgDw+wnoDwML/Qv3CvK/AL7/AOsS/wDc+fz8+gHuCvUP/A0EARAbAAHRHAABaxv/AJYcAAFrFP8B1AT2BvkI+wz9DQANAwHYGwAAOwgGEAAG/AL5/vj7+/L7BekQAg0GCAcHDQAV+Q74B/IF8ADy+wAYRgBGAADs1v74/fb4/Pn98wPmCeoH9RcJAgHyHwATBgcGAhkBAb8cAABqDwEAFp0AngCdAPAc9Q3wCQSAYgFrABwBANrlAAaABAJrAB0AANf6+/IA+QZjAPEFtgDw+wjoDwMM/Qz1CPSuAK7/AOwK/gDi+v3oAAkNARD8C/YK9QXwAu/+8/v//gfuDQQLAQb9BfsB9vr4+P3v/wDrGf0H+QL2+/j2/PIB8gX47Qr7EPwUAA0DDQgFCAIS/AsW/wDOHAABahoBAZUcAABqRQEB9d799/v7+f7xCu738v/wBfAO8RX3Gf0FFuwE8gf6CP8NBAUGBBD/BfwC+vz1F/YHDv4V/Af2CO0F6v/+BwIEBQIqAQAgEwEBFecB8B3zDvMHLwCnBLMA7/v29/v0AemoAKgAqAD/6wr+AN0D8Qj1C/oT/g8DAdgcAABqGwEAlRwAAWsV/wDUAvQE+A72E/0WBAsJBg8BMRMBAZUbAAFqGgEBlRwAAGoQAQAV6wH2GfQP8wcHgKgEnAAIAAf8C+riAP4IAAsHgKUDawAdAADW/f70/fUF/gcHgEcEawAWAADV/vn8/PcA+wVCAP7/ggAA6jr///Xe/vX4/PcB8Qjz9/AB6wnvEvQQ+xT+BhQAAugF8Qr+BgAKBggKAwr+BvgA+v35FPcDAAUIAgr/DPwJ+gfuB+8B9f79BgEEBgQrAQEhUf8A8fYD8wHw/ff79fH98QXtDfIM+w7+EgMB7BsAAGobAQGVHAAAahACABSnAKYBCICQAEkADAAK+//t+PjzAfYIAQ8LAD0DVAD4/vr7/fkA+AP5BfwO/goHAg75Cw==',
  mdek: 'xQR+ABgAtgD2/vr9CegPAwv9C/cK8r4A/+tC/wH14f/z/Pb2/voA8wjyDvUeAQn9A/v//Pv88v7sBO0J9e0P9xT6Hf8RBAwJBQoBC/0L+Qn3BfUD4QD8BwIFBQExAQEhTQAA7vgD9AL4//T8+fv59v3vA+8I9Af7C/wK/xIEAeoBABoAATkCBwYGCwD/8wLyBfYI+Ar7C/4KAAsEAeobAAE5BAoHBAr+BvsC+f74/fz6/fb//+sUABEHCgwEEfwS+gn5BfUE9wHy/vn9ABNDAEIAAOTR//j++PcA8QP5BfoH/Qj/CwQAEh0AAcccAABqDwEAFp4AngCdAJ4A8Bz2DO8KCYDGAGsATAEA7vgD8wLv/PAD9//0/AmAmQBIAAv/B/z+7fj68wL8BP4GAgwJgAEBSAAL/wf8/u34+vMC/AT+BgIMbABHAq8A7fzv+Pn5/Pn/9QL48v8A6xD/AJYcAAFrcQAA7rn/AesS/gn4AfT6+Pf99gL4CPkK7fYH8g/zEPsVARIICQwCBgAO+g4TAAK9GwABax3/ANz3+v31AvUK9Qj9DQAHBAEPGwAB0QEAGwABay0AAvwD7/zz+v76CvoB9vz9+APxB/AG9wz0C/kQ+iP9GQUC+RsAAWsa/wGWHAAAa1EAAOTR//j++PcA8QP5BfoH/Qj/CwQAEh0AAccbAAFqGgEBlRwAAGoQAQAVmQCZAJgBmQCZAOkU5g7aCgmATAKYABUAE/0Y+BT1lAAABgUICAUEgAADawAcAQDa5QAXgIQDawA4AQD07gHx+fn3/fMD8wf2EPkRAQD46frpAe4G9gf6B/4FCAEKBAcIBAgCDwiAsQNOAAz/AO3+/vYB+gT/CQIF',
  mdekE: 'KwcdACsBgQDo+fX59fT69Pzx//MD7AzpEvIY+SECDAX6FvX88/70AvYE+Qb5DP0SAQsGEAgICAQUAhT6BxfuBh0AmAGBAPL98vr1+Pj29+j/7wLwBfMH9RPxGPkhAgwF+hb1/PL++AHzBfgH+gr9GQYUCQkIBBECFvoHF+8GJABCA4EA7/z1+/X49vP68v70AOwE8AfzCPcX8w/9FwAbBgMC/0HP/wDqFP//5fAA9gL1CPsI/A8AEwMMBgoIBw4FFP8P/AYS/gPvBQ0ADQB/AADB/8E6AREFDggPEQcUAB33FvEO7AjuAgqALABnABP/DPwK9wT4Au798Pjz8/no/g4AkQB/AADB/8FVAAAXygEAHTABAAEAFtABARg0AAAYCgD7AX8A6cHpwSAAChsoAArlIADqP+k/A4ALAl4ADdTlAQ4AWgJ/AADBAMEcAABTEOEjzB0AAD8AP+MAAav0F9g+CQB/A38AK7UAzR8AADMtS94A59PnLREADQR/APzB+8EcAAReCdsSxxgAG18EoR0A/D/7P9kA6Kv4IPA1DQCtBH8AAMH/wR8AACkKCiLNJgDPRy032gDZz/8xDgAqBX8AAMH/wR8AATUpAAHLHwAAPwA/4QD/z9cA/zEKANAFfwDpwenBIAAJGikBCeUhAOo/6T4DgOAFXgAN1eb/DgAvBn8AAMH/wR0AAFMP4iTLHAAAPwA/5P8ArvYT10AKANkGfwDpwejBIQAJGygACuUgAOo/6T8DgOgGXQAN1eYB',
  msam: 'CQZaAMYBswDv+/X2++8C75YAlgCVAJYA/+sM/v75AfAE+Qz49fn79/71AvUE+Af4FvUP/RMAFwUPCAoKBwwEDAAY+Q/3CAENWAAA4PIL8gXr//D5DOgQBwsAE/TQ5Q7qKRwB3xsAAWoTAQH/AdUG8gr4Cf0S/wwDAdgcAAFrVgAA7Nb++P32+Pz5/fMD5gnqB/UXCQIB8h8AEwYHBgIZAQG/GwABahoBAZUcAABqEAEAFesB9hn0D/IHCIDHAZwACAAH/AX4BvLiAP0QAgYYgCoAawAwAAD29Pz4+P35//UE9An3CvsN/fn58vrq//IE+Qb9CQMIBwUMAgAV8gP5BwAKCIAdAWsAHAAA1v3+9P35AvsE/wgHgGIATAAI/QL4//j4AvoGAAdqAAcEswDv+/b3+/QB6ZgAmP8A6w///9foAP8m/gj5C/UG8gLz/vX6+vj+D7gAt/8A7Cj/BvD/8fv69wD4CPj/9/oA9Sq/GQ7jJQ0EE/oZAQHTHAAAag4AAPQC+AX3CPkQDfoK/wYDBwgCBPgB3vb7+/gA9gT3DfcS/wgEAA8YAAHVGwABahoBAZUcAAFrcgAA7rn/AOwS/Qb9BPoB9vr39v32A/kG+Qvt9QnwDfYQ+xUBEAcLDgIQ/Qr8BhQBAb0bAAFqGgEBlRwAAGoQAQAV6wH2GfQP8wcIgAgEnAAIAAf8BvgF8uIA/ggACwaAgAJrAB8BANz0/PEAARcKAKoCrQD3+v36APkD+gb7DQAICAEL+QlQAHwEggAA6i//CfwD+wD2+vn2/fH/AOwT/gz7Bfb99fj78gD2BfcK7/UE+Qj3EfcR/hECDwgJCwQP/Q74C/YGCgcFCQAO/Ao9///26P34+vz4//kC+Az19/j99gL0BvcL+Qr9Hf8SBQL1HAABAQFtG/8AlgEAGwABa1AAAeTQ//j++/z9+gHvCPYG/Qr/CQMAEx0AAcccAABqEAEAFZ0AnAGdABCAKAVrAA4AALfw+egA+QQABwYDGgEAE+IC/AMABwICCAIZAA==',
  msamE: 'HgsdAEAAgQDy/fL69fj49vfo/+8C8AXzB/UT8Rj5IQIMBfoW9fzy/vgB8wX4B/oK/RkGFAkJCAQRAhb6BxfvBiEAJQWBAO369Pb68gDwAvkH9hD2HvQG+gH5+fn0/vEC7Ab56hn4Hf8TBg0LBg4AD/wK9gvTFP0GAQYHBgoCEP0P+wcW6QgOAIAAfwAAwf/BHwABNSkAAcsfAAA/AD/iAP/Q1v//MQ4AAwF/AADB/8EfAAE1KQAByx8AAD8AP+IA/9DW//8xCgCpAX8A6cHpwSAAChsoAArlIADqP+k/A4C5AV4ADdTlAQgA8gF/AP/oIv8Amx4AAWUhAQEYDwBjAn8AAMH/wR8AACwLARjTIwDjMg4LCBAAEvgR+AfwBgiAgQJnABEACvwE+QH7/PX2++//CgD7An8A6cHpwSAACRopAQnlIQDqP+k+A4ALA14ADdXm/w4AWgN/AADB/8EfAAEsHAIVCQcHBgoCCv8Q9hDvCesDB4B4A2cAEQAN+gP1/PX1++//CgDkA38A6cHpwSAACRopAQnlIQDqP+k+A4D0A14ADdXm/wgALAR/AADoIf8Amx8AAGUiAQEYBgCeBH8AAMH/wR8AAD8APgoAlQV/AOnB6cEgAAkaKQEJ5SEA6j/pPgOApQVeAA3V5v8RAPwFfwD8wfvBHAAFWwrYEM4B/xcAG10Eox0A/D/7P9n/6a3nVBIAnAZ/AADB/8E5AA0DDAYLDAMLAAr8CvgI9AYNCAYKARD6DPQJ8wQHgLoGZwAQAAn9BPr+9vn77f8HgLsGNgAT/wj9Bff99fX77v8OABAHfwAAwQDBHwABNSkAAcsfAAA/AD/hAP/P1wD+MQoAtwd/AOnB6cEgAAkaKQAJ5iAA6j/qPgOAxgddAA3V5gELABgIfwD/iP74/fvy+wDpFwMNBwkMBRMBeAYAUQh/AADBAMEeAAE/AD4TALkIfwD/rwPwCPEP9RL7HAESCAoLBxUBV+EA/qj58/L88wT8BPsJ/1cNAD4JfwAAwf/BOgERBQ4IDxEHFAAd9xbxDuwI7gIKgF0JZwAT/wz8CvcE+ALu/fD48/P56P4JALAJfwArtgDMHwABNCtK3wDm0+ctCgBGCn8A6cHpwSAACRopAQnlIQDqP+k+A4BWCl4ADdXm/w4ApQp/AADB/8EdAP9VEOAjyx0AAD8AP+QAAKz0F9k9',
  pm: 'PwI+AK0AtgD1/vv9COgPAwz9DPUI9JUAlP8A7Ar+AdUD9wj2CvsT/g8DAdzz+v39C/ANBAb+A/r++/z98QDyBu8N8PES8BX3F/4SBQgFBgkDDf4K+Qr3BgFpFP8BzwXyDPYV/BYEDAkFDAEIACwTAQGVHAAAahABABXrAfAd8w7zBwiAIwBrAB0AANb9/vT9+wH6BP4HB4COAGsAFgD/0/76/P33APsGSABOAbYA9f77/QjoDwMM/Qv3CvK0/wDsEv4A3Pj7/PUC9Qb3DPoNAAcDARAbAAHRHAABa0sAAO7g+Pf7+Pj68gDrBvMH+BL2GP0dBAkE+hXt+/T/9AL5A/oG/gX/CgUICwYoCQEkGQAAlR0AAGoPAQEV6wHwHPEQ9AbyAvD++v0J6A4DDP0L9wnyvQC8AO8d8w7zBwSAWAFrAB0A/9vlAAcA2wH8/9jeDvIcFh/rCgwAAg==',
  bus: 'IAV+ABgAtgD2/vr9CegPAwv9C/cK8r4A/+tC/wH14f/z/Pb2/voA8wjyDvUeAQn9A/v//Pv88v7sBO0J9e0P9xT6Hf8RBAwJBQoBC/0L+Qn3BfUD4QD8BwIFBQExAQEhTQAA7vgD9AL4//T8+fv59v3vA+8I9Af7C/wK/xIEAeoBABoAATkCBwYGCwD/8wLyBfYI+Ar7C/4KAAsEAeobAAE5BAoHBAr+BvsC+f74/fz6/fb//+sUABEHCgwEEfwS+gn5BfUE9wHy/vn9ABNDAEIAAOTR//j++PcA8QP5BfoH/Qj/CwQAEh0AAcccAABqDwEAFp4AngCdAJ4A8Bz2DO8KCYDGAGsATAEA7vgD8wLv/PAD9//0/AmAmQBIAAv/B/z+7fj68wL8BP4GAgwJgAEBSAAL/wf8/u34+vMC/AT+BgIMqQCCA4MA8Pv3+Pv1APQD+AX5EgcCAf0HAAgDBQQBBP8E+wD3/vv19vD78f4A+/z/9AIDEP4N/AoLAgAUkQCRAJEAAOwB/0f///H3A/EB8/70+vXy/fAE7Qj1B/wK/A7+FAQB6xwAAGozAQbwAPX9+Pf99Qn4//j7/vkF8ybHGQ7jJQ0EE/oZAQHTHAABazMAAv0E7f31/Pz6APsC+gb5//j7//YF9SfHGRHgJAwDE/kUAA3yE/ga/xMGAeYcAAFrG/8AlhwAAWtQAADkzP73+v30AvYE+Qf7Cv4MAwATHv8AyAEAGwABa0sAAe7zBPEA9Pz4+vr3/fcB7QnvDPgS/REDAesbAAA6BQkGAwv/BfwD+v/3/Pv5/ff//+sUABIICQwDD/4Q9w32BvED9f/2/P8SQwIAFKUApQGkAKUA/7Pz+er+9AT6BhIGDwsIDwER+w33CfQFBoDAAmsAHwEA3PT88QABFwSAPwJJAAkAC/v+7QiAsgRIAAgACfv/7vj58wH6CgINBYAzAkMAE+b0AfgG/gs=',
  bays: 'CgdoAHQBtgDw+wnoDwMM/Qv2CfOZAJgAmQCYAADqKAAF8gDy/Pn3/vYI+f/4+//0K78aEOAkDAMT+RUAC/AQ+A/+EQQB6xwAAGobAQGVGwABajQBBvH+7vb89Qn4//j7/vkE9SfEGQ7jJhIHCw4CF/wQIwAE+gXt/vH+//cH+f76+/32AvcF+Qn7Cf8TBgsQAxf9EfwKGQEBlRsAAWpMAQDu3/jv8vrxAewH8gb6EvYa/RsECQT5Fu766wDyB/sOBAsHBS0LACMOAQEVwgHBAPEb8w/xCAuAQwBrAFUBAfHuA+3+8Pb48Oz//gECCAAQCYCDAEkADAAK+//u+PjyAPgH/w4EBzYADAO2APD7COgPAwz9DfQH9asAqv8B60H//+/zBPEA9Pz19vrtA+wI9A74E/4NBAHqGwABOQQKBwQK/gb7Avn++P38+v32///rFAARBwoMBBH8EvMO7AXr+wATTAABlRwAAGoQAQAV7AHvHfMO8wcIgLgCSAAL/wf8/u34+vMC+goCDG0AgwODAPL89vj79gDwB/MTBwEC/QcABgIFBQIE/wT7//P09eH5BOkM8BP2HP4VBgHmHAAAazMAA/wF7vz09v32CfwA9vz89wbxKcgZD98lCwMKBQjxCfoJ/gYS+AoABQQDB/8F+QzTGwf2KfkP9wj1BOv/9vr7GEcARwAA9OEA8vv49/3yBvAM9Qj8EAIQ/wb8//j4/O0A9QPtCfXtGvMQ/RUAFwcLDQET/An5B+0H4gD8BwIFBQExAQAgEQIAFJwAnQCcAP+19vnt/PID9ggWCA0LBw8AEPwL9gr0BVQAOgWCAADqQf//7/QE8QDt+Pj0/fAE7g3xFPoVAwDrHAABPAcJCgIG/QT7Avn++vv68v3+6xUADAQLCQYNABT3Ee4J7gD0/QESTAAClRsAAWtO/wDi8Av0BOv/7/gM6hEGCgEU89DmDekqHAHfGwABa3EAAO65/wHrEf4K+AH1+vf2/fYD8hLt9ArvDPcQ+xUBEggJDAIT+g8TAAG9HAAAahACABSMAIwBiwAIgGoFSAAIAAn7/+/4+PQB+QkBDQ==',
  post: 'Swl9ACQIuADv+PjyAO8I8YwAjf+MAADrQf8A7/ME8QD0/Pf5+O8A8QP2CPQN+BL+DwMB6xsAADoFCQYDC/8F/AP6//f8+/n99///6xQAEggJDAMP/hD3DfYG8QPr+/8STQEBlRsAAWooAQX3//X4+u38A+wH8gv1EPkX/hEEAeUbAAFqGgEBlRwAAWtzAADv8QDx+fMG8ALz/vX6+vr68//wAvUG8wvyDvYL+xEU7wv0Dv0LAgsIBg3/A/795hsABRcEBQgCAbsbAAFqKAEF9v71+fvt/APsCe8M9hH6FP8QBADlHAABag8BABagAKAAoAD5CwAOAwQHAw7+BxPxBQuAxgdrABgA/8vy+fIA+QL5BfwIDwYJCwISC4AICWsAGAAAzPz89vzrAvgG/QYQCAgKAhEIgOgGSAAIAAn7/+74+fMB+goCDXMAGAC2APD7CegPAwv9C/cK8r4A/+tC/wH14f/z/Pb2/u0I8g71HgEJ/QP7//z7/PL+7ATtCfXtD/cU+h3/EQQMCQUKAQv9C/kJ7AjhAPwHAgUFATEBASFNAADu+AP0Auz7+fv59v3vA+8I9Af7FfsSBALqGgABOQIHBgYLAP/zAvIF9gj4CvsL/goACwQB6hsAATkECgcECv4G+wL5/vj9/Pr99v//6xQAEQcKDAQR/BLzDuwF6/sAE0MAQgAA5NH/+P749wDxCPMP/AsEABIdAAHHHAAAag8BABaeAJ4AnQCeAPAc9gzvCgiAxgBrAEwBAO74A/MC7/znAvT8CICZAEgAC/8H/P7t+PrzAvoKAgwIgAEBSAAL/wf8/u34+vMC+goCDGUARwKvAO387/j18v/1Avjy/wDrEP8AlhwAAWtxAADuuf8B6xL+CfgB9Pr49/32AvgI+Qrt9gfyD/MQ+xUBEggJDAIU+g4TAAK9GwABax3/ANz3+v31AvUK9Qj9DQAHBAEPGwAC0RsAAWstAAL8A+/88/r++gr6Afb8/fgD8QfwEusb8yP9GQUC+RsAAWsa/wGWHAAAa1EAAOTR//j++PcA8QjzD/wLBAASHQABxxsAAWoaAQGVHAAAahABABWZAJkAmAGZAJkA6RTmDtoKCYBMApgAFQAT/Rj4FPWUAAAGBQgIBQSAAANrABwBANrlABWAhANrADgBAPTuAfH5+ff98wPzB/YQ+REBAPjp+ukB7gbwDv4FEgUHCAQIAg8GgLEDTgAM//7r9gH6BP8JTADxBIIAAOpA/wDw5/rx+fX1+/MA7wT0DPIQ+B39EAIRBvkW7vrrAPIH+woCDAcHDQUhBwEkE/8B0wnwBvwO/A4ADAIB2RwAAGsb/wGWGwABa3MAAO/xAPH58wbwAvP+9fr6+vrz//AC9QbzC/IO9gv7ERTvC/QO/QsCCwgGDf8D/v3mGwAFFwQFCAIBuxwAAGoPAQAWmQCZAJkAB4B9BWsAHAAA1v399P75AvwE',
  katta: 'SASYAPv/fQD//wDuAf9P/wDo6Q71//T69Pf39P72B/MK8hD0Ef4JBAoHAOcY9QIAADcFCgkJCwYIAgj9BPwA9/r1+Pru9xPvCgQNCQkMAwr/B/sI8RHzC/sC9f/v+QEUVwBXAADp8Prt8uoT9QPt9vPx//YH8hPoFuoFCO4V+Q39CwAHAwcFBAYCCf4K+/nyEfIQFBEOAMQa9QFzG/8AmRn0AXRYAADm6Q/2//L58vT69//2D+gI+Ar6Cf4LAQ8LAeYZ9AE5AwcJChAIC/8F/AH4+vT3+e/3Eu8JAw4KCQsEC/4I+QruFPcG8gDv+AAVUwABmBn0AHM/AQP4AvL+8/v49vv8DvcG+gH6+PzzD+cV7CHqAv8FB+kQ7xMPCAwQBA7/DfcWGQEBE/4BjgCNAI4AjQCOAAyAMgBHAAsADfz/8/X19fr0//YD/AT/BAUKCAgMgKMBRwAMAAz8APT29fT59P/2A/wD/wQECgkJYwDqAn0A//8A7gH/T/8A6OkO9f/0+vT39/T+9gfzCvIQ9BH+CQQKBwDnGfQBOAkPEwsLAAb6APf69fj67vcT7woEDQkJDAMK/wf7CPER8wv7AvX/7/kAE0YBRQAA9uH9+f329fvzAfEP6xTsEvr/++X+9v319fv0AfEG9hPqD/UO/gsDEQwPEe8Q9vP19vj99AD0BvsMAxAKDQUCJAEAIBUX7w/08fX48/30A/gI/ggDEAkMBwMjAQEcKAAAmBr1AHIPAQAUiwCMAAyAIQNHAAsADfz/8/X19fr0//YD/AT/BAUKCAg=',
  good: '/gNkAAYDtADp+/T8AP4N8xYHCAEJ/g/yDe/uEPUH8QDy+/z9C/UNBQ0AC/kH+KYApf8B7T8AP/8A3enp9fn0/PkA+wL+AwAFCQkUC+0QwAAS8BL//PcA+Q7wEvEL/QwCDAUOCgHiGfUBcxv/AJkX9QIAAXNXAADm7A7zAPL59vj39f71EOYR8wn+CwEPCwHmGPUCAAA3Bw0IBwwGBgEI/QT7//b7+Pb48PgS7xEIEBEDCv8H7Bn2CfcE8v7z+QAURwEAFKEAoADwG/IS8wkMgIUDRwALAAz8AfT09PX69P/2A/wE/wQECQkJpQD//30AAOwfAAjvAev67/wH8wj7+/32AfII9gn5DAELBggKBAsBDv0P+Q/3Di7/AJvn8hHxFAsIAAj5Avb29Pj99QDrCOoS+fsP7w/0CvoN/BAADwULCQQIAAj8CewVAW5V///43P77/vf0/vkA9gX5HOkKABkKDAIE/AD5+vjr9uwA7AnoFfv8D+0N9BH2DvwPABMFDgoHDQAJ/gTzEfUK1fX6AfwFAQoFBy8CARpGAEUAAOny++zy6xH4BPsA7fbz8P/4CPAV5hPtBgfsGPoM/QwBCAMFBAMHAgj+Cvv58hHyEBQRDgHEGfUBc1j/AOjpDvX/9Pr09/f0/vYH8wryEPQR/gkECgcA5xj1AgAANwUKCQkLBggCCP0E/AD3+vX4+u73E+8KBAwICg0DCP8J+wjxEfML+wL1/+/5ABNHAQEB/xONAIwAjQCMAAyAxwFHAAsADfz/8/X19fr0//YD/AT/BAUKCAg=',
  garware: 'mAa6AGECqADn+w3wFQQM/w73DfIA/pAAkQCQAJEAkAAH7BL/AObz9vL9+wEJDgEK/QfiG/cD+v/y+/P4/fwM7xAJDgUGAAj8Bfb79+/47vwL7RcECvMB9/779Pjv//MG9gjnHfv7FeMS6wv4C/0RAwsFDAkFCQEI/Qn4C/QJEfoRAAHLGPUBchcBAZkZ9AFzVwAA5+oO9P/x+PP0+/j/9hDnEfMK/gkBCAQIBwHmGfUAchsBAZgZ9ABzPQEE8gHy/vn69/f7/A70CPv/+vX+9wvsF+kl5wUJ4hj3DAoFCggY9AsBCwQB2Rn1AHIXAQGYGfQBdFAAAfbb/fv++vn79AD3AvsM9PPy+/UF8gvzD/Mb7QYH7g7yDvsKAQwHCQwJDgYJ/wT7APr6+PX4D/EHBAsLBAkAB+4V8Qvz/+r2+wcACAMGCQQvAQEcYAAA5+oO9P/x+PP0+/j/9hDnEfMK/gkBCAQIBwHmGfUAcg8BABO7AbsA7RjyDvYFCoC7AWgALgEB3Pn48Pj2APgCAwsADv0MBoAKAUgADf8J/P/0+PfpFQaA6QJIAA3/Cfz/9Pj36RUIgPcAPgACABbq8vz2AfsD/QMACAiA1gI+AAIAFury/PYB+wP9AwAIawDuBKgA5/sN8BUEDP8O9w3yAP6TAJQAkwCTAADsIP8G9QPx/u779f4H+QX5BPz9+/IB9RHuDAEKBQYGBgoCFvoW8xMuAQGYGfQAc0ABBer+9fz49fj7D/cG+wH6+fvzCu0N8BfuGfAGCOgQ8BISDAsTABb4FWQAAOfqDvT/8fjz9Pr2APgQ5xHzCv4JAQgECAcB5hn1AHIbAQGYGfQAcz8BA/cC8/70/Pj1+fsP9wb7Afz8+fEJ7g/uGewX8wUH6BDwEhMMBQcFCwAY+BMZAQAT4AHtGPIO9gULgHsERwANAAv9APP09PX69//0A/sHAwkJCkEAjQV9AADsDP8ByhjoD/YPAA8IAe70+/T3+vj99gT2G+cF/gcBGAr0D+769Qb9CAIHBQUIBAv/C/sq4QUEzywBa3UAAOny++zy6xH4BPsA9vzw8/r3//gG8wvxH98GB/IP9BX9DgMKBQQHAgj+Cvv58hHyEBQRDgHEGfUAcg8BABSnAKcAB4CyBWgALgD/0/Tz8fn2APkE',
  g82: 'QwVwAPMBtgDw+wjoDwMM/Qz1CPSmAKf/pgAB62f//++5AADrFvsG+QH3+/f1/PMF9Q/t9wbyEPIP+w0AFgYKCQUKABL6CxQBAb0bAAFqGgEBlRwAAWtQAAHk0f/4/vj4AO8I9A/8CwQAEh3/AMgcAAFrUAAA8PAE8f/s9/fvAOoH8g32FvsSBAHrGwABahoBAZUcAABqNAEF9wL3APj9+Pb99gn4//f6//kG8iXIGQ7iJhEGDA4DFfsSHQEBlRwAAGoOAgAU7QHyGvQM9gb1BPIB8v7y+ffxAPIE9ZcAlgDvHfMO8wcIgCcDnAAJAAn8CfcH89oA+woACAmAcgJJAAwACfsA8Pj28gD3CAAOAwUeAIEAhAD04v/qA/MI9BL2Ff8PBQTx/vb49vT6DesJAhILCRP/FfQaBAr/DPcK8AH5+/z5Bu/3/PUC+Qj/EQseEgC5BIQA1M727/vxAO4G8gz2EfodABkJ9xXx+u/99QP5CQAMBw8qMhgAMgCDAOz68/H99AL0BvUN9ez4/+0g6wf2APYZ9gQO/BH4CusPFw0NDAkSABH7DPYK8QYIgDUAbQAH/gX4//T39vUJ/QkDCRkA1QODAOz69vj8+P7yA/MG9wv37PgA7R/sB/YB9Rj2BQ78EPUN7g0XDQ0NCA8BEvoO9QrzBQiA1wNtAAn9BPb+9vj39gf8CQMMFQAzBIMA8/v19vv1AO4L7CPcAvL48xPuDxAEE/kT7BYOBgoKBAsADvsM9QrxBgiAOgRtAAr+Bfb99/T5+wb9CgIHHAACBYMA8v7w+gXxA/oSBQwACP0I9v/w9vTy+vML8/75+f/2CfQR+iPRFRDjIhMMCw0GEAAR+RHyDPAG',
  hkl: 'hgMIAGAAvQD7+gD3BfoJAAUFAAv7BQgAqAG9APr6APcG+ggABQUAC/sFQQDFArYA9v76/QnoDwML/Qv3CvKX/wDsaP8B8O//8vnzBu8C9P7z+ffx/uwC9gbzC/IO9gv7ERTvC/QO/RACBgQECQMK/f7lGwAFFwQFBwIC/wC8GwABalEBAOTR//j++/z9+gDyA/kG+g/8CgMAEx0AAcccAABqEAEAFb8BvgDwHPYM7woSAD8AswAB9QX0C/cN/BAADQQKCQYOAAnvAP32/Pr3/Pj/+AT8BPwNEwCHAbMA//4D8gj0C/oQ/RADCwYICwMQ7gH99vz6+/34/vgC+wP7Bv4KkQD+/4IAAOo6///14f/2+/r5/voA9Anw+PP/7QbwDfMU9xn9BhbrBPQG+Qj/DQQHBgMQ/wb4APr9+Rb2BQcDCf4S+Az3Be4E7P79BwIFBQIrAQEhG/8BlhwAAGoBASAAA/sF8wH3/fL2Bvn/+fr+9wL2BfoI+wr/DAIHBAYHBQoDEv8L+hUZAAGVAQAbAAFrTP//7/QE8QD4/vX6+PT98ATuBvcH+gj8DP4VAwHrGwABPAMGBAMKAgb9BPsC+f76+/ry/f7rFQAMBAsJBg0AFP0J+gj5BfUE7gD0/QESSgABlQEAGwABayAABPoF7f7x/v/3B/n++vv99gL3BfkJ+wn/DAIHBAUFBgsDF/0R/AoZAQGVGwABahAC/xWcAJsAnACbAJwACoA/AUgACAAJ+//v/fv7/fQB+QkBDQUF',
  hklE: 'GwYUAMEAgQDw/PT68PD25wDjCegR7xT4Gv8QBAoFCggICgkXAB39DPkO8Q/qCRCAwgBpAA0AC/sJ9QTzAe777Pj29fvzAPYE+Ar7DwAYBA0ICyQA2AGBAO/88/rz9fn2+/T97wHsBPMI8gn3DfgL/Az+FwAdBwBBzwAA6hT//+bw//YC+QT3C/wN/xIDDwgNDAgJAhT/D/wGE/sD8QQUAMgCgQDw/PT68PD25wDjCegR7xT4Gv8QBAoFCggICgkXAB39DPkO8Q/qCRCAyQJpAA0AC/sJ9QTzAe777Pj29fvzAPYE+Ar7DwAYBA0ICyQA3wOBAO/88/rz9fn2+/T97wHsBPMI8gn3DfgL/Az+FwAdBwBBzwAA6hT//+bw//YC+QT3C/wN/xIDDwgNDAgJAhT/D/wGE/sD8QQOAA0AfwAAwf/BHwABNSoAAcseAAA/AD/iAP/P1gD/MQ4AHgF/AADB/8EdAABTD+IkyxwAAD8AP+T/AK72E9dADQAjAn8AAMEAwR8AACkJCiLNJgDQRyw32gDZzv8yDgAlA38AAMH/wR0AAFMP4iTLHAAAPwA/5P8ArvYT10AHAFkEfwAAwf/BUAAAGNAA/2UKANsEfwDpwejBIQAJGygACuUgAOo/6T8DgOoEXQAN1eYBDgA6BX8AAMH/wRwAAFQP4iTKHQAAPwA/5AAArPMY2jwOAMAFfwAAwf/BVQAAF8oBAB0wAQABABbQAQEYNAAAGA==',
  th1: 'swEbAJUAgwDr/Pb6Ce0SBgz/CfwH9f7x+Pbx+fML8/75+v/0CvQP+yTRFRDiIhEKDQ4GDwAV+Q/0C+4HFwAAAIIAAOojAAf4//3XAP/wLP709+wB+fAwyBUR4CEWCgcKAwsRAAAR7AH7CRgBARUQAAcBagDs+vP0+ewB7AbyDvMQ+xMAEAUNDAcSABP5EvUL8AYIgAsBVAAM/Qfx/ez19/ME+gwCFhAAdQFqAOz69PX57wDqB+8M9RH6EwAQBQ4NBg8AF/oP9AzwBgmAeQFUAA39BvL+7PX38gP6DQIUBQc=',
  th2: 'HgFAADwAtgDw+wjoDwMM/Qz1CPSa/gHsJwAE+ALs/Pj4/vUJ/AD2/Pz4BPQnxRkO4yUNBBP6GQEB0xwAAWtzAADv8QDx+fMG8ALz/vX69O0B5QbzC/IZ8REU7wv0Dv0LAgsIBg3/A/795hsABRcEBQgCAbscAABqDwEBFa4BrQDvHfMO8wcGgEMAawAfAQDc9fzwAAEZ',
  th3: '6AI2AB0AgwDy/Pb4+/UA8gbxCfgQDfkKAgwGAwb9Adn0+P32BPQJ9wn9DgAHBAEPGAAA1RwAAWoaAQGVHAABa1AAAPDwBPH/7Pf37wDqB/IN9hb7EgQB6xwAAGoPAQAWkQCQAP/rD/4A2Oj//yb7DvELCIDsAEkADAAJ+wDw+PbyAPcIAA5QAFgBggAA6g3/AdIG6BDrGPMX/AkU4gvyDvsP/zEe//7f+/f4+g7sDggLDwUuSP8A7/ME8QDt9/btAe0J7wz4Ev0RAwHrGgABOgUJBgML/wj2+/Lw/P/rFAAOBQsLBRD+E/gN7gjuAPX8ABNNAE0AAcf5/Ov++AT9BwEGBQYTAgAWtgAA6xj+/PcB8gX2Cvga+hkEAeccAABqEAL/FZwAnACcAAiA9AFIAAgACfv/7vj58wH6CgIN',
  th4: 'GANYADMBtQD1/fT39gfyA+r79ff89gLnjgCO/wHrQf//7/QE8QDt+PbtAO4J7g33Ef0SAwDt8PcL8AwEB/4D+vr48ADxB/EN8e8Y7Rn5HgUODgEX8BECPgYGCgIL9/3w+Pz3//7rCP8SAg4ICAsDE/oT9QrsBev8ARJFAEQAAOzT/fX6+PX98ALtEdsZCvUW/BECDQwHGQAAwBwAAGoaAQGVHAAAahABABXpAf0RCQsP/gcT9AUGgAEBnAAGAAf8C+rmAPwQCIAuAEgACAAJ+//v+Pj0AfkJAQ0aAAoCgwDp+/n6CO4ZBg/7B/X+8fb18vr0C/X/9/n+9wjzEvkj0RYQ4iISCw0PBQ4AE/kQ9AvuBxUAcwKDAPH69/j68gDzCusk2gPx9/UT7RARAxX4Eu0UEAcJCgQN/wz8CvUL8AYGgHkCbQAM/QT2+/b1+/kQFQDZAoMA8fr29vvyAfEK7iPbAvD49hTtEBICFfkQ7BUQBwgIBQ0ADPoO9gnwBgiA3wJtAAv+Bff89fX6+gf+CQIHFwB1AYEAAesjAAb4AP3XAP/wLP7z9+0B+fAwyBUR4CEWCgcKAwsRAP8R7QD7ChgBARU=',
  th5: 'SgMdAOcAhAD04v/qA/MI9BL2Ff8PBQTx/vb49vT6DesJAhILCRP/FfQaBAr/DPcK8AH19Abv9/z1AvkI/xELHhcAmACDAOz68/H/6Ab1DfXs+P/tIOsH9gD2GfYEDvwR+ArrDxcNDQwJEgAR+wz2CvEGCICbAG0AB/4F+P/09/b1Cf0JAwkaAAkDgwDr/Pb6Ce0SBhX8B/X/8fb08vrzC/P++fn/9Qn1EPsk0BUQ4iIVDQoMBQ0BEvkS8g3vBhcAAACCAADqIwAH+P/91wD/8Cz+9PfsAfnwMMgVEeAhFgoHCgMLEQAAEewB+wkYAQEVJADhAYEAAeto///w8QDx+e8H7ADz+/b2+/MB6AvrDvMR9xEU7Q33C/wOBAwKBAz9/eUbAAYYCgYCuxwAAGoaAQGVHQAAag8BABaaABAAeAFqAO778vT57gHnBvMQ8w78GwIPCAkNBBD+FvoM9AvxBQiAfAFUAA39BvP+6/X38gP6DgIT',
  nGho: 'WAd2ADAGuADw+PfxAe8I8owAjP+MAAHrQf//7/ME8QD0/Pb3+/b+9APvCPMO+BP+DQQB6hsAATcEDAcDCgAG+gL5+/Tw/P/rFQAQBwoMBBH6FvUK7AXr+wATTQAAlRwAAWooAQX1/vb5++38A+sI8Q70EPsT/xAEAeUcAABqGwEBlRsAAmtyAADv8QDx+fQG8wLp+/b3+/f+9QHvDOgP8w/4EhTvC/UM/AsCDggFD/795RwABRcEBQcCAbscAABqKAEF+P7y9vvx/QLtCPAK9hD5F/4RBAHlHAAAahABABWgAJ8BoAD5DQENCgYO/gYT8QULgNIFawAYAADM8vjtAfkE+ggAAxEHBggDDguAFQdrABgAAMvx+fIA+AL4CP4FDwYJCgMOCID0BEgACQAJ+//v9/j1AfkIAQ5MAF8AtgDw+wjoDwMM/Q30B/W8ALv/AOwL/wDtDvTz9P3zA/MJ9Rb3GAAOBAHqHAAAahoBAZUcAAFrcwAA7/EA8fnzBvAC8/71+vr6+vMB5QbzC/IZ8REU7wv0Dv0LAgsIBg3/A/795hsABRcEBQgCAbscAABqDwEBFesB8Bz2DPYH9ATrAPb8CegLAw/9C/cK8sQAwwDvHfMO8wcOgCcAawAnAQHE/f71/PH/8wb/CgMEFgQAFfMB9gT9B2wAKQO2APD7CegPAwz9CvcK8vn/AOwH/gDo9fv0AAYMAQ37DfUK6wXr+/f5+vQB8gb2B/sRDPsKBgkK/gL29/Tm7vb2+/b/9gTwDvIV+xACB+gYCfQaBAz+DPYI8f/4+wXw+//4AvwE/wwKCgwIF/sUAgHIHAABa07/AOHyC/IF6//v+A3pEAcLABP00OYO6SkcAN8cAABqGgEBlRwAAGooAQX4/vL2+/H9Au0I8Ar2EPkX/hEEAeUcAABqEAEAFbkBuAD4E/cP8gvtBO/98vX79ALpsQDxG/MP8QgGgNYDnAAIAAf8C+riAP4TC4BWBGsAGAAAy/H58gD4AvgI/gUPBgkKAw44AG0BgQAA6ygABfcC7/z39/72CfwA9fz99wT0J8UZDuImEQYMDgMU/BQ0AAP8BfL/9/349/31Cfj/+Pv++QbxJMkaDuMlDwQL+xL+B+gN6BkK9Rb8EQINBQUHAhgAAMAcAABqGgEBlRwAAGoQAQAVjwCOAAiACAJrAFUBAe3W/fP69/Xu/wEX',
  nGhoE: 'dAkbAEEAgQDi9uzr+OMB7ATzEekY9CP+HQcAQc8AAOoU///m5gH5BPcL+x8DDwgNDAgJAhT/D/wGE+wHEABAAYEA5vfv8Pbp/+EH6w/uGPUb/xkJERAKGAAf9xjwEOoJEIBCAWkADAAM+wj2Be8A7vvv+Pb1+vQA9Qb3C/wO/xUFDgkMEAA4A4EA5vfv8Pbp/+EH6w/uGPUb/xkJERAKGAAf9xjwEOoJEIA6A2kADAAM+wj2Be8A7vvv+Pb1+vQA9Qb3C/wO/xUFDgkMEABHB4EA5vfv8Pbp/+EH6w/uGPUb/xkJERAKGAAf9xjwEOoJEIBJB2kADAAM+wj2Be8A7vvv+Pb1+vQA9Qb3C/wO/xUFDgkMFgDYCIEA4/bu7vflAuEM6RTxF/ohAgwF+hXl++wG9gr8Cf4bCBMOChQCFPoHF+4GDgCMAH8AAMEAwR8AATUpAAHLHwAAPwA/4QD/z9cA/jEHAJ0BfwAAwQDBUAAAGM8A/2YNAPwBfwAAwf/BVQAAF8oBAB0wAgAW0AEBGDQAABgPAJMCfwAAwf/BHwABLQv/FtQkAOIyEAwGDQES+hD0C/IFB4CxAmcAEAAK/AX3/fL2++7/CgC1A38A6cHpwSAACRopAAnmIADqP+o+A4DEA10ADdXmAQwAFAR/AADB/8E5ARIFDwkOEQcX/xv2FvEN7QcJgDMEZwAa/Qv5B/UD8Pzs+PTz+en+DwC7BH8AEMEPwSIAFF0VoyMADz8PP+EA7qTsXN8A7aftWQoAkQV/AOnB6cEgAAkaKQAJ5iAA6j/qPgOAoAVdAA3V5gEPAPAFfwAAwf/BHwABLQv/FtQkAOIyEAwGDQES+hD0C/IFB4AOBmcAEAAK/AX3/fL2++7/DABkBn8AAMEAwTkBFAYOCQ8UBRX+HPYU8A3vBgmAgwZnAB38CfoH9QPq/PL49PP56f4LAKQHfwAAwQDBHgABMC8C/xbSAQAdMwAAFwsACQh/AADB/8EeAAEwLwIAFtEBAR0yAAAYBgBtCH8AAMH/wR4AAT8APg0AGAl/AADBAMFVAP8XywEAHTACABbQAQAYNQAAGA==',
  nWad: 'vgdKAOwAuADw+PfwAfAI8pEAkP8B60f///HwBPD/8vv29/v1/vQC8wX2CfcN+g/+EwMB7BwAAGobAQGVHAAAakYBAPXl//D4+/YA8gfzDfUE/hwBBvoA+/j67P7xDvwA9fn/9Af3EfkW4BcN7BMUBQ0JBgz+FPIN7QTt//sHBAYtAgAfEwIAFOUB+gr+CAIIBgUJAQn+BhPxBQSAMgBJAAgACvwA7AWAJQBDABPm9QH4Bf0LfwAIA7gA8Pj38QDxCPCWAJUAlgDwHPEQ7wfn//r9COgPAwz9CvgL8Zj/AOxn/wDuuQAA6w7+CvwF9/709/rzAfgG+Azt9QnwDfYQ+xUBEAcLDgIQ+RAUAQG9GwABajMBB/AA9f359v32CfwA9vz89wXzJsYZDuMmDwUOEAIW+xBRAQDw8ATw/+z39u0A7QfxC/cY+hQEAesbAAFqGwEAlRwAAWtGAAD15f/y+vr4/vMF8gr1CvocAAb8//n1+u//8g78APf8/PYC+Ab6EfgX4RYN7BMWBgsIBg0ADfsL9QjtBOz//AQABggEKAABIBMCABTlAfsH/QsCCAYFEv8GE/EFBIBNAkkACQAK/ADtBYBBAkMAE+b1APgG/QpbAC0ErgDu+/P3+fEB8acApv8A60X/APHwBPD/8/v19fvzAewG9Ar3DPsO/hIDAOwcAABqGwEBlRwAAGobAQCVHAABa00AAPThAPL7+Pf98gbwDPUI/BACEP8G/P/4+PztAOIM9e0P9xT6HP8LAg4GCQwCDPwO+An2BesD7v/9A/8HCAMvAQEgKQEF9//1+Prt/APsB/IL9RD5F/4RBAHlGwABahoBAZUcAABqEAEAFZwBmwDsFesO6AgIgDkEmAAM/xD7F/C4AP8IBAcGBAqA2ARrABgA/8vy+esC+QX8CA8GCQsCEgiAhANJAAwACvv/7fj48wH2CAEPCADYBa0A9/r98wn1DQAICAEL+QlXAB4GgwDw+/f4+/UA9AjxEgcCAf0HAAgHBgT/BPv/9PT04fkD6wvvFfUc/hQGAeYcAAFrG/8AlhwAAWtz///w8QDx+e8H7ADv+Pj1/fcA7gftDfAW8hIU6w/2EAIRCwYM/P7mGwAFGAQEBwIBuxwAAWsnAAT7Avj89uj5BOgM7gv5DvwT/xAEAeUcAABqEAEAFaUApAGlAKQA/7Pz+fD98gP2CBIGDwsJEgAP+wz3CfQFC4B7B2sAGAAAy/H58gD4AvgI/gUPBgkKAw4dAH4FggAA6hcACPAB8v329wf7APn9/PkC7w32FQEHBAkLBRn+D/sNGgD/ycPXEvErIgHjHAAAahABABXCAQ==',
  nWadE: 'UgkQAA0AfwAAwf/BOQAZCQsMAwv8FPgI9AYNCAYKARD6DPQJ8wQHgCsAZwAQAAn9BPr+9vn77f8HgCwANgAT/wj9Bff99fX77v8KAKIAfwDpwenBIAAJGikACeYgAOo/6j4DgLEAXQAN1eYBBgABAX8AAMH/wR4AAT8APgwAawF/AP/E/8P79PL7AekTAg8HCgwFEgE9ADwNAKQBfwAAwf/BVQAAF8oBAB0wAgAW0AEBGDQAABgPAAwCfwAAwf/BHwAALAsBGNMjAOMyDgsIEAAS+BH4B/AGB4AqAmcAEQAK/AX0/PX2++//DwCBAn8AAMH/wTgAGwoLDgET+Q7vCQsGCAoCDPsQ8wvyBAeAnwJnABAACf0E+P33+fzt/weAoAI2ABP/B/4G+P719Pnu/woAFQN/AOnB6cEgAAobKAAK5SAA6j/pPwOAJQNeAA3U5QEGAHQDfwAAwQDBHgABPwA+DwDRA38AEMEPwSIAFF0VoyMADz8PP+EA7qTsXN8A7aftWQoApwR/AOnB6MEhAAkbKAAK5SAA6j/pPwOAtgRdAA3V5gEMAAYFfwAAwf/BOQESBQ8JDhEHF/8b9hbxDe0HCYAlBWcAGv0L+Qf1A/D87Pj08/np/gYAiQV/AADB/8EfAAA/AD4KAOUFfwDpwenBIAAKGygACuUgAOo/6T8DgPUFXgAN1OUBBwBzBn8AAMH/wVAAABjQAP9lBgDRBn8AAMH/wR8AAD8APhAACgd/AADB/8E5ABkJCgsEDvsT+Qf0Bg0IBgoBDfoP9AnyBAeAKAdnABAACf0E+f73+PruAAeAKQc2ABP/CfwE9/329fvu/w8Afgd/AADB/8EfAAAsCwEY0yMA4zIOCwgQABL4EfgH8AYHgJwHZwARAAr8BfT89fb77/8KABYIfwDpwenBIAAJGikBCeUhAOo/6T4DgCYIXgAN1eb/DwB1CH8AAMH/wR8AACwLARjTIwDjMg4LCBAAEvgR+AfwBgeAkwhnABEACvwF9Pz19vvv/wkA2Qh/ACu2AMwfAAE0K0rfAObT5y0=',
  nMce: 'ughTAGgBuADw+PfxAe4I840AjACNAP/rE/4A3Pf7/foB8Ar0D/wNBAEQHAAA0RwAAWoaAQGVHAABa0wAAfXh/+/5+vj+8QbyD/ME/hECD/8G/QH59/rtAPIE8An17A/3E/okAA4FCgkECv4T+Ar1BusD7v78BgEGBwIvAQEhUgAA5NH/+P749wDxCPMP/AsEABIdAAHHGwABag8BARXqAfkMAAsHCBL/BhPxBQSALABrABwBANrkAA8ATgC2AAD2BvIK9w38EAAQBwkMAw7/BOsA+/Tz/fgF/QquALIEswDm+vL2+PEB7q4A7RXrDu0H6wPq/ez1+PEA8JcAlwDoF+cO3gje/vD69Pb79QHwwf8A7Ar+AOL5/egACQwCDf0N9gvzBvEC7v7z+wfsDQQLAAf9BPsA9fz79vzv/wDrGf0H+gL3+/b3/PEB8wX47gr6D/wVAA8ECwgGCwEM/A0V/wHOHAAAahoBAZUcAAFqBwED6gb2B/sQDfoJ/ggDBgYCB/oA3Pj8+vkA8wT4DPcT/wcEAQ8XAAHVHAAAaigBBfj+8vb78f0C7QjwCvYQ+Rf+EQQB5RwAAGoZAQGVGwABahgBAZUcAAFrUAAA4PIL8gXr//D5DOgQBwsAE/TQ5Q7qKRwB3xsAAWtMAADu8wTxAO339/AA6wbyD/QT/RAEAeobAAE5BAoHBAr+BvsC+fv08Pz/6xQAEQcKDAQR/BLzDuwF6/sAE0oAAZUcAABqDgEAFe0B7hjsD+oICYCxBJwADwAQ/Az4DvK2AP4JBAgHBhWAeQKYABEAEP0V9w/2/v8A7A/+/9fpAP4p/Av3COoF9P71+v8H7gAACAMGCAYIgOEDmAAX/BH3C/e4AAAJBAcHBAuALgNrABgAAMvx+fIA+AL4CP4FDwYJCgMOCIB2BEgAC/8H/P7t+PrzAvoKAgycAIMGrgDu+/P2+fEB8qIAof+iAADsEv4A3Pj7/PYE8Az2Ef8HAwEQGwAC0RsAAWtF/wD25//y/Pf2/vUC9gj0+ff99QHwBPYO8Qz6E/sP/wYV6AX1B/kMAgwJBg//BfwC+vz1F/YHDgAP+g32CO0F6v/+BwIEBQIqAQEhHv8BlhsAAWsb/wCWHAABa07///HwBPH/7ff49P3wBO4P8Bj6EwMB7BsAAWs2/wD37v72/Pn4/vgC9Av29vQB7Qv0D/oe/xIFAvUdAQFtGv8BlhsAAWtzAADv8QDx+fMG8ALz/vX6+vr68wHlBvML8hnxERTvC/QO/QsCCwgGDf8D/v3mGwAFFwQFCAIBuxsAAWonAQb3/vT5++38A+wJ7wz2EfoU/xAEAOUdAABqDwEAFowAjACLAIwA6RXoDuUIB4CQBpgADf8R+xvwsQABCgQHBIBxBWsAHQD/2+UAD4A9B2sADgD/t/D56QD5Bf8GBwMZAQAT4wL7AwAFBQUfAgqAdwhrABgAAMzy+OsC+Ab9BhAICAoCEQmAuAZJAAwACvv/7vj48gD4B/8OBAcIAIkDrAD1+/v0BfUM+wwFBA77Cg==',
  nMceE: 'UwwQAOYAgQDm9+/w9un/4QfrD+4Y9Rv/GQkREAoYAB/3GPAQ6gkQgOgAaQAMAAz7CPYF7wDu++/49vX69AD1BvcL/A7/FQUOCQwWAIsDgQDj9u7u9+UC4QzpFPEX+iECDAX6FeX77Ab2CvwJ/hsIEw4KFAIU+gcX7gYQAPcDgQDm9+/w9un/4QfrD+4Y9Rv/GQkREAoYAB/3GPAQ6gkQgPkDaQAMAAz7CPYF7wDu++/49vX69AD1BvcL/A7/FQUOCQwdAKwFgQDk9+vr+OYA7ATwD+oX8yb9GwYDAv9Bz/8A6hT//+XmAvUI+wj8DwATCRYIBw4FFP8P/AYS/gPvBRAAvwaBAOX27+/36QDhCOoP8Bf2Gv8aCRERChoAGvcZ8RDpChCAwQZpAA0AC/sJ9gTxAOr88vj19fvzAPUF+Ar7EAATBA4IDBsA0giBAOL27Ov44wHsBPMR6Rj0I/4dBwBBzwAA6hT//+bmAfkE9wv7HwMPCA0MCAkCFP8P/AYT7AcdABQMgQDk9+vr+OYA7ATwD+oX8yb9GwYDAv9Bz/8A6hT//+XmAvUI+wj8DwATCRYIBw4FFP8P/AYS/gPvBQ8AFQB/APzB+8EdAARcG6QXABtcBKQdAPw/+z/aAOiq51YMAEMBfwAAwQDBOQEUBg4JDxQFFf4c9hTwDe8GCYBiAWcAHfwJ+gf1A+r88vj08/np/g0AxwF/AADB/8FVAAAXygEBHjAB/xbRAAAZNAAAGA8AMAJ/AADB/8EfAAEtC/8W1CQA4jIQDAYNARL6EPQL8gUHgE4CZwAQAAr8Bff98vb77v8NAKQCfwAAwf/BHQAAUw/iJMscAAA/AD/k/wCuzVMHAFQEfwAAwQDBUAAAGM8A/2YHALMEfwAAwf/BUAAAGNAA/2UNABEFfwAAwf/BVQAAF8oBAR4wAf8W0QAAGTUBABcNAPgFfwAAwf/BVQAAF8oBAR4wAf8W0QAAGTQAABgLAB0HfwAAwf/BHwAAMC8CABbRAQEdMgABFw0AsAd/AADB/8FVAAAXygEAHTACABbQAQEYNAAAGA0AGAh/AADB/8EdAABTD+IkyxwAAD8AP+T/AK7NUwYAHQl/AADBAMEeAAE/AD4NAFYJfwAAwf/BHQAAUw/iJMscAAA/AD/k/wCuzVMNANwJfwAAwf/BVQAAF8oBAR4wAf8W0QAAGTUBABcNAEUKfwAAwf/BVQAAF8oBAB0wAgAW0AEBGDQAABgPAK0KfwAAwQDBHwAALAsBF9MjAOMyDwwHDgAU+Q/3CPAGB4DMCmcAEAAK/AX0/PX3++7/BgAiC38AAMH/wR8AAD8APg0AWwt/AADB/8EcAABUD+Ikyh0AAD8AP+QAAKzNVA==',
  nMhs: 'RwNTAGgBuADw+PfxAe4I840AjACNAP/rE/4A3Pf7/foB8Ar0D/wNBAEQHAAA0RwAAWoaAQGVHAABa0wAAfXh/+/5+vj+8QbyD/ME/hECD/8G/QH59/rtAPIE8An17A/3E/okAA4FCgkECv4T+Ar1BusD7v78BgEGBwIvAQEhUgAA5NH/+P749wDxCPMP/AsEABIdAAHHGwABag8BARXqAfkMAAsHCBL/BhPxBQSALABrABwBANrkAA8ATgC2AAD2BvIK9w38EAAQBwkMAw7/BOsA+/Tz/fgF/QogAN0BgwDv+/b3+/UA8wjxEfgMEfcG/goFBQkAB/f+7fby7/fzCvr/+fn/9gb0Evki3hYR4hgSDQoNBg8BEvsR9wr0BicAEgKBAP/sB/4AlhwAAWsa/wCWHAABa2j/APHu9+8I7QDv+PXx/egH6w30GPoQAwsFDvoUABULChIBF/gT8AwAESsBAZUcAABqEAEAFZkAmAAJgKcCRQAKAAf8++L+/Pn99gT8DAIQCoDaAkUACAAG/ATx++/6/Pb/+AMBBAQa',
  nMhsE: 'FggQAOYAgQDm9+/w9un/4QfrD+4Y9Rv/GQkREAoYAB/3GPAQ6gkQgOgAaQAMAAz7CPYF7wDu++/49vX69AD1BvcL/A7/FQUOCQwdAEgEgQDk9/X49vP68v3rBeQQ6hb0Jv0bBgMC/0DPAADqFP//5uYB9Qj6CvwMARYKFg0ICQIT/w/8BhPsBx4AZQWBAO369Pb68wDuCu8P9x70BvoA+fn59f7xAuwH+ekZ+B3/EwYMCgYNABP0EtQU/AT/BwcICgIg+AcW6QgVAOUFgQDo+ert9uUC3wzpEvIY+SECDAX6Fuj66gbyEv4dBhAQDBQCFPoHF+4GEADZBoEA5Pbw8PbnAOMJ6BHvFPga/xoJEhIJFwAd9hrxD+oJEIDaBmkADQAL+wn1BPMB7vvs+Pb1+/MA9gT4CvsPABgEDQgLEABnB4EA5Pbw8PbnAOMJ6BHvFPga/xoJEhIJFwAd9hrxD+oJEIBoB2kADQAL+wn1BPMB7vvs+Pb1+/MA9gT4CvsPABgEDQgLDwAVAH8A/MH7wR0ABFwbpBcAG1wEpB0A/D/7P9oA6KrnVgwAQwF/AADBAME5ARQGDgkPFAUV/hz2FPAN7wYJgGIBZwAd/An6B/UD6vzy+PTz+en+DQDHAX8AAMH/wVUAABfKAQEeMAH/FtEAABk0AAAYDwAwAn8AAMH/wR8AAS0L/xbUJADiMhAMBg0BEvoQ9AvyBQeATgJnABAACvwF9/3y9vvu/w0ApAJ/AADB/8EdAABTD+IkyxwAAD8AP+T/AK7NUw4AWQN/AADB/8EfAAE1KQAByx8AAD8AP+EA/8/XAP8xBgDcA38AAMH/wR4AAT8APg4AlAR/AADB/8EfAAE1KQAByx8AAD8AP+EA/8/XAP8xDgAlBn8AAMH/wR8AATUqAAHLHgAAPwA/4gD/z9YA/zEHAMQHfwAAwf/BUQAAGM8A/2Y=',
  nRan: 'UwRVABUBtgDw+wjpEAIL/Qr4CvGWAJYAlgAA6igABvEA8vz6+P71Cfj/9/kB9CjBAwAXDeMmEgcLDgIY+w4fAQGVHAABa1AAAeTJ/fj4AO8I9A/8CwQAEh3/AMgcAAFrTQAA9OEA8vv49/3yBvAM9Qj8EAIQ/wb8//j4/O0A4gz17Q/3FPod/xEECwgGDAAP+wr3CPUE7wLu//wHAgUFATEBACARAgAU6gHwHPEQ9AanAEICrwDg++r29vMA75L/Aes5///25f/y+vr4/vUE8Q/xBv0YAQn7//j1+/D/8Q71/fv4APkE+Qj6DPwX4BcN7BMOAw4HCQwCD/0K9grrBuv//AkDBAUBKAACIRv/AJYcAAFraAAE9wLz/vf7+/YA+QfF//X3//ID9wf5EP0JA/8RFgErwhkR4CQMAw36Ev4E8Qf1FvIM/RcAGQgCA/gT6/jxAfMF+QsCEBAJIwcBJUoAAO/g+O7x+/T/8AP0BvYO9RP6HgAUBgIC+hTk+u4D9Qr/DgYJEAchBh7/BPz++Or7AvIG8wr2C/sV/hAD//nx+vb1/fIF8Qr3C/wP/wwD+RTzAPwEAAYDAwwBEPQR5RUM7h71CvQHAGhLAQDu4Pju8vrtA+sM8Ar6EPsfABYH+hXt++sA8gf7DQMKCActCwAjDwL/FZIAkgCSAN4U0g/ECQqARQKYACoALfwo+B72nwCeAAAHBgcNBQeApwJrAEkBAfDf9u7y7v8BGQ2AdQNrAEsBALv0+ewE/wIMBgcJAg/9CvkI9AbYAg==',
  nRanE: 'oAYeAAYEgQDt+vT2+vMA7grvD/ce9Ab6APn5+fX+8QLsB/npGfgd/xMGDAoGDQAT9BLUFPwE/wcHCAoCIPgHFukIDwANAH8AAMH/wR8AACwLARjTIwDjMg4LCBAAEvgR+AfwBgeAKwBnABEACvwF9Pz19vvv/woApQB/AOnB6cEgAAkaKQEJ5SEA6j/pPgOAtQBeAA3V5v8NAAQBfwAAwf/BHQAAUw/iJMscAAA/AD/k/wCuzVMKAK4BfwDpwejBIQAJGygACuUgAOo/6T8DgL0BXQAN1eYBDAANAn8AAMH/wTkBEgUPCQ4RBxf/G/YW8Q3tBwmALAJnABr9C/kH9QPw/Oz49PP56f4NAJACfwAAwf/BVQAAF8oBAR4wAf8W0QAAGTUBABcGACcDfwAAwf/BHwAAPwA+DQBgA38AAMH/wR0A/1UQ4CPLHQAAPwA/5AAArM1UCABIBH8AAOgh/wCbHwAAZSIBABgGALoEfwAAwf/BHgABPwA+CADnBH8AAOgh/wCbHwAAZSIBABgSAFkFfwD/rwPwCPEP9RL7HAESCAoLBxUBV+EA/qj58/L88wT3Df9XCADTBX8A/+gi/wCbHgABZSIBABgNAEQGfwAAwQDBVQD/F8sBAB0wAgAW0AEAGDUAABg=',
  nApt: 'vANcAEUBtgDw+wjoDwMM/Qz1CPSjAKT/owAA7Ar+AOL1/O0BCQ0BD/wM+AnzBvEC7v71/P3+B+0NBAsBC/gB9vr4+P3v/wDrGf0H+QL2+/j2/PIB8gX47Rr3FAANAw0IBQgCEvwLFv8AzhwAAWoaAQGVHAAAahUBAdcG7wr4Cf0T/wwCANkcAAFrSwAA7uD47vL67QPrDPAK+hD7HwAWB/oV7fvrAPIH+w0DCggHLQsAIw8CABTtAfAd8BDxBgaA5gBrABwAANb9/fT+9QYhAFgCgwDz/fL2+vMA9QnwEPgMEfcG/woFBgj/B/j+6/Xy8PjzCvn++/v+9wXzB/sM/SPeFhHhGBINCw4GEgAR+hD3CfEGDgDAAYEAAOwK/gLPCfMN+uTnFu8mKgDaHAABag8BARUGgOYBawAcAADW/f30/vUGLQCMAoEAAOwG/gCWHAABaxr/AZYcAAFrc///8PEA8fnvB+wA7/j49fzqB+kO7xbyEhTtDfcL/A4EDAoEDP395RsABhgEBQcBAbscAABqGwEAlR0AAGoPAQAWmgCb/w==',
  nAptE: 'qgohABQGhwDt+/f5+/f/7Arv8Pb28P/rBfMN9BP6HgIUCwz1IgDkHg4e6gn269kq/A0GCgkABvsB9/n2DvIPDAUP/Q33C/QGCIAJBjsAH+H3+/X+9QL4Bf0GAAweAIkDgQDt+vT2+vMA7grvD/ce9Ab6APn5+fX+8QLsB/npGfgd/xMGDAoGDQAT9BLUFPwE/wcHCAoCIPgHFukIFgDiB4EA5Pft7vfoAd8M6BPxGPkhAgwF+hbn+usG8hH9GQYUCQkIBBECFvoHF+8GEABNCIEA5fbv7/fpAOEI6g/wF/Ya/xoJEREKGgAa9xnxEOkKEIBPCGkADQAL+wn2BPEA6vzy+PX1+/MA9QX4CvsQABMEDggMHQADCoEA5Pf1+Pbz+vL96wXkEOoW9Cb9GwYDAv9AzwAA6hT//+bmAfUI+gr8DAEWChYNCAkCE/8P/AYT7AcKADEAfwDpwejBIQAJGygACuUgAOo/6T8DgEAAXQAN1eYBDACQAH8AAMH/wR4AAiwgAxEIDBACGfkP7AzrAweArgBnABAAC/wF+P3x9frv/wgA9wB/AP/oIv8Amx4AAWUiAQAYDQBoAX8AAMEAwVUA/xfLAQAdMAIAFtABABg1AAAYDAD/AX8AAMEAwR4AASwcAhQIDhICF/gQ7QzqAweAHgJnABAADfoE8/v39fvv/w8AcgJ/AADB/8EfAAAsCwEX0yQA4zILCAoQART6D/YK8AYHgJACZwAQAAv8Bff88vb77v8KAAoDfwDpwenBIAAJGikBCeUhAOo/6T4DgBoDXgAN1eb/DgDWA38AAMEAwR8AATUpAAHLHwAAPwA/4QD/z9cA/jEKAH0EfwDpwenBIAAJGikACeYgAOo/6j4DgIwEXQAN1eYBBwDcBH8AAMH/wVAAABjQAP9lCgBeBX8A6cHowSEACRsoAArlIADqP+k/A4BtBV0ADdXmAQwAowZ/AP/C/8L79/P7AOkTAg4GCgsGEQE/AD4PANwGfwAAwf/BHwAALAsBF9MkAOMyCwgKEAEU+g/2CvAGB4D6BmcAEAAL/AX3/PL2++7/BwCrCH8AAMH/wVEAABfPAf9lBwAJCX8AAMEAwVAAABjPAP9mDQBoCX8AAMH/wVUAABfKAQAdMAIAFtABARg0AAAYDQBPCn8AAMH/wVUAABfKAQAdMAIAFtABARg0AAAYCABdByIA8vn98Qj1Dv4KBwIO+Qs=',
  nPol: 'CAdEAIICuADw+ffxAPAJ8JT/AK71+ub+9gUABwYEGQIAFOUE+gX9CAELBAQGAAX3/fUX+wQT+w/zCvID8P70+fn2/vIE8Q709vf89wHyBfYN9xD8FwASBAHtHAABa1AAAPDwBPH/7Pf37wDqB/IN9hb7EgQB6xsAAWoPAQEV6gH6Cf4LAgcGBBL/BhPxBQiAXgJJAAwACfsA8Pj28gD3CAAOWgAcA7YA8PsJ6A8DC/0L9wrywwDC/wDsCv4B1wP1B/cL+hD+EwIA2RwAAWsb/wCWHAABa3P///DxAPH57wfsAO/4+PX99wDuB+0N8BbyEhTrD/YQAhELBgz8/uYbAAUYBAQHAgG7HAABaxv/AJYcAAFrMQAE/ATu/PP3/fUJ/AD1+/34BPUnxRkO4yUNBBP6GQEB0xwAAGoQAQAVrwGvAPkS9hDyC+0E6/v29vvxAu2MAPAc9Q3wCQaA7wOcAAcAB/wM6uIA/REHgPACawAcAADW/f70/fkC+wQGgHkEawAfAQDc9fzwAAEZCACPAa0A9vj/8wn3DAAIBwEN+Al1AGoFgwDx/Pb4+/YA8QfzEwYCAfwOBAYEAQf7Afn99/X34vn/+/3/8wIDCQAO+hALAQAWsP8B6ycAA/wE7vz09v32CPn/+Pv++QP2KcMaEeAkDAMS+RQAD/ES+Rn/FAYB5hwAAWsa/wGWGwABa1H/AOXL/vj6/fQB9wX4B/sK/gwEABId/wHIHAAAa0wAAO7zBPEA7ff37wDsCPAO9hP9DwQB6hsAATcEDAcDCgAG+gL5+/Tw/P/rFQAQBwoMBBH6FvUK7AXr+wATQwH/FaUApQCk/6UA/7Tz+ev99QT5BxIGEQ4GDQAS/Ar4CfMGCICZBkgACQAJ+//v9/j1AfkIAQ5KAP7/ggAA6kf///HoBPH99fr28v3xBO4P8Bn6FAMB7BsAAWsb/wCWHAABa3P///DxAPH57wfsAO/4+PX99wDuB+0N8BfyERTrD/gL/hEFCAkDC/395RwABRgEBAcCAbscAAFrIgAE+wXx/uv2Bvn/+fr+9wL2BPoJ+wn/EgUHBwYLAh36FRgAAZUdAABqDwEAFpMAlACTAASAMgBJAAgACvwA7AWAJQBDABPm9QH4Bf0L',
  nPolE: 'jAsbAJMBgQDi9uzr+OMB7ATzEekY9CP+HQcAQc8AAOoU///m5gH5BPcL+x8DDwgNDAgJAhT/D/wGE+wHEACoBoEA6Pju8PXn/+QJ5hDvFvca/xgIEhEKFwEc+RfwE+wKEICqBmkADQAL+wj2BfAA7Pzx+PX1+/MA9QX4CvsQABMEDwkMFgDPB4EA4/bu7vflAuEM6RTxF/ohAgwF+hXl++wG9gr8Cf4bCBMOChQCFPoHF+4GHgDHCIEA7fr09vrzAO0M7izsBPwB+fn49P7xAu0H+eke9xgAEwYMCgYOABH8CvgJ0hX9CwcHCgIN/hL6BxbqCBAAtgqBAOT28PD25wDjCegR7xT4Gv8aCRISCRcAHfYa8Q/qCRCAtwppAA0AC/sJ9QTzAe777Pj29fvzAPYE+Ar7DwAYBA0ICxAADQB/AADB/8E5ABkJCwwDC/wU+Aj0Bg0IBgoBEPoM9AnzBAeAKwBnABAACf0E+v72+fvt/weALAA2ABP/CP0F9/319fvu/woAogB/AOnB6cEgAAkaKQAJ5iAA6j/qPgOAsQBdAA3V5gEHAAEBfwAAwf/BUAAAGNAA/2UKAAICfwDpwenBIAAJGikACeYgAOo/6j4DgBECXQAN1eYBDQBhAn8AAMH/wRwAAFQP4iTKHQAAPwA/5AAArM1UDADnAn8AAMH/wTkBEgUPCQ4RBxf/G/YW8Q3tBwmABgNnABr9C/kH9QPw/Oz49PP56f4OAGoDfwAAwQDBHwABNSkAAcsfAAA/AD/hAP/P1wD+MQoAEQR/AOnB6cEgAAkaKQAJ5iAA6j/qPgOAIARdAA3V5gEPAHAEfwAAwf/BHwABLQv/FtQkAOIyEAwGDQES+hD0C/IFB4COBGcAEAAK/AX3/fL2++7/CQDYBH8AFsEWwSIAFj8VP+EA45/jYQoAeAV/AOnB6MEhAAkbKAAK5SAA6j/pPwOAhwVdAA3V5gEMAAUGfwAAwf/BHwABLCADEQgNEgEY+Q7sDOsDB4AjBmcAEAAM/AX0/PT1++//BwAGB38AAMH/wVAAABjQAP9lBgBkB38AAMH/wR8AAD8APg0AEAh/AADB/8FVAAAXygEAHTACABbQAQEYNAAAGAgACQl/AP/oIv8Amx4AAWUhAQEYCgCTCX8A6cHowSEACRsoAArlIADqP+k/A4CiCV0ADdXmAQgA2wl/AP/oIv8Amx4AAWUiAQAYBgBMCn8AAMEAwR4AAT8APg0AEwt/AADB/8EdAABTD+IkyxwAAD8AP+T/AK7NUw==',
  nBot: 'AARXAP8BswDu+/b2+/EC7aAAnwCgAJ8AoAAA6kX///HwBPH/7ff27QHqC+8N+RL9EQQB6xwAAWtQAAHkyf34+ADvCPQP/AsEABId/wDIHAABajMBBvD+8Pz8+f/2CPj/+Pr/+AT2KMUZEeEkDAMU+R4CDPoK/hgDAdgbAAFqVgEB7db99vz3+PrvA+MQ4BcJAQLzHQAUCAgcAgG/HAAAahsBAZUbAAFqEAIAFOsB9Rr0DvMHBoAAApwABwAH/Azq4gD9EQaAHgFrABsA/9n0/vUCAxMHgFUBawAdAADW/f70/fUF/gYJgC0ASQAMAAr7/+74+PIA+Af/DgQHSQBzAoEAAOsw/wj8BPkA+fv5+f3s/gDsFP4L+wX4/vP4+/IA9gX3Cu/1C/AS9xT+EAMNBwkMAw7+DfgM9QYJBgYJAQ38DDz/APfo/Pj7/PgA8Qz0+Pn99wLxB/cK+g/8GAASBQH2Hf8Cbhr/AZYbAAFrUAAB5Mn9+PgA7wj0D/wLBAASHf8AyB0AAGoPAQAWnQCcAJ3/D4AgA2sADgD/t/D56QD5Bf8GBwMZAQAT4wL7AwAFBQUfAg==',
  nBotE: 'mQ4dAIIBgQDk9+vr+OYA7ATwD+oX8yb9GwYDAv9Bz/8A6hT//+XmAvUI+wj8DwATCRYIBw4FFP8P/AYS/gPvBR8AdAKBAO368/b68QDxBfQI+C3rBPr/+vr69P7xAu0H+eke9xgAEwYMCwYOAA/7DPcJ1RP8Bf8HBgYMAx/4BxbqCB4A3gKBAO369Pb68wDtDO4s7AT8Afn5+PT+8QLtB/npHvcYABMGDAoGDgAR/Ar4CdIV/QsHBwoCDf4S+gcW6ggQAFwDgQDk9vDw9ucA4wnoEe8U+Br/GgkSEgkXAB32GvEP6gkQgF0DaQANAAv7CfUE8wHu++z49vX78wD2BPgK+w8AGAQNCAsWAKAEgQDj9u7u9+UC4QzpFPEX+iECDAX6FeX77Ab2CvwJ/hsIEw4KFAIU+gcX7gYQAAwFgQDm9+/w9un/4QfrD+4Y9Rv/GQkREAoYAB/3GPAQ6gkQgA4FaQAMAAz7CPYF7wDu++/49vX69AD1BvcL/A7/FQUOCQwdAMEGgQDk9+vr+OYA7ATwD+oX8yb9GwYDAv9Bz/8A6hT//+XmAvUI+wj8DwATCRYIBw4FFP8P/AYS/gPvBRAASQiBAOT28PD25wDjCegR7xT4Gv8aCRISCRcAHfYa8Q/qCRCASghpAA0AC/sJ9QTzAe777Pj29fvzAPYE+Ar7DwAYBA0ICxYAbgqBAOP27u735QLhDOkU8Rf6IQIMBfoV5fvsBvYK/An+GwgTDgoUAhT6BxfuBh0A8QuBAOT36+v45gDsBPAP6hfzJv0bBgMC/0HP/wDqFP//5eYC9Qj7CPwPABMJFggHDgUU/w/8BhL+A+8FCwANAH8AAMH/wR8AADAwAv8W0gAAHjMBABYNAHEAfwAAwQDBVQD/F8sBAB0wAgAW0AEAGDUAABgPANoAfwAAwf/BHwAALAsBF9MkAOMyCwgKEAEU+g/2CvAGB4D4AGcAEAAL/AX3/PL2++7/EgDOAX8A/68D8AjxD/US+xwBEggKCwcVAVfhAP6o+fPy/PME9w3/Vw0AuQN/AADB/8EdAABTD+IkyxwAAD8AP+T/AK7NUwcAaQV/AADBAMFQAAAYzwD/ZgcAyAV/AADB/8FQAAAY0AD/ZQ0AJgZ/AADB/8FVAAAXygEBHjAB/xbRAAAZNQEAFw0ADQd/AADB/8FVAAAXygEBHjAB/xbRAAAZNAAAGBAApAd/AADB/8E5ABkJCgsEDvsT+Qf0Bg0IBgoBDfoP9AnyBAeAwgdnABAACf0E+f73+PruAAeAwwc2ABP/CfwE9/329fvu/wgAlAh/AP/oIv8Amx4AAWUiAQAYCgAeCX8A6cHpwSAACRopAAnmIADqP+o+A4AtCV0ADdXmAQ0AfQl/AADB/8EcAABUD+Ikyh0AAD8AP+QAAKzNVAYAAwp/AADB/8EeAAE/AD4KANIKfwDpwenBIAAJGikACeYgAOo/6j4DgOEKXQAN1eYBBwAxC38AAMH/wVAAABjQAP9lCgBgDH8A6cHpwSAACRopAQnlIQDqP+k+A4BwDF4ADdXm/w8Avwx/AADB/8EfAAAsCwEY0yMA4zIOCwgQABL4EfgH8AYHgN0MZwARAAr8BfT89fb77/8MADQNfwAAwf/BOQESBQ8JDhEHF/8b9hbxDe0HCYBTDWcAGv0L+Qf1A/D87Pj08/np/g0Atw1/AADBAMFVAP8XywEAHTACABbQAQAYNQAAGA0AIA5/AADB/8EdAP9VEOAjyx0AAD8AP+QAAKzNVA==',
  nGpo: '9wd4ANAGuADv+PjzAO4I8YwAjQCMAADqQf//7/QE8ADz+/f4+vIC5wnzDfgS/g4EAeobAAE2BQ0GAwv/BfwC+f/4+/ry/f7rFQASCAkMAxD9EfgL7gjvAPT9ABFNAQGVGwABaigBBfb+9fn77fwD7AnvDPYR+hT/EAQA5RwAAWoaAQGVHAABa3MAAO/xAPH58wbwAvP+9fr6+vrzAeUG8wvyGfERFO8L9A79CwILCAYN/wP+/eYbAAUXBAUIAgG7GwABaicBBvb+9fn77fwD6wjxDvQQ+xP/EAQB5RwAAGoQAQAVoACfAaAA+Q0BDAoHDv4GE/IFCoBxBmsAGAAAzPL46wL4Bv0GEAgICgIRC4C0B2sAGAAAzPL47QH5BPoIAAMRBwYIAw4IgJQFSAAIAAn7/+/4+PQB+QkBDZEA6wGzAO779vb78QLtowCiAKMA5RfcENsG6QDq+/T69vb88wL18v4A7RD+AJYcAABqEAEAFe4BAAgEBgkFFgQT/hf6Iu4A7gf+AJYcAAFrUP//8fAE8f/t9/j0/fAE7g/wGPoTAwHsGwABaxv/AZYbAAFrcQAA7rn/AesS/gn4AfT6+Pf99gLxEu32B/IP8xD7FQESCAkMAhT6DhMAAr0bAAFrG/8BlhsAAWtQAADkzP73+v30AvYE+Qf7Cv4MAwATHv8ByBsAAWsiAAT6BfD+7v/+9wf5//n7/fYC9wX5CfsJ/xMGDBICGfkXGgABlhsAAWszAAfuAPj9+Pb99gn4//f6//kG8iXIGQ/iJREGCwwEFvsTFAEAFY8AkAGPAPUa9A7zBwaA7AGcAAcAB/wM6uIA/REJgPQASQAMAAr7/+74+PIA+Af/DgQHIABiAIMA7/v29/v1APMI8RH4DBH3Bv4KBQUJAAf3/u328u/38wr6//n5//YG9BL5It4WEeIYEg0KDQYPARL7EfcK9AZHAJwDgQAB60D/APDn+vL69PT79ADsBfQL9BD4FP0TARcH+Rbt+uwA9AX4CwIMBgcPBiEHASQT/wHTCfAU+BoCAdkcAABrG/8BlhsAAWtyAADv8QDx+fQG8wLp+/b3+/f+9QHvDOgP8w/4EhTvC/UM/AsCDggFD/795RwABRcEBQcCAbscAABqEAEAFZkAmQCYAAaAKQRrABwAANb9/fT+9QY=',
  nGpoE: 'Aw0dAC0AgQDt+vT2+vIA8AnvEPYe9Ab6Afn5+fT+3Qj56hn4Hf8TBg0LBg4AD/wK9gvTFP4MBwYKAh/4BxbpCB0A1wOBAOT39fj28/ry/esF5BDqFvQm/RsGAwL/QM8AAOoU///m5gH1CPoK/AwBFgoWDQgJAhP/D/wGE+wHHwB7BYEA4/bt7ffkAO8F7Af0C/UX9SP+GgYDAgBAzwAA6hP/AObmAfQI+wn8DgARAw0HDAcGDwUT/w/8BhEAA/IFEABFCYEA6Pju8PXn/+QJ5hDvFvca/xgIEhEKFwEc+RfwE+wKEIBHCWkADQAL+wj2BfAA7Pzx+PX1+/MA9QX4CvsQABMEDwkMHgDDCYEA7fr09vrzAO0M7izsBPwB+fn49P7xAu0H+eke9xgAEwYMCgYOABH8CvgJ0hX9CwcHCgIN/hL6BxbqCBAA1QqBAOj47vD15//kCeYQ7xb3Gv8YCBIRChcBHPkX8BPsChCA1wppAA0AC/sI9gXwAOz88fj19fvzAPUF+Ar7EAATBA8JDBcAZwyBAOT37e724wLjC+oV7xf6IQIMBfoW7vvqAvMI+A//HgkRDQgLAg7/DvsHFu8HDgB7AH8AAMH/wR8AATUpAAHLHwAAPwA/4QD/z9cA/zEGAP4AfwAAwf/BHgABPwA+CQArAX8AFsEWwSIAFj8VP+EA45/jYQoAywF/AOnB6MEhAAkbKAAK5SAA6j/pPwOA2gFdAA3V5gEKACwCfwD/iPvz8vsA6RcDDQcJDAUTAXgGAGUCfwAAwf/BHwAAPwA+DQCeAn8AAMH/wR0A/1UQ4CPLHQAAPwA/5AAArM1UCgBHA38A6cHpwSAAChsoAArlIADqP+k/A4BXA14ADdTlAQoARgR/AOnB6cEgAAkaKQEJ5SEA6j/pPgOAVgReAA3V5v8PAKUEfwAAwf/BHwAALAsBF9MkAOMyCwgKEAEU+g/2CvAGB4DDBGcAEAAL/AX3/PL2++7/DQDHBX8AAMH/wVUAABfKAQEeMAH/FtEAABk1AQAXDQAwBn8AAMH/wRwAAFQP4iTKHQAAPwA/5AAArM1UDQC2Bn8AAMH/wVUAABfKAQAdMAIAFtABARg0AAAYDwAeB38AAMEAwR8AACwLARfTIwDjMg8MBw4AFPkP9wjwBgeAPQdnABAACvwF9Pz19/vu/woAtgd/AOnB6cEgAAobKAAK5SAA6j/pPwOAxgdeAA3U5QEHABUIfwAAwQDBUAAAGM8A/2YMAKIIfwAAwf/BHwABLBwCFQkNEQEa9hDvCesDB4DACGcAEQAN+gP1/PX1++//CAAFCn8A/+gi/wCbHgABZSIBABgLADMLfwAAwf/BHgABMC8CABbRAQEdMgAAGAsAlwt/AADB/8EfAAAwLwIAFtEBAR0yAAEXBgD7C38AAMH/wR8AAD8APg0Apwx/AADB/8FVAAAXygEAHTACABbQAQEYNAAAGA==',
  nKha: 'jgaZAIoBswDv+/X2++8C76UApQCkAKUAAOoiAAL7A/D88/r++Qr7Afb8/fcE7grtD/EO+BD7Ff4UAQ8EAfkbAAFqTQEA9OEA8fr49f/wCPIO9SMABvwA+ff77QDiDPXuDfcT+fz8CvALBAYABfsA+vf69AHxB/EN8PEL9BX0EfwTARIICAoCE/wK9wgMBgcIBAz/C/sL9wfwBeIA/QQABgcDMAEBIXMAAO65/wDsEv0K9wH2+vf2/fYD+Qb5C+31CfAN9hD7FQEQBwsOAhD5EBQBAr0bAABqGwAAlhsAAmtSAADw7wTx/+z39u4A6wbzDPYY+hQEAesbAAFqGgEBlRwAAWtSAADw7wTx/+z39u4A6wbzDPYY+hQEAesbAAFqGgEBlRwAAGoQAQAVigCJAYoA9hn0D/IHB4CLAZwACAAH/Avq4gD9EAIGFIA9AGsAOAEA9O4B8Pn69/3zA/MH9hD5EQEA+On66QHuBvEM/QcRBQsOAhcGgGkATgAN//7s9v/6Bf8KBIAEAkkACQAL+/7tBICrAkkACQAL+/7tBYD4AUMAE+b0AfgG/gsFgJ8CQwAT5vQB+Ab+C2IAfQOuAO778/f58wHv9P8A7BD+AJYcAAFrTgAA8PcD8gHw/fb69/T97QTvD/EY+hIEAusbAABqQwAA9+z88Pn59/3zA/EL8w/5Ff0A9+P59vn69QDvBPcI9xH4Fv4XBA8ICQ8BDfwL9gr0BwERCwcHCQMU+A/uDAEMQwBCAADv8QDx+fMG8ALz/vX6+vr68wHlBvML8hnxERTvC/QO/QsCCwgGDf8D/v3mGwAFFwQFCAIBuxwAAGoPAQAWpQCkAKUA6BbpDeYIB4CKA5gAG/sd77IAAAkEBwcECIA2BE4ACvcA+Pv57PzxBv4KBAYIgLIDSQAMAAn7APD49vIA9wgADgiAOgT+/wr3APj7+ez88Qb+CgQGTADBBa4A7/vz9vr0Ae/BAMH/AOsS/wDc9/r9+ALyBvgL+g4ABwQBDxsAAdEcAABqGwEAlRwAAWtGAADy5/73/PX3+fEA6wfwDvQZ+hMCCOYDABcI8x0EC/4P9Qnw//j7BO7z//cE+wf/DgIFDQklAgEjOQAH8f7u9vz1CfX++vkB9SnAGQ7jJg8FDAwFE/oXFAEBFY0B6RfuDOgIB4DMBZgADP8P+xfwvAACDgUFBIBOBWsAHAEA2uUACAB/AK0A9/n+8wn2DQAICAAN+AgIAHUFrQD3+v3zCfUNAAgIAQv5CQ==',
  nKhaE: 'lQsNAA0AfwAAwf/BHwABKQkKIs0mAM9HLTfaANnO/zIOAIoAfwAAwf/BHwABNSkAAcsfAAA/AD/iAP/Q1v//MQoAMAF/AOnB6cEgAAobKAAK5SAA6j/pPwOAQAFeAA3U5QENAI8BfwAAwQDBHAAAUxDhI8wdAAA/AD/jAAGrzFUMABUCfwAAwQDBOQEUBg4JDxQFFf4c9hTwDe8GCYA0AmcAHfwJ+gf1A+r88vj08/np/hEAmQJ/AACqCOkP8xP6GAAWCAwNBhIBWeEA/qf69fL78QX5DP5YCgAhA38A/4j78/L7AOkXAw0HCQwFEwF4BgBaA38AAMH/wR8AAD8APhAAkwN/AADB/8E5ABkJCgsEDvsT+Qf0Bg0IBgoBDfoP9AnyBAeAsQNnABAACf0E+f73+PruAAeAsgM2ABP/CfwE9/329fvu/woAKAR/AOnB6MEhAAkbKAAK5SAA6j/pPwOANwRdAA3V5gEPAIcEfwAAwf/BOAAbCgsOARP5Du8JCwYICgIM+xDzC/IEB4ClBGcAEAAJ/QT4/ff5/O3/B4CmBDYAE/8H/gb4/vX0+e7/CgAbBX8A6cHpwSAACRopAQnlIQDqP+k+A4ArBV4ADdXm/wkAnQV/ABbBFsEiABY/Fj/gAOOg42AGACUGfwAAwQDBHgABPwA+CABTBn8A/+gi/wCbHgABZSIBABgIALwGfwAA6CH/AJsfAABlIgEAGA4ALgd/AADB/8EfAAE1KQAByx8AAD8AP+EA/8/XAP8xCgDUB38A6cHpwSAACRopAQnlIQDqP+k+A4DkB14ADdXm/wcAMwh/AADB/8FRAAAXzwH/ZQ8AyAh/APzB+8EcAAReG6IYABtfBKEdAPw/+z/ZAOir6FUKAIsJfwDpwenBIAAKGygACuUgAOo/6T8DgJsJXgAN1OUBDQDqCX8AAMEAwRwAAFMQ4SPMHQAAPwA/4wABq8xVDABwCn8AAMEAwTkBFAYOCQ8UBRX+HPYU8A3vBgmAjwpnAB38CfoH9QPq/PL49PP56f4GAPQKfwAAwf/BHwAAPwA+DwAtC38AAMH/wR8AAS0L/xbUJADiMhAMBg0BEvoQ9AvyBQeASwtnABAACvwF9/3y9vvu/w==',
  nSar: 'vwRfAAsCswDu+/b3+/MC6p0AnQCeAJ0AnQAA6icABvEA8vz5+P71Cfj/9/kA9yq+GQ7jJQ0EE/oZAQHTHAAAajQBB+4A+P349v32Cfj/9/r/+QbyJcgZDuImEQYMDgMV+xM4AAbw/vD8/Pn/9gj4//j6//gE9ijFGRHhJAwDEvkVAAvwEfgP/hEEAesbAAFqVgEA7Nb+9fv4+frqA+oQ3hkK8xz/FQkJHAIBvxsAAWobAQCVHAABag8BARXrAfUa9Q3yCAaADAKcAAcAB/wL6uMA/RIGgEMAawAfAQDc9fzwAAEZCoAnAWsAVgEA8O8E7f7w9/fu7QD9AQMVCIBoAUkADAAJ+wDw+PbyAPcIAA4IANkCrQD2+P/zCfcMAAgHAQ34CVUAHwODAPL89vj79gDwB/MTB/4PBwcE/wT7//P09eH5BOkM8BP2HP4VBgHmHAAAaxv/AJYcAAFrc/8A8fD/8fnvB+wA8fn28/3oB+sN8BbyExTqD/cOABEGBgcCDPz95hsABRcGBgYAALwcAAFrJwAE+wL4/Pbo+QToDO4L+Q78E/8QBAHlHAAAahABABWlAKQApQCkAP+19vnt/PID9ggWCA0LBw8AEPwL9gr0BQuAfARrABgAAMvx+fIA+AL4CP4FDwYJCgMOHgB/AoEAAOsYAAjuAPP++PYG+wD5/Pz5APYD+Qz3FQEHBAkLBQ8ADPobGf8AycLYEvArIgHjHAAAahABABXCAA==',
  nSarE: 'KAcdAC0AgQDt+vT2+vIA8AnvEPYe9Ab6Afn5+fT+3Qj56hn4Hf8TBg0LBg4AD/wK9gvTFP4MBwYKAh/4BxbpCB4AEwKBAO369Pb68wDuCu8P9x70BvoA+fn59f7xAuwH+ekZ+B3/EwYMCgYNABP0EtQU/AT/BwcICgIg+AcW6QgKAJ0AfwDpwenBIAAJGikBCeUhAOo/6T4DgK0AXgAN1eb/DwD8AH8AAMH/wR8AACwLARfTJADjMgsIChABFPoP9grwBgeAGgFnABAAC/wF9/zy9vvu/woAlAF/AOnB6cEgAAkaKQEJ5SEA6j/pPgOApAFeAA3V5v8PAFMCfwAQwQ/BIgAUXRWjIwAPPw8/4QDupexb3wDspe5bCgAoA38A6cHpwSAAChsoAArlIADqP+k/A4A4A14ADdTlAQgAcQN/AP/oIv8Amx4AAWUhAQEYBgDiA38AAMH/wR8AAD8APgcASQR/AADBAMFQAAAYzwD/ZgYAqAR/AADB/8EeAAE/AD4PAOEEfwAAwf/BOAAbCgsOARP5Du8JCwYICgIM+xDzC/IEB4D/BGcAEAAJ/QT4/ff5/O3/B4AABTYAE/8H/gb4/vX0+e7/DwBVBX8AAMH/wR8AAS0L/xbUJADiMhAMBg0BEvoQ9AvyBQeAcwVnABAACvwF9/3y9vvu/woA7QV/AOnB6cEgAAkaKQAJ5iAA6j/qPgOA/AVdAA3V5gEPAEwGfwAAwf/BHwABLQv/FtQkAOIyEAwGDQES+hD0C/IFB4BqBmcAEAAK/AX3/fL2++7/CQCwBn8AKrYBzB4AATMsS94A59PnLQ==',
  nTec: 'RwdbAL4BswDm+vL2+PEB7psAmv+bAADsBv4AlhwAAWsb/wGWGwAAajMBBvEA8v369/31CfwA9fv9+AT1J8UZDuMlDQQT+hkBAdMcAAFrTAAA7uwF7Pvy8f3vA+8P7xX7EgQC6hoAATkGCw8BBvsC+fv08Pz/6xQADgUKCQYOABH3Eu0J7gD1/AATSgABlRwAAGomAQX4/vL2+/H9Au0I8Ar2EPkX/hEEAeUcAABqEAEAFbkBuQDuGOwP6ggJgL0BnAAPABD8DPgO8rYA/gkECAcGBoAKAWsAHwEA3PX88AABGQuAXAJrABgAAMvx+fIA+AL4CP4FDwYJCgMOCICCAUgAC/8H/P7t+PrzAvoKAgxdAKUDrgDt+/P3+vQA7qYApf8B60v//+3T/fX6+PX98ALtCegI8xkK9Rb8EQINBQUHAhkAAMAcAAFrGP8BlhsAAWsZ/wCWHAABa1D/AOHyC/IF6//v+A3pEAcLABP00OYO6SkcAN8cAAFrTP//7/QE8QDt+Pj0/fAE7g3xFPoVAwDrHAABPAcJCgIG/QT7Avn++vv68v3+6wz/EAMLBgkMAw7/DPgQ+Ab1BO4A9P0AEUMBABWmAaUA6xbsDegICICxA5gADP8P+xfwuAAACAMGBgUIgEYESAAIAAn7/+/4+PQB+QkBDWMAEAWuAO778/f58wHv9P8A7BD+AJYcAAFrTgAA8PcD8gHw/fb69/T97wTtD/EY+hIEAescAAFrNv//9u7/9fv6+f72A/UL9/X0Ae0L9A/6Hv8SBQL1HQABbhv/AZYbAAFrcgAA7/EA8fn0BvEC8v72+/j4+vIB6QbyCvMa7xEU8QrzDvwOAwoIBQ7+/uUcAAUYBAQHAgG7HAAAaigBBfj+8vb78f0C7QjwCvYQ+Rf+EQQB5RwAAGoQAQAVjACLAYwAiwDoFukN5ggHgB0FmAAb+x3vsgAACQQHBwQPgMkFawAOAAC38PnoAPkEAAcGAxoBABPiAvwDAAcKBBkAC4AEB2sAGAAAy/H58gD4AvgI/gUPBgkKAw4IgEUFSQAMAAn7APD49vIA9wgADggAWQOsAPT7/PQE9Q37DAUEDPsMIQArAIMA7/v2+Pv1APEI8hH4CxH3B/8JBQUJAAX7Avn97/Xy8fjyCvn++vgA9Qj1EPoi3xYR4RgSDAsPBhEAE/sO9QvzBQ==',
  nTecE: '5A0bAEEAgQDi9uzr+OMB7ATzEekY9CP+HQcAQc8AAOoU///m5gH5BPcL+x8DDwgNDAgJAhT/D/wGE+wHEAC9AIEA5vfv8Pbp/+EH6w/uGPUb/xkJERAKGAAf9xjwEOoJEIC/AGkADAAM+wj2Be8A7vvv+Pb1+vQA9Qb3C/wO/xUFDgkMFgAjBoEA4/bu7vflAuEM6RTxF/ohAgwF+hXl++wG9gr8Cf4bCBMOChQCFPoHF+4GFgDYB4EA5Pft7vfoAd8M6BPxGPkhAgwF+hbn+usG8hH9GQYUCQkIBBECFvoHF+8GHwAWCoEA4/bt7ffkAO8F7Af0C/UX9SP+GgYDAgBAzwAA6hP/AObmAfQI+wn8DgARAw0HDAcGDwUT/w/8BhEAA/IFHgA0C4EA7fr09vrzAO0M7izsBPwB+fn49P7xAu0H+eke9xgAEwYMCgYOABH8CvgJ0hX9CwcHCgIN/hL6BxbqCBcAtAuBAOT37e724wLjC+oV7xf6IQIMBfoW7vvqAvMI+A//HgkRDQgLAg7/DvsHFu8HEACnDIEA6Pju8PXn/+QJ5hDvFvca/xgIEhEKFwEc+RfwE+wKEICpDGkADQAL+wj2BfAA7Pzx+PX1+/MA9QX4CvsQABMEDwkMEAA1DYEA6Pju8PXn/+QJ5hDvFvca/xgIEhEKFwEc+RfwE+wKEIA3DWkADQAL+wj2BfAA7Pzx+PX1+/MA9QX4CvsQABMEDwkMCQAMAX8AFsEWwSIAFj8VP+EA45/jYQ0AlAF/AADB/8FVAAAXygEBHjAB/xbRAAAZNQEAFw8A/QF/AADB/8EfAAEtC/8W1CQA4jIQDAYNARL6EPQL8gUHgBsCZwAQAAr8Bff98vb77v8NAHECfwAAwQDBHAAAUxDhI8wdAAA/AD/jAAGrzFUPAP8CfwD8wfvBHQAEXRujGAAbXgOiHQD8P/s/2gDoqudWDQCgA38AAMH/wVUAABfKAQAdMAIAFtABARg0AAAYDQAIBH8AAMH/wR0AAFMP4iTLHAAAPwA/5P8Ars1TCACDBH8A/+gi/wCbHgABZSIBABgIABcFfwAA6CH/AJsfAABlIgEBGA0AiQV/AADB/8FVAAAXygEBHjAB/xbRAAAZNAAAGA4AYwZ/AADBAMEfAAE1KQAByx8AAD8AP+EA/8/XAP4xDQDmBn8AAMEAwRwAAFMQ4SPMHQAAPwA/4wABq8xVBgBsB38AAMEAwR4AAT8APgoAOwh/AOnB6cEgAAobKAAK5SAA6j/pPwOASwheAA3U5QEHAJoIfwAAwQDBUAAAGM8A/2YOACcJfwAAwf/BHwABNSoAAcseAAA/AD/iAP/P1gD/MQYAqgl/AADB/8EfAAA/AD4OAGIKfwAAwf/BHwABNSoAAcseAAA/AD/iAP/P1gD/MQ4A9At/AADB/8EfAAE1KQAByx8AAD8AP+EA/8/XAP8xBwCTDX8AAMH/wVAAABjQAP9l',
  ycn: 'iAcIAFcBrQD2+P/zCfcMAAgHAQ34CSIApgCDAPP98vb68wD1CfAQ+AwR9wb/CgUGCP8H+AH4/fP18vD48wr5/vv7/vcF8wf7DP0j3hYR4RgSDQsOBhIAEfoQ9wnxBhMA/v+CAADqHAAF9v/3/Pvp+gPsCe8M9hH6FP8QBADlHAABag8BARXBAQuAOABrABgAAMz8/Pb86wL4Bv0GEAgICgIRVADaAIEAAOwG/gGWGwABa1D/APH2A/MB8P33+/Xx/fEF7Q3yDPsO/hIDAewbAAFrVgAA7OQA7/31+vj1/fAC7QnoCPMZCvUW/BECDQUFBwIZAADAHAABazIABPwE7vz09/31CfwA9fv9+AT1J8QZDuMmEgcLDgIX/BAf/wGWGwABa1AAAPDwBPH/9Pz4+/fvAOoH8g32FvsSBAHrGwABahAC/xWXAJcAlv+XAAiANwFJAAwACvv/7fj48wH2CAEPCoCnAkkADAAJ+wDw/vv6+/IA9wgADgMFXAATA4EAAetcAAHH+fzr/vgE/QcBBgUGEwIAFrYAAOsY/vz3AfIG9Qv4GfsYBAHnHAABaz8APwAA9OH/9PrzBPUB8v73/Pn7+PT+6QbxDPUQ+xcBB+8O8hP4Gf0GFusE9Ab5CP8NBAcGAxD/BvgA+v35FvYFBwMJ/hL4DPcF7gTs/v0HAgUFAisBASEd/wGWHAAAaxX/ANQC9AT4DvYT/RYECwkGDwExEwEBlRwAAGoPAQAWnACcAJz/nAAHgJUEawAWAADV/vn8/PcA+wULgMgDRwAMAAb9BPYG9/r57v30Bv4FAAsEB4oAMgWBAAHrRf8A5cv++Pr99AH3BfgH+wr+DAQAEh3/AcgcAABrG/8AlhwAAWtLAADv5frt9fjy/fEE7gzxEfcX/RYCEQf5FfP77/7xA/gF/AcADAMGCAcrCR//BPr++ur7A+4J8Qr6DPwS/w0DAfQbAAFrIgAE+wXx/uv2Bvn/+fr+9wL2BPoJ+wn/EgUHBwYLAh36FRn/AJz1+/j5+/b/+APyA/oL+A38FgARBQgF9xPy+vX+9QP9BAAGBQUTAgE9AD1F/wD23v33+/r2APAJ8vfy//AF8Ar0DfgM/Bn9BRbkB/QMAA4HBwkCC/0F9vz2FfcEAgUL/hX4C+4I7wH0//4HAgQFAioBACATAQAWiACIAIn/iAAOgDUGawBLAAC89Pr0APcD/wIOBwYIAg77DvYI9ATcAg==',
  pmcM: 'twU5AK0AtgDw+wjoDwMM/Qz1CPSVAJT/AOwK/gHVA/cI9gr7E/4PAwHc8PcL8A0EBv4D+vr48QDyBu8N8PES8BX3F/4SBQ4OAw3+CvkK9wYBaRT/Ac8F8gz2FfwWBAwJBhQALBMBAZUcAABqEAEAFesB8B3zDvMHB4AjAGsAHQAA1v3+9P31Bf4HBoCOAGsAFgD/0/r39wD7BskAVQSvAOr77/f48wDukwCTAJMAkwCTAJMAkwD/6xL+ANz2+P/wC/EP/A0EARAbAAHRHAABa0QAAfXe/ff7+/n+8Qru9/L/8AXwDvEV9xn9BRbsBPIH+gj/DQoJEP8F/AL6/PUX9gcO/hXyD+0F6v/+BwcGKgEBIR7/AZYbAAFrUf8A5cv++Pr99AH3BfgH+wr+DAQAEh3/AcgcAABrIgAE+wXx/uv2Bvn/+fr+9wL2BPoJ+wn/EgUNEgId+hUYAAGVHAABajMBB/AA9f359v32CfwA9vz89wXzJsYZD+MlDwUOEAIW+xAZAQLTBfQJ+Ar8E/8MAwHYGwABahoBAZUcAABqGwEBlRsAAmtyAAHw8P/x+e8H7ADx+fbz/egH6xHtE/USFO8L8w7+EQQICgQL/f7lGwAFFwYGBgAAvBwAAWtMAADu8wTxAO339/AA6wbyD/QT/RAEAeobAAE5BAoHBAr+BvsC+fv08Pz/6xQAEQcKDAQR/BLzDuwF6/sAE0wAAZUcAABqEAEAFYwBiwDqFOYO2goHgFoEmAAo/Rj4FPWUAAAGBQgEgFgBawAdAP/b5QAGgJ0DawAdAP/W/v70/fUFCIARBUgAC/8H/P7t+PrzAvoKAgw=',
  kst: '9wc4AB0AvwD7/gPrEQAK/Aj3Ce7qE/gD8QD1/AfuEgIT98L/AetB///v9ATwAPP79/j68gLnCfMN+BL+DgQB6hsAATYFDQYDC/8F/AL5//j7+vL9/usVABIICQwDEP0R+AvuCO8A9P0AEUMBABW7AfUi9RLwCAiALgBIAAgACfv/7/j49AH5CQENdgBYAbUA8/wI6BACDP4K9wryzf8Arvv88fzpAvwEAAUHBhgAABXmBPkG/QsDCQkBBPr98xf7BRH7EPML8QPx/vP5+PIA8AX1DfXz9P/vBvMN+Bv7HgUB7RsAAWoYAQGVHAABa0oAAfXh/+/5+vj+8QbyD/ME/hECD/8G/QH59/rtAOIN9ewP9xP6E/4VAw0GCAkEDv0N8g7xBOP//AoIBC8BASEbAAGVHAABa1IAAPDvBPH/7Pf27gDrBvMM9hj6FAQB6xsAAWoaAQGVHAAAahABABWiAaIA+RP3D/EL7gTv/fH0++8C77AA8BzxEO0HB4AKApwACAAH/Avq4gD9EAIGBICDAkkACQAL+/7tBYB3AkMAE+b0AfgG/gsIAKIBqAD4+f/3BvgM/wcHAQn6CJUAWQaDAPL89vj79gDwB/MTB/4PBwcE/wT7//P09eH5APv8//QCAxP6FAsCABSRAJEAkQAB60f///HoBPP+9Pr18v3wBO0P8Rj6FAQB6xwAAGozAQbxAPL9+vf99Qn8APX7/fgE9SfFGQ7jJQ0EE/oZAQHTHAABazMAA/wE6/z39v32CPj/+Pr/+AT2KMUZEeEkDAMS+RQADfIU+Bn/FAYA5hwAAWsb/wCWHAABa1H/AOXL/vf5/fUC9wX3EPoNBP8RHgAByBsAAWtMAADu8wTxAO339/AA6wbyD/QT/RAEAeobAAE5BAoHBAr+BvsC+fv08Pz/6xQAEQcKDAQR/RD4DO4I7gD1/P8SRAL/FaUApQCkAKUA/7Pz+er+9AT6BhYIDQsHDwAQ/Av2CvQFBoCXBWsAHwEA3PX88AABGQSAFgVJAAkAC/v+7QiAiQdIAAv/B/z+7fj68wL6CgIMBYAKBUMAE+b0AfgG/gtSACQDgQAB6yYABfgC7fz39/72CfwA9vz89wXzJscZD+MkDQQT+hoAANjw9wvwCwQI/gP6/vv4/PEC5RLw8gr1D/Yb+RABDAQLCQUK/hTxDwFoVv8A7tX98vn49P71AesH7AvtGQr0GPwSBQ0KBBgAAMAcAAFrG/8AlhwAAGo0AQby/+78/Pn/9Qn4//j6//crvBgP4yURBgwOAxP7FRQB/xWbAJwAm/8GgGoDawAfAQDc9PzxAAEXCQC1ACIA+P76+/3xCPUO/goHAg75Cw==',
  kot: 'VQI2AIEAtgDw+wnoDwML/Qv3CvKqAKr/AetB///v9ATwAPP79/j68gLnCfMN+BL+DgQB6hsAATYFDQYDC/8F/AL5//j7+vL9/usVABIICQwDEP0R+AvuCO8A9P0AEU0BAZUcAABqEAIAFOsB8Bz1DfAJCIAuAEgACAAJ+//v+Pj0AfkJAQ1pAPkAgwDx/Pb4+/UA8gjyEgcCAf0G/wkIBgX+A/v/9fPz4fkE6wvwEfYf/RUGAeYcAAFrMwAC/QXt/fT2/fUJ+P/4+v/3BfUpxxkP3yUWCAnwEfkGEvgIAAcEBAX/B/kL0hsH9iv2EfUH8wLy/vf6+hhHAEcAAPThAPH6+PX/8QX1DvMG/REDD/4H+//6+PvtAPQD7gn07Q/3D/si/hgICg4AEvcO7Aji//wFAAUHBDABACARAQAVnACdAJwA/7T0+e/98gP3CBQHDw0GDQAT/Ar3CfQF',
  kar1: 'gwhQAHIItwD2/fr8+PX1CfIG7QHx/AnnDwMN/Qr3CfOQAI8AAOpB///v9ATwAPP79/j68v/3AfcG8gr2DPsQ/wwEAeobAAE2AgkDBAYDC/8F/AL5//j7+vL9/usVABIICQwDEP0R+AvuCO8A9P0AEUMBQgAA8PAE8f/0/Pj7+/n89gDqB/IN9hb7EgQB6xsAAWoPAQEV6QH9CgALAwYGAxD+BhP2BQqAQwhJAAwACfsA8P77+vvyAPcIAA4DBQqApgdIAAgACfv/7/37+/30AfkJAQ0FBWwALQW2APD7CegPAwv9C/cK8v8AugC6AO0g8g3uBvIA8vwI6BACDP0K+Aryzf//re357wD2BQAHBgQZAgAU7AL4A/kI/gsGCAf/BPj99Rb7BAcBCAAI+wvzCvID8P70+fn2/u4F9A30+fv6+P/zA/YJ9hH5Hf8SBAHtHAAAahkBAZUbAAFqSwEA9OEA8fr49f/wCPIO9SMABvwA+ff77QD1A+0J9e0P9xT6HP8MAg4HCAsCDP0N+Qn0BuwD7f/9BAAGBwMwAQEhGwABlRwAAGoQAgAU6wHwHPUN8Ak1AMYFtgDw+wjoDwMM/Qv3CvK9/wDsQf8B7///8wTxAPT8+fv59v75//MD8gj0DvgT/g0EAeobAAE5BAoHBAr+BvsC+f74/fz6/fb//+sUABEHCgwEEf0Q+AzuCO4A9fz/EkMBARW5Ae8d8w7zBwiA2wVIAAv/B/z+7fj68wL6CgIMWADlA7UA9f309/UH8gP1//T7+Pn79v/0A/KjAKP/owAA6xL/ANz5/Pz6//cC9wr1D/wNBAEQGwAB0RwAAGpFAQD04f/2+/v6/fkA9Qnv+PL/7wbvDfMU9xn9BhbvA+8I+QoBDAkIEP8H+P/5/foX9gcO/hX4C/IH7wLw/v0HAwYFASoBACAXAQHYBu4K+Az8Ev8MAgDaHAABahoBAZUcAABqEAIAFOgB/RIEBwYDD/4GE/UFB4CyA5wABwAJ+Qjt5wD8EQIGBICqAmsAHAEA2uUAA4B7A2sAHAAA5QWAeQNaAB3l8vz1BPwGCADPBKgA+PgA9wb5DP8HBwAL+AeHAB0AgwDw+/X0/fME7wf2Bv0PDfkKAAYCBgYDBf4C+ADg+Pz7+v74A/YK9RH8CQIEAwEPGAAB1RwAAWsa/wCWHAABazMAA/wE8P/2/vz2/fYJ+P/3+v/5BvIlyBkO4iYRBgwOAxX7E1b//+3kAO/99fr49f3wAu0J6AjzGQr1FvwRAg0FBQcCGQAAwBwAAGo0AQbwAPX9+fr9/AD2CfwA9vz89wXzJsYZDuMmDwUJCAUIAhb7EF4BAPDW//L8+Pv49f32//QD7QfuCfAZCvIg/wwDCwUFCQMeAQD93e7++wH2CPgM/wcEAwX7CQsGAdAbAAFqEAL/FZkAmQCZAJkAmQD/6w/+ANjo//8m+w76BvcFIwB4BoMA8/3y9vrzAPUJ8Af7Cf0MEfcG/woFBgj/B/gB+P3z9fLw+PMK+f77+/73BfMH+wz9I94WEeEYEg0LDgYSABH6EPcJ8QYZAKwGgQAA7Ab+AJYcAAFrUP8A8fAE8f/2/fb6+/n78wHsBvMQ9RT8EgMB7BsAAGoQAQAVsQAKgAkHSQAMAAr7/+34+PMB+gP8BQEPBAU=',
  kar2: 'MQZPAF4DrgDu+/L2+vQA78MAw/8A7A7+ANcE6QnvDfMS9xn6CRXiC/MN+hUALB3//+H79vf5DuwSCwgNAwwBIRf/AZYbAABqFQEDzgnzDfrk6BXuJyoA2h0AAGtzAADv8QDx+fMG8ALz/vX69O0B5QbzC/IZ8REU7wv0Dv0LAgsIBg3/A/795hsABRcEBQgCAbscAABqDwEBFa0BrADsFuwN6AgGgGoDmAAZ+xrvtwAABwUJBoCIA2sAHAAA1v399P71BhIAcwKEANfR9e/67wDtBvIN9RD7HQAZCvcU7fnu//cE+wkBCwgQKTARADcFhADW0PDgAOsG8w31EPsdABkJ9xXt+e7/9wT7CQEMBw4qMR4AawWEAPTi/+oD8wj0EvYV/w8FBPH+9vj29PoN6wkCEgsJE/8V9BoECv8M9wrwAfn7/PkG7/f89QL5CP8RCx4SABIGhADUzvbv+/EA7gbyDPYR+h0AGQn3FfH67/31A/kJAAwHDyoyFwD8AYMA7Pry8P7yA/MR7uz4AO0f7Af2AfUY9gUO/BD1De4NFw0NDQgPARL6DvUK8wUIgP4BbQAJ/QT2/vb49/YH/AkDDBcAwASDAOz68vD+8gPzEe7s+ADtH+wH9gH1GPYFDvwQ9Q3uDRcNDQ0IDwES+g71CvMFCIDCBG0ACf0E9v72+Pf2B/wJAww1AP7/ggAA6mf//++6AADqFP0G+wP2/Pb4/PAD8xDt9gfyEfIO/A8AFQcIBwYMAA/6DhMAAb0cAAFrVAAA2s3/+P76+v75AfQF9wr6DQAGA/8RFgAK8gn8DgAHBAEPGwAB0RwAAGoQAQAVlgCWAQSA8wBrABwBANrlAAgAfwFfAPT5/fII9A3+CwcCD/gLCAB8ASEA9fYA8gn3DP8KBwIP+Qo=',
  kar3: 'JQZxAJcCtgDw+wnoDwMM/Qv2CfPBAMH/AetF/wDly/74+v30Bu8H+wr+DAQAEh3/AcgcAABrG/8AlhwAAWtAAD////Xi//P66gXr/PL1+ewD7ArzFfcYAAT0CfQb8hn9BhXoBfUH+QwDDQgFD/8H9vz1F/YHDgAP+g32CO0F6v/+CAcFKgEBIVUAAPDvBPH/7Pf49P3uBO8P8Rj6FAQC6xsAAGo0AQbx/u72/PUJ+P/4+//1Kr0ZDuMmDwUMDAUT+hcUAQAWkwCSAO8d9wvvCvEC6/wI5w8DDP0M9Qj0vQC9AO4e9QzyCASAugNJAAkAC/v+7QiAFwNHAAsAB/0K7fr57f30B/8QBYCuA0MAE+b0AfgG/gsIAHwDqAD4+AD3BvkM/wcHAAv4BxYA1gGDAPP79fb79ADxCe0k2gPw+PUT7Q4OBQ0ACvkR7BYOBgoKBAoAEPsL9AvyBQiA3QFtAAr/BfX89fX7+wb9CgMIFwCwBIMA7Pry8P7yA/MR7uz4AO0f7Af2AfUY9gUO/BD1De4NFw0NDQgPARL6DvUK8wUIgLIEbQAJ/QT2/vb49/YH/AkDDBUADgWDAPH69vb78gHxCu4j2wLw+PYU7RASAhX5EOwVEAcICAUNAAz6DvYJ8AYIgBQFbQAL/gX3/PX1+voH/gkCByYAfwWDAOv68/L/6gf1Cvr2+vn2/ukG8g32EfsWAQjlAgAVB/YcBRD9C/YH8//4+wTz9/7zBv0LAwkHBR8DABXiAvkE/QgCCAkFGf0GFPAFGgDkBYMA4vgF8QP6EgUU/Qj2//D29PL68wvz/vn5//YJ9BH6I9EVEOMiEwwLDQYQABH5EfIM8AZNAP7/ggD/6xP+/9v4/Pz1AvUG9wz6DgAGAwEQHP8A2PD3+PAC7Q7yDvwUABsK9hPy+vX+9gL8BgQJFQMBPQA9XAAF+QD0+vr7/u0G7ADz/PX1/PUA6gXuDecZCvQZ/RIFDQ8DBP8L6A71FvsZAwDr7vj38QHvCvMV+RQD+RTzAPwEAgkIAgr9C/cR5BQL+w30EukR/2gQAQAVnwCfAQSALABrABwBANrkAAqA4QBrABQAAMz5+vP98gT3DA8GCQoDDggAZAFfAPT4/vIG9g/9CwgCDfkLCQBmASIA9/37+/7yB/UO/goGAw76Cw==',
  mru: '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',
  mru1: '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',
  mru2: 'hgVyABwFpwD+/Ab8Avr+/Pn+5wLLCfEA9/339/31A/IG+bQAtP8A/CP/ANjy+/j5/PQC9QX6CPwN/wkCCQcEBwQYGAEBwhwAAWseAQGUHAABa0ABAeno+ff4+/j97wPvCfQJ+hD7FgAZ7wIE6w8IBQYHAgr9CfwE+QL0/P37/vcG8PcB+QT5DP0SAQsFDggIDAMN/gEcIAAM/Qf5A/cA8/34+fnq/P/8CvYL5gj2EvkXAwMC/gP2//oE9xj7CO8KDwMLBQcGBAcBC/0L+Qj5BCABAASbAZsA+AP7BQAMCARL9RkBCQcDD/0JBIBXBGwAGQAA2OcACIA1BD0ABgD97fz5+f/7BQAJBQgKAOUCnwD6/v36APsE+i3rAwABA+Eg+QQ3AH8AmwDz/vb7+/j/9AL8BAL/CgQHCAMJ/wX9BfgD7Ln/APwL///N7QMICwIJ/w/4DPMG9AD3/fj4/vUC9Af2Cvn0/PIE/vwR+hAADAMb/P/60tgC/C0lANsdAAFsHv8AlR0AAGsTAQED7AL9EfkN9AgJgB4AagAH/gX4APL78fQI+gwBDAQFCAAAApkA9/r+9Qf3DP8HBgEL+ggIAHwEmQD3+v71BvcM/wcFAgv6CZUA3QBxAAD8Iv8A2O74+fIC8wj4Cv0RAgwMBRoZAADH6vj6+f73AvYI+BT6GgQMDPwD9/jz/fcF/AoBCAUGCAQQAwBrWgER+wb5APPN//D89Pn6+Pz0//QD7gf0C/oO/Q4BAAT1AvoK/h4EFAYHCAMpAv76+/vs/AD0A/UL8xP4GAAMBQgGAOP5+/v5BP4JBwv9BPgA9/369/vxAvQL+RT8AAD6Bu4J9gn6Ef0QAgoFBgcDCvwQ9wgBam3/AO+8AP/8DvwJ9gTt/+/88/v69fz4AfkE/wUQCAIN+Any//n3//IF9Qn5C/0TAA0ECwcFBwUN/xf1EPAHKQAAqx0AAGscABH8BPoC9f72+vn6/fH+Ae8I8RH2E/0SAw4JAOEcAAFrFAL/A4kAiQCKAIkABIAcAWwAGQD/1+gBDoDSAWwAIgAAv/r39vvuAfgH/Ar/DBIGBgUECP4T+wYNgN0CbAAiAAC/+vf2++4B+Qb7C/8MEgYGBQQI/hMIgPoAPQAFAP3r+/r6APsFAQoGCEAATQNxAPT7+vUC7gzz9v70BP39DPocAAn97Pn19v34APYD+Qb6C/wQ/wwDCggB8xwAAGsbAAz+BvwG8v/x+/f3++79AP0J9w7hCfgK/BH/DQT/BPb//ALxIPgH9gUYBwwMAgr+C/kK+AUfAQAEvgC9AAD8C///z+gDCggECQEN/AvyCQiASgNqAAj+Bfn+7vr29gf7CgEOCYB2AzUABAD94ff49QH7BP4GAQwKCg==',
  ment: 'qwMoAMoCtgDw+wjoDwMM/Qz1CPSoAKj/AOwK/gLPCvMM+uToFe4nKgHaHAABa08AAPDwBPH/7ff27QHqC+8N+RL9EQQB6xwAAGoQAQAV6wHwHfMO8wcGgGcCawAdAP/W/v70/fUFCYDbAkkADAAK+//u+PjyAPgH/w4EB3YAeACDAPH89vj79QDyCPISBwIB/Qb/CQgGBf4D+/7z9PXi+v/7/f/0AgIIABD7DwsCABSvAAHrKAAD+gPw/PT2/fYI+f/4+/75BfMoxhkR4CQMAxP5FP8N8xP4Gf8UBgHmHAABaxr/AZYcAAFrUAAA5Mz+9/r99AbvB/sK/gwEABIdAALHGwAAakwBAO70BPEA7Pf37gDuCe4N9xH9EgMA6xsAATYFDQYDC/8F/AL5//j7+vL9/usVABIICQwDEP0R+AvuCO8A9P0AEUMC/xWlAKUApP+lAP+09Pnq/fUE+QcSBg0JCQ4CE/sO9wn0BQiAqAFIAAgACfv/7/j49AH5CQENIABGA4MA7/v29/v1APMI8RH4DBH3Bv4KBQUJAAf3/u328u/38wr6//n5//YG9BL5It4WEeIYEg0KDQYPARL7EfcK9AYIAHsDgQD/7Af+AJYbAAFqDwEBFQ==',
  mentE: 'YAUdAC0AgQDt+vT2+vIA8AnvEPYe9Ab6Afn5+fT+3Qj56hn4Hf8TBg0LBg4AD/wK9gvTFP4MBwYKAh/4BxbpCBAAHAKBAOj47vD15//kCeYQ7xb3Gv8YCBIRChcBHPkX8BPsChCAHgJpAA0AC/sI9gXwAOz88fj19fvzAPUF+Ar7EAATBA8JDAgAbwB/AADoIf8Amx8AAGUiAQEYCgD5AH8A6cHpwSAACRopAQnlIQDqP+k+A4AJAV4ADdXm/wgAQQF/AADoIf8Amx8AAGUiAQEYBgCzAX8AAMH/wR8AAD8APg0AegJ/AADB/8EcAABUD+Ikyh0AAD8AP+QAAKzNVA0ALgN/AADB/8FVAAAXygEBHjAB/xbRAAAZNQEAFw0AlwN/AADB/8EcAABUD+Ikyh0AAD8AP+QAAKzNVAgAEQR/AADoIf8Amx8AAGUiAQEYDwCDBH8AAMH/wR8AACwLARfTJADjMgsIChABFPoP9grwBgeAoQRnABAAC/wF9/zy9vvu/wkA5wR/ACu2AMwfAAE0K0rfAObT5y0=',
  kar4: '+gNYAOUDtQD1/fT39QfyA/X/9Pv4+fv2//QD8qMAo/+jAADrEv8A3Pn8/Pr/9wL3CvUP/A0EARAbAAHRHAAAakUBAPTh//b7+/r9+QD1Ce/48v/vBu8N8xT3Gf0GFu8D7wj5CgEMCQgQ/wf4//n9+hf2Bw7+FfgL8gfvAvD+/QcDBgUBKgEAIBcBAdgG7gr4DPwS/wwCANocAAFqGgEBlRwAAGoQAgAU6AH9EgQHBgMP/gYT9QUHgLIDnAAHAAn5CO3nAPwRAgYEgKoCawAcAQDa5QADgHsDawAcAADlBYB5A1oAHeXy/PUE/AaHAB0AgwDw+/X0/fME7wf2Bv0PDfkKAAYCBgYDBf4C+ADg+Pz7+v74A/YK9RH8CQIEAwEPGAAB1RwAAWsa/wCWHAABazMAA/wE8P/2/vz2/fYJ+P/3+v/5BvIlyBkO4iYRBgwOAxX7E1b//+3kAO/99fr49f3wAu0J6AjzGQr1FvwRAg0FBQcCGQAAwBwAAGo0AQbwAPX9+fr9/AD2CfwA9vz89wXzJsYZDuMmDwUJCAUIAhb7EF4BAPDW//L8+Pv49f32//QD7QfuCfAZCvIg/wwDCwUFCQMeAQD93e7++wH2CPgM/wcEAwX7CQsGAdAbAAFqEAL/FZkAmQCZAJkAmQD/6w/+ANjo//8m+w76BvcF',
  kar5: 'XARSAEsEtwDy+/Xz9Ar0BewB8vwI6BACDP0K+AnykACP/wDsAf9B///v8wTxAPT89fb79f/1AvIF9gv2C/wQ/wwEAeobAAE5BAoHBAr+BvsC+f74/fz6/fb//+sUABEHCgwEEfwS+gn5BewF8v75/QATQgBCAADw8ATx//T8+Pr37//1AvML8A35Ev0RBAHrHAAAahACABTqAfwMAAcDBwQDCgIJ/gYS9gUKgBsESQAMAAr7/+/49/IA+gP9Bv8HAggIgH4DSAAL/wf8/u34+vMC+goCDG8ABQG2APD7CegPAwz9C/YJ87oAuQDwHPEQ7QfxAPL8CecPAwz+CvcK8s3/AK77/PH88AD5AvwEAAUHBhgAABXmBPkG/QsDCQkBBPr98xf7AwYCC/sQ9wn1BO0A8fn49v3zBPAG+Qn69vj8+ADyA/gK9hT5GQASBAHtGwABahgBAZUcAAFrSgAB9eH/7/n6+P7xBvIP8wT+EQIP/wb9Afn3+u0A8gTwCfXsD/cT+hP+FQMNBggJBA79DfoI+AbxBOP//AYABAIDBgEvAQEhGwABlRwAAGoQAQAV6wHvHvEP8QY0AJ4BtgDw+wjpEAIL/Qr4C/G9/wDsQf8B7/ID8QDu+Pv6+/T/9gPwCPMO+BP+DQQB6hsAATcEDAcDCgAG+gL5//r8+vr99v//6xUAEAcKDAQR/RD5C/kF9ATuAPX8ABJCAQEVuQHwHPEQ9AYJgLMBSAAJAAn7/+/9+/r99QH5CAEOCACoAKgA+Pn/9wb4DP8HBwEJ+ggiAFACgwDv+/b3+/YA8QjyCfoI/gsR9wf/CAUGCQAE/QP5/u718fD48gr5/vv6//QH9RH5It8WEeEYDwoNDwcSABT7DvUL8wUZAIUCggD/6wb+AJYcAAFrUAAA8PAE8f/0/Pj7+/n89gDqB/IN9hb7EgQB6xwAAGoPAQEVsQEKgOICSQAMAAn7APD++/r78gD3CAAOAwU=',
  bill1: 'FAUsAJEEtgDw+wnoDwML/Qv3CvKfAJ//AetG///lzP73+v30Bu8H+wr+DAMAEx7/AMgcAAFrJwAE+gH1/frn+QXnDO8N+Az9E/8QBAHlHAAAahACABTrAfAc9gzvCgqAoQRrABgA/8vy+esC+QX8CA8GCQsCEnUA8wCuAO369Pb79gDulwCX/wHrZ///77oA/+sY+gX5APb6+Pf99ATzEO32B/IP8xn7GAULCQYMAA/6DhMAAb0cAABqGwEBlRwAAGoaAQGVHAABa0QAAfXe/fL0/vEK7vfy//AF8A7xFfcZ/QUW7ATyB/oI/w0KCRD/B/b89Rf2Bw7+FfgL8wfvAu///QYDBS8DASE5AAbw/e72/fYJ/AD2/Pz3BfMmxhkO4yYPBQ4QAhb7EB8BAZUcAAFrVgAA7Nb+7vX57APmEN8XCQIB8h8AEwYHBgIZAQG/HAAAag8BABaiAKIAogDqFuwN6QgHgP4AmAAW/BzuvAD/BgMJBwVEAJQCgQAA62j/APHw//H57wfsAPH59vP96AfrEe0T9RIU7wvzEP4PBwoMAgb9/uUbAAUXBgYGAAC8HAAAahsBAZUbAAFqUAEB8O8E6v3w9PrxAukM8BT4GwIA8fH69vX98gP0B/cM+hL+DQP5FPMA/AQCCQgCCv0L9xHkFQzuHukR/2gQAQAVmACXAAiAiwNJAAwACvv/7fj48wH2CAEPCQD8BCIA9/37+/7xB/YO/goGAwz7DA==',
  bill2: '/whxALUBswDv+/X2++8C75oAmgCaAJoAAOpo///w8QDx+fQG8QLo+fj4+vIC5hHmGPERFPEK8w78DgMKCAUO/v7lHAAFGAsGAbscAABqGwEBlRsAAWpQAQDw8ATx/+339u0B6gvvDfkS/REEAescAAFrcwAA7/EA8fnzBvAC6Pj07QHlEeUZ8REU7wv0Dv0LAgsIBg3/A/795hsABRcEBQgCAbsbAAFqGgEBlRwAAWtoAAHH+fzr/vgE/QcGDBMCABa2AADrGP789wD1BvMI+Rn5HAQB5xsAAWoQAgAUswGyAPYZ9A/yBwaAtgGcAAgAB/wL6uIA/RAIgPUASQAMAAr7/+74+PIA+Af/DksACQSuAO/79Pj48wDu9f8A6xD/AJYcAAFrTgAA5Mz+9/r99AbvEfkMAwATHv8ByBsAAWtI/wD05Pzu8/r0/+wH7g30EfocAQnlGgnyHQUP/Qz2CO//+fsE7vT+8wj8DgMKCQcoAwEjIf8BlhsAAWtQAAHkyP349gHvCPYQ/AkDABMdAAHHHAAAahABABWfAKABnwDpFegO5QgGgBYEmAAe+hvwsQABCgQHJQDgAoEAAetL///t0/31+vj1/fAC7RHbGQr1FvwRAg0MBxkAAMAcAAFrMwAG8f7u9vz1Cfj/+Pv/9Sq9GQ7jJg8FDAwFE/oXFAEBFZkAPwC8BYEAAOsnAAX3Au/79vj+8gn2/fz2BvElyRkO4iUNAxT7GQEB0xwAAWsyAAT8BO789Pf99Qn8APX7/fgE9SfEGQ7jJhIHCw4CF/wQZ///8e738AjtAPL79fX68AHoB/IQ9Bz9EgcO+hUAFQsKFP8c9w/zCQARIAEAFaIAogCiAAaAAgZrAB8BAN30+/AAAhUIgMsGRQAKAAf8++P3+PYE+woCEQiA/gZFAAgAB/oC7/nx8/34BAQcNgBfB4IAAOpo///w8QDx+e8H7ADv+Pj1/eUH7Q3wFvISFOsP9hACEQsGDPz+5hsABRgLBgG7HAABaxv/AJYcAAFrUP//8fAE8f/t9/j0/fAE7g/wGPoTAwHsGwAAahsBAZUcAABqEAIAFKQApAGjAAiAVghJAAwACvv/7vj48gD4B/8ODACaAiIA9v369gPwDvj59PX3CfQSEAkU/Rn6BggA5wgiAPL4/vEH9g7+CgYDDPsM',
  bill3: 'AwRJAIYAtgDw+wjoGwAU6agAqP8B6yIAA/kB7P35+v75CvsB9vz9+ArgFukh9Bv/FwUB+RwAAGoaAQGVHAABa3MAAO/xAPH58wbwAuj49O0B5RHlGfERFO8L9A79CwILCAYN/wP+/eYbAAUXBAUIAgG7GwABahoBAZUcAABqEAEAFesB9hnyEOcI6Pn07QLpjADvHfMO8wcGgFgBnAAIAAf8C+riAP4TFIA9AGsAOAEA9O4B8Pn69/3zA/MH9hD5EQEA+On66QHuBvEM/QcRBQsOAhcGgGkATgAN//7s9v/6Bf8KbACxA7YA8PsI6A8DDP0U6ZEAkQCRAJEA/+sP/gDY6P//JvsO8QvwAvD89vj79QDxBvIJ+BAN+RADBwgBBPcA4Pj8+vgA9QX2DPgS/wcEAQ8YAADVHAABahoBAZUbAAFqRwEB9eb/8Pn6+P7xBvIP8x//BvwA+vj67wDlDPXuAv0Q9xT7FQASBQ4QARH8CuwN4gD8CggERgAJ/QD36foD7grvFfYS/w0EAfMbAAFqGgEBlRsAAWpRAQHkyP349QHxCPUQ/AoE/xEdAQHHHAAAahABABXrAfAd8w7zBwyA4wJrAE8BALv0+eoF/wMMBQkKAhH7C+sM1wE=',
  sav: 'wAgiAIcBrgDv+/T4+PP/9gH49f8A6xD/AJYcAABqTgEB8PAE8f/2/fb6+/n78wHsBvMQ9RT8EgMB7BsAAGoQAQAV7wHqFeYP5wcIgJQBmAAN/xH7G/CxAAEKBAcHBAqAvAFJAAwACvv/7fj48wH6A/wFAQ8EBSIA/v+CAADqKAAD+gPw//n9+/b99gj5//j7/vkF8yfHGhDgJAwDE/kVAAvwEPgP/hEEAescAAFrG/8AlhwAAGoQAgAUqwCrAQuAQwBrAFUBAfHuA+3+8Pb48Oz//gECCAAQCYCDAEkADAAK+//u+PjyAPgH/w4EBysAWQKBAADrPf8A9Oz+8/z09vv4/fUB7QbzBvkL+Q38Dv8OAgnlGgnyHQQJAQj+CPwG+QT5AfT9+/wE7/f99gP6BfwPAwkJBygDASMgAAGVHAAAahACABStAHkAWgOBAADrJwAF9wLv+/b4/vYJ/AD2/fz2BvElyRkO4iUNAxT7GQEB0xwAAWsa/wGWGwABa1AAAPD3A/IB8P32+vf0/e0E7wj2B/sK/A7+EgQB6wEAGwAAajQBBvEA8/77/Pz6APUJ+P/4+/75BPUnxBkO4yYSBwsOAhf8EEv//+/0BPEA+P71+vj0/fAE7g3xFPoVAwHrGwABPAcJCgIG/QT7Avn++vv68v3+6xUADAQLCQYNABT3EfkF9QTuAPT9ABFqAQX3AvcA+P349v32Cfj/9/r/+QbyJcgZD+IlEQYMDgMV+xMUAQAUlgCVAJYAlgCVAAaAoANrAB8BAN30+/AAAhUKgE8ESQAMAAn7APD++/r78gD3CAAOAwUKgA4FSAAIAAn7/+/9+/v99AH5CQENBQVzAAIGgQAB6y//B/0F+QD3+vn2/fH/AOwT/gr8BvgB+v34+PvyAPYF9wvv9Ab2CvcV+BEAEAUNCgUJAgz+DfgM9gYLCAQJAAz8C0v///jh//j9+fn9+AD3BPYP8iMDBPz//Pz79P3vA+8I9/AF+/34AfML8Qj7IgMD/QD7/fz0/O4D7wj37xT2F/wSAg8HCAoCCv8I/Qf4CPYE3/79BgIFGAANAwoGBgcDCv8K/Qf4CPYE3/79BQEEBgIrAQEcG/8AlhwAAWsU/wHNBfMO9hP9FgQMCgUMATMTAQGVHAAAahABABWbAJoAmwAHgCUHawAXAP/U/vn8/fcA+wZDAMIHgQAA7Ar+ANkC9gT4CvgJ/RH/DgIA3u74+ff++QLuDPMU+xID+RT3//gFAggIAwr9CvgS4xUM7h70C/UGAGlzAADv8QDx+fMG8AL0/vP5+vn79P/1AvIG8gf3DPUR9xEU7gz3CvsPAgoIBg3/A/795hsABhgEBQcBAbscAABqEAIAFKsAqwAHgOgHawAcAADW/f30/vkC/AQKABQBIgD3/fv7/vEH9g7+CgYDDPsM+QQLABYCIgD4/vr7/fkA+AP5BfwO/goHAg75CwoAFwMiAPf9+/v+8Qf2Dv4KBgMM+wz5BA==',
  atal: 'NgtpAHcHtgDw+wnoDwML/Qv3CfKjAKIAo/+iAADsAf9F///x8ATx//L7+Pn7+P30APYD9ArzDfkR/RIEAesbAAFqGgEBlRwAAWtyAADuuf8A7BL9Bv0E+gH2+vf2/fYD+Qb5C+31CfAN9hD7FQEQBwsOAhD9CvwGFAEBvRsAAWoUAQLTBfQJ+Ar8E/8MAwHYGwABaigBBfb+9fn77fwD7AnvDPYR+hT/EAQA5RwAAWoaAQGVHAAAahABABXrAfYZ8w/0B/QC9P/z+/f3/PYB6KIA8Bz2DO8KCIA0CJwACAAH/AX4BvLiAP0QAgYIgIIHawAdAP/W/v70/fsB+gT+BQyAAQhrABgAAMz8/Pb88gD5AvgG/QYQCAgKAhEKgFgGSQAMAAn7APD++/r78gD3CAAOAwVsAKwFswDs+/X2+/AF7pwAmwDlGOwL8gXsBPAA6Pv2+fn3/fYB8/X/AOsQ/wCWHAABa1D/APLvA/H/+P70+fj1/O8E7gT5C/cL/A7+FAMB7BsAAWtF/wD23v33+/v5/vEE9gb49/L/8AXwDvEV9xj9BhbsBPIH+gj/DQQFBgQQ/wX8Avr89Rf2Bw7+FfwH9gjtBer//gcCBAUCKgEBIR7/AZYbAAFrNP8G7gD5/fj2/fYJ+P/3+v/5BvIlyBkO4iYRBgwOAxX7Eh0BAZUcAABqDgIAFO0B8hrsEfMFCYCvBZwACQAJ/An3B/PaAPsKAAgDBQiAagSYAA3/Efsb8LEAAQoEBwcEBICXBEkACQAK+//tBYCLBEMAE+b0AfgG/QyHAB0AgwDw+/X0/fME7wf2Bv0PDfkKAAYCBgYDBf4C+ADg+Pz7+v74A/YK9RH8CQIEAwEPGAAB1RwAAWsa/wCWHAABazMAA/wE8P/2/vz2/fYJ+P/3+v/5BvIlyBkO4iYRBgwOAxX7E1b//+3kAO/99fr49f3wAu0J6AjzGQr1FvwRAg0FBQcCGQAAwBwAAGo0AQbwAPX9+fr9/AD2CfwA9vz89wXzJsYZDuMmDwUJCAUIAhb7EF4BAPDW//L8+Pv49f32//QD7QfuCfAZCvIg/wwDCwUFCQMeAQD93e7++wH2CPgM/wcEAwX7CQsGAdAbAAFqEAL/FZkAmQCZAJkAmQD/6w/+ANjo//8m+w76BvcFaQCdAoMA8/7y+gfuAv8MBAwACfoC9v36+/zo/QDrEv8J/Qb5Afj79/b88gHzBfjuCvoa+woBDwQLCAYLAQz8DRX/Ac4cAABqTAEA7t/4+fz29vrxAewH8gb6EvYa/RsECQT5Fu766wDyB/sNAgkJCC0LACRyAADv8QDx+fMG8AL0/vP5+vn79P/1AvIG8gf3DPUR9xEU7gz3CvsPAgoIBg3/A/795hsABhgEBQcBAbscAABqEAIAFJsAnAGbAADrCv4A4vn99P70AggKAwv/C/oM+gXzBq4ApwiBAAHrL/8H/QX5APf6+fb98f8A7BP+CvwG+AH6/fj4+/IA9gX3C+/0BvYK9xX4EQAQBQ0KBQkCDP4N+Az2BgsIBAkADPwLS///+OH/+P35+f32APkE9g/yIwMD/QD7/fzz/O8D7wj38AX7/fgB8wvxCPsiAwT7+/j1/e4D7wj37xT2F/wSAhAICAwAD/oL9wb6At/+/QUBBRkBEQUMCwMP/Az0CvoC3/79BgIEBQErAQEcG/8AlgEAGwABaxT/Ac0F8w72E/0WBAwKBQwBMxMBAZUcAABqFQEB1QbxCvgJ/RH/DgIA3u74+vn9+QDxBPcK9wv8D/8MA/kU8wD8BAAGAwMMARD0EeUVDPkO9RD1CvQHAGl0///w8QDx+e8H7ADw+fbz/ekI6Q/vFPQSFOoP9w//CwIGBQUHAgv9/u0B+BsABBcEBQgCAbscAABqEAL/FZMAkgCTAJP/kgAHgMoJawAXAP/U/vn8/fcA+wYIgF8KawAcAADW/f70/fkC+wT/CA==',
  das: 'yAcvAGwArgD2/vb79fb7+AH3CvL5/gfvAf4K/wDe9Pry/w0PAgf/Bukd+Ab6APf89PX37gH5BPoR893uEvEUChQNEfsNAMLYEO8yIwDjGfUBchIBAZgZ9QFyDwIAEuYC3yn4BgiAZgCaAAr/CvoT6tgA+Az+BwQGCIA1AGoACf0D9/z48vT5Cv8IBQpSAKwFrgD2/vb78fAA9QnxnwCgAJ8AoACfAADsIP8G9QPx/u779fwJ8wf69/7wBfcN9AwBCgUMEAIW+hbzEy4BAZgZ9AF0GAADyR3lEvgVBhMSAgcAOg8BAZgZ9QByGQECyRbpEfUOABAIAOkZ9QFyYwEB6c4A9f3x8fnx//YL7iPhBgboHfwMAw4HBwcDKwAAxBn1AXIRAQGYGfUBcg8CABLmAt8p+AYIgKYFmgAK/wr6E+rYAPgM/gcEBgeAVgRoACgAANH39PP59gD4BAeA9ARoAC0AANT29O739gD5BFoA5AatAPP6+ALz9AP3AfcG8rYAtQAA7CT//9Dt/Pr7/PgB8wr1DvYM/wkEBAUGFicAAd4Z9ABzGQEBmBn0AXRSAAD22/33+vr4+vAA6xHrGO0K/AoAFggX5AgG6hwMDwAI+gr2CPYA8PIA+wX29fvzAPYG+gv/DQMPBAgIBSkBARxMAAXq/vT8+PX5+w/yB/z8+fEJ7hDtHukR9wUH6BDwEg8JDBADCgAO9xgZAQAUuwC6AMUj7AoIgOoGlgAMAAz9LOu2//oKAAYFBgSAdAZoACgBAM7YAQeAUwYjAAcA/vj8+/sC/gMBBBsAnAF/APb99Pn5+P31BPgK9RPxD/f49/P46w/09/75DO8L/RUBJ98ICdwcDQoLEgUS/xP7C/AR8woJgKUBbQAJ/gX3AOn89ewN9wsDCwgHVwAbAn4A9/z5+Pz3APkD+xrpCf4B9fH99vr79wHzFuwO/gkEBAUGFh0AAODw+Pf5EPIYDAf9B/gA+fr3+Pv3/vID8wbqEvr8EusX8BL8EQMMBgcHAwcACPwJ7RQBb0YARf8A6rP/Fe0P/gLz+fj5/ff/9ATvDesY+vwi0gv1CvwJABUGDAgFBgIN8xEbAADEGfQBcxwBAZgZ9QByDwEAFJ0AngCdAAfsHf8A0OL//yjgHAaAJAJsAAj+Ae30APkDAgoGgCYCIwAHAP73/Pz6BQAEJgD3AH0AAOxH///32v35/Pn3+vH+7wP3CPYj4xH+FQgX5AgF6h0LDAIG/gn3C/UE9fv29Qby+Pz2/vUC+Aj8Cv8KAxEKCysCARwdAAAUwwAJAMQBfQD//wjtEv8AmRn1AXIOAQAT',
  das1: 'vAiaAHcHswDs+/T1/PAF75oAmQCaAJn/mgCZAAHrZ///77n/AOwS/Qr3Afb69/b99gPyEe31CfAN9hD7FQEQBwsOAhD5EBQBAb0bAAFqUgEA8PAE8P/s9vbuAeoL7w35Ev0TAwHsHAAAahsBAZUbAAFqUgEA8PAE8P/s9vbuAeoL7w35Ev0TAwHsHAABa0gAAPLn/uzz+fIA6QfxDvQY+hQBCeYZCfIdBQz+DvUJ8P/4+wTu8P/4BvwIAAwEBw8HIAEBIyAAAZUbAAFqNAEG8v/u9fv1Cfj/+Pr/9yu8GA7jJhEGDA4DFPoTHQEBlRwAAWtOAADw8ATx/+339u4A7AfxC/cY+hIEAesbAAFqNAEG8v/u9fv1Cfj/+Pr/9yu8GA/jJREGDA4DFPoTFQEAFZUBlAD0F/MO8AkHgHkHnAAKAAr7D+vZAPsPAwcEgLUFSQAIAAr8AOwEgFwGSQAIAAr8AOwIgPQHSQAMAAr7/+/49/IA9wkBDwWAqAVDABPm9QH4Bf0LBYBPBkMAE+b1AfgF/QtvAAUCgwDl+AftGQQL9wD3+fjo/QDrG/wG+AD2/Pr2/PIB8wX47Rn3FQAPBAoHBw0AD/wJFv8BzhwAAWsa/wGWGwABaxX/AdMJ8BT4GgIB2RwAAGsb/wCWHAABaxX/AdMJ8BT4GgIB2RwAAGtFAEQABvP++Pr77QnxAO/59AbxAvL+9Pn39P3uA+4K7w/yEPgRFO8L9A79CwILCAYN/wP+/eYbAAUXBAUHAgfrDPEb9hsEAeUcAABqGwEBlRsAAWoQAv8VlACUAJQAkwCUAJQA/+sL/gDi9PzzAPoBChD9F/AOBoDMAmsAHAAA1v399P71BgaAbgNrABwAANb9/fT+9QYKgE8EawAUAADM9vnw//UF+goPBgkKAw5BAP7/ggAA6l3/AMj3++7/9QkABwUGFAP/FrcA/+sY//3pBvQL+Bj7GgMB6BsAAWsV/wHTCfAU+BoCAdkcAABrcwAA7/EA8fnvB+wA7/j38/3rCOgO8BXzEhTtDfcL/A4EDAoEDP395RsABhgLBgG7HAAAahsBAJUdAABqDwEAFpEAkgCRAAaAqQBrABwAANb9/fT+9QYIAKQIIgDz+f3xB/UO/goGAw/6Cg==',
  das2: 'rQIEAIgCjwAAmRL8B2VcAP//fQAA7Az/AcoX6RH1DgAQCP/r8Pj3+RDyGAwG/gf4Afj69/j79/7yA/MG6hL5+xTrGfAP/RQEDQgGCwAI/AnuEwBwVABT/wD32/37/vn4rAD3+f3xAfoG9hnrBv4OBQgLAgr7ECL/D+/w7f/2A/gR7CTlBwfgHPsKAQwHCQwJDgYJ/wT7APr6+PX4D/ESDwQJAAfxEvAN9AHn9fsHAAgFCAYCMAEBHB8AAJga9QByDwEAFKMAowCjAAeAJABoAC4AANT29O739gD5BAeAoAA+AA4A/fL5+fgB+QkCBxUAtwF9AADsIQAF+Pz05OYG9hjqGfQSAxIOAeEY9QFyGwEBmBn1AHIPAQAUoQALgOkBaAAwAP/d/Pns7O368wP1CBQSCQ0ADQgAkQIZAPb5/PkG9wr6CgcECPoJ',
  vg1: 'fQMnAA8CtgDw+wnoDwML/Qv3CvKxALH/AesnAAT4Auz8+Pj+9Qn8APb8/PgE9CfFGQ7jJQ0EE/oZAQHTHAABaxv/AJYcAABqEAIAFOsB8Bz1DfAJBoDfAWsAHwEA3PX88AABGSgANQOzAO779vf78wLqp/8B61wAAMb3/PX+9gL5Bv8HBAcVBAAWtgAA6xj+/PcA9QbzCPkZ+Q0ADwQB5xsAAWobAQCVHAABag8BARXrAfUa9Q3yCAaANgOcAAcAB/wL6uMA/RISAP7/ggD/6xP+/9v4/P35APUE9wz3EP8HAwEQHAAA0RwAAWoPAQEVBIAsAGsAHAEA2uQAGgDPAIEAAOwO/gHMCecL8wv4EvkT/AkW4gr4BvgN/Qz/Lh4A/t/79/j6DuwPCAoOBA8AHwwBABUKAIwAIgD0+/z6//cC+Qb6Dv4KBwIP+QoJAFcBIgD4/vr7/fEI9Q7+CgcCDvkLCQB6AiIA9/37+/7xB/YO/goGAwz7DA==',
  vg2: 'KgguAHkAvwD7/gPrEQAK/Aj3Ce7sEu4F7/wG7RMCCvwH+7QAs/8B6ycABPgC7Pz4+P71CfwA9vz8+AT0J8UZDuMlDQQT+hkBAdMcAAFrG/8AlhwAAGoQAgAU7QH0J/QP7wcGgEMAawAfAQDc9fzwAAEZoADuA7gA8Pn38QDwCPCSAJIAkwCSAJIA6BbnDt8I4v7y+vX1/PQB8/X/AOsQ/wCWHAABa07/APH2A/MB8P33+/n5/Pj98QXtDfIM+w7+EgMB7BsAAWsd/wDc9/r99QL1CvUI/Q0ABwQBDxsAAtEbAAFrcwAA7/EA8fnvB+wA8Pn28/3pCOkP7xT0EhTqD/cP/wsCBgUFBwIL/f7tAfgbAAQXBAUIAgG7HAABaxr/AZYbAAFrUgAA8O8E8f/2/fb6+PT97gTvCPUH/Ar8Dv4UBAHrAQAbAABqGwAAlhsAAQAAakcBAPXl//L6+vj+9QTxD/EG/RgBCfv/+PX78P/xDvX9+/gA+QT5CPoM/BfgFw3sEw4DDgcJDAIP/Qr2CvcE9ALr//0D/wYDBAUBKAABIBICABTmAfoJ/gkCCQYEEv8GE/EFCIBeAZgADf8R+xvwsQABCgQHBwQEgPIBawAcAQDa5QAKgIYBSQAMAAr7/+34+PMB+gP8BQEPBAUEgDMDSQAJAAv7/u0FgCcDQwAT5vQB+Ab+C2IAowW2APD7CegPAwv9C/cJ8pwAnACc/5wAAOwY/wb1A/D98fYH+f/7/fz2AfcH9gz7DQELBQgKBQ8AFvoTGQEBlRsAAWo0AQbxAPP++/z8+gD1Cfj/+Pv++QT1J8QZDuMmEgcLDgIX/BBOAADw8ATx//T8+fv59v33AeoF9gb5DfkS/REEAescAABqGwEBlRsAAWo0AQbxAPP++/z8+gD1Cfj/+Pv++QT1J8QZD+MlDwUMDAQKAQn+DfwKFAEBFd4B8Bz2DO8KCYAzBUkADAAK+//u+PjyAPgH/w4EByQAxQaDAO/79vf79QDzCPEI+wn9DBH3Bv4KBQUJAAX8Avv+7fby7/fzCvr/+fn/9gL5BPsI+wr+It4WEeIYEg0KDQYPARL7EfcK9AYPAC4GgQAA7Ar+ANoC9QnzDfrk5xbvJioA2hwAAWoPAQEVB4BUBmsAHAAA1v399P75AvwELQD6BoEA/+wH/gCWHAABaxr/AZYbAAFrdP//8PEA8fnvB+wA8Pn28/3pCOkP7xT0EhTvC/QO/RAECQoEC/3+5RsABRcEBQgCAbsbAAFqGgEBlRwAAGoQAQAVmgCbAAoA3gAiAPf9+/v+8Qf2Dv4KBgMM+wz5BA==',
  vg3: 'oAh7AIsDtgDw+wjpEAIL/Qr4CvGhAKAAoQCgAADqDf8B0gboEeoP9w/7EP4IEwAC4wryDvsP/zEe//7f+/f4+g7sDggLDwMLAiM/AD4ABvb99ewCuwEA6xD9B/wE9v73+vr0//cF9g7t9gP5De8N+hH+EAIOBwoRABD4DBABCOoR8Bn6DgEJAwDp8fcK8A0ECfoA+vr88QDxB/EM8PIB/hHxFfcW/hMFDQ0EDvsP8wsAaEwBAO7zBPEA7ff37wDsCPAO9hP9DwQB6hsAATcEDAcDCgAG+gL5+/Tw/P/rFQAQBwoMBBH6FvUK7AXr+wATQwEAFLkB8BzxEPQGCYA0A2sAFAAAzPP47QL2DBAICAoCEQiAoANIAAkACfv/7/f49QH5CAEOlACxBbYA8PsJ6A8DC/0L9wrysQCx/wHrJwAF9gLx+/X4/vUJ+P/4+v/4BfQlyBkO4yUNBBP6GgAA1BwAAWsb/wCWHAABazIAA/sE7/zz9/31Cfj/+Pr/+AX0JcgZDuMlDQQT+hoAANQcAAFrG/8AlhwAAWso/wX0/Pbn+QLxBfIK8xD3Gv0SBALlGwAAakwBAO/k+fD39vL98ATuDPAR+Bf9FgIRBvoV5PrwAvMK/g0ECAkGKgkBJRr/AJYcAAFrZwABx/r86/75A/wHAQgEBBQDABa2AP/rGP/99wDzBfUJ+Bn5DQAPBAHnGwABahoBAZUcAABqEAEAFesB+RP4DfcJ8QfsAO73+PEB6JcA+RL2EPIL7QTr+/b2+/EC7Z4AnQCeAJ0A7xz1DfAJBoCbB5wABwAH/Azq4gD9EQeAWAicAAgAB/wL6uIA/RACBgaAgQVrACAAAN70+/AAAhQGgEYGawAgAADe9PvwAAIUCoABB2sAGAD/y/L56wL5BfwIDwYJCwISIAA9BIMA7/v29/v2APEI8hH4CxH3B/8IBQYJAAf2/u718fD48gr5/vv6//QH9RH5It8WEeEYDwoNDwcSABT7DvUL8wVrAP7/ggD/6xP+ANz3+/36Au4J9g/8DQQBEBwAAdEcAABrRQAA9OH/8fb87wrt+PT+8QXuDfEW9hj9BxbrBPIH+gkADAoJDwAH9v30FvYFCAML/RH4CvgF7gTs/v0HAgUFAioBASEe/wGWGwABazT/Bu798fb99gn4//f6//kG8iXIGQ7iJhEGDA4DFfsTIP8AlhsAAWoWAQLfBPcK9/Hy/+kG9gj5HffY3g7yHBYf6wsN1SIcAhUH+RXo+vAA8wT7CQEGBwUjCwwIAwcBJwwBABaXAJgAlwCYAASALABrABwBANrkAAOAxQFrABsBAOgFgMMBXgAb6fL++AP8BxYAcgSCAP/rBv4AlhwAAWtR/wDlyf34+ADvCPQP/AsEABId/wDIHQAAag8BABaxAA==',
  vg4: 'FwpuAJ8BrgDu+/P3+fEA8cQAw/8A6xUABPgA9vj47f0F4/P49v3sAfoE/wUHBhgBARXkBfkI/gsGCAf/BPj99Rb7BQz+EfcL8wbtAPP79fP+7gX0DfX09P7yBvAL+BH7FgAWBREKGfkRAQkDAeUcAAFrGv8BlhwAAWsa/wDc+Pv89gXuC/gR/wcDARAbAALRGwABa0wAAO7sBez78vH97wPvD+8V+xIEAeobAAE5AgcGBg/+BPwC+Pv18Pz/6xwCCwYICwMJABD6D/YJ9ATuAPX8/xJDAQAWpwCnAOsU5w/lCAeArAGYAA3/Efsb8LEAAAgFCQqAMwFrABQAAMvy+ewD+gX9Bw8GCQoDDgSA0gFrAB0A/9vlAAiARwJIAAv/B/z+7fj68wL6CgIMbgBuBq4A7vvz9/nxAPHEAMP/AOsVAAT4APb4+O39BePz+Pb97AH6BP8FBwYYAQEV5AX5CP4LBggH/wT4/fUW+wUM/hH3C/MG7QDz+/Xz/u4F9A319PT+8gbwC/gR+xYAFgURChn5EQEJAwHlHAABaxr/AZYcAAFrGv8A3Pj7/PYF7gv4Ef8HAwEQGwAC0RsAAWtMAADu7AXs+/Lx/e8D7w/vFfsSBAHqGwABOQIHBgYP/gT8Avj79fD8/+scAgsGCAsDCQAQ+g/2CfQE7gD1/P8SQwEAFqcApwDrFOcP5QgHgHsGmAAN/xH7G/CxAAAIBQkKgAIGawAUAADL8vnsA/oF/QcPBgkKAw4EgKEGawAdAP/b5QAIgBYHSAAL/wf8/u34+vMC+goCDGMA4AeuAO/79Pj48wDu9f8A6xD/AJYcAAFrTv//8fAE8f/t9/j0/fAE7g/wGPoTAwHsGwABazb/APfu/vb8+fj++AL0C/b29AHtC/QP+h7/EgUC9R0BAW0a/wGWGwABa3MAAO/xAPH58wbwAvP+9fr6+vrzAeUG8wvyGfERFO8L9A79CwILCAYN/wP+/eYbAAUXBAUIAgG7GwABaicBBvf+9Pn77fwD7AnvDPYR+hT/EAQA5R0AAGoPAQAWjACMAIsAjADpFegO5QgGgO0HmAAe+hvwsQABCgQHD4CaCGsADgD/t/D56QD5Bf8GBwMZAQAT4wL7AwAFBQUfAgqA1AlrABgAAMzy+OsC+Ab9BhAICAoCEQmAFQhJAAwACvv/7vj48gD4B/8OBAcXAP7/ggD/6xP+/9v4/Pz1A/MI9wn8DgAGAwEQHAAA0RwAAWoaAQGVHAAAahABABWpAQSALABrABwBANrkABUA4QKBAAHrRf//8fAE8f/y+/f4+/b+8gLyBfYM9g77EwAJAwHrGwABag8BARUIgBEDSQAMAAn7APD49vIA9wgADj4AfQOBAADrL/8J/AT4//j6+uf8AOwT/gz7Bff+9fj68gD2BfYK7/UI9BD1D/wYAg4HCQoECv8T+Qv0CAkGBgkBC/wOUgBRAAHH8/ruAfoF/gYCBgQEFAP/Fr8AvgD/6xr//PIC9AX3DfcZ/BwFF/sbBAHnHAAAahABABWeAJ8AB4AfBEUAFwH99//x7v/4BP4MFwDNBIIA/+sT/v/b+Pz89QPzCPcJ/A4ABgMBEBwAANEcAAFqGgEBlRwAAGoQAQAVqQEEgPsEawAcAQDa5AA=',
  vg5: 'HwloABgAtgDw+wnoDwML/Qv3CvK+AP/rQv8B9eH/8/z29v7tCPIO9R4BCf0D+/r48v7sBO0J9e0P9xT6Hf8RBAwJBQoBC/0L+QnsCOEA/AcCBQUBMQEBIU0AAO7sBez78vH97wPvD+8V+xIEAuoaAAE5AgcGBgsAAeUN7hX5FQQB6hsAATkECgcECv4G+wL5+/Tw/P/rFAARBwoMBBH8EvMO7AXr+wATQwBCAADkyf349wDxCPMP/AsEABIdAAHHHAAAag8BABaeAJ4AnQCeAPAc9gzvCgeAxgBrAEwBAO7rBe/85wL0/AiAmQBIAAv/B/z+7fj68wL6CgIMCIABAUgAC/8H/P7t+PrzAvoKAgw4ANEFtgDw+wjoDwMM/Qz1CPSVAJT/AOwK/gHXA/UH9wv6EP4TAgDd8PcL8A0EBv4D+/r38QD0Be0O8fET7xP4GP4TBg0OAgz+C/APAWkV/wDRBu8L9xX8FAMOCgYSAC4UAACWHQAAag8BARXqAfAd8w7zBwaASAVrABwAANb9/vT99AYGgLIFawAWAP/R+vj3AfsHYABHAq8A7fzv+PXyAe3y/wDrEP8AlhwAAWtxAADuuf8B6xL+CfgB9Pr49/32AvES7fYH8g/zEPsVARIICQwCFPoOEwACvRsAAWsd/wDc9/r99QL1CvUV/QcEAQ8bAALRGwABay0AAvwD7/zz+v76CvoB9vz9+ArhEusb8yP9GQUC+RsAAWsa/wGWHAAAa1EAAOTJ/fj3APEI8w/8CwQAEh0AAccbAAFqGgEBlRwAAGoQAQAVmQCZAJgBmQCZAOkU5g7aCgeATAKYACj9GPgU9ZQAAAYFCASAAANrABwBANrlABSAhANrADgBAPTuAfH5+ff98wPzB/YQ+REBAPjp+ukB7gbwDv4FEgULEAIPBoCxA04ADP/+6/YB+gT/CSEArgaEAOz1CPEA9fr28vXzCfkJAAwGDecM9/L97wPzCvMR9fDx/esJ8A/4EP0SAwwGCgwDDf0M9wv2BxQOCREADfwN+AsIgI0GLwAH/gf2/vb2+/gD+wcDCiAAAQmEAOz1B/IB9fr18vbxCfoJAAkGEOgL9/P97gPyCvMQ9vDw/usJ8Q74Ev0RAw0HCQwCDP4L+QrzCRQOCRABDPwOCIDgCC8ABv4H+AD3+fn3APkGAQwYAP4GgwDs+vPy/fMC8wX3DfTs+ADtH+wI9AD3GfYEDvwQ8w/wCxcNDg4IEQAQ+g33CfEGCIAAB20ACP4F9/7z+Pf1Cv0JAwoXAGcHgwDs+vPx/+gG9Q317Pj/7SDrB/YA9hn2BA78EfgK6w8XDQ0MCRIAEfsM9grxBgiAagdtAAf+Bfj/9Pf29Qn9CQMJEAD8B2oA7Prz9PnsAewG8g7zEPsTABAFDQwHEgAT+RL1C/AGCIAACFQADP0H8f3s9ffzBPoMAhYQAGoIagDu+/L0+e4B5wbzEPMO/BsCDwgJDQQQ/hb6DPQL8QUJgG4IVAAN/Qbz/uv19/ID+g4CEwUHDADcBCIA9v359QLzD/b69fX2CPQUEggT/Rf6Bw==',
  cri: 'xAZEAKgGuADv+PjyAO8I8ZAAj/8A610AAMf8/ff98gD5A/wGAAYFBxQDABa2AADqFwD99wDzBfUJ+Az7Df4NAA8EAecbAAFraAABx/n87P75AvwGAAgDBQcDDgEAFrcA/+sY//z1APcD9wr1DfoM/g4ADwQB5xwAAGoQAQAV6gH6C/8KAgYGBBH/BhPyBTkAPAC2APD7COgPAwz9DPUI9Jr+AewnAAT4Auz8+Pj+9Qn8APb8/PgE9CfFGQ7jJQ0EE/oZAQHTHAABa0z//+/c9vb5+fX98gHyBvMI9xH3Ff0ZAhAG+hXt++sA8gf7DQMKCActCwAjDwIAFMIBwgDvHfMO8wcGgEMAawAfAQDc9fzwAAEZSQAyBbMA6fr19/ruA/CZAJoAmQD/6xP+ANz3+/36AfAK9A/8DQQBEBwAANEcAAFqNAEG8AD1/fn2/fYJ/AD2/Pz3BfMmxhkO4yYPBQkIBQgCFvsQHwEBlRwAAGpEAQDw5vjw8vv0AOoI7w/0F/kZARAGDAkHDQMP/wz5EPUL8ggAEDIBAJUcAAFqDQEBFewB9BbvEOwJCIA0BZwACwAN+wr4CfPKAP8QBAYEgAcEawAcAQDa5AANgCAFRgAJ/Af4A/b+9fr3+PzsAPgE+gj+CgIICQp2ADUCrwDl++339fIA77UA9A7uD/MH6wfkAfD89vv18v71Avbx/wDrEP8AlhwAAWtK///v8wTt//L5+PT98APxB/UN9+71D/AlGgHrHAABPAMGBwQO/QT0/vn8/PL9/usL/w8CDQcGBwULAQv6FfYJ8gXvAPX9ARJKAAGVHAABazEAAv0E7fz09v32CPn/+Pv++QXzJ8caEOAkDAMO+g7+FgMM+gr+GAMB2BwAAWtpAAX2AvT/+fz59/72CcX/+fz8+v/zBPYK+A7/BwMAEhX/KMQZD+MkDQQT+hkBAdMcAABqEAEAFZcBlgDhFNkP0AkIgGEBmAAM/w/7F/C4AAAIAwYGBQqAOgKYAB4AHP0i+B31swCzAAAHBgcLBQeAawJrABoBANnz/fYCAggAEAeAogJrABwAANf9/fT9+QL8BAaAYgNrACAA/931/PAAARkJgIYBRwAJAAn7/+/9+/r99AL6CAENCACCAKgA+PgA9wb5DP8HBwAL+AcEAJED+v/17yrlCQ8=',
  fly1: 'GgRSAJgDtgDw+wjoDwMM/Qz1CPSWAJX/lgAB6zv///bj//L6+vj+8wfvDvQE/hkBB/0C+/r48P34AfIN+f/4+AHzCfgO+hHlFw3xDxUFDAgGDAAPF/4A3BwAAGobAQGVGwACa3IAAO/xAPH59AbzAun79vf79/71Ae8M6A/zD/gSFO8L9Qz8CwIOCAUP/v3lHAAFFwQFBwIBuxwAAGoQAQAV6wHwHfMO8wcJgNgCawAfAADV6vvZA+7//QcEBi8CewD+/4IAAOov/wn8A/sA9vr55/wA7BP+DPsF9v31+PvyAPYF9wrv9Qf1CPkX9xAAEAUJBQkNAw39DvgL9gYKBwUJAA78CkwAAPLn/vf89ff58QDrB/AO9Bn6EwIJ5RkJ8x0ECwAK/Qf2B/D/+PsE7vT/+AP6Bv4QBAgLBiUCASMe//72AvgE+gr69ff89wDyBvML+BD7GAAOBALqGwABaxr/AZYbAAFrSwAB7+T58vn08f3wBOwL8hH3F/0XAhAG+hXk+u4D9Qr/DgYJCQQoCQEkSwAB5ND/+P749QHxCPUQ/AoE/xEdAQHHHAAAahAC/xWIAIgAiQCIAA+A+QBrACcBAcT9/vX88f/4AvsE/woDBBYEABXzAfYE/QcLAAMEIgD4/vr7/fkA+AP5BfwO/goHAg75CwQAwADx//XvKuUKDw==',
  fly2: '1QNaAK4AtgDw+wnoDwML/Qv3CvKUAJQAAOoiAAT0APH9+fr++Qr2APn6APMG7gf0D/EO+BD7Ff4UAQ8EAfkbAAFqRQEA9+H/9vz59//xCPEL+CMDA/z/+/f68QDnCvbwBfv99AL2CPQK+SMDA/z/+/f68QDnCvbwDPgP+xD+EgIOBgkKAwz9C/gK9QXf/f0EAAYCAh4BDgYJCgIS+gv3B/kC4P39BAAFBwMqAAEcDwEBFesB7h/wD/MFFIA9AGsAOAEA9O4B8Pn69/3zA/MH9hD5EQEA+On66QHuBvEM/QcRBQsOAhcGgGkATgAN//7s9v/6Bf8KfwAsAYEAAOto/wDx8P/x+e8H7ADx+fbz/egH6xHtE/USFOoP9w4AEQYGBwIM/P3mGwAFFwYGBgAAvBwAAWtQAADw9wPyAfD99vr39P3tBO8P8Rj6EgQC6xsAAGpMAQDu9ATxAPj+9Pn37gDuCe4N9xH9EgMA6xsAATYFDQYDC/8F/AL5//j7+vL9/usVABIICQwDEP0R+AvuCO8A9P0AEWoBBfcC9wD4/fj2/fYJ+P/3+v/5BvIlyBkO4iYRBgwOAxX7E2kAAcf5/Ov++AT9BwEGBQYTAgAWtgAA6xj+/PcA9QbzCPkM+w3+DQAPBAHnGwABahAC/xWXAJYAlwCW/5cACYDsAUkADAAJ+wDw+PbyAPcIAA4DBQiAWgJIAAgACfv/7/j49AH5CQENCQC9AyIA9/37+/7xB/YO/goGAwz7DA==',
  fly3: '/QNhAHgDtgDw+wjoDwMM/Qz1CPSuAK7/AOwK/gDi+v3oAAkNARD8C/YK9QXwAu/+8/v//gfuDQQLAQv4Afb6+Pj97/8A6xn9B/kC9vv49vzyAfIF+O0K+xD8FAANAw0IBQgCEvwLFv8AzhwAAWoaAQGVHAAAakUBAfXe/ff7+/n+8Qru9/L/8AXwDvEV9xn9BRbsBPIH+gj/DQoJEP8F/AL6/PUX9gcO/hX8B/YI7QXq//4HAgQFAioBACATAQEV5wHwHfMO8wc/AP7/ggD/6wr+AdQG8wj5C/wS/w0CAN7t+Pr4/fYD7wz0E/sTA/kT9wD4BAAHCQUJ/gz2EeUVC+8e9QrzBwFpc/8A8fD/8fn0BvMC6fv29/v3/vUB7wzoD/MP+BIU7wv1DPwLAg4IBQ/+/eUcAAUXBAUHAgG7HAAAahABABWrAKwBB4AjAGsAHQAA1v3+9P31Bf4HUAAnAYIAAOpd/wDI9/vu//kD/AYABwUGFAP/FrcA/+sY//zyAfcG9Av4GPsaAwHoGwABaxv/AZYbAAFrcgAA7/EA8fn0Bu8C9P71+vj3+/MA8QPzEOkY8RIU7wv1DPwLAg4IBQ/+/eUcAAUXBgYGAADB8fr29f3yBfEK9wv8D/8MA/kU8wD8BAIJCAIK/Qv3EeQVDO4e9Qr0B/9oEAEAFZAAjwELAOYDIgD4/vr7/fkA+AP5BfwO/goHAg75Cw==',
  fly4: 'ggVTAGYCtgDw+wnoDwML/Qv3CfKKAIn/igAA6ycABfcC9v/1/Pr4/vYJ9//4+gD0KcAaDuIlDgQT+hkBAdMbAAFqIwED+wbq/fL2Bvn/+fr+9wL2BfoI+wr/DAIHBAsRAh36FRkAAZUbAAFqaAEA8Pf99/r2BvED8f7y+Pr5+vEB5wvtEvcW/xIHCvsK/hYDCwcHCAYOAQv+EPsL7w4AESABABXcAfAc9gzvCgaAcAFrAB8BAN30+/AAAhUKgGACRQAKAAf8++P9+vr+9gT7CgIRAwYJgJMCRQAIAAf6Au/++Pv58/34BAQcNgCuALMA7Pv19vvwAfgF9rcAtv8B60v//+3W/vL5+PT98ALwBPIN5xkK9Rf8EwQMCwUYAADAHAABazMAA/wE8P3y9v32Cfj/9/r/+QbyJcgZDuImEQYMDgMV+xIdAQGVHAAAag4CABTtAfIa7BHzBQiAsQCcAAkACfwJ9wfz2gD7CgAIfAD0AoIAAOoiAAT0APH79/oB+wn8Afj++/sB7wjsDfAO9hL5FP0ZAQ8EAfkcAAFrGv8BlhsAAWtzAADv8QDx+fMG8gLx/vj88/H96gPyCu8P8hD4ERTvC/QO/QsCCwgGDf8D/v3mGwAFFwQFCAIAwPP79/n89//0AvcI9gv6Df4MAQcD+BP4//gE/wcGBQr/CvoK9AzrFQzvHvYJ8gkAZ1EBAOTR//j++PYA8wP4BvoO/AsDABMdAAHHGwACa2gAAMf6/Ov++QP8BwEIBAQUAwAWtgD/6xj//fcA8wX1CfgM+w3+DQAPBAHnGwABahAC/xWbAJsAmwCaAJsAFIAzA2sAOAEA9O4B8Pn69/3zA/MH9hD5EQEA+On66QHuBvEM/QcRBQsOAhcGgF8DTgAN//7s9v/6Bf8KCgBrBSIA9Pv8+v/3AvkG+g7+CgcCD/kK',
  oda1: 'wANaADsDtgDw+wjoDwMM/Qz1CPSuAK7/AOwK/gDi+f3pAAkOAQ79CvUM5Qfv/vL7B+wNBAsAC/kB9vr45/z/6xv8BvkB9/z49vzyAfIF+O0a9xQADwQLBwYLAQ/8CxX/Ac4cAABqGwEBlRwAAGpFAQD04f/x9f3uCe/48v/vBu8N8xT3Gv0FFu8D8Af5CP8MCgsQ/wf4/PMX9gcO/hX4C/cF7gTs/v4JBwUqAQAgEwEAFegB8B3zDvMHXgA1AbUA8/wJ5w8DDf0T6sH/AOwL/gDi8/zuAQkLAgz9DvYM8wbwAu/+8/sG7A0EDAAL+QD1/Pr2/O//AOsZ/Qb7A/f79fb88gHzBfjtGfcVAA8ECgcHDQAP/AkW/wHOHAAAahoBAZUcAAFrUAAA9OH99fv19vnx/+kI7BLxFfogAg8HCgwCE/sM9wj3A/IB8fz3+P35APQF9fcE+Ar+DAILBggLBioCASEhAQGVHAAAahABABWeAZ4A8RvzD+8IB4DbASoAB/0B+Pz6+v37DAIFKgD+/4IAAOo6///13v71+Pz4APMJ8PfwAO8E9ArzGfQa/QUW6wT0BvkI/w0KChD/Bvj98xb2CBD+EvgM9wXuBOz+/QcHBysBASEd/wCWHQAAag8BARWwAQgAqQMiAPL5/fEI9Q7+CgcCDvkL',
  oda2: 'kQSxAKcCswDu+/b2+/EC7ZQAkwCUAJQAkwCUAADqQf//7/QE8QDt+PbtAO4J7g33Ef0SAwDrGwABNgUNBgML/wf1//j7+vL9/usVABIICQwDEP0R9A7qBuv8ARJNAE0AAcf5/Ov++AT9BwEGBQYTAgAWtgAA6xj+/PcA9QbzCPkZ+RwEAecbAAFqNAEG8f7u9vz1Cfj/+Pv++QT1J8QZDuMmEgcLDgIY+w4fAQGVHAABa0wAAO7zBPEA7ff48/7uB+wL9hX7EgQA7PP6/vwK8QoEB/8E/QH6+vrxAPEH8Qzw8RDxEPgR/BMBFQsHEfsT8woDQAYGCgAK9wD3/fr5/Pb//+sUAA4FCgkGD/8T+A/tCe4A9fwAE0AAQAAA9OEA8fr49f/wCPIO9SMABvwA+ff77QDiDPXuFPQg+hcDDgcJDgAQ+wv3B/AF4gD9CgcDMAEBIRsAAZUcAABqEAIAFOsB9Rr0DvMHBoCoApwABwAH/Azq4gD9EQiALgBIAAgACfv/7/j49AH5CQENCIDdAUgAC/8H/P7t+PrzAvoKAgxDABgEswDu+/b2+/EC7ZEAkf8B60X/AOXJ/ff0A+4K9w3+CQQAEh3/AMgcAAFqGgEBlRsAAWpFAQD04f/x9f3uCe/48v/vBu8N8xT3Gf0GFu8D7wj5CgEMCQgQ/wf4/PMX9gcO/hX4C/IH7wLw/v4KBwQqAQEhHQABlRwAAGoQAgAU6wH1GvQO8wcGgBkEnAAHAAf8DOriAP0RCAD5Aa0A9vj/8wn3DAAIBwEN+AkJAHkEIgD3/fv7/vEH9g7+CgYDDPsM',
  odb1: 'LgUtACUBswDv+/b3+/QB6agAqACoAP/rCv4Dzgj1C/oT/g8DAdgcAABqGwEAlRwAAWsV/wDUBuwO9hP9FgQLCQYPATETAQGVGwABahoBAZUcAABqEAEAFesB9hn0D/MHBoAmAZwACAAH/Avq4gD+EwaAIwBrAB0AANb9/vT99QUGgMUAawAWAADV+vX3APsFbgCaAYIA/+sK/gHVA/cI9gr7E/4PAwLYGwABaxr/AZYcAAFrTwAA8OkE8f30+fj0/fAF7A7yGPoSBALrGwAAajMBBvL+7Pb89Qn4//j6//cqvRkO4yUNBBP6GgAA1BwAAWsb/wGWGwABa0oASQAF8v75+vvwCvAD8f7z+fYG8wPo+vX2+vL/7QPzBfcL9hf6EgMJBQ76FwAOBwsMGPsXBAHlGwABaxv/AZYbAAFrVQAB7db97fT67wPjEOAXCQEC8x0AFAgIHAIBvxwAAGoQAgAUkwCUAJMAlAGTAJMAlAAGgL8BawAdAADW/f70/fUFBoDuAmsAIAAA3vT78AACFAqAFARrABQAAMz5+vP98gT3DA8GCgsCDwiAawJJAAwACvv/7/j38gD3CQEPCICeA0gACQAH/Pvi+Pj2BPsMAxIJgNEDSAAGAAb8A+z68vL9+QMBBgMYCAAXBSIA8vn98Qj1Dv4KBwIO+Qs=',
  odb2: 'RwNbAB0CuADv+PjyAO8J8agAp/8B60X///HwBPH/8vv29vvzAO0M7BX3EgAJAwHrHAAAahUBAdUG8Qr4C/wS/wwDAdkcAABqDgAD6g3yEA34DwIHBgMH+gHc9vv8+v/2BfUM9xL/CAQBDxcAAdUcAABqNAEG8v/u9fv1Cfj/9/gB9im/GQ7jJhEGDA4DFPoTFQEAFbcAtwAA6w//ANjo//4o9xHxB+0A8/r49/8O6gH5DwEKCgcO/gYT8gUDgPEBawAcAQHlBYDwAVoAHeXy/PUE/AkIgIwBSQAMAAr7/+/49/IA9wkBDzsA/v+CAADqQv//9eEA8fr49f/wCPIO9SMABvwB+/b57QDiDPXtD/cU+h3/EQQKBwYJAgv6E/cH9QTdAf0KBwMwAQEhGwABlRwAAGoyAQfxAPL9+vf99Qn8APX7/fgE9SbGGg3jJQ0EE/oZAQHTHAAAahABABWZAJoBBoDmAGsAHwEA3PX88AABGQgALwMiAPP5/fEH9Q7+CgYDD/oK',
  shiv1: 'jwRwAOsBswD1/vn99vb78QLtowCiAKMA8A/1CO8J7QfvBOwC6QDq+/T69vb9+f/6AvXzAP/+AO0Q/gCWHAAAahABABXuAf8CAQYEBgkFDQMJARP+F/oW9gz4AO4H/gCWHAAAagEBUP//8fgD+AHx//T8+fv49P3wAfcD9wT5C/cL/A3+EwMA7QH/GwABaxv/AJYcAAFrcQAA7rn/AesS/gX9BPsB9Pr49/32AvgI+Qrv9/7+B/MJ9wb8EPsVAQwEBgQJDAIGAA76DhMAAb0cAABqGwEBlRwAAGoQAgAU6wH1GvQO8wcJgOwBnAAHAAf8BvcG8+IA/QoABwEFDYD0AEkADAAK+//u/fv7/fj++gL7A/0E/ggBBgQHKgBiAIMA9v75/fb3+/UA8wL6BvcI+wn9DBH3Bv4FAAUFBQkABfwC+wH0/fn28vn79vzzCvr/+fn/9gL5BPsI+wr+It4WEeIYEg0KDQYPARL+Cv0H9wr0BoYAXwKBAADrEv8A3Pn8/Pr/9wL3BPoG+wf9CP8GAQcDARAbAAHRHAABa0QAAPTh//b7+/r9+QD1A/gG9/v5/fn/7wL3BPgN8xT3Gf0CBAQS7wP1BPoE/AT9BgEMAwUGAwcBCf4E/QP7//n9+hf2Bw4ADv4H+Av3Be4E7P7+BAAFAgQFASoBASEe/wCWAQAbAABqNAEG8QDz/vv8/PoA/AL5B/j/+Pv++QT1J8QZDuMmCwMHBAcHBAcCBgAR/BAf/wGWGwABa3IAAO65/wDsEv0G/QT6Afb++/z89v32A/kG+Qvu9//+CfAN9hD7FQEQBwcHBAcCEP0K/AYUAQG9GwABag8BAQH/FZAAkACP/5AABICNAmsAHAEA2uUA',
  shiv2: 'zAZRAMYBswDv+/X2++8C75YAlgCVAJYA/+sM/v75AfAQ8fX5+/cA6gvwFvUi/RcFDwgKCgsYABj5D/cIAQ1YAADg8gvyBev/8PkM6BAHCwAT9NDlDuopHAHfGwABahMBAtQG8gr4Cf0S/wwDAdgcAAFrVgAA7Nb+7vX57APmEN8XCQIB8h8AEwYHBgIZAQG/GwABahoBAZUcAABqEAEAFesB9hn0D/IHB4DHAZwACAAH/Avq4gD9EAIGFoAqAGsAMAAA9vT8+Pj87gT0CfcX+Pn58vrq//IE+Qb9CQMIBwUMAgAV8gP5BwAKBoAdAWsAHAAA1v3+9P30BgeAYgBMAAj9Avj/+PgC+gYAB1sAKASzAO779vf78wHqowCjAKMA4xjaENcG2/r0+vb2/PQC9PL/AOwQ/gCWHAAAahABABXuAf8EAgYHBwsEDwIU/hf6Iu4A7gf+AJYcAAFrTwAA8PcD8gHx/fT5+PT98AXsDvIY+hIEAusbAAFrGv8BlhwAAWtxAADuuf8B6xH+CvgB9fr39v32A/IS7fQK7wz3EPsVARIICQwCE/oPEwABvRwAAGobAQCVHAABag8BARXrAfUa9Q3yCAaAKQScAAcAB/wL6uMA/RIIgDEDSQAMAAr7/+/49/IA9wkBDyAAnwKDAO/79vf79QDzCPER+AwR9wb+CgUFCQAH9/7t9vLv9/MK+v/5+f/2BvQS+SLeFhHiGBINCg0GDwES+xH3CvQGaQCcBIEAAOsS///b+f38+AD1BPcM9xH/BwQBDxsAAdEcAABqRQEA9OH/9vv6+f7uCfD48//tBvAN8xT3Gf0GFusE9Ab5CP8NCgoQ/wb4/fMW9ggQ/hL4DPcF7gTs/v0HAgUFAisBASEd/wGWHAAAazQABvAA9f359v32CfwA9vz89wXzJsYZDuMmDwUOEAIV/BIf/wGWGwABa3IAAO65/wDsEv0K9wH2+vf2/fYD8hHt9QnwDfYQ+xUBEAcLDgIQ+RAUAQG9GwABahAC/xWQAJAAj/+QAASAygRrABwBANrlAA==',
  mudra1: 'RATAAOUCtgDw+wjoDwMM/Qz1CPSXAJcAlgCXAJcA5xfoDeAI4v7w+ff2/PUB8or/AOwK/gLQCfMO+ePoFu4mKgHaHAAAahsBAJUcAAFrVAAA7Nb+7fT66gPqEN4ZCvMc/xUJCRwCAb8bAAFqFAEC1AbyCvgJ/RL/DAMB2BwAAWtQAFAAAcfy+u0C+goGCxMCABa/AL4A/+sa/vz3Au8H9gv5HfwYBRz7FgQB5xsAAWpIAQDy7P/0/O/v/O4E7Qn0D/fq8RHuKx8J5BoJ8h0ECv4R9Qjw//j7BO7wAPcH/QgACQQICwYlAgEjeAAA7/EA8fn0BvMC6fv29/v3/+QM6A/zD/gSFO8L9Qz8CwIOCAUP/v3lHAAFFwQFBwIBuxwAAGouAQXx/e76/fkK+gH4/fz5B+MP6xD1Ffkf/hgFAvkbAAFrUAAA8PAE8f/s9/fvAOoH8g32FvsSBAHrGwABag8BABbAAL8A7x33C+8K8QLr/AjnDwMM/Qz1CPS8ALwA7x3zDvMHBoClAJgAHvob8LEAAAgFCQaAIwBrAB0AANb9/vT99QUGgDcBawAcAADW/f70/fQGFIBzA2sAOQD/9e4B8fn59v70AvQI9RD5EAEA+Or66AHuBvEN/QUTBwoOAhQGgKADTgAM///s9QD6Bf8KCIAEBEkADAAJ+wDw+PbyAPcIAA4HgLkBRQAYAPz3APLu//cF/wwIABoCrQD3+f7zCfYNAAgIAA34CA==',
  mudra2: '3ASbAAkBuADv+Pbu7gnnB+EB6/vs8fz1AfLDAML/AetF///x8ATx/+33+PT98ATuD/AY+hMDAOwcAAFrG/8AlhwAAGoQAgAU7gH/BwsMFAQP/hX5EvYS7wC67PjvAPYFAAYGBRkBABXsAvcE+gkADAQEBwAE+v3zF/sFEvsP9wn1BO0A8Pn38ALrEPHy8QLqC/UQ+h3/EgQB7RwAAWsU/wHSBfQH+Qv7D/4bBg35Ef4WBAsJBg8BLxMBAZnw9wrwEQQF+wD69/r0AfEH8Q3w8Q/xFPYT/RMCDggJD/4T8Q8BaBr/AJYcAAFrTgAA8PAE8f/s9/fvAOoH8g32FvsSBAHrHAAAag8BARXvAfESAggGBRL/BhL8A+4E8P31+fjz3wvZ//H59vX9+ADwiwCLAPgNAAwLBw7+BhPyBQaALgKYAB76GvCyAAAJBAcDgEsBawAaAQHlBoCCAWsAFgAA1/r19wD7BQWASQFaABvm//30/PUFCIAtAEkADAAK+//u+PjyAPgH/w4IgFYCSQAMAAn7APD49vIA9wgADnUAuwOuAO/79Pf58gHwsQCx//+85woICgQN/hH5C/UH9ALr+/f3+/UB8QX3BvoSCvoNBgkK/gP4/fjy9dTwC+wsDwf87vb59QDtC/EM+xH/DQMIBgHxGgABPQA8UP//8fAE8f/t9/j0/fAE7g/wGPoTAwHsGwABaxv/AZYbAABqRgEA8uX97vT58ADtCO4N9Rn6EwIJ5RoJ8h0ECv4R9Qjw//j7BO70//MI/Q8ECgsGJQIBI1z/AO7V/fL5+PT+9QHrB+wL7RkK9Bj8EgUNCgQYAADAHAAAahsBAZUcAABqEAIAFJ0BnQDrFuwN6AgGgMYDmAAX/BvuvAADDwcFCIBPA0kADAAK+//u+PjyAPgH/w4HgOICKAAX/f/z+Pfu/vcHAAwIAG8DrQD2+P/zCfcMAAgHAQ34CQ==',
  mudra3: 'XQVjAGwEvwD7/gPrEQAK/BHk7BPuBe77Bu8XAA34oACfAKAA5BjaEM4F3/n0+fn2/vYC9fL/AOsQ/wCWHAAAahACABTtAQEJDAoWBBP+GPoi7gDuBv4BlhsAAWtQAADw6QTw/fb69/T97QTvD/EY+hIEAusbAABqNAEF8v7t9fz2CPn/+Pv++QXzKMYZEeAkDAMT+RsBDPQT+BT/EAQA5RwAAmsU/wHUCe8I+w/8GQMB2RsAAWoaAQGVHAAAahABABWlAaUA9CT2EPAICoArBGsALwEF9wD49/fu/f/17f/+AQIYCYB4BGsAFgAAzPL47AL2DBAICAoCEQOA3gRrABwBAOQFgNwEWgAd5fL89QT8BwiAqANJAAwACfsA8Pj28gD3CAAObgAPArYA8PsJ6A8DDP0L9gnzigCKAIr/igAA7Ab+AJYcAAFrG/8BlhsAAGpFAQD04f/2+/r5/u4J8Pjz/+0G8A3zFPcZ/QYW6wT0BvkI/w0KChD/Bvj98xb2CBD+EvEQ7QXr/v4KBwQqAQEhNwAG8v7s9vz1Cfj/+Pr/+Ci/A/0YD+MkDgQS+hoAANnx+vf3/PID8gf3DPoS/g0D+RTzAPwEAwkMARD0EuYUC+4e6REAaVH/AOXL/vj6/fQG7xH5DAQAEh3/AcgcAABqGgEBlRwAAGozAQEVxwHxG/MP8ggGgHEBawAgAADe9PvwAAIUIAArAIMA7/v2+Pv1APEI8hH4CxH3B/8JBQUJAAf0/e/18vH48gr5/vr4APUI9RD6It8WEeEYEgwLDwYRABP7DvUL8wUgABYDgwDv+/b3+/YA8QjyEfgLEfcH/wgFBgkAB/b+7vXx8PjyCvn++/r/9Af1Efki3xYR4RgPCg0PBxIAFPsO9QvzBQgAawJcAPf4APQI+AwACAgAC/kICABrAi8A9/gA9Aj4DAAICAAL+Qg=',
  mudra4: 'qQRNAFYEtgDw+wnoDwMM/Qv2CfOmAKUApv+lAADsKf8G8AD0/Pn3/vYJ+P/4+//0Kr4ZDuMmDwUOEAIW+xAfAQGVHAABa3IAAO65/wDsEv0K9wH2+vf2/fYD8hHt9QnwDfYQ+xUBEAcLDgIQ+RAUAQG9GwABalYBAOzW/u30+uoD6hDeGQrzHP8VCQkcAgG/GwABahACABTrAfEb8w/xCFQAYQGDAPD79fT98wTvB/YG/Q8N+QoCDAYDBf4C+ADg8/YB7gr1EfwNBQEPGAAB1RwAAWtI///z7P/y+/T1+vMA7AT1CfUO+OnyEe0sHwnkGQnzHQQKAAr5DPQE8vz8/QXv+/7wA/gMAQ0JCioDASMg/wGWGwABaycABPsC+Pz26PkE6AzuC/kO/BP/EAQB5RwAAGoQAQAVjQCOAY0A/+sP/gDY6P//JvsO8QsJgKYCawAYAADL8fnqAvYNDwYJCgMORgD+/4IA/+sT/v/b+Pz89QL1BvcM+g4ABgMBEBz/ANbx9wrwEQQF+wD7+vrxAPEH8Azx8RnsGPkTARIICQ7/FPEPAGlJ///z7P/y+/T1+vMA7AT1CfUO+OnyEO4tHgnkGQnzHQQKAAr5DPQE8vz8/QXv+/7wA/gMAQ0JCioDASMg/wCWHAAAahABABWiAKMBBIAsAGsAHAEA2uQA',
  fly5: 'uAVEAFEAtgDw+wjpEAIL/Qr4C/HCAML/Aes9///z7P/0/Pj79/T99gDuBfMH9gn6D/sP/w4CCeUZCfMdBAoBB/4I+wfzBPL8/P0E7vX+9wT7Bf0QBAkLBiUCASMgAACVHAABa1EAAOTR//j++PcA8QjzD/wLBAASHQABxxwAAGoPAQEVvwG+APAc9gzvClwApAK2APD7COgPAwz9DPUI9LEA7RLwC+cL6wTm/+z49PH+9gH24wDmGOwL7wbdA+r79vn59/32AfP1/wDrEP8AlhwAAWsb///b+Pz89QPzCPcJ/A4ABgMBEBwAAdEcAABrG/8AlhwAAWtOAAHk0f/4/vj4AO8I9A/8CwQAEh3/AMgcAAFrSwAA7uD49/v39/rtA+sM8Ar6EPsfABYH+hXt++sA8gf7DQMKCActCwAjDwIAFO0B8B3wEPEGCIB6AZgADf8R+xvwsQABCgQHBwQHgCMCmAAb+x3vsgAACQQHBwQEgKEBawAcAQDa5ABuAK8EswDu+/b2+/EC7aQApACj/6QAAetF///x8ATx//T8+Pv37gHoC/AN+RH9EgQB6xsAAWoaAQGVHAABa2gAAcf5/Ov++AT9BwEGBQYTAgAWtgAA6xj+/PcA9QbzCPkM+w3+DQAPBAHnGwABalYBAe3W/fb89/j67wPjEOAXCQEC8x0AFAgIHAIBvxwAAGobAQGVGwACa3IAAO/xAPH59AbzAun79vf79/71Ae8M6A/zD/gSFO8L9Qz8CwIOCAUP/v3lHAAFFwQFBwIBuxwAAGoQAQAVrgGtAPUa9A7zBweAsAScAAcAB/wM6uIA/REBBQmATwNJAAwACfsA8Pj28gD3CAAOAwULAKEFIgD4/vr7/fkA+AP5BfwO/goHAg75Cw==',
  fly6: 'nQU9AHsCtgDw+wnoDwML/Qv3CvK6ALn/AOwK/gHUBfQJ+Ar8Ef8PAgDd8PcL8AsECP4D+v779/zyAvQG8Q3w8RLvGfYT/xIFCggGDP4T8Q8AZzMBBPwE7vz09/31CfwA9fv9+AT1J8QZD+MlEgcLDgIX/BAUAQAU3gHwHPYM7woHgDwCawAdAP/W/v70/fUF/gV2AKIEtgDw+wnoDwML/Qv3CvKuAK4AAOsK/gDi+f3oAAkMAg39DfYL8wbxAu7+8/sH7A0ECwAH/QT7APX8+/b87/8A6xn9B/oC9/v29/zxAfMF+O0Z9xUADwQLCAYLAQz8DRX/Ac4cAABqGwEBlRsAAWpFAQD04f/3/Pr6/O8E9Qb4+PT+8AbtDPMW9hn9BhbrBPIH+gkADAQGBgMPAAf2/fQW9gUIAwv9EfgK8wfvAu///gYCBQYCKQEBIVsAAOzW/vf89/j68v/3BOgP4RkJ8x7+DQIJBAUIAxgBAb8cAABqEAEAFboBuQDwHPYM7woWAFkDswD1/vT5+ff99QPs/v4A7Qb+AJYcAABqGwEBlRsAAWoQAgAU6wH1GvQO8wcHgFoDnAAHAAf8DOriAP0RAQUiAAUDgwDv+/b4+/UA8QjyCfoI/gsR9wf/CQUFCQAF+wL5/e/18vH48gr5/vr4APUI9RD6It8WEeEYEgwLDwYRABP7DvUL8wVlAP7/ggAA6l3/AMj3++7/+QP8BgAHBQYUA/8WtwD/6xj//PIB9wb0C/gY+xoDAegbAAFrRf8A9uf/8vz4+P32AfUJ8vn3/fYD6Qj0CPkV9xn9BhXoBfUH+QwDDQgFD/8F/AL6/PUX9gcOAA/6DfYI7QXq//4IBwUqAQEhHv8AlhwAAWt0///w8QDx+e8H7ADw+fbz/ekI6Q/vFPQSFO8L9A79EAQJCgQL/f7lGwAFFwQFCAIBuxsAAWoaAQGVHAAAahABABWdAJ0AngGdAAsAhgUiAPj++vv9+QD4A/kF/A7+CgcCDvkL',
  pul_gadgil: 'lAeBAFMFrgD2/vb78fAA9QnxngCeAJ0AngD/7CAABvQD8//v+/P7CPMG/Pz9+ADxCPUK+QwBCwYKDwMT+hfzFS0BAZgZ9AFzHAEBmBn0AXRTAAD43P36/vfy//Ah4gkBHAsKAQP9Afn69+736f/tCOcW+/wV5xD0FvgVAQ4FDQoHDf8K9Q/yDtX2+QD9BQAHBgouAQIbQQAG9QP1APD99f36/AfyB/v5/fMC+AvzBvwIAAsECQgGDAIL/w78DfIYLQABmBn0AXMUAQGYGfUBc3gAAenl5+EY9AT3/PX39vP99BbkGewHAx4cI+UJ/woFDQwIDAEI+A3lHAAYJwEAFKAAoADdK/kFCIBNBZoACv8K+hPq2AD4DP4HBAYIgMMFPwALABPx7u74+vYE+QsCDwuAEwY+AAQACvsG9P/4/Pn6+/j+9wPwDg4PuACmAqgA5vsN8BUEDP8M+RDumACXAJgAlwCYAJcAmAD/7VD+AOjpDvX/9Pr09/f0/vYR5RD0Ef4TCwDnGfQBOAkPEwsLAAb6APf69fj67vcT7woEDQkJDAMK/wf7COQc8AHv+QEUUwAAmBn0AnRXAADm7A7zAPL59vj39f71EOYR8wn+CwEPCwHmGfQBOAQJBwgLBwoDB/4G+v/2+/j2+PD4E+8WDQoMAwr/B/kK5BvyAO/4ABVU/wCZGfQBczwBBer/9fz4+/v5/fwP9wb6Afr4/PQK7RDuLeAFCegT8RAUDhj0CwELBAHZGvUAcxf/AJkZ9AF0UQAA9dv+9ff89//1AvoN9PPz+/QF8Q3xJ+MGB+Eb+gsBCwcKDgoMBQn/BPz/+Pv59fgP8QsHCAkDBwAJ7hXxCvP/6vb6CQUMCAQvAQEcYAAB5+kO9f/y+fb49/T+9w/nCvYJ+wr+CQEQCwDmGfUBcg8CABK7AboA7hfwEPcECID/AWgALwAA3fj38fnuAgMKABEGgC4DSAAM/wn8APX39ukWDIAyAEcACwAN/P/z9fX1+vT/9gP8BP8EBQoICAyAEwFHAAsADPwB9PT09fr0//YD/AT/BAQJCQkFgBoDPgAZ6u/88gX+CEIAiAZ9AP/tDP4CyhbpEfUOABAIAOvv+Pf5EPIYDAb+B/gB+Pr3+Pv3/vID8wbqEvr8AP4O8BfvD/sVAQ8HBwcDBwAI/AnuEwFwdQAA6e/57/ToE/YC9vzw8/r3//kF9A3uH+AFB/ER9Bf+DgQHCwUS+frxEPMPEhIQAcQZ9QByEAL/E6cApwAHgK0GaAAtAADU9vTu9/YA+QQ=',
  pul_gadgiln1: 'wwStALsCswDm+vL2+PEB7okAiP+JAAHrPf//8+j+8Pj39PzuA+8L7xf2HQEF8fL3C/AMBAn7/vfy/fEF6w/x8Q/yEfcU/BUCDggJD/4T8Q7yHAUR+g7yBfL8/P0F7/r+8QP4DQIOCAcqBAEjbgAAx/r86/75A/wHAQgEBBQDABa2AP/rGP/99gHwBfcM+Bn7GAQB5xwAAGsb/wCWGwACa0wAAO7zBPEA7ff38ADrBvIP9BP9EAQB6hoAAjkECgcECv4G+wL5+/Tw/P/rFAARBwoMBBH8EvMO7AXr+wATSgABlRsAAWoxAQfv/e/2/PYJ+P/3+//4BvIlyRkO4iUNAxT7GQEB0xwAAWsa/wCWHAABa0MAAPDm+PDy+u0C7Q3tEvYW/RgDFg8HDQIP/RH7CfUL8ggAEDIBAJUdAABqDQEBFe0B8hjlFOYF5fr19/v1//QD9agAqQCoAO4Y7A/qCAiAugKcAA8AEPwM+A7ytgD+CQQIB4A9BJwACwAN+wr4CfPKAP8QBoBkA2sAHwEA3fT78AACFQiAfwJIAAv/B/z+7fj68wL6CgIMCoApBEYACfwH+AHr+vf4/OwA8gwAEgkKCAAVA6gA+PgA9gj5CQAHBgEL+gc8AP7/ggD/6wr+AdQG8wj5C/wfAQDe7fj6+P32A+8M9BP7EwP5E/cA+AQABwkFCf4M9hHlFQvvHugRAWlz/wDx8P/x+fQG8wLp+/b3+/f/5AzoD/MP+BIU7wv1DPwLAg4IBQ/+/eUcAAUXBAUHAgG7HAAAahABABWrAKwBBoAjAGsAHQAA1v3+9P31BQgArAQiAPT7+/EI8w7+CgcCD/kK',
  pul_gadgiln2: 'LgR3AFEAtgDw+wjpEAIL/Qr4C/HC/8L/Aew9///z5f3u9PnwAO0I7g31GfoTAgnlGgnyHQQK/hH1CPD/+PsE7vT/8wj9DwQKCwYlAgEjIP8BlhwAAGsVAAHsDfX19vzyA/IJ9Bb4FwAPBAHqGwABahgBAZUbAAFqMQEH7/3v9vz2Cfj/9/v/+AbyJckZDuIlDQMU+xkBAdMcAAFrGv8AlhwAAWtDAADw5vjw8vrtAu0N7RL2Fv0YAxYPBw0CD/0R+wn1C/IIABAyAQCVHQAAag0BARXtAfgP8xDnD+AC6vf28P/0A/WTAJMAkgCTAPAc9gzvCgeAbAKcAAsADfsK+AnzygD/EA2AygBrACcAAMX+/ub78gf/BwQGFgQAFfMB9gT9BwaAkwFrAB8BAN30+/AAAhUKgFgCRgAJ/Af4Aev69/j87ADyDAASCQpCAKsDtgDw+wjoDwMM/Qz1CPSOAI7/AOtG///l0f/0+/vyBfEL+A8ABQP/ER0BAcccAAFrPwA/AAD04v/z+ucF6vry8P3rB+0M9g/7GAAH7w/yEvkZ/QUW7ATyB/oI/w0KCRD/B/b89Rf2Bw7+FfIP7QXq//4HBwYqAQAgEwEBFekB8B3zDvMHCICMA0cACwAH/Qrt+vnt/fQH/xAIADUBrAD0+/z0BPUM+w0FBAz7CwgAFwQiAPL5/fEI9Q7+CgcCDvkL',
  pul_bhide: 'MARjAMIBrQDt9/P1/vQH8fT+Ae0P/wCYGfYAcg8BABPtAfwQBQcJAh37Oe3y/gjtHf8A0OL//yj5B+cV+QP1/vX1/fYC9xvoCf4A9PL++Pz7+v33A/UX7Qz/CgUFCAQSHQAB3hn1AXNT///43P77/vbxAPAg5AoAIg0G/QH3+vj0+ej86gjkF/z8BfkQ7g32GfYVARIHDg8CBv8K6B32/9r2+wT/BwQKBQMsAQAZJQEAFNYA5x/3CPcE6f/t+w7wFwUO/Q32CvOMAKgnBoD1AWwACP4B7fQA+QMCCgaA9wEjAAcA/vf8/PoFAAQuAP7/fQAA7FD/AOjpDvX/8vn19/f0//cR5RD0Cv4JARALAeYZ9QFzG/8AmRn0AXRcAADm6g/0/+729vb69gD4D+gS8gr+CQEQCwHmGPUBchsBAJga9QByDwEAFI0AjQAGgDkASAAM/wn8APT39+kVBoDkAEgADP8J/AD09/bpFwaAJQA+ABjq8vzxBP0EAAYFgNAAPgAZ6u/88gX+CD0AJQN9AP/tDP4CyhbpEfUOABAIAO70+/T3+vj+9gX0G+gOARUJ8w/u+vkD+wX+BwMHDAgM/wz6KeIEBNAsAWt0AADp7/nv9OgT9gL2/PDz+vf/+QX0De4f4AUH8RH0F/4OBAcLBRL5+vEQ8w8SEhABxBn1AHIQAv8TpwCoAAeASgNoAC0AANT29O739gD5BA==',
  pul_bhiden1: 'SgZiAGcFtgDw+wnoDwMM/RTptAC0/wDsCv4A4vr96AAJDQEQ/Av2CuUH4vkG7A0ECwEL+AH2+vjn/ADrGf0H+QL2+/j2/PIB8gX47Rr3IQMNCAUIAhL8Cxb/AM4cAAFqMgEH8f7u9vv1Cfj/+Pv++QXzJccaDuMlDQQT+hkBAdMbAAJrcgAA7/EA8fn0BvMC6fv29/v3/+QM6A/zD/gSFO8L9Qz8CwIOCAUP/v3lHAAFFwQFBwIBuxwAAGoQAQAVrgGtAPEb8w/xCAaAbwVrAB8BANz0/PEAARdtACoEswDv+/b3+/QB6ZYAlwCWAJYAlgCXAJYA/+sK/gHUBvMI+Qv8HwEB2RsAAWsa/wGWHAABaxT/ANQG7Av3FfwVBA4OAwsBMSAABfT99vr87fwF5QvxD/cZ/RAEAuUbAAFrG/8BlhsAAWsu/gTt/PP6/vkK+wH2/P34CeIT6hvzI/0ZBQL5GwABaxr/AZYbAAFrcwAA7/EA8fnvB+wA8Pn28/3pCOkP7xT0EhTvC/QO/RAECQoEC/3+5RsABRcEBQgCAbsbAAFqGgEBlRwAAGoQAQAV6wH2GfQP8wcGgCsEnAAIAAf8C+riAP4TBoBMAWsAHQAA1v3+9P31BQaA7gFrABQAANX69fgA+wcJgF0CawAUAADL8vnsA/cMDwYJCgMOFIAQA2sAOAEA9O4B8Pn69/3zA/MH9hD5EQEA+On66QHuBvEM/QcRBQsOAhcGgDwDTgAN//7s9v/6Bf8KPAD+/4IA/+sK/gHUBvMI+Qv8HwEA3u34+vj99gPvDPQT+xMD+RP3APgEAAcJBQn+DPYR5RUL7x7oEQFpc/8A8fD/8fn0BvMC6fv29/v3/+QM6A/zD/gSFO8L9Qz8CwIOCAUP/v3lHAAFFwQFBwIBuxwAAGoQAQAVqwCsAQaAIwBrAB0AANb9/vT99QU=',
  pul_bhiden2: 'UAVOAEkBtgDw+wjoDwMM/Q30B/XD/8P/AO0K/gDcA/EI9Qv7FP4OAwHYHAABaxr/AZYbAAFrRf8A9t399fj89gHzCfL38QDrCu4R9CX5BhXoBfEL/Q4ICwoCC/wE9/71FPcGCAIV9hHuCOMA/gQBBgUDKwEBIVsAAOzW/u30+uoD6hDeGQrzHP8VCQkcAgG/HAAAahACABSJAYgA7x3zDvMHBoAcAWsAHQD/1v7+9P31BSwAzgS2APD7COkQAgv9CvgK8aAAn/8B60b//+XM/vf6/fQG7wf7Cv4MBAASHQABxxwAAWsnAAT6Afb9+ef5BOkN7Q34EvwTAQoDAOUdAABqDwEBFesB8BzxEPQGCYDdBGsAGAAAzPL46wL1DBAICAoCESUA/v+CAADqS///7db+8vn49P3wAvAR2RkK9Rf8EwQMCwUYAADAHAABazT/BvD+8fb79Qn1/vr7APQpvxoO4iYRBgsMBBb7ExQBABWZAU4AoQKBAAHrZ///77kAAOsW+wb5Avj79vf88AX1D+32C+0S9Rr+FAgJCgQM/w36CxQBAb0cAAFrGv8BlhsAAWs6/wz4Afb7+eX7AOwU/gv7Bfj+8/j78gD2BfcK7/UH9BD1G/wWBg8QBhsMCAv+BvX79fH5A+oQAg8HCQoFCwAR/Qn5CvQH6ALy+/T19wQJBgYJAQ38DEwAARWmAKYApQAIADkFIgD0+/vxCPMO/goHAg/5Cg==',
  pul_shinde: 'pwhdAI4BtAD4/vf69vD0DfcF9P71+vHuAvcJ8pQAkwCUAADsJP//0PL++Pz69//0B/YQ8w3+DQcHGCcAAd4Z9AF0TgAA9dv+9ff89//1AvoN9PPz+/QF8Q3xJ+MGB+Eb+gsBCwcKDgoMBQn/BPz/+PDxD/ELBwgJAwcACe4V8Qrz/+v1+wb/CQUIBwMvAQEcHAADyBXrEfYSAhAIAeUZ9QByFQEBmBn1AXIPAQAT5gL6Cv8LBAsHBggAEvgEBe0OCIBWAZoABwAM+hXq1wD5Cv4IAwYEgDsAaAAoAQHP1wADgB8BaAAsAQHWBYAaAVwAK9js9vX/9gQHgBoAIwAHAP73/Pz7Av8EAQRSAIoFrgDs+fHwAPUJ8Z4AnQCeAJ0A/+wyAATzAO328vr+/A7yB/n4/PMJ7w3wGewY8QUI6g/uExMMChEBFvgXIwABmBn1AHIwAQHQ8f32+vv1AvMV7g7+CQQEBQYWJwAB3hn0AXREAEMAAemz/xXtD/4C8/n4+f33//QE7w3rGPr8ItIL9Qr8HgYRDgIN8xEbAADEGfQBcxQBAZgZ9QFyDwIAEuYC3ykIgIQFmgAK/wr6E+rYAPgM/gcEBgSArwRoACgBAc/XAAeAjgQjAAcA/vf8/PsC/wQBBFwADQKtAPP68vT9+gD3B/L0/gDuD/4BmBn2AHJdAADo6Q71/+jx9/T+9g7pFPAT/xALAOYZ9QFyUgEA9uD9+Pz28v3yA/MP6xDyE/wB+tn69PH98QL2CPMW6Q77EgIRCQoKCBT/DPwI7xAAGBESBRP6EvAOABRCAEIAAeru+O/z6hP0A/X78fT69gD3E+Md4gUI8g/1E/wLAw0EBAgDEfoC/vnzEfIPExEPAcQa9QByDwEAFJsAnACbALUmCIAQApUADAAS/DLtr//7CP4JAgQOgM8CTwAjAAT4A/T+9/n19vn3/fEA9wT8Bf0JAQ0GDAuAVwJHAA0ADPwA9PT09fr3//QD+gUEDAkJDoDNAvH/JAAC/gX1APP79vT29Pz1APcD+gb9CQEOBgxGADwGrQDt9/P1/vQH8fT+Ae0P/wCYGfYAcg8BABPuAfoQBQYMAiH7OO8D//z+CO0S/wCZGfUBclABAPba/ff69OcA7BTpGe0R/hUIF+QIBeodCgsDB/0K9gv2A/P5+fcG8u769gL5BfoM/wsEEgkKKwIAGx4BABTgAOcf7gzp/+37DvAXBQ79DfYK840ApCYIAL8GowD1+P35BvcK+QsIBQj4ChkAdwZ/AOr2+fj99QT4CvUi6Pj38/jrD/T3/vkM7wv9FQEn3wgJ3BwNCgsSBRL/E/sL8BHzCgmAgAZtAAn+BfcA6fz17A33CwMLCAc8AJwHfQD/7Q3+AcoZ5w73DgAQCAHu8vr2+Pn3/vcF9BrpDP8YCvQP7vr0B/4GAggNCQv/Cfws4AQE0SsAbHUAAOnw+u3y6hP0A/X78fT7+P/2EOYg3gYH8RD1E/wOBAsFBAcCEvn58hHyEBQRDgDEGvUAcg8BABSnAKcAB4DBB2gALgD/0/X08Pj1APkE',
  pul_tilak: 'RgZpABUDrQDw+PPz//MH8/T/AO0P/gCZF/UCAAFzUwAA9tr9+fz17vzvAvML8hnqD/kQAQwFDAoMD+8P6ur5/fMA9Af6DAAUBQwFBQYDKAAAHEQAQ/8A6uXn5Bb0BvH67uz99QT4HuAN9wcDHhwm5AYACgUREQQHAQnzEuoWARlwAADm6w70APD48/T69gD4DukS8RH+CwUIBwDmGPUCAAA4BgoICAsGCAIH/gX7APb69ubxE+8WDAcIBgsACf0G4x/5A/b/7vkAE0gB/xSiAKIAoQCiALclCIAXA5UADQAS/DLtrv/7Cf4IAgQLgHwERwAMAAz8APTz8/b79P/3A/sFAwsICQiAywM/AAsAE/Hu7vj69gT5CwIPC4AbBD4ABAAK+wb0//j8+fr7+P73A/AODg8IAD0BqgD2+vr3B/YK+goHBQn6CW4A//99AADsPwA+AADoswAV7Q//A/n/+Pz79/v2//MF8AzrGPr8Js4J+Aj9CQAVBhAMBAgABvMSGgEBwxn0AXQw/wT3/vr18+3wAvka5xf0C/8IAhQPAeEZ9QFzZAAA6cj/8fb16/72BfUp2AcH7hP3EAAQBQkHBAkCJQABwxn1AHI9AQXq/vX8+PX4+w/yB/r5+/MK7Q3wF+4Z8AYI6BDwEhIMCxMAFvgVJP8AmRn0AXRcAADn6g70//H48/T69gD4EOcR8wr+CQEQCwHmGfUAcg8C/xOOAI0AjgCOAI0AC4DWAGgAMAAA3fz67ezs+fID9ggVFAgMAAsLgG0CRwANAAv9APP09PX69//0A/sHAwkJCj0AOwV9AP/tDP4CyhbpEfUOABAIAO70+/T3+vj+9gX0G+gOARUJ8w/u+vkD+wX+BwMHDAgM/wz6KeIEBNAsAWt0AADp7/nv9OgT9gL2/PDz+vf/+QX0De4f4AUH8RH0F/4OBAcLBRL5+vEQ8w8SEhABxBn1AHIQAv8TpwCoAAeAYAVoAC0AANT29O739gD5BA==',
  pul_chavan: 'uwYIAJ0BqgD1+Pz5BvcK+QsIBQj5CRsAsgB/APb99Pn5+P31BPgK9RPxD/f49/P46w/09/75DO8L/RUBJ98ICdwcDQoLEgUS/xP7C/AR8woJgLsAbQAJ/gX3AOn89ewN9wsDCwgHEwD//30A/+wiAAT5//f6+OfpB/YX6xD3Cv0RAxIOAeEZ9QByDwEAFLwADIAwAGgAMAAA3fz67u33+/P98wP1CBUTCQ7/DFwA2gB9AP//CO0S/wCZGPUCAAFzWAAA5+oO9P/x+PP0+vYA+BDnEfMK/gkBEAsB5hn1AXNk/wDqzgD3/vT39Or/9gb0J9oHB+kb/Av/CAMJBAUHBQsBI/8AxBr1AXM8/wTp/vX7+Pb7/A73BvoB+vj88wnvDfAZ7BjxBQjqD+4TEwwKEQEW+Bcj/wCZGfQBc1wBAOfqDvX/8vn09vj1//cQ5hHzCv4JARALAeYa9QByDgEAFI8AjwCQAI8AC4BOAUcADQAL/QDz9PT1+vf/9AP7BwMJCQoLgM0CRwANAAv9AfP19fP59v/0BPwHBAkKCmgARgN9AADsPwA+AADc6Ojr9vQC/gIABgoKEwrtEL8AE+8RAPz1AfoR7hDzCv4MAg0GDQoB4Rj0AnRJAEkAAPbY/Pv8+fXmEvT/9Pr09/n3/fYD9gzvC/gM/AgACQQbGAP89PT79wLzEesm5AYH4Rv6CwEMBwkOCgwFCf8E+//5+ff3+g/xCwcHCAQJAAfuFfEL8//q9vwF/gYCBgQFBwMvAQEcHQABmBn0AXQY/wPJG+cL+Qn+DAIKBRAPAwgAOw8BAZga9QByDgH/FJIAkwCSAJMAB4DxBGgAKQD/0PXz9fv3APgFDIAgBEgACwAK/Qb9APrx9fH59P76AvwHBAkICD0AsAV9AADsDP8ByhjoD/YPAA8IAe70+/T3+vj99gT2G+cM/xgK9A/u+vUG/QgCBw0JC/8L+yrhBQTPLAFrdQAA6fL77PLrEfME9vzw8/r3//gG8wvxH98GB/IP9BX9DgMKBQQHAhL5+fIR8hAUEQ4BxBn1AHIPAQAUpwCnAAeA1QVoAC4A/9P08/H59gD5BA==',
  pul_sambhaji: 'aQYvAHkAswDs+fn5+/QA8Qfv/8jpBQoPAhD7D/UK9QTsAPH59/X+9wH0C/ETC/sMBAgJAQT8Avr9+Pb31O4N6CgPD/nO5hDpPiYB3RwAAWsa/wCWHAAAahABABXrAfYZ9A/zBweAegCcAAgAB/wL6uIA/ggAC1UAtgKzAO/79fb77wLvlgCWAJUAlgD/6wz+/vkB8AT5DPj1+fv3/vUC9QvwFvUi/RcFDwgKCgsYABj5D/cIAQ1YAADg8gvyBev/8PkM6BAHCwAT9NDlDuopHAHfGwABahMBAtQG8gr4Cf0S/wwDAdgcAAFrVgAA7Nb++P32+Pz5/fMD5hDfFwkCAfIfABMGBwYCGQEBvxsAAWoaAQGVHAAAahABABXrAfYZ9A/yBweAtwKcAAgAB/wL6uIA/RACBhaAGgFrADAAAPb0/Pj4/O4E9An3F/j5+fL66v/yBPkG/QkDCAcFDAIAFfID+QcACgeADQJrABwAANb9/vT9+QL7BAeAUgFMAAj9Avj/+PgC+gYAB2YA9wSzAO/79vf79AHpmACY/wDrD///1+gA/S75C/UG8gLz/vX6+vj+D7gAt/8A7Cj/BvD/8fv69wD4CPj/9/oA9Sq/GQ7jJQ0EE/oZAQHTHAAAag4AAuwF9wj5EA36Cv8GAwcIAgT4Ad72+/v4APYE9w33Ev8IBAAPGAAB1RsAAWoaAQGVHAABa3IAAO65/wDsEv0K9wH2+vf2/fYD+Qb5C+31CfAN9hD7FQEQBwsOAhD5EBQBAb0bAAFqGgEBlRwAAGoQAQAV6wH2GfQP8wcHgPgEnAAIAAf8C+riAP4IAAsGgHADawAfAQDc9PzxAAEXCQCaA60A9/r98wP6BvsNAAgIAQv5CT8AbAWCAP/rCv4B1AbzCPkL/BL/DQIA3u34+vj99gPvDPQT+xMD+RP3APgEAAcJBQn+DPYR5RUL7x71CvMHAWlz/wDx8P/x+fQG8wLp+/b3+/f+9QHvDOgP8w/4EhTvC/UM/AsCDggFD/795RwABRcEBQcCAbscAABqEAEAFasArAEHgJEFawAdAADW/f70/fUF/gc=',
  pul_sambhaji2: 'TwcSANQBhADVz/Xu+/AA8AjvDPcQ+xwAGgn2Fu747v73BfsIAAoGDis0IABQAoQA7PUH8wH0+vXy9fIJ+QkBDQYM5wz38v3vA/IL8w/28PD+6wnxDvgR/RIDDQcJCwMN/Qz4CvQIFhAIEfwX+AsIgC8CLwAJ/AX3/fb3/PkC+gcCCh0AgQaEAPTg/+4D8gjzD/cR/RYGBPP/9fn28/gM7AkCEgsJEv8X9BgEC/8N9Qrw//f0BvD3/PUC+Qn/DgsgFwBcAYMA7Prz8f/oBvUN9ez4/+0g6wf2APYZ9gQO/BH4CusPFw0NDAkSABH7DPYK8QYIgF8BbQAH/gX4//T39vUJ/QkDCRcAmwODAOz68/H/6Ab1DfXs+P/tIOsH9gD2GfYEDvwR+ArrDxcNDQwJEgAR+wz2CvEGCICeA20AB/4F+P/09/b1Cf0JAwkVAPoDgwDx+vf4+vIA8wrrJNoD8ff1E+0QEQMV+BLtFBAHCQoEDf8M/Ar1C/AGB4AABG0ADP0E9vv29fv5EAMJGgBnBIMA4vgF8QP6EgUU/Qj2//D29PL68wvz/vn5//YJ9BH6I9EVEOMiEwwLDQYQABH5EfIM8AYVAM8EgwDz+/X2+/UA7gvsI9wC8vjzE+4PEAQT+RPsFg4GCgoECwAO+wz1CvEGCIDWBG0ACv4F9v339Pn7Bv0KAgcXAM0FgwDs+vPx/+gG9Q317Pj/7SDrB/YA9hn2BA78EfgK6w8XDQ0MCRIAEfsM9grxBgiA0AVtAAf+Bfj/9Pf29Qn9CQMJFQAsBoMA8fr3+PryAPMK6yTaA/H39RPtEBEDFfgS7RQQBwkKBA3/DPwK9QvwBgeAMgZtAAz9BPb79vX7+RADCRsADgeDAOv89voJ7RIGDP8J/Qf1//H29PL68wvz/vn5//UJ9RD7JNAVEOIiFQ0KDAUNARL5EvIN7wYmAP7/ggAA6icABPgC7Pz4+P71CfwA9vz8+AT0J8UZDuMlDQQT+hkBAdMcAAFrUf8A5cn9+PgA7wj0D/wLBAASHf8AyB0AAGoPAQAWqwCrAAaAQwBrAB8BANz1/PAAARkQAJ8CagDs+vP0+ewB7AbyDvMQ+xMAEAUNDAcSABP5EvUL8AYIgKMCVAAM/Qfx/ez19/ME+gwCFggAJANUAPL5/fEI9Q7+CgcCDvkLCABWBVQA8vn98Qj1Dv4KBwIO+Qs=',
  pul_sambhajin1: 'NQZXALAFtgDw+wjoDwMM/Qz1CPSuAK7/AOwK/gDi+v3oAAkNARD8C/YK5Qfi+QbsDQQLAQv4Afb6+Of8AOsZ/Qf5Avb7+Pb88gHyBfjtGvchAw0IBQgCEvwLFv8AzhwAAWoaAQGVHAAAakUBAfXe/fL0/vEK7vfy//AF8A7xFfcZ/QUW7ATyB/oI/w0KCRD/B/b89Rf2Bw7+FfIP7QXq//4HBwYqAQAgEwEBFecB8B3zDvMHbgCIAbMA7vv29/vzAuqlAKYApQClAADqaP//8PEA8fn0Bu8C9P7z+fXsA+MQ6RjxERTxCvMO/A4DCggFDv7+5RwABRgEBAcCAbscAAFrTAAA7vME8QDt9/fwAOsG8g/0E/0QBAHqGwABOQQKBwQK/gb7Avn79PD8/+sUABEHCgwEEfwS8w7sBev7ABNAAEAAAPThAPL7+Pf98gbwDPUI/CABBvz/+Pj87QDiDPXtD/cT+iQAEAYJCQQP/Q34C/UF6wPu//wKCAMvAQEgGwEBlRwAAWoPAQEV6wH1GvUN8ggGgIkBnAAHAAf8C+rjAP0SCIC+AEgAC/8H/P7t+PrzAvoKAgxgAGYEswDv+/b3+/QB6Z8AoP+fAADrPf8A9OT87vP57gPnCvIP9xP9EgIJ5RcIAgPzGwUP+w/3BfD/+fsE7vP/9wT7Bv4LAwoMCCUCASMqAAjt/+3+/fcG9/76+f/1A/gI+Qn9DQEPCQgRARn5FBkBAZUcAAFrTAAB9eH/7/n6+P7xBvIP8yT/Bv0B+ff67QDiDfXsD/cT+iQADgUKCQQK/hPyDvEE4//8CggELwEBIRsAAZUcAABqEAEAFesB9hn0D/MHBoBnBJwACAAH/Avq4gD+EzwA/AGBAP/sCv4B1gbxCvgJ/R8BAN7u+PfxAuwM9BP7EwP5FPMA/AQCCQgCCv0L9xHkFQzuHukRAGlzAADv8QDx+fMG8ALz/vX69O0B5QbzC/IZ8REU7wv0Dv0LAgsIBg3/A/795hsABRcEBQgCAbscAABqDwEAFqsArP8GgCICawAcAADW/f70/fQGCAAeBiIA8vn98Qj1Dv4KBwIO+Qs=',
  pul_sambhajin2: 'zQRNAHEAvwD7/gPrEQAK/Aj3Ce3uEuwG7/wG7RMCEfe4ALf/Aetd/wDI8/ruAfoF/gYGChQDABW1AAHrF//9+ADyDO8a+B0DAOgcAAFrG/8AlhwAAWtM/wDv8wTxAO749/P98QTvDfAU+hUDAesbAAA6CAsQ/wb0+fTy/f7rGgESDAcSAA37DfYK8wXuAPX8/xJDAQAVqQGpAPYg9BTwCAiA6wBIAAgACfv/7vj58wH6CgINLABLBLYA8PsI6RACC/0K+ArxoACf/wHrRv//5cz+9/r99AbvB/sK/gwEABIdAAHHHAABaycABPoB9v355/kE6Q3tDfgS/BMBCgMA5R0AAGoPAQEV6wHwHPEQ9AYJgFoEawAYAADM8vjrAvUMEAgICgIRFADbAbMA7Pn5+fv0Aun+6wf+AJYcAABqGgEBlRwAAGoQAQAV6wH2GfQP8wcGgNwBnAAIAAf8C+riAP4TIACHAYMA7/v29/v1APMI8RH4DBH3Bv4KBQUJAAf3/u328u/38wr6//n5//YG9BL5It4WEeIYEg0KDQYPARL7EfcK9AZCAFACggAA6kH//+/0BPEA7fj49P3wBO4N8RT6FQMA6xwAATwHCRD/BvT59PL9/usVAAwECwkGDQAU9xHuCe4A9P0BEmr/Bu798fb99gn4//f6//gG8ynIGQ/eJRYJCPAS+AYS+AkABQQEBQAG+gzRGwf2K/gP9QjxA/P+9vr6F1EBABWYAJkBCICAAkgACAAJ+//v+Pj0AfkJAQ0IALYEIgD0+/vxCPMO/goHAg/5Cg==',
  pul_shivaji: 'mQVVAMYBswDv+/X2++8C75YAlgCVAJYA/+sM/v75AfAE+Qz49fn79/71AvUL8Bb1Iv0XBQ8ICgoLGAAY+Q/3CAENWAAA4PIL8gXr//D5DOgQBwsAE/TQ5Q7qKRwB3xsAAWoTAQLUBvIK+An9Ev8MAwHYHAABa1YAAOzW/vj99vj8+f3zA+YQ3xcJAgHyHwATBgcGAhkBAb8bAAFqGgEBlRwAAGoQAQAV6wH2GfQP8gcHgMcBnAAIAAf8C+riAP0QAgYWgCoAawAwAAD29Pz4+PzuBPQJ9xf4+fny+ur/8gT5Bv0JAwgHBQwCABXyA/kHAAoHgB0BawAcAADW/f70/fkC+wQHgGIATAAI/QL4//j4AvoGAAddACgEswDu+/b3+/MB6qMAowCjAOMY2hDXBvH/6vv0+vb2/PQC9PL/AOwQ/gCWHAAAahABABXuAf8EAgYHBwsEDwIU/hf6FvYM+ADuB/4AlhwAAWtPAADw9wPyAfH99Pn49P3wBewO8hj6EgQC6xsAAWsa/wGWHAABa3EAAO65/wHrEf4K+AH1+vf2/fYD8hLt9ArvDPcQ+xUBEggJDAIT+g8TAAG9HAAAahsBAJUcAAFqDwEBFesB9Rr1DfIIB4ApBJwABwAH/Ab3BfPjAP0SCIAxA0kADAAK+//v+PfyAPcJAQ8hAJ8CgwDv+/b3+/UA8wjxEfgMEfcG/goFBQkAB/f+7fby7/fzCvr/+fn/9gb0CPsK/iLeFhHiGBINCg0GDwES+xH3CvQGQQCcBIEA/+wK/gHWBvEK+An9Ef8OAgDe7vj6+f34AuwM9BP7EwP5FPMA/AQCCQgCCv0L9xHkFQzuHvUK9AcAaXMAAO/xAPH58wbwAvP+9fr6+vrz//AC9QbzC/IZ8REU7wv0Dv0LAgsIBg3/A/795hsABRcEBQgCAbscAABqDwEAFqsArP8HgMIEawAcAADW/f70/fkC+wQ=',
  pul_shivaji2: '+glqAJ0GtgDw+wjoDwMM/Qz1CPSmAKf/pgAA62f//++6AADqFvwF+wL3/ff3+vAE9BDs9gnwD/QO/BAAFggMEgAQ+g0TAAG9HAAAahsBAZUcAABqUQEB5Mj9+PUB8Qj1EPwKBP8RHQEBxxwAAWtQAADw8ATx/+z39+8A6gfyDfYW+xIEAesbAAFqGgEBlRwAAGo0AQfu/fD2/fYJ+P/3+v/5BvIlyBkO4iYRBgwOAxX7Eh0BAZUcAABqDgIAFO0B8hrqEucF8v7y+ffxAPIE9ZcAlgDvHfMO8wcIgNEHnAAJAAn8CfcH89oA+woACAiAHAdJAAwACfsA8Pj28gD3CAAOCACIAKwA9fv79AX1DPsMBQQO+wpwAMkAgwDq+PbxAuoQ8PP0/vYC9QrzEvkd/xIEAe0cAAFrSwAA7uwF7Pvz8vzuBO4N8RT6FAQB6hwAADgGDBABBfsC+fv08Pz/6xQADQQLCgYNABL3Eu0J7gD1/AATTQABlRwAAWsc/wDc+Pv89QL1BvcM+g0ABwMBEBsAAdEbAAFqGwEBlRsAAWozAQby/uz2/PUJ+P/4+v/3Kr0ZDuMlDQQT+hoAANQcAABqEAIAFI8AjwCOAI8AjwD/rvX67v3yA/wJBwYYAAAV7AL3BPoJ/wsFBQcABPr98xf7BAoADvwJ9wkEgCICawAdAP/b5QAGgOQCawAgAADe9PvwAAIUCIBRAUgACQAJ+//v9/j1AfkIAQ4XAH8IgwDs+vLw/vID8xHu7PgA7R/sB/YB9Rj2BQ78EPUN7g0XDQ0NCA8BEvoO9QrzBQiAgQhtAAn9BPb+9vj39gf8CQMMFQDdCIMA8fr29vvyAfEK7iPbAvD49hTtEBICFfkQ7BUQBwgIBQ0ADPoO9gnwBgiA4whtAAv+Bff89fX6+gf+CQIHGwBKCYMA6fv5/QD9CO4ZBg/7B/X+8fb18vr0C/X/9/n+9wjzEvkj0RYQ4iISCw0PBQ4AE/kQ9AvuBxgA/v+CAADqR///8fAE8P/y+/X1+/MA7wP3CfQV9x0CAewcAABqGQEBlRwAAGoOAgAUrQEEgDIASQAIAAr8AOwFgCUAQwAT5vUB+AX9C28AWwOCAADqJwAE+ALs/Pj4/vUJ/AD2/Pz4BPQnxRkP4yQNBBP6GgAA2PD3C/ALBAj+A/v/+/f78gLlEvDyFe0f9xABDQUKCQUN+xTzCgFpMwAD/ATw/fL2/fYJ+P/3+v/5BvIlyBkP4yYLAhgPEv8F+P72+vvz/ATrEQIOBgcGBw0AFfgP7wntAPb8+hdDAEMAAPDwBPH/7Pf37wDqB/IN9hb7EgQB6xsAAWoaAQGVGwACa1YAAOzT/fX6+PX98ALtEdsZCvUW/BECDQwHGQAAwBwAAGoQAv8VkACQAI8AkAAGgKADawAfAQDc9fzwAAEZCICgBEkADAAJ+wDw+PbyAPcIAA4QALwJagDt+vLz+u4B6gfxDfUQ+xsCDwgKDwMO/hb6DPQL8QUIgMAJVAAO/Abx/u709/ID+g8DEw==',
  pul_shivajin1: 'bQImAP7/ggAA6kb//+XM/vf6/fQG7wf7Cv4MAwATHv8AyBwAAWtQ/wDx6QTw/ff79fH98QXtDfIa+RIDAewbAABqGwEBlRwAAGoQAgAUowCjAQiAmwBJAAwACvv/7fj48wH2CAEPPAA/AYEAAOwK/gDZBu4K+An9HwEA3u749/AC7gzzFPsSA/kU9//4BQIICAMK/Qr4EuMVDO4e6REAaXMAAO/xAPH58wbwAvT+8/n17QHnDekM9RH3ERTuDPcK+w8CCggGDf8D/v3mGwAGGAQFBwEBuxwAAGoQAgAUqwCrAAaAZQFrABwAANb9/fT+9QYIAFUCIgDz+f3xB/UO/goGAw/6Cg==',
  pul_shivajin2: 'cQUXADIAgwDs+vPx/+gG9Q317Pj/7SDrB/YA9hn2BA78EfgK6w8XDQ0MCRIAEfsM9grxBgiANQBtAAf+Bfj/9Pf29Qn9CQMJFQCRAIMA8fr3+PryAPMK6yTaA/H39RPtEBEDFfgS7RQQBwkKBA3/DPwK9QvwBgeAlwBtAAz9BPb79vX7+RADCRoA/gCDAOL4BfED+hIFFP0I9v/w9vTy+vML8/75+f/2CfQR+iPRFRDjIhMMCw0GEAAR+RHyDPAGRADZAYEAAOwK/gDaA/MI9Qv7E/4PAgHZHAAAaxv/AZYbAAFrM/8G7/3w9vz2Cff/+PoA9CrAGQ/iJA4EE/oZAQDY7vj38APsB/gL+hL+DQP5FPf/+AUCCAgDCv0K+BLjFQzuHukRAWlQAADkyf349wDxCPMP/AsEABIdAAHHHAAAag8BABaYAJgAl/8GgP8BawAcAADW/f30/vUGBoDBAmsAHwEA3fT78AACFTwApQOBAAHrRf8A5cv++Pr99AbvEfkMBAASHf8ByBwAAGtQAADw6QTw/fb69/T97QTvD/EY+hIEAusbAABqGwAAlhsAAmtoAAHH+fzr/vgE/QcBBgUGEwIAFrYAAOsY/vz3AfIF9gr4GvoZBAHnHAAAahAC/xWZAJkAmf8IgEMESQAMAAn7APD49vIA9wgADhAAcAFqAOz69PX57wDqB+8M9RH6EwAQBQ4NBg8AF/oP9AzwBgmAdAFUAA39BvL+7PX38gP6DQIUBQcIAFkFIgDz+f3xB/UO/goGAw/6Cg==',
  shd: 'oQIoABYCuADw+Pn3/vkB7wnz+v8A7Af+AJYcAABqUQEA5NH/+P77/P36APID+Qb6Bv0J/woDABMdAAHHHAAAahABABW+Ab4A+Q0BDQQEBgIO/gYT8QVaADkArwDq+/D3+vn9+QD0Afvy/wDsEP4BlhsAAGoQAQAV7gH/AwIHBgYMBRkBFP0Q+xP3DPgA7gf+AJYcAABqUAEA8PAE8f/0/Pn7+fb99wHqBfYG+Q35Ev0RBAHrGwABAQFqSAAA8vIA8v30+fr6+/b+9wD1A/QK8RD3Ev0TAQjnGgjyHQULAAj+B/sG8wTz/Pz9BO/6/fYB+QX8Bv4JBAwIBgsCHgEAIhcBABaJAIgA6BXiD98ICoD0AEkADAAK+//u/fv7/fIA+Af/DgQHJgBiAIMA7/v29/v1APMI8Qj7Cf0MEfcG/gUABQUFCQAF/AL7AfT9+fby7/fzCvr/+fn/9gL5BPsI+wr+It4WEeIYEg0KDQYPARL7EfcK9AYmAM0BgwDv+/b3+/UA8wjxCPsJ/QwR9wb+BQAFBQUJAAX8AvsB9P359vLv9/MK+v/5+f/2AvkE+wj7Cv4i3hYR4hgSDQoNBg8BEvsR9wr0Bg==',
  shdD: 'rwSjAEMBrwDu/PH49fAB7/L/AOwQ/gGWGwABa2gAAcf5/Ov++AT9BwEGBQYTAgAWtgAA6xj+/PcB8gb1C/gZ+xgEAucbAAFrGv8BlhwAAGtKAADu8wTxAO339+8A7AjwDvYT/Q8EAeobAAE3BAwHAwoABvoC+fv08Pz/6xUAEAcKDAQR+hb1CuwF6/sAE1QAVAAF9gLz/vf5+vkB8A3kBuv88PT68//rB+gM7BkK8xn9FAYMDAUQ/Ab0JcgZDuMlDQQT+hoAANQcAAFrG/8AlhsAAmtyAAHw8P/x+e8H7ADx+fbz/egH6xHtE/USFO8L8w7+EQQICgQL/f7lGwAFFwYGBgAAvBwAAGooAQX4/vL2+/H9Au0I8Ar2EPkX/hEEAeUbAAFqEAL/FYgAiACJAIgAiADsFfQJ6wrrBOT+8Pn08ADt4wDnFuUO4AgIgEkBmAATABP9FvgU9ZsA/wgEBgiABwKYAAz/EPsX8LgA/wgEBwYEBoAhA2sAIAAA3vT78AACFAqAbARrABgAAMvx+eoC+Aj+BQ8GCQoDDgiALQJIAAkACfv/7/f49QH5CAEOCABFAK0A9/n+8wn2DQAICAAN+AgzAP7/ggAA6j3/APTr/vL79fb69f7zA+8G9Qz1EfscAQnlGQnzHQUP+w/3Be7++vwE7vT/+AP6B/0LAwkNCSUCASNbAAHt1v32/Pf4+u8D4xDgFwkBAvMdABQICBwCAb8cAABqEAEAFY8B',
  shdDE: 'GQUWABwDgQDj9u7u9+UC4QzpFPEX+iECDAX6FeX77Ab2CvwJ/hsIEw4KFAIU+gcX7gYWAOUEgQDj9u7u9+UC4QzpFPEX+iECDAX6FeX77Ab2CvwJ/hsIEw4KFAIU+gcX7gYMAA0AfwAAwf/BOgERBQ4IDxEHFAAd9xbxDuwICoAsAGcAE/8M/Ar3BPgC7v3w+PPz+ej+DQCRAH8AAMH/wVUAABfKAQAdMAIAFtABARg0AAAYDQD5AH8AAMEAwRwAAFMQ4SPMHQAAPwA/4wABq8xVCAB0AX8AAOgh/wCbHwAAZSIBABgKAP4BfwDpwenBIAAJGikBCeUhAOo/6T4DgA4CXgAN1eb/BwBdAn8AAMH/wVEAABfPAf9lBwBdA38AAMH/wVAAABjQAP9lBgC7A38AAMH/wR8AAD8APg0A9AN/AADB/8EcAABUD+Ikyh0AAD8AP+QAAKzNVAYAegR/AADB/8EeAAE/AD4=',
  shdO: 'MwE2AOEAtgDw+wjoDwMM/Qz1CPSnAKgApwAA6l3/AMj3++7/+QP8BgAHBQYUA/8WtwD/6xj//PIB9wX2B/kN+g3+HQMA6BwAAGoVAQLSBfUG+hb4GAIK+A39DQQBEBsAAdEcAABqEAEAFesB8B3zDvMHA4CrAGsAJAAA4gSA6wBrAB0A/9vlAAaAqQBaAB7p/fr0/vQF/gU=',
  shdOE: 'VAMQAD4AgQDk9vDw9ucA4wnoEe8U+Br/GgkSEgkXAB32GvEP6gkQgD8AaQANAAv7CfUE8wHu++z49vX78wD2BPgK+w8AGAQNCAsWAN8BgQDj9u7u9+UC4QzpFPEX+iECDAX6FeX77Ab2CvwJ/hsIEw4KFAIU+gcX7gYMAJsAfwAAwf/BHwABLBwCFQkNEQEa9hDvCesDB4C5AGcAEQAN+gP1/PX1++//CAACAX8AAOgh/wCbHwAAZSIBARgGAHQBfwAAwf/BHwAAPwA+BgAgAn8AAMH/wR4AAT8APgoAfAJ/AOnB6cEgAAkaKQAJ5iAA6j/qPgOAiwJdAA3V5gENANsCfwAAwf/BHAAAVA/iJModAAA/AD/kAACszVQ=',
  shdC: 'jgJbAP7/ggAA6j3///Pl/e70+fAA7QjuDfUZ+hMCCeUaCfIdBAr+EfUI8P/4+wTu9P/zCP0PBAoLBiUCASNW/wDx6QTw/ff79fH98QXtDfIa+RIDAewbAAFrG/8AlhwAAWstAAL8A+/88/r++gr6Afb8/fgK4RLrG/Mj/RkFAvkbAAFrGv8BlhwAAGtRAADkyf349wDxCPMP/AsEABIdAAHHGwABahoBAZUbAAFqEAIAFJMAkgCTAZIAkwAUgE0BawA4AQD07gHx+fn3/fMD8wf2EPkRAQD46frpAe4G8A7+BRIFCxACDwaAegFOAAz//uv2AfoE/wkIgJgASQAMAAr7/+34+PMB9ggBDw==',
  shdC2: 'jgVEAL0ArgDu+/P2+fEB8sf/AOwG/gCWHAABaxv/AJYcAAFrTgAA5Mz+9/r99AbvEfkMAwATHv8ByBsAAWtQ/wDx6QTn+PXx/fEF7Q3yGvkSAwHsGwABaxv/AZYbAABqNAEG8v/u9fv1Cfj/9/gB9im/GQ7jJhEGDA4DFPoTFQEAFaYApwGmAOkV6A7lCAaAygCYAB76G/CxAAEKBAcIgGABSQAMAAr7/+34+PMB9ggBD1MAFAOuAO778/f58wDvnv8B6ycABfgC7fz49/72CfwA9vz89wXzJsYZDuMmDwUOEAIV/BIf/wCWHAABa04AAPDpBPD99vr39P3tBO8P8Rj6EgQC6xsAAGpQAQDw8ATx/+339u4A7AfxC/cY+hIEAesbAAFqGwEAlRwAAWo0AQbw/e73/fUJ+P/4+//0Kr4ZDuMmDwUNDgMX+xEUAQAWpwCmAKcA6BbpDeYIBoAhA5gAG/sd77IAAAkEBwiASQNJAAwACfsA8Pj28gD3CAAOCIC2A0kADAAK+//v+PfyAPcJAQ8IAAIFrQD2+P/zCfcMAAgHAQ34CR8AKwCDAO/79vj79QDxCPIR+AsR9wf/CQUFCQAH9P3v9fLx+PIK+f76+AD1CPUQ+iLfFhHhGBIMCw8GEQAT+w71Cy0AsQSBAADrR/8A8t8C8fr39/ryAPAH8Ar3GvkUAwHsGwABa0gAAPLk/e7z+e0D6QrxEPcS/RMBCOcaCPIdBRP5DfME8/z8/QTv+v3vBvoPBAwIBikDACIXAQAWkAAEgOUESQAJAAr7/+0FgNkEQwAT5vQB+Ab9DAsARgIiAPb9+vYD8A74+vX09gn0ExEJF/sX',
};
const STATUE = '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';
const KARVE = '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';
const SHIVAJI_HORSE = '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';
const SHIVAJI_RIDER = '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';
const SHIVAJI_HEAD = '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';
