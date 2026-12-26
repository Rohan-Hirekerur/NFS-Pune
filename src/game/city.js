// The open city: map lookups, the player and Pune's evening traffic. No graphics here, so whole drives run in tests.
import { CarPhysics } from '../vehicle/physics.js';
import { CAR, collide } from '../vehicle/contact.js';
import { survey, CELL, REACH } from './survey.js';
import { CLIMB, Deck, deckAt, UP } from './deck.js';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  len = (x, z) => Math.sqrt(x * x + z * z);
const NONE = { throttle: 0, brake: 0, steer: 0, handbrake: 0, nitro: 0 };
export const GREEN = 9,
  AMBER = 2.5,
  SLOT = GREEN + AMBER;

// ---------------------------------------------------------------- map lookups
// y: how high the one who asks is, for the places where a flyover crosses over a street (deck.js). Without it, the answer is about the street.
export class CityMap {
  // buf: the file with the ground, or what survey made of it
  constructor(json, buf) {
    const { box } = json;
    this.json = json;
    this.box = box;
    this.names = json.names;
    this.signals = json.signals;
    this.play = json.play;
    this.cols = json.hw;
    this.rows = json.hh;
    this.step = json.step;
    this.W = Math.round(box.x1 - box.x0);
    this.H = Math.round(box.z1 - box.z0);
    this.decks = (json.decks ?? []).map((d) => new Deck(d));
    Object.assign(this, buf.cells ? buf : survey(json, buf));
  }
  // the spot of a flyover that somebody at height y is on, or null
  deck(x, z, y) {
    return this.decks.length ? deckAt(this.decks, x, z, y) : null;
  }
  height(x, z, y) {
    const q = this.deck(x, z, y);
    if (q && !q.lip) return q.y;
    const n = this.cols,
      fx = clamp((x - this.box.x0) / this.step, 0, n - 1.001),
      fz = clamp((z - this.box.z0) / this.step, 0, this.rows - 1.001),
      i = Math.floor(fx),
      j = Math.floor(fz),
      u = fx - i,
      v = fz - j,
      H = this.heights,
      o = j * n + i;
    return (H[o] * (1 - u) + H[o + 1] * u) * (1 - v) + (H[o + n] * (1 - u) + H[o + n + 1] * u) * v;
  }
  slope(x, z, y, e = 3) {
    const q = this.deck(x, z, y);
    if (q) return q.deck.slope(q, e);
    return {
      gx: (this.height(x + e, z) - this.height(x - e, z)) / (2 * e),
      gz: (this.height(x, z + e) - this.height(x, z - e)) / (2 * e),
    };
  }
  surface(x, z, y) {
    const up = this.deck(x, z, y);
    if (up) return up.deck.surface(up.o);
    const i = Math.floor(x - this.box.x0),
      j = Math.floor(z - this.box.z0);
    return i < 0 || j < 0 || i >= this.W || j >= this.H ? 0 : this.cells[j * this.W + i];
  }
  lift(x, z, y) {
    return this.surface(x, z, y) === 2 ? 0 : 0.15;
  }
  // distance to the edge of the playable area (positive inside) and the direction back in
  wall(x, z, out = {}) {
    const P = this.play,
      n = P.length;
    let best = 1e9,
      inside = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ax = P[j][0],
        az = P[j][1],
        bx = P[i][0],
        bz = P[i][1],
        ex = bx - ax,
        ez = bz - az,
        t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez), 0, 1),
        dx = ax + ex * t - x,
        dz = az + ez * t - z,
        d = dx * dx + dz * dz;
      if (d < best) {
        best = d;
        out.nx = dx;
        out.nz = dz;
      }
      if (az > z !== bz > z && x < ax + ((z - az) / ez) * ex) inside = !inside;
    }
    const d = Math.sqrt(best) || 1e-6,
      s = inside ? -1 : 1;
    out.nx *= s / d;
    out.nz *= s / d;
    out.d = inside ? d : -d;
    return out;
  }
  inPlay(x, z) {
    return this.wall(x, z, W).d > 0;
  }
  // The road at this point, or null. Inside two roads at once (a junction) the one you are deeper in wins. d: how far its middle line is, deep: how far its edge is
  // (negative on the road itself), ax and az: where this straight piece of it begins, tx and tz: the way it runs, hw: half its width
  road(x, z, out = {}, y = undefined) {
    const up = this.deck(x, z, y);
    if (up) {
      const { deck, s, o, tx, tz } = up;
      return Object.assign(out, {
        name: this.names[deck.n] ?? null,
        id: -1,
        d: Math.abs(o),
        deep: Math.abs(o) - deck.half,
        ax: x - tx * s + tz * o,
        az: z - tz * s - tx * o,
        tx,
        tz,
        hw: deck.half,
        imp: 0,
      });
    }
    const a = Math.floor((x - this.box.x0) / CELL),
      cell = Math.floor((z - this.box.z0) / CELL) * this.gw + a,
      S = this.segs;
    if (a < 0 || a >= this.gw || cell < 0 || cell >= this.from.length - 1) return null;
    let best = 1e9,
      near = 0,
      k = -1;
    for (let q = this.from[cell]; q < this.from[cell + 1]; q++) {
      const o = this.list[q] * 7,
        ax = S[o],
        az = S[o + 1],
        ex = S[o + 2] - ax,
        ez = S[o + 3] - az,
        t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1),
        d = len(ax + ex * t - x, az + ez * t - z);
      if (d > REACH || d - S[o + 4] >= best) continue;
      best = d - S[o + 4];
      k = o;
      near = d;
    }
    if (k < 0) return null;
    const ex = S[k + 2] - S[k],
      ez = S[k + 3] - S[k + 1],
      L = len(ex, ez) || 1,
      n = this.json.roads[S[k + 5]].n;
    out.name = n < 0 ? null : this.names[n];
    out.id = S[k + 5];
    out.d = near;
    out.deep = best;
    out.ax = S[k];
    out.az = S[k + 1];
    out.tx = ex / L;
    out.tz = ez / L;
    out.hw = S[k + 4];
    out.imp = S[k + 6];
    return out;
  }
  get net() {
    return (this._net ??= new Net(this));
  }
  nearestRoadPoint(x, z, h = null, min = 0, up = false) {
    return safePoint(this, x, z, h, min, up);
  }
}
let OW = 0;
const W = {},
  R = {},
  O = { x: 0, z: 0, tx: 1, tz: 0 };
// A safe place to put a car back on the road: left half, facing the way traffic goes (the way closest to h when both are allowed). ground: CityMap or Town
// up: on the flyover, otherwise on the street
export function safePoint(ground, x, z, h = null, min = 0, up = false) {
  let best = 1e9,
    D = null,
    S = 0;
  const c = h === null ? 1 : Math.cos(h),
    s = h === null ? 0 : Math.sin(h);
  for (const d of ground.net.dirs) {
    if (!d.live || !!d.up !== up) continue;
    for (let i = 0; i < d.n; i++) {
      const q = len(d.x[i] - x, d.z[i] - z) + (h === null ? 0 : (1 - d.tx[i] * c - d.tz[i] * s) * (d.one ? 0.5 : 2));
      if (q < best && q >= min) {
        best = q;
        D = d;
        S = (i / (d.n - 1)) * d.L;
      }
    }
  }
  if (!D && up) return safePoint(ground, x, z, h, min);
  const lat = -D.hw / 2,
    at = clamp(S, Math.min(3, D.L / 2), D.L - Math.min(3, D.L / 2));
  onEdge(D, at, lat);
  return { x: O.x, z: O.z, h: Math.atan2(O.tz, O.tx), y: ground.height(O.x, O.z, up ? UP : undefined) };
}

// ---------------------------------------------------------------- signals
const phase = (sig, k, time) => {
  const cyc = sig.app.length * SLOT,
    u = ((((time + sig.off) % cyc) + cyc) % cyc) - k * SLOT;
  return u >= 0 && u < GREEN ? 0 : u >= GREEN && u < SLOT ? 1 : 2;
};
export function signalState(sig, k, time) {
  const cyc = sig.app.length * SLOT,
    u = (((time + sig.off) % cyc) + cyc) % cyc,
    r = u - k * SLOT;
  return r >= 0 && r < GREEN
    ? { state: 'green', left: GREEN - r }
    : r >= GREEN && r < SLOT
      ? { state: 'amber', left: SLOT - r }
      : { state: 'red', left: (k * SLOT - u + cyc) % cyc };
}

