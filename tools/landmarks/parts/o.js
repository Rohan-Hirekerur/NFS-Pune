// ===== bridges over the river, to drive over and to look at from the bank (tools/area/river.mjs) =====
// One model is a piece of a bridge of up to 60 m. l.look: which one, in PUL. l.p, l.top, l.tilt, l.half, l.n: as for a flyover. l.walk: footpath with its parapet, l.mid: half the divider.
// In metres from where the piece begins: l.piers: middles of its pillars, l.bays: from pillar to pillar, l.ends: where the abutments stop, l.open: from where on somebody can get under it.
// l.foot, l.end: the bridge begins or ends here. l.s: metres along the whole bridge at which the piece begins
const wash = (c, k = 1) => lit(c[0] * k, c[1] * k, c[2] * k), // painted with light
  // Light that changes its colour, only for triangles in ctx.show: how bright, which show (src/world/city/shows.js), and where in it, from 0 to 1
  play = (k, which, at = 0) => lit(k, k * which, k * Math.max(0, Math.min(1, at))),
  KERB_UP = 0.15,
  IVORY = [0.5, 0.46, 0.36],
  RUSTY = [0.2, 0.07, 0.035],
  IN_BLUE = [0.05, 0.6, 2.6],
  IN_CYAN = [0.05, 1.5, 1.9],
  IN_GREEN = [0.08, 1.9, 0.5],
  IN_RED = [2.2, 0.12, 0.08],
  IN_PINK = [2.3, 0.25, 1.7],
  IN_AMBER = [2.3, 1.15, 0.32],
  IN_WHITE = [1.35, 1.55, 2.3];
