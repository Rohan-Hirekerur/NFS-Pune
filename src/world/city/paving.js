// What every road and footpath is made of. A street keeps its surface from end to end, and it follows from the name (or the place) and the size of the street,
// so it is the same each time and in every part of the city. Runs in the worker (tile.js) and on the page (ground.js), so no three.js.
export const SIDE = 768, // pixels along a square of the picture
  SLAB = 4.5, // metres between two joints of a concrete road. The size of every pattern that runs along the street goes into it without a rest
  FINE = 16, // steps to a metre, along the street and across
  TURNS = 16, // slabs until the same number comes again
  STREETS = 32, // kinds of streets, so that patches lie elsewhere in each
  DECK = 64; // from here on pk.w says how far the edge of a flyover is
const ROUND = SLAB * FINE;
// The surfaces in the picture (tools/build-ground.mjs), all from Poly Haven. size: metres that a square covers. along: its pattern runs with the street.
// even: how much of its large spots is taken out. colour, rough: what the tool measured on average
export const LAYERS = [
  { from: 'asphalt_02', size: 1 / 0.28, even: 0.5, colour: [0.108, 0.106, 0.094], rough: 0.77 }, // old, with cracks
  { from: 'asphalt_pit_lane', size: 1 / 0.28, even: 0.8, colour: [0.053, 0.042, 0.033], rough: 0.832 }, // fresh
  { from: 'tarred_gravel', size: 1 / 0.28, even: 0.8, colour: [0.049, 0.042, 0.034], rough: 0.86 }, // worn, its stones show
  { from: 'asphalt_04', size: 1 / 0.28, even: 0.3, colour: [0.243, 0.227, 0.215], rough: 0.931 }, // looks like cement concrete
  { from: 'brick_pavement_03', size: SLAB / 2, along: true, even: 0.3, colour: [0.164, 0.141, 0.114], rough: 0.938 }, // zigzag blocks, some of them light
  {
    from: 'square_concrete_pavers',
    size: SLAB / 3,
    along: true,
    even: 0.4,
    colour: [0.208, 0.137, 0.083],
    rough: 0.694,
  }, // chequered tiles
  { from: 'granite_tile_04', size: SLAB / 2, along: true, even: 0.4, colour: [0.168, 0.131, 0.093], rough: 0.77 }, // stone slabs
  { from: 'concrete_pavers', size: SLAB / 3, along: true, even: 0.3, colour: [0.14, 0.114, 0.087], rough: 0.89 }, // blocks like a bone
];
export const OLD = 0,
  FRESH = 1,
  STONY = 2,
  CONCRETE = 3,
  BLOCKS = 4;
