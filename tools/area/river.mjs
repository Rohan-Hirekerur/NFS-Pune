// The river: one for the whole city, because it runs through several parts of it ("areas/river.json"). Every map cuts the same bed into its ground, so the parts still fit
// together at their seams, and each draws the water and the bank wall that lie in its own piece. The outline of the water comes from the map: node tools/area/river.mjs <osm file>
// { mr, en, level, water, bridges, dips, bends }
//   level    the water at two places, [[x, z, height], [x, z, height]]: it falls evenly from one to the other
//   water    its outlines, [[[x, z], ...], ...]
//   bridges  roads over it: like "flyovers" in area.json, and besides
//              by       the part of the city that builds it. All others only leave room for it
//              id       also the look that its model has (PUL in tools/landmarks/parts/o.js)
//              over     how high the road runs between its feet: [[metres along, height], ...]. Without it, straight from foot to foot
//              camber   metres that the middle is higher than that
//              piers    metres along where its pillars stand; between those of a stone bridge there is an arch
//              walk     metres of footpath on each side, its parapet included. mid: half the divider, which is no higher than a kerb
//              street   its name as a street, when the map has another one for its first piece ("names" in area.json, by this name)
//              slim     for two-wheelers: the traffic sends nothing larger over it, but nobody stops the player
//   dips     streets that go down to pass under a bridge: { way: its number on the map, p: line, half, y: height at its deepest, under: [x, z], flat: metres to each side of that place in which it stays down there }
//   bends    streets that move aside to go under an arch: { street: its name on the map, from: [x, z], to: [x, z], by: [x, z], flat: metres, aside: how far from the straight line it is looked for, if there are two of that name }. Between the two places it goes over softly, and is
//            moved by all of it `flat` metres to each side of the middle. An area with "late" in its area.json does that at the very end, so that nothing else changes its place there
import fs from 'node:fs';
import ClipperLib from 'clipper-lib';
import { ROOT, toXZ } from './world.mjs';
import { lineOf } from './flyover.mjs';
import { waterLevel } from '../../src/world/city/grid.js';
const FILE = new URL('areas/river.json', ROOT),
  DEEP = 1.4, // metres of water in the middle
  SLOPE = 0.6, // metres that the bank climbs for each metre away from the water
  UNDER = 1.9, // from the road on a bridge to the ground right below it
  FREE = 12, // metres behind a foot in which the ground stays as it is, so that the street arrives level
  BESIDE = 4, // metres beside a bridge where the ground still goes down with it
  FAR = 40, // metres from the water in which the river has a say
  STEEP = 0.45, // metres that the ground climbs for each metre beside a dip
  STEP = 4, // metres between two points of a deck, as on a flyover
  EVEN = 16, // metres in which a deck goes over from the cross slope of the street to a level one
  PIECE = 56, // metres of a bridge that are one model, at most
  ASIDE = 25, // metres from the straight line of a bend in which its street is looked for
  ROOM = 2.4; // metres of air below a deck from which on somebody can get under it
export const WALL = 12; // metres from the water to the wall on the bank
const lerp = (a, b, k) => a + (b - a) * k,
  soft = (t) => {
    t = Math.max(0, Math.min(1, t));
    return t * t * (3 - 2 * t);
  },
  r2 = (v) => Math.round(v * 100) / 100;