// ---------------------------------------------------------------- road network for traffic
// One entry per driving direction. Offsets across the road ("lat") are to the right of travel, so the left lane is negative.
const onEdge = (d, s, lat) => {
  const f = clamp(s / d.ds, 0, d.n - 1.0001),
    i = f | 0,
    u = f - i,
    w = 1 - u;
  let tx = d.tx[i] * w + d.tx[i + 1] * u,
    tz = d.tz[i] * w + d.tz[i + 1] * u;
  const q = 1 / Math.sqrt(tx * tx + tz * tz);
  O.tx = tx *= q;
  O.tz = tz *= q;
  if (d.tight) {
    const a = d.left[i] * w + d.left[i + 1] * u,
      b = d.right[i] * w + d.right[i + 1] * u;
    lat = a > b ? (a + b) / 2 : lat < a ? a : lat > b ? b : lat;
  }
  O.x = d.x[i] * w + d.x[i + 1] * u - tz * lat;
  O.z = d.z[i] * w + d.z[i + 1] * u + tx * lat;
};
// is the point within r of the first (or last) 30 m of a road?
const within = (d, start, x, z, r) => {
  for (let i = start ? 1 : Math.max(1, d.n - 12), n = start ? Math.min(d.n, 13) : d.n; i < n; i++) {
    const ax = d.x[i - 1],
      az = d.z[i - 1],
      ex = d.x[i] - ax,
      ez = d.z[i] - az,
      px = x - ax,
      pz = z - az,
      t = clamp((px * ex + pz * ez) / (ex * ex + ez * ez || 1), 0, 1),
      dx = px - ex * t,
      dz = pz - ez * t;
    if (dx * dx + dz * dz < r * r) return true;
  }
  return false;
};
// Room on one side of each point of a road (g = 1 right, -1 left): the narrowest within 5 m, then eased
const room = (map, d, g, facing) => {
  const n = d.n,
    w = d.hw,
    a = new Float32Array(n),
    b = new Float32Array(n),
    k = d.ds * 0.45,
    // the foot of a ramp is tarmac as long as it is level with the street, although the ground under it is closed
    shut = (x, z) => map.surface(x, z) === 3 && map.surface(x, z, map.height(x, z) - CLIMB + 0.3) === 3;
  for (let i = 0; i < n; i++) {
    const tx = d.tx[i],
      tz = d.tz[i];
    a[i] = w;
    for (let l = 0; l < w + 0.85; l += 0.4) {
      const x = d.x[i] - tz * l * g,
        z = d.z[i] + tx * l * g;
      if (!shut(x, z) && !shut(x - tx * k, z - tz * k) && !shut(x + tx * k, z + tz * k)) continue;
      a[i] = l - 0.95;
      if (l < 1.7) d.slim = true;
      if (l < 0.3) d.shut = true;
      break;
    }
    for (const e of facing) if (e[i] * g > 0) a[i] = Math.min(a[i], Math.max(1, Math.abs(e[i]) / 2 - 1.05));
  }
  for (let i = 0; i < n; i++) {
    let v = 1e9;
    for (let j = Math.max(0, i - 2); j <= Math.min(n - 1, i + 2); j++) v = Math.min(v, a[j]);
    b[i] = v;
  }
  for (let i = 0; i < n; i++) {
    let v = 0,
      m = 0;
    for (let j = Math.max(0, i - 2); j <= Math.min(n - 1, i + 2); j++, m++) v += b[j];
    a[i] = v / m;
  }
  return a;
};
const spread = (lo, hi, gap) => {
  if (hi <= lo) return [(lo + hi) / 2];
  const n = Math.max(1, Math.round((hi - lo) / gap));
  return Array.from({ length: n + 1 }, (_, i) => lo + ((hi - lo) * i) / n);
};
// Where vehicles keep on a road: the lanes, and the many lines a scooter can take. Where a street has less room than its width on the map, from one end to the other
// (the lower end of JM Road, beside the flyover), they share the room there is: two lanes pressed onto one line put a rickshaw into the scooter beside it (#34)
export const lanes = ({ hw: w, one, left, right }) => {
  const a = left ? Math.min(...left) : -w,
    b = right ? Math.max(...right) : w,
    L = one
      ? (w > 6.3 ? [-0.75, -0.25, 0.25, 0.75] : w > 5.3 ? [-2 / 3, 0, 2 / 3] : w > 3 ? [-0.5, 0.5] : [0]).map(
          (l) => l * w,
        )
      : [-w / 2],
    lo = Math.max(a, L[0]),
    hi = Math.min(b, L.at(-1));
  return {
    lanes: one && L.length > 1 && (lo > L[0] || hi < L.at(-1)) ? spread(lo, hi, L[1] - L[0]) : L,
    narrow: one
      ? spread(Math.max(a, -w + 0.75), Math.min(b, w - 0.75), 0.95)
      : spread(Math.max(a, -w + 0.75), -0.75, 0.95),
  };
};
// The points of a road in the way it is driven (g = 1, or -1 for the other way), with the way it runs at each of them
export const along = (x, z, g) => {
  const m = x.length,
    X = g > 0 ? x : x.slice().reverse(),
    Z = g > 0 ? z : z.slice().reverse(),
    tx = new Float32Array(m),
    tz = new Float32Array(m);
  for (let i = 0; i < m; i++) {
    const a = Math.max(0, i - 1),
      b = Math.min(m - 1, i + 1),
      d = len(X[b] - X[a], Z[b] - Z[a]) || 1;
    tx[i] = (X[b] - X[a]) / d;
    tz[i] = (Z[b] - Z[a]) / d;
  }
  return { x: X, z: Z, tx, tz };
};
const HAIR = 2.45,
  BIG = 4.95,
  BIG_ONE = 2.7, // half the width of a road that buses use, and of one half of a main road: about five metres for each direction
  tiny = (hw) => clamp(hw * 1.9, 4, 11);
