// The camera when nobody plays (src/game/idle.js): when it starts and ends, and that no shot stands in something. Without a screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Idle, SHOTS, WAIT, STILL, placed } from '../src/game/idle.js';
const CAR = { L: 4.4, W: 1.9, H: 1.85, wheel: [1.35, 0.4, 0.78], x: 100, z: -40, h: 0.7 },
  LOW = { ...CAR, L: 4.35, W: 1.7, H: 1.38 },
  dice = () => {
    let s = 7;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
  },
  made = (o = {}) => {
    const said = [],
      idle = new Idle({ open: () => true, sight: () => true, changed: (s) => said.push(s), random: dice(), ...o });
    return { idle, said };
  },
  run = (idle, seconds, may = true, car = CAR) => {
    let p = null;
    for (let t = 0; t < seconds; t += 0.1) p = idle.update(0.1, may, car);
    return p;
  };

test('it waits until nobody has done anything for a while, and any input ends it', () => {
  const { idle, said } = made();
  assert.equal(run(idle, WAIT - 1), null);
  assert.equal(idle.touch(), false); // nothing to end yet, but the wait begins again
  assert.equal(run(idle, WAIT - 1), null);
  assert.ok(run(idle, 3));
  assert.equal(idle.on, true);
  assert.equal(idle.touch(), true);
  assert.equal(run(idle, 1), null);
  assert.deepEqual(said, ['shots', '']);
});

test('a car that drives, or another screen, ends it too', () => {
  const { idle } = made();
  run(idle, WAIT + 2);
  assert.equal(idle.on, true);
  assert.equal(run(idle, 0.1, false), null);
  assert.equal(idle.on, false);
  assert.equal(run(idle, WAIT - 1), null);
});

test('all shots come before one comes again, and never the same twice', () => {
  const { idle } = made(),
    seen = [];
  run(idle, WAIT + 0.2);
  for (let t = 0; t < STILL - 5; t += 0.1) {
    idle.update(0.1, true, CAR);
    if (idle.shot.name !== seen.at(-1)) seen.push(idle.shot.name);
  }
  assert.equal(new Set(seen.slice(0, SHOTS.length)).size, SHOTS.length);
  assert.ok(seen.length > SHOTS.length * 2);
});

test('after some minutes the picture stands still, in the middle of a shot', () => {
  const { idle, said } = made();
  const p = run(idle, WAIT + STILL + 12);
  assert.equal(idle.state, 'still');
  assert.equal(p.light, 1);
  assert.deepEqual(said, ['shots', 'still']);
  assert.equal(idle.touch(), true);
});

test('no shot starts where something stands, and one that is run into ends', () => {
  // a wall along the right side of the car
  const c = Math.cos(CAR.h),
    s = Math.sin(CAR.h),
    right = (x, z) => -(x - CAR.x) * s + (z - CAR.z) * c;
  const { idle } = made({ open: (x, z) => right(x, z) < 1.6, sight: (x, z) => right(x, z) < 1.6 });
  run(idle, WAIT + 0.2);
  for (let t = 0; t < 120; t += 0.1) {
    const p = idle.update(0.1, true, CAR);
    assert.ok(p && right(p.x, p.z) < 1.6, idle.shot?.name);
  }
  // a bus stops where the camera is
  let bus = false;
  const two = made({ open: () => !bus }).idle;
  run(two, WAIT + 3);
  const was = two.shot;
  bus = true;
  two.open = (
    (n) => () =>
      n++ > 0
  )(0); // only the look at where it stands now
  assert.ok(two.update(0.1, true, CAR));
  assert.notEqual(two.shot, was);
  // nothing is free: the ordinary view
  const none = made({ open: () => false }).idle;
  assert.equal(run(none, WAIT + 5), null);
  assert.equal(none.on, false);
});

test('every shot looks at the car from outside of it, for both cars and both sides', () => {
  for (const car of [CAR, LOW])
    for (const shot of SHOTS)
      for (const side of [1, -1])
        for (let i = 0; i <= 20; i++) {
          const p = placed(shot.at(i / 20, car), car, side),
            dx = p.x - car.x,
            dz = p.z - car.z,
            x = dx * Math.cos(car.h) + dz * Math.sin(car.h),
            z = dz * Math.cos(car.h) - dx * Math.sin(car.h);
          assert.ok(Math.abs(x) > car.L / 2 + 0.25 || Math.abs(z) > car.W / 2 + 0.25 || p.y > car.H + 0.4, `${shot.name} ${x} ${z}`); // prettier-ignore
          assert.ok(p.y > 0.25 && p.fov > 10 && p.fov < 60, shot.name);
          assert.ok(Math.hypot(p.lx - car.x, p.lz - car.z) < car.L / 2, shot.name); // the car is what it looks at
          assert.ok(shot.sky || p.y < 2.2, `${shot.name} is up in the trees`);
        }
});
