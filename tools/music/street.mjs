// One song in two forms, from the brief in docs/music.md: "एक ते चार बंद" for driving, and "कट्टा" for the menus, which is the same song heard from the corner where friends sit.
//   node tools/music/street.mjs <drive-a|drive-b|menu-a|menu-b> out.wav
// drive-a: house, the reed and the synths lead. drive-b: the procession leads, tutari and brass, the kick follows the dhol.
// menu-a: the house beat from down the road. menu-b: the same tempo felt at half the speed, heavy and slow.
import { Mix, rnd, hz, high, deep, kick, clap, dhol, tili, tasha, zanj, tutari, shout } from './synth.mjs';
import { sanai, stab, strings, growl, hat, rise, shutter, scooter } from './club.mjs';
import { slices, strokes } from './real.mjs';
const [take = 'drive-a', out = 'out.wav'] = process.argv.slice(2),
  menu = take.startsWith('menu'),
  second = take.endsWith('b'),
  TEMPO = 124,
  BEAT = 60 / TEMPO,
  BAR = 4 * BEAT,
  STEP = BEAT / 4,
  SA = 174.61,
  PARTS = menu
    ? [
        ['far', 8],
        ['sit', 8],
        ['talk', 8],
        ['sit', 8],
        ['quiet', 4],
        ['talk', 8],
        ['far', 4],
      ]
    : [
        ['intro', 4],
        ['verse', 8],
        ['call', 4],
        ['chorus', 8],
        ['riff', 8],
        ['verse', 8],
        ['call', 4],
        ['chorus', 8],
        ['bridge', 8],
        ['chorus', 8],
        ['out', 4],
      ],
  BARS = PARTS.reduce((s, p) => s + p[1], 0),
  drums = new Mix(BARS * BAR),
  music = new Mix(BARS * BAR),
  kicks = [];
// Sa, flat Re, flat Ga, Ma, Pa, flat Dha, flat Ni: the notes of Bhairavi. The flat Re is what no western dance track has
const S = 0,
  r = 1,
  g = 3,
  M = 5,
  P = 7,
  d = 8,
  n = 10,
  LINE = [
    [
      [S, 1],
      [S, 1],
      [r, 1],
      [S, 1],
      [g, 2],
      [r, 2],
      [S, 2],
      [n - 12, 2],
      [S, 3],
      [null, 1],
    ],
    [
      [S, 1],
      [S, 1],
      [r, 1],
      [S, 1],
      [g, 2],
      [M, 2],
      [P, 5],
      [null, 3],
    ],
    [
      [P, 1],
      [P, 1],
      [d, 1],
      [P, 1],
      [M, 2],
      [g, 2],
      [r, 2],
      [g, 2],
      [S, 3],
      [null, 1],
    ],
    [
      [n - 12, 2],
      [S, 2],
      [g, 2],
      [r, 2],
      [S, 5],
      [null, 3],
    ],
  ],
  CHORDS = [
    [S - 12, S, g, P],
    [S - 12, S, g, P],
    [d - 24, d - 12, S, g],
    [n - 24, n - 12, r, M],
  ],
  ROOTS = [S, S, d - 12, n - 12];
// 2.7: the recording is quiet; below 110 Hz the kick and the bass are alone
const near = (b) => high(b, 110).map((v) => v * 2.7),
  A = slices('thane-a.mp3', 122.25, TEMPO).map(near),
  B = slices('thane-b.mp3', 123.75, TEMPO).map(near),
  BOOM = [...strokes('thane-a.mp3', 5), ...strokes('thane-b.mp3', 5)];
// f(seconds, loudness, step) for every mark of a bar in sixteenths: X loud, x half, o soft
const hit = (row, bar, f) =>
  [...row].forEach((c, i) => {
    if (c !== '.')
      f(bar * BAR + (i + (i % 2 ? 0.08 : 0)) * STEP + rnd(-0.003, 0.003), c === 'X' ? 1 : c === 'x' ? 0.6 : 0.3, i);
  });
