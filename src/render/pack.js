// Pictures packed to a quarter of their size in graphics memory. The files stay small WebP and JPEG; the graphics chip packs them itself, once, while the game loads.
// Each square of 4 x 4 pixels becomes 16 bytes: BC7 where the chip has it (computers, recent Samsung phones), ASTC on other phones. Reading them takes less memory traffic, which is much of what heats a phone.
const jobs = new Map(); // texture -> 'colour' | 'alpha' (its transparency counts too) | 'normal' (the directions of a surface, of which only two parts are read)
export const packed = (texture, kind = 'colour') => {
  jobs.set(texture, kind);
  texture.addEventListener('dispose', () => jobs.delete(texture));
  return texture;
};

const HEAD = /* wgsl */ `
struct Job { row: u32, srgb: u32 }
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> dst: array<u32>;
@group(0) @binding(2) var<uniform> job: Job;
var<private> T: array<vec4f, 16>;
var<private> W: array<u32, 16>;
var<private> out: array<u32, 4>;
var<private> at: u32;
fn put(v: u32, n: u32) { let w = at >> 5u; let b = at & 31u; out[w] |= v << b; if (b + n > 32u) { out[w + 1u] |= v >> (32u - b); } at += n; }
fn curve(c: vec3f) -> vec3f { return select(1.055 * pow(max(c, vec3f(0)), vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c <= vec3f(0.0031308)); }
fn load(id: vec2u) { let last = textureDimensions(src) - 1u; for (var i = 0u; i < 16u; i++) { let c = textureLoad(src, min(id * 4u + vec2u(i & 3u, i >> 2u), last), 0); T[i] = 255.0 * vec4f(select(c.rgb, curve(c.rgb), job.srgb == 1u), c.a); } }
// the line through colour space that comes closest to all sixteen pixels
struct Line { a: vec4f, b: vec4f }
fn fit() -> Line {
  var mean = vec4f(0); for (var i = 0; i < 16; i++) { mean += T[i]; } mean /= 16.0; var axis = vec4f(0); for (var i = 0; i < 16; i++) { let d = T[i] - mean; if (dot(d, d) > dot(axis, axis)) { axis = d; } }
  if (dot(axis, axis) < 0.01) { return Line(mean, mean); } axis = normalize(axis);
  for (var k = 0; k < 6; k++) { var next = vec4f(0); for (var i = 0; i < 16; i++) { let d = T[i] - mean; next += d * dot(d, axis); } axis = normalize(next + axis * 1e-4); }
  var lo = 1e9; var hi = -1e9; for (var i = 0; i < 16; i++) { let t = dot(T[i] - mean, axis); lo = min(lo, t); hi = max(hi, t); }
  return Line(clamp(mean + axis * lo, vec4f(0), vec4f(255)), clamp(mean + axis * hi, vec4f(0), vec4f(255)));
}
// the ends that suit the chosen steps best (least squares)
fn refit(L: Line, one: f32) -> Line {
  var aa = 0.0; var ab = 0.0; var bb = 0.0; var x = vec4f(0); var y = vec4f(0); for (var i = 0; i < 16; i++) { let w = step(W[i]) / one; let v = 1.0 - w; aa += v * v; ab += v * w; bb += w * w; x += v * T[i]; y += w * T[i]; }
  let det = aa * bb - ab * ab; if (abs(det) < 1e-3) { return L; } return Line(clamp((x * bb - y * ab) / det, vec4f(0), vec4f(255)), clamp((y * aa - x * ab) / det, vec4f(0), vec4f(255)));
}`;
const TAIL = /* wgsl */ `
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let blocks = (textureDimensions(src) + 3u) / 4u; if (any(id.xy >= blocks)) { return; } load(id.xy); encode(); let o = id.y * job.row + id.x * 4u; for (var i = 0u; i < 4u; i++) { dst[o + i] = out[i]; }
}`;
const PICK = /* wgsl */ `
fn pick(L: Line) -> f32 { // the nearest step for each pixel; the steps are as good as even, so it can be worked out directly
  let d = L.b - L.a; let n = f32(STEPS - 1u) / max(dot(d, d), 1e-6); var sum = 0.0; for (var i = 0; i < 16; i++) { let k = u32(clamp(round(dot(T[i] - L.a, d) * n), 0.0, f32(STEPS - 1u))); W[i] = k; let e = T[i] - mix(L.a, L.b, step(k) / 64.0); sum += dot(e, e); } return sum; }`;