// The number of a road is that of its layer. colour: on average, before the rain darkens it
export const ROADS = [
  { colour: [0.054, 0.053, 0.051], lean: 0.9 },
  { colour: [0.046, 0.048, 0.053], lean: 1.6 },
  { colour: [0.058, 0.058, 0.058], lean: 0.8 },
  { colour: [0.053, 0.054, 0.054], lean: 0.6 },
  { colour: [0.061, 0.052, 0.047], lean: 0.7 },
];
// light: of the lighter blocks among the others
export const WALKS = [
  { is: 'grey concrete', layer: 3, colour: [0.105, 0.1, 0.092] },
  { is: 'red blocks, some yellow', layer: 4, colour: [0.135, 0.05, 0.034], light: [0.24, 0.15, 0.03] },
  { is: 'grey blocks, some red', layer: 4, colour: [0.095, 0.093, 0.09], light: [0.19, 0.06, 0.04] },
  { is: 'yellow blocks, some grey', layer: 4, colour: [0.175, 0.115, 0.036], light: [0.13, 0.13, 0.125] },
  { is: 'red bones', layer: 7, colour: [0.14, 0.056, 0.04] },
  { is: 'grey bones', layer: 7, colour: [0.1, 0.098, 0.092] },
  { is: 'grey chequered tiles', layer: 5, colour: [0.105, 0.102, 0.095] },
  { is: 'red chequered tiles', layer: 5, colour: [0.13, 0.062, 0.043] },
  { is: 'yellow chequered tiles', layer: 5, colour: [0.165, 0.12, 0.05] },
  { is: 'Shahabad stone', layer: 6, colour: [0.084, 0.09, 0.096] },
  { is: 'Kota stone', layer: 6, colour: [0.08, 0.094, 0.076] },
  { is: 'dark granite', layer: 6, colour: [0.036, 0.036, 0.04] },
];
// How often, by the size of the street: 0 main road, 1 secondary, 2 lane, 3 alley
const ROAD_MIX = [
    [[FRESH, 0.8], [STONY, 0.2]],
    [[OLD, 0.25], [STONY, 0.25], [FRESH, 0.2], [CONCRETE, 0.3]],
    [[OLD, 0.22], [STONY, 0.2], [CONCRETE, 0.46], [BLOCKS, 0.12]],
    [[OLD, 0.12], [CONCRETE, 0.4], [BLOCKS, 0.48]],
  ], // prettier-ignore
  WALK_MIX = [
    [[1, 0.35], [2, 0.3], [3, 0.1], [4, 0.1], [9, 0.15]],
    [[1, 0.15], [2, 0.15], [4, 0.12], [5, 0.12], [6, 0.12], [7, 0.1], [8, 0.08], [9, 0.16]],
    [[0, 0.2], [5, 0.15], [6, 0.2], [7, 0.13], [8, 0.07], [9, 0.15], [10, 0.1]],
    [[0, 0.5], [6, 0.2], [9, 0.3]],
  ], // prettier-ignore
  SHOP_MIX = [[0, 0.18], [5, 0.1], [6, 0.12], [7, 0.1], [9, 0.18], [10, 0.2], [11, 0.12]]; // prettier-ignore

// a number from 0 to 1 that follows from a text and another number
const roll = (text, n) => {
    let h = 2166136261 ^ n;
    for (const c of String(text)) h = Math.imul(h ^ c.codePointAt(0), 16777619);
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  },
  pick = (mix, r) => (mix.find(([, share]) => (r -= share) < 0) ?? mix.at(-1))[0];

const place = (i, j) => (i + 4096) * 8192 + j + 4096,
  CELL = 16,
  AROUND = 24, // metres beside a road where it is still looked for
  BLOCK = 150;
