// How arcade driving has to feel, as numbers. The manoeuvres are those of tools/handling.mjs; angles in degrees, speeds in km/h.
import test from 'node:test';
import assert from 'node:assert/strict';
import { make as build, run, rolling, pedals, cruise, radius, corner, TESTS } from '../tools/handling.mjs';
import { CARS, carById } from '../src/vehicle/cars.js';
const DEG = 180 / Math.PI,
  // a car without values of its own: what every new one starts from, and what the rivals drive
  GT = { id: 'plain', name: 'the plain car', spec: {} },
  [DAK, MAV] = ['retro', 'maval'].map(carById),
  make = (car, tune) => build(car, 'arcade', tune),
  figure = (name, car, tune) => TESTS[name](make(car, tune)),
  within = (v, a, b, what) => assert.ok(v >= a && v <= b, `${what}: ${v.toFixed(2)}, should be ${a} to ${b}`),
  rising = (l, what, least = 0) =>
    l.forEach((v, i) => i && assert.ok(v > l[i - 1] + least, `${what}: ${l.map((x) => x.toFixed(2)).join(' ')}`)),
  falling = (l, what, least) =>
    rising(
      l.map((v) => -v),
      what,
      least,
    );
// how far the nose is to the right of the way the car goes, also past 90 degrees
const slip = (p) => (p.speed > 1.5 ? -Math.atan2(p.vr, p.vf) * DEG : 0),
  turned = (p) => p.h * DEG;
// a tap on the handbrake, then full throttle and a steady wheel
const slide = (p, kmh, steer = 0.6, t = 3, more = {}) => {
  rolling(p, kmh);
  const l = [];
  run(
    p,
    t,
    (s) => pedals({ steer, throttle: 1, handbrake: s < 0.15 ? 1 : 0, ...more }),
    (s, q) => void l.push(slip(q)),
  );
  return l;
};
// seconds until it is straight and quiet, and how far it swings to the other side
const back = (p, i) => {
  const side = Math.sign(slip(p));
  let over = 0,
    at = 0;
  run(p, 3, i, (s, q) => {
    over = Math.max(over, -slip(q) * side);
    if (Math.abs(slip(q)) > 4 || Math.abs(q.r) > 0.15) at = s + 1 / 60;
  });
  return { at, over };
};
const tap =
  (pedal, t, steer = 0.7) =>
  (p) => {
    rolling(p, 80);
    let a = 0;
    run(
      p,
      2.2,
      (s) => {
        const on = s > 0.5 && s < 0.5 + t;
        return pedals({ steer: steer, throttle: on ? 0 : 0.8, brake: on && pedal === 'brake' ? 1 : 0 });
      },
      (s, q) => void (a = Math.max(a, Math.abs(slip(q)))),
    );
    return a;
  };

