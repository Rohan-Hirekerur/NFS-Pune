// The kinds of trees: which one stands where (src/world/city/species.js), and the shapes that were worked out ahead for the game (tools/build-trees.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  BLOOM,
  FEW,
  FULL,
  KINDS,
  MANY,
  LEAVES,
  ROWS,
  SPOTS,
  kindAt,
  leafAt,
  treeAt,
} from '../src/world/city/species.js';
import { SHAPES, makeTree } from '../src/world/city/tree-shape.js';
import { unpack } from '../src/world/city/tree-file.js';
import { shapes } from '../tools/build-trees.mjs';

const read = (f) => {
    const b = fs.readFileSync(f);
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
  },
  file = read('public/tex/tree_shapes.bin'),
  areas = JSON.parse(fs.readFileSync('public/areas/index.json')),
  trees = areas.flatMap((a) => JSON.parse(fs.readFileSync(`public/${a.map}.json`)).tiles.flatMap((t) => t.tree)).filter((t) => t[2] === 0), // prettier-ignore
  count = (list) => {
    const n = {};
    for (const [x, z, , v] of list) n[kindAt(x, z, v)] = (n[kindAt(x, z, v)] ?? 0) + 1;
    return n;
  };

test('every kind grows in every part of the city, and none takes it over', () => {
  for (const a of areas) {
    const list = JSON.parse(fs.readFileSync(`public/${a.map}.json`)).tiles.flatMap((t) => t.tree.filter((q) => !q[2])),
      n = count(list);
    for (const k in KINDS) {
      assert.ok(n[k] > 20, `${a.id}: ${n[k] ?? 0} of ${k}`);
      assert.ok(n[k] < list.length * 0.4, `${a.id}: ${n[k]} of ${list.length} are ${k}`);
    }
  }
});
test('FC Road and JM Road keep their rain trees, and every row is mostly what it is said to be', () => {
  const near = (line, x, z) => {
    for (let i = 2; i < line.length; i += 2) {
      const [ax, az, bx, bz] = line.slice(i - 2, i + 2),
        u = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
      if (Math.hypot(x - ax - (bx - ax) * u, z - az - (bz - az) * u) < 22) return true;
    }
    return false;
  };
  for (const { name, kinds, line } of ROWS) {
    const own = trees.filter(([x, z]) => near(line, x, z)),
      n = count(own),
      [first] = Object.entries(kinds).sort((a, b) => b[1] - a[1])[0];
    assert.ok(own.length > 3, `${name} has ${own.length} trees: is its line right?`);
    if (own.length < 12) continue;
    assert.equal(Object.entries(n).sort((a, b) => b[1] - a[1])[0][0], first, `${name}: ${JSON.stringify(n)}`);
    if (/^(FC|JM) Road$/.test(name)) assert.ok(n.rain > own.length * 0.85, `${name}: ${JSON.stringify(n)}`);
  }
});
test('old trees stand where they are said to', () => {
  for (const s of SPOTS) {
    const own = trees.filter(([x, z]) => Math.hypot(x - s.x, z - s.z) < s.r);
    for (const [x, z, , v] of own) assert.ok(s.kinds[kindAt(x, z, v)], `${s.name}: ${kindAt(x, z, v)}`);
  }
});
test('away from the rows neighbours are often the same, but not always', () => {
  let same = 0,
    all = 0;
  for (let i = 0; i < 4000; i++) {
    const x = 5000 + (i % 80) * 40,
      z = 5000 + Math.floor(i / 80) * 40;
    all++;
    if (kindAt(x, z, 0.3) === kindAt(x + 14, z, 0.71)) same++;
  }
  assert.ok(same / all > 0.45 && same / all < 0.8, `${same} of ${all}`);
});
test('a tree is the same every time, however its place is rounded', () => {
  for (const [x, z, , v] of trees.slice(0, 400)) {
    assert.deepEqual(treeAt(x, z, v), treeAt(x + 0.003, z - 0.003, v));
    const t = treeAt(x, z, v);
    assert.ok(SHAPES[t.shape] && t.size > 0.7 && t.size < 1.6 && t.high > 0.6 && t.high < 1.8, JSON.stringify(t));
  }
});
test('most gulmohars have a few flowers, some are in full flower, and only two kinds flower at all', () => {
  const seen = {};
  for (const [x, z, , v] of trees) {
    const { kind, flowers } = treeAt(x, z, v),
      n = (seen[kind] ??= { all: 0, [FEW]: 0, [FULL]: 0, 0: 0 });
    n.all++;
    n[flowers]++;
  }
  for (const [kind, n] of Object.entries(seen)) if (!KINDS[kind].bloom) assert.equal(n[0], n.all, kind);
  const { all, [FEW]: few, [FULL]: full } = seen.gulmohar;
  assert.ok(
    few / all > 0.55 && few / all < 0.75 && full / all > 0.07 && full / all < 0.18,
    `${few} and ${full} of ${all}`,
  );
});
test('every kind has its shape and its own place on the sheet of leaves', () => {
  const at = new Set();
  for (let i = 0; i < LEAVES; i++) {
    const [u, v, s] = leafAt(i);
    assert.ok(u >= 0 && v >= 0 && u + s <= 1 && v + s <= 1);
    // in sixteenths, the size of the smallest
    for (let a = u * 4; a < (u + s) * 4; a++) for (let b = v * 4; b < (v + s) * 4; b++) at.add(`${a},${b}`);
  }
  assert.equal(at.size, LEAVES - 1 + 4, 'two kinds share a place');
  for (const [plain, flowers] of [
    [KINDS.gulmohar.leaf, 9],
    [KINDS.copperpod.leaf, 10],
  ])
    assert.deepEqual([leafAt(plain)[0] + BLOOM[0], leafAt(plain)[1] + BLOOM[1]], leafAt(flowers).slice(0, 2));
  const [u, v] = leafAt(KINDS.gulmohar.leaf);
  assert.deepEqual([u + MANY[0], v + MANY[1]], leafAt(12).slice(0, 2));
  for (const [k, { bloom }] of Object.entries(KINDS))
    assert.ok(k === 'gulmohar' || !bloom?.[1], `${k} has no picture in full flower`);
  for (const [k, q] of Object.entries(KINDS)) {
    assert.ok(q.shapes.every((s) => SHAPES[s]) && q.leaf < LEAVES && q.bark < 4, k);
  }
});
test('the stored shapes are those of the code (if not: node tools/build-trees.mjs)', () => {
  const now = shapes(),
    old = unpack(file);
  assert.deepEqual(Object.keys(old), Object.keys(now));
  for (const k in now)
    for (const [a, off] of [
      ['position', 0.002],
      ['normal', 0.02],
      ['gaps', 0.02],
      ['shade', 0.002],
    ]) {
      if (!now[k][a]) continue;
      assert.equal(old[k][a].length, now[k][a].length, `${k}: ${a}`);
      let most = 0;
      for (let i = 0; i < old[k][a].length; i++) most = Math.max(most, Math.abs(old[k][a][i] - now[k][a][i]));
      assert.ok(most < off, `${k}: ${a} is off by ${most}`);
    }
});
test('the triangles and uv that the file leaves out come back as they were', () => {
  const all = unpack(file),
    thin = unpack(file, true);
  SHAPES.forEach((_, i) => {
    const t = makeTree(i);
    for (const k of ['wood', 'leaf', 'far']) {
      const g = t[k];
      assert.deepEqual([...all[k + i].index], [...g.index.array], `${k}${i}`);
      const uv = g.attributes.uv.array;
      assert.ok(
        all[k + i].uv.every((v, j) => Math.abs(v - uv[j]) < 1e-6),
        `${k}${i}: uv`,
      );
      assert.ok(thin[k + i].index.every((v) => v < thin[k + i].position.length / 3));
    }
    assert.equal(thin[`far${i}`].index.length, all[`far${i}`].index.length);
    assert.ok(thin[`wood${i}`].index.length <= all[`wood${i}`].index.length);
  });
  const sum = (m, k) => SHAPES.reduce((n, _, i) => n + m[k + i].index.length / 3, 0) / SHAPES.length;
  assert.ok(sum(thin, 'wood') < 0.3 * sum(all, 'wood') && sum(all, 'wood') < 4800, 'no more branches than before');
});
