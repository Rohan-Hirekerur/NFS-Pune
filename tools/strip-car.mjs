// Rewrites the Khronos car without textures, logos or unused vertex data. The game colours it per vertex.
// Its tyres, brakes and lamps are plain shapes that got their looks from pictures, so they are replaced by modelled ones. All four wheels are the same, so the file holds one.
import fs from 'node:fs';
import { add, carParts, collector, cross, dot, lerp, rev, ribs, strips, sub, unit } from './car-parts.mjs';
const src = fs.readFileSync(new URL('../data/raw/car_concept_original.glb', import.meta.url)),
  jl = src.readUInt32LE(12),
  j = JSON.parse(src.subarray(20, 20 + jl).toString()),
  bin = src.subarray(28 + jl, 28 + jl + src.readUInt32LE(20 + jl));
// ---------- parts modelled here ----------
const { out, part, tri } = collector(),
  { lathe, tyre, disc, caliper, chambers, grey } = carParts(tri),
  NODE = (name) => j.nodes.find((n) => n.name === name),
  read = (i) => {
    const a = j.accessors[i],
      v = j.bufferViews[a.bufferView],
      n = { SCALAR: 1, VEC3: 3 }[a.type],
      [size, get] = { 5123: [2, 'readUInt16LE'], 5125: [4, 'readUInt32LE'], 5126: [4, 'readFloatLE'] }[a.componentType],
      o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
      step = v.byteStride ?? size * n;
    return Array.from({ length: a.count }, (_, k) => {
      const r = Array.from({ length: n }, (_, c) => bin[get](o + k * step + c * size));
      return n === 1 ? r[0] : r;
    });
  },
  // the triangles of a mesh, each corner moved by `to`
  shapeOf = (name, to) =>
    j.meshes[NODE(name).mesh].primitives.map((p) => {
      const P = read(p.attributes.POSITION),
        N = read(p.attributes.NORMAL),
        I = read(p.indices);
      return Array.from({ length: I.length / 3 }, (_, t) => [0, 1, 2].map((k) => to(P[I[t * 3 + k]], N[I[t * 3 + k]])));
    }),
  ease = (a, b, v) => {
    const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };

// The wheel stands with its outside at +z. In the model the axle is x, and the outside of the left wheels at +x.
const LEFT = [0.5, 0.5, 0.5, 0.5], // z, x, y become x, y, z
  RIGHT = [0, -Math.SQRT1_2, 0, Math.SQRT1_2],
  same = (p, n) => ({ p, n });
{
  // the spokes are cut from cast metal: their faces are bright, the flanks and everything behind them stay dark
  shapeOf('WheelFrontLRim', ([x, y, z], [a, b, c]) => {
    const r = Math.hypot(y, z),
      face = ease(0.5, 0.86, a) * ease(0.05, 0.08, x),
      k = Math.max(lerp(0.2, 1, face), ease(0.285, 0.292, r) * ease(0.1, 0.125, x));
    return { p: [y, z, x], n: [b, c, a], c: grey(k) };
  })
    .flat()
    .forEach((t) => tri(part('Wheel', 'Rim'), ...t));
  // the cap in the middle: a bright ring round a dark plate, without a badge
  lathe(part('Wheel', 'Rim'), rev([[0.037, 0.0905], [0.039, 0.0925], [0.0435, 0.0925], [0.046, 0.0885]]), 40, same); // prettier-ignore
  lathe(
    part('Wheel', 'Trim'),
    rev([
      [0, 0.0918],
      [0.02, 0.0915],
      [0.0372, 0.0906],
    ]),
    40,
    same,
    { c: grey(1.4) },
  );
  tyre(part('Wheel', 'Tireside'), part('Wheel', 'Tiretread'), same, {
    R: 0.384,
    q: 0.3035,
    h: 0.14,
    text: [
      ['PUNE UNDERGROUND', Math.PI / 2],
      ['265/30 R22', -Math.PI / 2],
    ],
  });
  disc(part('Wheel', 'Disc'), same, {
    r0: 0.142,
    r1: 0.226,
    z0: -0.022,
    z1: 0.012,
    hat: 0.112,
    top: 0.04,
    sectors: 20,
  });
  caliper(part('BrakePad', 'Brake'), same, { a: 0, r0: 0.15, r1: 0.247, z0: -0.04, z1: 0.04, wide: 0.46 });
}

