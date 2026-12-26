// A quick look at the shapes of the city with no browser and no graphics chip: node tools/preview.mjs out.png "x,z,heading[,height[,pitch]]" ["..." more views, stacked] [--map=public/areas/<id>/map]
// Flat daylight colours only. It shows what floats, is buried or faces the wrong way; how things really look is checked on the phone.
import fs from 'node:fs';
import { PNG } from 'pngjs';
import { Ground, buildTile } from '../src/world/city/tile.js';
const [out, ...views] = process.argv.slice(2).filter((a) => !a.startsWith('--')),
  M = process.argv.find((a) => a.startsWith('--map='))?.slice(6) ?? 'public/map/pune',
  R = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url)),
  map = JSON.parse(R(`${M}.json`)),
  raw = R(`${M}.bin`),
  bin = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length);
map.boards = JSON.parse(R('public/tex/boards.json'));
const G = new Ground(map, bin),
  W = 960,
  H = 440,
  FLAT = {
    road: [70, 72, 80],
    walk: [150, 128, 112],
    land: [104, 98, 74],
    wall: [196, 172, 134],
    shop: [240, 225, 170],
    sign: [200, 60, 60],
    board: [60, 110, 200],
    sig: [20, 20, 20],
    show: [50, 110, 235],
  },
  built = new Map(),
  img = new PNG({ width: W, height: H * views.length }),
  tile = (t) => {
    if (!built.has(t)) built.set(t, buildTile(map, bin, t, G));
    return built.get(t);
  };
views.forEach((v, n) => {
  const [x, z, h, up = 1.7, pitch = 0] = v.split(',').map(Number),
    eye = [x, G.y(x, z) + 0.15 + up, z],
    f = [Math.cos(h) * Math.cos(pitch), Math.sin(pitch), Math.sin(h) * Math.cos(pitch)],
    r = [-Math.sin(h), 0, Math.cos(h)],
    u = [-Math.cos(h) * Math.sin(pitch), Math.cos(pitch), -Math.sin(h) * Math.sin(pitch)],
    k = H / 2 / Math.tan(0.52),
    zb = new Float32Array(W * H).fill(1e9),
    o0 = H * n;
  for (let i = 0; i < W * H; i++) img.data.set([150, 178, 208, 255], (o0 * W + i) * 4);
  const draw = (p, idx, col) => {
    for (let i = 0; i < idx.length; i += 3) {
      const P = [0, 1, 2].map((q) => {
        const a = idx[i + q] * 3,
          d = [p[a] - eye[0], p[a + 1] - eye[1], p[a + 2] - eye[2]];
        return [
          d[0] * r[0] + d[2] * r[2],
          d[0] * u[0] + d[1] * u[1] + d[2] * u[2],
          d[0] * f[0] + d[1] * f[1] + d[2] * f[2],
        ];
      });
      let poly = [];
      for (let q = 0; q < 3; q++) {
        const A = P[q],
          B = P[(q + 1) % 3],
          N = 0.15;
        if (A[2] > N) poly.push(A);
        if (A[2] > N !== B[2] > N) {
          const t = (N - A[2]) / (B[2] - A[2]);
          poly.push(A.map((c, m) => c + (B[m] - c) * t));
        }
      }
      if (poly.length < 3) continue;
      const a = idx[i] * 3,
        b = idx[i + 1] * 3,
        c = idx[i + 2] * 3,
        e = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]],
        g = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]],
        nn = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]],
        l = Math.hypot(...nn) || 1;
      if (nn[0] * (eye[0] - p[a]) + nn[1] * (eye[1] - p[a + 1]) + nn[2] * (eye[2] - p[a + 2]) < 0) continue;
      const s = 0.55 + 0.3 * Math.max(0, nn[1] / l) + 0.25 * Math.abs((nn[0] * 0.8 + nn[2] * 0.6) / l),
        C = col(idx[i]);
      const S = poly.map(([X, Y, Z]) => [W / 2 + (X / Z) * k, H / 2 - (Y / Z) * k, 1 / Z]);
      for (let q = 1; q + 1 < S.length; q++) {
        const [A, B, D] = [S[0], S[q], S[q + 1]],
          ar = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]);
        if (Math.abs(ar) < 1e-6) continue;
        for (
          let y = Math.max(0, Math.floor(Math.min(A[1], B[1], D[1])));
          y <= Math.min(H - 1, Math.max(A[1], B[1], D[1]));
          y++
        )
          for (
            let X = Math.max(0, Math.floor(Math.min(A[0], B[0], D[0])));
            X <= Math.min(W - 1, Math.max(A[0], B[0], D[0]));
            X++
          ) {
            const w1 = ((X + 0.5 - A[0]) * (D[1] - A[1]) - (y + 0.5 - A[1]) * (D[0] - A[0])) / ar,
              w2 = ((B[0] - A[0]) * (y + 0.5 - A[1]) - (B[1] - A[1]) * (X + 0.5 - A[0])) / ar;
            if (w1 < 0 || w2 < 0 || w1 + w2 > 1) continue;
            const d = 1 / (A[2] + (B[2] - A[2]) * w1 + (D[2] - A[2]) * w2),
              o = y * W + X;
            if (d < zb[o]) {
              zb[o] = d;
              const m = Math.min(1, 1.15 - d / 260);
              img.data.set(
                [C[0] * s * m, C[1] * s * m, C[2] * s * m].map((c) => Math.min(255, c)),
                (o0 * W + o) * 4,
              );
            }
          }
      }
    }
  };
  for (const t of map.tiles) {
    if (Math.hypot(Math.max(t.x - x, 0, x - t.x - map.tile), Math.max(t.z - z, 0, z - t.z - map.tile)) > 95) continue;
    const T = tile(t);
    for (const m of T.meshes) {
      if (m.mat === 'haze' || m.mat === 'shade') continue;
      draw(
        m.p,
        m.i,
        m.c && m.mat !== 'show'
          ? (i) => {
              const e = m.c[i * 4 + 3];
              return [0, 1, 2].map((q) => Math.min(255, m.c[i * 4 + q] * (e ? 1.3 : 1.12)));
            }
          : () => FLAT[m.mat] ?? [180, 180, 180],
      );
    }
    for (const [kind, px, py, pz] of T.props) {
      const w = /^person/.test(kind)
          ? 0.22
          : /scoot|moped|pulsar|classic/.test(kind)
            ? 0.3
            : /bhel|stall/.test(kind)
              ? 0.7
              : 0.9,
        hh = /^person/.test(kind) ? 1.62 : 1.2,
        c = /^person/.test(kind) ? [200, 90, 150] : [90, 110, 120],
        q = [];
      for (const [a, b] of [
        [-1, 0],
        [1, 0],
        [1, 1],
        [-1, 1],
      ])
        q.push(px + r[0] * a * w, py + b * hh, pz + r[2] * a * w);
      draw(q, [0, 1, 2, 0, 2, 3], () => c);
    }
  }
});
fs.writeFileSync(out, PNG.sync.write(img));
console.log(out, views.length, 'views');
