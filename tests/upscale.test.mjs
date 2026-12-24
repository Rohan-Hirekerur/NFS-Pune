// The city can be drawn smaller than the screen and made larger afterwards (src/render/upscale.js). A night picture is hard on that: small lamps, thin wires and letters on black.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.self ??= globalThis;
const { enlarged } = await import('../src/render/upscale.js');

const LEVEL = 1 / 255,
  picture = (w, h, colour) => {
    const p = { w, h, d: new Float32Array(w * h * 3) };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) p.d.set(colour(x, y), (y * w + x) * 3);
    return p;
  },
  // what a browser does with a picture that is too small
  stretched = (p, W, H) =>
    picture(W, H, (X, Y) => {
      const u = ((X + 0.5) / W) * p.w - 0.5,
        v = ((Y + 0.5) / H) * p.h - 0.5,
        i = Math.floor(u),
        j = Math.floor(v),
        at = (x, y, c) => p.d[(Math.min(p.h - 1, Math.max(0, y)) * p.w + Math.min(p.w - 1, Math.max(0, x))) * 3 + c],
        row = (y, c) => at(i, y, c) * (1 - u + i) + at(i + 1, y, c) * (u - i);
      return [0, 1, 2].map((c) => row(j, c) * (1 - v + j) + row(j + 1, c) * (v - j));
    }),
  // a lamp on black, 1.6 pixels wide, with smoothed edges, whose middle lies at x, y
  lamp = (x, y, size = 1.6) => {
    const over = (i, m) => Math.max(0, Math.min(i + 1, m + size / 2) - Math.max(i, m - size / 2));
    return picture(20, 20, (i, j) => Array(3).fill(0.02 + 0.98 * over(i, x) * over(j, y)));
  },
  light = (p) => p.d.reduce((s, v) => s + v - 0.02, 0) / (p.w * p.h),
  SIZES = [28, 36, 45]; // 20 pixels become as many: 72 %, 55 % and 44 % of the screen along each side

test('an even area stays even, and a soft slope stays as it is', () => {
  for (const S of SIZES) {
    const even = enlarged(
      picture(20, 20, () => [0.4, 0.2, 0.1]),
      S,
      S,
    );
    for (let i = 0; i < even.d.length; i++) assert.ok(Math.abs(even.d[i] - [0.4, 0.2, 0.1][i % 3]) < 1e-6);
    const slope = picture(20, 20, (x, y) => Array(3).fill(0.3 + (x + y) * 2 * LEVEL)),
      a = enlarged(slope, S, S),
      b = stretched(slope, S, S);
    assert.ok(a.d.every((v, i) => Math.abs(v - b.d[i]) < 1e-6));
  }
});
test('no rims: white letters on black never get darker or brighter than what lies around, coloured ones by 17 levels at most', () => {
  const strokes = (ink, paper) => picture(20, 20, (x, y) => (x % 5 < 2 || y === 9 ? ink : paper)),
    beyond = (p, S) => {
      const q = enlarged(p, S, S);
      let most = 0;
      for (let y = 0; y < S; y++)
        for (let x = 0; x < S; x++)
          for (let c = 0; c < 3; c++) {
            const i = Math.floor(((x + 0.5) / S) * 20 - 0.5),
              j = Math.floor(((y + 0.5) / S) * 20 - 0.5),
              near = [0, 1, 2, 3].map(
                (k) =>
                  p.d[(Math.min(19, Math.max(0, j + (k >> 1))) * 20 + Math.min(19, Math.max(0, i + (k & 1)))) * 3 + c],
              ),
              v = q.d[(y * S + x) * 3 + c];
            most = Math.max(most, v - Math.max(...near), Math.min(...near) - v);
          }
      return most;
    };
  for (const S of SIZES) {
    assert.ok(beyond(strokes([0.95, 0.95, 0.95], [0.03, 0.03, 0.03]), S) < 1e-6);
    assert.ok(beyond(strokes([0.03, 0.03, 0.03], [0.95, 0.95, 0.95]), S) < 1e-6);
    assert.ok(beyond(strokes([0.9, 0.5, 0.1], [0.05, 0.1, 0.4]), S) <= 17 * LEVEL);
  }
});
test('edges become steeper than the browser makes them', () => {
  const p = picture(20, 20, (x) => Array(3).fill(x < 10 ? 0.05 : 0.8)),
    steep = (q) => {
      let s = 0;
      for (let x = 1; x < q.w; x++) s += (q.d[(20 * q.w + x) * 3 + 1] - q.d[(20 * q.w + x - 1) * 3 + 1]) ** 2;
      return s;
    };
  for (const S of SIZES) assert.ok(steep(enlarged(p, S, S)) > 1.15 * steep(stretched(p, S, S)));
});
test('a small lamp keeps its light, and does not pulse while it moves', () => {
  for (const S of SIZES) {
    const sums = [],
      plain = [];
    for (let k = 0; k < 8; k++) {
      const l = lamp(10 + k / 4, 10.3 + k / 8);
      sums.push(light(enlarged(l, S, S)) / light(l));
      plain.push(light(stretched(l, S, S)) / light(l));
    }
    const swing = (a) => Math.max(...a) - Math.min(...a);
    assert.ok(sums.every((v) => v > 0.85 && v < 1.15));
    assert.ok(swing(sums) < swing(plain) + 0.12);
  }
});
test('a small lamp does not crawl more than without sharpening', () => {
  // moved by one pixel of the screen at a time, and moved back: what still changes is made by the enlarging
  const crawl = (how, S, size) => {
    const N = 6,
      seen = Array.from({ length: N }, (_, k) => how(lamp(8.3 + (k * 20) / S, 9.1, size), S, S));
    let all = 0;
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S - N; x++) {
        const v = seen.map((q, k) => q.d[(y * S + x + k) * 3 + 1]),
          mean = v.reduce((a, b) => a + b) / N;
        all += Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / N);
      }
    return all;
  };
  // with the strength of the original it is up to 1.18
  for (const S of SIZES)
    for (const size of [1, 1.6, 2.5]) assert.ok(crawl(enlarged, S, size) < 0.97 * crawl(stretched, S, size));
});
