// "एक ते चार बंद" (Closed from one to four) without its words: the beat of the driving song, from the brief in docs/music.md. Same order of parts as the words, so that a voice fits on it.
//   node tools/music/one-to-four.mjs out.wav
import { Mix, rnd, hz, deep, kick, clap, dhol, tili, tasha, zanj, tutari, shout, santoor, brush } from './synth.mjs';
const BEAT = 60 / 98,
  BAR = 4 * BEAT,
  STEP = BEAT / 4,
  PARTS = [
    ['intro', 2],
    ['verse', 8],
    ['call', 4],
    ['chorus', 8],
    ['verse', 8],
    ['call', 4],
    ['chorus', 8],
    ['bridge', 4],
    ['chorus', 8],
    ['out', 2],
  ],
  SA = 174.61,
  BARS = PARTS.reduce((s, p) => s + p[1], 0),
  m = new Mix(BARS * BAR),
  S = 0,
  G = 3,
  M = 5,
  P = 7,
  N = 10,
  kicks = [];
const hit = (row, bar, f, from = 0) => {
  [...row].forEach((c, i) => {
    if (c !== '.' && c !== ' ')
      f(
        bar * BAR + (from + i + (i % 2 ? 0.1 : 0)) * STEP + rnd(-0.004, 0.004),
        c === 'X' ? 1 : c === 'x' ? 0.6 : 0.3,
        i,
      );
  });
};
const boom = (t, v, k = 1) => {
    m.add(dhol(), t, 0.26 * v * k, -0.2, 0.22);
    m.add(dhol(), t + rnd(0.004, 0.012), 0.22 * v * k, 0.25, 0.22);
  },
  side = (t, v) => {
    m.add(tili(), t, 0.5 * v, 0.35, 0.25);
    m.add(tili(), t + 0.009, 0.4 * v, -0.4, 0.25);
  },
  cane = (t, v) => m.add(tasha(1 + Math.floor(rnd(4))), t, 0.95 * v, rnd(0.1, 0.5), 0.2),
  kik = (t, v) => {
    m.add(kick(48, 0.16, 2), t, 0.6 * v, 0, 0.02);
    kicks.push(t);
  };
const BAND = [650, 1150, 2500],
  NAHI = [420, 2000, 2750],
  crowd = (t, v = 1, f = 190, vowel = BAND, s = 0.3) => {
    m.add(shout(f, vowel, s), t, 1.5 * v, -0.4, 0.35);
    m.add(shout(f * 1.12, vowel, s), t + 0.012, 1.3 * v, 0.4, 0.35);
  },
  roll = (t, steps, v = 1) => {
    for (let i = 0; i < steps * 2; i++) cane(t + i * STEP * 0.5, v * (0.3 + (0.7 * i) / (steps * 2)));
  };
const low = (row, bar, v = 1) =>
    row.forEach(([n, at, len]) => m.add(deep(hz(n - 24, SA), len * STEP), bar * BAR + at * STEP, 0.6 * v, 0, 0.01)),
  horn = (bar, at, notes, g = 1.1) => {
    const l = notes.map(([n, d]) => [n, d * STEP]);
    m.add(tutari(SA, l), bar * BAR + at * STEP, g, -0.15, 0.4);
    m.add(tutari(SA * 1.004, l), bar * BAR + at * STEP + 0.016, g * 0.6, 0.35, 0.4);
  };
// the riff: up like the announcement of a king, down like the answer of a shopkeeper
const RIFF = [
    [S, 2],
    [S, 1],
    [S, 1],
    [P, 4],
    [N, 2],
    [P, 2],
    [M, 2],
    [G, 2],
  ],
  CLOSE = [
    [M, 2],
    [G, 2],
    [S, 6],
  ],
  NASHIK = ['X..X..X.X.x...X.', 'X..X..X.X.X.X.x.'];
