// Finds the Open Buildings 2.5D (2023) raster that covers a lon/lat, reading only TIFF headers.
import { fromUrl } from 'geotiff';
import proj4 from 'proj4';
const [lon, lat] = [Number(process.argv[2] ?? 73.845), Number(process.argv[3] ?? 18.5205)];
const base = 'https://storage.googleapis.com/';
const cell = process.argv[4] ?? '3bc2c';
let items = [], token = '';
do {
  const u = `${base}storage/v1/b/open-buildings-temporal-data/o?prefix=v1/geotiffs/${cell}_2023_06_30/&maxResults=1000&fields=items(name,size),nextPageToken${token ? `&pageToken=${encodeURIComponent(token)}` : ''}`;
  const d = await (await fetch(u, { signal: AbortSignal.timeout(20000) })).json();
  items.push(...(d.items ?? [])); token = d.nextPageToken;
} while (token);
console.log('tiles', items.length);
const queue = [...items]; let found = 0, failed = 0;
async function worker() {
  while (queue.length) {
    const it = queue.shift();
    try {
      const t = await fromUrl(`${base}open-buildings-temporal-data/${it.name}`, {}, AbortSignal.timeout(20000));
      const im = await t.getImage(0);
      const epsg = im.getGeoKeys().ProjectedCSTypeGeoKey;
      const [x, y] = proj4('EPSG:4326', `+proj=utm +zone=${epsg % 100} +datum=WGS84 +units=m`, [lon, lat]);
      const [a, b, c, d] = im.getBoundingBox();
      if (x >= a && x <= c && y >= b && y <= d) { found++; console.log('HIT', it.name, it.size, 'EPSG', epsg, 'size', im.getWidth(), im.getHeight(), 'bands', im.getSamplesPerPixel(), 'res', im.getResolution(), 'bbox', a, b, c, d); }
    } catch (e) { failed++; if (failed < 4) console.log('fail', it.name, String(e).slice(0, 90)); }
  }
}
await Promise.all(Array.from({ length: 12 }, worker));
console.log({ found, failed });
