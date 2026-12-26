// The parts of the city that are loaded, as if they were one: ground, streets, walls and traffic. It answers the same questions as a single CityMap.
// Parts may overlap at their edges. The newer one gives way there: its ground says NEIGHBOUR wherever an older part has built already.
import { CityMap, Net, along, lanes, safePoint } from './city.js';
import { NEIGHBOUR } from '../world/city/grid.js';
const W = {},
  R = {};
export class Town {
  // net: the streets of the whole city for the traffic, from openNet
  constructor(net) {
    this.net = net;
    this.parts = []; // those that give way first
    // the streets that lead somewhere when all of the city is there: a pin can go on any of them, loaded or not
    if (net.dirs) {
      net.reach();
      for (const d of net.dirs) d.pin = d.live;
    }
  }
  // area: its line in public/areas/index.json. json, bin: its map, or what the builder made of them
  add(area, json, bin) {
    const m = new CityMap(json, bin);
    m.area = area;
    this.parts.push(m);
    this.parts.sort((a, b) => b.area.rank - a.area.rank);
    this._streets();
    return m;
  }
  remove(id) {
    this.parts = this.parts.filter((m) => m.area.id !== id);
    this._streets();
  }
  has(id) {
    return this.parts.some((m) => m.area.id === id);
  }
  // traffic keeps to the streets that are there
  _streets() {
    const on = new Set(this.parts.map((m) => m.area.id));
    this.net.reach((d) => on.has(d.area));
  }
  // The part whose ground this is. Outside all of them: the nearest one
  part(x, z) {
    let near = null,
      best = 1e9;
    for (const m of this.parts) {
      const b = m.box,
        d = Math.max(b.x0 - x, x - b.x1, b.z0 - z, z - b.z1);
      if (d < 0 && m.surface(x, z) !== NEIGHBOUR) return m;
      if (d < best) {
        best = d;
        near = m;
      }
    }
    return near;
  }
  // As in CityMap: y is how high the one who asks is, and without it the answer is about the street
  deck(x, z, y) {
    for (const m of this.parts) {
      const q = m.deck(x, z, y);
      if (q) return q;
    }
    return null;
  }
  surface(x, z, y) {
    const up = this.deck(x, z, y);
    if (up) return up.deck.surface(up.o);
    for (const m of this.parts) {
      const s = m.surface(x, z); // 0 outside its box
      if (s && s !== NEIGHBOUR) return s;
    }
    return 0;
  }
  height(x, z, y) {
    const q = this.deck(x, z, y);
    return q && !q.lip ? q.y : this.part(x, z).height(x, z);
  }
  slope(x, z, y, e = 3) {
    const q = this.deck(x, z, y);
    if (q) return q.deck.slope(q, e);
    return {
      gx: (this.height(x + e, z) - this.height(x - e, z)) / (2 * e),
      gz: (this.height(x, z + e) - this.height(x, z - e)) / (2 * e),
    };
  }
  lift(x, z, y) {
    return this.surface(x, z, y) === 2 ? 0 : 0.15;
  }
  // The edge of what can be driven, over all parts: inside two of them the one that reaches farther counts, so where they overlap there is no edge
  wall(x, z, out = {}) {
    out.d = -1e9;
    for (const m of this.parts) {
      const w = m.wall(x, z, W);
      if (w.d <= out.d) continue;
      out.d = w.d;
      out.nx = w.nx;
      out.nz = w.nz;
    }
    return out;
  }
  inPlay(x, z) {
    return this.parts.some((m) => m.inPlay(x, z));
  }
  // As in CityMap. A road that ends at the seam and the one that goes on from there are both looked at.
  road(x, z, out = {}, y = undefined) {
    let best = 1e9;
    for (const m of this.parts)
      if (m.deck(x, z, y)) {
        out.area = m.area.id;
        return m.road(x, z, out, y);
      }
    for (const m of this.parts) {
      const r = m.road(x, z, R);
      if (!r || r.deep >= best) continue;
      best = r.deep;
      Object.assign(out, r);
      out.area = m.area.id;
    }
    return best < 1e9 ? out : null;
  }
  nearestRoadPoint(x, z, h = null, min = 0, up = false) {
    return safePoint(this, x, z, h, min, up);
  }
  // The nearest spot of any street of the city, also of a part that is not loaded, from the network of the whole city: { x, z, h, area (its id), name }.
  // Walls and parked things are only known once the part is there: nearestRoadPoint then puts the car right.
  spot(x, z) {
    let D = null,
      best = 1e9;
    for (const d of this.net.dirs) {
      if (!d.pin || d.up) continue;
      for (let i = 0; i < d.n; i++) {
        const q = Math.hypot(d.x[i] - x, d.z[i] - z);
        if (q >= best) continue;
        best = q;
        D = d;
      }
    }
    const p = safePoint({ net: { dirs: [{ ...D, live: true }] }, height: () => 0 }, x, z);
    return { x: p.x, z: p.z, h: p.h, area: D.area, name: D.name };
  }
}

