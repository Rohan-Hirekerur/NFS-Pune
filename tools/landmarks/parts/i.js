// ===== flyovers over a road one drives on (tools/area/flyover.mjs). World frame: u = x, w = z =====
// l.p, l.top: middle line and the height of the road up there; l.half: half its width; l.solid: [n, m] = ramps on earth up to point n and from point m on;
// l.piers: metres along where its own pillars stand; l.arms: pillars of the metro that carry it; l.signs: [[lettering, metres along, side, size]]; l.foot, l.end: here it begins or ends
function flyover(g, l, ctx) {
  const W = world(g, ctx),
    P = pairs(l.p),
    A = along(P),
    N = l.n, // the last point is only there to close the bend
    END = (A.L * N) / (P.length - 1),
    H = l.half,
    pts = P.map(([x, z], i) => [x, l.top[i], z]),
    topAt = (q) => lerp(l.top[q.i - 1], l.top[q.i], q.k),
    // a frame on its side, facing outwards. s: 1 right of the line, -1 left
    face = (d, s, o = H) => {
      const q = A.at(d);
      return new Fr(g, q.x - q.tz * o * s, topAt(q), q.z + q.tx * o * s, Math.atan2(q.tx * s, -q.tz * s), ctx.rnd);
    },
    steel = l.own,
    C = steel ? [0.27, 0.3, 0.34] : [0.5, 0.45, 0.36], // grey paint, or pale concrete
    TAR = [0.045, 0.047, 0.052],
    LINE = [0.62, 0.61, 0.56],
    D = steel ? 1.75 : 1.5;
  // the road up there with its walls
  W.sweep(
    pts,
    [
      [-H, 0.95],
      [-H + 0.3, 0.95],
      [-H + 0.42, 0],
      [H - 0.42, 0],
      [H - 0.3, 0.95],
      [H, 0.95],
      [H, -0.35],
      ...(steel
        ? [
            [H - 0.35, -0.4],
            [H - 0.35, -D],
            [H - 0.9, -D],
            [H - 0.9, -0.5],
            [-H + 0.9, -0.5],
            [-H + 0.9, -D],
            [-H + 0.35, -D],
            [-H + 0.35, -0.4],
          ]
        : [
            [H - 1.7, -0.62],
            [H - 2.5, -D],
            [-H + 2.5, -D],
            [-H + 1.7, -0.62],
          ]),
      [-H, -0.35],
    ],
    [
      C,
      C,
      TAR,
      C,
      C,
      C,
      mul(C, 0.6),
      ...(steel
        ? [C, mul(C, 0.4), mul(C, 0.5), mul(C, 0.35), mul(C, 0.5), mul(C, 0.4), C]
        : [mul(C, 0.55), mul(C, 0.45), mul(C, 0.55)]),
      mul(C, 0.6),
      C,
    ],
    true,
  );
  const stripe = (o, w, v = 0.02, t = LINE) =>
    W.sweep(
      pts,
      [
        [o - w, v],
        [o + w, v],
      ],
      t,
    );
  for (const s of [-1, 1]) stripe(s * (H - 0.75), 0.07);
  if (H > 6)
    W.sweep(
      pts,
      [
        [-0.4, 0],
        [-0.3, 0.45],
        [0.3, 0.45],
        [0.4, 0],
      ],
      [0.4, 0.37, 0.3],
    );
  for (let d = 2; d + 3 < END; d += 9)
    for (const o of H > 6 ? [-H / 2 + 0.1, H / 2 - 0.1] : [0]) {
      const [a, b] = [A.at(d), A.at(d + 3)],
        y = (q) => topAt(q) + 0.025,
        c = (q, e) => [q.x - q.tz * (o + e), y(q), q.z + q.tx * (o + e)];
      W.q(c(a, 0.06), c(b, 0.06), c(b, -0.06), c(a, -0.06), LINE);
    }
  // a thin red rail on the wall of the steel one, a line of light on the other
  for (const s of [-1, 1]) {
    const o = s * (H - 0.15);
    W.sweep(
      pts,
      [
        [o - 0.04, steel ? 1.34 : 0.62],
        [o - 0.04, steel ? 1.42 : 0.68],
        [o + 0.04, steel ? 1.42 : 0.68],
        [o + 0.04, steel ? 1.34 : 0.62],
      ].map(([a, b]) => (steel ? [a, b] : [a + s * 0.13, b])),
      steel ? [0.45, 0.07, 0.03] : lit(2.6, 1.5, 0.5),
      true,
    );
    if (steel)
      for (let d = 1; d < END; d += 2.4)
        face(d, s, H - 0.15).bx(-0.03, 0.03, 0.95, 1.36, -0.03, 0.03, [0.45, 0.07, 0.03], 'bt');
  }
  // ramps: walls down to the road, with a foot painted black and yellow
  const [n0, n1] = l.solid,
    edge = (i, s) => {
      const a = P[Math.max(0, i - 1)],
        b = P[Math.min(P.length - 1, i + 1)],
        m = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
        x = P[i][0] - ((b[1] - a[1]) / m) * H * s,
        z = P[i][1] + ((b[0] - a[0]) / m) * H * s;
      return { x, z, y: ctx.y(x, z) - 0.1, top: l.top[i] - 0.3 };
    },
    // a piece of wall between two points of the line, seen from outside
    piece = (i, s, lo, hi, t, t2, out = 0) => {
      const [a, b] = s > 0 ? [edge(i, s), edge(i + 1, s)] : [edge(i + 1, s), edge(i, s)],
        m = Math.hypot(b.x - a.x, b.z - a.z) || 1,
        ox = (-(b.z - a.z) / m) * out,
        oz = ((b.x - a.x) / m) * out,
        q = (e, v) => [e.x + ox, v(e), e.z + oz];
      W.q(q(a, lo), q(b, lo), q(b, hi), q(a, hi), t, t2);
    };
  for (const [a, b] of [
    [0, n0],
    [n1, N],
  ])
    for (let i = a; i < b; i++)
      for (const s of [-1, 1]) {
        const k = i % 2 ? 0.9 : 1,
          up = (e) => Math.max(e.y, e.top);
        piece(i, s, (e) => e.y, up, mul(C, 0.6 * k), mul(C, 0.95 * k));
        piece(
          i,
          s,
          (e) => e.y,
          (e) => Math.min(up(e) + 0.02, e.y + 0.62),
          i % 2 ? BLACK : [0.6, 0.4, 0.03],
          undefined,
          0.03,
        );
        const e = edge(i, s),
          f = edge(i + 1, s);
        ctx.collide.segment(e.x, e.z, f.x, f.z, 'wall');
      }
  // the end of the earth, under the first span
  for (const [i, s] of [
    [n0, 1],
    [n1, -1],
  ]) {
    if (i <= 0 || i >= N) continue;
    const q = A.at((END * i) / N),
      f = new Fr(g, q.x, 0, q.z, Math.atan2(q.tz * s, q.tx * s), ctx.rnd);
    f.f(-H + 0.1, H - 0.1, ctx.y(q.x, q.z) - 0.2, topAt(q) - 0.4, 0, mul(C, 0.4), mul(C, 0.7));
  }
  // its own pillars: two square ones with a beam across, on a striped foot
  for (const d of l.piers) {
    const q = A.at(d),
      y0 = ctx.y(q.x, q.z),
      f = new Fr(g, q.x, y0, q.z, Math.atan2(q.tz, q.tx), ctx.rnd),
      h = topAt(q) - y0 - D;
    f.bx(-H + 0.25, H - 0.25, h - 1.15, h, -0.7, 0.7, mul(CONC, 0.9), '');
    for (const s of [-1, 1]) {
      const u = s * (H - 1.5);
      f.bx(u - 0.55, u + 0.55, -0.6, h - 1.15, -0.55, 0.55, mul(CONC, 0.62), 'tb', CONC);
      for (let k = 0; k < 4; k++)
        f.bx(u - 0.6, u + 0.6, k * 0.32 - 0.05, k * 0.32 + 0.27, -0.6, 0.6, k % 2 ? [0.62, 0.42, 0.03] : BLACK, 'b');
      const c = f.P(u, 0, 0);
      ctx.collide.post(c[0], c[2], 0.75, 'pier');
    }
  }
  // arms from the pillars of the metro, with a lamp under each
  for (const [x, z] of l.arms) {
    let q = null;
    for (let d = 0; d <= END; d += 1) {
      const c = A.at(d),
        e = Math.hypot(c.x - x, c.z - z);
      if (!q || e < q.e) q = { ...c, e };
    }
    const f = new Fr(g, x, topAt(q) - D, z, Math.atan2(q.tz, q.tx), ctx.rnd),
      off = (q.x - x) * f.U[0] + (q.z - z) * f.U[1],
      R = H - 1.2,
      // a slim beam, so that 5 m stay free over the street on either side, and a deep head only on the pillar itself
      a = Math.max(0.05, Math.min(0.7, f.o[1] - ctx.y(x, z) - 5.3)),
      out = [
        [-R, -a],
        [R, -a],
        [R, 0],
        [-R, 0],
      ].map(([u, v]) => [off + u, v]),
      head = [
        [-1.1, -2.1],
        [1.1, -2.1],
        [1.5, -a],
        [-1.5, -a],
      ];
    for (const w of [1.05, -1.05]) {
      const b = f.at(0, 0, 0, w > 0 ? 0 : PI);
      for (const p of [out, head]) b.poly(w > 0 ? p : p.map(([u, v]) => [-u, v]).reverse(), 1.05, C);
    }
    const under = (u0, v0, u1, v1) =>
      f.q([u0, v0, 1.05], [u0, v0, -1.05], [u1, v1, -1.05], [u1, v1, 1.05], mul(C, 0.6));
    under(off - R, -a, off + R, -a);
    under(-1.1, -2.1, 1.1, -2.1);
    under(1.1, -2.1, 1.5, -a);
    under(-1.5, -a, -1.1, -2.1);
    for (const s of [-1, 1]) f.bx(off + s * 3.2 - 0.75, off + s * 3.2 + 0.75, -0.08, 0.02, 1.5, 1.72, COOL, 't');
  }
  // lamps on the steel one: blue posts with two lanterns, on the side away from the metro
  if (steel)
    for (let d = 10; d < END; d += 24) {
      const f = face(d, -1, H - 0.15),
        blue = [0.03, 0.09, 0.24];
      f.tube(
        [
          [0, 0.9, 0, 0.09],
          [0, 6.6, 0, 0.06],
        ],
        6,
        blue,
      );
      for (const s of [-1, 1]) {
        f.tube(
          [
            [0, 5.9, 0, 0.045],
            [0, 6.7, s * 0.5, 0.04],
            [0, 6.7, s * 1.1, 0.04],
            [0, 6.35, s * 1.3, 0.04],
          ],
          4,
          blue,
        );
        f.lathe(
          0,
          s * 1.3,
          [
            [0.02, 5.75],
            [0.2, 5.9],
            [0.24, 6.2],
          ],
          6,
          LAMP.map((v) => GLOW + v / 26),
        );
        f.lathe(
          0,
          s * 1.3,
          [
            [0.3, 6.2],
            [0.04, 6.45],
          ],
          6,
          blue,
        );
      }
    }
  // lettering on its side, on a white panel
  for (const [key, d, s, size] of l.signs) {
    const f = face(d, s),
      n = letters(key).w * (size / 200) + 1.1,
      v = steel ? -0.95 : 0.28;
    f.bx(-n / 2, n / 2, v - size * 0.62, v + size * 0.72, 0.02, 0.14, lit(1.5, 1.45, 1.3), '');
    f.txt(key, 0, v - size * 0.3, 0.17, size, [0.5, 0.02, 0.015]);
  }
  // the foot of a ramp: closed, and a board that says why
  for (const [on, d, s] of [
    [l.foot, 1.4, -1],
    [l.end, END - 1.4, 1],
  ]) {
    if (!on) continue;
    const q = A.at(d),
      y = ctx.y(q.x, q.z),
      f = new Fr(g, q.x, y, q.z, Math.atan2(q.tz * s, q.tx * s), ctx.rnd),
      n = Math.max(3, Math.round((2 * H) / 1.95));
    for (let i = 0; i < n; i++) {
      const u = -H + ((i + 0.5) * 2 * H) / n,
        c = f.P(u, 0, 0);
      ctx.prop('barrier', c[0], c[2], f.h, 1, 0, ctx.y(c[0], c[2]));
      if (i % 2 === 0)
        f.bx(u - 0.07, u + 0.07, 1.08, 1.22, -0.06, 0.06, i % 4 ? lit(0.4, 1.4, 12) : lit(12, 0.6, 0.3), '');
    }
    const a = f.P(-H, 0, 0),
      b = f.P(H, 0, 0);
    ctx.collide.segment(a[0], a[2], b[0], b[2], 'barrier');
    if (!l.why) continue;
    const w = 2.35,
      e = f.at(0, 0, -1.1);
    for (const u of [-w + 0.25, w - 0.25]) e.bx(u - 0.06, u + 0.06, 0, 3.5, -0.06, 0.06, STEEL, 'b');
    e.bx(-w, w, 1.75, 3.55, 0.06, 0.14, [0.75, 0.42, 0.02], '');
    e.bx(-w + 0.1, w - 0.1, 1.85, 3.45, 0.14, 0.16, lit(1.35, 0.78, 0.04), '');
    e.txt(l.why[0], 0, 2.82, 0.19, 0.52, BLACK, { fit: 2 * w - 0.5 });
    e.txt(l.why[1], 0, 2.1, 0.19, 0.52, BLACK, { fit: 2 * w - 0.5 });
  }
}
