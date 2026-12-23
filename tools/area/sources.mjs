// Downloads what a map is built from, for any part of the world: streets, ground and building heights. bbox: [west, south, east, north] in degrees.
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { fromUrl } from 'geotiff';
import proj4 from 'proj4';
const HEAD = { 'user-agent': 'open-map-builder/1.0' },
  wait = (s) => new Promise((r) => setTimeout(r, s * 1000)),
  get = (u, s = 30, o = {}) => fetch(u, { headers: HEAD, signal: AbortSignal.timeout(s * 1000), ...o }),
  say = (t) => console.log(`     ${t}`);

// --- where is it? OpenStreetMap's place search
export async function find(name) {
  const r = await get(
    `https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q: name, format: 'jsonv2', limit: 5, 'accept-language': 'en', namedetails: 1 })}`,
  );
  if (!r.ok)
    throw new Error(
      `The place search answered ${r.status}. Try again, or give the middle yourself: --at=18.5073,73.8057`,
    );
  return (await r.json()).map((p) => ({
    name: p.display_name,
    lat: Number(p.lat),
    lon: Number(p.lon),
    mr: p.namedetails?.['name:mr'] ?? '',
  }));
}

// --- streets, houses and shops: OpenStreetMap. The free servers are often busy, and some answer an error page with "200 OK", so every answer is checked. They ask scripts not to insist: each is asked once.
const SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];
const tidy = (l) => {
  const seen = new Map();
  for (const e of l)
    seen.set(
      e.type + e.id,
      e.type === 'node'
        ? { type: e.type, id: e.id, lat: e.lat, lon: e.lon, ...(e.tags && { tags: e.tags }) }
        : {
            type: e.type,
            id: e.id,
            ...(e.nodes && { nodes: e.nodes }),
            ...(e.members && { members: e.members }),
            ...(e.tags && { tags: e.tags }),
          },
    );
  return [...seen.values()].sort((a, b) => (a.type < b.type ? -1 : a.type > b.type ? 1 : a.id - b.id));
}; // always in the same order, whichever server answered
export async function osm([w, s, e, n]) {
  const box = `(${s},${w},${n},${e})`,
    body = new URLSearchParams({ data: `[out:json][timeout:50];(way${box};>;node${box};rel${box};);out body;` }),
    good = (d) => d?.elements?.some((q) => q.type === 'way' && q.tags?.highway);
  for (const u of SERVERS) {
    try {
      const r = await get(u, 60, { method: 'POST', body }),
        d = JSON.parse(await r.text());
      if (good(d) && !/error/i.test(d.remark ?? ''))
        return { source: new URL(u).host, date: d.osm3s?.timestamp_osm_base ?? '', elements: tidy(d.elements) };
    } catch {
      /* busy, or an error page */
    }
    say(`${new URL(u).host} is busy, trying the next server`);
  }
  // last resort: OpenStreetMap's own server, in small boxes one after the other
  const all = [],
    k = Math.max(1, Math.ceil(Math.max(e - w, n - s) / 0.008));
  for (let i = 0; i < k; i++)
    for (let j = 0; j < k; j++) {
      const b = [
          w + ((e - w) * i) / k,
          s + ((n - s) * j) / k,
          w + ((e - w) * (i + 1)) / k,
          s + ((n - s) * (j + 1)) / k,
        ],
        r = await get(`https://api.openstreetmap.org/api/0.6/map?bbox=${b.map((v) => v.toFixed(6))}`, 60, {
          headers: { ...HEAD, accept: 'application/json' },
        });
      if (!r.ok)
        throw new Error(
          `No street-map server could answer (the last one said ${r.status}). Try again in a few minutes.`,
        );
      all.push(...(await r.json()).elements);
      await wait(1);
    }
  return { source: 'api.openstreetmap.org', date: new Date().toISOString(), elements: tidy(all) };
}

