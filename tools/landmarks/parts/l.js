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
