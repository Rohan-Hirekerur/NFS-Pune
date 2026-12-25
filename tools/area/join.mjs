// The streets of the whole city as one network for the traffic: public/areas/net.json and net.bin. Vehicles then drive from one area into the next like
// over any other junction. Written by npm run area and npm run map: node tools/area/join.mjs
import fs from 'node:fs';
import { ROOT } from './world.mjs';
import { Net } from '../../src/game/city.js';
import { Town, packNet } from '../../src/game/town.js';
import { makeIndex } from './index.mjs';
const at = (f) => new URL(`public/${f}`, ROOT);
const MEET = 0.3; // metres: roads of two areas that end this close together are one
export const readMap = (a) => ({
  area: a,
  json: JSON.parse(fs.readFileSync(at(`${a.map}.json`), 'utf8')),
  bin: fs.readFileSync(at(`${a.map}.bin`)),
});
// The name of a street of the network, for a pin on the city map before its part is loaded: what the map says at most places along it
function nameOf(map, d) {
  const seen = new Map();
  for (let k = 1; k < 8; k++) {
    const i = Math.round(((d.n - 1) * k) / 8),
      r = map.road(d.x[i], d.z[i]);
    if (!r?.name || Math.abs(r.tx * d.tx[i] + r.tz * d.tz[i]) < 0.8) continue; // a street that crosses there
    const key = r.name.join('|');
    seen.set(key, [(seen.get(key)?.[0] ?? 0) + 1, r.name]);
  }
  return [...seen.values()].sort((a, b) => b[0] - a[0])[0]?.[1] ?? null;
}
// maps: [{ area, json, bin }]. Gives the network, every road with the id of its area
export function joinNet(maps) {
  const town = new Town({ reach() {} }),
    names = new Map(),
    ends = [], // where roads begin and end, by their number in the whole city
    roads = [],
    edges = [],
    signals = [],
    sig = {},
    from = [], // the first road of every area
    byText = (n) => {
      const k = n.join('|');
      if (!names.has(k)) names.set(k, names.size);
      return names.get(k);
    };
  for (const { area, json, bin } of maps) {
    town.add(area, json, bin);
    const r0 = roads.length,
      e0 = ends.length, // only roads of other areas are joined here: within one area the map has done it
      num = new Map(),
      node = (n, x, z) => {
        if (num.has(n)) return num.get(n);
        let k = ends.findIndex((q, i) => i < e0 && Math.hypot(q[0] - x, q[1] - z) < MEET);
        if (k < 0) k = ends.push([x, z]) - 1;
        num.set(n, k);
        return k;
      };
    from.push(r0);
    for (const r of json.roads) roads.push({ ...r, n: r.n < 0 ? r.n : byText(json.names[r.n]) });
    for (const e of json.graph.edges)
      edges.push({ ...e, id: e.id + r0, a: node(e.a, e.p[0], e.p[1]), b: node(e.b, e.p.at(-2), e.p.at(-1)) });
    const own = json.signals.map((s, i) => ({ ...s, id: `${area.id}/${s.id ?? i}` }));
    signals.push(...own);
    for (const [k, [s, ...rest]] of Object.entries(json.graph.sig)) {
      const [id, end] = k.split('|'),
        i = json.signals.findIndex((q) => q.id === s);
      sig[`${+id + r0}|${end}`] = [own[i < 0 ? s : i].id, ...rest];
    }
  }
  // a street that comes in from a newer part stops at the signals of the older one
  edges.forEach((e) => {
    for (const end of [0, 1]) {
      if (sig[`${e.id}|${end}`]) continue;
      const p = end ? e.p : e.p.map((_, i) => e.p[e.p.length - 2 - (i & ~1) + (i & 1)]), // towards that end
        n = p.length;
      let best = null;
      for (const s of signals)
        s.app.forEach((a, k) => {
          let back = 0;
          for (let i = n - 2; i >= 2 && back < 45; i -= 2) {
            const dx = p[i] - p[i - 2],
              dz = p[i + 1] - p[i - 1],
              L = Math.hypot(dx, dz) || 1,
              t = Math.max(0, Math.min(1, ((a.x - p[i - 2]) * dx + (a.z - p[i - 1]) * dz) / (L * L))),
              d = Math.hypot(p[i - 2] + dx * t - a.x, p[i - 1] + dz * t - a.z);
            if (d < (best?.d ?? 1.5) && (dx * a.tx + dz * a.tz) / L > 0.85)
              best = { d, at: [s.id, k, back + L * (1 - t)] };
            back += L;
          }
        });
      if (best) sig[`${e.id}|${end}`] = best.at;
    }
  });
  const net = new Net({
    json: { graph: { edges, sig }, roads },
    signals,
    surface: town.surface.bind(town),
    height: town.height.bind(town),
  });
  for (const d of net.dirs) {
    const k = from.findLastIndex((f) => f <= d.id);
    d.id -= from[k];
    d.area = maps[k].area.id;
    d.name = nameOf(
      town.parts.find((m) => m.area.id === d.area),
      d,
    );
  }
  return net;
}
export const makeNet = () => packNet(joinNet(makeIndex().map(readMap)));
export function writeNet() {
  const { json, bin } = makeNet();
  fs.writeFileSync(at('areas/net.json'), JSON.stringify(json));
  fs.writeFileSync(at('areas/net.bin'), bin);
  return json;
}
if (import.meta.main) {
  const { areas, dirs } = writeNet();
  console.log(`${dirs.length} lanes through ${areas.join(' and ')}`);
}
