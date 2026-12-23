// Static 2D collision world: wall segments and round posts in a uniform grid.
const CELL = 12,
  key = (i, j) => (i * 73856093) ^ (j * 19349663);
export class Colliders {
  constructor() {
    this.grid = new Map();
    this.count = 0;
  }
  _put(o, x0, z0, x1, z1) {
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
      for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
        const k = key(i, j);
        let c = this.grid.get(k);
        if (!c) this.grid.set(k, (c = []));
        c.push(o);
      }
    this.count++;
  }
  segment(ax, az, bx, bz, tag) {
    this._put(
      { ax, az, bx, bz, r: 0, tag },
      Math.min(ax, bx) - 2,
      Math.min(az, bz) - 2,
      Math.max(ax, bx) + 2,
      Math.max(az, bz) + 2,
    );
  }
  post(x, z, r, tag) {
    this._put({ ax: x, az: z, bx: x, bz: z, r, tag }, x - r - 2, z - r - 2, x + r + 2, z + r + 2);
  }
  polygon(p, tag) {
    for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length;
      this.segment(p[i], p[i + 1], p[j], p[j + 1], tag);
    }
  }
  // Calls hit(nx, nz, depth, obj) for each overlap with a circle
  query(x, z, r, hit) {
    const c = this.grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!c) return;
    for (const o of c) {
      const dx = o.bx - o.ax,
        dz = o.bz - o.az,
        L = dx * dx + dz * dz,
        t = L ? Math.max(0, Math.min(1, ((x - o.ax) * dx + (z - o.az) * dz) / L)) : 0;
      const ex = x - o.ax - t * dx,
        ez = z - o.az - t * dz,
        d = Math.hypot(ex, ez),
        R = r + o.r;
      if (d < R && d > 1e-6) hit(ex / d, ez / d, R - d, o);
    }
  }
}