export class Net {
  constructor(map) {
    const { graph, roads } = map.json,
      E = graph.edges,
      long = (p) => {
        let L = 0;
        for (let i = 2; i < p.length; i += 2) L += len(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
        return L;
      };
    // Very short pieces are part of a junction, not a road: they are folded into it. The same goes for pieces the graph leaves out, which would otherwise cut a road in two.
    const at = [];
    for (const e of E) {
      at[e.a] = [e.p[0], e.p[1]];
      at[e.b] = e.p.slice(-2);
    }
    const have = new Set(E.map((e) => e.id)),
      find = (x, z) => at.findIndex((q) => q && len(q[0] - x, q[1] - z) < 0.3),
      links = [];
    for (const e of E) {
      if (long(e.p) < tiny(e.hw) && !graph.sig[`${e.id}|0`] && !graph.sig[`${e.id}|1`])
        links.push({ a: e.a, b: e.b, one: e.one, e });
    }
    roads.forEach((r, id) => {
      if (have.has(id) || r.c > 2 || long(r.p) > tiny(r.w)) return;
      const a = find(r.p[0], r.p[1]),
        b = find(...r.p.slice(-2));
      if (a >= 0 && b >= 0 && a !== b)
        links.push({
          a,
          b,
          one: E.some((e) => e.one && roads[e.id].n === r.n && [e.a, e.b].some((n) => n === a || n === b)),
        });
    });
    const up = at.map((_, i) => i),
      root = (i) => {
        while (up[i] !== i) i = up[i];
        return i;
      },
      group = new Map(at.map((_, i) => [i, [i]])),
      used = [];
    for (const l of links) {
      const a = root(l.a),
        b = root(l.b),
        g = a === b ? [] : [...group.get(a), ...group.get(b)];
      if (g.some((i) => g.some((j) => len(at[i][0] - at[j][0], at[i][1] - at[j][1]) > 24))) continue;
      used.push(l);
      if (l.e) l.e.fold = true;
      if (a !== b) {
        up[b] = a;
        group.set(a, g);
      }
    }
    // which way through a folded junction is legal
    const legal = (from, to) => {
      if (from === to) return true;
      const seen = new Set([from]),
        st = [from];
      while (st.length) {
        const n = st.pop();
        if (n === to) return true;
        for (const l of used) {
          const m = l.a === n ? l.b : l.b === n && !l.one ? l.a : -1;
          if (m >= 0 && !seen.has(m)) {
            seen.add(m);
            st.push(m);
          }
        }
      }
      return false;
    };
    this.nodes = at.length;
    const dirs = (this.dirs = []);
    for (const e of E) {
      if (e.fold) continue;
      const f = this._shape(e.p),
        base = {
          id: e.id,
          one: e.one,
          imp: e.imp,
          hw: e.hw,
          n: f.x.length,
          L: f.L,
          ds: f.L / (f.x.length - 1),
          name: roads[e.id].n,
          up: !!e.up, // over a flyover or a bridge
          slim: !!e.slim, // for two-wheelers
        },
        sig = (end) => {
          const s = graph.sig[`${e.id}|${end}`];
          return s
            ? { sig: map.signals.find((q) => q.id === s[0]) ?? map.signals[s[0]], k: s[1], line: f.L - s[2] }
            : null;
        };
      const d = { ...base, a0: e.a, b0: e.b, a: root(e.a), b: root(e.b), ...f.dir(1), stop: sig(1) };
      if (e.room) [d.left, d.right] = e.room.map((v, k) => new Float32Array(d.n).fill(k ? v : -v));
      dirs.push(d);
      if (!e.one) {
        const r = { ...base, a0: e.b, b0: e.a, a: root(e.b), b: root(e.a), ...f.dir(-1), stop: sig(0) };
        r.back = d;
        d.back = r;
        dirs.push(r);
      }
    }
    dirs.forEach((d, i) => {
      d.i = i;
      const w = d.hw;
      // Some old lanes are tighter than the map says. left/right = how far off the centre a vehicle can be at each point without scraping a wall.
      // Two one-way roads side by side in opposite directions (FC and JM Road at Deccan) overlap on the map: each keeps to its own half.
      const facing = [];
      if (d.one && !d.imp && !d.up)
        for (const q of dirs) {
          if (
            q === d ||
            !q.one ||
            q.imp ||
            q.up ||
            len(q.x[q.n >> 1] - d.x[d.n >> 1], q.z[q.n >> 1] - d.z[d.n >> 1]) > (q.L + d.L) / 2 + 16
          )
            continue;
          const e = new Float32Array(d.n);
          let any = false;
          for (let i = 0; i < d.n; i++) {
            let b = 15,
              k = -1;
            for (let j = 0; j < q.n; j++) {
              const r = len(q.x[j] - d.x[i], q.z[j] - d.z[i]);
              if (r < b && q.tx[j] * d.tx[i] + q.tz[j] * d.tz[i] < -0.8) {
                b = r;
                k = j;
              }
            }
            if (k < 0) continue;
            e[i] = (q.x[k] - d.x[i]) * -d.tz[i] + (q.z[k] - d.z[i]) * d.tx[i];
            if (Math.abs(e[i]) < 2) e[i] = 0;
            else any = true;
          }
          if (any) facing.push(e);
        }
      const o = d.back;
      if (o?.left) {
        d.left = o.right.map((v) => -v).reverse();
        d.right = o.left.map((v) => -v).reverse();
        d.slim = o.slim;
        d.shut = o.shut;
      } else if (!d.left) {
        d.left = room(map, d, -1, facing).map((v) => -v);
        d.right = room(map, d, 1, facing);
      }
      d.tight = d.left.some((v) => v > -w + 0.01) || d.right.some((v) => v < w - 0.01);
      Object.assign(d, lanes(d));
      if (!d.one && d.left.some((v) => v > -0.6)) d.shut = true;
    });
    for (const d of dirs) if (d.back?.shut) d.shut = true; // too tight for two scooters to pass
    // How far a junction reaches into each road: until the lane is clear of every road that is not simply its continuation
    const meets = Array.from({ length: at.length }, () => []);
    for (const d of dirs) {
      meets[d.a].push(d);
      if (d.one) meets[d.b].push(d);
    }
    const trim = (d) => {
      onEdge(d, d.L, 0);
      const tx = O.tx,
        tz = O.tz,
        ex = O.x,
        ez = O.z,
        far = Math.min(d.L * 0.8, 26, d.stop ? d.stop.back0 : 99),
        cap = Math.min(far, d.L * 0.42),
        rest = meets[d.b].filter((q) => q.id !== d.id);
      if (!rest.length) return ((d.wait = d.L - Math.min(cap, d.hw / 2 + 1.5)), d.L - d.wait);
      const side = [];
      for (const q of rest) {
        const start =
            q.a === d.b && (q.b !== d.b || len(q.x[0] - ex, q.z[0] - ez) < len(q.x[q.n - 1] - ex, q.z[q.n - 1] - ez)),
          i = start ? 0 : q.n - 1,
          g = start ? 1 : -1;
        if (tx * q.tx[i] * g + tz * q.tz[i] * g < 0.87) side.push({ q, start });
      }
      let t = 1.5;
      if (side.length)
        for (let s = 1; s <= far && s < t + 7; s++)
          for (let l = -0.75; l < (d.one ? 1 : 0.5); l += 0.75) {
            onEdge(d, d.L - s, l * d.hw);
            const { x, z } = O;
            if (side.some((o) => within(o.q, o.start, x, z, o.q.hw + (l ? 1.2 : 1.8)))) t = s + 0.5;
          }
      d.wait = d.L - Math.min(t, far);
      return Math.min(t, cap);
    }; // wait = where to stop for others, a little further back on very short roads
    for (const d of dirs) if (d.stop) d.stop.back0 = Math.max(2, d.L - d.stop.line - 1);
    for (const d of dirs) d.t1 = trim(d);
    for (const d of dirs) d.t0 = d.back ? d.back.t1 : 0;
    for (const d of dirs)
      if (d.one) {
        const r = {
          ...d,
          x: d.x.slice().reverse(),
          z: d.z.slice().reverse(),
          tx: d.tx.map((v) => -v).reverse(),
          tz: d.tz.map((v) => -v).reverse(),
          a: d.b,
          b: d.a,
          stop: null,
        };
        d.t0 = trim(r);
      }
    // Which roads can be reached from the end of each one. A hairpin goes round towards the other road.
    for (const d of dirs) {
      d.e1 = d.L - d.t1;
      onEdge(d, d.e1, 0);
      const h = Math.atan2(O.tz, O.tx),
        { x: hx, z: hz, tx: ax, tz: az } = O;
      d.turns = [];
      for (const q of dirs) {
        if (q.a !== d.b || q.id === d.id || !legal(d.b0, q.a0)) continue;
        onEdge(q, q.t0, 0);
        let turn = wrap(Math.atan2(O.tz, O.tx) - h);
        if (Math.abs(turn) > HAIR) turn = Math.abs(turn) * Math.sign((O.z - hz) * ax - (O.x - hx) * az || 1);
        d.turns.push({ d: q, turn, w: 0, like: [10, 3, 0.7][q.imp] * (0.25 + (1 + Math.cos(turn)) * 0.5) ** 1.5 });
      }
      const t = { s: 0, out: 0, in: 0, nlat: 0, half: 0, C: curve() },
        good = d.turns.filter((q) => {
          const hair = Math.abs(q.turn) > HAIR;
          if (hair && !(d.one && q.d.one && d.imp + q.d.imp === 0)) return false;
          t.nlat = q.d.lanes[q.turn > 0 !== hair ? q.d.lanes.length - 1 : 0];
          join(t, d, q.d, d.lanes[q.turn > 0 ? d.lanes.length - 1 : 0], 3.5, false);
          let hit = 0;
          for (let i = 0; i < M; i++) if (map.surface(t.C.x[i], t.C.z[i], d.up || q.d.up ? UP : undefined) === 3) hit++;
          return !hit;
        });
      if (good.length || d.back) d.turns = good;
    }
    for (const d of dirs) d.turns = d.turns.filter((t) => !t.d.shut);
    this.reach();
  }
  // Which roads the traffic uses while only some parts of the city are loaded. open(d): is this road there?
  reach(open = () => true) {
    const { dirs } = this;
    // Forget one-way roads that lead out of what is there; go into blind lanes only rarely
    for (const d of dirs) d.live = d.core = !d.shut && open(d);
    for (const [key, ok] of [
      ['live', (d) => !!d.back],
      ['core', () => false],
    ])
      for (let again = true; again;) {
        again = false;
        for (const d of dirs)
          if (d[key] && !ok(d) && !d.turns.some((t) => t.d[key])) {
            d[key] = false;
            again = true;
          }
      }
    for (const d of dirs) for (const t of d.turns) t.w = t.like * (t.d.core ? 1 : 0.03);
    // Buses and trucks stay on wide roads. rest = how much wide road is left ahead.
    for (const d of dirs) d.rest = d.hw >= (d.one && !d.imp ? BIG_ONE : BIG) && !(d.up && d.slim) && open(d) ? d.L : 0;
    const wide = dirs.filter((d) => d.rest);
    for (let k = 0, more = true; more && k < 80; k++) {
      more = false;
      for (const d of wide) {
        let m = 0;
        for (const t of d.turns) if (t.d.rest > m) m = t.d.rest;
        m = Math.min(900, d.L + m);
        if (m > d.rest) {
          d.rest = m;
          more = true;
        }
      }
    }
    const slots = [];
    for (const d of dirs)
      if (d.live || d.rest > 0)
        for (let s = d.t0 + 4; s < d.e1 - 4; s += 8) {
          onEdge(d, s, 0);
          slots.push({ d, s, x: O.x, z: O.z, w: !d.core && d.imp ? 0.012 : [1, 0.3, 0.07][d.imp] });
        }
    this.slots = slots;
  }
  // smooth curve through the points, then evenly spaced so a position is one array lookup
  _shape(p) {
    const n = p.length / 2,
      P = (i, k) => (i < 0 ? 2 * p[k] - p[2 + k] : i >= n ? 2 * p[2 * n - 2 + k] - p[2 * n - 4 + k] : p[2 * i + k]),
      m6 = (n - 1) * 6 + 1,
      qx = new Float64Array(m6),
      qz = new Float64Array(m6),
      C = (a, b, c, d, t) =>
        0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    for (let i = 0; i < n - 1; i++)
      for (let k = 0; k < 6; k++) {
        qx[i * 6 + k] = C(P(i - 1, 0), P(i, 0), P(i + 1, 0), P(i + 2, 0), k / 6);
        qz[i * 6 + k] = C(P(i - 1, 1), P(i, 1), P(i + 1, 1), P(i + 2, 1), k / 6);
      }
    qx[m6 - 1] = p[2 * n - 2];
    qz[m6 - 1] = p[2 * n - 1];
    const l = new Float64Array(m6);
    for (let i = 1; i < m6; i++) l[i] = l[i - 1] + len(qx[i] - qx[i - 1], qz[i] - qz[i - 1]);
    const L = l[m6 - 1],
      m = Math.max(4, Math.round(L / 2.5)) + 1,
      x = new Float32Array(m),
      z = new Float32Array(m);
    for (let i = 0, j = 0; i < m; i++) {
      const s = (L * i) / (m - 1);
      while (j < m6 - 2 && l[j + 1] < s) j++;
      const t = clamp((s - l[j]) / (l[j + 1] - l[j] || 1), 0, 1);
      x[i] = qx[j] + (qx[j + 1] - qx[j]) * t;
      z[i] = qz[j] + (qz[j + 1] - qz[j]) * t;
    }
    return { L, x, z, dir: (g) => along(x, z, g) };
  }
}

// ---------------------------------------------------------------- curves through junctions
// The point after the last is where a vehicle is clear of the junction: some metres into the next road, and at the end of that one if it is too short to wait in
const M = 14,
  CLEAR = 8,
  curve = () => ({
    x: new Float32Array(M + 1),
    z: new Float32Array(M + 1),
    tx: new Float32Array(M),
    tz: new Float32Array(M),
    l: new Float32Array(M + 1),
    L: 0,
    node: -1,
    from: null,
  });
function bend(C, x0, z0, ax, az, x3, z3, bx, bz) {
  const dx = x3 - x0,
    dz = z3 - z0,
    D = len(dx, dz) || 0.01,
    cr = ax * bz - az * bx,
    dot = ax * bx + az * bz;
  let p = D * 0.38,
    q = p,
    s0 = 0,
    s3 = 0;
  if (dot < -0.86) p = q = D * 0.66;
  else if (Math.abs(cr) > 0.14) {
    const a = (dx * bz - dz * bx) / cr,
      b = (ax * dz - az * dx) / cr;
    if (a > 0.2 && b > 0.2) {
      const th = Math.acos(clamp(dot, -1, 1)),
        m = Math.min(a, b);
      p = q = (m * (4 / 3) * Math.tan(th / 4)) / Math.tan(th / 2);
      s0 = a - m;
      s3 = b - m;
    }
  } // the widest arc that fits, straight before or after it
  C.x[0] = x0;
  C.z[0] = z0;
  C.tx[0] = ax;
  C.tz[0] = az;
  C.x[M - 1] = x3;
  C.z[M - 1] = z3;
  C.tx[M - 1] = bx;
  C.tz[M - 1] = bz;
  C.l[0] = 0;
  x0 += ax * s0;
  z0 += az * s0;
  x3 -= bx * s3;
  z3 -= bz * s3;
  const x1 = x0 + ax * p,
    z1 = z0 + az * p,
    x2 = x3 - bx * q,
    z2 = z3 - bz * q;
  for (let i = 1; i < M - 1; i++) {
    const t = (i - 1) / (M - 3),
      u = 1 - t,
      c0 = u * u * u,
      c1 = 3 * u * u * t,
      c2 = 3 * u * t * t,
      c3 = t * t * t,
      d0 = u * u,
      d1 = 2 * u * t,
      d2 = t * t;
    C.x[i] = c0 * x0 + c1 * x1 + c2 * x2 + c3 * x3;
    C.z[i] = c0 * z0 + c1 * z1 + c2 * z2 + c3 * z3;
    const gx = d0 * (x1 - x0) + d1 * (x2 - x1) + d2 * (x3 - x2),
      gz = d0 * (z1 - z0) + d1 * (z2 - z1) + d2 * (z3 - z2),
      g = len(gx, gz) || 1;
    C.tx[i] = gx / g;
    C.tz[i] = gz / g;
  }
  for (let i = 1; i < M; i++) C.l[i] = C.l[i - 1] + len(C.x[i] - C.x[i - 1], C.z[i] - C.z[i - 1]);
  C.L = C.l[M - 1];
}
// How far a point is from the line between two others, squared
const off2 = (x, z, ax, az, bx, bz) => {
  const ex = bx - ax,
    ez = bz - az,
    u = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1),
    dx = x - ax - ex * u,
    dz = z - az - ez * u;
  return dx * dx + dz * dz;
};
// on which side of a line a point is, by its sign
const hand = (x, z, ax, az, bx, bz) => (bx - ax) * (z - az) - (bz - az) * (x - ax);
// Between two such lines: nothing where they cross
const apart = (ax, az, bx, bz, cx, cz, dx, dz) => {
  if (
    hand(cx, cz, ax, az, bx, bz) * hand(dx, dz, ax, az, bx, bz) < 0 &&
    hand(ax, az, cx, cz, dx, dz) * hand(bx, bz, cx, cz, dx, dz) < 0
  )
    return 0;
  return Math.min(
    off2(ax, az, cx, cz, dx, dz),
    off2(bx, bz, cx, cz, dx, dz),
    off2(cx, cz, ax, az, bx, bz),
    off2(dx, dz, ax, az, bx, bz),
  );
};
// Join lane `lat` of road d to the exit lane. Tight corners start earlier and end later, so that nobody turns on the spot. fixed = the vehicle is there, start from here.
function join(t, d, n, lat, R, fixed) {
  t.out = fixed ? t.s : d.e1;
  t.in = n.t0;
  const lo = Math.max(d.t0 + 0.5, t.s, d.stop ? d.stop.line : 0),
    hi = Math.max(n.t0, n.e1 - 1);
  let x, z, ax, az;
  for (let k = 0; ; k++) {
    onEdge(d, t.out, lat);
    x = O.x;
    z = O.z;
    ax = O.tx;
    az = O.tz;
    onEdge(n, t.in, t.nlat);
    if (k > 2) break;
    const dx = O.x - x,
      dz = O.z - z,
      cr = ax * O.tz - az * O.tx,
      dot = ax * O.tx + az * O.tz,
      short = Math.max(0, (dot > 0.85 ? Math.max(4, 3 * Math.abs(ax * dz - az * dx)) : 4) - len(dx, dz)) / 2;
    let a = dot > -0.9 ? short : 0,
      b = a;
    if (Math.abs(cr) > 0.14 && dot > -0.9) {
      const need = Math.min(9, R * Math.tan(Math.acos(clamp(dot, -1, 1)) / 2));
      a = Math.max(a, need - (dx * O.tz - dz * O.tx) / cr);
      b = Math.max(b, need - (ax * dz - az * dx) / cr);
    }
    if (a < 0.05 && b < 0.05) break;
    if (!fixed && a > 0) t.out = Math.min(d.e1, Math.max(lo, t.out - a));
    if (b > 0) t.in = Math.min(hi, t.in + b);
  }
  bend(t.C, x, z, ax, az, O.x, O.z, O.tx, O.tz);
  t.C.node = d.b;
  t.C.from = d;
  const on = n.wait - t.in < 2 * t.half ? n.e1 : Math.min(n.e1, t.in + CLEAR);
  if (on > t.in) onEdge(n, on, t.nlat);
  t.C.x[M] = O.x;
  t.C.z[M] = O.z;
  t.C.l[M] = t.C.L + Math.max(0, on - t.in);
}
const onCurve = (C, u) => {
  let i = 0;
  while (i < M - 2 && C.l[i + 1] < u) i++;
  const t = clamp((u - C.l[i]) / (C.l[i + 1] - C.l[i] || 1), 0, 1),
    w = 1 - t,
    tx = C.tx[i] * w + C.tx[i + 1] * t,
    tz = C.tz[i] * w + C.tz[i + 1] * t,
    q = 1 / (Math.sqrt(tx * tx + tz * tz) || 1);
  O.tx = tx * q;
  O.tz = tz * q;
  O.x = C.x[i] * w + C.x[i + 1] * t;
  O.z = C.z[i] * w + C.z[i + 1] * t;
};

