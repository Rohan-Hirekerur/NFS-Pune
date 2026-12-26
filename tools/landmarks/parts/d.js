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
    (g, l, ctx) => f(g, { ...l, ...SITES.find((s) => s.k === k && Math.hypot(s.x - l.x, s.z - l.z) < 25) }, ctx),
  ]),
);
