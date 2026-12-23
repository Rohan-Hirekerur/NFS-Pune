// The squares that the whole city is cut into, and which lamps reach which patch of ground in each of them. No graphics here: the worker, the tools and the tests use it too.
export const TILE = 128, // metres along a square
  GRID = { x0: -920, z0: -900 }; // a corner of one of them, the same for every part of the city
// The tables for lamps and kerbs do not cover the city but a window of so many squares around the car. It wraps round like a globe: a square always has the same
// place in it, and squares that share a place are at least 1,280 m apart, so the two are never seen together.
export const SPAN = 11,
  WINDOW = SPAN * TILE;
export const FINE = 22, // patches of ground along a square
  CELL = TILE / FINE,
  MOST = 8, // lamps that can light one patch
  ROW = 128; // lamps that can light one square
const mod = (v, n) => ((v % n) + n) % n;
export const squareOf = (x, z) => [Math.floor((x - GRID.x0) / TILE), Math.floor((z - GRID.z0) / TILE)],
  placeOf = (i, j) => mod(j, SPAN) * SPAN + mod(i, SPAN); // where a square lies in the window
// lights: [{ x, y, z, r, g, b, range, decay }] with colour already multiplied by intensity.
// Gives [{ i, j, cells, lights }], one for each square that light falls on. cells: for every patch the numbers of its lamps, counted from 1, the strongest first.
// lights: the lamps of this square, 8 numbers each. A lamp near the edge is listed in both squares, so each of them is whole by itself.
export function bakeSquares(lights) {
  const lists = new Map(),
    X = 1 << 15; // no city is wider than this many patches either way
  lights.forEach((l, id) => {
    const from = (v, o) => Math.floor((v - l.range - o) / CELL),
      to = (v, o) => Math.floor((v + l.range - o) / CELL);
    for (let b = from(l.z, GRID.z0); b <= to(l.z, GRID.z0); b++)
      for (let a = from(l.x, GRID.x0); a <= to(l.x, GRID.x0); a++) {
        const nx = Math.max(0, Math.abs(GRID.x0 + (a + 0.5) * CELL - l.x) - CELL / 2),
          nz = Math.max(0, Math.abs(GRID.z0 + (b + 0.5) * CELL - l.z) - CELL / 2),
          near = Math.hypot(nx, nz);
        if (near >= l.range) continue;
        const k = (b + X) * X * 2 + a + X;
        if (!lists.has(k)) lists.set(k, []);
        lists.get(k).push([id, ((l.r + l.g + l.b) * (1 - near / l.range) ** 2) / (near * near + 9)]);
      }
  });
  const out = new Map();
  for (const [k, list] of lists) {
    const a = (k % (X * 2)) - X,
      b = Math.floor(k / (X * 2)) - X,
      i = Math.floor(a / FINE),
      j = Math.floor(b / FINE),
      q = `${i},${j}`;
    if (!out.has(q)) out.set(q, { i, j, cells: new Uint8Array(FINE * FINE * MOST), ids: new Map(), lost: 0 });
    const s = out.get(q),
      o = ((b - j * FINE) * FINE + a - i * FINE) * MOST;
    list.sort((p, r) => r[1] - p[1]);
    let n = 0;
    for (const [id] of list.slice(0, MOST)) {
      if (!s.ids.has(id)) {
        if (s.ids.size === ROW) {
          s.lost++;
          continue;
        }
        s.ids.set(id, s.ids.size + 1);
      }
      s.cells[o + n++] = s.ids.get(id);
    }
  }
  return [...out.values()].map(({ i, j, cells, ids, lost }) => {
    const t = new Float32Array(ids.size * 8);
    for (const [id, n] of ids) {
      const l = lights[id];
      t.set([l.x, l.y, l.z, l.range, l.r, l.g, l.b, l.decay], (n - 1) * 8);
    }
    return { i, j, cells, lights: t, lost };
  });
}
