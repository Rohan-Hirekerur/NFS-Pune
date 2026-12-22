// Crops Google Open Buildings 2.5D Temporal (2023) to our patch and stores it as a compact raster.
import { fromUrl } from 'geotiff';
import proj4 from 'proj4';
import fs from 'node:fs';
const URL_ = 'https://storage.googleapis.com/open-buildings-temporal-data/v1/geotiffs/3bc2c_2023_06_30/tile_L2SatnJj5Ko.tif';
const BBOX = [73.834, 18.508, 73.856, 18.534]; // lon0 lat0 lon1 lat1
const utm = '+proj=utm +zone=43 +datum=WGS84 +units=m';
const [x0, y0] = proj4('EPSG:4326', utm, [BBOX[0], BBOX[1]]), [x1, y1] = proj4('EPSG:4326', utm, [BBOX[2], BBOX[3]]);
const t = await fromUrl(URL_, { blockSize: 1 << 20 });
const n = await t.getImageCount();
for (let i = 0; i < n; i++) { const im = await t.getImage(i); console.log(i, im.getWidth(), im.getTileWidth(), im.getSampleFormat(), im.getBitsPerSample()); }
const w = Math.round((x1 - x0) / 2), h = Math.round((y1 - y0) / 2);
const r = await t.readRasters({ bbox: [x0, y0, x1, y1], width: w, height: h, resampleMethod: 'nearest', interleave: false });
const md = (await t.getImage(0)).getGDALMetadata(); console.log('meta', JSON.stringify(md));
r.forEach((b, i) => { let mn = 1e9, mx = -1e9, s = 0; for (const v of b) { if (v < mn) mn = v; if (v > mx) mx = v; s += v; } console.log('band', i, mn, mx, s / b.length); });
fs.mkdirSync('data/raw', { recursive: true });
fs.writeFileSync('data/raw/heights.bin', Buffer.from(new Float32Array([...r].flatMap((b) => Array.from(b))).buffer));
fs.writeFileSync('data/raw/heights.json', JSON.stringify({ source: 'Google Open Buildings 2.5D Temporal v1, 2023-06-30', w, h, bands: r.length, utm: [x0, y0, x1, y1], epsg: 32643 }, null, 1));
console.log('saved', w, h, r.length);
