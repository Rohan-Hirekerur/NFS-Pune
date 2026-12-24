// Finds the lit shopfronts and boards in a square of the city, from its triangles: each becomes one upright rectangle with its colours. The car's paint mirrors them (src/render/surround.js), together with the lamps and neon of emitters.js.
// Runs in the worker. What a board or a shop looks like comes from a few dots for each (hues.js), because the pictures themselves are on the graphics chip.
import { DOTS } from './hues.js';
export const COLS = 4, // colours along a rectangle
  P = 8 + COLS * 3; // numbers per rectangle: its middle (3), the way it runs on the ground (2), half its length and height, which side of that way it faces (1 or -1), colours
const sheets = new Map(),
  sheet = (file) => {
    if (!sheets.has(file) && DOTS[file]) {
      const [w, h, d] = DOTS[file];
      sheets.set(file, { w, h, d: Uint8Array.from(atob(d), (c) => c.charCodeAt(0)) });
    }
    return sheets.get(file);
  };
// the colour of a sheet at u, v, the bottom left corner being 0, 0
const at = ({ w, h, d }, u, v, k) => {
  const i = Math.max(0, Math.min(w - 1, Math.floor(u * w))),
    j = Math.max(0, Math.min(h - 1, Math.floor((1 - v) * h))),
    o = (j * w + i) * 3;
  return [0, 1, 2].map((q) => (d[o + q] / 255) ** 2 * k);
};
const mean = (l) => l[0].map((_, k) => l.reduce((n, c) => n + c[k], 0) / l.length);
// as bright as the materials show them (materials.js), times how much stronger the paint shows them: the boards are where the colour comes from
const GAIN = { sign: 1.7 * 2.5, board: 1.15 * 2.5, shop: 1.1 * 1.6 },
  LEAST = 0.12;
// meshes: what buildTile gives. map: the part of the city, which knows its sheets
export function panes(meshes, map) {
  const out = [];
  for (const { mat, p, n, i: ix, uv, g, a } of meshes) {
    if (!GAIN[mat]) continue;
    const s = sheet(
      mat === 'shop'
        ? 'rooms.webp'
        : mat === 'sign'
          ? (map.signs ?? 'signs.webp')
          : (map.boards?.file ?? 'boards.webp'),
    );
    if (!s) continue;
    for (let i = 0; i + 5 < ix.length; i += 6) {
      const v = [ix[i], ix[i + 1], ix[i + 2], ix[i + 5]]; // the corners of a quad: bottom left, bottom right, top right, top left (geo-core.js)
      if (ix[i + 3] !== v[0] || ix[i + 4] !== v[2]) continue;
      if (Math.abs(n[v[0] * 4 + 1]) > 64) continue; // lies on the ground
      if (mat === 'shop' && a[v[0] * 4 + 1] < 128) continue; // the shutter is down
      const c = [0, 1, 2].map((k) => (p[v[0] * 3 + k] + p[v[1] * 3 + k] + p[v[2] * 3 + k] + p[v[3] * 3 + k]) / 4),
        dx = p[v[1] * 3] - p[v[0] * 3],
        dz = p[v[1] * 3 + 2] - p[v[0] * 3 + 2],
        l = Math.hypot(dx, dz),
        high = Math.abs(p[v[3] * 3 + 1] - p[v[0] * 3 + 1]);
      if (l < 0.1 || high < 0.1) continue;
      const side = n[v[0] * 4] * -dz + n[v[0] * 4 + 2] * dx > 0 ? 1 : -1,
        U = v.map((q) => uv[q * 2]),
        V = v.map((q) => uv[q * 2 + 1]),
        room = mat === 'shop' ? Math.floor((a[v[0] * 4] / 255) * 16) : 0,
        colours = Array.from({ length: COLS }, (_, k) => {
          const f = (k + 0.5) / COLS;
          return mat === 'shop'
            ? at(s, ((room % 4) + f) / 4, 1 - (Math.floor(room / 4) + 0.5) / 4, GAIN.shop)
            : mean([1, 3, 5].map((q) => at(s, U[0] + (U[1] - U[0]) * f, V[0] + ((V[3] - V[0]) * q) / 6, GAIN[mat] * g[v[0]]))); // prettier-ignore
        }).flat();
      if (Math.max(...colours) < LEAST) continue;
      out.push(...c, dx / l, dz / l, l / 2, high / 2, side, ...colours);
    }
  }
  return Float32Array.from(out);
}