const thud = (t, v = 1) => {
    drums.add(kick(50, 0.11, 2.6), t, 0.62 * v, 0, 0.01);
    kicks.push(t);
  },
  // a real stroke for the skin and the street, a computed one for the weight below it
  boom = (t, v) => {
    drums.add(BOOM[Math.floor(rnd(BOOM.length))], t, 0.95 * v, rnd(-0.35, 0.35), 0.12);
    drums.add(dhol(), t, 0.27 * v, 0, 0.12);
  },
  crack = (t, v) => {
    drums.add(tili(), t, 0.42 * v, 0.3, 0.2);
    drums.add(tili(), t + 0.008, 0.34 * v, -0.35, 0.2);
  },
  cane = (t, v) => drums.add(tasha(1 + Math.floor(rnd(4))), t, 1.15 * v, rnd(-0.5, 0.5), 0.15),
  // the recorded group, four beats a bar, in the order they were played
  group = (bar, v, from = A, wet = 0.08) => {
    for (let b = 0; b < 4; b++) {
      const s = from[(bar * 4 + b) % (Math.floor(from.length / 4) * 4)];
      drums.add(s, (bar * 4 + b) * BEAT, v, -0.45, wet);
      drums.add(s, (bar * 4 + b) * BEAT + 0.013, v * 0.85, 0.45, wet);
    }
  },
  crowd = (t, v = 1, f = 195, vowel = [650, 1150, 2500]) => {
    drums.add(shout(f, vowel, 0.27), t, 1.25 * v, -0.4, 0.3);
    drums.add(shout(f * 1.13, vowel, 0.27), t + 0.012, 1.1 * v, 0.4, 0.3);
  },
  closed = (bar, v = 1) => {
    crowd(bar * BAR + 2 * BEAT, v);
    crowd(bar * BAR + 3 * BEAT, v);
  },
  roll = (t, steps, v = 1) => {
    for (let i = 0; i < steps * 2; i++) cane(t + i * STEP * 0.5, v * (0.25 + (0.75 * i) / (steps * 2)));
  },
  wide = (make, t, v, wet) => {
    music.add(make(0), t, v, -0.75, wet);
    music.add(make(1), t, v, 0.75, wet);
  },
  chords = (row, bar, i, v, o) =>
    hit(row, bar, (t, k) => wide((ear) => stab(CHORDS[i % 4], SA * 2, STEP * 1.6, { ...o, ear }), t, v * k, 0.25)),
  bass = (row, bar, i, v, bite = 1) =>
    hit(row, bar, (t, k, at) =>
      music.add(
        growl(hz(ROOTS[i % 4] - 24 + (at % 8 === 7 ? 12 : 0), SA), STEP * 1.25, bite),
        t,
        v * (0.55 + 0.45 * k),
        0,
        0,
      ),
    ),
  timed = (l) => l.map(([s, k]) => [s, k * STEP]),
  reed = (bar, i, v, wet = 0.22) => {
    music.add(sanai(SA * 2, timed(LINE[i % 4])), bar * BAR, v, 0.08, wet);
    music.add(sanai(SA * 2.006, timed(LINE[i % 4])), bar * BAR + 0.014, v * 0.45, -0.5, wet);
  },
  // a tutari cannot be silent within a phrase, so a breath ends it
  horn = (bar, i, v, wet = 0.3) => {
    let at = 0,
      run = [];
    for (const [s, k] of [...LINE[i % 4], [null, 0]]) {
      if (s === null && run.length) {
        const long = run.reduce((a, b) => a + b[1], 0),
          t = bar * BAR + at * STEP - long;
        music.add(tutari(SA, run), t, v, -0.2, wet);
        music.add(tutari(SA * 1.005, run), t + 0.015, v * 0.6, 0.4, wet);
        run = [];
      } else if (s !== null) run.push([s, k * STEP]);
      at += k;
    }
  };
const FOUR = 'X...X...X...X...',
  NASHIK = ['X..X..X.X..X..X.', 'X..X..X.X.X.XXX.'],
  OFF = '..X...X...X...X.',
  RUN = '..xX..xX..xX..xX';
