// The lamps that light each patch of ground (src/world/city/grid.js), and the window around the car that they are kept in (src/render/streetlights.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { StreetLighting } from '../src/render/streetlights.js';
import { DataUtils } from 'three/webgpu';
import {
  GRID,
  TILE,
  SPAN,
  WINDOW,
  FINE,
  CELL,
  MOST,
  ROW,
  BAKED,
  bakeSquares,
  bakeLit,
  half,
  squareOf,
} from '../src/world/city/grid.js';
import { Ground, cityLights } from '../src/world/city/tile.js';
import { Spine } from '../src/world/spine.js';
const map = JSON.parse(fs.readFileSync(new URL('../public/map/jm.json', import.meta.url))),
  spine = new Spine(map);
const lights = [];
for (let k = 0, s = 0; s < spine.length; k++, s += 13) {
  const p = spine.at(s, (k % 2 ? 1 : -1) * 5.6);
  lights.push({ x: p.x, y: p.y + 7.3, z: p.z, r: 300, g: 120, b: 30, range: 21, decay: 1.8 });
}
// what the graphics chip reads for a point on the ground: [x, y, z, range, r, g, b, decay] of each lamp
const look = (S, x, z) => {
  const side = SPAN * FINE,
    turn = (v) => ((v % side) + side) % side,
    a = turn(Math.floor((x - GRID.x0) / CELL)),
    b = turn(Math.floor((z - GRID.z0) / CELL)),
    row = Math.floor(b / FINE) * SPAN + Math.floor(a / FINE),
    [I, J] = squareOf(x, z),
    out = [];
  for (let i = 0; i < MOST; i++) {
    const n = S.cells[(b * side + a) * MOST + i],
      id = n >= BAKED && !i ? n - BAKED : n;
    if (!id) break;
    const o = (row * ROW + id - 1) * 8;
    const l = Array.from(S.table.subarray(o, o + 8), DataUtils.fromHalfFloat);
    l[0] += GRID.x0 + (I + 0.5) * TILE; // the table counts from the middle of the square
    l[2] += GRID.z0 + (J + 0.5) * TILE;
    out.push(l);
  }
  return out;
};
const same = (l, q) => Math.abs(l.x - q[0]) < 0.04 && Math.abs(l.z - q[2]) < 0.04 && Math.abs(l.r / q[4] - 1) < 1e-3; // as exact as 16 bits are
const put = (S, list) => {
  for (const g of list) S.put(g.i, g.j, g);
};

test('every lamp in reach of a point is listed for it', () => {
  const S = new StreetLighting(),
    [x, z] = [spine.at(spine.length / 2, 0)].map((p) => [p.x, p.z])[0],
    near = (g) => Math.hypot(...[g.i, g.j].map((v, k) => v - squareOf(x, z)[k])) < 5;
  put(S, bakeSquares(lights).filter(near));
  let seen = 0;
  for (let s = 0; s < spine.length; s += 3.7)
    for (const lat of [-18, -9, -4, 0, 4, 9, 18]) {
      const p = spine.at(s, lat);
      if (Math.hypot(p.x - x, p.z - z) > 430) continue;
      seen++;
      const got = look(S, p.x, p.z);
      for (const l of lights)
        if (Math.hypot(l.x - p.x, l.z - p.z) < l.range)
          assert.ok(
            got.some((q) => same(l, q)),
            `a lamp is missing at s=${s} lat=${lat}`,
          );
    }
  assert.ok(seen > 500);
});
test('the window goes with the car: a square takes the place of the one 1,408 m away, and a square without lamps is dark', () => {
  const S = new StreetLighting(),
    lamp = (x) => ({ x, y: 7, z: 50, r: 300, g: 120, b: 30, range: 21, decay: 1.8 }),
    here = lamp(40),
    there = lamp(40 + WINDOW);
  put(S, bakeSquares([here]));
  assert.ok(same(here, look(S, 42, 52)[0]));
  put(S, bakeSquares([there]));
  assert.ok(same(there, look(S, 42 + WINDOW, 52)[0]));
  S.put(...squareOf(42, 52));
  assert.deepEqual(look(S, 42, 52), []);
});
test('numbers of 16 bits are the ones that three.js would write', () => {
  for (const v of [0, 1, -1, 0.35, 63.97, -84.51, 127.99, 21, 1.8, 7.3, 556.28, 60000, 1e-3])
    assert.ok(
      Math.abs(DataUtils.fromHalfFloat(half(v)) - v) <= Math.abs(v) / 2048,
      `${v} became ${DataUtils.fromHalfFloat(half(v))}`,
    );
  assert.equal(half(1e-9), 0);
});
test('a square with light that was worked out beforehand says so on every patch, and has the same lamps', () => {
  const S = new StreetLighting(),
    lamp = (x) => ({ x, y: 7, z: 50, r: 300, g: 120, b: 30, range: 21, decay: 1.8 }),
    list = [lamp(40), lamp(52)],
    [i, j] = squareOf(42, 52),
    plain = bakeSquares(list).find((g) => g.i === i && g.j === j),
    lit = bakeLit(list, i, j);
  for (let k = 0; k < lit.cells.length; k++)
    assert.equal(lit.cells[k], plain.cells[k] + (k % MOST ? 0 : BAKED), `number ${k}`);
  S.put(i, j, plain);
  const before = look(S, 46, 50);
  S.put(i, j, lit);
  assert.equal(before.length, 2);
  assert.deepEqual(look(S, 46, 50), before);
  assert.equal(bakeLit(Array.from({ length: BAKED }, (_, k) => ({ ...lamp(k), x: GRID.x0 + (i + k / BAKED) * TILE, range: 3 })), i, j), null, 'more lamps than there is room for beside the sign'); // prettier-ignore
});
test('when a patch is over the limit, the strongest lamps stay', () => {
  const S = new StreetLighting(),
    many = Array.from({ length: MOST + 2 }, (_, i) => ({
      x: 10 + i / 2,
      y: 5,
      z: 10,
      r: (i + 1) * 100,
      g: 0,
      b: 0,
      range: 20,
      decay: 2,
    }));
  put(S, bakeSquares(many));
  const got = look(S, 12, 10);
  assert.equal(got.length, MOST);
  assert.ok(got.some((q) => same(many.at(-1), q)) && !got.some((q) => same(many[0], q)));
});
test('no square of the city has more lamps than fit, and no part of the city lies off the grid', () => {
  for (const a of JSON.parse(fs.readFileSync('public/areas/index.json'))) {
    const m = JSON.parse(fs.readFileSync(`public/${a.map}.json`)),
      raw = fs.readFileSync(`public/${a.map}.bin`),
      bin = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length);
    for (const g of bakeSquares(cityLights(m, new Ground(m, bin)))) {
      assert.equal(g.lost, 0, `${a.id} ${g.i},${g.j}`);
      assert.ok(g.lights.every(Number.isFinite));
    }
    assert.equal(m.tile, TILE);
    for (const t of m.tiles) assert.deepEqual([(t.x - GRID.x0) % TILE, (t.z - GRID.z0) % TILE].map(Math.abs), [0, 0]);
  }
});
