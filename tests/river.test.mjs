// The river and its bridges: the bed that every map cuts into its ground, and the decks that lead over it (tools/area/river.mjs, src/game/deck.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { river, spans, readRiver, bankWall, WALL } from '../tools/area/river.mjs';
import { readMap } from '../tools/area/join.mjs';
import { makeIndex } from '../tools/area/index.mjs';
import { CityMap } from '../src/game/city.js';
import { Deck, UP } from '../src/game/deck.js';
import { buildTile, Ground } from '../src/world/city/tile.js';
import { SHOWS, playing } from '../src/world/city/shows.js';

const maps = makeIndex().map(readMap),
  REAL = readRiver(),
  box = { x0: 0, z0: 0, x1: 400, z1: 400 },
  // a river 40 m wide from west to east, and one bridge from north to south
  small = () =>
    river({
      level: [[0, 200, -10], [400, 200, -10]], // prettier-ignore
      water: [[[-50, 180], [450, 180], [450, 220], [-50, 220]]], // prettier-ignore
      bridges: [{ id: 'x', p: [[200, 120], [200, 280]], half: 6, walk: 1.5, mid: 0.3, y: [0, 0] }], // prettier-ignore
      dips: [{ p: [[100, 150], [300, 150]], half: 4, y: -6, under: [200, 150], flat: 6 }], // prettier-ignore
    }),
  STEP = 8,
  N = 51,
  height = (h, x, z) => h[Math.round(z / STEP) * N + Math.round(x / STEP)];

test('the bed, the room below a bridge and the dips are cut the same way however often it is done', () => {
  const R = small(),
    h = new Float32Array(N * N),
    S = spans(R.bridges, () => 0);
  R.carve(h, box, N, N, STEP, S);
  const once = h.slice();
  R.carve(h, box, N, N, STEP, S);
  assert.deepEqual(h, once);
  assert.ok(height(h, 40, 200) < -11, 'the river has no depth');
  assert.equal(height(h, 40, 40), 0, 'far from the river nothing changes');
  assert.ok(Math.abs(height(h, 200, 152) - -6) < 0.6, 'the street does not go down under the bridge');
  assert.ok(height(h, 200, 168) <= -1.8, 'the ground touches the bridge');
  assert.equal(height(h, 200, 120), 0, 'the street no longer arrives level');
});

test('its wall stands beside the water and only where it may', () => {
  const R = small(),
    all = bankWall(R.water, (x) => x > 20 && x < 380 && !(x > 190 && x < 210));
  assert.ok(all.length > 80);
  for (const [x0, z0, x1, z1] of all) {
    const m = [(x0 + x1) / 2, (z0 + z1) / 2];
    assert.ok(Math.abs(R.shore(...m) - WALL) < 0.4, `${m}: ${R.shore(...m)}`);
    assert.ok(!(m[0] > 192 && m[0] < 208), 'a wall across the bridge');
  }
});

test('the pieces of a bridge fit together and cover it', () => {
  for (const f of spans(REAL.bridges, () => 0)) {
    f.settle();
    const p = f.pieces();
    assert.ok(p[0].foot && p.at(-1).end);
    let s = 0;
    p.forEach((q, i) => {
      assert.ok(Math.abs(q.s - s) < 0.02, `${f.id}: a gap at ${s}`);
      const ends = [q.p.slice(0, 2), q.p.slice(-2)],
        next = p[i + 1];
      if (next) {
        assert.deepEqual(ends[1], next.p.slice(0, 2), f.id);
        assert.equal(q.top.at(-1), next.top[0], f.id);
      }
      assert.equal(q.p.length, 2 * (q.n + 1));
      assert.equal(q.top.length, q.n + 1);
      s = next?.s ?? s;
    });
    assert.equal(p.reduce((n, q) => n + q.piers.length, 0), f.piers.length, `${f.id}: pillars`); // prettier-ignore
  }
});

test('a footpath on a bridge is a kerb higher than its road', () => {
  const d = new Deck({ p: [0, 0, 100, 0], half: 6, top: [0, 0], tilt: [0, 0], walk: 1.5, mid: 0.3 });
  assert.deepEqual([0, 0.2, 1, 4.4, 4.6, 5.9, -4.6, -4.4].map((o) => d.surface(o)), [1, 1, 2, 2, 1, 1, 1, 2]); // prettier-ignore
  const plain = new Deck({ p: [0, 0, 100, 0], half: 6, top: [0, 0], tilt: [0, 0] });
  assert.equal(plain.surface(5.9), 2, 'a flyover has no footpath');
});