// The deck as a wall that can be painted on: u metres along it, v above the road, w outwards from a line `off` metres to one side of the middle (s: 1 right, -1 left).
// Bends and climbs with the bridge, so a parapet needs no steps
class Bent extends Fr {
  constructor(g, D, s, off, d = 0, rnd) {
    const q = D.A.at(d);
    super(g, 0, 0, 0, Math.atan2(q.tx * s, -q.tz * s), rnd);
    Object.assign(this, { D, s, off, d });
    this.o = this.P(0, 0, 0);
  }
  P(u, v, w) {
    const { D, s, off, d } = this,
      q = D.A.at(d + s * u),
      o = s * (off + w),
      a = D.spot(q.i - 1, o, v),
      b = D.spot(q.i, o, v);
    return [lerp(a[0], b[0], q.k), lerp(a[1], b[1], q.k), lerp(a[2], b[2], q.k)];
  }
}
// what each of them is made of
const PUL = {
  // The Z bridge: cream panels with small arched openings between blue-grey posts, red footpaths, round pillars with heads like hammers
  gadgil: {
    side: 'slots',
    in: 0.24,
    deep: 1.55,
    girders: 3,
    stand: 'hammer',
    paint: [0.1, 0.14, 0.17],
    panel: IVORY,
    body: [0.4, 0.37, 0.3],
    pave: [
      [0.23, 0.07, 0.045],
      [0.19, 0.055, 0.04],
    ],
    lamps: [27, 'both'],
  },
  chavan: {
    side: 'slots',
    in: 0.24,
    deep: 1.7,
    girders: 4,
    stand: 'hammer',
    paint: [0.1, 0.13, 0.18],
    panel: IVORY,
    body: [0.42, 0.38, 0.27],
    pave: [
      [0.3, 0.27, 0.22],
      [0.25, 0.23, 0.19],
    ],
    lamps: [30, 'both'],
    dots: [IN_RED, IN_AMBER], // lamps along its side
    glow: [IN_GREEN, IN_BLUE, IN_AMBER], // its pillars at night
  },
  // Balgandharva: ribbons like waves over arches with fans
  shinde: {
    side: 'waves',
    in: 0.2,
    deep: 1.75,
    girders: 5,
    stand: 'pair',
    paint: [0.05, 0.16, 0.36],
    body: [0.42, 0.4, 0.36],
    pave: [
      [0.36, 0.13, 0.1],
      [0.42, 0.3, 0.1],
    ],
    lamps: [30, 'both'],
    wash: [IN_PINK, [1.5, 0.3, 2.4]],
    under: IN_BLUE,
    glow: [IN_GREEN, IN_CYAN],
  },
  tilak: {
    side: 'pipes',
    in: 0.16,
    deep: 1.35,
    girders: 5,
    stand: 'row',
    paint: [0.035, 0.06, 0.085],
    body: [0.33, 0.31, 0.27],
    pave: [
      [0.26, 0.24, 0.2],
      [0.22, 0.2, 0.17],
    ],
    lamps: [30, 'both'],
  },
  // low, so that the river runs over it after heavy rain
  bhide: {
    side: 'pipes',
    in: 0.14,
    deep: 0.75,
    girders: 0,
    stand: 'wall',
    paint: [0.02, 0.12, 0.13],
    body: [0.3, 0.28, 0.24],
    pave: [
      [0.27, 0.25, 0.21],
      [0.24, 0.22, 0.19],
    ],
    lamps: [30, 'left'],
  },
  // Lakdi Pul: shallow arches of basalt with pale rings, and a black truss that carries the footpaths outside
  sambhaji: {
    side: 'bars',
    in: 0.14,
    arches: {
      pier: 2.5,
      fl: 0.56,
      crown: -1.75,
      ring: 0.62,
      ringed: [0.42, 0.38, 0.3],
      bore: IN_BLUE,
      face: 2.05,
      holes: 1,
    },
    truss: 1,
    paint: [0.3, 0.27, 0.2],
    body: [0.25, 0.24, 0.22],
    pave: [
      [0.3, 0.26, 0.19],
      [0.26, 0.22, 0.17],
    ],
    lamps: [30, 'side'],
  },
  // Shivaji bridge: wide arches of black basalt, and one narrow pointed one between two round towers
  shivaji: {
    side: 'stone',
    in: 0.5,
    arches: {
      pier: 3,
      fl: 0.82,
      crown: -2.1,
      ring: 0.85,
      ringed: [0.22, 0.2, 0.175],
      bore: IN_AMBER,
      face: 0,
      rosettes: 1,
    },
    paint: BLACK,
    body: BASALT,
    pave: [
      [0.24, 0.225, 0.2],
      [0.2, 0.185, 0.165],
    ],
    lamps: [21, 'lantern'],
    gold: 1,
    glow: [IN_RED, IN_WHITE, IN_BLUE, IN_RED, IN_CYAN], // lamps under the ledge of each pillar. Night photos of February 2024: red, white, red, blue; of January: teal, green, blue
  },
};
function pul(g, l, ctx) {
  const L = PUL[l.look],
    D = onDeck(g, l, ctx),
    { A, N, H, spot } = D,
    LEN = A.L,
    spotAt = (d, o, v = 0) => {
      const q = A.at(d),
        a = spot(q.i - 1, o, v),
        b = spot(q.i, o, v);
      return [lerp(a[0], b[0], q.k), lerp(a[1], b[1], q.k), lerp(a[2], b[2], q.k)];
    },
    B = {
      ...D,
      D,
      g,
      l,
      ctx,
      L,
      LEN,
      K: H - l.walk, // the kerb
      IN: H - L.in, // the inside of the parapet
      spotAt,
      // one side of it, off metres from the middle, from its left end as seen from outside; fine: for what is only drawn near the car
      side: (s, off, d = s > 0 ? 0 : LEN) => new Bent(g, D, s, off, d, ctx.rnd),
      fine: (s, off, d = s > 0 ? 0 : LEN) => new Bent(ctx.fine ?? g, D, s, off, d, ctx.rnd),
      u: (s, d) => (s > 0 ? d : LEN - d), // where a place is on such a side
      // the ground there, as seen from the road
      low(d, o) {
        const p = spotAt(d, o);
        return ctx.y(p[0], p[2]) - p[1];
      },
      // a wall in somebody's way, from one place to another, both [metres along, to the right]
      stop(a, b, tag = 'wall') {
        const [p, q] = [spotAt(...a), spotAt(...b)];
        ctx.collide.segment(p[0], p[2], q[0], q[2], tag);
      },
    };
  D.tarmac(B.K, l.mid);
  floor(B);
  for (const s of [-1, 1]) {
    PARAPET[L.side](B, s);
    for (let i = 0; i < N; i++) {
      const [a, b] = [spot(i, s * (B.IN - 0.04)), spot(i + 1, s * (B.IN - 0.04))];
      ctx.collide.segment(a[0], a[2], b[0], b[2], 'rail');
    }
    if (L.truss) truss(B, s);
  }
  if (L.arches) vaults(B);
  else beams(B);
  abutments(B);
  lamps(B);
  if (l.foot) names(B, -1);
  if (l.end) names(B, 1);
}
// footpaths, kerbs in black and white, and a divider that a car can climb
function floor({ l, L, ctx, side, H, IN, K, LEN }) {
  const n = Math.max(1, Math.round(LEN / 1.25)),
    WHITES = [0.5, 0.49, 0.45],
    blocks = (F, w0, w1, v0) => {
      const face = (a, b, c, d, t) => (w0 > w1 ? F.q(b, a, d, c, t) : F.q(a, b, c, d, t));
      for (let i = 0; i < n; i++) {
        const [a, b] = [(LEN * i) / n, (LEN * (i + 1)) / n],
          t = mul((i + (F.s > 0 ? 0 : n + 1)) % 2 ? BLACK : WHITES, 0.8 + 0.35 * ctx.rnd());
        // its face towards the road, and its top
        face([a, v0, w1], [b, v0, w1], [b, KERB_UP, w1], [a, KERB_UP, w1], t);
        face([a, KERB_UP, w1], [b, KERB_UP, w1], [b, KERB_UP, w0], [a, KERB_UP, w0], mul(t, 1.1));
      }
    };
  for (const s of [-1, 1]) {
    const F = side(s, 0),
      m = Math.max(1, Math.round(LEN / 1.1)),
      o0 = K + 0.22,
      half = (o0 + IN) / 2;
    blocks(F, K + 0.22, K, -0.02);
    for (let i = 0; i < m; i++)
      for (const [k, a, b] of [
        [0, o0, half],
        [1, half, H], // under the parapet as well: railings let one look through
      ]) {
        const [u0, u1] = [(LEN * i) / m, (LEN * (i + 1)) / m],
          t = mul(L.pave[(i + k) % 2], 0.85 + 0.3 * ctx.rnd());
        F.q([u0, KERB_UP, b], [u1, KERB_UP, b], [u1, KERB_UP, a], [u0, KERB_UP, a], t);
      }
    if (l.mid) blocks(side(s, 0), 0, l.mid, -0.02);
  }
}
// parapets. One side at a time, s: 1 right, -1 left
const PARAPET = {
  slots({ L, side, fine, H, LEN, l }, s) {
    const F = side(s, H - 0.12),
      S = fine(s, H - 0.12),
      n = Math.max(1, Math.round(LEN / 2.3)),
      v0 = KERB_UP,
      lo = v0 + 0.2,
      hi = v0 + 0.86,
      top = v0 + 0.98,
      e = 0.055;
    for (let i = 0; i < n; i++) {
      const a = (LEN * i) / n + 0.13,
        b = (LEN * (i + 1)) / n - 0.13,
        k = Math.round((b - a) / 0.34),
        gap = 0.17,
        w = (b - a - k * gap) / (k + 1);
      F.bx(a - 0.26, a, -0.45, v0 + 1.16, -0.14, 0.14, L.paint, 'b');
      F.bx(a, b, top - 0.04, top + 0.07, -0.1, 0.1, mul(L.paint, 1.15), 'lr');
      F.bx(a, b, v0 - 0.02, lo, -e, e, L.panel, 'lrb');
      F.bx(a, b, hi, top - 0.04, -e, e, L.panel, 'lrt');
      for (let j = 0; j <= k; j++) {
        const u = a + j * (w + gap),
          t = mul(L.panel, 0.92);
        F.bx(u, u + w, lo, hi, -e, e, L.panel, 'lrtb');
        S.bx(u, u + w, lo, hi, -e, e, mul(L.panel, 0.7), 'fktb');
        if (j === k) continue;
        // the opening ends in small round lobes
        const [x0, x1] = [u + w, u + w + gap];
        for (const [x, d] of [
          [x0, 1],
          [x1, -1],
        ])
          for (const z of [e, -e]) {
            S.q([x, hi - 0.15, z], [x + d * 0.035, hi - 0.11, z], [x + d * 0.035, hi, z], [x, hi, z], t);
            S.tri([x + d * 0.035, hi - 0.065, z], [x + d * 0.075, hi - 0.02, z], [x + d * 0.035, hi, z], t);
          }
      }
    }
    if (l.end && s > 0) F.bx(LEN - 0.13, LEN + 0.13, -0.45, v0 + 1.16, -0.14, 0.14, L.paint, 'b');
  },
  waves({ L, side, fine, H, LEN }, s) {
    const F = side(s, H - 0.1),
      S = fine(s, H - 0.1),
      m = Math.max(1, Math.round(LEN / 2.6)),
      p = LEN / m / 2, // one wave
      v0 = KERB_UP,
      R = 8,
      SKY = [0.12, 0.42, 0.72],
      LEAF = [0.12, 0.55, 0.36],
      SUN = [0.72, 0.46, 0.04],
      ribbon = (u, f, h, w, t) => {
        for (let j = 0; j < R; j++) {
          const [a, b] = [j / R, (j + 1) / R],
            [x, y] = [f(a), f(b)];
          F.q(
            [u + a * p, x - h, w],
            [u + b * p, y - h, w],
            [u + b * p, y + h, w],
            [u + a * p, x + h, w],
            mul(t, 0.8 + 0.25 * Math.sin(a * PI)),
          );
        }
      };
    for (let i = 0; i < m; i++) {
      const a = (LEN * i) / m;
      F.bx(a - 0.045, a + 0.045, -0.3, v0 + 1.62, -0.06, 0.06, BLACK, 'b');
      for (const v of [0.02, 0.84, 1.55]) F.bx(a, a + LEN / m, v0 + v, v0 + v + 0.05, -0.03, 0.03, BLACK, 'lr');
      for (const k of [0, 1]) {
        const u = a + k * p;
        ribbon(u, (x) => v0 + 1.2 + 0.23 * Math.sin(x * 2 * PI), 0.065, 0.035, SKY);
        ribbon(u, (x) => v0 + 1.2 - 0.23 * Math.sin(x * 2 * PI), 0.065, -0.035, LEAF);
        ribbon(u, (x) => v0 + 0.2 + 0.5 * Math.sin(x * PI), 0.085, 0.03, SUN);
        // a fan under each arch
        const at = (x, r) => [u + p / 2 - Math.cos(x * PI) * p * 0.42 * r, v0 + 0.06 + 0.52 * Math.sin(x * PI) * r];
        for (let j = 0; j < 9; j++)
          S.tri(
            [u + p / 2, v0 + 0.06, 0],
            [...at((j + 0.12) / 9, 1), 0],
            [...at((j + 0.88) / 9, 1), 0],
            j % 2 ? [0.03, 0.3, 0.17] : [0.05, 0.42, 0.26],
          );
      }
    }
  },
  pipes({ L, side, run, H, LEN }, s) {
    const F = side(s, H - 0.08),
      n = Math.max(1, Math.round(LEN / 2)),
      o = s * (H - 0.08),
      t = L.paint;
    for (let i = 0; i < n; i++) {
      const u = (LEN * (i + 0.5)) / n;
      F.bx(u - 0.045, u + 0.045, -0.2, KERB_UP + 1.12, -0.045, 0.045, t, 'b');
      F.bx(u - 0.16, u + 0.16, KERB_UP, KERB_UP + 0.16, -0.14, 0.08, i % 2 ? BLACK : [0.5, 0.49, 0.45], 'b');
    }
    for (const v of [0.42, 0.76, 1.08])
      run(
        [
          [o - 0.03, KERB_UP + v],
          [o, KERB_UP + v + 0.04],
          [o + 0.03, KERB_UP + v],
          [o, KERB_UP + v - 0.04],
        ],
        [mul(t, 1.2), mul(t, 1.2), mul(t, 0.7), mul(t, 0.7)],
        true,
      );
  },
  bars({ L, side, fine, H, LEN }, s) {
    const F = side(s, H - 0.07),
      n = Math.max(1, Math.round(LEN / 2.4));
    for (let i = 0; i < n; i++) {
      const [a, b] = [(LEN * i) / n, (LEN * (i + 1)) / n],
        m = Math.round((b - a) / 0.15);
      F.bx(a - 0.04, a + 0.04, -0.2, KERB_UP + 1.16, -0.04, 0.04, L.paint, 'b');
      for (const [v, h] of [
        [0.08, 0.04],
        [1.04, 0.07],
      ])
        F.bx(a, b, KERB_UP + v, KERB_UP + v + h, -0.03, 0.03, L.paint, 'lr');
      for (let j = 1; j < m; j++) {
        const u = lerp(a, b, j / m);
        F.f(u - 0.018, u + 0.018, KERB_UP + 0.1, KERB_UP + 1.06, 0, L.paint);
      }
    }
  },
  // solid, of black stone, over two bands
  stone({ L, side, run, H, IN, LEN }, s) {
    side(s, H).wall(0, LEN, -0.3, 1.02, { t: BASALT, course: 0.44, block: 1.3 });
    const box = (a, b, v0, v1, t) =>
      run(
        [
          [s * a, v0],
          [s * a, v1],
          [s * b, v1],
          [s * b, v0],
        ],
        [mul(t, 0.8), mul(t, 1.25), t, mul(t, 0.5)],
        true,
      );
    run(
      [
        [s * IN, 0.1],
        [s * IN, 1.02],
      ],
      mul(BASALT, 1.1),
    );
    box(IN - 0.06, H + 0.1, 1.02, 1.2, [0.21, 0.19, 0.165]);
    box(H, H + 0.3, -0.62, -0.3, [0.19, 0.17, 0.145]);
    box(H, H + 0.15, -1, -0.8, [0.17, 0.15, 0.13]);
    if (L.gold)
      run(
        [
          [s * (H + 0.31), -0.56],
          [s * (H + 0.31), -0.42],
        ],
        lit(3.4, 1.75, 0.5),
      );
  },
};

