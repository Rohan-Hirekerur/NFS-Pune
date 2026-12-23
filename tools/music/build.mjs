// Renders the menu track "कट्टा" and packs it for the game: node tools/music/build.mjs. Needs ffmpeg.
// Prints the line for TRACKS in src/game/music.js. The driving song is not computed: see fit.mjs and docs/music.md
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { LAP } from '../../src/game/music.js';
const LOUD = -15, // LUFS, where the tracks in the game are
  here = import.meta.dirname,
  out = path.join(here, '../../public/music/katta.mp3'),
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'music-')),
  wav = path.join(tmp, 'katta.wav'),
  quiet = ['-hide_banner', '-loglevel', 'error', '-y'],
  said = execFileSync(process.execPath, [path.join(here, 'street.mjs'), 'menu-long', wav], { encoding: 'utf8' }),
  [, intro, loop] = /repeats from ([\d.]+) s for ([\d.]+) s/.exec(said).map(Number),
  // the file begins LAP before the opening and ends LAP after the first repeat has begun
  part = ['-t', String(intro + loop + 2 * LAP), '-i', wav],
  loudness = (args) =>
    Number(
      /Integrated loudness:\s+I:\s+(-?[\d.]+)/.exec(
        spawnSync('ffmpeg', ['-hide_banner', '-nostats', ...args, '-af', 'ebur128', '-f', 'null', '-'], {
          encoding: 'utf8',
        }).stderr,
      )[1],
    );
execFileSync('ffmpeg', [
  ...[...quiet, ...part],
  ...['-af', `volume=${LOUD - loudness(part)}dB,alimiter=limit=0.89:level=false:latency=true`],
  ...['-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '160k', out],
]);
fs.rmSync(tmp, { recursive: true });
console.log(`public/music/katta.mp3: ${(fs.statSync(out).size / 1e6).toFixed(2)} MB, ${loudness(['-i', out])} LUFS
  { file: '/music/katta.mp3', intro: ${intro}, loop: ${loop}, gain: 1.1, mr: 'कट्टा', en: 'The hangout' },`);
