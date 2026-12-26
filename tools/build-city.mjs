// Turns raw OSM + building heights + terrain into the open-world map: node tools/build-city.mjs [--area=<id>] [preview.svg]
// What was set by hand for one area is in areas/<id>/area.json (its fields: areas/README.md). Without --area it builds the game's own map, areas/deccan.
// World axes: x = east (m), y = up, z = south (m). Origin is JM Road at Sambhaji Park.
// Everything that decides WHERE something is happens here; the game only expands it into triangles.
import fs from 'node:fs';
import proj4 from 'proj4';
import ClipperLib from 'clipper-lib';
import earcut from 'earcut';
import { SITES as ALL_SITES } from '../src/world/city/landmarks.js';
import * as Auto from './area/auto.mjs';
import { ORIGIN, KX, KZ, ZERO, TILE, STEP, SCENE_PAD, readArea, dataDir, gameDir, ROOT } from './area/world.mjs';
import { op, grow, U, I, D, keepIn, tidy } from './city/cut.mjs';
import { neighbours, leaveSeam, toEdge } from './area/seam.mjs';
import { flyovers, groundUnder, makeRoom, lanesOver, addLanes } from './area/flyover.mjs';
import { readRiver, spans, lanesAcross, bankWall, WALL as BANK } from './area/river.mjs';
import { giveWay } from './area/giveway.mjs';
import { inDivider, linesBeside, roomBeside } from './area/late.mjs';
import { overDecks, overWalks, overMetro, prune } from './area/trees.mjs';
import { UPSTAIRS } from '../src/world/city/tile.js';
import { NEIGHBOUR } from '../src/world/city/grid.js';
import { CityMap } from '../src/game/city.js';
import {
  signFor,
  isHero,
  KIND,
  fillerSign,
  SIGNS as GENERAL,
  signsOf,
  roomOf,
  twinOf,
  boardOf,
  ROADS,
  ROADS_MOST,
  HOUSES,
  PATYA,
} from './city/brands.mjs';
const T0 = Date.now(),
  ARGS = process.argv.slice(2).filter((a) => !a.startsWith('--')),
  ID = process.argv.find((a) => a.startsWith('--area='))?.slice(7) ?? 'deccan',
  A = readArea(ID),
  SIGNS = await signsOf(ID), // the general boards, some replaced if the area has boards.mjs
  OLD = neighbours(A.joins), // parts of the city that this one touches and gives way to
  KERB = 0.15;
const raw = (f) => new URL(f, ROOT),
  f32 = (f) => {
    const b = fs.readFileSync(raw(f));
    return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  };
const osm = JSON.parse(fs.readFileSync(raw(A.raw.osm))).elements,
  toLL = (x, z) => [ORIGIN.lon + x / KX, ORIGIN.lat - z / KZ];
const r2 = (v) => Math.round(v * 100) / 100,
  dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]),
  clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  lerp = (a, b, t) => a + (b - a) * t;
let seed = 20041;
const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;

// The part you can drive
const PLAY = A.play,
  BOX = A.box;

// --- terrain: the source includes roofs and tree tops, so blur it heavily to recover the ground
const TM = JSON.parse(fs.readFileSync(raw(`${A.raw.terrain}.json`))),
  TG = f32(`${A.raw.terrain}.bin`);
function blur(src, w, h, s) {
  const r = Math.ceil(s * 2.5),
    k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * s * s)));
  const pass = (a, dx, dy) => {
    const o = new Float32Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let t = 0,
          n = 0;
        for (let i = -r; i <= r; i++) {
          const X = x + i * dx,
            Y = y + i * dy;
          if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
          t += a[Y * w + X] * k[i + r];
          n += k[i + r];
        }
        o[y * w + x] = t / n;
      }
    return o;
  };
  return pass(pass(src, 1, 0), 0, 1);
}
const TS = blur(TG, TM.w, TM.h, 7);
function rawGround(x, z) {
  const [lon, lat] = toLL(x, z),
    n = 2 ** TM.z * 256,
    r = (lat * Math.PI) / 180;
  const fx = clamp(((lon + 180) / 360) * n - TM.px0 - 0.5, 0, TM.w - 1.001),
    fy = clamp(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n - TM.py0 - 0.5, 0, TM.h - 1.001);
  const i = Math.floor(fx),
    j = Math.floor(fy),
    u = fx - i,
    v = fy - j,
    g = (a, b) => TS[b * TM.w + a];
  return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v;
}
const Y0 = ZERO,
  HW = (BOX.x1 - BOX.x0) / STEP + 1,
  HH = (BOX.z1 - BOX.z0) / STEP + 1,
  heights = new Float32Array(HW * HH);
for (let j = 0; j < HH; j++)
  for (let i = 0; i < HW; i++) heights[j * HW + i] = rawGround(BOX.x0 + i * STEP, BOX.z0 + j * STEP) - Y0;
// Flyovers: the blurred height data has lost them, so raise the road again. c: crest, t: the way it runs; level for `flat` either side of the crest and down to nothing at `along`; full height out to `wide`, then the side lanes ramp down to `fade`.
const RISES = A.rises,
  rise = (x, z) =>
    RISES.reduce((sum, { c, t, flat, along, wide, fade, h }) => {
      const dx = x - c[0],
        dz = z - c[1],
        s = Math.abs(dx * t[0] + dz * t[1]),
        l = Math.abs(dz * t[0] - dx * t[1]),
        ease = (v) => 0.5 + 0.5 * Math.cos(Math.PI * clamp(v, 0, 1));
      return sum + h * ease((s - flat) / (along - flat)) * ease((l - wide) / (fade - wide));
    }, 0);
for (let j = 0; j < HH; j++)
  for (let i = 0; i < HW; i++) heights[j * HW + i] += rise(BOX.x0 + i * STEP, BOX.z0 + j * STEP);
const RIVER = readRiver(BOX),
  SPANS = spans(RIVER.bridges, (x, z) => ground(x, z)), // its bridges, those of other parts too: every part leaves them room
  carve = () => RIVER.carve(heights, BOX, HW, HH, STEP, SPANS);
carve(); // before the older parts are asked, so that they are not far apart, and once more after what they said
OLD.level(heights, BOX, HW, HH);
carve();
const ground = (x, z) => {
  const fx = clamp((x - BOX.x0) / STEP, 0, HW - 1.001),
    fz = clamp((z - BOX.z0) / STEP, 0, HH - 1.001),
    i = Math.floor(fx),
    j = Math.floor(fz),
    u = fx - i,
    v = fz - j,
    k = j * HW + i;
  return (
    (heights[k] * (1 - u) + heights[k + 1] * u) * (1 - v) + (heights[k + HW] * (1 - u) + heights[k + HW + 1] * u) * v
  );
};

// --- building heights
const HM = fs.existsSync(raw(`${A.raw.heights}.bin`))
    ? JSON.parse(fs.readFileSync(raw(`${A.raw.heights}.json`)))
    : null,
  HG = HM && f32(`${A.raw.heights}.bin`),
  HN = HM && HM.w * HM.h,
  toUtm = proj4('EPSG:4326', `+proj=utm +zone=${(HM?.epsg ?? 32643) % 100} +datum=WGS84 +units=m`);
if (!HM)
  console.warn(
    `No building heights at ${A.raw.heights}.bin: the floors of nearly every house are guessed, and the map will differ.`,
  );
function sampleHeight(x, z) {
  if (!HM) return null;
  const [e, n] = toUtm.forward(toLL(x, z)),
    i = Math.floor(((e - HM.utm[0]) / (HM.utm[2] - HM.utm[0])) * HM.w),
    j = Math.floor(((HM.utm[3] - n) / (HM.utm[3] - HM.utm[1])) * HM.h);
  if (i < 0 || j < 0 || i >= HM.w || j >= HM.h) return null;
  return { h: HG[HN + j * HM.w + i], p: HG[2 * HN + j * HM.w + i] };
}

// --- geometry helpers
const nodes = new Map(
    osm.filter((e) => e.type === 'node').map((e) => [e.id, [(e.lon - ORIGIN.lon) * KX, -(e.lat - ORIGIN.lat) * KZ]]),
  ),
  ways = osm.filter((e) => e.type === 'way' && e.tags),
  nodesT = osm.filter((e) => e.type === 'node' && e.tags),
  pts = (w) => w.nodes.map((n) => nodes.get(n)).filter(Boolean);
const area = (p) =>
    p.reduce((s, a, i) => {
      const b = p[(i + 1) % p.length];
      return s + a[0] * b[1] - b[0] * a[1];
    }, 0) / 2,
  centroid = (p) => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
const inside = (p, x, z) => {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = p[i],
      [d, e] = p[j];
    if (b > z !== e > z && x < ((d - a) * (z - b)) / (e - b) + a) c = !c;
  }
  return c;
};
const segNear = (x, z, a, b) => {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return { d: Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz), t };
};
const polyDist = (p, x, z) => {
  let m = 1e9;
  for (let i = 0; i < p.length; i++) m = Math.min(m, segNear(x, z, p[i], p[(i + 1) % p.length]).d);
  return m;
};
const { theirs } = OLD,
  inPlay = (x, z) => inside(PLAY, x, z),
  near = (x, z) => inPlay(x, z) || polyDist(PLAY, x, z) < SCENE_PAD, // what this part has to know about
  inScene = (x, z) => near(x, z) && !theirs(x, z); // what it builds itself
const resample = (p, step) => {
  const L = p.slice(1).reduce((s, q, i) => s + dist(q, p[i]), 0),
    n = Math.max(1, Math.round(L / step)),
    out = [p[0]];
  let i = 1,
    a = 0;
  for (let k = 1; k < n; k++) {
    const want = (L * k) / n;
    while (a + dist(p[i], p[i - 1]) < want) ((a += dist(p[i], p[i - 1])), i++);
    const t = (want - a) / dist(p[i], p[i - 1]);
    out.push([lerp(p[i - 1][0], p[i][0], t), lerp(p[i - 1][1], p[i][1], t)]);
  }
  out.push(p.at(-1));
  return out;
};
const smooth = (p, n) => {
  for (let k = 0; k < n; k++)
    p = p.map((q, i) =>
      i === 0 || i === p.length - 1
        ? q
        : [(p[i - 1][0] + 2 * q[0] + p[i + 1][0]) / 4, (p[i - 1][1] + 2 * q[1] + p[i + 1][1]) / 4],
    );
  return p;
};
const tangent = (p, i) => {
  const a = p[Math.max(0, i - 1)],
    b = p[Math.min(p.length - 1, i + 1)],
    L = dist(a, b) || 1;
  return [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
};

// --- what the map data can tell by itself. Today's area was worked out by hand instead ("auto": false)
const AUTO = A.auto,
  NAMED = AUTO ? Auto.roadNames(ways) : new Map(),
  FLY = flyovers(A.flyovers, ground), // to drive over and under
  CROSS = SPANS.map((f) => f.settle()).filter((f) => f.by === ID), // the bridges that this part builds
  UP = new Set([...A.flyovers, ...CROSS].flatMap((f) => f.ways)),
  onRamp = (x, z) => FLY.some((f) => f.ramps.some((r) => inside(r, x, z))),
  SPAN = AUTO ? Auto.bridges(ways, pts) : { flat: new Set(), high: [] },
  LINE = AUTO
    ? Auto.metro(ways, nodesT, nodes, pts, inScene, groundUnder([...FLY, ...CROSS], ground, Auto.RAIL.track), OLD.rail)
    : { sites: [], stations: [] },
  nameFor = (n) => A.names[n] ?? ROADS[n] ?? NAMED.get(n) ?? [n, n];

// --- clipper, in millimetres
const C = ClipperLib,
  S = 1000,
  toC = (p) => p.map(([x, z]) => ({ X: Math.round(x * S), Y: Math.round(z * S) })),
  fromC = (p) => p.map((q) => [q.X / S, q.Y / S]);
keepIn(decodeURIComponent(raw(`${dataDir(ID)}cuts`).pathname));
const ccw = (p) => (area(p) < 0 ? [...p].reverse() : p),
  SCENE = grow([toC(ccw(PLAY))], SCENE_PAD);

// --- rasters, one metre per cell: 0 land, 1 footpath, 2 road, 3 building, 4 park, 5 campus
const RW = BOX.x1 - BOX.x0,
  RH = BOX.z1 - BOX.z0,
  cls = new Uint8Array(RW * RH),
  shopNear = new Uint8Array(RW * RH),
  cellAt = (x, z) => {
    const i = Math.floor(x - BOX.x0),
      j = Math.floor(z - BOX.z0);
    return i < 0 || j < 0 || i >= RW || j >= RH ? -1 : j * RW + i;
  },
  at = (x, z) => {
    const k = cellAt(x, z);
    return k < 0 ? 0 : cls[k];
  };
function fill(rings, v, grid = cls, only) {
  let z0 = 1e9,
    z1 = -1e9;
  for (const p of rings)
    for (const q of p) {
      z0 = Math.min(z0, q[1]);
      z1 = Math.max(z1, q[1]);
    }
  for (let j = Math.max(0, Math.floor(z0 - BOX.z0)); j <= Math.min(RH - 1, Math.ceil(z1 - BOX.z0)); j++) {
    const z = BOX.z0 + j + 0.5,
      xs = [];
    for (const p of rings)
      for (let i = 0, k = p.length - 1; i < p.length; k = i++)
        if (p[i][1] > z !== p[k][1] > z) xs.push(((p[k][0] - p[i][0]) * (z - p[i][1])) / (p[k][1] - p[i][1]) + p[i][0]);
    xs.sort((a, b) => a - b);
    for (let q = 0; q + 1 < xs.length; q += 2)
      for (
        let i = Math.max(0, Math.ceil(xs[q] - BOX.x0 - 0.5));
        i <= Math.min(RW - 1, Math.floor(xs[q + 1] - BOX.x0 - 0.5));
        i++
      ) {
        const c = j * RW + i;
        if (!only || only.includes(grid[c])) grid[c] = v;
      }
  }
}
for (const w of ways) {
  const g = w.tags,
    p = pts(w);
  if (p.length < 4 || !p.some(([x, z]) => near(x, z))) continue;
  if (g.amenity === 'college' || g.amenity === 'university' || g.amenity === 'school') fill([p], 5);
}
for (const w of ways) {
  const g = w.tags,
    p = pts(w);
  if (p.length < 4 || !p.some(([x, z]) => near(x, z))) continue;
  if (
    ['park', 'garden', 'pitch', 'playground'].includes(g.leisure) ||
    ['grass', 'recreation_ground', 'forest'].includes(g.landuse)
  )
    fill([p], 4);
}

const soil = A.late && cls.slice(); // gardens and campuses, before anything is built on them

// --- buildings
const FUEL = osm
    .filter((e) => e.tags?.amenity === 'fuel')
    .map((e) => (e.type === 'node' ? nodes.get(e.id) : centroid(pts(e))))
    .filter(([x, z]) => inScene(x, z)),
  LEVEL = 3.2,
  buildings = [],
  stats = { osm: 0, raster: 0, guess: 0 };
const SITES = [
    ...ALL_SITES.filter((s) => {
      const q = [...(s.x === undefined ? [] : [s.x, s.z]), ...(s.p ?? [])];
      return (
        !OLD.has(s) &&
        q.some((x, i) => i % 2 === 0 && x > BOX.x0 && x < BOX.x1 && q[i + 1] > BOX.z0 && q[i + 1] < BOX.z1)
      );
    }),
    ...A.sites,
    ...LINE.sites,
    ...(A.late?.gone ?? []), // models that stood here once: they leave at the end
  ],
  LAND = A.special.kinds.map(([re, k]) => [new RegExp(re, 'i'), k]); // hand-made places are kept in world positions, whichever area they are in
// Landmarks are modelled by hand, so the plain buildings standing in their place are left out, and nothing grows or parks inside them
const ROOM = { temple: 9, cave: 9, tukaram: 7, postoffice: 10, shrine: 6 },
  roomFor = (s) => s.r ?? ROOM[s.k], // a site in area.json brings its own radius
  two = (p) => Array.from({ length: p.length / 2 }, (_, i) => [p[i * 2], p[i * 2 + 1]]),
  toLine = (x, z, p) => {
    let d = 1e9;
    for (let i = 1; i < p.length; i++) {
      const [a, b] = [p[i - 1], p[i]],
        ex = b[0] - a[0],
        ez = b[1] - a[1],
        t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1), 0, 1);
      d = Math.min(d, Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t));
    }
    return d;
  };
