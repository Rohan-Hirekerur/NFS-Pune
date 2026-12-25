// Makes the pictures of the house walls: public/tex/wall_look.jpg and wall_form.jpg, from photographs that are free to use (CREDITS.md).
// Usage: node tools/walls-texture.mjs [folder for the photographs, data/models/walls unless given]      downloads what is missing there. Needs ffmpeg and unzip
//
// Both are strips of squares, one for each surface in LAYERS (src/world/city/walls.js), upside down and one below the other, because that is how the graphics chip wants them.
// Look: the colour, as a share of the mean colour of the surface; a quarter of full white is the mean. So the game decides how bright and how coloured a wall is.
// Form: red and green are how it slopes along and up, blue is where paint holds. The last square of it holds three patterns of clouds, for damp and stains.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { LAYERS, SIZE, SLOPE } from '../src/world/city/walls.js';
const N = SIZE,
  root = path.join(import.meta.dirname, '..'),
  store = path.resolve(process.argv[2] ?? path.join(root, 'data/models/walls')),
  soft = (t) => t * t * (3 - 2 * t),
  hold = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
  light = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4),
  written = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055),
  luma = (a, o) => a[o] * 0.2126 + a[o + 1] * 0.7152 + a[o + 2] * 0.0722;
// photo: at Poly Haven, or at ambientCG when it begins with a capital letter
// even: how much of the large light and dark places is taken out, which would show that the picture repeats. steep: how strong its relief is
const PHOTOS = {
  plaster: { photo: 'painted_plaster_wall', even: 0.7, steep: 2 },
  peeling: { photo: 'PaintedPlaster013', even: 0.5, steep: 0.8, paint: (r, g, b) => (r - b) / (r + b) > 0.3 },
  mould: { photo: 'worn_mossy_plasterwall', even: 0.5, steep: 0.8 },
  cement: { photo: 'plastered_wall_04', even: 0.4, steep: 1.6 },
  concrete: { photo: 'concrete_wall_008', even: 0.6, steep: 1 },
  brick: { photo: 'brick_wall_006', even: 0.6, steep: 0.7, strong: 1.3 },
  basalt: { photo: 'stone_block_wall', even: 0.8, steep: 1, grey: 0.85, strong: 1.9 },
  mosaic: { photo: 'rounded_square_tiled_wall', even: 0.5, steep: 0.6 },
  ledge: { photo: 'rustic_stone_wall_02', even: 0.6, steep: 0.6 },
  slabs: { photo: 'stone_tile_wall', even: 0.5, steep: 0.9 },
};
const get = async (u) => {
  const r = await fetch(u, { signal: AbortSignal.timeout(60000), headers: { 'User-Agent': 'asset-fetch/1.0' } });
  if (!r.ok) throw new Error(`${r.status} ${u}`);
  return r;
};
// The files of a photograph: its colours and its directions
async function files(id) {
  const dir = path.join(store, id),
    out = ['diff', 'nor'].map((k) => path.join(dir, `${k}.jpg`));
  if (out.every((f) => fs.existsSync(f))) return out;
  fs.mkdirSync(dir, { recursive: true });
  if (/^[A-Z]/.test(id)) {
    const zip = path.join(dir, 'all.zip');
    fs.writeFileSync(
      zip,
      Buffer.from(await (await get(`https://ambientcg.com/get?file=${id}_1K-JPG.zip`)).arrayBuffer()),
    );
    ['Color', 'NormalGL'].forEach((k, i) =>
      fs.writeFileSync(out[i], execFileSync('unzip', ['-p', zip, `${id}_1K-JPG_${k}.jpg`], { maxBuffer: 1e8 })),
    );
    fs.rmSync(zip);
  } else {
    const j = await (await get(`https://api.polyhaven.com/files/${id}`)).json();
    for (const [i, k] of ['Diffuse', 'nor_gl'].entries())
      fs.writeFileSync(out[i], Buffer.from(await (await get(j[k]['1k'].jpg.url)).arrayBuffer()));
  }
  return out;
}
// A photograph as numbers from 0 to 1, upside down
const read = (f) =>
  Float32Array.from(
    execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-vf', `scale=${N}:${N}:flags=area,vflip`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e8 }), // prettier-ignore
    (v) => v / 255,
  );
