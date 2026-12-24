// ===== stations with a face of their own: the film strip at Nal Stop, the copper and silver shell at Garware College, the blue pieces at Paud Phata, the openings at Vanaz and Anand Nagar =====
// Each skin draws one long side of stationPlain (h.js), from the foot of the concourse to the roof: f is its frame, s the side, X half its length.
// pictures on a wavy wall: at(u, v, out) is a point of the wall, everything drawn is one flat colour
const onWall = (f, at, out, t) => {
  const P = ([u, v]) => at(u, v, out),
    d = {
      tone: (c) => onWall(f, at, out + 0.03, c), // the next layer, a little nearer
      shape(p) {
        const s = tess([p]);
        for (let i = 0; i < s.i.length; i += 3) f.tri(P(s.p[s.i[i]]), P(s.p[s.i[i + 1]]), P(s.p[s.i[i + 2]]), t);
        return d;
      },
      // a stroke through [u, v, width] points
      line(p, w) {
        const n = p.map((q, i) => {
            const a = p[Math.max(0, i - 1)],
              b = p[Math.min(p.length - 1, i + 1)],
              L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
            return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
          }),
          e = (i, k) => {
            const h = ((p[i][2] ?? w) / 2) * k;
            return [p[i][0] + n[i][0] * h, p[i][1] + n[i][1] * h];
          };
        for (let i = 0; i + 1 < p.length; i++) f.q(P(e(i, -1)), P(e(i + 1, -1)), P(e(i + 1, 1)), P(e(i, 1)), t);
        return d;
      },
      oval: (u, v, a, b = a, tilt = 0, n = 14) =>
        d.shape(
          range(n, (i) => {
            const c = Math.cos((i / n) * 2 * PI) * a,
              s = Math.sin((i / n) * 2 * PI) * b;
            return [u + c * Math.cos(tilt) - s * Math.sin(tilt), v + c * Math.sin(tilt) + s * Math.cos(tilt)];
          }),
        ),
      ring: (u, v, r, w, n = 18) =>
        d.line(
          range(n + 1, (i) => [u + Math.cos((i / n) * 2 * PI) * r, v + Math.sin((i / n) * 2 * PI) * r]),
          w,
        ),
      note(u, v, k = 1, pair = 0) {
        const one = (x) =>
          d.oval(x, v, 0.3 * k, 0.21 * k, 0.5, 8).line(
            [
              [x + 0.26 * k, v],
              [x + 0.26 * k, v + 1.5 * k],
            ],
            0.09 * k,
          );
        one(u);
        if (pair) {
          one(u + 0.95 * k);
          return d.line(
            [
              [u + 0.22 * k, v + 1.45 * k],
              [u + 1.25 * k, v + 1.45 * k],
            ],
            0.24 * k,
          );
        }
        return d.line([
          [u + 0.26 * k, v + 1.5 * k, 0.2 * k],
          [u + 0.62 * k, v + 1.05 * k, 0.16 * k],
          [u + 0.55 * k, v + 0.7 * k, 0.05 * k],
        ]);
      },
    };
  return d;
};
// the five pictures, each round the middle of its frame, about 20 m wide and 9 m high. D: dark, L: the light of the panel
const FILM = {
  // Ganpati dancing in a ring of flames
  dance(D, L) {
    D.ring(0, 0, 4.05, 0.42, 30);
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * 2 * PI,
        p = (r, b) => [Math.cos(a + b) * r, Math.sin(a + b) * r];
      D.shape([p(4.2, -0.085), p(4.42, -0.06), p(4.85, 0.05), p(4.42, 0.07), p(4.2, 0.085)]);
    }
    // legs: one carries him, the other swings out
    D.line([
      [0.35, -0.6, 1.0],
      [0.95, -1.5, 0.75],
      [0.62, -2.4, 0.5],
      [0.5, -3.15, 0.34],
    ]).line([
      [0.3, -3.2, 0.26],
      [1.2, -3.3, 0.2],
    ]);
    D.line([
      [-0.3, -0.7, 1.0],
      [-1.5, -0.95, 0.75],
      [-2.1, -1.75, 0.45],
      [-2.75, -2.35, 0.3],
    ]).line([
      [-2.65, -2.45, 0.26],
      [-3.2, -1.95, 0.16],
    ]);
    D.oval(0, 0.2, 0.98, 1.02).oval(0, -0.62, 0.9, 0.5);
    // arms with bracelets, a lotus and an axe in the upper hands
    D.line([
      [0.6, 0.95, 0.5],
      [1.55, 1.0, 0.38],
      [2.15, 1.75, 0.3],
      [2.3, 2.15, 0.2],
    ]).oval(2.38, 2.45, 0.34, 0.3);
    D.line([
      [-0.6, 0.95, 0.5],
      [-1.55, 0.95, 0.38],
      [-2.1, 1.7, 0.3],
      [-2.2, 2.05, 0.2],
    ]).line([
      [-2.3, 1.6, 0.12],
      [-2.15, 2.95, 0.12],
    ]);
    D.shape([
      [-2.1, 2.3],
      [-1.65, 2.2],
      [-1.6, 2.9],
      [-2.05, 2.75],
    ]);
    D.line([
      [0.7, 0.6, 0.46],
      [1.7, 0.2, 0.36],
      [2.75, 0.55, 0.26],
      [3.1, 0.95, 0.16],
    ]);
    D.line([
      [-0.7, 0.6, 0.46],
      [-1.75, 0.35, 0.36],
      [-1.35, -0.25, 0.28],
      [-0.75, -0.2, 0.2],
    ]);
    // ears, head, crown
    D.oval(-0.78, 1.95, 0.5, 0.58, 0.3).oval(0.98, 1.95, 0.5, 0.58, -0.3).oval(0.1, 1.85, 0.66, 0.7);
    D.shape([
      [-0.46, 2.3],
      [0.66, 2.3],
      [0.5, 2.75],
      [0.28, 2.95],
      [0.1, 3.45],
      [-0.08, 2.95],
      [-0.3, 2.75],
    ]);
    // sashes flying
    D.line([
      [0.75, -0.45, 0.24],
      [1.7, -0.75, 0.2],
      [2.5, -0.4, 0.14],
      [3.1, -0.75, 0.05],
    ]);
    D.line([
      [-0.7, -0.2, 0.22],
      [-2.2, -0.15, 0.18],
      [-2.9, 0.25, 0.05],
    ]);
    // what is cut out again: trunk, eyes, belt, necklace
    const c = L;
    c.line(
      [
        [-0.2, 1.62],
        [-0.25, 1.1],
        [-0.05, 0.55],
        [0.4, 0.3],
        [0.8, 0.45],
        [0.85, 0.8],
      ],
      0.07,
    );
    c.line(
      [
        [0.38, 1.62],
        [0.32, 1.15],
        [0.4, 0.8],
        [0.58, 0.78],
        [0.62, 0.92],
      ],
      0.07,
    );
    c.line(
      [
        [-0.85, -0.42],
        [0, -0.7],
        [0.85, -0.42],
      ],
      0.09,
    ).line(
      [
        [-0.75, 0.9],
        [-0.35, 0.75],
      ],
      0.07,
    );
    c.oval(-0.18, 1.95, 0.09, 0.07, 0, 6).oval(0.38, 1.95, 0.09, 0.07, 0, 6);
    c.line(
      [
        [-0.4, 2.32],
        [0.6, 2.32],
      ],
      0.07,
    );
    D.note(-8.6, -2.4, 1.1).note(7.2, 1.4, 1.2, 1).note(6.4, -2.9, 1).note(-7.6, 1.9, 1, 1);
  },
  // the camera on its tripod, the gramophone
  camera(D, L) {
    D.line([
      [-5, 0.3, 0.3],
      [-7.1, -4.1, 0.16],
    ])
      .line([
        [-5, 0.3, 0.3],
        [-4.7, -4.3, 0.16],
      ])
      .line([
        [-5, 0.3, 0.3],
        [-2.9, -4.0, 0.16],
      ]);
    D.line(
      [
        [-6.05, -1.9],
        [-4, -1.9],
      ],
      0.09,
    );
    D.shape([
      [-6.3, 0.35],
      [-3.9, 0.85],
      [-4.2, 2.3],
      [-6.6, 1.8],
    ])
      .oval(-5.75, 2.75, 0.85, 0.85)
      .oval(-4.1, 3.05, 0.72, 0.72);
    D.shape([
      [-6.5, 0.75],
      [-7.6, 0.2],
      [-7.95, 1.75],
      [-6.75, 1.55],
    ]).line(
      [
        [-3.95, 1.5],
        [-3.2, 1.65],
      ],
      0.4,
    );
    L.ring(-5.75, 2.75, 0.5, 0.1, 12)
      .ring(-4.1, 3.05, 0.4, 0.1, 12)
      .line(
        [
          [-6.0, 0.8],
          [-4.35, 1.15],
        ],
        0.1,
      );
    // horn of petals, record, box
    const h = [3.6, 1.7],
      n = 11;
    for (let i = 0; i < n; i++) {
      const a = 0.62 + (i / (n - 1)) * 2.75,
        w = 0.15,
        p = (r, b) => [h[0] + Math.cos(b) * r * 1.02, h[1] + Math.sin(b) * r * 1.12];
      D.shape([p(0.35, a - w * 0.6), p(2.15, a - w), p(2.55, a), p(2.15, a + w), p(0.35, a + w * 0.6)]);
    }
    D.line([
      [3.6, 1.7, 0.9],
      [4.6, 0.75, 0.55],
      [5.4, 0.1, 0.36],
      [5.5, -0.6, 0.26],
      [4.9, -1.05, 0.2],
    ]);
    D.oval(4.3, -1.35, 1.95, 0.62, 0.06);
    D.shape([
      [2, -1.75],
      [4.5, -2.35],
      [7, -1.6],
      [7, -3.1],
      [4.5, -3.95],
      [2, -3.3],
    ]);
    L.line(
      [
        [2.05, -1.9],
        [4.5, -2.5],
        [6.95, -1.76],
      ],
      0.09,
    ).line(
      [
        [4.5, -2.5],
        [4.5, -3.9],
      ],
      0.09,
    );
    L.ring(4.3, -1.35, 0.3, 0.07, 10);
    D.line(
      [
        [7, -2.4],
        [7.7, -2.4],
        [7.7, -3.1],
      ],
      0.14,
    );
    D.note(-9.3, -2.2, 1.05, 1).note(-1.6, 1.7, 1.15).note(-1.2, -3.4, 1.1, 1).note(8.2, 1.6, 1.1).note(0.2, 3.1, 0.8);
  },
  // tanpura and drums
  drums(D, L) {
    D.oval(-6.4, -2.6, 1.5, 1.35)
      .line([
        [-6.25, -1.4, 1.1],
        [-5.95, 0.2, 0.5],
        [-5.6, 4.0, 0.36],
      ])
      .line(
        [
          [-6.1, 3.4],
          [-5.15, 3.5],
        ],
        0.16,
      )
      .line(
        [
          [-6.05, 2.8],
          [-5.2, 2.9],
        ],
        0.16,
      );
    L.oval(-6.35, -1.9, 0.62, 0.12, 0.1, 10)
      .line(
        [
          [-6.3, -1.9],
          [-5.62, 3.7],
        ],
        0.06,
      )
      .ring(-6.4, -2.75, 0.9, 0.05, 14);
    D.oval(1.6, -2.2, 1.85, 1.85, 0, 20).oval(0.2, 0.55, 0.95, 0.62, 0.15).oval(2.7, 0.65, 0.95, 0.62, -0.15);
    D.shape([
      [-2.6, -1.2],
      [-0.5, -1.0],
      [-0.6, -2.4],
      [-2.4, -2.6],
    ]).shape([
      [3.9, -1.0],
      [6, -1.2],
      [5.8, -2.9],
      [4.1, -2.7],
    ]);
    for (const [u, b, v, t] of [
      [-3, -3.2, 2.3, 0.18],
      [5.2, 5.9, 2.7, -0.2],
    ])
      D.line(
        [
          [b, -4.1],
          [u, v],
        ],
        0.12,
      ).oval(u, v, 1.55, 0.13, t, 12);
    for (const [a, b] of [
      [-2.3, -2.9],
      [-0.8, -0.4],
      [4.3, 3.9],
      [5.6, 6.2],
    ])
      D.line(
        [
          [a, -2.5],
          [b, -4.1],
        ],
        0.12,
      );
    L.ring(1.6, -2.2, 1.4, 0.09, 20)
      .line(
        [
          [-2.55, -1.42],
          [-0.52, -1.22],
        ],
        0.07,
      )
      .line(
        [
          [3.95, -1.22],
          [5.95, -1.42],
        ],
        0.07,
      );
    D.note(8, -1.2, 1.2, 1).note(-9.2, 1.5, 1.1).note(7.4, 2.6, 0.9);
  },
  // two guitars
  guitars(D, L) {
    for (const [u, v, k, a] of [
      [-4.6, -1.5, 1.15, 0.62],
      [3.7, -1.9, 0.95, 0.38],
    ]) {
      const p = (x, y, w) => [
        u + (x * Math.cos(a) + y * Math.sin(a)) * k,
        v + (y * Math.cos(a) - x * Math.sin(a)) * k,
        ...(w ? [w * k] : []),
      ];
      D.oval(...p(0, -0.6), 1.75 * k, 1.5 * k, -a, 18).oval(...p(0, 1.15), 1.25 * k, 1.05 * k, -a, 16);
      D.line([p(0, 1.6, 0.42), p(0, 5.2, 0.34)]).line([p(0, 5.1, 0.62), p(0, 6.1, 0.5)]);
      for (const y of [5.3, 5.8]) D.line([p(-0.55, y), p(0.55, y)], 0.12 * k);
      L.ring(...p(0, 0.75), 0.5 * k, 0.1 * k, 12)
        .line([p(-0.55, -1.05), p(0.55, -1.05)], 0.16 * k)
        .line([p(0, -1.0), p(0, 5.0)], 0.05 * k);
    }
    D.note(-9, 1.4, 1.2, 1).note(0.1, -3.2, 1.2).note(8.2, 0.8, 1.2).note(7.2, -3.4, 1.1, 1).note(-1.2, 2.8, 0.9);
  },
  // a tune that blows across the wall
  tune(D) {
    const y = (u, i) => 1.3 * Math.sin(u * 0.42) + (i - 2) * (0.52 + 0.2 * Math.sin(u * 0.3 + 1));
    for (let i = 0; i < 5; i++)
      D.line(
        range(19, (j) => [-9.6 + (j * 19.2) / 18, y(-9.6 + (j * 19.2) / 18, i)]),
        0.09,
      );
    const c = [-6.3, y(-6.3, 2) - 0.2];
    D.line(
      [
        [0.1, -2.6, 0.5],
        [0.5, -2.7, 0.22],
        [0.65, -2.2, 0.18],
        [0.1, 2.2, 0.18],
        [0.3, 3.1, 0.22],
        [0.75, 3.3, 0.26],
        [0.85, 2.5, 0.3],
        [0.1, 1.2, 0.34],
        [-0.85, 0.2, 0.34],
        [-0.95, -0.8, 0.3],
        [-0.2, -1.45, 0.26],
        [0.75, -1.15, 0.26],
        [0.95, -0.3, 0.24],
        [0.3, 0.2, 0.22],
        [-0.2, -0.2, 0.14],
      ].map(([u, v, w]) => [c[0] + u * 1.05, c[1] + v * 1.05, w]),
    );
    for (const [u, i, k, p] of [
      [-3.6, 0, 1.25, 1],
      [-0.6, 3, 1.2, 0],
      [1.9, 1, 1.25, 0],
      [4.2, 2, 1.25, 1],
      [7.4, 0, 1.2, 0],
    ])
      D.note(u, y(u, i), k, p);
  },
};
// a piece of the corrugated shell with its pale inside, from u0 to u1. k0 and k1 count along the outline prof: 0 is its foot, 5.5 lies halfway between points 5 and 6
const shellAt = (prof, k) => {
  const i = Math.min(prof.length - 2, Math.floor(k));
  return [lerp(prof[i][0], prof[i + 1][0], k - i), lerp(prof[i][1], prof[i + 1][1], k - i)];
};
const kOf = (prof, v) => {
  const i = prof.findIndex((p, j) => v <= prof[j + 1][1]);
  return i + (v - prof[i][1]) / (prof[i + 1][1] - prof[i][1]);
};
const sheets = (f, prof, u0, u1, k0, k1, n, c, { out = 0, inside = 0.055 } = {}) => {
  const ks = [k0, ...range(prof.length, (i) => i).filter((i) => i > k0 && i < k1), k1],
    up = (v) => 0.3 + 0.9 * Math.max(0, 1 - (v + 7) / 14),
    pale = (v) => lit(...[0.9, 1, 1.02].map((x) => x * (inside + inside * 0.36 * (v + 7))));
  for (let j = 0; j + 1 < ks.length; j++) {
    const [w0, v0] = shellAt(prof, ks[j]),
      [w1, v1] = shellAt(prof, ks[j + 1]),
      at = (u, v, w) => [u, v, w + out];
    for (let i = 0; i < n; i++) {
      const a = lerp(u0, u1, i / n),
        b = lerp(u0, u1, (i + 1) / n),
        q = i % 2 ? 0.8 : 1,
        t = (v) => (ks[j] >= 6 ? c.map((x) => x * 0.85 * q) : lit(...c.map((x) => x * up(v) * q)));
      f.q(at(a, v0, w0), at(b, v0, w0), at(b, v1, w1), at(a, v1, w1), t(v0), t(v1));
    }
    const m = Math.max(1, Math.round((u1 - u0) / 12)),
      e = 0.1 - out;
    for (let i = 0; i < m; i++) {
      const a = lerp(u0, u1, i / m),
        b = lerp(u0, u1, (i + 1) / m);
      f.q(
        [b, v0 - 0.08, w0 - e],
        [a, v0 - 0.08, w0 - e],
        [a, v1 - 0.08, w1 - e],
        [b, v1 - 0.08, w1 - e],
        pale(v0),
        pale(v1),
      );
    }
  }
};
// the edge of a shell: a strip that follows the outline
const rim = (f, prof, u, r, t) =>
  f.tube(
    prof.map(([w, v]) => [u, v, w, r]),
    3,
    t,
  );