// ---------------------------------------------------------------- vehicles
// half length and half width in metres, as in the prop pack (mirrors not counted); main / lane = speed range in m/s; mix = share of the traffic; g = weight compared with the player's car
const K = (half, wide, mix, main, lane, acc, turn, room, o) => ({
  half,
  wide,
  mix,
  main,
  lane,
  acc,
  turn,
  room,
  g: 1,
  ...o,
});
export const KINDS = {
  auto: K(1.32, 0.75, 0.2, [7, 10], [5, 6.5], 1.7, 2.2, 1),
  bus: K(5.25, 1.27, 0.045, [8, 10.5], [6, 7], 1.1, 1.5, 1.8, { big: 1, g: 5 }),
  truck: K(3, 1.2, 0.025, [8, 10.5], [6, 7], 1.2, 1.6, 1.6, { big: 1, g: 3.5 }),
  nano: K(1.55, 0.75, 0.06, [8.5, 11.5], [5, 7], 1.9, 2.5, 1.2, { g: 0.6 }),
  hatch: K(1.95, 0.87, 0.06, [9, 13], [5, 7], 2.3, 2.6, 1.2),
  sedan: K(2.2, 0.86, 0.05, [9.5, 13], [5, 7], 2.3, 2.5, 1.3),
  amby: K(2.15, 0.86, 0.03, [9, 11.5], [5, 6.5], 1.7, 2.2, 1.3),
  fiat: K(1.8, 0.72, 0.03, [9, 11.5], [5, 6.5], 1.7, 2.2, 1.2),
  retro: K(2.2, 0.82, 0.02, [9, 13], [5, 7], 2, 2.4, 1.3),
  mini: K(1.75, 0.86, 0.03, [8.5, 11], [5, 6.5], 1.6, 2.1, 1.3),
  scooter_r: K(0.92, 0.38, 0.19, [11, 13], [5.5, 7], 2.6, 2.9, 0.6, { bike: 1, g: 0.3 }),
  pulsar_r: K(1, 0.42, 0.15, [12, 15], [6, 7.5], 3.1, 3.2, 0.6, { bike: 1, g: 0.3 }),
  classic_r: K(1.03, 0.4, 0.11, [11, 14], [5.5, 7], 2.7, 3, 0.7, { bike: 1, g: 0.35 }),
};
export const COUNT = 34,
  FAR = 260;
const NEARBY = 120,
  RING = 230,
  BRAKE = 4,
  SLIDE = 6, // m/s², how fast tyres that slide sideways or are pushed stop a vehicle
  REACT = 0.5,
  STEP = 2,
  MAXP = 26,
  FREE = 0,
  RED = 1,
  PLAYER = 2,
  YIELD = 3,
  LEAD = 4,
  END = 5,
  LEVEL = 3; // metres: vehicles that far above each other are on two roads
const PX = new Float32Array(MAXP),
  PZ = new Float32Array(MAXP),
  PTX = new Float32Array(MAXP),
  PTZ = new Float32Array(MAXP);
const NS = new Float32Array(400),
  NL = new Float32Array(400),
  NO = [];
const safe = (gap, v) =>
  Math.sqrt(BRAKE * BRAKE * REACT * REACT + v * v + 2 * BRAKE * Math.max(0, gap)) - BRAKE * REACT; // fastest speed from which you can still stop behind something doing v
// how far off the middle a vehicle in that lane really is, where a wall leaves less room
const fit = (d, s, lat) => {
  if (!d.tight) return lat;
  const i = clamp(Math.round(s / d.ds), 0, d.n - 1),
    a = d.left[i],
    b = d.right[i];
  return a > b ? (a + b) / 2 : clamp(lat, a, b);
};
// Where a vehicle will be `a` metres further along: this road, the bend at its end, then the next road. False past that.
function path(t, a) {
  let r;
  if (!t.seg) {
    const s = t.s + a;
    if (s <= t.out) {
      const m = t.slant * a;
      onEdge(t.d, s, t.lat + clamp(t.want - t.lat, -m, m));
      return true;
    }
    r = s - t.out;
  } else r = t.u + a;
  if (!t.n) return false;
  if (r <= t.C.L) {
    onCurve(t.C, r);
    return true;
  }
  const s = t.in + r - t.C.L;
  if (s > t.n.L) return false;
  onEdge(t.n, s, t.nlat);
  return true;
}
// the player's wheels, metres forwards and to the right: front left, front right, rear left, rear right
const WHEELS = [
  [1.3, -0.78],
  [1.3, 0.78],
  [-1.3, -0.78],
  [-1.3, 0.78],
];
export class City {
  constructor(map, colliders, { seed = 1, density = 1, spec = {}, start } = {}) {
    let s = (seed * 48271 + 11) % 2147483647;
    this.rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
    this.map = map;
    this.net = map.net;
    this.mode = 'roam';
    this.state = 'racing';
    this.time = 0;
    this.events = [];
    this.traffic = [];
    this.world = {
      colliders,
      up: false, // the player is on a flyover
      offroad: (x, z) => {
        const c = map.surface(x, z, this.player.y);
        return c === 2 ? 0 : c === 1 || c === 5 ? 0.5 : 1;
      },
    };
    this.player = {
      phys: new CarPhysics(spec),
      player: true,
      input: { ...NONE },
      y: 0,
      lift: 0,
      tip: 0,
      bank: 0,
      wheels: [0, 0, 0, 0],
      road: null,
      stuck: 0,
    };
    this.cars = [this.player];
    this.body = {
      x: 0,
      y: 0,
      z: 0,
      h: 0,
      tx: 1,
      tz: 0,
      v: 0,
      half: 2.25,
      wide: 0.95,
      player: true,
      cause: FREE,
      root: PLAYER,
      lead: null,
      P: null,
      C: null,
      seg: 0,
      d: null,
    }; // the player as the traffic sees it
    this.sign = { n: null, on: null, t: 0, tick: 0 }; // the street being passed, and the one last announced
    this.horn = 0;
    this._fill(Math.round(COUNT * density));
    const p = start ?? this._home();
    this.place(p.x, p.z, p.h ?? 0);
  }
  // How many vehicles share the streets. The kinds are dealt in a fixed order, so any number of them is a fair mix.
  _fill(n) {
    const names = Object.keys(KINDS),
      have = {},
      T = this.traffic;
    for (const t of T.splice(n)) t.d = null;
    for (const t of T) {
      have[t.kind] = (have[t.kind] ?? 0) + 1;
      t.lead = null;
    }
    for (let i = T.length; i < n; i++) {
      let best = names[0],
        q = -1e9;
      for (const k of names) {
        const w = KINDS[k].mix * (i + 0.8) - (have[k] ?? 0);
        if (w > q) {
          q = w;
          best = k;
        }
      }
      have[best] = (have[best] ?? 0) + 1;
      T.push(this._make(best, i));
    }
    this.all = [...T, this.body];
  }
  setDensity(density) {
    const n = this.traffic.length;
    this._fill(Math.round(COUNT * density));
    for (const t of this.traffic.slice(n)) this._spawn(t, false);
  }
  _home() {
    const d =
      this.net.dirs.filter((q) => q.live && q.imp === 0 && q.L > 60).sort((a, b) => a.x[0] - b.x[0])[0] ??
      this.net.dirs[0];
    onEdge(d, d.L * 0.4, 0);
    return this.map.nearestRoadPoint(O.x, O.z, Math.atan2(O.tz, O.tx));
  } // the west side: FC Road
  _make(kind, id) {
    const k = KINDS[kind],
      r = Math.max(0, k.half - k.wide),
      n = Math.max(1, Math.ceil(r / (k.wide * 0.65))),
      balls = Float32Array.from({ length: n + 1 }, (_, i) => (r * (2 * i - n)) / n);
    return {
      kind,
      x: 0,
      y: 0,
      z: 0,
      h: 0,
      v: 0,
      half: k.half,
      wide: k.wide,
      girth: k.wide + Math.max(0, k.half - 2.2) * 0.25,
      hue: this.rnd(),
      brake: 0,
      lit: 0,
      pitch: 0,
      roll: 0,
      k,
      id,
      balls,
      tx: 1,
      tz: 0,
      pace: this.rnd(),
      d: null,
      n: null,
      s: 0,
      seg: 0,
      u: 0,
      out: 0,
      in: 0,
      pin: 0,
      late: false,
      C: curve(),
      P: curve(),
      lat: 0,
      want: 0,
      latV: 0,
      nlat: 0,
      clat: 99,
      home: 0,
      turn: 0,
      slant: 0.2,
      off: 0,
      push: 0, // how fast it is shoved sideways, and back: how fast backwards
      back: 0,
      daze: 0, // seconds until somebody who was hit drives on
      wob: 0, // how much a two-wheeler wobbles, 0 to 1
      tilt: 0,
      spin: 0,
      spinV: 0,
      lift: 0,
      go: false,
      wait: 0,
      ask: 0,
      held: 0,
      try: 0,
      stuck: 0,
      nudge: 0,
      honk: 0,
      cn: 99,
      blocked: 0,
      give: 0, // seconds in which it makes room for the player behind it
      reply: 0, // seconds until it honks back
      heed: 0, // seconds in which it takes no more notice
      think: this.rnd(),
      rest: 0,
      cause: FREE,
      root: FREE,
      lead: null,
    };
  }

