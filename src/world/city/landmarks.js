// Pune landmarks modelled in code. Runs in a worker: plain triangles only, no three.js and no page access.
// Everything is written the way you see it from the front: u = to your right, v = up, w = towards you.
import earcut from 'earcut';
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

// --- arches: q = { u, s: sill, sp: spring line, hw: half width, k: 'p' pointed | 'r' round | 's' shallow | 'f' flat }
const rise = (q) => (q.k === 'p' ? q.hw * (q.pt ?? 1.32) : q.k === 'r' ? q.hw : q.k === 's' ? q.hw * 0.34 : 0),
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
      i = g.v(A, n, U4[0], { tone: t });
    g.v(B, n, U4[1], { tone: t });
    g.v(C, n, U4[2], { tone: t2 });
    g.v(D, n, U4[3], { tone: t2 });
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
    if (s('f')) this.f(u0, u1, v0, v1, w1, t, t2);
    if (s('k')) this.q([u1, v0, w0], [u0, v0, w0], [u0, v1, w0], [u1, v1, w0], t, t2);
    if (s('l')) this.q([u0, v0, w0], [u0, v0, w1], [u0, v1, w1], [u0, v1, w0], t, t2);
    if (s('r')) this.q([u1, v0, w1], [u1, v0, w0], [u1, v1, w0], [u1, v1, w1], t, t2);
    if (s('t')) this.q([u0, v1, w1], [u1, v1, w1], [u1, v1, w0], [u0, v1, w0], t2);
    if (s('b')) this.q([u0, v0, w0], [u1, v0, w0], [u1, v0, w1], [u0, v0, w1], t);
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
  // letters baked from real type; size = em in metres; R bends the line round a circle whose centre is (u, v)
  txt(key, u, v, w, size, t, { al = 0, R = 0, fit } = {}) {
    const L = letters(key);
    if (!L) return 0;
    let k = size / 200;
    if (fit && L.w * k > fit) k = fit / L.w;
    const x0 = al === 0 ? -L.w / 2 : al > 0 ? -L.w : 0,
      m = ([x, y]) => {
        const X = (x + x0) * k,
          Y = y * k;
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
    f.q([-T, 0, 0], [T, 0, 0], [T, 0, -D], [-T, 0, -D], [0.2, 0.18, 0.16]);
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
    F.bx(-X + 0.3, X - 0.3, 2.72, 2.88, w - 0.08, w + 0.08, B, '');
    for (const [a, b] of w > 0
      ? [
          [-X + 0.4, -1.5],
          [1.5, X - 0.4],
        ]
      : [[-X + 0.4, X - 0.4]])
      F.bx(a, b, 1.02, 1.12, w - 0.05, w + 0.05, B, '');
  }
  for (const u of [-X + 0.4, X - 0.4]) {
    F.bx(u - 0.08, u + 0.08, 2.72, 2.88, -Z + 0.4, Z - 0.4, B, '');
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
  // Dnyaneshwar Paduka Mandir: terracotta-pink hall with cusped arches and a tiered shikhara
  const F = frame(g, l, ctx, 0.15, l.h || 0.3),
    K = [0.62, 0.24, 0.17],
    R = [0.36, 0.06, 0.045],
    X = 3.1,
    D = 7.6,
    H = 3.9,
    inner = lit(2.2, 1.3, 0.5);
  F.bx(-X - 0.5, X + 0.5, -1.2, 0.45, -D - 0.5, 0.9, [0.4, 0.13, 0.1]);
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
  F.txt('dny', 0, E + 0.14, 0.12, 0.46, R, { fit: 4.7 });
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
      return { x: lerp(a[0], b[0], k), z: lerp(a[1], b[1], k), tx: (b[0] - a[0]) / l, tz: (b[1] - a[1]) / l };
    },
  };
};
function metro(g, l, ctx) {
  // l.p polyline of the middle of the two tracks, l.pier [[x, z], ...] optional
  const W = world(g, ctx),
    P = pairs(l.p),
    A = along(P),
    n = Math.max(2, Math.round(A.L / 9)),
    pts = range(n + 1, (i) => {
      const q = A.at((A.L * i) / n);
      return [q.x, deckY(ctx, q.x, q.z), q.z];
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
      y1 = deckY(ctx, x, z) - 2.1,
      f = new Fr(g, x, y0, z, Math.atan2(q.tz, q.tx), ctx.rnd),
      h = y1 - y0;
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
    f.q([-1, h - 2.2, 0.95], [1, h - 2.2, 0.95], [2.1, h, 0.95], [-2.1, h, 0.95], C);
    f.q([1, h - 2.2, -0.95], [-1, h - 2.2, -0.95], [-2.1, h, -0.95], [2.1, h, -0.95], C);
    for (const s of [-1, 1]) {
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
        [-4.2, h + 2.4, 0, 0.09],
        [-4.2, h + 8.2, 0, 0.08],
        [-3.6, h + 8.9, 0, 0.06],
        [-1.9, h + 9, 0, 0.05],
      ],
      5,
      STEEL,
    );
    f.tube(
      [
        [4.2, h + 2.4, 0, 0.09],
        [4.2, h + 8.2, 0, 0.08],
        [3.6, h + 8.9, 0, 0.06],
        [1.9, h + 9, 0, 0.05],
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

// ===== bridges: deck, railing, piers and lamps along l.p. l.w half width, l.up rise in the middle =====
function bridge(g, l, ctx) {
  const W = world(g, ctx),
    P = pairs(l.p),
    A = along(P),
    hw = l.w ?? 2.2,
    C = l.c ?? [0.36, 0.38, 0.4],
    R = l.r ?? [0.06, 0.16, 0.3],
    ya = ctx.y(...P[0]) + 0.2,
    yb = ctx.y(...P.at(-1)) + 0.2,
    dy = (s) => {
      const k = s / A.L;
      return lerp(ya, yb, k) + (l.up ?? 1.5) * Math.min(1, 9 * k * (1 - k));
    },
    n = Math.max(2, Math.round(A.L / 8)),
    pts = range(n + 1, (i) => {
      const q = A.at((A.L * i) / n);
      return [q.x, dy((A.L * i) / n), q.z];
    }),
    th = l.th ?? 1.1;
  W.sweep(
    pts,
    [
      [-hw, 0.22],
      [-hw + 0.25, 0.22],
      [-hw + 0.25, 0],
      [hw - 0.25, 0],
      [hw - 0.25, 0.22],
      [hw, 0.22],
      [hw, -0.35],
      [hw * 0.7, -th],
      [-hw * 0.7, -th],
      [-hw, -0.35],
    ],
    [C, C, [0.1, 0.1, 0.1], C, C, mul(C, 1.1), mul(C, 0.7), mul(C, 0.5), mul(C, 0.7), mul(C, 1.1)],
    true,
  );
  for (const s of [-1, 1])
    for (const [v, t] of [
      [1.15, 0.09],
      [0.75, 0.05],
      [0.45, 0.05],
    ])
      W.sweep(
        pts,
        [
          [s * (hw - 0.12) - 0.04, v],
          [s * (hw - 0.12) + 0.04, v],
          [s * (hw - 0.12) + 0.04, v - t],
          [s * (hw - 0.12) - 0.04, v - t],
        ],
        R,
        true,
      );
  const m = Math.round(A.L / 3.4);
  for (let i = 0; i <= m; i++) {
    const s = (A.L * i) / m,
      q = A.at(s),
      y = dy(s);
    for (const e of [-1, 1]) {
      const x = q.x - q.tz * e * (hw - 0.12),
        z = q.z + q.tx * e * (hw - 0.12);
      W.bx(x - 0.06, x + 0.06, y + 0.2, y + 1.1, z - 0.06, z + 0.06, R, 'bt');
    }
  }
  const step = l.lamp ?? 22,
    k = Math.max(1, Math.round(A.L / step));
  for (let i = 0; i < k; i++) {
    const s = (A.L * (i + 0.5)) / k,
      q = A.at(s),
      y = dy(s),
      e = i % 2 ? 1 : -1,
      f = new Fr(
        g,
        q.x - q.tz * e * (hw - 0.15),
        y,
        q.z + q.tx * e * (hw - 0.15),
        Math.atan2(q.tx * -e, q.tz * e),
        ctx.rnd,
      );
    f.tube(
      [
        [0, 0.2, 0, 0.07],
        [0, 5.4, 0, 0.05],
        [0, 6, 0.4, 0.04],
        [0, 6.1, 1.3, 0.04],
      ],
      5,
      STEEL,
    );
    f.bx(-0.12, 0.12, 6.02, 6.12, 1.0, 1.6, STEEL, 'b');
    f.q(
      [-0.1, 6.01, 1.02],
      [0.1, 6.01, 1.02],
      [0.1, 6.01, 1.58],
      [-0.1, 6.01, 1.58],
      lit(14, 8.6, 3.6),
      undefined,
      [0, -1, 0],
    );
    if (i % 3 === 1 && l.light !== 0) ctx.light(...f.P(0, 5.6, 1.3), [220, 130, 60], 18);
  }
  const pc = Math.max(1, Math.round(A.L / (l.span ?? 24)));
  for (let i = 1; i < pc; i++) {
    const s = (A.L * i) / pc,
      q = A.at(s),
      y = dy(s) - th,
      y0 = ctx.y(q.x, q.z),
      f = new Fr(g, q.x, y0, q.z, Math.atan2(q.tz, q.tx), ctx.rnd);
    if (y - y0 < 1.5) continue;
    f.lathe(
      0,
      0,
      [
        [0.55 + hw * 0.08, -1.5],
        [0.5 + hw * 0.08, y - y0 - 1],
      ],
      10,
      C,
    );
    f.bx(-hw * 0.72, hw * 0.72, y - y0 - 1, y - y0 + 0.05, -0.55, 0.55, C, '');
    ctx.collide.post(q.x, q.z, 1, 'pier');
  }
}
function zbridge(g, l, ctx) {
  bridge(g, { w: 3.9, th: 1.5, span: 26, up: 1.2, lamp: 24, ...l }, ctx);
}
// the cable-stayed footbridge by Sambhaji Udyan station, shaped like a tanpura and lit in changing colours
function tanpura(g, l, ctx) {
  bridge(g, { w: 2.6, th: 0.7, span: 26, up: 5, lamp: 18, light: 0, c: [0.3, 0.3, 0.32], r: STEEL, ...l }, ctx);
  const P = pairs(l.p),
    A = along(P),
    q = A.at(A.L * (l.at ?? 0.42)),
    yb = ctx.y(...P[0]) + 0.2,
    ye = ctx.y(...P.at(-1)) + 0.2,
    y = lerp(yb, ye, l.at ?? 0.42) + 5,
    F = new Fr(g, q.x, y, q.z, Math.atan2(q.tz, q.tx), ctx.rnd),
    B = [lit(0.14, 0.75, 3.8), lit(3.6, 0.12, 0.35), lit(2.9, 1.2, 0.1)][l.v ?? 0],
    B2 = B.map((v) => GLOW + (v - GLOW) * 0.45);
  for (const s of [-1, 1]) {
    F.tube(
      [
        [s * 4.6, -1, 0, 0.55],
        [s * 2.6, 7, 0, 0.5],
        [s * 0.55, 15.5, 0, 0.45],
      ],
      6,
      B,
    );
    F.tube(
      [
        [s * 0.34, 15.2, 0, 0.36],
        [s * 0.3, 31, 0, 0.3],
      ],
      4,
      B,
    );
  }
  for (let i = 0; i < 8; i++) F.bx(-0.4, 0.4, 16 + i * 1.95, 16.35 + i * 1.95, -0.25, 0.25, B2, '');
  F.bx(-0.75, 0.75, 31, 31.8, -0.4, 0.4, B, '');
  const sh = (a, k) => {
      const r = 8.6 * Math.sin(Math.min(1, k * 1.04) * PI * 0.5) ** 0.8;
      return [Math.sin(a) * r, 13.6 * (1 - k ** 2.2) + 0.4, -Math.abs(Math.cos(a)) * r * 1.25 - 0.4];
    },
    rib = (p, w = 0.11) => {
      for (let i = 0; i + 1 < p.length; i++) {
        const [a, b] = [p[i], p[i + 1]];
        F.q(
          [a[0] - w, a[1] - w, a[2]],
          [a[0] + w, a[1] + w, a[2]],
          [b[0] + w, b[1] + w, b[2]],
          [b[0] - w, b[1] - w, b[2]],
          B2,
        );
      }
    };
  for (let i = 0; i < 12; i++)
    for (const s of [-1, 1])
      rib(
        range(9, (j) => {
          const k = 0.06 + (j / 8) * 0.94,
            a = lerp(-PI / 2, PI / 2, (i + 0.5) / 12) + s * (j / 8) * 0.62;
          return sh(Math.max(-PI / 2, Math.min(PI / 2, a)), k);
        }),
      );
  for (const k of [0.45, 0.75, 1])
    rib(
      range(15, (j) => sh(lerp(-PI / 2, PI / 2, j / 14), k)),
      0.14,
    );
  for (const z of [-1, 1])
    for (let i = 0; i < 4; i++)
      for (const s of [-1, 1]) {
        const d = 14 + i * 9;
        F.tube(
          [
            [s * 0.3, 30 - i * 2.6, 0, 0.05],
            [s * 2.5, 0.6, z * d, 0.05],
          ],
          3,
          i % 2 ? [0.5, 0.35, 0.08] : B2,
        );
      }
  ctx.light(...F.P(0, 6, 4), l.v ? [210, 40, 50] : [40, 90, 260], 26);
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
      f.bx(Math.min(-0.7, o - 1.55), Math.max(0.7, o + 1.55), h - 0.88, h - 0.22, -0.75, 0.75, CREAM, '');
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
  bridge,
  zbridge,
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
};
// the list below is the last word on where a landmark stands, so a correction here works before the map is built again
export const LANDMARKS = Object.fromEntries(
  Object.entries(KINDS).map(([k, f]) => [
    k,
    (g, l, ctx) => f(g, { ...l, ...SITES.find((s) => s.k === k && Math.hypot(s.x - l.x, s.z - l.z) < 25) }, ctx),
  ]),
);
// ===== statue mesh: sculpted as a distance field offline, 1.65k vertices, front = +w =====
let statueCache = null;
function statueMesh() {
  if (statueCache) return statueCache;
  const B = Uint8Array.from(atob(STATUE), (c) => c.charCodeAt(0)),
    D = new DataView(B.buffer),
    nv = D.getUint16(0, true),
    nt = D.getUint16(2, true),
    S = 1.72,
    p = [],
    n = [],
    r = [],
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
  for (let i = 0; i < nv; i++) r.push(p[i * 3 + 1] < 0.26 * S && p[i * 3] > 0.05 * S ? 1 : 0);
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
  {k: 'zbridge', x: -266, z: 524.1, h: 0, p: [-180.6,725,-218.1,684.9,-299.2,598.2,-302.5,591.2,-300.7,580.8,-211.2,434.7,-203.5,424.6,-152,369.6], up: 5, span: 28},
  {k: 'bridge', x: -195.2, z: 558.6, h: 0, p: [-163.4,581.6,-180.4,569.3,-227.3,535.3], w: 3.6, up: 0.6, lamp: 20, span: 12, th: 0.8},
  {k: 'tanpura', x: 98.4, z: 126.4, h: 0, p: [209.8,181.8,185.4,165.6,130.6,142.4,61.6,108.1,-5.5,58.2]},
];
// the map's own list wins; everything it does not have yet is added from SITES
export function placeLandmarks(have = []) {
  return [...have, ...SITES.filter((s) => !have.some((l) => l.k === s.k && Math.hypot(l.x - s.x, l.z - s.z) < 25))];
}

// ===== baked data: lettering outlines (Mukta, Yatra One, Rozha One; units 1/200 em) and the statue =====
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
};
const STATUE = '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';
