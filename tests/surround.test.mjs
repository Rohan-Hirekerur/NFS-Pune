// What the cars mirror of the street (src/render/surround.js): the lit boards and shopfronts of a square, and the small map of all lights around the car.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
globalThis.self ??= globalThis;
globalThis.location ??= new URL('http://localhost/');
globalThis.matchMedia ??= () => ({ matches: false });
globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const { panes, P } = await import('../src/world/city/panes.js'),
  { emitters } = await import('../src/world/city/emitters.js'),
  { KEYS, DOTS } = await import('../src/world/city/hues.js'),
  { Surround, place, REACH } = await import('../src/render/surround.js'),
  { Ground, buildTile } = await import('../src/world/city/tile.js'),
  { keyOf, sheets } = await import('../tools/build-hues.mjs');
const map = JSON.parse(fs.readFileSync('public/map/pune.json')),
  raw = fs.readFileSync('public/map/pune.bin'),
  bin = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length),
  G = new Ground(map, bin);
map.boards = JSON.parse(fs.readFileSync('public/tex/boards.json'));
// what stands on a square is built once
const built = new Map(),
  square = (t) => {
    if (!built.has(t)) {
      const { meshes } = buildTile(map, bin, t, G);
      built.set(t, [emitters(meshes), panes(meshes, map)]);
    }
    return built.get(t);
  };
const street = (x, z, r, options) => {
  const S = new Surround((a, b) => G.kind(a, b), options);
  for (const [k, t] of map.tiles.entries())
    if (Math.hypot(t.x + 64 - x, t.z + 64 - z) < r + 92) S.add(k, ...square(t), t.x, t.z, 128);
  return S;
};
// the light that the map holds for a direction: [r, g, b], as square roots in bytes
const look = (S, x, y, z) => {
  const [a, b] = place(...[x, y, z].map((v) => v / Math.hypot(x, y, z))),
    dot = (v) => Math.max(0, Math.min(S.size - 1, Math.floor(((v / 1.03 + 1) / 2) * S.size))),
    o = (dot(b) * S.size + dot(a)) * 4;
  return [...S.texture.mipmaps[0].data.subarray(o, o + 3)];
};
// one board: its middle, its colour, and whether it faces north (towards -z) or south
const board = (x, y, z, rgb, side = 1, half = [2, 0.5]) =>
    Float32Array.from([x, y, z, 1, 0, ...half, side, ...rgb, ...rgb, ...rgb, ...rgb]),
  one = (list, surface = () => 0) => {
    const S = new Surround(surface);
    S.add('a', null, list, -64, -64, 128);
    return S;
  };

