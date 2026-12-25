// What cars have knocked over or shoved away: how it falls, tumbles and slides, where it comes to rest, and how it is put back once the player is far away.
// Which things there are and what they weigh: src/world/give.js. Taking them out of their square and putting them back: take and mend in src/world/city/world.js.
// Three ways to move: what was fixed in the ground tips over at its foot, and so does a parked two-wheeler that its neighbour falls against; a car is shoved along
// the ground; everything else is thrown, with corners that touch the ground one by one. Nothing here is random and nothing is drawn, so tests can watch.
import * as THREE from 'three/webgpu';
import { collide } from '../vehicle/contact.js';
import { Folk, way } from './folk.js';
const G = 9.81,
  HOWL = 2, // parked cars that howl at the same time; the others only blink
  BLINKS = 2.4, // times in a second
  MOVING = 24, // as many can be in motion at the same time
  BACK = 450, // metres from the car. Beyond that everything stands again: nobody sees it happen, because the city is drawn up to 430 m
  SHOWN = 200,
  LOOK = 0.5, // seconds between two looks at what can be put back or cleared away
  BUMPER = 0.5, // metres above the ground: where a car hits
  HUNG = 5, // metres up a pole, where its cables are
  AIR = 0.65, // how much the air holds back: half of its weight times how poorly the thing slips through it
  SHUT = 3, // the ground under a house
  ROAD = 2,
  STEP = 1 / 80,
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  UP = new THREE.Vector3(0, 1, 0);
// Corners that touch the ground, as shares of the half sizes, from the middle of the thing. A two-wheeler lies on its handlebar and its wheels, not on a box
const BOX = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [x, y, z]))),
  BIKE = [
    ...[-0.75, 0.75].flatMap((x) => [-0.12, 0.12].map((z) => [x, -1, z])),
    ...[-1, 1].flatMap((z) => [
      [0.4, 0.75, z],
      [-0.7, 0.3, z * 0.45],
      [0, -0.6, z * 0.6],
    ]),
    [0.35, 1, 0],
    [-1, 0, 0],
    [1, -0.3, 0],
  ];
const a = new THREE.Vector3(),
  b = new THREE.Vector3(),
  c = new THREE.Vector3(),
  q0 = new THREE.Quaternion(),
  m0 = new THREE.Matrix4(),
  m1 = new THREE.Matrix4();
export class Wreck {
  // city: CityWorld. ground: Town or CityMap. box: the size of every prop (Props.box)
  constructor({ scene, city, colliders, ground, box }) {
    Object.assign(this, { city, colliders, ground, box });
    this.group = new THREE.Group();
    this.group.name = 'wreck';
    scene.add(this.group);
    this.bodies = new Map(); // thing -> how it moves
    this.ropes = new Map(); // rope -> { meshes, L, ux, uz }
    this.due = []; // two-wheelers that are about to be pushed over by their neighbour
    this.shapes = []; // for Pool.update
    this.shadows = []; // for Effects.update
    this.folk = new Folk({ city, colliders, ground });
    this.ways = []; // where whatever moves will be in a moment, for the people
    this.events = []; // of this picture: { type: 'thud', of, kg, v, force, x, y, z }, or { type: 'howl', kind, who, x, z } each time the lights of a howling car go on
    this.howl = []; // the cars that are heard, no more than HOWL
    this.time = 0;
    this.tick = 0;
  }
  // Puts everything back at once: the player goes somewhere else
  clear() {
    for (const o of [...this.bodies.values()]) this._mend(o);
    this.due.length = 0;
    this.howl.length = 0;
    this.folk.clear();
  }
  _mend(o) {
    this.city.mend(o.thing);
    this._forget(o);
  }
  _forget(o) {
    this.bodies.delete(o.thing);
    this._free(o.meshes);
    for (const [r, l] of this.ropes)
      if (!r.posts.some((q) => this.bodies.has(q))) {
        this._free(l.meshes);
        this.ropes.delete(r);
      }
  }
  _free(meshes) {
    for (const m of meshes) m.removeFromParent();
    this.city.gone.push(...meshes);
  }

