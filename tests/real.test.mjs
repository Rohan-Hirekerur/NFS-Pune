// How realistic driving has to feel, as numbers. The manoeuvres are those of tools/handling.mjs; angles in degrees, speeds in km/h, own setup unless it is named.
import test from 'node:test';
import assert from 'node:assert/strict';
import { make as build, run, rolling, pedals, cruise, radius, corner, TESTS } from '../tools/handling.mjs';
import { CARS, carById } from '../src/vehicle/cars.js';
const DEG = 180 / Math.PI,
  G = 9.81,
  // a car without values of its own: what every new one starts from
  GT = { id: 'plain', name: 'the plain car', spec: {} },
  [DAK, MAV] = ['retro', 'maval'].map(carById),
  BARE = { traction: 'off', stability: 'off', abs: 'off' },
  make = (car, tune) => build(car, 'real', tune),
  figure = (name, car, tune) => TESTS[name](make(car, tune)),
  within = (v, a, b, what) => assert.ok(v >= a && v <= b, `${what}: ${v.toFixed(2)}, should be ${a} to ${b}`),
  rising = (l, what, least = 0) =>
    l.forEach((v, i) => i && assert.ok(v > l[i - 1] + least, `${what}: ${l.map((x) => x.toFixed(2)).join(' ')}`));
// how far the nose is to the right of the way the car goes, also past 90 degrees
const slip = (p) => (p.speed > 2 ? -Math.atan2(p.vr, p.vf) * DEG : 0),
  most = (p, t, drive, of = (q) => Math.abs(slip(q)), world) => {
    let m = 0;
    run(p, t, drive, (s, q) => void (m = Math.max(m, of(q))), world);
    return m;
  };
// Full throttle out of a bend. Without counter-steer, unless `driver` takes over
const power = (car, tune, kmh = 40, t = 2) => {
  const p = rolling(make(car, tune), kmh);
  let at = 0;
  const max = most(
    p,
    0.8 + t,
    (s, q) => pedals({ steer: 0.7, throttle: s > 0.8 ? 1 : cruise(q, kmh) }),
    (q) => Math.abs(slip(q)),
  );
  rolling(p, kmh);
  run(
    p,
    0.8 + t,
    (s, q) => pedals({ steer: 0.7, throttle: s > 0.8 ? 1 : cruise(q, kmh) }),
    (s, q) => {
      if (!at && slip(q) > 15) at = s - 0.8;
    },
  );
  return { max, at };
};
// Holds a slide with a thumb: no quicker than from the middle to the end in a sixth of a second, and never looking ahead
const thumb = (angle) => {
  let steer = 0;
  return (s, q) => {
    const over = (angle - slip(q)) / DEG,
      turns = q.ay / Math.max(q.speed, 4) - q.r,
      want = s < 0.8 ? 0.7 : Math.max(-1, Math.min(1, 3 * over + 1.5 * turns));
    steer += Math.max(-0.1, Math.min(0.1, want - steer));
    return pedals({ steer, throttle: s < 0.8 ? cruise(q, 50) : Math.max(0.2, Math.min(1, 0.75 + over * 2)) });
  };
};
const dice = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
// Somebody who presses anything at any time
const chaos = (seed, { handbrake = false } = {}) => {
  const d = dice(seed);
  let i = pedals({}),
    next = 0,
    key = 0,
    steer = 0;
  return (s) => {
    if (s >= next) {
      next = s + 0.2 + d() * 1.6;
      const f = d();
      key = d() < 0.3 ? 0 : Math.max(-1, Math.min(1, (d() * 2 - 1) * 1.6));
      i = pedals({
        throttle: f < 0.6 ? 1 : f < 0.7 ? 0.4 : 0,
        brake: f > 0.8 ? 1 : 0,
        nitro: d() < 0.1 ? 1 : 0,
        handbrake: handbrake && d() < 0.15 ? 1 : 0,
        drift: d() < 0.15 ? 1 : 0,
      });
    }
    steer += Math.max(-0.07, Math.min(0.07, key - steer));
    i.steer = steer;
    return i;
  };
};

