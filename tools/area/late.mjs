// What a finished part of the city gets afterwards ("late" in area.json): dividers, and houses that give way to a street. Everything else there has its place
// by one row of random numbers and boards chosen by hand, so this comes at the very end of the build and draws no number.
const BUS = 1.3, // metres from the middle of a bus to its side
  LINE = 0.5, // metres from the kerb of a divider to the line beside it
  CLEAR = 0.25; // metres that a thing stands clear of a divider
const near = (p, x, z) => {
  let m = { d: 1e9 };
  for (let i = 1; i < p.length; i++) {
    const [a, b] = [p[i - 1], p[i]],
      dx = b[0] - a[0],
      dz = b[1] - a[1],
      l = Math.hypot(dx, dz) || 1,
      t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (l * l))),
      d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
    if (d < m.d)
      m = {
        d,
        i,
        t,
        q: [a[0] + dx * t, a[1] + dz * t],
        along: [dx / l, dz / l],
        end: (i === 1 && !t) || (i === p.length - 1 && t === 1),
      };
  }
  return m;
};
// metres from a point to the kerb of the nearest divider, less than nothing on top of it. dividers: [{ p, hw }]
export const fromDivider = (dividers, x, z) =>
  Math.min(
    1e9,
    ...dividers.map(({ p, hw }) => {
      const m = near(p, x, z);
      return m.d - (hw[m.i - 1] + (hw[m.i] - hw[m.i - 1]) * m.t);
    }),
  );
export const inDivider = (dividers, x, z) => fromDivider(dividers, x, z) < CLEAR;

// The paint beside dividers. Gives which marks go (on a divider, or a line too close to it) and the new lines: { x, z, t, len }
export function linesBeside(dividers) {
  const lines = [];
  for (const { p, hw } of dividers)
    for (let i = 1; i < p.length; i++) {
      const [a, b] = [p[i - 1], p[i]],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]),
        t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
        n = Math.max(1, Math.round(l / 1.6));
      for (let k = 0; k < n; k++)
        for (const side of [-1, 1]) {
          const u = (k + 0.5) / n,
            o = side * (hw[i - 1] + (hw[i] - hw[i - 1]) * u + LINE);
          lines.push({
            x: a[0] + (b[0] - a[0]) * u - t[1] * o,
            z: a[1] + (b[1] - a[1]) * u + t[0] * o,
            t,
            len: l / n + 0.02,
          });
        }
    }
  // [x, z, tx, tz, half length, half width, colour]: colours 0 and 1 are lines
  const goes = ([x, z, tx, tz, , w, c]) =>
    dividers.some(({ p, hw }) => {
      const m = near(p, x, z),
        d = m.d - Math.max(hw[m.i - 1], hw[m.i]);
      return (
        d < 0 || (c < 2 && w < 0.1 && !m.end && d < LINE + 0.35 && Math.abs(tx * m.along[0] + tz * m.along[1]) > 0.9)
      );
    });
  return { lines, goes };
}

// How far the traffic can be off the middle of its lane beside a divider: [to the left, to the right], for "room" of the graph (src/game/city.js), by the number of the street.
// The street keeps its width there, and with it its lanes and its buses. dirs: the lanes of the finished map
export function roomBeside(dirs, dividers) {
  const out = new Map();
  for (const d of dirs) {
    if (!d.one || d.up || d.shut || d.slim) continue;
    let right = d.hw;
    for (let i = 0; i < d.n; i++)
      for (const { p, hw } of dividers) {
        const m = near(p, d.x[i], d.z[i]),
          onRight = (m.q[1] - d.z[i]) * d.tx[i] - (m.q[0] - d.x[i]) * d.tz[i] > 0;
        // beside it, not before its end
        if (onRight && !m.end && m.d < 8 && Math.abs(d.tx[i] * m.along[0] + d.tz[i] * m.along[1]) > 0.8)
          right = Math.min(right, m.d - Math.max(hw[m.i - 1], hw[m.i]) - BUS);
      }
    if (right < d.hw) out.set(d.id, [Math.min(...d.left.map((v) => -v)), right]);
  }
  return out;
}