const CODE = {
  // BC7, its mode for smooth colour: two ends of 7 bits and a shared last bit, sixteen steps between them
  bc7: /* wgsl */ `
const STEPS = 16u; const S16 = array<f32, 16>(0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64);
fn step(k: u32) -> f32 { return S16[k]; } ${PICK}
fn end(c: vec4f, solid: bool) -> vec4f { let a = round(clamp(c * 0.5, vec4f(0), vec4f(127))) * 2.0; let b = round(clamp((c - 1.0) * 0.5, vec4f(0), vec4f(127))) * 2.0 + 1.0; let da = a - c; let db = b - c; return select(a, b, solid || dot(db, db) < dot(da, da)); }
fn encode() {
  var low = 255.0; for (var i = 0; i < 16; i++) { low = min(low, T[i].a); } let solid = low > 254.5; var L = fit(); L = Line(end(L.a, solid), end(L.b, solid)); var err = pick(L); var best = L; var keep = W;
  for (var k = 0; k < 2; k++) { L = refit(L, 64.0); L = Line(end(L.a, solid), end(L.b, solid)); let e = pick(L); if (e < err) { err = e; best = L; keep = W; } }
  if (keep[0] > 7u) { best = Line(best.b, best.a); for (var i = 0; i < 16; i++) { keep[i] = 15u - keep[i]; } }
  let a = vec4u(best.a); let b = vec4u(best.b); at = 0u; put(64u, 7u); for (var c = 0; c < 4; c++) { put(a[c] >> 1u, 7u); put(b[c] >> 1u, 7u); } put(a.x & 1u, 1u); put(b.x & 1u, 1u); put(keep[0], 3u); for (var i = 1; i < 16; i++) { put(keep[i], 4u); }
}`,
  // BC5 for the directions of a surface: east and south apart, eight steps each
  bc5: /* wgsl */ `
fn step(k: u32) -> f32 { return f32(k); }
fn one(c: i32) { var lo = 255.0; var hi = 0.0; for (var i = 0; i < 16; i++) { lo = min(lo, T[i][c]); hi = max(hi, T[i][c]); } lo = round(lo); hi = round(hi); put(u32(hi), 8u); put(u32(lo), 8u);
  for (var i = 0; i < 16; i++) { let k = u32(round(clamp((T[i][c] - lo) / max(hi - lo, 1.0), 0.0, 1.0) * 7.0)); put(select(select(8u - k, 1u, k == 0u), 0u, k == 7u || hi == lo), 3u); } }
fn encode() { at = 0u; one(0); one(1); }`,
  // ASTC 4 x 4 with one line of colours: ends of 8 bits, eight steps between them
  astc: /* wgsl */ `
const STEPS = 8u; const S8 = array<f32, 8>(0, 9, 18, 27, 37, 46, 55, 64);
fn step(k: u32) -> f32 { return S8[k]; } ${PICK}
fn encode() {
  for (var i = 0; i < 16; i++) { T[i].a = 255.0; } var L = fit(); L = Line(round(L.a), round(L.b)); var err = pick(L); var best = L; var keep = W;
  for (var k = 0; k < 2; k++) { L = refit(L, 64.0); L = Line(round(L.a), round(L.b)); let e = pick(L); if (e < err) { err = e; best = L; keep = W; } }
  if (dot(best.a.rgb, vec3f(1)) > dot(best.b.rgb, vec3f(1))) { best = Line(best.b, best.a); for (var i = 0; i < 16; i++) { keep[i] = 7u - keep[i]; } }
  let a = vec4u(best.a); let b = vec4u(best.b); at = 0u; put(0x53u, 11u); put(0u, 2u); put(8u, 4u); for (var c = 0; c < 3; c++) { put(a[c], 8u); put(b[c], 8u); }
  for (var i = 0u; i < 16u; i++) { for (var k = 0u; k < 3u; k++) { let q = 127u - (i * 3u + k); out[q >> 5u] |= ((keep[i] >> k) & 1u) << (q & 31u); } }
}`,
};

