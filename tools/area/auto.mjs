// What the map data can tell by itself about an area that nobody has worked on yet: names, small bridges, the metro, public places, start places.
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]),
  clean = (t) => (t ?? '').replace(/\s+/g, ' ').trim(),
  MR = /[ऀ-ॿ]/;
export const ROADLIKE = /^(trunk|primary|secondary|tertiary|residential|unclassified|living_street|service)(_link)?$/;
// Marathi and English name of anything on the map. Marathi is '' if the map does not have it.
export const naming = (g) => {
  const mr = [g['name:mr'], g.name, g['name:hi']].map(clean).find((t) => MR.test(t)) ?? '',
    en = [g['name:en'], g.name, g['official_name:en'], g.alt_name].map(clean).find((t) => t && !MR.test(t)) ?? '';
  return [mr, en];
};
// "Lane 3" needs no translator
const digits = (n) => String(n).replace(/\d/g, (d) => '०१२३४५६७८९'[d]),
  counted = (n) => {
    const m = /^(?:lane|galli)\s*(?:number|no\.?|#)?\s*(\d+)$/i.exec(n);
    return m ? `गल्ली क्र. ${digits(m[1])}` : '';
  };
export function roadNames(ways) {
  const m = new Map();
  for (const { tags: g } of ways) {
    if (!ROADLIKE.test(g.highway) || !g.name) continue;
    const [mr, en] = naming(g),
      o = m.get(g.name);
    m.set(g.name, [o?.[0] || mr || counted(g.name), o?.[1] || en || g.name]);
  }
  return m;
}

// Bridges: most are just a street crossing a stream, and can lie flat like any other street. One that crosses another road or a railway is a real flyover, with everything joined to it.
const cross = (a, b, c, d) => {
  const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
};
export function bridges(ways, pts) {
  const up = (g) => ROADLIKE.test(g.highway) && ((g.bridge && g.bridge !== 'no') || Number(g.layer) > 0),
    B = ways.filter((w) => up(w.tags)),
    group = new Map(B.map((w) => [w, w])),
    root = (w) => (group.get(w) === w ? w : root(group.get(w)));
  for (const a of B)
    for (const b of B) if (a !== b && a.nodes.some((n) => b.nodes.includes(n))) group.set(root(a), root(b));
  const over = new Map(),
    box = (p) => [
      Math.min(...p.map((q) => q[0])),
      Math.min(...p.map((q) => q[1])),
      Math.max(...p.map((q) => q[0])),
      Math.max(...p.map((q) => q[1])),
    ],
    low = ways
      .filter(
        (w) =>
          (ROADLIKE.test(w.tags.highway) || /^(rail|subway|light_rail)$/.test(w.tags.railway ?? '')) && !B.includes(w),
      )
      .map((w) => {
        const p = pts(w);
        return { w, p, b: box(p) };
      })
      .filter((q) => q.p.length > 1);
  for (const w of B) {
    const p = pts(w),
      b = box(p);
    for (const l of low) {
      if (
        l.b[0] > b[2] ||
        l.b[2] < b[0] ||
        l.b[1] > b[3] ||
        l.b[3] < b[1] ||
        Number(l.w.tags.layer) > Number(w.tags.layer ?? 1) ||
        l.w.nodes.some((n) => w.nodes.includes(n))
      )
        continue;
      if (p.some((q, i) => i && l.p.some((r, j) => j && cross(p[i - 1], q, l.p[j - 1], r)))) over.set(root(w), l.w);
    }
  }
  return {
    flat: new Set(B.filter((w) => !over.has(root(w))).map((w) => w.id)),
    high: B.filter((w) => over.has(root(w))).map((w) => ({ w, over: over.get(root(w)) })),
  };
}

// Dividers: the line halfway between two one-way roads that run side by side in opposite directions. Each half gives up a little width where the gap is small.
export function dividers({ edges, tangent, segNear, dist, metro }) {
  const ones = edges.filter((e) => e.one && e.c[2] < 3),
    mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
    closest = (p, x, z) => {
      let m = { d: 1e9 };
      for (let i = 1; i < p.length; i++) {
        const s = segNear(x, z, p[i - 1], p[i]);
        if (s.d < m.d)
          m = {
            d: s.d,
            i,
            q: [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * s.t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * s.t],
          };
      }
      return m;
    },
    rows = [];
  for (const e of ones)
    rows.push([
      e,
      e.p.map((a, i) => {
        const [tx, tz] = tangent(e.p, i);
        let best = null;
        for (const o of ones) {
          if (o === e) continue;
          const c = closest(o.p, ...a);
          if (c.d > 26 || c.d < 6.4 || (best && c.d > best.d)) continue;
          const [ux, uz] = tangent(o.p, c.i),
            side = (c.q[0] - a[0]) * tz - (c.q[1] - a[1]) * tx;
          if (tx * ux + tz * uz > -0.85 || side > 0 || Math.abs((c.q[0] - a[0]) * tx + (c.q[1] - a[1]) * tz) > 1.5)
            continue;
          best = { d: c.d, o, m: mid(a, c.q), t: [tx, tz] };
        }
        if (best) best.rail = metro.some((l) => closest(l, ...best.m).d < 2.5);
        return best;
      }),
    ]); // traffic keeps left, so the other half is always on the right
  for (const [e, r] of rows)
    r.forEach((b, i) => {
      if (b) e.hw[i] = Math.min(e.hw[i], b.d / 2 - (b.rail ? 1.35 : 0.4));
    });
  const out = [],
    used = [];
  for (const [e, r] of rows) {
    let run = [];
    const mine = [],
      end = () => {
        if (run.length > 2)
          out.push({
            p: run.map((q) => q.m),
            hw: run.map((q, k) => Math.min(q.w, 0.4 + Math.min(k, run.length - 1 - k) * 1.2)),
          });
        run = [];
      };
    r.forEach((b, i) => {
      if (!b || used.some((u) => dist(u, b.m) < 4)) return end();
      const lat = (q) => Math.abs((q[0] - b.m[0]) * b.t[1] - (q[1] - b.m[1]) * b.t[0]),
        open = edges.some((x) => {
          if (
            x === e ||
            x === b.o ||
            (x.one && x.c[2] < 3 && x.name === e.name && x.len > 40 && closest(x.p, ...b.m).d > b.d / 2 - 0.8)
          )
            return false;
          const c = closest(x.p, ...b.m);
          return c.d < x.hw[c.i] + 3.5 && lat(c.q) < b.d / 2 - 0.8;
        });
      if (open) return end();
      const w = Math.max(b.rail ? 1.3 : 0.35, Math.min(3, b.d / 2 - e.hw[i] - 0.05));
      run.push({ m: b.m, w });
      mine.push(b.m);
    });
    end();
    used.push(...mine);
  }
  return out;
}

// How high the track lies, for each point of a line: over the highest ground nearby, level through the stations, and never steeper than a train can climb.
// halts: [[metres along the line], ...]. Real stations hang their hall under the track, so they need the most room.
// pins: [number of a point, height]: where the track of an older part of the city goes on, which stays as it is
export const RAIL = { track: 12.5, station: 14.5, half: 66, slope: 0.035 };
export function profile(line, halts, ground, pins = []) {
  const { track, station, half, slope } = RAIL,
    s = [0];
  for (let i = 1; i < line.length; i++) s.push(s[i - 1] + dist(line[i], line[i - 1]));
  // the highest ground under the full width of the track, or of a station, half a step before and after
  const top = line.map((p, i) => {
      const a = line[Math.max(0, i - 1)],
        b = line[Math.min(line.length - 1, i + 1)],
        l = dist(a, b) || 1,
        [tx, tz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      let g = -Infinity;
      for (const u of [-8, 0, 8])
        for (const w of [-11, -5, 0, 5, 11]) g = Math.max(g, ground(p[0] + tx * u - tz * w, p[1] + tz * u + tx * w));
      return g;
    }),
    need = top.map((g) => g + track),
    // every point the building stands over
    level = halts.map((h) => s.flatMap((d, i) => (Math.abs(d - h) < half + 7 ? [i] : [])));
  for (const l of level) for (const i of l) need[i] = Math.max(need[i], top[i] + station);
  for (const [i, v] of pins) need[i] = v;
  let h = need;
  for (let n = 0; n < 20; n++) {
    h = need.map((_, i) => need.reduce((m, v, j) => Math.max(m, v - slope * Math.abs(s[i] - s[j])), -Infinity));
    let same = true;
    for (const l of level) {
      const m = Math.max(...l.map((i) => h[i]));
      for (const i of l) {
        if (m - h[i] > 0.01) same = false;
        need[i] = m;
      }
    }
    if (same) break;
  }
  // no sharp edges where a slope begins, but a station stays level
  const flat = new Set(level.flat());
  const out = h.map((v, i) =>
    flat.has(i) ? v : [0.12, 0.23, 0.3, 0.23, 0.12].reduce((t, w, k) => t + w * (h[i + k - 2] ?? v), 0),
  );
  // the last bit goes over to the height that is there already
  for (const [i, v] of pins) {
    const by = v - out[i];
    out.forEach(
      (q, j) => (out[j] = q + by * Math.max(0, 1 - Math.abs(s[j] - s[i]) / Math.max(60, Math.abs(by) / slope))),
    );
  }
  return out;
}
// The metro: the line in the middle of its two tracks, cut into pieces as the model wants them, and its stations.
// old: the tracks of older parts of the city, { lines, ends: [[x, z, height]], stations }. The new ones begin where they end
export function metro(ways, nodesT, nodes, pts, inScene, ground, old = { lines: [], ends: [], stations: [] }) {
  const T = ways
    .filter(
      (w) =>
        /^(subway|light_rail|monorail)$/.test(w.tags.railway ?? '') &&
        (w.tags.bridge || Number(w.tags.layer) > 0) &&
        !w.tags.service &&
        w.nodes.length > 1,
    )
    .map((w) => ({ n: [...w.nodes] })); // yards and sidings are "service"
  for (let again = true; again;) {
    again = false;
    for (const a of T) {
      const b = T.find((q) => q !== a && (q.n[0] === a.n.at(-1) || q.n.at(-1) === a.n.at(-1)));
      if (!b) continue;
      if (b.n.at(-1) === a.n.at(-1)) b.n.reverse();
      a.n.push(...b.n.slice(1));
      T.splice(T.indexOf(b), 1);
      again = true;
      break;
    }
  }
  const near = (p, x, z) => {
    let m = [1e9];
    for (let i = 1; i < p.length; i++) {
      const [a, b] = [p[i - 1], p[i]],
        dx = b[0] - a[0],
        dz = b[1] - a[1],
        t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))),
        q = [a[0] + dx * t, a[1] + dz * t],
        d = Math.hypot(q[0] - x, q[1] - z);
      if (d < m[0]) m = [d, q];
    }
    return m;
  };
  const L = T.map((t) => t.n.map((n) => nodes.get(n)).filter(Boolean))
      .map((p) => ({ p, len: p.slice(1).reduce((s, q, i) => s + dist(q, p[i]), 0) }))
      .filter((l) => l.len > 120)
      .sort((a, b) => b.len - a.len),
    mid = [],
    sites = [],
    R = (v) => Math.round(v * 10) / 10;
  for (const l of L) {
    const out = [];
    let run = [];
    for (let s = 0; s < l.len; s += 13.5) {
      let k = s,
        i = 1;
      while (i < l.p.length - 1 && k > dist(l.p[i], l.p[i - 1])) ((k -= dist(l.p[i], l.p[i - 1])), i++);
      const t = Math.min(1, k / (dist(l.p[i], l.p[i - 1]) || 1)),
        q = [l.p[i - 1][0] + (l.p[i][0] - l.p[i - 1][0]) * t, l.p[i - 1][1] + (l.p[i][1] - l.p[i - 1][1]) * t],
        pair = L.filter((o) => o !== l)
          .map((o) => near(o.p, ...q))
          .filter((m) => m[0] < 16)
          .sort((a, b) => a[0] - b[0])[0],
        c = pair ? [(q[0] + pair[1][0]) / 2, (q[1] + pair[1][1]) / 2] : q;
      if ([...mid, ...old.lines].some((m) => near(m, ...c)[0] < 9) || !inScene(...c)) {
        if (run.length > 2) out.push(run);
        run = [];
      } else run.push(c);
    }
    if (run.length > 2) out.push(run);
    mid.push(...out);
  }
  const pins = new Map(mid.map((m) => [m, []]));
  for (const [x, z, top] of old.ends) {
    let best = null;
    for (const m of mid)
      for (const last of [false, true]) {
        const d = dist(last ? m.at(-1) : m[0], [x, z]);
        if (d < (best?.d ?? 60)) best = { d, m, last };
      }
    if (!best) continue;
    const { m, last } = best;
    if (best.d < 5) last ? m.pop() : m.shift();
    last ? m.push([x, z]) : m.unshift([x, z]);
    pins.get(m).push([last, top]);
  }
  const all = nodesT
      .filter(
        (e) =>
          e.tags.railway === 'station' &&
          (e.tags.station === 'subway' ||
            e.tags.subway === 'yes' ||
            /metro/i.test(`${e.tags.network} ${e.tags.operator} ${e.tags.name}`)),
      )
      .map((e) => {
        const q = nodes.get(e.id),
          m = mid.map((l) => [near(l, ...q), l]).sort((a, b) => a[0][0] - b[0][0])[0];
        if (!m || m[0][0] > 60) return null;
        const c = m[0][1],
          i = m[1].reduce((b, v, j) => (dist(v, c) < dist(m[1][b], c) ? j : b), 0),
          a = m[1][Math.max(0, i - 2)],
          b = m[1][Math.min(m[1].length - 1, i + 2)],
          [mr, en] = naming(e.tags);
        return {
          line: m[1],
          k: 'station',
          x: R(c[0]),
          z: R(c[1]),
          h: Math.round(Math.atan2(b[1] - a[1], b[0] - a[0]) * 1000) / 1000,
          n: mr || en,
          en,
          auto: 1,
        };
      })
      .filter((s) => s && inScene(s.x, s.z) && !old.stations.some((q) => dist(q, [s.x, s.z]) < 90)),
    // the two platforms of one station are two points on the map
    stations = all.filter((s, i) => all.findIndex((q) => dist([q.x, q.z], [s.x, s.z]) < 90) === i);
  for (const m of mid) {
    const run = m.reduce((s, q, i) => [...s, i ? s[i - 1] + dist(q, m[i - 1]) : 0], []),
      own = stations.filter((s) => s.line === m),
      halts = own.map((s) => run[m.reduce((b, q, i) => (dist(q, [s.x, s.z]) < dist(m[b], [s.x, s.z]) ? i : b), 0)]),
      top = profile(
        m,
        halts,
        ground,
        pins.get(m).map(([last, v]) => [last ? m.length - 1 : 0, v]),
      );
    own.forEach((s, i) => (s.top = R(top[run.indexOf(halts[i])])));
    for (let i = 0; i + 1 < m.length; i += 8) {
      const p = m.slice(i, i + 9);
      if (p.length < 2) continue;
      const c = p[p.length >> 1],
        a = p[0],
        b = p.at(-1);
      sites.push({
        k: 'metro',
        x: R(c[0]),
        z: R(c[1]),
        h: Math.round(Math.atan2(b[1] - a[1], b[0] - a[0]) * 1000) / 1000,
        p: p.flat().map(R),
        top: top.slice(i, i + 9).map((v) => Math.round(v * 100) / 100),
        pier: p.filter((_, j) => j % 2 && (i + j) * 1 >= 0).map((q) => q.map(R)),
        auto: 1,
      });
    }
  }
  for (const s of all) delete s.line;
  return { sites: [...sites, ...stations], stations: all };
}

