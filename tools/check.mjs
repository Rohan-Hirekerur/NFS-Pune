// Everything worth checking before a commit, in one go and with a short answer: layout of the changed files, tests, build, a short drive in a Chrome without a window, then speed and pictures on the phone.
// npm run check                    the phone is used only if it is connected and has been left alone for a minute
// npm run check -- --now           uses the phone even if someone touched it just now
// npm run check -- --no-phone      everything but the phone (a minute)
// npm run check -- --area=<id>     drives a draft area instead (see tools/area.mjs)
// A commit that contains code is refused until this has passed (.githooks/pre-commit).
// The last result is kept in data/check/, and the next one is compared with it. Pictures: data/check/phone.jpg
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { drive } from './drive.mjs';
import { obstacle, state } from './phone-usb.mjs';
import { keep, stamp } from './stamp.mjs';
const ROOT = path.join(import.meta.dirname, '..'),
  OUT = path.join(ROOT, 'data/check'),
  args = process.argv.slice(2),
  has = (f) => args.includes(f),
  area = args.find((a) => a.startsWith('--area='))?.slice(7) ?? '',
  t0 = Date.now();
fs.mkdirSync(OUT, { recursive: true });
const run = (cmd, a, env = {}) =>
  new Promise((r) => {
    const p = spawn(cmd, a, { cwd: ROOT, env: { ...process.env, ...env } });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('error', (e) => r({ code: 1, out: e.message }));
    p.on('close', (code) => r({ code, out }));
  });
const lines = [],
  say = (ok, what, t) => {
    lines.push(ok);
    console.log(`${ok === true ? 'ok  ' : ok === null ? 'skip' : 'FAIL'} ${what.padEnd(9)} ${t}`);
  },
  num = (s, re) => Number(re.exec(s)?.[1] ?? NaN);

// Lays out what has changed since the last commit. It reads every line for that, so it finds broken syntax too.
{
  const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean),
    files = [...git('diff', '--name-only', '--diff-filter=d', 'HEAD'), ...git('ls-files', '-o', '--exclude-standard')];
  if (files.length) {
    const r = await run('npx', ['prettier', '--write', '--ignore-unknown', ...files]),
      done = r.out.split('\n').filter((l) => / \d+ms$/.test(l)).length,
      errors = r.out.split('\n').filter((l) => /error/i.test(l));
    say(r.code === 0, 'layout', r.code ? errors.slice(0, 4).join(' | ') : `${done} files laid out again`);
    if (r.code) process.exit(1);
  }
}
// One after the other, and the tests on a quarter of the processor: the laptop crashed with a processor error while all of it ran at once (24 Dec 2026)
const code = stamp(),
  tests = await run(process.execPath, [
    '--test',
    `--test-concurrency=${Math.max(2, os.cpus().length >> 2)}`,
    'tests/*.test.mjs',
  ]),
  build = await run('npm', ['run', 'build']);
{
  const pass = num(tests.out, /pass (\d+)/),
    fail = num(tests.out, /fail (\d+)/),
    bad = [...new Set([...tests.out.matchAll(/^\s*✖ (.+?) \(/gm)].map((m) => m[1]))];
  say(
    tests.code === 0,
    'tests',
    tests.code === 0
      ? `${pass} pass`
      : `${fail} of ${pass + fail} fail: ${bad.slice(0, 6).join(' | ') || tests.out.slice(-300)}`,
  );
}
{
  const m = /offline list: (\d+) files, ([\d.]+ MB), version (\w+)/.exec(build.out);
  say(build.code === 0 && !!m, 'build', m ? `${m[2]} in ${m[1]} files, version ${m[3]}` : build.out.trim().slice(-400));
  if (build.code === 0) {
    const r = await drive();
    say(r.ok, 'drive', r.text);
  }
}

// --- the phone
const phone = has('--no-phone') ? null : state(),
  why = !phone
    ? 'not asked for'
    : obstacle(phone) ||
      (phone.idle < 60 && !has('--now')
        ? `someone used the phone ${Math.round(phone.idle)} s ago (a connected controller counts too). Wait a minute, or add --now`
        : '');
if (why) say(null, 'phone', why);
else {
  const list = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/areas/index.json'))),
    part = area ? list.find((a) => a.id === area) : list[0];
  if (!part) {
    console.log(`There is no area "${area}". Build it with: npm run area -- "Its name"`);
    process.exit(1);
  }
  const places = area ? part.places.slice(0, 3).map((p) => p.id) : ['goodluck', 'fcroad', 'deccan'],
    shot = path.join(OUT, 'p-');
  for (const f of fs.readdirSync(OUT)) if (/^p-.*\.jpg$/.test(f)) fs.unlinkSync(path.join(OUT, f));
  const r = await run('node', ['tools/phonerun.mjs', `area=${part.id}`, shot, places.join(',')]),
    log = path.join(OUT, `last${area && '-' + area}.json`),
    old = fs.existsSync(log) ? JSON.parse(fs.readFileSync(log)) : {},
    now = { heat: num(r.out, /before: battery ([\d.]+)/) };
  for (const p of places) {
    const l = r.out.split('\n').find((q) => q.includes(` ${p} `) && q.includes('fps'));
    if (!l) {
      say(
        false,
        p,
        r.out
          .split('\n')
          .filter((q) => /FAILED|ERROR|LIMIT|locked|off/.test(q))
          .join(' ')
          .slice(0, 300) || 'no answer',
      );
      continue;
    }
    const v = (now[p] = {
        fps: num(l, /([\d.]+) fps/),
        p95: num(l, /p95 ([\d.]+)/),
        draws: num(l, /draws (\d+)/),
        tris: num(l, /tris (\d+)k/),
      }),
      o = old[p];
    say(
      v.fps >= 55 || now.heat >= 40,
      p,
      `${v.fps} fps, slowest 5% ${v.p95} ms, ${v.draws} draws, ${v.tris}k triangles${o ? `   (last time ${o.fps} fps, ${o.draws} draws, ${o.tris}k at ${old.heat} °C)` : ''}`,
    );
  }
  const errors = r.out.split('\n').filter((l) => /^PAGE ERROR|^error /.test(l));
  if (errors.length) say(false, 'errors', errors.slice(0, 3).join(' | ').slice(0, 500));
  console.log(
    `     battery   ${now.heat} °C${now.heat >= 40 ? '. A phone this warm slows itself down, so the speed counts for little' : ''}`,
  );
  if (places.every((p) => now[p])) fs.writeFileSync(log, JSON.stringify(now));
  const pics = fs
    .readdirSync(OUT)
    .filter((f) => /^p-.*\.jpg$/.test(f))
    .map((f) => path.join(OUT, f));
  if (pics.length) {
    try {
      await (await import('./sheet.mjs')).sheet(path.join(OUT, 'phone.jpg'), pics);
      console.log('     pictures  data/check/phone.jpg');
    } catch {
      console.log(`     pictures  ${pics.map((p) => path.relative(ROOT, p)).join('  ')}`);
    }
  }
}
if (!lines.includes(false)) keep(code);
console.log(`${lines.includes(false) ? 'NOT READY' : 'READY'} after ${Math.round((Date.now() - t0) / 1000)} s`);
process.exit(lines.includes(false) ? 1 : 0);
