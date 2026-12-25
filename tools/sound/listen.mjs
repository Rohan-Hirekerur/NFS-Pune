// Records the car as the game plays it: the real driving model and the real sound code, driven through a few scenes in a browser without a window. Nothing of it is audible.
// node tools/sound/listen.mjs <folder> [car=retro] [mode=real] [scene ...]      writes <folder>/<car>-<scene>.wav and prints how loud each part is
// Scenes: pull (through the gears, then off the throttle), drift, burnout, spin (on the spot, held on the brake), donut (turning on the spot), brakes, bend (an ordinary one: the tyres must be silent), rev (standing on the brake), horn (a tap, held, and at speed), street (the horns of the traffic one after the other: two-wheeler, rickshaw, car, bus, truck, near and then 30 m away), crash (one hit and one fall of every material, then the howl of a parked car and a scrape along a wall), garage
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { SR, read, rms, spectrum } from './dsp.mjs';
const ROOT = path.join(import.meta.dirname, '../..'),
  [out, ...words] = process.argv.slice(2),
  opt = Object.fromEntries(words.filter((w) => w.includes('=')).map((w) => w.split('='))),
  car = opt.car ?? 'maval',
  mode = opt.mode ?? 'arcade',
  chosen = words.filter((w) => !w.includes('=')),
  CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
// [seconds, what is pressed]
const SCENES = {
  pull: [[0.8, {}], [9, { throttle: 1 }], [2.5, {}]], // prettier-ignore
  drift: [[4, { throttle: 1 }], [0.4, { throttle: 0.3, steer: 1, handbrake: 1 }], [2.2, { throttle: 1, steer: 0.7 }], [2, { throttle: 0.7, steer: -0.6 }], [1.2, {}]], // prettier-ignore
  burnout: [[0.4, {}], [2.5, { throttle: 1 }]], // prettier-ignore
  brakes: [[4.5, { throttle: 1 }], [2.6, { brake: 1 }], [0.6, {}]], // prettier-ignore
  bend: [[3.4, { throttle: 0.8 }], [2, { throttle: 0.4, steer: 0.4 }], [1, { throttle: 0.4 }]], // prettier-ignore
  spin: [[0.2, {}], [2.6, { brake: 1, throttle: 1 }], [0.5, {}]], // prettier-ignore
  donut: [[0.3, {}], [4, { throttle: 1, handbrake: 1, steer: 1 }], [0.5, {}]], // prettier-ignore
  rev: [[0.5, { brake: 1 }], [0.5, { brake: 1, throttle: 1 }], [0.6, { brake: 1 }], [1.6, { brake: 1, throttle: 1 }], [1.4, { brake: 1 }]], // prettier-ignore
  horn: [[0.6, {}], [0.06, { horn: 1 }], [0.5, {}], [0.9, { horn: 1 }], [0.6, {}], [3, { throttle: 1 }], [0.8, { throttle: 1, horn: 1 }], [0.8, { throttle: 1 }]], // prettier-ignore
  street: [[15, {}]],
  crash: [[24, {}]],
  garage: [[4.8, {}]],
};
fs.mkdirSync(out, { recursive: true });
const PAGE = `<!doctype html><script type="module">
import { Audio } from '/src/game/audio.js';
import { CarPhysics } from '/src/vehicle/physics.js';
import { CARS } from '/src/vehicle/cars.js';
const say = (u, b) => fetch(u, { method: 'POST', body: b }), J = await (await fetch('/job')).json(), info = CARS.find((c) => c.id === J.car);
try {
  for (const [name, list] of J.scenes) {
    const long = list.reduce((n, [s]) => n + s, 0), c = new OfflineAudioContext(1, Math.round(long * ${SR}), ${SR}), a = new Audio();
    a.music.start = () => {}; a.volume(1); a.voice(J.car); a.start(c);
    await a.roar.bank[J.car]; await a.squeal.ready; await a.hooter.ready; await a.clatter.ready; await new Promise((r) => setTimeout(r, 30));
    if (J.solo) { a[J.solo === 'roar' ? 'squeal' : 'roar'].update = () => {}; }
    const p = new CarPhysics(info.spec, { mode: J.mode, tune: { ...info.tune, ...J.tune } });
    if (name === 'garage') { a.show(J.car); await new Promise((r) => setTimeout(r, 30)); }
    const N = Math.floor(long * 60), log = [], kinds = ['scooter_r', 'auto', 'car', 'bus', 'truck'], due = [], bang = [];
    if (name === 'crash') {
      ['pole', 'sheet', 'glass', 'wood', 'plastic', 'bike', 'car', 'big', 'wall'].forEach((of, i) => bang.push([0.4 + i * 2, of, 20, {}], [1.3 + i * 2, of, 6, { falls: true, far: 6 }]));
      for (let i = 0; i < 6; i++) bang.push([18.6 + i / 2.4, 'howl']);
    }
    if (name === 'street') for (let i = 0; i < 10; i++) due.push([0.3 + i * 1.45, kinds[i % 5], i < 5 ? 5 : 30, i]);
    for (let i = 1; i < N; i++)
      c.suspend(i / 60).then(() => {
        let t = i / 60, k = 0;
        while (k < list.length - 1 && t > list[k][0]) t -= list[k++][0];
        const inp = { throttle: 0, brake: 0, steer: 0, handbrake: 0, nitro: 0, ...list[k][1] };
        if (name === 'garage') a.parade(); else { p.update(1 / 60, inp); a.update(p, true, inp.throttle); a.horn(inp.horn > 0, J.car); }
        if (due.length && i / 60 >= due[0][0]) { const [, kind, far, who] = due.shift(); a.honk(kind, (/bus|truck/.test(kind) ? 1 : /_r/.test(kind) ? 0.5 : 0.75) / (1 + far * 0.12), { far, who }); }
        if (bang.length && i / 60 >= bang[0][0]) { const [, of, v, at] = bang.shift(); if (of === 'howl') a.honk('sedan', 0.4, { far: 5, who: 3, as: [0.2] }); else a.crash(of, v, at); if (v > 10) a.hit(4); }
        if (name === 'crash' && i / 60 > 21.5) p.rub = i / 60 < 23 ? 18 : 0;
        if (i % 6 === 0) log.push([i / 60, name === 'garage' ? (a.demo?.rpm ?? 0) : p.rpm, p.gear, Math.max(...p.skid), p.wheelspin, p.speed * 3.6]);
        c.resume();
      });
    const b = await c.startRendering();
    await say('/log/' + name, JSON.stringify(log)); await say('/wav/' + name, b.getChannelData(0));
  }
} catch (e) { await say('/error', e.stack); }
await say('/done');
</script>`;
const TYPE = { '.js': 'text/javascript', '.mp3': 'audio/mpeg' },
  logs = {},
  names = chosen.length ? chosen : Object.keys(SCENES);
