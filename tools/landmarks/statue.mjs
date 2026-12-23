// Sculpts the standing figure as a distance field. Meshed and packed by sculpt.mjs.
import { cap, cl, ell, sculpt, smax, smin, ss } from './sculpt.mjs';
const { hypot: H, max, min, abs, sin, cos, atan2, sqrt } = Math;
const HEAD = [0.015, 1.665, 0.03];
function body(x, y, z) {
  let t = ell(x, y, z, [0, 1.32, 0], [0.185, 0.23, 0.125]);
  t = smin(t, ell(x, y, z, [0, 1.43, -0.005], [0.225, 0.085, 0.1]), 0.09);
  t = smin(t, ell(x, y, z, [0, 1.36, 0.045], [0.15, 0.11, 0.1]), 0.05);
  t = smin(t, ell(x, y, z, [0, 1.08, 0.0], [0.155, 0.16, 0.115]), 0.1);
  return smin(t, cap(x, y, z, [0, 1.46, -0.005], [0.01, 1.6, 0.015], 0.072, 0.062), 0.05);
}
function skirt(x, y, z) {
  // flared angarkha: pleats deepen towards the hem, cloth is lifted by the raised knee
  const k = cl((1.08 - y) / 0.62),
    cx = 0.03 * k,
    cz = 0.05 * k,
    a = atan2(x - cx, z - cz),
    lift = 0.235 * ss(1.06, 0.84, y) * max(0, cos(a - 0.74)) ** 3 + 0.05 * k * max(0, cos(a - 0.74)),
    r =
      0.135 +
      0.175 * k ** 1.15 +
      lift +
      (0.004 + 0.03 * k) * sin(a * 13 + 2.2 * sin(a * 2.3) + k * 1.4) +
      0.012 * k * sin(a * 29 + 1),
    d = (H(x - cx, (z - cz) * 1.13) - r) * 0.62,
    hem = 0.45 + 0.03 * sin(a * 3 + 0.8) + 0.13 * max(0, cos(a - 0.8)) ** 2;
  let q = smax(d, y - 1.1, 0.05);
  q = smax(q, hem - y, 0.02);
  return smax(q, -(d + 0.045) - max(0, y - 0.8) * 9, 0.01);
}
function sdf(x, y, z) {
  const b = body(x, y, z);
  let d = smin(b, skirt(x, y, z), 0.05);
  // legs: straight one to the viewer's left, bent one on the rock
  let l = cap(x, y, z, [-0.1, 0.95, 0], [-0.155, 0.52, 0.04], 0.1, 0.066);
  l = smin(l, cap(x, y, z, [-0.155, 0.52, 0.04], [-0.19, 0.1, -0.02], 0.064, 0.043), 0.03);
  l = smin(l, ell(x, y, z, [-0.17, 0.38, 0.0], [0.06, 0.12, 0.068]), 0.04);
  l = smin(l, cap(x, y, z, [-0.19, 0.055, -0.05], [-0.235, 0.04, 0.13], 0.047, 0.032), 0.03);
  l = smin(l, cap(x, y, z, [-0.235, 0.04, 0.13], [-0.25, 0.085, 0.2], 0.026, 0.008), 0.02);
  let r = cap(x, y, z, [0.08, 0.95, 0.02], [0.285, 0.8, 0.31], 0.115, 0.082);
  r = smin(r, cap(x, y, z, [0.285, 0.8, 0.31], [0.3, 0.36, 0.23], 0.07, 0.045), 0.03);
  r = smin(r, ell(x, y, z, [0.295, 0.6, 0.25], [0.062, 0.12, 0.07]), 0.04);
  r = smin(r, cap(x, y, z, [0.3, 0.315, 0.2], [0.34, 0.295, 0.37], 0.047, 0.032), 0.03);
  r = smin(r, cap(x, y, z, [0.34, 0.295, 0.37], [0.355, 0.345, 0.44], 0.026, 0.008), 0.02);
  for (const [c, q] of [
    [[-0.19, 0.15, -0.02], 0.052],
    [[0.3, 0.4, 0.232], 0.053],
  ]) {
    const e = max(H(x - c[0], z - c[2]) - q - 0.004 * sin((y - c[1]) * 160), abs(y - c[1]) - 0.045);
    d = min(d, smax(e, e, 0.01));
  }
  d = smin(d, l, 0.02);
  d = smin(d, r, 0.035);
  // arms with gathered sleeves
  const sl = 0.004 * sin(y * 95 + x * 40);
  let ar = cap(x, y, z, [-0.21, 1.435, -0.005], [-0.385, 1.2, -0.005], 0.075, 0.057) + sl;
  ar = smin(ar, cap(x, y, z, [-0.385, 1.2, -0.005], [-0.465, 0.985, 0.13], 0.054, 0.036) + sl, 0.03);
  ar = smin(ar, ell(x, y, z, [-0.478, 0.945, 0.155], [0.038, 0.05, 0.042]), 0.02);
  let al = cap(x, y, z, [0.21, 1.435, -0.005], [0.375, 1.2, -0.05], 0.075, 0.057) + sl;
  al = smin(al, cap(x, y, z, [0.375, 1.2, -0.05], [0.345, 0.98, 0.17], 0.054, 0.036) + sl, 0.03);
  al = smin(al, ell(x, y, z, [0.338, 0.945, 0.205], [0.04, 0.045, 0.045]), 0.02);
  d = smin(d, min(ar, al), 0.035);
  for (const c of [
    [-0.45, 1.02, 0.105],
    [0.349, 1.02, 0.135],
  ])
    d = min(d, ell(x, y, z, c, [0.047, 0.018, 0.047]));
  // belt, hanging sash, shawl across the chest, open collar
  const wrap = min(b, 9);
  d = min(d, max(wrap - 0.024 - 0.004 * sin(y * 210 + x * 22), abs(y - 1.07 - x * 0.05) - 0.048));
  d = min(d, max(wrap - 0.02 - 0.004 * sin((x * 0.75 - y * 0.66) * 190), abs(x * 0.8 + (y - 1.27) * 0.62) - 0.038));
  const sw = 0.018 * sin(y * 11),
    sk = skirt(x, y, z);
  d = min(
    d,
    smax(
      max(sk - 0.03 - 0.005 * sin(x * 150), abs(x + 0.045 + sw + (1 - y) * 0.05) - 0.045 - (1.05 - y) * 0.035),
      max(0.62 - y, y - 1.08),
      0.015,
    ),
  );
  if (z > 0) d = min(d, max(b - 0.012, abs(abs(x) - 0.03 - max(0, y - 1.3) * 0.2) - 0.009, y - 1.5, 1.1 - y));
  d = min(d, max(abs(H(x, (y - 1.475 + z * 0.45) * 1.4, z * 0.95) - 0.1) - 0.012, abs(y - 1.475 + z * 0.45) - 0.02));
  // head, looking slightly to the viewer's right
  {
    const [cx, cy, cz] = HEAD,
      A = 0.3,
      X0 = x - cx,
      Z0 = z - cz,
      X = X0 * cos(A) - Z0 * sin(A),
      Z = X0 * sin(A) + Z0 * cos(A),
      Y = y - cy;
    let h = ell(X, Y, Z, [0, 0.03, -0.005], [0.079, 0.1, 0.092]);
    h = smin(h, ell(X, Y, Z, [0, -0.045, 0.028], [0.052, 0.058, 0.055]), 0.04);
    h = smin(h, cap(X, Y, Z, [0, 0.025, 0.083], [0, -0.012, 0.106], 0.009, 0.0145), 0.014);
    h = smin(h, ell(X, Y, Z, [0, 0.038, 0.078], [0.055, 0.01, 0.016]), 0.012);
    for (const s of [-1, 1]) {
      h = smax(h, -ell(X, Y, Z, [s * 0.031, 0.016, 0.092], [0.016, 0.009, 0.012]), 0.012);
      h = min(h, ell(X, Y, Z, [s * 0.031, 0.016, 0.076], [0.014, 0.008, 0.01]));
      h = smin(h, cap(X, Y, Z, [s * 0.006, -0.026, 0.095], [s * 0.05, -0.022, 0.07], 0.011, 0.006), 0.008);
      h = smin(h, cap(X, Y, Z, [s * 0.05, -0.022, 0.07], [s * 0.066, -0.004, 0.056], 0.006, 0.002), 0.006);
    }
    h = smin(h, ell(X, Y, Z, [0, -0.085, 0.052], [0.037, 0.04, 0.034]), 0.022);
    h = smin(h, cap(X, Y, Z, [-0.068, -0.02, 0.01], [-0.03, -0.085, 0.045], 0.014, 0.016), 0.02);
    h = smin(h, cap(X, Y, Z, [0.068, -0.02, 0.01], [0.03, -0.085, 0.045], 0.014, 0.016), 0.02);
    d = smin(d, h, 0.02);
    // jiretop: wound folds, peak, jewel and plume
    const yy = Y - 0.085 + Z * 0.22,
      tf = 0.0045 * sin(yy * 170 + atan2(X, Z) * 2);
    let t = ell(X, yy, Z, [0, 0, -0.012], [0.108, 0.05, 0.122]) + tf;
    t = smin(t, ell(X, yy, Z, [0, 0.04, -0.02], [0.082, 0.055, 0.092]), 0.03);
    t = smin(t, cap(X, yy, Z, [0, 0.07, -0.02], [0.0, 0.155, 0.01], 0.04, 0.009), 0.035);
    t = min(t, ell(X, yy, Z, [0, 0.03, 0.1], [0.018, 0.03, 0.012]));
    t = min(t, cap(X, yy, Z, [0, 0.05, 0.1], [0, 0.13, 0.085], 0.009, 0.004));
    t = smin(t, cap(X, yy, Z, [-0.07, 0.03, -0.09], [-0.19, 0.095, -0.12], 0.016, 0.035), 0.03);
    t = smin(t, cap(X, yy, Z, [0, -0.01, -0.11], [0.0, -0.17, -0.12], 0.035, 0.03), 0.03);
    d = min(d, t);
  }
  // shield slung on the back
  {
    const c = [-0.13, 1.37, -0.17],
      n = [-0.25, 0.1, -0.96],
      q = (x - c[0]) * n[0] + (y - c[1]) * n[1] + (z - c[2]) * n[2],
      r2 = sqrt(max(0, (x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2 - q * q));
    d = min(
      d,
      max(abs(q + r2 * r2 * 0.55) - 0.017, r2 - 0.27),
      max(abs(q + r2 * r2 * 0.55) - 0.028, abs(r2 - 0.255) - 0.015),
      ell(x, y, z, [c[0] + n[0] * 0.02, c[1] + n[1] * 0.02, c[2] + n[2] * 0.02], [0.05, 0.05, 0.05]),
    );
  }
  // rock under the raised foot, uneven ground
  let g = ell(x, y, z, [0.3, 0.06, 0.2], [0.21, 0.205, 0.27]) + 0.02 * sin(x * 21 + z * 9) * sin(y * 17 + z * 13);
  g = smax(g, y - 0.262 + 0.05 * (z - 0.2), 0.03);
  g = smin(
    g,
    max(ell(x, y, z, [0.02, -0.02, 0.05], [0.52, 0.06, 0.4]) + 0.008 * sin(x * 25) * sin(z * 23), -0.05 - y),
    0.05,
  );
  return min(d, g);
}
sculpt(sdf, './statue.json', {
  bx: [-0.62, -0.03, -0.5],
  size: [1.24, 2.02, 1.06],
  neck: 1.5,
  head: 1.3,
  step: +(process.argv[2] ?? 0.0135),
  tris: +(process.argv[3] ?? 3300),
});