let bar = 0;
PARTS.forEach(([part, bars], q) => {
  for (let i = 0; i < bars; i++, bar++) {
    const last = i === bars - 1,
      odd = bar % 2,
      t = bar * BAR;
    if (part === 'intro') {
      if (i === 0) {
        crowd(t, 0.9);
        crowd(t + BEAT, 0.9);
        roll(t + 2 * BEAT, 8, 0.6);
      } else {
        horn(
          bar,
          0,
          [
            [S, 2],
            [S, 1],
            [S, 1],
            [P, 8],
          ],
          0.8,
        );
        roll(t + 2 * BEAT, 8);
        hit('X..X..X.X.X.XXXX', bar, boom);
      }
    }
    if (part === 'verse') {
      // room for the voice: only bass, a dry beat and a santoor that mutters
      hit(odd ? 'X..x..X..x......' : 'X.....X..x......', bar, (at, v) => kik(at, v * 1.5));
      for (const b of [1, 3]) m.add(clap(), t + b * BEAT, 1.7, 0, 0.2);
      hit('o.x.o.x.o.x.o.xo', bar, (at, v) => m.add(brush(), at, 4.5 * v, 0.2, 0.1));
      hit('..o...oo..o..ooo', bar, (at, v) => cane(at, v * (q > 3 ? 1.9 : 1.4)));
      low(
        [
          [
            [S, 0, 6],
            [S, 6, 3],
            [G, 12, 3],
          ],
          [
            [S, 0, 6],
            [N - 12, 8, 7],
          ],
          [
            [M, 0, 6],
            [M, 6, 3],
            [G, 12, 3],
          ],
          [
            [N - 12, 0, 7],
            [P - 12, 8, 7],
          ],
        ][i % 4],
        bar,
        1.35,
      );
      (odd
        ? [
            [P, 2],
            [N, 5],
            [P, 10],
            [M, 13],
          ]
        : [
            [12, 0],
            [N, 3],
            [P, 6],
            [N, 11],
          ]
      ).forEach(([n, at]) => m.add(santoor(hz(n, SA)), t + at * STEP, 1.05, 0.4, 0.4));
      if (q > 3) hit('......x.......x.', bar, side);
      if (last) {
        roll(t + 3 * BEAT, 4);
        hit('............X.XX', bar, boom);
      }
    }
    if (part === 'call') {
      hit('X.......X.......', bar, kik);
      hit(i > 1 ? 'x.x.x.x.x.x.x.x.' : 'x...x...x...x...', bar, boom);
      hit('....x.......x...', bar, side);
      low([[S, 0, 14]], bar);
      crowd(t + 2 * BEAT, 0.9, 205, NAHI, 0.34);
      crowd(t + 3 * BEAT, 0.8, 180, NAHI, 0.3);
      if (last) roll(t + 2 * BEAT, 8);
    }
    if (part === 'chorus') {
      hit(NASHIK[odd], bar, boom);
      hit('....X.......X...', bar, side);
      hit('X.xoX.xoX.xoXoxo', bar, (at, v) => cane(at, v * 0.85));
      hit('X.....X...X.....', bar, kik);
      for (const b of [1, 3]) m.add(clap(), t + b * BEAT, 1.2, 0, 0.25);
      for (const b of [0.5, 1.5, 2.5, 3.5]) m.add(zanj(b === 3.5 ? 0.6 : 0.25), t + b * BEAT, 1.3, -0.45, 0.25);
      low(
        [
          [
            [S, 0, 6],
            [S, 6, 4],
            [S, 10, 5],
          ],
          [
            [S, 0, 6],
            [M, 8, 7],
          ],
          [
            [S, 0, 6],
            [S, 6, 4],
            [N - 12, 10, 5],
          ],
          [
            [M, 0, 6],
            [G, 8, 3],
            [S, 12, 4],
          ],
        ][i % 4],
        bar,
      );
      if (!odd) horn(bar, 0, RIFF);
      else horn(bar, 0, CLOSE, 0.95);
      if (!odd) {
        crowd(t + 2 * BEAT, 1);
        crowd(t + 3 * BEAT, 1);
      }
      if (last) roll(t + 3 * BEAT, 4);
    }
    if (part === 'bridge') {
      hit('X.......x.x.....', bar, (at, v) => boom(at, v, 1.4));
      hit('........X.......', bar, side);
      low([[odd ? M : S, 0, 15]], bar);
      horn(
        bar,
        0,
        odd
          ? [
              [M, 4],
              [G, 4],
              [S, 7],
            ]
          : [
              [P, 6],
              [N, 2],
              [P, 7],
            ],
        0.85,
      );
      if (last) {
        roll(t, 16, 0.9);
        hit('X...X...X.X.XXXX', bar, boom);
      }
    }
    if (part === 'out') {
      if (i === 0) {
        boom(t, 1, 1.2);
        kik(t, 1);
        low([[S, 0, 16]], bar);
        crowd(t, 1);
        crowd(t + BEAT, 1);
        m.add(zanj(0.9), t + BEAT, 0.4, 0, 0.5);
      }
    }
  }
});
m.duck(kicks, 0.22, 0.11);
m.finish({ size: 0.8, decay: 0.74, dark: 5200, level: 0.75, peak: 0.89, drive: 2.6 }).save(process.argv[2]);
