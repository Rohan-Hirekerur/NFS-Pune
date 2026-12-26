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