// spots to keep free, found by looking at each landmark in the game: [what, x, z, radius]
const CLEAR = A.clear,
  keepFree = (what, x, z) => CLEAR.some((c) => c[0] === what && Math.hypot(c[1] - x, c[2] - z) < c[3]);
const inSite = (x, z, pad = 0) =>
  SITES.some(
    (s) =>
      (roomFor(s) && Math.hypot(x - s.x, z - s.z) < roomFor(s) + pad) ||
      (s.k === 'busstand' && inside(two(s.p), x, z)) ||
      (s.k === 'station' &&
        (() => {
          const dx = x - s.x,
            dz = z - s.z,
            c = Math.cos(s.h),
            q = Math.sin(s.h);
          return Math.abs(dx * c + dz * q) < 68 && Math.abs(dz * c - dx * q) < 14;
        })()),
  );
const OVERHEAD = [
    ...SITES.filter((s) => ['metro', 'skywalk'].includes(s.k)).map((s) => [two(s.p), s.k === 'metro' ? 9 : 4.5]),
    ...[...FLY, ...CROSS].map((f) => [f.p, f.half + 3]),
  ],
  underDeck = (x, z) => OVERHEAD.some(([l, d]) => toLine(x, z, l) < d);
for (const w of ways) {
  if (!w.tags.building) continue;
  let p = pts(w);
  if (p.length < 4) continue;
  p = p.slice(0, -1);
  p = p.filter((q, i) => dist(q, p[(i + 1) % p.length]) > 0.25);
  if (p.length < 3 || Math.abs(area(p)) < 14) continue;
  p = ccw(p);
  const c = centroid(p);
  if (!inScene(...c) || A.special.skip.includes(w.id)) continue;
  if (keepFree('house', ...c)) continue;
  if (inSite(...c) && !LAND.some(([re]) => re.test(w.tags.name ?? ''))) continue;
  if (FUEL.some((f) => dist(f, c) < 16) && area(p) < 420) continue; // the forecourt is rebuilt from the pump's position
  const xs = p.map((q) => q[0]),
    zs = p.map((q) => q[1]),
    hs = [];
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += 1.5)
    for (let z = Math.min(...zs); z <= Math.max(...zs); z += 1.5)
      if (inside(p, x, z)) {
        const s = sampleHeight(x, z);
        if (s && s.p > 0.35 && s.h > 2) hs.push(s.h);
      }
  hs.sort((a, b) => a - b);
  let lv, src;
  if (Number(w.tags['building:levels'])) {
    lv = Number(w.tags['building:levels']);
    src = 'osm';
  } else if (hs.length > 4) {
    lv = Math.round(hs[Math.floor(hs.length * 0.8)] / LEVEL);
    src = 'raster';
  } else {
    lv = area(p) < 60 ? 1 : 3;
    src = 'guess';
  }
  stats[src]++;
  buildings.push({
    guess: src === 'guess',
    id: w.id,
    name: w.tags.name ?? '',
    k: LAND.find(([re]) => re.test(w.tags.name ?? ''))?.[1],
    lv: clamp(lv, 1, 14),
    y: Math.min(...p.map((q) => ground(...q))),
    p,
    c,
    a: area(p),
  });
  fill([p], 3);
}
for (const p of OLD.houses) fill([p], 3);

// --- roads: split the map's lines at junctions, then join pieces that simply continue
const CLASS = {
  trunk: [6, 3, 0],
  primary: [6, 3.6, 0],
  secondary: [5, 2.6, 1],
  tertiary: [4.4, 2.2, 1],
  trunk_link: [3.6, 2, 1],
  primary_link: [3.6, 2, 1],
  secondary_link: [3.6, 2, 1],
  tertiary_link: [3.4, 1.6, 1],
  residential: [3.35, 1.3, 2],
  unclassified: [3.35, 1.3, 2],
  living_street: [2.8, 1, 2],
  service: [2.4, 0.8, 3],
}; // half width, footpath, importance (0 is most)
const CAMPUS = [3.1, 1, 2],
  SPECIAL = { ...OLD.widths, ...A.widths };
const rways = ways.filter((w) => {
  const g = w.tags,
    k = g.highway;
  if (
    !CLASS[k] ||
    g.tunnel === 'yes' ||
    g.area === 'yes' ||
    UP.has(w.id) ||
    A.special.skip.includes(w.id) || // a drive or lane that nothing needs, where a model stands
    ((g.bridge === 'yes' || g.layer > 0) && !SPAN.flat.has(w.id))
  )
    return false;
  if (k === 'service' && (g.access === 'private' || g.service || !pts(w).some(([x, z]) => inPlay(x, z)))) return false;
  return pts(w).some(([x, z]) => near(x, z));
});
const ACROSS = lanesAcross(CROSS, { ways, nodes }), // the lanes over the bridges
  FEET = new Set(ACROSS.flatMap((l) => [l.from.node, l.to.node])), // a street has a junction there, also when it only goes on
  uses = new Map();
for (const w of rways)
  w.nodes.forEach((n, i) => uses.set(n, (uses.get(n) ?? 0) + (i === 0 || i === w.nodes.length - 1 ? 1 : 2)));
let edges = [];
for (const w of rways) {
  let run = [w.nodes[0]];
  for (let i = 1; i < w.nodes.length; i++) {
    run.push(w.nodes[i]);
    if (i === w.nodes.length - 1 || uses.get(w.nodes[i]) > 2 || FEET.has(w.nodes[i])) {
      edges.push({
        n: run,
        name: w.tags.name ?? '',
        k: w.tags.highway,
        one: w.tags.oneway === 'yes' || w.tags.oneway === '1' || w.tags.junction === 'roundabout',
        c:
          SPECIAL[w.tags.name] ??
          (w.tags.highway === 'service' && w.tags.access === 'permissive' ? CAMPUS : CLASS[w.tags.highway]),
      });
      run = [w.nodes[i]];
    }
  }
}
for (let again = true; again;) {
  again = false;
  const ends = new Map();
  edges.forEach((e) => {
    for (const n of [e.n[0], e.n.at(-1)]) {
      if (!ends.has(n)) ends.set(n, []);
      ends.get(n).push(e);
    }
  });
  for (const [n, l] of ends) {
    if (l.length !== 2 || l[0] === l[1] || FEET.has(n)) continue;
    let [a, b] = l;
    if (a.name !== b.name || a.c !== b.c || a.one !== b.one) continue;
    if (a.n.at(-1) !== n) [a, b] = [b, a];
    if (a.n.at(-1) !== n || b.n[0] !== n) {
      if (a.one) continue;
      if (a.n.at(-1) !== n) a.n.reverse();
      if (b.n[0] !== n) b.n.reverse();
    }
    a.n = [...a.n, ...b.n.slice(1)];
    edges = edges.filter((e) => e !== b);
    again = true;
    break;
  }
}
for (const e of edges) {
  const p = e.n.map((n) => nodes.get(n)).filter(Boolean);
  e.p = p.length > 1 ? smooth(resample(p, 5), 3) : p;
  if (!A.late) e.p = RIVER.bend(e.name, e.p) ?? e.p;
  e.a = e.n[0];
  e.b = e.n.at(-1);
}
edges = edges.filter((e) => e.p.length > 1 && e.p.some(([x, z]) => near(x, z)));
// leave room for the buildings that are really there
const free = (x, z, nx, nz, max) => {
  for (let d = 1; d < max; d += 0.5) if (at(x + nx * d, z + nz * d) === 3) return d;
  return max;
};
for (const e of edges) {
  const h0 = e.c[0],
    w0 = e.c[1],
    n = e.p.length,
    room = e.p.map((q, i) => {
      const [tx, tz] = tangent(e.p, i);
      return Math.min(free(...q, -tz, tx, h0 + w0 + 1), free(...q, tz, -tx, h0 + w0 + 1));
    });
  let hw = room.map((r) => clamp(r - 0.9, Math.min(h0, e.c[2] === 0 ? h0 - 0.6 : 2), h0));
  const lo = hw.map((_, i) => Math.min(...hw.slice(Math.max(0, i - 1), i + 2)));
  hw = lo.map((_, i) => {
    const s = lo.slice(Math.max(0, i - 2), i + 3);
    return s.reduce((a, b) => a + b, 0) / s.length;
  });
  e.hw = hw;
  e.room = [...hw];
  /* what the houses leave, before a divider takes its share */ e.len = e.p
    .slice(1)
    .reduce((s, q, i) => s + dist(q, e.p[i]), 0);
}
makeRoom(FLY, edges);
if (AUTO) {
  const moved = giveWay(buildings, edges);
  for (const { was } of moved) fill([was], 0);
  for (const { b, was } of moved) {
    // its walls keep as many shopfronts as they had, or other shops would be open everywhere after it
    b.walls = was.map((q, i) => dist(q, was[(i + 1) % was.length]));
    b.c = centroid(b.p);
    b.a = area(b.p);
    b.y = Math.min(...b.p.map((q) => ground(...q)));
  }
  if (moved.length) for (const p of [...buildings.map((b) => b.p), ...OLD.houses]) fill([p], 3);
  if (moved.length)
    console.log(
      `${moved.length} houses moved back from a street, up to ${Math.max(...moved.map((q) => q.by)).toFixed(1)} m`,
    );
}
for (const f of FLY) for (const r of f.ramps) fill([r], 3);
// a new area: dividers between the two halves of a road that the map draws as two one-way lines. They open only where a road really crosses; a lane that joins one half does not open them.
const dividers = AUTO
  ? Auto.dividers({
      edges,
      tangent,
      segNear,
      dist,
      metro: LINE.sites.filter((s) => s.k === 'metro').map((s) => two(s.p)),
    })
  : [];
const crossing = OLD.streets(edges); // where a street runs on from an older part, its line and width come from there
edges = crossing.edges;
const OVER = [
  ...lanesOver(FLY, {
    ways,
    nodes,
    edges,
    pillars: LINE.sites.flatMap((q) => q.pier ?? []),
    stations: LINE.sites.filter((q) => q.k === 'station'),
  }),
  ...ACROSS,
];
const strip = (e, extra) => {
  const out = [],
    disc = (q, r) =>
      Array.from({ length: 14 }, (_, k) => [
        q[0] + Math.cos((k / 14) * 6.2832) * r,
        q[1] + Math.sin((k / 14) * 6.2832) * r,
      ]);
  for (let i = 0; i < e.p.length; i++) {
    const r = e.hw[i] + extra;
    out.push(toC(ccw(disc(e.p[i], r))));
    if (!i) continue;
    const a = e.p[i - 1],
      b = e.p[i],
      r0 = e.hw[i - 1] + extra,
      L = dist(a, b) || 1,
      nx = -(b[1] - a[1]) / L,
      nz = (b[0] - a[0]) / L;
    out.push(
      toC(
        ccw([
          [a[0] + nx * r0, a[1] + nz * r0],
          [b[0] + nx * r, b[1] + nz * r],
          [b[0] - nx * r, b[1] - nz * r],
          [a[0] - nx * r0, a[1] - nz * r0],
        ]),
      ),
    );
  }
  return out;
};
const R0 = op(U, [
    ...edges.flatMap((e) => strip(e, 0)),
    ...FLY.flatMap((f) => [...f.mouths.flatMap((m) => strip(m, 0)), ...f.tar.map((p) => toC(ccw(p)))]),
    ...CROSS.flatMap((f) => f.tar.map((p) => toC(ccw(p)))),
  ]),
  Rf = grow(grow(R0, 4.2), -4.2), // closing rounds every inside corner like a real kerb
  // a divider ends a little before an older part that has none
  plain = OLD.old.filter((o) => !o.dividers).flatMap((o) => o.scene.map((r) => toC(ccw(r)))),
  // the raised islands in the middle of streets, as outlines
  raised = (dividers) => {
    const islets = [
        ...dividers,
        ...A.islands.map((q) => ({ p: q.p, hw: q.p.map(() => q.half) })),
        ...FLY.flatMap((f) => f.noses),
      ],
      whole = islets.length
        ? op(
            U,
            islets.flatMap((d) => strip(d, 0)),
          )
        : [];
    return whole.length && plain.length ? op(D, whole, grow(plain, 6)) : whole;
  },
  split = raised(dividers);
// It reaches a little under the older ones, so that no gap shows
const cut = OLD.scenes.length
    ? grow(
        OLD.scenes.map((r) => toC(ccw(r))),
        -0.04,
      )
    : null,
  tidyUp = (l) => C.Clipper.CleanPolygons(l, 0.04 * S).filter((p) => p.length > 2);
let GROUND = cut ? op(D, SCENE, cut) : SCENE; // what this part builds
// Tarmac that would end at a garden of an older part gets a kerb there. That happens where the line runs through a junction: the older part does not round a corner that lies beyond it.
// First as much is kept clear beside the older streets as is added afterwards, so streets that go on lose nothing.
const EDGING = 1.3,
  gardens = OLD.old.flatMap((o) => {
    const near = o.edges.filter((e) => e.p.some((q) => o.scene.some((r) => toEdge(r, ...q) < 40))),
      road = op(
        U,
        near.flatMap((e) => strip(e, 0)),
      );
    return op(
      D,
      o.scene.map((r) => toC(ccw(r))),
      grow([...road, ...grow(grow(road, 4.2), -4.2)], EDGING),
    );
  }),
  ends = cut ? grow(grow(op(I, grow(gardens, EDGING), op(D, op(U, [...R0, ...Rf]), cut)), -0.1), 0.1) : [];
// paved ground that is not a footpath, and lanes for walking only
const inFore = (x, z) => A.paved.some((q) => inside(q.p, x, z)),
  laneBox = (lane, hw) => {
    const [a, b] = [lane.p[0], lane.p.at(-1)],
      L = dist(a, b),
      n = [(-(b[1] - a[1]) / L) * hw, ((b[0] - a[0]) / L) * hw];
    return ccw([
      [a[0] + n[0], a[1] + n[1]],
      [b[0] + n[0], b[1] + n[1]],
      [b[0] - n[0], b[1] - n[1]],
      [a[0] - n[0], a[1] - n[1]],
    ]);
  };
