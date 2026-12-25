// Roads and footpaths that differ from street to street: what they are made of, and that each piece of ground knows its street.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Ground, buildTile } from '../src/world/city/tile.js';
import {
  Paving,
  placed,
  LAYERS,
  ROADS,
  WALKS,
  SIDE,
  SLAB,
  FINE,
  TURNS,
  STREETS,
  DECK,
} from '../src/world/city/paving.js';

const at = (f) => fs.readFileSync(new URL(`../public/${f}`, import.meta.url)),
  open = (f) => {
    const map = JSON.parse(at(`${f}.json`)),
      raw = at(`${f}.bin`),
      bin = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length);
    map.boards = JSON.parse(at('tex/boards.json'));
    return { map, bin, plan: new Paving(map) };
  },
  deccan = open('map/pune'),
  kothrud = open('areas/kothrud/map'),
  karve = open('areas/karve-road/map'),
  all = [deccan, kothrud, karve],
  area = (p, a, b, c) =>
    Math.abs((p[b * 3] - p[a * 3]) * (p[c * 3 + 2] - p[a * 3 + 2]) - (p[b * 3 + 2] - p[a * 3 + 2]) * (p[c * 3] - p[a * 3])) / 2, // prettier-ignore
  G = new Ground(deccan.map, deccan.bin),
  tiles = deccan.map.tiles.filter((t) => t.g[0].i[1] && t.g[1].i[1]).filter((_, i) => i % 4 === 0),
  built = tiles.map((t) => [t, buildTile(deccan.map, deccan.bin, t, G)]);

test('the picture has a row for every surface, and patterns go into a slab without a rest', () => {
  const b = at('tex/road_layers.webp'),
    k = b.indexOf('VP8 '); // the picture itself, behind what else the file may hold
  assert.ok(k > 0);
  assert.deepEqual([b.readUInt16LE(k + 14) & 16383, b.readUInt16LE(k + 16) & 16383], [SIDE * 4, SIDE * LAYERS.length]);
  for (const l of LAYERS) {
    if (l.along) assert.ok(Math.abs((SLAB / l.size) % 1) < 1e-9, l.from);
    assert.ok(
      l.rough < 1 && l.colour.every((v) => v > 0.005 && v < 0.6),
      `${l.from}: what the tool measured is missing`,
    );
  }
  for (const w of WALKS) assert.ok(LAYERS[w.layer], w.is);
});

test('every part of the city has at least four kinds of road and six of footpath, and main roads are of black asphalt', () => {
  for (const { plan } of all) {
    const roads = new Set(plan.streets.map((q) => q.road)),
      walks = new Set(plan.streets.flatMap((q) => q.walks));
    assert.ok(roads.size >= 4 && [...roads].every((k) => ROADS[k]), [...roads].join());
    assert.ok(walks.size >= 6 && [...walks].every((k) => WALKS[k]), [...walks].join());
    for (const q of plan.streets) {
      if (q.size === 0) assert.ok(q.road === 1 || q.road === 2, q.name);
      assert.ok(q.seed >= 0 && q.seed < STREETS);
    }
  }
});

test('a street has the same surface each time, in all its pieces and in every part of the city', () => {
  const again = new Paving(deccan.map);
  assert.deepEqual(
    again.streets.map((q) => [q.road, ...q.walks, q.seed]),
    deccan.plan.streets.map((q) => [q.road, ...q.walks, q.seed]),
  );
  const by = new Map();
  let shared = 0;
  for (const { plan } of all) {
    const here = new Map();
    for (const q of plan.streets) {
      if (!q.name) continue;
      const is = `${q.size} ${q.road} ${q.walks}`;
      assert.equal(here.get(q.name) ?? is, is, `${q.name} changes on the way`);
      here.set(q.name, is);
    }
    for (const [name, is] of here) {
      if (!by.has(name)) by.set(name, is);
      // where a street is a main road in one part and not in the other, both are right
      else if (by.get(name)[0] === is[0]) {
        shared++;
        assert.equal(by.get(name), is, name);
      }
    }
  }
  assert.ok(shared > 5, `only ${shared} streets run through two parts`);
});

test('streets that meet often differ', () => {
  for (const { plan } of all) {
    let n = 0,
      differ = 0;
    for (const q of plan.streets) {
      const g = q.segs[0];
      for (const h of plan.near(g.ax, g.az)) {
        if (h.q === q || h.d > h.w) continue;
        n++;
        differ += h.q.road !== q.road;
      }
    }
    assert.ok(n > 50 && differ > n * 0.45, `${differ} of ${n}`);
  }
});