// Streets as long lines. On the map they are cut at every corner; here a street goes on over the corner, so its slabs and patches do too
function chains(map, up) {
  const roads = (map.roads ?? []).filter((r) => !!r.up === up && r.p.length > 3),
    ends = new Map(),
    used = new Set(),
    key = (x, z) => `${Math.round(x * 2)},${Math.round(z * 2)}`;
  roads.forEach((r, i) => {
    const { p } = r,
      n = p.length;
    for (const [x, z, a, b, end] of [
      [p[0], p[1], p[2], p[3], 0],
      [p[n - 2], p[n - 1], p[n - 4], p[n - 3], 1],
    ]) {
      const L = Math.hypot(a - x, b - z) || 1,
        k = key(x, z);
      if (!ends.has(k)) ends.set(k, []);
      ends.get(k).push({ i, end, tx: (a - x) / L, tz: (b - z) / L });
    }
  });
  // the piece that goes on at this end: of the same street, and the straightest
  const next = (i, end) => {
    const { p, n, c } = roads[i],
      at = end ? p.length - 2 : 0,
      l = ends.get(key(p[at], p[at + 1])),
      me = l.find((q) => q.i === i && q.end === end),
      name = map.names[n];
    let best = null,
      most = -0.8;
    for (const q of l) {
      if (q.i === i || used.has(q.i)) continue;
      const o = roads[q.i],
        dot = q.tx * me.tx + q.tz * me.tz;
      if ((name ? o.n === n : !map.names[o.n] && o.c === c) && dot < most) {
        most = dot;
        best = q;
      }
    }
    return best;
  };
  const out = [];
  roads.forEach((_, i) => {
    if (used.has(i)) return;
    used.add(i);
    const line = [[i, false]]; // the pieces in their order, and whether each is turned round
    for (const back of [false, true])
      for (;;) {
        const [j, turned] = back ? line[0] : line.at(-1),
          q = next(j, back === turned ? 1 : 0);
        if (!q) break;
        used.add(q.i);
        if (back) line.unshift([q.i, q.end === 0]);
        else line.push([q.i, q.end === 1]);
      }
    const pts = [];
    for (const [j, turned] of line) {
      const { p, w } = roads[j],
        own = [];
      for (let k = 0; k < p.length; k += 2) own.push([p[k], p[k + 1], w]);
      if (turned) own.reverse();
      if (pts.length) pts.at(-1)[2] = w;
      pts.push(...own.slice(pts.length ? 1 : 0));
    }
    let s = 0;
    const segs = [];
    for (let k = 1; k < pts.length; k++) {
      const [ax, az, w] = pts[k - 1],
        [bx, bz] = pts[k],
        L = Math.hypot(bx - ax, bz - az);
      if (L < 0.01) continue;
      segs.push({ ax, az, tx: (bx - ax) / L, tz: (bz - az) / L, L, s, w });
      s += L;
    }
    if (!segs.length) return;
    const name = map.names[roads[i].n],
      mid = pts[pts.length >> 1];
    out.push({
      segs,
      c: Math.min(3, roads[i].c),
      name: name?.[1] || name?.[0] || '',
      key: name?.[1] || name?.[0] || `${Math.floor(mid[0] / BLOCK)},${Math.floor(mid[1] / BLOCK)}`,
      metres: s,
    });
  });
  return out;
}
// Where a point lies along a street and across it (right of its direction is positive), or null
function project({ segs }, x, z, near) {
  let best = 1e18,
    at = -1,
    t0 = 0;
  for (const k of near) {
    const g = segs[k],
      px = x - g.ax,
      pz = z - g.az,
      t = px * g.tx + pz * g.tz,
      on = t < 0 ? 0 : t > g.L ? g.L : t,
      dx = px - g.tx * on,
      dz = pz - g.tz * on,
      d = dx * dx + dz * dz;
    if (d < best - 1e-6) {
      best = d;
      at = k;
      t0 = t;
    }
  }
  if (at < 0) return null;
  const g = segs[at],
    l = (z - g.az) * g.tx - (x - g.ax) * g.tz,
    d = Math.sqrt(best),
    // the first and the last piece go on beyond their ends
    open = (t0 < 0 && at === 0) || (t0 > g.L && at === segs.length - 1);
  return { s: g.s + (open ? t0 : Math.max(0, Math.min(g.L, t0))), l: open ? l : l < 0 ? -d : d, d, w: g.w, g };
}