const write = (f, data, layers, q) => {
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${N}x${N * layers}`, '-i', '-', '-frames:v', '1', '-pix_fmt', 'yuvj444p', '-q:v', String(q), '-map_metadata', '-1', f], { input: data }); // prettier-ignore
  console.log(`${path.relative(root, f)} ${Math.round(fs.statSync(f).size / 1024)} KB`);
};
// The mean of everything within r dots, across the edges, because the picture repeats. from has one number for each dot
function blur(from, r) {
  let a = from;
  for (const [step, line] of [
    [1, N],
    [N, 1],
    [1, N],
    [N, 1],
  ]) {
    // prettier-ignore
    const to = new Float32Array(N * N);
    for (let j = 0; j < N; j++) {
      let sum = 0;
      const at = (i) => a[j * line + ((i + N * 2) % N) * step];
      for (let i = -r; i <= r; i++) sum += at(i);
      for (let i = 0; i < N; i++) {
        to[j * line + i * step] = sum / (2 * r + 1);
        sum += at(i + r + 1) - at(i - r);
      }
    }
    a = to;
  }
  return a;
}
// How many dots it is to the edge of the paint: more than nothing where paint is, less where it has come off
function depth(on) {
  const FAR = 60,
    d = [on, on.map((v) => 1 - v)].map((m) => {
      const a = Float32Array.from(m, (v) => (v ? FAR : 0));
      for (let round = 0; round < 2; round++)
        for (const way of [1, -1])
          for (let k = 0; k < N * N; k++) {
            const o = way > 0 ? k : N * N - 1 - k,
              x = o % N,
              y = (o - x) / N,
              q = (i, j) => a[((y + j * way + N) % N) * N + ((x + i * way + N) % N)];
            a[o] = Math.min(a[o], q(-1, 0) + 1, q(0, -1) + 1, q(-1, -1) + 1.4, q(1, -1) + 1.4);
          }
      return a;
    });
  return d[0].map((v, o) => (v - d[1][o]) / FAR);
}
let s = 11;
const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
function clouds() {
  const to = new Float32Array(N * N);
  for (const [n, tall] of [
    [4, 0.5],
    [16, 0.5],
    [64, 0.35],
  ]) {
    // prettier-ignore
    const g = Float32Array.from({ length: n * n }, rnd);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const x = (i / N) * n,
          y = (j / N) * n,
          X = Math.floor(x),
          Y = Math.floor(y),
          u = soft(x - X),
          v = soft(y - Y),
          c = (a, b) => g[((Y + b) % n) * n + ((X + a) % n)];
        to[j * N + i] +=
          ((c(0, 0) * (1 - u) + c(1, 0) * u) * (1 - v) + (c(0, 1) * (1 - u) + c(1, 1) * u) * v - 0.5) * tall;
      }
  }
  return to;
}
const byte = (v) => Math.round(hold(v) * 255),
  look = new Uint8Array(N * N * 3 * LAYERS.length),
  form = new Uint8Array(N * N * 3 * (LAYERS.length + 1));
for (const [layer, name] of LAYERS.entries()) {
  const { photo, even, steep, paint, grey = 0, strong = 1 } = PHOTOS[name],
    [colour, way] = (await files(photo)).map(read),
    c = colour.map(light),
    on = Uint8Array.from({ length: N * N }, (_, o) => (paint ? +paint(...colour.subarray(o * 3, o * 3 + 3)) : 1)),
    holds = paint ? depth(on) : null,
    // paint and what is under it each have a mean of their own, so that the game can colour them apart
    means = [0, 1].map((k) => {
      const m = [0, 0, 0];
      let n = 0;
      for (let o = 0; o < N * N; o++) if (on[o] === k) for (let q = (n++, 0); q < 3; q++) m[q] += c[o * 3 + q];
      return m.map((v) => v / n);
    }),
    share = Float32Array.from(c, (v, i) => v / means[on[Math.floor(i / 3)]][i % 3]),
    wide = blur(
      Float32Array.from({ length: N * N }, (_, o) => luma(share, o * 3)),
      N >> 3,
    );
  for (let o = 0; o < N * N; o++) {
    const l = luma(share, o * 3),
      flat = wide[o] ** -even;
    for (let q = 0; q < 3; q++) {
      const v = share[o * 3 + q] * (1 - grey) + l * grey;
      look[(layer * N * N + o) * 3 + q] = byte(written(hold((v * flat) ** strong / 4)));
    }
    const n = [0, 1, 2].map((q) => way[o * 3 + q] * 2 - 1),
      f = (layer * N * N + o) * 3;
    for (const q of [0, 1]) form[f + q] = byte(((n[q] / Math.max(n[2], 0.3)) * steep) / SLOPE / 2 + 0.5);
    form[f + 2] = holds ? byte(holds[o] * 0.5 + 0.5) : 255;
  }
}
for (let q = 0; q < 3; q++) {
  const a = clouds();
  for (let o = 0; o < N * N; o++) form[(LAYERS.length * N * N + o) * 3 + q] = byte(a[o] + 0.5);
}
write(path.join(root, 'public/tex/wall_look.jpg'), look, LAYERS.length, 3);
write(path.join(root, 'public/tex/wall_form.jpg'), form, LAYERS.length + 1, 3);