const beside = FLY.flatMap((f) => f.sides.map((p) => toC(ccw(p))));
// tarmac and footpaths between the houses as they stand, also written into the raster
const pave = (split, more = []) => {
  const solid = [...buildings.map((b) => b.p), ...OLD.houses, ...FLY.flatMap((f) => f.core.map(ccw))].map((p) =>
      toC(p),
    ),
    inset = grow(solid, 0.7),
    Rall = tidyUp(op(I, op(D, op(U, [...R0, ...Rf]), [...inset, ...split, ...ends, ...beside]), SCENE)),
    W0 = op(U, [
      ...edges.flatMap((e) => strip(e, e.c[1])),
      ...[...A.paved.map((q) => q.p), ...more].map((p) => toC(ccw(p))),
      ...A.lanes.map((l) => toC(laneBox(l, 4))),
      ...split,
      ...ends,
      ...FLY.flatMap((f) => strip({ p: f.p, hw: f.p.map(() => f.half) }, 0)), // no gardens under a flyover
    ]),
    Wall = tidyUp(op(D, op(I, op(U, [...W0, ...grow(grow(W0, 3), -3)]), SCENE), Rall));
  fill(Wall.map(fromC), 1, cls, [0, 4, 5]);
  fill(Rall.map(fromC), 2, cls, [0, 1, 4, 5]);
  return cut ? [Rall, Wall].map((l) => tidyUp(op(D, l, cut))) : [Rall, Wall];
};
let [R, W] = pave(split);
const islands = new Uint8Array(split.length ? RW * RH : 1),
  onIsland = (x, z) => split.length > 0 && islands[Math.max(0, cellAt(x, z))] === 1;
if (split.length) fill(split.map(fromC), 1, islands);

// --- which road is nearest, for names, paint and lamps
const EG = 24,
  egrid = new Map();
edges.forEach((e, id) =>
  e.p.forEach((q, i) => {
    if (!i) return;
    const a = e.p[i - 1];
    for (let x = Math.floor((Math.min(a[0], q[0]) - 14) / EG); x <= Math.floor((Math.max(a[0], q[0]) + 14) / EG); x++)
      for (
        let z = Math.floor((Math.min(a[1], q[1]) - 14) / EG);
        z <= Math.floor((Math.max(a[1], q[1]) + 14) / EG);
        z++
      ) {
        const k = `${x},${z}`;
        if (!egrid.has(k)) egrid.set(k, []);
        egrid.get(k).push([id, i]);
      }
  }),
);
const nearEdges = (x, z, max = 14) => {
  const best = new Map();
  for (const [id, i] of egrid.get(`${Math.floor(x / EG)},${Math.floor(z / EG)}`) ?? []) {
    const e = edges[id],
      q = segNear(x, z, e.p[i - 1], e.p[i]);
    if (q.d < max && q.d < (best.get(id)?.d ?? 1e9))
      best.set(id, { e, id, i, d: q.d, t: q.t, hw: lerp(e.hw[i - 1], e.hw[i], q.t), len: 0 });
  }
  return [...best.values()].sort((a, b) => a.d - a.hw - b.d + b.hw);
};
const nearest = (x, z, max) => nearEdges(x, z, max)[0];

// --- the ground, cut into terrain cells so road, footpath and land share the same height at every edge
const tiles = new Map(),
  tileOf = (x, z) => {
    const i = Math.floor((x - BOX.x0) / TILE),
      j = Math.floor((z - BOX.z0) / TILE),
      k = `${i},${j}`;
    if (!tiles.has(k))
      tiles.set(k, {
        i,
        j,
        x: BOX.x0 + i * TILE,
        z: BOX.z0 + j * TILE,
        g: [0, 1, 2].map(() => ({ v: [], i: [], t: [] })),
        kerb: [],
        mark: [],
        b: [],
        lamp: [],
        tree: [],
        prop: [],
        wall: [],
        sig: [],
        misc: [],
        water: { v: [], i: [] },
      });
    return tiles.get(k);
  };
const landType = (x, z) => {
  const c = RIVER.shore(x, z) < BANK ? 4 : at(x, z); // weeds and grass all along the river
  return c === 4 ? 1 : c === 5 ? 2 : 0;
};
const layGround = () => {
  // Of an outline that runs through the whole city, one row only needs what passes through it. What lies beyond goes straight from the point where it leaves the row to
  // the one where it comes back: inside the row nothing changes, and large areas are cut in seconds instead of minutes.
  const only = (paths, z) => {
    const lo = z * S - 2,
      hi = (z + STEP) * S + 2,
      side = (q) => (q.Y < lo ? -1 : q.Y > hi ? 1 : 0),
      out = [];
    for (const p of paths) {
      const s = p.map(side),
        n = p.length,
        kept = p.filter((_, i) => s[i] === 0 || s[i] !== s[(i + n - 1) % n] || s[i] !== s[(i + 1) % n]);
      if (kept.length > 2) out.push(kept);
    }
    return out;
  };
  const rowClip = (paths, z) =>
    op(I, only(paths, z), [
      toC([
        [BOX.x0, z],
        [BOX.x1, z],
        [BOX.x1, z + STEP],
        [BOX.x0, z + STEP],
      ]),
    ]);
  for (let j = 0; j < HH - 1; j++) {
    const z = BOX.z0 + j * STEP,
      rr = rowClip(R, z),
      wr = rowClip(W, z),
      sr = rowClip(GROUND, z);
    if (!sr.length) continue;
    for (let i = 0; i < HW - 1; i++) {
      const x = BOX.x0 + i * STEP,
        cell = [
          toC([
            [x, z],
            [x + STEP, z],
            [x + STEP, z + STEP],
            [x, z + STEP],
          ]),
        ],
        hit = (paths) => {
          const X0 = x * S,
            X1 = (x + STEP) * S;
          return paths.filter((p) => {
            let lo = 1e15,
              hi = -1e15;
            for (const q of p) {
              lo = Math.min(lo, q.X);
              hi = Math.max(hi, q.X);
            }
            return hi > X0 && lo < X1;
          });
        };
      const sc = hit(sr);
      if (!sc.length) continue;
      const mine = op(I, cell, sc), // at the edge of the city only a part of the cell
        full = mine.length === 1 && Math.abs(C.Clipper.Area(mine[0])) > 0.9999 * (STEP * S) ** 2,
        base = full ? cell : mine;
      if (!base.length) continue;
      const ra = hit(rr),
        wa = hit(wr),
        layers = [ra.length ? op(I, cell, ra) : [], wa.length ? op(I, cell, wa) : []];
      layers[2] = layers[0].length || layers[1].length ? op(D, base, [...layers[0], ...layers[1]]) : base;
      const t = tileOf(x + 4, z + 4);
      layers.forEach((paths, L) => {
        if (!paths.length) return;
        const c = new C.Clipper(),
          tree = new C.PolyTree();
        c.AddPaths(paths, C.PolyType.ptSubject, true);
        c.Execute(U, tree, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
        for (const ex of C.JS.PolyTreeToExPolygons(tree)) {
          if (Math.abs(C.Clipper.Area(ex.outer)) < 0.02 * S * S) continue;
          const flat = [],
            holes = [];
          for (const ring of [ex.outer, ...ex.holes]) {
            if (ring !== ex.outer) holes.push(flat.length / 2);
            for (const q of ring) flat.push(q.X / S, q.Y / S);
          }
          const g = t.g[L],
            first = g.v.length / 2,
            tri = earcut(flat, holes);
          for (let k = 0; k < flat.length; k += 2) {
            g.v.push(flat[k], flat[k + 1]);
            if (L === 2)
              g.t.push(landType(clamp(flat[k], x + 0.6, x + STEP - 0.6), clamp(flat[k + 1], z + 0.6, z + STEP - 0.6)));
          }
          for (const q of tri) g.i.push(first + q);
        }
      });
    }
  }
};
layGround();

// --- kerbs, following the road's outline
let BORDER = GROUND.map(fromC);
const offScene = (x, z) =>
  BORDER.reduce((n, p) => n ^ inside(p, x, z), 0) === 0 || BORDER.some((p) => polyDist(p, x, z) < 0.6);
// on the road of a bridge, or r metres beside it
const overRiver = (x, z, r) =>
  SPANS.some((f) => {
    const w = f.where(x, z);
    return w.d < f.half + r && w.s > -r && w.s < f.L + r;
  });
// on the tarmac that leads up to one
const atFoot = (x, z, what = 'tar') => SPANS.some((f) => f[what].some((r) => inside(r, x, z)));
let kerbLen = 0;
const layKerbs = () => {
  for (const ring of R) {
    const p = fromC(ring),
      main = (x, z) => (nearest(x, z, 13)?.e.c[2] ?? 3) < 2;
    for (let i = 0; i < p.length; i++) {
      const a = p[i],
        b = p[(i + 1) % p.length],
        L = dist(a, b),
        m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (L < 0.02 || offScene(...m) || overRiver(...m, 0)) continue;
      const paint = main(...m),
        n = Math.max(1, Math.round(L / (paint ? 1.25 : 5)));
      for (let k = 0; k < n; k++) {
        const q = (t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)],
          u = q(k / n),
          v = q((k + 1) / n);
        kerbLen += L / n;
        tileOf(...u).kerb.push([...u, ...v, paint ? 1 + (Math.floor(kerbLen / 1.25) % 2) : 0]);
      }
    }
  }
};
layKerbs();

// --- signals: group the map's signal points into junctions, then put one post on each approach
const SIG = [];
for (const e of nodesT)
  if (e.tags.highway === 'traffic_signals') {
    const q = nodes.get(e.id);
    if (!inPlay(...q) || OLD.theirPlay(...q) || !nearest(...q, 12)) continue;
    const g = SIG.find((s) => dist(s.c, q) < 38);
    if (g) {
      g.p.push(q);
      g.c = centroid(g.p);
    } else SIG.push({ p: [q], c: q });
  }
const deg = new Map();
edges.forEach((e) => {
  for (const n of [e.a, e.b]) {
    if (!deg.has(n)) deg.set(n, []);
    deg.get(n).push(e);
  }
});
for (const s of SIG) {
  const js = [...deg].filter(([n, l]) => l.length > 2 && dist(nodes.get(n), s.c) < 30 && l.some((e) => e.c[2] < 2));
  s.nodes = js.map(([n]) => n);
  s.app = [];
  const set = new Set(s.nodes);
  for (const [n, l] of js)
    for (const e of l) {
      if (e.c[2] > 2) continue;
      for (const end of [0, 1]) {
        if ((end ? e.b : e.a) !== n || (!end && e.one) || set.has(end ? e.a : e.b)) continue;
        const p = end ? e.p : [...e.p].reverse(),
          hw = end ? e.hw : [...e.hw].reverse();
        let i = p.length - 1,
          back = 0;
        while (i > 1 && (back < 9 || nearEdges(...p[i], 12).filter((q) => q.e !== e && q.d < q.hw + 3.2).length))
          back += dist(p[i], p[--i]);
        const L = e.len;
        if (L < 26 || back > 40) continue;
        const [tx, tz] = tangent(p, i);
        s.app.push({ x: p[i][0], z: p[i][1], tx, tz, hw: hw[i], back, edge: edges.indexOf(e), end });
      }
    }
}
const signals = SIG.filter((s) => s.app.length > 1).map((s, id) => {
  const a = s.app.sort((p, q) => Math.atan2(p.tz, p.tx) - Math.atan2(q.tz, q.tx));
  return {
    id,
    x: r2(s.c[0]),
    z: r2(s.c[1]),
    off: Math.round(rnd() * 20),
    app: a.map((q, k) => ({
      ...q,
      k,
      x: r2(q.x),
      z: r2(q.z),
      tx: r2(q.tx),
      tz: r2(q.tz),
      hw: r2(q.hw),
      back: r2(q.back),
    })),
  };
});

// --- paint on the road
const mark = (x, z, tx, tz, len, w, c, any) =>
  (any || !theirs(x, z)) && tileOf(x, z).mark.push([x, z, tx, tz, len / 2, w / 2, c]); // colours: 0 white, 1 yellow, 2 speed breaker, 3 tar patch, 4 manhole, 5 arrow
const clearOf = (e, x, z, m = 0.6) =>
  nearEdges(x, z, 15).every((q) => q.e === e || q.d > q.hw + m || (q.e.name === e.name && q.e.c === e.c));
const zebras = [];
const zebra = (x, z, tx, tz, hw) => {
  if (zebras.some((q) => dist(q, [x, z]) < 14)) return;
  zebras.push([x, z]);
  for (let l = -hw + 0.6; l < hw - 0.3; l += 1) mark(x - tz * l, z + tx * l, tx, tz, 3, 0.5, 0, true);
}; // beyond the barricades of an older part there are no crossings and no signals yet, so they are added there too
for (const s of signals)
  for (const a of s.app) {
    zebra(a.x + a.tx * 2.8, a.z + a.tz * 2.8, a.tx, a.tz, a.hw);
    mark(a.x, a.z, -a.tz, a.tx, a.hw * 2 - 0.6, 0.32, 0, true);
    if (a.hw > 4)
      for (const l of [-a.hw / 2, a.hw / 2]) {
        const x = a.x - a.tx * 9 - a.tz * l,
          z = a.z - a.tz * 9 + a.tx * l;
        mark(x, z, a.tx, a.tz, 3.2, 1.2, 5, true);
      }
  }
for (const e of nodesT)
  if (e.tags.highway === 'crossing') {
    const q = nodes.get(e.id);
    if (!inPlay(...q) || OLD.theirPlay(...q)) continue;
    const n = nearest(...q, 4);
    if (!n || n.e.c[2] > 1) continue;
    const a = n.e.p[n.i - 1],
      b = n.e.p[n.i],
      L = dist(a, b),
      t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    if (clearOf(n.e, ...q, 2)) zebra(...q, ...t, n.hw);
  }
// Where the way to a ramp has left its street, the lines of the street do not run on across it. l: metres to the right of the street, c: colour
const toRamp = (x, z, l, c) =>
  FLY.some((f) => {
    for (const { p, hw } of f.mouths)
      for (let i = 1; i < p.length; i++) {
        const [a, b] = [p[i - 1], p[i]];
        if (segNear(x, z, a, b).d > hw[i] - 0.1) continue;
        const o = ((z - a[1]) * (b[0] - a[0]) - (x - a[0]) * (b[1] - a[1])) / (dist(a, b) || 1);
        if (Math.abs(l - o) > 1.2) return true;
      }
    if (f.mouths.length || !c) return false;
    const w = f.where(x, z); // a street that leads straight up: no yellow lines of others in the middle of it
    return Math.abs(w.o) < f.half - 1.3 && Math.max(-w.s, w.s - f.L) > 0 && Math.max(-w.s, w.s - f.L) < 40;
  });
