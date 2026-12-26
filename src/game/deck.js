// The road up on a flyover, above the streets of the map ("decks" in the map, made by tools/area/flyover.mjs). It runs along a line and has a height at every
// point of it. Whoever asks for the ground says how high they are: at the foot of a ramp both roads are level, so a car gets up there by driving, and under
// the bridge it stays below.
export const CLIMB = 1.5; // metres: a deck no higher than this above somebody is the road they are on. Where it is lower, walls stand beside it, so nobody gets under it
const LIP = 1; // metres that it reaches beyond its feet, so that the last of its square metres is not a wall. The street is drawn there, so its height counts
export const UP = 1e3; // asked from this height, the deck is the road
const O = { s: 0, o: 0, y: 0, tx: 1, tz: 0, lip: false, deck: null };
export class Deck {
  // p: its middle line, [x, z, x, z, ...]. half: half its width. top: its height at evenly spaced points. tilt: how much it climbs there for each metre to the right.
  // On a bridge also walk: metres of footpath on each side, and mid: half the divider, both a kerb higher than the road
  constructor({ p, half, top, tilt, n, walk = 0, mid = 0 }) {
    Object.assign(this, { half, top, tilt, n, walk, mid });
    this.segs = [];
    let s = 0;
    for (let i = 2; i < p.length; i += 2) {
      const dx = p[i] - p[i - 2],
        dz = p[i + 1] - p[i - 1],
        l = Math.hypot(dx, dz);
      this.segs.push({ x: p[i - 2], z: p[i - 1], tx: dx / l, tz: dz / l, l, s });
      s += l;
    }
    this.L = s;
    const at = (k, f) => f(...p.filter((_, i) => i % 2 === k)) + (f === Math.min ? -half - LIP : half + LIP);
    this.box = [at(0, Math.min), at(1, Math.min), at(0, Math.max), at(1, Math.max)];
  }
  // its height s metres along the line and o metres to the right of it
  height(s, o = 0) {
    const n = this.top.length - 1,
      f = Math.max(0, Math.min(n - 1e-6, (s / this.L) * n)),
      i = Math.floor(f),
      u = f - i;
    return (this.top[i] + this.tilt[i] * o) * (1 - u) + (this.top[i + 1] + this.tilt[i + 1] * o) * u;
  }
  // Where a point lies on it, or null beside it: s along, o to the right, y its height, tx and tz the way it runs, lip: just beyond its foot. The next question writes over the answer
  at(x, z) {
    const b = this.box;
    if (x < b[0] || z < b[1] || x > b[2] || z > b[3]) return null;
    let best = this.half;
    O.deck = null;
    this.segs.forEach((g, i) => {
      const v = (x - g.x) * g.tx + (z - g.z) * g.tz,
        u = Math.max(i ? 0 : -LIP, Math.min(g.l + (i < this.segs.length - 1 ? 0 : LIP), v)),
        o = (z - g.z) * g.tx - (x - g.x) * g.tz,
        out = v - u;
      if ((!i && v < -LIP) || (i === this.segs.length - 1 && v > g.l + LIP)) return;
      const d = Math.hypot(o, out);
      if (d >= best) return;
      best = d;
      O.deck = this;
      O.s = g.s + u;
      O.o = Math.sign(o) * d;
      O.tx = g.tx;
      O.tz = g.tz;
    });
    if (!O.deck) return null;
    O.y = this.height(O.s, O.o);
    O.lip = O.s < 0 || O.s > this.L;
    return O;
  }
  // as on the street: 2 the road, 1 a footpath
  surface(o) {
    const d = Math.abs(o);
    return d < this.mid || d > this.half - this.walk ? 1 : 2;
  }
  // how much the road climbs for each metre to the east and to the south
  slope({ s, o, tx, tz }, e = 3) {
    const a = (this.height(s + e, o) - this.height(s - e, o)) / (2 * e),
      c = this.height(s, 1) - this.height(s, 0);
    return { gx: a * tx - c * tz, gz: a * tz + c * tx };
  }
}
// The deck that somebody at height y is on, out of these, or null. Without a height: the street, whatever is above it
export function deckAt(decks, x, z, y) {
  if (y === undefined) return null;
  for (const d of decks) {
    const q = d.at(x, z);
    if (q && q.y <= y + CLIMB) return q;
  }
  return null;
}