test('each triangle lies on one street, and cutting at the borders loses no ground', () => {
  let before = 0,
    after = 0,
    old = 0,
    now = 0;
  const kinds = new Set(),
    looks = new Set();
  for (const [t, b] of built) {
    for (const [k, mat] of ['road', 'walk'].entries()) {
      // the road of a flyover is a mesh of its own, with a ball
      const m = b.meshes.find((q) => q.mat === mat && !q.ball),
        v = new Int16Array(deccan.bin, ...t.g[k].v),
        i = new Uint16Array(deccan.bin, ...t.g[k].i),
        flat = Array.from(v, (_, n) => v[n] / 200),
        p = flat.flatMap((x, n) => (n % 2 ? [] : [x, 0, flat[n + 1]]));
      for (let n = 0; n < i.length; n += 3) before += area(p, i[n], i[n + 1], i[n + 2]);
      old += i.length / 3;
      for (let n = 0; n < m.i.length; n += 3) {
        const [x, y, z] = [m.i[n] * 4, m.i[n + 1] * 4, m.i[n + 2] * 4],
          code = m.pk[x + 2];
        assert.ok(m.pk[y + 2] === code && m.pk[z + 2] === code, 'a triangle between two streets');
        if (code < 128) {
          assert.ok(mat === 'road' && code > 0 && code < 7 && m.pk[x + 3] < ROADS.length, `mark ${code}`);
          continue;
        }
        assert.ok(m.n[x + 3] === m.n[y + 3] && m.n[x + 3] === m.n[z + 3], 'a triangle that points two ways');
        if (mat === 'road') {
          assert.ok(Math.floor((code - 128) / TURNS) < ROADS.length && m.pk[x + 3] < STREETS && STREETS < DECK);
          kinds.add(Math.floor((code - 128) / TURNS));
        } else {
          assert.ok(WALKS[code - 128]);
          looks.add(code - 128);
          // what shopkeepers paved lies 2.5 cm higher, and is not on the map
          const [a] = [m.i[n] * 3];
          if (m.p[a + 1] - G.y(m.p[a], m.p[a + 2]) > 0.165) continue;
        }
        now++;
        after += area(m.p, m.i[n], m.i[n + 1], m.i[n + 2]);
      }
    }
  }
  assert.ok(kinds.size >= 4 && looks.size >= 6, `${[...kinds]} and ${[...looks]}`);
  assert.ok(Math.abs(after / before - 1) < 0.002, `${before.toFixed(0)} m² became ${after.toFixed(0)}`);
  assert.ok(now < old * 1.35, `${old} triangles became ${now}`);
});

test('a flyover is of concrete, with its own distance to the edge', () => {
  const g = new Ground(karve.map, karve.bin),
    deck = karve.map.landmarks.find((l) => l.top),
    t = karve.map.tiles.find((q) => deck.x >= q.x && deck.x < q.x + 128 && deck.z >= q.z && deck.z < q.z + 128),
    m = buildTile(karve.map, karve.bin, t, g).meshes.find((q) => q.mat === 'road' && q.ball);
  let base = 0;
  for (let k = 0; k < m.pk.length; k += 4) {
    assert.ok(m.pk[k + 3] >= DECK);
    if (m.pk[k + 2] < 128) continue;
    base++;
    assert.equal(Math.floor((m.pk[k + 2] - 128) / TURNS), 3);
  }
  assert.ok(base > 20);
});

test('a place on a street fits into bytes and keeps its distances', () => {
  for (const s of [0, 3, 71.9, 500.2, -6])
    for (const l of [-14, -3, 0, 7.9, 22]) {
      const { slab, at } = placed([
          { s, l },
          { s: s + 8, l: l + 7 },
        ]),
        [a, b] = at;
      assert.ok(slab >= 0 && slab < TURNS);
      assert.ok(Math.abs((b[1] - a[1]) / FINE - 8) < 0.1 && Math.abs((b[0] - a[0]) / FINE - 7) < 0.1, `${s},${l}`);
      assert.ok([...a, ...b].every((v) => v >= 0 && v <= 255));
    }
});

test('main roads have a strip for the blind on their footpaths, and none on the divider', () => {
  const road = (z) => ({ p: [0, z, 40, z], w: 4, c: 0, n: 0 }),
    plan = new Paving({ roads: [road(0), road(12)], names: [['दुहेरी रस्ता', 'Two Way Road']] }),
    [one] = plan.near(20, -5).filter((h) => h.d < 6);
  assert.ok(one && one.q.size === 0);
  assert.equal(plan.divides(one.q, 20, -5), false);
  assert.equal(plan.divides(one.q, 20, 6), true);
});
