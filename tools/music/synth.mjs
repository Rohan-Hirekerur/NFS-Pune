// Instruments made of numbers, for music that belongs to the game. Everything is rendered into a loop: what rings on past the end is heard at the start again, so there is no seam.
import fs from 'node:fs';
export const RATE = 44100;
const TAU = Math.PI * 2;
let seed = 11;
export const rnd = (a = 1, b) => {
  seed = (seed * 16807) % 2147483647;
  const r = seed / 2147483647;
  return b === undefined ? r * a : a + r * (b - a);
};
export const hz = (semis, sa) => sa * 2 ** (semis / 12),
  make = (s) => new Float32Array(Math.ceil(s * RATE)),
  cache = new Map(),
  once = (k, f) => {
    if (!cache.has(k)) cache.set(k, f());
    return cache.get(k);
  };
const strike = (n, k, tau) => Math.exp(-n / RATE / tau) * (n < k ? n / k : 1);
// one pole filters, applied to a whole sound
export const low = (b, f) => {
    const a = 1 - Math.exp((-TAU * f) / RATE);
    let y = 0;
    for (let i = 0; i < b.length; i++) b[i] = y += a * (b[i] - y);
    return b;
  },
  high = (b, f) => {
    const a = 1 - Math.exp((-TAU * f) / RATE);
    let y = 0;
    for (let i = 0; i < b.length; i++) {
      y += a * (b[i] - y);
      b[i] -= y;
    }
    return b;
  };
// a filter that rings at f; q: how long
export const ring = (b, f, q) => {
  const w = (TAU * f) / RATE,
    al = Math.sin(w) / (2 * q),
    a0 = 1 + al,
    c = (-2 * Math.cos(w)) / a0,
    d = (1 - al) / a0,
    g = al / a0;
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  const o = new Float32Array(b.length);
  for (let i = 0; i < b.length; i++) {
    const x = b[i],
      y = g * (x - x2) - c * y1 - d * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    o[i] = y;
  }
  return o;
};
export const noise = (s) => {
  const b = make(s);
  for (let i = 0; i < b.length; i++) b[i] = rnd(-1, 1);
  return b;
};
const partials = (s, list) => {
  const b = make(s);
  for (const [f, amp, tau, rise = 60, ph = rnd(TAU)] of list) {
    if (f > 15000) continue;
    const w = (TAU * f) / RATE;
    for (let i = 0; i < b.length; i++) b[i] += Math.sin(w * i + ph) * amp * strike(i, rise, tau);
  }
  return b;
};

// tanpura: the bridge makes the overtones bloom one after the other, from high to low, long after the finger has left the string
export const tanpura = (f) =>
  once(`tan${f}`, () => {
    const s = 6,
      b = make(s),
      N = Math.min(26, Math.floor(6000 / f));
    for (let k = 1; k <= N; k++) {
      const w = (TAU * f * k * (1 + 0.00004 * k * k)) / RATE,
        ph = rnd(TAU);
      for (let i = 0; i < b.length; i++) {
        const t = i / RATE,
          at = 2.5 + 15 * Math.exp(-t / 0.9),
          bloom = Math.exp(-(((k - at) / (2.2 + at * 0.35)) ** 2));
        b[i] +=
          Math.sin(w * i + ph) *
          (0.5 * bloom + 0.35 / k) *
          Math.exp(-t / (2.6 / (1 + k * 0.05))) *
          Math.min(1, t / 0.012);
      }
    }
    return b.map((v) => v * 0.18);
  });
// santoor: a light hammer on three strings that are never quite in tune with each other
export const santoor = (f) =>
  once(`san${Math.round(f * 10)}`, () => {
    const l = [];
    for (const d of [-0.0011, 0.0002, 0.0013])
      for (let k = 1; k <= 12; k++)
        l.push([
          f * k * Math.sqrt(1 + 0.00035 * k * k) * (1 + d),
          (Math.abs(Math.sin(k * 0.37 * Math.PI)) + 0.15) / k ** 1.25,
          (1.5 / (1 + 0.42 * (k - 1))) * (330 / f) ** 0.4,
          25,
        ]);
    const b = partials(2.8, l),
      c = ring(noise(0.02), 3200, 1.2);
    c.forEach((v, i) => {
      b[i] += v * 0.5 * (1 - i / c.length);
    });
    return b.map((v) => v * 0.16);
  });
