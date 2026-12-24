// What makes the Maval 4x4 a car of its own: tall and heavy, a diesel, and all four wheels pull. What it has to do like every other car is in
// arcade, real and physics.test.mjs. Angles in degrees, speeds in km/h.
import test from 'node:test';
import assert from 'node:assert/strict';
import { make, run, rolling, pedals, cruise, TESTS } from '../tools/handling.mjs';
import { CARS, carById } from '../src/vehicle/cars.js';
import { MODES, RANGE } from '../src/vehicle/handling.js';
import { Input } from '../src/game/input.js';
import { B } from '../src/game/pad.js';
import { City, KINDS } from '../src/game/city.js';
import { torque } from '../src/vehicle/engine.js';
const DEG = 180 / Math.PI,
  MAV = carById('maval'),
  OTHERS = CARS.filter((c) => c !== MAV),
  WAYS = MODES.map((m) => m[0]),
  BARE = { traction: 'off', stability: 'off', abs: 'off' },
  within = (v, a, b, what) => assert.ok(v >= a && v <= b, `${what}: ${v.toFixed(2)}, should be ${a} to ${b}`),
  slip = (p) => (p.speed > 2 ? -Math.atan2(p.vr, p.vf) * DEG : 0);
// seconds from rest to each speed
const sprint = (car, mode, marks, tune) => {
  const p = make(car, mode, tune),
    out = [];
  run(p, 60, pedals({ throttle: 1 }), (s, q) => {
    while (q.kmh >= marks[out.length]) out.push(s);
    return out.length === marks.length;
  });
  return out;
};