test('the colours were taken from the sheets as they are painted now', () => {
  for (const [name, file] of sheets()) assert.equal(KEYS[name], keyOf(file), `${file} has changed, run: node tools/build-hues.mjs`); // prettier-ignore
  assert.deepEqual(Object.keys(DOTS), [...sheets().keys()]);
});
test('every lit shopfront and board of the city is found, upright, with a size and a colour', () => {
  let n = 0,
    strong = 0;
  for (const t of map.tiles) {
    const [, l] = square(t);
    assert.ok(l.length / P < 400, `${l.length / P} in one square`);
    for (let o = 0; o < l.length; o += P, n++) {
      assert.ok(l.subarray(o, o + P).every(Number.isFinite));
      assert.ok(Math.abs(Math.hypot(l[o + 3], l[o + 4]) - 1) < 1e-3 && l[o + 5] > 0.04 && l[o + 6] > 0.04);
      const c = l.subarray(o + 8, o + 11);
      if (Math.max(...c) > 3 * Math.min(...c)) strong++;
    }
  }
  assert.ok(n > 2000, `only ${n}`);
  assert.ok(strong > n / 4, `only ${strong} of ${n} have a strong colour`);
});
test('a red board is mirrored red, on the side where it is, and not from behind', () => {
  // -z is the way that a board with side -1 faces when it runs along x
  const list = board(0, 3, 10, [1, 0.05, 0.03], -1),
    S = one(list);
  S.update(0, 0.6, 0, 0.016, 0);
  const [r, g, b] = look(S, 0, 2.4, 10);
  assert.ok(r > 60 && r > 3 * g && r > 3 * b, `${r} ${g} ${b}`);
  assert.deepEqual(look(S, 0, 2.4, -10), [0, 0, 0]);
  assert.deepEqual(look(S, 10, 2.4, 0), [0, 0, 0]);
  const back = one(board(0, 3, 10, [1, 0.05, 0.03], 1));
  back.update(0, 0.6, 0, 0.016, 0);
  assert.equal(back.n, 0);
});
test('a house in between hides it, and it comes back gently', () => {
  let wall = true;
  const S = one(board(0, 3, 20, [1, 1, 1], -1), (x, z) => (wall && z > 8 && z < 14 ? 3 : 0));
  S.update(0, 0.6, 0, 0.016, 0);
  assert.equal(S.n, 0);
  wall = false;
  let last = 0,
    most = 0;
  for (let i = 1; i < 90; i++) {
    S.update(i * 0.01, 0.6, 0, 1 / 60, 0);
    const [r] = look(S, -i * 0.01, 2.4, 20);
    most = Math.max(most, r ** 2 - last ** 2);
    last = r;
  }
  assert.ok(last > 60 && most < last ** 2 * 0.2, `${last}, ${Math.sqrt(most)} at once`);
});
test('the smaller maps hold as much light as the large one', () => {
  const S = one(board(1, 5, 9, [0.8, 0.4, 0.1], -1));
  S.update(0, 0.6, 0, 0.016, 0);
  const mean = S.texture.mipmaps.slice(0, 5).map((m) => {
    let s = 0;
    for (let o = 0; o < m.data.length; o += 4) s += m.data[o] ** 2;
    return s / (m.width * m.width);
  });
  for (const v of mean) assert.ok(Math.abs(v / mean[0] - 1) < 0.15, mean.map((q) => q.toFixed(1)).join(' '));
});
test('a small lamp glides over the dots of the map: it neither sparkles nor changes its strength', () => {
  const lamp = Float32Array.from([0, 7, 12, 0.3, 7, 12, 0, -0.06, 0, 0.12, 20, 14, 7, 0, -1, 0, 0, 0]),
    S = new Surround(() => 0),
    sums = [];
  S.add('a', lamp, null, -64, -64, 128);
  let jump = 0,
    last = null;
  for (let x = -0.5; x < 0.5; x += 0.02) {
    S.update(x, 0.6, 0, 1 / 60, 0);
    const d = S.texture.mipmaps[0].data;
    let s = 0;
    for (let o = 0; o < d.length; o += 4) {
      s += d[o] ** 2;
      if (last) jump = Math.max(jump, Math.abs(d[o] ** 2 - last[o] ** 2) / 255 ** 2);
    }
    sums.push(s);
    last = d.slice();
  }
  assert.ok(Math.max(...sums) < Math.min(...sums) * 1.1, `${Math.min(...sums)} to ${Math.max(...sums)}`);
  assert.ok(jump < 0.2, `a dot changed by ${jump.toFixed(2)} at once`);
});
test('a jump to another street and a square that leaves take their lights along', () => {
  const S = one(board(0, 3, 10, [1, 0, 0], -1));
  S.update(0, 0.6, 0, 0.016, 0);
  assert.equal(S.n, 1);
  S.drop('a');
  S.update(1, 0.6, 0, 0.016, 0);
  assert.equal(S.n, 0);
  assert.ok(S.texture.mipmaps.every((m) => m.data.every((v, i) => i % 4 === 3 || v === 0)));
});

