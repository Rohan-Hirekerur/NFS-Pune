// The file with the light that was worked out beforehand (src/world/city/light-file.js): small, quick to read, and what comes out is what went in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GRID, TILE } from '../src/world/city/grid.js';
const { pack, levels, LightFile, SOFT, SHADE, AIR, LAYERS } = await import('../src/world/city/light-file.js');

// A square like the baked ones: a blue sky that gets slowly darker, shops that light the pavement, a lamp every 30 m, trees and houses that shade it
function city(i, j) {
  let seed = (i * 73856093) ^ (j * 19349663);
  const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) >>> 8) / 0x7fffff,
    list = (n, f) => Array.from({ length: n }, f),
    shops = list(14, () => ({ x: rnd() * TILE, z: 40 + rnd() * 6, c: [0.4 + rnd(), rnd(), rnd() * 0.8] })),
    trees = list(16, () => ({ x: rnd() * TILE, z: rnd() * TILE, r: 2 + rnd() * 5 })),
    houses = list(8, () => ({ x: rnd() * 110, z: rnd() * 110, w: 8 + rnd() * 14, d: 8 + rnd() * 14 })),
    inside = (x, z) => houses.some((h) => x > h.x && z > h.z && x < h.x + h.w && z < h.z + h.d),
    byte = (v) => Math.min(255, Math.round(Math.sqrt(Math.max(0, v) / 12) * 255)),
    light = (x, z, up) =>
      [0.08, 0.09, 0.13].map((sky, k) =>
        shops.reduce(
          (s, l) => s + (l.c[k] * 6) / ((x - l.x) ** 2 + (z - l.z) ** 2 + 6 + up * up),
          sky * (0.6 + 0.4 * Math.cos(x / 40 + i) * Math.sin(z / 50 + j)) + rnd() * 0.004,
        ),
      ),
    shadow = (x, z, soft) =>
      Math.min(1, ...trees.map((t) => Math.max(0.05, (Math.hypot(x - t.x, z - t.z) - t.r) / soft + 0.5))),
    soft = new Uint8Array(SOFT * SOFT * 3),
    shade = new Uint8Array(SHADE * SHADE),
    air = new Uint8Array(AIR * AIR * 4 * LAYERS);
  for (let o = 0; o < SOFT * SOFT; o++) soft.set(light(o % SOFT, Math.floor(o / SOFT), 0).map(byte), o * 3);
  for (let o = 0; o < SHADE * SHADE; o++)
    shade[o] = Math.round(shadow((o % SHADE) / 2, Math.floor(o / SHADE) / 2, 1) * 255);
  for (let l = 0; l < LAYERS; l++)
    for (let o = 0; o < AIR * AIR; o++) {
      const x = (o % AIR) * 2,
        z = Math.floor(o / AIR) * 2;
      air.set([...light(x, z, 1 + l * 4).map(byte), Math.round(shadow(x, z, 3 + l) * 255)], (l * AIR * AIR + o) * 4);
    }
  return { i, j, soft, shade, air, inside };
}
const squares = [city(3, 6), city(4, 6), city(-25, 19)],
  file = pack(squares, { stamp: 'deccan 1234' }),
  light = new LightFile(file);
// how far off: on average (the root of the squares) and at worst
const off = (a, b, use = () => true) => {
  let s = 0,
    n = 0,
    worst = 0;
  assert.equal(a.length, b.length);
  for (let k = 0; k < a.length; k++) {
    if (!use(k)) continue;
    const d = Math.abs(a[k] - b[k]);
    s += d * d;
    n++;
    worst = Math.max(worst, d);
  }
  return [Math.sqrt(s / n), worst];
};
const alike = (a, b, [mean, worst], use) => {
  const [m, w] = off(a, b, use);
  assert.ok(m < mean && w <= worst, `off by ${m.toFixed(2)} on average and ${w} at worst`);
};
const colour = (k) => k % 4 < 3,
  share = (k) => k % 4 === 3;

