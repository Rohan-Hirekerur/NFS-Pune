// Flyovers to drive over and under ("flyovers" in area.json).
// Here is what they need from the map: the line and its heights, tarmac at the feet of the ramps, room between the two halves of the road, the lanes that leave
// the street and join it again, and the pieces that the model draws (tools/landmarks/parts/i.js). In the game the road up there is a Deck (src/game/deck.js).
// { name, ways, p, half, up, solid, piers, signs, board }
//   ways   numbers of the ways on the map that run over it, ramps included: they are no streets on the ground. Each one-way line of them becomes a lane.
//   p      the middle line from foot to foot, [[x, z], ...]; half: half its width
//   up     metres that the ramp climbs, at the first and at the last foot
//   solid  up to this height its ramps stand on earth between walls (5.7), more for one that is a dam with a short bridge in the middle
//   piers  metres along the line where its own pillars stand; without them it hangs on the pillars of the metro above, which come up through the deck
//   signs  letterings on its side, [[key in tools/landmarks/texts.json, metres along, side: 1 right or -1 left, size]]; board: the two lines over the way up
const STEP = 4, // metres between two points of the line
  RISE = 6.8, // the road up there above the ground
  SOLID = 5.7, // up to this height a ramp stands on earth between walls
  KERB = 0.6, // between its wall and the tarmac
  TWO = 3.4, // half the width that two lanes need
  EASE = 28, // metres in which a road gives way
  UNDER = 7.3, // from the road up there to the track of a metro above it
  WALL = 0.42, // how much of its width the wall at each side takes
  EVEN = 24, // metres in which a ramp goes over from the cross slope of the street to a level deck
  TAR = 4, // so many steps of a ramp have tarmac under them instead of a footpath, which would stick out of it: by then it is higher than a kerb
  LEAD = 32, // metres before a foot at which a lane leaves the street
  SHORT = 11; // metres: a shorter piece of street is not worth a junction of its own
const lerp = (a, b, k) => a + (b - a) * k,
  soft = (t) => {
    t = Math.max(0, Math.min(1, t));
    return t * t * (3 - 2 * t);
  },
  r2 = (v) => Math.round(v * 100) / 100;
