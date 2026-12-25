// Makes the sounds of the car: public/sound/*.mp3 and src/game/voices.js, from the recordings in tools/sound/raw/ (where they come from: CREDITS.md). Needs ffmpeg.
// node tools/sound/build.mjs            everything, about half a minute
// node tools/sound/build.mjs retro      one voice, with what was measured on every loop; `tyres`, `horns` and `crash` work too
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { SR, read, rms, smooth } from './dsp.mjs';
import { filter, voice } from './voice.mjs';
import { hoot } from './hoot.mjs';
const { VOICES, TYRES, BANGS, HORNS, CRASH, SCRAPE } = await import(process.env.CAST ?? './cast.mjs'); // another list, to try voices out
const HERE = import.meta.dirname,
  ROOT = path.join(HERE, '../..'),
  RAW = `${process.env.RAW ?? path.join(HERE, 'raw')}/`,
  OUT = process.env.OUT ?? path.join(ROOT, 'public/sound'),
  MARK = 0.03,
  EDGE = 0.03; // every loop goes on for this long before and after itself
const round = (v) => Math.round(v * 1e6) / 1e6;
// One file from many sounds, with a click in front, by which the game finds out where the first sample is
function pack(name, sounds, rate) {
  const E = Math.round(EDGE * SR),
    parts = [new Float32Array(Math.round(0.1 * SR))],
    spots = [];
  parts[0][Math.round(MARK * SR)] = 0.98;
  let at = parts[0].length;
  // loop: the sound goes round. lead: it goes round from this sample on, after a beginning that is heard once
  for (const { y, loop, lead = 0 } of sounds) {
    const n = y.length,
      z = new Float32Array(n + 2 * E);
    for (let i = 0; i < z.length; i++) {
      const j = i - E;
      z[i] = !loop ? (y[j] ?? 0) : lead ? (y[j < n ? j : lead + (j - n)] ?? 0) : y[(j + 4 * n) % n];
    }
    parts.push(z);
    spots.push([round((at + E) / SR), round(n / SR)]);
    at += z.length;
  }
  const all = new Float32Array(at);
  let i = 0,
    peak = 0;
  for (const p of parts) {
    all.set(p, i);
    i += p.length;
  }
  for (const v of all) peak = Math.max(peak, Math.abs(v));
  if (peak > 0.99) throw new Error(`${name} is too loud: ${peak.toFixed(2)}`);
  fs.mkdirSync(OUT, { recursive: true });
  execFileSync(
    'ffmpeg',
    [
      ...['-v', 'error', '-y', '-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', '-'],
      ...['-c:a', 'libmp3lame', '-b:a', rate, '-map_metadata', '-1', path.join(OUT, name)],
    ],
    { input: Buffer.from(all.buffer) },
  );
  return spots;
}
// A loop of noise that has no beat: the end fades into what came before the start
function weave({ file, from, to, low, high, fade = 0.5 }) {
  let x = Float64Array.from(read(RAW + file, from, to));
  for (let k = 0; k < 2; k++) x = filter(filter(x, 'high', high), 'low', low);
  const loud = x.map((v) => v * v);
  smooth(loud, Math.round(SR * 0.16));
  x = x.map((v, i) => v / Math.sqrt(loud[i] + 1e-9));
  const F = Math.round(fade * SR),
    n = x.length - F,
    y = x.slice(F);
  for (let i = 0; i < F; i++) {
    const k = ((i + 0.5) / F) * (Math.PI / 2);
    y[n - F + i] = y[n - F + i] * Math.cos(k) + x[i] * Math.sin(k);
  }
  // howls have tips that would be cut off
  const k = 0.2 / rms(y);
  return y.map((v) => Math.tanh(v * k * 1.3) / 1.3);
}
const bang = ({ file, at, long }) => {
  const x = filter(read(RAW + file, at - 0.004, at + long), 'high', 90),
    top = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  return x.map((v, i) => (v / top) * 0.85 * Math.min(1, i / 120) * Math.min(1, (x.length - i) / (x.length * 0.45)));
};
// One hit, cut as loud to the ear as all others: by its loudest tenth of a second, and never beyond the edge
const knock = ({ file, at, long, high = 70, low, slow = 1, gain = 1 }) => {
  let x = filter(read(RAW + file, at - 0.006, at + long), 'high', high);
  if (low) x = filter(x, 'low', low);
  if (slow !== 1) {
    const y = new Float32Array(Math.floor((x.length - 1) / slow));
    for (let i = 0; i < y.length; i++) {
      const j = Math.floor(i * slow),
        f = i * slow - j;
      y[i] = x[j] * (1 - f) + x[j + 1] * f;
    }
    x = y;
  }
  const W = Math.round(SR * 0.1);
  let loud = 0,
    top = 0;
  for (let i = 0; i + W < x.length; i += W >> 2) loud = Math.max(loud, rms(x.slice(i, i + W)));
  for (const v of x) top = Math.max(top, Math.abs(v));
  const k = Math.min((0.2 * gain) / loud, 2.2 / top);
  return x.map(
    (v, i) => Math.tanh(v * k * 1.1) * 0.88 * Math.min(1, i / 90) * Math.min(1, (x.length - i) / (x.length * 0.35)),
  );
};
const only = process.argv[2],
  index = {};
