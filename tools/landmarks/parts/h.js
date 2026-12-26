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
