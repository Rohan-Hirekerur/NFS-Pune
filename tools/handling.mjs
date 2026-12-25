// Drives every car through the same tests in both ways of driving, without a screen, and prints what it does: node tools/handling.mjs [car] [arcade|real] [setting=value ...]
// The last lines are crashes at 80 km/h: the speed that is left.
// The tests in tests/ use the same manoeuvres. Speeds in km/h, angles in degrees, distances in metres.
import { CarPhysics } from '../src/vehicle/physics.js';
import { MODES, setting } from '../src/vehicle/handling.js';
import { CARS } from '../src/vehicle/cars.js';
import { Colliders } from '../src/world/colliders.js';
import { City, KINDS } from '../src/game/city.js';
import { GIVES } from '../src/world/give.js';
const DEG = 180 / Math.PI,
  DT = 1 / 60;
export const pedals = (o) => ({ throttle: 0, brake: 0, steer: 0, handbrake: 0, nitro: 0, ...o });
export const make = (car, mode = 'arcade', tune = {}) => new CarPhysics(car.spec, { mode, tune: setting(car, tune) });
// Runs the car for `t` seconds. drive(s, p) gives the pedals; see(s, p) looks on after each picture, and returning true ends it
export function run(p, t, drive, see = () => false, world) {
  for (let i = 0; i < Math.round(t / DT); i++) {
    p.update(DT, typeof drive === 'function' ? drive(i * DT, p) : drive, world);
    if (see(i * DT, p)) return i * DT;
  }
  return t;
}
export const rolling = (p, kmh) => {
  p.reset(0, 0, 0);
  p.vx = p.vf = kmh / 3.6;
  p.model.start(p);
  return p;
};
// a right foot that keeps a speed
export const cruise = (p, kmh) => Math.max(0, Math.min(1, (kmh - p.kmh) * 0.12 + 0.18));
const angle = (p) => Math.abs(p.driftAngle) * DEG;
// How wide the car goes round at a speed: the radius of its way in metres, with the wheel fully turned unless `steer` says otherwise. No foot keeps a speed
// at the limit, so what is missing or too much is made up from outside before every picture.
export const radius = (p, kmh, steer = 1) => {
  rolling(p, kmh);
  let way = 0,
    turn = 0;
  run(
    p,
    3.5,
    (s, q) => {
      const f = kmh / q.kmh;
      q.vx *= f;
      q.vz *= f;
      return pedals({ steer, throttle: 0.25 });
    },
    (s, q) => {
      if (s <= 1.5) return;
      way += q.speed;
      turn += Math.abs(q.r);
    },
  );
  return way / turn;
};
// Round a street corner from 80: how many metres of road ahead the car needs until its way has turned by 90 degrees, and how far it slides on the way
export function corner(p, feet) {
  rolling(p, 80);
  let far = 0,
    slide = 0;
  const t = run(
    p,
    8,
    (s, q) => pedals({ steer: 1, ...feet(q) }),
    (s, q) => {
      far = Math.max(far, q.x);
      if (q.kmh > 15) slide = Math.max(slide, angle(q));
      return q.vx < 0.05;
    },
  );
  return { far, slide, t };
}
const STEADY = (q) => ({ throttle: cruise(q, 80) }),
  BRAKES = () => ({ brake: 0.5 });

