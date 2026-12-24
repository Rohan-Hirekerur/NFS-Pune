// ===== figures sculpted as distance fields offline (statue.mjs, karve.mjs, shivaji.mjs), about 1.7k vertices each, front = +w =====
// packed by sculpt.mjs -> points and normals in metres, triangles
function unpackFigure(data, S) {
  const B = Uint8Array.from(atob(data), (c) => c.charCodeAt(0)),
    D = new DataView(B.buffer),
    nv = D.getUint16(0, true),
    nt = D.getUint16(2, true),
    p = [],
    n = [],
    ix = [];
  let o = 4;
  for (let i = 0; i < nv * 3; i++, o += 2) p.push(((D.getUint16(o, true) / 65535) * 2.8 - 0.7) * S);
  for (let i = 0; i < nv * 3; i++, o++) n.push(D.getInt8(o) / 127);
  let hw = 0;
  for (let i = 0; i < nt * 3; i++) {
    let d = 0,
      s = 0,
      b;
    do {
      b = B[o++];
      d |= (b & 127) << s;
      s += 7;
    } while (b & 128);
    const v = hw - d;
    if (d === 0) hw++;
    ix.push(v);
  }
  return { p, n, i: ix };
}
let statueCache = null;
function statueMesh() {
  if (statueCache) return statueCache;
  const S = 1.72,
    { p, n, i: ix } = unpackFigure(STATUE, S),
    r = [];
  for (let i = 0; i < p.length / 3; i++) r.push(p[i * 3 + 1] < 0.26 * S && p[i * 3] > 0.05 * S ? 1 : 0);
  const q = (l) => l.map((v) => v.map((k) => k * S));
  return (statueCache = {
    p,
    n,
    r,
    i: ix,
    garland: [
      {
        p: q([
          [-0.095, 1.5, 0.05],
          [-0.115, 1.38, 0.15],
          [-0.08, 1.2, 0.17],
          [-0.01, 1.06, 0.18],
          [0.07, 1.19, 0.17],
          [0.115, 1.38, 0.15],
          [0.095, 1.5, 0.05],
        ]),
        r: 0.05,
        c: 0,
        n: 34,
      },
      {
        p: q([
          [-0.075, 1.52, 0.05],
          [-0.075, 1.4, 0.155],
          [0, 1.27, 0.175],
          [0.08, 1.4, 0.155],
          [0.075, 1.52, 0.05],
        ]),
        r: 0.042,
        c: 1,
        n: 24,
      },
    ],
    blade: q([
      [-0.478, 0.93, 0.165],
      [-0.4, 0.8, 0.24],
      [-0.29, 0.63, 0.32],
      [-0.17, 0.47, 0.38],
      [-0.04, 0.34, 0.41],
    ]),
    sheath: q([
      [0.29, 1.02, 0.25],
      [0.36, 0.92, 0.19],
      [0.54, 0.76, 0.02],
      [0.7, 0.66, -0.15],
      [0.84, 0.6, -0.3],
    ]),
  });
}