// --- what carries them
// Coursed stone in coloured light from a lamp at its top: every block catches it differently, the joints hardly. at(j, v): a point of it, j from 0 to m across, v its height
function downlit(F, at, m, v0, v1, c, { course = 0.4, reach = 2.1 } = {}) {
  const n = Math.max(1, Math.round((v1 - v0) / course)),
    far = (v) => 0.05 + 0.95 * Math.exp(-Math.max(0, v1 - v - 0.7) / reach) * Math.min(1, 0.45 + (v1 - v) / 1.3);
  for (let i = 0; i < n; i++) {
    const [a, b] = [lerp(v0, v1, i / n), lerp(v0, v1, (i + 1) / n)],
      s = i % 2 ? 0.5 : 0;
    for (let j = -s; j < m; j++) {
      const k = 0.28 + 0.62 * F.rnd() ** 1.6,
        [x, y] = [Math.max(0, j), Math.min(m, j + 1)];
      F.q(at(x, a), at(y, a), at(y, b), at(x, b), wash(c, far(a) * k * 0.6), wash(c, far(b) * k));
    }
  }
}
// girders and pillars of concrete
function beams({ g, l, L, ctx, A, H, run, side, spotAt, stop, topAt, LEN }) {
  const C = L.body,
    D = L.deep,
    n = L.girders,
    paths = Array.from({ length: n }, (_, i) => lerp(H - 0.75, -H + 0.75, n > 1 ? i / (n - 1) : 0.5)),
    sec = [
      [H, KERB_UP],
      [H, -0.42],
      ...(n
        ? paths.flatMap((o) => [
            [o + 0.3, -0.58],
            [o + 0.24, -D],
            [o - 0.24, -D],
            [o - 0.3, -0.58],
          ])
        : [
            [H - 0.5, -D],
            [-H + 0.5, -D],
          ]),
      [-H, -0.42],
      [-H, KERB_UP],
    ];
  run(sec, [
    L.paint,
    ...(n ? paths.flatMap(() => [mul(C, 0.5), mul(C, 0.75), mul(C, 0.45), mul(C, 0.75)]) : [mul(C, 0.6), mul(C, 0.45)]),
    mul(C, 0.5),
    L.paint,
  ]);
  for (const s of [-1, 1]) {
    // the outermost girder is what one sees from the bank
    const F = side(s, H - 0.45),
      m = Math.round(LEN / 2);
    if (n) F.f(0, LEN, -D, -0.45, 0, C, mul(C, 1.1));
    if (L.wash)
      for (let i = 0; i < m; i++) {
        const c = mixT(...L.wash, 0.5 + 0.5 * Math.sin((l.s + (s > 0 ? i : m - i) * 2) * 0.045)),
          [a, b] = [(LEN * i) / m, (LEN * (i + 1)) / m];
        F.f(a, b, -D, -0.45, 0.02, wash(c, 0.8), wash(c, 0.36));
        F.f(a, b, -0.4, KERB_UP - 0.08, 0.47, wash(c, 0.42), wash(c, 0.16));
      }
    if (L.under) F.bx(0, LEN, -D - 0.07, -D + 0.01, -0.1, 0.05, wash(L.under, 1.6), 'lrk');
    if (L.dots)
      for (let i = 0; i < m; i++) {
        const u = (LEN * (i + 0.5)) / m,
          k = Math.floor((l.s + (s > 0 ? u : LEN - u)) / 14) % L.dots.length;
        F.bx(u - 0.24, u + 0.24, -0.72, -0.58, 0, 0.07, wash(L.dots[k], 2.6), 'k');
        F.f(u - 0.6, u + 0.6, -D, -0.74, 0.02, wash(L.dots[k], 0.1), wash(L.dots[k], 0.5));
      }
  }
  l.piers.forEach((d, i) => {
    const q = A.at(d),
      y0 = ctx.y(q.x, q.z),
      f = new Fr(g, q.x, y0, q.z, Math.atan2(q.tz, q.tx), ctx.rnd), // u: across the bridge
      h = topAt(q) - y0 - D,
      glow = L.glow?.[(i + Math.round(l.s / 14)) % L.glow.length],
      rows = [-1.6, 0.6, h * 0.4, h * 0.7, h],
      // a round pillar, at night in coloured light from its foot
      round = (u, r, top) => {
        const v = rows.map((k) => (k > 0.6 ? 0.6 + ((k - 0.6) * (top - 0.6)) / (h - 0.6) : k));
        f.lathe(
          u,
          0,
          v.map((k) => [r, k]),
          12,
          glow ? [0.9, 0.62, 0.36, 0.2].map((k) => wash(glow, k)) : [0.5, 0.62, 0.8, 0.95].map((k) => mul(C, k)),
        );
        const p = f.P(u, 0, 0);
        ctx.collide.post(p[0], p[2], r + 0.15, 'pier');
      };
    if (L.stand === 'hammer') {
      const r = 0.72 + H * 0.045,
        e = H - 0.95,
        foot = h - 1.75,
        head = [
          [-r, foot],
          [r, foot],
          [e, h - 0.5],
          [e, h],
          [-e, h],
          [-e, h - 0.5],
        ],
        t = mul(C, 0.85);
      round(0, r, foot);
      for (const w of [0.85, -0.85]) f.at(0, 0, 0, w > 0 ? 0 : PI).poly(head, 0.85, t);
      for (const [a, b, k] of [
        [head[5], head[0], 0.55],
        [head[0], head[1], 0.4],
        [head[1], head[2], 0.55],
        [head[2], head[3], 0.9],
        [head[4], head[5], 0.9],
      ])
        f.q([...a, 0.85], [...a, -0.85], [...b, -0.85], [...b, 0.85], glow ? wash(glow, k * 0.3) : mul(C, k));
    } else if (L.stand === 'pair')
      for (const u of [-H * 0.45, H * 0.45]) {
        round(u, 0.95, h - 0.9);
        f.bx(u - 1.9, u + 1.9, h - 0.9, h, -0.95, 0.95, mul(C, 0.85), '');
      }
    else if (L.stand === 'row') {
      for (const u of [-H * 0.62, 0, H * 0.62]) round(u, 0.62, h - 0.85);
      f.bx(-H + 0.8, H - 0.8, h - 0.85, h, -0.65, 0.65, mul(C, 0.85), '');
    } else {
      f.bx(-H + 0.35, H - 0.35, -1.6, h, -0.3, 0.3, mul(C, 0.55), 'tb', mul(C, 0.85));
      for (const s of [-1, 1]) stop([d + s * 0.35, -H + 0.35], [d + s * 0.35, H - 0.35]);
    }
  });
}
// vaults of stone: the bays from pillar to pillar, with everything that hangs on their faces
function vaults({ l, L, ctx, side, fine, u: along, low, stop, H, LEN }) {
  const a = L.arches,
    off = H - a.face,
    S = L.gold ? BASALT : [0.2, 0.17, 0.13],
    top = -0.3,
    arch = (F, [d0, d1]) => {
      const len = d1 - d0,
        tower = len < 14, // the narrow one, between two towers
        hw = (len - (tower ? 4.6 : a.pier)) / 2,
        at = [0.1, 0.35, 0.65, 0.9].flatMap((k) => [-off, off].map((o) => low(lerp(d0, d1, k), o))),
        q = { u: along(F.s, (d0 + d1) / 2), hw, k: tower ? 'p' : 's', fl: a.fl, s: Math.min(...at) - 0.4 };
      q.sp = a.crown - rise(q);
      return q;
    };
  for (const s of [-1, 1]) {
    const F = side(s, off),
      X = fine(s, off);
    for (const bay of l.bays) {
      const q = arch(F, bay),
        [u0, u1] = [along(s, bay[0]), along(s, bay[1])].sort((x, y) => x - y);
      F.wall(u0, u1, q.s, top, { op: [q], t: S, course: 0.52, block: 1.5 });
      F.band(q, a.ring, 0, 0.07, a.ringed, L.gold ? mul(a.ringed, 0.8) : a.ringed, 9);
      if (a.rosettes && q.k === 's')
        for (const e of [-1, 1]) {
          const u = q.u + e * (q.hw - 1.1);
          eye(F, u, -2.15, 0.62, 0.86, [0.26, 0.235, 0.2], [0.17, 0.15, 0.13]);
          for (let k = 0; k < 6; k++) {
            const t = (k / 6) * 2 * PI + 0.5,
              p = (r, b, w) => [u + Math.cos(t + b) * r, -2.15 + Math.sin(t + b) * r, w];
            X.q(p(0.1, 0, 0.09), p(0.36, -0.36, 0.07), p(0.55, 0, 0.12), p(0.36, 0.36, 0.07), [0.3, 0.27, 0.23]);
          }
        }
    }
    l.piers.forEach((d, i) => {
      const u = along(s, d),
        glow = L.glow?.[(i + Math.round(l.s / 9) + (s > 0 ? 0 : 1)) % L.glow.length],
        deep = Math.min(low(d - 1, s * off), low(d + 1, s * off)) - 0.4,
        near = l.bays.filter((b) => Math.abs(b[0] - d) < 0.2 || Math.abs(b[1] - d) < 0.2);
      // what falls on the bank in front of it
      if (L.gold) ctx.light(...F.P(u, deep + 1.6, 3.4), glow.map((v) => v * 62), 13); // prettier-ignore
      if (L.gold && near.some((b) => b[1] - b[0] < 14)) {
        // a round tower, up to the parapet
        const m = 8;
        downlit(F, (j, v) => [u + 2.35 * Math.sin((j / m - 0.5) * PI), v, 0.2 + 2.35 * Math.cos((j / m - 0.5) * PI)], m, deep, -1.05, glow); // prettier-ignore
        F.lathe(
          u,
          0.2,
          [
            [2.35, -1.05],
            [2.65, -0.85],
            [2.65, -0.55],
            [2.4, -0.45],
            [2.4, 1.02],
            [2.6, 1.02],
            [2.6, 1.24],
            [0.02, 1.24],
          ],
          16,
          [mul(TRIM, 0.6), mul(TRIM, 0.5), mul(TRIM, 0.6), BASALT, mul(TRIM, 0.5), mul(TRIM, 0.6), mul(TRIM, 0.4)],
          false,
          0,
          -PI / 2,
          PI / 2,
        );
        F.lathe(u, 0.2, [[2.68, -0.72], [2.68, -0.6]], 16, lit(3.4, 1.75, 0.5), false, 0, -PI / 2, PI / 2); // prettier-ignore
      } else if (L.gold) {
        // a flat pillar on the wall
        downlit(F, (j, v) => [u - 1.1 + 1.1 * j, v, 0.6], 2, deep, -1.05, glow);
        F.bx(u - 1.1, u + 1.1, deep, -1.05, 0, 0.59, mul(S, 0.9), 'fkb');
        F.bx(u - 1.25, u + 1.25, -1.05, 1.24, -0.45, 0.72, mul(BASALT, 1.15), 'b');
        F.bx(u - 1.32, u + 1.32, 1.12, 1.3, -0.5, 0.78, mul(TRIM, 0.6), '');
      } else {
        const v = a.crown - ((14.2 - a.pier) / 2) * a.fl,
          w = a.pier / 2;
        F.bx(u - w - 0.12, u + w + 0.12, v - 0.4, v, -0.2, 0.62, a.ringed, '');
        F.wall(u - w, u + w, deep, v - 0.4, { w: 0.5, t: mul(S, 0.85), course: 0.42, block: 0.9 });
        F.bx(u - w, u + w, deep, v - 0.4, 0, 0.49, mul(S, 0.7), 'fkbt');
        eye(F, u, v + 1.35, 0.62, 0.9, a.ringed, DARK);
      }
    });
  }
  // the undersides, from one face to the other, in the light of lamps on the pillars
  const F = side(1, off),
    W = 2 * off;
  for (const bay of l.bays) {
    const q = arch(F, bay),
      off1 = L.gold && q.k === 's' && Math.round((l.s + bay[0]) / 9) % 4 === 1, // in every photo the lamps of some arches are out
      c = q.k === 'p' ? [1.35, 0.9, 2.3] : a.bore,
      p = arc(q, 0, 9),
      jamb = (e) => [
        [q.u + e * q.hw, q.s],
        [q.u + e * q.hw, lerp(q.s, q.sp, 0.5)],
      ],
      line = [...jamb(-1), ...p, ...jamb(1).reverse()],
      light = (v, mid) => (mid ? 0.16 : 0.44) * Math.max(0.3, 1 - Math.abs(v - q.sp - 0.6) / 7);
    for (let i = 0; i + 1 < line.length; i++)
      for (const [w0, w1, mid] of [
        [0, 1.6, 0],
        [1.6, W - 1.6, 1],
        [W - 1.6, W, 0],
      ])
        F.q(
          [...line[i + 1], -w0],
          [...line[i], -w0],
          [...line[i], -w1],
          [...line[i + 1], -w1],
          wash(c, light(line[i][1], mid) * (i % 2 ? 0.94 : 1.04) * (off1 ? 0.08 : L.gold ? 0.62 : 1)),
        );
  }
  // pillars that one can run into
  for (const d of l.piers) {
    const w = a.pier / 2;
    for (const e of [-1, 1]) {
      stop([d + e * w, -off - 0.5], [d + e * w, off + 0.5]);
      stop([d - w, e * (off + 0.5)], [d + w, e * (off + 0.5)]);
    }
  }
}
// a round stone ring with a hollow
function eye(F, u, v, r0, r1, t, hole, n = 14) {
  const at = (r, i, w) => [u + Math.cos((i / n) * 2 * PI) * r, v + Math.sin((i / n) * 2 * PI) * r, w];
  for (let i = 0; i < n; i++) {
    F.q(at(r0, i, 0.09), at(r1, i, 0.09), at(r1, i + 1, 0.09), at(r0, i + 1, 0.09), mul(t, i % 2 ? 1 : 0.88));
    F.q(at(r1, i, 0.09), at(r1, i, 0), at(r1, i + 1, 0), at(r1, i + 1, 0.09), mul(t, 0.7));
    F.tri([u, v, 0.03], at(r0, i, 0.03), at(r0, i + 1, 0.03), hole);
  }
}
// the black steel that carries the footpaths of Lakdi Pul, and the coloured lamps behind it
function truss({ g, l, L, D, ctx, side, fine, run, low, u: along, H, LEN }, s) {
  const o = H - 0.2,
    F = side(s, o),
    E = new Bent(ctx.show ?? g, D, s, o, s > 0 ? 0 : LEN, ctx.rnd),
    X = fine(s, o),
    IRON = [0.028, 0.029, 0.033],
    n = Math.max(2, Math.round(LEN / 1.25)),
    [v0, v1] = [-1.62, -0.5],
    back = L.arches.face - 0.2; // to the stone
  run(
    [
      [s * H, KERB_UP],
      [s * H, -0.22],
      [s * (H - L.arches.face - 0.1), -0.3],
    ],
    [L.paint, mul(L.body, 0.45)],
  );
  F.bx(0, LEN, v1, v1 + 0.13, -0.07, 0.07, IRON, 'lr');
  F.bx(0, LEN, v0, v0 + 0.13, -0.07, 0.07, IRON, 'lr');
  for (let i = 0; i < n; i++) {
    const [a, b] = [(LEN * i) / n, (LEN * (i + 1)) / n],
      m = (a + b) / 2,
      far = ((l.s + (s > 0 ? m : LEN - m)) / 90) % 2,
      at = far > 1 ? 2 - far : far;
    F.bar([a, v0 + 0.13], [m, v1], 0.085, -0.03, 0.03, IRON, false);
    F.bar([m, v1], [b, v0 + 0.13], 0.085, -0.03, 0.03, IRON, false);
    if (i % 2) X.bx(m - 0.04, m + 0.04, v1 - 0.03, v1 + 0.05, -back, 0, IRON, 'b');
    // a lamp on the stone behind, and the fan of light above and below it
    const k = 0.8 + 0.4 * F.rnd();
    E.f(m - 0.09, m + 0.09, -0.62, -0.5, -back + 0.12, play(5, 1, at));
    E.q([m - 0.5, -1.55, 0.04 - back], [m + 0.5, -1.55, 0.04 - back], [m + 0.14, -0.62, 0.04 - back], [m - 0.14, -0.62, 0.04 - back], play(0.2 * k, 1, at), play(1.9 * k, 1, at)); // prettier-ignore
  }
  // sloping struts from the pillars
  for (const d of l.piers) {
    const u = along(s, d);
    for (const e of [-0.75, 0.75])
      F.tube(
        [
          [u + e * 0.4, -3.6, -back, 0.09],
          [u + e, v0 + 0.06, 0, 0.09],
        ],
        4,
        IRON,
      );
    F.bx(u - 0.11, u + 0.11, -3.7, v1, -back - 0.02, -back + 0.16, IRON, 'kb');
  }
}
// Where a bridge still stands on earth: walls of stone on both sides, and the end of the earth under its first span
function abutments({ l, L, ctx, side, u: along, low, stop, H, LEN, spotAt, g, A, topAt }) {
  const a = L.arches,
    off = H - (a?.face ?? 0),
    t = L.gold ? BASALT : [0.2, 0.175, 0.145],
    first = l.bays[0]?.[0] ?? LEN,
    last = l.bays.at(-1)?.[1] ?? LEN,
    fit = (v) => Math.max(0, Math.min(LEN, v)),
    solid = a
      ? [
          [0, first],
          [last, LEN],
        ]
      : [
          [0, fit(l.ends[0])],
          [fit(l.ends[1]), LEN],
        ],
    shut = [
      [0, Math.max(fit(l.open[0]), a && l.foot ? first : 0)],
      [Math.min(fit(l.open[1]), a && l.end ? last : LEN), LEN],
    ];
  for (const [i, [d0, d1]] of solid.entries()) {
    if (d1 - d0 < 0.3) continue;
    const n = Math.max(1, Math.round((d1 - d0) / 4));
    for (const s of [-1, 1])
      for (let k = 0; k < n; k++) {
        const [b, c] = [lerp(d0, d1, k / n), lerp(d0, d1, (k + 1) / n)],
          deep = Math.min(low(b, s * off), low(c, s * off)) - 0.4,
          [u0, u1] = [along(s, b), along(s, c)].sort((x, y) => x - y);
        if (deep < -0.45)
          side(s, off).wall(u0, u1, -0.3 - 0.46 * Math.ceil((-0.3 - deep) / 0.46), -0.3, {
            t,
            course: 0.46,
            block: 1.35,
          });
        if (a) stop([b, s * off], [c, s * off]);
      }
    if (a) continue;
    const d = i ? d0 : d1;
    if (d <= 0 || d >= LEN) continue;
    const q = A.at(d),
      y = ctx.y(q.x, q.z),
      f = new Fr(g, q.x, topAt(q), q.z, Math.atan2(q.tz, q.tx) + (i ? PI : 0), ctx.rnd);
    f.wall(-H + 0.1, H - 0.1, y - topAt(q) - 1.4, -0.4, { t, course: 0.46, block: 1.35 });
  }
  for (const [i, [d0, d1]] of shut.entries()) {
    if (d1 - d0 < 0.3) continue;
    const n = Math.max(1, Math.round((d1 - d0) / 4));
    if (!a)
      for (const s of [-1, 1])
        for (let k = 0; k < n; k++) stop([lerp(d0, d1, k / n), s * H], [lerp(d0, d1, (k + 1) / n), s * H]);
    const d = i ? d0 : d1;
    if (d > 0 && d < LEN) stop([d, -H], [d, H]);
  }
}
function lamps({ g, l, L, ctx, A, H, IN, LEN, topAt }) {
  const [pitch, kind] = L.lamps;
  for (let i = Math.ceil((l.s - pitch / 2) / pitch); ; i++) {
    const d = pitch * (i + 0.5) - l.s;
    if (d >= LEN) break;
    const q = A.at(d),
      at = (o) => [q.x - q.tz * o, topAt(q, o), q.z + q.tx * o];
    if (kind === 'lantern') {
      for (const s of [-1, 1]) {
        const f = new Fr(g, ...at(s * (H - 0.22)), Math.atan2(q.tx * s, -q.tz * s), ctx.rnd);
        f.lathe(0, 0, [[0.16, 1.2], [0.16, 1.36], [0.07, 1.42], [0.05, 3.5], [0.13, 3.56]], 6, BLACK); // prettier-ignore
        f.lathe(0, 0, [[0.12, 3.56], [0.21, 3.95]], 6, lit(8, 6.4, 4.2)); // prettier-ignore
        f.lathe(0, 0, [[0.27, 3.95], [0.05, 4.2], [0.02, 4.34]], 6, BLACK); // prettier-ignore
        ctx.light(...f.P(0, 3.7, -0.8), [230, 170, 100], 17);
      }
      continue;
    }
    const both = kind === 'both' && l.mid,
      s = kind === 'left' ? -1 : i % 2 ? 1 : -1,
      p = at(both ? 0 : s * (IN - 0.28)),
      arm = (e) => ctx.lamp(p[0], p[1] + KERB_UP, p[2], q.tz * e, -q.tx * e, both ? 1.7 : 1.5, both ? 8.4 : 7.4);
    if (both) arm(-1);
    arm(both ? 1 : s);
    ctx.collide.post(p[0], p[2], 0.2, 'rail');
  }
}
// The name at the foot, on the left of those who arrive, and across from it what else there is to say. e: -1 where the line begins, 1 where it ends
function names({ g, l, L, ctx, A, H, LEN }, e) {
  const q = A.at(e < 0 ? 0 : LEN),
    at = (o, d) => {
      const x = q.x - q.tz * o + q.tx * d,
        z = q.z + q.tx * o + q.tz * d;
      return new Fr(g, x, ctx.y(x, z) + KERB_UP, z, Math.atan2(q.tz * e, q.tx * e), ctx.rnd);
    },
    F = at(e * (H + (L.arches ? 1.15 : 1.5)), -e * 1.2),
    key = `pul_${l.look}`,
    legs = (f, w) => {
      for (const u of [-w, w]) postAt(f, ctx, u, 0, 0.16);
    };
  if (L.arches) {
    // a stone with a marble plate
    F.poly(
      [
        [-1.05, -0.2],
        [1.05, -0.2],
        [1.12, 1.75],
        [0, 2.05],
        [-1.12, 1.75],
      ],
      0.2,
      [0.52, 0.45, 0.3],
    );
    F.at(0, 0, 0, PI).poly([[-1.05, -0.2], [1.05, -0.2], [1.12, 1.75], [0, 2.05], [-1.12, 1.75]], 0.2, [0.4, 0.35, 0.24]); // prettier-ignore
    for (const s of [-1, 1]) F.q([s * 1.05, -0.2, 0.2], [s * 1.05, -0.2, -0.2], [s * 1.12, 1.75, -0.2], [s * 1.12, 1.75, 0.2], [0.42, 0.37, 0.25]); // prettier-ignore
    for (const s of [-1, 1]) F.q([s * 1.12, 1.75, 0.2], [s * 1.12, 1.75, -0.2], [0, 2.05, -0.2], [0, 2.05, 0.2], [0.55, 0.48, 0.33]); // prettier-ignore
    F.bx(-0.92, 0.92, 0.35, 1.6, 0.2, 0.24, [0.16, 0.02, 0.025], 'kb');
    F.f(-0.82, 0.82, 0.44, 1.51, 0.25, lit(0.62, 0.58, 0.5));
    F.txt(key, 0, 1.12, 0.27, 0.27, BLACK, { fit: 1.5 });
    F.txt(`${key}2`, 0, 0.78, 0.27, 0.17, BLACK, { fit: 1.45 });
    wallOf(F, ctx, -1.05, 0.2, 1.05, 0.2);
    wallOf(F, ctx, -1.05, -0.2, 1.05, -0.2);
  } else {
    // black with yellow letters in a rusty frame
    for (const s of [-1, 1]) F.bx(s * 1.3 - 0.045, s * 1.3 + 0.045, -0.2, 2.1, -0.045, 0.045, RUSTY, 'b');
    F.bx(-1.3, 1.3, 1.2, 2.05, -0.03, 0.03, RUSTY, '');
    F.f(-1.22, 1.22, 1.28, 1.97, 0.035, [0.012, 0.013, 0.02]);
    F.txt(key, 0, 1.53, 0.045, 0.42, lit(1.5, 1, 0.12), { fit: 2.25 });
    legs(F, 1.3);
  }
  // a notice of the kind that this city is known for
  if (!letters(`${key}n1`)) return;
  const N = at(-e * (H + 1.3), -e * 1.2);
  for (const s of [-1, 1]) N.bx(s * 0.85 - 0.035, s * 0.85 + 0.035, -0.2, 1.95, -0.035, 0.035, [0.05, 0.12, 0.3], 'b');
  N.bx(-0.95, 0.95, 1.05, 1.95, -0.025, 0.025, [0.05, 0.12, 0.3], '');
  N.f(-0.9, 0.9, 1.1, 1.9, 0.03, lit(0.95, 0.72, 0.1));
  N.txt(`${key}n1`, 0, 1.59, 0.04, 0.24, BLACK, { fit: 1.65 });
  N.txt(`${key}n2`, 0, 1.24, 0.04, 0.24, BLACK, { fit: 1.65 });
  legs(N, 0.85);
}