test('what goes in comes out, within what nobody can see', () => {
  for (const s of squares) {
    const o = light.square(s.i, s.j);
    assert.deepEqual([o.i, o.j], [s.i, s.j]);
    alike(o.soft, s.soft, [1, 8]);
    alike(o.shade, s.shade, [5, 50]);
    alike(o.air, s.air, [1.5, 14], colour);
    alike(o.air, s.air, [7, 60], share);
  }
});
test('extremes survive: all dark, all bright, and single dots', () => {
  const flat = (i, v, w) => ({
      i,
      j: 0,
      soft: new Uint8Array(SOFT * SOFT * 3).fill(v),
      shade: new Uint8Array(SHADE * SHADE).fill(w),
      air: Uint8Array.from({ length: AIR * AIR * 4 * LAYERS }, (_, k) => (k % 4 < 3 ? v : w)),
    }),
    dots = flat(2, 0, 255);
  for (let k = 0; k < SHADE; k += 5) dots.shade[k * SHADE + k] = 0;
  for (let k = 0; k < SOFT; k += 7) dots.soft.fill(255, (k * SOFT + k) * 3, (k * SOFT + k) * 3 + 3);
  const all = [flat(0, 0, 0), flat(1, 255, 255), dots],
    f = new LightFile(pack(all));
  for (const s of all.slice(0, 2)) {
    const o = f.square(s.i, 0);
    for (const k of ['soft', 'shade', 'air']) alike(o[k], s[k], [1, 1]);
  }
  const o = f.square(2, 0);
  assert.ok(o.shade[5 * SHADE + 5] < 60 && o.soft[(7 * SOFT + 7) * 3] > 235, 'a dot is still one');
});
test('a square can be read alone, in any order, and one that is not there is null', () => {
  const alone = new LightFile(file).square(-25, 19);
  light.square(3, 6);
  assert.deepEqual(light.square(-25, 19), alone);
  assert.equal(light.square(0, 0), null);
  assert.ok(light.has(4, 6) && !light.has(6, 4));
  assert.equal(light.stamp, 'deccan 1234');
  // also from the middle of a larger piece of memory, as in the one-file version
  const larger = new Uint8Array(file.length + 9);
  larger.set(file, 5);
  assert.deepEqual(new LightFile(larger.subarray(5, 5 + file.length)).square(-25, 19), alone);
});
test('what is inside the houses is left out, and nothing else suffers', () => {
  const at = (x, z) => squares.find((s) => x >= GRID.x0 + s.i * TILE && x < GRID.x0 + (s.i + 1) * TILE && z >= GRID.z0 + s.j * TILE && z < GRID.z0 + (s.j + 1) * TILE), // prettier-ignore
    hidden = (x, z) => {
      const s = at(x, z);
      return !!s?.inside(x - GRID.x0 - s.i * TILE, z - GRID.z0 - s.j * TILE);
    },
    // is a dot of the shade in a house, and so many metres from its walls?
    indoors = (s, k, deep = 0) => {
      const x = ((k % SHADE) + 0.5) / 2,
        z = (Math.floor(k / SHADE) + 0.5) / 2;
      return [-deep, deep].every((d) => s.inside(x + d, z + d) && s.inside(x + d, z - d));
    },
    // in there, somebody has scribbled
    messy = squares.map((s) => ({
      ...s,
      shade: s.shade.map((v, k) => (indoors(s, k, 1) ? (Math.imul(k, 0x9e3779b1) >>> 13) & 255 : v)),
    })),
    small = pack(messy, { hidden }).length,
    whole = pack(messy).length;
  assert.ok(small < file.length * 1.02, `${small} bytes, without the scribbles ${file.length}, with them ${whole}`);
  assert.ok(whole > file.length * 1.2, 'they do cost something when nobody says that they are hidden');
  const f = new LightFile(pack(messy, { hidden }));
  for (const s of squares) alike(f.square(s.i, s.j).shade, s.shade, [5, 50], (k) => !indoors(s, k));
});
test('some squares are replaced and the others stay byte for byte', () => {
  const kept = new LightFile(file),
    bytes = kept.squares.get('3,6').bytes.slice();
  kept.squares.delete('4,6');
  const f = new LightFile(pack([city(4, 6), city(9, 9)], { kept, stamp: 'new' }));
  assert.deepEqual([...f.squares.keys()].sort(), ['-25,19', '3,6', '4,6', '9,9']);
  assert.deepEqual(f.squares.get('3,6').bytes, bytes);
  for (const [i, j] of [[3, 6], [4, 6], [-25, 19]]) assert.deepEqual(f.square(i, j), light.square(i, j)); // prettier-ignore
  alike(f.square(9, 9).soft, city(9, 9).soft, [1, 8]);
});
test('a damaged or foreign file says so', () => {
  const changed = (k, v) => {
    const b = file.slice();
    b[k] = v ?? b[k] ^ 1;
    return b;
  };
  assert.throws(() => new LightFile(new Uint8Array(3)), /not a file with light/);
  assert.throws(
    () => new LightFile(new TextEncoder().encode('<!doctype html><title>404</title>')),
    /not a file with light/,
  );
  assert.throws(() => new LightFile(changed(4, 99)), /written in version 99, but the game reads version 1/);
  assert.throws(() => new LightFile(changed(12, 0)), /damaged at its beginning/);
  const odds = file.length - light.squares.values().reduce((n, q) => n + q.bytes.length, 0) - 1;
  assert.throws(() => new LightFile(changed(odds)), /damaged at its beginning/);
  assert.throws(() => new LightFile(file.subarray(0, file.length - 100)), /damaged: it has \d+ bytes instead of \d+/);
  const f = new LightFile(changed(file.length - 100));
  assert.ok(f.square(3, 6), 'the others can still be read');
  assert.throws(() => f.square(-25, 19), /light of square -25,19 is damaged/);
});
// Real squares take about 14,000 bytes; this one is simpler
test('a square takes little room and little time', () => {
  const each = file.length / squares.length;
  assert.ok(each < 8000, `${Math.round(each)} bytes for each square`);
  let best = 1e9;
  for (let k = 0; k < 40; k++) {
    const t = performance.now();
    levels(light.square(4, 6));
    best = Math.min(best, performance.now() - t);
  }
  // About 14 ms at the 0.9 GHz that the laptop fell to on a hot night with six jobs at once, and so 4 ms when it is cool. The limit only finds what is far slower
  assert.ok(best < 40, `${best.toFixed(1)} ms to read a square and make its smaller copies`);
});
test('the smaller copies are even: no brighter, no darker, no edges', () => {
  const s = light.square(3, 6),
    l = levels(s);
  assert.deepEqual(l.map((a) => Math.sqrt(a.length / 4)), [256, 128, 64, 32, 16]); // prettier-ignore
  const mean = (a, k, c) => {
    let t = 0;
    for (let o = k; o < a.length; o += c) t += a[o];
    return (t * c) / a.length;
  };
  for (const a of l) {
    for (let k = 0; k < 3; k++)
      assert.ok(Math.abs(mean(a, k, 4) - mean(s.soft, k, 3)) < 0.3, `colour ${k} of ${a.length / 4} dots`);
    assert.ok(Math.abs(mean(a, 3, 4) - mean(s.shade, 0, 1)) < 0.5);
  }
  for (let o = 0; o < SHADE * SHADE; o += 97) assert.equal(l[0][o * 4 + 3], s.shade[o]);
  // between two dots lies what is between them
  const ramp = {
      shade: new Uint8Array(SHADE * SHADE).fill(200),
      soft: Uint8Array.from({ length: SOFT * SOFT * 3 }, (_, k) => Math.floor(k / 3) % SOFT),
    },
    [big, half] = levels(ramp);
  for (let c = 1; c < 255; c++) {
    let t = 0;
    for (let r = 0; r < 256; r++) t += big[(r * 256 + c) * 4];
    assert.ok(Math.abs(t / 256 - (c - 0.5) / 2) < 0.26, `column ${c}`);
  }
  for (let c = 1; c < 127; c++) assert.ok(Math.abs(half[(9 * 128 + c) * 4] - c) <= 1);
});
