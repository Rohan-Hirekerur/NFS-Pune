// Sculpts Chhatrapati Shivaji Maharaj on horseback: a calm walk with the right foreleg raised, the rider upright, talwar in the right hand, reins in the left, shield on his back.
// The pose is the one that statues in Pune share, from photographs (CREDITS.md). Blade, scabbard, reins and pearls are added in parts/m.js, where thin things cost less.
// node tools/landmarks/shivaji.mjs [horse|rider|head]: all three, or only one of them
import { cap, cl, ell, mix, sculpt, smax, smin, ss } from './sculpt.mjs';
const { hypot: H, max, min, abs, sin, cos, atan2, sqrt } = Math,
  only = process.argv[2],
  // a limb: [[x, y, z, radius], ...], each piece softly joined to the one before
  limb = (x, y, z, l, k = 0.04) => {
    let d = 9;
    for (let i = 1; i < l.length; i++) {
      const e = cap(x, y, z, l[i - 1], l[i], l[i - 1][3], l[i][3]);
      d = i > 1 ? smin(d, e, k) : e;
    }
    return d;
  };

// ===== the horse, in metres of life, front = +z, his own right = -x. It is packed at HK of its size, so that it fits the numbers =====
const HK = 0.47,
  HOOF = (x, y, z, fx, fy, fz, tip = 0) => {
    // a cone, wider at the ground, leaning forwards; tip: how far a raised hoof hangs down
    const c = cos(tip),
      s = sin(tip),
      Y = (y - fy) * c - (z - fz) * s,
      Z = (z - fz) * c + (y - fy) * s,
      r = 0.068 - Y * 0.3;
    return smax(H(x - fx, (Z - 0.015 + Y * 0.45) * 0.88) - r, abs(Y - 0.045) - 0.05, 0.012);
  };
