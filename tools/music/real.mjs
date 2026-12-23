// Real drums: a dhol-tasha group recorded in the street in Thane (CREDITS.md). People do not play to a grid, so the beats are found first, and the recording is then stretched a little to fit them.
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
// A passage played on without a cut, stretched so gently that its beats fall on the tempo `to`. A tasha is one long roll: cut into beats and glued together, it sounds chopped.
// It copies the recording as it is and only now and then, where two places sound alike, steps a few milliseconds ahead or back.
// Starts at the first full bar from beat `first` of the recording and holds `count` beats, with `lead` seconds more on both sides to fade in
export const passage = (name, bpm, to, first, count, lead = 0.06) => {
  const x = load(name),
    raw = beats(x, bpm),
    // the pulse of the group, not the hand of one player: a straight line through nine beats
    at = raw.map((_, i) => {
      const l = Math.max(0, i - 4),
        r = Math.min(raw.length - 1, i + 4),
        n = r - l + 1,
        mid = (l + r) / 2;
      let sum = 0,
        up = 0,
        sq = 0;
      for (let k = l; k <= r; k++) {
        sum += raw[k];
        up += (k - mid) * raw[k];
        sq += (k - mid) ** 2;
      }
      return sum / n + ((i - mid) * up) / sq;
    }),
    T = 60 / to,
    WIN = 2048,
    HOP2 = WIN / 2,
    REACH = 660, // 15 ms: nobody hears a player that far beside the beat
    out = new Float32Array(Math.ceil((count * T + 2 * lead) * RATE));
  if (first + count >= at.length) throw Error(`${name}: only ${at.length} beats`);
  // the bar begins where the big drums are strongest
  const skin = low(low(x.slice(), 170), 170),
    weight = (f) => {
      let e = 0;
      for (let b = f; b < at.length; b += 4)
        for (let i = 0; i < 0.12 * RATE; i++) e += (skin[Math.round(at[b] * RATE) + i] ?? 0) ** 2;
      return e / Math.ceil((at.length - f) / 4);
    };
  for (let f = first + 1, end = first + 4; f < end && f + count < at.length; f++)
    if (weight(f) > weight(first)) first = f;
  const where = (sec) => {
    const b = first + (sec - lead) / T,
      k = Math.min(at.length - 2, Math.max(0, Math.floor(b)));
    return Math.round((at[k] + (b - k) * (at[k + 1] - at[k])) * RATE);
  };
  let from = where(0),
    steps = 0;
  for (let o = 0; o < out.length; o += HOP2) {
    if (o) {
      const goal = where(o / RATE),
        next = from + HOP2;
      from = next;
      if (Math.abs(goal - next) > REACH) {
        let top = -Infinity;
        for (let c = goal - 500; c <= goal + 500; c += 2) {
          let v = 0,
            e = 1e-6;
          for (let i = 0; i < HOP2; i += 3) {
            const y = x[c + i] ?? 0;
            v += y * (x[next + i] ?? 0);
            e += y * y;
          }
          v = (v / Math.sqrt(e)) * (1 - 0.35 * (Math.abs(c - goal) / 500) ** 2);
          if (v > top) {
            top = v;
            from = c;
          }
        }
        steps++;
      }
    }
    for (let i = 0; i < WIN && o + i < out.length; i++)
      out[o + i] += (x[from + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / WIN));
  }
  return Object.assign(out, { steps });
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