// --- height of the ground: AWS Terrain Tiles, one Float32 grid
export async function terrain([w, s, e, n], Z = 14) {
  const X = (lon) => ((lon + 180) / 360) * 2 ** Z,
    Y = (lat) => {
      const r = (lat * Math.PI) / 180;
      return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** Z;
    },
    px0 = Math.floor(X(w) * 256),
    px1 = Math.ceil(X(e) * 256),
    py0 = Math.floor(Y(n) * 256),
    py1 = Math.ceil(Y(s) * 256),
    W = px1 - px0,
    H = py1 - py0,
    g = new Float32Array(W * H),
    jobs = [];
  for (let tx = px0 >> 8; tx <= (px1 - 1) >> 8; tx++)
    for (let ty = py0 >> 8; ty <= (py1 - 1) >> 8; ty++)
      jobs.push(
        (async () => {
          let r;
          for (let k = 0; k < 3 && !r?.ok; k++)
            r = await get(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/${tx}/${ty}.png`).catch(
              () => null,
            );
          if (!r?.ok) throw new Error(`The ground heights (square ${tx}/${ty}) could not be downloaded`);
          const p = PNG.sync.read(Buffer.from(await r.arrayBuffer()));
          for (let y = 0; y < 256; y++)
            for (let x = 0; x < 256; x++) {
              const gx = tx * 256 + x - px0,
                gy = ty * 256 + y - py0;
              if (gx < 0 || gy < 0 || gx >= W || gy >= H) continue;
              const i = (y * 256 + x) * 4;
              g[gy * W + gx] = p.data[i] * 256 + p.data[i + 1] + p.data[i + 2] / 256 - 32768;
            }
        })(),
      );
  await Promise.all(jobs);
  return { meta: { source: 'AWS Terrain Tiles (terrarium)', z: Z, px0, py0, w: W, h: H }, data: g };
}

// --- heights of buildings: Google Open Buildings 2.5D Temporal, 2023. Its files are sorted into S2 cells of about 70 km, and each file's place is only written inside it.
export function s2token(lat, lon, level = 7) {
  const a = (lat * Math.PI) / 180,
    b = (lon * Math.PI) / 180,
    p = [Math.cos(a) * Math.cos(b), Math.cos(a) * Math.sin(b), Math.sin(a)],
    m = p.reduce((q, v, i) => (Math.abs(v) > Math.abs(p[q]) ? i : q), 0),
    f = p[m] < 0 ? m + 3 : m,
    [x, y, z] = p,
    [u, v] = [
      [y / x, z / x],
      [-x / y, z / y],
      [-x / z, -y / z],
      [z / x, y / x],
      [z / y, -x / y],
      [-y / z, -x / z],
    ][f],
    st = (q) => (q >= 0 ? 0.5 * Math.sqrt(1 + 3 * q) : 1 - 0.5 * Math.sqrt(1 - 3 * q)),
    ij = (q) => Math.max(0, Math.min(2 ** 30 - 1, Math.floor(st(q) * 2 ** 30))),
    i = ij(u),
    j = ij(v),
    POS = [
      [0, 1, 3, 2],
      [0, 3, 1, 2],
      [2, 3, 1, 0],
      [2, 1, 3, 0],
    ],
    TURN = [1, 0, 0, 3];
  let o = f & 1,
    id = BigInt(f);
  for (let k = 29; k >= 30 - level; k--) {
    const q = POS[o][(((i >> k) & 1) << 1) | ((j >> k) & 1)];
    id = (id << 2n) | BigInt(q);
    o ^= TURN[q];
  }
  id = ((id << 1n) | 1n) << BigInt(60 - 2 * level);
  return id.toString(16).padStart(16, '0').replace(/0+$/, '');
}
const STORE = 'https://storage.googleapis.com/',
  utm = (epsg) => `+proj=utm +zone=${epsg % 100}${epsg > 32700 ? ' +south' : ''} +datum=WGS84 +units=m`;
async function index(cell, cache) {
  // every file of a cell with the square it covers; read once, about a minute, then kept
  const f = path.join(cache, `height-tiles-${cell}.json`);
  if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f));
  const names = [];
  let token = '';
  do {
    const d = await (
      await get(
        `${STORE}storage/v1/b/open-buildings-temporal-data/o?prefix=v1/geotiffs/${cell}_2023_06_30/&maxResults=1000&fields=items(name),nextPageToken${token && `&pageToken=${encodeURIComponent(token)}`}`,
      )
    ).json();
    names.push(...(d.items ?? []).map((q) => q.name));
    token = d.nextPageToken ?? '';
  } while (token);
  if (names.length) say(`reading where ${names.length} height files of cell ${cell} lie (only the first time)`);
  const out = [],
    queue = [...names];
  let bad = 0;
  await Promise.all(
    Array.from({ length: 16 }, async () => {
      while (queue.length) {
        const name = queue.shift();
        for (let k = 0; ; k++) {
          try {
            const im = await (
              await fromUrl(`${STORE}open-buildings-temporal-data/${name}`, {}, AbortSignal.timeout(20000))
            ).getImage(0);
            out.push({ name, epsg: im.getGeoKeys().ProjectedCSTypeGeoKey, box: im.getBoundingBox() });
            break;
          } catch {
            if (k > 1) {
              bad++;
              break;
            }
          }
        }
      }
    }),
  );
  if (!bad) {
    fs.mkdirSync(cache, { recursive: true });
    fs.writeFileSync(f, JSON.stringify(out));
  }
  return out;
}
export async function heights([w, s, e, n], cache) {
  const cells = [
      ...new Set(
        [
          [w, s],
          [e, s],
          [w, n],
          [e, n],
          [(w + e) / 2, (s + n) / 2],
        ].map(([x, y]) => s2token(y, x)),
      ),
    ],
    tiles = (await Promise.all(cells.map((c) => index(c, cache)))).flat();
  if (!tiles.length) return null;
  const epsg = tiles[0].epsg,
    P = proj4('EPSG:4326', utm(epsg)),
    [x0, y0] = P.forward([w, s]),
    [x1, y1] = P.forward([e, n]),
    W = Math.round((x1 - x0) / 2),
    H = Math.round((y1 - y0) / 2),
    N = W * H,
    cw = (x1 - x0) / W,
    ch = (y1 - y0) / H,
    g = new Float32Array(N * 3);
  let parts = 0;
  for (const t of tiles) {
    const [a, b, c, d] = t.box,
      i0 = Math.max(0, Math.ceil((a - x0) / cw)),
      i1 = Math.min(W, Math.floor((c - x0) / cw)),
      j0 = Math.max(0, Math.ceil((y1 - d) / ch)),
      j1 = Math.min(H, Math.floor((y1 - b) / ch));
    if (t.epsg !== epsg || i1 - i0 < 2 || j1 - j0 < 2) continue;
    const r = await (
      await fromUrl(`${STORE}open-buildings-temporal-data/${t.name}`, { blockSize: 1 << 20 })
    ).readRasters({
      bbox: [x0 + i0 * cw, y1 - j1 * ch, x0 + i1 * cw, y1 - j0 * ch],
      width: i1 - i0,
      height: j1 - j0,
      resampleMethod: 'nearest',
      interleave: false,
    });
    parts++;
    for (let j = j0; j < j1; j++)
      for (let i = i0; i < i1; i++) {
        const q = (j - j0) * (i1 - i0) + i - i0,
          k = j * W + i;
        if (!(r[2][q] > g[2 * N + k])) continue;
        for (let B = 0; B < 3; B++) g[B * N + k] = r[B][q];
      }
  }
  return parts
    ? {
        meta: {
          source: 'Google Open Buildings 2.5D Temporal v1, 2023-06-30',
          w: W,
          h: H,
          bands: 3,
          utm: [x0, y0, x1, y1],
          epsg,
        },
        data: g,
      }
    : null;
}
