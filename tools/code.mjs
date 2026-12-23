// The code at a glance, printed fresh from the files, so it is never out of date.
// npm run code                 every file: its length and what it is for (its first comment)
// npm run code -- <word>       the files with this word in their path: what each one exports, and the functions in it, with line numbers
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.join(import.meta.dirname, '..'),
  word = process.argv[2],
  files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', 'src', 'tools', 'tests'], {
    cwd: ROOT,
    encoding: 'utf8',
  })
    .split('\n')
    .filter((f) => /\.m?js$/.test(f) && fs.existsSync(path.join(ROOT, f)) && (!word || f.includes(word)))
    .sort();
if (!files.length) console.log(`No code file has "${word}" in its path.`);
let folder = '';
for (const f of files) {
  const lines = fs.readFileSync(path.join(ROOT, f), 'utf8').trimEnd().split('\n'),
    about = /^\/\/ (.+)/.exec(lines[0])?.[1].split(/(?<=\.) /)[0] ?? '',
    at = path.dirname(f);
  if (at !== folder) console.log(`\n${(folder = at)}/`);
  console.log(`  ${path.basename(f).padEnd(22)} ${String(lines.length).padStart(5)}  ${about.slice(0, 150)}`);
  if (word)
    lines.forEach((l, i) => {
      // things at the top of the file, the second and later names of a chained const, and the methods of a class
      if (
        /^(export |(async )?function |class |const \w+ = (async )?(\(|\w+ =>))/.test(l) ||
        /^ {2}\w+ = (async )?(\(|\w+ =>)/.test(l) ||
        (/^ {2}(async |get |static )?\w+\(.*\) \{$/.test(l) && !/^ {2}(if|for|while|switch)\b/.test(l))
      )
        console.log(`      ${String(i + 1).padStart(5)}  ${l.replace(/ (=>|\{|\()?$/, '').slice(0, 130)}`);
    });
}