const onZebra = (x, z) => zebras.some((q) => dist(q, [x, z]) < 3.4);
for (const e of edges) {
  const imp = e.c[2];
  if (imp > 2) continue;
  const p = resample(e.p, 1.5),
    hwAt = (i) => {
      const f = (i / (p.length - 1)) * (e.hw.length - 1),
        k = Math.min(e.hw.length - 2, Math.floor(f));
      return lerp(e.hw[k], e.hw[k + 1], f - k);
    };
  const lanes = imp === 0 ? (e.c[0] > 6.3 ? [-1 / 2, 0, 1 / 2] : [-1 / 3, 1 / 3]) : e.one ? [0] : [0];
  let brk = 30 + rnd() * 40;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i],
      b = p[i + 1],
      L = dist(a, b);
    if (L < 0.2) continue;
    const t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L],
      m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
      hw = hwAt(i),
      put = (l, w, c, len = L + 0.02) => {
        const x = m[0] - t[1] * l,
          z = m[1] + t[0] * l;
        if (clearOf(e, x, z) && !onZebra(x, z) && !toRamp(x, z, l, c)) mark(x, z, ...t, len, w, c);
      };
    if (imp < 2) {
      for (const sd of [-1, 1]) put(sd * (hw - 0.45), 0.13, imp === 0 && sd > 0 ? 1 : 0);
      for (const l of lanes) if (i % 6 < 2) put(l * hw * (imp === 0 ? 0.98 : 1), 0.12, 0);
    } else if (i > brk && i < p.length - 14) {
      brk = i + 45 + rnd() * 60;
      if (clearOf(e, ...m, 4))
        for (let k = 0; k < 6; k++) {
          const l = -hw + ((k + 0.5) * hw) / 3;
          mark(m[0] - t[1] * l, m[1] + t[0] * l, ...t, 1.1, hw / 3, 2);
        }
    }
    if (rnd() < 0.045 / 1.5) {
      const l = (rnd() - 0.5) * hw * 1.4;
      mark(m[0] - t[1] * l, m[1] + t[0] * l, ...t, 1 + rnd() * 4, 0.7 + rnd() * 1.8, 3);
    }
    if (rnd() < 0.02) {
      const l = (rnd() < 0.5 ? -1 : 1) * hw * (0.25 + rnd() * 0.4);
      mark(m[0] - t[1] * l, m[1] + t[0] * l, ...t, 0.72, 0.72, 4);
    }
  }
}

// --- shopfronts: every wall that looks onto a road close by
const pois = osm
  .filter(
    (e) =>
      e.tags?.name &&
      (e.tags.shop ||
        e.tags.amenity ||
        e.tags.office ||
        e.tags.tourism === 'hotel' ||
        e.tags.leisure === 'fitness_centre') &&
      !/school|college|university|parking|toilets|police|library|kindergarten|community|social|monitoring|fuel|post_office|fire_station|theatre/.test(
        e.tags.amenity ?? '',
      ),
  )
  .map((e) => ({
    name: e.tags.name,
    kind: e.tags.shop ?? e.tags.amenity ?? 'office',
    p: e.type === 'node' ? nodes.get(e.id) : centroid(pts(e)),
  }))
  .filter((q) => inScene(...q.p));
const fronts = [];
for (const b of buildings) {
  b.f = [];
  b.e = [];
  const n = b.p.length;
  for (let i = 0; i < n; i++) {
    const a = b.p[i],
      c = b.p[(i + 1) % n],
      L = dist(a, c),
      nx = (c[1] - a[1]) / L,
      nz = -(c[0] - a[0]) / L,
      m = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
    let d = 1e9,
      st = null;
    for (let k = 1; k < 26; k += 0.5) {
      const v = at(m[0] + nx * k, m[1] + nz * k);
      if (v === 3 && k > 1.5) break;
      if (v === 2) {
        d = k;
        st = nearest(m[0] + nx * k, m[1] + nz * k, 14);
        break;
      }
    }
    const imp = st ? st.e.c[2] : 9;
    b.e.push(d);
    if (st && (b.walls?.[i] ?? L) > 3.2 && d < (imp === 0 ? 24 : imp === 1 ? 14 : 8))
      fronts.push({ b, i, a, c, L, nx, nz, d, imp, name: st.e.name, u: [] });
  }
}
for (const f of fronts) {
  const n = Math.max(1, Math.round((f.b.walls?.[f.i] ?? f.L) / (f.imp === 0 ? 5 : 4.4))),
    w = f.L / n;
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n;
    f.u.push({ f, k, w, x: lerp(f.c[0], f.a[0], t), z: lerp(f.c[1], f.a[1], t), s: -1 });
  }
}
const units = fronts.flatMap((f) => f.u); // an outline is counter-clockwise on the map, so units run from the second corner back to the first
const wanted = [];
for (const q of pois)
  for (const u of units) {
    const d = Math.hypot(u.x - q.p[0], u.z - q.p[1]);
    if (d < 26) wanted.push([d + u.f.imp * 5, q, u]);
  }
wanted.sort((a, b) => a[0] - b[0]);
const placed = new Set();
let matched = 0;
for (const [, q, u] of wanted)
  if (!placed.has(q) && u.s < 0) {
    placed.add(q);
    const seen = (u.f.b.seen ??= new Set());
    for (let k = 0; k < 12; k++) {
      u.s = signFor(q.name, q.kind, rnd(), SIGNS);
      if (!seen.has(u.s)) break;
    }
    seen.add(u.s);
    u.poi = q.name;
    matched++;
  }
// Boards chosen by hand, areas/<id>/shops.json. They change what a shop is called, never where shops are, so the rest of the city stays as it was.
const chosen = new Map();
for (const [x, z, id] of A.chosen.shops) {
  const u = units.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a)),
    s = boardOf(id, SIGNS);
  if (s < 0) throw Error(`areas/${ID}/shops.json: there is no board "${id}"`);
  if (Math.hypot(u.x - x, u.z - z) > 1 || chosen.has(u))
    throw Error(`areas/${ID}/shops.json: no shopfront for "${id}" at ${x}, ${z}`);
  chosen.set(u, s);
}
// A street that was gone through by hand is on the list with every shop it has, so there the list says which shops are open, and not the dice: a house that moves
// or goes would otherwise open and close others all over the area. In the older part the list names only some of a street.
const byHand = new Set(AUTO ? [...chosen.keys()].map((u) => u.f.name).filter(Boolean) : []),
  listed = AUTO ? new Set(chosen.keys()) : new Set();
const boardFor = (u) => chosen.get(u) ?? (twinOf(u.poi, SIGNS) >= 0 ? twinOf(u.poi, SIGNS) : u.s);
const street = (f) => (A.shops[f.name] ? A.shops[f.name] : f.imp === 0 ? 'jm' : f.imp === 1 ? 'mid' : 'lane');
let shopCount = 0;
const shopList = []; // every shopfront, for choosing boards by hand
for (const f of fronts) {
  const has = f.u.some((u) => u.s >= 0),
    P = f.b.k || f.b.a > 5200 ? 0 : { fc: 0.97, jm: 0.94, mid: has ? 0.75 : 0.42, lane: has ? 0.35 : 0.07 }[street(f)],
    go = has || rnd() < P;
  let prev = -1;
  for (const u of f.u)
    if (listed.has(u)) u.s = chosen.get(u);
    else if (byHand.has(f.name)) u.s = -1;
  const seen = (f.b.seen ??= new Set());
  for (const u of f.u) {
    if (u.s < 0 && go && P > 0 && rnd() < P && !byHand.has(f.name)) {
      for (let k = 0; k < 24; k++) {
        u.s = fillerSign(street(f), rnd(), rnd(), SIGNS);
        if (!seen.has(u.s)) break;
      }
      if (seen.size > 40) seen.clear();
      seen.add(u.s);
    }
    prev = u.s;
    if (u.s < 0) continue;
    shopCount++;
    f.b.shop = 1;
    const open = u.poi ? rnd() < 0.96 : rnd() < 0.8;
    u.o = open ? 1 : 0;
    const s = boardFor(u);
    chosen.delete(u);
    shopList.push([r2(u.x), r2(u.z), f.name ?? '', SIGNS[s].id ?? SIGNS[s].en, u.poi ?? '']);
    f.b.f.push([f.i, u.k, f.u.length, s, roomOf(SIGNS[s].cat), SIGNS[s].generic || SIGNS[s].filler ? u.o : 1, f.imp]); // a famous place is never found shut
    for (let k = 0.5; k < 9; k += 1)
      for (let l = -3; l <= 3; l++) {
        const c = cellAt(u.x + f.nx * k - f.nz * l, u.z + f.nz * k + f.nx * l);
        if (c >= 0) shopNear[c] = 1;
      }
  }
}

if (chosen.size)
  throw Error(
    `areas/${ID}/shops.json: boards for shopfronts that are empty now: ${[...chosen].map(([u, s]) => `"${SIGNS[s].id ?? SIGNS[s].en}" at ${u.x.toFixed(2)}, ${u.z.toFixed(2)}`).join('; ')}`,
  );

// --- where things stand. `block` keeps them from overlapping.
const taken = new Map(),
  hitAny = (x, z, r) => {
    const G = 8;
    for (let i = Math.floor((x - r - 4) / G); i <= Math.floor((x + r + 4) / G); i++)
      for (let j = Math.floor((z - r - 4) / G); j <= Math.floor((z + r + 4) / G); j++)
        for (const q of taken.get(`${i},${j}`) ?? []) if (Math.hypot(q[0] - x, q[1] - z) < r + q[2]) return true;
    return false;
  },
  take = (x, z, r) => {
    const k = `${Math.floor(x / 8)},${Math.floor(z / 8)}`;
    if (!taken.has(k)) taken.set(k, []);
    taken.get(k).push([x, z, r]);
  };
const ring = (x, z, r, ok) => {
    for (let k = 0; k < 8; k++)
      if (!ok.includes(at(x + Math.cos(k * 0.785) * r, z + Math.sin(k * 0.785) * r))) return false;
    return ok.includes(at(x, z));
  },
  prop = (kind, x, z, h, o = {}) => {
    tileOf(x, z).prop.push([kind, x, z, h, o.s ?? 1, o.hue ?? rnd()]);
  },
  tryProp = (kind, x, z, h, r, ok, o) => {
    if (theirs(x, z) || keepFree('prop', x, z) || onIsland(x, z) || hitAny(x, z, r) || !ring(x, z, r * 0.8, ok))
      return false;
    take(x, z, r);
    prop(kind, x, z, h, o);
    return true;
  };
const along = (e, step, fn, from = 6) => {
  const p = resample(e.p, 1),
    n = p.length;
  for (let i = Math.floor(from); i < n - 5;) {
    const t = tangent(p, i),
      f = (i / (n - 1)) * (e.hw.length - 1),
      k = Math.min(e.hw.length - 2, Math.floor(f));
    i += Math.max(1, Math.round(fn(p[i], t, lerp(e.hw[k], e.hw[k + 1], f - k), i) || step));
  }
};
// petrol pumps
const found = crossing.loose.map((q) => ({ k: 'seam', x: q.x, z: q.z, t: q.name })),
  landmarks = []; // found: what could not be done well, for the list of things to do
for (const f of FUEL) {
  if (!inScene(...f)) continue;
  let best = null;
  for (let a = 0; a < 6.28; a += 0.2)
    for (let d = 0; d < 14; d += 2) {
      const x = f[0] + Math.cos(a) * d,
        z = f[1] + Math.sin(a) * d,
        n = nearest(x, z, 24);
      if (!n) continue;
      const p = n.e.p[n.i - 1],
        q = n.e.p[n.i],
        L = dist(p, q),
        t = [(q[0] - p[0]) / L, (q[1] - p[1]) / L];
      let bad = 0;
      for (let u = -8; u <= 8; u += 2)
        for (let v = -5; v <= 5; v += 2) {
          const c = at(x + t[0] * u - t[1] * v, z + t[1] * u + t[0] * v);
          if (c === 3) bad += 3;
          if (c === 2) bad += 2;
        }
      const sc = bad + d * 0.2 + n.d * 0.1;
      if (!best || sc < best.sc) best = { sc, bad, x, z, t };
    }
  if (best && best.bad < 12) {
    const n = nearest(best.x, best.z, 24),
      q = n.e.p[n.i];
    landmarks.push({
      k: 'pump',
      x: best.x,
      z: best.z,
      h: Math.atan2(best.t[1], best.t[0]),
      v: landmarks.length % 2,
      side: (q[0] - best.x) * -best.t[1] + (q[1] - best.z) * best.t[0] < 0 ? -1 : 1,
    });
    /* which side the road is on */ const l = landmarks.at(-1),
      board = (u, w) => {
        // the frame of the model: u along the street, w towards it
        const [tx, tz] = best.t;
        return [best.x + (tx * u - tz * w) * l.side, best.z + (tz * u + tx * w) * l.side];
      },
      stands = (u, w) => ring(...board(u, w), 1.5, [0, 1, 4, 5]);
    // the tower with the prices stands beside the tarmac, as near as it can to where the model has it
    if (AUTO && !stands(9.9, 6.1)) {
      let m = null;
      for (let u = -13; u <= 13; u += 0.5)
        for (let w = -6; w <= 8; w += 0.5) {
          const d = Math.hypot(Math.abs(u) - 9.9, w - 6.1);
          if ((Math.abs(u) > 7.5 || Math.abs(w) > 5) && (!m || d < m.d) && stands(u, w)) m = { d, t: [u, w] };
        }
      if (m) l.t = m.t;
    }
    for (let u = -8; u <= 8; u += 2.5)
      for (let v = -5; v <= 5; v += 2.5)
        take(best.x + best.t[0] * u - best.t[1] * v, best.z + best.t[1] * u + best.t[0] * v, 1.6);
  }
}
{
  const tag = (k, x, z, h = 0) => landmarks.push({ k, x, z, h }),
    poi = (re) =>
      osm.find(
        (e) =>
          re.test(e.tags?.name ?? '') &&
          (e.type === 'node' ? inScene(...nodes.get(e.id)) : e.nodes && inScene(...nodes.get(e.nodes[0]))),
      ),
    xy = (e) => (e.type === 'node' ? nodes.get(e.id) : centroid(pts(e)));
  for (const [re, k, r] of A.find) {
    const e = poi(new RegExp(re, 'i'));
    if (!e) continue;
    tag(k, ...xy(e));
    if (r) take(...xy(e), r);
  }
}
for (const b of buildings)
  if (b.k) landmarks.push({ k: b.k, x: b.c[0], z: b.c[1], h: b.k === 'fergusson' ? 0.03 : 0, p: b.p.flat().map(r2) });
for (const { keep = [], ...l } of A.landmarks) {
  landmarks.push(l);
  for (const q of keep) take(...q);
}
// pillars of a metro line found in the map stand beside the tarmac, never on it. Where the two halves of the road are drawn too close for a divider, they stand on the footpath, up to 10 m beside the track, and the model gives them an arm.
for (const q of LINE.sites)
  if (q.pier)
    q.pier = q.pier
      .map(([x, z]) => {
        if (onRamp(x, z)) return [x, z]; // it stands in the middle of the ramp
        const free = (u, v) =>
          [0, 0.7, 1.1].every((r) =>
            [0, 1, 2, 3, 4, 5].every(
              (k) => ![2, 3].includes(at(u + Math.cos(k * 1.047) * r, v + Math.sin(k * 1.047) * r)),
            ),
          );
        for (let d = 0; d <= 10; d += 0.5)
          for (const [l, a] of [
            [d, 0],
            [-d, 0],
            [d, 4],
            [-d, 4],
            [d, -4],
            [-d, -4],
          ]) {
            const u = x - Math.sin(q.h) * l + Math.cos(q.h) * a,
              v = z + Math.cos(q.h) * l + Math.sin(q.h) * a;
            if (free(u, v)) return [r2(u), r2(v)];
          }
        found.push({ k: 'pier', x, z });
        return null;
      })
      .filter(Boolean);
