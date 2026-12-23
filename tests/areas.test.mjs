// The parts of the city: the list the game loads, which one it opens, the clouds over the city map, and choices that outlive a reload.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeIndex } from '../tools/area/index.mjs';
import { opening, edge, levelOf, COVERED, CLEAR } from '../src/game/clouds.js';
import { choose } from '../src/areas.js';
import { readTodo } from '../tools/area/todo.mjs';
const at = (f) => new URL(`../public/${f}`, import.meta.url),
  list = JSON.parse(fs.readFileSync(at('areas/index.json')));
test('the list of areas is up to date with their settings and maps', () =>
  assert.deepEqual(list, JSON.parse(JSON.stringify(makeIndex())), 'run: npm run area'));
test('the game starts in a finished part of the city, and every part has its files and start places', () => {
  assert.ok(list[0].ready);
  for (const a of list) {
    for (const f of [`${a.map}.json`, `${a.map}.bin`, a.boards]) assert.ok(fs.existsSync(at(f)), f);
    assert.ok(a.roads.length > 50 && a.places.length, a.id);
    for (const p of a.places) assert.ok(p.mr && p.en && p.line && edge(a.play, p.x, p.z) < 0, `${a.id} ${p.id}`);
    assert.equal(new Set(a.places.map((p) => p.id)).size, a.places.length);
  }
});
test('no area opens before it is decided what it is known for', () => {
  for (const a of list.filter((q) => q.ready)) {
    const dir = new URL(`../areas/${a.id}/`, import.meta.url),
      cfg = JSON.parse(fs.readFileSync(new URL('area.json', dir)));
    if (cfg.auto === false) continue;
    /* the first area was worked out by hand */ assert.ok(
      readTodo(fs.readFileSync(new URL('todo.md', dir), 'utf8')).ticks.has('key-places'),
      `${a.id}: tick "key-places" in its todo.md first`,
    );
  }
});
test('the address decides which part opens, then the last one played, and an unknown one is ignored', () => {
  const l = [{ id: 'a' }, { id: 'b' }];
  assert.equal(choose(l, 'b', 'a').id, 'b');
  assert.equal(choose(l, null, 'b').id, 'b');
  assert.equal(choose(l, 'gone', undefined).id, 'a');
});
test('clouds never cover the drivable part, close within 200 m of it, and are thinner over a draft', () => {
  for (const { play } of list) {
    const xs = play.map((p) => p[0]),
      zs = play.map((p) => p[1]);
    for (let x = Math.min(...xs) - 400; x < Math.max(...xs) + 400; x += 37)
      for (let z = Math.min(...zs) - 400; z < Math.max(...zs) + 400; z += 41) {
        const d = edge(play, x, z),
          o = opening(play, x, z);
        assert.ok(d <= 0 ? o === 1 : d > 200 ? o === 0 : o >= 0 && o <= 1, `${x},${z}: ${d} ${o}`);
      }
  }
  assert.ok(
    COVERED < levelOf({ ready: false }) &&
      levelOf({ ready: false }) < levelOf({ ready: true }) &&
      levelOf({ ready: true }) === CLEAR,
  );
});
test('in the one-file version choices survive a reload in the name of the tab', async () => {
  globalThis.PUNE_FILE = true;
  globalThis.window = { name: '' };
  const real = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw new Error('not allowed here');
    },
  });
  try {
    const { kept, keep, garage } = await import('../src/keep.js?file');
    assert.equal(kept('gfx'), null);
    keep('gfx', 'light');
    garage.set({ area: 'b', place: 'p1' });
    garage.set({ car: 'retro' });
    const again = await import('../src/keep.js?again');
    assert.equal(again.kept('gfx'), 'light');
    assert.deepEqual(again.garage.get(), { area: 'b', place: 'p1', car: 'retro' });
  } finally {
    delete globalThis.PUNE_FILE;
    delete globalThis.window;
    if (real) Object.defineProperty(globalThis, 'localStorage', real);
    else delete globalThis.localStorage;
  }
});