  // --- where vehicles come from
  _seen(x, z, spread = 0.42) {
    const p = this.player.phys,
      c = Math.cos(p.h),
      s = Math.sin(p.h),
      ox = p.x - c * 8,
      oz = p.z - s * 8,
      dx = x - ox,
      dz = z - oz,
      d = len(dx, dz);
    if (d < 20) return true;
    if (dx * c + dz * s < d * spread) return false;
    let wall = 0;
    for (let a = 10; a < d - 4; a += 2.5) {
      wall = this.map.surface(ox + (dx / d) * a, oz + (dz / d) * a, this.player.y) === 3 ? wall + 1 : 0;
      if (wall > 1) return false;
    }
    return true;
  }
  // First fill: anywhere around the player. Later: 120-230 m off and out of sight, or far off in the haze.
  _spawn(t, first) {
    const p = this.player.phys,
      S = this.net.slots,
      big = t.k.big,
      c = Math.cos(p.h),
      s = Math.sin(p.h),
      fast = clamp(p.speed / 14, 0, 1);
    for (let go = 0; go < 6; go++) {
      let sum = 0,
        pick = null;
      const lo = (first ? 16 : NEARBY) ** 2,
        hi = big && go > 3 && !t.d ? 1e9 : (go > 4 ? FAR - 5 : RING) ** 2;
      for (let i = 0; i < S.length; i++) {
        const q = S[i],
          dx = q.x - p.x,
          dz = q.z - p.z,
          r = dx * dx + dz * dz;
        if (r < lo || r > hi || (big ? q.d.rest < 160 : !q.d.live || (q.d.slim && !t.k.bike))) continue;
        let w = q.w;
        if (!first) w *= 1 + fast * 2.5 * Math.max(0, (dx * c + dz * s) / Math.sqrt(r));
        sum += w;
        if (this.rnd() * sum < w) pick = q;
      }
      if (!pick || (t.d && len(pick.x - t.x, pick.z - t.z) < 25)) continue;
      const d = pick.d,
        L = t.k.bike ? d.narrow : d.lanes,
        lat = L[Math.floor(this.rnd() * L.length)];
      onEdge(d, pick.s, lat);
      const { x, z } = O;
      if (
        this.all.some((o) => o !== t && (o.d || o.player) && len(o.x - x, o.z - z) < o.half + t.half + 3.5 + o.v * 0.6)
      )
        continue;
      const far = len(x - p.x, z - p.z);
      if (!first && far < (go > 2 ? 165 : 195) && this._seen(x, z)) continue;
      t.d = d;
      t.y = d.up ? UP : -UP;
      t.s = pick.s;
      t.seg = 0;
      t.u = 0;
      t.lat = t.want = t.home = lat;
      t.latV = t.off = t.push = t.back = t.daze = t.wob = t.spin = t.spinV = 0;
      t.P.node = -1;
      t.v = this._pace(t, d) * 0.75;
      t.stuck = t.wait = t.nudge = t.blocked = t.give = t.reply = t.heed = 0;
      t.cause = t.root = FREE;
      t.lead = null;
      t.go = false;
      t.rest = 1.5;
      this._route(t);
      t.brake = 0;
      this._pose(t, 1);
      // not faster than it can stop behind whoever stands there already
      for (const o of this.all) {
        const dx = o.x - t.x,
          dz = o.z - t.z,
          a = dx * t.tx + dz * t.tz,
          l = Math.abs(dz * t.tx - dx * t.tz);
        if (o === t || !(o.d || o.player) || a < 0 || l > o.wide + t.wide + 0.3 || Math.abs(o.y - t.y) > LEVEL)
          continue;
        t.v = Math.min(t.v, safe(a - o.half - t.half - t.k.room, o.v));
      }
      return true;
    }
    t.rest = 1.5;
    if (!t.d) {
      t.x = t.z = 1e5;
      t.y = -100;
    }
    return false; // no room just now
  }
  _pace(t, d) {
    const k = t.k,
      r = d.imp === 2 ? k.lane : k.main;
    return (r[0] + (r[1] - r[0]) * t.pace) * (d.imp === 1 ? 0.8 : 1);
  }
  // Choose the next road, which lane to be in for it, and where to come out
  _route(t) {
    const d = t.d;
    let sum = 0,
      pick = null;
    for (let i = 0; i < d.turns.length; i++) {
      const q = d.turns[i],
        w = t.k.big ? (q.d.rest > 0 ? q.w * q.d.rest : 0) : q.d.live ? (q.d.slim && !t.k.bike ? q.w * 0.01 : q.w) : 0;
      sum += w;
      if (w > 0 && this.rnd() * sum < w) pick = q;
    }
    if (pick) {
      t.n = pick.d;
      t.turn = pick.turn;
    } else if (d.back && !t.k.big) {
      t.n = d.back;
      t.turn = Math.PI;
    } else {
      t.n = null;
      t.turn = 0;
      t.out = d.e1;
    } // blind end: turn round; end of the wide roads: wait to be taken away
    const L = t.k.bike ? d.narrow : d.lanes;
    if (d.one && Math.abs(t.turn) > 0.35) t.home = t.turn > 0 ? L[L.length - 1] : L[0];
    else t.home = t.lat;
    t.go = t.late = false;
    t.wait = 0;
    this._exit(t, t.lat);
    if (t.n) this._bend(t, t.lat);
  }
  _exit(t, lat) {
    // lanes keep their order through a turn, so two streams can turn side by side
    const d = t.d,
      n = t.n;
    if (!n) return;
    const F = t.k.bike ? d.narrow : d.lanes,
      L = t.k.bike ? n.narrow : n.lanes,
      m = L.length - 1,
      near = (A, v) => {
        let q = 0;
        for (let i = 1; i < A.length; i++) if (Math.abs(A[i] - v) < Math.abs(A[q] - v)) q = i;
        return q;
      };
    t.nlat =
      L[
        Math.abs(t.turn) > HAIR && n !== d.back
          ? t.turn > 0
            ? 0
            : m
          : t.turn > 0.9
            ? Math.max(0, m - F.length + 1 + near(F, lat))
            : t.turn < -0.9
              ? Math.min(m, near(F, lat))
              : near(L, d.one || !n.one ? (lat / d.hw) * n.hw : lat)
      ];
  }
  _bend(t, lat, fixed = false) {
    t.clat = lat;
    join(t, t.d, t.n, lat, t.half * 1.3 + 1, fixed);
  }

  // --- junctions: nobody starts across a path that is already taken
  // Does the way of t come within r metres of what is left of the way C? Both are lines through a few points, and the straight pieces can be 20 m long,
  // so it is not enough to look at the points of one of them (#34)
  _cross(t, C, from, r = 0.5) {
    let i0 = 0;
    while (i0 < M - 1 && C.l[i0 + 1] < from) i0++;
    const A = t.C,
      w = t.girth + OW + r,
      lim = w * w;
    let x0 = 1e9,
      x1 = -1e9,
      z0 = 1e9,
      z1 = -1e9;
    for (let i = 0; i <= M; i++) {
      const x = A.x[i],
        z = A.z[i];
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (z < z0) z0 = z;
      if (z > z1) z1 = z;
    }
    x0 -= w;
    x1 += w;
    z0 -= w;
    z1 += w;
    for (let j = i0; j < M; j++) {
      const ax = C.x[j],
        az = C.z[j],
        bx = C.x[j + 1],
        bz = C.z[j + 1];
      if ((ax < x0 && bx < x0) || (ax > x1 && bx > x1) || (az < z0 && bz < z0) || (az > z1 && bz > z1)) continue;
      for (let i = 0; i < M; i++) if (apart(A.x[i], A.z[i], A.x[i + 1], A.z[i + 1], ax, az, bx, bz) < lim) return true;
    }
    return false;
  }
  _grant(t, left) {
    // 0 = go, 1 = somebody is crossing, 2 = the far side is full
    const node = t.d.b,
      T = this.traffic,
      n = t.n;
    for (let i = 0; i < T.length; i++) {
      const o = T[i];
      if (o === t || !o.d || Math.abs(o.x - t.x) + Math.abs(o.z - t.z) > 70 || Math.abs(o.y - t.y) > LEVEL) continue;
      OW = o.girth;
      const same = o.d === t.d,
        goes = o.seg || o.go,
        first =
          goes ||
          (o.wait > (o.d.imp > t.d.imp ? 6 : 3) && o.held < 2 && o.wait > t.wait && (same || left > (t.v * t.v) / 8)); // whoever has waited longest goes next
      // On short pieces of road the next junction begins before this one ends: a path through that one can cross as well. Who is before or behind on the same way does not count
      const at = o.C.node === node ? first : goes && o.d !== n && o.n !== t.d;
      if (at && !(same && Math.abs(o.lat - t.lat) < (o.wide + t.wide) * 0.7)) {
        const rest = o.C.L + (o.seg ? -o.u : o.out - o.s),
          mine = t.C.L + left,
          gap = o.half + t.half + 2,
          zip =
            goes &&
            o.n === n &&
            Math.abs(o.nlat - t.nlat) < o.wide + t.wide + 0.4 &&
            ((o.v > 1.5 && (rest + gap) / o.v < mine / Math.max(t.v, 2)) ||
              (o.v > 1 && (mine + gap) / Math.max(t.v, 3) + 0.5 < rest / o.v));
        if (!zip && this._cross(t, o.C, o.seg ? o.u - o.half : 0, same ? 0.1 : 0.5)) return 1;
      } // merging well behind or ahead of somebody needs no pause: _drive keeps the order
      if (
        o.P.node >= 0 &&
        o.P.from !== t.d &&
        o.d !== t.d &&
        !(o.d === n && o.v > 1.5 && Math.abs(o.lat - t.nlat) < o.wide + t.wide) &&
        this._cross(t, o.P, o.P.L + o.s - o.pin - o.half)
      )
        return 1;
      if (
        o.d === n &&
        !o.seg &&
        o.v < 2 &&
        n !== t.d.back &&
        o.s - o.half - t.in < 2 * t.half + 1 &&
        Math.abs(o.lat - t.nlat) < o.wide + t.wide + 0.2
      )
        return 2; // keep the junction clear
    }
    return 0;
  }

