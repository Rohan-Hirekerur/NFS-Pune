// Names on the city map never cover each other (#23): src/game/labels.js, and the names that src/game/atlas.js chooses for the real streets, without a screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Room, sides, touch } from '../src/game/labels.js';
import { readMap } from '../tools/area/join.mjs';

globalThis.Path2D ??= class {
  moveTo() {}
  lineTo() {}
  closePath() {}
  rect() {}
  addPath() {}
};
const { StreetMap } = await import('../src/game/streetmap.js'),
  { Atlas } = await import('../src/game/atlas.js');
const list = JSON.parse(fs.readFileSync(new URL('../public/areas/index.json', import.meta.url))),
  streets = new StreetMap(list);
for (const a of list) streets.open(a, readMap(a).json);
const spots = list.flatMap((a) => a.places.map((p) => ({ ...p, area: a }))),
  WIDE = (t, size) => [...t].filter((c) => !/\p{M}/u.test(c)).length * size * 0.56; // about as wide as the real letters
const letter = (s, area, pick = null) => {
  const g = {
      font: '12px x',
      measureText(t) {
        return { width: WIDE(t, Number(/([\d.]+)px/.exec(this.font)[1])) };
      },
    },
    V = { ink: g, parts: [], area, pick, sizes: spots.map((p) => WIDE(p.mr, 14) + 14) },
    words = Atlas.prototype.letter.call({ V, streets, spots, at: { x: 1e6, z: 1e6 } }, s, false);
  return { V, words };
};
const box = (x, y, w, h, a = 0) => {
  const c = Math.cos(a),
    n = Math.sin(a);
  return { x, y, c, s: n, w: w / 2, h: h / 2, X: (Math.abs(c) * w + Math.abs(n) * h) / 2, Y: (Math.abs(n) * w + Math.abs(c) * h) / 2 }; // prettier-ignore
};

test('two turned boxes touch only where they really do', () => {
  assert.ok(touch(box(0, 0, 100, 10), box(40, 5, 100, 10)));
  assert.ok(!touch(box(0, 0, 100, 10), box(0, 11, 100, 10)));
  assert.ok(touch(box(0, 0, 100, 10), box(0, 40, 100, 10, Math.PI / 2)), 'a cross');
  assert.ok(!touch(box(0, 0, 100, 10, Math.PI / 4), box(30, -30, 100, 10, Math.PI / 4)), 'side by side on a slant');
  assert.ok(!touch(box(0, 0, 100, 10, Math.PI / 4), box(45, -15, 20, 10)), 'in the corner of a slanted one');
});
test('a name stands on the other side when there is no room, and waits when both are taken', () => {
  const r = sides(new Room(), [
    { x: 0, y: 0, w: 80 },
    { x: -4, y: 12, w: 80 }, // its right side is taken by the first
    { x: -4, y: 2, w: 80 }, // both sides are taken
    { x: -4, y: -4, w: 80, must: true },
  ]);
  assert.deepEqual(r, [1, -1, 0, 1]);
  const icons = new Room();
  icons.hold(50, 0, 20, 20);
  assert.deepEqual(sides(new Room(), [{ x: 0, y: 0, w: 80 }], icons), [-1], 'it does not cover an icon without need');
});
test('no name on the city map covers another, at any zoom', () => {
  for (const area of list)
    for (const s of [0.2, 0.28, 0.35, 0.5, 0.75, 1, 1.6, 2.5]) {
      const { V, words } = letter(s, area),
        all = words.map((n) => {
          const size = Number(/([\d.]+)px/.exec(n.font)[1]);
          return { t: n.t, b: box(n.x * s, n.z * s, WIDE(n.t, size), size, n.a) };
        });
      spots.forEach((p, i) => {
        if (V.side[i])
          all.push({ t: p.mr, b: box(p.x * s + V.side[i] * (14 + V.sizes[i] / 2), p.z * s, V.sizes[i], 21) });
      });
      const bad = [];
      all.forEach((a, i) => {
        for (const b of all.slice(i + 1)) if (touch(a.b, b.b)) bad.push(`${a.t} / ${b.t}`);
      });
      assert.deepEqual(bad, [], `${area.id} at ${s}`);
      assert.ok(words.length > 10, `only ${words.length} names at ${s}`);
    }
});
test('the chosen place is always named', () => {
  for (const s of [0.1, 0.35, 1]) spots.forEach((p, i) => assert.ok(letter(s, p.area, p).V.side[i], `${p.mr} at ${s}`));
});
