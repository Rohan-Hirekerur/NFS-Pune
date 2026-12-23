// Publishes the committed version: tags it with today's date and pushes. GitHub then tests it, builds the one-file game and attaches it to a release (.github/workflows/release.yml).
// Usage: npm run release -- "What changed, in a line or two"
import { execFileSync } from 'node:child_process';
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim(),
  stop = (t) => {
    console.error(t);
    process.exit(1);
  },
  notes = process.argv.slice(2).join(' ').trim();
if (!notes) stop('Say what changed:  npm run release -- "Rain drops on the car"');
if (git('status', '--porcelain')) stop('Commit your changes first. A release is made from what is committed.');
const repo = git('remote', 'get-url', 'origin').replace(/\.git$/, ''),
  d = new Date(),
  day = `v${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`;
git('fetch', '--quiet', '--tags', 'origin');
const n = git('tag', '-l', `${day}*`).split('\n').filter(Boolean).length,
  tag = n ? `${day}-${n + 1}` : day;
git('push', '--quiet', 'origin', 'HEAD');
git(
  'tag',
  '-a',
  tag,
  '-m',
  `${notes}\n\nDownload Pune-Underground.html, then open it in Chrome. It needs no internet.`,
);
git('push', '--quiet', 'origin', tag);
console.log(`${tag} is on its way. In a few minutes it will be here:\n${repo}/releases/latest`);
