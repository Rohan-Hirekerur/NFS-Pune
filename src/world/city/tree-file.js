// public/tex/tree_shapes.bin: the shapes of all trees and bushes, with the shade in their crowns already worked out. Written by tools/build-trees.mjs, read by trees.js.
// A mesh is some tubes (branches) and then some squares (leaves). Its triangles and uv follow from their number, so only the corners are stored:
// position in millimetres, and for each direction, share of light and shade one or two bytes.
export const FILE = '/tex/tree_shapes.bin';
const LIGHT = 200, // steps of `gaps`
  SHADE = 1000;
const cornersOf = (tubes, quads) => tubes.reduce((n, [sides, rings]) => n + (sides + 1) * rings, 0) + quads * 4,
  align = (n) => (n + 3) & ~3;
// meshes: name -> { tubes: [[sides, rings], ...], quads, position, normal, gaps?, shade?, light? }, all as plain arrays
export function pack(meshes) {
  const head = {},
    parts = [];
  let size = 0;
  const put = (a) => {
    const at = size;
    parts.push([at, a]);
    size = align(size + a.byteLength);
    return at;
  };
  for (const [name, m] of Object.entries(meshes)) {
    const n = m.position.length / 3;
    if (n !== cornersOf(m.tubes, m.quads)) throw new Error(`${name}: ${n} corners do not fit its parts`);
    if (n > 65535) throw new Error(`${name} has too many corners`);
    head[name] = {
      tubes: m.tubes,
      quads: m.quads,
      light: m.light,
      p: put(Int16Array.from(m.position, (v) => Math.round(v * 1000))),
      n: put(Int8Array.from(m.normal, (v) => Math.round(v * 127))),
      g: m.gaps && put(Uint8Array.from(m.gaps, (v) => Math.min(255, Math.round(v * LIGHT)))),
      s: m.shade && put(Int16Array.from(m.shade, (v) => Math.round(v * SHADE))),
    };
  }
  const text = new TextEncoder().encode(JSON.stringify(head)),
    from = align(4 + text.length),
    out = new Uint8Array(from + size);
  new DataView(out.buffer).setUint32(0, text.length, true);
  out.set(text, 4);
  for (const [at, a] of parts) out.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), from + at);
  return out;
}
// Gives name -> { position, normal, uv, gaps, shade, index }. thin: for light graphics, only the thick branches and fewer, larger bunches of leaves
export function unpack(buffer, thin = false) {
  const length = new DataView(buffer).getUint32(0, true),
    head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length))),
    from = align(4 + length),
    out = {};
  for (const [name, h] of Object.entries(head)) {
    const less = thin && h.light,
      tubes = less ? h.tubes.slice(0, h.light.tubes) : h.tubes,
      quads = less ? h.light.quads : h.quads,
      n = cornersOf(tubes, quads),
      first = n - quads * 4, // corner of the leaves
      scaled = (Type, at, parts, by) => {
        const a = new Type(buffer, from + at, n * parts),
          b = new Float32Array(n * parts);
        for (let i = 0; i < b.length; i++) b[i] = a[i] * by;
        return b;
      },
      m = { position: scaled(Int16Array, h.p, 3, 0.001), normal: scaled(Int8Array, h.n, 3, 1 / 127) },
      uv = (m.uv = new Float32Array(n * 2)),
      index = (m.index = new Uint16Array(tubes.reduce((k, [s, r]) => k + s * (r - 1) * 6, 0) + quads * 6));
    if (h.g !== undefined) m.gaps = scaled(Uint8Array, h.g, 3, 1 / LIGHT);
    if (h.s !== undefined) m.shade = scaled(Int16Array, h.s, 1, 1 / SHADE);
    let v = 0,
      i = 0;
    // as in GeoCore.tube and GeoCore.quad (src/world/geo-core.js)
    for (const [sides, rings] of tubes)
      for (let k = 0; k < rings; k++)
        for (let s = 0; s <= sides; s++, v++) {
          uv[v * 2] = s / sides;
          uv[v * 2 + 1] = k;
          if (!k || s === sides) continue;
          const below = v - sides - 1;
          index.set([below, below + 1, v + 1, below, v + 1, v], i);
          i += 6;
        }
    for (let q = 0; q < quads; q++, v += 4) {
      uv.set([0, 0, 1, 0, 1, 1, 0, 1], v * 2);
      index.set([v, v + 1, v + 2, v, v + 2, v + 3], i);
      i += 6;
    }
    // larger bunches in place of the ones left out
    if (less && h.light.grow !== 1)
      for (let q = first; q < n; q += 4)
        for (let a = 0; a < 3; a++) {
          const p = m.position,
            mid = (p[q * 3 + a] + p[q * 3 + 6 + a]) / 2;
          for (let c = 0; c < 4; c++) p[(q + c) * 3 + a] = mid + (p[(q + c) * 3 + a] - mid) * h.light.grow;
        }
    out[name] = m;
  }
  return out;
}
