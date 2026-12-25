// Makes the picture of all roads and footpaths, public/tex/road_layers.webp, from CC0 textures of Poly Haven. Usage: node tools/build-ground.mjs
// The surfaces lie below each other. Each is a row of four squares: its colour, how far it leans to the right and downwards (128 is flat), and how rough it is, the
// last three in grey, because WebP keeps grey sharper than colour. src/world/city/layers.js takes them apart while the game loads.
import fs from 'node:fs';
import path from 'node:path';
import { Buffer } from 'node:buffer';
import { chromium } from 'playwright-core';
import { LAYERS, SIDE } from '../src/world/city/paving.js';
const root = path.join(import.meta.dirname, '..'),
  raw = path.join(root, 'data/models/ground'), // not in git
  out = path.join(root, 'public/tex/road_layers.webp'),
  AGENT = { headers: { 'User-Agent': 'asset-fetch/1.0' } };
fs.mkdirSync(raw, { recursive: true });
const read = async (id, what) => {
  const f = path.join(raw, `${id}_${what}.jpg`);
  if (!fs.existsSync(f)) {
    const list = await (await fetch(`https://api.polyhaven.com/files/${id}`, AGENT)).json(),
      r = await fetch(list[what]['1k'].jpg.url, AGENT);
    if (!r.ok) throw new Error(`${id} ${what}: ${r.status}`);
    fs.writeFileSync(f, Buffer.from(await r.arrayBuffer()));
  }
  return `data:image/jpeg;base64,${fs.readFileSync(f).toString('base64')}`;
};
const rows = [];
for (const l of LAYERS)
  rows.push({ even: l.even, pictures: await Promise.all(['Diffuse', 'nor_gl', 'Rough'].map((w) => read(l.from, w))) });

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage(),
    { url, means } = await page.evaluate(
      async ([rows, N]) => {
        const c = new OffscreenCanvas(N * 4, N * rows.length),
          g = c.getContext('2d'),
          means = [];
        const pixels = async (src) => {
          const m = await createImageBitmap(await (await fetch(src)).blob(), {
              colorSpaceConversion: 'none',
              resizeWidth: N,
              resizeHeight: N,
              resizeQuality: 'high',
            }),
            q = new OffscreenCanvas(N, N).getContext('2d');
          q.drawImage(m, 0, 0);
          return q.getImageData(0, 0, N, N).data;
        };
        // Large light and dark spots are what the eye finds again in a repeated picture. even: how much of them is taken out. They are looked for around the edge too
        const flatten = (d, even) => {
          const B = 48,
            n = N / B,
            sum = new Float32Array(n * n * 3),
            all = [0, 0, 0];
          for (let i = 0; i < N * N; i++) {
            const k = Math.floor(Math.floor(i / N) / B) * n + Math.floor((i % N) / B);
            for (let q = 0; q < 3; q++) {
              sum[k * 3 + q] += d[i * 4 + q] / (B * B);
              all[q] += d[i * 4 + q] / (N * N);
            }
          }
          const at = (x, y, q) => sum[(((y + n) % n) * n + ((x + n) % n)) * 3 + q],
            s = (t) => t * t * (3 - 2 * t);
          for (let i = 0; i < N * N; i++) {
            const x = (i % N) / B - 0.5,
              y = Math.floor(i / N) / B - 0.5,
              a = Math.floor(x),
              b = Math.floor(y),
              u = s(x - a),
              v = s(y - b);
            for (let q = 0; q < 3; q++) {
              const here =
                (at(a, b, q) * (1 - u) + at(a + 1, b, q) * u) * (1 - v) +
                (at(a, b + 1, q) * (1 - u) + at(a + 1, b + 1, q) * u) * v;
              d[i * 4 + q] = Math.round(Math.min(255, d[i * 4 + q] * (1 + even * (all[q] / here - 1))));
            }
          }
        };
        for (const [r, { pictures, even }] of rows.entries()) {
          const [col, nor, rough] = await Promise.all(pictures.map(pixels));
          flatten(col, even);
          const linear = [0, 0, 0];
          let dull = 0;
          for (let i = 0; i < N * N; i++) {
            for (let q = 0; q < 3; q++) linear[q] += (col[i * 4 + q] / 255) ** 2.2 / (N * N);
            dull += rough[i * 4] / 255 / (N * N);
          }
          means.push({ colour: linear.map((v) => +v.toFixed(4)), rough: +dull.toFixed(3) });
          const grey = (f) => {
            const m = new ImageData(N, N);
            for (let i = 0; i < N * N; i++) {
              m.data[i * 4] = m.data[i * 4 + 1] = m.data[i * 4 + 2] = f(i);
              m.data[i * 4 + 3] = 255;
            }
            return m;
          };
          for (let i = 0; i < N * N; i++) col[i * 4 + 3] = 255;
          g.putImageData(new ImageData(col, N, N), 0, r * N);
          g.putImageData(
            grey((i) => nor[i * 4]),
            N,
            r * N,
          );
          g.putImageData(
            grey((i) => 255 - nor[i * 4 + 1]),
            N * 2,
            r * N,
          );
          g.putImageData(
            grey((i) => rough[i * 4]),
            N * 3,
            r * N,
          );
        }
        const b = await c.convertToBlob({ type: 'image/webp', quality: 0.8 }),
          url = await new Promise((ok) => {
            const f = new FileReader();
            f.onload = () => ok(f.result);
            f.readAsDataURL(b);
          });
        return { url, means };
      },
      [rows, SIDE],
    );
  fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
  console.log(`${path.relative(root, out)}: ${Math.round(fs.statSync(out).size / 1024)} KB`);
  means.forEach((m, i) => console.log(LAYERS[i].from, m.colour.join(' '), 'rough', m.rough));
} finally {
  await browser.close();
}
