// People and dogs always get away (src/world/folk.js; user, 25 Dec 2026)
import test from 'node:test';
import assert from 'node:assert/strict';
import { CarPhysics } from '../src/vehicle/physics.js';
import { CARS } from '../src/vehicle/cars.js';
import { lives, way } from '../src/world/folk.js';
import { city, colliders, ground, open, stand, wreck } from './stage.mjs';
const HERE = [-481, 404],
  DT = 1 / 60;
await open('deccan');
await stand(...HERE);
const things = [...city.tiles.values()].flatMap((t) => t.things),
  folk = things.filter((q) => lives(q.kind)),
  at = (q) => wreck.folk.away.get(q) ?? q,
  // the way to somebody and on from there has nothing else in it
  free = (q, w, from, to) => {
    let ok = true;
    for (let d = -from; d <= to && ok; d += 0.7) {
      const x = q.x + Math.cos(w) * d,
        z = q.z + Math.sin(w) * d;
      if (ground.surface(x, z) === 3) return false;
      colliders.query(x, z, 1.1, (nx, nz, deep, o) => {
        if (!lives(o.thing?.kind ?? '')) ok = false;
      });
    }
    return ok;
  };
test('whoever stands in the way of a car leaps aside in time, at any speed', () => {
  let n = 0,
    dogs = 0,
    leapt = 0;
  for (const kmh of [12, 40, 80, 150])
    for (const [i, q] of folk.entries()) {
      const D = 6 + kmh / 4;
      let w = i;
      for (let k = 0; k < 14 && !free(q, w, D + 2, 8); k++) w += 0.45;
      if (!free(q, w, D + 2, 8)) continue;
      const p = new CarPhysics(CARS[i % CARS.length].spec);
      p.reset(q.x - Math.cos(w) * D, q.z - Math.sin(w) * D, w);
      p.vx = (Math.cos(w) * kmh) / 3.6;
      p.vz = (Math.sin(w) * kmh) / 3.6;
      p.vf = kmh / 3.6;
      p.model.start(p);
      // whoever stands where the car is put down
      if (folk.some((e) => Math.hypot(e.x - p.x, e.z - p.z) < 3)) continue;
      const near = folk.filter((e) => Math.hypot(e.x - q.x, e.z - q.z) < D + 25);
      n++;
      dogs += q.kind === 'dog';
      for (let k = 0; k < ((D + 6) / kmh) * 3.6 * 60; k++) {
        p.update(DT, { throttle: 0.2, brake: 0, steer: 0, handbrake: 0, nitro: 0 }, { colliders, offroad: () => 0 });
        assert.notEqual(p.hit?.tag, 'person', `${q.kind} at ${q.x},${q.z} was hit at ${kmh} km/h`);
        wreck.update(DT, [], p, ground.height(p.x, p.z), []);
        for (const e of near) {
          if (Math.abs(e.x - p.x) > 9 || Math.abs(e.z - p.z) > 9) continue;
          const f = at(e);
          for (const a of p.k.axles)
            assert.ok(
              Math.hypot(f.x - p.x - Math.cos(p.h) * a, f.z - p.z - Math.sin(p.h) * a) > p.k.radius,
              `${e.kind} at ${e.x},${e.z} is under the car at ${kmh} km/h`,
            );
        }
      }
      leapt += wreck.folk.away.has(q);
      for (const f of wreck.folk.away.values()) assert.notEqual(ground.surface(f.x, f.z), 3, 'into a house');
      wreck.clear();
    }
  assert.ok(n > 100 && dogs > 5 && leapt === n, `${n} tried, ${dogs} dogs, ${leapt} leapt`);
});
test('nobody leaps without a reason, and after a jump to another place all stand where they stood', () => {
  const q = folk[0],
    p = new CarPhysics();
  p.reset(q.x + 9, q.z, 0);
  p.vx = 15; // away from them
  for (let k = 0; k < 20; k++) wreck.update(DT, [], p, q.y, []);
  assert.ok(!wreck.folk.away.has(q));
  wreck.folk.update(DT, [way(q.x - 3, q.z, 10, 0, 0.9)]);
  assert.ok(wreck.folk.away.has(q) && q.off);
  for (let k = 0; k < 90; k++) wreck.update(DT, [], null, 0, []);
  const f = at(q);
  assert.ok(f.t === 1 && Math.hypot(f.x - q.x, f.z - q.z) > 0.4);
  assert.ok(Math.abs(f.shape.pitch) + Math.abs(f.shape.roll) < 0.01, 'they stand upright again');
  if (q.kind !== 'dog') {
    let solid = false;
    colliders.query(f.x + 0.5, f.z, 0.9, (nx, nz, d, o) => (solid ||= o.tag === 'person'));
    assert.ok(solid, 'and nobody drives through them');
  }
  wreck.clear();
  assert.ok(!q.off && !wreck.folk.away.size);
});
test('they get away from what a car knocks over, too', () => {
  let n = 0;
  for (const q of things.filter((l) => l.kind === 'lamp').slice(0, 300)) {
    const near = folk.filter((e) => Math.hypot(e.x - q.x, e.z - q.z) < 6);
    if (!near.length) continue;
    const e = near[0],
      w = Math.atan2(e.z - q.z, e.x - q.x);
    wreck.hit(q, { ux: Math.cos(w) * 15, uz: Math.sin(w) * 15, x: q.x, z: q.z });
    const o = wreck.bodies.get(q);
    for (let k = 0; k < 200 && !o.rest; k++) wreck.update(DT, [], null, 0, []);
    for (const f of near) {
      const g = at(f),
        a = (g.x - o.x) * o.dx + (g.z - o.z) * o.dz,
        b = (g.z - o.z) * o.dx - (g.x - o.x) * o.dz;
      assert.ok(a < 0.6 || a > o.L || Math.abs(b) > 0.3, `the lamp fell on ${f.kind} at ${f.x},${f.z}`);
    }
    n += wreck.folk.away.size > 0;
    wreck.clear();
  }
  assert.ok(n > 2, `${n} had to`);
});
