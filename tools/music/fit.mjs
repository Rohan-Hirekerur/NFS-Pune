// Makes any recording fit the game: cuts the part that repeats, brings it to the loudness of the other tracks, and packs it into public/music.
// node tools/music/fit.mjs <recording> <name> [--loop=<bars>x<beats a minute>] [--from=<seconds>]
//   without --loop, the whole song repeats, from its first sound to its last
//   with it, exactly that many bars of four beats, from the first sound or from --from
// Prints the line for TRACKS in src/game/music.js, and changes no code itself. Needs ffmpeg.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { LAP } from '../../src/game/music.js';
const LOUD = -15, // LUFS, where the tracks in the game are
  PEAK = -1,
  RATE = 44100,
  MOST = 3.5e6, // nearly three minutes at 160 kbit/s
  opt = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3),
  [take, name] = process.argv.slice(2).filter((a) => !a.startsWith('--')),
  stop = (t) => {
    console.error(t);
    process.exit(1);
  };
if (!name || !/^[a-z0-9-]+$/.test(name)) stop('node tools/music/fit.mjs <recording> <name-in-small-letters>');
const raw = ['-f', 'f32le', '-ar', String(RATE), '-ac', '2'],
  quiet = ['-hide_banner', '-loglevel', 'error'],
  bytes = execFileSync('ffmpeg', [...quiet, '-i', take, '-vn', ...raw, '-'], { maxBuffer: 1e9 }),
  sound = new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)),
  frames = sound.length / 2,
  peak = sound.reduce((a, b) => Math.max(a, Math.abs(b)), 0),
  heard = (i) => Math.max(Math.abs(sound[i * 2]), Math.abs(sound[i * 2 + 1])) > peak * 0.004;
let first = 0,
  last = frames - 1;
while (first < last && !heard(first)) first++;
while (last > first && !heard(last)) last--;
if (opt('from')) first = Math.round(opt('from') * RATE);
const [bars, tempo] = opt('loop')?.split('x').map(Number) ?? [],
  loop = bars ? (bars * 4 * 60) / tempo : (last - first + 1) / RATE,
  L = Math.round(loop * RATE),
  lap = Math.round(LAP * RATE);
if (!(L > 0) || first + L > frames)
  stop(`The recording ends ${((first + L) / RATE - frames / RATE).toFixed(1)} s before the loop does.`);
// The loop, with LAP more on both sides, taken from its other end (see src/game/music.js)
const cut = new Float32Array((L + lap * 2) * 2);
for (let i = 0; i < L + lap * 2; i++) {
  const from = first + ((i - lap + L) % L);
  cut[i * 2] = sound[from * 2];
  cut[i * 2 + 1] = sound[from * 2 + 1];
}
const input = Buffer.from(cut.buffer),
  loudness = (args, data) => {
    const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', ...args, '-af', 'ebur128', '-f', 'null', '-'], {
      input: data,
      encoding: 'utf8',
      maxBuffer: 1e8,
    });
    return Number(/Integrated loudness:\s+I:\s+(-?[\d.]+)/.exec(r.stderr)?.[1]);
  },
  before = loudness([...raw, '-i', '-'], input),
  rate = ((loop + LAP * 2) * 160e3) / 8 < MOST ? 160 : 128,
  out = path.join(import.meta.dirname, '../../public/music', `${name}.mp3`);
execFileSync(
  'ffmpeg',
  [
    ...[...quiet, '-y', ...raw, '-i', '-'],
    ...['-af', `volume=${LOUD - before}dB,alimiter=limit=${10 ** (PEAK / 20)}:level=false:latency=true`],
    ...['-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', `${rate}k`, out],
  ],
  { input },
);
const size = fs.statSync(out).size;
console.log(`public/music/${name}.mp3: ${(size / 1e6).toFixed(2)} MB, ${loop.toFixed(1)} s that repeat
loudness ${before} LUFS in the recording, ${loudness(['-i', out])} now (the game's tracks: about ${LOUD})
${size > MOST ? 'Larger than 3.5 MB: choose fewer bars.\n' : ''}for TRACKS in src/game/music.js, with the names filled in:
  { file: '/music/${name}.mp3', loop: ${bars ? `(${bars} * 4 * 60) / ${tempo}` : loop.toFixed(4)}, gain: 1.1, mr: '', en: '' },`);
