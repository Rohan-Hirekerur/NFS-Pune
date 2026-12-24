// Cuts a horn out of a recording: how it sets in, and then a loop that can be held for any time. Which stretch of which recording: HORNS in cast.mjs.
import { SR, fft, read, smooth } from './dsp.mjs';
import { filter } from './voice.mjs';
const LOUD = 0.13, // what every horn is brought to, as the ear weighs it
  LOOK = Math.round(SR * 0.035), // so much of both ends is compared
  FADE = Math.round(SR * 0.03);
// How loud it is to the ear: low notes count less (the A curve)
function weigh(x, a, b) {
  const n = 1 << Math.min(15, Math.floor(Math.log2(b - a))),
    re = new Float64Array(n),
    im = new Float64Array(n);
  for (let i = 0; i < n; i++) re[i] = x[a + i] * Math.sqrt(8 / 3) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
  fft(re, im);
  let s = 0;
  for (let i = 1; i < n / 2; i++) {
    const f = ((i * SR) / n) ** 2,
      A = (1.2589 * 148693636 * f * f) / ((f + 424.36) * Math.sqrt((f + 11599.29) * (f + 544496.41)) * (f + 148693636));
    s += 2 * (re[i] ** 2 + im[i] ** 2) * A * A;
  }
  return Math.sqrt(s) / n;
}
// Where the steady part repeats itself best. Two notes that are not in tune with each other come round together only at certain lengths.
function turn(x, a, b) {
  let best = { fit: -1 };
  const short = Math.min(0.75 * (b - a), SR * 0.9);
  for (let s = a + FADE; s < b - LOOK - short; s += Math.round(SR * 0.011))
    for (let e = s + Math.round(short); e < b - LOOK; e += 2) {
      let q = 0,
        p = 0,
        r = 0;
      for (let i = 0; i < LOOK; i += 3) {
        q += x[s + i] * x[e + i];
        p += x[s + i] ** 2;
        r += x[e + i] ** 2;
      }
      const fit = q / Math.sqrt(p * r + 1e-12);
      if (fit > best.fit) best = { fit, s, e };
    }
  return best;
}
export function hoot({ file, from, to, a, b, low = 9000, rate = 1 }, dir) {
  const S = (t) => Math.round((t - from) * SR);
  let x = Float64Array.from(read(dir + file, from, to ?? b + 0.05));
  x = filter(filter(x, 'high', 140), 'low', low);
  for (let i = 0; i < 48; i++) x[i] *= i / 48; // no click where it was cut
  const scale = (y, p, q) => {
    const k = LOUD / weigh(y, p, q),
      top = y.reduce((m, v) => Math.max(m, Math.abs(v)), 0) * k;
    return { y: y.map((v) => (top > 0.95 ? Math.tanh(v * k) : v * k)), top };
  };
  if (to) {
    const n = x.length;
    for (let i = 0; i < 480; i++) x[n - 1 - i] *= i / 480;
    const { y, top } = scale(x, 0, n);
    return { y, lead: 0, loop: false, said: `sounds once, peak ${top.toFixed(2)}` };
  }
  // even in loudness while it is held, without touching how it sets in
  const env = x.map((v) => v * v),
    A = S(a);
  smooth(env, Math.round(SR * 0.12));
  const level = Math.sqrt(env[Math.round((A + S(b)) / 2)]);
  x = x.map((v, i) => v * (level / Math.sqrt(env[Math.max(A + 2400, Math.min(i, S(b) - 3000))])));
  const { s, e, fit } = turn(x, A, S(b)),
    y = x.slice(0, e);
  // the end runs into what stands before the beginning of the loop
  for (let i = 0; i < FADE; i++) {
    const k = (i + 0.5) / FADE;
    y[e - FADE + i] = y[e - FADE + i] * (1 - k) + x[s - FADE + i] * k;
  }
  const done = scale(y, s, e);
  return {
    y: done.y,
    lead: s,
    loop: true,
    said: `loop of ${((e - s) / SR).toFixed(2)} s from ${(s / SR).toFixed(2)}, fit ${fit.toFixed(3)}, peak ${done.top.toFixed(2)}, played at ${rate}`,
  };
}
