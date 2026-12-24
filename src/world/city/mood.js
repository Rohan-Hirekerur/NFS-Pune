// What the street lamps are like: every street has its own light. The drawn lamp and its light on the ground (both in tile.js) ask here, so they never disagree.
// Runs in a worker, so no three.js, and not src/world/noise.js either, which needs it. Everything follows from names and positions, so it is always the same,
// and the parts of the city agree on a street that runs through two of them.
import { NEIGHBOUR } from './grid.js';
// By the size of the street: 0 main road, 1 secondary, 2 lane. level: how bright its streets are, from the darkest to the brightest. slow: the most that
// changes along a street. weak, out: the share of single lamps. picture: how bright the whole picture is while the car is on it. windows: how many of the
// lit windows are left. power: of the light on the ground
const SIZES = [
  { level: [1, 1], slow: 0.05, weak: 1 / 40, faint: 0.55, out: 0, picture: 1, windows: 1, power: 265 },
  { level: [0.72, 0.92], slow: 0.12, weak: 1 / 25, faint: 0.5, out: 0, picture: 0.95, windows: 1, power: 265 },
  { level: [0.68, 0.95], slow: 0.12, weak: 1 / 10, faint: 0.45, out: 0.1, picture: 0.9, windows: 0.75, power: 130 }, // of the 10 % about 8 are left, see `dead`
];
// light: colour on the ground. head: colour of the lamp itself. haze: which colour it has (see hazeMaterial) and how thick it is
const LAMPS = {
  deep: { light: [1, 0.4, 0.107], head: [17, 11, 5.6], haze: [0, 1] }, // sodium
  pale: { light: [1, 0.52, 0.2], head: [15, 12, 7.6], haze: [0, 0.9] },
  white: { light: [0.78, 0.9, 1], head: [12, 12.6, 13], haze: [1, 0.7] },
  yellow: { light: [1, 0.64, 0.25], head: [14.5, 12, 6.8], haze: [2, 0.9] }, // old bulbs
  tube: { light: [0.66, 1, 0.72], head: [10, 13.4, 10.6], haze: [3, 0.6] }, // greenish tube light
};
const LANES = [
    ['white', 0.4],
    ['yellow', 0.8],
    ['tube', 1],
  ], // which lamps a lane has, up to which number between 0 and 1
  LONG = 200, // metres in which the light of a street changes slowly
  BLOCK = 200, // lanes without a name are alike in a block of this size
  APART = 40, // two dead lamps are at least this far apart
  CELL = 32;
export const WINDOWS = SIZES.map((s) => s.windows);

// a number from 0 to 1 that follows from others, or from a text
const roll = (...n) => {
    let h = 2166136261;
    for (const v of n) {
      h = Math.imul(h ^ v, 16777619);
      h ^= h >>> 13;
    }
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  },
  mix = (a, b, k) => a + (b - a) * k,
  spot = (l, what) => roll(what, Math.round(l[0] * 4), Math.round(l[1] * 4)),
  brightness = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
// smooth, from -1 to 1
function slow(x, z) {
  const i = Math.floor(x / LONG),
    j = Math.floor(z / LONG),
    s = (v) => v * v * (3 - 2 * v),
    u = s(x / LONG - i),
    v = s(z / LONG - j),
    at = (a, b) => roll(1, i + a, j + b);
  return mix(mix(at(0, 0), at(1, 0), u), mix(at(0, 1), at(1, 1), u), v) * 2 - 1;
}

// The street that a lamp belongs to: of the same size, beside it, and the arm of the lamp points across it. Its key is the English name, because the Marathi
// one is not the same in every part of the city, or the block that the middle of the lane lies in.
// size: 0 where a short piece of a main road is only a secondary one on the map, so that the road stays itself.
function streets(map) {
  const grid = new Map(),
    metres = new Map(); // of each name, as a main road and as a secondary one
  for (const { n, c, w, p, up } of map.roads ?? []) {
    if (c > 2 || up) continue; // a flyover has lamps of its own
    const m = (p.length >> 2) * 2,
      name = map.names[n],
      key = name ? name[1] || name[0] : `${Math.floor(p[m] / BLOCK)},${Math.floor(p[m + 1] / BLOCK)}`;
    for (let i = 2; i < p.length; i += 2) {
      const [ax, az, bx, bz] = p.slice(i - 2, i + 2),
        o = { c, w, key, ax, az, ex: bx - ax, ez: bz - az },
        g = (v, d) => Math.floor((v + d) / CELL),
        d = w + 4;
      if (name && c < 2) {
        if (!metres.has(key)) metres.set(key, [0, 0]);
        metres.get(key)[c] += Math.hypot(o.ex, o.ez);
      }
      for (let a = g(Math.min(ax, bx), -d); a <= g(Math.max(ax, bx), d); a++)
        for (let b = g(Math.min(az, bz), -d); b <= g(Math.max(az, bz), d); b++) {
          const k = `${a},${b}`;
          grid.get(k)?.push(o) ?? grid.set(k, [o]);
        }
    }
  }
  return ([x, z, tx, tz, , kind]) => {
    let best = 1e9,
      key = `${Math.floor(x / BLOCK)},${Math.floor(z / BLOCK)}`;
    for (const o of grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []) {
      if (o.c !== kind) continue;
      const L = o.ex * o.ex + o.ez * o.ez || 1,
        t = Math.max(0, Math.min(1, ((x - o.ax) * o.ex + (z - o.az) * o.ez) / L)),
        d = Math.hypot(o.ax + o.ex * t - x, o.az + o.ez * t - z),
        s = Math.abs(d - o.w) + (8 * Math.abs(o.ex * tx + o.ez * tz)) / Math.sqrt(L);
      if (s < best) {
        best = s;
        key = o.key;
      }
    }
    const [main, side] = (kind === 1 && metres.get(key)) || [0, 1];
    return { street: key, size: main > side ? 0 : kind };
  };
}

