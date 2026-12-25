// One collision for everything that a car can hit: walls, things in the street, vehicles. The same for every car and in both ways of driving (user, 25 Dec 2026:
// "Let's keep one logic & behavior that will feel natural"); only what the tyres make of the moment afterwards differs.
// Everything has a weight, and the car shares its momentum with what it hits. So light things cost almost nothing, heavy ones a lot, and a wall does not move at all.
// Nothing leaves faster than the car that hit it.
import { clamp } from './engine.js';
export const CAR = 1300, // kg, what every car counts as
  GIVE = 10 / 3.6; // m/s from which the things in src/world/give.js give way. Below that they stand
const TURN = 1900, // kg m², how hard a car is to turn
  SWALLOWED = 0.45, // the share of a turn that the tyres hold back at once
  BACK = 5 / 3.6, // m/s, the most that a wall throws back
  RUB = 0.1; // how much of the push against a wall also slows the car along it
// How fast a point of the car comes closer to something. ox, oz: the point, from the middle of the car. nx, nz: from the other thing towards the car. ux, uz: its speed
export const closing = (car, ox, oz, nx, nz, ux = 0, uz = 0) =>
  -((car.vx - car.r * oz - ux) * nx + (car.vz + car.r * ox - uz) * nz);
// Changes how the car moves. weight: of what it hits, in kg; a wall has none and stands. Gives { v: how fast they met, force: how much speed the car lost to it,
// slide: how fast the car slides along it, ux, uz: how the other one moves now }, or null when the two part already
export function collide(car, ox, oz, nx, nz, weight = Infinity, ux = 0, uz = 0) {
  const v = closing(car, ox, oz, nx, nz, ux, uz);
  if (v <= 0) return null;
  const stands = weight === Infinity,
    arm = ox * nz - oz * nx,
    j = (v + (stands ? Math.min(v * 0.22, BACK) : 0)) / (1 / CAR + (arm * arm) / TURN + 1 / weight),
    tx = -nz,
    tz = nx,
    along = (car.vx - car.r * oz - ux) * tx + (car.vz + car.r * ox - uz) * tz,
    rub = clamp(-along * CAR * 0.12, -RUB * j, RUB * j),
    dx = (nx * j + tx * rub) / CAR,
    dz = (nz * j + tz * rub) / CAR,
    ch = Math.cos(car.h),
    sh = Math.sin(car.h),
    s = car.sway;
  car.vx += dx;
  car.vz += dz;
  car.r = clamp(car.r + ((arm * j) / TURN) * (1 - SWALLOWED), -3.5, 3.5);
  // A brushed wall leads the nose along it instead of letting it dig in
  if (stands) {
    const way = Math.atan2(tz * along, tx * along) - car.h,
      d = Math.atan2(Math.sin(way), Math.cos(way));
    if (Math.abs(d) < 0.8) car.r += (clamp(d * 5, -2, 2) - car.r) * 0.35;
  }
  // the body goes on for a moment: the nose dives, or the car leans towards what it hit
  s.pitchV = clamp(s.pitchV + (dx * ch + dz * sh) * 0.07, -1.4, 1.4);
  s.rollV = clamp(s.rollV - (dz * ch - dx * sh) * 0.07, -1.4, 1.4);
  return {
    v,
    force: Math.hypot(dx, dz),
    slide: Math.abs(along),
    ux: ux - (nx * j) / weight,
    uz: uz - (nz * j) / weight,
  };
}
