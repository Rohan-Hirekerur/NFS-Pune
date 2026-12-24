// What every area has to pass before it opens (tools/area/sanity.mjs): a finished one has no faults, a draft says how many it has.
// Then each check is shown to find its fault, put into a good area in memory.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHECKS, readWorld } from '../tools/area/sanity.mjs';
import { makeIndex } from '../tools/area/index.mjs';
import { toLL } from '../tools/area/world.mjs';

const list = makeIndex(),
  worlds = new Map(list.map((a) => [a.id, readWorld(a.id)]));
for (const a of list)
  for (const [kind, check] of Object.entries(CHECKS))
    test(`${a.id}: ${kind}`, (t) => {
      const w = worlds.get(a.id);
      if (kind === 'levels' && !w.osm) return t.skip('the map data is not here: npm run area downloads it');
      const faults = check(w),
        said = faults.map((f) => `${f.what} (x ${f.x}, z ${f.z})`);
      if (a.ready) assert.deepEqual(said, [], `${a.id} is "ready" and must have no faults`);
      else if (said.length) t.diagnostic(`draft, ${said.length} faults: ${said.join('; ')}`);
    });

// --- the proofs, in the first finished area
const good = worlds.get(list.find((a) => a.ready).id),
  { json, ground, map } = good;
// the middle of a straight piece of a wide road, with nothing wrong near it: where to put the faults
const spot = (() => {
  for (const { p, hw, imp } of json.graph.edges) {
    if (imp || hw < 5) continue;
    for (let i = 8; i < p.length - 8; i += 2) {
      const [x, z] = [p[i], p[i + 1]],
        h = Math.atan2(p[i + 3] - p[i - 1], p[i + 2] - p[i - 2]),
        d = [Math.cos(h), Math.sin(h)],
        n = [-d[1], d[0]],
        wide = [-4, 0, 4].every((s) => map.surface(x + n[0] * s, z + n[1] * s) === 2);
      if (wide && map.inPlay(x, z) && !CHECKS.solid(good).some((f) => Math.hypot(f.x - x, f.z - z) < 40))
        return { x, z, h, d, n };
    }
  }
})();
const near = (faults, x, z, r = 12) => faults.filter((f) => Math.hypot(f.x - x, f.z - z) < r);
const withLandmark = (l) => ({ ...good, solids: undefined, json: { ...json, landmarks: [...json.landmarks, l] } });

test('a gate in the middle of the road is found', () => {
  const { x, z, h } = spot;
  assert.equal(near(CHECKS.solid(good), x, z).length, 0);
  assert.ok(near(CHECKS.solid(withLandmark({ k: 'hklane', x, z, h })), x, z).length);
});
test('a house in a lane is found', () => {
  const { x, z, n } = spot,
    wall = (from, to) => [x + n[0] * from, z + n[1] * from, x + n[0] * to, z + n[1] * to, 'building'];
  CHECKS.solid(good); // the squares are built
  assert.equal(near(CHECKS.lane(good), x, z).length, 0);
  assert.ok(near(CHECKS.lane({ ...good, solids: [...good.solids, wall(-12, 0)] }), x, z).length);
});
test('a tree that grows through the metro is found', () => {
  const [l] = json.landmarks.filter((q) => q.k === 'metro'),
    tiles = json.tiles.map((t, i) => (i ? t : { ...t, tree: [...t.tree, [l.p[0] + 3, l.p[1] + 3, 0, 0.5]] }));
  assert.equal(CHECKS.crowns(good).length, 0);
  assert.equal(CHECKS.crowns({ ...good, json: { ...json, tiles } }).length, 1);
});
test('a flyover that joins the road under it is found', () => {
  const { x, z, d, n } = spot,
    nodes = [
      [1, d, -1],
      [2, d, 1],
      [3, n, -1],
      [4, n, 1],
    ].map(([id, v, s]) => {
      const [lon, lat] = toLL(x + v[0] * s * 10, z + v[1] * s * 10);
      return { type: 'node', id, lon, lat };
    }),
    osm = [
      ...nodes,
      { type: 'way', id: 1, nodes: [1, 2], tags: { highway: 'primary' } },
      { type: 'way', id: 2, nodes: [3, 4], tags: { highway: 'primary', bridge: 'yes', layer: '1' } },
    ],
    p = [-20, 20].flatMap((s) => [x + n[0] * s, z + n[1] * s]),
    joined = { ...json, roads: [...json.roads, { n: -1, c: 0, w: 6, p }] };
  assert.equal(CHECKS.levels({ ...good, osm }).length, 0, 'up on its bridge it is no street');
  assert.equal(CHECKS.levels({ ...good, osm, json: joined }).length, 1);
});
test('a beam that hangs too low is found', () => {
  const { x, z, n, h } = spot,
    p = [-12, 12].flatMap((s) => [x + n[0] * s, z + n[1] * s]),
    beam = (up) => ({
      k: 'flyover',
      x,
      z,
      h: h + Math.PI / 2,
      half: 4,
      p,
      top: [ground.y(x, z) + up, ground.y(x, z) + up],
      n: 1,
      solid: [0, 1],
      piers: [],
      arms: [],
      signs: [],
    }),
    over = (up) => ({ ...good, json: { ...json, landmarks: [beam(up)] } }); // the beam alone: each landmark is looked at by itself, and all others have been above
  assert.equal(near(CHECKS.low(over(7)), x, z, 20).length, 0);
  assert.ok(near(CHECKS.low(over(4.5)), x, z, 20).length);
});
test('a street that is cut off is found', () => {
  const p = json.places[0],
    c = [
      [-20, -20],
      [20, -20],
      [20, 20],
      [-20, 20],
    ].map(([u, v]) => [p.x + u, p.z + v]),
    walls = c.map((a, i) => [...a, ...c[(i + 1) % 4], 'wall']);
  CHECKS.solid(good); // the squares are built
  const found = CHECKS.cutoff({ ...good, solids: [...good.solids, ...walls] });
  assert.ok(
    found.some((f) => f.what.includes(p.en)),
    JSON.stringify(found),
  );
});
