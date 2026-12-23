// What a car can do, measured by driving its physics on an empty straight road. The garage shows these, so they are always true.
import { CarPhysics } from './physics.js';
const I = (o) => ({ throttle: 0, brake: 0, steer: 0, handbrake: 0, nitro: 0, ...o }),
  done = new Map();
export function figures(car) {
  if (done.has(car.id)) return done.get(car.id);
  const p = new CarPhysics(car.spec),
    dt = 1 / 60,
    go = I({ throttle: 1 }),
    stop = I({ brake: 1 });
  let sprint = 0,
    was = 0,
    wait = 0;
  while (p.kmh < 100 && sprint < 30) {
    p.update(dt, go);
    sprint += dt;
  }
  for (let i = 0; i < 60 * 60 && wait < 1; i++) {
    p.update(dt, go);
    if (p.kmh > was + 0.05) {
      was = p.kmh;
      wait = 0;
    } else wait += dt;
  }
  p.reset(0, 0, 0);
  p.vx = p.vf = 100 / 3.6;
  for (let i = 0; i < 600 && p.vf > 0.3; i++) p.update(dt, stop);
  const f = { sprint, top: was, stop: p.x, mass: p.k.mass };
  done.set(car.id, f);
  return f;
}
