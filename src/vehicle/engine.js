// Engine and automatic gearbox, shared by both ways of driving, and the small sums that both need.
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
// Share of the peak torque at these revs
export const torque = (rpm) => {
  const x = rpm / 7600;
  return clamp(0.55 + 1.55 * x - 1.12 * x * x, 0.3, 1.1);
};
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
  const k = car.k,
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
        ? lerp(k.shiftLow + 1200 * car.eager, k.shiftHigh, Math.max(car.load, foot))
        : car.rest > 1.2 + 2.2 * car.eager && bend < 4
          ? k.shiftLow
          : limit,
    // the foot is where it wants to be: before that nobody knows how far down to go
    sure = foot >= 0.1 && foot - car.load < 0.08,
    asked = sure ? lerp(calm, k.shiftHigh * 0.8, car.load) : 0,
    // revs that the lower gear may have at most when slowing down; first gear is for walking pace unless somebody is in a hurry
    push = Math.min(1, car.slow * 1.35),
    slowing = (g) =>
      g > 1 ? lerp(2100 + 700 * car.eager, 3600 + 1700 * car.eager, push) : 1500 + 1700 * car.eager * push;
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