// ===== the footbridge by Sambhaji Udyan station, shaped like a tanpura: a leaning mast with strings, and a gourd of steel hoops round its foot =====
// l.p: its middle line from the Peth side, l.half: half its width, l.up: height of the deck over the river, l.at: metres along where the mast stands, l.piers: its other pillars
function tanpura(g, l, ctx) {
  const line = along(pairs(l.p)),
    n = Math.round(line.L / 4),
    P = range(n + 1, (i) => line.at((line.L * i) / n)),
    foot = (q) => ctx.y(q.x, q.z) + 0.16,
    ease = (t) => {
      t = Math.max(0, Math.min(1, t));
      return t * t * (3 - 2 * t);
    },
    top = P.map((_, i) => {
      const d = (line.L * i) / n;
      return d < line.L / 2 ? lerp(foot(P[0]), l.up, ease(d / 32)) : lerp(foot(P[n]), l.up, ease((line.L - d) / 28));
    }),
    H = l.half,
    D = onDeck(g, { ...l, p: P.flatMap((q) => [q.x, q.z]), top, n }, ctx),
    { A, run, topAt, spot } = D,
    side = (s, off, d = s > 0 ? 0 : A.L) => new Bent(g, D, s, off, d, ctx.rnd),
    CON = [0.46, 0.45, 0.42],
    STRING = [0.5, 0.3, 0.17], // copper, with only a hint of the colour
    // One colour at a time for mast, hoops and the edge of the deck. It starts at the mast and runs outwards
    E = ctx.show ?? g,
    from = (d) => 0.1 + Math.abs(d - l.at) / 150,
    // a cross-section along the deck in that light
    glowRun = (sec, k) => {
      for (let i = 0; i < n; i++)
        for (let j = 0; j + 1 < sec.length; j++) {
          const [a, b] = [i, i + 1].map((q) => play(k[j], 0, from((A.L * q) / n)));
          world(E, ctx).q(spot(i, ...sec[j]), spot(i, ...sec[j + 1]), spot(i + 1, ...sec[j + 1]), spot(i + 1, ...sec[j]), a, b); // prettier-ignore
        }
    };
  // the deck: tiles with a yellow line to follow, a smooth edge in blue light
  const m = Math.round(A.L / 1.2);
  for (const s of [-1, 1]) {
    const F = side(s, 0);
    for (let i = 0; i < m; i++) {
      const [a, b] = [(A.L * i) / m, (A.L * (i + 1)) / m];
      for (const [w0, w1, k] of [
        [0.2, H / 2, 0],
        [H / 2, H - 0.12, 1],
      ])
        F.q([a, 0, w1], [b, 0, w1], [b, 0, w0], [a, 0, w0], mul((i + k) % 2 ? [0.2, 0.085, 0.055] : [0.27, 0.22, 0.17], 0.85 + 0.3 * ctx.rnd())); // prettier-ignore
      F.q([a, 0, 0.2], [b, 0, 0.2], [b, 0, 0], [a, 0, 0], mul([0.55, 0.36, 0.05], 0.85 + 0.2 * ctx.rnd()));
    }
  }
  run(
    [
      [H - 0.12, 0],
      [H, 0.1],
      [H + 0.3, -0.2],
      [H + 0.1, -0.62],
      [H - 1.6, -0.95],
      [-H + 1.6, -0.95],
      [-H - 0.1, -0.62],
      [-H - 0.3, -0.2],
      [-H, 0.1],
      [-H + 0.12, 0],
    ],
    [CON, ...range(3, () => mul(CON, 0.4)), mul(CON, 0.4), ...range(3, () => mul(CON, 0.4)), CON],
  );
  for (const s of [-1, 1]) glowRun([[s * (H + 0.02), 0.11], [s * (H + 0.32), -0.2], [s * (H + 0.12), -0.64], [s * (H - 1.6), -0.97]], [1.3, 0.95, 0.28]); // prettier-ignore
  for (const s of [-1, 1]) {
    const F = side(s, H - 0.05),
      k = Math.round(A.L / 1.9);
    glowRun([[s * (H + 0.34), -0.24], [s * (H + 0.34), -0.16]], [4.6]); // prettier-ignore
    // silver railing
    for (const v of [0.35, 0.6, 0.85, 1.14])
      run(
        [
          [s * (H - 0.05) - 0.022, v],
          [s * (H - 0.05), v + 0.03],
          [s * (H - 0.05) + 0.022, v],
        ],
        [0.5, 0.51, 0.53],
      );
    for (let i = 0; i <= k; i++) {
      const u = (A.L * i) / k;
      F.bx(u - 0.025, u + 0.025, 0, 1.16, -0.03, 0.03, [0.42, 0.43, 0.45], 'tb');
    }
    // slim black posts with a tube of light
    for (let d = s > 0 ? 6 : 10; d < A.L - 3; d += 8) {
      const q = A.at(d),
        o = s * (H - 0.3),
        f = new Fr(g, q.x - q.tz * o, topAt(q), q.z + q.tx * o, 0, ctx.rnd);
      f.lathe(0, 0, [[0.05, 0], [0.045, 1.5]], 5, BLACK); // prettier-ignore
      f.lathe(0, 0, [[0.055, 1.5], [0.055, 2.75], [0.01, 2.78]], 6, lit(9, 6.6, 3.7)); // prettier-ignore
      if (Math.round(d / 8) % 3 === 1) ctx.light(...f.P(0, 2.2, 0), [240, 165, 90], 15);
    }
  }
  // the mast stands with one leg on each side of the deck and leans back to the Peths
  const q = A.at(l.at),
    F = new Fr(g, q.x, topAt(q), q.z, Math.atan2(q.tz, q.tx), ctx.rnd), // u: across, w: along the line
    Q = new Fr(E, q.x, topAt(q), q.z, Math.atan2(q.tz, q.tx), ctx.rnd),
    G = ctx.y(q.x, q.z) - F.o[1] - 0.8,
    lean = (v) => -0.364 * v,
    JOIN = 16,
    TOP = l.top ?? 38,
    beam = (a, b, t, t2) => {
      const c = ([u, v, w, x, y]) => [
          [u - x, v, w + y],
          [u + x, v, w + y],
          [u + x, v, w - y],
          [u - x, v, w - y],
        ],
        [p, r] = [c(a), c(b)];
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4,
          k = [1, 0.62, 0.85, 0.62][i];
        Q.q(p[i], p[j], r[j], r[i], play(2.3 * t * k, 0, a[1] / 60), play(2.3 * t2 * k, 0, b[1] / 60));
      }
    },
    glowing = (v) => 0.42 + 0.5 * Math.exp(-Math.max(0, v) / 9);
  for (const s of [-1, 1]) {
    const at = (v) => {
      const k = (v - G) / (JOIN - G);
      return [s * lerp(H + 2.1, 0.62, k), v, lean(v), lerp(0.85, 0.62, k), lerp(1.35, 1.1, k)];
    };
    const v = [G, 0, 4, 8, 12, JOIN];
    for (let i = 0; i + 1 < v.length; i++) beam(at(v[i]), at(v[i + 1]), i ? glowing(v[i]) : 0.3, glowing(v[i + 1]));
    const p = F.P(s * (H + 1.9), 0, lean(G));
    ctx.collide.post(p[0], p[2], 1.5, 'pier');
  }
  for (let i = 0; i < 6; i++) {
    const at = (k) => [
        0,
        lerp(JOIN - 1.5, TOP, k),
        lean(lerp(JOIN - 1.5, TOP, k)),
        lerp(1.24, 0.8, k),
        lerp(1.12, 0.78, k),
      ],
      [a, b] = [at(i / 6), at((i + 1) / 6)];
    beam(a, b, glowing(a[1]), glowing(b[1]));
    // the dark slots in which the strings end
    if (i) for (const e of [-1, 1]) F.bx(-0.42, 0.42, a[1] - 0.14, a[1] + 0.14, a[2] + e * (a[4] + 0.02) - 0.02, a[2] + e * (a[4] + 0.02) + 0.02, DARK, ''); // prettier-ignore
  }
  F.bx(-0.8, 0.8, TOP, TOP + 0.05, lean(TOP) - 0.78, lean(TOP) + 0.78, mul(CON, 0.6), 'b');
  for (const [u, w] of [[-0.75, -0.7], [0.75, -0.7], [-0.75, 0.7], [0.75, 0.7]]) Q.bx(u - 0.03, u + 0.03, TOP, TOP + 1.1, lean(TOP) + w - 0.03, lean(TOP) + w + 0.03, play(1.1, 0, 0.6), 'b'); // prettier-ignore
  for (const v of [0.6, 1.1]) for (const w of [-0.7, 0.7]) Q.bx(-0.78, 0.78, TOP + v - 0.03, TOP + v + 0.03, lean(TOP) + w - 0.03, lean(TOP) + w + 0.03, play(1.1, 0, 0.6), ''); // prettier-ignore
  F.spark(0, TOP + 1.5, lean(TOP), 0.14, lit(12, 0.6, 0.3));
  // strings: seven on each side to the station, three back
  for (const s of [-1, 1])
    for (const [count, dir, first, step] of [
      [7, 1, 17, 9.6],
      [3, -1, 16, 11],
    ])
      for (let i = 0; i < count; i++) {
        const d = l.at + dir * (first + step * i),
          [x, y, z] = ((e) => [e.x - e.tz * s * (H + 0.05), topAt(e) + 0.05, e.z + e.tx * s * (H + 0.05)])(A.at(d)),
          v = lerp(20.5, TOP - 1.4, count > 3 ? i / 6 : (i + 1.5) / 3.6),
          a = F.P(s * 0.45, v, lean(v) + dir * 0.9),
          at = (k) => [lerp(x, a[0], k), lerp(y, a[1], k), lerp(z, a[2], k)],
          k = 3.4 / Math.hypot(a[0] - x, a[1] - y, a[2] - z);
        world(E, ctx).tube([[...at(0), 0.15], [...at(k), 0.12]], 6, play(1.9, 0, from(d))); // prettier-ignore
        D.W.tube([[...at(k), 0.05], [...at(0.5), 0.05]], 4, wash(STRING, 0.5)); // prettier-ignore
        D.W.tube([[...at(0.5), 0.05], [...at(1), 0.05]], 4, wash(STRING, 0.8)); // prettier-ignore
      }
  // the gourd
  const HOOPS = 6,
    M = 24,
    hoop = (j) => {
      const e = (j - (HOOPS - 1) / 2) / (HOOPS / 2), // -1 to 1
        W = 9.2 * Math.sqrt(1 - 0.62 * e * e),
        T = 14.6 - 2.6 * Math.abs(e),
        B = 3.9 * Math.sqrt(1 - 0.55 * e * e),
        w0 = e * 7.2;
      return range(M + 1, (i) => {
        const t = (i / M) * 2 * PI,
          c = Math.cos(t),
          up = Math.max(0, c),
          v = c > 0 ? T * c ** 1.25 : B * c;
        return [
          W * Math.sin(t) * (1 - 0.3 * up * up),
          v,
          lerp(w0 + lean(2), lean(T) * 0.96, (Math.max(0, v) / T) ** 1.4),
        ];
      });
    },
    all = range(HOOPS, hoop);
  all.forEach((p, j) => {
    Q.tube(p.map((q) => [...q, 0.17]), 5, play(0.95, 0, 0.1 + j / 40)); // prettier-ignore
    Q.tube(p.map(([u, v, w]) => [u * 1.018, v * 1.018, w + 0.2, 0.05]), 3, play(5.2, 0, 0.1 + j / 40)); // prettier-ignore
    if (j + 1 === HOOPS) return;
    const r = all[j + 1];
    for (let i = 1; i < M; i++) Q.tube([[...p[i], 0.06], [...r[i % 2 ? i + 1 : i], 0.06]], 3, play(0.45, 0, 0.1 + j / 40)); // prettier-ignore
  });
  // the light on the ground cannot change its colour, so it is what all of them have in common
  for (const w of [9, -9]) ctx.light(...F.P(0, 5, w), [92, 70, 120], 30);
  // its other pillars, and what keeps cars out where it comes down
  for (const d of l.piers) {
    const e = A.at(d),
      y = ctx.y(e.x, e.z),
      f = new Fr(g, e.x, y, e.z, Math.atan2(e.tz, e.tx), ctx.rnd),
      h = topAt(e) - y - 0.95;
    if (h < 0.8) continue;
    f.bx(-1.9, 1.9, h - 0.55, h, -0.55, 0.55, mul(CON, 0.8), '');
    new Fr(E, e.x, y, e.z, Math.atan2(e.tz, e.tx), ctx.rnd).lathe(0, 0, [[0.7, -1.6], [0.7, 0.8], [0.66, h - 0.55]], 12, [play(1.15, 0, from(d)), play(0.55, 0, from(d))]); // prettier-ignore
    ctx.collide.post(e.x, e.z, 0.9, 'pier');
  }
  for (let i = 0; i < n; i++)
    for (const s of [-1, 1]) {
      const [a, b] = [spot(i, s * (H + 0.1)), spot(i + 1, s * (H + 0.1))],
        high = Math.min(a[1] - ctx.y(a[0], a[2]), b[1] - ctx.y(b[0], b[2]));
      if (high > 3.2) continue;
      ctx.collide.segment(a[0], a[2], b[0], b[2], 'wall');
      if (high > 0.2) D.W.q([a[0], ctx.y(a[0], a[2]) - 0.3, a[2]], [b[0], ctx.y(b[0], b[2]) - 0.3, b[2]], [b[0], b[1] - 0.4, b[2]], [a[0], a[1] - 0.4, a[2]], mul(BASALT, 1.2), mul(BASALT, 1.6)); // prettier-ignore
    }
  for (const i of [0, n]) {
    for (const o of [-2.4, -0.8, 0.8, 2.4]) {
      const [x, y, z] = spot(i, o);
      new Fr(g, x, y, z, 0, ctx.rnd).lathe(0, 0, [[0.09, -0.3], [0.09, 0.75], [0.02, 0.82]], 7, [0.5, 0.51, 0.53]); // prettier-ignore
    }
    const [a, b] = [spot(i, -H), spot(i, H)];
    ctx.collide.segment(a[0], a[2], b[0], b[2], 'wall');
  }
  // people who came to look at it, most of them by the railing
  for (let i = 0; i < 18; i++) {
    const d = 24 + ((A.L - 48) * (i + 0.7 * ctx.rnd())) / 18,
      s = ctx.rnd() < 0.5 ? -1 : 1,
      e = A.at(d),
      by = ctx.rnd() < 0.65,
      o = s * (by ? H - 0.42 : ctx.rnd() * (H - 1)),
      out = Math.atan2(e.tx * s, -e.tz * s);
    ctx.prop(`person${1 + Math.floor(ctx.rnd() * 5)}`, e.x - e.tz * o, e.z + e.tx * o, by ? out : Math.atan2(e.tz * s, e.tx * s), 1, ctx.rnd(), topAt(e) + 0.02); // prettier-ignore
  }
}