for (const [id, v] of Object.entries(VOICES)) {
  if (only && only !== id) continue;
  const { on, off } = voice(v, RAW, only ? console.log : undefined),
    file = `${id}.mp3`,
    spots = pack(
      file,
      [...on, ...off].map((l) => ({ y: l.y, loop: true })),
      '128k',
    ),
    line = (l, i) => [...spots[i], round(l.rpm), +(l.fit ?? 1).toFixed(2)];
  index[id] = { file: `/sound/${file}`, ...v.play, on: on.map(line), off: off.map((l, i) => line(l, on.length + i)) };
  console.log(
    `${file}: ${on.length} loops pulling, ${off.length} coasting, ${Math.round(fs.statSync(path.join(OUT, file)).size / 1024)} kB`,
  );
}
if (!only || only === 'tyres') {
  const names = Object.keys(TYRES),
    spots = pack(
      'tyres.mp3',
      [...names.map((k) => ({ y: weave(TYRES[k]), loop: true })), ...BANGS.map((b) => ({ y: bang(b) }))],
      '112k',
    );
  index.tyres = {
    file: '/sound/tyres.mp3',
    ...Object.fromEntries(names.map((k, i) => [k, spots[i]])),
    pops: spots.slice(names.length),
    gain: Object.fromEntries(names.map((k) => [k, TYRES[k].gain])),
  };
  console.log(`tyres.mp3: ${Math.round(fs.statSync(path.join(OUT, 'tyres.mp3')).size / 1024)} kB`);
}
if (!only || only === 'horns') {
  const names = Object.keys(HORNS),
    all = names.map((k) => hoot(HORNS[k], RAW)),
    spots = pack('horns.mp3', all, '112k');
  index.horns = {
    file: '/sound/horns.mp3',
    // [second in the file, length, where the loop begins in it (0: there is none), speed, loudness]
    ...Object.fromEntries(
      names.map((k, i) => [k, [...spots[i], round(all[i].lead / SR), HORNS[k].rate, HORNS[k].gain]]),
    ),
  };
  for (const [i, k] of names.entries())
    if (only) console.log(`  ${k}: ${(all[i].y.length / SR).toFixed(2)} s, ${all[i].said}`);
  console.log(`horns.mp3: ${Math.round(fs.statSync(path.join(OUT, 'horns.mp3')).size / 1024)} kB`);
}
if (!only || only === 'crash') {
  const all = Object.entries(CRASH).flatMap(([k, l]) => l.map((q) => ({ k, y: knock(q) }))),
    spots = pack('crash.mp3', [...all, { y: weave(SCRAPE), loop: true }], '112k');
  index.crash = { file: '/sound/crash.mp3', scrape: [spots.at(-1)] };
  for (const [i, { k }] of all.entries()) (index.crash[k] ??= []).push(spots[i]);
  console.log(`crash.mp3: ${all.length} hits, ${Math.round(fs.statSync(path.join(OUT, 'crash.mp3')).size / 1024)} kB`);
}
if (!only) {
  const { tyres, horns, crash, ...voices } = index,
    out = process.env.OUT ? path.join(OUT, 'voices.js') : path.join(ROOT, 'src/game/voices.js');
  fs.writeFileSync(
    out,
    `// Written by tools/sound/build.mjs. Change tools/sound/cast.mjs instead.\n// Loops: [second in the file, length in seconds, revs, how well it fits the one before]. k: revs of the recording for one of the car\nexport const VOICES = ${JSON.stringify(voices)};\nexport const TYRES = ${JSON.stringify(tyres)};\nexport const HORNS = ${JSON.stringify(horns)};\n// Crashes: [second in the file, length]. scrape goes round\nexport const CRASH = ${JSON.stringify(crash)};\n`,
  );
  execFileSync('npx', ['prettier', '--write', '--log-level', 'warn', out], { cwd: ROOT });
}