// how much a street climbs, so many metres after its deepest point: slowly at first, then 8 in 100
const climb = (d) => (d < 10 ? d * d * 0.004 : 0.4 + (d - 10) * 0.08);
// nearest point of a line: d metres away, s metres along
const nearest = (p, x, z) => {
  let m = { d: 1e9, s: 0 },
    s = 0;
  for (let i = 1; i < p.length; i++) {
    const [ax, az] = p[i - 1],
      dx = p[i][0] - ax,
      dz = p[i][1] - az,
      l = Math.hypot(dx, dz) || 1,
      t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (l * l))),
      d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < m.d) m = { d, s: s + l * t };
    s += l;
  }
  return m;
};
const inside = (p, x, z) => {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = p[i],
      [d, e] = p[j];
    if (b > z !== e > z && x < ((d - a) * (z - b)) / (e - b) + a) c = !c;
  }
  return c;
};
// box: only what lies in it. Without a file there is no river
export function readRiver(box, file = FILE) {
  const R = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { level: [[0, 0, 0], [1, 0, 0]], water: [] }, // prettier-ignore
    meets = (p) =>
      !box ||
      (Math.max(...p.map((q) => q[0])) > box.x0 - FAR &&
        Math.min(...p.map((q) => q[0])) < box.x1 + FAR &&
        Math.max(...p.map((q) => q[1])) > box.z0 - FAR &&
        Math.min(...p.map((q) => q[1])) < box.z1 + FAR);
  return river({
    ...R,
    water: R.water.filter(meets),
    bridges: (R.bridges ?? []).filter((f) => meets(f.p)),
    dips: (R.dips ?? []).filter((f) => meets(f.p)),
  });
}
export function river(R) {
  const level = waterLevel(R.level),
    CELL = 32,
    cells = new Map(), // the pieces of its edge that can be nearest to a place in this square
    of = (v) => Math.floor(v / CELL);
  for (const r of R.water)
    r.forEach((q, i) => {
      const p = r[(i + r.length - 1) % r.length];
      for (let a = of(Math.min(p[0], q[0]) - FAR); a <= of(Math.max(p[0], q[0]) + FAR); a++)
        for (let b = of(Math.min(p[1], q[1]) - FAR); b <= of(Math.max(p[1], q[1]) + FAR); b++) {
          const k = `${a},${b}`;
          if (!cells.has(k)) cells.set(k, []);
          cells.get(k).push([p, q]);
        }
    });
  // metres to the edge of the water, less than nothing in it, and FAR when it is farther than that
  const shore = (x, z) => {
    let d = FAR;
    for (const l of cells.get(`${of(x)},${of(z)}`) ?? []) d = Math.min(d, nearest(l, x, z).d);
    return d < FAR && R.water.some((r) => inside(r, x, z)) ? -d : d; // the river is not so wide that its middle is farther than FAR
  };
  return {
    ...R,
    // the line of a street once it has moved, or null when none of its points does
    bend(street, p) {
      let moved = false;
      const out = p.map(([x, z]) => {
        for (const b of R.bends ?? []) {
          const [dx, dz] = [b.to[0] - b.from[0], b.to[1] - b.from[1]],
            L = Math.hypot(dx, dz),
            s = ((x - b.from[0]) * dx + (z - b.from[1]) * dz) / L,
            o = Math.abs((x - b.from[0]) * dz - (z - b.from[1]) * dx) / L;
          if (b.street !== street || s <= 0 || s >= L || o > (b.aside ?? ASIDE)) continue;
          const k = soft(Math.min(s, L - s) / (L / 2 - b.flat));
          moved = true;
          return [x + b.by[0] * k, z + b.by[1] * k];
        }
        return [x, z];
      });
      return moved ? out : null;
    },
    level, // of the water at a place
    ends: R.level, // and at the two places that say how it falls
    shore,
    // Cuts the bed, the room under the bridges and the dips into the heights of a map. It only takes away, down to heights that are the same for every map, so doing it twice changes
    // nothing. decks: the bridges, as spans() gives them
    carve(heights, box, cols, rows, step, decks) {
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) {
          const x = box.x0 + i * step,
            z = box.z0 + j * step,
            k = j * cols + i,
            d = shore(x, z);
          let kept = -1e9; // at the foot of a bridge the bank does not fall below its road
          for (const q of this.dips) {
            const n = nearest(q.p, x, z),
              far = Math.max(0, Math.abs(n.s - nearest(q.p, ...q.under).s) - q.flat);
            heights[k] = Math.min(heights[k], q.y + Math.max(0, n.d - q.half) * STEEP + climb(far));
          }
          for (const f of decks) {
            const w = f.where(x, z);
            if (w.d > f.half + BESIDE) continue;
            if (w.s > FREE && w.s < f.L - FREE) heights[k] = Math.min(heights[k], f.height(w.s) - UNDER);
            else if (d > 0) kept = Math.max(kept, f.height(w.s));
          }
          if (d < FAR) {
            const y = level(x, z),
              bed = d < 0 ? y - Math.min(DEEP, 0.5 - d * 0.12) : y - 0.5 + d * SLOPE;
            heights[k] = Math.min(heights[k], Math.max(bed, kept));
          }
        }
    },
  };
}
// The bridges with everything the builder asks of them, as flyovers() gives it for a flyover. ground: the finished ground, for the cross slope of the streets at both ends.
export function spans(list, ground) {
  return list.map((f) => {
    const line = lineOf(f.p),
      { L, at, spot } = line,
      n = Math.round(L / STEP),
      over = [[0, f.y[0]], ...(f.over ?? []), [L, f.y[1]]],
      // from point to point in soft curves, so that no edge shows on the road
      height = (d) => {
        d = Math.max(0, Math.min(L, d));
        let i = 1;
        while (i < over.length - 1 && over[i][0] < d) i++;
        const [a, b] = [over[i - 1], over[i]],
          k = (d - a[0]) / (b[0] - a[0]);
        return lerp(a[1], b[1], f.over ? soft(k) : k) + (f.camber ?? 0) * Math.sin((Math.PI * d) / L) ** 2;
      },
      top = Array.from({ length: n + 1 }, (_, i) => height((L * i) / n)),
      deck = (d) => {
        const i = Math.max(0, Math.min(n - 1, Math.floor((d / L) * n)));
        return lerp(top[i], top[i + 1], Math.max(0, Math.min(1, (d / L) * n - i)));
      };
    return {
      ...f,
      ...line,
      height: deck,
      // Once the ground is finished: the cross slope at its feet, and how far the abutments reach. Up to there the ground below it is cut away, because it would stick out of the road
      settle() {
        const tilt = top.map((_, i) => {
            const d = (L * i) / n,
              k = 1 - soft(Math.min(d, L - d) / EVEN);
            return k && (k * (ground(...spot(d, f.half)) - ground(...spot(d, -f.half)))) / (2 * f.half);
          }),
          air = (d) => deck(d) - Math.max(...[-1, -0.5, 0, 0.5, 1].map((o) => ground(...spot(d, o * (f.half + 0.3))))),
          reach = (free) => {
            let a = 1,
              b = L - 1;
            while (a < L / 2 && air(a) < free) a++;
            while (b > L / 2 && air(b) < free) b--;
            return [a, b];
          },
          strip = (a, b, half) => [spot(a, half), spot(b, half), spot(b, -half), spot(a, -half)],
          [a, b] = reach(1.2),
          [c, e] = reach(ROOM);
        Object.assign(this, {
          deck: {
            p: f.p.flat().map(r2),
            half: f.half,
            walk: f.walk,
            ...(f.mid ? { mid: f.mid } : {}),
            top: top.map(r2),
            tilt: tilt.map((v) => Math.round(v * 1e4) / 1e4),
          },
          ends: [a, b], // metres along at which the abutments stop
          open: [c, e], // and from which on somebody can get under it
          holes: [strip(0.5, a, f.half), strip(b, L - 0.5, f.half)],
          tar: [strip(-5, 1.2, f.half - f.walk), strip(L - 1.2, L + 5, f.half - f.walk)], // the street goes on up to its first metre
          walks: [strip(-6, 1.2, f.half + 0.5), strip(L - 1.2, L + 6, f.half + 0.5)], // and its footpaths
        });
        return this;
      },
      // what the model draws, in pieces that end on a pillar, so that no arch is cut in two. Metres in a piece count from where it begins
      pieces() {
        const cuts = [0],
          piers = f.piers ?? [],
          len = L / n;
        while (L - cuts.at(-1) > PIECE * 1.3) {
          const a = cuts.at(-1);
          cuts.push(piers.filter((d) => d > a + 8 && d <= a + PIECE).at(-1) ?? a + PIECE * 0.8);
        }
        cuts.push(L);
        const joints = (i) => {
          const [a, b] = [cuts[i], cuts[i + 1]];
          return [a, ...Array.from({ length: n + 1 }, (_, k) => k * len).filter((d) => d > a + 0.5 && d < b - 0.5), b];
        };
        return cuts.slice(1).map((b, i) => {
          const a = cuts[i],
            ds = joints(i),
            { q, t } = at((a + b) / 2),
            own = (l) => l.map((d) => r2(d - a)),
            lean = (d) => {
              const k = Math.max(0, Math.min(n - 1, Math.floor((d / L) * n)));
              return lerp(this.deck.tilt[k], this.deck.tilt[k + 1], (d / L) * n - k);
            },
            tilt = ds.map((d) => Math.round(lean(d) * 1e4) / 1e4);
          return {
            k: 'pul',
            look: f.id,
            x: r2(q[0]),
            z: r2(q[1]),
            h: r2(Math.atan2(t[1], t[0])),
            half: f.half,
            walk: f.walk,
            mid: f.mid ?? 0,
            s: r2(a),
            p: ds.flatMap((d) => at(d).q.map(r2)),
            top: ds.map((d) => r2(deck(d))),
            ...(tilt.some(Boolean) ? { tilt } : {}),
            n: ds.length - 1,
            // the next point of its neighbours: both turn the edge between them the same way, or a crack shows in a bend, and a gap in the railing
            ...(i ? { before: at(joints(i - 1).at(-2)).q.map(r2) } : {}),
            ...(b < L ? { after: at(joints(i + 1)[1]).q.map(r2) } : {}),
            piers: own(piers.filter((d) => d >= a - 0.1 && (d < b - 0.1 || b === L))),
            bays: piers.slice(1).flatMap((d, k) => (piers[k] >= a - 0.1 && d <= b + 0.1 ? [own([piers[k], d])] : [])),
            ends: own(this.ends),
            open: own(this.open),
            ...(i ? {} : { foot: 1 }),
            ...(b < L ? {} : { end: 1 }),
          };
        });
      },
    };
  });
}
// The lanes over a bridge: one for each line of the map, from the node where it leaves the street to the one where it comes down again
export function lanesAcross(bridges, { ways, nodes }) {
  const out = [];
  for (const f of bridges) {
    const own = ways.filter((w) => f.ways.includes(w.id));
    if (own.length !== f.ways.length) throw new Error(`${f.name}: not all of its ways are on the map`);
    const rows = own
      .filter((w) => !own.some((q) => q.nodes.at(-1) === w.nodes[0]))
      .map((w) => {
        const l = [w];
        for (let q; (q = own.find((o) => o.nodes[0] === l.at(-1).nodes.at(-1)));) l.push(q);
        return { w, a: w.nodes[0], b: l.at(-1).nodes.at(-1) };
      });
    // one line for both ways, but a divider on the bridge: a lane for each way, or somebody would overtake through the lamps
    if (f.mid && rows.length === 1 && (rows[0].w.tags.oneway ?? 'no') === 'no')
      rows.push({ w: rows[0].w, a: rows[0].b, b: rows[0].a });
    const two = rows.length > 1,
      wide = f.half - f.walk,
      mid = f.mid ?? 0,
      hw = two ? (wide - mid) / 2 : wide,
      o0 = two ? (wide + mid) / 2 : 0;
    f.lanes = rows.map(({ w, a, b }) => {
      const [qa, qb] = [a, b].map((n) => nodes.get(n)),
        g = f.where(...qb).s > f.where(...qa).s ? 1 : -1,
        n = Math.round(f.L / 5),
        over = Array.from({ length: n - 1 }, (_, i) => f.spot((f.L * (g > 0 ? i + 1 : n - 1 - i)) / n, -g * o0));
      return {
        f,
        g,
        name: f.street ?? w.tags.name ?? f.name,
        one: two ? 1 : 0,
        imp: f.imp ?? 1,
        slim: f.slim,
        p: [qa, ...over, qb],
        hw,
        room: [hw - 1.05, hw - 1.05],
        from: { node: a, q: qa },
        to: { node: b, q: qb },
      };
    });
    f.mouths = [];
    f.noses = [];
    out.push(...f.lanes);
  }
  return out;
}

