// The car on the road: its state, the nitrous tank and what happens when it hits something. How it grips and slides comes from one of two
// models with the same three functions: arcade.js and real.js.
//   prepare(k, tune)      the numbers that never change while driving, from the car (SPEC and cars.js) and the player's own setting (handling.js)
//   start(car)            its own state, after the car was put down or the model was changed while rolling
//   step(car, dt, input)  one small step: turns car.vf, car.vr (speed forwards and to the right) and car.r (yaw), and reports what is felt and heard
// Axes: forward = (cos h, sin h) in (x, z); positive steer, yaw rate and lateral speed are to the right.
import { clamp } from './engine.js';
import * as arcade from './arcade.js';
import * as real from './real.js';
import { STOCK } from './handling.js';
export const SPEC = {
  mass: 1280,
  inertia: 1750,
  a: 1.22,
  b: 1.38,
  wheelR: 0.33,
  redline: 7600,
  idle: 950,
  gears: [3.35, 2.18, 1.6, 1.24, 1.0, 0.82],
  final: 4.6,
  shiftLow: 3000,
  shiftHigh: 6600 /* revs at which it changes up: rolling along, and flat out */,
  shiftLamp: 0.92 /* share of the red line at which it is time to change up by hand: a thumb needs a moment */,
  peakTorque: 430,
  brake: 13800,
  drag: 0.78,
  reverse: 5200 /* force backwards, arcade */,
  roll: 170,
  gripF: 1.42,
  gripR: 1.52,
  nitroForce: 5200,
  nitroTime: 5.5,
  radius: 0.92,
  axles: [1.35, 0, -1.35],
  kerb: 1 /* how much of a kerb reaches the body: large wheels swallow some of it */,
  heft: 1 /* weight against the traffic in a crash (KINDS in city.js): more pushes it aside */,
};
const STEP = 1 / 240,
  MODELS = { arcade, real };
