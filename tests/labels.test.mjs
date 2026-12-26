// Names on the city map never cover each other (#23): src/game/labels.js, and the names that src/game/atlas.js chooses for the real streets, without a screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Room, sides, spread, touch } from '../src/game/labels.js';
import { readMap } from '../tools/area/join.mjs';

globalThis.Path2D ??= class {
  moveTo() {}
  lineTo() {}
  closePath() {}
  rect() {}
  addPath() {}
};
const { StreetMap } = await import('../src/game/streetmap.js'),
  { Atlas } = await import('../src/game/atlas.js'),
  { bounds } = await import('../src/game/streetmap.js');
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
test('a sign that finds its place taken stands beside it, and nowhere when all is full', () => {
  const frame = { x: 200, y: 100, w: 400, h: 200 },
    one = { x: 500, y: 60, w: 100, h: 40 },
    [a, b] = spread([one, one], [], frame);
  assert.deepEqual(a, { x: 350, y: 60 }, 'at the edge, when it wants to be beyond');
  assert.deepEqual(b, { x: 350, y: 106 }, 'below the first one');
  assert.deepEqual(spread([one], [{ x: 200, y: 100, w: 400, h: 200 }], frame), [null]);
  const half = { x: 300, y: 100, w: 200, h: 200 };
  assert.deepEqual(spread([one], [half], frame), [null], 'free only far from its own place');
  const over = { x: 200, y: 65, w: 400, h: 130 };
  assert.deepEqual(
    spread([{ ...one, low: 170 }], [over], frame),
    [{ x: 350, y: 170 }],
    'below its part, when there is no room above',
  );
});
// The city map on a screen: the same numbers that size() and draw() in atlas.js work out
const screen = ([W, H, top, foot], area, s, x, z, pick) => {
  const parts = list.map((a) => ({ a, at: bounds(a.play), mx: (WIDE(a.title, 14) + 26) / 2 + 10, my: 26 + 6 })),
    V = { parts, area, pick, sizes: spots.map((p) => WIDE(p.mr, 14) + 14), w: W, h: foot - top, top, cx: W / 2, cy: (top + foot) / 2 }, // prettier-ignore
    A = streets.area;
  V.zooms = { x: W - 41, y: H / 2, w: 46, h: 205 };
  V.whole = Math.min((V.h - 24) / (A.z1 - A.z0), (W - 24) / (A.x1 - A.x0));
  s ??= Math.min((V.h - 20) / (bounds(area.play).z1 - bounds(area.play).z0), (W - 60) / (bounds(area.play).x1 - bounds(area.play).x0)); // prettier-ignore
  s = Math.max(s, V.whole);
  Object.assign(V, { s, x: x ?? bounds(area.play).x, z: z ?? bounds(area.play).z });
  const wide = s < 0.2,
    g = { font: '12px x', measureText: () => ({ width: 60 }) },
    map = Object.assign(Object.create(Atlas.prototype), { streets, spots, here: list[0], at: { x: 1e6, z: 1e6 } });
  map.V = Object.assign(V, { ink: g });
  for (const p of V.parts) p.on = p.a === V.area ? s <= V.whole * 1.6 : wide || (p.a !== map.here && s < 0.45);
  map.letter(s, wide);
  const X = (v) => V.cx + (v - V.x) * s,
    Y = (v) => V.cy + (v - V.z) * s;
  return { V, map, X, Y, wide, signs: map.signs(X, Y, wide) };
};
const SCREENS = { phone: [900, 415, 56, 345], tablet: [1180, 820, 70, 730], computer: [1920, 1080, 80, 980] };
test('from far away no sign of a part covers another, a name or the zoom buttons, wherever the map is dragged', () => {
  let named = 0;
  for (const [name, size] of Object.entries(SCREENS))
    for (const area of list)
      for (const s of [0, 0.1, 0.14, undefined, 0.199])
        for (const dx of [-900, 0, 900])
          for (const dz of [-600, 0, 600]) {
            const c = bounds(area.play),
              pick = spots.find((p) => p.area === area),
              { V, map, X, Y, wide, signs } = screen(size, area, s, c.x + dx, c.z + dz, pick);
            if (!wide) continue;
            const all = [{ t: 'zoom', b: box(V.zooms.x, V.zooms.y, V.zooms.w, V.zooms.h) }];
            signs.forEach((p, i) => {
              if (p)
                all.push({ t: list[i].id, sign: 1, b: box(p.x, p.y, V.parts[i].mx * 2 - 20, V.parts[i].my * 2 - 12) });
            });
            spots.forEach((p, i) => {
              if (p !== pick && !map.near(i)) return;
              named++;
              all.push({ t: p.mr, b: box(X(p.x) + V.side[i] * (14 + V.sizes[i] / 2), Y(p.z), V.sizes[i], 21) });
            });
            const bad = [];
            all.forEach((a, i) => {
              for (const b of all.slice(i + 1)) if ((a.sign || b.sign) && touch(a.b, b.b)) bad.push(`${a.t} / ${b.t}`);
            });
            assert.deepEqual(bad, [], `${name}, ${area.id} at ${s}, ${dx}, ${dz}`);
            for (const p of signs.filter(Boolean))
              assert.ok(p.x > 0 && p.x < size[0] && p.y > size[2] && p.y < size[3], 'on the screen');
          }
  assert.ok(named > 100, 'and places have names from there');
});
test('the whole city shows the sign of every part, and a part that fills a phone shows the names of its places', () => {
  for (const size of Object.values(SCREENS)) {
    const A = streets.area,
      { signs } = screen(size, list[0], 0, (A.x0 + A.x1) / 2, (A.z0 + A.z1) / 2);
    assert.ok(signs.every(Boolean));
  }
  for (const area of list) {
    const { map, V, wide } = screen(SCREENS.phone, area),
      own = spots.map((p, i) => i).filter((i) => spots[i].area === area);
    if (!wide || V.s <= V.whole * 1.6) continue;
    assert.ok(own.filter((i) => map.near(i)).length > own.length / 2, `${area.id}: most of them`);
  }
});