// electric piano: soft, for chords under everything
export const keys = (f) =>
  once(`key${Math.round(f * 10)}`, () => {
    const b = make(4.2),
      w = (TAU * f) / RATE;
    for (let i = 0; i < b.length; i++) {
      const t = i / RATE;
      b[i] =
        Math.sin(
          w * i + 0.9 * Math.exp(-t / 0.5) * Math.sin(w * i) + 0.12 * Math.exp(-t / 0.08) * Math.sin(w * 7 * i),
        ) *
        Math.exp(-t / 1.7) *
        Math.min(1, t / 0.012) *
        (1 + 0.08 * Math.sin(TAU * 4.1 * t)) *
        0.2;
    }
    return b;
  });
export const bass = (f, s) => {
  const b = make(s + 0.12),
    w = (TAU * f) / RATE;
  for (let i = 0; i < b.length; i++) {
    const t = i / RATE,
      e = Math.min(1, t / 0.014) * Math.exp(-t / 1.6) * Math.min(1, (b.length - i) / (0.1 * RATE));
    b[i] = (Math.sin(w * i) + 0.34 * Math.sin(2 * w * i) + 0.12 * Math.sin(3 * w * i)) * e * 0.42;
  }
  return b;
};
// tabla: the black spot on the skin makes its overtones true multiples, which is why it sings
export const na = (sa) =>
  once(`na${sa}`, () => {
    const b = partials(0.5, [
        [sa, 0.25, 0.1, 20],
        [sa * 2, 0.8, 0.13, 20],
        [sa * 3, 0.6, 0.1, 20],
        [sa * 4, 0.3, 0.06, 20],
        [sa * 5, 0.2, 0.04, 20],
      ]),
      c = ring(noise(0.012), 2600, 0.8);
    c.forEach((v, i) => {
      b[i] += v * 1.2;
    });
    return b.map((v) => v * 0.3);
  });
export const tin = (sa) =>
  once(`tin${sa}`, () =>
    partials(0.9, [
      [sa, 0.9, 0.3, 30],
      [sa * 2, 0.35, 0.2, 30],
      [sa * 3, 0.12, 0.1, 30],
    ]).map((v) => v * 0.28),
  );
export const ge = (f, up = 1.32) =>
  once(`ge${f}${up}`, () => {
    const b = make(0.7);
    let p = 0;
    for (let i = 0; i < b.length; i++) {
      const t = i / RATE;
      p += (TAU * f * (1 + (up - 1) * (1 - Math.exp(-t / 0.09)))) / RATE;
      b[i] = (Math.sin(p) + 0.25 * Math.sin(2 * p)) * Math.exp(-t / 0.2) * Math.min(1, t / 0.004) * 0.55;
    }
    return b;
  });
export const ka = () =>
  once('ka', () => ring(noise(0.05), 900, 0.7).map((v, i) => v * Math.exp(-i / RATE / 0.012) * 0.8));
export const kick = (f = 46, s = 0.3, drive = 1) =>
  once(`kick${f}${s}${drive}`, () => {
    const b = make(s * 3);
    let p = 0;
    for (let i = 0; i < b.length; i++) {
      const t = i / RATE;
      p += (TAU * (f + 95 * Math.exp(-t / 0.028))) / RATE;
      b[i] = Math.tanh(Math.sin(p) * Math.exp(-t / s) * drive * 1.3) * 0.62;
    }
    return b;
  });
export const brush = () =>
  once('brush', () => {
    const b = high(low(noise(0.22), 5200), 900);
    return b.map((v, i) => v * Math.min(1, i / 300) * Math.exp(-i / RATE / 0.05) * 0.32);
  });
