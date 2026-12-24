// Engine and gearbox, automatic or manual, shared by both ways of driving, and the small sums that both need.
export const G = 9.81,
  clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  lerp = (a, b, t) => a + (b - a) * t,
  RPM = 60 / (2 * Math.PI); // turns per minute from radians per second
// Lets the body lean towards an angle like something heavy on springs. hz: how fast it swings, damp: 1 comes to rest without swinging past
export function settle(car, dt, roll, pitch, hz = 1.7, damp = 0.55) {
  const s = car.sway,
    w = hz * 2 * Math.PI;
  s.rollV += ((roll - s.roll) * w * w - 2 * damp * w * s.rollV) * dt;
  s.pitchV += ((pitch - s.pitch) * w * w - 2 * damp * w * s.pitchV) * dt;
  s.roll = clamp(s.roll + s.rollV * dt, -0.14, 0.14);
  s.pitch = clamp(s.pitch + s.pitchV * dt, -0.11, 0.11);
}
// Share of the peak torque at these revs. A car may bring its own `curve`, a list of [revs, share]; the others share one of a petrol engine
export const torque = (rpm, curve) => {
  if (curve) {
    let i = 1;
    while (i < curve.length - 1 && rpm > curve[i][0]) i++;
    const [[r0, t0], [r1, t1]] = [curve[i - 1], curve[i]];
    return lerp(t0, t1, clamp((rpm - r0) / (r1 - r0), 0, 1));
  }
  const x = rpm / 7600;
  return clamp(0.55 + 1.55 * x - 1.12 * x * x, 0.3, 1.1);
};
// Whatever is said in revs below is meant for an engine that turns to 7600. A diesel does the same things at a share of them
export const scale = (k) => k.redline / 7600;
// Revs of the engine at a wheel speed in m/s, in the gear that is in
export const revs = (car, v, gear = car.gear) => (v / car.k.wheelR) * RPM * car.k.gears[gear - 1] * car.k.final;
// An automatic that watches the driver, as in a real sporty car:
//   accelerating   gentle feet change up early and roll along on low revs, a floored pedal holds each gear. Floored while rolling, it goes straight to the
//                  lowest gear that fits, past the ones between
//   braking        gear by gear down, each one as soon as its revs fit. The harder and longer the brake and the livelier the driver, the higher these are,
//                  so the engine helps to brake and the car leaves the bend in the right gear
//   foot off       it keeps the gear for a while, longer after lively driving: the driver may want it back at once. Never up in a bend
// v: speed of the driven wheels in m/s. busy: braking or sliding, when it had better not change up
const GAP = 0.28, // seconds between two changes down
  STAB = 0.36;
export function gearbox(car, dt, input, v, busy) {
  if (car.manual) return lever(car, dt, v);
  const k = car.k,
    turns = scale(k),
    foot = input.throttle,
    rpm = revs(car, v),
    bend = Math.abs(car.r * car.vf),
    near = (from, to, t) => from + (to - from) * Math.min(1, dt * t);
  car.shift = Math.max(0, car.shift - dt);
  car.held = Math.max(0, car.held - dt);
  car.load = near(car.load, foot, foot > car.load ? 16 : 1.2);
  // a stab at the brake starts a drift and says nothing about the gear
  car.press = input.brake > 0.1 ? car.press + dt : 0;
  car.slow =
    car.press > 0 && car.press < STAB ? car.slow : near(car.slow, input.brake, input.brake > car.slow ? 12 : 4);
  car.rest = foot < 0.1 && input.brake < 0.1 ? car.rest + dt : 0;
  // how lively somebody drives: high revs with the foot down, hard brakes at speed, fast bends. Quickly noticed and slowly forgotten
  const lively = Math.max(
    foot > 0.9 ? clamp(rpm / k.redline / 0.3 - 5 / 3, 0, 1) : 0,
    v > 14 ? clamp(car.slow * 2 - 0.8, 0, 1) : 0,
    clamp((bend - 5) / 4, 0, 1),
  );
  car.eager = near(car.eager, lively, lively > car.eager ? 1.2 : 0.15);
  if (car.shift > 0) return;
  const calm = k.shiftLow * 0.62,
    limit = k.redline * 0.97,
    up = busy
      ? limit
      : foot >= 0.1
        ? lerp(k.shiftLow + 1200 * turns * car.eager, k.shiftHigh, Math.max(car.load, foot))
        : car.rest > 1.2 + 2.2 * car.eager && bend < 4
          ? k.shiftLow
          : limit,
    // the foot is where it wants to be: before that nobody knows how far down to go
    sure = foot >= 0.1 && foot - car.load < 0.08,
    asked = sure ? lerp(calm, k.shiftHigh * 0.8, car.load) : 0,
    // revs that the lower gear may have at most when slowing down; first gear is for walking pace unless somebody is in a hurry
    push = Math.min(1, car.slow * 1.35),
    slowing = (g) =>
      turns * (g > 1 ? lerp(2100 + 700 * car.eager, 3600 + 1700 * car.eager, push) : 1500 + 1700 * car.eager * push);
  if (car.gear < k.gears.length && (rpm > limit || (rpm > up && car.held === 0))) {
    if (foot < 0.1) car.rest -= 1; // rolling along, one gear a second
    car.gear++;
    car.shift = 0.16;
    car.held = 0.55;
  } else if (
    car.gear > 1 &&
    car.held < 0.55 - GAP &&
    revs(car, v, car.gear - 1) < Math.max(asked, slowing(car.gear - 1))
  ) {
    car.gear--;
    while (sure && car.gear > 1 && revs(car, v, car.gear - 1) < asked) car.gear--;
    car.shift = 0.08;
    car.held = 0.55;
  }
}