// head: poll high, face not far from upright. Written with the face further forward, then turned in round the poll
function horseHead(x, y0, z0) {
  const v = y0 - 1.95,
    w = z0 - 1.02,
    y = 1.95 + v * cos(0.26) + w * sin(0.26),
    z = 1.02 + w * cos(0.26) - v * sin(0.26),
    A = abs(x);
  let h = ell(x, y, z, [0, 1.875, 1.06], [0.092, 0.13, 0.125]);
  h = smin(h, cap(x, y, z, [0, 1.92, 1.12], [0, 1.6, 1.335], 0.062, 0.047), 0.05);
  h = smin(h, ell(A, y, z, [0.036, 1.785, 1.07], [0.052, 0.115, 0.105]), 0.04); // jowls
  h = smin(h, cap(x, y, z, [0, 1.72, 1.14], [0, 1.545, 1.285], 0.052, 0.04), 0.05);
  h = smin(h, ell(x, y, z, [0, 1.555, 1.335], [0.056, 0.066, 0.06]), 0.04);
  h = smin(h, ell(A, y, z, [0.034, 1.585, 1.365], [0.022, 0.034, 0.026]), 0.015);
  h = smax(h, -ell(A, y, z, [0.052, 1.583, 1.382], [0.014, 0.022, 0.014]), 0.008);
  h = smax(h, -cap(A, y, z, [0.055, 1.525, 1.33], [0.05, 1.56, 1.27], 0.006, 0.004), 0.006); // mouth
  h = smin(h, cap(A, y, z, [0.06, 1.89, 1.17], [0.086, 1.87, 1.09], 0.018, 0.016), 0.015); // brow
  h = min(h, ell(A, y, z, [0.08, 1.852, 1.135], [0.016, 0.02, 0.026]));
  // bridle in relief: along the head from poll (0) to mouth (1)
  const t = ((1.95 - y) * 0.42 + (z - 1.04) * 0.3) / (0.42 ** 2 + 0.3 ** 2);
  h = min(h, max(h - 0.012, abs(t - 0.72) - 0.028), max(h - 0.012, abs(t - 0.2) - 0.026));
  h = min(h, max(h - 0.012, abs(A * 0.2 + z - 1.085 - t * 0.17) - 0.013, t - 0.72, 0.1 - t));
  let e = cap(A, y, z, [0.05, 1.985, 1.0], [0.068, 2.14, 1.045], 0.036, 0.014);
  e = smin(e, ell(A, y, z, [0.057, 2.05, 1.02], [0.032, 0.07, 0.024]), 0.02);
  e = smax(e, -ell(A, y, z, [0.062, 2.07, 1.055], [0.014, 0.06, 0.02]), 0.008);
  return smin(
    smin(h, e, 0.012),
    limb(x, y, z, [
      [0, 2.02, 1.02, 0.03],
      [0.012, 1.95, 1.16, 0.028],
      [0.02, 1.83, 1.225, 0.012],
    ]) +
      0.005 * sin(x * 190),
    0.012,
  );
}
function horse(x0, y, z) {
  // neck and head look a little to his right
  const x = x0 + 0.075 * ss(0.6, 1.25, z) * ss(1.3, 1.7, y),
    A = abs(x);
  let d = ell(x, y, z, [0, 1.12, 0.0], [0.285, 0.31, 0.6]);
  d = smin(d, ell(x, y, z, [0, 1.13, 0.42], [0.25, 0.315, 0.32]), 0.12);
  d = smin(d, ell(x, y, z, [0, 1.185, -0.52], [0.265, 0.285, 0.36]), 0.14);
  d = smin(d, ell(A, y, z, [0.13, 1.17, -0.58], [0.155, 0.25, 0.27]), 0.08);
  d = smin(d, cap(x, y, z, [0, 1.36, 0.34], [0, 1.33, 0.02], 0.1, 0.09), 0.12);
  d = smin(d, ell(A, y, z, [0.155, 1.12, 0.42], [0.105, 0.26, 0.2]), 0.05); // shoulder
  d = smin(d, ell(A, y, z, [0.085, 1.09, 0.67], [0.1, 0.14, 0.1]), 0.05); // breast, in two halves
  // the neck, arched
  {
    const q = x * 1.45;
    let n = limb(
      q,
      y,
      z,
      [
        [0, 1.2, 0.42, 0.31],
        [0, 1.5, 0.62, 0.25],
        [0, 1.76, 0.77, 0.185],
        [0, 1.91, 0.93, 0.128],
      ],
      0.1,
    );
    d = smin(d, n * 0.8, 0.1);
  }
  // mane: locks along the crest, falling to his left
  {
    const lock = 0.013 * sin((y * 0.8 + z * 0.35 + x * 0.5) * 62) + 0.006 * sin((y - z) * 95);
    let m = limb(x, y, z, [
      [0.0, 1.45, 0.34, 0.035],
      [0.01, 1.71, 0.45, 0.05],
      [0.015, 1.95, 0.66, 0.055],
      [0.01, 2.0, 0.9, 0.035],
    ]);
    m = smin(
      m,
      limb(x * 1.6, y, z, [
        [0.15, 1.42, 0.48, 0.05],
        [0.165, 1.64, 0.6, 0.09],
        [0.145, 1.86, 0.77, 0.08],
        [0.09, 1.98, 0.97, 0.04],
      ]) * 0.8,
      0.05,
    );
    d = smin(d, m + lock, 0.02);
  }
  d = smin(d, horseHead(x, y, z), 0.025);
  // his right foreleg raised, the left one carries
  {
    let r = limb(
      x,
      y,
      z,
      [
        [-0.15, 1.05, 0.5, 0.125],
        [-0.15, 0.94, 0.66, 0.088],
        [-0.145, 0.97, 0.94, 0.058],
      ],
      0.06,
    );
    r = smin(r, ell(x, y, z, [-0.145, 0.965, 0.965], [0.058, 0.062, 0.06]), 0.02);
    r = smin(
      r,
      limb(x, y, z, [
        [-0.145, 0.94, 0.96, 0.047],
        [-0.14, 0.68, 0.85, 0.036],
        [-0.14, 0.62, 0.825, 0.048],
        [-0.14, 0.555, 0.77, 0.036],
      ]),
      0.02,
    );
    r = smin(r, HOOF(x, y, z, -0.14, 0.475, 0.7, -0.75), 0.012);
    d = smin(d, r, 0.05);
    let l = limb(
      x,
      y,
      z,
      [
        [0.15, 1.02, 0.46, 0.13],
        [0.15, 0.86, 0.47, 0.09],
        [0.15, 0.56, 0.49, 0.056],
      ],
      0.06,
    );
    l = smin(l, ell(x, y, z, [0.15, 0.535, 0.5], [0.056, 0.066, 0.056]), 0.02);
    l = smin(
      l,
      limb(x, y, z, [
        [0.15, 0.5, 0.49, 0.046],
        [0.15, 0.24, 0.485, 0.037],
        [0.15, 0.17, 0.485, 0.049],
        [0.15, 0.1, 0.52, 0.038],
      ]),
      0.02,
    );
    l = smin(l, HOOF(x, y, z, 0.15, 0.0, 0.54), 0.012);
    d = smin(d, l, 0.05);
  }
  // hind legs: his left one behind, the right one stepping under
  for (const [s, k] of [
    [1, -0.16],
    [-1, 0.12],
  ]) {
    const X = s * x;
    let l = limb(
      X,
      y,
      z,
      [
        [0.145, 1.12, -0.58, 0.2],
        [0.17, 0.9, -0.5 + k * 0.4, 0.145],
        [0.16, 0.72, -0.62 + k * 0.75, 0.088],
        [0.15, 0.55, -0.74 + k * 1.05, 0.055],
      ],
      0.08,
    );
    l = smin(l, cap(X, y, z, [0.15, 0.7, -0.75 + k * 0.85], [0.15, 0.56, -0.8 + k * 1.05], 0.02, 0.04), 0.05); // the point of the hock
    l = smin(
      l,
      limb(X, y, z, [
        [0.15, 0.53, -0.765 + k * 1.05, 0.056],
        [0.15, 0.26, -0.735 + k * 1.25, 0.041],
        [0.15, 0.17, -0.725 + k * 1.3, 0.052],
        [0.15, 0.1, -0.68 + k * 1.3, 0.04],
      ]),
      0.025,
    );
    l = smin(l, HOOF(X, y, z, 0.15, 0.0, -0.66 + k * 1.3), 0.012);
    d = smin(d, l, 0.06);
  }
  // saddle cloth with a border, breast strap with beads, strap over the croup
  {
    const cloth = max(abs(z + 0.1) - 0.4, 0.86 + 0.05 * abs(sin(z * 14)) - y);
    const edge = max(cloth, -(cloth + 0.055));
    d = min(
      d,
      smax(d - 0.02 - 0.003 * sin(z * 36), cloth, 0.012),
      smax(d - 0.032 - 0.004 * sin((z + y) * 120), edge, 0.008),
    );
    const st = y - (1.3 - 0.42 * (z - 0.28)) - 0.02 * cos(x * 9);
    d = min(d, max(d - 0.016 - 0.006 * sin((x + z * 0.8) * 95), abs(st) - 0.034, 0.26 - z));
    d = min(d, max(d - 0.012, A - 0.022, z + 0.45, 1.2 - y));
  }
  // tail: carried away from the body, long wavy hair
  {
    let t = limb(
      x,
      y,
      z,
      [
        [0, 1.36, -0.76, 0.055],
        [0.0, 1.36, -0.95, 0.06],
        [0.015, 1.22, -1.12, 0.08],
        [0.03, 0.98, -1.22, 0.092],
        [0.045, 0.7, -1.29, 0.07],
        [0.06, 0.48, -1.37, 0.018],
      ],
      0.06,
    );
    t += 0.013 * sin(x * 75 + y * 9 + sin(y * 14) * 1.2) + 0.008 * sin((z * 0.95 + y * 0.32) * 80);
    d = smin(d, t, 0.03);
  }
  // the bronze ground he walks on
  let g = max(abs(y + 0.03) - 0.045, H(max(0, abs(x) - 0.2), max(0, abs(z + 0.08) - 0.92)) - 0.16);
  g += 0.012 * sin(x * 13 + z * 5) * sin(z * 11 - x * 4);
  return smin(d, g, 0.035);
}

