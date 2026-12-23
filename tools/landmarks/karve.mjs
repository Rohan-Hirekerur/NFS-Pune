// Sculpts Maharshi Karve as he stands at Karve Putala: cap, round glasses, full beard, long coat, dhoti, barefoot, the right hand on a stick.
// Measured from two photographs (CREDITS.md). Glasses, buttons, stick and slab are added in parts/h.js, where thin things cost less.
import { cap, cl, ell, mix, sculpt, smax, smin, ss } from './sculpt.mjs';
const { hypot: H, max, min, abs, sin, cos, atan2, sqrt } = Math,
  HEAD = [0, 1.61, 0.045];
// the long coat: narrow shoulders of an old man, belly, straight skirt to above the knee
function coat(x, y, z) {
  let t = ell(x, y, z, [0, 1.3, 0.005], [0.178, 0.23, 0.118]);
  t = smin(t, ell(x, y, z, [0, 1.4, -0.014], [0.238, 0.075, 0.092]), 0.1);
  t = smin(t, ell(x, y, z, [0, 1.1, 0.022], [0.165, 0.19, 0.132]), 0.12);
  t = smin(t, cap(x, y, z, [0, 1.42, -0.005], [0, 1.5, 0.018], 0.075, 0.058), 0.05);
  // creases where the coat is buttoned over the belly, running down from the arms
  t += 0.0055 * sin((y - abs(x) * 0.55) * 75 + sin(x * 14) * 1.3) * ss(1.0, 1.1, y) * ss(1.3, 1.18, y) * cl(z * 12);
  const k = cl((1.1 - y) / 0.55),
    a = atan2(x, z - 0.02),
    rx = mix(0.165, 0.258, k ** 0.95),
    rz = mix(0.13, 0.192, k),
    f = (0.001 + 0.013 * k) * sin(a * 5 + 0.6 + sin(a * 2) * 0.8),
    s = (H(x / rx, (z - 0.02) / rz) - 1) * min(rx, rz) * 0.95 - f;
  let q = smax(s, y - 1.12, 0.06);
  q = smax(q, 0.555 + 0.012 * sin(a * 2 + 0.6) - y, 0.014);
  return smin(t, q, 0.05);
}
// one leg: the dhoti hangs full to the calf, gathered in slanting folds; bare calf and foot below
function leg(x, y, z, s, kx, kz, fx, fz, low) {
  const w = (y * 0.92 + (x - kx) * s * 0.75 + z * 0.35) * 46,
    fold = (0.0135 * sin(w) + 0.003 * sin(w * 2.1 + 1)) * ss(low - 0.02, low + 0.08, y);
  let d = cap(x, y, z, [s * 0.085, 0.68, 0.01], [kx, low + 0.15, kz], 0.12, 0.093) - fold;
  d = smin(d, ell(x, y, z, [kx, low + 0.1, kz - 0.004], [0.082, 0.085, 0.09]) - fold, 0.05);
  let c = cap(x, y, z, [kx, low + 0.12, kz - 0.01], [fx, 0.075, fz], 0.05, 0.031);
  c = smin(c, ell(x, y, z, [mix(kx, fx, 0.4), low - 0.01, mix(kz, fz, 0.4) - 0.012], [0.041, 0.09, 0.046]), 0.03);
  // foot with toes
  c = smin(c, cap(x, y, z, [fx, 0.034, fz - 0.03], [fx + s * 0.018, 0.026, fz + 0.115], 0.036, 0.034), 0.03);
  c = smin(c, ell(x, y, z, [fx + s * 0.02, 0.018, fz + 0.14], [0.046, 0.02, 0.045]), 0.02);
  c += 0.004 * cl((z - fz - 0.13) * 30) * abs(sin((x - fx) * 95));
  c = smax(c, -y, 0.006);
  return min(smin(d, c, 0.012), 9);
}
function sdf(x, y, z) {
  const b = coat(x, y, z);
  let d = b;
  d = smin(d, leg(x, y, z, -1, -0.1, 0.015, -0.118, -0.005, 0.255), 0.008);
  d = smin(d, leg(x, y, z, 1, 0.092, 0.03, 0.085, 0.03, 0.205), 0.008);
  // the end of the dhoti, tucked in front and falling in pleats between the legs
  d = smin(
    d,
    cap(x, y, z, [0.0, 0.62, 0.075], [-0.005, 0.31, 0.085], 0.075, 0.032) - 0.008 * sin(x * 95 + y * 9),
    0.02,
  );
  // his right arm: elbow out and back, forearm forward, the hand on the stick before the body. The left one hangs clear of the coat, hand open
  const cr = (u) => 0.004 * sin(u * 105);
  let r = cap(x, y, z, [-0.222, 1.385, -0.012], [-0.345, 1.165, -0.085], 0.073, 0.06) + cr(y + x * 0.4);
  r = smin(r, cap(x, y, z, [-0.345, 1.165, -0.085], [-0.238, 1.085, 0.195], 0.06, 0.047) + cr(z - y * 0.5), 0.03);
  let h = ell(x, y, z, [-0.216, 1.082, 0.252], [0.033, 0.031, 0.05]);
  h = smin(h, cap(x, y, z, [-0.243, 1.074, 0.284], [-0.184, 1.08, 0.288], 0.027, 0.025), 0.02);
  h += 0.004 * abs(sin((x + 0.213) * 105)) * cl((z - 0.25) * 40);
  h = smin(h, cap(x, y, z, [-0.186, 1.074, 0.24], [-0.182, 1.034, 0.284], 0.012, 0.01), 0.01);
  r = min(r, h);
  let l = cap(x, y, z, [0.222, 1.385, -0.012], [0.34, 1.135, -0.04], 0.073, 0.06) + cr(y - x * 0.4);
  l = smin(l, cap(x, y, z, [0.34, 1.135, -0.04], [0.348, 0.925, 0.115], 0.059, 0.048) + cr(y - z * 0.6), 0.03);
  let g = ell(x, y, z, [0.345, 0.868, 0.152], [0.024, 0.046, 0.038]);
  for (let i = 0; i < 4; i++) {
    const zz = 0.132 + i * 0.021,
      yy = 0.842 + i * 0.01,
      o = i === 3 ? 0.012 : 0;
    g = smin(g, cap(x, y, z, [0.35, yy, zz], [0.344, yy - 0.052, zz + 0.022 + o], 0.012, 0.011), 0.008);
    g = smin(
      g,
      cap(x, y, z, [0.344, yy - 0.052, zz + 0.022 + o], [0.322, yy - 0.088, zz + 0.034 + o], 0.011, 0.009),
      0.006,
    );
  }
  g = smin(g, cap(x, y, z, [0.33, 0.878, 0.178], [0.312, 0.822, 0.215], 0.012, 0.01), 0.01);
  l = min(l, g);
  d = smin(d, r, 0.028);
  d = smin(d, l, 0.028);
  // standing collar, edge of the coat front, breast pocket
  d = min(d, smax(abs(H(x, (z - 0.012) * 0.95) - 0.071) - 0.009, abs(y - 1.468 + z * 0.25) - 0.026, 0.008));
  if (z > 0) {
    d = min(d, max(b - 0.007, abs(x - 0.012) - 0.017, y - 1.44, 0.56 - y));
    d = min(d, max(b - 0.007, abs(x - 0.098) - 0.045, abs(y - 1.318) - 0.007));
  }
  // head, a little larger than life as on the monument
  {
    const K = 1.12,
      X = (x - HEAD[0]) / K,
      Y = (y - HEAD[1]) / K,
      Z = (z - HEAD[2]) / K,
      A = abs(X);
    let f = ell(X, Y, Z, [0, 0.028, -0.012], [0.078, 0.1, 0.094]);
    f = smin(f, ell(X, Y, Z, [0, -0.05, 0.026], [0.053, 0.055, 0.055]), 0.04);
    f = smax(f, -ell(A, Y, Z, [0.082, -0.032, 0.06], [0.03, 0.035, 0.035]), 0.03); // hollow cheeks
    f = smin(f, ell(A, Y, Z, [0.046, -0.004, 0.058], [0.02, 0.013, 0.018]), 0.02); // cheekbones
    f = smax(f, -ell(A, Y, Z, [0.031, 0.021, 0.092], [0.021, 0.013, 0.017]), 0.012); // eyes under the brow
    f = min(f, ell(A, Y, Z, [0.031, 0.019, 0.071], [0.014, 0.009, 0.011]));
    f = smin(f, cap(A, Y, Z, [0.008, 0.041, 0.083], [0.052, 0.042, 0.064], 0.009, 0.006), 0.01);
    f = smin(f, cap(X, Y, Z, [0, 0.03, 0.082], [0, -0.013, 0.108], 0.0095, 0.0125), 0.012); // nose
    f = smin(f, ell(A, Y, Z, [0.012, -0.017, 0.098], [0.009, 0.008, 0.011]), 0.006);
    f = smin(f, ell(A, Y, Z, [0.082, 0.008, -0.006], [0.011, 0.034, 0.02]), 0.01); // ears
    f = smax(f, -ell(A, Y, Z, [0.096, 0.01, 0.002], [0.009, 0.02, 0.011]), 0.006);
    // beard and heavy moustache, combed downwards
    const comb = 0.0028 * sin(X * 210 + sin(Y * 45) * 0.8);
    f = smin(f, cap(A, Y, Z, [0.068, -0.012, 0.012], [0.04, -0.082, 0.052], 0.013, 0.024) + comb, 0.018);
    let bd = ell(X, Y, Z, [0, -0.09, 0.062], [0.056, 0.05, 0.044]);
    bd = smin(bd, ell(X, Y, Z, [0, -0.119, 0.078], [0.047, 0.042, 0.035]), 0.03) + comb;
    f = smin(f, bd, 0.014);
    f = smax(f, -ell(X, Y, Z, [0, -0.057, 0.112], [0.022, 0.0045, 0.012]), 0.005); // mouth
    let m = cap(A, Y, Z, [0.004, -0.036, 0.103], [0.034, -0.047, 0.088], 0.0135, 0.0125);
    m = smin(m, cap(A, Y, Z, [0.034, -0.047, 0.088], [0.055, -0.066, 0.066], 0.0125, 0.006), 0.01) + comb * 0.8;
    f = smin(f, m, 0.005);
    d = smin(d, f * K, 0.018);
    // the cap: stiff cloth, sides leaning in, flat on top with a fold along it, higher in front, the turned-up band in relief
    const t = cl((Y - 0.055) / 0.125),
      yb = Y - 0.058 - Z * 0.12,
      wx = mix(0.0865, 0.062, t),
      wz = mix(0.11, 0.101, t),
      e = (sqrt((X / wx) ** 2 + ((Z + 0.006) / wz) ** 2) - 1) * wx * 0.95,
      top = yb - 0.1 - Z * 0.19 + 0.004 * ss(0.02, 0.006, A);
    let c = smax(e, top, 0.007);
    c = smax(c, -yb, 0.004);
    const band = smax(smax(e - 0.006, yb - 0.055 - Z * 0.24, 0.003), 0.001 - yb, 0.003);
    d = min(d, c * K, band * K);
  }
  return d;
}
sculpt(sdf, './karve.json', {
  bx: [-0.45, -0.03, -0.26],
  size: [0.9, 1.96, 0.66],
  neck: 1.44,
  head: 2,
  step: 0.0105,
  tris: 3900,
});
// where the thin things go that parts/h.js adds: the front of the coat, from the collar to the hem
if (process.argv.includes('--front'))
  for (let y = 1.42; y > 0.56; y -= 0.12) {
    let z = 0.4;
    while (sdf(0.012, y, z) > 0.0005) z -= 0.001;
    console.log(y.toFixed(2), z.toFixed(3));
  }
