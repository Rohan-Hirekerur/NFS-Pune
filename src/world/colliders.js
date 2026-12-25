// Static 2D collision world: wall segments and round posts in a uniform grid. What belongs to one square of the city can be taken away again.
// There are two levels: what is tagged 'rail' stands up on a flyover, everything else down on the street.
const CELL = 12,
  key = (i, j) => (i * 73856093) ^ (j * 19349663);
export class Colliders {
  constructor() {
    this.grid = new Map();
    this.count = 0;
    this.own = null; // the square that whatever is put up now belongs to
    this.cells = new Map(); // square -> the cells of the grid that it reaches into
  }
  _put(o, x0, z0, x1, z1) {
    o.own = this.own;
    o.up = o.tag === 'rail';
    if (!this.cells.has(o.own)) this.cells.set(o.own, new Set());
    const mine = this.cells.get(o.own);
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
      for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
        const k = key(i, j);
        let c = this.grid.get(k);
        if (!c) this.grid.set(k, (c = []));
        c.push(o);
        mine.add(k);
      }
    this.count++;
  }
  // Takes away everything that belongs to a square
  drop(own) {
    const gone = new Set();
    for (const k of this.cells.get(own) ?? []) {
      const c = this.grid.get(k),
        left = c.filter((o) => o.own !== own || !gone.add(o));
      if (left.length) this.grid.set(k, left);
      else this.grid.delete(k);
    }
    this.cells.delete(own);
    this.count -= gone.size;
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
  // thing: what this post belongs to, if it gives way when a car hits it (src/world/give.js). When that is `off`, the post is in nobody's way
  post(x, z, r, tag, thing) {
    this._put({ ax: x, az: z, bx: x, bz: z, r, tag, thing }, x - r - 2, z - r - 2, x + r + 2, z + r + 2);
  }
  polygon(p, tag) {
    for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length;
      this.segment(p[i], p[i + 1], p[j], p[j + 1], tag);
    }
  }
  // Calls hit(nx, nz, depth, obj) for each overlap with a circle. up: the circle is on a flyover
  query(x, z, r, hit, up = false) {
    const c = this.grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!c) return;
    for (const o of c) {
      if (o.up !== up || o.thing?.off) continue;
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