// The manual gearbox: one gear for every press (`car.wish`, up is positive), whatever the car is doing. A press during a change waits for its turn.
// A lower gear that would turn the engine past the red line stays out, and `car.refused` tells for a moment that it did.
const UP = 0.12,
  DOWN = 0.07, // seconds without drive; the automatic takes 0.16 and 0.08
  NO = 0.5,
  TIRED = 0.18, // share of its pull that the engine loses past `shiftHigh`
  LAMP = 0.92; // share of the red line at which it is time to change up: a thumb needs a moment
function lever(car, dt, v) {
  car.shift = Math.max(0, car.shift - dt);
  car.refused = Math.max(0, car.refused - dt);
  if (car.shift > 0 || !car.wish) return;
  const way = Math.sign(car.wish),
    to = car.gear + way;
  car.wish -= way;
  if (to < 1 || to > car.k.gears.length) car.wish = 0;
  else if (way < 0 && revs(car, v, to) > car.k.redline) {
    car.wish = 0;
    car.refused = NO;
  } else {
    car.gear = to;
    car.shift = way > 0 ? UP : DOWN;
    car.refused = 0;
  }
}
// What only the hand can do to an engine. Beyond the red line it gives nothing: 1 pulls, 0 is held. It begins where the limiter is heard (LIMIT in roar.js)
export const limiter = (car, rpm) => clamp((1.02 - rpm / car.k.redline) / 0.015, 0, 1);
// Far below its best revs, in too high a gear, it is lazy. And past the revs at which the automatic changes up it runs a little out of breath, or whoever
// holds every gear to the red line would be seconds ahead of the automatic. Not in the highest gear, so that both reach the same top speed
export function breath(car, rpm) {
  const { idle, shiftHigh, gears, curve } = car.k;
  // a curve of its own says already how little is left at the top, and most of how weak it is at the bottom
  if (curve) return clamp(0.6 + (0.4 * (rpm - idle)) / (1700 * scale(car.k)), 0.6, 1);
  const tired = car.gear < gears.length ? clamp((rpm - shiftHigh) / 400, 0, 1) : 0;
  return clamp(0.4 + (0.6 * (rpm - idle)) / 1700, 0.4, 1) * (1 - TIRED * tired);
}
// Another car or another way to drive has other gears: the one that is in stays, unless it is not there or would turn the engine too fast
export function keep(car) {
  const n = car.k.gears.length;
  car.gear = Math.min(car.gear, n);
  while (car.gear < n && revs(car, Math.abs(car.vf)) > car.k.redline) car.gear++;
}
export const changeUp = (car) =>
  car.manual && car.gear < car.k.gears.length && car.vf > 2 && car.rpm > car.k.redline * car.k.shiftLamp;
