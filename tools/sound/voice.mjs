// Turns a recording of an engine into short loops at fixed revs. The game plays them side by side, all at the speed of the crankshaft, and fades from one to the next
// (src/game/roar.js). They start at the same place of the engine cycle, so neighbours add up instead of beating against each other.
import { SR, at, follow, read, rms, smooth } from './dsp.mjs';
const AIR = 0.4; // how much is kept of what does not turn with the engine: wind, fans, tyres. Without any of it an engine sounds like an organ.
const place = (turn, c) => {
  let a = 0,
    b = turn.length - 1;
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (turn[m] < c) a = m;
    else b = m;
  }
  return a + (c - turn[a]) / (turn[b] - turn[a] || 1);
};
// Second-order filter, forwards. kind: 'low' or 'high'
export function filter(x, kind, f, q = 0.707) {
  const w = (2 * Math.PI * f) / SR,
    c = Math.cos(w),
    al = Math.sin(w) / (2 * q),
    a0 = 1 + al,
    b0 = (kind === 'low' ? 1 - c : 1 + c) / 2 / a0,
    b1 = ((kind === 'low' ? 1 - c : -(1 + c)) * 1) / a0,
    a1 = (-2 * c) / a0,
    a2 = (1 - al) / a0,
    y = new Float64Array(x.length);
  for (let i = 0; i < x.length; i++)
    y[i] = b0 * x[i] + b1 * (x[i - 1] ?? 0) + b0 * (x[i - 2] ?? 0) - a1 * (y[i - 1] ?? 0) - a2 * (y[i - 2] ?? 0);
  return y;
}
// One stretch of a recording: { from, to, way } in seconds, and explosions per second at some of them
function open(file, fire, p) {
  const x = Float64Array.from(filter(read(file, p.from, p.to), 'high', 35)),
    turn = follow(
      x,
      fire,
      p.way.map(([t, f]) => [t - p.from, f]),
      p.room ?? 0.12,
    ),
    W = 2400,
    speed = (i) =>
      ((turn[Math.min(x.length - 1, i + W)] - turn[Math.max(0, i - W)]) /
        (Math.min(x.length - 1, i + W) - Math.max(0, i - W))) *
      SR *
      120; // turns per minute
  return { x, turn, speed };
}
// A loop at about `rpm`, `long` seconds
function cut(p, rpm, long, shift = 0) {
  let mid = 0,
    miss = 1e9;
  for (let i = W0; i < p.x.length - W0; i += 240) {
    const d = Math.abs(p.speed(i) / rpm - 1);
    if (d < miss) {
      miss = d;
      mid = i;
    }
  }
  if (miss > 0.04) return null;
  const P = Math.round((SR * 120) / rpm),
    first = Math.ceil(p.turn[0]) + 1,
    last = Math.floor(p.turn[p.turn.length - 1]) - 2;
  // as long as asked for, but not so long that the engine sounds different at the two ends
  let M = Math.round((long * rpm) / 120);
  const c = p.turn[mid];
  let lo = Math.round(c - (M * 1.3) / 2),
    hi = lo + Math.ceil(M * 1.3);
  const far = (q) => Math.abs(p.speed(Math.round(place(p.turn, q))) / rpm - 1) > 0.07;
  while (lo < first || (hi - lo > 12 && far(lo))) lo++;
  while (hi > last || (hi - lo > 12 && far(hi))) hi--;
  const all = hi - lo,
    K = Math.max(3, Math.round(all * 0.23));
  M = all - K;
  const y = new Float64Array(all * P);
  let i = Math.floor(place(p.turn, lo + shift));
  for (let j = 0; j < y.length; j++) {
    const q = lo + shift + j / P;
    while (i < p.turn.length - 2 && p.turn[i + 1] <= q) i++;
    y[j] = at(p.x, i + (q - p.turn[i]) / (p.turn[i + 1] - p.turn[i] || 1));
  }
  // even out how loud it is from cycle to cycle
  const loud = new Float64Array(y.length);
  for (let j = 0; j < y.length; j++) loud[j] = y[j] * y[j];
  smooth(loud, P * 2);
  for (let j = 0; j < y.length; j++) y[j] /= Math.sqrt(loud[j]) + 1e-6;
  // what comes back in every cycle, and the rest
  const same = new Float64Array(y.length),
    N = Math.min(5, Math.floor((all - 1) / 2));
  for (let m = 0; m < all; m++) {
    const a = Math.max(0, Math.min(all - 2 * N - 1, m - N));
    for (let j = 0; j < P; j++) {
      let s = 0;
      for (let k = 0; k <= 2 * N; k++) s += y[(a + k) * P + j];
      same[m * P + j] = s / (2 * N + 1);
    }
  }
  const rest = filter(
      y.map((v, j) => v - same[j]),
      'low',
      2600,
    ),
    part = rms(same) ** 2 / rms(y) ** 2,
    z = same.map((v, j) => v + rest[j] * AIR),
    out = new Float64Array(M * P);
  for (let j = 0; j < out.length; j++) {
    const k = j / (K * P);
    out[j] = k < 1 ? z[j] * Math.sin((k * Math.PI) / 2) ** 2 + z[M * P + j] * Math.cos((k * Math.PI) / 2) ** 2 : z[j];
  }
  return { rpm: (SR * 120) / P, P, M, y: out, part };
}
const W0 = 3000;
// The mean cycle of a loop, on 512 points
function face(l) {
  const f = new Float64Array(512);
  for (let m = 0; m < l.M; m++) for (let j = 0; j < 512; j++) f[j] += at(l.y, (m + j / 512) * l.P) / l.M;
  return f;
}
// How far b has to be turned to lie on a, in cycles, and how well it fits then
function turned(a, b) {
  let top = -2,
    lag = 0;
  const na = Math.sqrt(a.reduce((s, v) => s + v * v, 0)),
    nb = Math.sqrt(b.reduce((s, v) => s + v * v, 0));
  for (let d = 0; d < 512; d++) {
    let s = 0;
    for (let j = 0; j < 512; j++) s += a[j] * b[(j + d) % 512];
    if (s > top) {
      top = s;
      lag = d;
    }
  }
  return [lag / 512, top / (na * nb)];
}
// An engine that is not pulling, for recordings without a coast: dull, and uneven from one explosion to the next
function dull(l, fire) {
  const y = filter(filter(l.y, 'low', 900), 'low', 1500),
    n = l.M * fire;
  let seed = 7;
  const push = Array.from(
    { length: n },
    () => ((seed = (seed * 16807) % 2147483647), 0.62 + (0.76 * seed) / 2147483647),
  );
  for (let j = 0; j < y.length; j++) {
    const q = (j / y.length) * n,
      i = Math.floor(q),
      k = 0.5 - 0.5 * Math.cos(Math.PI * (q - i));
    y[j] *= push[i] * (1 - k) + push[(i + 1) % n] * k;
  }
  return { ...l, y };
}
// v: { file, fire, on: [stretches], off: [stretches], revs: [...], back: [...] }. revs and back: at which revs to cut, pulling and coasting
export function voice(v, dir, log = () => {}) {
  const take = (stretches, list, long, like) => {
    const src = stretches.map((p) => open(dir + v.file, v.fire, p)),
      out = [];
    for (const rpm of list) {
      let best = null;
      for (const s of src) {
        const l = cut(s, rpm, long);
        if (!l) continue;
        l.src = s;
        if (!best || l.y.length * l.part > best.y.length * best.part) best = l;
      }
      if (!best) {
        log(`no stretch at ${rpm}`);
        continue;
      }
      const near = like ?? out;
      if (near.length) {
        const n = near.reduce((a, b) => (Math.abs(b.rpm - rpm) < Math.abs(a.rpm - rpm) ? b : a)),
          [lag, fit] = turned(face(n), face(best));
        best = { ...cut(best.src, rpm, long, lag), fit };
      }
      out.push(best);
      log(
        `${like ? 'off' : 'on '} ${best.rpm.toFixed(0)} rpm  ${(best.y.length / SR).toFixed(2)} s, ${best.M} cycles, ${(best.part * 100).toFixed(0)}% engine${best.fit ? `, fits its neighbour ${(best.fit * 100).toFixed(0)}%` : ''}`,
      );
    }
    return out;
  };
  const on = take(v.on, v.revs, 1.1),
    off = v.off
      ? take(v.off, v.back, 1.1, on)
      : on.filter((_, i) => i % 2 === 0 || i === on.length - 1).map((l) => dull(l, v.fire));
  for (const l of [...on, ...off]) {
    const k = 0.16 / rms(l.y);
    for (let j = 0; j < l.y.length; j++) l.y[j] *= k;
  }
  return { on, off };
}