for (const m of maps) {
  const own = REAL.bridges.filter((f) => f.by === m.area.id);
  if (!own.length) continue;
  const city = new CityMap(m.json, m.bin.buffer.slice(m.bin.byteOffset, m.bin.byteOffset + m.bin.length)),
    decks = own.map((f) => ({
      f,
      d: city.decks.find((q) => Math.hypot(q.segs[0].x - f.p[0][0], q.segs[0].z - f.p[0][1]) < 0.1),
    }));
  test(`${m.area.id}: every bridge can be driven from one bank to the other`, () => {
    const bad = [];
    for (const { f, d } of decks) {
      assert.ok(d, `${f.id} is not in the map`);
      const at = (s, o = 0) => {
        let i = 0;
        while (i < d.segs.length - 1 && d.segs[i + 1].s <= s) i++;
        const g = d.segs[i];
        return [g.x + g.tx * (s - g.s) - g.tz * o, g.z + g.tz * (s - g.s) + g.tx * o];
      };
      // no step where the street meets it, over the whole width of the road
      for (const s of [0, d.L])
        for (const o of [-0.8, 0, 0.8].map((k) => k * (f.half - f.walk))) {
          const e = d.height(s, o) - city.height(...at(s, o));
          if (Math.abs(e) > 0.16)
            bad.push(`${f.id}: a step of ${e.toFixed(2)} m at its foot, ${at(s, o).map(Math.round)}`);
        }
      for (let s = 2; s < d.L - 2; s += 2) {
        const [x, z] = at(s),
          climb = (d.height(s + 1) - d.height(s - 1)) / 2;
        if (Math.abs(climb) > 0.13) bad.push(`${f.id}: climbs ${(climb * 100).toFixed(0)} in 100 at ${s} m`);
        // near its feet the bank is as high as the road, and cut away under it
        if (city.height(x, z) > d.height(s) + (Math.min(s, d.L - s) < 12 ? 0.05 : -0.05))
          bad.push(`${f.id}: the ground sticks out of it at ${s} m`);
        if (REAL.shore(x, z) < 0 && REAL.level(x, z) > d.height(s) - 2)
          bad.push(`${f.id}: the water reaches it at ${s} m`);
        if (city.surface(x, z, UP) === 0) bad.push(`${f.id}: no road at ${s} m`);
      }
    }
    assert.deepEqual(bad, []);
  });
}

// the first half of the Z bridge once stood on squares that its map did not have: it was driven over, but nobody saw it and nothing stopped a car at its side
test('every model stands on a square of its own map', () => {
  for (const { area, json } of maps)
    for (const l of json.landmarks) {
      const [i, j] = [l.x - json.box.x0, l.z - json.box.z0].map((v) => Math.floor(v / json.tile));
      assert.ok(json.tiles.some((t) => t.i === i && t.j === j), `${area.id}: ${l.look ?? l.k} at ${l.x},${l.z} is never drawn`); // prettier-ignore
    }
});

test('a railing keeps cars on every bridge, on both sides from end to end', () => {
  for (const m of maps) {
    const decks = (m.json.decks ?? []).map((d) => new Deck(d)).filter((d) => d.walk);
    if (!decks.length) continue;
    const bin = m.bin.buffer.slice(m.bin.byteOffset, m.bin.byteOffset + m.bin.length),
      ground = new Ground(m.json, bin),
      rails = [];
    for (const t of m.json.tiles)
      if (
        decks.some(({ box: b }) => t.x < b[2] + 60 && t.x + 128 > b[0] - 60 && t.z < b[3] + 60 && t.z + 128 > b[1] - 60)
      )
        for (const c of buildTile(m.json, bin, t, ground).collide) if (c.length === 5 && c[4] === 'rail') rails.push(c);
    for (const d of decks)
      for (const g of d.segs)
        for (let v = 0.5; v < g.l; v++)
          for (const side of [-1, 1]) {
            const [x, z] = [g.x + g.tx * v, g.z + g.tz * v],
              [nx, nz] = [-g.tz * side, g.tx * side],
              at = d.half - 0.6; // looked for near the edge, straight out from the middle
            const found = rails.some(([a, b, e, f]) => {
              const [dx, dz] = [e - a, f - b],
                det = nx * dz - nz * dx;
              if (Math.abs(det) < 1e-9) return false;
              const far = ((a - x) * dz - (b - z) * dx) / det,
                u = ((a - x) * nz - (b - z) * nx) / det;
              return far > at - 0.4 && far < d.half + 0.3 && u > -0.02 && u < 1.02;
            });
            assert.ok(found, `${m.json.names[d.n][1]}: no railing ${side < 0 ? 'left' : 'right'} at ${x.toFixed(0)},${z.toFixed(0)}`); // prettier-ignore
          }
  }
});

test('light that changes its colour: it wanders, never jumps, and stands on the tanpura and Lakdi Pul only', () => {
  for (const s of SHOWS) {
    const seen = new Set();
    for (let t = 0; t < s.each * s.colours.length * 2; t += 0.5) {
      const p = playing(s, t);
      assert.ok(p.far >= 0 && p.far <= 1);
      seen.add(s.colours.indexOf(p.to));
    }
    assert.equal(seen.size, s.colours.length, 'a colour never comes');
    // when the next one sets out, the one that goes is the one that was there
    const [a, b] = [playing(s, s.each * 3 - 0.01), playing(s, s.each * 3 + 0.01)];
    assert.equal(a.far, 1);
    assert.ok(b.far < 0.01);
    assert.equal(b.from, a.to);
  }
  const r = maps.find((m) => m.json.landmarks.some((l) => l.k === 'tanpura')),
    bin = r.bin.buffer.slice(r.bin.byteOffset, r.bin.byteOffset + r.bin.length),
    G = new Ground(r.json, bin),
    has = new Set();
  for (const t of r.json.tiles) {
    const at = (l) =>
        Math.floor((l.x - r.json.box.x0) / r.json.tile) === t.i &&
        Math.floor((l.z - r.json.box.z0) / r.json.tile) === t.j,
      mine = r.json.landmarks.filter(at),
      m = mine.length && buildTile(r.json, bin, t, G).meshes.find((q) => q.mat === 'show');
    if (!m) continue;
    const which = mine.map((l) => l.look ?? l.k).filter((k) => ['tanpura', 'sambhaji'].includes(k));
    assert.ok(which.length, `${t.i},${t.j} changes its colour`);
    which.forEach((k) => has.add(k));
    for (let i = 3; i < m.c.length; i += 4) assert.ok(m.c[i], 'a triangle without light');
  }
  assert.deepEqual([...has].sort(), ['sambhaji', 'tanpura']);
});
