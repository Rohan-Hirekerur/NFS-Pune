// Everything worth checking before a commit, in one go and with a short answer: tests, build, then speed and pictures on the phone.
// npm run check                    the phone is used only if it is connected and has been left alone for a minute
// npm run check -- --now           uses the phone even if someone touched it just now
// npm run check -- --no-phone      tests and build only (a few seconds)
// npm run check -- --area=<id>     drives a draft area instead (see tools/area.mjs)
// The last result is kept in data/check/, and the next one is compared with it. Pictures: data/check/phone.jpg
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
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

const [tests, build] = await Promise.all([run('npm', ['test']), run('npm', ['run', 'build'])]);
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
}

// --- the phone
const LOCAL = path.join(ROOT, '.tools/platform-tools/adb'),
  ADB = process.env.ADB ?? (fs.existsSync(LOCAL) ? LOCAL : 'adb'),
  sh = (c) => {
    try {
      return execFileSync(ADB, ['shell', c], { encoding: 'utf8', timeout: 15000, stdio: ['ignore', 'pipe', 'ignore'] });
    } catch {
      return '';
    }
  };
const busy = () => {
    if (has('--no-phone')) return 'not asked for';
    const p = sh('dumpsys power | grep -E "mWakefulness=|lastUserActivityTime="');
    if (!p) return 'no phone connected';
    if (!/mWakefulness=Awake/.test(p)) return 'the phone is asleep. Unlock it and try again';
    if (/isKeyguardShowing=true/.test(sh('dumpsys window | grep -m1 isKeyguardShowing')))
      return 'the phone is locked. Unlock it and try again';
    const s = num(p, /\((\d+) ms/) / 1000;
    return s < 60 && !has('--now')
      ? `someone used the phone ${Math.round(s)} s ago (a connected controller counts too). Wait a minute, or add --now`
      : '';
  },
  why = busy();
if (why) say(null, 'phone', why);
else {
  const open = await new Promise((r) => {
      const s = net.connect(5199, 'localhost', () => {
        s.destroy();
        r(true);
      });
      s.on('error', () => r(false));
    }),
    vite = open
      ? null
      : spawn('npx', ['vite', '--port', '5199', '--strictPort'], { cwd: ROOT, stdio: 'ignore', detached: true });
  process.on('exit', () => {
    try {
      if (vite) process.kill(-vite.pid);
    } catch {
      /* already gone */
    }
  });
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch('http://localhost:5199/')).ok) break;
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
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
console.log(`${lines.includes(false) ? 'NOT READY' : 'READY'} after ${Math.round((Date.now() - t0) / 1000)} s`);
process.exit(lines.includes(false) ? 1 : 0);