await new Promise((done) => {
  let chrome;
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'listen-')),
    end = (why) => {
      clearTimeout(timer);
      if (why) console.error(why);
      server.close();
      server.closeAllConnections();
      chrome.once('exit', () => {
        fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 });
        done();
      });
      chrome.kill();
    },
    timer = setTimeout(() => end('The browser did not finish within 60 s.'), 60000),
    server = http.createServer((q, r) => {
      const u = q.url.split('?')[0];
      if (q.method === 'POST') {
        const parts = [];
        q.on('data', (d) => parts.push(d)).on('end', () => {
          const b = Buffer.concat(parts),
            [, kind, name] = u.split('/');
          r.end();
          if (kind === 'log') logs[name] = JSON.parse(b);
          else if (kind === 'wav') save(name, b);
          else end(kind === 'error' ? b.toString() : '');
        });
        return;
      }
      if (u === '/') return r.setHeader('content-type', 'text/html').end(PAGE);
      if (u === '/job')
        return r.end(JSON.stringify({ car, mode, solo: opt.solo, tune: {}, scenes: names.map((n) => [n, SCENES[n]]) }));
      const f = [path.join(ROOT, u), path.join(ROOT, 'public', u)].find(
        (p) => p.startsWith(ROOT) && fs.existsSync(p) && fs.statSync(p).isFile(),
      );
      if (!f) return r.writeHead(404).end();
      r.setHeader('content-type', TYPE[path.extname(f)] ?? 'application/octet-stream').end(fs.readFileSync(f));
    });
  server.listen(0, '127.0.0.1', () => {
    chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--mute-audio', '--no-first-run', `--user-data-dir=${home}`, `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' }); // prettier-ignore
  });
});
function save(name, b) {
  const h = Buffer.alloc(44),
    pcm = Buffer.alloc(b.length / 2);
  for (let i = 0; i < b.length / 4; i++)
    pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, b.readFloatLE(i * 4))) * 32767), i * 2);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(SR, 24);
  h.writeUInt32LE(SR * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(pcm.length, 40);
  const file = path.join(out, `${car}-${name}.wav`);
  fs.writeFileSync(file, Buffer.concat([h, pcm]));
  // every half second: revs, slide, loudness, and the share of it above 4 kHz, which is what hisses
  const x = read(file),
    top = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0),
    line = [];
  for (let t = 0.5; t < x.length / SR; t += 0.5) {
    const l = logs[name]?.find((q) => q[0] >= t - 0.01) ?? [],
      s = spectrum(x, Math.round((t - 0.1) * SR), 8192),
      e = (a, z) => {
        let n = 0;
        for (let i = Math.round((a * 8192) / SR); i < (z * 8192) / SR; i++) n += s[i] ** 2;
        return n;
      };
    line.push(
      `${t.toFixed(1)}s ${l[2] ?? ''}:${((l[1] ?? 0) / 100).toFixed(0)}${l[3] > 0.03 ? ` slide ${Math.round(l[3] * 100)}` : ''} ${(20 * Math.log10(rms(x, Math.round((t - 0.25) * SR), Math.round(t * SR)) + 1e-6)).toFixed(0)}dB ${((e(4000, 16000) / (e(30, 16000) + 1e-12)) * 100).toFixed(0)}%`,
    );
  }
  console.log(`${car} ${mode} ${name}: peak ${top.toFixed(2)} | ${line.join(' | ')}`);
}
