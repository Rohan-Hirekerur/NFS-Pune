// The light that is worked out beforehand (tools/area/light.mjs), in a small made-up street: two squares of the city that belong to two parts of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Baker, SOFT, SHADE, AIR, HEIGHTS, MADE, tune } from '../tools/area/light.mjs';
import { GeoCore } from '../src/world/geo-core.js';
import { pack, col } from '../src/world/city/tile.js';
import { GRID, TILE, NEIGHBOUR } from '../src/world/city/grid.js';
const LAST = [1, '66ffa9401082'], // what the baker was, and a number over the light that it gave this street
  X = GRID.x0,
  Z = GRID.z0;
// All places are metres from the corner of the first square. move: the whole street lies so much farther west. more(solid, box, walls): puts something else in
function street(move = 0, more) {
  const x0 = X - move,
    lamp = (x, z) => ({ x: x0 + x, y: 7.3, z: Z + z, r: 150, g: 60, b: 16, range: 21, decay: 1.8 }),
    tone = { tone: [0.4, 0.4, 0.4] },
    box = (g, x, y, z, hx, hy, hz) => g.box([x0 + x, y, Z + z], [hx, hy, hz], [1, 0], tone),
    mesh = (mat, g, more) => pack(mat, g, { c: col(g.extra.tone.d), ...more });
  const first = () => {
    const solid = new GeoCore({ tone: 3 }),
      detail = new GeoCore({ tone: 3 }),
      house = new GeoCore({ tone: 3 }),
      walls = new GeoCore({ tone: 3 }),
      shop = new GeoCore();
    // the lamp at 30, 30 has a thick post and an arm, and there is a kerb on both sides of its road
    detail.tube([[x0 + 30, 0, Z + 30, 0.3], [x0 + 30, 7.8, Z + 30, 0.3]], 8, tone); // prettier-ignore
    const posts = [0, detail.idx.length];
    for (const z of [24, 36]) box(solid, 30, 0.075, z, 25, 0.075, 0.1);
    box(solid, 94, 1.5, 30, 0.15, 1.5, 10); // a wall beside the lamp at 90, 30
    box(house, 48, 4, 90, 8, 4, 2); // a house with a shop to the south
    shop.quad([x0 + 45, 0.3, Z + 92.1], [x0 + 51, 0.3, Z + 92.1], [x0 + 51, 2.9, Z + 92.1], [x0 + 45, 2.9, Z + 92.1], [[0, 0], [1, 0], [1, 1], [0, 1]], {}, [0, 0, 1]); // prettier-ignore
    box(solid, 88, 4, 112, 10, 0.2, 10); // a roof on nothing
    box(solid, 128, 1.25, 64, 8, 1.25, 0.15); // a wall across the border of the squares
    more?.(solid, box, walls);
    return {
      meshes: [
        mesh('tone0', solid),
        mesh('tone1', detail),
        mesh('wall', house),
        mesh('wall', walls, { a: new Uint8Array((walls.n || 1) * 4).map((_, o) => (o % 4 === 2 ? 128 : 0)) }),
        pack('shop', shop, { uv: Float32Array.from(shop.uv), a: new Uint8Array(16).fill(255) }),
      ],
      props: [['sedan', x0 + 60, 0, Z + 12, 0, 1, 0]],
      trees: [],
      posts,
    };
  };
  // the other part: a wall just behind the border, and a lamp behind the wall
  const second = () => {
    const g = new GeoCore({ tone: 3 });
    box(g, 130, 1.5, 30, 0.15, 1.5, 6);
    return { meshes: [mesh('tone0', g)], props: [], trees: [] };
  };
  const at = (x, z) => [x - x0, z - Z],
    kind = (x, z) => {
      const [a, b] = at(x, z);
      return a > 40 && a < 56 && b > 88 && b < 92 ? 3 : b > 24 && b < 36 ? 2 : 1;
    },
    part = (x, build, lights, own) => ({
      map: {
        tiles: [{ i: 7, j: 7, x: x0 + x, z: Z }], // every part counts from its own corner
        box: { x0: x0 - 200, z0: Z - 200, x1: x0 + 400, z1: Z + 400 },
        play: [],
      },
      G: { y: () => 0, kind: (p, q) => (own(p - x0) ? kind(p, q) : NEIGHBOUR) },
      build,
      lights,
    });
  return new Baker([
    part(TILE, second, [lamp(137, 30)], (a) => a >= TILE),
    part(0, first, [lamp(30, 30), lamp(90, 30), lamp(60, 6), lamp(127, 58)], (a) => a < TILE),
  ]);
}
const baker = street(),
  A = baker.square(0, 0),
  B = baker.square(1, 0),
  shade = (s, x, z) => s.shade[Math.floor(z * 2) * SHADE + Math.floor(x * 2)] / 255,
  soft = (s, x, z) => {
    const o = (Math.floor(z) * SOFT + Math.floor(x)) * 3;
    return s.soft[o] + s.soft[o + 1] + s.soft[o + 2];
  };

