// Every street has its own light (src/world/city/mood.js): by its size, by its name, and the same for the drawn lamp and the light on the ground.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { moods, Sight } from '../src/world/city/mood.js';
import { Ground, buildTile, cityLights } from '../src/world/city/tile.js';
const read = (f) => fs.readFileSync(new URL(`../public/${f}`, import.meta.url)),
  areas = JSON.parse(read('areas/index.json')).map((a) => {
    const map = JSON.parse(read(`${a.map}.json`)),
      b = read(`${a.map}.bin`),
      bin = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
      G = new Ground(map, bin),
      from = performance.now(),
      mood = moods(map, G);
    return { id: a.id, map, bin, G, mood, ms: performance.now() - from };
  }),
  all = areas.flatMap((a) => [...a.mood].map(([l, m]) => ({ a, l, m, size: l[5] }))),
  // the colour alone, without how bright it is
  hue = (c) => c.map((v) => (v / Math.max(...c)).toFixed(3)).join(),
  mean = (l) => l.reduce((s, v) => s + v, 0) / l.length,
  far = (p, q) => Math.hypot(p.l[0] - q.l[0], p.l[1] - q.l[1]);

test('one street, one kind of light, also where it runs through two parts of the city', () => {
  const by = new Map();
  for (const { a, m, size } of all) {
    if (size > 2 || !m.level) continue;
    const k = `${size} ${m.street}`,
      s = by.get(k) ?? by.set(k, { hues: new Set(), areas: new Set() }).get(k);
    s.hues.add(hue(m.light) + hue(m.head) + m.haze[0]);
    s.areas.add(a.id);
  }
  for (const [k, s] of by) assert.equal(s.hues.size, 1, k);
  assert.ok([...by.values()].filter((s) => s.areas.size > 1).length >= 3, 'streets that run through two parts');
  // a short piece of a main road that the map calls secondary must not look like another street (Karve Road has one)
  const lamps = (street, size) => all.filter((q) => q.m.street === street && q.size === size).length,
    short = all.filter((q) => q.size === 1 && lamps(q.m.street, 0) > 5 * lamps(q.m.street, 1));
  assert.ok(short.length, 'no such piece to look at');
  for (const { m } of short)
    assert.ok(by.get(`0 ${m.street}`).hues.has(hue(m.light) + hue(m.head) + m.haze[0]), m.street);
  const lanes = [...by].filter(([k]) => k[0] === '2').map(([, s]) => [...s.hues][0]);
  assert.equal(new Set(lanes).size, 3, 'white, yellow and greenish lanes');
});
test('main roads are as bright as ever, secondary roads a little darker, lanes the darkest and most varied', () => {
  const of = (n) => all.filter((q) => q.size === n).map((q) => q.m.level),
    [main, second, lane] = [0, 1, 2].map(of),
    on = lane.filter((v) => v);
  console.log(`  main ${mean(main).toFixed(3)}, secondary ${mean(second).toFixed(3)}, lanes ${mean(lane).toFixed(3)}`);
  for (const a of areas) {
    const l = [...a.mood].filter(([q]) => q[5] === 0).map(([, m]) => m.level);
    assert.ok(mean(l) >= 0.92 && mean(l) < 1.06, `${a.id}: main roads at ${mean(l)}`);
  }
  assert.ok(mean(second) > 0.76 && mean(second) < 0.86, `${mean(second)}`);
  assert.ok(mean(on) > 0.6 && mean(on) < mean(second), `${mean(on)}`);
  assert.ok(Math.max(...on) <= 1.07);
});
test('single lamps are out in lanes only, and never two neighbours', () => {
  const lanes = all.filter((q) => q.size === 2),
    out = all.filter((q) => !q.m.level),
    share = out.length / lanes.length;
  console.log(`  out: ${out.length} of ${lanes.length} lamps in lanes, ${(share * 100).toFixed(1)} %`);
  assert.ok(out.every((q) => q.size === 2));
  assert.ok(share > 0.06 && share < 0.1, `${share}`);
  for (const p of out) for (const q of out) assert.ok(p === q || far(p, q) >= 40, `${p.l} and ${q.l}`);
});
test('the drawn lamp and its light on the ground agree', () => {
  for (const { id, map, bin, G, mood } of areas) {
    const at = (x, z) => `${x.toFixed(3)},${z.toFixed(3)}`,
      lights = new Map(cityLights(map, G).map((l) => [at(l.x, l.z), l]));
    for (const [[x, z, tx, tz, reach, size], m] of mood) {
      const l = lights.get(at(x + tx * (reach + 0.6), z + tz * (reach + 0.6)));
      assert.equal(!!l, m.level > 0, `${id} ${x},${z}`);
      if (!l) continue;
      const k = l.r / m.light[0];
      assert.ok(k > 0.1 && k < 1.0001, `${id} ${x},${z}: ${k}`);
      assert.ok(Math.abs(l.g - m.light[1] * k) + Math.abs(l.b - m.light[2] * k) < 1e-6);
      // what is hand-set stays as it was
      if (size === 3)
        assert.deepEqual(
          m.head.map((v) => +v.toFixed(6)),
          [12, 12.6, 13],
        );
    }
    // in the triangles: as many glowing heads and haze as lamps that shine, and the pole of a dead one stays
    for (const t of map.tiles.filter((t) => t.lamp.some((l) => !mood.get(l).level)).slice(0, 4)) {
      const b = buildTile(map, bin, t, G),
        tone = b.meshes.find((m) => m.mat === 'tone0'),
        haze = b.meshes.find((m) => m.mat === 'haze');
      assert.equal(haze?.p.length ?? 0, t.lamp.filter((l) => mood.get(l).level).length * 36);
      assert.equal(b.collide.filter((c) => c[3] === 'lamp').length, t.lamp.length);
      for (const l of t.lamp) {
        const [x, z, tx, tz, reach, size] = l,
          y = G.y(x, z) + 0.15 + (size >= 2 ? 5.6 : 7.8) - 0.08,
          m = mood.get(l),
          e = [x + tx * (reach + 0.6), y, z + tz * (reach + 0.6)];
        let glow = 0;
        for (let i = 0; i < tone.p.length / 3; i++)
          if (Math.hypot(...e.map((v, k) => tone.p[i * 3 + k] - v)) < 0.385) glow = Math.max(glow, tone.c[i * 4 + 3]);
        const want = m.level ? Math.round((Math.max(...m.head) / 24) * 255) : 0;
        assert.ok(Math.abs(glow - want) <= 1, `${id} ${x},${z}: ${glow} and not ${want}`);
      }
    }
  }
});
test('it is quick, and the same every time', () => {
  for (const a of areas) {
    console.log(`  ${a.id}: ${a.ms.toFixed(0)} ms`);
    const again = moods({ ...a.map }, a.G);
    for (const [l, m] of a.mood) assert.deepEqual(again.get(l), m);
  }
});
test('the picture follows the street, but not a junction that is crossed', () => {
  const s = new Sight();
  let now = s.step(1, 2, 1, 0, 0, 0.1),
    x = 0;
  const drive = (size, metres, v = 10) => {
    for (const to = x + metres; x < to;) now = s.step(now, size, 1, (x += v / 60), 0, 1 / 60);
  };
  assert.equal(now, 0.9);
  drive(0, 20);
  drive(2, 30);
  assert.equal(now, 0.9, 'crossing a main road');
  for (let i = 0; i < 600; i++) now = s.step(now, 0, 1, x, 0, 1 / 60);
  assert.equal(now, 0.9, 'waiting in the junction');
  drive(0, 100);
  assert.equal(now, 1);
  assert.equal(s.jump(1, 0.9), 0.95 * 0.9);
});
