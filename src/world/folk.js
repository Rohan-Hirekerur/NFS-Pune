// People and dogs always get away (user, 25 Dec 2026). Whoever stands where the car will be in a moment, or where something it has knocked loose will be, leaps to a free
// spot beside its way, and looks after the car from there. Where there is no such spot they stay, and stop the car like a post: nobody is ever run over.
const AHEAD = 0.7, // seconds
  WIDE = 0.24, // half a person, in metres
  ROOM = 0.3, // metres that they want to keep
  SHUT = 3,
  ROAD = 2,
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lives = (kind) => /^(person|dog)/.test(kind);
// Where something round will be: points { x, z, t: in how many seconds, r: how wide it is there }. turn: how fast it spins, h and arm: the way it points and how far the round
// part is from its middle, x and z, so that the tail of a car in a spin counts as well
export function way(x, z, vx, vz, r, { turn = 0, h = 0, arm = 0 } = {}, time = AHEAD) {
  const v = Math.hypot(vx, vz) + Math.abs(turn * arm),
    n = Math.max(1, Math.ceil((v * time) / 1.2)),
    l = [];
  for (let k = 0; k <= n; k++) {
    const t = (time * k) / n,
      w = h + turn * t;
    l.push({ x: x + vx * t + Math.cos(w) * arm, z: z + vz * t + Math.sin(w) * arm, t, r });
  }
  return l;
}
export class Folk {
  constructor({ city, colliders, ground }) {
    Object.assign(this, { city, colliders, ground });
    this.away = new Map(); // thing -> { x, y, z, h: where it is now, ... }, everybody who has leapt
    this.lists = new WeakMap(); // the things of a square -> the living ones
    this.shapes = [];
  }
  _in(tile) {
    let l = this.lists.get(tile.things);
    if (!l) this.lists.set(tile.things, (l = tile.things.filter((q) => lives(q.kind))));
    return l;
  }
  // ways: from way(), of everything that moves about
  update(dt, ways) {
    for (const f of this.away.values()) this._move(f, dt);
    for (const l of ways) this._warn(l);
    // whoever has landed, and need not leap again, stands there like a post
    for (const f of this.away.values()) if (f.t >= 1 && f.stand) f.stand.off = false;
  }
  // Whoever is in this way leaps
  _warn(l) {
    let x0 = 1e9,
      x1 = -1e9,
      z0 = 1e9,
      z1 = -1e9;
    for (const p of l) {
      x0 = Math.min(x0, p.x);
      x1 = Math.max(x1, p.x);
      z0 = Math.min(z0, p.z);
      z1 = Math.max(z1, p.z);
    }
    const inside = (q) => q.x > x0 - 3 && q.x < x1 + 3 && q.z > z0 - 3 && q.z < z1 + 3;
    for (const tile of this.city.tiles.values()) {
      if (tile.x > x1 + 3 || tile.x + tile.s < x0 - 3 || tile.z > z1 + 3 || tile.z + tile.s < z0 - 3) continue;
      for (const q of this._in(tile)) if (!q.off && inside(q)) this._fear(q, q, l);
    }
    for (const [q, f] of this.away) if (f.t >= 1 && inside(f)) this._fear(q, f, l);
  }
  _fear(q, at, l) {
    let hit = null;
    for (const p of l) if (Math.hypot(p.x - at.x, p.z - at.z) < p.r + WIDE + ROOM) { hit = p; break; } // prettier-ignore
    if (!hit) return;
    const to = this._spot(q, at, l, hit) ?? this._spot(q, at, l, hit, true);
    if (to) this._leap(q, at, to, hit);
  }
  // The nearest free spot out of the way, best on the footpath and on the side where they stand already. tight: in a crowd, and between parked scooters
  _spot(q, at, l, hit, tight = false) {
    const k = l.indexOf(hit),
      a = l[Math.max(0, k - 1)],
      b = l[Math.min(l.length - 1, k + 1)],
      w = Math.atan2(b.z - a.z, b.x - a.x),
      side = (at.z - a.z) * Math.cos(w) - (at.x - a.x) * Math.sin(w) >= 0 ? 1 : -1,
      mine = this.away.get(q)?.stand ?? q;
    let best = 1e9,
      to = null;
    for (const s of [side, -side])
      for (const turn of [0, 0.5, -0.5, 1])
        for (let d = tight ? 0.5 : 1.2; d <= 4.2; d += tight ? 0.3 : 0.5) {
          const cost = d + (s === side ? 0 : 1.5) + Math.abs(turn);
          if (cost >= best || (s !== side && hit.t < 0.3)) break; // too late to cross over
          const g = w + s * (Math.PI / 2 - turn),
            x = at.x + Math.cos(g) * d,
            z = at.z + Math.sin(g) * d,
            f = this.ground.surface(x, z);
          if (f === SHUT) break; // not through a house either
          if (l.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + WIDE + (tight ? 0.05 : ROOM + p.t * 0.4))) continue; // prettier-ignore
          if (f === ROAD && cost + 1.5 >= best) continue;
          let free = tight || ![...this.away.values()].some((o) => o.thing !== q && Math.hypot(o.to[0] - x, o.to[2] - z) < 0.5); // prettier-ignore
          this.colliders.query(x, z, WIDE + 0.1, (nx, nz, deep, o) => {
            if (o.thing !== mine && !(tight && (o.tag === 'person' || o.thing))) free = false;
          });
          if (!free) continue;
          best = cost + (f === ROAD ? 1.5 : 0);
          to = { x, z, g, d };
          break;
        }
    return to;
  }
  _leap(q, at, to, hit) {
    let f = this.away.get(q);
    const dog = q.kind === 'dog';
    if (!f) {
      f = {
        thing: q,
        x: q.x,
        y: q.y,
        z: q.z,
        h: q.h,
        stand: null,
        shape: { kind: q.kind, hue: q.hue, s: q.s, pitch: 0, roll: 0 },
      };
      this.city.take(q);
      this.away.set(q, f);
    }
    if (f.stand) f.stand.off = true;
    Object.assign(f, {
      from: [at.x, at.y, at.z],
      to: [to.x, this.ground.height(to.x, to.z) + this.ground.lift(to.x, to.z), to.z],
      g: to.g,
      high: dog ? 0.2 : 0.18 + to.d * 0.1,
      t: 0,
      long: clamp(Math.min(to.d * 0.2, hit.t * 0.9), 0.16, 0.6),
      look: 0,
      stand: null,
    });
    if (!dog) {
      f.stand = { off: true };
      this.colliders.own = q.key;
      this.colliders.post(to.x, to.z, WIDE, 'person', f.stand);
      this.colliders.own = null;
    }
    if (dog) f.h = to.g;
  }
  _move(f, dt) {
    const { shape: s } = f;
    if (f.t < 1) {
      f.t = Math.min(1, f.t + dt / f.long);
      const k = f.t * (2 - f.t),
        up = Math.sin(Math.PI * f.t),
        w = f.g - f.h;
      f.x = f.from[0] + (f.to[0] - f.from[0]) * k;
      f.z = f.from[2] + (f.to[2] - f.from[2]) * k;
      f.y = f.from[1] + (f.to[1] - f.from[1]) * k + up * f.high;
      s.pitch = -Math.cos(w) * 0.4 * up;
      s.roll = Math.sin(w) * 0.4 * up;
      f.look = 4;
    } else if (f.look > 0 && this.eye) {
      // they look after whoever that was
      f.look -= dt;
      const d = Math.atan2(this.eye.z - f.z, this.eye.x - f.x) - f.h;
      f.h += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 4);
    }
  }
  // back to where they stood
  forget(f, mend = true) {
    if (f.stand) f.stand.off = true;
    this.away.delete(f.thing);
    if (mend) this.city.mend(f.thing);
  }
  clear() {
    for (const f of [...this.away.values()]) this.forget(f);
  }
  tidy(car, far) {
    for (const f of [...this.away.values()]) {
      const { thing: q } = f;
      if (!this.city.tiles.get(q.key)?.things.includes(q)) this.forget(f, false);
      else if (car && Math.hypot(q.x - car.x, q.z - car.z) > far) this.forget(f);
    }
  }
  // for Pool.update
  show(car, far) {
    this.shapes.length = 0;
    for (const f of this.away.values()) {
      if (car && Math.hypot(f.x - car.x, f.z - car.z) > far) continue;
      Object.assign(f.shape, { x: f.x, y: f.y, z: f.z, h: f.h });
      this.shapes.push(f.shape);
    }
    return this.shapes;
  }
}
