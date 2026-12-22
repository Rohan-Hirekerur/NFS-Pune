// Downloads Terrarium elevation tiles (AWS Open Data) for the patch and stores one Float32 grid.
import { PNG } from 'pngjs';
import fs from 'node:fs';
const Z = 14, B = [73.834, 18.508, 73.856, 18.534];
const X = (lon) => ((lon + 180) / 360) * 2 ** Z, Y = (lat) => { const r = (lat * Math.PI) / 180; return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** Z; };
const px0 = Math.floor(X(B[0]) * 256), px1 = Math.ceil(X(B[2]) * 256), py0 = Math.floor(Y(B[3]) * 256), py1 = Math.ceil(Y(B[1]) * 256);
const w = px1 - px0, h = py1 - py0, g = new Float32Array(w * h), jobs = [];
for (let tx = px0 >> 8; tx <= (px1 - 1) >> 8; tx++) for (let ty = py0 >> 8; ty <= (py1 - 1) >> 8; ty++) jobs.push((async () => {
  const r = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/${tx}/${ty}.png`, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`tile ${tx}/${ty}: ${r.status}`);
  const p = PNG.sync.read(Buffer.from(await r.arrayBuffer()));
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const gx = tx * 256 + x - px0, gy = ty * 256 + y - py0; if (gx < 0 || gy < 0 || gx >= w || gy >= h) continue; const i = (y * 256 + x) * 4; g[gy * w + gx] = p.data[i] * 256 + p.data[i + 1] + p.data[i + 2] / 256 - 32768; }
})());
await Promise.all(jobs);
fs.mkdirSync('data/raw', { recursive: true });
fs.writeFileSync('data/raw/terrain.bin', Buffer.from(g.buffer));
fs.writeFileSync('data/raw/terrain.json', JSON.stringify({ source: 'AWS Terrain Tiles (terrarium)', z: Z, px0, py0, w, h }));
let mn = 1e9, mx = -1e9; for (const v of g) { mn = Math.min(mn, v); mx = Math.max(mx, v); } console.log('tiles', jobs.length, 'grid', w, h, 'min', mn, 'max', mx);
for (const [n, lon, lat] of [['Deccan', 73.8424, 18.5152], ['McD', 73.8444, 18.5182], ['Balgandharva', 73.8483, 18.5224], ['north JM', 73.8511, 18.5273], ['FC gate', 73.8413, 18.5236]]) console.log(n, g[Math.floor(Y(lat) * 256 - py0) * w + Math.floor(X(lon) * 256 - px0)].toFixed(1));