// The wall on both banks: pieces [x, z, x, z], WALL metres from the water. ok(x, z): where it may stand
export function bankWall(water, ok) {
  const C = ClipperLib,
    S = 100,
    o = new C.ClipperOffset(2, 30),
    out = new C.Paths();
  o.AddPaths(
    water.map((r) => r.map(([x, z]) => ({ X: Math.round(x * S), Y: Math.round(z * S) }))),
    C.JoinType.jtRound,
    C.EndType.etClosedPolygon,
  );
  o.Execute(out, WALL * S);
  const walls = [];
  for (const ring of C.Clipper.CleanPolygons(out, 0.6 * S)) {
    const p = ring.map((q) => [q.X / S, q.Y / S]),
      line = lineOf([...p, p[0]]),
      n = Math.round(line.L / 1.5),
      free = Array.from({ length: n }, (_, i) => ok(...line.at((line.L * (i + 0.5)) / n).q));
    for (let i = 0; i < n;) {
      if (!free[i]) {
        i++;
        continue;
      }
      let k = i;
      while (k < n && free[k] && k - i < 4) k++; // 6 m in one piece
      const [a, b] = [line.at((line.L * i) / n).q, line.at((line.L * k) / n).q];
      walls.push([...a, ...b].map(r2));
      i = k;
    }
  }
  return walls;
}