// ---------------------------------------------------------------- the streets of the whole city, worked out beforehand
// Finding the lanes and the turns takes a quarter of a second even on a fast computer, too long in the middle of a drive. tools/area/join.mjs does it when a map is built,
// and joins the streets of all parts where they meet. packNet writes that down, openNet reads it. What follows from the rest is left out and worked out again.
const n4 = (v) => Math.round(v * 1e4) / 1e4;
// net: Net, whose dirs carry `area`, the id of their part. Gives { json, bin }
export function packNet(net) {
  const F = [],
    sigs = [...new Set(net.dirs.map((d) => d.stop?.sig).filter(Boolean))],
    areas = [...new Set(net.dirs.map((d) => d.area))],
    names = [...new Set(net.dirs.map((d) => d.name?.join('|')).filter(Boolean))],
    put = (a) => {
      for (const v of a) F.push(v);
    };
  const dirs = net.dirs.map((d) => {
    const twin = d.back && d.back.i < d.i; // the other way along the road before it
    if (!twin) {
      put(d.x);
      put(d.z);
      if (d.tight) {
        put(d.left);
        put(d.right);
      }
    }
    return [
      areas.indexOf(d.area),
      d.id,
      (d.one ? 1 : 0) | (d.shut ? 2 : 0) | (d.slim ? 4 : 0) | (d.tight ? 8 : 0) | (twin ? 16 : 0) | (d.up ? 32 : 0),
      d.imp,
      d.hw,
      d.n,
      n4(d.L),
      d.a,
      d.b,
      n4(d.t0),
      n4(d.t1),
      n4(d.wait),
      d.stop ? [sigs.indexOf(d.stop.sig), d.stop.k, n4(d.stop.line)] : 0,
      names.indexOf(d.name?.join('|')),
      d.turns.flatMap((t) => [t.d.i, n4(t.turn), n4(t.like)]),
    ];
  });
  return {
    json: { v: 1, areas, names: names.map((n) => n.split('|')), sigs: sigs.map((s) => [s.app.length, s.off]), dirs },
    bin: Float32Array.from(F),
  };
}
export function openNet(json, buf) {
  if (ArrayBuffer.isView(buf)) buf = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength); // Node hands over a Buffer
  const F = new Float32Array(buf),
    net = Object.create(Net.prototype),
    sigs = json.sigs.map(([n, off]) => ({ app: { length: n }, off })),
    dirs = (net.dirs = []),
    flip = (a) => a.map((v) => -v).reverse();
  let o = 0;
  const take = (n) => F.subarray(o, (o += n));
  json.dirs.forEach(([area, id, f, imp, hw, n, L, a, b, t0, t1, wait, stop, name], i) => {
    const one = !!(f & 1),
      tight = !!(f & 8),
      d = {
        i,
        area: json.areas[area],
        name: json.names?.[name] ?? null,
        id,
        one,
        shut: !!(f & 2),
        slim: !!(f & 4),
        up: !!(f & 32),
        tight,
        imp,
        hw,
        n,
        L,
        ds: L / (n - 1),
      };
    if (f & 16) {
      const q = dirs[i - 1];
      Object.assign(d, along(q.x, q.z, -1), tight && { left: flip(q.right), right: flip(q.left) }, { back: q });
      q.back = d;
    } else {
      const x = take(n),
        z = take(n);
      Object.assign(d, along(x, z, 1), tight && { left: take(n), right: take(n) });
    }
    Object.assign(d, { a, b, t0, t1, e1: L - t1, wait }, lanes(d));
    d.stop = stop ? { sig: sigs[stop[0]], k: stop[1], line: stop[2] } : null;
    dirs.push(d);
  });
  json.dirs.forEach((row, i) => {
    const l = row.at(-1);
    dirs[i].turns = Array.from({ length: l.length / 3 }, (_, k) => ({
      d: dirs[l[k * 3]],
      turn: l[k * 3 + 1],
      like: l[k * 3 + 2],
      w: 0,
    }));
  });
  net.slots = [];
  return net;
}