test('under a lamp on an open road all of its light arrives, whatever its own post and the kerbs do', () => {
  for (let z = 20; z <= 40; z += 0.5)
    for (let x = 22; x <= 38; x += 0.5) assert.ok(shade(A, x, z) > 0.97, `${shade(A, x, z)} at ${x}, ${z}`);
});
test('a wall and a parked car shade the ground behind and below them', () => {
  assert.ok(shade(A, 96, 30) < 0.1, `behind the wall ${shade(A, 96, 30)}`);
  assert.ok(shade(A, 84, 30) > 0.97, `on the side of the lamp ${shade(A, 84, 30)}`);
  assert.ok(shade(A, 60, 12) < 0.3, `under the car ${shade(A, 60, 12)}`);
});
// Garden walls, gate pillars and parapets are closed boxes in the mesh of the walls of houses, which have only one side
test('a garden wall shades the same, whether it is drawn as a house or as a thing, and lets no light through', () => {
  const garden = (g, box) => {
      box(g, 36, 0.8, 45, 0.12, 0.85, 7); // from z 38 to 52, the lamp is at 30, 30
      box(g, 36, 1.65, 45, 0.17, 0.05, 7);
      box(g, 26, 0.95, 39, 0.2, 0.97, 0.2); // a pillar
    },
    [thing, house] = [(g, box) => garden(g, box), (g, box, walls) => garden(walls, box)].map((m) =>
      street(0, m).square(0, 0),
    );
  for (const k of ['soft', 'shade', 'air'])
    for (let o = 0; o < thing[k].length; o++) assert.ok(Math.abs(thing[k][o] - house[k][o]) <= 1, `${k} ${o}: ${thing[k][o]} and ${house[k][o]}`); // prettier-ignore
  for (let z = 41; z < 44; z += 0.5) {
    assert.ok(shade(house, 37, z) < 0.1, `${shade(house, 37, z)} behind the garden wall at ${z}`);
    assert.ok(shade(house, 34.5, z) > 0.95, `${shade(house, 34.5, z)} in front of it at ${z}`);
  }
});
test('a lit shop lights the footpath in front of it more than the road, and nothing behind the house', () => {
  const front = soft(A, 48, 94),
    road = soft(A, 48, 103),
    back = soft(A, 48, 85),
    dark = soft(A, 10, 120);
  assert.ok(front > road * 1.5 && road > dark, `front ${front}, road ${road}, elsewhere ${dark}`);
  assert.ok(back <= dark * 1.1, `behind ${back}, elsewhere ${dark}`);
});
test('in a house nothing is brighter than in front of it', () => {
  for (let z = 89; z < 91.5; z += 0.5) for (let x = 42; x < 54; x += 1) assert.ok(soft(A, x, z) <= soft(A, 48, 93)); // prettier-ignore
});
test('the number of a square changes with what stands on it, and only then', () => {
  const again = street(),
    other = street(0, (g, box) => box(g, 20, 1, 100, 1, 1, 1));
  assert.equal(again.print(0, 0), baker.print(0, 0));
  assert.notEqual(other.print(0, 0), baker.print(0, 0));
  assert.equal(other.print(1, 0), baker.print(1, 0));
  assert.notEqual(baker.print(1, 0), baker.print(0, 0));
});
test('nobody has forgotten to say that the light is another one now', () => {
  const h = createHash('sha1');
  for (const s of [A, B]) for (const k of ['soft', 'shade', 'air']) h.update(s[k]);
  assert.deepEqual([MADE, h.digest('hex').slice(0, 12)], LAST, 'this street has another light than before. If that is right: one more for MADE in tools/area/light.mjs, both numbers into LAST, then npm run light'); // prettier-ignore
});
test('under a roof there is less sky', () => {
  assert.ok(soft(A, 88, 112) < soft(A, 12, 112) * 0.6, `${soft(A, 88, 112)} and ${soft(A, 12, 112)}`);
});
test('what stands in another part of the city shades this one, with the lamps of that part', () => {
  assert.ok(shade(A, 127, 30) < 0.1, `${shade(A, 127, 30)} behind the wall next door`);
  assert.ok(shade(A, 127, 45) > 0.9, `${shade(A, 127, 45)} beside it`);
});
test('it does not matter where the border of two squares lies', () => {
  const M = street(TILE / 2).square(0, 0); // the same street, with the border in the middle of this square
  for (const [k, n, c, layers] of [
    ['soft', SOFT, 3, 1],
    ['shade', SHADE, 1, 1],
    ['air', AIR, 4, HEIGHTS.length],
  ])
    // prettier-ignore
    for (let l = 0; l < layers; l++)
      for (let r = 0; r < n; r++)
        for (let q = 0; q < n * c; q++) {
          const row = (l * n + r) * n * c,
            half = (n * c) / 2,
            [s, o] = q < half ? [A, q + half] : [B, q - half];
          assert.ok(Math.abs(M[k][row + q] - s[k][row + o]) <= 1, `${k} ${l}, row ${r}, ${q}: ${M[k][row + q]} and ${s[k][row + o]}`); // prettier-ignore
        }
});
test('the same street gives the same bytes', () => {
  const again = street().square(0, 0);
  for (const k of ['soft', 'shade', 'air']) assert.deepEqual(again[k], A[k], k);
});
test('gains are read from the command line, and nonsense is refused', () => {
  assert.throws(() => tune('shops:3'), /no gain/);
  assert.throws(() => tune('shop:much'), /no gain/);
});