// ---------- lamps ----------
// The lamps of the model are thin plates that shine all over. Their outside becomes the glass; the plate is unrolled into u (along it) and v (across it), 0 to 1 each.
const worldOf = (name) => {
    // from the mesh of a node to the car: every node above it only moves or scales, except the car itself
    const chain = [];
    for (
      let i = j.nodes.findIndex((n) => n.name === name);
      i >= 0;
      i = j.nodes.findIndex((n) => n.children?.includes(i))
    )
      chain.push(j.nodes[i]);
    return (p, w = 1) =>
      chain.reduce((q, n) => {
        if (n.matrix)
          return [0, 1, 2].map(
            (r) => n.matrix[r] * q[0] + n.matrix[4 + r] * q[1] + n.matrix[8 + r] * q[2] + n.matrix[12 + r] * w,
          );
        const s = n.scale ?? [1, 1, 1],
          [x, y, z, W] = n.rotation ?? [0, 0, 0, 1],
          v = q.map((c, k) => c * s[k]),
          t = cross([x, y, z], v).map((c) => c * 2);
        return add(add(add(v, t, W), cross([x, y, z], t)), n.translation ?? [0, 0, 0], w);
      }, p);
  },
  plateOf = (name, side, towards) => {
    const to = worldOf(name),
      T = shapeOf(name, (p, n) => ({ p: to(p), n: unit(to(n, 0)) }))
        .flat()
        .filter((t) => t[0].p[0] * side > 0)
        .filter((t) => dot(unit(cross(sub(t[1].p, t[0].p), sub(t[2].p, t[0].p))), unit(towards)) > 0.3),
      P = T.flat().map((v) => v.p),
      n = unit(T.reduce((s, t) => add(s, cross(sub(t[1].p, t[0].p), sub(t[2].p, t[0].p))), [0, 0, 0])),
      far = (o) => P.reduce((a, p) => (dot(sub(p, o), sub(p, o)) > dot(sub(a, o), sub(a, o)) ? p : a)),
      [A, B] = [far(P[0]), far(far(P[0]))].sort((a, b) => Math.abs(a[0]) - Math.abs(b[0])),
      U = unit(sub(B, A)),
      V = unit(cross(n, U)).map((c, _, v) => c * Math.sign(v[1])),
      L = dot(sub(B, A), U),
      u = (p) => dot(sub(p, A), U) / L,
      // the outline above and below, along the plate
      lines = T.flatMap((t) => [0, 1, 2].map((k) => [t[k].p, t[(k + 1) % 3].p].map((p) => [u(p), dot(sub(p, A), V)]))),
      edges = Array.from({ length: 101 }, (_, i) => {
        const hit = lines.flatMap(([a, b]) => {
          const x = i / 100,
            t = (x - a[0]) / (b[0] - a[0] || 1e-9);
          return t >= 0 && t <= 1 ? [lerp(a[1], b[1], t)] : [];
        });
        return hit.length ? [Math.min(...hit), Math.max(...hit)] : null;
      }),
      edge = (x) => {
        let i = Math.max(0, Math.min(100, Math.round(x * 100)));
        while (!edges[i]) i += i < 50 ? 1 : -1;
        return edges[i];
      },
      v = (p) => {
        const [lo, hi] = edge(u(p));
        return (dot(sub(p, A), V) - lo) / (hi - lo || 1);
      };
    return { T, n, U, V, u, v, high: (x) => edge(x)[1] - edge(x)[0], inward: n.map((c) => -c) };
  };
