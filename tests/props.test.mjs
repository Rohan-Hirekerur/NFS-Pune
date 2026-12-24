// Parked scooters, stalls and everything else that stands about (src/world/props.js): which of them are drawn
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const THREE = await import('three/webgpu'),
  { Props } = await import('../src/world/props.js');
const read = (f) => {
    const b = fs.readFileSync(f);
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
  },
  props = new Props(
    JSON.parse(fs.readFileSync('public/props/props.json')),
    read('public/props/props.bin'),
    new THREE.DataArrayTexture(),
  ),
  camera = new THREE.PerspectiveCamera(60, 2, 0.25, 520);
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
  list = (n, x0, x1) => Array.from({ length: n }, (_, i) => [props.kinds[i % props.kinds.length], x0 + rnd() * (x1 - x0), 0, rnd() * 1200 - 600, rnd() * 6, 1, rnd()]); // prettier-ignore
test('a new square of the city only makes the pool sort what is near the car', () => {
  const pool = props.pool({ scene: new THREE.Scene(), max: 5000 });
  pool.addStatic(list(20000, -600, 600), 'all');
  camera.position.set(20, 2, -30);
  camera.rotation.y = 0.6;
  camera.updateMatrixWorld();
  pool.update(camera, []);
  const shown = pool.shown;
  assert.ok(shown > 300, `${shown} drawn`);
  // sorting all of them took 11 to 16 ms on a laptop, in one picture, for every square that arrived (24 Dec 2026)
  assert.ok(pool.cells.length > 1200 && pool.nearby.length < pool.cells.length / 6, `${pool.nearby.length} of ${pool.cells.length}`); // prettier-ignore
  assert.ok(
    pool.nearby.every((c, i, l) => !i || l[i - 1].at <= c.at),
    'the nearest come first',
  );
  // far away nothing changes
  pool.addStatic(list(500, 3000, 3100), 'far');
  pool.update(camera, []);
  assert.equal(pool.shown, shown);
  // everything of a kind that is close and in view is there
  const near = pool.cells.flatMap((c) => Array.from({ length: c.n }, (_, i) => c.d.subarray(i * 8, i * 8 + 8))),
    f = [-camera.matrixWorld.elements[8], -camera.matrixWorld.elements[10]],
    due = near.filter((d) => {
      const dx = d[0] - 20,
        dz = d[2] + 30,
        r = Math.hypot(dx, dz);
      return r < Math.min(60, pool.kind[d[7]].far) && dx * f[0] + dz * f[1] > r * 0.8;
    });
  assert.ok(due.length > 5);
  for (const d of due) {
    const there = pool.kind[d[7]].lods.some((L) => Array.from({ length: L.n }, (_, i) => i * 16).some((o) => Math.abs(L.M.array[o + 12] - d[0]) + Math.abs(L.M.array[o + 14] - d[2]) < 1e-2)); // prettier-ignore
    assert.ok(there, `${props.kinds[d[7]]} at ${d[0]}, ${d[2]} is missing`);
  }
});
test('with too little room the farthest are left out', () => {
  const pool = props.pool({ scene: new THREE.Scene(), max: 3 }),
    kind = props.kinds[0];
  pool.addStatic(
    [170, 50, 130, 90].map((d) => [kind, d, 0, 0, 0, 1, 0]),
    'all',
  );
  camera.position.set(0, 2, 0);
  camera.rotation.y = -Math.PI / 2;
  camera.updateMatrixWorld();
  pool.update(camera, []);
  const at = pool.kind[0].lods.flatMap((L) => Array.from({ length: L.n }, (_, i) => L.M.array[i * 16 + 12]));
  assert.deepEqual(at, [50, 90, 130]);
});
