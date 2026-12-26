// No landmark may show two faces of different colour in the same plane: they fight dot by dot, and the edge between them looks like saw teeth (#79).
import test from 'node:test';
import assert from 'node:assert/strict';
import { look, twice } from '../tools/landmarks/twice.mjs';

const LIMIT = 0.5; // square metres times difference in colour, for the whole model. All stations of the metro had 40 to 60

test('no landmark has two faces in one plane', () => {
  const bad = look(null, LIMIT).filter((q) => q.weight > LIMIT);
  assert.deepEqual(bad.map((q) => `${q.kind}: ${q.area.toFixed(1)} m2, x ${q.worst.x.toFixed(1)} y ${q.worst.y.toFixed(1)} z ${q.worst.z.toFixed(1)}`), []); // prettier-ignore
});

test('two sheets in one plane are found, and those in a closed box are not', () => {
  const at = { x: 100, z: 50 },
    mesh = (quads) => ({
      mat: 'tone0',
      p: quads.flatMap(([c]) => c.flat()),
      i: quads.flatMap((_, k) => [0, 1, 2, 0, 2, 3].map((q) => q + k * 4)),
      c: quads.flatMap(([, t]) => [t, t, t, t].flat()),
    }),
    flat = (r, y, t) => [[[-r, -r], [r, -r], [r, r], [-r, r]].map(([u, v]) => [100 + u, y, 50 + v]), t], // prettier-ignore
    wall = (a, b) => [[[...a, 0], [...b, 0], [...b, 6], [...a, 6]].map(([u, v, y]) => [100 + u, y, 50 + v]), [90, 90, 90, 0]], // prettier-ignore
    [light, dark] = [[250, 240, 200, 0], [40, 40, 60, 0]], // prettier-ignore
    found = (...quads) => twice([mesh(quads)], at, () => 0);
  assert.ok(Math.abs(found(flat(2, 4, light), flat(1, 4, dark)).reduce((s, q) => s + q.area, 0) - 4) < 0.01);
  assert.equal(found(flat(2, 4, light), flat(1, 4.1, dark)).length, 0);
  assert.equal(found(flat(2, 4, light), flat(1, 4, light)).length, 0);
  const box = [wall([-3, -3], [3, -3]), wall([3, -3], [3, 3]), wall([3, 3], [-3, 3]), wall([-3, 3], [-3, -3]), flat(3, 0, light), flat(3, 6, light)]; // prettier-ignore
  assert.equal(found(flat(2, 4, light), flat(1, 4, dark), ...box).length, 0);
});
