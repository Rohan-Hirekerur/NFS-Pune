// The notes that people and Claude work from: everything they name must exist, and rules and skills must be found when they are needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const ROOT = path.join(import.meta.dirname, '..'),
  read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8'),
  list = (dir) => fs.readdirSync(path.join(ROOT, dir)),
  rules = list('.claude/rules').map((f) => `.claude/rules/${f}`),
  skills = list('.claude/skills').filter((f) => !f.startsWith('.')),
  notes = [
    ...['CLAUDE.md', 'README.md', 'areas/README.md', 'docs/music.md'],
    ...rules,
    ...skills.map((s) => `.claude/skills/${s}/SKILL.md`),
  ],
  // the lines between --- at the top of a file
  head = (f) => /^---\n([\s\S]+?)\n---\n/.exec(read(f))?.[1] ?? '';

test('every file, folder and command in the notes exists', () => {
  const scripts = JSON.parse(read('package.json')).scripts,
    wrong = [];
  for (const f of notes) {
    const text = read(f);
    for (const [, s] of text.matchAll(/npm run (?:-s )?([a-z][\w:-]*)/g))
      if (!scripts[s]) wrong.push(`${f}: npm run ${s}`);
    // paths from the root of the project, without those that hold a placeholder or are made on the way
    for (const [, p] of text.matchAll(
      /(?<![\w/.-])((?:src|tools|tests|docs|areas|public|\.claude|\.github|\.githooks)\/[\w./*<>{},-]*)/g,
    )) {
      const clean = p.replace(/[.,]+$/, '');
      if (/[<{]/.test(clean)) continue;
      if (clean.includes('*') ? !fs.globSync(clean, { cwd: ROOT }).length : !fs.existsSync(path.join(ROOT, clean)))
        wrong.push(`${f}: ${clean}`);
    }
  }
  assert.deepEqual([...new Set(wrong)], []);
});

test('every rule belongs to files that exist', () => {
  for (const f of rules) {
    const paths = [...head(f).matchAll(/^ {2}- "(.+)"$/gm)].map((m) => m[1]);
    assert.ok(paths.length, `${f} says which files it is for`);
    for (const p of paths) assert.ok(fs.globSync(p, { cwd: ROOT }).length, `${f}: nothing matches ${p}`);
  }
});

test('every skill has its name and says when to use it, and CLAUDE.md lists them all', () => {
  const main = read('CLAUDE.md');
  for (const s of skills) {
    const h = head(`.claude/skills/${s}/SKILL.md`),
      about = /^description: (.+)$/m.exec(h)?.[1] ?? '';
    assert.equal(/^name: (.+)$/m.exec(h)?.[1], s);
    assert.ok(about.length > 80 && about.length < 1000 && /\bUse (it|when)/.test(about), `${s}: what it does and when`);
    assert.ok(!/: /.test(about), `${s}: a colon with a space ends the description early`);
    assert.ok(main.includes(`\`${s}\``), `CLAUDE.md lists ${s}`);
  }
});

test('landmarks.js is what its parts make', () => {
  const out = path.join(os.tmpdir(), `landmarks-${process.pid}.js`);
  execFileSync(process.execPath, [path.join(ROOT, 'tools/landmarks/build.mjs'), out]);
  const same = fs.readFileSync(out, 'utf8') === read('src/world/city/landmarks.js');
  fs.unlinkSync(out);
  assert.ok(same, 'run: node tools/landmarks/build.mjs');
});