test('maval: a hard start, and nothing left at the top', () => {
  const [a30, a100] = sprint(MAV, 'arcade', [30, 100]),
    [r100] = sprint(MAV, 'real', [100]);
  within(a100, 4.6, 5.6, 'arcade 0-100');
  within(r100, 8.5, 9.8, 'realistic 0-100');
  for (const c of OTHERS) {
    const [o30, o100] = sprint(c, 'arcade', [30, 100]);
    assert.ok(a30 < o30, `${c.id} is quicker off the line: ${o30} against ${a30}`);
    assert.ok(a100 > o100, `${c.id} is overtaken: ${o100} against ${a100}`);
    for (const mode of WAYS) {
      const [top, other] = [MAV, c].map((q) => TESTS.top(make(q, mode)));
      assert.ok(top < other - 15, `${mode}: ${top} against ${other} of ${c.id}`);
    }
  }
  within(TESTS.top(make(MAV, 'real')), 170, 185, 'realistic top speed');
  within(TESTS['100-0 m'](make(MAV, 'real')), 48, 53, 'realistic 100-0');
  // the engine: everything from 1500 revs on, half of it gone at the limiter, and changed up before 4000
  const { curve, redline } = MAV.spec;
  assert.deepEqual(
    [1500, 2200, 3000].map((r) => torque(r, curve)),
    [1, 1, 1],
  );
  assert.ok(torque(redline, curve) <= 0.5 && torque(9000, curve) > 0 && torque(0, curve) > 0.5);
  for (const mode of WAYS) {
    let most = 0;
    run(make(MAV, mode), 20, pedals({ throttle: 1 }), (s, q) => void (most = Math.max(most, q.gear > 1 ? q.rpm : 0)));
    within(most, 3600, 4050, `${mode}: revs at which it changes up`);
  }
});
test('maval: all four wheels pull, out of a bend too, and the tail stays where it is', () => {
  // how much faster than the road the front and the rear wheels turn, as slip that pushes the car
  const pulls = (car) => {
    const p = make(car, 'real', BARE);
    run(p, 0.8, pedals({ throttle: 1 }));
    return [0, 2].map((i) => p.real.w[i] * p.k.wheelR - p.vf);
  };
  const [front, rear] = pulls(MAV);
  assert.ok(front > 0.05 && rear > 0.05, `front ${front}, rear ${rear}`);
  assert.ok(pulls(carById('retro'))[0] < 0.01, 'the front wheels of the Dakkhan only roll along');
  // in the tightest bend, at 20, the middle of the car stands 11 degrees across although nothing slides
  for (const [kmh, tune, spins] of [
    [20, {}, 0.05],
    [40, {}, 0.05],
    [20, BARE, 0.6],
    [40, BARE, 0.2],
    [60, BARE, 0.05],
  ]) {
    const p = rolling(make(MAV, 'real', tune), kmh);
    let far = 0,
      spin = 0;
    run(
      p,
      4,
      (s, q) => pedals({ steer: 0.8, throttle: s > 0.8 ? 1 : cruise(q, kmh) }),
      (s, q) => {
        if (s < 0.5) return;
        far = Math.max(far, Math.abs(slip(q)));
        spin = Math.max(spin, q.wheelspin);
      },
    );
    assert.ok(
      far < (kmh < 30 ? 13 : 5) && spin < spins,
      `out of a bend at ${kmh}: ${far.toFixed(1)} degrees, spins ${spin.toFixed(2)}`,
    );
    assert.ok(p.kmh > kmh + 5, `pulls away: ${p.kmh}`);
  }
  // arcade: what the start can use up is shared by both axles, and the front wheels turn with the rear ones
  const a = make(MAV, 'arcade', { traction: 'off' });
  run(a, 0.5, pedals({ throttle: 1 }));
  assert.ok(a.turns[0] > a.vf * 1.02 && a.turns[0] === a.turns[1], `${a.turns} at ${a.vf}`);
});
test('maval: leans and dives more than the others, and never tips', () => {
  for (const mode of WAYS) {
    const sway = (car, tune = {}) => {
      const p = rolling(make(car, mode, tune), 80);
      run(p, 3, (s, q) => pedals({ steer: 1, throttle: cruise(q, 80) }));
      const roll = -p.sway.roll * DEG;
      rolling(p, 100);
      run(p, 1.2, pedals({ brake: 1 }));
      return [roll, -p.sway.pitch * DEG];
    };
    const [roll, dive] = sway(MAV);
    within(roll, 4, 7, `${mode}: leans`);
    for (const c of OTHERS) {
      const [r, d] = sway(c);
      assert.ok(roll > r * 1.3 && dive > d * 1.3, `${mode}: ${roll}, ${dive} against ${r}, ${d} of ${c.id}`);
    }
    // thrown from side to side at the worst moment, with every helper off
    for (const kmh of [50, 90, 130])
      for (const beat of [0.4, 0.7, 1.1]) {
        const p = rolling(make(MAV, mode, BARE), kmh);
        let far = 0,
          light = 0;
        run(
          p,
          8,
          (s, q) => pedals({ steer: s % (2 * beat) < beat ? 1 : -1, throttle: cruise(q, kmh) }),
          (s, q) => {
            far = Math.max(far, Math.abs(q.sway.roll) * DEG);
            const l = q.real?.load;
            if (mode === 'real' && l[0] + l[2] < 50) light++;
            if (mode === 'real' && l[1] + l[3] < 50) light++;
          },
        );
        assert.ok(far < 8.03, `${mode} at ${kmh}, every ${beat} s: ${far}`);
        assert.ok(light < 6, `${mode} at ${kmh}, every ${beat} s: one side in the air for ${light} pictures`);
      }
  }
});
test('maval: pushed too hard in realistic driving it runs wide, and it is slower to turn in than the others', () => {
  const p = rolling(make(MAV, 'real', { stability: 'off', traction: 'off' }), 90);
  run(p, 3, (s, q) => pedals({ steer: 1, throttle: cruise(q, 90) }));
  const [f, r] = [0, 2].map((i) => Math.max(p.real.slip[i], p.real.slip[i + 1]));
  assert.ok(f > r, `the front tyres give way first: ${f} against ${r}`);
  assert.ok(Math.abs(slip(p)) < 6);
  for (const mode of WAYS)
    for (const c of OTHERS)
      assert.ok(TESTS['answers s'](make(MAV, mode)) > TESTS['answers s'](make(c, mode)), `${mode}: ${c.id}`);
});
test('maval: the Drift button and the handbrake start a drift, and it ends when they are let go', () => {
  for (const mode of WAYS)
    for (const balance of [-RANGE, 0, RANGE])
      for (const kmh of [50, 80, 110])
        for (const side of [1, -1]) {
          const p = rolling(make(MAV, mode, { balance }), kmh),
            name = `${mode} at ${kmh}, balance ${balance}`,
            l = [];
          run(p, 1.6, pedals({ steer: 0.7 * side, throttle: 1, drift: 1 }), (s, q) => void l.push(slip(q) * side));
          assert.ok(l.at(-1) > 15, `${name}: ${l.at(-1)}`);
          l.forEach((a, i) => i && assert.ok(Math.abs(a - l[i - 1]) < 3.2, `${name} snaps: ${l[i - 1]} to ${a}`));
          let t = 0,
            over = 0;
          run(p, 2, pedals({ throttle: 0.7 }), (s, q) => {
            if (Math.abs(slip(q)) > 5) t = s + 1 / 60;
            over = Math.max(over, -slip(q) * side);
          });
          assert.ok(t < 0.95 && over < 6, `${name}: straight after ${t} s, ${over} past the middle`);
        }
  for (const mode of WAYS) {
    const p = rolling(make(MAV, mode), 70);
    let far = 0;
    run(
      p,
      3.5,
      (s) => pedals({ steer: s < 1 ? 0.7 : 0, throttle: 0.6, handbrake: s > 0.3 && s < 0.7 ? 1 : 0 }),
      (s, q) => void (far = Math.max(far, slip(q))),
    );
    assert.ok(far > 12, `${mode}: the handbrake swings it out by ${far}`);
    assert.ok(Math.abs(slip(p)) < 3 && Math.abs(p.r) < 0.05, `${mode}: straight again`);
    // sideways is never the fastest way forwards from a speed at which it pulls well
    for (const kmh of [80, 120]) {
      const [on, off] = [0, 1].map((drift) => {
        const q = rolling(make(MAV, mode), kmh);
        run(q, 3, (s) => pedals({ steer: drift && s < 0.7 ? 0.6 : 0, throttle: 1, drift }));
        return q.kmh;
      });
      assert.ok(off < on + 0.5, `${mode} at ${kmh}: ${off} sideways, ${on} straight on`);
    }
  }
});
// A thumb, keys or a controller, through the real Input of the game: bend, straighten, brake, the other way, and stand
globalThis.addEventListener ??= () => {};
const hands = (kind) => {
  const now = { steer: 0, gas: 0, stop: 0, drift: 0 },
    state = { steer: 0, throttle: 0, brake: 0, handbrake: 0, drift: 0, nitro: 0, active: true },
    pad = {
      on: kind === 'pad',
      axis: () => now.steer,
      value: (i) => (i === B.r2 ? now.gas : i === B.l2 ? now.stop : 0),
      held: () => false,
      hit: () => false,
    },
    input = new Input(() => {}, kind === 'thumb' ? { state, gears() {} } : null, pad);
  return (want, manual) => {
    now.steer += Math.max(-0.22, Math.min(0.22, want.steer - now.steer));
    now.gas = want.gas;
    now.stop = want.stop;
    if (kind === 'thumb')
      Object.assign(state, { steer: now.steer, throttle: +(want.gas > 0), brake: +(want.stop > 0) });
    if (kind === 'keys') {
      input.down.clear();
      if (want.steer) input.down.add(want.steer > 0 ? 'KeyD' : 'KeyA');
      if (want.gas) input.down.add('KeyW');
      if (want.stop) input.down.add('KeyS');
    }
    return input.update(1 / 60, manual);
  };
};
test('maval: every setting at both ends and in the middle, with a thumb, keys and a controller', () => {
  const some = [];
  for (const id of ['balance', 'steering', 'downforce']) for (const v of [-RANGE, 0, RANGE]) some.push({ [id]: v });
  for (const balance of [-RANGE, RANGE])
    for (const steering of [-RANGE, RANGE]) some.push({ ...BARE, balance, steering, entry: 'both' });
  some.push({ traction: 'sport' }, { gearbox: 'manual' }, BARE);
  for (const mode of WAYS)
    for (const kind of ['thumb', 'keys', 'pad'])
      for (const tune of some) {
        const p = rolling(make(MAV, mode, tune), 60),
          use = hands(kind),
          name = `${mode} ${kind} ${JSON.stringify(tune)}`;
        let far = 0,
          jerk = 0,
          was = 0;
        const go = (t, want) =>
          run(
            p,
            t,
            () => use(want, p.manual),
            (s, q) => {
              if (q.kmh > 20 && q.vf > 0) far = Math.max(far, Math.abs(slip(q)));
              jerk = Math.max(jerk, Math.abs(q.r - was));
              was = q.r;
            },
          );
        go(1, { steer: 0.7, gas: 0.5, stop: 0 });
        assert.ok(p.r > 0.2, `${name}: turns ${p.r}`);
        go(1, { steer: 0, gas: 0.5, stop: 0 });
        assert.ok(Math.abs(slip(p)) < 4 && Math.abs(p.r) < 0.12, `${name}: straight again, ${slip(p)} ${p.r}`);
        go(0.7, { steer: -0.7, gas: 0, stop: 0.6 });
        assert.ok(p.r < -0.15, `${name}: turns on the brakes ${p.r}`);
        go(1, { steer: 0, gas: 1, stop: 0 });
        assert.ok(far < 30 && jerk < 0.35, `${name}: ${far} degrees, jerk ${jerk}`);
        const t = run(
          p,
          8,
          () => use({ steer: 0, gas: 0, stop: 1 }, p.manual),
          (s, q) => q.speed < 0.5,
        );
        assert.ok(t < 4, `${name}: stands after ${t}`);
      }
});
test('maval: rides over kerbs that shake the others', () => {
  const over = (car, mode) => {
    const p = rolling(make(car, mode), 50);
    p.bump(0.15, 1, 0.15);
    const lost = 50 - Math.hypot(p.vx, p.vz) * 3.6;
    let far = 0;
    run(p, 1, pedals({ throttle: 0.3 }), (s, q) => void (far = Math.max(far, Math.abs(q.sway.roll))));
    return [lost, far];
  };
  for (const mode of WAYS)
    for (const c of OTHERS) {
      const [a, b] = [MAV, c].map((q) => over(q, mode));
      assert.ok(a[0] < b[0] * 0.6 && a[1] < b[1], `${mode}: ${a} against ${b} of ${c.id}`);
    }
});
test('maval: pushes traffic aside and loses less speed at it, but a bus is a bus', () => {
  // straight into the side of somebody who stands across the way
  const into = (car, kind) => {
    const phys = rolling(make(car, 'arcade'), 30),
      k = KINDS[kind],
      t = { k, half: k.half, wide: k.wide, balls: [0], d: {}, x: 1.35 + 0.95 + k.wide - 0.05, y: 0, z: 0, h: Math.PI / 2, tx: 0, tz: 1, v: 0, push: 0, spinV: 0 }; // prettier-ignore
    City.prototype._contact.call({ player: { phys, y: 0 }, traffic: [t], events: [] });
    return { lost: 30 - Math.hypot(phys.vx, phys.vz) * 3.6, push: Math.abs(t.push) };
  };
  for (const c of OTHERS)
    for (const kind of ['hatch', 'auto', 'bus']) {
      const [a, b] = [MAV, c].map((q) => into(q, kind));
      assert.ok(b.lost > 5 && b.push > 0.5, `${kind}: there was a crash`);
      assert.ok(a.lost < b.lost * 0.95 && a.push > b.push * 1.15, `${kind}: ${JSON.stringify([a, b])}`);
    }
  assert.ok(into(MAV, 'bus').lost > into(MAV, 'hatch').lost * 1.3);
});