// A line with everything that is asked of it: its length L, at(d): the point d metres along and the way it runs there, where(x, z): how far along and how far to the
// right a place lies, spot(d, o): the place o metres to the right of it. Beyond its ends the line goes on straight. Bridges use it too (river.mjs)
export function lineOf(p) {
  const s = [0];
  for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const L = s.at(-1),
    at = (d) => {
      let i = 1;
      while (i < s.length - 1 && s[i] < d) i++;
      const a = p[i - 1],
        b = p[i],
        k = (d - s[i - 1]) / (s[i] - s[i - 1]),
        l = s[i] - s[i - 1];
      return { q: [lerp(a[0], b[0], k), lerp(a[1], b[1], k)], t: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] };
    },
    where = (x, z) => {
      let m = { d: 1e9 };
      for (let i = 1; i < p.length; i++) {
        const a = p[i - 1],
          l = s[i] - s[i - 1],
          t = [(p[i][0] - a[0]) / l, (p[i][1] - a[1]) / l],
          v = (x - a[0]) * t[0] + (z - a[1]) * t[1],
          u = Math.max(i === 1 ? -1e9 : 0, Math.min(i === p.length - 1 ? 1e9 : l, v)),
          d = Math.hypot(x - a[0] - t[0] * u, z - a[1] - t[1] * u);
        if (d < m.d) m = { d, s: s[i - 1] + u, o: (z - a[1]) * t[0] - (x - a[0]) * t[1], t };
      }
      return m;
    },
    spot = (d, o) => {
      const { q, t } = at(d);
      return [q[0] - t[1] * o, q[1] + t[0] * o];
    };
  return { L, at, where, spot };
}
export function flyovers(list, ground) {
  return list.map((f) => {
    const { L, at, where, spot } = lineOf(f.p),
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
      // how much it climbs for each metre to the right: at its feet as much as the street
      tilt = top.map((_, i) => {
        const d = (L * i) / n,
          k = 1 - soft(Math.min(d, L - d) / EVEN);
        return k && (k * (ground(...spot(d, f.half)) - ground(...spot(d, -f.half)))) / (2 * f.half);
      }),
      solid = top.map((v, i) => v - flat[i] < (f.solid ?? SOLID)),
      first = solid.indexOf(false),
      last = solid.lastIndexOf(false),
      side = (i, o) => spot((L * i) / n, o),
      block = (a, b, o0 = -f.half, o1 = f.half) => [
        ...Array.from({ length: b - a + 1 }, (_, i) => side(a + i, o1)),
        ...Array.from({ length: b - a + 1 }, (_, i) => side(b - i, o0)),
      ],
      long = (a, b, o0, o1) => [spot(a, o1), spot(b, o1), spot(b, o0), spot(a, o0)],
      tar = (L * TAR) / n,
      inner = f.half - 0.35;
    return {
      ...f,
      L,
      at,
      where,
      spot,
      deck: { p: f.p.flat().map(r2), half: f.half, top: top.map(r2), tilt: tilt.map((v) => Math.round(v * 1e4) / 1e4) },
      ramps: [block(0, first), block(last, n)], // no street on the ground, no tree and no parked car here
      core: [block(TAR, first), block(last, n - TAR)], // the part that keeps tarmac away
      tar: [long(-4, tar + 1, -inner, inner), long(L - tar - 1, L + 4, -inner, inner)], // the street goes on under the first metres of a ramp
      sides: [-1, 1].flatMap((g) => {
        const [a, b] = [g * inner, g * (f.half + 0.7)].sort((x, y) => x - y);
        return [long(0.5, tar + 1, a, b), long(L - tar - 1, L - 0.5, a, b)];
      }), // only beside its walls there is a kerb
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
            ...(ids.some((k) => tilt[k]) ? { tilt: ids.map((k) => Math.round(tilt[k] * 1e4) / 1e4) } : {}),
            n: to - i, // pieces of the line that are its own
            solid: [first - i, last - i].map((k) => Math.max(0, Math.min(to - i, k))), // walls before the first and after the second
            piers: (f.piers ?? []).filter(mine).map((d) => r2(d - (L * i) / n)),
            arms: pillars
              .map(([x, z]) => ({ x, z, ...where(x, z) }))
              .filter((q) => q.d < 3 && mine(q.s) && q.s > (L * first) / n + 3 && q.s < (L * last) / n - 3)
              .map((q) => [q.x, q.z]),
            // the ones that come up through the road, on the ramps too
            posts: pillars
              .map(([x, z]) => ({ x, z, ...where(x, z) }))
              .filter((q) => q.d < 3 && mine(Math.max(0, Math.min(L - 0.01, q.s))) && q.s > -2 && q.s < L + 2)
              .map((q) => [q.x, q.z]),
            signs: (f.signs ?? [])
              .filter((q) => mine(q[1]))
              .map(([t, d, sd, size]) => [t, r2(d - (L * i) / n), sd, size]),
            ...(f.piers ? { own: 1 } : {}),
            ...(i ? {} : { foot: 1 }),
            ...(to < n ? {} : { end: 1 }),
            ...(f.board ? { board: f.board } : {}),
            ways: this.lanes?.map((l) => l.g) ?? [], // 1: a lane that runs along the line, -1: one that comes back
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
        const hw = Math.max(e.c[2] ? 2.6 : TWO, (off + e.hw[i] - from) / 2), // the houses give way (giveway.mjs)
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

// The lanes that lead over the flyovers, one for each one-way line on the map: { f, g, name, p, hw, room, from, to }. They keep left up there, and where the map
// lets them begin beside the ramp they leave the street LEAD metres before it instead.
//   g         1 along the line of the flyover, -1 against it
//   room      metres that a vehicle can be off the middle of the lane, to its left and to its right
//   from, to  where it leaves the street and joins it again: { node } of the street, or { e, i }: a street is to be cut at its point i
// pillars: those of the metro. stations: { x, z }, 120 m long; one that reaches over a foot needs a leg on the island there. Also gives each flyover `lanes`, `mouths` (tarmac from the street to the ramp) and `noses` (the island before the divider), both { p, hw }.
export function lanesOver(fly, { ways, nodes, edges, pillars = [], stations = [] }) {
  const out = [];
  for (const f of fly) {
    const own = ways.filter((w) => f.ways.includes(w.id)),
      rows = own
        .filter((w) => !own.some((q) => q.nodes.at(-1) === w.nodes[0]))
        .map((w) => {
          const l = [w];
          for (let q; (q = own.find((o) => o.nodes[0] === l.at(-1).nodes.at(-1)));) l.push(q);
          return { name: w.tags.name ?? '', a: w.nodes[0], b: l.at(-1).nodes.at(-1) };
        }),
      wide = f.half - WALL,
      two = rows.length > 1,
      // the pillars of the metro stand in the middle and take their share from both sides
      mid = two ? wide / 2 + 0.7 : 0,
      hw = two ? wide / 2 - 0.44 : wide,
      room = two ? [wide - mid - 0.95, mid - 2.7] : [wide - 0.95, wide - 0.95];
    f.lanes = [];
    f.mouths = [];
    f.noses = [];
    for (const { name, a, b } of rows) {
      const [qa, qb] = [a, b].map((n) => nodes.get(n)),
        [wa, wb] = [f.where(...qa), f.where(...qb)],
        g = wb.s > wa.s ? 1 : -1,
        o = -g * mid,
        // metres outside the foot at which the lane begins (last: 0) or ends (1)
        past = (q, last) => (g > 0 === !last ? -f.where(...q).s : f.where(...q).s - f.L),
        // the one-way street that the map joins it to there, and the point of it that is nearest: { e, i }
        street = (q, t) => {
          let m = { d: 15 };
          for (const e of edges)
            if (e.one)
              e.p.forEach((r, i) => {
                const d = Math.hypot(r[0] - q[0], r[1] - q[1]);
                if (d >= m.d) return;
                const [u, v] = [e.p[Math.max(0, i - 1)], e.p[Math.min(e.p.length - 1, i + 1)]];
                if (((v[0] - u[0]) * t[0] + (v[1] - u[1]) * t[1]) * g > 0.8 * Math.hypot(v[0] - u[0], v[1] - u[1]))
                  m = { d, e, i };
              });
          if (!m.e)
            throw new Error(`${f.name}: no one-way street at the foot of its ramp, x ${r2(q[0])}, z ${r2(q[1])}`);
          return m;
        },
        join = (q, t, last) => {
          let { e, i: i0 } = street(q, t);
          const own = e.p[i0],
            n0 = e.p.length - 1;
          if ((i0 === 0 || i0 === n0) && Math.abs(f.where(...own).o - o) < 1.5 && past(own, last) < 3)
            return { node: i0 ? e.b : e.a, q: own };
          for (let k = 0; k < 9 && e; k++) {
            const n = e.p.length - 1;
            let i = i0 ?? (last ? 0 : n);
            while (i >= 0 && i <= n && past(e.p[i], last) < LEAD) i += last ? 1 : -1;
            if (i < 0 || i > n) {
              const next = last ? e.b : e.a;
              e = edges.find((x) => x.one && (last ? x.a : x.b) === next && x.name === e.name);
              i0 = undefined;
              continue;
            }
            const len = (u, v) => {
              let l = 0;
              for (let k = u + 1; k <= v; k++) l += Math.hypot(e.p[k][0] - e.p[k - 1][0], e.p[k][1] - e.p[k - 1][1]);
              return l;
            };
            if (len(0, i) < SHORT) return { node: e.a, q: e.p[0] };
            if (len(i, n) < SHORT) return { node: e.b, q: e.p[n] };
            return { e, i, q: e.p[i] };
          }
          throw new Error(`${f.name}: the street before its ramp is too short for a lane`);
        },
        from = join(qa, wa.t, 0),
        to = join(qb, wb.t, 1),
        // from the street to the ramp, or back: evenly from one line to the other
        way = ({ q }, last) => {
          const far = past(q, last),
            was = f.where(...q).o,
            n = Math.max(1, Math.round(far / 4)),
            p = [q];
          for (let i = 1; i <= n && far > 1; i++) {
            const u = far * (1 - i / n);
            p.push(f.spot(g > 0 === !last ? -u : f.L + u, lerp(was, o, soft(i / n))));
          }
          return p;
        },
        up = way(from, 0),
        down = way(to, 1).reverse(),
        n = Math.round(f.L / 5),
        over = Array.from({ length: n - 1 }, (_, i) => f.spot((f.L * (g > 0 ? i + 1 : n - 1 - i)) / n, o));
      for (const p of [up, down]) if (p.length > 2) f.mouths.push({ p, hw: p.map(() => hw) });
      const lane = { f, g, name, p: [...up, ...over, ...down], hw, room, from, to };
      f.lanes.push(lane);
      out.push(lane);
    }
    if (!two) continue;
    for (const last of [0, 1]) {
      const at = (u) => f.spot(last ? f.L + u : -u, 0),
        far = pillars.map((q) => f.where(...q)).filter((w) => w.d < 3 || Math.abs(w.o) < 3).map((w) => (last ? w.s - f.L : -w.s)), // prettier-ignore
        roof = stations.some((q) => ((w) => Math.abs(w.o) < 3 && Math.abs(last ? w.s - f.L : -w.s) < 60)(f.where(q.x, q.z))), // prettier-ignore
        long = Math.max(roof ? 17 : 6, ...far.filter((u) => u < 20).map((u) => u + 2.6));
      f.noses.push({ p: [long, long - 2, 2, 0.8].map(at), hw: [0.5, 1.9, 1.9, 1.3] });
    }
  }
  return out;
}
// Puts the lanes into the streets as the game gets them. roads and graph: as in the map, and they are changed. edges: the streets they were made from.
// number: node of the street, or a text -> its number in the graph. line(p, step): evenly spaced points. name(text): its number among the names
export function addLanes(lanes, { edges, roads, graph, number, line, name }) {
  const cuts = new Map(),
    node = new Map(),
    dm = (p) => p.flat().map((v) => Math.round(v * 10) / 10);
  for (const l of lanes)
    for (const j of [l.from, l.to]) {
      if (j.node !== undefined) {
        node.set(j, number(j.node));
        continue;
      }
      const id = edges.indexOf(j.e),
        key = `${id}/${j.i}`;
      node.set(j, number(key));
      if (!cuts.has(id)) cuts.set(id, new Map());
      cuts.get(id).set(j.i, node.get(j));
    }
  for (const [id, at] of cuts) {
    const e = edges[id],
      k = graph.edges.findIndex((q) => q.id === id),
      whole = graph.edges[k];
    if (!whole) throw new Error(`A lane of a flyover needs ${e.name}, which has no traffic`);
    const marks = [...at].sort((a, b) => a[0] - b[0]),
      ends = [[0, whole.a], ...marks, [e.p.length - 1, whole.b]],
      parts = ends.slice(1).map(([i, b], m) => {
        const [from, a] = ends[m],
          p = e.p.slice(from, i + 1),
          hw = e.hw.slice(from, i + 1),
          road = { ...roads[id], w: r2(hw[hw.length >> 1]), p: dm(line(p, 9)) },
          no = m ? roads.push(road) - 1 : id;
        if (!m) roads[id] = road;
        return { ...whole, id: no, a, b, hw: r2(Math.min(...hw)), p: line(p, 6).flat().map(r2) };
      });
    graph.edges.splice(k, 1, ...parts);
    // a signal at its far end now belongs to the last piece
    const s = graph.sig[`${id}|1`];
    if (s) {
      delete graph.sig[`${id}|1`];
      graph.sig[`${parts.at(-1).id}|1`] = s;
    }
  }
  for (const l of lanes) {
    const n = name(l.name),
      id = roads.push({ n, c: 0, w: r2(l.hw), p: dm(l.p), up: 1 }) - 1;
    graph.edges.push({ id, a: node.get(l.from), b: node.get(l.to), one: l.one ?? 1, imp: l.imp ?? 0, hw: r2(l.hw), p: l.p.flat().map(r2), up: 1, room: l.room.map(r2), ...(l.slim ? { slim: 1 } : {}) }); // prettier-ignore
  }
}