// a drop that falls into a puddle: the pitch rises as the bubble closes
export const drip = (f) => {
  const b = make(0.16);
  let p = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / RATE;
    p += (TAU * f * (1 + 2.2 * t)) / RATE;
    b[i] = Math.sin(p) * Math.exp(-t / 0.022) * Math.min(1, t / 0.002) * 0.3;
  }
  return b;
};
// bansuri: notes [semitones, seconds], one breath, gliding from note to note
export function bansuri(sa, notes) {
  const T = notes.reduce((s, n) => s + n[1], 0),
    b = make(T + 0.35),
    air = ring(noise(T + 0.35), sa * 2, 1.1),
    at = [];
  let t0 = 0;
  for (const [s, d] of notes) {
    at.push([t0, s, d]);
    t0 += d;
  }
  let p = 0,
    k = 0,
    now = notes[0][0] - 0.7;
  for (let i = 0; i < b.length; i++) {
    const t = i / RATE;
    while (k + 1 < at.length && t >= at[k + 1][0]) k++;
    const [t1, s, d] = at[k],
      held = t - t1;
    now += (s - now) * (1 - Math.exp(-1 / (RATE * 0.045)));
    const vib = 0.16 * Math.min(1, Math.max(0, held - 0.35) / 0.7) * Math.sin(TAU * 4.9 * t),
      e =
        Math.min(1, t / 0.11) *
        Math.min(1, Math.max(0, T + 0.3 - t) / 0.4) *
        (0.86 + 0.14 * Math.sin(Math.PI * Math.min(1, held / d)));
    p += (TAU * hz(now + vib, sa)) / RATE;
    b[i] =
      (Math.sin(p) + 0.3 * Math.sin(2 * p + 0.4) + 0.13 * Math.sin(3 * p) + 0.03 * Math.sin(4 * p)) * e * 0.26 +
      air[i] * e * (0.05 + 0.2 * Math.exp(-held / 0.05));
  }
  return b;
}
// dhol of a Ganpati procession: the deep side booms, the high side cracks
export const dhol = () =>
  once('dhol', () => {
    const b = make(0.75);
    let p = 0;
    const c = ring(noise(0.05), 420, 1);
    for (let i = 0; i < b.length; i++) {
      const t = i / RATE;
      p += (TAU * (62 + 58 * Math.exp(-t / 0.035))) / RATE;
      b[i] =
        Math.tanh(
          (Math.sin(p) + 0.6 * Math.sin(1.59 * p) + 0.45 * Math.sin(2.14 * p) * Math.exp(-t / 0.07)) *
            2.2 *
            Math.exp(-t / 0.15),
        ) *
          0.55 +
        (c[i] ?? 0) * 2.4;
    }
    return high(b, 55);
  });
export const tili = () =>
  once('tili', () => {
    const b = partials(0.25, [
        [330, 0.5, 0.05, 12],
        [525, 0.4, 0.04, 12],
        [760, 0.25, 0.03, 12],
      ]),
      c = ring(noise(0.06), 1900, 0.9);
    c.forEach((v, i) => {
      b[i] += v * 1.4 * Math.exp(-i / RATE / 0.015);
    });
    return b.map((v) => v * 0.42);
  });
// tasha: a copper bowl with a tight skin and two canes, dry and bright
export const tasha = (v) =>
  once(`tasha${v}`, () => {
    const n = noise(0.16),
      a = ring(n, 1150 + v * 60, 3),
      c = ring(n, 2700 + v * 90, 2.2);
    return a.map((x, i) => (x * 1.6 + c[i] * 1.5) * Math.exp(-i / RATE / (0.024 + 0.002 * v)) * 0.95);
  });
export const zanj = (open = 0.5) =>
  once(`zanj${open}`, () =>
    high(
      partials(
        open * 3,
        [413, 587, 845, 1187, 1613, 2239, 3121, 4303, 5903, 7411].map((f, i) => [
          f * 1.9,
          0.12,
          open / (1 + i * 0.13),
          40,
        ]),
      ),
      2500,
    ).map((v) => v * 0.45),
  );
