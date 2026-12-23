// Flyovers to look at and to drive under ("flyovers" in area.json). Nobody can drive up yet: a barricade stands at the foot of each ramp.
// Here is what they need from the map: the line and its heights, room between the two halves of the road, and the pieces that the model draws (tools/landmarks/parts/i.js).
// { name, ways, p, half, up, piers, on, signs, why }
//   ways   numbers of the ways on the map that run over it, ramps included: they are no streets
//   p      the middle line from foot to foot, [[x, z], ...]; half: half its width
//   up     metres that the ramp climbs, at the first and at the last foot
//   piers  metres along the line where its own pillars stand; without them it hangs on the pillars of the metro above
//   signs  letterings on its side, [[key in tools/landmarks/texts.json, metres along, side: 1 right or -1 left, size]]; why: the two lines on the boards at its feet
const STEP = 4, // metres between two points of the line
  RISE = 6.8, // the road up there above the ground
  SOLID = 5.7, // up to this height a ramp stands on earth between walls
  KERB = 0.6, // between its wall and the tarmac
  EASE = 28, // metres in which a road gives way
  UNDER = 7.3; // from the road up there to the track of a metro above it
const lerp = (a, b, k) => a + (b - a) * k,
  soft = (t) => {
    t = Math.max(0, Math.min(1, t));
    return t * t * (3 - 2 * t);
  },
  r2 = (v) => Math.round(v * 100) / 100;
export function flyovers(list, ground) {
  return list.map((f) => {
    const s = [0];
    for (let i = 1; i < f.p.length; i++)
      s.push(s[i - 1] + Math.hypot(f.p[i][0] - f.p[i - 1][0], f.p[i][1] - f.p[i - 1][1]));
    const L = s.at(-1),
      at = (d) => {
        let i = 1;
        while (i < s.length - 1 && s[i] < d) i++;
        const a = f.p[i - 1],
          b = f.p[i],
          k = (d - s[i - 1]) / (s[i] - s[i - 1]),
          l = s[i] - s[i - 1];
        return { q: [lerp(a[0], b[0], k), lerp(a[1], b[1], k)], t: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] };
      },
      // metres along the line and to its right; beyond the feet the line goes on straight
      where = (x, z) => {
        let m = { d: 1e9 };
        for (let i = 1; i < f.p.length; i++) {
          const a = f.p[i - 1],
            l = s[i] - s[i - 1],
            t = [(f.p[i][0] - a[0]) / l, (f.p[i][1] - a[1]) / l],
            v = (x - a[0]) * t[0] + (z - a[1]) * t[1],
            u = Math.max(i === 1 ? -1e9 : 0, Math.min(i === f.p.length - 1 ? 1e9 : l, v)),
            d = Math.hypot(x - a[0] - t[0] * u, z - a[1] - t[1] * u);
          if (d < m.d) m = { d, s: s[i - 1] + u, o: (z - a[1]) * t[0] - (x - a[0]) * t[1], t };
        }
        return m;
      },
      n = Math.round(L / STEP),
      flat = Array.from({ length: n + 1 }, (_, i) => ground(...at((L * i) / n).q)),
      // the ground without its small bumps
      base = flat.map((v, i) => {
        const k = Math.min(8, i, n - i),
          l = flat.slice(i - k, i + k + 1);
        return Math.max(v, l.reduce((a, b) => a + b, 0) / l.length);
      }),
      rise = (d) => RISE * Math.min(soft(d / f.up[0]), soft((L - d) / f.up[1])),
      top = base.map((v, i) => v + rise((L * i) / n)),
      solid = top.map((v, i) => v - flat[i] < SOLID),
      first = solid.indexOf(false),
      last = solid.lastIndexOf(false),
      side = (i, o) => {
        const { q, t } = at((L * i) / n);
        return [q[0] - t[1] * o, q[1] + t[0] * o];
      },
      block = (a, b) => [
        ...Array.from({ length: b - a + 1 }, (_, i) => side(a + i, f.half)),
        ...Array.from({ length: b - a + 1 }, (_, i) => side(b - i, -f.half)),
      ];
    return {
      ...f,
      L,
      at,
      where,
      ramps: [block(0, first), block(last, n)], // no street, no tree and no car here
      walls: [(L * first) / n, (L * last) / n],
      height: (d) => {
        const i = Math.max(0, Math.min(n - 1, Math.floor((d / L) * n)));
        return lerp(top[i], top[i + 1], Math.max(0, Math.min(1, (d / L) * n - i)));
      },
      // pillars: those of the metro, once they have found their place
      pieces(pillars = []) {
        const out = [],
          SIZE = 24;
        for (let i = 0; i < n; i += SIZE) {
          const to = Math.min(n, i + SIZE),
            ids = Array.from({ length: Math.min(n, to + 1) - i + 1 }, (_, k) => i + k), // one point more, so that no crack shows in a bend
            c = at((L * (i + to)) / 2 / n),
            mine = (d) => d >= (L * i) / n && d < (L * to) / n;
          out.push({
            k: 'flyover',
            x: r2(c.q[0]),
            z: r2(c.q[1]),
            h: r2(Math.atan2(c.t[1], c.t[0])),
            half: f.half,
            p: ids.flatMap((k) => side(k, 0).map(r2)),
            top: ids.map((k) => r2(top[k])),
            n: to - i, // pieces of the line that are its own
            solid: [first - i, last - i].map((k) => Math.max(0, Math.min(to - i, k))), // walls before the first and after the second
            piers: (f.piers ?? []).filter(mine).map((d) => r2(d - (L * i) / n)),
            arms: pillars
              .map(([x, z]) => ({ x, z, ...where(x, z) }))
              .filter((q) => q.d < 3 && mine(q.s) && q.s > (L * first) / n + 3 && q.s < (L * last) / n - 3)
              .map((q) => [q.x, q.z]),
            signs: (f.signs ?? [])
              .filter((q) => mine(q[1]))
              .map(([t, d, sd, size]) => [t, r2(d - (L * i) / n), sd, size]),
            ...(f.piers ? { own: 1 } : {}),
            ...(i ? {} : { foot: 1 }),
            ...(to < n ? {} : { end: 1 }),
            ...(f.why ? { why: f.why } : {}),
          });
        }
        return out;
      },
    };
  });
}
// The ground as the metro sees it: it has to clear a flyover below it
export const groundUnder = (fly, ground, track) =>
  fly.length
    ? (x, z) =>
        fly.reduce(
          (g, f) => {
            const w = f.where(x, z);
            return w.d < f.half && w.s > 0 && w.s < f.L ? Math.max(g, f.height(w.s) + UNDER - track) : g;
          },
          ground(x, z),
        )
    : ground;