for (const side of [1, -1]) {
  const lamp = (mat) => part('Lamps', mat);
  // Headlamp: a line of light along the upper edge, and under it five small lenses in a dark box
  {
    const p = plateOf('BodyHeadlights', side, [0.48 * side, -0.21, 0.85]),
      N = 5,
      deep = 0.022,
      cells = strips(p.T, p.u, ribs(0, 1, 25)).flatMap(([t]) => strips([t], p.v, [0.64, 0.72, 0.94]));
    chambers(
      lamp,
      cells.map(([t, row]) => [t, 0, row]),
      p.inward,
      deep,
      () => ({
        cover: 'Cover clear',
        mat: 'Headlight',
        back: (q, row) => {
          if (row === 2) return [1, 1, 1, 2];
          if (row) return [0.03, 0.03, 0.03, 0];
          const x = Math.abs((((p.u(q) - 0.08) / 0.84) * N) % 1) - 0.5;
          return [0.08, 0.08, 0.085, 0.004 + 0.1 * Math.exp(-((x / 0.2) ** 2))];
        },
        wall: [0.06, 0.06, 0.065, 0.01],
      }),
    );
    for (let i = 0; i < N; i++) {
      const u = 0.08 + (0.84 * (i + 0.5)) / N,
        near = p.T.flat().reduce((a, w) => (Math.abs(p.u(w.p) - u) < Math.abs(p.u(a.p) - u) ? w : a)).p,
        mid = add(add(near, p.U, 0), p.V, (0.33 - p.v(near)) * p.high(p.u(near))),
        r = Math.min(0.0095, p.high(u) * 0.27),
        at = add(mid, p.inward, deep - 0.001),
        frame = (q, n) => ({
          p: add(add(add(at, p.U, q[0]), p.V, q[1] * hand), p.n, q[2]),
          n: unit(
            add(
              add(
                p.U.map((c) => c * n[0]),
                p.V,
                n[1] * hand,
              ),
              p.n,
              n[2],
            ),
          ),
        }),
        hand = Math.sign(dot(cross(p.U, p.V), p.n));
      lathe(lamp('Chrome'), rev([[r, 0.002], [r * 1.12, 0.004], [r * 1.25, 0.002], [r * 1.25, 0]]), 14, frame); // prettier-ignore
      lathe(lamp('Headlight'), rev([[0, r * 0.75], [r * 0.45, r * 0.66], [r * 0.8, r * 0.42], [r, 0.002]]), 14, frame, { c: ([d]) => [0.5, 0.5, 0.5, d < r * 0.3 ? 1.9 : d < r * 0.6 ? 1.1 : d < r * 0.9 ? 0.25 : 0.06] }); // prettier-ignore
    }
  }
  // Tail lamp: a thin line that burns all the time, over a row of blocks that come on with the brake
  {
    const p = plateOf('BodyTaillights', side, [0.16 * side, 0.61, -0.78]),
      N = 9;
    chambers(
      lamp,
      strips(p.T, p.u, ribs(0, 1, N * 3)).flatMap(([t, i]) =>
        strips([t], p.v, [0.36, 0.44]).map(([q, row]) => [q, row === 1 ? -1 : row ? 'stop' : 'line', i]),
      ),
      p.inward,
      0.0085,
      (cell) =>
        cell === -1
          ? null
          : cell === 'line'
            ? { cover: 'Cover red', mat: 'Brakelight', back: () => [1, 1, 1, 1.5], wall: [1, 1, 1, 0.6] }
            : {
                cover: 'Cover red',
                mat: 'Stoplight',
                back: (q, i) => {
                  const k = [0.3, 1.6, 1.1][i % 3];
                  return [k, k, k, [0.3, 1.8, 1.4][i % 3]];
                },
                wall: [1, 1, 1, 0.3],
              },
    );
  }
  // indicator: narrow ribs behind amber glass; there is little room behind it
  {
    const p = plateOf('BodyTurnsignalsRear', side, [0.65 * side, 0.67, -0.36]);
    chambers(
      lamp,
      strips(p.T, p.u, ribs(0, 1, 16)).map(([t, i]) => [t, 0, i]),
      p.inward,
      0.0025,
      () => ({
        cover: 'Cover amber',
        mat: 'Signallight',
        back: (q, i) => [1.3, 1.3, 1.3, i & 1 ? 0.25 : 0.7],
        wall: grey(0.5),
      }),
    );
  }
}

// ---------- what goes out ----------
for (const n of ['BodyHeadlights', 'BodyTaillights', 'BodyTurnsignalsRear']) delete NODE(n).mesh;
for (const n of j.nodes.filter((n) => /^Wheel(Front|Rear)[LR]$/.test(n.name ?? ''))) {
  for (const c of n.children) delete j.nodes[c].mesh;
  n.children = [];
}
{
  // meshes nobody uses any more
  const used = [...new Set(j.nodes.filter((n) => n.mesh !== undefined).map((n) => n.mesh))];
  j.meshes = used.map((i) => j.meshes[i]);
  for (const n of j.nodes) if (n.mesh !== undefined) n.mesh = used.indexOf(n.mesh);
}
const plate = j.materials.findIndex((m) => m.name === 'License'),
  keep = new Set();
for (const m of j.meshes)
  for (const p of m.primitives) {
    for (const k of Object.keys(p.attributes))
      if (!['POSITION', 'NORMAL'].includes(k) && !(k === 'TEXCOORD_0' && p.material === plate)) delete p.attributes[k];
    delete p.extensions;
    Object.values(p.attributes).forEach((a) => keep.add(a));
    if (p.indices !== undefined) keep.add(p.indices);
  }
for (const n of j.nodes) if (/Emblem/i.test(n.name ?? '')) delete n.mesh; // the badge on the steering wheel
j.materials = j.materials.map((m) => ({ name: m.name, doubleSided: m.doubleSided }));
for (const k of ['images', 'textures', 'samplers', 'animations', 'extensions', 'extensionsUsed', 'extensionsRequired'])
  delete j[k];