  // --- which line to take on this road
  _choose(t, line) {
    const d = t.d,
      bike = t.k.bike,
      L = bike ? d.narrow : d.lanes,
      T = this.traffic,
      B = this.body,
      room = t.out - t.s;
    if (t.go || room < (bike ? 2.5 : 7)) return; // its way through the junction is booked
    // the player in this road's terms
    let ps = 1e9,
      pl = 0;
    {
      const dx = B.x - t.x,
        dz = B.z - t.z,
        a = dx * t.tx + dz * t.tz;
      if (Math.abs(a) < 40 && dx * dx + dz * dz < 1700 && Math.abs(B.y - t.y) < LEVEL) {
        ps = t.s + a;
        onEdge(d, ps, 0);
        pl = (B.x - O.x) * -O.tz + (B.z - O.z) * O.tx;
        if (Math.abs(pl) > d.hw + 1) ps = 1e9;
      }
    }
    let m = 0;
    for (let j = 0; j <= T.length; j++) {
      const o = j < T.length ? T[j] : B;
      if (o === t) continue;
      if (o.player) {
        if (ps > 1e8) continue;
        NS[m] = ps - t.s;
        NL[m] = pl;
      } else if (o.d === d && !o.seg && Math.abs(o.s - t.s) < 60) {
        NS[m] = o.s - t.s;
        NL[m] = o.lat + o.off;
      } else if (o.seg && o.n === d && Math.abs(o.in + o.u - o.C.L - t.s) < 60) {
        NS[m] = o.in + o.u - o.C.L - t.s; // still in the bend, and it comes out in that lane
        NL[m] = o.nlat;
      } else {
        if (!o.d || o.tx * t.tx + o.tz * t.tz < 0.9 || Math.abs(o.y - t.y) > LEVEL) continue;
        const dx = o.x - t.x,
          dz = o.z - t.z,
          a = dx * t.tx + dz * t.tz;
        if (a > 14 || a < -14 || dx * dx + dz * dz > 500) continue;
        NS[m] = a;
        NL[m] = t.lat + dz * t.tx - dx * t.tz;
      }
      NO[m++] = o;
    } // on the next or the last road, but alongside
    const pass = !d.one && t.blocked > 3 && ps < 1e9 && B.v < 0.6 ? pl + B.wide + t.wide + 0.45 : 1e9;
    // the player behind it has honked or flashed: away from that line, and on a road with a single lane over to the kerb
    const give = t.give > 0 && ps < t.s,
      need = t.wide + B.wide + 0.3,
      spots = L.length + (give ? 1 : 0),
      kerb = Math.max(-d.hw + t.wide + 0.4, L[0] - 0.9);
    let n = spots,
      best = -1e9,
      pick = t.want,
      now = -1e9;
    if (
      pass + t.wide < d.hw - 0.1 &&
      !T.some((o) => o.d === d.back && !o.seg && d.L - o.s > t.s - 6 && d.L - o.s < t.s + 55)
    )
      n++; // a car parked in a two-way road is passed on the other side when nothing is coming
    for (let i = 0; i < n; i++) {
      const c = i < L.length ? L[i] : i < spots ? kerb : pass,
        still = Math.abs(c - t.want) < 0.25,
        moving = Math.abs(c - t.lat) > 0.3,
        g = c > t.lat ? 1 : -1,
        lo = Math.min(t.lat, c) - t.wide - 0.15,
        hi = Math.max(t.lat, c) + t.wide + 0.15;
      let free = Math.min(45, line),
        ok = true;
      for (let j = 0; j < m && ok; j++) {
        const o = NO[j],
          ds = NS[j],
          ol = NL[j],
          both = t.half + o.half;
        if (ds > 0 && Math.abs(ol - c) < t.wide + o.wide + 0.2) free = Math.min(free, ds - both + o.v * 2);
        if (
          moving &&
          ol + o.wide > lo &&
          ol - o.wide < hi &&
          ds < both + (still ? 0 : bike ? 0.5 : 1) &&
          ds > -both - (still ? 0.3 + Math.max(0, o.v - t.v) * 0.6 : 0.8 + Math.max(0, o.v - t.v) * 2.2)
        )
          ok = false;
        if (moving && ds > 0) {
          const w = o.wide + t.wide + 0.15,
            out = (ol - t.lat) * g + w;
          if (
            out > 0 &&
            (c - ol) * g > w - 0.05 &&
            (ds - both) * t.slant < out * clamp(1 - o.v / Math.max(t.v, 0.5), 0, 1)
          )
            ok = false;
        }
      } // must be past it sideways before reaching it
      if (!ok) continue;
      const q =
        free -
        Math.abs(c - t.lat) * 0.7 -
        Math.abs(c - t.home) * (d.one && Math.abs(t.turn) > 0.35 ? 2.2 * clamp(1.4 - room / 60, 0.2, 1) : 0.25) -
        (i >= spots ? 2 : 0) -
        (give ? 16 * Math.max(0, 1 - Math.abs(c - pl) / need) : 0);
      if (still) now = q;
      if (q > best) {
        best = q;
        pick = c;
      }
    }
    if (best < -1e8) {
      if (Math.abs(t.want - t.lat) > 0.3) t.want = t.lat;
      return;
    } // somebody is alongside: stay put
    if (best > now + (give ? 2 : bike ? 2.5 : 6) || now < -1e8) t.want = pick;
  }

  _honk(t) {
    this.events.push({ type: 'honk', x: t.x, z: t.z, v: t.k.big ? 1 : t.k.bike ? 0.5 : 0.75, kind: t.kind, who: t.id });
  }
  // The player honks, or flashes the headlamps. Some of those ahead make room, some honk back, and the rest take no notice, as everywhere in Pune. A bus hardly ever moves.
  // force: how much this car impresses the others
  signal(lamps, force = 1) {
    const p = this.player.phys,
      c = Math.cos(p.h),
      s = Math.sin(p.h);
    for (const t of this.traffic) {
      if (!t.d || t.heed > 0 || Math.abs(t.y - this.player.y) > LEVEL) continue;
      const dx = t.x - p.x,
        dz = t.z - p.z,
        ahead = dx * c + dz * s,
        side = Math.abs(dz * c - dx * s);
      // a horn is heard close by, on all sides; the lamps are seen farther off, in the mirror or by who comes the other way
      if (lamps ? ahead < 3 || ahead > 55 || side > 4 + ahead * 0.1 : ahead < -8 || ahead > 30 || side > 9) continue;
      t.heed = 2.5 + this.rnd() * 3;
      const same = t.tx * c + t.tz * s > 0.6 && ahead > 0 && side < 4,
        will = (t.k.big ? 0.12 : t.k.bike ? 0.7 : t.kind === 'auto' ? 0.4 : 0.6) * force,
        q = this.rnd();
      if (same && q < will && t.cause !== RED) {
        t.give = 4;
        t.think = Math.min(t.think, 0.15 + this.rnd() * 0.45); // a moment to look into the mirror
      } else if (this.rnd() < (same ? 0.3 : 0.12)) t.reply = 0.35 + this.rnd() * 0.9;
    }
  }

