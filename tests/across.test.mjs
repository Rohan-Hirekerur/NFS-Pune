// Drives through the whole city, over its seams and bridges, between the real walls, pillars and poles that the squares bring with them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { City } from '../src/game/city.js';
import { Town } from '../src/game/town.js';
import { UP } from '../src/game/deck.js';
import { within } from '../src/game/survey.js';
import { Colliders } from '../src/world/colliders.js';
import { buildTile, Ground } from '../src/world/city/tile.js';
import { joinNet, readMap } from '../tools/area/join.mjs';
import { makeIndex } from '../tools/area/index.mjs';
import { route, STEP } from './route.mjs';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  maps = makeIndex()
    .sort((a, b) => a.rank - b.rank)
    .map(readMap),
  net = joinNet(maps),
  town = new Town(net);
for (const m of maps) town.add(m.area, m.json, m.bin);
const street = (d) => town.road(d.x[d.n >> 1], d.z[d.n >> 1], {}, d.up ? UP : undefined)?.name?.[1],
  open = (id) => maps.some((m) => m.area.id === id);
// [what it is called, the streets it follows, the parts it passes, how many metres at least and at most]
const TOURS = [
  [
    'from Goodluck Chowk to Karve Putala',
    [
      ['FC Road', -482, 404],
      ['Karve Road', -560, 798],
      ['Karve Road', -3234, 2041],
    ],
    ['deccan', 'karve-road', 'kothrud'],
    [3300, 4200],
  ],
  [
    'over Lakdi Pul, through the Peths and back over the Z bridge',
    [
      ['FC Road', -482, 404],
      ['Lakdi Pul', -345, 760],
      ['Kelkar Road', -122, 685],
      ['Z Bridge', -266, 525],
    ],
    ['deccan', 'shivajinagar'],
    [900, 2600],
  ],
  [
    'from JM Road over Balgandharva Bridge, along the river and back over Shivaji Bridge',
    [
      ['JM Road', 435, -640],
      ['Balgandharva Bridge', 335, -50],
      ['Chandrashekhar Agashe Road', 509, -21],
      ['Shivaji Bridge', 852, -300],
      ['Shivaji Road', 748, -535],
    ],
    ['deccan', 'shivajinagar'],
    [1500, 3500],
  ],
].filter(([, , parts]) => parts.every(open));
const WAYS = TOURS.map(([, via]) => route(net, via, street));
// the squares that the ways pass, built as in the game. Every part numbers its own, so they are found by their place
const solid = new Colliders(),
  SQUARE = 128,
  near = (t) =>
    WAYS.flat().some((p) => p.x > t.x - 20 && p.x < t.x + SQUARE + 20 && p.z > t.z - 20 && p.z < t.z + SQUARE + 20);
for (const m of maps) {
  const bin = m.bin.buffer.slice(m.bin.byteOffset, m.bin.byteOffset + m.bin.length), // the builder needs a plain ArrayBuffer: from a Buffer it reads nonsense, slowly
    ground = new Ground(m.json, bin),
    goesOn = (x, z) => maps.some((o) => o !== m && within(o.json.play, x, z)); // no barricade there
  for (const t of m.json.tiles)
    if (near(t))
      for (const c of buildTile(m.json, bin, t, ground, goesOn).collide)
        c.length === 5 ? solid.segment(...c) : solid.post(...c);
}
const spot = (p) => `${p.x.toFixed(0)},${p.z.toFixed(0)} (${town.road(p.x, p.z)?.name?.[1] ?? 'junction'})`;

TOURS.forEach(([say, , through, [lo, hi]], n) => {
  const WAY = WAYS[n];
  test(`nothing stands in the lane ${say}`, () => {
    const parts = [...new Set(WAY.map((p) => town.part(p.x, p.z)?.area.id))],
      L = WAY.length * STEP;
    assert.deepEqual(parts.sort(), [...through].sort());
    assert.ok(L > lo && L < hi, `the way is ${L.toFixed(0)} m long`);
    assert.ok(solid.count > 1000, 'the walls are missing');
    const bad = new Map();
    let y = town.height(WAY[0].x, WAY[0].z);
    for (const p of WAY) {
      y = town.height(p.x, p.z, y); // over a bridge, or under it
      const up = !!town.deck(p.x, p.z, y),
        lane = town.road(p.x, p.z, {}, y)?.hw < 3; // in a lane of the old town there is a hand's breadth beside the car, and no more
      if (town.surface(p.x, p.z, y) !== 2) bad.set(spot(p), 'no road');
      solid.query(
        p.x,
        p.z,
        lane ? 0.85 : 1.3,
        (nx, nz, deep, o) => up === (o.tag === 'rail') && bad.set(spot(p), o.tag),
      );
      const edge = town.wall(p.x, p.z).d;
      if (edge < 2) bad.set(spot(p), `edge of the city at ${edge.toFixed(1)} m`);
    }
    assert.deepEqual([...bad], []);
  });

  test(`one drive ${say} without a stop`, () => {
    const sim = new City(town, solid, { seed: 5, density: 0 }),
      P = sim.player.phys,
      DT = 1 / 60,
      n = WAY.length;
    // as fast as the bends allow, braking early enough for the next one
    const speed = WAY.map((p, i) => {
      const turn = Math.abs(wrap(WAY[Math.min(n - 1, i + 4)].h - WAY[Math.max(0, i - 4)].h));
      return turn < 0.01 ? 22 : clamp(Math.sqrt((0.3 * 9.81 * 8 * STEP) / turn), 4, 22);
    });
    for (let i = n - 2; i >= 0; i--) speed[i] = Math.min(speed[i], Math.sqrt(speed[i + 1] ** 2 + 6 * STEP));
    sim.place(WAY[0].x, WAY[0].z, WAY[0].h);
    let i = 0,
      k = 0,
      hits = 0,
      step = 0;
    const where = [];
    for (; k * DT < 420 && i < n - 4; k++) {
      let best = 1e9;
      for (let q = i, end = Math.min(n, i + 20); q < end; q++) {
        const d = Math.hypot(WAY[q].x - P.x, WAY[q].z - P.z);
        if (d < best) [best, i] = [d, q];
      }
      assert.ok(best < 15, `lost the way at ${spot(P)}`);
      const v = P.speed,
        to = WAY[Math.min(n - 1, i + Math.round(Math.max(6, v * 0.8) / STEP))],
        want = speed[Math.min(n - 1, i + Math.round((v * 0.4) / STEP))],
        x = P.x,
        z = P.z,
        y = sim.player.y;
      sim.update(DT, {
        throttle: clamp((want - v) * 0.4 + 0.15, 0, 1),
        brake: clamp((v - want - 0.7) * 0.25, 0, 1),
        steer: clamp(2 * wrap(Math.atan2(to.z - z, to.x - x) - P.h), -1, 1),
        handbrake: 0,
        nitro: 0,
      });
      assert.ok(Math.hypot(P.x - x, P.z - z) < 2, `put back on the road at ${spot({ x, z })}`);
      step = Math.max(step, Math.abs(sim.player.y - y));
      if (sim.events.some((e) => e.type === 'hit')) {
        hits++;
        where.push(spot(P));
      }
    }
    if (process.env.SAY) console.log(`${(n * STEP) | 0} m in ${(k * DT) | 0} s, ${hits} hits, steepest step ${step}`);
    assert.ok(i >= n - 4, `came only to ${spot(P)}`);
    assert.equal(hits, 0, `hit something at ${where.slice(0, 5)}`);
    assert.ok(step < 0.12, `a step of ${step.toFixed(2)} m in the road`);
  });
});
