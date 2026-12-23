// Renders the music that is computed and packs it for the game: node tools/music/build.mjs. Needs ffmpeg.
// The driving song is not computed: see fit.mjs and docs/music.md
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
const run = promisify(execFile),
  here = import.meta.dirname,
  out = path.join(here, '../../public/music'),
  only = process.argv[2],
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'music-'));
fs.mkdirSync(out, { recursive: true });
await Promise.all(
  [['after-rain', '128k']]
    .filter(([n]) => !only || n === only)
    .map(async ([name, rate]) => {
      const wav = path.join(tmp, `${name}.wav`),
        mp3 = path.join(out, `${name}.mp3`);
      await run(process.execPath, [path.join(here, `${name}.mjs`), wav]);
      await run('ffmpeg', [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-i',
        wav,
        '-map_metadata',
        '-1',
        '-c:a',
        'libmp3lame',
        '-b:a',
        rate,
        mp3,
      ]);
      console.log(`${name}: ${(fs.statSync(mp3).size / 1e6).toFixed(2)} MB`);
    }),
);
fs.rmSync(tmp, { recursive: true });
