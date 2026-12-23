// Runs after `vite build`. Lists every built file with its size and content hash in precache.json, and stamps the version into sw.js:
// a browser only looks for a new version of the game when sw.js itself has changed. Usage: node tools/precache.mjs [built folder]
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
const out = path.resolve(process.argv[2] ?? path.join(import.meta.dirname, '../dist')),
  worker = path.join(out, 'sw.js'),
  MARK = /const VERSION = '[^']*'/,
  SKIP = new Set(['sw.js', 'precache.json']);
if (!fs.existsSync(path.join(out, 'index.html')) || !fs.existsSync(worker)) {
  console.error(`No built game in ${out}. Run: npm run build`);
  process.exit(1);
}
const sha = (b) => createHash('sha256').update(b).digest('hex').slice(0, 32),
  files = [];
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const f = path.join(d, e.name),
      name = path.relative(out, f).split(path.sep).join('/');
    if (e.name.startsWith('.') || SKIP.has(name) || name.endsWith('.map')) continue;
    if (e.isDirectory()) walk(f);
    else if (e.isFile()) {
      const b = fs.readFileSync(f);
      files.push([name, b.length, sha(b)]);
    }
  }
};
walk(out);
files.sort((a, b) => (a[0] < b[0] ? -1 : 1));
const version = sha(JSON.stringify(files)).slice(0, 12),
  bytes = files.reduce((n, f) => n + f[1], 0),
  src = fs.readFileSync(worker, 'utf8');
if (!MARK.test(src)) {
  console.error('public/sw.js has lost its VERSION line, so updates would never be noticed.');
  process.exit(1);
}
fs.writeFileSync(worker, src.replace(MARK, `const VERSION = '${version}'`));
fs.writeFileSync(path.join(out, 'precache.json'), JSON.stringify({ version, bytes, files }));
console.log(`offline list: ${files.length} files, ${(bytes / 1e6).toFixed(1)} MB, version ${version}`);
