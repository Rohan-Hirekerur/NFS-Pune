const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit = (v) => {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  };
// Thin parts, such as posts, wires, railings and lamps, say so in one number for each corner, so that the shader can keep them from getting thinner than a pixel far away (toneMaterial in
// src/world/city/materials.js): half their thickness in 50 steps, and which way leads out of the part. 0: along the normal. 1 to 4: also to the left or right
// of the normal, and down or up, for the flat sides of a box. It fits into the free fourth byte of the normal, -125 to 125, and 0 stands for parts that are not thin.
export const THIN = { least: 0.006, step: 1.085, most: 0.33 };
export const thinness = (r, way = 0) => {
  if (!(r > 0 && r < THIN.most)) return 0;
  const k = 1 + way + 5 * Math.max(0, Math.min(49, Math.round(Math.log(r / THIN.least) / Math.log(THIN.step))));
  return k > 125 ? k - 251 : k;
};
// The same for a corner p of a flat side with the normal n. r: half the thickness of the part, m: its middle
export const thinAt = ([r, m], n, p) =>
  thinness(
    r,
    Math.abs(n[1]) > 0.5 ? 0 : 1 + ((p[2] - m[2]) * n[0] > (p[0] - m[0]) * n[2] ? 1 : 0) + (p[1] > m[1] ? 2 : 0),
  );
// A box as a thin part, from its half sizes and its middle: [half the thickness, middle], or nothing. Only rods and small things. A plate, such as the back of a road board, has to stay as
// thin as it is, or it would come out in front of what hangs on it.
export const rod = (a, b, c, mid) => {
  const least = Math.min(a, b, c);
  if (least < THIN.most && a + b + c - least - Math.max(a, b, c) <= 0.2) return [least, mid];
};
// Collects quads and triangles with any set of attributes. No three.js here, so workers can use it.
export class GeoCore {
  constructor(extra = {}) {
    this.pos = [];
    this.nor = [];
    this.uv = [];
    this.idx = [];
    this.thin = []; // thinness of each corner
    this.list = Object.entries(extra).map(([k, n]) => ({ k, n, d: [] })); // the same as in extra, but quicker to go through
    this.extra = Object.fromEntries(this.list.map((e) => [e.k, e]));
    this.n = 0;
  }
  v(p, n, uv, ex = {}, thin = 0) {
    this.pos.push(p[0], p[1], p[2]);
    this.nor.push(n[0], n[1], n[2]);
    this.uv.push(uv[0], uv[1]);
    this.thin.push(thin);
    for (const { k, n: many, d } of this.list) {
      const x = ex[k];
      if (many === 1) d.push(x === undefined ? 0 : x);
      else for (let i = 0; i < many; i++) d.push(x === undefined ? 0 : x[i]);
    }
    return this.n++;
  }
  // corners counter-clockwise when seen from the front. part: [half the thickness, middle] of a thin part that this is a side of
  quad(a, b, c, d, uvs, ex, n, part) {
    if (!n) {
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
        w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
      n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const L = Math.hypot(n[0], n[1], n[2]) || 1;
      n = [n[0] / L, n[1] / L, n[2] / L];
    }
    const thin = (p) => (part ? thinAt(part, n, p) : 0),
      i = this.v(a, n, uvs[0], ex, thin(a));
    this.v(b, n, uvs[1], ex, thin(b));
    this.v(c, n, uvs[2], ex, thin(c));
    this.v(d, n, uvs[3], ex, thin(d));
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    return this;
  }
  // box at centre c, half sizes h, with ground-plane axis t = [tx, tz]
  box(c, h, t = [1, 0], ex, skip = '') {
    const r = [-t[1], t[0]],
      P = (a, b, d) => [
        c[0] + t[0] * h[0] * a + r[0] * h[2] * d,
        c[1] + h[1] * b,
        c[2] + t[1] * h[0] * a + r[1] * h[2] * d,
      ],
      U = (w, v) => [
        [0, 0],
        [w, 0],
        [w, v],
        [0, v],
      ];
    const L = h[0] * 2,
      H = h[1] * 2,
      W = h[2] * 2,
      part = rod(...h, c);
    this.quad(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), U(L, H), ex, undefined, part);
    this.quad(P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), U(L, H), ex, undefined, part);
    this.quad(P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), U(W, H), ex, undefined, part);
    this.quad(P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), U(W, H), ex, undefined, part);
    this.quad(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), U(L, W), ex, undefined, part);
    if (!skip.includes('b'))
      this.quad(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), U(L, W), ex, undefined, part);
    return this;
  }
  // tube through points [x,y,z,r]
  tube(pts, sides = 6, ex) {
    let prev;
    pts.forEach((p, k) => {
      const a = pts[Math.max(0, k - 1)],
        b = pts[Math.min(pts.length - 1, k + 1)],
        d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]),
        up = Math.abs(d[1]) > 0.9,
        u = unit(cross([up ? 1 : 0, up ? 0 : 1, 0], d)),
        w = cross(d, u),
        thin = thinness(p[3]),
        ring = [];
      for (let i = 0; i <= sides; i++) {
        const t = (i / sides) * Math.PI * 2,
          c = Math.cos(t),
          s = Math.sin(t),
          n = [u[0] * c + w[0] * s, u[1] * c + w[1] * s, u[2] * c + w[2] * s];
        ring.push(this.v([p[0] + n[0] * p[3], p[1] + n[1] * p[3], p[2] + n[2] * p[3]], n, [i / sides, k], ex, thin));
      }
      if (prev)
        for (let i = 0; i < sides; i++) this.idx.push(prev[i], prev[i + 1], ring[i + 1], prev[i], ring[i + 1], ring[i]);
      prev = ring;
    });
    return this;
  }
}
export const rng = (seed) => {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
};
