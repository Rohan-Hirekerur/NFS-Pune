// Turns raw OSM + building heights + terrain into the compact map the game loads.
// World axes: x = east (m), y = up, z = south (m). Origin is JM Road at Sambhaji Park.
import fs from 'node:fs';
import proj4 from 'proj4';
export const ORIGIN = { lon: 73.8463, lat: 18.5205 };
const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180),
  KZ = 110574;
const raw = (f) => new URL(`../data/raw/${f}`, import.meta.url);
const osm = JSON.parse(fs.readFileSync(raw('osm_deccan_shivajinagar.json'))).elements;
const f32 = (f) => {
  const b = fs.readFileSync(raw(f));
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
};
const toLL = (x, z) => [ORIGIN.lon + x / KX, ORIGIN.lat - z / KZ];
const r2 = (v) => Math.round(v * 100) / 100;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// --- terrain: the source includes roofs and tree tops, so blur it heavily to recover the ground
const TM = JSON.parse(fs.readFileSync(raw('terrain.json'))),
  TG = f32('terrain.bin');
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
  const fx = Math.min(TM.w - 1.001, Math.max(0, ((lon + 180) / 360) * n - TM.px0 - 0.5)),
    fy = Math.min(
      TM.h - 1.001,
      Math.max(0, ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n - TM.py0 - 0.5),
    );
  const i = Math.floor(fx),
    j = Math.floor(fy),
    u = fx - i,
    v = fy - j,
    g = (a, b) => TS[b * TM.w + a];
  return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v;
}
const Y0 = rawGround(0, 0),
  ground = (x, z) => rawGround(x, z) - Y0;

// --- building heights
const HM = JSON.parse(fs.readFileSync(raw('heights.json'))),
  HG = f32('heights.bin'),
  HN = HM.w * HM.h;
const UTM = '+proj=utm +zone=43 +datum=WGS84 +units=m';
function sampleHeight(x, z) {
  const [e, n] = proj4('EPSG:4326', UTM, toLL(x, z));
  const i = Math.floor(((e - HM.utm[0]) / (HM.utm[2] - HM.utm[0])) * HM.w),
    j = Math.floor(((HM.utm[3] - n) / (HM.utm[3] - HM.utm[1])) * HM.h);
  if (i < 0 || j < 0 || i >= HM.w || j >= HM.h) return null;
  return { h: HG[HN + j * HM.w + i], p: HG[2 * HN + j * HM.w + i] };
}

// --- geometry helpers
const nodes = new Map(
  osm.filter((e) => e.type === 'node').map((e) => [e.id, [(e.lon - ORIGIN.lon) * KX, -(e.lat - ORIGIN.lat) * KZ]]),
);
const ways = osm.filter((e) => e.type === 'way' && e.tags);
const pts = (w) => w.nodes.map((n) => nodes.get(n)).filter(Boolean);
const area = (p) =>
  p.reduce((s, a, i) => {
    const b = p[(i + 1) % p.length];
    return s + a[0] * b[1] - b[0] * a[1];
  }, 0) / 2;
export const inside = (p, x, z) => {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = p[i],
      [d, e] = p[j];
    if (b > z !== e > z && x < ((d - a) * (z - b)) / (e - b) + a) c = !c;
  }
  return c;
};
const segDist = (x, z, a, b) => {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return { d: Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz), t };
};
function resample(p, step) {
  const out = [p[0]];
  let need = step;
  for (let i = 1; i < p.length; i++) {
    let a = p[i - 1];
    const b = p[i];
    let L = dist(a, b);
    while (L >= need) {
      a = [a[0] + ((b[0] - a[0]) * need) / L, a[1] + ((b[1] - a[1]) * need) / L];
      out.push(a);
      L = dist(a, b);
      need = step;
    }
    need -= L;
  }
  if (dist(out.at(-1), p.at(-1)) > step * 0.3) out.push(p.at(-1));
  else out[out.length - 1] = p.at(-1);
  return out;
}
const smooth = (p, n) => {
  for (let k = 0; k < n; k++)
    p = p.map((q, i) =>
      i === 0 || i === p.length - 1
        ? q
        : [(p[i - 1][0] + 2 * q[0] + p[i + 1][0]) / 4, (p[i - 1][1] + 2 * q[1] + p[i + 1][1]) / 4],
    );
  return p;
};

// --- JM Road spine, joined in traffic direction (north to south)
// OSM splits it into runs with a gap at the Deccan junction, so the longest connected run is used.
const jmWays = ways.filter((w) => w.tags.name === 'Jangli Maharaj Path');
const starts = new Map(jmWays.map((w) => [w.nodes[0], w])),
  ends = new Set(jmWays.map((w) => w.nodes.at(-1)));