const carriers = LINE.sites.flatMap((q) => q.pier ?? []);
for (const f of FLY) landmarks.push(...f.pieces(f.piers ? [] : carriers));
for (const f of CROSS) landmarks.push(...f.pieces());
// a station over a divided road stands on one row of legs in the middle, not on two rows beside the track
for (const q of LINE.sites)
  if (q.k === 'station') {
    q.legs = [];
    for (let u = -60; u <= 60; u += 2.5) {
      const x = q.x + Math.cos(q.h) * u,
        z = q.z + Math.sin(q.h) * u;
      if (
        (q.legs.length && u - q.legs.at(-1) < 14) ||
        [0, 0.8, 1.2].some((r) =>
          [0, 1, 2, 3, 4, 5].some((k) => [2, 3].includes(at(x + Math.cos(k * 1.047) * r, z + Math.sin(k * 1.047) * r))),
        )
      )
        continue;
      q.legs.push(u);
      take(x, z, 1.3);
    }
    if (q.legs.length < 4) {
      delete q.legs;
      // the street runs under one side of it: two rows then, each leg wherever there is no tarmac
      q.posts = [];
      const row = (from) => {
        for (let u = -60; u <= 60; u += 15)
          for (const s of [-1, 1]) {
            if (q.posts.some((p) => p[0] === u && p[1] * s > 0)) continue;
            const w = from
              .map((d) => d * s)
              .find((d) =>
                [0, 0.7, 1.1].every((r) =>
                  [0, 1, 2, 3, 4, 5].every((k) => {
                    const a = u + Math.cos(k * 1.047) * r,
                      b = d + Math.sin(k * 1.047) * r;
                    return ![2, 3].includes(
                      at(q.x + Math.cos(q.h) * a - Math.sin(q.h) * b, q.z + Math.sin(q.h) * a + Math.cos(q.h) * b),
                    );
                  }),
                ),
              );
            if (w === undefined) continue;
            q.posts.push([u, w]);
            take(q.x + Math.cos(q.h) * u - Math.sin(q.h) * w, q.z + Math.sin(q.h) * u + Math.cos(q.h) * w, 1.2);
          }
      };
      row([9.5, 10.5, 8.5, 11.5, 7.5, 6.5, 5.5, 4.5, 3.5]);
      if (q.posts.length < 6) row([12.5, 13.5, 14.5, 2.5, 1.5, 0]); // over a wide road only its edges are left
      if (q.posts.length < 9) found.push({ k: 'legs', x: q.x, z: q.z, t: q.en });
    }
  }
// the researched sites correct what the map data says, and add what it does not have
for (const q of SITES) {
  const i = landmarks.findIndex((l) => l.k === q.k && Math.hypot(l.x - q.x, l.z - q.z) < 25),
    { ...o } = q;
  if (i < 0) landmarks.push(o);
  else landmarks[i] = LINE.sites.includes(q) ? { ...o, ...landmarks[i] } : { ...landmarks[i], ...o }; // what is written by hand wins
  if (roomFor(q)) take(q.x, q.z, roomFor(q));
  if (['chowk', 'deccansign', 'jmgate', 'statue'].includes(q.k)) take(q.x, q.z, 3.4);
  for (const [x, z] of q.pier ?? []) take(x, z, q.k === 'metro' ? 2.2 : 0.8);
  if (q.k === 'busstand') {
    const b = two(q.p),
      xs = b.map((v) => v[0]),
      zs = b.map((v) => v[1]);
    for (let x = Math.min(...xs); x < Math.max(...xs); x += 3)
      for (let z = Math.min(...zs); z < Math.max(...zs); z += 3) if (inside(b, x, z)) take(x, z, 1.8);
  }
}
// the women's stalls. Not on any map: both sides of a lane like Hongkong Lane, and wherever the footpath of a road like FC Road has room (after the trees, below)
let thekas = 0;
const theka = (x, z, h, v, d) => {
  landmarks.push({ k: 'theka', x: r2(x), z: r2(z), h: r2(h), v, d });
  /* d: how much light it adds; packed together they share */ take(x, z, 1.35);
  thekas++;
};
for (const lane of A.lanes) {
  const a = lane.p[0],
    b = lane.p.at(-1),
    L = dist(a, b),
    t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L],
    spot = (s, l = 0) => [a[0] + t[0] * s - t[1] * l, a[1] + t[1] * s + t[0] * l];
  // the lane begins where the footpath of the street at that end stops, over its whole width. On the map its line runs on to the middle of the street.
  const begins = (from) => {
      for (let d = 0; d < L / 2; d += 0.25)
        if (
          [-2.6, 0, 2.6].every((l) => {
            const n = nearest(...spot(from ? L - d : d, l), 15);
            return !n || n.d > n.hw + n.e.c[1] + 0.2;
          })
        )
          return d;
      return L / 2;
    },
    s0 = begins(0),
    s1 = L - begins(1),
    h = Math.atan2(t[1], t[0]);
  if (lane.gate)
    for (const [s, out] of [
      [s0, h + Math.PI],
      [s1, h],
    ]) {
      const [x, z] = spot(s);
      landmarks.push({ k: lane.gate, x: r2(x), z: r2(z), h: r2(out), len: Math.min(25, r2((s1 - s0) / 2)) });
    }
  if (lane.stalls)
    for (const sd of [-1, 1])
      for (let s = s0 + 2.8, i = 0; s < s1 - 2; s += 2.75, i++) {
        const [x, z] = spot(s, 2.95 * sd);
        if (at(x, z) !== 3 && ring(x, z, 1, [0, 1, 4, 5]))
          theka(
            x,
            z,
            Math.atan2(-t[0] * sd, t[1] * sd),
            (i * 5 + (sd > 0 ? 2 : 0)) % 6,
            (i + (sd > 0 ? 1 : 0)) % 2 ? 0 : 0.45,
          );
      }
  for (let s = 1; s < L; s += 2) take(...spot(s), 0.9);
}
// public places carry their real names (businesses never do): [lettering, where it is, colour, half width of the board]. The board goes where its ground meets the nearest street.
const PUBLIC = A.public;
let named = 0;
for (const entry of PUBLIC) {
  const [t, px, pz, c, w = 2.3] = Array.isArray(entry) ? entry : [entry.mr, entry.x, entry.z, entry.c ?? 0, entry.w];
  let best = null;
  for (const e of edges) {
    if (e.c[2] > 2) continue;
    e.p.forEach((q, i) => {
      const d = dist(q, [px, pz]);
      if (d > 130) return;
      const [tx, tz] = tangent(e.p, i),
        sd = Math.sign((pz - q[1]) * tx - (px - q[0]) * tz) || 1;
      for (const o of [0.5, 1.2, 2]) {
        const l = e.hw[i] + e.c[1] + o,
          x = q[0] - tz * l * sd,
          z = q[1] + tx * l * sd,
          score = dist([x, z], [px, pz]) + e.c[2] * 14 + o * 4;
        if (score > (best?.score ?? 1e9) || !inPlay(...q) || theirs(x, z) || !clearOf(e, x, z, 3)) continue;
        if (
          [-1, -0.5, 0, 0.5, 1].some(
            (k) => [2, 3].includes(at(x + tx * k * w, z + tz * k * w)) || hitAny(x + tx * k * w, z + tz * k * w, 0.35),
          ) ||
          keepFree('prop', x, z) ||
          onIsland(x, z)
        )
          continue;
        best = { score, x, z, h: Math.atan2(-tx * sd, tz * sd), tx, tz };
      }
    });
  }
  if (!best) {
    console.log('no room for the board', t);
    found.push({ k: 'noroom', t, x: px, z: pz });
    continue;
  }
  landmarks.push({ k: 'naav', t, x: r2(best.x), z: r2(best.z), h: r2(best.h), c, w });
  for (const k of [-0.8, 0, 0.8]) take(best.x + best.tx * k * w, best.z + best.tz * k * w, 0.9);
  named++;
}
// road name boards, on a post at the corner where a named road begins
const mine = (e) => e.p.filter((q) => !theirs(...q)).length / e.p.length; // what lies in an older part has its boards there
const keys = AUTO
    ? [
        ...edges
          .filter((e) => e.name && nameFor(e.name)[0] && e.p.some((q) => inPlay(...q))) // nobody gets to read a board behind the barricades
          .reduce((m, e) => m.set(e.name, (m.get(e.name) ?? 0) + e.len * mine(e) * [4, 2, 1, 0.3][e.c[2]]), new Map()),
      ]
        .filter((q) => q[1] > 0)
        .sort((a, b) => b[1] - a[1])
        .map((q) => q[0])
        .filter((n, i, l) => l.findIndex((o) => nameFor(o)[0] === nameFor(n)[0]) === i)
        .slice(0, ROADS_MOST)
    : Object.keys(ROADS),
  boards = [];
// halves: the other half of a divided street is not in the way
const title = (e) => e.name && nameFor(e.name)[0];
const nameBoards = (skip, halves) => {
  for (const [n, l] of deg)
    for (const e of l) {
      const k = keys.indexOf(e.name);
      if (
        k < 0 ||
        skip.has(k) ||
        l.length < 3 ||
        l.every((q) => q.name === e.name) ||
        boards.some((q) => q.k === k && dist(q.c, nodes.get(n)) < 90)
      )
        continue;
      const p = e.a === n ? e.p : [...e.p].reverse();
      for (let i = 1; i < p.length - 1; i++) {
        if (nearEdges(...p[i], 14).some((q) => q.e !== e && q.d < q.hw + 1.5 && !(halves && title(q.e) === title(e))))
          continue;
        const t = tangent(p, i),
          hw = e.hw[e.a === n ? i : e.hw.length - 1 - i];
        // the board is two metres wide: on a narrow divider it would hang into the lane beyond, so then it stands on the other side
        for (const o of AUTO ? [0.9, -0.9, 1.4, -1.4] : [0.9]) {
          const far = o + Math.sign(o) * hw,
            x = p[i][0] + t[1] * far,
            z = p[i][1] - t[0] * far,
            clear = (k) => !nearEdges(x + t[1] * k, z - t[0] * k, 14).some((q) => q.e !== e && q.d < q.hw + 0.3);
          if (!inPlay(...p[i]) || theirs(x, z) || ![0, 1, 5].includes(at(x, z)) || hitAny(x, z, 0.8)) continue;
          if (AUTO && !(clear(1) && clear(-1))) continue;
          take(x, z, 0.8);
          boards.push({ k, c: nodes.get(n) });
          tileOf(x, z).misc.push(['road', x, z, Math.atan2(-t[1], -t[0]), k]);
          break;
        }
        break;
      }
    }
};
nameBoards(new Set(), false);
if (AUTO) nameBoards(new Set(boards.map((q) => q.k)), true); // a street that has none yet
// lamps
let lampCount = 0;
const lamp = (x, z, tx, tz, reach, kind) => {
  if (
    theirs(x, z) ||
    keepFree('lamp', x, z) ||
    FLY.some((f) => f.where(x, z).d < f.half + 0.3) ||
    hitAny(x, z, 0.9) ||
    at(x, z) === 2 ||
    at(x, z) === 3
  )
    return;
  if (tileOf(x, z).lamp.some((l) => Math.hypot(l[0] - x, l[1] - z) < 9)) return;
  take(x, z, 0.5);
  lampCount++;
  tileOf(x, z).lamp.push([x, z, tx, tz, reach, kind]);
};
for (const e of edges) {
  if (e.c[2] > 2) continue;
  const gap = [15, 21, 27][e.c[2]];
  let sd = 1;
  along(
    e,
    gap,
    (q, t, hw, i) => {
      if (!inScene(...q)) return 6;
      const o = hw + (e.c[2] === 2 ? 0.45 : 0.6),
        x = q[0] - t[1] * o * sd,
        z = q[1] + t[0] * o * sd;
      if (clearOf(e, x, z, 0.4)) lamp(x, z, t[1] * sd, -t[0] * sd, e.c[2] === 2 ? 1.5 : Math.min(3, hw * 0.45), e.c[2]);
      sd = e.c[2] === 2 ? sd : -sd;
      return gap;
    },
    8,
  );
}
for (const [x, z, a] of A.lamps) lamp(x, z, Math.cos(a), Math.sin(a), 0.5, 3);
// signal posts stand on the left, as in India
for (const s of signals)
  for (const a of s.app)
    for (const sd of [-1, 1]) {
      let o = a.hw + 0.55,
        x,
        z,
        d = 0;
      for (; d < 7; d += 0.4) {
        x = a.x - a.tz * (o + d) * sd;
        z = a.z + a.tx * (o + d) * sd;
        if (at(x, z) !== 2) break;
      }
      if (d >= 7 || at(x, z) === 3) continue;
      o += d;
      take(x, z, 0.7);
      tileOf(x, z).sig.push([x, z, a.tx, a.tz, s.id, a.k, sd, o]);
    }
// trees: the surveyed ones, then what the streets really have between them
let treeCount = 0;
const onWall = (x, z) => {
  let foot = 0,
    land = 0;
  for (let k = 0; k < 12; k++)
    for (const r of [0.6, 1.1]) {
      const c = at(x + Math.cos(k * 0.5236) * r, z + Math.sin(k * 0.5236) * r);
      if (c === 1) foot = 1;
      else if (c !== 2) land = 1;
    }
  return foot && land;
}; // walls run where footpath meets land
const tree = (x, z, kind, r = 2.6) => {
  if (theirs(x, z)) return false;
  if (onWall(x, z)) {
    let ok = 0;
    for (let d = 0.5; d < 2.3 && !ok; d += 0.45)
      for (let k = 0; k < 8 && !ok; k++) {
        const u = x + Math.cos(k * 0.785) * d,
          v = z + Math.sin(k * 0.785) * d;
        if (at(u, v) !== 2 && at(u, v) !== 3 && !onWall(u, v)) {
          x = u;
          z = v;
          ok = 1;
        }
      }
    if (!ok) return false;
  }
  if (
    hitAny(x, z, r) ||
    keepFree('tree', x, z) ||
    inSite(x, z, 2) ||
    inFore(x, z) ||
    underDeck(x, z) ||
    [2, 3].includes(at(x, z)) ||
    !ring(x, z, 0.8, [0, 1, 4, 5])
  )
    return false;
  take(x, z, 1.1);
  treeCount++;
  tileOf(x, z).tree.push([x, z, kind, rnd()]);
  return true;
};
for (const [x, z] of A.trees) tree(x, z, 0, 1.5);
for (const e of nodesT)
  if (e.tags.natural === 'tree') {
    let [x, z] = nodes.get(e.id);
    if (!inScene(x, z)) continue;
    const n = nearest(x, z, 14);
    if (n && n.d < n.hw + 0.9) {
      const p = n.e.p[n.i - 1],
        q = n.e.p[n.i],
        L = dist(p, q) || 1,
        sx = -(q[1] - p[1]) / L,
        sz = (q[0] - p[0]) / L,
        sd = Math.sign((x - p[0]) * sx + (z - p[1]) * sz) || 1,
        k = n.hw + 1.4;
      const m = [lerp(p[0], q[0], n.t), lerp(p[1], q[1], n.t)];
      x = m[0] + sx * k * sd;
      z = m[1] + sz * k * sd;
    }
    tree(x, z, 0, 2);
  }
