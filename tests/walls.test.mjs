// What the houses are made of (src/world/city/walls.js): every kind of wall stands somewhere, most are painted, neighbours differ, and it is the same on every load.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { KINDS, LAYERS, SIZE, wallsOf } from '../src/world/city/walls.js';
import { rng } from '../src/world/geo-core.js';
const names = Object.keys(KINDS),
  seeds = Array.from({ length: 256 }, (_, k) => k / 255), // a house keeps its number in one byte
  { tiles } = JSON.parse(fs.readFileSync(new URL('../public/map/pune.json', import.meta.url))),
  // the same row of random numbers as `building` in src/world/city/tile.js
  houses = tiles
    .flatMap((t) => t.b ?? [])
    .map((b) => {
      const r = rng(b.id + 7),
        tone = Math.floor(r() * 14),
        seed = Math.round(r() * 255) / 255,
        glass = b.lv >= 4 && b.f?.some((f) => f[6] === 0) && r() < 0.35,
        wada = !glass && b.lv <= 3 && r() < 0.16,
        mid = [0, 1].map((k) => (b.p.reduce((a, v, i) => a + (i % 2 === k ? v : 0), 0) * 2) / b.p.length);
      return { tone, mid, style: glass ? 1 : wada ? 2 : 0, ...wallsOf(seed, glass ? 1 : wada ? 2 : 0) };
    });

test('every house gets a wall that exists, and the shader finds the same one', () => {
  for (const style of [0, 1, 2, 3, 4, 5]) {
    const places = seeds.map((s) => Math.floor(s * 31.99 + 0.002));
    assert.deepEqual(
      [...new Set(places)],
      Array.from({ length: 32 }, (_, i) => i),
    );
    for (const s of seeds) {
      const w = wallsOf(s, style);
      assert.ok(KINDS[w.up] && KINDS[w.low], `${w.up} / ${w.low}`);
      assert.ok(w.high >= 0 && w.high < 4);
      // the graphics chip counts with fewer digits, and a little less or more must not make another house of it
      for (const off of [-1e-5, 1e-5])
        assert.equal(Math.floor((s + off) * 31.99 + 0.002), Math.floor(s * 31.99 + 0.002));
    }
  }
});
test('the pictures hold a square for every surface, and every surface is used', () => {
  assert.deepEqual([...new Set(names.map((k) => KINDS[k].on))].sort(), [...LAYERS].sort());
  for (const [file, more] of [
    ['look', 0],
    ['form', 1],
  ]) {
    // prettier-ignore
    const b = fs.readFileSync(new URL(`../public/tex/wall_${file}.jpg`, import.meta.url));
    let o = 2;
    while (![0xc0, 0xc2].includes(b[o + 1])) o += 2 + b.readUInt16BE(o + 2);
    assert.deepEqual([b.readUInt16BE(o + 7), b.readUInt16BE(o + 5)], [SIZE, SIZE * (LAYERS.length + more)], file);
  }
});
test('in Deccan every kind of wall stands somewhere, and most walls are painted', () => {
  assert.ok(houses.length > 500, `${houses.length} houses`);
  const share = (f) => houses.filter(f).length / houses.length;
  for (const k of names) assert.ok(share((h) => h.up === k || h.low === k) > 0, k);
  const painted = share((h) => KINDS[h.up].paint > 0.6);
  assert.ok(painted > 0.7 && painted < 0.92, `${painted} painted`);
});
test('a wada stands on basalt', () => {
  const wadas = houses.filter((h) => h.style === 2);
  assert.ok(wadas.length > 50);
  for (const w of wadas) assert.equal(w.low, 'basalt');
});
test('neighbours differ', () => {
  let same = 0,
    twins = 0,
    pairs = 0;
  for (const h of houses) {
    const next = houses
      .filter((q) => q !== h)
      .map((q) => [Math.hypot(q.mid[0] - h.mid[0], q.mid[1] - h.mid[1]), q])
      .sort((a, b) => a[0] - b[0])[0];
    if (next[0] > 40) continue;
    pairs++;
    if (next[1].up === h.up && next[1].low === h.low) same++;
    if (next[1].up === h.up && next[1].low === h.low && next[1].tone === h.tone) twins++;
  }
  assert.ok(pairs > 500, `${pairs} pairs looked at`);
  assert.ok(same / pairs < 0.2, `${same} of ${pairs} have the same wall`);
  assert.ok(twins / pairs < 0.03, `${twins} of ${pairs} have the same wall in the same colour`);
});
