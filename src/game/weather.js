// The weather: how much it drizzles, where the wind carries the drops, and what keeps them off the street. No graphics here, src/render/rain.js draws it.
const FADE = 20, // seconds in which a drizzle comes and goes by itself
  QUICK = 1.5, // and when the player has just asked for it, or wants it gone
  SOON = [20, 45], // "now and then" begins to rain so many seconds after it was chosen, so that one sees what it does
  DRY = [180, 420],
  WET = [120, 270];
export const FALL = [3.4, 4, 4.7, 5.6]; // m/s: a drizzle has drops of several sizes, and the larger ones fall faster
export class Weather {
  constructor(chance = Math.random) {
    this.chance = chance;
    this.wish = 'off';
    this.rain = 0; // how much, 0 to 1
    this.falls = false; // where it is going
    this.left = Infinity; // seconds until that changes
    this.speed = QUICK;
    this.time = 0;
    this.wind = [0, 0];
    this.gone = [0, 0]; // how far the wind has carried the drops, in metres
    this.fallen = FALL.map(() => 0); // and how far each kind has fallen
  }
  _wait([a, b]) {
    return a + (b - a) * this.chance();
  }
  // dt: seconds that went by. step: the same, but 0 while the street stands still. wish: the choice of the player (DRIZZLE in choices.js)
  update(dt, step, wish) {
    if (wish !== this.wish) {
      const now = wish === 'on' || (wish === 'sometimes' && this.falls);
      this.wish = wish;
      this.falls = now;
      this.speed = QUICK;
      this.left = wish !== 'sometimes' ? Infinity : this._wait(now ? WET : SOON);
    }
    if ((this.left -= step) <= 0) {
      this.falls = !this.falls;
      this.speed = FADE;
      this.left = this._wait(this.falls ? WET : DRY);
    }
    const way = this.falls ? 1 : -1;
    this.rain = Math.max(0, Math.min(1, this.rain + (way * dt) / this.speed));
    if (!this.rain || !step) return this.rain;
    // a light breeze that turns and swells slowly, so the drops never fall like a pattern
    const t = (this.time += step),
      a = 0.6 + 0.5 * Math.sin(t * 0.043) + 0.25 * Math.sin(t * 0.171),
      v = 0.7 + 0.35 * Math.sin(t * 0.23) + 0.15 * Math.sin(t * 0.61);
    this.wind[0] = Math.cos(a) * v;
    this.wind[1] = Math.sin(a) * v;
    this.gone[0] += this.wind[0] * step;
    this.gone[1] += this.wind[1] * step;
    FALL.forEach((f, i) => (this.fallen[i] += f * step));
    return this.rain;
  }
}

// --- what it does not rain under: flyovers, the metro and its stations, each as straight pieces of a wide band
const TRACK = 4.3, // half the width of the metro
  HALL = [66, 11], // half the length and half the width of a station
  RISE = 9, // the track is at least so high above the street where the map does not say
  BENT = 0.4; // metres that a piece may leave its line
// p: [x, z, x, z, ...]. at(i): how high it is at its corner i. Gives pieces { x, z, tx, tz, l, half, top, end }, as few as possible
function band(p, half, at) {
  const out = [],
    n = p.length / 2,
    beside = (a, b, i) => {
      const dx = p[b * 2] - p[a * 2],
        dz = p[b * 2 + 1] - p[a * 2 + 1];
      return Math.abs((p[i * 2] - p[a * 2]) * dz - (p[i * 2 + 1] - p[a * 2 + 1]) * dx) / (Math.hypot(dx, dz) || 1);
    };
  for (let a = 0, b; a < n - 1; a = b) {
    b = a + 1;
    while (b + 1 < n && Array.from({ length: b - a }, (_, i) => beside(a, b + 1, a + 1 + i)).every((d) => d < BENT))
      b++;
    const dx = p[b * 2] - p[a * 2],
      dz = p[b * 2 + 1] - p[a * 2 + 1],
      l = Math.hypot(dx, dz);
    out.push({ x: p[a * 2], z: p[a * 2 + 1], tx: dx / l, tz: dz / l, l, half, top: at(a), end: at(b) });
  }
  return out;
}
// The roofs of one part of the city. json: its map
export function roofs({ decks = [], landmarks = [] }) {
  const out = [];
  for (const { p, half, top } of decks) {
    // the height is known at evenly spaced points, not at the corners
    const L = [0];
    for (let i = 2; i < p.length; i += 2) L.push(L.at(-1) + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]));
    const height = (s) => {
        const f = (s / L.at(-1)) * (top.length - 1),
          i = Math.min(top.length - 2, Math.floor(f));
        return top[i] + (top[i + 1] - top[i]) * (f - i);
      },
      fine = [],
      s = [];
    // pieces of 30 m at most, because a ramp climbs
    for (let i = 1; i < L.length; i++) {
      const m = Math.ceil((L[i] - L[i - 1]) / 30);
      for (let k = i > 1 ? 1 : 0; k <= m; k++) {
        const u = k / m;
        fine.push(p[i * 2 - 2] + (p[i * 2] - p[i * 2 - 2]) * u, p[i * 2 - 1] + (p[i * 2 + 1] - p[i * 2 - 1]) * u);
        s.push(L[i - 1] + (L[i] - L[i - 1]) * u);
      }
    }
    for (let i = 1; i < s.length; i++)
      out.push(...band(fine.slice(i * 2 - 2, i * 2 + 2), half, (k) => height(s[i - 1 + k])));
  }
  for (const l of landmarks) {
    if (l.k === 'metro') out.push(...band(l.p, TRACK, (i) => l.top?.[i] ?? l.y + RISE));
    else if (l.k === 'station') {
      const [a, b] = HALL,
        c = Math.cos(l.h) * a,
        s = Math.sin(l.h) * a;
      out.push(...band([l.x - c, l.z - s, l.x + c, l.z + s], b, () => l.top ?? l.y + RISE));
    }
  }
  return out;
}
export class Shelter {
  // ground: Town, whose parts come and go
  constructor(ground) {
    this.ground = ground;
    this.known = new Map(); // map -> its roofs
  }
  // The nearest roofs within `reach` metres of a point, `most` at the most
  near(x, z, reach, most) {
    const all = [];
    for (const { json } of this.ground.parts) {
      if (!this.known.has(json)) this.known.set(json, roofs(json));
      for (const r of this.known.get(json)) {
        const s = (x - r.x) * r.tx + (z - r.z) * r.tz,
          o = (z - r.z) * r.tx - (x - r.x) * r.tz,
          d = Math.hypot(Math.max(0, -s, s - r.l), Math.max(0, Math.abs(o) - r.half));
        if (d < reach) all.push({ r, d });
      }
    }
    if (this.known.size > this.ground.parts.length)
      for (const json of this.known.keys())
        if (!this.ground.parts.some((p) => p.json === json)) this.known.delete(json);
    return all
      .sort((a, b) => a.d - b.d)
      .slice(0, most)
      .map((q) => q.r);
  }
}
// Whether a point lies under one of these roofs
export const under = (list, x, y, z) =>
  list.some((r) => {
    const s = (x - r.x) * r.tx + (z - r.z) * r.tz,
      o = (z - r.z) * r.tx - (x - r.x) * r.tz;
    return s >= 0 && s <= r.l && Math.abs(o) < r.half && y < r.top + ((r.end - r.top) * s) / r.l - 0.6;
  });