const runLength = (r) => r.slice(1).reduce((t, n, i) => t + dist(nodes.get(n), nodes.get(r[i])), 0);
const runs = jmWays
  .filter((w) => !ends.has(w.nodes[0]))
  .map((w) => {
    const r = [...w.nodes];
    for (let n = starts.get(r.at(-1)); n; n = starts.get(r.at(-1))) r.push(...n.nodes.slice(1));
    return r;
  })
  .sort((x, y) => runLength(y) - runLength(x));
const ids = runs[0];
if (runLength(ids) < 1300) throw new Error(`JM Road's longest run is only ${Math.round(runLength(ids))} m`);
const spine = smooth(
  resample(
    ids.map((n) => nodes.get(n)),
    4,
  ),
  6,
);
const elev = spine.map(([x, z]) => ground(x, z));
const at = [];
let acc = 0;
spine.forEach((p, i) => {
  if (i) acc += dist(p, spine[i - 1]);
  at.push(acc);
});
function nearestSpine(x, z) {
  let best = { d: 1e9 };
  for (let i = 0; i < spine.length - 1; i++) {
    const a = spine[i],
      b = spine[i + 1];
    if (Math.abs(a[0] - x) > 260 || Math.abs(a[1] - z) > 260) continue;
    const q = segDist(x, z, a, b);
    if (q.d < best.d) {
      const side = Math.sign((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]));
      best = { d: q.d, i, s: at[i] + q.t * (at[i + 1] - at[i]), side, y: elev[i] + q.t * (elev[i + 1] - elev[i]) };
    }
  }
  return best;
}

// --- buildings within reach of the road
const REACH = 130,
  LEVEL = 3.2,
  buildings = [],
  stats = { osm: 0, raster: 0, guess: 0 };
for (const w of ways) {
  if (!w.tags.building) continue;
  let p = pts(w);
  if (p.length < 4) continue;
  p = p.slice(0, -1);
  p = p.filter((q, i) => dist(q, p[(i + 1) % p.length]) > 0.25);
  if (p.length < 3 || Math.abs(area(p)) < 12) continue;
  if (area(p) < 0) p.reverse();
  const near = p.map((q) => nearestSpine(...q)).reduce((a, b) => (a.d < b.d ? a : b));
  if (near.d > REACH) continue;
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
  let levels, src;
  if (Number(w.tags['building:levels'])) {
    levels = Number(w.tags['building:levels']);
    src = 'osm';
  } else if (hs.length > 4) {
    levels = Math.round(hs[Math.floor(hs.length * 0.8)] / LEVEL);
    src = 'raster';
  } else {
    levels = Math.abs(area(p)) < 60 ? 1 : 3;
    src = 'guess';
  }
  stats[src]++;
  buildings.push({
    id: w.id,
    name: w.tags.name,
    kind: w.tags.building === 'yes' ? w.tags.amenity : w.tags.building,
    lv: Math.max(1, levels),
    d: r2(near.d),
    s: r2(near.s),
    side: near.side,
    y: r2(near.y),
    p: p.flat().map(r2),
  });
}

// --- clear width on each side of the spine, so the footpath never runs through a building
const clear = spine.map((p, i) => {
  const a = spine[Math.max(0, i - 1)],
    b = spine[Math.min(spine.length - 1, i + 1)],
    L = dist(a, b),
    n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
  return [1, -1].map((sg) => {
    for (let d = 5; d < 30; d += 0.5) {
      const x = p[0] + n[0] * d * sg,
        z = p[1] + n[1] * d * sg;
      if (
        buildings.some(
          (k) =>
            k.d < 32 &&
            inside((k.poly ??= Array.from({ length: k.p.length / 2 }, (_, j) => [k.p[2 * j], k.p[2 * j + 1]])), x, z),
        )
      )
        return d;
    }
    return 30;
  });
});
buildings.forEach((b) => delete b.poly);

// --- side roads
const WIDTH = {
  trunk: 12,
  primary: 12,
  secondary: 10,
  tertiary: 9,
  residential: 6.5,
  living_street: 5.5,
  service: 4.5,
  primary_link: 7,
  trunk_link: 7,
  secondary_link: 7,
  tertiary_link: 7,
  unclassified: 6.5,
};
const roads = [];
for (const w of ways) {
  const k = w.tags.highway;
  if (!WIDTH[k] || w.tags.name === 'Jangli Maharaj Path' || w.tags.tunnel === 'yes' || w.tags.area === 'yes') continue;
  let run = [];
  const flush = () => {
    if (run.length > 1)
      roads.push({
        name: w.tags.name,
        k,
        w: WIDTH[k],
        bridge: w.tags.bridge ? 1 : undefined,
        one: w.tags.oneway === 'yes' ? 1 : undefined,
        p: run.flat().map(r2),
      });
    run = [];
  };
  for (const p of resample(pts(w), 5)) {
    if (nearestSpine(...p).d < REACH) run.push(p);
    else flush();
  }
  flush();
}
const near = (e, m) => nearestSpine(...nodes.get(e.id)).d < m;
const nodesT = osm.filter((e) => e.type === 'node' && e.tags);
const trees = nodesT.filter((e) => e.tags.natural === 'tree' && near(e, REACH)).map((e) => nodes.get(e.id).map(r2));
const signals = nodesT
  .filter((e) => e.tags.highway === 'traffic_signals' && near(e, 20))
  .map((e) => {
    const q = nearestSpine(...nodes.get(e.id));
    return { p: nodes.get(e.id).map(r2), s: r2(q.s) };
  });