// Public places that may carry their real name on a board. Private businesses never do. [test, colour of the board (see naav in tools/landmarks/parts/f.js), importance]
const CIVIC = [
  [(g) => g.amenity === 'police', 2, 7],
  [(g) => g.amenity === 'post_office', 4, 6],
  [(g) => /^(theatre|arts_centre|planetarium)$/.test(g.amenity ?? '') || g.tourism === 'museum', 1, 9],
  [(g) => /^(college|university)$/.test(g.amenity ?? ''), 1, 8],
  [(g) => g.amenity === 'library', 1, 6],
  [(g) => /^(park|garden|stadium)$/.test(g.leisure ?? ''), 3, 6],
  [(g) => g.amenity === 'place_of_worship' && g.religion !== undefined, 1, 5],
  [
    (g) => /^(townhall|courthouse|fire_station|public_building)$/.test(g.amenity ?? '') || g.office === 'government',
    0,
    7,
  ],
  [(g) => g.amenity === 'marketplace', 0, 6],
  [(g) => g.amenity === 'school', 1, 3],
];
export function publicPlaces(list, max = 16) {
  const out = [];
  for (const { tags: g, at } of list) {
    const c = CIVIC.find(([f]) => f(g));
    if (!c) continue;
    const [mr, en] = naming(g);
    if (!en && !mr) continue;
    out.push({
      mr,
      en: en.toUpperCase(),
      x: Math.round(at[0]),
      z: Math.round(at[1]),
      c: c[1],
      rank: c[2] + (g.wikidata || g.wikipedia ? 4 : 0) + (mr ? 3 : 0),
    });
  }
  const keep = [];
  for (const p of out.sort((a, b) => b.rank - a.rank))
    if (
      p.mr &&
      p.mr.length < 40 &&
      keep.length < max &&
      !keep.some((q) => q.mr === p.mr || Math.hypot(q.x - p.x, q.z - p.z) < 60)
    )
      keep.push(p);
  return { keep: keep.map(({ rank, ...p }) => p), unnamed: out.filter((p) => !p.mr) };
}