export const TESTS = {
  '0-100 s': (p) => run(p, 30, pedals({ throttle: 1 }), (s, q) => q.kmh >= 100),
  top: (p) => {
    run(p, 60, pedals({ throttle: 1 }));
    return p.kmh;
  },
  '100-0 m': (p) => {
    rolling(p, 100);
    run(p, 9, pedals({ brake: 1 }), (s, q) => q.vf < 0.4);
    return Math.hypot(p.x, p.z);
  },
  ...Object.fromEntries(
    [50, 80, 130].map((v) => [
      `g at ${v}`,
      (p) => {
        rolling(p, v);
        let g = 0,
          n = 0;
        run(
          p,
          3.5,
          (s, q) => pedals({ steer: 1, throttle: cruise(q, v) }),
          (s, q) => {
            if (s > 1.5) {
              g += (Math.abs(q.r) * q.speed) / 9.81;
              n++;
            }
          },
        );
        return g / n;
      },
    ]),
  ),
  ...Object.fromEntries([50, 80].map((v) => [`bend at ${v} m`, (p) => radius(p, v)])),
  // from a main road into a lane: the highest speed at which a bend of 10 m can be driven
  '10 m bend km/h': (p) => {
    let a = 15,
      b = 80;
    while (b - a > 0.2) {
      const v = (a + b) / 2;
      if (radius(p, v) <= 10) a = v;
      else b = v;
    }
    return a;
  },
  'corner m': (p) => corner(p, STEADY).far,
  'corner, brakes m': (p) => corner(p, BRAKES).far,
  'corner, brakes °': (p) => corner(p, BRAKES).slide,
  // how long the car takes to follow the hands at 80: until it turns at nine tenths of its final rate
  'answers s': (p) => {
    const turn = (t) => {
      rolling(p, 80);
      const l = [];
      run(
        p,
        t,
        (s, q) => pedals({ steer: 0.5, throttle: cruise(q, 80) }),
        (s, q) => void l.push(Math.abs(q.r)),
      );
      return l;
    };
    const l = turn(2.5),
      end = l.slice(-30).reduce((a, b) => a + b, 0) / 30;
    return l.findIndex((r) => r > end * 0.9) * DT;
  },
  // handbrake at 80 with the wheel turned, then full throttle: the largest angle, the speed two seconds later, and how long it takes to be straight after letting go
  'drift °': (p) => drift(p).angle,
  'drift keeps km/h': (p) => drift(p).kmh,
  'straight after s': (p) => drift(p).out,
  // full throttle out of a corner at 40
  'power slide °': (p) => {
    rolling(p, 40);
    let a = 0;
    run(p, 2.5, pedals({ steer: 0.8, throttle: 1 }), (s, q) => void (a = Math.max(a, angle(q))));
    return a;
  },
  // full brakes in a bend at 100: how far the nose leaves the way it goes
  'brake in bend °': (p) => {
    rolling(p, 100);
    let a = 0;
    run(p, 0.8, (s, q) => pedals({ steer: 0.6, throttle: cruise(q, 100) }));
    run(p, 1.6, pedals({ steer: 0.6, brake: 1 }), (s, q) => void (a = Math.max(a, q.kmh > 20 ? angle(q) : 0)));
    return a;
  },
};
export function drift(p) {
  rolling(p, 80);
  let a = 0;
  run(
    p,
    2.4,
    (s) => pedals({ steer: s < 0.7 ? 1 : 0.35, handbrake: s < 0.45 ? 1 : 0, throttle: s < 0.45 ? 0.3 : 1 }),
    (s, q) => void (a = Math.max(a, angle(q))),
  );
  const kmh = p.kmh,
    out = run(p, 5, pedals({ throttle: 0.4 }), (s, q) => angle(q) < 4 && Math.abs(q.r) < 0.12);
  return { angle: a, kmh, out };
}
// A crash at `kmh`, with the foot on the accelerator: put(w) puts up what stands in the way, on the line that the car drives along x; ang: how it meets it, in degrees.
// Gives the lowest speed in the first tenth of a second after it, how far it was thrown back, and how far it was turned in the first half second
export function crash(p, kmh, put, ang = 0, feet = { throttle: 0.5 }) {
  const world = { colliders: new Colliders() },
    a = ang / DEG;
  put(world.colliders);
  rolling(p, kmh);
  p.h = a;
  [p.vx, p.vz] = [Math.cos(a) * p.vf, Math.sin(a) * p.vf];
  let at = null,
    left = 1e9,
    back = 0,
    turned = 0,
    broke = 0;
  run(
    p,
    4,
    pedals(feet),
    (s, q) => {
      broke += q.broke.length;
      if (at === null && (q.impact > 0.5 || q.broke.length)) at = s;
      if (at === null) return false;
      if (s < at + 0.1) left = Math.min(left, q.kmh);
      back = Math.max(back, -q.vf * 3.6);
      turned = Math.max(turned, Math.abs(q.h - a) * DEG);
      return s > at + 0.5;
    },
    world,
  );
  return { left, back, turned, broke };
}
export const thing = (kind) => ({ kind, ...GIVES[kind] }),
  // one post of a thing, `side` metres beside the middle of the car
  ahead = (kind, side = 0.02, r = 0.16) => (w) => w.post(15, side, r, kind, thing(kind)),
  house = (ang) => (w) => ang ? w.segment(-10, 6, 300, 6, 'wall') : w.segment(15, -50, 15, 50, 'wall'); // prettier-ignore
