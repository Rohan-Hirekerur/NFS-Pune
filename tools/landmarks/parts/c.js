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
