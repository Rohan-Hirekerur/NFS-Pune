import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { bakeGrid } from '../src/render/streetlights.js';
import { Spine } from '../src/world/spine.js';
const map = JSON.parse(fs.readFileSync(new URL('../public/map/jm.json', import.meta.url))),
  spine = new Spine(map),
  CELL = 6;
const lights = [];
for (let k = 0, s = 0; s < spine.length; k++, s += 13) {
  const p = spine.at(s, (k % 2 ? 1 : -1) * 5.6);
  lights.push({ x: p.x, y: p.y + 7.3, z: p.z, r: 300, g: 120, b: 30, range: 21, decay: 1.8 });
}
const at = (g, x, z) => {
  const i = Math.floor((x - g.x0) / CELL),
    j = Math.floor((z - g.z0) / CELL),
    o = (j * g.w * g.per + i * g.per) * 4;
  return [...g.cells.slice(o, o + g.per * 4)].filter(Boolean).map((v) => v - 1);
};
test('every lamp in reach of a point is listed for it', () => {
  const g = bakeGrid(lights, 8);
  assert.ok(g.most <= 8, `busiest patch has ${g.most}`);
  for (let s = 0; s < spine.length; s += 3.7)
    for (const lat of [-18, -9, -4, 0, 4, 9, 18]) {
      const p = spine.at(s, lat),
        got = at(g, p.x, p.z);
      lights.forEach((l, i) => {
        if (Math.hypot(l.x - p.x, l.z - p.z) < l.range)
          assert.ok(got.includes(i), `lamp ${i} missing at s=${s} lat=${lat}`);
      });
    }
});
test('the outermost patches are empty, so points off the map get no light', () => {
  const g = bakeGrid(lights, 8),
    row = g.w * g.per * 4;
  for (let k = 0; k < row; k++) {
    assert.equal(g.cells[k], 0);
    assert.equal(g.cells[(g.h - 1) * row + k], 0);
  }
  for (let j = 0; j < g.h; j++)
    for (let k = 0; k < g.per * 4; k++) {
      assert.equal(g.cells[j * row + k], 0);
      assert.equal(g.cells[j * row + row - 1 - k], 0);
    }
});
test('when a patch is over the limit, the strongest lights stay', () => {
  const many = Array.from({ length: 6 }, (_, i) => ({
      x: i,
      y: 5,
      z: 0,
      r: (i + 1) * 100,
      g: 0,
      b: 0,
      range: 20,
      decay: 2,
    })),
    g = bakeGrid(many, 4),
    got = at(g, 3, 0);
  assert.equal(got.length, 4);
  assert.ok(got.includes(5) && !got.includes(0));
});
