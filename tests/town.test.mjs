// Several parts of the city as one: src/game/town.js, and the traffic network of the whole city that tools/area/join.mjs works out beforehand.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { City, CityMap } from '../src/game/city.js';
import { Town, openNet } from '../src/game/town.js';
import { NEIGHBOUR } from '../src/world/city/grid.js';
import { joinNet, makeNet, readMap } from '../tools/area/join.mjs';
import { SCENE_PAD } from '../tools/area/world.mjs';
import { Colliders } from '../src/world/colliders.js';
const at = (f) => new URL(`../public/${f}`, import.meta.url),
  list = JSON.parse(fs.readFileSync(at('areas/index.json'))),
  maps = list.map(readMap),
  file = { json: JSON.parse(fs.readFileSync(at('areas/net.json'))), bin: fs.readFileSync(at('areas/net.bin')) },
  fresh = (...ids) => {
    const t = new Town(openNet(file.json, file.bin));
    for (const m of maps) if (!ids.length || ids.includes(m.area.id)) t.add(m.area, m.json, m.bin);
    return t;
  };
// the parts that this one is joined to
const touches = (a) => list.filter((o) => o.joins.includes(a.id) || a.joins.includes(o.id)).map((o) => o.id);
// the same numbers every time
const dice = (s) => () => (s = (s * 48271) % 2147483647) / 2147483647;

test('the network of the whole city is up to date with the maps', () => {
  const { json, bin } = makeNet(),
    raw = file.bin;
  assert.deepEqual(file.json, JSON.parse(JSON.stringify(json)), 'run: node tools/area/join.mjs');
  assert.deepEqual(new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)), bin);
});
test('with one part loaded, its traffic is what that part has by itself', () => {
  for (const m of maps) {
    if (touches(m.area).length) continue; // the seam changes the streets there, see tests/join.test.mjs
    const one = new CityMap(m.json, m.bin).net,
      net = fresh(m.area.id).net,
      mine = net.dirs.filter((d) => d.area === m.area.id),
      near = (a, b, what) => assert.ok(Math.abs(a - b) < 2e-3, `${m.area.id} ${what}: ${a} ${b}`);
    assert.equal(mine.length, one.dirs.length);
    assert.equal(net.slots.length, one.slots.length);
    mine.forEach((d, i) => {
      const o = one.dirs[i],
        name = `road ${o.id} no. ${i}`;
      for (const k of ['id', 'imp', 'hw', 'n', 'live', 'core', 'tight']) assert.equal(d[k], o[k], `${name} ${k}`);
      for (const k of ['one', 'slim', 'shut']) assert.equal(!!d[k], !!o[k], `${name} ${k}`);
      for (const k of ['L', 'ds', 't0', 't1', 'e1', 'wait', 'rest']) near(d[k], o[k], `${name} ${k}`);
      for (const k of ['x', 'z', 'tx', 'tz', ...(d.tight ? ['left', 'right'] : [])])
        assert.deepEqual(new Float32Array(d[k]), new Float32Array(o[k]), `${name} ${k}`);
      assert.deepEqual(d.lanes, o.lanes);
      assert.deepEqual(d.narrow, o.narrow);
      assert.equal(!!d.back, !!o.back);
      assert.equal(d.stop?.k, o.stop?.k);
      if (o.stop) {
        near(d.stop.line, o.stop.line, `${name} stop line`);
        assert.equal(d.stop.sig.off, o.stop.sig.off);
        assert.equal(d.stop.sig.app.length, o.stop.sig.app.length);
      }
      assert.deepEqual(
        d.turns.map((t) => t.d.id),
        o.turns.map((t) => t.d.id),
        `${name} turns`,
      );
      d.turns.forEach((t, k) => {
        near(t.turn, o.turns[k].turn, `${name} turn ${k}`);
        near(t.w, o.turns[k].w, `${name} weight ${k}`);
      });
    });
  }
});
test('all parts together answer like the part one is in', () => {
  const town = fresh(),
    rnd = dice(7);
  for (const m of maps) {
    const own = new CityMap(m.json, m.bin),
      b = own.box;
    for (let i = 0; i < 4000; i++) {
      const x = b.x0 + rnd() * (b.x1 - b.x0),
        z = b.z0 + rnd() * (b.z1 - b.z0);
      if (own.surface(x, z) === NEIGHBOUR || (!own.surface(x, z) && touches(m.area).length)) continue;
      if (own.wall(x, z).d < -SCENE_PAD) continue; // a park may go on in its map, but nothing is drawn there, and another part may have built
      assert.equal(town.surface(x, z), own.surface(x, z));
      assert.ok(Math.abs(town.height(x, z) - own.height(x, z)) < 1e-9); // the same corners, reached from another origin
      const w = town.wall(x, z),
        o = own.wall(x, z);
      if (own.inPlay(x, z)) {
        assert.ok(town.inPlay(x, z) && w.d >= o.d);
        if (w.d === o.d) assert.deepEqual([w.nx, w.nz], [o.nx, o.nz]);
      }
      const r = town.road(x, z),
        q = own.road(x, z);
      if (q) assert.ok(r.deep <= q.deep);
      if (q && r.area === m.area.id) assert.deepEqual([r.name, r.id, r.d, r.tx], [q.name, q.id, q.d, q.tx]);
    }
  }
});
// Two parts of 200 by 100 m with one street along x. The new one begins at x = 150 on its map, but leaves the ground to the old one up to x = 200.
const strip = (id, rank, x0, play, cells) => {
  const W = 200,
    H = 100,
    rle = cells(W, H),
    bin = new ArrayBuffer(4 * 4 + rle.length * 2);
  new Float32Array(bin, 0, 4).fill(id === 'old' ? 1 : 2);
  new Uint16Array(bin, 16).set(rle);
  return {
    area: { id, rank },
    bin,
    json: {
      box: { x0, x1: x0 + W, z0: 0, z1: H },
      names: [['', `${id} street`]],
      signals: [],
      play,
      heights: [0, 4],
      hw: 2,
      hh: 2,
      step: 200,
      surface: [16, rle.length],
      roads: [{ p: id === 'old' ? [0, 50, 200, 50] : [200, 50, 350, 50], w: 5, c: 0, n: 0 }],
      graph: {
        edges: [{ id: 0, a: 0, b: 1, p: id === 'old' ? [0, 50, 200, 50] : [200, 50, 350, 50], hw: 5, imp: 0, one: 0 }],
        sig: {},
      },
    },
  };
};
const old = strip('old', 0, 0, [[0, 20], [170, 20], [170, 80], [0, 80]], (W, H) => [2, W * H]), // prettier-ignore
  young = strip(
    'new',
    1,
    150,
    [
      [150, 20],
      [350, 20],
      [350, 80],
      [150, 80],
    ],
    (W, H) =>
      // prettier-ignore
      Array.from({ length: H }, () => [NEIGHBOUR, 50, 1, W - 50]).flat(),
  );
