// The inside of the cars (src/vehicle/driver.js, public/car/<id>_cabin.bin): hands that hold on to the wheel, reach what they press and come back, needles and numbers that say what the car does.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Vector3 } from 'three';
import { CARS } from '../src/vehicle/cars.js';
import { BLANK, D, Driver, FINGERS, LAMPS, R, SWEEP, wheelTurn } from '../src/vehicle/driver.js';
const read = (id) => {
    const b = fs.readFileSync(new URL(`../public/car/${id}_cabin.bin`, import.meta.url)),
      n = b.readUInt32LE(0);
    return { ...JSON.parse(b.subarray(4, 4 + n)), b: b.subarray(4 + n) };
  },
  cabins = CARS.map((c) => [c.id, read(c.id)]),
  place = (m) => new Vector3().setFromMatrixPosition(m),
  wrist = (d, s) => place(d.bone(`${s} hand`)),
  // runs for some seconds with the same wishes
  go = (d, s, time, dt = 1 / 60) => {
    for (let t = 0; t < time; t += dt) d.update(dt, { songs: 0, way: 1, gear: 2, ...s });
  },
  fresh = (rig) => {
    const d = new Driver(rig);
    go(d, {}, 1.6); // the needles have swept, the lamps are out
    return d;
  };

for (const [id, file] of cabins) {
  const { rig } = file;
  test(`${id}: the file is whole, and fits what the game draws`, () => {
    const { n, plain, parts, b } = file,
      size = { position: 3, normal: 4, colour: 4, bones: 4, weights: 4, shade: 4, glow: 4, sheet: 4 };
    for (const [k, q] of Object.entries(size)) assert.equal(parts[k][1], n * q, k);
    const [from, count] = parts.index,
      index = new Uint32Array(count).map((_, i) => b.readUInt32LE(from + i * 4));
    assert.equal(count % 3, 0);
    assert.ok(plain > 0 && plain < count && plain % 3 === 0);
    assert.ok(index.every((i) => i < n));
    assert.ok(count / 3 < 65000, `${count / 3} triangles`); // a tenth of what the phone draws at most
    assert.ok(rig.bones.length <= 64);
    const bones = b.subarray(parts.bones[0], parts.bones[0] + n * 4),
      weights = b.subarray(parts.weights[0], parts.weights[0] + n * 4);
    for (let i = 0; i < n; i++) {
      assert.equal(weights[i * 4] + weights[i * 4 + 1] + weights[i * 4 + 2] + weights[i * 4 + 3], 255);
      for (let k = 0; k < 4; k++) assert.ok(!weights[i * 4 + k] || bones[i * 4 + k] < rig.bones.length);
    }
  });
  test(`${id}: everything the driver moves is there`, () => {
    const names = rig.bones.map((q) => q.name);
    for (const k of [
      'wheel',
      'horn',
      'nos',
      'next',
      'before',
      'stalk',
      'lever',
      'handbrake',
      'charm',
      'kmh',
      'rpm',
      'nitro',
    ])
      // prettier-ignore
      assert.ok(names.includes(k), k);
    for (const s of ['L', 'R']) {
      for (const k of ['upper', 'fore', 'cuff', 'hand']) assert.ok(names.includes(`${s} ${k}`), `${s} ${k}`);
      for (const f of FINGERS) for (const j of rig.fingers[f]) assert.ok(names.includes(`${s} ${f} ${j}`));
    }
    for (const [i, q] of rig.bones.entries()) assert.ok(q.parent < i, `${q.name} comes after what it hangs on`);
    for (const k of ['gear', 'brake', 'next', 'before', 'horn', 'stalk']) {
      assert.ok(names.includes(rig.targets[k]?.bone), k);
      for (const s of ['L', 'R']) assert.equal(rig.poses[rig.targets[k].pose][s].length, rig.poses.rim[s].length);
    }
    assert.ok(rig.eye[2] > 0.2, 'the driver sits on the right');
  });
  test(`${id}: both hands stay on the rim, at every angle of the wheel`, () => {
    const d = fresh(rig),
      { radius } = rig.wheel,
      hub = place(d.bone('wheel'));
    for (let steer = -0.6; steer <= 0.6; steer += 0.05) {
      go(d, { steer }, 0.1);
      const gap = wrist(d, 'L').distanceTo(wrist(d, 'R'));
      assert.ok(gap > radius, `${steer.toFixed(2)}: hands ${gap.toFixed(2)} m apart`);
      for (const s of ['L', 'R']) {
        const far = wrist(d, s).distanceTo(hub);
        assert.ok(far > radius * 0.7 && far < radius + 0.14, `${s} at ${steer.toFixed(2)}: ${far.toFixed(3)} m`);
        // the forearm ends where the hand begins: nobody pulls an arm out
        const e = place(d.bone(`${s} fore`)).distanceTo(wrist(d, s));
        assert.ok(Math.abs(e - rig.arm.fore) < 0.01, `${s} forearm ${e.toFixed(3)}`);
      }
    }
    // to the right with the car, and further than the front wheels
    assert.ok(wheelTurn(0.1) > 0.2 && wheelTurn(-0.1) === -wheelTurn(0.1) && wheelTurn(0.6) < 2.6);
  });
  test(`${id}: a hand goes to what is used, stays a moment and comes back`, () => {
    const other = { L: 'R', R: 'L' },
      cases = [
        ['horn', 'L', { horn: true }, {}],
        ['stalk', rig.stalk, { dip: true }, {}],
        ['brake', 'L', { handbrake: true }, {}],
        ['next', 'L', { songs: 1 }, { songs: 1 }],
        ['before', 'L', { songs: 1, way: -1 }, { songs: 1, way: -1 }],
        ['gear', 'L', { manual: true, gear: 3 }, { manual: true, gear: 3 }],
        ['gear', 'L', { gear: 'R' }, { gear: 'R' }],
      ];
    for (const [name, side, on, off] of cases) {
      const d = fresh(rig);
      if (on.manual) go(d, { manual: true, gear: 2 }, 1.5);
      const from = wrist(d, side),
        finger = place(d.bone(`${side} index ${rig.fingers.index.at(-1)}`)),
        still = wrist(d, other[side]);
      let there = 0;
      for (let t = 0; t < 0.4 && !there; t += 1 / 60) {
        go(d, on, 0.001);
        if (d.hands[side].at === name && d.hands[side].there) there = t;
      }
      assert.ok(there > 0 && there < 0.35, `${name}: there after ${there} s`);
      const to = place(d.bone(rig.targets[name].bone));
      assert.ok(wrist(d, side).distanceTo(to) < 0.42, `${name}: ${wrist(d, side).distanceTo(to).toFixed(2)} m away`);
      // one sees it: the wrist or the fingers are somewhere else
      const tip = place(d.bone(`${side} index ${rig.fingers.index.at(-1)}`));
      assert.ok(tip.distanceTo(finger) > 0.05, `${name} moves the hand ${tip.distanceTo(finger).toFixed(3)} m`);
      assert.ok(wrist(d, other[side]).distanceTo(still) < 0.01, `${name}: the other hand holds on`);
      go(d, on, 0.1);
      go(d, off, 1.4);
      assert.equal(d.hands[side].at, 'rim', `${name}: back again`);
      assert.ok(wrist(d, side).distanceTo(from) < 0.01, name);
    }
  });
  test(`${id}: the horn also works while the left hand is busy, and nothing jumps`, () => {
    const d = fresh(rig),
      was = { L: wrist(d, 'L'), R: wrist(d, 'R') };
    let k = 0;
    for (let t = 0; t < 8; t += 1 / 60) {
      k++;
      const s = {
        horn: k % 90 < 30,
        handbrake: k % 140 < 40,
        dip: k % 70 < 10,
        songs: Math.floor(k / 100),
        way: k % 200 < 100 ? 1 : -1,
        manual: true,
        gear: 1 + (Math.floor(k / 60) % 5),
        steer: Math.sin(t) * 0.5,
      };
      d.update(1 / 60, s);
      for (const h of ['L', 'R']) {
        const p = wrist(d, h);
        assert.ok(p.distanceTo(was[h]) < 0.14, `${h} jumps ${p.distanceTo(was[h]).toFixed(2)} m at ${t.toFixed(2)} s`);
        was[h] = p;
      }
      for (const m of d.skin) assert.ok(m.elements.every(Number.isFinite));
    }
    const e = fresh(rig);
    go(e, { handbrake: true, horn: true }, 0.5);
    assert.equal(e.hands.L.at, 'brake');
    assert.equal(e.hands.R.at, 'horn');
  });
  test(`${id}: needles, numbers and lamps`, () => {
    const d = fresh(rig),
      top = rig.dials.kmh.top;
    go(d, { kmh: top / 2, rpm: 3000, gear: 4 }, 1.5);
    assert.ok(Math.abs(d.shown.kmh - 0.5) < 0.01);
    assert.ok(Math.abs(d.shown.rpm - 3 / rig.dials.rpm.top) < 0.01);
    assert.ok(SWEEP > 4 && SWEEP < 5);
    go(d, { kmh: 107.4, gear: 5 }, 0.1);
    assert.deepEqual([...d.digits], [1, 0, 7, 5, D]);
    go(d, { kmh: 8, gear: 'R' }, 0.1);
    assert.deepEqual([...d.digits], [BLANK, BLANK, 8, R, BLANK]);
    const lit = () => LAMPS.filter((_, i) => d.lamps[i]);
    assert.deepEqual(lit(), []);
    go(d, { full: true, handbrake: true, up: true, aid: { tc: 1, abs: 0, esc: 0 } }, 0.1);
    assert.deepEqual(lit(), ['full', 'brake', 'tc', 'up']);
  });
}