export const clap = () =>
  once('clap', () => {
    const n = ring(noise(0.3), 1500, 0.9),
      b = make(0.3);
    for (const [d, g] of [
      [0, 0.6],
      [0.011, 0.7],
      [0.023, 1],
    ]) {
      const o = Math.round(d * RATE);
      for (let i = 0; i + o < b.length; i++) b[i + o] += n[i] * g * Math.exp(-i / RATE / (g === 1 ? 0.075 : 0.006));
    }
    return b.map((v) => v * 1.5);
  });
// 808: a kick that turns into a bass note
export const deep = (f, s) => {
  const b = make(s);
  let p = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / RATE;
    p += (TAU * (f + 70 * Math.exp(-t / 0.022))) / RATE;
    b[i] = Math.tanh(Math.sin(p) * 2.1) * Math.exp(-t / 0.75) * Math.min(1, (b.length - i) / 900) * 0.55;
  }
  return b;
};
// tutari: the curved horn that announces a king. Lips slide up into every note. notes: [semitones, seconds]
export function tutari(sa, notes) {
  const T = notes.reduce((s, n) => s + n[1], 0),
    b = make(T + 0.12);
  let p = 0,
    k = 0,
    t0 = 0,
    now = notes[0][0] - 5;
  for (let i = 0; i < b.length; i++) {
    const t = i / RATE;
    while (k < notes.length - 1 && t >= t0 + notes[k][1]) {
      t0 += notes[k][1];
      k++;
      now -= 1.5;
    }
    const held = t - t0,
      [s, d] = notes[k];
    now += (s - now) * (1 - Math.exp(-1 / (RATE * 0.028)));
    const e =
        Math.min(1, held / 0.035) * Math.min(1, Math.max(0, (k === notes.length - 1 ? T + 0.1 : t0 + d) - t) / 0.05),
      br = 2 + 9 * Math.min(1, held / 0.12) * e;
    p += (TAU * hz(now + 0.18 * Math.sin(TAU * 5.6 * t) * Math.min(1, held / 0.4), sa)) / RATE;
    let v = 0;
    for (let h = 1; h <= 12; h++) v += (Math.sin(p * h) / h ** 0.75) * Math.exp(-(((h - 3.2) / br) ** 2));
    b[i] = Math.tanh(v * 0.8) * e * 0.33;
  }
  return b;
}
// a crowd that shouts one syllable: many throats, none of them in tune
export const shout = (f = 190, vowel = [560, 1750, 2500], s = 0.32) =>
  once(`shout${f}${vowel}${s}`, () => {
    const src = make(s + 0.1);
    for (let q = 0; q < 14; q++) {
      const g = f * rnd(0.78, 1.34),
        late = rnd(0.035);
      let p = rnd(TAU);
      for (let i = 0; i < src.length; i++) {
        const t = i / RATE - late;
        if (t < 0) continue;
        p += (g * (1 + 0.12 * Math.exp(-t / 0.05) - 0.25 * (t / s) ** 2)) / RATE;
        src[i] += ((p % 1) * 2 - 1) * Math.min(1, t / 0.018) * Math.max(0, 1 - t / s) * 0.09;
      }
    }
    const h = noise(s + 0.1);
    for (let i = 0; i < src.length; i++) src[i] += h[i] * 0.08 * Math.max(0, 1 - i / RATE / s);
    const o = make(s + 0.1);
    vowel.forEach((v, j) =>
      ring(src, v, 5 - j).forEach((x, i) => {
        o[i] += x * [2.6, 1.7, 1][j];
      }),
    );
    return o;
  });

