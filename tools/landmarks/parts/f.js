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
