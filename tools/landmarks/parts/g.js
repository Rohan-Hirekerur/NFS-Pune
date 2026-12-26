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
