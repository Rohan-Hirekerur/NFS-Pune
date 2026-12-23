// Paints public/tex/clouds.jpg: a sheet of night cloud seen from above, for the parts of the city map that are not built yet.
// It repeats without a seam, so the game can lay it over any distance. Usage: node tools/build-clouds.mjs   (a few seconds, uses the Mac's own picture tool)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { PNG } from 'pngjs';
const N = 1024,
  OUT = path.join(import.meta.dirname, '../public/tex/clouds.jpg'),
  mix = (a, b, t) => a + (b - a) * t,
  clamp = (v) => Math.max(0, Math.min(1, v)),
  soft = (a, b, v) => {
    const t = clamp((v - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
const dirs = Array.from({ length: 64 }, (_, i) => [Math.cos((i / 64) * Math.PI * 2), Math.sin((i / 64) * Math.PI * 2)]),
  hash = (x, y, s) => {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return (h ^ (h >>> 16)) >>> 0;
  };
// smooth noise that repeats after `n` cells; x and y run from 0 to 1 over the sheet
const noise = (x, y, n, s) => {
  x *= n;
  y *= n;
  const xi = Math.floor(x),
    yi = Math.floor(y),
    u = x - xi,
    v = y - yi,
    w = (t) => t * t * t * (t * (t * 6 - 15) + 10),
    g = (i, j) => {
      const d = dirs[hash((((xi + i) % n) + n) % n, (((yi + j) % n) + n) % n, s) & 63];
      return d[0] * (u - i) + d[1] * (v - j);
    };
  return mix(mix(g(0, 0), g(1, 0), w(u)), mix(g(0, 1), g(1, 1), w(u)), w(v)) * 1.5;
};
const sum = (x, y, n, s, oct, f) => {
  let r = 0,
    a = 0.5,
    all = 0;
  for (let o = 0; o < oct; o++) {
    r += a * f(noise(x, y, n << o, s + o));
    all += a;
    a *= 0.5;
  }
  return r / all;
};
// round puffs: how close the nearest of the scattered points is, 1 at a point and 0 far from all of them
const cell = (x, y, n, s) => {
  x *= n;
  y *= n;
  const xi = Math.floor(x),
    yi = Math.floor(y);
  let d = 9;
  for (let j = -1; j < 2; j++)
    for (let i = -1; i < 2; i++) {
      const h = hash((((xi + i) % n) + n) % n, (((yi + j) % n) + n) % n, s),
        u = xi + i + (h & 1023) / 1023 - x,
        v = yi + j + ((h >>> 10) & 1023) / 1023 - y;
      d = Math.min(d, u * u + v * v);
    }
  return clamp(1 - d * 1.15);
};
const H = new Float32Array(N * N);
for (let j = 0; j < N; j++)
  for (let i = 0; i < N; i++) {
    const x = i / N,
      y = j / N,
      wx = sum(x, y, 5, 11, 5, (v) => v),
      wy = sum(x, y, 5, 31, 5, (v) => v),
      u = x + wx * 0.05,
      v = y + wy * 0.05,
      bank = clamp(sum(u, v, 3, 51, 4, (q) => q) * 0.95 + 0.5),
      a = x + wx * 0.022,
      b = y + wy * 0.022;
    const puff =
      cell(a, b, 9, 71) * 0.5 + cell(a, b, 19, 72) * 0.27 + cell(a, b, 41, 73) * 0.15 + cell(a, b, 83, 74) * 0.08;
    H[j * N + i] = bank * 0.55 + puff * (0.25 + bank * 0.5); // broad banks of cloud, heaped up with puffs where they are thick
  }
const blur = (S, r) => {
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
    ]) {
      const O = new Float32Array(S.length);
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          let t = 0;
          for (let k = -r; k <= r; k++) t += S[((j + dy * k + N) % N) * N + ((i + dx * k + N) % N)];
          O[j * N + i] = t / (2 * r + 1);
        }
      S = O;
    }
    return S;
  },
  get = (S, i, j) => S[((j + N) % N) * N + ((i + N) % N)],
  fine = blur(H, 1),
  wide = blur(blur(H, 16), 16);
const p = new PNG({ width: N, height: N }),
  LOW = [11, 15, 25],
  MID = [47, 57, 79],
  TOP = [140, 153, 180];
// moonlight from the upper left, darker in the hollows between the puffs
for (let j = 0; j < N; j++)
  for (let i = 0; i < N; i++) {
    const h = get(fine, i, j),
      side = (r) =>
        (get(fine, i + r, j) - get(fine, i - r, j)) * 0.62 + (get(fine, i, j + r) - get(fine, i, j - r)) * 0.78,
      moon = clamp(0.5 + side(2) * 2.6 + side(6) * 1.5),
      hollow = soft(-0.16, 0.13, h - get(wide, i, j)),
      v = clamp(soft(0.2, 0.95, h) * 0.62 + (moon - 0.5) * 0.62 + (hollow - 0.5) * 0.3 + 0.1),
      k = (j * N + i) * 4;
    for (let c = 0; c < 3; c++)
      p.data[k + c] = Math.round(v < 0.5 ? mix(LOW[c], MID[c], v * 2) : mix(MID[c], TOP[c], v * 2 - 1));
    p.data[k + 3] = 255;
  }
const t = `${OUT}.png`;
fs.writeFileSync(t, PNG.sync.write(p));
execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '82', t, '--out', OUT], { stdio: 'ignore' });
fs.unlinkSync(t);
console.log(`${path.relative(process.cwd(), OUT)}: ${Math.round(fs.statSync(OUT).size / 1024)} KB`);