for (const e of edges) {
  if (e.c[2] > 2) continue;
  for (const sd of [-1, 1])
    along(
      e,
      16,
      (q, t, hw) => {
        const imp = e.c[2],
          o = hw + [1.5, 1.35, 1.9][imp] + rnd() * [0.6, 0.4, 3][imp],
          x = q[0] - t[1] * o * sd,
          z = q[1] + t[0] * o * sd;
        if (inScene(x, z) && clearOf(e, x, z, 2) && rnd() < [0.9, 0.8, 0.5][imp]) tree(x, z, 0, [5.5, 5.5, 4.5][imp]);
        return [13, 17, 19][imp] + rnd() * 9;
      },
      5 + rnd() * 9,
    );
}
for (let k = 0; k < Math.round((14000 * RW * RH) / (1624 * 1704)); k++) {
  const x = BOX.x0 + rnd() * RW,
    z = BOX.z0 + rnd() * RH,
    c = at(x, z);
  if (
    !inScene(x, z) ||
    (c !== 4 && c !== 5 && c !== 0) ||
    shopNear[cellAt(x, z)] ||
    FUEL.some((f) => dist(f, [x, z]) < 18)
  )
    continue;
  if (c === 0 && rnd() < 0.72) continue;
  tree(x, z, c === 4 ? 0 : rnd() < 0.3 ? 1 : 0, c === 4 ? 8 : c === 5 ? 9 : 5);
}
// stalls along a road, for FC Road from Goodluck Chowk to the college gate and a little beyond: they back onto a compound wall, or stand along the kerb facing the shops
for (const {
  road,
  z: [z0, z1],
} of A.stalls) {
  let v = 0;
  const gap = { '-1': 0, 1: 0 };
  for (const e of edges.filter((q) => q.name === road).sort((a, b) => b.p[0][1] - a.p[0][1])) {
    for (const sd of [-1, 1]) {
      along(e, 3, (q, t, hw) => {
        if (q[1] > z1 || q[1] < z0 || gap[sd] < 0) {
          gap[sd]++;
          return 3;
        }
        const X = (l) => [q[0] - t[1] * l * sd, q[1] + t[0] * l * sd],
          shop = shopNear[Math.max(0, cellAt(...X(hw + 5.5)))] || shopNear[Math.max(0, cellAt(...X(hw + 3.5)))],
          out = Math.atan2(-t[0] * sd, t[1] * sd),
          [x, z] = X(shop ? hw + 1.35 : hw + 2.75);
        if (
          !inScene(x, z) ||
          !clearOf(e, x, z, 3) ||
          hitAny(x, z, 1.3) ||
          !ring(x, z, 0.85, [0, 1, 5]) ||
          keepFree('prop', x, z) ||
          inSite(x, z, 2) ||
          onZebra(...X(hw - 1))
        )
          return 2;
        theka(x, z, shop ? out + Math.PI : out, (v = (v + 1 + Math.floor(rnd() * 4)) % 6));
        if (++gap[sd] >= 2 + rnd() * 3) gap[sd] = -Math.round((shop ? 13 : 9) + rnd() * 7);
        return 3;
      });
    }
  }
}
// bus stops, stalls, post boxes, parked vehicles
const bikes = ['scooter', 'scooter', 'moped', 'pulsar', 'classic', 'moped'],
  cars = ['hatch', 'sedan', 'nano', 'hatch', 'sedan', 'amby', 'fiat', 'retro'];
let parked = 0;
const stopAt = (name, frac) => {
  const l = edges.filter((e) => e.name === name).flatMap((e) => e.p.map((q, i) => [q, tangent(e.p, i), e.hw[i], e])),
    k = l[Math.floor(l.length * frac)];
  if (!k) return;
  const [q, t, hw, e] = k;
  for (const sd of [-1, 1])
    for (let s = -20; s <= 20; s += 2) {
      const o = hw + 2.3,
        x = q[0] + t[0] * s + t[1] * o * -sd,
        z = q[1] + t[1] * s - t[0] * o * -sd;
      if (clearOf(e, x, z, 1) && tryProp('busstop', x, z, Math.atan2(-t[0] * sd, t[1] * sd), 2.1, [0, 1])) return;
    }
};
for (const [name, f] of A.busStops ?? []) stopAt(name, f);
// a new area: a shelter at the stops the map knows, on the footpath next to them
if (!A.busStops) {
  const had = [];
  for (const s of nodesT) {
    if (s.tags.highway !== 'bus_stop') continue;
    const c = nodes.get(s.id),
      n = inScene(...c) && nearest(...c, 24);
    if (!n || n.e.c[2] > 2 || had.some((q) => dist(q, c) < 45)) continue;
    const p = n.e.p,
      sd0 = Math.sign((c[1] - p[n.i][1]) * tangent(p, n.i)[0] - (c[0] - p[n.i][0]) * tangent(p, n.i)[1]) || 1;
    let done = false;
    for (const sd of [sd0, -sd0])
      for (let k = 0; k <= 4 && !done; k++)
        for (const i of [n.i - k, n.i + k]) {
          if (done || i < 1 || i >= p.length - 1) continue;
          const t = tangent(p, i),
            o = n.e.hw[i] + 2.3,
            x = p[i][0] - t[1] * o * sd,
            z = p[i][1] + t[0] * o * sd;
          if (clearOf(n.e, x, z, 1) && tryProp('busstop', x, z, Math.atan2(-t[0] * sd, t[1] * sd), 2.1, [0, 1])) {
            done = true;
            had.push(c);
          }
        }
    if (!done) found.push({ k: 'busstop', x: c[0], z: c[1], t: s.tags.name ?? '' });
  }
}
const heading = (t) => Math.atan2(t[1], t[0]);
for (const e of edges) {
  const imp = e.c[2];
  if (imp > 2) continue;
  for (const sd of [-1, 1]) {
    along(
      e,
      10,
      (q, t, hw) => {
        const o = hw + [2.7, 1.9, 1.2][imp],
          X = (s, l) => [q[0] + t[0] * s - t[1] * l * sd, q[1] + t[1] * s + t[0] * l * sd],
          c = X(0, o),
          near = shopNear[Math.max(0, cellAt(...X(0, o + 2)))];
        if (!inScene(...c) || !clearOf(e, ...c, 1.5)) return 5;
        const toRoad = Math.atan2(-t[0] * sd, t[1] * sd),
          r = rnd();
        if (
          near &&
          imp < 2 &&
          r < 0.13 &&
          tryProp(['bhel', 'bhel', 'stall'][Math.floor(rnd() * 3)], ...X(0, o + 0.1), toRoad, 1.35, [0, 1])
        )
          return 6;
        if (r > 0.97 && tryProp('postbox', ...X(0, hw + 1), toRoad, 0.4, [0, 1])) return 4;
        if (r > 0.945 && r < 0.97 && tryProp('dpbox', ...X(0, o + 0.8), toRoad, 0.8, [0, 1])) return 4;
        if (r > 0.92 && r < 0.945 && tryProp('bench', ...X(0, o + 0.5), toRoad, 1, [0, 1, 4])) return 4;
        if (r > 0.905 && r < 0.92 && tryProp('dog', ...c, rnd() * 6, 0.5, [0, 1])) return 3;
        if (r < (near ? 0.5 : 0.2)) {
          const n = 2 + Math.floor(rnd() * rnd() * 9),
            k = bikes[Math.floor(rnd() * bikes.length)];
          let s = 0;
          for (let j = 0; j < n; j++, s += 0.82) {
            const b = X(s, imp === 0 ? hw + 2.75 : imp === 1 ? hw + 1.45 : hw + 0.75);
            if (!clearOf(e, ...b, 1.2)) break;
            if (
              tryProp(
                rnd() < 0.6 ? k : bikes[Math.floor(rnd() * bikes.length)],
                ...b,
                toRoad + (rnd() - 0.5) * 0.22 + 0.25 * sd,
                0.36,
                [0, 1],
              )
            )
              parked++;
          }
          return s + 3 + rnd() * 12;
        }
        if (imp > 0 && r < 0.62) {
          const b = X(2.4, hw + (imp === 1 ? 1.15 : 0.95));
          if (
            clearOf(e, ...b, 2.5) &&
            ring(...X(0.7, hw + 1), 0.6, [0, 1, 5]) &&
            ring(...X(4.1, hw + 1), 0.6, [0, 1, 5]) &&
            !hitAny(...X(0.9, hw + 1), 0.95) &&
            !hitAny(...X(3.9, hw + 1), 0.95) &&
            tryProp(
              cars[Math.floor(rnd() * cars.length)],
              ...b,
              heading(t) + (rnd() < 0.5 ? Math.PI : 0),
              0.95,
              [0, 1, 5],
            )
          ) {
            take(...X(0.9, hw + 1), 0.9);
            take(...X(3.9, hw + 1), 0.9);
            parked++;
            return 7;
          }
        }
        return 3 + rnd() * 6;
      },
      5 + rnd() * 5,
    );
  }
}
for (const {
  what,
  at: [x, z],
  step: [dx, dz],
  n,
  gap = 1e9,
  h,
} of A.parking)
  for (let i = 0; i < n; i++)
    if (
      what === 'bikes'
        ? i % gap !== gap - 1 &&
          tryProp(bikes[Math.floor(rnd() * bikes.length)], x + i * dx, z + i * dz, h + (rnd() - 0.5) * 0.15, 0.36, [1])
        : tryProp(cars[Math.floor(rnd() * cars.length)], x + i * dx, z + i * dz, h, 0.95, [1])
    )
      parked++;
for (const [k, x, z, h] of A.props) tryProp(k, x, z, h, 1.35, [1]);

// people: a queue at every cart and bus stop, and a few outside the shops. They face what they came for.
let people = 0;
const person = (x, z, h) => {
  if (tryProp(`person${rnd() < 0.08 ? 0 : 1 + Math.floor(rnd() * 5)}`, x, z, h + (rnd() - 0.5) * 0.7, 0.3, [0, 1, 5]))
    people++;
};
for (const [k, x, z, h] of [...tiles.values()].flatMap((t) => t.prop)) {
  if (k === 'bhel' || k === 'stall')
    for (let i = 0, n = 2 + Math.floor(rnd() * 3); i < n; i++) {
      const a = h + Math.PI + (i - (n - 1) / 2) * 0.62 + (rnd() - 0.5) * 0.2,
        d = 1.95 + rnd() * 0.5;
      person(x + Math.cos(a) * d, z + Math.sin(a) * d, a + Math.PI);
    }
  if (k === 'busstop')
    for (let i = 0; i < 4; i++) {
      const l = (i - 1.5) * 0.95 + (rnd() - 0.5) * 0.3,
        d = 1.15 + rnd() * 0.35;
      person(x + Math.cos(h) * d - Math.sin(h) * l, z + Math.sin(h) * d + Math.cos(h) * l, h);
    }
}
for (const e of edges) {
  if (e.c[2] > 2) continue;
  for (const sd of [-1, 1])
    along(
      e,
      11,
      (q, t, hw) => {
        const o = hw + e.c[1] * (0.45 + rnd() * 0.4),
          X = (s, l) => [q[0] + t[0] * s - t[1] * l * sd, q[1] + t[1] * s + t[0] * l * sd],
          near = shopNear[Math.max(0, cellAt(...X(0, o + 2)))];
        if (!inScene(...X(0, o)) || !clearOf(e, ...X(0, o), 1) || rnd() > (near ? 0.42 : 0.07)) return 8;
        const n = 1 + Math.floor(rnd() * 3),
          toRoad = Math.atan2(-t[0] * sd, t[1] * sd),
          mid = X(0.5, o);
        for (let i = 0; i < n; i++) {
          const p = X(i * 1.05, o + (rnd() - 0.5) * 0.7);
          person(...p, n > 1 ? Math.atan2(mid[1] - p[1], mid[0] - p[0]) : toRoad + (near && rnd() < 0.5 ? Math.PI : 0));
        }
        return 7 + rnd() * 9;
      },
      4 + rnd() * 6,
    );
}
// women shopping at the stalls, and someone minding each one
for (const l of landmarks)
  if (l.k === 'theka') {
    const X = (u, w) => [l.x + Math.sin(l.h) * u + Math.cos(l.h) * w, l.z - Math.cos(l.h) * u + Math.sin(l.h) * w],
      n = rnd() < 0.25 ? 0 : 1 + Math.floor(rnd() * 2.2);
    for (let i = 0; i < n; i++) {
      const u = (i - (n - 1) / 2) * 0.72 + (rnd() - 0.5) * 0.3,
        [x, z] = X(u, 1.5 + rnd() * 0.25);
      if (at(x, z) !== 2 && at(x, z) !== 3)
        (prop(
          [1, 3, 1, 1, 5][Math.floor(rnd() * 5)] === 1 ? 'person1' : rnd() < 0.5 ? 'person3' : 'person5',
          x,
          z,
          l.h + Math.PI + (rnd() - 0.5) * 0.6,
        ),
          people++);
    }
    if (rnd() < 0.6) {
      const [x, z] = X(1.45 * (rnd() < 0.5 ? -1 : 1), 0.2);
      if (at(x, z) !== 2 && !hitAny(x, z, 0.1))
        (prop(`person${rnd() < 0.5 ? 2 : 4}`, x, z, l.h + (rnd() - 0.5)), people++);
    }
  }
for (const {
  at: [x, z],
  size: [w, d],
  slant = 0,
  n,
} of A.crowds)
  for (let i = 0; i < n; i++) person(x + rnd() * w, z + rnd() * d + slant * rnd(), rnd() * 6.28);

// --- compound walls, railings and gates along frontages that are not shops
let wallCount = 0,
  gateNo = 0;
const outer = op(U, [...R, ...W]).concat();
for (const ringC of grow(outer, 0.35)) {
  const p = fromC(ringC),
    n = p.length;
  let acc = 0,
    gate = 9 + rnd() * 8;
  for (let i = 0; i < n; i++) {
    const a = p[i],
      b = p[(i + 1) % n],
      L = dist(a, b);
    if (L < 0.05) continue;
    const tx = (b[0] - a[0]) / L,
      tz = (b[1] - a[1]) / L,
      cnt = Math.max(1, Math.round(L / 3.2));
    for (let k = 0; k < cnt; k++) {
      const u = [lerp(a[0], b[0], k / cnt), lerp(a[1], b[1], k / cnt)],
        v = [lerp(a[0], b[0], (k + 1) / cnt), lerp(a[1], b[1], (k + 1) / cnt)],
        m = [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2],
        l = dist(u, v);
      acc += l;
      if (!inScene(...m) || offScene(...m) || keepFree('wall', ...m)) continue;
      const nx = tz,
        nz = -tx;
      let hitB = 99,
        park = 0,
        shop = 0;
      for (let d = 0.4; d < 9; d += 0.6) {
        const c = cellAt(m[0] + nx * d, m[1] + nz * d);
        if (c < 0) break;
        if (shopNear[c]) shop = 1;
        if (cls[c] === 3) {
          hitB = d;
          break;
        }
        if (cls[c] === 4) park = 1;
        if (cls[c] === 5) park = Math.max(park, 2);
        if (cls[c] === 2 && d > 1) {
          hitB = 0;
          break;
        }
      }
      if (
        shop ||
        hitB < 1.4 ||
        FUEL.some((f) => dist(f, m) < 17) ||
        landmarks.some((q) => ['statue', 'pump'].includes(q.k) && Math.hypot(q.x - m[0], q.z - m[1]) < 13)
      )
        continue;
      if (hitAny(...m, 0.2)) continue;
      const isGate = acc > gate && l > 2.4;
      if (isGate) {
        gate = acc + 17 + rnd() * 22;
        gateNo++;
      }
      wallCount++;
      tileOf(...m).wall.push([
        ...u,
        ...v,
        isGate ? 9 : park === 1 ? 1 : park === 2 ? 2 : 0,
        isGate ? gateNo : Math.floor(acc / 40),
      ]);
    }
  }
}

