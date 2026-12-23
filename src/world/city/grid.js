// The squares that the whole city is cut into, and what the ground of each has to know: which lamps reach which patch of it, and how far the kerb is.
// No graphics here: the worker, the tools and the tests use it too.
export const TILE = 128, // metres along a square
  GRID = { x0: -920, z0: -900 }; // a corner of one of them, the same for every part of the city
// The tables for lamps and kerbs do not cover the city but a window of so many squares around the car. It wraps round like a globe: a square always has the same
// place in it, and squares that share a place are at least 1,280 m apart, so the two are never seen together.
export const SPAN = 11,
  WINDOW = SPAN * TILE;
// What the ground of one part of the city says where it belongs to an older part, which has built there already (0 to 5: tools/build-city.mjs)
export const NEIGHBOUR = 6;
export const FINE = 22, // patches of ground along a square
  CELL = TILE / FINE,
  MOST = 8, // lamps that can light one patch
  ROW = 128; // lamps that can light one square
const mod = (v, n) => ((v % n) + n) % n;
export const squareOf = (x, z) => [Math.floor((x - GRID.x0) / TILE), Math.floor((z - GRID.z0) / TILE)],
  placeOf = (i, j) => mod(j, SPAN) * SPAN + mod(i, SPAN); // where a square lies in the window
// The lamps of one square. lights: [{ x, y, z, r, g, b, range, decay }] with colour already multiplied by intensity.
// Gives { i, j, cells, lights, lost }. cells: for every patch the numbers of its lamps, counted from 1, the strongest first. lights: the lamps of this square, 8 numbers each.
// A lamp near the edge is listed in both squares, so each of them is whole by itself. lost: how often a lamp had no room.
export function bakeSquare(lights, i, j) {
  const X = GRID.x0 + i * TILE,
    Z = GRID.z0 + j * TILE,
    lists = new Array(FINE * FINE),
    at = (v) => Math.max(0, Math.min(FINE, Math.floor(v / CELL)));
  lights.forEach((l, id) => {
    const a1 = at(l.x + l.range - X + CELL),
      b1 = at(l.z + l.range - Z + CELL);
    for (let b = at(l.z - l.range - Z); b < b1; b++)
      for (let a = at(l.x - l.range - X); a < a1; a++) {
        const nx = Math.max(0, Math.abs(X + (a + 0.5) * CELL - l.x) - CELL / 2),
          nz = Math.max(0, Math.abs(Z + (b + 0.5) * CELL - l.z) - CELL / 2),
          near = Math.hypot(nx, nz);
        if (near >= l.range) continue;
        (lists[b * FINE + a] ??= []).push([id, ((l.r + l.g + l.b) * (1 - near / l.range) ** 2) / (near * near + 9)]);
      }
  });
  const cells = new Uint8Array(FINE * FINE * MOST),
    ids = new Map();
  let lost = 0;
  lists.forEach((list, k) => {
    list.sort((p, r) => r[1] - p[1]);
    let n = 0;
    for (const [id] of list.slice(0, MOST)) {
      if (!ids.has(id)) {
        if (ids.size === ROW) {
          lost++;
          continue;
        }
        ids.set(id, ids.size + 1);
      }
      cells[k * MOST + n++] = ids.get(id);
    }
  });
  const t = new Float32Array(ids.size * 8);
  for (const [id, n] of ids) {
    const l = lights[id];
    t.set([l.x, l.y, l.z, l.range, l.r, l.g, l.b, l.decay], (n - 1) * 8);
  }
  return { i, j, cells, lights: t, lost };
}
// The same for every square that these lamps reach
export function bakeSquares(lights) {
  const by = new Map();
  for (const l of lights) {
    const [i0, j0] = squareOf(l.x - l.range, l.z - l.range),
      [i1, j1] = squareOf(l.x + l.range, l.z + l.range);
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const k = `${i},${j}`;
        if (!by.has(k)) by.set(k, { i, j, l: [] });
        by.get(k).l.push(l);
      }
  }
  return [...by.values()].map(({ i, j, l }) => bakeSquare(l, i, j)).filter((s) => s.lights.length);
}
// How far each square metre of road is from its kerb, for gutters, puddles and grime: 32 steps to a metre, and no more than 8 m.
// kind(x, z): what lies there, 2 is road. So nothing farther than 8 m outside the square matters.
const RIM = 9,
  N = TILE + 2 * RIM;
export function kerbs(kind, i, j) {
  const X = GRID.x0 + i * TILE - RIM + 0.5,
    Z = GRID.z0 + j * TILE - RIM + 0.5,
    d = new Float32Array(N * N),
    o = new Uint8Array(TILE * TILE);
  let any = false;
  for (let k = 0; k < d.length; k++)
    if (kind(X + (k % N), Z + Math.floor(k / N)) === 2) {
      d[k] = 99;
      any = true;
    }
  if (!any) return o;
  for (let y = 1; y < N - 1; y++)
    for (let x = 1; x < N - 1; x++) {
      const k = y * N + x;
      if (d[k]) d[k] = Math.min(d[k], d[k - 1] + 1, d[k - N] + 1, d[k - N - 1] + 1.41, d[k - N + 1] + 1.41);
    }
  for (let y = N - 2; y > 0; y--)
    for (let x = N - 2; x > 0; x--) {
      const k = y * N + x;
      if (d[k]) d[k] = Math.min(d[k], d[k + 1] + 1, d[k + N] + 1, d[k + N + 1] + 1.41, d[k + N - 1] + 1.41);
    }
  for (let r = 0; r < TILE; r++)
    for (let c = 0; c < TILE; c++) o[r * TILE + c] = Math.min(255, d[(r + RIM) * N + c + RIM] * 32);
  return o;
}
