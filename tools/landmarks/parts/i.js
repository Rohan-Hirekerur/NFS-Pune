// A road up on a deck, here and on the bridges (o.js): everything that is measured along its line. l.p, l.top, l.tilt, l.half and l.n as below
const onDeck = (g, l, ctx) => {
  const W = world(g, ctx),
    P = pairs(l.p),
    A = along(P),
    N = l.n, // the last point is only there to close the bend
    H = l.half,
    tilt = l.tilt ?? P.map(() => 0),
    way = P.map((_, i) => {
      const a = P[i - 1] ?? l.before ?? P[0], // where the line comes from and goes on to, when this is only a piece of it
        b = P[i + 1] ?? l.after ?? P[i],
        m = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(b[0] - a[0]) / m, (b[1] - a[1]) / m];
    }),
    topAt = (q, o = 0) => lerp(l.top[q.i - 1] + tilt[q.i - 1] * o, l.top[q.i] + tilt[q.i] * o, q.k),
    spot = (i, o, v = 0) => [P[i][0] - way[i][1] * o, l.top[i] + tilt[i] * o + v, P[i][1] + way[i][0] * o];
  return {
    W,
    P,
    A,
    N,
    H,
    tilt,
    topAt,
    spot, // at point i of the line, o metres to the right and v above the road
    // a cross-section along the deck, as Fr.sweep does it, but it leans with the road
    run(sec, t, close = false) {
      for (let i = 0; i + 1 < P.length; i++)
        for (let k = 0; k < (close ? sec.length : sec.length - 1); k++) {
          const [a, b] = [sec[k], sec[(k + 1) % sec.length]];
          W.q(
            spot(i, ...a),
            spot(i, ...b),
            spot(i + 1, ...b),
            spot(i + 1, ...a),
            Array.isArray(t[0]) ? t[k % t.length] : t,
          );
        }
    },
    // Wet asphalt like on any street, with lane paint. IN: metres from the middle to the kerb, MID: half the divider.
    // How far the kerb is decides where puddles and grit gather
    tarmac(IN, MID) {
      const nor = P.map((_, i) => {
          const a = Math.max(0, i - 1),
            b = Math.min(P.length - 1, i + 1),
            m = (l.top[b] - l.top[a]) / (Math.hypot(P[b][0] - P[a][0], P[b][1] - P[a][1]) || 1),
            [tx, tz] = way[i],
            n = [-(m * tx - tilt[i] * tz), 1, -(m * tz + tilt[i] * tx)],
            k = Math.hypot(...n);
          return n.map((v) => v / k);
        }),
        edge = (o) => Math.min(IN - Math.abs(o), MID ? Math.max(0, Math.abs(o) - MID) : 99),
        // kind: 0 asphalt, 1 white, 2 yellow (materials.js)
        lay = (i, o0, o1, v, kind) =>
          ctx.road(
            [
              [i, o0],
              [i, o1],
              [i + 1, o1],
              [i + 1, o0],
            ].map(([k, o]) => ({ p: spot(k, o, v), n: nor[k], edge: edge(o) })),
            kind,
          ),
        half = (IN + MID) / 2,
        cols = MID ? [-IN, -half, -MID, MID, half, IN] : [-IN, 0, IN],
        dashes = MID ? (IN - MID > 5 ? [-half, half] : []) : [0];
      for (let i = 0; i < N; i++) {
        for (let k = 1; k < cols.length; k++) if (cols[k] !== MID || !MID) lay(i, cols[k - 1], cols[k], 0.012, 0);
        for (const g of [-1, 1]) {
          lay(i, g * (IN - 0.4) - 0.07, g * (IN - 0.4) + 0.07, 0.026, 1);
          if (MID) lay(i, g * (MID + 0.4) - 0.07, g * (MID + 0.4) + 0.07, 0.026, 2);
        }
        if (i % 3 === 0) for (const o of dashes) lay(i, o - 0.06, o + 0.06, 0.026, 1);
      }
    },
  };
};
// ===== flyovers to drive over and under (tools/area/flyover.mjs). World frame: u = x, w = z =====
// l.p, l.top, l.tilt: middle line, height of the road up there, and how much it climbs for each metre to the right; l.half: half its width;
// l.solid: [n, m] = ramps on earth up to point n and from point m on; l.piers: metres along where its own pillars stand; l.arms: pillars of the metro that carry it;
// l.posts: those that come up through the road; l.signs: [[lettering, metres along, side, size]]; l.foot, l.end: here it begins or ends;
// l.ways: 1 for a lane that runs along the line, -1 for one that comes back; l.board: the two lines over the way up
function flyover(g, l, ctx) {
  const { W, P, A, N, H, tilt, topAt, spot, run, tarmac } = onDeck(g, l, ctx),
    END = (A.L * N) / (P.length - 1),
    // a frame on its side, facing outwards. s: 1 right of the line, -1 left
    face = (d, s, o = H) => {
      const q = A.at(d);
      return new Fr(
        g,
        q.x - q.tz * o * s,
        topAt(q, o * s),
        q.z + q.tx * o * s,
        Math.atan2(q.tx * s, -q.tz * s),
        ctx.rnd,
      );
    },
    steel = l.own,
    C = steel ? [0.27, 0.3, 0.34] : [0.5, 0.45, 0.36], // grey paint, or pale concrete
    TAR = [0.045, 0.047, 0.052],
    D = steel ? 1.75 : 1.5,
    IN = H - 0.42, // the foot of the wall at each side
    MID = H > 6 ? 0.4 : 0; // half the divider
  // the road up there with its walls. The tarmac itself lies on top of it
  run(
    [
      [-H, 0.95],
      [-H + 0.3, 0.95],
      [-H + 0.42, -0.05],
      [H - 0.42, -0.05],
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
  tarmac(IN, MID);
  if (MID)
    run(
      [
        [-0.4, 0],
        [-0.3, 0.45],
        [0.3, 0.45],
        [0.4, 0],
      ],
      [0.4, 0.37, 0.3],
    );
  // a thin red rail on the wall of the steel one, a line of light on the other
  for (const s of [-1, 1]) {
    const o = s * (H - 0.15);
    run(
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
      return { x, z, y: ctx.y(x, z) - 0.1, top: l.top[i] + tilt[i] * H * s - 0.3 };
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
  // what one can run into up there: the walls, the divider and the pillars. 'rail': only for a car that is on the deck (src/world/colliders.js)
  for (let i = 0; i < N; i++)
    for (const o of [-H + 0.35, H - 0.35, ...(MID ? [-0.35, 0.35] : [])]) {
      const [a, b] = [spot(i, o), spot(i + 1, o)];
      ctx.collide.segment(a[0], a[2], b[0], b[2], 'rail');
    }
  for (const [x, z] of l.posts ?? []) ctx.collide.post(x, z, 1.15, 'rail');
  if (MID)
    for (const [on, i] of [
      [l.foot, 0],
      [l.end, N],
    ])
      if (on) ctx.collide.post(P[i][0], P[i][1], 0.4, 'wall');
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
  // lamps on the wall, left and right in turn: like those of the street, only shorter, because the metro hangs over the middle
  if (!steel)
    for (let d = 7, s = 1; d < END; d += 14, s = -s) {
      const q = A.at(d),
        o = s * (H - 0.15);
      ctx.lamp(q.x - q.tz * o, topAt(q, o) + 0.9, q.z + q.tx * o, q.tz * s, -q.tx * s, 0.7, 5);
    }
  // lamps on the steel one: blue posts with two lanterns, on the side away from the metro
  if (steel)
    for (let d = 10; d < END; d += 24) {
      const f = face(d, -1, H - 0.15),
        blue = [0.03, 0.09, 0.24];
      ctx.light(...f.P(0, 5.7, -0.6), [250, 118, 40], 24);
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
  // the way up: a beam that keeps lorries out, in black and yellow, and a board over the lane that goes up
  for (const [on, d, s] of [
    [l.foot, 5, -1],
    [l.end, END - 5, 1],
  ]) {
    if (!on || !(l.ways ?? []).includes(-s)) continue;
    const q = A.at(d),
      f = new Fr(g, q.x, topAt(q), q.z, Math.atan2(q.tz * s, q.tx * s), ctx.rnd),
      n = Math.round((2 * H + 0.4) / 0.6);
    for (const u of [-H - 0.05, H + 0.05]) f.bx(u - 0.1, u + 0.1, -0.6, 5.3, -0.1, 0.1, STEEL, 'b');
    for (let i = 0; i < n; i++) {
      const u = (k) => lerp(-H - 0.15, H + 0.15, k / n);
      f.bx(u(i), u(i + 1), 4.95, 5.3, -0.12, 0.12, i % 2 ? BLACK : [0.62, 0.42, 0.03], '');
    }
    if (!l.board) continue;
    // whoever goes up keeps left, so the board hangs over the left half
    const w = Math.min(2.6, H - 0.6),
      e = f.at(l.ways.length > 1 ? -H / 2 - 0.2 : 0, 5.3, 0);
    e.bx(-w, w, 0.05, 1.95, -0.06, 0.06, [0.02, 0.1, 0.05], '');
    e.bx(-w + 0.08, w - 0.08, 0.13, 1.87, 0.06, 0.08, lit(0.05, 0.3, 0.13), '');
    e.txt(l.board[0], 0, 1.16, 0.11, 0.56, lit(2.6, 2.6, 2.3), { fit: 2 * w - 0.5 });
    e.txt(l.board[1], 0, 0.42, 0.11, 0.56, lit(2.6, 2.6, 2.3), { fit: 2 * w - 0.5 });
  }
}