// --- barricades where the drivable area ends
const bars = [];
for (const e of edges)
  for (let i = 1; i < e.p.length; i++) {
    const a = e.p[i - 1],
      b = e.p[i];
    if (inPlay(...a) === inPlay(...b) || OLD.theirPlay(...a) || OLD.theirPlay(...b)) continue; // no barricade where an older part goes on
    const out = inPlay(...a) ? 1 : -1,
      L = dist(a, b),
      t = [((b[0] - a[0]) / L) * out, ((b[1] - a[1]) / L) * out];
    let lo = 0,
      hi = 1;
    for (let k = 0; k < 12; k++) {
      const m = (lo + hi) / 2;
      if (inPlay(lerp(a[0], b[0], m), lerp(a[1], b[1], m)) === inPlay(...a)) lo = m;
      else hi = m;
    }
    bars.push({
      x: r2(lerp(a[0], b[0], lo)),
      z: r2(lerp(a[1], b[1], lo)),
      tx: r2(t[0]),
      tz: r2(t[1]),
      hw: r2(e.hw[i] + e.c[1] + 0.6),
    });
  }

// --- graph for traffic: only junction-to-junction pieces that stay inside
const jn = new Map(),
  nid = (n) => {
    if (!jn.has(n)) jn.set(n, jn.size);
    return jn.get(n);
  },
  gEdges = edges
    .map((e, id) => ({ e, id }))
    .filter(({ e }) => e.c[2] < 3 && e.p.every(([x, z]) => inPlay(x, z) || OLD.theirPlay(x, z)) && e.len > 0.5)
    .map(({ e, id }) => ({
      id,
      a: nid(e.a),
      b: nid(e.b),
      one: e.one ? 1 : 0,
      imp: e.c[2],
      hw: r2(Math.min(...e.hw)),
      p: resample(e.p, 6).flat().map(r2),
    }));
const sigEdge = {};
for (const s of signals) for (const a of s.app) sigEdge[`${a.edge}|${a.end}`] = [s.id, a.k, a.back];

// --- what a finished area gets afterwards (tools/area/late.mjs). Nothing from here on draws a random number, so everything else stays where it is.
let lateDividers = [];
if (A.late) {
  for (const s of A.late.gone ?? []) {
    const i = landmarks.findIndex((l) => l.k === s.k && l.x === s.x && l.z === s.z);
    if (i < 0) throw Error(`areas/${ID}/area.json: "late" takes away a ${s.k} that is not there`);
    landmarks.splice(i, 1);
  }
  for (const [x, z, ...to] of A.late.piers ?? []) {
    const l = landmarks.find((q) => q.pier?.some?.((p) => p[0] === x && p[1] === z));
    if (!l) throw Error(`areas/${ID}/area.json: "late" moves a pillar that is not there: ${x}, ${z}`);
    l.pier = l.pier.map((p) => (p[0] === x && p[1] === z ? to : p));
  }
  // the houses first: only their walls. The shops stay on them, and the floor at its height
  const late = buildings.filter((b) => A.late.houses?.includes(b.id));
  // a model that takes the place of a house: the house goes with its shops, now that all numbers are drawn, and nothing may stand inside the new walls
  const models = A.late.models ?? [];
  for (const m of models) {
    const i = buildings.findIndex((b) => b.id === m.house);
    if (i < 0) throw Error(`areas/${ID}/area.json: "late" names a house that is not there`);
    buildings.splice(i, 1);
  }
  if (late.length !== (A.late.houses?.length ?? 0))
    throw Error(`areas/${ID}/area.json: "late" names a house that is not there`);
  for (const { b, by } of giveWay(late, edges)) console.log(`house ${b.id} moved back, up to ${by.toFixed(1)} m`);
  // each half of a divided street keeps its outer kerb, so only copies of the streets give up width
  if (A.late.dividers)
    lateDividers = Auto.dividers({
      edges: edges.map((e) => ({ ...e, hw: [...e.hw] })),
      tangent,
      segNear,
      dist,
      metro: [],
    });
  const was = cls.slice(),
    built = (x, z) => [2, 3].includes(at(x, z)) && ![2, 3].includes(was[cellAt(x, z)]), // tarmac or a house where there was none
    cleared = (what, x, z) =>
      models.some((m) => m.clear?.some((c) => c[0] === what && Math.hypot(c[1] - x, c[2] - z) < c[3])),
    blocked = (x, z) => inDivider(lateDividers, x, z) || built(x, z),
    THINGS = { lamp: 0, tree: 0, prop: 1, sig: 0, misc: 1 }, // and where x stands in each
    stripes = new Map(),
    key = (k) =>
      k
        .slice(0, 4)
        .map((v) => v.toFixed(2))
        .join();
  cls.set(soil);
  for (const p of [
    ...buildings.map((b) => b.p),
    ...models.map((m) => m.p),
    ...OLD.houses,
    ...FLY.flatMap((f) => f.ramps),
  ])
    fill([p], 3);
  [R, W] = pave(
    raised(lateDividers),
    models.map((m) => m.paved),
  );
  for (const t of tiles.values()) {
    for (const k of t.kerb) stripes.set(key(k), k[4]);
    t.g = [0, 1, 2].map(() => ({ v: [], i: [], t: [] }));
    t.kerb = [];
  }
  layGround();
  layKerbs();
  const { lines, goes } = linesBeside(lateDividers);
  for (const t of tiles.values()) {
    for (const k of t.kerb) k[4] = stripes.get(key(k)) ?? k[4]; // an old kerb keeps its colours
    t.mark = t.mark.filter((m) => !goes(m));
    for (const [what, i] of Object.entries(THINGS))
      t[what] = t[what].filter((q) => {
        if (!blocked(q[i], q[i + 1]) && !cleared(what, q[i], q[i + 1])) return true;
        console.log(`out of the way: ${what} ${i ? q[0] : ''} at ${q[i].toFixed(1)}, ${q[i + 1].toFixed(1)}`);
        return false;
      });
    t.wall = t.wall.filter(([a, b, c, d]) => {
      if (
        ![0, 0.25, 0.5, 0.75, 1].some((k) => blocked(lerp(a, c, k), lerp(b, d, k))) &&
        !cleared('wall', (a + c) / 2, (b + d) / 2)
      )
        return true;
      console.log(`out of the way: wall at ${a.toFixed(1)}, ${b.toFixed(1)}`);
      return false;
    });
  }
  for (const l of landmarks)
    if (blocked(l.x, l.z) && !models.some((m) => inside(m.p, l.x, l.z)))
      console.log(`in the way: ${l.k} at ${r2(l.x)}, ${r2(l.z)}`);
  for (const { x, z, t, len } of lines) {
    const n = nearest(x, z, 14);
    if (n && at(x, z) === 2 && !onZebra(x, z)) mark(x, z, ...t, len, 0.13, n.e.c[2] === 0 ? 1 : 0);
  }
}

// --- twin bins: next to bus stops and stalls, and along the main roads where the shops are. They came last, so they draw no random number and take only what is still free
{
  const APART = 80, // metres between two of them on one side of the road
    bins = [],
    bin = (x, z, h, apart) =>
      !bins.some((q) => dist(q, [x, z]) < apart) &&
      tryProp('bin', x, z, h, 0.62, [0, 1], { hue: 0 }) &&
      bins.push([x, z]);
  for (const [k, x, z, h] of [...tiles.values()].flatMap((t) => t.prop)) {
    const aside = { busstop: 2.85, bhel: 2.05, stall: 2.05 }[k]; // just outside of what they took themselves
    if (aside)
      [1, -1].some((s) =>
        bin(x - Math.sin(h) * aside * s, z + Math.cos(h) * aside * s, h, k === 'busstop' ? 20 : APART / 2),
      );
  }
  for (const e of edges) {
    if (e.c[2] > 1) continue;
    for (const sd of [-1, 1])
      along(e, 4, (q, t, hw) => {
        const X = (l) => [q[0] - t[1] * l * sd, q[1] + t[0] * l * sd],
          c = X(hw + 0.75);
        if (!inScene(...c) || !clearOf(e, ...c, 1.2) || !shopNear[Math.max(0, cellAt(...X(hw + 4)))]) return 4;
        return bin(...c, Math.atan2(-t[0] * sd, t[1] * sd), APART) ? APART : 4;
      });
  }
  console.log(`${bins.length} twin bins`);
}

// --- the river, also at the very end and without a random number: its water, the wall on both banks, and what would stand in it or on a bridge
if (RIVER.water.length || SPANS.length) {
  const ends = SPANS.flatMap((f) => f.holes.map((p) => toC(ccw(p)))),
    feet = SPANS.flatMap((f) => f.tar.map((p) => toC(ccw(p)))),
    beside = SPANS.flatMap((f) => f.walks.map((p) => toC(ccw(p)))),
    mine = (l) => (l.length ? op(I, l, GROUND) : []),
    // streets that go under an arch: the ground that they leave, and what stands where they run now
    bent = edges.map((e) => ({ e, was: e.p, p: A.late && RIVER.bend(e.name, e.p) })).filter((q) => q.p),
    inBend = (x, z) => bent.some(({ e }) => toLine(x, z, e.p) < Math.max(...e.hw) + 0.4);
  if (bent.length) {
    const lay = (l, more) => l.flatMap((e) => strip(e, more && e.c[1])),
      moved = bent.map((q) => q.e),
      rest = edges.filter((e) => !moved.includes(e)),
      was = [0, 1].map((k) => lay(moved, k));
    for (const { e, p } of bent) e.p = p;
    const now = [0, 1].map((k) => mine(lay(moved, k)));
    R = op(U, [...op(D, R, op(D, was[0], lay(rest, 0))), ...now[0]]);
    W = op(D, op(U, [...op(D, W, op(D, was[1], lay(rest, 1))), ...now[1]]), R);
    fill(op(U, was[1]).map(fromC), 0, cls, [1, 2]);
    fill(W.map(fromC), 1, cls, [0, 4, 5]);
  }
  if (bent.length || mine(ends).length || mine(feet).length) {
    R = tidyUp(op(D, op(U, [...R, ...mine(feet)]), ends));
    W = tidyUp(op(D, op(U, [...W, ...mine(beside)]), [...R, ...ends]));
    GROUND = tidyUp(op(D, GROUND, ends));
    BORDER = GROUND.map(fromC);
    fill(R.map(fromC), 2, cls, [0, 1, 4, 5]);
    const stripes = new Map(),
      key = (k) =>
        k
          .slice(0, 4)
          .map((v) => v.toFixed(2))
          .join();
    for (const t of tiles.values()) {
      for (const k of t.kerb) stripes.set(key(k), k[4]);
      t.g = [0, 1, 2].map(() => ({ v: [], i: [], t: [] }));
      t.kerb = [];
    }
    layGround();
    layKerbs();
    for (const t of tiles.values()) for (const k of t.kerb) k[4] = stripes.get(key(k)) ?? k[4];
  }
  const gone = {},
    goes = (what, x, z) => {
      const far = { tree: 3, wall: 2, lamp: BANK }[what] ?? BANK - 1; // trees do stand on the banks
      if (RIVER.shore(x, z) > far && !overRiver(x, z, what === 'tree' ? 2.5 : 0.6) && !inBend(x, z) && !atFoot(x, z)) return false; // prettier-ignore
      gone[what] = (gone[what] ?? 0) + 1;
      return true;
    };
  for (const t of tiles.values()) {
    for (const [what, i] of Object.entries({ lamp: 0, tree: 0, prop: 1, sig: 0, misc: 1 }))
      t[what] = t[what].filter((q) => !goes(what, q[i], q[i + 1]));
    t.wall = t.wall.filter(
      (q) =>
        !goes('wall', (q[0] + q[2]) / 2, (q[1] + q[3]) / 2) &&
        !atFoot(q[0], q[1], 'walks') &&
        !atFoot(q[2], q[3], 'walks'),
    );
    t.mark = t.mark.filter(
      (q) =>
        !overRiver(q[0], q[1], -0.3) &&
        !(at(q[0], q[1]) !== 2 && bent.some(({ e, was }) => toLine(q[0], q[1], was) < Math.max(...e.hw))),
    );
  }
  // a little more than the outline: where the ground comes up through it is the edge of the water
  const wet = RIVER.water.length
    ? grow(
        RIVER.water.map((r) => toC(ccw(r))),
        5,
      )
    : [];
  let pieces = 0;
  for (const t of wet.length ? [...tiles.values()] : []) {
    const square = [t.x, t.z, t.x + TILE, t.z + TILE],
      [x0, z0, x1, z1] = square,
      own = op(I, op(I, wet, [toC([[x0, z0], [x1, z0], [x1, z1], [x0, z1]])]), GROUND); // prettier-ignore
    for (const ring of tidyUp(own)) {
      const flat = fromC(ring).flat(),
        first = t.water.v.length / 2;
      t.water.v.push(...flat);
      t.water.i.push(...earcut(flat).map((k) => k + first));
      pieces++;
    }
  }
  const low = (x, z) =>
      SPANS.some((f) => {
        const w = f.where(x, z);
        return w.d < f.half + 0.25 && w.s > -1 && w.s < f.L + 1 && (w.s < f.open[0] || w.s > f.open[1]);
      }),
    // nor on a street or its footpath, with some room for its ends
    paved = (x, z) => [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]].some(([a, b]) => [1, 2, 3].includes(at(x + a, z + b))), // prettier-ignore
    wall = bankWall(RIVER.water, (x, z) => !offScene(x, z) && !low(x, z) && !paved(x, z));
  wall.forEach((w, i) => tileOf((w[0] + w[2]) / 2, (w[1] + w[3]) / 2).wall.push([...w, 10, i]));
  console.log(
    `the river: ${pieces} pieces of water, ${wall.length} of its wall, out of the way: ${JSON.stringify(gone)}`,
  );
}

// --- write it out: a small JSON for layout and one binary for ground, height and surface
const chunks = [];
let off = 0;
const put = (arr) => {
    const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength),
      o = off;
    chunks.push(b);
    off += b.length;
    const pad = (4 - (off % 4)) % 4;
    if (pad) {
      chunks.push(Buffer.alloc(pad));
      off += pad;
    }
    return [o, arr.length];
  },
  cm = (v, o) => Math.round((v - o) * 200);
