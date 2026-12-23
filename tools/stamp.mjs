// What the last passed `npm run check` had looked at, as one number over every file that the game or its tools are made of.
// .githooks/pre-commit asks here whether the code is still the same. Notes do not count.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.join(import.meta.dirname, '..'),
  FILE = path.join(ROOT, 'data/check/passed.txt');
export const isCode = (f) => !/^(docs|\.claude)\/|\.md$|^\.git/.test(f);
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).split('\0').filter(Boolean);
export function stamp() {
  const h = createHash('sha1');
  for (const f of git('ls-files', '-co', '--exclude-standard', '-z').filter(isCode).sort()) {
    const p = path.join(ROOT, f);
    if (fs.existsSync(p)) h.update(f).update(fs.readFileSync(p));
  }
  return h.digest('hex');
}
export const keep = (s) => fs.writeFileSync(FILE, s);
if (import.meta.main) {
  const staged = git('diff', '--cached', '--name-only', '-z').filter(isCode),
    last = fs.existsSync(FILE) ? fs.readFileSync(FILE, 'utf8') : '';
  if (staged.length && last !== stamp()) {
    console.error(
      `Not committed: the code has changed since the last \`npm run check\` that passed. Run it, then commit again.\n(${staged.length} code files staged. A few seconds without the phone: npm run check -- --no-phone)`,
    );
    process.exit(1);
  }
}