// The same against somebody in the traffic who stands in the way, seen from behind
export function bump(p, kmh, kind) {
  rolling(p, kmh);
  const k = KINDS[kind],
    t = { k, kind, half: k.half, wide: k.wide, balls: [0], d: {}, x: 1.35 + 0.95 + k.wide - 0.05, y: 0, z: 0, h: 0, tx: 1, tz: 0, v: 0, push: 0, back: 0, daze: 0, wob: 0, reply: 0, spinV: 0 }; // prettier-ignore
  Object.assign(Object.create(City.prototype), { player: { phys: p, y: 0 }, traffic: [t], events: [] })._contact();
  return { left: Math.hypot(p.vx, p.vz) * 3.6, other: Math.hypot(t.v, t.push) * 3.6 };
}
export const CRASHES = {
  ...Object.fromEntries(
    ['bin', 'board', 'bench', 'scooter', 'postbox', 'stall', 'lamp', 'busstop', 'sedan'].map((k) => [`into ${k}`, (p) => crash(p, 80, ahead(k)).left]), // prettier-ignore
  ),
  '5 scooters': (p) =>
    crash(p, 80, (w) => [0, 1, 2, 3, 4].forEach((i) => w.post(15 + i * 0.4, 0.02, 0.16, 'scooter', thing('scooter')))).left, // prettier-ignore
  'lamp, wing °': (p) => crash(p, 80, ahead('lamp', 0.7)).turned,
  ...Object.fromEntries(['scooter_r', 'sedan', 'bus'].map((k) => [`traffic: ${k}`, (p) => bump(p, 80, k).left])),
  'wall, thrown back': (p) => crash(p, 80, house(0)).back,
  ...Object.fromEntries([10, 25, 45].map((a) => [`wall at ${a}°`, (p) => crash(p, 80, house(a), a).left])),
};
export function table(cars = CARS, modes = MODES.map((m) => m[0]), tune = {}) {
  const heads = cars.flatMap((c) => modes.map((m) => [c, m]));
  console.log(''.padEnd(18) + heads.map(([c, m]) => `${c.id} ${m}`.padStart(16)).join(''));
  for (const [n, f] of Object.entries({ ...TESTS, ...CRASHES }))
    console.log(
      n.padEnd(18) +
        heads
          .map(([c, m]) =>
            f(make(c, m, tune))
              .toFixed(2)
              .padStart(16),
          )
          .join(''),
    );
}
if (import.meta.main) {
  const a = process.argv.slice(2),
    tune = Object.fromEntries(
      a
        .filter((q) => q.includes('='))
        .map((q) => [q.split('=')[0], Number.isNaN(+q.split('=')[1]) ? q.split('=')[1] : +q.split('=')[1]]),
    ),
    cars = CARS.filter((c) => a.includes(c.id)),
    modes = MODES.map((m) => m[0]).filter((m) => a.includes(m));
  table(cars.length ? cars : CARS, modes.length ? modes : undefined, tune);
}
