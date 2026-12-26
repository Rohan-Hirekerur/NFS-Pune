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