// ===== the rider, in metres of life. y counts from RY above the ground of the horse =====
const HEAD = [0, 1.652, 0.028];
function rider(x, y, z) {
  const A = abs(x),
    fold = (u, a = 0.0045) => a * sin(u * 92) + a * 0.5 * sin(u * 41 + 1);
  // chest out, narrow waist
  let b = ell(x, y, z, [0, 1.3, 0.004], [0.196, 0.215, 0.138]);
  b = smin(b, ell(x, y, z, [0, 1.405, -0.012], [0.24, 0.08, 0.102]), 0.09);
  b = smin(b, ell(A, y, z, [0.075, 1.345, 0.062], [0.095, 0.085, 0.072]), 0.05);
  b = smin(b, ell(x, y, z, [0, 1.07, 0.004], [0.168, 0.16, 0.128]), 0.1);
  b = smin(b, cap(x, y, z, [0, 1.45, -0.008], [0, 1.58, 0.014], 0.072, 0.061), 0.05);
  let d = smin(b, ell(x, y, z, [0, 0.92, -0.03], [0.2, 0.15, 0.17]), 0.06);
  // creases that run to the sash
  d += 0.004 * sin((y + A * 0.6) * 85) * ss(1.24, 1.14, y) * ss(1.0, 1.06, y);
  // legs: tight trousers, pointed shoes in the stirrups
  for (const s of [-1, 1]) {
    const X = s * x;
    let l = limb(
      X,
      y,
      z,
      [
        [0.1, 0.9, -0.03, 0.115],
        [0.325, 0.71, 0.215, 0.088],
        [0.335, 0.68, 0.23, 0.076],
        [0.352, 0.5, 0.15, 0.068],
        [0.35, 0.265, 0.1, 0.043],
      ],
      0.03,
    );
    l += 0.0035 * sin((y - z * 0.3) * 120) * ss(0.62, 0.5, y);
    let f = limb(
      X,
      y,
      z,
      [
        [0.35, 0.225, 0.065, 0.045],
        [0.365, 0.2, 0.2, 0.04],
        [0.375, 0.2, 0.285, 0.026],
        [0.378, 0.245, 0.345, 0.008],
      ],
      0.02,
    );
    f = smax(f, 0.172 - y, 0.01);
    l = min(smin(l, f, 0.012), max(abs(y - 0.285) - 0.022, H(X - 0.35, z - 0.1) - 0.054));
    d = smin(d, l, 0.02);
    // skirt of the angarkha: over the thigh to the knee, and hanging in deep pleats behind it
    const w = z * 1 + (0.8 - y) * 0.12,
      deep = ss(0.86, 0.5, y),
      pl = (0.004 + 0.014 * deep) * sin(w * 58 + sin(w * 17) * 1.2);
    let k = limb(
      X,
      y,
      z,
      [
        [0.13, 0.96, -0.04, 0.135],
        [0.3, 0.745, 0.13, 0.112],
      ],
      0.05,
    );
    k = smin(k, ell(X, y, z, [0.27, 0.62, -0.06], [0.105, 0.42, 0.25]), 0.08);
    k = smax(k + pl, 0.425 + 0.018 * sin(w * 29) + 0.28 * ss(0.02, 0.2, z) - y, 0.014);
    d = smin(d, k, 0.022);
    d = min(d, max(k - 0.009, abs(y - 0.455 - 0.018 * sin(w * 29) - 0.28 * ss(0.02, 0.2, z)) - 0.012)); // its border
  }
  // cloth behind him, over the saddle
  d = smin(d, ell(x, y, z, [0, 0.84, -0.13], [0.26, 0.1, 0.2]) + 0.006 * sin(x * 60), 0.08);
  // sash, its knot on his left and two ends
  d = min(d, max(b - 0.022 - 0.004 * sin(y * 190 + x * 18), abs(y - 1.065 - x * 0.05) - 0.047));
  d = smin(d, ell(x, y, z, [0.085, 1.055, 0.128], [0.036, 0.034, 0.028]), 0.012);
  d = smin(
    d,
    min(
      cap(x, y, z, [0.09, 1.04, 0.135], [0.135, 0.86, 0.165], 0.018, 0.034),
      cap(x, y, z, [0.075, 1.04, 0.138], [0.07, 0.89, 0.18], 0.016, 0.03),
    ) +
      0.004 * sin(x * 210),
    0.01,
  );
  // edge of the angarkha across the chest
  if (z > 0) {
    d = min(d, max(b - 0.0085, abs(x * 0.86 + (y - 1.3) * 0.5) - 0.011, 1.1 - y, y - 1.47));
  }
  d = min(
    d,
    max(abs(H(x, (z - 0.004) * 0.95) - 0.07 - 0.02 * ss(1.5, 1.46, y)) - 0.01, abs(y - 1.487 + z * 0.35) - 0.018),
  );
  // right arm: hand low beside the hip, holding the hilt; left arm: forearm across to the reins
  let r = cap(x, y, z, [-0.215, 1.405, -0.012], [-0.37, 1.195, -0.12], 0.077, 0.06) + fold(y + x * 0.4);
  r = smin(r, cap(x, y, z, [-0.37, 1.195, -0.12], [-0.4, 1.015, 0.075], 0.058, 0.04) + fold(z - y * 0.7), 0.03);
  let q = ell(x, y, z, [-0.404, 0.985, 0.112], [0.038, 0.043, 0.048]);
  q += 0.0035 * abs(sin((z * 0.75 - y * 0.66) * 120));
  r = smin(r, q, 0.016);
  r = min(r, max(cap(x, y, z, [-0.394, 1.045, 0.043], [-0.399, 1.025, 0.065], 0.05, 0.048)));
  let l = cap(x, y, z, [0.215, 1.405, -0.012], [0.355, 1.17, -0.06], 0.077, 0.06) + fold(y - x * 0.4);
  l = smin(l, cap(x, y, z, [0.355, 1.17, -0.06], [0.17, 1.075, 0.235], 0.058, 0.04) + fold(z - x * 0.6), 0.03);
  let h = ell(x, y, z, [0.13, 1.068, 0.285], [0.046, 0.042, 0.042]);
  h += 0.0035 * abs(sin((y + x * 0.2) * 130)) * cl((z - 0.28) * 40);
  l = smin(l, h, 0.016);
  l = min(l, cap(x, y, z, [0.19, 1.083, 0.205], [0.176, 1.077, 0.227], 0.05, 0.048));
  d = smin(d, min(r, l), 0.032);
  // the shield on his back, with a rim and four bosses
  {
    const c = [0.03, 1.245, -0.2],
      n = [0.1, 0.12, -0.988],
      p = [x - c[0], y - c[1], z - c[2]],
      k = p[0] * n[0] + p[1] * n[1] + p[2] * n[2],
      r2 = sqrt(max(0, p[0] ** 2 + p[1] ** 2 + p[2] ** 2 - k * k)),
      bow = k + r2 * r2 * 0.75;
    d = min(d, max(abs(bow) - 0.016, r2 - 0.255), max(abs(bow) - 0.025, abs(r2 - 0.243) - 0.014));
    for (const [u, v] of [
      [-0.075, 0.075],
      [0.075, 0.075],
      [0.075, -0.075],
      [-0.075, -0.075],
    ])
      d = min(d, ell(x, y, z, [c[0] + u, c[1] + v + 0.003, c[2] + v * 0.12 + u * 0.1 - 0.012], [0.034, 0.034, 0.03]));
  }
  return d;
}
// his head, a piece of its own on a finer grid, set into the collar. Larger than life as on monuments, turned a little to his right
function face(x, y, z) {
  const K = 1.14,
    T = -0.14,
    X0 = (x - HEAD[0]) / K,
    Z0 = (z - HEAD[2]) / K,
    Y = (y - HEAD[1]) / K,
    X = X0 * cos(T) - Z0 * sin(T),
    Z = X0 * sin(T) + Z0 * cos(T),
    a = abs(X);
  let f = ell(X, Y, Z, [0, 0.03, -0.008], [0.077, 0.1, 0.093]);
  f = smin(f, ell(X, Y, Z, [0, -0.045, 0.026], [0.054, 0.056, 0.056]), 0.04);
  f = smin(f, ell(a, Y, Z, [0.041, -0.018, 0.054], [0.029, 0.027, 0.029]), 0.022); // cheeks
  f = smax(f, -ell(a, Y, Z, [0.034, 0.013, 0.094], [0.019, 0.0095, 0.0125]), 0.009);
  f = min(f, ell(a, Y, Z, [0.0335, 0.0115, 0.0745], [0.0165, 0.0085, 0.0125])); // large eyes
  f = smin(f, cap(a, Y, Z, [0.02, 0.0215, 0.0845], [0.05, 0.019, 0.07], 0.0035, 0.003), 0.004); // the lid over them
  f = smin(f, cap(a, Y, Z, [0.012, 0.036, 0.086], [0.057, 0.04, 0.06], 0.0075, 0.005), 0.012);
  // a long nose with a high bridge
  f = smin(f, cap(X, Y, Z, [0, 0.038, 0.08], [0, 0.008, 0.098], 0.012, 0.012), 0.012);
  f = smin(f, cap(X, Y, Z, [0, 0.008, 0.098], [0, -0.017, 0.104], 0.012, 0.0125), 0.01);
  f = smin(f, ell(a, Y, Z, [0.011, -0.02, 0.097], [0.0085, 0.0075, 0.0105]), 0.006);
  f = smin(f, ell(a, Y, Z, [0.08, 0.006, -0.006], [0.011, 0.032, 0.02]), 0.01);
  // beard: close along the jaw, pointed at the chin; moustache swept outwards and up
  const comb = 0.0022 * sin(X * 230 + Y * 60);
  f = smin(
    f,
    limb(
      a,
      Y,
      Z,
      [
        [0.073, 0.028, 0.014, 0.011],
        [0.066, -0.03, 0.022, 0.0155],
        [0.036, -0.08, 0.056, 0.021],
      ],
      0.015,
    ) + comb,
    0.012,
  );
  let c = ell(X, Y, Z, [0, -0.078, 0.07], [0.04, 0.032, 0.031]);
  c = smin(c, cap(X, Y, Z, [0, -0.085, 0.076], [0, -0.124, 0.09], 0.029, 0.012), 0.024) + comb;
  f = smin(f, c, 0.012);
  f = smax(f, -ell(X, Y, Z, [0, -0.052, 0.112], [0.019, 0.004, 0.014]), 0.005);
  f = smin(f, ell(X, Y, Z, [0, -0.059, 0.095], [0.016, 0.006, 0.009]), 0.005);
  f = smin(
    f,
    limb(
      a,
      Y,
      Z,
      [
        [0.004, -0.035, 0.103, 0.0105],
        [0.032, -0.042, 0.089, 0.0125],
        [0.055, -0.038, 0.069, 0.0095],
        [0.068, -0.027, 0.056, 0.0055],
      ],
      0.008,
    ) +
      comb * 0.6,
    0.004,
  );
  let d = f * K;
  // jiretop: a wound band low over the brow and higher behind, the crown round and leaning back, the end of the cloth behind it, a flap down the neck
  const yy = Y - 0.08 + Z * 0.12,
    an = atan2(X, Z + 0.01),
    side = ss(-0.09, 0.09, X);
  let t = ell(X, yy, Z, [0, 0.004, -0.012], [0.1, 0.036, 0.117]) + 0.005 * sin(yy * 120 + an * 2.4);
  t = smin(t, ell(X, yy, Z, [0, 0.034, -0.02], [0.098, 0.052, 0.114]) + 0.0055 * sin(yy * 125 - an * 2.8), 0.012);
  t = smin(t, ell(X, yy, Z, [0, 0.064, -0.034], [0.078, 0.056, 0.092]) + 0.004 * sin(yy * 110 + side * 5), 0.022);
  t = smin(t, ell(X, yy, Z, [0, 0.092, -0.048], [0.036, 0.036, 0.044]), 0.035);
  t = smin(
    t,
    limb(
      X * 0.5,
      yy,
      Z,
      [
        [0, 0.045, -0.115, 0.018],
        [0, 0.058, -0.152, 0.021],
        [0, 0.05, -0.18, 0.012],
      ],
      0.015,
    ) +
      0.004 * sin(X * 170),
    0.02,
  );
  t = smin(
    t,
    limb(
      X * 0.55,
      yy,
      Z,
      [
        [0, -0.01, -0.095, 0.036],
        [0, -0.09, -0.106, 0.036],
        [0, -0.16, -0.118, 0.024],
      ],
      0.02,
    ) +
      0.003 * sin(X * 130),
    0.02,
  );
  // jewel on the brow
  t = smin(t, ell(X, yy, Z, [0, 0.034, 0.1], [0.018, 0.03, 0.012]), 0.004);
  d = min(d, t * K);
  return smin(d, cap(x, y, z, [0, 1.45, -0.008], [0, 1.58, 0.014], 0.072, 0.061), 0.03);
}
if (!only || only === 'horse')
  sculpt((x, y, z) => horse(x / HK, y / HK, z / HK) * HK, './shivaji-horse.json', {
    bx: [-0.21, -0.06, -0.685],
    size: [0.42, 1.12, 1.36],
    neck: 9,
    head: 0,
    step: 0.0082,
    tris: 3700,
  });
if (!only || only === 'rider')
  sculpt(rider, './shivaji-rider.json', {
    bx: [-0.52, 0.13, -0.42],
    size: [1.04, 1.84, 0.86],
    neck: 9,
    head: 0,
    step: 0.0098,
    tris: 3300,
  });
if (!only || only === 'head')
  sculpt(face, './shivaji-head.json', {
    bx: [-0.17, 1.47, -0.26],
    size: [0.34, 0.48, 0.46],
    neck: 9,
    head: 0,
    step: 0.0036,
    tris: 3000,
    e: 0.003,
  });