export class Paving {
  constructor(map) {
    this.streets = chains(map, false);
    this.decks = chains(map, true);
    // a short piece of a main road may be a secondary one on the map: the size of most of its length counts
    const sizes = new Map();
    for (const { name, c, metres } of this.streets) {
      if (!name) continue;
      const m = sizes.get(name) ?? sizes.set(name, [0, 0, 0, 0]).get(name);
      m[c] += metres;
    }
    for (const q of this.streets) {
      const m = sizes.get(q.name);
      q.up = false;
      q.size = m ? m.indexOf(Math.max(...m)) : q.c;
      q.road = pick(ROAD_MIX[q.size], roll(q.key, 1));
      const both = pick(WALK_MIX[q.size], roll(q.key, 2));
      q.walks = [both, roll(q.key, 3) < 0.7 ? both : pick(WALK_MIX[q.size], roll(q.key, 4))]; // left and right
      q.seed = Math.floor(roll(q.key, 5) * STREETS);
    }
    for (const q of this.decks) Object.assign(q, { up: true, road: CONCRETE, size: 0, seed: 0 });
    this.grids = [this.streets, this.decks].map((all) => {
      const grid = new Map();
      all.forEach((q) =>
        q.segs.forEach((g, k) => {
          const d = g.w + AROUND,
            at = (v) => Math.floor(v / CELL),
            bx = g.ax + g.tx * g.L,
            bz = g.az + g.tz * g.L;
          for (let i = at(Math.min(g.ax, bx) - d); i <= at(Math.max(g.ax, bx) + d); i++)
            for (let j = at(Math.min(g.az, bz) - d); j <= at(Math.max(g.az, bz) + d); j++) {
              const c = place(i, j);
              if (!grid.has(c)) grid.set(c, new Map());
              const l = grid.get(c);
              l.get(q)?.push(k) ?? l.set(q, [k]);
            }
        }),
      );
      return grid;
    });
  }
  // every street near a point, with where the point lies on it
  near(x, z, up = false) {
    const l = this.grids[+up].get(place(Math.floor(x / CELL), Math.floor(z / CELL))),
      out = [];
    if (l) for (const [q, k] of l) out.push({ q, ...project(q, x, z, k) });
    return out;
  }
  // where a point lies on this street, also when that is far away
  on(q, x, z) {
    const k = this.grids[+q.up].get(place(Math.floor(x / CELL), Math.floor(z / CELL)))?.get(q);
    return project(q, x, z, k ?? q.segs.keys());
  }
  // The street whose tarmac this is: where two cross, the larger one goes through
  road(x, z, up) {
    let best = null,
      least = 1e9;
    for (const h of this.near(x, z, up)) {
      const out = h.d - h.w,
        v = out <= 0.3 ? h.q.size * 10 + h.d / 100 - 1000 : out;
      if (v < least) {
        least = v;
        best = h;
      }
    }
    return best;
  }
  // The street whose footpath this is
  walk(x, z) {
    let best = null;
    for (const h of this.near(x, z)) if (!best || h.d - h.w < best.d - best.w) best = h;
    return best;
  }
  // whether another carriageway of this main road lies just beyond: then this is the divider
  divides(q, x, z) {
    return this.near(x, z).some((h) => h.q !== q && !h.q.size && h.q.name === q.name && h.d - h.w < 5.5);
  }
  static shop(id) {
    return pick(SHOP_MIX, roll(id, 6));
  }
}
const known = new WeakMap();
export const paving = (map) => known.get(map) ?? known.set(map, new Paving(map)).get(map);

// Where the corners of one piece of ground lie on its street, as bytes: across, along, and in which slab it begins. all: [{ s, l }], none farther from another than 11 m
export function placed(all) {
  const along = all.map((h) => Math.round(h.s * FINE)),
    across = all.map((h) => Math.round(h.l * FINE) + 128),
    turn = Math.floor(Math.min(...along) / ROUND),
    lo = Math.min(...across),
    hi = Math.max(...across),
    // farther than 8 m from the middle the pattern counts, not the place
    move = lo < 0 ? Math.ceil(-lo / ROUND) : hi > 255 ? -Math.ceil((hi - 255) / ROUND) : 0,
    byte = (v) => Math.max(0, Math.min(255, v));
  return {
    slab: ((turn % TURNS) + TURNS) % TURNS,
    at: all.map((_, i) => [byte(across[i] + move * ROUND), byte(along[i] - turn * ROUND)]),
  };
}

const seen = (h, foot) => (!h ? -1 : foot ? h.q.walks[h.l < 0 ? 0 : 1] : h.q.road),
  side = (h) => (h.l < 0 ? -1 : 1);