test('speed, brakes and grip', () => {
  for (const [c, l] of [
    [
      GT,
      { '0-100 s': [3.2, 3.9], top: [245, 265], '100-0 m': [28, 38], 'g at 80': [1.35, 1.55], 'answers s': [0, 0.121] },
    ],
    [
      DAK,
      { '0-100 s': [4.2, 5], top: [215, 235], '100-0 m': [28, 38], 'g at 80': [1.65, 1.85], 'answers s': [0, 0.121] },
    ],
    [
      MAV,
      { '0-100 s': [4.6, 5.6], top: [180, 205], '100-0 m': [36, 41], 'g at 80': [1.65, 1.85], 'answers s': [0, 0.16] },
    ],
  ])
    for (const [n, [a, b]] of Object.entries(l)) within(figure(n, c), a, b, `${c.id} ${n}`);
  for (const c of CARS) assert.ok(figure('g at 130', c) > figure('g at 80', c) + 0.05);
});
// The same car without the extra grip of a turned wheel (#63): what was there before, to compare with
const plain = (car, tune) => {
  const p = make(car, tune);
  p.m.turn = 0;
  return p;
};
test('tight corners can be driven, at every end of the settings', () => {
  for (const c of CARS) {
    within(radius(make(c), 50), 10.5, 12.5, `${c.id}: bend at 50`);
    within(radius(make(c), 80), 26, 31, `${c.id}: bend at 80`);
    // from a main road into a lane
    assert.ok(figure('10 m bend km/h', c) > 45, `${c.id}: 10 m at ${figure('10 m bend km/h', c)}`);
    for (const id of ['balance', 'steering', 'downforce'])
      for (const v of [-5, 5])
        for (const kmh of [50, 80]) {
          const [now, was] = [make, plain].map((f) => radius(f(c, { [id]: v }), kmh));
          assert.ok(now < was * 0.8, `${c.id} ${id} ${v} at ${kmh}: ${now} m, before ${was}`);
        }
  }
  // the rivals of a race steer for the bends they know
  assert.equal(make(GT).m.turn, 0);
});
test('braking into a corner helps the car round, and it does not slide', () => {
  for (const c of CARS)
    for (const stability of ['on', 'off'])
      for (const brake of [0.3, 0.6, 1]) {
        const go = (feet) => corner(make(c, { stability, entry: 'handbrake' }), feet),
          steady = go((q) => ({ throttle: cruise(q, 80) })),
          late = go(() => ({ brake }));
        assert.ok(late.far < steady.far * 0.85, `${c.id}, brake ${brake}: ${late.far} m against ${steady.far}`);
        // on full brakes the last of it is the tail of a car that turns within its own length
        assert.ok(late.slide < 12, `${c.id}, brake ${brake}: slides ${late.slide}`);
      }
  // and not only because the car gets slower: with the wheel fully turned it pulls harder to the side as well. With half
  // of it just as hard, but for the little that the air gives less at the lower speed
  for (const c of CARS)
    for (const steer of [0.5, 1]) {
      const [off, on] = [0, 0.6].map((brake) => {
        const p = rolling(make(c, { entry: 'handbrake' }), 80);
        run(p, 0.7, (s) => pedals({ steer, brake: s > 0.4 ? brake : 0, throttle: s > 0.4 && brake ? 0 : 0.3 }));
        return p.r * p.speed;
      });
      assert.ok(on > off * (steer < 1 ? 0.98 : 1.02), `${c.id}, wheel ${steer}: ${on} on the brakes, ${off} without`);
    }
});
// how a key, a thumb and a stick get to the end of the wheel
const REACH = {
  key: (s) => Math.min(1, s * 4.2),
  thumb: (s) => 1 - Math.exp(-16 * s),
  stick: (s) => Math.min(1, s / 0.08),
};
test('a key, a thumb and a stick get round a street corner, and straight on after it', () => {
  for (const c of CARS)
    for (const [kind, reach] of Object.entries(REACH)) {
      const p = rolling(make(c, { entry: 'handbrake' }), 45),
        done = run(
          p,
          4,
          (s) => pedals({ steer: reach(s), throttle: 0.2 }),
          (s, q) => q.h > 1.4,
        );
      assert.ok(p.x < 17 && done < 2, `${c.id} ${kind}: ${p.x} m of road and ${done} s for a corner`);
      let over = 0;
      run(
        p,
        1,
        (s) => pedals({ steer: Math.max(0, 1 - s * 6.5), throttle: 0.5 }),
        (s, q) => void (over = Math.max(over, -q.r)),
      );
      assert.ok(over < 0.05 && Math.abs(p.r) < 0.05 && Math.abs(slip(p)) < 2, `${c.id} ${kind}: swings ${over}`);
    }
});
test('straight on at speed a small movement does no more than it did', () => {
  // the fastest turning, and how suddenly it comes
  const felt = (p, kmh, steer) => {
    rolling(p, kmh);
    let turn = 0,
      jerk = 0,
      was = 0;
    run(
      p,
      1.5,
      (s, q) => pedals({ steer: steer(s), throttle: cruise(q, kmh) }),
      (s, q) => {
        turn = Math.max(turn, Math.abs(q.r));
        jerk = Math.max(jerk, Math.abs(q.r - was));
        was = q.r;
      },
    );
    return [turn, jerk];
  };
  for (const c of CARS)
    for (const kmh of [100, 140, 180])
      for (const [name, steer] of Object.entries({
        'a stick a little to the side': () => 0.15,
        'and a little further': () => 0.3,
        // up for a tenth of a second and down again, as in input.js
        'a tapped key': (s) => (s < 0.1 ? s * 4.2 : Math.max(0, 0.42 - (s - 0.1) * 6.5)),
        'a restless thumb': (s) => 0.12 * Math.sin(s * 9) + 0.08 * Math.sin(s * 31),
      })) {
        const [now, was] = [make, plain].map((f) => felt(f(c), kmh, steer));
        now.forEach((v, i) => assert.ok(v < was[i] * 1.05, `${c.id} at ${kmh}, ${name}: ${now}, before ${was}`));
      }
});
test('a drift knows nothing of the extra grip', () => {
  for (const c of CARS)
    for (const kmh of [60, 80, 120])
      for (const more of [{ drift: 1 }, {}]) {
        const [now, was] = [make, plain].map((f) => {
          const p = f(c),
            l = slide(p, kmh, 0.7, 2, more),
            end = back(p, pedals({ throttle: 0.6 }));
          return { angle: l.at(-1), kmh: p.kmh, at: end.at };
        });
        for (const [k, most] of [
          ['angle', 1],
          ['kmh', 2],
          ['at', 0.05],
        ])
          within(now[k] - was[k], -most, most, `${c.id} at ${kmh} ${JSON.stringify(more)}: ${k} against before`);
      }
});
test('follows the hands without swinging past, and never pushes wide', () => {
  for (const c of CARS)
    for (const v of [30, 50, 80, 130, 180])
      for (const steer of [0.3, 1, -1]) {
        const p = rolling(make(c), v),
          l = [];
        run(
          p,
          2,
          (s, q) => pedals({ steer, throttle: Math.max(0, (v - q.kmh) * 0.1) }),
          (s, q) => {
            l.push(Math.abs(q.r));
            const wheel = (q.vf * Math.tan(q.steer)) / (q.k.a + q.k.b);
            if (s > 0.3) assert.ok(q.r / wheel > 0.75, `${c.id} at ${v}: turns ${q.r} of ${wheel}`);
          },
        );
        const end = l.slice(60).reduce((a, b) => a + b, 0) / l.slice(60).length;
        assert.ok(Math.max(...l.slice(0, 60)) < end * 1.12, `${c.id} at ${v}: ${Math.max(...l)} then ${end}`);
      }
});
test('full brakes in a bend keep the nose in front', () => {
  for (const c of CARS)
    for (const stability of ['on', 'off'])
      assert.ok(figure('brake in bend °', c, { entry: 'handbrake', stability }) < 12, `${c.id} ${stability}`);
});
test('a tap on the handbrake starts a drift that swings out quickly but smoothly', () => {
  for (const c of CARS)
    for (const v of [60, 80, 100, 140])
      for (const steer of [0.5, 1]) {
        const p = make(c),
          l = slide(p, v, steer, 2);
        assert.ok(l[24] > 20, `${c.id} at ${v}: ${l[24]} after 0.4 s`);
        l.forEach((a, i) => i && assert.ok(Math.abs(a - l[i - 1]) < 3.2, `${c.id} at ${v} snaps: ${l[i - 1]} to ${a}`));
        // settles, and does not hunt for its angle
        assert.ok(Math.max(...l) - l.at(-1) < 3, `${c.id} at ${v}: ${Math.max(...l)} then ${l.at(-1)}`);
      }
});
test('throttle and a steady wheel hold it, the wheel sets the angle, and it keeps its speed', () => {
  for (const c of CARS) {
    const angles = [0.25, 0.4, 0.55, 0.75, 1].map((s) => slide(make(c), 90, s, 4).at(-1));
    rising(angles, `${c.id} angles`, 2);
    within(angles[0], 12, 22, `${c.id} least`);
    within(angles.at(-1), 38, 55, `${c.id} most`);
    for (const s of [0.3, 0.6, 1]) {
      const p = make(c),
        q = make(c);
      slide(p, 90, s);
      within(p.kmh, 90 * 0.85, 115, `${c.id} speed at ${s}`);
      slide(q, 90, s, 3, { nitro: 1 });
      assert.ok(q.kmh > p.kmh + 12, `${c.id}: nitrous ${q.kmh} against ${p.kmh}`);
    }
    const l = slide(make(c), 80, 0.6, 20);
    assert.ok(Math.min(...l.slice(60)) > 20, `${c.id} lets go of a drift`);
    // the wheel while it slides, not only at the start
    const p = make(c);
    slide(p, 90, 0.3);
    run(p, 1.2, pedals({ steer: 1, throttle: 1 }));
    const wide = slip(p);
    run(p, 1.2, pedals({ steer: 0.3, throttle: 1 }));
    assert.ok(wide > slip(p) + 12 && slip(p) > 12, `${wide} ${slip(p)}`);
  }
});
test('a drift can be driven round a bend of 40 m and round a street corner', () => {
  for (const c of CARS)
    for (const [radius, kmh, arc] of [
      [40, 66, Math.PI],
      [22, 50, Math.PI / 2],
    ]) {
      // straight on to x = 0, then round the point (0, radius), then straight on again
      const p = make(c);
      rolling(p, kmh);
      p.x = -12;
      let off = 0,
        least = 99;
      const line = (q) => {
          const a = (Math.atan2(q.x, radius - q.z) + 2 * Math.PI) % (2 * Math.PI);
          if (q.x < 0 && q.z < radius) return { out: -q.z, dir: 0, a: 0 };
          if (a < arc) return { out: Math.hypot(q.x, q.z - radius) - radius, dir: a, a };
          const ex = Math.cos(arc),
            ey = Math.sin(arc),
            px = radius * Math.sin(arc),
            pz = radius - radius * Math.cos(arc);
          return { out: (q.x - px) * ey - (q.z - pz) * ex, dir: arc, a: arc };
        },
        end = run(
          p,
          9,
          (s, q) => {
            const l = line(q),
              course = Math.atan2(q.vz, q.vx),
              d = Math.atan2(Math.sin(l.dir - course), Math.cos(l.dir - course)),
              hold = l.a > 0 && l.a < arc ? 0.55 : 0;
            return pedals({
              steer: Math.max(-1, Math.min(1, hold + d * 2.2 + l.out * 0.12)),
              throttle: q.kmh < kmh || l.a >= arc ? 1 : 0.35,
              handbrake: q.x > -5 && s < 0.9 ? 1 : 0,
            });
          },
          (s, q) => {
            const l = line(q);
            off = Math.max(off, Math.abs(l.out));
            if (l.a > arc * 0.35 && l.a < arc * 0.8) least = Math.min(least, slip(q));
            return l.a >= arc && Math.abs(slip(q)) < 3 && Math.abs(l.out) < 1.5;
          },
        );
      assert.ok(off < 3.5, `${c.id}, ${radius} m: ${off} m off the line`);
      assert.ok(least > 14, `${c.id}, ${radius} m: only ${least}`);
      assert.ok(end < 8.9, `${c.id}, ${radius} m: never straight again`);
    }
});
test('with the Drift button held, steering over throws the car into a drift the other way', () => {
  for (const c of CARS) {
    const p = make(c);
    slide(p, 80, 0.8, 1.5, { drift: 1 });
    const was = slip(p),
      l = [];
    run(p, 1.1, pedals({ steer: -0.8, throttle: 1, drift: 1 }), (s, q) => void l.push(slip(q)));
    assert.ok(was > 25 && l.at(-1) < -25, `${c.id}: ${was} to ${l.at(-1)}`);
    // one move: always further over, never stopping in the middle
    const cross = l.findIndex((a) => a < -20);
    l.slice(6, cross).forEach((a, i) => i && assert.ok(a < l[5 + i] - 0.5, `${c.id} stops at ${a}`));
    assert.ok(cross / 60 < 0.85, `${c.id}: ${cross / 60} s`);
  }
});
test('without the button, steering against it only ends it, however hard and at any throttle', () => {
  for (const c of CARS)
    for (const v of [60, 80, 120])
      for (const steer of [-0.3, -0.6, -1])
        for (const throttle of [0.3, 1]) {
          const p = make(c);
          slide(p, v, 0.7, 2);
          const side = Math.sign(slip(p)),
            // somebody who sees that it is straight a sixth of a second late
            seen = [];
          let done = false;
          const a = back(p, (s, q) => {
            seen.push(slip(q) * side);
            done ||= (seen.at(-10) ?? 99) < 8;
            return pedals({ steer: done ? 0 : steer, throttle });
          });
          within(a.at, 0.3, 0.75, `${c.id} at ${v}, ${steer}, straight after`);
          assert.ok(a.over < 3, `${c.id} at ${v}, ${steer}: ${a.over} past the middle`);
        }
});
test('the Drift button: the car drifts as long as it is held, and not a moment longer', () => {
  for (const c of CARS)
    for (const v of [60, 80, 120])
      for (const side of [1, -1]) {
        const p = rolling(make(c), v),
          l = [];
        run(
          p,
          4,
          // into the bend, then a straight wheel, then a little against it: always sideways, and never as far as with the wheel turned
          (s) => pedals({ steer: side * (s < 1.5 ? 0.8 : s < 2.7 ? 0 : -0.15), throttle: 1, drift: 1 }),
          (s, q) => void l.push(slip(q) * side),
        );
        const [wide, straight, against] = [85, 158, 235].map((i) => l[i]);
        assert.ok(
          wide > straight + 12 && straight > against + 2 && against > 4,
          `${c.id} at ${v}: ${wide} ${straight} ${against}`,
        );
        // let go of the button alone: hands and foot stay as they are
        for (const o of [
          { steer: 0.7 * side, throttle: 1 },
          { steer: 0, throttle: 1 },
          { steer: -0.6 * side, throttle: 1 },
          { steer: 0.7 * side },
        ]) {
          const q = rolling(make(c), v);
          run(q, 1.6, pedals({ steer: side * 0.7, throttle: 1, drift: 1 }));
          assert.ok(slip(q) * side > 20);
          let t = 0,
            over = 0;
          run(q, 1.2, pedals(o), (s, w) => {
            over = Math.max(over, -slip(w) * side);
            if (Math.abs(slip(w)) > 6) t = s + 1 / 60;
          });
          assert.ok(t < 0.5 && over < 6, `${c.id} at ${v}, ${JSON.stringify(o)}: ${t} s, ${over} past the middle`);
        }
        // on and off again with a straight wheel does nothing at all
        const calm = rolling(make(c), v);
        run(calm, 1, pedals({ throttle: 1, drift: 1 }));
        assert.ok(Math.abs(slip(calm)) < 1);
      }
});
test('in a drift the front wheels lead and the rear ones spin', () => {
  const course = (q) => Math.atan2(q.vr + q.k.a * q.r, q.vf) + q.h;
  for (const c of CARS) {
    const p = rolling(make(c), 80);
    run(p, 0.5, pedals({ steer: 0.6, throttle: 0.6 }));
    const rear = (q) => Math.atan2(q.vr - q.k.b * q.r, q.vf) + q.h,
      from = [course(p), rear(p)],
      nose = [0];
    let tail = 0;
    // the front axle goes on evenly round its bend, without a jump and without a halt, while the tail swings out behind it
    run(p, 0.5, pedals({ steer: 0.6, throttle: 1, drift: 1 }), (s, q) => {
      nose.push((course(q) - from[0]) * DEG);
      tail = Math.min(tail, (rear(q) - from[1]) * DEG);
    });
    for (let i = 6; i < nose.length; i++)
      within(nose[i] - nose[i - 6], 0.8, 3.6, `${c.id}: front axle in a tenth of a second`);
    assert.ok(tail < -3, `${c.id}: the tail swings ${tail}`);
    assert.ok(p.turns[1] > p.turns[0] * 1.25, 'the rear wheels spin');
    const at = (steer) => {
      const q = rolling(make(c), 80);
      run(q, 1.5, pedals({ steer: 0.6, throttle: 1, drift: 1 }));
      const began = course(q);
      run(q, 1, pedals({ steer, throttle: 1, drift: 1 }));
      return (course(q) - began) * DEG;
    };
    rising([-0.4, 0, 0.5, 1].map(at), `${c.id}: the hands bend the way it goes`, 4);
    // less throttle, less angle, without losing it
    const angle = (throttle) => {
      const q = rolling(make(c), 90);
      run(q, 2, (s) => pedals({ steer: 0.7, throttle: s < 1 ? 1 : throttle, drift: 1 }));
      return slip(q);
    };
    rising([0.3, 0.55, 1].map(angle), `${c.id}: the foot adds to the angle`, 1.5);
    run(p, 0.2, pedals({ handbrake: 1 }));
    assert.equal(p.turns[1], 0, 'the lever holds them');
  }
});
test('comes back when the wheel is let go, when the throttle is lifted, and when it gets slow', () => {
  for (const c of CARS)
    for (const v of [60, 90, 130]) {
      const free = make(c),
        lift = make(c);
      slide(free, v);
      slide(lift, v);
      const a = back(free, pedals({ throttle: 0.6 })),
        b = back(lift, pedals({ steer: 0.3 }));
      within(a.at, 0.4, 0.9, `${c.id} at ${v}`);
      assert.ok(a.over < 6, `${c.id} at ${v} swings ${a.over} past`);
      let t = 0;
      slide(lift, v);
      t = run(lift, 4, pedals({ steer: 0.6 }), (s, q) => slip(q) < 6);
      within(t, 0.5, 1.4, `${c.id} at ${v} after lifting`);
      assert.ok(b.over < 6);
    }
  const p = make(DAK);
  slide(p, 60);
  run(p, 8, pedals({ steer: 0.6, throttle: 0.3, brake: 0.3 }), (s, q) => q.kmh < 21);
  assert.ok(Math.abs(slip(p)) < 12, `${slip(p)} at ${p.kmh}`);
});
test('a handbrake turn comes round in a street, and only once', () => {
  for (const c of CARS)
    for (const v of [45, 55, 65])
      for (const steer of [1, -1]) {
        const p = rolling(make(c), v);
        run(p, 3, pedals({ steer, handbrake: 1 }));
        within(turned(p) * steer, 150, 200, `${c.id} at ${v}`);
        assert.ok(Math.abs(p.z) < 5 && p.x < 24, `${c.id} at ${v} needs ${p.x} by ${p.z} m`);
        run(p, 2, pedals({ throttle: 1 }));
        assert.ok(p.kmh > 40 && Math.abs(slip(p)) < 3, 'drives away');
      }
});
test('the Drift button of the touch screen, which brings the throttle along, turns a slow car round and leaves a fast drift alone', () => {
  for (const c of CARS)
    for (const steer of [1, -1]) {
      const p = rolling(make(c), 38);
      run(p, 1.3, pedals({ steer, handbrake: 1, drift: 1, throttle: 1 }));
      within(turned(p) * steer, 150, 200, `${c.id} at 38`);
      const q = rolling(make(c), 80);
      let most = 0;
      run(
        q,
        9,
        pedals({ steer, handbrake: 1, drift: 1, throttle: 1 }),
        (t, w) => void (most = Math.max(most, Math.abs(slip(w)))),
      );
      assert.ok(most < 75, `${c.id} thrown round out of a long drift: ${most}`);
    }
});
test('nothing spins the car while stability control is on', () => {
  for (const c of [GT, DAK, { ...DAK, tune: { balance: 5, steering: 5, traction: 'off', entry: 'both' } }])
    for (let seed = 1; seed < 7; seed++) {
      let s = seed * 7919,
        i = pedals({}),
        meant = -9;
      const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647,
        p = make(c);
      run(
        p,
        150,
        (t, q) => {
          if (rnd() < 0.05)
            i = pedals({
              throttle: rnd() < 0.7 ? 1 : 0,
              brake: rnd() < 0.15 ? 1 : 0,
              steer: Math.max(-1, Math.min(1, rnd() * 3 - 1.5)),
              handbrake: rnd() < 0.2 ? 1 : 0,
              drift: rnd() < 0.2 ? 1 : 0,
              nitro: rnd() < 0.3 ? 1 : 0,
            });
          // a handbrake turn is asked for: lever, wheel, and no throttle or very slow
          if (i.handbrake && q.kmh < (i.throttle < 0.3 ? 72 : 46)) meant = t;
          return i;
        },
        (t, q) => {
          if (q.kmh > 15 && q.vf > 0 && t - meant > 2)
            assert.ok(Math.abs(slip(q)) < 75, `${c.id} seed ${seed} at ${t.toFixed(1)} s: ${slip(q)} at ${q.kmh}`);
          if (q.kmh > 45 && t - meant > 2) assert.ok(q.vf > 0, `${c.id} seed ${seed}: backwards at ${q.kmh}`);
        },
      );
    }
});
test('taps on the pedals start a drift where that is chosen, and only there', () => {
  for (const c of CARS)
    for (const t of [0.1, 0.2, 0.3, 0.4]) {
      const f = (pedal, entry, steer, more) => tap(pedal, t, steer)(make(c, { entry, ...more }));
      if (t < 0.35)
        for (const e of ['brake', 'both']) assert.ok(f('brake', e) > 20, `${c.id} brake ${t} ${e}: ${f('brake', e)}`);
      for (const e of ['gas', 'both']) assert.ok(f('gas', e) > 20, `${c.id} gas ${t} ${e}: ${f('gas', e)}`);
      for (const [q, e] of [
        ['brake', 'handbrake'],
        ['gas', 'handbrake'],
        ['gas', 'brake'],
        ['brake', 'both', 0],
        ['gas', 'both', 0],
      ]) {
        // traction control on: back on the gas in a low gear, the engine alone may swing the tail of the Dakkhan, which is another matter
        const a = f(q, e, e === 'both' ? 0 : 0.7, { traction: 'on' });
        assert.ok(a < 10, `${c.id} ${q} ${t} ${e}: ${a}`);
      }
    }
  // braking before a bend and turning in on the brakes, then out of it on the throttle
  for (const c of CARS)
    for (const t of [0.2, 0.6, 1.2]) {
      const p = rolling(make(c, { entry: 'both' }), 110);
      run(
        p,
        3,
        (s) => pedals({ steer: s < t - 0.1 ? 0 : 0.7, brake: s < t ? 1 : 0, throttle: s < t ? 0 : 0.7 }),
        (s, q) => void assert.ok(Math.abs(slip(q)) < 12, `${c.id} after ${t} s of braking: ${slip(q)}`),
      );
    }
});
test('every setting does what it says, all the way, and both ends can be driven', () => {
  const ends = [-5, -2, 0, 2, 5];
  for (const c of CARS) {
    const each = (id, f, vals = ends) => vals.map((v) => f({ [id]: v }));
    falling(
      each('balance', (t) => figure('g at 80', c, t)),
      'grip over balance',
      0.015,
    );
    rising(
      each('balance', (t) => Math.max(...slide(make(c, t), 90, 0.8, 3))),
      'angle over balance',
      2,
    );
    assert.ok(Math.abs(slide(make(c, { balance: -5 }), 90, 0.8, 4).at(-1)) < 8, 'a drift set up for grip ends early');
    assert.ok(slide(make(c, { balance: 5 }), 90, 0.8, 10).at(-1) > 35);
    rising(
      each('balance', (t) => {
        const p = make(c, t);
        slide(p, 90, 0.8, 1.2);
        return back(p, pedals({ throttle: 0.6 })).at;
      }),
      'time to come back over balance',
    );
    falling(
      each('steering', (t) => figure('answers s', c, t), [-5, 0, 5]),
      'answer over steering',
      0.01,
    );
    rising(
      // how far round with the wheel turned a good half
      each('steering', (t) => {
        const p = rolling(make(c, t), 80);
        run(p, 1, (s, q) => pedals({ steer: 0.6, throttle: cruise(q, 80) }));
        return p.h;
      }),
      'reach over steering',
      0.015,
    );
    rising(
      each('downforce', (t) => figure('g at 130', c, t)),
      'grip over downforce',
      0.02,
    );
    falling(
      each('downforce', (t) => figure('top', c, t)),
      'top speed over downforce',
      1,
    );
    const top = figure('top', c),
      range = figure('top', c, { downforce: -5 }) - figure('top', c, { downforce: 5 });
    within(range / top, 0.036, 0.064, 'range of the top speed');
    const spin = (traction) => {
      const p = make(c, { traction });
      p.reset(0, 0, 0);
      let w = 0;
      run(p, 1, pedals({ throttle: 1 }), (s, q) => void (w = Math.max(w, q.wheelspin)));
      return w;
    };
    within(spin('off'), 0.4, 3, 'wheelspin off');
    within(spin('sport'), 0.1, 0.3, 'wheelspin sport');
    assert.equal(spin('on'), 0);
    const power = (traction, balance = 0) => figure('power slide °', c, { traction, balance });
    within(power('off'), 15, 35, 'power slide off');
    within(power('sport'), 8, 24, 'power slide sport');
    assert.ok(power('on') < 6 && power('off') > power('sport') + 5);
    rising(
      [-5, 0, 5].map((b) => power('off', b)),
      'power slide over balance',
      3,
    );
    // the two ends of everything: round a bend and straight on again
    for (const balance of [-5, 5])
      for (const steering of [-5, 5])
        for (const traction of ['on', 'off']) {
          const p = rolling(make(c, { balance, steering, traction, stability: 'off' }), 70);
          run(p, 2, pedals({ steer: 0.7, throttle: 0.6 }));
          run(p, 1.5, pedals({ throttle: 0.6 }));
          assert.ok(Math.abs(slip(p)) < 3 && Math.abs(p.r) < 0.05 && p.kmh > 60, `${balance} ${steering} ${traction}`);
        }
  }
});
test('without stability control too much is too much', () => {
  const greedy = (c, stability) => Math.max(...slide(make(c, { stability }), 90, 1, 3));
  for (const c of CARS) {
    assert.ok(greedy(c, 'off') > 100, `${c.id} ${greedy(c, 'off')}`);
    assert.ok(greedy(c, 'on') < 60);
    // but one who is careful with the wheel holds it
    within(slide(make(c, { stability: 'off' }), 90, 0.7, 8).at(-1), 20, 50, 'held by hand');
  }
});
test('the two cars are not the same car', () => {
  const f = (n) => [GT, DAK].map((c) => figure(n, c));
  let [a, b] = f('drift °');
  assert.ok(b > a + 6);
  [a, b] = f('straight after s');
  assert.ok(b > a + 0.05);
  const lean = [GT, DAK].map((c) => {
    const p = rolling(make(c), 80);
    run(p, 3, (s, q) => pedals({ steer: 1, throttle: cruise(q, 80) }));
    return -p.sway.roll * DEG;
  });
  within(lean[0], 2.5, 3.5, 'lean of the plain car');
  within(lean[1], 4, 5, 'lean of the Dakkhan');
});
test('stands still, pulls away, and reverses the right way round', () => {
  for (const c of CARS) {
    const p = make(c);
    run(p, 3, pedals({ steer: 1 }));
    assert.ok(Math.hypot(p.x, p.z) < 1e-6 && Math.abs(p.h) < 1e-6);
    let last = 0;
    run(p, 3, pedals({ steer: 1, throttle: 0.5 }), (s, q) => {
      assert.ok(Math.abs(q.r - last) < 0.25, `jerks at ${s}`);
      last = q.r;
    });
    assert.ok(p.h > 1);
    p.reset(0, 0, 0);
    run(p, 4, pedals({ brake: 1, steer: 0.5 }));
    within(p.kmh, 34, 42, 'reversing');
    assert.ok(p.vf < 0 && p.h < -0.8, 'the tail goes to the right');
    run(p, 4, pedals({ throttle: 0.6, steer: 0 }));
    assert.ok(p.vf > 5);
    run(p, 6, (s, q) => pedals({ brake: q.vf > 1.3 ? 1 : 0 }));
    const { x, z, h } = p;
    run(p, 2, pedals({}));
    assert.ok(Math.hypot(p.x - x, p.z - z) < 0.02 && Math.abs(p.h - h) < 1e-3 && p.speed < 0.01, `${p.speed}`);
  }
});
test('left mirrors right in everything', () => {
  for (const c of CARS)
    for (const tune of [{}, { balance: 5, traction: 'off', stability: 'off', entry: 'both' }]) {
      const go = (side) => {
        const p = rolling(make(c, tune), 70);
        run(p, 12, (s) => {
          const k = Math.floor(s / 0.4);
          return pedals({
            steer: side * [1, 1, -0.6, 0, 0.3, -1, -1][k % 7],
            throttle: k % 5 ? 1 : 0,
            brake: k % 11 === 6 ? 1 : 0,
            handbrake: k % 9 === 1 ? 1 : 0,
            drift: k % 8 === 2 || k % 8 === 3 ? 1 : 0,
            nitro: k % 13 === 4 ? 1 : 0,
          });
        });
        return p;
      };
      const a = go(1),
        b = go(-1);
      assert.ok(Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.z + b.z) < 1e-6 && Math.abs(a.h + b.h) < 1e-6);
    }
});
test('a footpath costs a little grip and speed', () => {
  const bad = { offroad: () => 0.5 };
  const go = (world) => {
    const p = rolling(make(GT), 80);
    run(p, 2, pedals({ steer: 1, throttle: 0.4 }), undefined, world);
    return p;
  };
  const a = go(),
    b = go(bad);
  within(b.h / a.h, 0.75, 0.95, 'turns');
  within(b.kmh / a.kmh, 0.85, 0.995, 'speed');
});
test('a knock turns the car, and it finds back', () => {
  const p = rolling(make(GT), 70);
  run(p, 0.5, pedals({ throttle: 0.5 }));
  p.r += 2;
  let far = 0;
  run(p, 2, pedals({ throttle: 0.5 }), (s, q) => void (far = Math.max(far, slip(q))));
  within(far, 4, 40, 'pushed round');
  assert.ok(Math.abs(slip(p)) < 1);
});
test('what is seen and heard fits', () => {
  for (const c of CARS) {
    const p = make(c);
    slide(p, 90, 0.7);
    within(p.skid[1], 0.6, 1, 'marks of a drift');
    assert.ok(Math.abs(p.slipR) > 0.3 && p.aid.tc < 0.05 && p.aid.esc < 0.05);
    assert.ok(p.steer < -0.1, 'steers against it');
    rolling(p, 80);
    run(p, 2, (s, q) => pedals({ steer: 1, throttle: cruise(q, 80) }));
    assert.ok(p.skid[1] < 0.08 && p.skid[0] < 0.08 && p.aid.esc < 0.05);
    rolling(p, 80);
    run(p, 0.6, pedals({ brake: 1 }));
    assert.ok(p.sway.pitch < -0.02, 'nose down');
    p.reset(0, 0, 0);
    let tc = 0;
    run(p, 0.6, pedals({ throttle: 1 }), (s, q) => void (tc = Math.max(tc, q.aid.tc)));
    assert.ok(p.sway.pitch > 0.02 && tc > 0.5, 'tail down, traction control at work');
  }
});