// --- the outline from the map: areas of water that belong to a river, and where the map has none, 22 m to each side of its line
export function outline(osm, box) {
  const C = ClipperLib,
    S = 100,
    at = new Map(osm.filter((e) => e.type === 'node').map((e) => [e.id, toXZ(e.lon, e.lat)])),
    ways = osm.filter((e) => e.type === 'way' && e.tags),
    pts = (w) => w.nodes.map((n) => at.get(n)).filter(Boolean),
    path = (p) => p.map(([x, z]) => ({ X: Math.round(x * S), Y: Math.round(z * S) })),
    areas = ways.filter((w) => w.tags.natural === 'water' && w.tags.water === 'river').map((w) => path(pts(w))),
    o = new C.ClipperOffset(2, 20),
    line = new C.Paths(),
    out = new C.Paths(),
    cut = (type, a, b) => {
      const c = new C.Clipper(),
        r = new C.Paths();
      c.AddPaths(a, C.PolyType.ptSubject, true);
      if (b.length) c.AddPaths(b, C.PolyType.ptClip, true);
      c.Execute(type, r, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
      return r;
    },
    grow = (l, d) => {
      const g = new C.ClipperOffset(2, 20),
        r = new C.Paths();
      g.AddPaths(l, C.JoinType.jtRound, C.EndType.etClosedPolygon);
      g.Execute(r, d * S);
      return r;
    };
  for (const w of ways)
    if (w.tags.waterway === 'river') o.AddPath(path(pts(w)), C.JoinType.jtRound, C.EndType.etOpenButt);
  o.Execute(line, 22 * S);
  const known = grow(areas, 15), // where the map knows the banks, the line says nothing
    more = cut(C.ClipType.ctDifference, line, known);
  let all = cut(C.ClipType.ctUnion, grow([...areas, ...more], 8), []);
  all = grow(all, -8); // closes the gap between two pieces
  const frame = [path([[box.x0, box.z0], [box.x1, box.z0], [box.x1, box.z1], [box.x0, box.z1]])]; // prettier-ignore
  out.push(...cut(C.ClipType.ctIntersection, all, frame));
  return C.Clipper.CleanPolygons(out, 1.2 * S)
    .filter((p) => Math.abs(C.Clipper.Area(p)) > 400 * S * S)
    .map((p) => p.map((q) => [Math.round(q.X / S * 10) / 10, Math.round(q.Y / S * 10) / 10])); // prettier-ignore
}
if (import.meta.main) {
  const osm = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).elements,
    old = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {},
    [x0, z0, x1, z1] = (process.argv[3] ?? '-1300,-1700,1700,2100').split(',').map(Number),
    water = outline(osm, { x0, z0, x1, z1 }),
    one = (v) => JSON.stringify(v);
  const o = { mr: 'मुठा नदी', en: 'Mutha River', level: [], bridges: [], dips: [], bends: [], ...old, water };
  fs.writeFileSync(
    FILE,
    `{\n${Object.entries(o)
      .map(([k, v]) =>
        ['bridges', 'dips', 'bends', 'water'].includes(k) && v.length
          ? `  "${k}": [\n${v.map((q) => `    ${one(q)}`).join(',\n')}\n  ]`
          : `  "${k}": ${one(v)}`,
      )
      .join(',\n')}\n}\n`,
  );
  console.log(water.map((r) => `${r.length} corners`).join(', '));
}
