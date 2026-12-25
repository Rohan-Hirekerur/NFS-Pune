// Starts the built game in a Chrome without a window, drives a few metres in every part of the city, crashes into one thing of each kind, goes through the settings with the arrow keys and opens the garage. Tells whether it runs, not how it looks or how fast it is:
// that is for the phone. The tests never start the game as a whole, and once let a version pass that stopped at the first metre.
// npm run build && node tools/drive.mjs      about a quarter of a minute. `npm run check` does it before every commit
import { execFileSync, spawn } from 'node:child_process';
import path from 'node:path';
import { chromium } from 'playwright-core';
const ROOT = path.join(import.meta.dirname, '..'),
  PORT = 5231,
  LIMIT = Math.round(Math.min(300, 90 / pace())); // seconds, after which it counts as stuck
// How much of its speed a hot laptop has left: macOS slows it down to a fifth, and then the same drive takes 110 s
function pace() {
  try {
    const said = execFileSync('pmset', ['-g', 'therm'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return Math.max(0.1, Math.min(1, Number(said.match(/CPU_Speed_Limit\s*=\s*(\d+)/)?.[1] ?? 100) / 100));
  } catch {
    return 1; // not a Mac
  }
}
// Gives { ok, text }. ok is null when there is no Chrome here
export async function drive() {
  let browser, over;
  const faults = [],
    server = spawn(
      process.execPath,
      ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'],
      { cwd: ROOT, stdio: 'ignore' },
    );
  try {
    browser = await chromium.launch({
      channel: 'chrome',
      args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--mute-audio'],
    });
  } catch {
    server.kill();
    return { ok: null, text: 'no Chrome on this computer' };
  }
  try {
    const late = new Promise((_, no) => {
        over = setTimeout(() => no(Error(`not done after ${LIMIT} s`)), LIMIT * 1000);
      }),
      page = await browser.newPage({ viewport: { width: 900, height: 420 } });
    page.on('pageerror', (e) => faults.push(e.message));
    page.on('console', (m) => m.type() === 'error' && faults.push(m.text()));
    const been = await Promise.race([late, tour(page)]);
    return {
      ok: !faults.length,
      text: faults.length ? [...new Set(faults)].slice(0, 3).join(' | ').slice(0, 500) : been,
    };
  } catch (e) {
    return { ok: false, text: [...new Set([...faults, e.message])].slice(0, 3).join(' | ').slice(0, 500) };
  } finally {
    clearTimeout(over);
    await browser.close().catch(() => {});
    server.kill();
  }
}
async function tour(page) {
  const at = `http://localhost:${PORT}/`;
  for (let i = 0; ; i++)
    try {
      await page.goto(`${at}?hold=1&area=deccan`);
      break;
    } catch (e) {
      if (i > 20) throw e;
      await new Promise((r) => setTimeout(r, 250)); // the server is still starting
    }
  await page.waitForFunction(() => window.G?.ready || document.querySelector('.halt'), null, { timeout: 0 });
  const halt = await page.evaluate(() => document.querySelector('.halt small')?.textContent);
  if (halt) throw Error(halt);
  const parts = await page.evaluate(async () => (await (await fetch('/areas/index.json')).json()).map((a) => a.id)),
    been = [];
  for (const id of parts) {
    const m = await page.evaluate(async (id) => {
      const { G } = window,
        area = G.around.areas.find((a) => a.id === id);
      await G.travel(area.places[0].id, 0, area);
      G.autopilot = () => ({ throttle: 1, brake: 0, steer: 0, handbrake: 0, nitro: 0 });
      G.menus.start('drive');
      const from = G.car.root.position.clone();
      for (let i = 0; i < 12; i++) await G.step(5, 1 / 30);
      return G.car.root.position.distanceTo(from);
    }, id);
    if (!(m > 1)) throw Error(`the car does not move in ${id}`);
    been.push(`${Math.round(m)} m in ${id}`);
  }
  const broke = await crash(page);
  await settings(page);
  await page.evaluate(async () => {
    window.G.menus.go('garage');
    for (let i = 0; i < 10; i++) {
      await window.G.step(2, 1 / 30);
      await new Promise((r) => setTimeout(r, 60)); // the way there leads through the dark
    }
    if (!window.G.S.room) throw Error('the garage does not open');
  });
  return `${been.join(', ')}, into ${broke}, through the settings and into the garage`;
}
// Into a lamp, a board, a two-wheeler and so on at 70 km/h: they have to give way, and stand again after a jump to another place
const crash = (page) =>
  page.evaluate(async () => {
    const { G } = window,
      { sim, city, wreck, colliders } = G,
      P = sim.player.phys,
      by = new Map();
    G.autopilot = () => ({ throttle: 0.6, brake: 0, steer: 0, handbrake: 0, nitro: 0 });
    for (const t of city.tiles.values())
      for (const q of t.things) {
        if (!q.kg || Math.hypot(q.x - P.x, q.z - P.z) > 200) continue; // people and dogs leap aside
        by.set(q.of, [...(by.get(q.of) ?? []), q]);
      }
    const met = [];
    for (const [of, l] of by) {
      // from a side where nothing else is in the way
      let from = null;
      for (const q of l) {
        for (let w = 0; w < 6.2 && !from; w += 0.4) {
          let free = true;
          for (let d = 2; d < 9 && free; d++)
            colliders.query(q.x - Math.cos(w) * d, q.z - Math.sin(w) * d, 1.2, (nx, nz, deep, o) => o.thing !== q && (free = false)); // prettier-ignore
          if (free && G.ground.surface(q.x - Math.cos(w) * 7, q.z - Math.sin(w) * 7) !== 3) from = { q, w };
        }
        if (from) break;
      }
      if (!from) continue;
      const { q, w } = from;
      sim.place(q.x - Math.cos(w) * 7, q.z - Math.sin(w) * 7, w);
      for (const t of sim.traffic) t.d = null;
      P.vx = Math.cos(w) * 19;
      P.vz = Math.sin(w) * 19;
      P.vf = 19;
      P.model.start(P);
      await G.step(24, 1 / 30);
      if (!wreck.bodies.has(q)) throw Error(`the ${q.kind} at ${q.x}, ${q.z} does not give way`);
      met.push(q.kind);
    }
    await G.travel(G.around.areas.find((a) => a.id === 'deccan').places[0].id, 0, G.around.areas.find((a) => a.id === 'deccan')); // prettier-ignore
    await G.step(3, 1 / 30);
    if (wreck.bodies.size || wreck.group.children.length) throw Error('something still lies about after a jump');
    if (met.length < 5) throw Error(`only ${met.join()} could be hit`);
    return met.join(', ');
  });
// Every setting is one line: down goes through all of them, right and left change the value, and nothing else is ever chosen
async function settings(page) {
  await page.evaluate(() => window.G.menus.start('pause'));
  for (const [screen, tabs] of [
    ['settings', 5],
    ['setup', 1],
  ]) {
    await page.evaluate((s) => window.G.menus.go(s), screen);
    for (let t = 0; t < tabs; t++) {
      const at = () =>
          page.evaluate(() => {
            const e = document.activeElement,
              chosen = [...e.querySelectorAll('[aria-pressed=true],output i')];
            return {
              line: e.dataset.line,
              value: chosen.map((q) => q.dataset.v ?? q.dataset.mode ?? q.className).join(),
            };
          }),
        lines = await page.evaluate(() =>
          [...document.querySelectorAll('.screen:not([hidden]) [data-line]:not([hidden],:disabled)')]
            .filter((e) => e.matches('button') || e.querySelector('button:not([hidden])'))
            .map((e) => ({ name: e.dataset.line, values: e.querySelectorAll('.pick button:not(:disabled)').length })),
        );
      for (const [i, l] of lines.entries()) {
        if (i) await page.keyboard.press('ArrowDown');
        const was = await at();
        if (was.line !== l.name) throw Error(`${screen}: ${was.line} is chosen, not ${l.name}`);
        if (l.values < 2 || l.name === 'gfx' || l.name === 'full') continue; // these two do more than change a value
        const seen = [was.value];
        for (const k of ['ArrowRight', 'ArrowLeft', 'ArrowLeft', 'ArrowRight']) {
          await page.keyboard.press(k);
          const now = await at();
          if (now.line !== l.name) throw Error(`${screen}: ${k} leads from ${l.name} to ${now.line}`);
          seen.push(now.value);
        }
        if (new Set(seen).size < 2) throw Error(`${screen}: ${l.name} does not change`);
      }
      if (tabs > 1) await page.keyboard.press('KeyE');
    }
    await page.keyboard.press('Escape');
  }
}
if (process.argv[1] === import.meta.filename) {
  const r = await drive();
  console.log(r.ok ? `ok: ${r.text}` : r.ok === null ? `skipped: ${r.text}` : `FAIL: ${r.text}`);
  process.exit(r.ok === false ? 1 : 0);
}