// Roads beside a flyover move outwards and get narrower: next to the ramps, and next to its own pillars. Lanes that end on such a road follow it.
export function makeRoom(fly, edges) {
  const moved = new Map();
  for (const f of fly)
    for (const e of edges) {
      const was = e.p.map((q) => [...q]);
      e.p.forEach((q, i) => {
        const w = f.where(...q),
          a = was[Math.max(0, i - 1)],
          b = was[Math.min(was.length - 1, i + 1)],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
          along = Math.abs(((b[0] - a[0]) * w.t[0] + (b[1] - a[1]) * w.t[1]) / l),
          off = Math.abs(w.o),
          far = f.piers // metres to where it needs the room
            ? Math.max(-w.s, w.s - f.L)
            : Math.min(Math.max(-w.s, w.s - f.walls[0]), Math.max(f.walls[1] - w.s, w.s - f.L)),
          k = soft(1 - Math.max(0, far) / EASE),
          from = f.half + KERB;
        if (!k || along < 0.9 || off < 1 || off - e.hw[i] > from || off > from + 9) return;
        const hw = Math.max(2.6, (off + e.hw[i] - from) / 2),
          by = (lerp(off, from + hw, k) - off) * Math.sign(w.o);
        e.p[i] = [q[0] - w.t[1] * by, q[1] + w.t[0] * by];
        e.hw[i] = lerp(e.hw[i], hw, k); // not e.room: that says what the houses leave
        if (!i) moved.set(e.a, e.p[i]);
        if (i === e.p.length - 1) moved.set(e.b, e.p[i]);
      });
    }
  for (const e of moved.size ? edges : []) {
    if (moved.has(e.a)) e.p[0] = [...moved.get(e.a)];
    if (moved.has(e.b)) e.p[e.p.length - 1] = [...moved.get(e.b)];
  }
}
