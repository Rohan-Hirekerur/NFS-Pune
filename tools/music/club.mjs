// Instruments for the street and house tracks, next to the ones in synth.mjs: a reed, wide synths, a bass, strings, and noises of a street.
import { RATE, rnd, hz, low, high, ring, noise } from './synth.mjs';
const TAU = Math.PI * 2,
  make = (s) => new Float32Array(Math.ceil(s * RATE)),
  kept = new Map(),
  once = (k, f) => {
    if (!kept.has(k)) kept.set(k, f());
    return kept.get(k);
  };
// a saw wave without the harsh mirror tones of a computed one. p: 0 to 1, d: step per sample
const saw = (p, d) => {
  let v = 2 * p - 1;
  if (p < d) {
    const t = p / d;
    v -= t + t - t * t - 1;
  } else if (p > 1 - d) {
    const t = (p - 1) / d;
    v -= t * t + t + t + 1;
  }
  return v;
};
// sanai: the reed that plays at every wedding and temple door in Maharashtra. Nasal, sliding into its notes. notes: [semitones or null for a breath, seconds]
export const sanai = (sa, notes) =>
  once(`sanai${sa}${JSON.stringify(notes)}`, () => {
    const T = notes.reduce((s, n) => s + n[1], 0),
      src = make(T + 0.15);
    let p = rnd(1),
      k = 0,
      t0 = 0,
      e = 0,
      now = (notes.find((n) => n[0] !== null)?.[0] ?? 0) - 1.5;
    for (let i = 0; i < src.length; i++) {
      const t = i / RATE;
      while (k < notes.length - 1 && t >= t0 + notes[k][1]) {
        t0 += notes[k][1];
        k++;
        if (notes[k][0] !== null && notes[k][0] === notes[k - 1][0]) now -= 1.2;
      }
      const [s, d] = notes[k],
        held = t - t0,
        on = s !== null && t < T && held < d - 0.012;
      if (s !== null) now += (s - now) * (1 - Math.exp(-1 / (RATE * 0.016)));
      e += ((on ? 1 : 0) - e) * (1 - Math.exp(-1 / (RATE * (on ? 0.006 : 0.018))));
      const f = hz(now + 0.28 * Math.sin(TAU * 6.1 * t) * Math.min(1, Math.max(0, held - 0.14) / 0.15), sa) / RATE;
      p = (p + f) % 1;
      src[i] = (saw(p, f) * 0.6 + saw((p + 0.31) % 1, f) * -0.45) * e;
    }
    const a = ring(src, 1050, 1.6),
      b = ring(src, 1900, 2.2),
      c = ring(src, 3100, 2.5);
    return high(
      src.map((v, i) => Math.tanh((v * 0.14 + a[i] * 0.95 + b[i] * 0.8 + c[i] * 0.45) * 1.7) * 0.42),
      300,
    );
  });
// a wide chord: five saws for every note, none quite in tune, through a filter that closes. Call it once for each ear
export const stab = (chord, sa, s, { open = 5200, shut = 900, ear = 0, close = 0.12 } = {}) =>
  once(`stab${chord}${sa}${s}${open}${shut}${ear}`, () => {
    const b = make(s + 0.08);
    for (const c of chord)
      for (let q = 0; q < 5; q++) {
        const f = (hz(c, sa) * (1 + (q - 2) * 0.0042 + (ear ? 0.0013 : -0.0013))) / RATE;
        let p = rnd(1);
        for (let i = 0; i < b.length; i++) {
          p += f;
          if (p > 1) p -= 1;
          b[i] += saw(p, f);
        }
      }
    let y = 0,
      z = 0;
    for (let i = 0; i < b.length; i++) {
      const t = i / RATE,
        a = 1 - Math.exp((-TAU * (shut + (open - shut) * Math.exp(-t / close))) / RATE);
      y += a * (b[i] - y);
      z += a * (y - z);
      b[i] = (z * Math.min(1, i / 60) * Math.min(1, (b.length - i) / (0.07 * RATE)) * 0.32) / Math.sqrt(chord.length);
    }
    return high(b, 160);
  });
