// The streaks that lights draw on a wet road (src/render/streaks.js), and where those lights are found.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.self ??= globalThis;
globalThis.location ??= new URL('http://localhost/');
globalThis.matchMedia ??= () => ({ matches: false });
globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const { emitters, E, CAP } = await import('../src/world/city/emitters.js'),
  { lampsOf } = await import('../src/render/streaks.js');
// A flat strip facing east, from (0, y, 0) to (0, y + h, length), in two triangles. glow: its fourth colour number, 0 to 255
const strip = (length, h, glow, y = 4) => ({
  mat: 'tone0',
  p: Float32Array.from([0, y, 0, 0, y + h, 0, 0, y + h, length, 0, y, length]),
  i: Uint16Array.from([0, 1, 2, 0, 2, 3]),
  c: Uint8Array.from([0, 1, 2, 3].flatMap(() => [255, 200, 120, glow])),
});
const lights = (m) => {
    const a = emitters([m]);
    return Array.from({ length: a.length / E }, (_, i) => a.subarray(i * E, i * E + E));
  },
  sum = (l, k) => l.reduce((s, q) => s + q[k], 0),
  near = (a, b, d = 0.01) => assert.ok(Math.abs(a - b) < d, `${a} is not ${b}`);

test('a lamp is found where it is, with its size', () => {
  const [l, more] = lights(strip(0.6, 0.1, 255));
  assert.equal(more, undefined);
  near(l[1], 4.05);
  near(l[2], 0.3);
  near(l[9], 0.06, 1e-4);
  near(Math.hypot(l[6], l[7], l[8]), 0.06, 1e-4);
  assert.ok(l[10] > l[11] && l[11] > l[12], 'warm');
  assert.ok(l[10] + CAP > 23.9 && l[10] + CAP < 24.1, 'mirror and streak together are as bright as the lamp');
});
test('a neon tube becomes one line, and a long one several short ones', () => {
  const l = lights(strip(2, 0.05, 255));
  assert.equal(l.length, 1);
  near(Math.abs(l[0][5] - l[0][2]), 2);
  const long = lights(strip(15, 0.05, 255));
  assert.equal(long.length, 3);
  near(sum(long, 9), 0.75, 1e-3);
});
test('dim and dark things draw no streaks', () => {
  assert.equal(lights(strip(1, 1, 0)).length, 0);
  assert.equal(lights(strip(1, 1, 8)).length, 0);
  assert.equal(emitters([{ ...strip(1, 1, 255), mat: 'wall' }]).length, 0);
});

test('the two tail lamps of a car are kept apart', () => {
  const at = (z) => [
      [-2, 0.7, z - 0.15],
      [-2, 0.9, z - 0.15],
      [-2, 0.9, z + 0.15],
    ],
    v = [...at(-0.6), ...at(0.6), [0, 1, 0], [0, 2, 0], [0, 1, 1]],
    pos = { getX: (i) => v[i][0], getY: (i) => v[i][1], getZ: (i) => v[i][2] };
  const l = lampsOf(pos, { count: 9, getX: (i) => i }, (i) => (i < 6 ? 1 : 0));
  assert.equal(l.length, 2);
  near(l[0].z0, -0.75);
  near(l[1].z1, 0.75);
  for (const q of l) {
    assert.equal(q.dir, -1);
    near(q.x, -2);
    near(q.area, 0.03, 1e-4);
  }
});