// the steel frame in an opening of the shell: posts at us, rails at the heights rs
const frames = (f, prof, us, v0, v1, rs) => {
  const at = (v) => shellAt(prof, kOf(prof, v))[0];
  for (const u of us)
    f.tube(
      [v0, (v0 + v1) / 2, v1].map((v) => [u, v, at(v) - 0.12, 0.16]),
      4,
      GREYSTEEL,
    );
  for (const v of rs) f.bx(us[0], us.at(-1), v - 0.08, v + 0.08, at(v) - 0.2, at(v) - 0.05, GREYSTEEL, 'lr');
};
const TEAL = [0.035, 0.21, 0.27],
  TEALRIM = lit(0.22, 0.62, 0.72),
  GREYSTEEL = lit(0.17, 0.165, 0.155);
// skins that draw their inside themselves, because the light of the platforms shows through them
const LINED = ['film', 'pieces', 'windows', 'open'];
const SKIN = {
  // a strip of film that waves above the road: dark frame, two rows of holes, five pictures in pierced sheet metal with the lights of the station behind
  film(f, s, X) {
    const wave = (u) => 12.1 + 0.7 * Math.sin((u / 47) * 2 * PI + s * 1.7),
      at = (u, v, out = 0) => [u, v, wave(u) + out],
      INK = lit(0.012, 0.016, 0.034),
      SHADE = lit(0.04, 0.043, 0.045),
      glow = (v, k) =>
        lit(
          ...[0.3, 0.325, 0.32].map(
            (c) =>
              c * k * (0.62 + 0.75 * Math.exp(-(((v + 2.6) / 1.5) ** 2)) + 0.6 * Math.exp(-(((v - 4.6) / 1.7) ** 2))),
          ),
        ),
      patch = (a, b, v0, v1, out, t, t2 = t) =>
        f.q(at(a, v0, out), at(b, v0, out), at(b, v1, out), at(a, v1, out), t, t2),
      N = 44,
      B = -7,
      T = 8.7;
    for (let i = 0; i < N; i++) {
      const a = lerp(-X, X, i / N),
        b = lerp(-X, X, (i + 1) / N);
      patch(a, b, B, T, 0, INK);
      f.q(
        at(b, B, -0.15),
        at(a, B, -0.15),
        at(a, T, -0.15),
        at(b, T, -0.15),
        lit(0.07, 0.08, 0.085),
        lit(0.12, 0.135, 0.14),
      );
      f.q(at(a, T), at(b, T), [b, 8.8, 9.4], [a, 8.8, 9.4], [0.1, 0.12, 0.13]);
      f.q([a, 8.8, 9.4], [b, 8.8, 9.4], [b, 8.5, 1.7], [a, 8.5, 1.7], [0.1, 0.12, 0.13]);
      f.q([b, 8.7, 9.4], [a, 8.7, 9.4], [a, 8.4, 1.7], [b, 8.4, 1.7], lit(0.16, 0.18, 0.18));
      f.q(at(b, B), at(a, B), [a, B, 10.4], [b, B, 10.4], INK);
    }
    // the holes along both edges
    for (let i = 0; i < 60; i++) {
      const u = lerp(-X, X, (i + 0.5) / 60),
        k = 0.8 + 0.35 * f.rnd();
      patch(u - 0.72, u + 0.72, 6.65, 8.15, 0.06, glow(5.4, k), glow(7, k));
      patch(u - 0.72, u + 0.72, -6.55, -5.05, 0.06, glow(-4, k * 0.8), glow(-3.2, k * 0.8));
    }
    const W = (2 * X) / 5,
      half = W / 2 - 1.75,
      order = ['drums', 'camera', 'dance', 'guitars', 'tune'];
    for (let j = 0; j < 5; j++) {
      const c = -X + W * (j + 0.5),
        n = 9;
      for (let i = 0; i < n; i++) {
        const a = c + lerp(-half, half, i / n),
          b = c + lerp(-half, half, (i + 1) / n),
          vs = [-4.55, -3.4, -2.3, -0.9, 1.4, 3.4, 4.8, 6.1];
        for (let k = 0; k + 1 < vs.length; k++) {
          const q = 0.88 + 0.24 * f.rnd();
          patch(a, b, vs[k], vs[k + 1], 0.06, glow(vs[k], q), glow(vs[k + 1], q));
        }
        // the frame of the building shows through
        if (i % 2) patch(a - 0.13, a + 0.13, -4.55, 6.1, 0.09, glow(0, 0.62));
      }
      // slats between the pictures
      for (const [v0, v1] of [
        [-4.2, -1.2],
        [1.8, 5],
      ])
        for (let i = 0; i < 6; i++)
          patch(
            c + W / 2 - 1.1,
            c + W / 2 + (j < 4 ? 1.1 : -0.1),
            lerp(v0, v1, i / 6),
            lerp(v0, v1, (i + 0.55) / 6),
            0.06,
            glow(v0 + 1, 0.55),
          );
      const local = (u, v, out) => at(c + u, v + 0.78, out),
        name = order[s ? 4 - j : j];
      const D = onWall(f, local, 0.13, SHADE);
      FILM[name](D, D.tone(glow(0.6, 1.05)));
    }
    for (const u of [-X, X])
      f.tube(
        [
          [...at(u, B), 0.14],
          [...at(u, T), 0.14],
        ],
        4,
        lit(0.3, 0.33, 0.34),
      );
  },
  // copper and silver sheets that meet in slanting seams, with long slits for the air
  copper(f, s, X, prof) {
    const COPPER = [0.46, 0.125, 0.03],
      SILVER = [0.21, 0.19, 0.165],
      cut = [-X, -47, -25, -4, 21, 43, X],
      lean = [0, 1, -1, 1, -1, 1, 0],
      at = (j, v) => cut[j] + lean[j] * (v - 1) * 0.34 * (s ? -1 : 1),
      up = (v) => 0.3 + 0.95 * Math.max(0, 1 - (v + 7) / 15),
      w = (v) => {
        for (let k = 0; k + 1 < prof.length; k++)
          if (v <= prof[k + 1][1])
            return lerp(prof[k][0], prof[k + 1][0], (v - prof[k][1]) / (prof[k + 1][1] - prof[k][1]));
        return prof[7][0];
      };
    for (let j = 0; j + 1 < cut.length; j++) {
      const n = Math.round((cut[j + 1] - cut[j]) / 1.7),
        c = (j + s) % 2 ? SILVER : COPPER,
        u = (v, i) => lerp(at(j, v), at(j + 1, v), i / n);
      for (let k = 0; k + 1 < prof.length; k++) {
        const [w0, v0] = prof[k],
          [w1, v1] = prof[k + 1];
        for (let i = 0; i < n; i++) {
          const q = (i % 2 ? 0.76 : 1) * (0.94 + 0.12 * f.rnd()),
            t = (v) => (k > 6 ? c.map((x) => x * 0.4 * q) : lit(...c.map((x) => x * up(v) * q)));
          f.q([u(v0, i), v0, w0], [u(v0, i + 1), v0, w0], [u(v1, i + 1), v1, w1], [u(v1, i), v1, w1], t(v0), t(v1));
        }
      }
      // slits: light behind them, a steel louvre across
      for (const [a, b, v0, v1] of [
        [0.14, 0.86, -1.1, 0.35],
        [0.22, 0.62, 3.0, 4.4],
      ]) {
        const p = (k, v, o) => [lerp(at(j, v), at(j + 1, v), k), v, w(v) + o],
          m = (v0 + v1) / 2 + 0.1;
        f.q(p(a, v0, 0.05), p(b, v0, 0.05), p(b, m, 0.05), p(a, m, 0.05), lit(0.05, 0.055, 0.06), lit(0.3, 0.32, 0.31));
        f.q(p(a, m, 0.05), p(b, m, 0.05), p(b, v1, 0.05), p(a, v1, 0.05), lit(0.95, 0.98, 0.92), lit(0.4, 0.42, 0.4));
        f.q(p(a, m - 0.12, 0.16), p(b, m - 0.12, 0.16), p(b, m + 0.06, 0.2), p(a, m + 0.06, 0.2), lit(0.3, 0.31, 0.32));
      }
      if (j)
        f.tube(
          prof.slice(0, 8).map(([x, v]) => [at(j, v), v, x + 0.02, 0.09]),
          3,
          lit(0.3, 0.27, 0.24),
        );
    }
  },
  // Paud Phata: ribbed steel-blue sheets in pieces with pale blue edges, a slit with rungs beside each edge, and a narrow sand-coloured piece between two of them
  pieces(f, s, X, prof) {
    const BLUE = [0.055, 0.15, 0.285],
      SAND = [0.3, 0.215, 0.125],
      EDGE = lit(0.17, 0.42, 0.72),
      SLIT = 1.1,
      lo = kOf(prof, -5.4),
      hi = kOf(prof, 6.2);
    // from the middle of one blue piece to its edges, with an open slit beside each edge that is not the end of the station
    for (const [a, b] of [
      [-X, -30],
      [-21, 21],
      [30, X],
    ]) {
      const l = a > -X ? a + 0.7 : a,
        r = b < X ? b - 0.7 : b,
        l1 = a > -X ? l + SLIT : l,
        r1 = b < X ? r - SLIT : r;
      sheets(f, prof, l1, r1, 0, prof.length - 1, Math.round((r1 - l1) / 1.9), BLUE);
      for (const [p, q, open] of [
        [a, l, l > a],
        [l, l1, l > a],
        [r1, r, r < b],
        [r, b, r < b],
      ]) {
        if (!open) continue;
        if (q - p < 1) sheets(f, prof, p, q, 0, prof.length - 1, 1, BLUE);
        else {
          sheets(f, prof, p, q, 0, lo, 1, BLUE);
          sheets(f, prof, p, q, hi, prof.length - 1, 1, BLUE);
          for (let i = 1; i < 12; i++) {
            const [w, v] = shellAt(prof, lerp(lo, hi, i / 12));
            f.bx(p, q, v - 0.09, v + 0.09, w - 0.12, w, EDGE, 'klr');
          }
        }
      }
      for (const u of [a, b]) rim(f, prof, u, 0.2, EDGE);
    }
    for (const u of [-25.5, 25.5]) {
      sheets(f, prof, u - 2.7, u + 2.7, 0, prof.length - 1, 3, SAND, { out: 0.25 });
      for (const e of [-2.7, 2.7])
        rim(
          f,
          prof.map(([w, v]) => [w + 0.25, v]),
          u + e,
          0.14,
          lit(0.16, 0.2, 0.25),
        );
    }
  },
  // Anand Nagar: every second bay beside the platform is open between grey posts, with one rail across; pale grey sheets inside
  windows(f, s, X, prof) {
    const N = 22,
      W = (2 * X) / N,
      lo = kOf(prof, 1.0),
      hi = kOf(prof, 4.0),
      top = prof.length - 1;
    sheets(f, prof, -X, X, 0, lo, N * 2, TEAL, { inside: 0.1 });
    sheets(f, prof, -X, X, hi, top, N * 2, TEAL, { inside: 0.1 });
    for (let i = 0; i < N; i++) {
      const a = -X + W * i,
        b = a + W;
      if (i % 2 === s) {
        sheets(f, prof, a, b, lo, hi, 2, TEAL, { inside: 0.1 });
        continue;
      }
      frames(f, prof, [a, b], 1.0, 4.0, [2.7]);
    }
    for (const u of [-X, X]) rim(f, prof, u, 0.17, TEALRIM);
  },
  // Vanaz: beside the platforms there is only the grey steel frame and a glass railing, and the hills behind
  open(f, s, X, prof) {
    const lo = kOf(prof, 1.0),
      hi = kOf(prof, 5.6),
      top = prof.length - 1,
      E = 54;
    sheets(f, prof, -X, X, 0, lo, 44, TEAL, { inside: 0.1 });
    sheets(f, prof, -X, X, hi, top, 44, TEAL, { inside: 0.1 });
    for (const [a, b] of [
      [-X, -E],
      [E, X],
    ])
      sheets(f, prof, a, b, lo, hi, 4, TEAL, { inside: 0.1 });
    frames(
      f,
      prof,
      range(19, (i) => lerp(-E, E, i / 18)),
      1.0,
      5.6,
      [3.4, 4.9],
    );
    f.bx(-E, E, 2.12, 2.2, 11.05, 11.15, lit(0.42, 0.42, 0.4), 'kb');
    for (const u of [-X, X]) rim(f, prof, u, 0.17, TEALRIM);
  },
};