// the loop: a left and a right side, plus what goes into the room
export class Mix {
  constructor(seconds) {
    this.n = Math.round(seconds * RATE);
    this.l = new Float32Array(this.n);
    this.r = new Float32Array(this.n);
    this.room = new Float32Array(this.n);
  }
  // at: seconds; gain; pan: -1 left to 1 right; wet: how much of it the room answers
  add(b, at, gain = 1, pan = 0, wet = 0.2) {
    const o = Math.round(at * RATE),
      l = gain * Math.cos(((pan + 1) * Math.PI) / 4) * 1.414,
      r = gain * Math.sin(((pan + 1) * Math.PI) / 4) * 1.414,
      w = gain * wet,
      n = this.n;
    for (let i = 0; i < b.length; i++) {
      const k = (((i + o) % n) + n) % n,
        v = b[i];
      this.l[k] += v * l;
      this.r[k] += v * r;
      this.room[k] += v * w;
    }
  }
  // Everything quieter for a moment when the kick lands, as a compressor would do. times: seconds
  duck(times, depth = 0.3, back = 0.16) {
    for (const t of times) {
      const o = Math.round(t * RATE);
      for (let i = 0; i < back * RATE * 2; i++) {
        const g = 1 - depth * Math.exp(-i / RATE / back) * Math.min(1, i / 90),
          k = (i + o) % this.n;
        this.l[k] *= g;
        this.r[k] *= g;
      }
    }
  }
  // drive: how hard the loudest moments are pressed down, which lifts everything else.
  // a room made of eight delays that feed each other. The loop is played twice, and the second round is kept, so that the end already rings when it starts
  finish({ size = 1, decay = 0.8, dark = 3800, level = 1, top = 16000, peak = 0.89, drive = 1.15 } = {}) {
    const D = [1557, 1617, 1491, 1422, 1277, 1356, 1188, 1116].map((v) => Math.round(v * size * 1.9)),
      L = D.map((v) => new Float32Array(v)),
      y = new Float32Array(8),
      a = 1 - Math.exp((-TAU * dark) / RATE),
      at = new Int32Array(8),
      n = this.n;
    for (let i = -n; i < n; i++) {
      const x = this.room[(i + n) % n];
      let s = 0;
      for (let k = 0; k < 8; k++) {
        const v = L[k][at[k]];
        y[k] += a * (v - y[k]);
        s += y[k];
      }
      s *= 0.25;
      let ol = 0,
        or = 0;
      for (let k = 0; k < 8; k++) {
        L[k][at[k]] = x + (y[k] - s) * decay;
        if (++at[k] === D[k]) at[k] = 0;
        if (k & 1) ol += y[k];
        else or += y[k];
      }
      if (i >= 0) {
        this.l[i] += ol * 0.35 * level;
        this.r[i] += or * 0.35 * level;
      }
    }
    for (const c of [this.l, this.r]) {
      let m = 0;
      for (const v of c) m += v;
      m /= n;
      for (let i = 0; i < n; i++) c[i] -= m;
    }
    if (top < 16000) {
      low(this.l, top);
      low(this.r, top);
    }
    let max = 0;
    for (let i = 0; i < n; i++) max = Math.max(max, Math.abs(this.l[i]), Math.abs(this.r[i]));
    const g = drive / max,
      P = Math.tanh(drive);
    for (let i = 0; i < n; i++) {
      this.l[i] = (Math.tanh(this.l[i] * g) / P) * peak;
      this.r[i] = (Math.tanh(this.r[i] * g) / P) * peak;
    }
    return this;
  }
  // lap: seconds from the other end of the loop on both sides, see src/game/music.js
  save(f, lap = 0.25) {
    const o = Math.round(lap * RATE),
      n = this.n + 2 * o,
      b = Buffer.alloc(44 + n * 4);
    b.write('RIFF', 0);
    b.writeUInt32LE(36 + n * 4, 4);
    b.write('WAVEfmt ', 8);
    b.writeUInt32LE(16, 16);
    b.writeUInt16LE(1, 20);
    b.writeUInt16LE(2, 22);
    b.writeUInt32LE(RATE, 24);
    b.writeUInt32LE(RATE * 4, 28);
    b.writeUInt16LE(4, 32);
    b.writeUInt16LE(16, 34);
    b.write('data', 36);
    b.writeUInt32LE(n * 4, 40);
    for (let i = 0; i < n; i++) {
      const k = (i - o + this.n) % this.n;
      b.writeInt16LE(Math.round(this.l[k] * 32767), 44 + i * 4);
      b.writeInt16LE(Math.round(this.r[k] * 32767), 46 + i * 4);
    }
    fs.writeFileSync(f, b);
  }
}
