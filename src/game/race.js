// Race rules, rivals, traffic, contact and scoring. No graphics here, so whole races run in tests.
import { CarPhysics } from '../vehicle/physics.js';
import { HALF } from '../world/spine.js';
export const START = 70,
  LIMIT = 42; // metres from the road's ends / from the centre line
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const NONE = { throttle: 0, brake: 0, steer: 0, handbrake: 0, nitro: 0 };
export const MODES = {
  sprint: { name: 'Sprint', rivals: 3, traffic: 9 },
  drift: { name: 'Drift', rivals: 0, traffic: 0, time: 60 },
  roam: { name: 'Free roam', rivals: 0, traffic: 12 },
};
export class Race {
  constructor(spine, colliders, mode = 'sprint', seed = 1) {
    this.spine = spine;
    this.mode = mode;
    this.cfg = MODES[mode];
    this.finish = spine.length - 110;
    let s = seed * 48271 + 11;
    this.rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
    this.world = { colliders, offroad: (x, z) => (Math.abs(this._lat(x, z)) > HALF + 0.3 ? 1 : 0) };
    this.cars = [];
    const n = this.cfg.rivals + 1;
    for (let i = 0; i < n; i++) {
      const c = {
        phys: new CarPhysics(i ? { peakTorque: 400 + i * 9 } : {}),
        player: i === 0,
        hint: -1,
        s: 0,
        lat: 0,
        done: 0,
        lane: 0,
        avoid: 0,
        stuck: 0,
        input: { ...NONE },
      };
      this.cars.push(c);
      this.place(c, START - Math.floor((n - 1 - i) / 2) * 9 - 4, [-1.9, 1.9][i % 2] * (n > 1 ? 1 : 0));
      c.lane = c.lat;
    }
    this.player = this.cars[0];
    this.traffic = [];
    for (let i = 0; i < this.cfg.traffic; i++)
      this.traffic.push(this._spawn({}, START + 130 + (i * (this.finish - START - 160)) / this.cfg.traffic));
    this.time = 0;
    this.count = mode === 'roam' ? 0 : 3.6;
    this.state = this.count ? 'countdown' : 'racing';
    this.drift = { score: 0, run: 0, chain: 1, live: 0, best: 0, hold: 0 };
    this.events = [];
  }
  _lat(x, z) {
    return this.spine.project(x, z, this._hint ?? -1).lat;
  }
  place(c, s, lat) {
    const p = this.spine.at(s, lat);
    c.phys.reset(p.x, p.z, p.heading);
    this._track(c);
    c.top = c.s;
  }
  _track(c) {
    const q = this.spine.project(c.phys.x, c.phys.z, c.hint);
    c.hint = q.i;
    c.s = q.s;
    c.lat = q.lat;
    c.y = q.y;
  }
  _spawn(t, s) {
    const kinds = ['auto', 'auto', 'hatch', 'hatch', 'sedan', 'van'];
    t.kind ??= kinds[Math.floor(this.rnd() * kinds.length)];
    t.s = s;
    t.lat = t.want = [-3.5, 0, 3.5][Math.floor(this.rnd() * 3)];
    t.base = t.kind === 'auto' ? 8 + this.rnd() * 3 : 11 + this.rnd() * 5;
    t.v = t.base;
    t.half = t.kind === 'auto' ? 1.3 : 2.05;
    t.spin = 0;
    t.push = 0;
    t.hue = this.rnd();
    return t;
  }
  respawn(c) {
    const s = clamp(c.s, 20, this.spine.length - 20),
      n = c.phys.nitro;
    this.place(c, s, clamp(c.lat, -4, 4));
    c.phys.nitro = n;
    c.stuck = 0;
  }
  // steer towards a point ahead on the chosen line, going round whatever is in the way
  _drive(c) {
    const p = c.phys,
      sp = p.speed,
      look = 11 + sp * 0.55;
    let line = c.lane,
      ahead = 1e9;
    for (const o of [...this.traffic, ...this.cars]) {
      if (o === c) continue;
      const v = o.phys ? o.phys.speed : o.v,
        gap = o.s - c.s,
        close = sp - v;
      if (gap < 1 || gap > 14 + Math.max(0, close) * 2.2 || Math.abs(o.lat - c.lat) > 2.6 || gap > ahead) continue;
      ahead = gap;
      line = o.lat + (o.lat > 0 ? -3.3 : 3.3);
      if (Math.abs(line) > HALF - 1.4) line = o.lat - Math.sign(line) * 3.3;
    }
    c.avoid += (line - c.avoid) * 0.16;
    const t = this.spine.at(Math.min(this.spine.length, c.s + look), clamp(c.avoid, -HALF + 1.3, HALF - 1.3)),
      d = wrap(Math.atan2(t.z - p.z, t.x - p.x) - p.h),
      gap = this.player.s - c.s;
    const i = c.input;
    i.steer = clamp(d * 2.6 - p.r * 0.12, -1, 1);
    i.throttle = Math.abs(d) > 0.6 ? 0.35 : gap < -45 ? 0.72 : 1;
    i.brake = c.done ? 0.7 : ahead < 9 && sp > 18 ? 0.5 : 0;
    if (c.done) i.throttle = 0;
    i.nitro = gap > 14 && sp > 22 && ahead > 40 ? 1 : 0;
    i.handbrake = 0;
    c.stuck = sp < 1.5 && !c.done ? c.stuck + 1 / 60 : 0;
    if (c.stuck > 2.2) this.respawn(c);
  }
  _traffic(t, dt) {
    let near = 1e9;
    for (const o of [...this.traffic, ...this.cars])
      if (o !== t) {
        const g = o.s - t.s;
        if (g > 0 && g < near && Math.abs(o.lat - t.lat) < 2) near = g;
      }
    const go = near < 9 ? 0 : near < 20 ? t.base * 0.6 : t.base;
    t.v += clamp(go - t.v, -9 * dt, 3 * dt);
    t.s += t.v * dt;
    t.lat += (t.want - t.lat) * Math.min(1, dt * 0.8) + t.push * dt;
    t.push *= 1 - Math.min(1, dt * 2.5);
    t.spin *= 1 - Math.min(1, dt * 1.6);
    t.lat = clamp(t.lat, -HALF + 1, HALF - 1);
    if (t.s > this.spine.length - 40) this._spawn(t, 24);
    const p = this.spine.at(t.s, t.lat);
    t.x = p.x;
    t.y = p.y;
    t.z = p.z;
    t.h = p.heading + t.spin;
    t.tx = p.tx;
    t.tz = p.tz;
  }
  _contact() {
    const R = 0.95,
      off = [1.35, 0, -1.35],
      C = this.cars;
    for (let i = 0; i < C.length; i++)
      for (let j = i + 1; j < C.length; j++) {
        const a = C[i].phys,
          b = C[j].phys;
        if (Math.hypot(a.x - b.x, a.z - b.z) > 5) continue;
        for (const p of off)
          for (const q of off) {
            const ax = Math.cos(a.h) * p,
              az = Math.sin(a.h) * p,
              bx = Math.cos(b.h) * q,
              bz = Math.sin(b.h) * q,
              dx = b.x + bx - a.x - ax,
              dz = b.z + bz - a.z - az,
              d = Math.hypot(dx, dz);
            if (d >= 2 * R || d < 1e-6) continue;
            const nx = dx / d,
              nz = dz / d,
              k = R - d / 2;
            a.x -= nx * k;
            a.z -= nz * k;
            b.x += nx * k;
            b.z += nz * k;
            const v = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
            if (v <= 0) continue;
            const J = v * 0.58;
            a.vx -= nx * J;
            a.vz -= nz * J;
            b.vx += nx * J;
            b.vz += nz * J;
            a.r -= (ax * nz - az * nx) * J * 0.1;
            b.r += (bx * nz - bz * nx) * J * 0.1;
            if (C[i].player && v > 1.5) this.events.push({ type: 'hit', v, x: a.x + ax, z: a.z + az });
          }
      }
    for (const c of C)
      for (const t of this.traffic) {
        const a = c.phys;
        if (Math.hypot(a.x - t.x, a.z - t.z) > 5) continue;
        for (const p of off)
          for (const q of [t.half - 0.8, 0, 0.8 - t.half]) {
            const ax = Math.cos(a.h) * p,
              az = Math.sin(a.h) * p,
              dx = t.x + Math.cos(t.h) * q - a.x - ax,
              dz = t.z + Math.sin(t.h) * q - a.z - az,
              d = Math.hypot(dx, dz),
              r = R + (t.kind === 'auto' ? 0.7 : 0.88);
            if (d >= r || d < 1e-6) continue;
            const nx = dx / d,
              nz = dz / d;
            a.x -= nx * (r - d);
            a.z -= nz * (r - d);
            const v = (a.vx - t.tx * t.v) * nx + (a.vz - t.tz * t.v) * nz;
            if (v <= 0) continue;
            const J = v * 0.62;
            a.vx -= nx * J;
            a.vz -= nz * J;
            a.r -= (ax * nz - az * nx) * J * 0.09;
            t.v = Math.max(0, t.v + (nx * t.tx + nz * t.tz) * v * 0.6);
            t.push += (-nx * t.tz + nz * t.tx) * v * 0.5;
            t.spin += clamp((Math.cos(t.h) * q * nz - Math.sin(t.h) * q * nx) * v * 0.05, -0.7, 0.7);
            if (c.player && v > 1.5) this.events.push({ type: 'hit', v, x: a.x + ax, z: a.z + az });
          }
      }
  }
  _limits(c) {
    const p = c.phys,
      L = this.spine.length,
      a = this.spine.at(c.s);
    const stop = (nx, nz, d) => {
      p.x += nx * d;
      p.z += nz * d;
      const v = p.vx * nx + p.vz * nz;
      if (v < 0) {
        p.vx -= nx * v * 1.15;
        p.vz -= nz * v * 1.15;
      }
    };
    if (c.s < 14) stop(a.tx, a.tz, 14 - c.s);
    if (c.s > L - 14) stop(-a.tx, -a.tz, c.s - L + 14);
    const o = Math.abs(c.lat) - LIMIT;
    if (o > 0) {
      const g = Math.sign(c.lat);
      stop(a.tz * g, -a.tx * g, o);
    }
  }
  _drift(dt) {
    const p = this.player.phys,
      D = this.drift,
      a = Math.abs(p.driftAngle),
      on = p.speed > 9 && a > 0.2 && a < 1.7 && this.state === 'racing';
    if (p.impact > 3 || this.events.some((e) => e.type === 'hit')) {
      if (D.run) this.events.push({ type: 'driftlost' });
      D.run = 0;
      D.chain = 1;
      D.hold = 0;
    }
    if (on) {
      D.live += dt;
      D.hold = 1.1;
      D.run += p.speed * a * dt * 22 * D.chain;
      D.chain = Math.min(5, 1 + Math.floor(D.live / 1.4));
      p.nitro = Math.min(1, p.nitro + dt * 0.07);
    } else if (D.hold > 0) {
      D.hold -= dt;
      if (D.hold <= 0) {
        if (D.run > 60) {
          D.score += Math.round(D.run);
          D.best = Math.max(D.best, Math.round(D.run));
          this.events.push({ type: 'drift', points: Math.round(D.run) });
        }
        D.run = 0;
        D.live = 0;
        D.chain = 1;
      }
    }
  }
  get order() {
    return [...this.cars].sort((a, b) => (a.done && b.done ? a.done - b.done : a.done ? -1 : b.done ? 1 : b.s - a.s));
  }
  get position() {
    return this.order.indexOf(this.player) + 1;
  }
  update(dt, input) {
    this.events.length = 0;
    if (this.state === 'countdown') {
      const b = Math.ceil(this.count);
      this.count -= dt;
      const n = Math.ceil(this.count);
      if (n !== b && n <= 3 && n > 0) this.events.push({ type: 'count', n });
      if (this.count <= 0) {
        this.state = 'racing';
        this.events.push({ type: 'go' });
      }
    }
    const go = this.state !== 'countdown';
    if (this.state === 'racing') this.time += dt;
    for (const c of this.cars) {
      let i = NONE;
      if (go) {
        if (c.player && this.state === 'racing') i = input;
        else {
          this._drive(c);
          i = c.input;
        }
      }
      this._hint = c.hint;
      c.phys.update(dt, i, this.world);
      if (!go) {
        c.phys.rpm += ((c.player ? input.throttle : 0.5) * 5200 + 1000 - c.phys.rpm) * Math.min(1, dt * 7);
      }
      this._track(c);
      this._limits(c);
    }
    for (const t of this.traffic) this._traffic(t, dt);
    this._contact();
    this._drift(dt);
    const p = this.player.phys;
    if (p.impact > 1.5) this.events.push({ type: 'hit', v: p.impact, ...p.hit });
    if (this.mode === 'sprint')
      for (const c of this.cars)
        if (!c.done && c.s >= this.finish) {
          c.done = this.time;
          if (c.player) {
            this.state = 'done';
            this.events.push({ type: 'finish', position: this.position, time: this.time });
          }
        }
    if (this.mode === 'drift' && this.state === 'racing' && this.time >= this.cfg.time) {
      this.drift.score += Math.round(this.drift.run);
      this.drift.run = 0;
      this.state = 'done';
      this.events.push({ type: 'finish', score: this.drift.score });
    }
  }
}
