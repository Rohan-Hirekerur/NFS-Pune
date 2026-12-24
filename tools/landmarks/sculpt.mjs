// Shared by the figures (statue.mjs, karve.mjs): shapes of a distance field, and the way from the field to a packed mesh: surface nets, simplify, pack.
import fs from 'node:fs';
const P = decodeURIComponent(new URL('../../', import.meta.url).pathname);
const { MeshoptSimplifier } = await import(P + 'node_modules/meshoptimizer/index.js').catch(
  () => import(P + 'node_modules/meshoptimizer/index.module.js'),
);
await MeshoptSimplifier.ready;
const { hypot: H, max, min, abs } = Math;
export const cl = (v, a = 0, b = 1) => max(a, min(b, v)),
  mix = (a, b, k) => a + (b - a) * k,
  ss = (a, b, v) => {
    const t = cl((v - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
export const smin = (a, b, k) => {
    const h = max(k - abs(a - b), 0) / k;
    return min(a, b) - h * h * k * 0.25;
  },
  smax = (a, b, k) => -smin(-a, -b, k);
export const cap = (x, y, z, a, b, r0, r1) => {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    dz = b[2] - a[2],
    px = x - a[0],
    py = y - a[1],
    pz = z - a[2],
    k = cl((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz));
  return H(px - dx * k, py - dy * k, pz - dz * k) - mix(r0, r1, k);
};
export const ell = (x, y, z, c, r) => {
  const px = (x - c[0]) / r[0],
    py = (y - c[1]) / r[1],
    pz = (z - c[2]) / r[2],
    k0 = H(px, py, pz),
    k1 = H(px / r[0], py / r[1], pz / r[2]);
  return k1 < 1e-6 ? -min(...r) : (k0 * (k0 - 1)) / k1;
};

// sdf(x, y, z): distance to the surface, front = +z. bx, size: the box it stands in. Above `neck` the figure counts 1 + head times as large, so the face keeps more triangles. e: over what distance a normal is measured.
export function sculpt(sdf, out, { bx, size, neck, head, step = 0.0135, tris = 3300, e = 0.006 }) {
  // --- surface nets
  const st = step,
    N = size.map((v) => Math.ceil(v / st)),
    [nx, ny, nz] = N,
    V = new Float32Array(nx * ny * nz),
    id = (i, j, k) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) V[id(i, j, k)] = sdf(bx[0] + i * st, bx[1] + j * st, bx[2] + k * st);
  const pos = [],
    vid = new Int32Array(nx * ny * nz).fill(-1),
    idx = [];
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let c = 0,
          s = [0, 0, 0],
          m = 0;
        const v = (a) => V[id(i + (a & 1), j + ((a >> 1) & 1), k + (a >> 2))];
        for (let a = 0; a < 8; a++) if (v(a) < 0) m |= 1 << a;
        if (m === 0 || m === 255) continue;
        for (let a = 0; a < 8; a++)
          for (const b of [1, 2, 4])
            if (!(a & b)) {
              const p = v(a),
                q = v(a | b);
              if (p < 0 !== q < 0) {
                const t = p / (p - q);
                s[0] += (a & 1) + (b === 1 ? t : 0);
                s[1] += ((a >> 1) & 1) + (b === 2 ? t : 0);
                s[2] += (a >> 2) + (b === 4 ? t : 0);
                c++;
              }
            }
        vid[id(i, j, k)] = pos.length / 3;
        pos.push(bx[0] + (i + s[0] / c) * st, bx[1] + (j + s[1] / c) * st, bx[2] + (k + s[2] / c) * st);
      }
  const quad = (a, b, c, d, f) => (f ? idx.push(a, b, c, a, c, d) : idx.push(a, c, b, a, d, c));
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const a = V[id(i, j, k)] < 0;
        if (a !== V[id(i + 1, j, k)] < 0)
          quad(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j, k)], vid[id(i, j - 1, k)], a);
        if (a !== V[id(i, j + 1, k)] < 0)
          quad(vid[id(i - 1, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], vid[id(i, j, k - 1)], a);
        if (a !== V[id(i, j, k + 1)] < 0)
          quad(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i, j, k)], vid[id(i - 1, j, k)], a);
      }
  // more triangles for the head: scale it up while simplifying
  const p2 = Float32Array.from(pos),
    warp = new Float32Array(p2.length);
  for (let i = 0; i < p2.length; i += 3) {
    const k = 1 + head * ss(neck, neck + 0.12, p2[i + 1]);
    warp[i] = p2[i] * k;
    warp[i + 1] = p2[i + 1] < neck ? p2[i + 1] : neck + (p2[i + 1] - neck) * k;
    warp[i + 2] = p2[i + 2] * k;
  }
  const [si, err] = MeshoptSimplifier.simplify(Uint32Array.from(idx), warp, 3, tris * 3, 0.05, []); // drop unused, order for small index deltas
  const remap = new Map(),
    op = [],
    oi = [];
  const ord = si;
  for (const i of ord) {
    let n = remap.get(i);
    if (n === undefined) {
      n = op.length / 3;
      remap.set(i, n);
      op.push(p2[i * 3], p2[i * 3 + 1], p2[i * 3 + 2]);
    }
    oi.push(n);
  }
  const nor = [];
  for (let i = 0; i < op.length; i += 3) {
    const [x, y, z] = [op[i], op[i + 1], op[i + 2]],
      n = [
        sdf(x + e, y, z) - sdf(x - e, y, z),
        sdf(x, y + e, z) - sdf(x, y - e, z),
        sdf(x, y, z + e) - sdf(x, y, z - e),
      ],
      L = H(...n) || 1;
    nor.push(...n.map((v) => v / L));
  }
  const nv = op.length / 3,
    B = [];
  const u16 = (v) => B.push(v & 255, (v >> 8) & 255);
  u16(nv);
  u16(oi.length / 3);
  for (let i = 0; i < nv; i++) for (let a = 0; a < 3; a++) u16(Math.round(((op[i * 3 + a] + 0.7) / 2.8) * 65535));
  for (const v of nor) B.push(Math.round(v * 127) & 255);
  let hw = 0;
  for (const i of oi) {
    let d = hw - i;
    if (i === hw) hw++;
    while (d > 127) {
      B.push((d & 127) | 128);
      d >>= 7;
    }
    B.push(d);
  }
  fs.writeFileSync(new URL(out, import.meta.url), JSON.stringify(Buffer.from(B).toString('base64')));
  console.log('verts', nv, 'tris', oi.length / 3, 'from', idx.length / 3, 'err', err, 'bytes', B.length);
}
