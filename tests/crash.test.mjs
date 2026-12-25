// Crashes: one rule for every car and both ways of driving (src/vehicle/contact.js). Everything has a weight, and the car shares its momentum with what it hits.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CARS } from '../src/vehicle/cars.js';
import { CarPhysics } from '../src/vehicle/physics.js';
import { MODES } from '../src/vehicle/handling.js';
import { CAR, collide } from '../src/vehicle/contact.js';
import { Colliders } from '../src/world/colliders.js';
import { GIVES } from '../src/world/give.js';
import { KINDS } from '../src/game/city.js';
import { ahead, bump, crash, house, make, pedals, run, thing } from '../tools/handling.mjs';
const ALL = CARS.flatMap((c) => MODES.map(([m]) => [`${c.id} ${m}`, () => make(c, m)])),
  each = (f) => ALL.forEach(([name, p]) => f(p, name)),
  near = (v, to, by, why) => assert.ok(Math.abs(v - to) <= by, `${why}: ${v.toFixed(1)} instead of ${to}`);
test('what gives way costs speed by its weight, and never the drive', () => {
  // the speed left of 80 km/h that was agreed with the user, 25 Dec 2026
  const LEFT = { bin: 79, board: 77, bench: 76, scooter: 74, postbox: 74, dpbox: 74, stall: 70, bhel: 70, lamp: 69, signal: 69, busstop: 68, sedan: 47 }; // prettier-ignore
  for (const [kind, left] of Object.entries(LEFT))
    each((p, name) => {
      const c = crash(p(), 80, ahead(kind));
      assert.equal(c.broke, 1, `${name}: ${kind} stood`);
      near(c.left, left, 4, `${name} into ${kind}`); // the foot stays on the accelerator meanwhile
      assert.equal(c.back, 0);
    });
});
test('a post clipped with a wing hardly turns the car', () =>
  each((p, name) => {
    for (const side of [-0.7, 0.7]) {
      const { turned, left } = crash(p(), 80, ahead('lamp', side));
      assert.ok(turned < 10 && left > 68, `${name}: ${turned.toFixed(1)} degrees, ${left.toFixed(0)} km/h`);
    }
  }));
test('a crash is the same for every car and in both ways of driving', () => {
  const after = ALL.map(([, make]) => {
    const p = make();
    Object.assign(p, { x: 0, z: 0, h: 0.2, vx: 20, vz: 3, r: 0.1 });
    return [Infinity, 200, 900].map((kg) => {
      collide(p, 1.3, 0.2, -1, 0, kg);
      return [p.vx, p.vz, p.r, p.sway.pitchV, p.sway.rollV];
    });
  });
  for (const a of after) assert.deepEqual(a, after[0]);
});
test('no speed comes from nowhere: what is hit takes what the car loses, and leaves no faster than it', () => {
  for (const kg of [15, 110, 200, 900, CAR, 5 * CAR])
    for (const u of [0, 8, -8]) {
      const p = new CarPhysics();
      p.vx = 25;
      const c = collide(p, 1.35, 0, -1, 0, kg, u, 0);
      near(CAR * p.vx + kg * c.ux, CAR * 25 + kg * u, 1, `${kg} kg`);
      assert.ok(c.ux <= p.vx + 1e-6);
      assert.equal(collide(p, 1.35, 0, -1, 0, kg, c.ux + 0.01, 0), null, 'they part');
    }
  for (const kind of Object.keys(KINDS))
    each((p, name) => {
      const { left, other } = bump(p(), 100, kind);
      assert.ok(
        other < left + 0.5,
        `${name}: ${kind} leaves with ${other.toFixed(0)}, the car goes on with ${left.toFixed(0)}`,
      );
      near(left, 100 / (1 + KINDS[kind].g), 1, `${name} into ${kind}`);
    });
});
test('below 10 km/h things stand and stop the car', () =>
  each((p, name) => {
    for (const kind of ['bin', 'lamp', 'sedan']) {
      const w = new Colliders(),
        t = thing(kind),
        q = p();
      w.post(4, 0.02, 0.16, kind, t);
      q.reset(0, 0, 0);
      q.vx = 2.2;
      run(q, 2, pedals({}), () => false, { colliders: w });
      assert.ok(!t.off && q.x < 4 - 0.8 - q.k.axles[0], `${name}: ${kind} gave way`);
    }
  }));
test('a wall stops the car without throwing it back, and a brushed one leads it along', () =>
  each((p, name) => {
    for (const kmh of [40, 80, 140]) {
      const c = crash(p(), kmh, house(0));
      assert.ok(c.back <= 5.01 && c.left < 6 + kmh * 0.02, `${name} at ${kmh}: ${JSON.stringify(c)}`);
    }
    for (const [ang, left] of [[10, 80], [25, 70], [45, 50]]) near(crash(p(), 80, house(ang), ang).left, left, 4, `${name}, wall at ${ang} degrees`); // prettier-ignore
  }));
test("what is broken is in nobody's way, and one thing with several posts is hit once", () => {
  const w = new Colliders(),
    t = thing('busstop');
  for (const z of [-1.4, 0, 1.4]) w.post(15, z, 0.3, 'post', t);
  const p = make(CARS[0]);
  p.reset(0, 0, 0);
  p.vx = 20;
  let n = 0;
  run(p, 2, pedals({ throttle: 0.5 }), (s, q) => void (n += q.broke.length), { colliders: w });
  assert.equal(n, 1);
  assert.ok(p.x > 25);
  w.query(15, 0, 3, () => assert.fail('still there'));
});
test('every kind that gives way has a weight and a material', () => {
  for (const [k, g] of Object.entries(GIVES)) assert.ok(g.kg > 0 && typeof g.of === 'string', k);
});
