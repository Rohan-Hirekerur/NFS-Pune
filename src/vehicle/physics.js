// Arcade car: a real two-axle tyre model with assists that make slides easy to start and easy to hold.
// Axes: forward = (cos h, sin h) in (x, z); positive steer, yaw rate and lateral speed are to the right.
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
  peakTorque: 430,
  brake: 13800,
  drag: 0.78,
  roll: 170,
  gripF: 1.42,
  gripR: 1.52,
  nitroForce: 5200,
  nitroTime: 5.5,
  radius: 0.92,
  axles: [1.35, 0, -1.35],
};
const G = 9.81,
  STEP = 1 / 240,
  clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  lerp = (a, b, t) => a + (b - a) * t;
const tyre = (slip, B, C) => Math.sin(C * Math.atan(B * slip));
const torque = (rpm) => {
  const x = rpm / 7600;
  return clamp(0.55 + 1.55 * x - 1.12 * x * x, 0.3, 1.1);
};
export class CarPhysics {
  constructor(spec = {}) {
    this.k = { ...SPEC, ...spec };
    this.reset(0, 0, 0);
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
      nitro: 1,
      boosting: false,
      vf: 0,
      vr: 0,
      ax: 0,
      ay: 0,
      slipR: 0,
      impact: 0,
      wheelspin: 0,
      acc: 0,
      offroad: 0,
    });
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
    this.acc = Math.min(this.acc + dt, 0.1);
    while (this.acc >= STEP) {
      this._step(STEP, input, world);
      this.acc -= STEP;
    }
  }
  _step(dt, input, world) {
    const k = this.k,
      ch = Math.cos(this.h),
      sh = Math.sin(this.h);
    let vf = this.vx * ch + this.vz * sh,
      vr = -this.vx * sh + this.vz * ch;
    const sp = Math.abs(vf);
    // steering: less lock and slower hands at speed, plus a little automatic counter-steer in a slide
    const lock = lerp(0.62, 0.11, clamp(sp / 52, 0, 1) ** 0.62),
      beta = sp > 5 ? Math.atan2(vr, sp) : 0;
    const target = clamp(input.steer * lock + beta * 0.55 * Math.sign(vf || 1), -0.7, 0.7),
      rate = (Math.abs(input.steer) > 0.05 ? 3.4 : 5.5) * dt;
    this.steer += clamp(target - this.steer, -rate, rate);
    // gearbox
    const ratio = k.gears[this.gear - 1] * k.final,
      wheelRpm = (sp / k.wheelR) * 9.549 * ratio;
    this.shift = Math.max(0, this.shift - dt);
    const reversing = input.brake > 0.1 && input.throttle < 0.1 && vf < 1.2;
    // An automatic that listens to the right foot: gentle driving shifts up early and rolls along on low revs, a floored pedal holds each gear and kicks down.
    this.load += (input.throttle - this.load) * Math.min(1, dt * (input.throttle > this.load ? 10 : 1.2));
    this.held = Math.max(0, this.held - dt);
    const free = lerp(k.idle, k.redline * 0.8, input.throttle),
      want = Math.max(
        k.idle,
        this.gear === 1 && sp < 9 ? Math.min(free, k.idle + 4200) * (1 - sp / 9) + wheelRpm * (sp / 9) : wheelRpm,
      );
    this.rpm += (Math.min(want, k.redline + 150) - this.rpm) * Math.min(1, dt * 16);
    if (this.shift === 0) {
      const busy = input.brake > 0.1 || input.handbrake || Math.abs(this.slipR) > 0.2,
        up = busy ? k.redline * 0.97 : lerp(k.shiftLow, k.shiftHigh, this.load),
        down = Math.max(
          lerp(k.shiftLow * 0.62, k.shiftHigh * 0.8, this.load),
          input.brake > 0.1 ? k.shiftLow * 0.85 : 0,
        ),
        below = this.gear > 1 ? (wheelRpm * k.gears[this.gear - 2]) / k.gears[this.gear - 1] : 1e9;
      if (this.gear < k.gears.length && (wheelRpm > k.redline * 0.97 || (wheelRpm > up && this.held === 0))) {
        this.gear++;
        this.shift = 0.16;
        this.held = 0.55;
      } else if (below < down && this.held < 0.3) {
        this.gear--;
        this.shift = 0.08;
        this.held = 0.45;
      }
    }
    // nitrous
    this.boosting = !!input.nitro && this.nitro > 0 && input.throttle > 0.1 && vf > 3;
    this.nitro = clamp(this.nitro + (this.boosting ? -dt / k.nitroTime : 0), 0, 1);
    // longitudinal
    let drive = 0;
    if (this.shift === 0 && input.throttle > 0 && wheelRpm < k.redline * 1.02)
      drive = (k.peakTorque * torque(this.rpm) * ratio * 0.88 * input.throttle) / k.wheelR;
    if (this.boosting) drive += k.nitroForce;
    if (reversing) drive = vf > -11 ? -5200 * input.brake : 0;
    const Wf = k.mass * G * (k.b / (k.a + k.b)) - this.ax * k.mass * 0.19,
      Wr = k.mass * G * (k.a / (k.a + k.b)) + this.ax * k.mass * 0.19;
    const surf = 1 - 0.38 * this.offroad,
      maxR = Wr * k.gripR * surf;
    this.wheelspin = Math.max(0, Math.abs(drive) / maxR - 1);
    drive = clamp(drive, -maxR, maxR);
    let brake = reversing ? 0 : input.brake * k.brake;
    const hb = input.handbrake ? 1 : 0;
    const sgn = Math.sign(vf),
      slow = Math.min(1, sp / 0.6);
    const Fx = drive - sgn * slow * (brake + hb * 3600 + k.roll * (1 + 5 * this.offroad)) - k.drag * vf * sp;
    // lateral: slip angle at each axle; the handbrake and heavy throttle in a slide cost rear grip
    const u = Math.max(sp, 3),
      aF = Math.atan2(vr + k.a * this.r, u) - this.steer * (sgn || 1),
      aR = Math.atan2(vr - k.b * this.r, u);
    this.slipR = aR;
    const used = clamp(Math.abs(drive) / maxR, 0, 1),
      sliding = clamp((Math.abs(aR) - 0.1) / 0.25, 0, 1);
    const gR = k.gripR * surf * (1 - 0.62 * hb) * (1 - 0.3 * used * sliding);
    const fade = Math.min(1, sp / 2.5),
      Ff = -tyre(aF, 11, 1.45) * Wf * k.gripF * surf * fade,
      Fr = -tyre(aR, 12, 1.38) * Wr * gR * fade;
    // yaw, with damping that keeps a slide from turning into a spin
    const over = clamp((Math.abs(beta) - 0.62) / 0.35, 0, 1);
    const Mz =
      k.a * Ff * Math.cos(this.steer) -
      k.b * Fr -
      this.r * (900 + 2600 * sliding + 9000 * over * (Math.sign(this.r) === -Math.sign(beta) ? 1 : 0));
    this.r += (Mz / k.inertia) * dt;
    if (sp < 4) {
      const kin = (vf * Math.tan(this.steer)) / (k.a + k.b);
      this.r += (kin - this.r) * Math.min(1, dt * 14) * (1 - sp / 4);
      vr *= 1 - Math.min(1, dt * 9 * (1 - sp / 4));
    }
    const Fy = Ff * Math.cos(this.steer) + Fr,
      axl = (Fx - Ff * Math.sin(this.steer)) / k.mass,
      ayl = Fy / k.mass;
    // slides scrub less speed than real tyres would, so a held drift keeps its pace
    const keep = sliding * input.throttle * Math.abs(ayl * Math.sin(beta)) * 0.55;
    vf += (axl + keep * sgn) * dt;
    vr += ayl * dt;
    if (input.throttle < 0.02 && !reversing && Math.abs(vf) < 0.12) vf = 0;
    this.ax += (axl - this.ax) * Math.min(1, dt * 10);
    this.ay += (ayl - this.ay) * Math.min(1, dt * 10);
    this.vx = vf * ch - vr * sh;
    this.vz = vf * sh + vr * ch;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.h += this.r * dt;
    this.vf = vf;
    this.vr = vr;
    if (world) this._collide(world);
  }
  _collide(world) {
    const k = this.k;
    this.offroad = world.offroad ? world.offroad(this.x, this.z) : 0;
    if (!world.colliders) return;
    for (const o of k.axles) {
      const ox = Math.cos(this.h) * o,
        oz = Math.sin(this.h) * o;
      world.colliders.query(this.x + ox, this.z + oz, k.radius, (nx, nz, depth, obj) => {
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
          jt = clamp(-vt * k.mass * 0.12, -0.1 * j, 0.1 * j);
        this.vx += (nx * j + tx * jt) / k.mass;
        this.vz += (nz * j + tz * jt) / k.mass;
        this.r = clamp(this.r + ((arm * j) / k.inertia) * 0.55, -3.5, 3.5);
        if (-vn > this.impact) {
          this.impact = -vn;
          this.hit = { x: this.x + ox - nx * k.radius, z: this.z + oz - nz * k.radius, tag: obj.tag };
        }
      });
    }
  }
}