// Tells each piece of road or footpath which street it belongs to and where it lies on it. A piece on the border of two streets that look different is cut along the
// border, or the change would follow the squares of the map. ground: { p, n, i } of flat() in tile.js. Gives the same again, with pk.
export function pave(plan, { p, n, i }, foot) {
  const P = [],
    N = [],
    K = [],
    I = [],
    at = foot ? (x, z) => plan.walk(x, z) : (x, z) => plan.road(x, z),
    // two streets with the same plain asphalt need no border, and neither do two pieces of the same street
    same = (a, b) =>
      a?.q === b?.q ? !foot || seen(a, true) === seen(b, true) : !foot && seen(a) === seen(b) && seen(a) < CONCRETE;
  // corners: [x, y, z, nx, ny, nz]. owner: what `at` says
  const put = (corners, tris, owner) => {
    const base = P.length / 3,
      look = Math.max(0, seen(owner, foot));
    let place = { slab: 0, at: corners.map(() => [128, 0]) },
      turn = 0;
    if (owner) {
      const all = corners.map((c) => plan.on(owner.q, c[0], c[2]));
      place = placed(all);
      turn = Math.round((Math.atan2(all[0].g.tz, all[0].g.tx) / Math.PI) * 127);
      // yellow strips for the blind on main roads, not on dividers: how far the kerb is, in steps of 3 cm
      if (foot && !owner.q.size && !plan.divides(owner.q, ...middle(corners)))
        all.forEach((h, k) => (place.at[k][2] = 1 + Math.max(0, Math.min(254, Math.round((h.d - h.w) * 32)))));
    }
    corners.forEach((c, k) => {
      const [l, s, kerb] = place.at[k];
      P.push(c[0], c[1], c[2]);
      N.push(c[3], c[4], c[5], turn);
      K.push(l, s, foot ? 128 + look : 128 + look * TURNS + place.slab, foot ? (kerb ?? 0) : (owner?.q.seed ?? 0));
    });
    for (const t of tris) I.push(base + t);
  };
  const corner = (k) => [p[k * 3], p[k * 3 + 1], p[k * 3 + 2], n[k * 4], n[k * 4 + 1], n[k * 4 + 2]],
    middle = (l) => [0, 2].map((k) => l.reduce((sum, c) => sum + c[k], 0) / l.length);
  for (let from = 0; from < i.length;) {
    // one piece: all triangles that hang together. Its corners follow each other in the list
    let to = from,
      lo = 1e9,
      hi = -1;
    while (to < i.length && (hi < 0 || Math.min(i[to], i[to + 1], i[to + 2]) <= hi)) {
      lo = Math.min(lo, i[to], i[to + 1], i[to + 2]);
      hi = Math.max(hi, i[to], i[to + 1], i[to + 2]);
      to += 3;
    }
    const corners = [];
    for (let k = lo; k <= hi; k++) corners.push(corner(k));
    const tris = Array.from(i.subarray(from, to), (k) => k - lo),
      mine = at(...middle(corners)),
      other = corners.map((c) => at(c[0], c[2])).find((h) => !same(h, mine));
    from = to;
    if (!other || !mine) {
      put(corners, tris, mine ?? other);
      continue;
    }
    // over: how far a point is beyond the border, on the side of `b`
    const [a, b] = foot || mine.q.size < other.q.size || (mine.q.size === other.q.size && mine.d < other.d) ? [mine, other] : [other, mine], // prettier-ignore
      over = (c) => {
        const h = plan.on(a.q, c[0], c[2]);
        // two sides of one street: its middle line
        if (a.q === b.q) return h.l * -side(a);
        if (!foot) return h.d - h.w;
        const o = plan.on(b.q, c[0], c[2]);
        return h.d - h.w - (o.d - o.w);
      };
    for (let t = 0; t < tris.length; t += 3) {
      const three = [0, 1, 2].map((k) => corners[tris[t + k]]),
        far = three.map(over);
      for (const [owner, sign] of [
        [a, -1],
        [b, 1],
      ]) {
        const poly = [];
        for (let k = 0; k < 3; k++) {
          const c = three[k],
            d = three[(k + 1) % 3],
            u = far[k] * sign,
            v = far[(k + 1) % 3] * sign;
          if (u >= 0) poly.push(c);
          if (u > 0 !== v > 0 && Math.abs(u - v) > 1e-6 && u * v < 0)
            poly.push(c.map((q, m) => q + ((d[m] - q) * u) / (u - v)));
        }
        if (poly.length > 2) put(poly, poly.length > 3 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2], owner);
      }
    }
  }
  return { p: Float32Array.from(P), n: Int8Array.from(N), pk: Uint8Array.from(K), i: Uint32Array.from(I) };
}