let bar = 0;
PARTS.forEach(([part, bars], q) => {
  for (let i = 0; i < bars; i++, bar++) {
    const t = bar * BAR,
      odd = i % 2,
      last = i === bars - 1,
      later = q > 4;
    if (part === 'intro') {
      if (i === 0) {
        drums.add(shutter(), t, 0.75, 0, 0.35);
        drums.add(scooter(), t + 3 * BEAT, 0.5, 0.6, 0.4);
        drums.add(scooter(0.2), t + 3.5 * BEAT, 0.5, 0.6, 0.4);
      } else group(bar, 0.75, B);
      if (i > 0) hit(NASHIK[odd], bar, boom);
      if (i > 1) hit(FOUR, bar, thud);
      if (last) {
        roll(t + 2 * BEAT, 8, 0.8);
        music.add(rise(2 * BAR), t - BAR, 0.7, 0, 0.2);
      }
    }
    if (part === 'verse') {
      // room for the voice: what plays here is low, short or far to the side
      hit(second ? (odd ? 'X..x..X...X.....' : 'X..x..X.....X...') : FOUR, bar, thud);
      bass(second ? (odd ? 'X..x..X...X..x..' : 'X..x..X.....X.x.') : RUN, bar, i, 0.4, 1.4);
      for (const b of [1, 3]) drums.add(clap(), t + b * BEAT, 0.8, 0, 0.15);
      hit(OFF, bar, (a, v) => drums.add(hat(0.05), a, 0.3 * v, 0.25, 0.05));
      group(bar, second ? 0.34 : 0.24, A);
      if (second || later) hit(odd ? '..........X.X.X.' : '......X.......X.', bar, (a, v) => boom(a, v * 0.75));
      if (i % 4 === 3) (second ? horn : reed)(bar, 3, 0.4, 0.45);
      if (last) roll(t + 3 * BEAT, 4, 0.8);
    }
    if (part === 'call') {
      hit(i > 1 ? 'X.X.X.X.X.X.X.X.' : FOUR, bar, (a, v) => boom(a, v * 0.9));
      hit('....X.......X...', bar, crack);
      group(bar, 0.4, B);
      crowd(t + 2 * BEAT, 0.8, 205, [420, 2000, 2750]);
      crowd(t + 3 * BEAT, 0.7, 180, [420, 2000, 2750]);
      wide((ear) => strings(CHORDS[[0, 2, 3, 3][i]], SA, BAR, ear), t, 0.5 + i * 0.1, 0.3);
      if (i === 2) music.add(rise(2 * BAR), t, 0.9, 0, 0.2);
      if (last) roll(t + 2 * BEAT, 8, 1);
    }
    if (part === 'chorus' || part === 'riff') {
      const words = part === 'chorus';
      hit(second ? NASHIK[odd].replace(/x/g, '.') : FOUR, bar, (a, v) => thud(a, second ? v * 0.8 : v));
      hit(NASHIK[odd], bar, (a, v) => boom(a, v * (second ? 1.05 : 0.72)));
      hit('....X.......X...', bar, crack);
      for (const b of [1, 3]) drums.add(clap(), t + b * BEAT, 1, 0, 0.18);
      hit(OFF, bar, (a, v) => drums.add(hat(0.09), a, 0.42 * v, -0.2, 0.06));
      for (const b of [0.5, 2.5]) drums.add(zanj(0.25), t + b * BEAT, 0.7, -0.45, 0.2);
      group(bar, second ? 0.62 : 0.42, odd ? B : A);
      bass(second ? '..X..X....X..X..' : RUN, bar, i, 0.5, 1.4);
      chords(second ? 'X.....X...X.....' : '..X..X....X..X..', bar, i, second ? 0.34 : 0.32, {});
      if (second) horn(bar, i, words ? 0.55 : 0.85);
      if (!second || !words) reed(bar, i, words ? 0.42 : second ? 0.45 : 0.72);
      if (words && !odd) closed(bar, 0.95);
      if (i === 0) drums.add(zanj(0.9), t, 0.45, 0, 0.4);
      if (last) roll(t + 3 * BEAT, 4, 0.9);
    }
    if (part === 'bridge') {
      // half the speed: the procession alone, then the film strings, then everything rises again
      group(bar, i < 4 ? 0.7 : 0.45, B, 0.16);
      hit(odd ? 'X.......X.X.....' : 'X.........X.....', bar, (a, v) => boom(a, v * 1.1));
      hit('........X.......', bar, crack);
      wide((ear) => strings(CHORDS[i % 4], SA, BAR, ear), t, 0.75, 0.35);
      music.add(deep(hz(ROOTS[i % 4] - 24, SA), BAR * 0.95), t, 0.36, 0, 0);
      if (i > 3) reed(bar, i, 0.4, 0.5);
      else if (!odd) horn(bar, i, 0.4, 0.55);
      if (i === 6) music.add(rise(2 * BAR), t, 0.9, 0, 0.2);
      if (last) roll(t, 16, 1);
    }
    if (part === 'out') {
      if (i < 2) {
        group(bar, 0.6, B);
        hit(NASHIK[odd], bar, boom);
        hit(FOUR, bar, thud);
      }
      if (i === 1) closed(bar);
      if (i === 2) {
        boom(t, 1.1);
        thud(t);
        drums.add(zanj(0.9), t, 0.4, 0, 0.5);
      }
      if (last) drums.add(scooter(0.1), t + 2 * BEAT, 0.3, -0.6, 0.5);
    }
    // the menus: nothing here may cover a click or ask for attention, but the foot should move
    if (menu) {
      const far = part === 'far',
        quiet = part === 'quiet',
        talk = part === 'talk';
      if (!quiet) {
        if (second) hit(odd ? 'X......X..X.....' : 'X.........X.....', bar, (a, v) => thud(a, v * (far ? 0.6 : 0.85)));
        else hit(FOUR, bar, (a, v) => thud(a, v * (far ? 0.5 : 0.72)));
        if (second) music.add(deep(hz(ROOTS[i % 4] - 24, SA), BAR * 0.6), t, far ? 0.26 : 0.4, 0, 0);
        else bass(RUN, bar, i, far ? 0.28 : 0.38, far ? 0.4 : 0.9);
      }
      if (!far && !quiet) {
        if (second) drums.add(clap(), t + 2 * BEAT, 0.95, 0, 0.25);
        else for (const b of [1, 3]) drums.add(clap(), t + b * BEAT, 0.7, 0, 0.2);
        hit(second ? 'x.x.x.xxx.x.x.x.' : OFF, bar, (a, v) => drums.add(hat(0.045), a, 0.24 * v, 0.3, 0.06));
        hit(odd ? '......X...X.X.X.' : '......X.......X.', bar, (a, v) => boom(a, v * 0.5));
      }
      group(bar, far ? 0.2 : quiet ? 0.34 : 0.26, second ? B : A, far || quiet ? 0.5 : 0.15);
      if (talk) {
        chords(second ? 'X.....x.........' : '..X..X....X..X..', bar, i, 0.27, { open: 2600, shut: 700 });
        if (i % 4 > 1) (second ? horn : reed)(bar, i, 0.26, 0.6);
      }
      if (quiet) wide((ear) => strings(CHORDS[i % 4], SA, BAR, ear), t, 0.5, 0.4);
      if (quiet && last) roll(t + 3 * BEAT, 4, 0.5);
      if (far && i === 2) drums.add(scooter(0.1), t + 2.5 * BEAT, 0.16, 0.7, 0.8);
    }
  }
});
// Everything but the drums steps back when the kick lands
music.duck(kicks, menu ? 0.4 : 0.55, 0.1);
for (const k of ['l', 'r', 'room']) music[k].forEach((v, i) => (drums[k][i] += v));
drums.finish({ size: 0.8, decay: 0.72, dark: 5200, level: 0.7, peak: 0.89, drive: menu ? 1.5 : 1.9 }).save(out);