// Up to nine places to start from: in the left lane of the bigger roads, well apart, named after what is close by
export function startPlaces({ edges, ok, named, title, tangent }) {
  const C = [];
  for (const e of edges) {
    if (e.c[2] > 2) continue;
    for (let i = 4; i < e.p.length - 6; i++) {
      const t = tangent(e.p, i);
      if (tangent(e.p, i + 5)[0] * t[0] + tangent(e.p, i + 5)[1] * t[1] < 0.985) continue;
      for (const s of e.one ? [1] : [1, -1]) {
        const [tx, tz] = [t[0] * s, t[1] * s],
          o = e.hw[i] * 0.42,
          x = e.p[i][0] + tz * o,
          z = e.p[i][1] - tx * o;
        if (ok(e, x, z, tx, tz)) C.push({ x, z, tx, tz, imp: e.c[2], road: e.name });
      }
    }
  }
  const out = [],
    used = new Set();
  while (out.length < 9 && C.length) {
    let best = null;
    for (const c of C) {
      const d = out.length
        ? Math.min(...out.map((o) => Math.hypot(o.x - c.x, o.z - c.z)))
        : 400 - Math.hypot(c.x - title.x, c.z - title.z);
      if (out.length && d < 170) continue;
      const n = named
          .filter((q) => !used.has(q.en) && Math.hypot(q.x - c.x, q.z - c.z) < q.r)
          .sort((a, b) => b.w - a.w || Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0],
        road = !used.has(c.road) && c.road;
      if (!n && !road) continue;
      const v = Math.min(d, 420) - c.imp * 110 + (n ? 60 + n.w * 12 : 0);
      if (!best || v > best.v) best = { ...c, v, n, road };
    }
    if (!best) break;
    const { n } = best;
    used.add(n ? n.en : best.road);
    out.push({
      id: `p${out.length + 1}`,
      mr: n?.mr ?? '',
      en: n?.en ?? best.road,
      line: best.road ? (n ? `On ${best.road}` : 'A stretch of open road') : 'A quiet lane',
      x: Math.round(best.x * 10) / 10,
      z: Math.round(best.z * 10) / 10,
      h: Math.round(Math.atan2(best.tz, best.tx) * 1000) / 1000,
      road: n ? undefined : best.road,
    });
  }
  return out;
}
