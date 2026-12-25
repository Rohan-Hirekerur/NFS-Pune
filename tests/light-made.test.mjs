// Does the light that was worked out beforehand still belong to the houses, lamps and trees of today? Nothing is worked out here, so it takes a moment only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { finished, lightFile, made, outdated, readMade } from '../tools/area/light-made.mjs';
import { squareOf } from '../src/world/city/grid.js';
import { LightFile } from '../src/world/city/light-file.js';
test('the light belongs to the city of today', () => {
  assert.equal(outdated(), '', 'Bring it up to date with npm run light: only what is different is worked out again');
});
test('all finished parts have it, for every square that has something on it, and together it is small', () => {
  const was = readMade();
  let bytes = 0;
  for (const a of finished()) {
    const b = fs.readFileSync(lightFile(a)),
      f = new LightFile(b),
      map = JSON.parse(fs.readFileSync(`public/${a.map}.json`));
    bytes += b.length;
    for (const t of map.tiles)
      if (t.g.some((g) => g.i[1])) assert.ok(f.has(...squareOf(t.x + 1, t.z + 1)), `${a.id}: nothing at ${t.x},${t.z}`);
    for (const k of f.squares.keys()) assert.ok(was.squares[k], `${a.id} ${k} is not written down`);
  }
  assert.ok(bytes < 10e6, `${(bytes / 1e6).toFixed(1)} MB`);
});
test('another map or another tool is noticed', (t) => {
  const now = made(),
    read = fs.readFileSync;
  for (const part of ['pune.json', 'tree-shape.js', 'light.mjs']) {
    const m = t.mock.method(fs, 'readFileSync', (f, ...a) => {
      const d = read(f, ...a);
      return String(f).endsWith(part) ? `${d} ` : d;
    });
    assert.notEqual(made(), now, part);
    m.mock.restore();
  }
  assert.equal(made(), now);
});
test('an argument that the tool does not know gets an explanation, not the whole city', () => {
  for (const a of ['--help', '--job=2', 'kothrud']) {
    const r = spawnSync(process.execPath, ['tools/area/light.mjs', '--for=0', a], { encoding: 'utf8', timeout: 30000 });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stdout, /npm run light/);
    assert.doesNotMatch(r.stdout, /have to be worked out/);
  }
});
