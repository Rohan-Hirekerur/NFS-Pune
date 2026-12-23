// "पावसानंतर" (After the rain): the menu loop, from the brief in docs/music.md. Raag Megh, so five notes and no others: Sa Re Ma Pa ni.
//   node tools/music/after-rain.mjs out.wav
import { Mix, rnd, hz, tanpura, santoor, keys, bass, na, tin, ge, ka, kick, brush, drip, bansuri } from './synth.mjs';
const BEAT = 60 / 72,
  BAR = 4 * BEAT,
  BARS = 40,
  SA = 146.83,
  m = new Mix(BARS * BAR),
  human = () => rnd(-0.009, 0.009),
  S = 0,
  R = 2,
  M = 5,
  P = 7,
  N = 10;
// what sounds under each bar: the low note, then the notes that the santoor may use
const CHORDS = {
    sa: [S, [S, P, 12 + S, 12 + R, 12 + P]],
    ni: [N - 12, [N - 12, M, N, 12 + R, 12 + M]],
    ma: [M - 12, [M, P, 12 + S, 12 + M, 12 + P]],
    pa: [P - 12, [P, N, 12 + R, 12 + M, 12 + N]],
  },
  ORDER = ['sa', 'sa', 'ni', 'ni', 'ma', 'ma', 'pa', 'sa'];
const within = (b, ...parts) => parts.some(([a, z]) => b >= a && b < z),
  PICK = [
    [0, 2, 3, 1, 4, 3, 2, 3],
    [0, 1, 3, 2, 3, 4, 3, 1],
    [0, 2, 4, 3, 2, 3, 1, 2],
  ];
for (let b = 0; b < BARS; b++) {
  const t = b * BAR,
    [root, notes] = CHORDS[ORDER[b % 8]],
    drums = within(b, [12, 20], [24, 36]),
    soft = within(b, [0, 4], [20, 24], [36, 40]);
  if (b % 2 === 0)
    [
      [P - 12, 0],
      [S, 1.5],
      [S, 3],
      [S - 12, 4.5],
    ].forEach(([n, at], i) =>
      m.add(tanpura(hz(n, SA)), t + at * BEAT + human(), i === 3 ? 0.3 : 0.24, [-0.35, 0.15, 0.3, 0][i], 0.25),
    );
  // santoor: eighths that lean a little, with holes in them; a thinner one where the flute has the word
  const p = PICK[(b * 5) % 3];
  for (let i = 0; i < 8; i++) {
    if (
      soft
        ? i % 2 || (i === 6 && b % 2)
        : i && rnd() < (within(b, [14, 16], [18, 20], [28, 30], [32, 34]) ? 0.45 : 0.16)
    )
      continue;
    m.add(
      santoor(hz(notes[p[i]] + 12, SA)),
      t + (i + (i % 2 ? 0.14 : 0)) * 0.5 * BEAT + human(),
      (i ? rnd(0.3, 0.46) : 0.56) * (soft ? 0.75 : 1),
      rnd(-0.45, 0.45),
      0.42,
    );
  }
  // every eighth bar ends in the tremolo that only a santoor has
  if (b % 8 === 7)
    for (let i = 0; i < 14; i++)
      m.add(
        santoor(hz(24 + (i % 2 ? P : S) - (i % 2 ? 12 : 0), SA)),
        t + 2 * BEAT + i * 0.107 + human() * 0.4,
        0.06 + 0.17 * Math.sin((Math.PI * i) / 14),
        -0.2,
        0.6,
      );
  if (!within(b, [0, 2], [38, 40]))
    for (const n of notes.slice(1, 4)) m.add(keys(hz(n, SA)), t + human(), 0.17, rnd(-0.3, 0.3), 0.3);
  if (!soft) {
    m.add(bass(hz(root - 12, SA), 1.7 * BEAT), t, 0.62, 0, 0.02);
    m.add(bass(hz(b % 2 ? root - 5 : root - 12, SA), 0.8 * BEAT), t + 2.5 * BEAT, 0.42, 0, 0.02);
  }
  if (drums) {
    for (const [at, g] of [
      [0, 0.5],
      [2.5, 0.36],
    ])
      m.add(kick(), t + at * BEAT, g, 0, 0.03);
    for (const at of [1, 3]) m.add(brush(), t + at * BEAT + 0.014, 0.6, 0.12, 0.2);
    // keherwa, the eight beats that half of India's songs walk on: dha ge na ti, na ka dhin na
    const v = b >= 24 ? 1 : 0.6;
    [
      [ge(82), 0, 0.3],
      [ge(74, 1.5), 0.5, 0.17],
      [na(SA * 2), 1, 0.22],
      [tin(SA * 2), 1.5, 0.2],
      [na(SA * 2), 2, 0.17],
      [ka(), 2.5, 0.14],
      [tin(SA * 2), 3, 0.24],
      [ge(82, 1.5), 3, 0.2],
      [na(SA * 2), 3.5, 0.18],
    ].forEach(([s, at, g]) =>
      m.add(s, t + (at + (at % 1 ? 0.06 : 0)) * BEAT + human(), g * v * rnd(0.85, 1.1), 0.25, 0.22),
    );
  }
  for (let i = 0; i < (soft ? 3 : 1); i++) {
    const at = t + rnd(BAR),
      f = rnd(900, 2100),
      pan = rnd(-0.8, 0.8);
    m.add(drip(f), at, rnd(0.09, 0.2), pan, 1.4);
    if (rnd() < 0.5) m.add(drip(f * 1.18), at + rnd(0.09, 0.2), 0.07, pan, 1.4);
  }
}
// the flute says little: seven short sentences in more than two minutes. [bar, beat, notes in semitones and beats]
for (const [bar, at, notes] of [
  [
    2,
    1,
    [
      [M, 0.4],
      [R, 1.9],
      [S, 0.6],
      [N - 12, 0.6],
      [S, 2.6],
    ],
  ],
  [
    14,
    0,
    [
      [N - 12, 0.5],
      [S, 0.5],
      [R, 1],
      [M, 0.5],
      [P, 3.2],
    ],
  ],
  [
    18,
    0,
    [
      [N, 0.7],
      [P, 1.3],
      [M, 0.5],
      [P, 0.5],
      [M, 0.4],
      [R, 1.4],
      [S, 2.2],
    ],
  ],
  [
    20,
    2,
    [
      [P, 0.5],
      [N, 0.5],
      [12, 3.4],
    ],
  ],
  [
    22,
    2,
    [
      [N, 0.5],
      [12, 0.5],
      [N, 0.5],
      [P, 1.1],
      [M, 0.4],
      [R, 0.8],
      [S, 1.4],
    ],
  ],
  [
    28,
    0,
    [
      [R, 0.5],
      [M, 0.5],
      [P, 1],
      [N, 0.5],
      [P, 0.5],
      [M, 0.5],
      [R, 2.4],
    ],
  ],
  [
    32,
    0,
    [
      [M, 0.4],
      [R, 1.2],
      [S, 0.4],
      [N - 12, 0.5],
      [P - 12, 1],
      [N - 12, 0.5],
      [S, 2.8],
    ],
  ],
])
  m.add(
    bansuri(
      SA * 2,
      notes.map(([n, d]) => [n, d * BEAT]),
    ),
    bar * BAR + at * BEAT,
    0.42,
    -0.12,
    0.6,
  );
m.finish({ size: 1.25, decay: 0.86, dark: 3000, level: 0.9, top: 9000, peak: 0.8 }).save(process.argv[2]);
