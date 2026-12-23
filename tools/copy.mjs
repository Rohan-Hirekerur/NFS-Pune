// A working copy of the project for one agent, so that several can change code at the same time.
// npm run copy                       lists the copies, with the files changed in each
// npm run copy -- trees              makes one, from the last commit, with everything that git leaves out but the tools need
// npm run copy -- trees --patch      writes its changes into a file, new files included, and says how to bring them here
// npm run copy -- trees --remove     deletes it, unless it holds lines that this folder does not have (--force: even then)
// They stand in the folder for temporary files, or in --in=<folder>. Nothing is committed in a copy.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const ROOT = path.join(import.meta.dirname, '..'),
  // Without the heights, the map builder guesses the floors of nearly every house. The installed packages must be real: Vite does not follow links out of the folder.
  EXTRA = ['node_modules', '.tools', 'data/models', 'data/areas', 'data/raw/heights.bin'],
  args = process.argv.slice(2),
  name = args.find((a) => !a.startsWith('--')),
  has = (f) => args.includes(`--${f}`),
  stop = (t) => {
    console.error(t);
    process.exit(1);
  },
  git = (dir, ...a) => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8', maxBuffer: 1 << 29 }),
  copies = () =>
    git(ROOT, 'worktree', 'list', '--porcelain')
      .split('\n\n')
      .map((t) => ({ dir: /^worktree (.+)$/m.exec(t)?.[1], name: /^branch refs\/heads\/work\/(.+)$/m.exec(t)?.[1] }))
      .filter((c) => c.name),
  changed = (dir) => {
    git(dir, 'add', '--all', '--intent-to-add'); // so that a diff shows new files
    return git(dir, 'diff', 'HEAD', '--name-only').split('\n').filter(Boolean);
  };
// lines that were added in the copy and are nowhere in the same file here. Generated and binary files do not count: they are made again.
const missing = (dir) =>
  changed(dir)
    .filter((f) => !f.startsWith('public/') && !/\.(png|webp|bin|glb|mp3)$/.test(f))
    .flatMap((f) => {
      const here = path.join(ROOT, f),
        text = fs.existsSync(here) ? fs.readFileSync(here, 'utf8') : '';
      return git(dir, 'diff', 'HEAD', '--', f)
        .split('\n')
        .filter((l) => l.startsWith('+') && !l.startsWith('+++') && l.trim().length > 12 && !text.includes(l.slice(1)))
        .map((l) => `${f}: ${l.slice(1, 121)}`);
    });
if (!name) {
  const l = copies();
  for (const c of l) console.log(`${c.name}  ${c.dir}\n  ${changed(c.dir).join('\n  ') || 'nothing changed'}`);
  if (!l.length) console.log('No working copies.');
} else if (!/^[a-z][\w-]*$/.test(name)) stop('A short name in small letters, please.');
else if (has('patch') || has('remove')) {
  const c = copies().find((q) => q.name === name) ?? stop(`There is no copy "${name}". npm run copy lists them.`);
  if (has('patch')) {
    const files = changed(c.dir),
      out = `${c.dir}.patch`;
    fs.writeFileSync(out, git(c.dir, 'diff', 'HEAD', '--binary', '--', '.', ':!public'));
    console.log(
      `${files.join('\n')}\n\nBring them here:  git apply --3way "${out}"\nWhat lies in public/ is left out. Build it again here.`,
    );
  } else {
    const l = has('force') ? [] : missing(c.dir);
    if (l.length)
      stop(`${l.length} lines are only in the copy:\n${l.slice(0, 20).join('\n')}\nDelete it all the same: --force`);
    git(ROOT, 'worktree', 'remove', '--force', c.dir);
    git(ROOT, 'branch', '-D', `work/${name}`);
    fs.rmSync(`${c.dir}.patch`, { force: true });
    console.log(`${c.dir} is gone.`);
  }
} else {
  const dir = path.join(
    path.resolve(args.find((a) => a.startsWith('--in='))?.slice(5) ?? path.join(os.tmpdir(), 'pune-copies')),
    name,
  );
  if (fs.existsSync(dir)) stop(`${dir} exists already.`);
  git(ROOT, 'worktree', 'add', '-q', '-b', `work/${name}`, dir, 'HEAD');
  for (const f of EXTRA)
    if (fs.existsSync(path.join(ROOT, f)))
      fs.cpSync(path.join(ROOT, f), path.join(dir, f), {
        recursive: true,
        verbatimSymlinks: true,
        mode: fs.constants.COPYFILE_FICLONE, // takes no room on a disk that can share blocks
      });
    else console.warn(`${f} is missing here, so the copy has none either`);
  const open = git(ROOT, 'status', '--porcelain').trim();
  console.log(`${dir}\nMade from the last commit.${open ? ' Not in it, because not committed:\n' + open : ''}`);
}
