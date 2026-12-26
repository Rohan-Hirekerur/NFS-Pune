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
    f.q([-T, 0.015, 0], [T, 0.015, 0], [T, 0.015, -D], [-T, 0.015, -D], [0.2, 0.18, 0.16]); // just above the thresholds of the arches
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
