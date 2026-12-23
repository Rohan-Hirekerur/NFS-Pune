// Real drums: a dhol-tasha group recorded in the street in Thane (CREDITS.md). People do not play to a grid, so every beat is found first and then moved to its place.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { RATE, low, high } from './synth.mjs';
const HOP = 220.5; // 200 steps a second
const load = (name) => {
  const b = execFileSync(
    'ffmpeg',
    ['-v', 'fatal', '-i', path.join(import.meta.dirname, name), '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'],
    { maxBuffer: 1e9 },
  );
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
};
// how suddenly a sound gets louder, 200 times a second
const attacks = (x) => {
  const n = Math.floor(x.length / HOP),
    e = new Float32Array(n),
    o = new Float32Array(n);
  for (let i = 0; i < x.length; i++) {
    const k = Math.floor(i / HOP);
    if (k < n) e[k] += x[i] * x[i];
  }
  for (let i = 3; i < n; i++) o[i] = Math.max(0, 0.5 * Math.log((e[i] + 1e-4) / (e[i - 3] + 1e-4)));
  return { e, o };
};
// The beats of a passage: the chain of attacks that keeps closest to the tempo
export const beats = (x, bpm) => {
  const a = attacks(low(low(x.slice(), 170), 170)).o,
    b = attacks(high(x.slice(), 2000)).o,
    f = a.map((v, i) => v + 0.6 * b[i]),
    T = (60 / bpm) * 200,
    best = new Float32Array(f.length),
    from = new Int32Array(f.length).fill(-1);
  for (let i = 0; i < f.length; i++) {
    let m = 0;
    for (let d = Math.round(T * 0.85); d <= T * 1.15 && d <= i; d++) {
      const v = best[i - d] - 60 * Math.log(d / T) ** 2;
      if (v > m) {
        m = v;
        from[i] = i - d;
      }
    }
    best[i] = f[i] + m;
  }
  let at = f.length - Math.round(T);
  for (let i = at; i < f.length; i++) if (best[i] > best[at]) at = i;
  const list = [];
  for (; at >= 0; at = from[at]) list.unshift((at * HOP) / RATE - 0.012);
  return list.filter((t) => t > 0);
};
// Every beat as a sound of its own, faded at both ends so that it can stand next to any other
export const slices = (name, bpm, to) => {
  const x = load(name),
    at = beats(x, bpm),
    n = Math.round((60 / to) * RATE),
    fade = Math.round(0.008 * RATE);
  return at.slice(0, -1).map((t) => {
    const o = Math.round(t * RATE),
      b = new Float32Array(n + fade);
    for (let i = 0; i < b.length; i++)
      b[i] = (x[o + i] ?? 0) * Math.min(1, i / fade) * Math.min(1, (b.length - i) / fade);
    return b;
  });
};
// Single strokes of the big drums: the ones that stand out most from what sounds before them
export const strokes = (name, count, seconds = 0.26) => {
  const x = load(name),
    { e, o } = attacks(low(low(x.slice(), 170), 170)),
    list = [];
  for (let i = 8; i < o.length - 60; i++)
    if (o[i] === Math.max(...o.slice(i - 8, i + 9)) && o[i] > 0.4) {
      const loud = Math.sqrt(e.slice(i, i + 12).reduce((a, b) => a + b, 0)),
        after = Math.max(...o.slice(i + 10, i + Math.round(seconds * 200)));
      list.push({ i, v: (loud * o[i]) / (0.3 + after) });
    }
  const n = Math.round(seconds * RATE);
  return list
    .sort((a, b) => b.v - a.v)
    .slice(0, count)
    .map(({ i }) => {
      const s = Math.round((i - 2) * HOP),
        b = x.slice(s, s + n);
      let max = 0;
      for (const v of b) max = Math.max(max, Math.abs(v));
      return b.map((v, k) => (v / max) * Math.min(1, k / 90) * Math.min(1, (n - k) / (0.12 * RATE)));
    });
};
