// What the oldest part of the city got afterwards ("late" in areas/deccan/area.json): dividers where a road is drawn as two halves, and two streets that are open again
// because the houses in them have moved back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readWorld } from '../tools/area/sanity.mjs';
import { inDivider, linesBeside, roomBeside } from '../tools/area/late.mjs';

const { json, bin, map } = readWorld('deccan'),
  { dirs } = map.net;
// what the ground is made of at a point: 0 tarmac, 1 footpath or divider, 2 land. By the triangles, because the raster of whole metres misses half of a narrow divider
const ground = (x, z) => {
  const t = json.tiles.find((q) => x >= q.x && x < q.x + json.tile && z >= q.z && z < q.z + json.tile);
  return t.g.findIndex(({ v, i }) => {
    const p = new Int16Array(bin, ...v),
      n = new Uint16Array(bin, ...i),
      u = (x - t.x) * 200,
      w = (z - t.z) * 200;
    for (let k = 0; k < n.length; k += 3) {
      const [a, b, c] = [n[k] * 2, n[k + 1] * 2, n[k + 2] * 2],
        side = (e, f) => (p[f] - p[e]) * (w - p[e + 1]) - (p[f + 1] - p[e + 1]) * (u - p[e]),
        s = [side(a, b), side(b, c), side(c, a)];
      if (s.every((q) => q >= 0) || s.every((q) => q <= 0)) return true;
    }
    return false;
  });
};
const DIVIDERS = [
  ['Karve Road', -456, 695.1],
  ['JM Road at its lower end', -430.8, 587.7],
  ['Congress Bhavan Path', 258.1, -227.1],
  ['Shinde Bridge', 315.5, -161.4],
  ['Chaturshringi Road', -403.2, -699.3],
  ['the way into the underpass', 552.4, -741.7],
];
for (const [name, x, z] of DIVIDERS)
  test(`a divider on ${name}, with tarmac on both sides`, () => {
    // across the road, every 10 cm
    const { ax, az, tx, tz } = map.road(x, z),
      o = (z - az) * tx - (x - ax) * tz,
      row = Array.from({ length: 61 }, (_, i) => ground(x - tz * (i / 10 - 3), z + tx * (i / 10 - 3))),
      on = row.filter((k) => k === 1).length / 10;
    assert.ok(Math.abs(o) > 3, 'between the two halves');
    assert.ok(on > 0.5 && on < 1, `${on} m wide: ${row.join('')}`);
    assert.ok(row.slice(0, 20).every((k) => k === 0) && row.slice(-20).every((k) => k === 0), row.join(''));
  });

test('lanes and turns keep off the dividers, a bus too', () => {
  const beside = json.graph.edges.filter((e) => e.room && !e.up).map((e) => e.id);
  assert.ok(beside.length > 9, `${beside.length} streets beside a divider`);
  for (const d of dirs.filter((q) => beside.includes(q.id)))
    for (const l of d.lanes)
      for (let i = 0; i < d.n; i += 2) {
        const o = Math.max(d.left[i], Math.min(d.right[i], l)) + 1.25,
          [x, z] = [d.x[i] - d.tz[i] * o, d.z[i] + d.tx[i] * o];
        if (map.inPlay(x, z)) assert.equal(ground(x, z), 0, `street ${d.id} at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      }
});

test('Apte Road and Kasat Path are open to the traffic', () => {
  for (const name of ['Apte Road', 'Jagannath Kaniram Kasat Path']) {
    const l = dirs.filter((d) => json.names[json.roads[d.id].n]?.[1] === name);
    assert.ok(l.length > 1, name);
    for (const d of l) assert.ok(d.live && !d.shut, `${name}: closed at ${d.x[0]}, ${d.z[0]}`);
  }
});

const divider = [{ p: [[0, 0], [10, 0], [20, 0]], hw: [0.4, 0.4, 0.4] }]; // prettier-ignore
test('what stands on a divider is found, and what stands beside it is not', () => {
  assert.ok(inDivider(divider, 5, 0.5) && !inDivider(divider, 5, 1) && !inDivider(divider, 22, 0));
});
test('a line on each side of a divider replaces the paint that was there', () => {
  const { lines, goes } = linesBeside(divider);
  assert.ok(lines.every((l) => Math.abs(Math.abs(l.z) - 0.9) < 1e-9));
  assert.ok(goes([5, 0.8, 1, 0, 0.7, 0.065, 1]), 'the old line of the edge');
  assert.ok(goes([5, 0.1, 0, 1, 1, 0.5, 3]), 'a patch under the divider');
  assert.ok(!goes([5, 2, 1, 0, 0.7, 0.065, 0]), 'the line between two lanes');
  assert.ok(!goes([5, 0.8, 0, 1, 3, 0.16, 0]), 'a stop line across the street');
});
test('only the lane that has the divider on its right gets less room there', () => {
  const lane = (id, z, g) => ({
      id,
      one: 1,
      hw: 5,
      n: 5,
      x: [0, 5, 10, 15, 20],
      z: Array(5).fill(z),
      tx: Array(5).fill(g),
      tz: Array(5).fill(0),
      left: Array(5).fill(-5),
    }),
    room = roomBeside([lane(1, -4, 1), lane(2, 4, 1), lane(3, 30, -1)], divider);
  assert.deepEqual([...room.keys()], [1]);
  assert.equal(room.get(1)[0], 5);
  assert.ok(Math.abs(room.get(1)[1] - (4 - 0.4 - 1.3)) < 1e-9);
});
