// Houses give way to streets. The map draws the two a little apart from how wide they are here, and a flyover pushes the streets beside it
// outwards, so a corner of a house can stand in a lane. Such a corner moves back behind the footpath. No house goes and none gets another number of walls,
// because every shopfront and the boards chosen by hand hang on them.
const PATH = [1.2, 0.9, 0.1], // metres from the kerb to a house, along main, secondary and small streets: awnings on a large one are a metre deep, a lane is tight
  AWAY = 9; // metres from the middle of a street within which a house is looked at
const shape = (p) =>
  p.reduce((a, q, i) => a + q[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * q[1], 0) / 2;
const crosses = (p) => {
  const n = p.length,
    side = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  for (let i = 0; i < n; i++)
    for (let j = i + 2; j < n; j++) {
      if (!i && j === n - 1) continue;
      const [a, b, c, d] = [p[i], p[i + 1], p[j], p[(j + 1) % n]];
      if (side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b)) return true;
    }
  return false;
};
// buildings: { p, c }: p is changed. edges: { p, hw, c: [.., .., importance] }. Gives [{ b, was, by }]
export function giveWay(buildings, edges) {
  const segs = edges
      .filter((e) => e.c[2] < PATH.length)
      .flatMap((e) => e.p.slice(1).map((b, i) => ({ a: e.p[i], b, h0: e.hw[i], h1: e.hw[i + 1], path: PATH[e.c[2]] }))),
    out = [];
  for (const b of buildings) {
    const xs = b.p.map((q) => q[0]),
      zs = b.p.map((q) => q[1]),
      [x0, x1, z0, z1] = [
        Math.min(...xs) - AWAY,
        Math.max(...xs) + AWAY,
        Math.min(...zs) - AWAY,
        Math.max(...zs) + AWAY,
      ],
      near = segs.filter(
        ({ a, b: c }) =>
          Math.max(a[0], c[0]) > x0 &&
          Math.min(a[0], c[0]) < x1 &&
          Math.max(a[1], c[1]) > z0 &&
          Math.min(a[1], c[1]) < z1,
      );
    if (!near.length) continue;
    // how far a point has to go, and where: away from the street, to the side on which most of the house stands
    const lack = (x, z) => {
        let m = null;
        for (const s of near) {
          const dx = s.b[0] - s.a[0],
            dz = s.b[1] - s.a[1],
            l = Math.hypot(dx, dz) || 1,
            t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / (l * l))),
            qx = s.a[0] + dx * t,
            qz = s.a[1] + dz * t,
            g = Math.sign((b.c[1] - qz) * dx - (b.c[0] - qx) * dz) || 1,
            [nx, nz] = [(-dz / l) * g, (dx / l) * g],
            // metres on its own side; behind the end of a street the plain distance counts
            d = t > 0 && t < 1 ? (x - qx) * nx + (z - qz) * nz : Math.hypot(x - qx, z - qz),
            by = s.h0 + (s.h1 - s.h0) * t + s.path - d;
          if (by > 0.05 && by < AWAY && Math.hypot(x - qx, z - qz) < AWAY && (!m || by > m.by)) m = { by, nx, nz };
        }
        return m;
      },
      was = b.p.map((q) => [...q]);
    let p = was.map((q) => [...q]),
      far = 0;
    for (let round = 0; round < 8; round++) {
      const go = p.map(() => null),
        want = (i, m) => {
          if (m && (!go[i] || m.by > go[i].by)) go[i] = m;
        };
      p.forEach((q, i) => {
        const j = (i + 1) % p.length,
          c = p[j],
          n = Math.max(1, Math.ceil(Math.hypot(c[0] - q[0], c[1] - q[1]) / 0.7));
        for (let k = 0; k <= n; k++) {
          const m = lack(q[0] + ((c[0] - q[0]) * k) / n, q[1] + ((c[1] - q[1]) * k) / n);
          if (!m) continue;
          // a wall along the street moves as a whole, one that runs away from it only at its near end
          const along =
            Math.abs((c[0] - q[0]) * m.nx + (c[1] - q[1]) * m.nz) < 0.5 * Math.hypot(c[0] - q[0], c[1] - q[1]);
          if (along || k <= n / 2) want(i, m);
          if (along || k > n / 2) want(j, m);
        }
      });
      if (!go.some(Boolean)) break;
      p = p.map((q, i) => (go[i] ? [q[0] + go[i].nx * go[i].by, q[1] + go[i].nz * go[i].by] : q));
      far = Math.max(far, ...go.map((m) => m?.by ?? 0));
    }
    if (!far) continue;
    // where it would be squeezed to less than a third, or folded, the whole house goes back instead
    if (
      Math.abs(shape(p)) < Math.abs(shape(was)) * 0.3 ||
      Math.sign(shape(p)) !== Math.sign(shape(was)) ||
      crosses(p)
    ) {
      let worst = null;
      p = was.map((q) => [...q]);
      for (let round = 0; round < 8; round++) {
        worst = null;
        for (const q of p) {
          const m = lack(...q);
          if (m && (!worst || m.by > worst.by)) worst = m;
        }
        if (!worst) break;
        p = p.map((q) => [q[0] + worst.nx * worst.by, q[1] + worst.nz * worst.by]);
      }
    }
    b.p = p;
    out.push({ b, was, by: Math.max(...p.map((q, i) => Math.hypot(q[0] - was[i][0], q[1] - was[i][1]))) });
  }
  return out;
}
