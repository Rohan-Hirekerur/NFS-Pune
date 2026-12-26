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