const chunks = [],
  views = [],
  map = new Map();
let off = 0;
const SZ = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 },
  N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const acc = [];
for (const i of [...keep].sort((a, b) => a - b)) {
  const a = j.accessors[i],
    v = j.bufferViews[a.bufferView],
    el = SZ[a.componentType] * N[a.type],
    st = v.byteStride ?? el,
    o0 = (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
    out = Buffer.alloc(Math.ceil((el * a.count) / 4) * 4);
  if (a.sparse || !SZ[a.componentType]) throw new Error(`unsupported accessor ${i}`);
  for (let k = 0; k < a.count; k++) bin.copy(out, k * el, o0 + k * st, o0 + k * st + el);
  map.set(i, acc.length);
  acc.push({ ...a, bufferView: views.length, byteOffset: 0 });
  views.push({ buffer: 0, byteOffset: off, byteLength: out.length });
  chunks.push(out);
  off += out.length;
}
for (const m of j.meshes)
  for (const p of m.primitives) {
    for (const k in p.attributes) p.attributes[k] = map.get(p.attributes[k]);
    if (p.indices !== undefined) p.indices = map.get(p.indices);
  }
// the parts modelled above
{
  const put = (a, type, extra) => {
      const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength),
        out = Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]);
      views.push({ buffer: 0, byteOffset: off, byteLength: b.length });
      chunks.push(out);
      off += out.length;
      const componentType = a instanceof Float32Array ? 5126 : a instanceof Uint16Array ? 5123 : 5125;
      return acc.push({ bufferView: views.length - 1, componentType, count: a.length / N[type], type, ...extra }) - 1;
    },
    mats = j.materials.map((m) => m.name),
    mesh = {};
  for (const g of out.values()) {
    const P = g.V.map((v) => v.p),
      at = {
        POSITION: put(new Float32Array(P.flat()), 'VEC3', {
          min: [0, 1, 2].map((c) => P.reduce((a, p) => Math.min(a, Math.fround(p[c])), 9)),
          max: [0, 1, 2].map((c) => P.reduce((a, p) => Math.max(a, Math.fround(p[c])), -9)),
        }),
        NORMAL: put(new Float32Array(g.V.flatMap((v) => v.n)), 'VEC3'),
      };
    if (g.V.some((v) => v.c)) at.COLOR_0 = put(new Float32Array(g.V.flatMap((v) => v.c ?? [1, 1, 1, 1])), 'VEC4');
    if (!mats.includes(g.mat)) {
      mats.push(g.mat);
      j.materials.push({ name: g.mat });
    }
    mesh[g.node] ??= j.meshes.push({ name: g.node, primitives: [] }) - 1;
    const I = g.V.length < 65536 ? new Uint16Array(g.I) : new Uint32Array(g.I);
    j.meshes[mesh[g.node]].primitives.push({
      attributes: at,
      indices: put(I, 'SCALAR'),
      material: mats.indexOf(g.mat),
    });
  }
  const hang = (to, n) => to.push(j.nodes.push(n) - 1);
  hang(j.scenes[0].nodes, { name: 'Lamps', mesh: mesh.Lamps });
  for (const n of j.nodes.filter((n) => /^Wheel(Front|Rear)[LR]$/.test(n.name ?? ''))) {
    const rotation = n.name.endsWith('L') ? LEFT : RIGHT;
    hang(n.children, { name: `${n.name}Rim`, mesh: mesh.Wheel, rotation });
    hang(n.children, { name: `${n.name}BrakePad`, mesh: mesh.BrakePad, rotation });
  }
}
j.accessors = acc;
j.bufferViews = views;
j.buffers = [{ byteLength: off }];
let js = Buffer.from(JSON.stringify(j));
js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 32)]);
const body = Buffer.concat(chunks),
  head = Buffer.alloc(20),
  bh = Buffer.alloc(8);
head.write('glTF', 0);
head.writeUInt32LE(2, 4);
head.writeUInt32LE(28 + js.length + body.length, 8);
head.writeUInt32LE(js.length, 12);
head.write('JSON', 16);
bh.writeUInt32LE(body.length, 0);
bh.write('BIN\0', 4);
fs.writeFileSync(new URL('../public/car/concept.glb', import.meta.url), Buffer.concat([head, js, bh, body]));
console.log(
  `${(src.length / 1e6).toFixed(1)} MB -> ${((28 + js.length + body.length) / 1e6).toFixed(1)} MB, images left: ${j.images?.length ?? 0}`,
);
