// Rewrites the Khronos car without textures, logos or unused vertex data. The game colours it per vertex.
import fs from 'node:fs';
const src = fs.readFileSync(new URL('../data/raw/car_concept_original.glb', import.meta.url)),
  jl = src.readUInt32LE(12),
  j = JSON.parse(src.subarray(20, 20 + jl).toString()),
  bin = src.subarray(28 + jl, 28 + jl + src.readUInt32LE(20 + jl));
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