// strings that swell, as film songs use them
export const strings = (chord, sa, s, ear = 0) =>
  once(`str${chord}${sa}${s}${ear}`, () => {
    const b = make(s + 0.5);
    for (const c of chord)
      for (let q = 0; q < 4; q++) {
        const f = (hz(c, sa) * (1 + rnd(-0.004, 0.004))) / RATE,
          v = rnd(4.6, 5.8),
          ph = rnd(TAU);
        let p = rnd(1);
        for (let i = 0; i < b.length; i++) {
          const g = f * (1 + 0.004 * Math.sin((TAU * v * i) / RATE + ph));
          p += g;
          if (p > 1) p -= 1;
          b[i] += saw(p, g);
        }
      }
    low(low(b, 2600), 4200);
    return high(
      b.map(
        (v, i) => (v * Math.min(1, i / RATE / 0.22) * Math.min(1, (b.length - i) / RATE / 0.5) * 0.2) / chord.length,
      ),
      220,
    );
  });
// house bass: a round tone with a bite at the start
export const growl = (f, s, bite = 1) =>
  once(`growl${Math.round(f * 10)}${s}${bite}`, () => {
    const b = make(s + 0.03),
      d = f / RATE;
    let p = 0,
      y = 0,
      z = 0;
    for (let i = 0; i < b.length; i++) {
      const t = i / RATE,
        a = 1 - Math.exp((-TAU * (170 + 1500 * bite * Math.exp(-t / 0.055))) / RATE);
      p = (p + d) % 1;
      y += a * (saw(p, d) - y);
      z += a * (y - z);
      b[i] =
        Math.tanh((z * 0.9 + Math.sin(TAU * p) * 0.75) * 1.3) *
        Math.min(1, i / 120) *
        Math.min(1, (b.length - i) / (0.028 * RATE)) *
        0.5;
    }
    return b;
  });
export const hat = (s = 0.04) =>
  once(`hat${s}`, () => high(high(noise(s * 5), 7000), 7000).map((v, i) => v * Math.exp(-i / RATE / s) * 0.6));
export const rise = (s) =>
  once(`rise${s}`, () => {
    const n = noise(s);
    let y = 0,
      z = 0;
    return n.map((v, i) => {
      const k = i / n.length,
        a = 1 - Math.exp((-TAU * (400 + 7000 * k * k)) / RATE);
      y += a * (v - y);
      z += a * 0.4 * (y - z);
      return (y - z) * k * k * 0.5;
    });
  });
// a rolling shutter comes down and hits the step
export const shutter = () =>
  once('shutter', () => {
    const b = make(1.5),
      n = noise(1.5),
      a = ring(n, 820, 3),
      c = ring(n, 2350, 4);
    let p = 0;
    for (let i = 0; i < b.length; i++) {
      const t = i / RATE;
      p += (17 + 16 * t) / RATE;
      if (t < 0.8) b[i] = (a[i] + c[i] * 0.8) * Math.exp(-(p % 1) * 5) * (0.25 + 0.7 * t) * 1.5;
      else {
        const u = t - 0.8;
        b[i] = (a[i] * 1.6 + c[i]) * Math.exp(-u / 0.09) * 1.7 + Math.sin(TAU * 74 * u) * Math.exp(-u / 0.12) * 0.7;
      }
    }
    return b;
  });
export const scooter = (s = 0.12) =>
  once(`peep${s}`, () => {
    const b = make(s + 0.02);
    let p = 0,
      q = 0;
    for (let i = 0; i < b.length; i++) {
      p = (p + 415 / RATE) % 1;
      q = (q + 523 / RATE) % 1;
      b[i] = (saw(p, 415 / RATE) + saw(q, 523 / RATE)) * Math.min(1, i / 200) * Math.min(1, (b.length - i) / 700);
    }
    return ring(b, 1500, 0.8).map((v) => Math.tanh(v * 1.6) * 0.3);
  });