export class CarPhysics {
  constructor(spec, how) {
    this.setup(spec, how);
    this.reset(0, 0, 0);
  }
  // Which car this is, how it drives (mode: 'arcade' or 'real'), and how it is set up (handling.js). Also while it is rolling: it keeps its speed.
  setup(spec = {}, { mode = 'arcade', tune = {} } = {}) {
    this.k = { ...SPEC, ...spec };
    this.mode = mode;
    this.tune = { ...STOCK, ...tune };
    this.model = MODELS[mode];
    this.m = this.model.prepare(this.k, this.tune);
    this.wish = this.refused = 0;
    if (this.skid) this.model.start(this);
  }
  reset(x, z, h) {
    Object.assign(this, {
      x,
      z,
      h,
      vx: 0,
      vz: 0,
      r: 0,
      steer: 0,
      gear: 1,
      rpm: this.k.idle,
      shift: 0,
      load: 0,
      held: 0,
      slow: 0,
      press: 0,
      rest: 0,
      eager: 0 /* what the gearbox knows about the driver, see engine.js */,
      wish: 0 /* gears that the player asked for and has not got yet */,
      refused: 0 /* seconds for which a gear that did not go in is still shown */,
      nitro: 1,
      boosting: false,
      vf: 0,
      vr: 0,
      ax: 0,
      ay: 0,
      slipR: 0,
      impact: 0,
      wheelspin: 0,
      turns: [0, 0] /* how fast the front and the rear wheels turn, in metres per second at the tread */,
      offroad: 0,
      skid: [0, 0] /* how much the front and the rear tyres slide, 0 to 1: marks, smoke, noise */,
      sway: { roll: 0, pitch: 0, rollV: 0, pitchV: 0 } /* the body on its springs, radians: right side down, nose up */,
      aid: { tc: 0, abs: 0, esc: 0 } /* which helper is at work, 0 to 1 */,
    });
    this.model.start(this);
  }
  get manual() {
    return this.tune.gearbox === 'manual';
  }
  get speed() {
    return Math.hypot(this.vx, this.vz);
  }
  get kmh() {
    return this.speed * 3.6;
  }
  get driftAngle() {
    return this.speed > 4 ? Math.atan2(this.vr, Math.abs(this.vf)) : 0;
  }
  update(dt, input, world) {
    this.impact = 0;
    // once for the whole picture, not in every step
    if (this.manual) this.wish += input.shift ?? 0;
    // As many steps as fit the picture exactly. A remainder kept for the next one would move the city by a hand's breadth more or less each time.
    const t = Math.min(dt, 0.1),
      n = Math.ceil(t / STEP - 1e-6);
    for (let i = 0; i < n; i++) this._step(t / n, input, world);
  }
  // A pair of wheels meets a kerb: `rise` metres up or down at the front (1) or the rear (-1) axle, `side` how much more on the left than on the right.
  // The body jumps on its springs, and climbing costs speed.
  bump(rise, axle, side) {
    rise *= this.k.kerb;
    side *= this.k.kerb;
    const v = Math.min(1, this.speed / 16),
      s = this.sway;
    s.pitchV += axle * rise * 4.5 * v;
    s.rollV += side * 2 * v;
    if (rise > 0) {
      const f = 1 - rise * 0.22 * v;
      this.vx *= f;
      this.vz *= f;
    }
    return v * Math.min(1, Math.max(Math.abs(rise), Math.abs(side) / 2) / 0.15);
  }
  _step(dt, input, world) {
    const ch = Math.cos(this.h),
      sh = Math.sin(this.h);
    this.vf = this.vx * ch + this.vz * sh;
    this.vr = -this.vx * sh + this.vz * ch;
    this.boosting = !!input.nitro && this.nitro > 0 && input.throttle > 0.1 && this.vf > 3;
    this.nitro = clamp(this.nitro + (this.boosting ? -dt / this.k.nitroTime : 0), 0, 1);
    this.model.step(this, dt, input);
    this.vx = this.vf * ch - this.vr * sh;
    this.vz = this.vf * sh + this.vr * ch;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.h += this.r * dt;
    if (world) this._collide(world);
  }
  _collide(world) {
    const k = this.k;
    this.offroad = world.offroad ? world.offroad(this.x, this.z) : 0;
    if (!world.colliders) return;
    const arcade = this.mode === 'arcade';
    for (const o of k.axles) {
      const ox = Math.cos(this.h) * o,
        oz = Math.sin(this.h) * o;
      const touch = (nx, nz, depth, obj) => {
        this.x += nx * depth;
        this.z += nz * depth;
        const pvx = this.vx - this.r * oz,
          pvz = this.vz + this.r * ox,
          vn = pvx * nx + pvz * nz;
        if (vn >= 0) return;
        const arm = ox * nz - oz * nx,
          inv = 1 / k.mass + (arm * arm) / k.inertia,
          j = (-(1 + 0.22) * vn) / inv;
        const tx = -nz,
          tz = nx,
          vt = pvx * tx + pvz * tz,
          rub = arcade ? 0.04 : 0.22,
          jt = clamp(-vt * k.mass * 0.12, -rub * j, rub * j);
        this.vx += (nx * j + tx * jt) / k.mass;
        this.vz += (nz * j + tz * jt) / k.mass;
        this.r = clamp(this.r + ((arm * j) / k.inertia) * 0.55, -3.5, 3.5);
        // Arcade driving forgives a brushed wall: the nose is led along it instead of digging in
        if (arcade) {
          const along = Math.atan2(tz * vt, tx * vt) - this.h,
            d = Math.atan2(Math.sin(along), Math.cos(along));
          if (Math.abs(d) < 0.8) this.r += (clamp(d * 5, -2, 2) - this.r) * 0.35;
        }
        if (-vn > this.impact) {
          this.impact = -vn;
          this.hit = { x: this.x + ox - nx * k.radius, z: this.z + oz - nz * k.radius, tag: obj.tag };
        }
      };
      world.colliders.query(this.x + ox, this.z + oz, k.radius, touch, !!world.up);
    }
  }
}