// along a street, half a metre for each picture. at: a road's middle line
const line = (name, from, length) => {
  const n = map.names.findIndex((q) => q[1] === name),
    roads = map.roads.filter((r) => r.n === n && r.p.length > 4),
    out = [];
  let p = roads.sort((a, b) => near(a, from) - near(b, from))[0].p;
  if (Math.hypot(p[0] - from[0], p[1] - from[1]) > Math.hypot(p.at(-2) - from[0], p.at(-1) - from[1]))
    p = Array.from({ length: p.length / 2 }, (_, i) => p.slice(p.length - 2 - 2 * i, p.length - 2 * i)).flat();
  let left = 0;
  for (let i = 0; i + 3 < p.length && out.length < length * 2; i += 2) {
    const dx = p[i + 2] - p[i],
      dz = p[i + 3] - p[i + 1],
      l = Math.hypot(dx, dz);
    for (; left < l && out.length < length * 2; left += 0.5)
      out.push([p[i] + (dx * left) / l, p[i + 1] + (dz * left) / l]);
    left -= l;
  }
  return out;
};
const near = (r, [x, z]) => {
  let m = 1e9;
  for (let i = 0; i < r.p.length; i += 2) m = Math.min(m, Math.hypot(r.p[i] - x, r.p[i + 1] - z));
  return m;
};
const DRIVES = [
  ['JM Road', [27.7, -43.7]],
  ['FC Road', [-557.8, -59.4]],
  ['D. D. Thopte Path', [-259, -661]],
];
const light = {};
for (const [name, from] of DRIVES)
  test(`nothing pops along ${name}, half a metre at a time`, () => {
    const way = line(name, from, 60);
    assert.ok(way.length > 60, `${way.length} steps`);
    const S = street(...way[Math.floor(way.length / 2)], 40 + REACH),
      strength = new Map();
    let total = 0,
      most = 0;
    way.forEach(([x, z], step) => {
      S.update(x, G.y(x, z) + 0.6, z, 1 / 60, 3);
      assert.ok(S.n <= S.most);
      const now = new Map();
      for (let i = 0; i < S.used; i++) {
        const q = S.list[i],
          k = q.fade * Math.max(0, 1 - S.least / q.s);
        now.set(`${q.pane} ${S.squares.findIndex((s) => (q.pane ? s.panes : s.glow) === q.L)} ${q.o}`, [k, q.s * k]);
      }
      if (step)
        for (const key of new Set([...now.keys(), ...strength.keys()])) {
          const [a, sa] = strength.get(key) ?? [0, 0],
            [b, sb] = now.get(key) ?? [0, 0];
          // only what matters for the picture: a light far away may come and go as it likes
          if (Math.max(sa, sb) > 1e-3) most = Math.max(most, Math.abs(a - b));
        }
      strength.clear();
      for (const [k, v] of now) strength.set(k, v);
      const small = S.texture.mipmaps[3];
      for (let o = 0; o < small.data.length; o++) if (o % 4 < 3) total += small.data[o] ** 2;
    });
    assert.ok(most < 0.2, `a light changed by ${most.toFixed(2)} at once`);
    light[name] = total / way.length;
  });
test('a lane is darker than the main streets', () => {
  const [jm, fc, lane] = DRIVES.map(([n]) => light[n]);
  assert.ok(lane < fc / 3 && lane < jm, `JM ${jm.toFixed()}, FC ${fc.toFixed()}, lane ${lane.toFixed()}`);
});
test('the light version is smaller and holds fewer', () => {
  const S = street(-557.8, -59.4, REACH, { size: 64, most: 60, near: false });
  S.update(-557.8, G.y(-557.8, -59.4) + 0.6, -59.4, 0.016, 3);
  assert.ok(S.used > 60 && S.n <= 60);
  assert.deepEqual(S.texture.mipmaps.map((m) => m.width), [64, 32, 16, 8, 4, 2, 1]); // prettier-ignore
});