test('real: pulls away, stops and runs out of breath like the cars they are', () => {
  within(figure('0-100 s', GT), 4.2, 5, 'plain 0-100');
  within(figure('0-100 s', DAK, { traction: 'on' }), 6.4, 7.4, 'Dakkhan 0-100');
  within(figure('top', GT), 250, 265, 'plain top');
  within(figure('top', DAK), 220, 235, 'Dakkhan top');
  for (const [car, a, b] of [
    [GT, 40, 46],
    [DAK, 45, 51],
  ]) {
    const on = figure('100-0 m', car),
      off = figure('100-0 m', car, { abs: 'off' });
    within(on, a, b, `${car.name} 100-0`);
    assert.ok(off > on + 3, `${car.name}: locked wheels stop in ${off.toFixed(1)} m, ABS in ${on.toFixed(1)}`);
  }
});
test('real: grip in bends, and a wheel that answers without swinging', () => {
  for (const [car, a, b] of [
    [GT, 1, 1.2],
    [DAK, 0.9, 1.05],
  ]) {
    const slow = figure('g at 50', car),
      mid = figure('g at 80', car),
      fast = figure('g at 130', car);
    within(slow, a, b, `${car.name} g at 50`);
    within(mid, a, b, `${car.name} g at 80`);
    assert.ok(fast > mid, 'downforce helps');
    within(figure('answers s', car), 0.17, 0.35, `${car.name} answers`);
    // after the first second the turning rate stays where it is
    const p = rolling(make(car), 80),
      l = [];
    run(
      p,
      4,
      (s, q) => pedals({ steer: 0.5, throttle: cruise(q, 80) }),
      (s, q) => {
        if (s > 1.5) l.push(q.r);
      },
    );
    within(Math.max(...l) / Math.min(...l), 1, 1.35, `${car.name} swings`);
  }
});
// The same car without the extra grip of a turned wheel (#63): what was there before, to compare with
const plain = (car, tune) => {
  const p = make(car, tune);
  p.m.turn = 0;
  return p;
};
test('real: street corners can be driven, at every end of the settings', () => {
  for (const car of CARS) {
    within(radius(make(car), 50), 18.5, 21.5, `${car.name}: bend at 50`);
    within(radius(make(car), 80), 46, 53, `${car.name}: bend at 80`);
    assert.ok(figure('10 m bend km/h', car) > 33, `${car.name}: 10 m at ${figure('10 m bend km/h', car)}`);
    for (const id of ['balance', 'steering', 'downforce'])
      for (const v of [-5, 5])
        for (const kmh of [50, 80]) {
          const [now, was] = [make, plain].map((f) => radius(f(car, { [id]: v }), kmh));
          // a car set up to slide does so before the bend is over, and is caught by the stability control, so it gains less
          const most = id === 'balance' && v > 0 ? 0.97 : 0.85;
          assert.ok(now < was * most, `${car.name} ${id} ${v} at ${kmh}: ${now} m, before ${was}`);
        }
  }
});
test('real: braking into a corner helps the car round, and it does not slide', () => {
  for (const car of CARS)
    for (const abs of ['on', 'off'])
      for (const brake of [0.3, 0.6, 0.85]) {
        const go = (feet, f = make) => corner(f(car, { abs }), feet),
          steady = go((q) => ({ throttle: cruise(q, 80) })),
          late = go(() => ({ brake })),
          was = go(() => ({ brake }), plain),
          name = `${car.name}, ABS ${abs}, brake ${brake}`;
        assert.ok(late.far < steady.far * 0.85, `${name}: ${late.far} m against ${steady.far}`);
        assert.ok(late.far < was.far * 0.92, `${name}: ${late.far} m, before ${was.far}`);
        assert.ok(late.slide < 9, `${name}: slides ${late.slide}`);
      }
});
test('real: straight on at speed a small movement does no more than it did', () => {
  const felt = (p, kmh, steer) => {
    rolling(p, kmh);
    let was = 0,
      jerk = 0;
    const turn = most(
      p,
      1.5,
      (s, q) => pedals({ steer: steer(s), throttle: cruise(q, kmh) }),
      (q) => {
        jerk = Math.max(jerk, Math.abs(q.r - was));
        was = q.r;
        return Math.abs(q.r);
      },
    );
    return [turn, jerk];
  };
  for (const car of CARS)
    for (const kmh of [100, 140, 180])
      for (const [name, steer] of Object.entries({
        'a stick a little to the side': () => 0.15,
        'and a little further': () => 0.3,
        // up for a tenth of a second and down again, as in input.js
        'a tapped key': (s) => (s < 0.1 ? s * 4.2 : Math.max(0, 0.42 - (s - 0.1) * 6.5)),
        'a restless thumb': (s) => 0.12 * Math.sin(s * 9) + 0.08 * Math.sin(s * 31),
      })) {
        const [now, was] = [make, plain].map((f) => felt(f(car), kmh, steer));
        now.forEach((v, i) => assert.ok(v < was[i] * 1.05, `${car.name} at ${kmh}, ${name}: ${now}, before ${was}`));
      }
});
test('real: at the limit it runs wide and warns, with steady pedals and no helpers', () => {
  for (const car of CARS)
    for (const kmh of [50, 80, 130, 180])
      for (const throttle of [0, 0.3, 0.5]) {
        const p = rolling(make(car, BARE), kmh),
          a = most(
            p,
            8,
            (s) => pedals({ steer: Math.min(1, s / 3), throttle }),
            (q) => (q.kmh > 30 ? Math.abs(slip(q)) : 0),
          );
        assert.ok(a < 10, `${car.name} at ${kmh}, throttle ${throttle}: ${a.toFixed(1)}`);
      }
});
test('real: the weight moves, and the line follows it', () => {
  const tightens = (car, pedal) => {
    const bend = (change) => {
      const p = rolling(make(car, { stability: 'off' }), 100);
      run(p, 2, (s, q) =>
        s < 1.5 || !change ? pedals({ steer: 0.5, throttle: cruise(q, 100) }) : pedals({ steer: 0.5, ...change }),
      );
      return p.r / p.speed;
    };
    return bend(pedal) / bend(null);
  };
  const lift = [GT, DAK, MAV].map((c) => tightens(c, {}));
  assert.ok(lift[0] > 1.05, `lifting off: ${lift}`);
  assert.ok(lift[1] > lift[0], `more in the Dakkhan: ${lift}`);
  for (const car of CARS) {
    assert.ok(tightens(car, { brake: 0.3 }) > 1.2, 'braking late turns the car in');
    within(figure('brake in bend °', car), 0, 12, `${car.name} full brakes in a bend`);
    const p = rolling(make(car), 100);
    run(p, 0.6, pedals({ brake: 1 }));
    assert.ok(p.sway.pitch < -0.01, 'the nose goes down');
    const l = p.real.load;
    assert.ok(l[0] + l[1] > 1.6 * (l[2] + l[3]), 'the tail goes light');
    // four degrees for each g in the Dakkhan, and six in the Maval
    rolling(p, 80);
    run(p, 3, (s, q) => pedals({ steer: 1, throttle: cruise(q, 80) }));
    assert.ok(p.sway.roll < 0, 'turning right, the left side goes down');
    const [a, b] = { retro: [3.4, 4.6], maval: [5.4, 6.6] }[car.id];
    within((-p.sway.roll * DEG * G) / p.ay, a, b, `${car.name} leans`);
  }
});
test('real: the Dakkhan slides on the throttle, can be held there, and spins when nobody holds it', () => {
  const tune = { traction: 'off', stability: 'off' },
    dak = power(DAK, tune),
    gt = power(GT, tune);
  within(dak.at, 0.4, 1.2, 'seconds to 15 degrees');
  assert.ok(dak.max > 90, `spins: ${dak.max}`);
  assert.ok(gt.max < dak.max / 2 && (gt.at === 0 || gt.at > dak.at), `the plain car slides less: ${gt.max}`);
  for (const angle of [25, 30]) {
    const p = rolling(make(DAK, tune), 50);
    let lost = 0,
      n = 0;
    run(p, 8, thumb(angle), (s, q) => {
      if (s > 2.5) {
        n++;
        if (slip(q) < 20 || slip(q) > 40) lost++;
      }
    });
    assert.ok(lost < n * 0.05, `held at ${angle}: ${lost} of ${n} pictures outside 20 to 40`);
    assert.ok(p.kmh < 90, `a slide costs speed: ${p.kmh}`);
    // let go of everything and it comes straight without a swing to the other side
    const back = most(p, 3, pedals({}), (q) => -slip(q));
    assert.ok(back < 15 && Math.abs(slip(p)) < 3, `swings back ${back.toFixed(1)}`);
  }
});
test('real: traction control in three steps', () => {
  for (const kmh of [40, 60]) {
    const [on, sport, off] = ['on', 'sport', 'off'].map(
      (traction) => power(DAK, { traction, stability: 'off' }, kmh).max,
    );
    within(on, 0, 8, 'on');
    within(sport, 8, 16, 'sport');
    assert.ok(off > 40, `off: ${off}`);
  }
  // full throttle from rest: nothing spins, or everything does
  const start = (traction, nitro = 0) =>
    most(make(DAK, { traction }), 2, pedals({ throttle: 1, nitro }), (q) => q.wheelspin);
  assert.ok(start('on') < 0.05 && start('on', 1) < 0.05, 'on holds the wheels');
  assert.ok(start('off') > 1, 'off lets them spin');
  const [held, free] = ['on', 'off'].map((traction) => figure('0-100 s', DAK, { traction }));
  assert.ok(free > held + 0.2, `power has to be metered: ${free} against ${held}`);
});
test('real: the handbrake swings the tail round', () => {
  for (const car of CARS) {
    const p = rolling(make(car), 50);
    run(
      p,
      5,
      (s) => pedals({ steer: 1, handbrake: s > 0.15 ? 1 : 0 }),
      (s, q) => q.speed < 0.5,
    );
    assert.ok(p.h * DEG > 120, `${car.name} comes round by ${(p.h * DEG).toFixed(0)}`);
    rolling(p, 70);
    const a = most(p, 3, (s) => pedals({ steer: 0.6, throttle: 0.4, handbrake: s > 0.4 && s < 0.8 ? 1 : 0 }));
    within(a, 15, 45, `${car.name} a pull in a bend`);
    assert.ok(Math.abs(slip(p)) < 6, 'and the helpers catch it');
  }
});
// a drift with the button: into the bend, and then the wheel where `steer` says
const led = (p, kmh, steer, t = 3, more = {}, see = () => {}) => {
  rolling(p, kmh);
  run(
    p,
    t,
    (s) =>
      pedals({
        steer: s < 0.7 ? Math.max(0.6, Math.abs(steer)) * (Math.sign(steer) || 1) : steer,
        throttle: 1,
        drift: 1,
        ...more,
      }),
    see,
  );
  return p;
};
test('real: with the Drift button the front wheels hold and lead while the rear ones spin', () => {
  for (const car of CARS)
    for (const tune of [
      {},
      BARE,
      { balance: -5, steering: -5 },
      { balance: 5, steering: 5, traction: 'off', stability: 'off' },
    ])
      for (const kmh of [50, 80, 120]) {
        // at 120 the diesel of the Maval has little left to spin them with, so the wheel bends the way it goes less
        const tired = car === MAV && kmh === 120,
          went = [],
          angles = [0, 0.4, 0.7, 1].map((steer) => {
            let nose = 0,
              tail = 9,
              from = 0;
            const p = led(make(car, tune), kmh, steer, 3, {}, (s, q) => {
              if (s < 1.2) return;
              from ||= Math.atan2(q.vz, q.vx);
              nose = Math.max(nose, q.real.slip[0], q.real.slip[1]);
              tail = Math.min(tail, q.real.slip[2], q.real.slip[3]);
            });
            const name = `${car.name} ${JSON.stringify(tune)} at ${kmh}, wheel ${steer}`;
            assert.ok(nose < 1.05, `${name}: front slips ${nose}`);
            assert.ok(tail > (car === MAV && tune.balance === -5 ? 0.45 : 1), `${name}: rear slips only ${tail}`);
            if (steer < 0.5 && tune.balance !== -5)
              assert.ok(p.turns[1] > p.speed * (tired ? 1.05 : 1.08), `${name}: the rear wheels spin`);
            const turn = Math.atan2(p.vz, p.vx) - from;
            went.push(Math.atan2(Math.sin(turn), Math.cos(turn)) / p.speed);
            return slip(p);
          });
        rising(angles.slice(0, 3), `${car.name} at ${kmh} ${JSON.stringify(tune)}: the wheel sets the angle`, 2);
        // set up for grip and slow, the front tyres have nothing left for the last bit
        assert.ok(
          angles[3] > angles[2] + (tune.balance === -5 ? (car === MAV ? -1.5 : -1) : 3),
          `${car.name} at ${kmh}: ${angles}`,
        );
        // and there the Maval lets go of the last of its angle when the wheel is straight
        within(angles[0], car === MAV && tune.balance === -5 ? 4 : 5, 20, 'least');
        within(angles[3], 21, 50, 'most');
        assert.ok(
          went[3] > went[0] * (tired ? 1.05 : 1.2),
          `${car.name} at ${kmh}: the wheel tightens the bend: ${went}`,
        );
      }
  // half a throttle holds it as well, and none does not
  for (const car of CARS) {
    assert.ok(slip(led(make(car), 70, 0.6, 3, { throttle: 0.5 })) > 18, car.name);
    const p = make(car);
    let at = 0;
    led(p, 70, 0.6, 2, {}, (s, q) => void (at ||= slip(q) > 15 ? s : 0));
    within(at, 0.2, 0.8, `${car.name}: seconds until it stands across`);
    // steering well over throws it the other way
    run(p, 1.6, pedals({ steer: -0.8, throttle: 1, drift: 1 }));
    assert.ok(slip(p) < -18, `${car.name} to the other side: ${slip(p)}`);
  }
});
test('real: a drift knows nothing of the extra grip', () => {
  for (const car of CARS)
    for (const kmh of [60, 80, 120]) {
      const [now, was] = [make, plain].map((f) => {
        const p = led(f(car), kmh, 0.6, 2),
          angle = slip(p);
        let at = 0;
        run(p, 2, pedals({ throttle: 0.6 }), (s, q) => void (Math.abs(slip(q)) > 5 && (at = s)));
        return { angle, kmh: p.kmh, at };
      });
      for (const [k, far] of [
        ['angle', 1],
        ['kmh', 2],
        ['at', 0.05],
      ])
        within(now[k] - was[k], -far, far, `${car.name} at ${kmh}: ${k} against before`);
    }
});
test('real: letting go of the Drift button ends it, whatever the hands do and without a swing to the other side', () => {
  for (const car of CARS)
    for (const tune of [{}, BARE])
      for (const kmh of [50, 80, 120])
        for (const steer of [0, -0.5, -1])
          for (const throttle of [0, 0.6, 1]) {
            const p = led(make(car, tune), kmh, 0.6, 2),
              l = [];
            assert.ok(slip(p) > 15);
            let t = 0,
              over = 0;
            run(
              p,
              2.5,
              () => {
                l.push(slip(p));
                // steers against it until it is seen to be straight, a sixth of a second late
                return pedals({ throttle, steer: Math.min(...l.slice(0, Math.max(1, l.length - 10))) < 8 ? 0 : steer });
              },
              (s, q) => {
                if (Math.abs(slip(q)) > 5) t = s + 1 / 60;
                over = Math.max(over, -slip(q));
              },
            );
            assert.ok(
              t < 0.95 && over < 4,
              `${car.name} ${JSON.stringify(tune)} at ${kmh}, ${steer}, gas ${throttle}: ${t} s, ${over} past`,
            );
          }
});
test('real: a slide on the throttle ends when the wheel is straightened, as long as stability control is on', () => {
  // the Maval has no such slide: its front wheels pull it straight (its own test below)
  for (const car of [GT, DAK])
    for (const steer of [0, -0.7]) {
      const p = rolling(make(car, { traction: 'off' }), 75);
      run(p, 1.8, (s) =>
        pedals({ steer: s < 0.7 ? 0.9 : 0.5, throttle: s < 0.3 ? 0.4 : 1, handbrake: s < 0.3 ? 1 : 0 }),
      );
      assert.ok(slip(p) > 13, `${car.name}: ${slip(p)}`);
      let t = 0,
        over = 0;
      run(
        p,
        2,
        (s) => pedals({ steer: s < 0.4 ? steer : 0, throttle: 0.8 }),
        (s, q) => {
          if (Math.abs(slip(q)) > 5) t = s + 1 / 60;
          over = Math.max(over, -slip(q));
        },
      );
      assert.ok(t < 0.75 && over < 3, `${car.name}, ${steer}: ${t} s, ${over} past`);
    }
});
test('real: the one button of the touch screen is the handbrake when slow, and a drift when fast', () => {
  for (const car of CARS) {
    const p = rolling(make(car), 40);
    run(p, 4, pedals({ steer: 1, throttle: 1, handbrake: 1, drift: 1 }), (s, q) => q.speed < 0.5);
    assert.ok(p.h * DEG > 100, `${car.name} comes round by ${p.h * DEG}`);
    const q = led(make(car), 75, 0.7, 2, { handbrake: 1 });
    within(slip(q), 18, 45, car.name);
    assert.ok(q.turns[1] > q.vf * 1.05, 'the rear wheels spin and are not held');
  }
});
test('real: locked wheels go straight on, ABS steers', () => {
  for (const car of CARS) {
    const turned = (abs) => {
      const p = rolling(make(car, { abs, stability: 'off' }), 100);
      run(p, 1.5, (s) => pedals({ brake: 1, steer: s > 0.4 ? 1 : 0 }));
      return p;
    };
    const locked = turned('off');
    assert.ok(Math.abs(locked.h * DEG) < 4, `locked: ${locked.h * DEG}`);
    assert.ok(locked.skid[0] > 0.6 && locked.aid.abs === 0);
    const free = turned('on');
    assert.ok(free.h * DEG > 10 && free.aid.abs > 0.3 && free.skid[0] < 0.4, `ABS: ${free.h * DEG}`);
    run(locked, 0.5, pedals({ steer: 1 }));
    assert.ok(locked.r > 0.3, 'steers again as soon as the pedal is eased');
  }
});
test('real: without ABS the car turns under brakes, and only the last stretch of the pedal locks the wheels', () => {
  const stands = (q) => Math.min(q.real.w[0], q.real.w[1]) * q.k.wheelR < 0.2 * q.vf;
  for (const car of CARS)
    for (const balance of [-5, 0, 5])
      for (const kmh of [45, 60, 90]) {
        // brakes in a straight line, then turns in with the foot where it is: how far it comes round in a second, and whether a front wheel stood
        const into = (brake, more = {}, tune = {}) => {
          const p = rolling(make(car, { ...BARE, balance, ...tune }), kmh);
          let stood = 0;
          run(
            p,
            1.4,
            (s) => pedals({ brake, steer: s > 0.4 ? 1 : 0, ...more }),
            (s, q) => void (stood += q.kmh > 12 && stands(q) ? 1 : 0),
          );
          return { h: p.h * DEG, stood };
        };
        const name = `${car.name} at ${kmh}, balance ${balance}`,
          abs = into(0.85, {}, { abs: 'on' }).h;
        for (const [brake, more] of [
          [0.3, {}],
          [0.5, { throttle: 0.2 }],
          [0.7, {}],
          [0.85, {}],
          [1, { blunt: true }], // a key or a thumb, which know nothing but all of it
        ]) {
          const { h, stood } = into(brake, more);
          assert.ok(h > abs * 0.75, `${name}, pedal ${brake}: ${h.toFixed(0)} degrees, with ABS ${abs.toFixed(0)}`);
          assert.equal(stood, 0, `${name}, pedal ${brake}: a front wheel stood`);
        }
        const all = into(1);
        assert.ok(Math.abs(all.h) < 5 && all.stood > 20, `${name}, all of it: ${all.h.toFixed(0)}`);
      }
  // a wheel that stands turns again when the foot gives way a little
  for (const car of CARS) {
    const p = rolling(make(car, BARE), 80);
    run(p, 0.5, pedals({ brake: 1, steer: 1 }));
    assert.ok(stands(p));
    const t = run(p, 1, pedals({ brake: 0.8, steer: 1 }), (s, q) => q.real.w[0] * q.k.wheelR > 0.8 * q.vf);
    assert.ok(t < 0.2, `${car.name} rolls again after ${t.toFixed(2)} s`);
  }
});
test('real: a slide costs speed with the foot off the accelerator, more on the brake, and nothing extra with the foot down', () => {
  // put across at 60 km/h by 30 degrees: how much slower after a second, in g
  const slows = (car, hands) => {
    const p = rolling(make(car, BARE), 60);
    p.h = 30 / DEG;
    p.vf = p.vx * Math.cos(p.h);
    p.vr = -p.vx * Math.sin(p.h);
    run(p, 1, pedals(hands));
    return (60 - p.kmh) / 3.6 / G;
  };
  for (const car of CARS) {
    const [down, off, lever, foot] = [{ throttle: 0.5 }, {}, { handbrake: 1 }, { brake: 0.5, throttle: 0.2 }].map((h) =>
      slows(car, h),
    );
    assert.ok(down < 0.2, `${car.name}, foot down: ${down.toFixed(2)}`);
    within(off, 0.4, 0.6, `${car.name}, feet off`);
    within(lever, 0.5, 0.7, `${car.name}, handbrake`);
    within(foot, 0.62, 0.85, `${car.name}, on the brake with a little gas`);
    // and nothing of it in a clean bend
    const p = rolling(make(car, BARE), 60);
    run(p, 2, pedals({ steer: 1 }), (s, q) => assert.ok(q.real.scrub < 0.02, `${car.name} in a bend: ${q.real.scrub}`));
  }
});
test('real: the helpers catch whatever the pedals do, and without them nothing breaks', () => {
  for (const car of CARS) {
    // reversing is no slide
    const a = most(make(car), 120, chaos(7919), (q) => (q.vf > 0 || q.kmh > 45 ? Math.abs(slip(q)) : 0));
    assert.ok(a < 45, `${car.name} with helpers: ${a.toFixed(0)}`);
    for (const balance of [-5, 5]) {
      const p = make(car, { ...BARE, balance, steering: 5 });
      run(p, 120, chaos(104729, { handbrake: true }), (s, q) => {
        assert.ok(
          Number.isFinite(q.x + q.z + q.h + q.vf + q.r + q.rpm + q.sway.roll + q.skid[0] + q.wheelspin),
          'a number',
        );
        assert.ok(Math.hypot(q.ax, q.ay) < 1.4 * G && Math.abs(q.r) < 5 && q.kmh < 290, 'possible');
      });
      // the lever, because the brake drives backwards if the car was reversing just now
      const calm = run(p, 20, pedals({ handbrake: 1 }), (s, q) => q.speed < 0.3 && Math.abs(q.r) < 0.02);
      assert.ok(calm < 12, `comes to rest: ${calm}`);
    }
  }
});
test('real: every setting makes a difference, and both ends can be driven', () => {
  const all = [-5, 0, 5];
  for (const car of CARS) {
    const slides = all.map((balance) => power(car, { traction: 'off', stability: 'off', balance }).max);
    // four driven wheels and a diesel: the Maval slides on its throttle only when it is set up for it
    if (car === MAV) assert.ok(slides[0] < 5 && slides[1] < 5 && slides[2] > 15, `${car.name} balance: ${slides}`);
    else rising(slides, `${car.name} balance, slide`, 5);
    rising(
      all.map((balance) => figure('brake in bend °', car, { balance })),
      `${car.name} balance, braking in a bend`,
      0.5,
    );
    rising(
      all.map((steering) => -figure('answers s', car, { steering })),
      `${car.name} steering`,
      0.02,
    );
    rising(
      all.map((downforce) => figure('g at 130', car, { downforce })),
      `${car.name} downforce, grip`,
      0.015,
    );
    rising(
      all.map((downforce) => -figure('top', car, { downforce })),
      `${car.name} downforce, top`,
      5,
    );
    for (const balance of all)
      for (const steering of all) {
        const p = rolling(make(car, { balance, steering }), 110),
          a = most(p, 4, (s, q) => pedals({ steer: s < 0.5 ? 1 : s < 1.1 ? -1 : 0, throttle: cruise(q, 110) }));
        assert.ok(a < 20 && Math.abs(slip(p)) < 2, `${car.name} ${balance} ${steering} changes lanes: ${a.toFixed(1)}`);
      }
  }
});
test('real: calm at rest, in reverse and at walking pace', () => {
  for (const car of CARS) {
    const p = make(car);
    run(p, 3, pedals({}));
    assert.ok(p.speed < 1e-6 && Math.abs(p.x) < 1e-6 && Math.abs(p.sway.pitch) < 1e-6);
    // a push from the side does not leave it rocking
    p.vz = 1;
    p.r = 1;
    run(p, 1, pedals({}));
    assert.ok(p.speed < 0.01 && Math.abs(p.r) < 0.01);
    // full lock at walking pace
    p.reset(0, 0, 0);
    run(p, 8, (s, q) => pedals({ steer: 1, throttle: q.kmh < 6 ? 0.15 : 0 }));
    // as wide as the car is long between its axles
    within(p.speed / p.r / (p.k.a + p.k.b), 2.04, 2.31, `${car.name} turning circle`);
    // brakes to a stop, waits a moment, goes backwards, and the tail goes to the side the wheel points at
    rolling(p, 30);
    let stood = 0;
    run(p, 8, pedals({ brake: 1 }), (s, q) => void (stood += Math.abs(q.vf) < 0.4 ? 1 : 0));
    assert.ok(stood > 5, `stands for ${stood} pictures`);
    within(-p.vf * 3.6, 36, 43, `${car.name} backwards`);
    const h = p.h;
    run(p, 1, pedals({ brake: 1, steer: 0.5 }));
    assert.ok(p.h < h - 0.1, 'reversing with the wheel to the right swings the nose to the left');
    const t = run(p, 6, pedals({ throttle: 1 }), (s, q) => q.vf > 1);
    assert.ok(t < 3.5, `the throttle stops it and drives off: ${t}`);
  }
});
test('real: left is the mirror of right', () => {
  for (const car of CARS)
    for (const tune of [{}, BARE]) {
      const [a, b] = [1, -1].map((side) => {
        const p = rolling(make(car, tune), 70),
          d = chaos(31, { handbrake: true });
        run(p, 8, (s) => {
          const i = d(s);
          return { ...i, steer: i.steer * side };
        });
        return p;
      });
      assert.ok(Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.z + b.z) < 1e-6 && Math.abs(a.r + b.r) < 1e-6);
      assert.equal(a.gear, b.gear);
    }
});
test('real: off the road it grips less and rolls worse', () => {
  const stop = (off) => {
    const p = rolling(make(DAK), 60);
    run(p, 20, pedals({ brake: 1 }), (s, q) => q.speed < 0.4, { offroad: () => off });
    return p.x;
  };
  const coast = (off) => {
    const p = rolling(make(DAK), 40);
    run(p, 3, pedals({}), undefined, { offroad: () => off });
    return -p.kmh;
  };
  rising([0, 0.5, 1].map(stop), 'stopping', 1);
  rising([0, 0.5, 1].map(coast), 'coasting', 1);
});
test('real: marks, noise and lamps tell the truth', () => {
  for (const car of CARS) {
    const p = rolling(make(car), 80);
    run(p, 3, (s, q) => pedals({ steer: 1, throttle: cruise(q, 80) }));
    within(p.skid[0], 0.05, 0.35, `${car.name} at the limit`);
    rolling(p, 80);
    run(p, 1, (s, q) => pedals({ throttle: cruise(q, 80) }));
    assert.deepEqual([p.aid.tc, p.aid.abs, p.aid.esc], [0, 0, 0]);
    assert.ok(p.skid[0] < 0.01 && p.skid[1] < 0.01);
    rolling(p, 60);
    run(p, 0.6, pedals({ steer: 0.5, handbrake: 1 }));
    assert.ok(p.skid[1] > 0.6, 'locked rear wheels');
    // through half a minute of hard driving the lamps do not flicker
    rolling(p, 90);
    let n = 0,
      was = {};
    run(
      p,
      30,
      (s) => pedals({ steer: Math.sin(s * 1.3), throttle: s % 6 < 4 ? 1 : 0, brake: s % 6 > 4.5 ? 1 : 0 }),
      (s, q) => {
        for (const k in q.aid) {
          if (was[k] !== undefined && was[k] !== q.aid[k] > 0.05) n++;
          was[k] = q.aid[k] > 0.05;
        }
      },
    );
    assert.ok(n < 60, `${n} changes`);
  }
});
