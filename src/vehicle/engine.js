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
// An automatic that listens to the right foot: gentle driving shifts up early and rolls along on low revs, a floored pedal holds each gear and kicks down.
// v: speed of the driven wheels in m/s. busy: braking or sliding, when it had better not change up
export function gearbox(car, dt, input, v, busy) {
  const k = car.k,
    rpm = revs(car, v);
  car.shift = Math.max(0, car.shift - dt);
  car.load += (input.throttle - car.load) * Math.min(1, dt * (input.throttle > car.load ? 10 : 1.2));
  car.held = Math.max(0, car.held - dt);
  if (car.shift > 0) return;
  const up = busy ? k.redline * 0.97 : lerp(k.shiftLow, k.shiftHigh, car.load),
    down = Math.max(lerp(k.shiftLow * 0.62, k.shiftHigh * 0.8, car.load), input.brake > 0.1 ? k.shiftLow * 0.85 : 0),
    below = car.gear > 1 ? revs(car, v, car.gear - 1) : 1e9;
  if (car.gear < k.gears.length && (rpm > k.redline * 0.97 || (rpm > up && car.held === 0))) {
    car.gear++;
    car.shift = 0.16;
    car.held = 0.55;
  } else if (below < down && car.held < 0.3) {
    car.gear--;
    car.shift = 0.08;
    car.held = 0.45;
  }
}