  // --- how it begins
  // hit: { ux, uz: how fast the thing moves now, x, z: where it was hit }
  hit(thing, { ux, uz, x, z }) {
    if (this.bodies.has(thing)) return null;
    const o = this._body(thing);
    if (thing.foot) this._tip(o, ux, uz);
    else if (thing.of === 'car') this._shove(o, ux, uz, x, z);
    else this._throw(o, ux, uz, x, z);
    if (thing.of === 'bike') this._row(o, ux, uz);
    return o;
  }
  _body(thing) {
    const { meshes, ropes } = this.city.take(thing),
      o = { thing, meshes, x: thing.x, y: thing.y, z: thing.z, at: this.time, rest: false, away: 0, loud: -1, M: new THREE.Matrix4() }; // prettier-ignore
    this.bodies.set(thing, o);
    if (meshes.length) this.group.add(...meshes);
    for (const { rope, meshes: l } of ropes) {
      const { a: p, b: q } = rope,
        dx = q[0] - p[0],
        dz = q[2] - p[2],
        L = Math.hypot(dx, dz) || 1;
      this.ropes.set(rope, { meshes: l, ux: dx / L, uz: dz / L, L });
      if (l.length) this.group.add(...l);
    }
    if (thing.prop !== undefined) o.shape = { kind: thing.kind, hue: thing.hue, s: 1, h: 0, whole: o.M.elements, dark: true }; // prettier-ignore
    let n = 0;
    for (const w of this.bodies.values()) if (!w.rest) n++;
    if (n > MOVING)
      for (const w of this.bodies.values())
        if (!w.rest) {
          this._settle(w);
          break;
        }
    return o;
  }
  // Tips over at its foot. The way it falls is the one it was pushed, turned to where nothing stands in its way and it does not lie across the road
  _tip(o, ux, uz) {
    const { thing } = o,
      v = Math.hypot(ux, uz) || 1,
      points = this._points(o.meshes),
      L = points.reduce((h, p) => Math.max(h, p[1]), 2);
    let dir = Math.atan2(uz, ux);
    if (thing.kind === 'board') dir = Math.cos(dir - thing.h) >= 0 ? thing.h : thing.h + Math.PI;
    else {
      let best = 1e9,
        to = dir;
      for (let k = -8; k <= 8; k++) {
        const w = dir + k * 0.2;
        // an arm that points to where it falls would hold it up
        let cost = Math.abs(k) * 0.45 + 0.5 * points.reduce((m, [x, , z]) => Math.max(m, x * Math.cos(w) + z * Math.sin(w)), 0); // prettier-ignore
        for (let s = 1; s <= L + 0.5; s++) {
          const f = this.ground.surface(thing.x + Math.cos(w) * s, thing.z + Math.sin(w) * s);
          if (f === SHUT) {
            cost += (L + 1 - s) * 1.2;
            break;
          }
          if (f === ROAD) cost += 0.35;
        }
        if (cost < best) {
          best = cost;
          to = w;
        }
      }
      dir = to;
    }
    Object.assign(o, {
      how: 'tip',
      points,
      L,
      dx: Math.cos(dir),
      dz: Math.sin(dir),
      a: 0.02,
      w: L > 4 ? clamp(0.25 + v * 0.04, 0.3, 1.2) : clamp(v * 0.22, 0.8, 4.5),
      most: Infinity,
      vx: ux * 0.3,
      vz: uz * 0.3,
    });
    // whoever stands where it comes down
    this.ways.push(Array.from({ length: Math.ceil(L) }, (_, k) => ({ x: thing.x + o.dx * (k + 1), z: thing.z + o.dz * (k + 1), t: 0.8, r: 0.5 }))); // prettier-ignore
  }
  // Up to 60 corners of what is drawn, to find out when it touches the ground
  _points(meshes) {
    const l = [];
    for (const { geometry: g } of meshes) {
      const p = g.attributes.position.array,
        n = p.length / 3,
        by = Math.max(1, Math.floor((n * meshes.length) / 60));
      for (let i = 0; i < n; i += by) l.push([p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]);
      let top = 0;
      for (let i = 0; i < n; i++) if (p[i * 3 + 1] > p[top * 3 + 1]) top = i;
      l.push([p[top * 3], p[top * 3 + 1], p[top * 3 + 2]]);
    }
    return l;
  }
  // A two-wheeler falls to one side, against the next one or to the ground
  _lean(thing, side, last) {
    const o = this._body(thing);
    Object.assign(o, {
      how: 'tip',
      dx: -Math.sin(thing.h) * side,
      dz: Math.cos(thing.h) * side,
      a: 0.1,
      w: 1.4,
      L: 1.2,
      most: last ? 1.17 : 0.92,
      vx: 0,
      vz: 0,
    });
    return o;
  }
  // Like dominoes: whatever two-wheeler stands within reach on the side it falls to goes next
  _row({ thing }, ux, uz) {
    const v = Math.hypot(ux, uz) || 1,
      next = this._next(thing, ux / v, uz / v, 0.1);
    if (next) this.due.push({ thing: next, from: thing, at: this.time + 0.08 });
  }
  _next(thing, dx, dz, least) {
    let best = null,
      near = 1.25;
    for (const q of this.city.tiles.get(thing.key)?.things ?? []) {
      if (q.off || q.of !== 'bike') continue;
      const ex = q.x - thing.x,
        ez = q.z - thing.z,
        d = Math.hypot(ex, ez);
      if (d < near && ex * dx + ez * dz > least * d) {
        near = d;
        best = q;
      }
    }
    return best;
  }
  _fall({ thing, from }) {
    if (thing.off) return;
    const ex = thing.x - from.x,
      ez = thing.z - from.z,
      side = -Math.sin(thing.h) * ex + Math.cos(thing.h) * ez > 0 ? 1 : -1,
      next = this._next(thing, -Math.sin(thing.h) * side, Math.cos(thing.h) * side, 0.5);
    this._lean(thing, side, !next);
    if (next) this.due.push({ thing: next, from: thing, at: this.time + 0.2 });
  }
  // A car stays on its wheels and slides
  _shove(o, ux, uz, x, z) {
    const { thing } = o,
      [x0, , , x1, , z1] = this.box[thing.kind],
      r = z1 * 0.95;
    Object.assign(o, {
      how: 'shove',
      h: thing.h,
      vx: ux,
      vz: uz,
      w: 0,
      r,
      balls: [-1, 0, 1].map((k) => k * ((x1 - x0) / 2 - r)),
      turn: ((x1 - x0) ** 2 + (2 * z1) ** 2) / 12,
      alarm: 9,
    });
    this._twist(o, x - thing.x, z - thing.z, ux, uz);
    this.howl = [...this.howl, o].slice(-HOWL);
  }
  _twist(o, ox, oz, vx, vz) {
    o.w = clamp(o.w + ((ox * vz - oz * vx) / o.turn) * 0.6, -3, 3);
  }
  // Everything else flies and tumbles
  _throw(o, ux, uz, x, z) {
    const { thing } = o,
      [x0, y0, z0, x1, y1, z1] = this.box[thing.kind].map((v) => v * thing.s),
      half = [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2],
      [hx, hy, hz] = half,
      long = hx > hz;
    // where its weight is: a little lower than its middle
    o.mid = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2 - hy * 0.15, (z0 + z1) / 2);
    Object.assign(o, {
      how: 'throw',
      q: new THREE.Quaternion().setFromAxisAngle(UP, -thing.h),
      v: new THREE.Vector3(),
      w: new THREE.Vector3(),
      I: [(hy * hy + hz * hz) / 3, (hx * hx + hz * hz) / 3, (hx * hx + hy * hy) / 3],
      ends: (thing.of === 'bike' ? BIKE : BOX).map(
        ([i, j, k]) => new THREE.Vector3(i * hx, j * hy + hy * 0.15, k * hz),
      ),
      r: clamp(Math.min(hx, hz) * 1.2, 0.25, 0.8),
      axis: long ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1),
      calm: 0,
      grip: { plastic: 0.5, bike: 0.7 }[thing.of] ?? 0.85,
      air: (AIR * 4 * (hx * hy + hy * hz + hx * hz)) / 3 / thing.kg, // it tumbles, so the middle of its three sides
    });
    const far = Math.max(0, Math.max(hx, hz) - o.r);
    o.balls = far > 0.35 ? [-far, 0, far] : [0];
    a.copy(o.mid).applyQuaternion(o.q);
    o.x += a.x;
    o.y += a.y;
    o.z += a.z;
    this._kick(o, ux, uz, x, z);
  }
  // The push of a car, at the height of its bumper: some of it goes up, and off the middle it makes the thing spin
  _kick(o, dx, dz, x, z) {
    const n = Math.hypot(dx, dz),
      y = this._floor(o) + BUMPER - o.y,
      up = clamp(n * 0.09, 0, o.thing.kg < 150 ? 2.2 : 1.2);
    a.set(clamp(x - o.x, -1, 1), clamp(y, -0.7, 0.7), clamp(z - o.z, -1, 1));
    b.set(dx, up, dz);
    o.v.add(b);
    this._spin(o, a, b);
    const w = o.w.length();
    if (w > 8) o.w.multiplyScalar(8 / w);
  }
  // A push p (metres per second of the whole thing) at the point r from its middle changes how it spins
  _spin(o, r, p) {
    c.crossVectors(r, p);
    this._ease(o, c);
    o.w.add(c);
  }
  _ease(o, v) {
    // from a push to a spin: divided by how hard it is to turn, around its own axes
    q0.copy(o.q).conjugate();
    v.applyQuaternion(q0);
    v.set(v.x / o.I[0], v.y / o.I[1], v.z / o.I[2]).applyQuaternion(o.q);
  }
  // the height of the ground under a body, kerb included
  _floor(o) {
    return this.ground.height(o.x, o.z) + this.ground.lift(o.x, o.z);
  }

  // --- how it goes on
  // car: CarPhysics, and y, how high it is. eye: the camera. traffic: the vehicles of City
  update(dt, breaks, car, y, traffic = [], eye) {
    this.events.length = 0;
    if (dt > 0) {
      this.time += dt;
      for (const e of breaks) if (e.type === 'break') this.hit(e.thing, e);
      for (let i = 0; i < this.due.length; i++) if (this.due[i].at <= this.time) this._fall(this.due.splice(i--, 1)[0]);
      for (const t of traffic) this._strays(t);
      const n = Math.max(1, Math.ceil(dt / STEP - 0.01));
      for (const o of this.bodies.values()) {
        if (o.gone) continue;
        if (o.how !== 'tip' || o.thing.of === 'bike') this._met(o, car, y, traffic);
        if (o.alarm > 0) this._howl(o, dt);
        if (o.rest) continue;
        if (o.how === 'throw') this._under(o);
        for (let k = 0; k < n && !o.rest; k++) this[`_${o.how}s`](o, dt / n);
        this._place(o);
      }
      for (const [r, l] of this.ropes) this._hang(r, l);
      this._people(dt, car, y, traffic);
      if ((this.tick += dt) > LOOK) {
        this.tick = 0;
        this._look(car, eye);
      }
    }
    this._show(car);
  }
  // Its lights blink, and its own horn sounds with them
  _howl(o, dt) {
    const was = Math.floor(o.alarm * BLINKS);
    o.alarm -= dt;
    if (o.alarm <= 0) this.howl = this.howl.filter((q) => q !== o);
    else if (Math.floor(o.alarm * BLINKS) < was && this.howl.includes(o))
      this.events.push({ type: 'howl', kind: o.thing.kind, who: Math.round(Math.abs(o.thing.x * 7 + o.thing.z)), x: o.x, z: o.z }); // prettier-ignore
  }
  // People and dogs get out of the way of the car, of whatever flies about, and of vehicles that were shoved off their lane
  _people(dt, car, y, traffic) {
    const l = this.ways;
    if (car && Math.abs(y - this.ground.height(car.x, car.z)) < 2)
      if (Math.hypot(car.vx, car.vz) + Math.abs(car.r) > 0.4)
        for (const arm of car.k.axles)
          l.push(way(car.x, car.z, car.vx, car.vz, car.k.radius, { turn: car.r, h: car.h, arm }));
    for (const o of this.bodies.values()) {
      if (o.rest || o.gone || o.how === 'tip') continue;
      const [vx, vz] = o.how === 'throw' ? [o.v.x, o.v.z] : [o.vx, o.vz];
      if (Math.hypot(vx, vz) > 1.5) for (const [x, z] of this._balls(o)) l.push(way(x, z, vx, vz, o.r));
    }
    for (const t of traffic)
      if (t.d && Math.abs(t.push) > 0.6) l.push(way(t.x, t.z, t.tx * t.v - t.tz * t.push, t.tz * t.v + t.tx * t.push, t.wide)); // prettier-ignore
    this.folk.eye = car;
    this.folk.update(dt, l);
    l.length = 0;
  }
  // A vehicle that was shoved off its lane takes along what stands there
  _strays(t) {
    if (!t.d || !(t.daze > 0) || Math.abs(t.push) + t.back < 1) return;
    const vx = t.tx * (t.v - t.back) - t.tz * t.push,
      vz = t.tz * (t.v - t.back) + t.tx * t.push,
      mass = 1300 * t.k.g;
    for (const k of t.balls) {
      const x = t.x + Math.cos(t.h) * k,
        z = t.z + Math.sin(t.h) * k,
        l = [];
      this.colliders.query(x, z, t.wide, (nx, nz, deep, { thing: q }) => {
        const share = q?.kg ? (mass * -(vx * nx + vz * nz)) / (mass + q.kg) : 0;
        if (share < (q?.foot ? 2.5 : 0.8)) return;
        q.off = true;
        l.push([q, { ux: -nx * share, uz: -nz * share, x: x - nx * t.wide, z: z - nz * t.wide }]);
      });
      for (const p of l) this.hit(...p);
    }
  }
  _tips(o, dt) {
    const { thing, L } = o,
      was = o.a;
    // the foot is dragged along for a moment
    const v = Math.hypot(o.vx, o.vz);
    if (v > 0.05) {
      const k = Math.max(0, v - 14 * dt) / v,
        x = o.x + o.vx * dt,
        z = o.z + o.vz * dt;
      o.vx *= k;
      o.vz *= k;
      if (this.ground.surface(x, z) === SHUT) o.vx = o.vz = 0;
      else {
        o.x = x;
        o.z = z;
        o.y += (this._floor(o) - o.y) * Math.min(1, dt * 12);
      }
    } else o.vx = o.vz = 0;
    o.w += ((1.5 * G) / L) * Math.sin(o.a) * dt;
    o.a += o.w * dt;
    let on = o.a >= o.most;
    if (!on && o.points && o.a > 0.35) {
      const ca = Math.cos(o.a),
        sa = Math.sin(o.a);
      for (const [px, py, pz] of o.points) {
        if (py < 0.8) continue;
        // turned by a around the foot, towards dx, dz
        const f = px * o.dx + pz * o.dz,
          g = f * ca + py * sa - f,
          x = o.x + px + o.dx * g,
          z = o.z + pz + o.dz * g,
          h = py * ca - f * sa + o.y;
        if (h < this.ground.height(x, z) + 0.04 || (py > L * 0.8 && this.ground.surface(x, z) === SHUT)) {
          on = true;
          break;
        }
      }
    }
    if (!on && o.a < 1.75) return;
    o.a = was;
    if (o.w > 0.35) this._thud(o, (o.w * L) / 2, o.x + o.dx * L * 0.7, o.z + o.dz * L * 0.7);
    if (o.w < 0.5) {
      o.w = 0;
      o.rest = !o.vx && !o.vz;
    } else o.w *= thing.of === 'bike' ? -0.15 : -0.22;
  }
  _shoves(o, dt) {
    o.x += o.vx * dt;
    o.z += o.vz * dt;
    o.h += o.w * dt;
    const v = Math.hypot(o.vx, o.vz),
      k = v > 0 ? Math.max(0, v - 7 * dt) / v : 0;
    o.vx *= k;
    o.vz *= k;
    o.w -= clamp(o.w, -4 * dt, 4 * dt);
    o.y += (this._floor(o) - o.y) * Math.min(1, dt * 12);
    this._walls(o, o.vx, o.vz, (x, z) => {
      o.vx = x;
      o.vz = z;
    });
    if (v < 0.05 && Math.abs(o.w) < 0.03) {
      o.vx = o.vz = o.w = 0;
      o.rest = true;
    }
  }
  // The ground under a thrown thing, once for each picture: a slope through the point below it
  _under(o) {
    const { gx, gz } = this.ground.slope(o.x, o.z, undefined, 1.5);
    o.g = { x: o.x, z: o.z, y: this._floor(o), gx, gz };
  }
  _throws(o, dt) {
    const { v, w, q, g } = o;
    v.y -= G * dt;
    v.multiplyScalar(1 / (1 + o.air * v.length() * dt)); // stops a bin within metres and hardly a scooter
    o.x += v.x * dt;
    o.y += v.y * dt;
    o.z += v.z * dt;
    const old = this.time - o.at; // it calms down, or a corner would twitch for a long time
    w.multiplyScalar(1 - Math.min(1, dt * (old > 2.5 ? 3 : 0.5)));
    if (old > 4) v.multiplyScalar(1 - Math.min(1, dt * 2));
    q0.set(w.x * dt * 0.5, w.y * dt * 0.5, w.z * dt * 0.5, 0).multiply(q);
    q.set(q.x + q0.x, q.y + q0.y, q.z + q0.z, q.w + q0.w).normalize();
    let deep = 0,
      down = 0;
    for (const e of o.ends) {
      a.copy(e).applyQuaternion(q);
      const under = g.y + (o.x + a.x - g.x) * g.gx + (o.z + a.z - g.z) * g.gz - o.y - a.y;
      if (under <= 0) continue;
      deep = Math.max(deep, under);
      b.crossVectors(w, a).add(v); // how fast this corner moves
      if (b.y >= 0) continue;
      down = Math.max(down, -b.y);
      const j = (-b.y * (b.y < -1.2 ? 1.25 : 1)) / this._stiff(o, a, 0, 1, 0),
        s = Math.hypot(b.x, b.z);
      let fx = 0,
        fz = 0;
      if (s > 1e-3) {
        const f = Math.min(o.grip * j, s / this._stiff(o, a, b.x / s, 0, b.z / s));
        fx = (-b.x / s) * f;
        fz = (-b.z / s) * f;
      }
      b.set(fx, j, fz);
      v.add(b);
      this._spin(o, a, b);
    }
    if (deep > 0) o.y += Math.min(deep, 0.02 + deep * 0.3);
    if (down > 1.5) this._thud(o, down, o.x, o.z);
    this._walls(o, v.x, v.z, (x, z) => {
      v.x = x;
      v.z = z;
    });
    // at rest once it has hardly moved for a moment
    const slow = (deep > 0 || o.calm) && v.length() < 0.35 && w.length() < 0.6;
    o.calm = slow ? o.calm + dt : 0;
    if (o.calm > 0.25 || old > 9) {
      v.set(0, 0, 0);
      w.set(0, 0, 0);
      o.rest = true;
    }
  }
  // how hard a corner is to push that way, compared with the whole thing
  _stiff(o, r, x, y, z) {
    const n = c.set(x, y, z),
      ax = r.y * n.z - r.z * n.y,
      ay = r.z * n.x - r.x * n.z,
      az = r.x * n.y - r.y * n.x;
    c.set(ax, ay, az);
    this._ease(o, c);
    return 1 + (c.y * r.z - c.z * r.y) * x + (c.z * r.x - c.x * r.z) * y + (c.x * r.y - c.y * r.x) * z;
  }
  // Houses, walls and trees throw it back a little. What stands in its way and gives way itself takes its share, if the push is strong enough
  _walls(o, vx, vz, set) {
    const { thing } = o,
      high = o.y - this.ground.height(o.x, o.z),
      passed = [];
    if (high < 2.6)
      for (const [px, pz] of this._balls(o))
        this.colliders.query(px, pz, o.r, (nx, nz, depth, hit) => {
          if (hit.tag === 'person' || hit.tag === 'dog') return;
          const v = -(vx * nx + vz * nz),
            q = hit.thing;
          if (q) {
            const share = q.kg ? (thing.kg * Math.max(0, v)) / (thing.kg + q.kg) : 0;
            if (share > (q.foot ? 4 : 0.9)) {
              vx += (nx * share * q.kg) / thing.kg;
              vz += (nz * share * q.kg) / thing.kg;
              set(vx, vz);
              q.off = true;
              passed.push([q, { ux: -nx * share, uz: -nz * share, x: px - nx * o.r, z: pz - nz * o.r }]);
              return;
            }
          }
          o.x += nx * depth;
          o.z += nz * depth;
          o.wall = { nx, nz, at: this.time };
          if (v <= 0) return;
          if (v > 2) this._thud(o, v, px, pz);
          vx += nx * v * 1.25;
          vz += nz * v * 1.25;
          set(vx, vz);
        });
    for (const p of passed) this.hit(...p);
    // never into a house, whatever happens
    if (this.ground.surface(o.x, o.z) === SHUT) {
      [o.x, o.z] = o.free ?? [thing.x, thing.z];
      set(-vx * 0.2, -vz * 0.2);
    } else o.free = [o.x, o.z];
  }
  // the round shapes that it collides with, along its longer side
  _balls(o) {
    let dx = 0,
      dz = 0;
    if (o.how === 'shove') {
      dx = Math.cos(o.h);
      dz = Math.sin(o.h);
    } else if (o.how === 'throw') {
      a.copy(o.axis).applyQuaternion(o.q);
      dx = a.x;
      dz = a.z;
    } else return [[o.x + o.dx * 0.5, o.z + o.dz * 0.5]];
    return o.balls.map((k) => [o.x + dx * k, o.z + dz * k]);
  }
  // The player's car and the traffic drive into it once more
  _met(o, car, y, traffic) {
    const { thing } = o,
      r = o.r ?? 0.45;
    if (car && Math.abs(car.x - o.x) < 5 && Math.abs(car.z - o.z) < 5 && Math.abs(o.y - y) < 1.7) {
      const { axles, radius } = car.k;
      for (const k of axles)
        for (const [px, pz] of this._balls(o)) {
          const ox = Math.cos(car.h) * k,
            oz = Math.sin(car.h) * k,
            dx = car.x + ox - px,
            dz = car.z + oz - pz,
            d = Math.hypot(dx, dz),
            deep = radius + r - d;
          if (deep <= 0 || d < 1e-6) continue;
          const nx = dx / d,
            nz = dz / d,
            stuck = thing.kg > 500 && o.wall && this.time - o.wall.at < 0.1 && o.wall.nx * nx + o.wall.nz * nz > 0.4; // between the car and a house
          if (stuck) {
            car.x += nx * deep;
            car.z += nz * deep;
          }
          this._loosen(o);
          const [ux, uz] = o.how === 'throw' ? [o.v.x, o.v.z] : [o.vx, o.vz],
            hit = collide(car, ox, oz, nx, nz, stuck ? Infinity : thing.kg, ux, uz);
          if (!stuck) this._push(o, -nx * deep, -nz * deep);
          if (!hit) continue;
          if (!stuck) this._more(o, hit.ux - ux, hit.uz - uz, px + nx * r, pz + nz * r);
          if (hit.v > 1.5) this._thud(o, hit.v, px, pz, hit.force);
        }
    }
    for (const t of traffic) {
      if (!t.d || Math.abs(t.x - o.x) > t.half + 3 || Math.abs(t.z - o.z) > t.half + 3 || Math.abs(t.y - o.y) > 2)
        continue;
      const ch = Math.cos(t.h),
        sh = Math.sin(t.h);
      for (const k of t.balls)
        for (const [px, pz] of this._balls(o)) {
          const dx = px - t.x - ch * k,
            dz = pz - t.z - sh * k,
            d = Math.hypot(dx, dz),
            deep = t.wide + r - d;
          if (deep <= 0 || d < 1e-6) continue;
          const nx = dx / d,
            nz = dz / d;
          this._loosen(o);
          const [ux, uz] = o.how === 'throw' ? [o.v.x, o.v.z] : [o.vx, o.vz],
            v = (t.tx * t.v - ux) * nx + (t.tz * t.v - uz) * nz,
            mass = 1300 * t.k.g;
          this._push(o, nx * deep, nz * deep);
          if (v <= 0) continue;
          const j = v / (1 / mass + 1 / thing.kg);
          t.v = Math.max(0, t.v - (j / mass) * Math.max(0, nx * t.tx + nz * t.tz));
          this._more(o, (nx * j) / thing.kg, (nz * j) / thing.kg, px - nx * r, pz - nz * r);
          if (v > 2) this._thud(o, v, px, pz);
        }
    }
  }
  // It moves again. A two-wheeler that leaned or lay beside its foot is now thrown about like everything else
  _loosen(o) {
    if (o.how === 'tip') {
      const { x, y, z } = o,
        M = o.M.clone();
      this._throw(o, 0, 0, x, z);
      o.q.setFromRotationMatrix(M);
      a.copy(o.mid).applyQuaternion(o.q);
      Object.assign(o, { x: x + a.x, y: y + a.y, z: z + a.z });
    }
    if (o.rest) {
      o.rest = false;
      o.at = this.time;
      o.calm = 0;
    }
  }
  _push(o, dx, dz) {
    if (this.ground.surface(o.x + dx, o.z + dz) === SHUT) return;
    o.x += dx;
    o.z += dz;
  }
  _more(o, dx, dz, x, z) {
    if (o.how === 'throw') this._kick(o, dx, dz, x, z);
    else {
      o.vx += dx;
      o.vz += dz;
      this._twist(o, x - o.x, z - o.z, dx, dz);
    }
  }
  _thud(o, v, x, z, force = 0) {
    if (this.time - o.loud < 0.12) return;
    o.loud = this.time;
    this.events.push({ type: 'thud', of: o.thing.of, kg: o.thing.kg, v, force, x, y: o.y, z });
  }
  // At rest wherever it is by now, because too much else moves
  _settle(o) {
    for (let k = 0; k < 400 && !o.rest; k++) {
      if (o.how === 'throw') this._under(o);
      this[`_${o.how}s`](o, 1 / 60);
    }
    o.rest = true;
    this._place(o);
  }

  // --- where it is drawn
  _place(o) {
    const { M, thing } = o;
    if (o.how === 'tip') {
      q0.setFromAxisAngle(a.set(o.dz, 0, -o.dx), o.a);
      M.compose(b.set(o.x, o.y, o.z), q0, c.setScalar(1));
      if (o.shape) M.multiply(m0.makeRotationY(-thing.h)).multiply(m1.makeScale(thing.s, thing.s, thing.s));
    } else if (o.how === 'shove') {
      const { gx, gz } = this.ground.slope(o.x, o.z, undefined, 2);
      q0.setFromUnitVectors(UP, a.set(-gx, 1, -gz).normalize());
      M.compose(b.set(o.x, o.y, o.z), q0, c.setScalar(thing.s)).multiply(m0.makeRotationY(-o.h));
    } else {
      a.copy(o.mid).applyQuaternion(o.q);
      M.compose(b.set(o.x - a.x, o.y - a.y, o.z - a.z), o.q, c.setScalar(thing.s));
    }
    for (const m of o.meshes) {
      m.matrix.copy(M);
      m.matrixWorldNeedsUpdate = true;
    }
  }
  // A cable goes along with the poles it hangs from: each end moves with its pole, and the more it lies down, the less it sags
  _hang(rope, l) {
    const { a: p } = rope,
      ends = rope.posts.map((q) => {
        const o = this.bodies.get(q);
        return o ? [o.x - q.x + o.dx * HUNG * Math.sin(o.a), Math.max(0.12, HUNG * Math.cos(o.a)) - HUNG + o.y - q.y, o.z - q.z + o.dz * HUNG * Math.sin(o.a)] : [0, 0, 0]; // prettier-ignore
      }),
      [A, B] = ends,
      sag = 1 - 0.42 * (Math.min(1, -A[1] / HUNG) + Math.min(1, -B[1] / HUNG)),
      kx = l.ux / l.L,
      kz = l.uz / l.L,
      D = B.map((v, i) => v - A[i]),
      rise = (rope.b[1] - rope.a[1]) / l.L, // the straight line between the two ends
      E = this._m ?? (this._m = new THREE.Matrix4());
    // x' = x + A + (B - A) * how far along, and the sag shrinks towards the line
    E.set(
      1 + D[0] * kx, 0, D[0] * kz, p[0] + A[0],
      D[1] * kx + (1 - sag) * rise * l.ux, sag, D[1] * kz + (1 - sag) * rise * l.uz, p[1] + A[1],
      D[2] * kx, 0, 1 + D[2] * kz, p[2] + A[2],
      0, 0, 0, 1,
    ); // prettier-ignore
    for (const m of l.meshes) {
      m.matrix.copy(E);
      m.matrixWorldNeedsUpdate = true;
    }
  }
  _show(car) {
    this.shapes.length = this.shadows.length = 0;
    for (const o of this.bodies.values()) {
      if (!o.shape || o.gone) continue;
      const { elements: e } = o.M,
        s = o.shape,
        d = car ? Math.hypot(e[12] - car.x, e[14] - car.z) : 0;
      if (d > SHOWN) continue;
      s.x = e[12];
      s.y = e[13];
      s.z = e[14];
      s.dark = !(o.alarm > 0 && (o.alarm * BLINKS) % 1 > 0.5);
      s.brake = !s.dark;
      this.shapes.push(s);
      if (d < 60) this._shadow(o);
    }
    this.shapes.push(...this.folk.show(car, SHOWN));
  }
  _shadow(o) {
    const [x0, , z0, x1, , z1] = this.box[o.thing.kind],
      floor = o.how === 'throw' && o.g ? o.g.y : o.y,
      l = (x1 - x0) * 0.98,
      w = (z1 - z0) * 0.98;
    let h = o.how === 'shove' ? o.h : o.thing.h,
      dim = 1,
      { x, z } = o;
    if (o.how === 'throw') {
      a.set(1, 0, 0).applyQuaternion(o.q);
      h = Math.atan2(a.z, a.x);
      dim = clamp(1.3 - (o.y - floor) * 0.6, 0, 0.8);
    } else if (o.how === 'tip') {
      x += o.dx * 0.5 * Math.sin(o.a);
      z += o.dz * 0.5 * Math.sin(o.a);
      dim = 0.8;
    }
    this.shadows.push({ id: -2, x, y: floor - 0.01, z, h, l, w, dim });
  }

  // --- how it ends
  _look(car, eye) {
    const e = eye?.matrixWorld?.elements;
    for (const o of [...this.bodies.values()]) {
      const { thing } = o,
        there = this.city.tiles.get(thing.key)?.things.includes(thing),
        far = car ? Math.hypot(thing.x - car.x, thing.z - car.z) : 0;
      if (!there) {
        this._forget(o);
        continue;
      }
      if (far > BACK) {
        this._mend(o);
        continue;
      }
      for (const m of o.meshes) m.visible = !o.gone && far < SHOWN;
      if (o.gone || !o.rest || !e || !this._blocks(o)) continue;
      // what lies on the road is cleared away as soon as nobody looks, or the traffic would drive through it
      const dx = o.x - e[12],
        dz = o.z - e[14],
        d = Math.hypot(dx, dz) || 1;
      o.away = d > 12 && (d > SHOWN || (-e[8] * dx - e[10] * dz) / d < 0.35) ? o.away + LOOK : 0;
      if (o.away < 1.5) continue;
      o.gone = true;
      o.alarm = 0;
      for (const m of o.meshes) m.visible = false;
    }
    this.folk.tidy(car, BACK);
    for (const [r, l] of this.ropes) {
      const far = car ? Math.hypot(r.a[0] - car.x, r.a[2] - car.z) : 0;
      for (const m of l.meshes) m.visible = far < SHOWN && !r.posts.some((q) => this.bodies.get(q)?.gone);
    }
  }
  _blocks(o) {
    if (this.ground.surface(o.x, o.z) === ROAD) return true;
    if (o.how !== 'tip') return false;
    for (let s = 1; s < o.L; s++) if (this.ground.surface(o.x + o.dx * s, o.z + o.dz * s) === ROAD) return true;
    return false;
  }
}