  // --- one vehicle, one step
  _drive(t, dt) {
    const d = t.d,
      k = t.k,
      B = this.body;
    let vt = this._pace(t, t.seg ? t.n : d),
      cause = FREE,
      lead = null;
    const hold = (v, c, o) => {
      if (v < vt) {
        vt = v;
        cause = c;
        lead = o;
      }
    };
    t.slant = k.bike ? clamp(0.7 - t.v * 0.07, 0.2, 0.7) : 0.2;
    if (t.nudge > 0) t.nudge -= dt;
    if (t.heed > 0) t.heed -= dt;
    if (t.give > 0) {
      t.give -= dt;
      vt *= 1.12;
    }
    if (t.reply > 0 && (t.reply -= dt) <= 0) this._honk(t);
    if (t.daze > 0) {
      t.daze -= dt;
      hold(0, YIELD, null);
    }
    let line = 1e9;
    if (!t.seg) {
      if (d.stop) {
        const q = d.stop.line - t.s - t.half;
        if (q > -0.4) {
          const p = phase(d.stop.sig, d.stop.k, this.time);
          if (p === 2 ? q > (t.v * t.v) / 15 - 0.2 : p === 1 && q > (t.v * t.v) / 8) line = q;
        }
      }
      if ((t.think -= dt) < 0) {
        t.think = (k.bike || Math.abs(t.want - t.lat) > 0.3 ? 0.25 : 0.6) + this.rnd() * 0.2;
        this._choose(t, line);
      }
      if (line < 1e9) {
        t.go = false;
        hold(safe(line - (k.bike ? 0.15 : 0.9), 0), RED, null);
      }
      const left = t.out - t.s;
      if (t.n) {
        const m = t.slant * left,
          lat = t.lat + clamp(t.want - t.lat, -m, m);
        if (!t.go && Math.abs(lat - t.clat) > 0.03) this._exit(t, lat);
        if (Math.abs(lat - t.clat) > 0.03 || t.nlat !== t.cn) {
          t.cn = t.nlat;
          this._bend(t, lat);
        }
        const w = d.wait - t.s - t.half,
          f = w > -0.5 ? Math.min(w, left - t.half) : left - t.half;
        if (t.go && w > 0.5 && t.v < 0.4 && t.cause !== FREE) t.go = false; // once past the place to wait it keeps its turn, or somebody else gets the way that it stands on
        if (!t.go && line > 1e8 && f < (t.v * t.v) / 6 + t.v * 0.5 + 3) {
          if (!t.late) {
            t.late = true;
            if (d.one && Math.abs(t.turn) > 0.35 && Math.abs(t.lat - t.home) > d.hw * 0.6)
              for (const q of d.turns)
                if (Math.abs(q.turn) < 0.35 && (k.big ? q.d.rest > 0 : q.d.live)) {
                  t.n = q.d;
                  t.turn = q.turn;
                  this._exit(t, lat);
                  this._bend(t, lat);
                  break;
                }
          } // too late to get across to the turning lane: carry straight on
          if (f < -0.6 || t.nudge > 0 || ((t.ask -= dt) < 0 && !(t.held = this._grant(t, f)))) t.go = true;
          else {
            if (t.ask < 0) {
              t.ask = 0.12;
              if (t.held === 2 && t.n.one && !k.big) {
                this._exit(t, lat); // full there: the lane beside it, but not across the whole road
                const own = t.nlat,
                  L = (k.bike ? t.n.narrow : t.n.lanes).filter((l) => Math.abs(l - own) < 4);
                t.nlat = L[(t.try = (t.try + 1) % L.length)];
                this._bend(t, lat);
                if (t.out < t.s + t.half) {
                  t.nlat = own; // that way begins behind its front: it would be in the junction unasked
                  this._bend(t, lat);
                }
                t.cn = t.nlat;
              } else if (t.held === 1) this._exit(t, lat); // the lane it tried lies across somebody else's way: back to its own, or both wait for each other
            }
            hold(safe(f - 0.2, 0), YIELD, null);
            if (t.v < 0.6) t.wait += dt;
          }
        }
      } else hold(safe(left - t.half, 0), END, null);
    } else if (t.n.stop) {
      const n = t.n,
        q = t.C.L - t.u + n.stop.line - t.in - t.half;
      if (phase(n.stop.sig, n.stop.k, this.time)) hold(safe(q - 0.9, 0), RED, null);
    }
    // look along the path: ease off for bends, keep a distance from whatever is on it
    const look = clamp((t.v * t.v) / 6 + t.v * 0.9 + 5, 8, STEP * (MAXP - 1));
    let J = 0,
      hx = t.tx,
      hz = t.tz,
      l0 = 0,
      l1 = 0;
    for (; J < MAXP; J++) {
      const a = J * STEP;
      if (a > look) break;
      if (!path(t, t.half + a)) break;
      if (!J) {
        const c = Math.cos(t.h),
          s = Math.sin(t.h);
        O.x = t.x + c * t.half;
        O.z = t.z + s * t.half;
        O.tx = c;
        O.tz = s;
      }
      PX[J] = O.x;
      PZ[J] = O.z;
      PTX[J] = O.tx;
      PTZ[J] = O.tz;
      const l = (O.z - t.z) * t.tx - (O.x - t.x) * t.tz;
      if (l < l0) l0 = l;
      if (l > l1) l1 = l;
      const c = Math.abs(hx * O.tz - hz * O.tx);
      if (J && c > 0.02) {
        const v = (k.turn * STEP) / c,
          w = Math.max(0, a - t.half);
        hold(Math.sqrt(v + 5 * w), FREE, null);
      }
      hx = O.tx;
      hz = O.tz;
    }
    if (t.n) {
      const far = (t.seg ? t.C.L - t.u : t.out - t.s + t.C.L) + t.n.e1 - t.in - t.half;
      hold(Math.sqrt(10 * Math.max(0, far) + 4), FREE, null);
    } // the turn after next is not planned yet
    if (t.seg) {
      onCurve(t.C, t.u + 0.8);
      const ax = O.tx,
        az = O.tz;
      onCurve(t.C, t.u - 0.8);
      const c = Math.abs(O.tx * az - O.tz * ax);
      if (c > 0.02) hold(Math.sqrt((k.turn * 1.6) / c), FREE, null);
    }
    const over = t.seg ? 0 : t.want - t.lat;
    let shut = false;
    const merging = t.n && (t.go || t.seg),
      rest = t.C.L + (t.seg ? -t.u : t.out - t.s),
      all = this.all,
      reach = look + t.half + 2;
    for (let i = 0; i < all.length; i++) {
      const o = all[i];
      if (o === t || !(o.d || o.player) || Math.abs(o.y - t.y) > LEVEL) continue;
      const dx = o.x - t.x,
        dz = o.z - t.z,
        R = reach + o.half + o.v;
      if (dx * dx + dz * dz > R * R) continue;
      if (
        merging &&
        o.n === t.n &&
        o.C.node === t.C.node &&
        (o.go || o.seg) &&
        Math.abs(o.nlat - t.nlat) < o.wide + t.wide + 0.4 &&
        !(o.lead === t && o.v < 0.5)
      ) {
        const q = rest - o.C.L - (o.seg ? -o.u : o.out - o.s);
        if (q > 0 || (q === 0 && o.id < t.id)) hold(safe(q - t.half - o.half - k.room, o.v), LEAD, o);
      } // two streams into one lane: whoever is nearer goes first
      const lx = dx * t.tx + dz * t.tz,
        side = dz * t.tx - dx * t.tz,
        lz = Math.abs(side),
        dir = o.tx * t.tx + o.tz * t.tz,
        both = t.half + o.half;
      // somebody has come up beside it since it chose that line: it goes no further across
      if (
        side * over > 0 &&
        dir > 0.9 &&
        lz - t.wide - o.wide - 0.15 < Math.abs(over) &&
        lx < both &&
        lx > -both - 0.3 - Math.max(0, o.v - t.v) * 0.6
      )
        shut = true;
      // where the street gets tighter two lines become one: whoever is ahead goes first
      if (d.tight && !t.seg && o.d === d && !o.seg) {
        const q = o.s - t.s;
        if ((q > 0 || (q === 0 && o.id < t.id)) && q < both + 2)
          for (let a = 0; a < 13; a += 4)
            if (Math.abs(fit(d, o.s + a, o.lat) - fit(d, o.s + a, t.lat)) < t.wide + o.wide + 0.1) {
              hold(safe(q - both - k.room, o.v), LEAD, o);
              break;
            }
      }
      const wide = o.half * Math.abs(o.tx * t.tz - o.tz * t.tx) + o.wide + t.wide + 0.3 + o.v;
      if (side < l0 - wide || side > l1 + wide || (lx < -t.half - o.half - 1 && l1 - l0 < 3)) continue;
      if (o.v < 1.5 && lz < t.wide + o.wide + 1 && lx < t.half + o.half + 4 && lx > -o.half)
        hold(k.bike ? 4 : 6, FREE, null); // squeeze past slowly
      const tie =
        o.lead === t &&
        t.lead === o &&
        t.v < 0.5 &&
        o.v < 0.5 &&
        (Math.floor(this.time / 2) & 1 ? t.id < o.id : t.id > o.id);
      if (tie && t.stuck > 2.5) {
        hold(1.5, FREE, null);
        continue;
      }
      const m = t.wide + (tie ? -0.02 : t.nudge > 0 ? 0 : o.player ? 0.3 : 0.15),
        run = o.player || (o.v > t.v && dir > -0.92 && dir < 0.92) ? o.v * (dir > 0.5 ? 0.5 : 0.25) : 0,
        cx = o.x + o.tx * run,
        cz = o.z + o.tz * run,
        oh = o.half + run;
      for (let j = 0; j < J; j++) {
        const px = PX[j] - cx,
          pz = PZ[j] - cz,
          ex = PTX[j] * o.tx + PTZ[j] * o.tz,
          ez = PTZ[j] * o.tx - PTX[j] * o.tz,
          a = px * o.tx + pz * o.tz,
          b = pz * o.tx - px * o.tz,
          ea = oh + m * Math.abs(ez),
          eb = o.wide + m * Math.abs(ex);
        if (a > ea || a < -ea || b > eb || b < -eb) continue;
        const back = Math.min(
            ex ? (ex > 0 ? ea + a : ea - a) / Math.abs(ex) : 1e9,
            ez ? (ez > 0 ? eb + b : eb - b) / Math.abs(ez) : 1e9,
          ),
          gap = j * STEP - Math.min(back, j ? STEP : 3);
        hold(safe(gap - (tie ? 0 : k.room), Math.max(0, o.v * ex)), o.player ? PLAYER : LEAD, o);
        break;
      }
    }
    t.cause = cause;
    t.lead = lead;
    t.root = cause === LEAD ? (lead.cause === LEAD ? lead.root : lead.cause || LEAD) : cause;
    const v0 = t.v;
    t.v = Math.max(0, t.v + clamp(vt - t.v, -(t.daze > 0 ? SLIDE : 9) * dt, k.acc * dt));
    const slow = (v0 - t.v) / dt;
    if (slow > 0.7 || t.v < 0.3) {
      t.brake = 1;
      t.lit = 0.25;
    } else if ((t.lit -= dt) < 0) t.brake = 0;
    if (t.back > 0) {
      const m = t.back * dt;
      t.back = Math.max(0, t.back - SLIDE * dt);
      if (t.seg) t.u = Math.max(0, t.u - m);
      else t.s = Math.max(Math.min(t.s, d.t0), t.s - m);
    }
    // along the path, then across it
    t.s += t.v * dt;
    if (t.P.node >= 0 && t.s - t.half - t.pin > t.P.l[M] - t.P.L && !t.seg) t.P.node = -1;
    if (!t.seg) {
      const w = shut ? 0 : t.slant * t.v;
      t.latV += clamp(clamp((t.want - t.lat) * 1.8, -w, w) - t.latV, -5 * dt, 5 * dt);
      t.lat += clamp(t.latV, -w, w) * dt;
      if (t.n && t.s >= t.out) {
        this._bend(t, t.lat, true);
        t.seg = 1;
        t.u = 0;
      }
    } else {
      t.u += t.v * dt;
      t.latV -= t.latV * Math.min(1, dt * 7);
    }
    if (t.seg && t.u >= t.C.L) {
      const c = t.P;
      t.P = t.C;
      t.C = c;
      c.node = -1;
      t.s = t.pin = t.in;
      t.s += t.u - t.P.L;
      t.d = t.n;
      t.seg = 0;
      t.lat = t.want = t.nlat;
      this._route(t);
    }
    if (cause === PLAYER && t.v < 1) {
      t.blocked += dt;
      if (t.blocked > 1.5 && t.blocked > t.honk && this.horn <= 0) {
        this.horn = 0.8 + this.rnd() * 1.8;
        t.honk = t.blocked + 3 + this.rnd() * 6;
        this._honk(t);
      }
    } else if (cause !== PLAYER) {
      t.blocked = Math.max(0, t.blocked - dt);
      t.honk = 0;
    }
    t.stuck = t.v < 0.3 && t.root !== RED && t.root !== PLAYER ? t.stuck + dt : t.v > 1 ? 0 : t.stuck;
    this._pose(t, dt);
  }
  _pose(t, dt) {
    path(t, 0);
    const S = this.map,
      ease = Math.min(1, dt * 8);
    t.tx = O.tx;
    t.tz = O.tz;
    // Shoved off its lane, it slides until its tyres hold. Then it drives back, and only as fast as it goes forward.
    let veer = 0;
    if (t.off || t.push) {
      const was = t.off;
      if (!t.push && !(t.daze > 0)) veer = -clamp(t.off * 0.35, -0.3, 0.3) * t.v;
      t.off = clamp(t.off + (t.push + veer) * dt, -4, 4);
      t.push -= clamp(t.push, -SLIDE * dt, SLIDE * dt);
      if (S.surface(O.x - O.tz * t.off, O.z + O.tx * t.off, t.y) === 3) {
        t.off = was;
        t.push = 0;
      }
      if (Math.abs(t.off) < 0.01 && !t.push) t.off = 0;
    }
    if (t.spin || t.spinV) {
      t.spin = clamp(t.spin + t.spinV * dt, -1.2, 1.2);
      t.spinV -= clamp(t.spinV, -5 * dt, 5 * dt);
      if (!t.spinV) t.spin *= 1 - Math.min(1, t.v * dt * 0.45);
      if (Math.abs(t.spin) < 1e-3 && !t.spinV) t.spin = 0;
    }
    t.x = O.x - O.tz * t.off;
    t.z = O.z + O.tx * t.off;
    const was = t.h;
    t.h = Math.atan2(O.tz, O.tx) + Math.atan2(t.latV + veer, Math.max(1.5, t.v)) + t.spin;
    if (t.k.bike) {
      const w = wrap(t.h - was) / dt;
      t.tilt += (clamp(Math.abs(w) < 3 ? (t.v * w) / 9.81 : 0, -0.5, 0.5) - t.tilt) * ease;
      t.roll = t.tilt;
      // a rider who was hit wobbles, but never falls (user, 25 Dec 2026)
      if (t.wob > 0) {
        t.wob = Math.max(0, t.wob - dt * 0.4);
        t.roll += Math.sin(this.time * 12 + t.id) * 0.34 * t.wob;
        t.h += Math.sin(this.time * 12 + t.id + 1.2) * 0.1 * t.wob;
      }
    } // bikes lean into bends
    const c = Math.cos(t.h) * 3,
      s = Math.sin(t.h) * 3;
    t.lift += (S.lift(t.x, t.z, t.y) - t.lift) * ease;
    t.y = S.height(t.x, t.z, t.y) + t.lift;
    const up = S.deck(t.x, t.z, t.y) && S.slope(t.x, t.z, t.y),
      climb = up ? (up.gx * c + up.gz * s) / 3 : (S.height(t.x + c, t.z + s) - S.height(t.x - c, t.z - s)) / 6;
    t.pitch += (Math.atan(climb) - t.pitch) * ease;
  }
  _keep(t, dt) {
    // take away the far, the stuck and those with nowhere to go, but never in plain sight
    const p = this.player.phys,
      r = len(t.x - p.x, t.z - p.z);
    if (t.rest > 0) {
      t.rest -= dt;
      return;
    }
    if (!t.d || r > FAR) return void this._spawn(t, false);
    if (t.v > 0.3 && t.n && (t.d.core || t.k.big)) return;
    if (t.stuck > 8 && r > 45 && !this._seen(t.x, t.z)) return void this._spawn(t, false);
    if (t.stuck > 8) {
      t.nudge = 2.5;
      t.stuck = 5;
    }
    if ((!t.n || !(t.d.core || t.k.big)) && r > 90 && !this._seen(t.x, t.z)) this._spawn(t, false);
  }