// the crowns of trees stay out of the flyovers and the metro. At the very end, so that nothing else changes its place
{
  const metro = landmarks.filter((l) => l.k === 'metro'),
    walks = landmarks.filter((l) => l.half && l.up !== undefined),
    spans = [...overDecks([...FLY, ...SPANS].map((f) => f.deck)), ...overWalks(walks), ...overMetro(metro, ground)];
  const sum = { turned: 0, palms: 0, gone: 0 };
  for (const t of spans.length ? tiles.values() : []) {
    const { trees, said } = prune(t.tree, spans, ground);
    t.tree = trees;
    for (const k in sum) sum[k] += said[k];
  }
  treeCount -= sum.gone;
  console.log(`crowns kept out of flyovers and the metro: ${JSON.stringify(sum)}`);
}
// a model is drawn by the square it stands on. A bridge begins in an older part, where this one may have no square of its own yet
for (const l of landmarks) tileOf(l.x, l.z);
const outTiles = [];
for (const t of [...tiles.values()].sort((a, b) => a.j - b.j || a.i - b.i)) {
  const L = t.g.map((g, k) => ({
    v: put(Int16Array.from(g.v, (v, i) => cm(v, i % 2 ? t.z : t.x))),
    i: put(Uint16Array.from(g.i)),
    t: k === 2 ? put(Uint8Array.from(g.t)) : undefined,
  }));
  if (t.g.some((g) => g.v.length / 2 > 65535)) throw new Error('too many corners in one tile');
  const rel = (a, n) => a.map((q) => q.map((v, i) => (typeof v === 'number' ? r2(v) : v)));
  outTiles.push({
    i: t.i,
    j: t.j,
    x: t.x,
    z: t.z,
    g: L,
    kerb: put(
      Int16Array.from(t.kerb.flatMap((k) => [cm(k[0], t.x), cm(k[1], t.z), cm(k[2], t.x), cm(k[3], t.z), k[4]])),
    ),
    mark: put(
      Int16Array.from(
        t.mark.flatMap((m) => [
          cm(m[0], t.x),
          cm(m[1], t.z),
          Math.round(m[2] * 16384),
          Math.round(m[3] * 16384),
          Math.round(m[4] * 200),
          Math.round(m[5] * 200),
          m[6],
        ]),
      ),
    ),
    lamp: rel(t.lamp, 6),
    tree: rel(t.tree, 4),
    prop: rel(t.prop, 6),
    wall: rel(t.wall, 5),
    sig: rel(t.sig, 8),
    misc: rel(t.misc, 4),
    water: t.water.i.length
      ? { v: put(Int16Array.from(t.water.v, (v, i) => cm(v, i % 2 ? t.z : t.x))), i: put(Uint16Array.from(t.water.i)) }
      : undefined,
  });
}
const surface = cls.slice(); // the car asks the older part wherever that has built
if (OLD.scenes.length) for (const r of OLD.scenes) fill([r], NEIGHBOUR, surface);
// where the road climbs past a shopfront, the floor of the building goes with its front, not with the lowest corner behind it
for (const b of buildings) {
  if (!b.f.length || rise(...b.c) < 0.05) continue;
  const g = b.f.flatMap(([i]) => [b.p[i], b.p[(i + 1) % b.p.length]]).map((q) => ground(...q)),
    y = lerp(Math.min(...g), Math.max(...g), 0.65);
  b.o = r2(Math.max(0, y - b.y));
  b.y = Math.max(b.y, y);
}
for (const b of buildings) {
  const t = outTiles.find(
    (q) => q.i === Math.floor((b.c[0] - BOX.x0) / TILE) && q.j === Math.floor((b.c[1] - BOX.z0) / TILE),
  );
  (t.b ??= []).push({
    id: b.id % 99991,
    k: b.k,
    lv: b.lv,
    y: r2(b.y),
    p: b.p.flat().map(r2),
    d: b.e.map((d) => (d > 99 ? 99 : Math.round(d))),
    f: b.f.length ? b.f : undefined,
    o: b.o || undefined,
  });
}
const rle = [];
for (let i = 0; i < surface.length;) {
  let n = 1;
  while (i + n < surface.length && surface[i + n] === surface[i] && n < 65535) n++;
  rle.push(surface[i], n);
  i += n;
}
const names = [...new Set([...edges, ...OVER].map((e) => e.name).filter(Boolean))],
  missing = names.filter((n) => !ROADS[n]);
const chowks = AUTO
  ? [
      ...osm
        .filter(
          (e) =>
            e.type !== 'relation' &&
            e.tags?.name &&
            (e.tags.junction || /chowk/i.test(e.tags.name)) &&
            !e.tags.shop &&
            !e.tags.amenity &&
            !e.tags.office,
        )
        .map((e) => ({
          q: e.type === 'node' ? nodes.get(e.id) : centroid(pts(e)),
          n: Auto.naming(e.tags),
          w: 5,
          r: 70,
        })),
      ...LINE.stations.map((s) => ({ q: [s.x, s.z], n: [s.n, `${s.en} metro`], w: 4, r: 90 })),
      ...PUBLIC.filter((p) => p.mr).map((p) => ({
        q: [p.x, p.z],
        n: [p.mr, p.en.toLowerCase().replace(/(^|[\s(.])[a-z]/g, (c) => c.toUpperCase())],
        w: 1,
        r: 80,
      })),
    ]
      .filter((c) => c.n[1])
      .map(({ q, n, w, r }) => ({ x: q[0], z: q[1], mr: n[0], en: n[1], w, r }))
  : [];
const places =
  A.places ??
  (AUTO
    ? Auto.startPlaces({
        edges,
        tangent,
        named: chowks,
        title: A.middle ?? { x: 0, z: 0 },
        ok: (e, x, z, tx, tz) =>
          !theirs(x, z) &&
          [0, 6, 14, 24].every((s) => inPlay(x + tx * s, z + tz * s) && at(x + tx * s, z + tz * s) === 2) &&
          inPlay(x - tx * 9, z - tz * 9) &&
          clearOf(e, x, z, 5) &&
          signals.every((s) => dist([s.x, s.z], [x, z]) > 24),
      }).map(({ road, ...p }) =>
        road ? { ...p, mr: nameFor(road)[0] || nameFor(road)[1], en: nameFor(road)[1] } : { ...p, mr: p.mr || p.en },
      )
    : undefined);
const letters = fs.existsSync(raw(`${dataDir(ID)}letters.json`))
    ? JSON.parse(fs.readFileSync(raw(`${dataDir(ID)}letters.json`)))
    : undefined,
  draft = AUTO ? { id: ID, title: A.title, places, letters, boardNames: keys.map(nameFor) } : {};
const roads = edges.map((e) => ({
    n: names.indexOf(e.name),
    c: e.c[2],
    w: r2(e.hw[Math.floor(e.hw.length / 2)]),
    p: resample(e.p, 9)
      .flat()
      .map((v) => Math.round(v * 10) / 10),
  })),
  graph = { nodes: 0, edges: [...gEdges], sig: { ...sigEdge } };
addLanes(OVER, { edges, roads, graph, number: nid, line: resample, name: (n) => names.indexOf(n) });
graph.nodes = jn.size;
const map = {
  v: 2,
  ...draft,
  origin: ORIGIN,
  attribution:
    '© OpenStreetMap contributors (ODbL); building heights: Google Open Buildings 2.5D Temporal; terrain: AWS Terrain Tiles',
  box: BOX,
  step: STEP,
  tile: TILE,
  hw: HW,
  hh: HH,
  heights: put(Float32Array.from(heights)),
  surface: put(Uint16Array.from(rle)),
  play: PLAY,
  names: names.map(nameFor),
  roads,
  graph,
  decks:
    FLY.length || CROSS.length
      ? [...FLY, ...CROSS].map((f) => ({ n: names.indexOf(f.lanes[0].name), ...f.deck }))
      : undefined,
  river: RIVER.water.length ? RIVER.ends : undefined, // the height of its water at two places, for the squares that have some
  signals,
  bars,
  landmarks: landmarks.map((l) => ({ ...l, x: r2(l.x), z: r2(l.z), h: r2(l.h), y: r2(ground(l.x, l.z)) })),
  houses: HOUSES.length,
  patya: PATYA.length,
  upstairs:
    A.chosen.upstairs?.map((b) => boardOf(b, SIGNS)) ??
    (UPSTAIRS.some((i) => SIGNS[i] !== GENERAL[i]) ? UPSTAIRS.filter((i) => SIGNS[i] === GENERAL[i]) : undefined),
  signs: SIGNS === GENERAL ? undefined : `/${gameDir(ID).replace('public/', '')}signs.webp`, // a sheet of the area's own
  tiles: outTiles,
};
if (lateDividers.length) {
  const { net } = new CityMap(structuredClone(map), Buffer.concat(chunks)), // a copy, because the network writes into what it is made from
    room = roomBeside(net.dirs, lateDividers);
  for (const e of graph.edges) if (room.has(e.id)) e.room = room.get(e.id).map(r2);
}
fs.mkdirSync(new URL('.', raw(A.out)), { recursive: true });
fs.writeFileSync(raw(`${A.out}.json`), JSON.stringify(map));
fs.writeFileSync(raw(`${A.out}.bin`), Buffer.concat(chunks));

fs.mkdirSync(raw(dataDir(ID)), { recursive: true });
leaveSeam(ID, { scene: SCENE.map(fromC), edges, dividers: [...dividers, ...lateDividers] });
fs.writeFileSync(raw(`${dataDir(ID)}shopfronts.json`), JSON.stringify(shopList).replaceAll('],[', '],\n['));

// --- top-down preview for checking by eye
if (ARGS[0]) {
  const d = (ps) =>
      ps
        .map(
          (p) =>
            'M' +
            fromC(p)
              .map((q) => q.map((v) => v.toFixed(1)).join(' '))
              .join('L') +
            'Z',
        )
        .join(''),
    dot = (x, z, r, c) => `<circle cx="${x}" cy="${z}" r="${r}" fill="${c}"/>`,
    col = {
      busstop: '#0ff',
      bhel: '#f0f',
      stall: '#f0f',
      postbox: '#f00',
      dpbox: '#88f',
      bench: '#a62',
      bin: '#3f3',
      dog: '#fff',
    };
  fs.writeFileSync(
    ARGS[0],
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${ARGS[1] ?? `${BOX.x0} ${BOX.z0} ${RW} ${RH}`}"><rect x="${BOX.x0}" y="${BOX.z0}" width="${RW}" height="${RH}" fill="#1b1b1b"/><path d="${d(W)}" fill="#8a7a66" fill-rule="nonzero"/><path d="${d(R)}" fill="#3c3f46" fill-rule="nonzero"/>${buildings.map((b) => `<path d="${d([toC(b.p)])}" fill="${b.shop ? '#7d5a2b' : '#4b5a78'}"/>`).join('')}${outTiles
      .map((t) => {
        const M = t.wall
          .map(
            (w) =>
              `<path d="M${w[0]} ${w[1]}L${w[2]} ${w[3]}" stroke="${['#c96', '#4c4', '#9c9', 0, 0, 0, 0, 0, 0, '#ff0'][w[4]]}" stroke-width=".5"/>`,
          )
          .join('');
        return (
          M +
          t.tree.map((q) => dot(q[0], q[1], 1.6, q[2] ? '#7f5' : '#2a7a2a')).join('') +
          t.lamp.map((q) => dot(q[0], q[1], 0.7, '#fc6')).join('') +
          t.prop.map((q) => dot(q[1], q[2], col[q[0]] ? 1.2 : 0.7, col[q[0]] ?? '#ccc')).join('') +
          t.sig.map((q) => dot(q[0], q[1], 1.2, '#f33')).join('')
        );
      })
      .join(
        '',
      )}${bars.map((b) => `<path d="M${b.x - b.tz * b.hw} ${b.z + b.tx * b.hw}L${b.x + b.tz * b.hw} ${b.z - b.tx * b.hw}" stroke="#f22" stroke-width="2"/>`).join('')}${landmarks.map((l) => dot(l.x, l.z, 5, '#f5f')).join('')}<path d="M${PLAY.map((p) => p.join(' ')).join('L')}Z" fill="none" stroke="#fff" stroke-dasharray="6" stroke-width="1"/></svg>`,
  );
}
const q = (a, f) => [...a].sort((x, y) => x - y)[Math.floor(a.length * f)],
  elev = edges.flatMap((e) => e.p.filter(([x, z]) => inPlay(x, z)).map((p) => ground(...p))),
  grade = edges.flatMap((e) =>
    e.p
      .slice(1)
      .filter(([x, z]) => inPlay(x, z))
      .map((p, i) => Math.abs(ground(...p) - ground(...e.p[i])) / dist(p, e.p[i])),
  );
console.log({
  thekas,
  named,
  s: (Date.now() - T0) / 1000,
  tiles: outTiles.length,
  buildings: buildings.length,
  heights: stats,
  roads: edges.length,
  km: r2(edges.filter((e) => e.p.every(([x, z]) => inPlay(x, z))).reduce((s, e) => s + e.len, 0) / 1000),
  elev: [q(elev, 0), q(elev, 0.999)].map(r2),
  grade: [q(grade, 0.5), q(grade, 0.99)].map((v) => r2(v * 100) + '%'),
  graph: [jn.size, gEdges.length],
  signals: signals.map((s) => s.app.length).join(),
  shops: shopCount,
  pois: pois.length,
  matched,
  lamps: lampCount,
  trees: treeCount,
  people,
  parked,
  props: outTiles.reduce((s, t) => s + t.prop.length, 0),
  walls: wallCount,
  gates: gateNo,
  bars: bars.length,
  landmarks: landmarks
    .filter((l) => l.k !== 'theka')
    .map((l) => l.k)
    .join(),
  groundTris: outTiles.reduce((s, t) => s + t.g.reduce((a, g) => a + g.i[1] / 3, 0), 0),
  kerbs: outTiles.reduce((s, t) => s + t.kerb[1] / 5, 0),
  marks: outTiles.reduce((s, t) => s + t.mark[1] / 7, 0),
  jsonKB: Math.round(JSON.stringify(map).length / 1024),
  binKB: Math.round(off / 1024),
  boards: boards.length,
  missing: missing.length,
});
// what the script could not do well, for areas/<id>/todo.md (tools/area/todo.mjs)
if (AUTO) {
  const { review } = await import('./area/review.mjs');
  fs.writeFileSync(
    raw(`${dataDir(ID)}map.findings.json`),
    JSON.stringify(
      review({
        A,
        osm,
        ways,
        nodesT,
        nodes,
        pts,
        centroid,
        inPlay,
        inScene,
        inside,
        at,
        ground,
        dist,
        edges,
        rways,
        buildings,
        stats,
        landmarks,
        SITES,
        SPAN,
        LINE,
        NAMED,
        nameFor,
        keys,
        boards,
        signals,
        SIG,
        found,
        pois,
        SIGNS,
        places,
        gEdges,
        graph,
        UP,
        RIVER,
        bars,
        tangent,
        nearest,
        CLASS,
        isHero: (n) => isHero(n) || twinOf(n, SIGNS) >= 0, // invented for the whole city, or for this area
        KNOWN: KIND,
        ROADS_MOST,
        km: r2(gEdges.reduce((s, e) => s + edges[e.id].len, 0) / 1000),
      }),
      null,
      1,
    ),
  );
}
tidy();