// The next smaller version of a picture: each pixel is the middle of four
const HALVE = /* wgsl */ `
@group(0) @binding(0) var src: texture_2d<f32>;
@vertex fn v(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.0, 1.0); }
@fragment fn f(@builtin(position) p: vec4f) -> @location(0) vec4f {
  let last = textureDimensions(src) - 1u; let a = vec2u(p.xy) * 2u; let b = min(a + 1u, last);
  return 0.25 * (textureLoad(src, min(a, last), 0) + textureLoad(src, vec2u(b.x, min(a.y, last.y)), 0) + textureLoad(src, vec2u(min(a.x, last.x), b.y), 0) + textureLoad(src, b, 0)); }`;
const STRIP = 256, // pixels: the height of the pieces in which strips() brings a picture
  DEEP = Math.log2(STRIP) - 2; // the size at which such a piece is one square of 4 x 4 high

export class Packer {
  constructor(renderer) {
    this.r = renderer;
    this.B = renderer.backend;
    const f = this.B.device?.features,
      has = (n) => f?.has(`texture-compression-${n}`);
    this.by = has('bc') ? { colour: 'bc7', alpha: 'bc7', normal: 'bc5' } : has('astc') ? { colour: 'astc' } : null;
    this.lines = {};
    this.saved = 0;
    if (!this.by) jobs.clear(); // pictures with transparency, and directions, stay as they are on chips with ASTC only
  }
  // Packs one picture that has arrived, and says whether there was one
  async step() {
    if (!this.by || this.busy) return false;
    for (const [t, kind] of jobs) {
      const own = this.r._textures.get(t);
      if (!own.initialized || own.isDefaultTexture || own.version !== t.version) continue;
      jobs.delete(t);
      const how = this.by[kind];
      if (how) {
        this.busy = true;
        try {
          await this.pack(t, how, own);
        } finally {
          this.busy = false;
        }
      }
      return true;
    }
    return false;
  }
  _line(how) {
    const dev = this.B.device;
    return (this.lines[how] ??= dev.createComputePipeline({
      layout: 'auto',
      compute: { module: dev.createShaderModule({ code: HEAD + CODE[how] + TAIL }), entryPoint: 'main' },
    }));
  }
  _format(how, srgb) {
    return (
      { bc7: 'bc7-rgba-unorm', bc5: 'bc5-rg-unorm', astc: 'astc-4x4-unorm' }[how] +
      (srgb && how !== 'bc5' ? '-srgb' : '')
    );
  }
  // Where the packed squares wait on their way into a picture. parts: pieces of pictures that are packed in one go, each { w, h }
  _bench(parts, srgb) {
    const dev = this.B.device;
    let size = 0;
    for (const p of parts) {
      p.bw = Math.ceil(p.w / 4);
      p.bh = Math.ceil(p.h / 4);
      p.row = Math.ceil((p.bw * 16) / 256) * 256;
      p.at = size;
      p.size = p.row * p.bh;
      size += p.size;
    }
    const dst = dev.createBuffer({ size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC }),
      info = dev.createBuffer({ size: 256 * parts.length, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    parts.forEach((p, i) => dev.queue.writeBuffer(info, 256 * i, new Uint32Array([p.row / 4, srgb ? 1 : 0])));
    return { parts, dst, info };
  }
  // from(part): a view of the piece. to(part): where it goes in the packed picture
  _squeeze(e, line, { parts, dst, info }, from, to) {
    const c = e.beginComputePass();
    c.setPipeline(line);
    parts.forEach((p, i) => {
      c.setBindGroup(
        0,
        this.B.device.createBindGroup({
          layout: line.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: from(p) },
            { binding: 1, resource: { buffer: dst, offset: p.at, size: p.size } },
            { binding: 2, resource: { buffer: info, offset: 256 * i, size: 16 } },
          ],
        }),
      );
      c.dispatchWorkgroups(Math.ceil(p.bw / 8), Math.ceil(p.bh / 8));
    });
    c.end();
    for (const p of parts)
      e.copyBufferToTexture({ buffer: dst, offset: p.at, bytesPerRow: p.row }, to(p), [p.bw * 4, p.bh * 4, 1]);
  }
  // Puts the packed picture in the place of the one that three.js knows; the new version number makes it bind it afresh
  _swap(t, small) {
    const d = this.B.get(t),
      own = this.r._textures.get(t),
      old = d.texture;
    for (const k of Object.keys(d)) if (k.startsWith('view-')) delete d[k];
    d.texture = small;
    d.format = small.format;
    t.version++;
    own.version = own.generation = t.version;
    old.destroy();
  }
  async pack(t, how, own) {
    const dev = this.B.device,
      d = this.B.get(t),
      old = d.texture,
      { width: w, height: h, depthOrArrayLayers: layers, mipLevelCount: levels } = old,
      srgb = old.format.endsWith('-srgb');
    if (!old.format.startsWith('rgba8unorm') || w % 4 || h % 4) return;
    dev.pushErrorScope('out-of-memory');
    dev.pushErrorScope('validation');
    const line = this._line(how),
      small = dev.createTexture({
        label: t.name,
        size: [w, h, layers],
        mipLevelCount: levels,
        format: this._format(how, srgb),
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
      }),
      bench = this._bench(
        Array.from({ length: levels }, (_, l) => ({ l, w: Math.max(1, w >> l), h: Math.max(1, h >> l) })),
        srgb,
      );
    for (let z = 0; z < layers; z++) {
      const e = dev.createCommandEncoder();
      this._squeeze(
        e,
        line,
        bench,
        (p) =>
          old.createView({
            dimension: '2d',
            baseArrayLayer: z,
            arrayLayerCount: 1,
            baseMipLevel: p.l,
            mipLevelCount: 1,
          }),
        (p) => ({ texture: small, mipLevel: p.l, origin: [0, 0, z] }),
      );
      dev.queue.submit([e.finish()]);
    }
    const [a, b] = await Promise.all([dev.popErrorScope(), dev.popErrorScope()]),
      wrong = a ?? b;
    bench.dst.destroy();
    bench.info.destroy();
    if (wrong || d.texture !== old) {
      small.destroy();
      if (wrong) {
        this.by = null;
        jobs.clear();
      }
      return;
    } // this chip will not have it, so its pictures stay as they are
    this._swap(t, small);
    this.saved += w * h * layers * 4;
  }
  // Loads a large picture while the player drives. It is decoded beside the game and goes to the graphics chip in strips, one for each picture of the game, which are packed at once.
  // So it is never there unpacked, which would take five times the memory. t: a texture of one pixel with all the settings of the real one, which the picture then takes the place of.
  // pause(): resolves when the next strip may come. Says whether it worked: not every chip can do it.
  async strips(url, t, pause) {
    const how = this.by?.colour;
    if (!how) return false;
    const got = await fetch(url);
    if (!got.ok) throw new Error(`${url} is missing`);
    const blob = await got.blob(), // first, because nobody would hear the worker fail during this wait
      cutter = new Worker(new URL('./cutter.js', import.meta.url), { type: 'module' }),
      ask = (m) =>
        new Promise((yes, no) => {
          cutter.onmessage = ({ data }) => (data.error ? no(new Error(data.error)) : yes(data));
          cutter.onerror = (e) => no(new Error(e.message));
          cutter.postMessage(m);
        });
    try {
      return await this._strips(url, t, how, pause, await ask({ blob }), ask);
    } finally {
      cutter.terminate();
    }
  }
  // w, h: size of the picture. ask({ y, h }): a strip of it
  async _strips(url, t, how, pause, { w, h }, ask) {
    const dev = this.B.device,
      levels = Math.floor(Math.log2(Math.max(w, h))) + 1,
      own = [];
    let ok = w % STRIP === 0 && h % STRIP === 0,
      small;
    if (ok) {
      const U = GPUTextureUsage,
        make = (o) => own[own.push(dev.createTexture(o)) - 1],
        plain = (width, height, mipLevelCount) =>
          make({
            size: [width, height],
            mipLevelCount,
            format: 'rgba8unorm-srgb',
            usage: U.TEXTURE_BINDING | U.COPY_DST | U.COPY_SRC | U.RENDER_ATTACHMENT,
          }),
        view = (q, l) => q.createView({ baseMipLevel: l, mipLevelCount: 1 });
      dev.pushErrorScope('out-of-memory');
      dev.pushErrorScope('validation');
      small = dev.createTexture({
        label: url,
        size: [w, h],
        mipLevelCount: levels,
        format: this._format(how, true),
        usage: U.TEXTURE_BINDING | U.COPY_DST,
      });
      const code = (this.half ??= dev.createShaderModule({ code: HALVE })),
        halver = (this.halver ??= await dev.createRenderPipelineAsync({
          layout: 'auto',
          vertex: { module: code },
          fragment: { module: code, targets: [{ format: 'rgba8unorm-srgb' }] },
        })),
        halve = (e, q, to) => {
          for (let l = 1; l < to; l++) {
            const p = e.beginRenderPass({
              colorAttachments: [{ view: view(q, l), loadOp: 'clear', storeOp: 'store' }],
            });
            p.setPipeline(halver);
            p.setBindGroup(
              0,
              dev.createBindGroup({
                layout: halver.getBindGroupLayout(0),
                entries: [{ binding: 0, resource: view(q, l - 1) }],
              }),
            );
            p.draw(3);
            p.end();
          }
        },
        line = this._line(how),
        strip = plain(w, STRIP, DEEP + 1),
        rest = plain(w >> DEEP, h >> DEEP, levels - DEEP), // the smallest versions, which are made from the whole picture
        sizes = (n, from, width, height) =>
          Array.from({ length: n }, (_, k) => ({
            k,
            l: from + k,
            w: Math.max(1, width >> k),
            h: Math.max(1, height >> k),
          })),
        bench = own[own.push(this._bench(sizes(DEEP, 0, w, STRIP), true)) - 1],
        last = own[own.push(this._bench(sizes(levels - DEEP, DEEP, w >> DEEP, h >> DEEP), true)) - 1];
      await pause();
      for (let y = 0; y < h; y += STRIP) {
        const { strip: piece } = await ask({ y, h: STRIP });
        await pause();
        dev.queue.copyExternalImageToTexture({ source: piece }, { texture: strip }, [w, STRIP]);
        piece.close();
        const e = dev.createCommandEncoder();
        halve(e, strip, DEEP + 1);
        this._squeeze(
          e,
          line,
          bench,
          (p) => view(strip, p.k),
          (p) => ({ texture: small, mipLevel: p.l, origin: [0, y >> p.l] }),
        );
        e.copyTextureToTexture({ texture: strip, mipLevel: DEEP }, { texture: rest, origin: [0, y >> DEEP] }, [
          w >> DEEP,
          4,
        ]);
        dev.queue.submit([e.finish()]);
      }
      await pause();
      const e = dev.createCommandEncoder();
      halve(e, rest, levels - DEEP);
      this._squeeze(
        e,
        line,
        last,
        (p) => view(rest, p.k),
        (p) => ({ texture: small, mipLevel: p.l }),
      );
      dev.queue.submit([e.finish()]);
      const wrong = (await Promise.all([dev.popErrorScope(), dev.popErrorScope()])).find(Boolean);
      if (wrong) console.warn(`${url} did not come in strips: ${wrong.message}`);
      ok = !wrong;
    }
    for (const q of own) {
      if (q.destroy) q.destroy();
      else for (const b of [q.dst, q.info]) b.destroy();
    }
    if (ok) {
      this.r.initTexture(t);
      this._swap(t, small);
      this.saved += w * h * 4;
    } else small?.destroy();
    return ok;
  }
}