test('where two parts overlap the older one stays, there is no wall between them, and none of it opens before it is loaded', () => {
  const town = new Town(joinNet([old, young]));
  town.add(old.area, old.json, old.bin);
  assert.ok(town.wall(165, 50).d > 0 && town.wall(180, 50).d < 0, 'closed behind the old part');
  assert.ok(
    town.net.slots.every((q) => q.d.area === 'old'),
    'no traffic where nothing is loaded',
  );
  town.add(young.area, young.json, young.bin);
  assert.deepEqual([100, 160, 199, 201].map((x) => town.surface(x, 50)), [2, 2, 2, 1]); // prettier-ignore
  assert.deepEqual([100, 199, 201].map((x) => town.height(x, 50)), [1, 1, 2]); // prettier-ignore
  for (let x = 25; x < 325; x += 5) assert.ok(town.wall(x, 50).d > 5, `wall at ${x}`);
  assert.equal(town.road(120, 51).name[1], 'old street');
  assert.equal(town.road(290, 51).name[1], 'new street');
  town.remove('new');
  assert.ok(town.wall(180, 50).d < 0 && town.surface(210, 50) === 0);
});
test('streets that meet at the seam are one for the traffic', () => {
  const net = joinNet([old, young]),
    there = net.dirs.find((d) => d.area === 'old' && d.tx[0] > 0),
    on = there.turns.map((t) => t.d);
  assert.equal(on.length, 1);
  assert.ok(on[0].area === 'new' && on[0].tx[0] > 0 && Math.abs(there.turns[0].turn) < 0.01);
  assert.ok(on[0].back.turns.some((t) => t.d === there.back));
});
test('traffic fills every part that is loaded, wherever the car is put', () => {
  const town = fresh(),
    c = new City(town, new Colliders(), { seed: 5, start: list[0].places[0] });
  for (const a of [...list, list[0]]) {
    const p = a.places[0];
    c.place(p.x, p.z, p.h);
    let names = new Set();
    for (let k = 0; k < 300; k++) {
      c.update(1 / 30, { throttle: 0.4, brake: 0, steer: 0, handbrake: 0, nitro: 0 });
      for (const e of c.events) if (e.type === 'road') names.add(e.name[1]);
    }
    const T = c.traffic.filter((t) => t.d);
    assert.ok(T.length > 25, `${a.id}: ${T.length} vehicles`);
    assert.ok(T.every((t) => [a.id, ...touches(a)].includes(t.d.area) && Math.hypot(t.x - p.x, t.z - p.z) < 600));
    assert.ok(T.every((t) => Math.abs(t.y - town.height(t.x, t.z, t.y)) < 0.3));
    assert.ok(names.size, `${a.id}: no name plate`);
  }
});