// Only the category and position of a business is kept. Names are replaced in game with invented ones.
const shops = nodesT
  .filter((e) => e.tags.name && (e.tags.shop || e.tags.amenity || e.tags.office) && near(e, 45))
  .map((e) => {
    const q = nearestSpine(...nodes.get(e.id));
    return { k: e.tags.shop || e.tags.amenity || 'office', p: nodes.get(e.id).map(r2), s: r2(q.s), side: q.side };
  });
const footbridges = ways
  .filter((w) => ['footway', 'steps', 'pedestrian'].includes(w.tags.highway) && w.tags.bridge)
  .map((w) => pts(w))
  .filter((p) => p.some((q) => nearestSpine(...q).d < 25))
  .map((p) => p.flat().map(r2));

const map = {
  v: 1,
  origin: ORIGIN,
  attribution:
    '© OpenStreetMap contributors (ODbL); building heights: Google Open Buildings 2.5D Temporal; terrain: AWS Terrain Tiles',
  spine: spine.map((p, i) => [r2(p[0]), r2(elev[i]), r2(p[1])]).flat(),
  clear: clear.flat(),
  length: r2(acc),
  buildings,
  roads,
  trees,
  signals,
  shops,
  footbridges,
};
fs.writeFileSync(new URL('../public/map/jm.json', import.meta.url), JSON.stringify(map));

// --- top-down preview for checking by eye
const poly = (p, a) => {
  const s = [];
  for (let i = 0; i < p.length; i += 2) s.push(`${p[i]},${p[i + 1]}`);
  return `<poly${a.line ? 'line' : 'gon'} points="${s.join(' ')}" fill="${a.fill ?? 'none'}" stroke="${a.stroke ?? 'none'}" stroke-width="${a.w ?? 1}"/>`;
};
const shade = (l) => `hsl(${Math.max(0, 210 - l * 20)},65%,${35 + Math.min(25, l * 3)}%)`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-340 -400 680 800" width="1360" height="1600"><rect x="-340" y="-400" width="680" height="800" fill="#111"/>${roads.map((r) => poly(r.p, { line: 1, stroke: r.bridge ? '#86a' : '#444', w: r.w })).join('')}${poly(spine.flat(), { line: 1, stroke: '#888', w: 15 })}${buildings.map((b) => poly(b.p, { fill: shade(b.lv) })).join('')}${footbridges.map((p) => poly(p, { line: 1, stroke: '#f80', w: 3 })).join('')}${trees.map((t) => `<circle cx="${t[0]}" cy="${t[1]}" r="3" fill="#3c5"/>`).join('')}${shops.map((t) => `<circle cx="${t.p[0]}" cy="${t.p[1]}" r="2" fill="#ff0"/>`).join('')}${signals.map((t) => `<circle cx="${t.p[0]}" cy="${t.p[1]}" r="3" fill="#f33"/>`).join('')}</svg>`;
if (process.argv[2]) fs.writeFileSync(process.argv[2], svg);
const q = (a, f) => [...a].sort((x, y) => x - y)[Math.floor(a.length * f)];
console.log({
  length: map.length,
  points: spine.length,
  elev: [q(elev, 0), q(elev, 0.999)].map(r2),
  maxGrade: r2(Math.max(...elev.slice(1).map((e, i) => Math.abs(e - elev[i]) / 4)) * 100) + '%',
  buildings: buildings.length,
  heights: stats,
  levels: buildings.reduce((o, b) => ((o[b.lv] = (o[b.lv] ?? 0) + 1), o), {}),
  roads: roads.length,
  trees: trees.length,
  shops: shops.length,
  signals: signals.length,
  footbridges: footbridges.length,
  clearRight: [0, 0.1, 0.25, 0.5].map((f) =>
    q(
      clear.map((c) => c[0]),
      f,
    ),
  ),
  clearLeft: [0, 0.1, 0.25, 0.5].map((f) =>
    q(
      clear.map((c) => c[1]),
      f,
    ),
  ),
  kb: Math.round(JSON.stringify(map).length / 1024),
});
