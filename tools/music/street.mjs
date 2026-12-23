// One song in two forms, from the brief in docs/music.md: "एक ते चार बंद" for driving, and "कट्टा" for the menus, which is the same song heard from the corner where friends sit.
//   node tools/music/street.mjs <drive|beat|menu|menu-long> out.wav
// menu: opens as the group in the street did. A bell counts to four, the tasha rolls alone, a breath, and the dhol drops. menu-long: the tasha alone from the start, from slow single strokes to the roll
// The opening plays once. What repeats comes after it: prints where, for src/game/music.js
// beat: the driving song without the shouting crowd, for a generator or a singer who brings a real one
import { Mix, RATE, rnd, hz, low, high, deep, kick, clap, dhol, zanj, tutari, shout } from './synth.mjs';
import { sanai, stab, strings, growl, hat, rise, shutter, scooter } from './club.mjs';
import { load, glide, passage, feel, played, strokes } from './real.mjs';
const [take = 'drive', out = 'out.wav'] = process.argv.slice(2),
  menu = take.startsWith('menu'),
  // beats that belong to the tasha before the dhol drops
  ALONE = !menu ? 0 : take === 'menu' ? 20 : 32,
  TEMPO = 124,
  BEAT = 60 / TEMPO,
  BAR = 4 * BEAT,
  STEP = BEAT / 4,
  SA = 174.61,
  PARTS = menu
    ? [
        ['open', ALONE / 4],
        ['drop', 8],
        ['sit', 8],
        ['talk', 8],
        ['sit', 8],
        ['far', 8],
        ['quiet', 4],
        // the first bars after the opening once more, so that the repeat can begin where the opening has died away
        ['drop', 3],
        ['end', 2],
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
  BARS = PARTS.reduce((s, p) => s + p[1], 0);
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
// The group plays its own phrase through the whole song, dhol and tasha as they were recorded: bars 4 to 10 the beat, 11 a stop, 12 the tasha alone, 13 a pickup, and the same again from 14.
// Two drums that belong together must not be taken apart: an earlier draft had a dhol pattern of our own under this tasha, and it sounded out of step.
const LEAD = 0.06,
  TAKE = passage('thane-b.mp3', 119, TEMPO, 1, 92, LEAD),
  LATE = feel(TAKE, TEMPO, 92, LEAD),
  STROKES = played(TAKE, LEAD).filter(([, v]) => v > 0.4),
  BEATS = [4, 5, 6, 7, 8, 9, 10, 3],
  AGAIN = [14, 15, 16, 17, 18, 19, 20, 13],
  BARS_OF = menu
    ? [
        Array(ALONE / 4).fill(null),
        AGAIN,
        BEATS,
        AGAIN,
        BEATS,
        [16, 17, 18, 19, 20, 21, 22, 13],
        [10, 11, 12, 13],
        [14, 15, 16],
        [null, null],
      ]
    : [
        [12, 13, 14, 15],
        [16, 17, 18, 19, 20, 21, 22, 13],
        [8, 9, 10, 3],
        BEATS,
        AGAIN,
        AGAIN,
        [8, 9, 10, 3],
        BEATS,
        [11, 12, 13, 14, 15, 16, 10, 3],
        BEATS,
        [14, 15, 21, 22],
      ],
  FROM = BARS_OF.flat(),
  // the kick and the bass stop where the dhol stops: before a pickup, and at the end of a phrase
  rests = (bar, half) => (half ? [11, 21] : [3, 13]).includes(FROM[bar]),
  halves = (bar, row) => (rests(bar, 0) ? '........' : row.slice(0, 8)) + (rests(bar, 1) ? '........' : row.slice(8)),
  // how late the group is at any moment of the song. Whatever else plays is just as late, so that they play together
  live = (t) => {
    const b = ((t / BEAT) % (BARS * 4)) + (t < 0 ? BARS * 4 : 0),
      k = Math.floor(b),
      at = (q) => LATE[FROM[Math.floor(q / 4) % BARS] * 4 + (q % 4)] ?? 0;
    return t + at(k) * (1 - b + k) + at((k + 1) % (BARS * 4)) * (b - k);
  };
class Band extends Mix {
  add(b, t, ...rest) {
    super.add(b, live(t), ...rest);
  }
}
const drums = new Band(BARS * BAR),
  music = new Band(BARS * BAR),
  kicks = [];
// single strokes without the bit of tasha that is on them, which would be cut off with every stroke
const BOOM = strokes('thane-a.mp3', 10).map((b) => high(low(low(b, 1300), 1300), 90).map((v) => v * 1.5));
// f(seconds, loudness, step) for every mark of a bar in sixteenths: X loud, x half, o soft
const hit = (row, bar, f) =>
  [...row].forEach((c, i) => {
    if (c !== '.') f(bar * BAR + i * STEP, c === 'X' ? 1 : c === 'x' ? 0.6 : 0.3, i);
  });
const thud = (t, v = 1) => {
    drums.add(kick(56, 0.09, 2.6), t, 0.54 * v, 0, 0.01);
    kicks.push(live(t));
  },
  // the strokes that the group really plays in this bar, doubled for weight
  double = (bar, v) => {
    if (FROM[bar] === null) return;
    const from = FROM[bar] * BAR;
    for (const [at, k] of STROKES)
      if (at >= from - 0.04 && at < from + BAR - 0.04) {
        const t = bar * BAR + at - from;
        // not through live(): the time of a real stroke is already a real time
        Mix.prototype.add.call(
          drums,
          BOOM[menu ? Math.round(at * 1000) % BOOM.length : Math.floor(rnd(BOOM.length))],
          t,
          0.5 * k * v,
          0,
          0.1,
        );
        Mix.prototype.add.call(drums, dhol(), t, 0.13 * k * v, 0, 0.1);
      }
  },
  // The group over the whole song. loud, wet: [value, bar] in steps, with straight lines between them. Where the phrase jumps, one bar melts into the next just before its first stroke
  group = (loud, wet) => {
    const top = high(TAKE.slice(), 3000),
      body = high(high(TAKE.slice(), 85), 85),
      line = (l, at) => {
        let k = 0;
        while (k < l.length - 2 && at >= l[k + 1][1]) k++;
        const [v, a] = l[k],
          [w, z] = l[k + 1];
        return v + (w - v) * (z > a ? Math.min(1, Math.max(0, (at - a) / (z - a))) : 1);
      },
      wide = Math.round(0.017 * RATE),
      n = drums.n;
    for (let a = 0, z; a < BARS; a = z) {
      z = a + 1;
      if (FROM[a] === null) continue;
      while (z < BARS && FROM[z] === FROM[z - 1] + 1) z++;
      // after silence the group begins on the beat, not before it
      const fresh = FROM[a - 1] === null,
        s = Math.round((a * BAR - (fresh ? 0.004 : 0.034)) * RATE),
        e = Math.round((z * BAR - 0.006) * RATE),
        edge = (fresh ? 0.004 : 0.028) * RATE,
        from = Math.round((FROM[a] * BAR + LEAD - a * BAR) * RATE);
      for (let i = s; i < e; i++) {
        const at = i / RATE / BAR,
          g = line(loud, at) * Math.sqrt(Math.min(1, (i - s) / edge, (e - i) / edge)),
          v = (body[i + from] + top[i + from]) * 3 * g,
          k = (i + n) % n,
          q = (k + wide) % n;
        drums.l[k] += v;
        drums.r[k] += v;
        drums.room[k] += v * line(wet, at);
        // width that cancels out on a single speaker, instead of making the drums hollow there
        drums.l[q] += v * 0.3;
        drums.r[q] -= v * 0.3;
      }
    }
  },
  crowd = (t, v = 1, f = 195, vowel = [650, 1150, 2500]) => {
    if (take === 'beat') return;
    drums.add(shout(f, vowel, 0.27), t, 1.25 * v, -0.4, 0.3);
    drums.add(shout(f * 1.13, vowel, 0.27), t + 0.012, 1.1 * v, 0.4, 0.3);
  },
  closed = (bar, v = 1) => {
    crowd(bar * BAR + 2 * BEAT, v);
    crowd(bar * BAR + 3 * BEAT, v);
  },
  wide = (make, t, v, wet) => {
    music.add(make(0), t, v, -0.75, wet);
    music.add(make(1), t, v, 0.75, wet);
  },
  chords = (bar, i, v, o) =>
    hit('..X..X....X..X..', bar, (t, k) =>
      wide((ear) => stab(CHORDS[i % 4], SA * 2, STEP * 1.6, { ...o, ear }), t, v * k, 0.25),
    ),
  // Between 65 and 125 Hz: deeper is mud on small speakers and tiring on large ones
  deepest = (s) => {
    let f = hz(s, SA);
    while (f > 125) f /= 2;
    while (f < 65) f *= 2;
    return f;
  },
  bass = (bar, i, v, bite = 1.4) =>
    hit(halves(bar, '..X...X...X...Xx'), bar, (t, k, at) =>
      music.add(
        growl(deepest(ROOTS[i % 4]) * (at % 8 === 7 ? 2 : 1), STEP * 1.25, bite),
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
const OFF = '..X...X...X...X.',
  four = (bar) => halves(bar, 'X...X...X...X...');
// one long breath, louder towards what comes next
if (menu) {
  const o = ALONE / 4;
  group(
    [
      [0.74, 0],
      [0.74, o + 8],
      [0.44, o + 8.1],
      [0.44, o + 32],
      [0.4, o + 32.1],
      [0.4, o + 40],
      [0.5, o + 40.1],
      [0.8, o + 44],
      [0.74, o + 44.1],
      [0.74, BARS],
    ],
    [
      [0.18, 0],
      [0.18, o + 32],
      [0.4, o + 32.1],
      [0.4, o + 43],
      [0.18, o + 44],
      [0.18, BARS],
    ],
  );
} else
  group(
    [
      [0.35, 0],
      [0.75, 1],
      [0.8, 4],
      [0.5, 4.1],
      [0.5, 11],
      [0.65, 12],
      [0.6, 12.1],
      [0.9, 16],
      [0.72, 16.1],
      [0.72, 27.9],
      [1, 28],
      [1, 32],
      [0.5, 32.1],
      [0.5, 39],
      [0.65, 40],
      [0.6, 40.1],
      [0.9, 44],
      [0.72, 44.1],
      [0.72, 52],
      [0.95, 52.1],
      [0.85, 55],
      [0.6, 56.5],
      [0.65, 58],
      [1, 60],
      [0.75, 60.1],
      [0.75, 68],
      [0.85, 69],
      [0.7, 70.5],
      [0, 71.5],
      [0, 72],
    ],
    [
      [0.18, 0],
      [0.18, 52],
      [0.26, 52.1],
      [0.26, 59.5],
      [0.18, 60],
      [0.18, 69],
      [0.5, 70],
      [0.5, 72],
    ],
  );
// The opening of the recording: four strokes of a bell, a roll of the tasha, a breath, two soft strokes of the dhol, and then all of them at once
if (menu) {
  const x = load('thane-open.mp3'),
    top = high(x.slice(), 3000),
    real = high(high(x.slice(), 85), 85).map((v, i) => (v + top[i]) * 1.5),
    cut = (a, z, up = 0.004, down = 0.03) => {
      const b = real.slice(Math.round(a * RATE), Math.round(z * RATE));
      return b.map((v, i) => v * Math.min(1, i / (up * RATE), (b.length - i) / (down * RATE)));
    },
    say = (b, beat, v, pan = 0, wet = 0.3) => {
      drums.add(b, beat * BEAT, v, pan, wet);
      drums.add(b, beat * BEAT + 0.017, v * 0.3, -1, 0);
      drums.add(b, beat * BEAT + 0.017, v * -0.3, 1, 0);
    },
    BELL = [0.156, 1.186, 2.186, 3.136],
    // the strokes of the roll with the most silence behind them, and how long that lasts
    CANES = [
      [5.795, 0.29],
      [4.047, 0.29],
      [9.917, 0.32],
      [7.497, 0.28],
      [8.317, 0.25],
    ],
    roll = ALONE - 12,
    long = 11 * BEAT;
  if (ALONE === 20) BELL.forEach((t, i) => say(cut(t, t + 0.9, 0.002, 0.3), i * 2, 0.72 + i * 0.07, 0, 0.4));
  else {
    // a line of players, never quite together. Half a bar between the first strokes, then faster and faster, until there are four in a beat
    const line = (b, i, v, players) => {
      for (let k = 0; k < players; k++) {
        const [t, d] = CANES[(i * 2 + k) % 5];
        say(cut(t, t + d, 0.002, 0.12), b + (k * 0.011) / BEAT, v * (k ? 0.6 : 1), [0, -0.6, 0.6][k], 0.45);
      }
    };
    for (let i = 0; i < 4; i++) line(i * 2, i, 0.62 + i * 0.06, 3);
    for (let b = 8, i = 4; b < roll - 0.1; i++) {
      const k = (b - 8) / (roll - 8);
      line(b, i, (0.7 - 0.12 * k) * (i % 2 && k > 0.5 ? 0.8 : 1), k < 0.5 ? 3 : 2);
      b += 1.5 * (0.25 / 1.5) ** k;
    }
  }
  // the roll as it was played, a little slower at first and a little faster at the end, and louder all the way
  const at = (s) => Math.round((4.352 + s * (0.97 + (0.16 * s) / long / 2)) * RATE),
    rolling = glide(real, at, Math.round(long * RATE)).map((v, i, b) => {
      const k = i / b.length;
      return v * (ALONE > 20 ? 0.85 + 0.65 * k * k : 0.55 + 0.95 * k * k) * Math.min(1, i / 200, (b.length - i) / 700);
    });
  say(rolling, roll, 1, 0, 0.22);
  music.add(rise(7 * BEAT), (ALONE - 8) * BEAT, 0.5, 0, 0.15);
  // 10.7 s: the first stroke of all the dhols together
  const drop = 10.702;
  drums.add(cut(10.27, 11.06, 0.02, 0.12), ALONE * BEAT - (drop - 10.27), 0.62, 0, 0.3);
}
let bar = 0;
PARTS.forEach(([part, bars]) => {
  for (let i = 0; i < bars; i++, bar++) {
    const t = bar * BAR,
      odd = i % 2,
      last = i === bars - 1;
    if (part === 'intro') {
      if (i === 0) {
        drums.add(shutter(), t, 0.75, 0, 0.35);
        drums.add(scooter(), t + 3 * BEAT, 0.45, 0.6, 0.4);
        drums.add(scooter(0.2), t + 3.5 * BEAT, 0.45, 0.6, 0.4);
      }
      double(bar, 0.8);
      if (i > 1) hit(four(bar), bar, thud);
      if (last) {
        music.add(rise(2 * BAR), t - BAR, 0.6, 0, 0.2);
      }
    }
    if (part === 'verse') {
      // room for the voice: what plays here is low, soft or far to the side
      hit(four(bar), bar, thud);
      bass(bar, i, 0.36);
      for (const b of [1, 3]) drums.add(clap(), t + b * BEAT, 0.85, 0, 0.15);
      hit(OFF, bar, (a, v) => drums.add(hat(0.05), a, 0.22 * v, 0.25, 0.05));
      double(bar, 0.5);
      if (i % 4 === 3) reed(bar, 3, 0.36, 0.45);
    }
    if (part === 'call') {
      double(bar, 0.9);
      crowd(t + 2 * BEAT, 0.8, 205, [420, 2000, 2750]);
      crowd(t + 3 * BEAT, 0.7, 180, [420, 2000, 2750]);
      wide((ear) => strings(CHORDS[[0, 2, 3, 3][i]], SA, BAR, ear), t, 0.45 + i * 0.1, 0.3);
      if (i === 2) music.add(rise(2 * BAR), t, 0.7, 0, 0.2);
    }
    if (part === 'chorus' || part === 'riff' || part === 'drop') {
      const words = part === 'chorus',
        // the second half of the riff belongs to the drums: tasha in front, no tune, no chords
        solo = part === 'riff' && i > 3;
      hit(four(bar), bar, thud);
      double(bar, solo ? 1 : 0.85);
      for (const b of [1, 3]) drums.add(clap(), t + b * BEAT, solo ? 0.7 : 0.95, 0, 0.18);
      hit(OFF, bar, (a, v) => drums.add(hat(0.09), a, 0.3 * v, -0.2, 0.06));
      for (const b of [0.5, 2.5]) drums.add(zanj(0.25), t + b * BEAT, 0.6, -0.45, 0.2);
      bass(bar, i, solo ? 0.24 : 0.36);
      if (!solo) {
        chords(bar, i, 0.32, {});
        reed(bar, i, words ? 0.42 : 0.7);
      }
      if (words && !odd) closed(bar, 0.95);
      if (i === 0) drums.add(zanj(0.9), t, part === 'drop' ? 0.6 : 0.45, 0, 0.4);
    }
    if (part === 'bridge') {
      // half the speed: the procession alone, then the film strings, then everything rises again
      double(bar, 1);
      if (i > 2) wide((ear) => strings(CHORDS[i % 4], SA, BAR, ear), t, i === 3 ? 0.4 : 0.7, 0.35);
      music.add(deep(deepest(ROOTS[i % 4]), BAR * 0.95), t, 0.22, 0, 0);
      if (i > 3) reed(bar, i, 0.4, 0.5);
      else if (!odd) horn(bar, i, 0.36, 0.55);
      if (i === 6) music.add(rise(2 * BAR), t, 0.7, 0, 0.2);
    }
    if (part === 'out') {
      if (i < 2) {
        double(bar, 0.9);
        hit(four(bar), bar, thud);
      }
      if (i === 1) closed(bar);
      if (i === 2) {
        thud(t);
        drums.add(zanj(0.9), t, 0.4, 0, 0.5);
      }
      if (last) drums.add(scooter(0.1), t + 2 * BEAT, 0.3, -0.6, 0.5);
    }
    // the menus: nothing here may cover a click or ask for attention, but the foot should move
    if (['sit', 'talk', 'far', 'quiet'].includes(part)) {
      const far = part === 'far';
      if (part !== 'quiet') {
        hit(four(bar), bar, (a, v) => thud(a, v * (far ? 0.5 : 0.74)));
        bass(bar, i, far ? 0.2 : 0.28, far ? 0.6 : 1.1);
      }
      if (part === 'sit' || part === 'talk') {
        for (const b of [1, 3]) drums.add(clap(), t + b * BEAT, 0.6, 0, 0.2);
        hit(OFF, bar, (a, v) => drums.add(hat(0.045), a, 0.2 * v, 0.3, 0.06));
        double(bar, 0.5);
      }
      if (part === 'talk') {
        chords(bar, i, 0.24, { open: 2600, shut: 700 });
        if (i % 4 > 1) reed(bar, i, 0.26, 0.6);
      }
      if (part === 'quiet') {
        wide((ear) => strings(CHORDS[i % 4], SA, BAR, ear), t, 0.45, 0.4);
      }
      if (far && i === 2) drums.add(scooter(0.1), t + 2.5 * BEAT, 0.16, 0.7, 0.8);
    }
  }
});
// Everything but the drums steps back when the kick lands
music.duck(kicks, menu ? 0.35 : 0.45, 0.1);
for (const k of ['l', 'r', 'room']) music[k].forEach((v, i) => (drums[k][i] += v));
// Below 45 Hz there is only rumble. The filter first hears the end of the loop, so that the seam stays silent
for (const k of ['l', 'r'])
  for (let twice = 0; twice < 2; twice++) {
    const b = drums[k],
      lead = b.slice(-RATE),
      all = new Float32Array(RATE + b.length);
    if (!menu) all.set(lead);
    all.set(b, RATE);
    b.set(high(all, 45).subarray(RATE));
  }
// moderate drive: pressed hard, every kick would push the tasha down for a moment
drums.finish({ size: 0.8, decay: 0.72, dark: 6000, level: 0.7, peak: 0.89, drive: 1.8 }).save(out);
if (menu) {
  const skip = 2 * BAR;
  console.log(
    `opening ${(ALONE * BEAT).toFixed(4)} s, repeats from ${(ALONE * BEAT + skip).toFixed(4)} s for ${(44 * BAR).toFixed(4)} s`,
  );
}
