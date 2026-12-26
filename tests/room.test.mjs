// Houses and trees give way when a part of the city is built: houses to the streets (tools/area/giveway.mjs), crowns to flyovers and the metro (tools/area/trees.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { giveWay } from '../tools/area/giveway.mjs';
import { readWorld } from '../tools/area/sanity.mjs';
import { overDecks, overWalks, overMetro, prune, reaches } from '../tools/area/trees.mjs';

// a main road along x, eight metres wide, and a lane that leaves it
const road = (p, hw, imp) => ({ p, hw: p.map(() => hw), c: [hw, 1, imp] }),
  main = road([[-50, 0], [0, 0], [50, 0]], 4, 0), // prettier-ignore
  lane = road([[0, 0], [0, 60]], 2, 2), // prettier-ignore
  house = (x0, z0, x1, z1) => {
    const p = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]; // prettier-ignore
    return { p, c: [(x0 + x1) / 2, (z0 + z1) / 2] };
  },
  least = (h, k) => Math.min(...h.p.map((q) => Math.abs(q[k])));

test('a house that stands in a main road moves back behind the footpath, and keeps its walls', () => {
  const h = house(10, 2, 22, 14),
    [moved] = giveWay([h], [main]);
  assert.equal(moved.b, h);
  assert.equal(h.p.length, 4);
  assert.ok(least(h, 1) >= 5.1, `${least(h, 1)} m from the middle of the road`);
  assert.deepEqual(h.p[2], [22, 14], 'the back of the house stays');
});
test('a house beside the road stays as it is', () => {
  const h = house(10, 6, 22, 14),
    was = JSON.stringify(h.p);
  assert.deepEqual(giveWay([h], [main, lane]), []);
  assert.equal(JSON.stringify(h.p), was);
});
test('a small lane only asks for its own width', () => {
  const near = house(2.3, 20, 12, 30),
    far = house(-12, 20, -1, 30);
  assert.equal(giveWay([near, far], [lane]).length, 1);
  assert.ok(least(far, 0) >= 2 && least(far, 0) < 2.5);
});
test('a house whose walls would cross moves as a whole', () => {
  // an L whose thin arm lies in the road: pushed back by itself, the arm would go through the rest of the house
  const p = [[10, 1], [30, 1], [30, 2.5], [14, 2.5], [14, 5.3], [30, 5.3], [30, 12], [10, 12]], // prettier-ignore
    h = { p, c: [20, 7] },
    size = (q) => q.map(([x, z]) => [x - q[0][0], z - q[0][1]].map((v) => Math.round(v * 100) / 100)),
    was = size(p),
    [{ by }] = giveWay([h], [main]);
  assert.ok(least(h, 1) >= 5.1);
  assert.ok(by > 4);
  assert.deepEqual(size(h.p), was, 'the same shape, further back');
});

const flat = () => 0,
  metro = overMetro([{ p: [-60, 0, 60, 0], top: [13, 13] }], flat),
  deck = overDecks([{ p: [-60, 0, 60, 0], top: [7, 7], half: 4, tilt: [0, 0] }]);
test('a rain tree beside the metro is turned, and one under it becomes a palm or goes', () => {
  const trees = Array.from({ length: 60 }, (_, i) => [-50 + i * 1.7, i % 2 ? 9 : -14, 0, (i * 37 % 100) / 100]), // prettier-ignore
    { trees: out, said } = prune(trees, metro, flat);
  assert.ok(said.turned > 0, JSON.stringify(said));
  assert.equal(out.length + said.gone, trees.length);
  for (const [x, z, kind, v] of out) assert.ok(!reaches(metro, x, 0.15, z, v, kind), `${x}, ${z}`);
  const far = [[0, 40, 0, 0.5]];
  assert.deepEqual(prune(far, metro, flat).trees, far, 'a tree far away is not touched');
});
test('no crown hangs over a flyover, however high', () => {
  const { trees: out } = prune([[0, 8, 0, 0.3], [10, -7, 0, 0.6], [20, 3, 0, 0.9]], deck, flat); // prettier-ignore
  for (const [x, z, kind, v] of out) assert.ok(!reaches(deck, x, 0.15, z, v, kind));
  assert.ok(!out.some(([x, , kind]) => x === 20 && kind === 0), 'a rain tree cannot stand under the deck');
});

test('no trunk grows through a footbridge, but beside its foot a tree may stand', () => {
  const walk = overWalks([{ p: [-60, 0, 60, 0], half: 3, up: 1 }]),
    { trees: out } = prune([[0, 1, 0, 0.3], [10, -2, 1, 0.6], [20, 30, 0, 0.9]], walk, flat); // prettier-ignore
  assert.deepEqual(out, [[20, 30, 0, 0.9]]);
  const river = overWalks([{ p: [-60, 0, 60, 0], half: 3, up: 1 }])[0].at(0, 0, -8);
  assert.ok(river.low < 2 && river.high > 90, 'over the river its strings are above it, and below is air');
});
test('buses find a way on wherever a main road has room for them', () => {
  // Paud Road narrows to 5.8 m for each direction. Buses once stood there for good, because only the width of both together counted
  for (const id of ['karve-road', 'kothrud'])
    for (const d of readWorld(id).map.net.dirs)
      if (d.one && d.imp === 0 && d.hw >= 2.8 && d.live && !d.shut)
        assert.ok(d.rest > 0, `${id}: ${d.x[0]}, ${d.z[0]}`);
});