// The lamps that are out: in lanes only, and of two that are close to each other only one. At a seam a lamp knows nothing about those of the older part, so there it shines.
function dead(lamps, G) {
  const chance = (l) => (l[5] < 3 && spot(l, 2) < SIZES[l[5]].out ? spot(l, 2) : 1),
    maybe = lamps.filter((l) => chance(l) < 1),
    seam = ([x, z]) => {
      for (const r of [APART / 2, APART])
        for (let a = 0; a < 8; a++)
          if (G.kind(x + Math.cos(a * 0.7854) * r, z + Math.sin(a * 0.7854) * r) === NEIGHBOUR) return true;
      return false;
    };
  return new Set(
    maybe.filter(
      (l) =>
        !maybe.some((o) => o !== l && chance(o) <= chance(l) && Math.hypot(o[0] - l[0], o[1] - l[1]) < APART) &&
        !seam(l),
    ),
  );
}

// a lamp of this kind, as bright as today's lamps on a street of this size, times `level`
function shine(lamp, size, level) {
  const like = size < 2 ? LAMPS.deep : LAMPS.white,
    as = (what, k) => lamp[what].map((v) => (v * k * brightness(like[what])) / brightness(lamp[what]));
  return {
    level,
    light: as('light', level * SIZES[size].power),
    head: as('head', level),
    haze: [lamp.haze[0], lamp.haze[1] * level],
  };
}
export const MAIN = shine(LAMPS.deep, 0, 1); // on a flyover, which is always a main road
const HAND = { ...shine(LAMPS.white, 2, 1), haze: [0, 1], street: null }, // set by hand in area.json
  known = new WeakMap();
// What each lamp of a map is like, by its line in t.lamp: { street, level, light: colour times power, head, haze: [colour, thickness] }. One that is out has level 0
// and only its street. G: Ground
export function moods(map, G) {
  let all = known.get(map);
  if (all) return all;
  known.set(map, (all = new Map()));
  const lamps = map.tiles.flatMap((t) => t.lamp),
    of = streets(map),
    off = dead(lamps, G);
  for (const l of lamps) {
    const [x, z, , , , kind] = l;
    if (kind > 2) {
      all.set(l, HAND);
      continue;
    }
    const { street, size } = of(l),
      S = SIZES[size];
    if (off.has(l)) {
      all.set(l, { street, level: 0 });
      continue;
    }
    const own = (what) => roll(what, ...Array.from(street, (c) => c.codePointAt(0))),
      level = mix(...S.level, own(3)) * (1 + S.slow * slow(x, z)) * (spot(l, 4) < S.weak ? S.faint : 1),
      k = own(5),
      lamp =
        size === 0
          ? LAMPS.deep
          : size === 1
            ? Object.fromEntries(
                ['light', 'head', 'haze'].map((w) => [w, LAMPS.deep[w].map((v, i) => mix(v, LAMPS.pale[w][i], k))]),
              )
            : LAMPS[LANES.find((q) => k < q[1])[0]];
    all.set(l, { street, ...shine(lamp, size, level) });
  }
  return all;
}

// How bright the picture is: it follows the size of the street under the car, slowly. Another street counts only after some metres on it, so crossing a junction
// changes nothing.
export class Sight {
  constructor() {
    this.size = null;
    this.on = 0; // metres on a street of another size
    this.x = this.z = 0;
  }
  // now: how bright the picture is. size: of the street under the car. part: how bright this part of the city is. x, z: where the car is
  step(now, size, part, x, z, dt) {
    const metres = Math.hypot(x - this.x, z - this.z);
    this.x = x;
    this.z = z;
    if (this.size === null) return this.jump(size, part);
    this.on = Math.min(size ?? this.size, 2) === this.size ? 0 : this.on + metres;
    if (this.on > 25) {
      this.size = Math.min(size, 2);
      this.on = 0;
    }
    const to = SIZES[this.size].picture * part;
    return now + Math.max(-dt * 0.05, Math.min(dt * 0.05, to - now));
  }
  // the car was put somewhere else
  jump(size, part) {
    this.size = Math.min(size ?? 0, 2);
    this.on = 0;
    return SIZES[this.size].picture * part;
  }
}
