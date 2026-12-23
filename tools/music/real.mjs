// Real drums: a dhol-tasha group recorded in the street in Thane (CREDITS.md). People do not play to a grid, so the beats are found first, and the recording is then stretched a little to fit them.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { RATE, low, high } from './synth.mjs';
const HOP = 220.5; // 200 steps a second
export const load = (name) => {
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
// How late the canes are at each beat, in seconds, against beats at the times `at`. A tasha marks every half beat, so this looks for that pulse in the three beats around, which no single stroke can upset
const late = (x, at) => {
  const { o } = attacks(high(x.slice(), 2200)),
    a = new Float64Array(at.length),
    b = new Float64Array(at.length);
  for (let k = 0; k + 1 < at.length; k++) {
    const T = at[k + 1] - at[k];
    for (let i = Math.ceil((at[k] * RATE) / HOP); i < (at[k + 1] * RATE) / HOP; i++) {
      // the attack lies two steps before the step that shows it
      const t = (((i - 2) * HOP) / RATE - at[k]) / T;
      a[k] += (o[i] ?? 0) * Math.cos(4 * Math.PI * t);
      b[k] += (o[i] ?? 0) * Math.sin(4 * Math.PI * t);
    }
  }
  return at.map((_, k) => {
    let c = 0,
      d = 0;
    for (let j = -3; j <= 2; j++) {
      const w = Math.exp(-(((j + 0.5) / 1.7) ** 2));
      c += w * (a[k + j] ?? 0);
      d += w * (b[k + j] ?? 0);
    }
    return (Math.atan2(d, c) / (4 * Math.PI)) * ((at[k + 1] ?? at[k] * 2 - at[k - 1]) - at[k]);
  });
};
// The same for a passage that has been fitted to a tempo: how far the group still is from an even count. Everything else in the song follows this, so that it is played together and not next to each other
export const feel = (x, to, count, lead = 0.06) =>
  late(
    x,
    Array.from({ length: count + 1 }, (_, k) => lead + (k * 60) / to),
  );
// Plays a recording along a path, without changing its pitch. where: from a second of the result to a sample of the recording; length: samples of the result.
// It copies the recording as it is and only now and then, where two places sound alike, steps a few milliseconds ahead or back
export const glide = (x, where, length) => {
  const out = new Float32Array(length),
    WIN = 2048,
    HOP2 = WIN / 2,
    REACH = 620; // 14 ms, and the rest of the song follows that too, see feel()
  let from = where(0),
    steps = 0;
  for (let o = 0; o < out.length; o += HOP2) {
    if (o) {
      const goal = where(o / RATE),
        next = from + HOP2;
      from = next;
      if (Math.abs(goal - next) > REACH) {
        let top = -Infinity;
        for (let c = goal - 330; c <= goal + 330; c += 2) {
          let v = 0,
            e = 1e-6;
          for (let i = 0; i < HOP2; i += 3) {
            const y = x[c + i] ?? 0;
            v += y * (x[next + i] ?? 0);
            e += y * y;
          }
          v = (v / Math.sqrt(e)) * (1 - 0.35 * (Math.abs(c - goal) / 330) ** 2);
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
// A passage played on without a cut, stretched so gently that its beats fall on the tempo `to`. A tasha is one long roll: cut into beats and glued together, it sounds chopped.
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
    out = new Float32Array(Math.ceil((count * T + 2 * lead) * RATE));
  for (let again = 0; again < 3; again++) late(x, at).forEach((v, k) => (at[k] += v));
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
  return glide(x, where, out.length);
};
// The strokes of the big drums in a passage: [seconds from its first beat, loudness 0 to 1]
export const played = (x, lead = 0.06) => {
  const { e, o } = attacks(low(low(x.slice(), 170), 170)),
    list = [];
  for (let i = 8; i < o.length - 12; i++)
    if (o[i] > 0.22 && o[i] === Math.max(...o.slice(i - 8, i + 9))) {
      const v = Math.sqrt(e.slice(i, i + 10).reduce((a, b) => a + b, 0));
      if (!list.length || i - list.at(-1)[0] > 16) list.push([i, v]);
      else if (v > list.at(-1)[1]) list[list.length - 1] = [i, v];
    }
  const loud = list.map((l) => l[1]).sort((a, b) => a - b)[Math.floor(list.length * 0.9)];
  return list.map(([i, v]) => [(i * HOP) / RATE - 0.01 - lead, Math.min(1, v / loud)]);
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