  // --- contact with the traffic: they share their momentum, so a bus shrugs and a scooter flies (src/vehicle/contact.js)
  _contact() {
    const a = this.player.phys,
      R = 0.95;
    for (const t of this.traffic) {
      if (Math.abs(t.y - this.player.y) > LEVEL) continue;
      if (!t.d || Math.abs(a.x - t.x) > t.half + 3.4 || Math.abs(a.z - t.z) > t.half + 3.4) continue;
      for (let u = -1; u < 2; u++)
        for (let w = 0; w < t.balls.length; w++) {
          const p = u * 1.35,
            q = t.balls[w],
            ch = Math.cos(t.h),
            sh = Math.sin(t.h),
            ax = Math.cos(a.h) * p,
            az = Math.sin(a.h) * p,
            dx = t.x + ch * q - a.x - ax,
            dz = t.z + sh * q - a.z - az,
            d = len(dx, dz),
            r = R + t.wide;
          if (d >= r || d < 1e-6) continue;
          const nx = dx / d,
            nz = dz / d;
          a.x -= nx * (r - d);
          a.z -= nz * (r - d);
          const along = t.v - t.back,
            c = collide(a, ax, az, -nx, -nz, CAR * t.k.g, t.tx * along - t.tz * t.push, t.tz * along + t.tx * t.push);
          if (!c) continue;
          a.scrape(c.slide * 0.6, { x: a.x + ax + nx * R, z: a.z + az + nz * R });
          const turn = (ch * q * nz - sh * q * nx) / (t.half * t.half + t.wide * t.wide); // hit at its end, it turns
          const on = c.ux * t.tx + c.uz * t.tz,
            most = t.k.bike ? 5 : 9;
          t.v = Math.max(0, on);
          t.back = clamp(-on, 0, 9);
          t.push = clamp(c.uz * t.tx - c.ux * t.tz, -most, most);
          t.spinV = clamp(t.spinV + (turn * c.force * (t.k.bike ? 0.3 : 1)) / t.k.g, -3, 3);
          this._stun(t, c.v);
          if (c.v > 1.5)
            this.events.push({
              type: 'hit',
              ...c,
              x: a.x + ax + nx * R,
              z: a.z + az + nz * R,
              nx: -nx,
              nz: -nz,
              tag: t.kind,
              of: t.k.bike ? 'bike' : t.k.big ? 'big' : 'car',
              kg: CAR * t.k.g,
            });
        }
    }
    // whoever gets shoved shoves the next one
    for (const t of this.traffic) {
      if (!t.d || (Math.abs(t.push) < 0.4 && !(t.daze > 0))) continue;
      for (const o of this.traffic) {
        if (o === t || !o.d || Math.abs(o.y - t.y) > LEVEL) continue;
        const dx = o.x - t.x,
          dz = o.z - t.z,
          f = dx * t.tx + dz * t.tz,
          b = dz * t.tx - dx * t.tz,
          same = t.tx * o.tx + t.tz * o.tz > 0 ? 1 : -1;
        if (Math.abs(f) > t.half + o.half || Math.abs(b) > t.wide + o.wide + 0.1) continue;
        if (Math.abs(t.push) > 0.4 && b * t.push > 0 && Math.abs(b) > (t.wide + o.wide) * 0.5) {
          const v = t.push * 0.6 * same;
          t.push *= 0.4;
          if (Math.abs(o.push) < Math.abs(v)) o.push = v;
          this._stun(o, Math.abs(v));
        } else if (Math.abs(b) < (t.wide + o.wide) * 0.8) {
          // into the one before it or behind it: they share what is left
          const v = t.v - t.back,
            u = (o.v - o.back) * same;
          if ((v - u) * f < 1) continue;
          const both = (v * t.k.g + u * o.k.g) / (t.k.g + o.k.g);
          for (const [q, w] of [[t, both], [o, both * same]]) {
            q.v = Math.max(0, w);
            q.back = clamp(-w, 0, 9);
          } // prettier-ignore
          this._stun(o, Math.abs(v - u));
        }
      }
    }
  }
  // Whoever was hit at this speed stands for a moment, scolds with the horn and drives on. A rider wobbles
  _stun(t, v) {
    if (v < 1.5) return;
    if (t.k.bike) t.wob = Math.min(1, Math.max(t.wob, 0.25 + v * 0.07));
    t.daze = Math.max(t.daze ?? 0, clamp(0.6 + v * 0.11, 0.7, 2.4) * (t.k.bike ? 0.6 : 1));
    if (!(t.reply > 0)) t.reply = 0.45 + ((t.id * 0.37) % 1) * 0.7;
  }
  _limits(c) {
    const p = c.phys,
      w = this.map.wall(p.x, p.z, W),
      d = 1.2 - w.d;
    if (d <= 0) return;
    p.x += w.nx * d;
    p.z += w.nz * d;
    const v = p.vx * w.nx + p.vz * w.nz;
    if (v < 0) {
      p.vx -= w.nx * v * 1.15;
      p.vz -= w.nz * v * 1.15;
    }
  }
  // up: onto the flyover, if there is one
  place(x, z, h, up = false) {
    const c = this.player,
      from = up ? UP : -UP,
      p = c.phys,
      moved = len(p.x - x, p.z - z);
    p.reset(x, z, h);
    c.stuck = 0;
    c.lift = this.map.lift(x, z, from);
    c.tip = c.bank = 0;
    c.wheels = [c.lift, c.lift, c.lift, c.lift];
    c.y = this.map.height(x, z, from) + c.lift;
    this.world.up = !!this.map.deck(x, z, c.y);
    this._see();
    this.sign.tick = 0;
    for (const t of this.traffic) {
      const r = t.d ? len(t.x - x, t.z - z) : 1e9;
      if (r > (moved > 60 ? 200 : FAR) || r < t.half + 6) {
        t.d = null;
        t.rest = 0;
      }
    }
    for (const t of this.traffic) if (!t.d) this._spawn(t, true);
  }
  respawn(c = this.player) {
    const p = c.phys,
      n = p.nitro,
      { up } = this.world,
      q = this.map.nearestRoadPoint(p.x, p.z, p.h, 0, up);
    this.place(q.x, q.z, q.h, up);
    p.nitro = n;
  }
  _see() {
    const p = this.player.phys,
      B = this.body;
    B.x = p.x;
    B.y = this.player.y;
    B.z = p.z;
    B.h = p.h;
    const back = p.vf < -0.5 ? -1 : 1;
    B.tx = Math.cos(p.h) * back;
    B.tz = Math.sin(p.h) * back;
    B.v = Math.abs(p.vf);
  }
  _name(dt) {
    // which street are we on? Only say so once it is certain
    const s = this.sign,
      p = this.player.phys;
    if ((s.tick -= dt) > 0) return;
    s.tick = 0.1;
    const r = this.map.road(p.x, p.z, R, this.player.y),
      name = r && r.d <= r.hw + 2.5 ? r.name : null,
      n = name?.[1] ?? null; // by its text: every part of the city numbers its own names
    this.player.road = name;
    if (n === null || n === s.on) {
      s.n = null;
      return;
    }
    if (n !== s.n) {
      s.n = n;
      s.t = 0;
      return;
    }
    if ((s.t += 0.1) > 0.55) {
      s.on = n;
      s.n = null;
      this.events.push({ type: 'road', name });
    }
  }
  // Every wheel climbs a kerb by itself: the car noses up, leans when two wheels are on the footpath, and the body jumps
  _kerb(c, dt) {
    const p = c.phys,
      ch = Math.cos(p.h),
      sh = Math.sin(p.h),
      ease = Math.min(1, dt * (8 + p.speed)),
      y = WHEELS.map(([o, s]) => this.map.lift(p.x + ch * o - sh * s, p.z + sh * o + ch * s, c.y));
    for (const i of [0, 2]) {
      const left = y[i] - c.wheels[i],
        right = y[i + 1] - c.wheels[i + 1];
      if (!left && !right) continue;
      const v = p.bump((left + right) / 2, i ? -1 : 1, left - right);
      if (v > 0.1) this.events.push({ type: 'kerb', v });
    }
    c.wheels = y;
    c.lift += ((y[0] + y[1] + y[2] + y[3]) / 4 - c.lift) * ease;
    c.tip += ((y[0] + y[1] - y[2] - y[3]) / 5.2 - c.tip) * ease;
    c.bank += ((y[0] - y[1] + y[2] - y[3]) / 3.12 - c.bank) * ease;
  }
  update(dt, input = NONE) {
    this.events.length = 0;
    this.time += dt;
    const c = this.player,
      p = c.phys;
    c.input = input;
    p.update(dt, input, this.world);
    this._limits(c);
    this._see();
    this.horn -= dt;
    {
      const a = Math.abs(p.driftAngle);
      if (p.speed > 9 && a > 0.2 && a < 1.7) p.nitro = Math.min(1, p.nitro + dt * 0.07);
    } // slides refill nitrous
    for (const t of this.traffic) {
      this._keep(t, dt);
      if (t.d) this._drive(t, dt);
    }
    this._contact();
    this._limits(c);
    this._kerb(c, dt);
    c.y = this.map.height(p.x, p.z, c.y) + c.lift;
    this.world.up = !!this.map.deck(p.x, p.z, c.y);
    this._name(dt);
    if (p.impact > 1.5) this.events.push({ type: 'hit', v: p.impact, ...p.hit });
    for (const b of p.broke) this.events.push({ type: 'break', ...b }); // for src/world/wreck.js
    c.stuck = this.map.surface(p.x, p.z, c.y) === 3 ? c.stuck + dt : 0;
    if (c.stuck > 0.25) this.respawn(c);
  }
}
