// Sums for cutting engine and tyre recordings into loops: reading and writing sound, spectra, and following the turning of a crankshaft through a recording.
import { execFileSync } from 'node:child_process';
export const SR = 48000;
// One channel of a recording, from `from` to `to` seconds
export function read(file, from = 0, to = 0) {
  const b = execFileSync(
    'ffmpeg',
    [
      ...['-v', 'error', '-i', file, '-ss', String(from), ...(to ? ['-to', String(to)] : [])],
      ...['-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'],
    ],
    { maxBuffer: 1 << 29 },
  );
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
}
export const rms = (x, a = 0, b = x.length) => {
  let s = 0;
  for (let i = a; i < b; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(1, b - a));
};
export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len,
      h = len >> 1;
    for (let k = 0; k < h; k++) {
      const c = Math.cos(a * k),
        s = Math.sin(a * k);
      for (let i = k; i < n; i += len) {
        const j = i + h,
          r = re[j] * c - im[j] * s,
          m = re[j] * s + im[j] * c;
        re[j] = re[i] - r;
        im[j] = im[i] - m;
        re[i] += r;
        im[i] += m;
      }
    }
  }
}
// Strength of every frequency around sample `at`: n / 2 values, SR / n apart
export function spectrum(x, at, n = 16384) {
  const re = new Float64Array(n),
    im = new Float64Array(n);
  for (let i = 0; i < n; i++) re[i] = (x[at - (n >> 1) + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
  fft(re, im);
  return Float64Array.from({ length: n >> 1 }, (_, i) => Math.hypot(re[i], im[i]) / (n / 4));
}
const HOP = 480;
// Follows an engine through a recording. fire: explosions in one engine cycle (two turns), which is the number of cylinders.
// way: [second, explosions per second] at a few moments, read off a picture of the frequencies; in between the engine may be up to `room` away from the straight line.
// Returns the engine cycles done at every sample. Its fraction is where the crankshaft stands.
export function follow(x, fire, way, room = 0.1) {
  const n = 8192,
    N = Math.floor(x.length / HOP),
    K = 61,
    guess = (t) => {
      let i = 0;
      while (i < way.length - 2 && t > way[i + 1][0]) i++;
      const [a, b] = [way[i], way[i + 1]],
        k = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0])));
      return (a[1] * (b[1] / a[1]) ** k) / fire;
    },
    mid = Float64Array.from({ length: N }, (_, i) => guess((i * HOP) / SR)),
    off = (k) => (1 + room) ** ((2 * k) / (K - 1) - 1),
    back = [];
  let best = new Float64Array(K);
  for (let i = 0; i < N; i++) {
    const s = spectrum(x, i * HOP, n).map((v) => Math.log(v + 1e-6)),
      at = (f) => {
        const q = (f * n) / SR,
          j = Math.floor(q);
        return s[j] + (s[j + 1] - s[j]) * (q - j);
      },
      from = new Int16Array(K),
      now = new Float64Array(K);
    for (let k = 0; k < K; k++) {
      const f = mid[i] * off(k);
      let v = 0;
      // how far the lines of the engine stand above the gaps between them; the explosions themselves count most
      for (let h = 1; h * f < 1500 && h <= fire * 6; h++)
        v += (h % fire ? 0.35 : 1.5) * (at(h * f) - 0.5 * (at((h - 0.5) * f) + at((h + 0.5) * f)));
      let top = -1e9;
      for (let d = -3; d <= 3; d++) {
        const p = best[k + d];
        if (p !== undefined && p - d * d * 0.25 > top) {
          top = p - d * d * 0.25;
          from[k] = k + d;
        }
      }
      now[k] = top + v;
    }
    best = now;
    back.push(from);
  }
  let k = best.indexOf(Math.max(...best));
  const f = new Float64Array(N);
  for (let i = N - 1; i >= 0; i--) {
    f[i] = mid[i] * off(k);
    k = back[i][k];
  }
  const turn = new Float64Array(x.length);
  for (let i = 1; i < x.length; i++) {
    const q = i / HOP,
      j = Math.min(N - 2, Math.floor(q));
    turn[i] = turn[i - 1] + (f[j] + (f[j + 1] - f[j]) * Math.min(1, q - j)) / SR;
  }
  // The steps above are coarse. Now each stretch of a few cycles is laid over what came before it, and turned until the two fit.
  for (const reach of [0.5, 0.25, 0.12]) settle(x, turn, reach / fire);
  return turn;
}
// One pass of that: `reach` is how far a stretch may be turned, in cycles
function settle(x, turn, reach) {
  const L = 384,
    M = 3,
    at0 = Math.ceil(turn[0]) + 1,
    n = Math.floor(turn[turn.length - 1]) - at0 - M - 1,
    R = Math.max(2, Math.round(reach * L)),
    model = new Float64Array(L),
    fix = new Float64Array(Math.max(1, n));
  let p = 0,
    held = 0;
  const sample = (c) => {
    while (p > 0 && turn[p] > c) p--;
    while (p < turn.length - 2 && turn[p + 1] <= c) p++;
    return at(x, p + (c - turn[p]) / (turn[p + 1] - turn[p] || 1));
  };
  for (let m = 0; m < n; m++) {
    // the stretch, folded onto one cycle, and turned by what was found so far
    const one = new Float64Array(L);
    for (let j = 0; j < L * M; j++) one[j % L] += sample(at0 + m + j / L + held);
    let mean = 0,
      size = 0;
    for (const v of one) mean += v / L;
    for (let j = 0; j < L; j++) size += (one[j] -= mean) ** 2;
    size = Math.sqrt(size) || 1;
    let top = -2,
      lag = 0;
    if (m > 0) {
      const fit = [];
      for (let d = -R; d <= R; d++) {
        let s = 0;
        for (let j = 0; j < L; j++) s += model[j] * one[(j + d + L) % L];
        fit.push(s / size);
        if (s / size > top) {
          top = s / size;
          lag = d;
        }
      }
      const a = fit[lag + R - 1],
        b = fit[lag + R + 1];
      if (a !== undefined && b !== undefined) lag += (a - b) / (2 * (a - 2 * top + b) || 1);
      held += (lag / L) * 0.5;
    }
    fix[m] = held;
    let s2 = 0;
    for (let j = 0; j < L; j++) {
      const q = j + lag,
        i = Math.floor(q),
        k = q - i;
      model[j] =
        model[j] * 0.85 + ((one[(i + L) % L] * (1 - k) + one[(i + 1 + L) % L] * k) / size) * 0.15 * (m ? 1 : 1 / 0.15);
      s2 += model[j] ** 2;
    }
    s2 = Math.sqrt(s2) || 1;
    for (let j = 0; j < L; j++) model[j] /= s2;
  }
  smooth(fix, 2);
  // turned forward by `held` means the recording was ahead: count the cycles where they really are
  const old = Float64Array.from(turn);
  for (let i = 0; i < turn.length; i++) {
    const c = Math.max(0, Math.min(n - 1.001, old[i] - at0 - M / 2)),
      m = Math.floor(c);
    turn[i] = old[i] - (fix[m] + ((fix[m + 1] ?? fix[m]) - fix[m]) * (c - m));
  }
}
// Running mean over `w` samples to both sides, in place
export function smooth(v, w) {
  const n = v.length,
    c = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) c[i + 1] = c[i] + v[i];
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - w),
      b = Math.min(n, i + w + 1);
    v[i] = (c[b] - c[a]) / (b - a);
  }
}
// Value between two samples
export function at(x, p) {
  const i = Math.floor(p),
    t = p - i,
    a = x[i - 1] ?? 0,
    b = x[i] ?? 0,
    c = x[i + 1] ?? 0,
    d = x[i + 2] ?? 0;
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}
