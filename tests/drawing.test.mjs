// How the game spends less per frame. Two of these reach into three.js, and a new version of it may change what they rely on.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
globalThis.self ??= globalThis;
const { still } = await import('../src/render/still.js'),
  { packed, Packer } = await import('../src/render/pack.js'),
  { Steady } = await import('../src/render/steady.js'),
  { GeoCore, THIN } = await import('../src/world/geo-core.js'),
  { pack: packMesh } = await import('../src/world/city/tile.js'),
  THREE = await import('three/webgpu');

const FULL = 2,
  target = {},
  renderer = {
    getMRT: () => null,
    getRenderTarget: () => null,
    getOutputRenderTarget: () => null,
    getCanvasTarget: () => target,
  };
const drawn = (observer, picture) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicNodeMaterial());
  mesh.static = true;
  return {
    object: mesh,
    material: mesh.material,
    geometry: mesh.geometry,
    bundle: null,
    context: {},
    scene: new THREE.Scene(),
    lightsNode: { getBuiltinLights: () => [] },
    getBindings: () => [{ bindings: [{ isSampledTexture: true, texture: picture }] }],
    getVertexBuffers: () => [],
    getIndex: () => null,
    renderer,
    _geometries: { attributes: { has: () => true, disposeVersion: 0 } },
    observer,
  };
};

test('things that never change are prepared once, and again only when a picture changes', () => {
  const m = still(new THREE.MeshBasicNodeMaterial());
  m.colorNode = null;
  const o = m.setupObserver({ material: m, object: new THREE.Mesh(), context: {}, renderer }),
    picture = new THREE.Texture(),
    things = [1, 2, 3].map(() => drawn(o, picture));
  let id = 0;
  const frame = () => {
    id++;
    return things.map((t) => o.needsRefresh(t, { renderId: id, renderer }));
  };
  frame();
  frame();
  const calm = frame();
  assert.equal(calm[0], FULL, 'the first one brings what all share up to date');
  assert.deepEqual(calm.slice(1), [0, 0]);
  picture.version++;
  assert.deepEqual(frame(), [FULL, FULL, FULL]);
  assert.deepEqual(frame().slice(1), [0, 0]);
});

const chip = (features, fault = null) => {
  const log = [],
    any = () => ({
      destroy: () => log.push('destroyed'),
      getBindGroupLayout: () => ({}),
      createView: () => ({}),
      finish: () => ({}),
      beginComputePass: () => ({ setPipeline() {}, setBindGroup() {}, dispatchWorkgroups() {}, end() {} }),
      copyBufferToTexture() {},
    });
  return {
    log,
    features: new Set(features),
    createComputePipeline: any,
    createShaderModule: any,
    createBuffer: any,
    createBindGroup: any,
    createCommandEncoder: any,
    createTexture: (o) => ({ ...any(), ...o, packed: true }),
    queue: { writeBuffer() {}, submit() {} },
    pushErrorScope() {},
    popErrorScope: async () => fault,
  };
};
async function pack(features, kind, fault) {
  globalThis.GPUTextureUsage ??= {};
  globalThis.GPUBufferUsage ??= {};
  const t = Object.assign(new THREE.Texture(), { version: 3, name: 'x' }),
    old = {
      width: 64,
      height: 32,
      depthOrArrayLayers: 1,
      mipLevelCount: 7,
      format: 'rgba8unorm-srgb',
      createView: () => ({}),
      destroy() {
        this.gone = true;
      },
    },
    data = { texture: old, 'view-64-32-7-0': {} },
    own = { initialized: true, version: 3, generation: 3 },
    dev = chip(features, fault);
  packed(t, kind);
  const p = new Packer({ backend: { device: dev, get: () => data }, _textures: { get: () => own } });
  await p.step();
  return { t, old, data, own, p };
}

test('a packed picture takes the place of the old one, and is bound afresh', async () => {
  const { t, old, data, own } = await pack(['texture-compression-astc'], 'colour');
  assert.equal(data.texture.format, 'astc-4x4-unorm-srgb');
  assert.ok(old.gone);
  assert.equal(data['view-64-32-7-0'], undefined);
  assert.equal(t.version, 4);
  assert.equal(own.version, 4);
  assert.equal(own.generation, 4);
  assert.equal((await pack(['texture-compression-bc'], 'alpha')).data.texture.format, 'bc7-rgba-unorm-srgb');
});
test('a picture that comes in strips is whole in the end, at every size, one strip at a time', async () => {
  globalThis.GPUTextureUsage ??= {};
  globalThis.GPUBufferUsage ??= {};
  const [W, H] = [1024, 2048],
    was = [globalThis.fetch, globalThis.Worker],
    there = Array.from(
      { length: 12 },
      (_, l) => new Uint8Array(Math.ceil((W >> l) / 4 || 1) * Math.ceil((H >> l) / 4 || 1)),
    ),
    rows = [];
  let small,
    waits = 0;
  const dev = chip(['texture-compression-bc']),
    pass = () => ({ setPipeline() {}, setBindGroup() {}, draw() {}, end() {}, dispatchWorkgroups() {} }),
    from = new Map();
  Object.assign(dev, {
    createRenderPipelineAsync: async () => ({ getBindGroupLayout: () => ({}) }),
    createTexture: (o) => {
      const t = { ...o, createView: () => ({}), destroy: () => (t.gone = true) };
      if (o.format.startsWith('bc7')) small = t;
      return t;
    },
    createCommandEncoder: () => ({
      beginRenderPass: pass,
      beginComputePass: pass,
      copyTextureToTexture: (a, b, [w, h]) => from.set(b.origin[1], [w, h]),
      copyBufferToTexture: (_, { texture, mipLevel: l, origin: [x, y] = [0, 0] }, [w, h]) => {
        assert.equal(texture, small);
        assert.ok(x === 0 && y % 4 === 0 && w % 4 === 0 && h % 4 === 0);
        const n = Math.ceil((W >> l) / 4 || 1);
        for (let j = y / 4; j < (y + h) / 4; j++) for (let i = 0; i < w / 4; i++) there[l][j * n + i]++;
      },
      finish: () => ({}),
    }),
  });
  dev.queue.copyExternalImageToTexture = ({ source }, _, size) => rows.push([source.y, ...size]);
  globalThis.fetch = async () => ({ ok: true, blob: async () => ({}) });
  // cutter.js, without a picture
  globalThis.Worker = class {
    postMessage({ blob, y }) {
      setTimeout(() => this.onmessage({ data: blob ? { w: W, h: H } : { strip: { y, close() {} } } }));
    }
    terminate() {}
  };
  try {
    const t = new THREE.Texture(),
      data = { texture: { destroy() {} } },
      p = new Packer({ backend: { device: dev, get: () => data }, _textures: { get: () => ({}) }, initTexture() {} });
    assert.equal(await p.strips('/a.webp', t, async () => waits++), true);
    assert.equal(data.texture, small);
    assert.ok(!small.gone);
    assert.deepEqual(rows, Array.from({ length: 8 }, (_, i) => [i * 256, W, 256])); // prettier-ignore
    assert.equal(waits, 10);
    there.forEach((l, k) => assert.ok(l.every((n) => n === 1), `size ${k} has gaps, or pieces that came twice`)); // prettier-ignore
    assert.deepEqual([...from], Array.from({ length: 8 }, (_, i) => [i * 4, [16, 4]])); // prettier-ignore
    // chips that cannot pack leave it to the usual way
    const q = new Packer({ backend: { device: chip([]) } });
    assert.equal(await q.strips('/a.webp', t, async () => {}), false);
  } finally {
    [globalThis.fetch, globalThis.Worker] = was;
  }
});
test('pictures stay as they are where the chip cannot pack them', async () => {
  for (const [f, k, fault] of [
    [[], 'colour'],
    [['texture-compression-astc'], 'alpha'],
    [['texture-compression-astc'], 'colour', { message: 'no' }],
  ]) {
    const { t, old, data } = await pack(f, k, fault);
    assert.equal(data.texture, old);
    assert.ok(!old.gone);
    assert.equal(t.version, 3);
  }
});

test('a hot device draws fewer pixels, and gets them back when it has cooled down', () => {
  const s = new Steady([1, 0.92, 0.85, 0.78]),
    drive = (seconds, dt) => {
      const out = [];
      for (let t = 0; t < seconds - 0.001; t += dt) {
        const v = s.drove(dt);
        if (v) out.push(v);
      }
      return out;
    };
  assert.deepEqual(drive(30, 1 / 60), []);
  assert.equal(s.rest(), null, 'nothing to win back');
  const half = [];
  for (let i = 0; i < 144; i++) {
    const v = s.drove(i % 2 ? 1 / 40 : 1 / 60);
    if (v) half.push(v);
  }
  assert.deepEqual(half, [0.92]);
  assert.deepEqual(drive(3, 1 / 40), [0.78], 'two steps at once when far behind');
  assert.deepEqual(drive(3, 1 / 40), ['stuck']);
  drive(12, 1 / 60);
  assert.equal(s.rest(), null, 'not yet');
  drive(15, 1 / 60);
  assert.equal(s.rest(), 0.85);
  assert.equal(s.rest(), null, 'one step at a time');
  drive(3, 1 / 40);
  assert.equal(s.steps[s.at], 0.78);
  drive(27, 1 / 60);
  assert.equal(s.rest(), null, 'it came back too soon, so it waits longer');
  drive(27, 1 / 60);
  assert.equal(s.rest(), 0.85);
});

test('the resolution comes back on the move too, but never swings up and down', () => {
  const s = new Steady([1, 0.92, 0.85, 0.78]),
    // a device that keeps up at this step and all smaller ones. A change of the resolution holds up one picture
    drive = (seconds, least, slow = 1 / 40) => {
      const out = [];
      for (let t = 0, hitch = 0; t < seconds;) {
        const dt = hitch ? 0.09 : s.at < least && Math.round(t * 60) % 2 ? slow : 1 / 60,
          v = s.drove(dt);
        t += dt;
        hitch = typeof v === 'number';
        if (v) out.push([Math.round(t), v]);
      }
      return out;
    },
    kinds = (l) => l.map((q) => q[1]);
  assert.deepEqual(kinds(drive(9, 2)), [0.92, 0.85], 'it is hot');
  // cooled down: one step after a minute, the next one after another
  const back = drive(140, 0);
  assert.deepEqual(kinds(back), [0.92, 1]);
  assert.ok(back[0][0] >= 55 && back[1][0] - back[0][0] >= 55, JSON.stringify(back));
  assert.deepEqual(drive(300, 0), [], 'nothing more to win back');
  // hot for good: half an hour in which only the second step holds
  const hot = drive(1800, 1),
    up = hot.filter((q, i) => i && q[1] > hot[i - 1][1]).map((q) => q[0]),
    down = hot.filter((q, i) => i && q[1] < hot[i - 1][1]).map((q) => q[0]);
  assert.ok(up.length >= 2 && up.length <= 8, `${up.length} tries in half an hour`);
  for (const t of up.slice(0, -1)) assert.ok(down.some((q) => q - t <= 2), `no quick way back after ${t} s`); // prettier-ignore
  assert.ok(up.at(-1) - up.at(-2) >= 290, `the last two tries are ${up.at(-1) - up.at(-2)} s apart`);
  // one picture in five late would be let pass otherwise, but not right after a step that nobody asked for
  const q = new Steady([1, 0.9]);
  q.at = 1;
  for (let i = 0; i < 3610; i++) q.drove(1 / 60);
  assert.equal(q.at, 0);
  for (let i = 0; i < 90; i++) q.drove(i % 5 ? 1 / 60 : 1 / 40);
  assert.equal(q.at, 1);
  q.at = 1;
  for (let i = 0; i < 9000; i++) q.drove(i % 5 ? 1 / 60 : 1 / 40);
  assert.equal(q.at, 1, 'and it does not rise while pictures come late');
});

test('a computer that is far too slow gets its size at once, not step by step', () => {
  const s = new Steady([1, 0.92, 0.85, 0.78, 0.7, 0.62, 0.54, 0.46]);
  let to = null,
    t = 0;
  while (!to && t < 9) {
    to = s.drove(1 / 18);
    t += 1 / 18;
  }
  assert.deepEqual([s.goal, to], [30, 1]);
  assert.ok(t < 6.2);
  for (to = null; !to && t < 20; t += 1 / 18) to = s.drove(1 / 18);
  assert.equal(to, 0.7);
  assert.ok(t < 12.4);
});

test('every corner of a thin part knows how thick it is and which way leads out of it', () => {
  // as toneMaterial in src/world/city/materials.js reads the fourth byte of the normal
  const read = (g) => {
      const { n, p } = packMesh('tone0', g);
      return Array.from({ length: g.n }, (_, i) => {
        const b = n[i * 4 + 3];
        if (!b) return null;
        const k = (b < 0 ? b + 251 : b) - 1,
          way = (k % 5) - 1,
          N = [0, 1, 2].map((q) => n[i * 4 + q] / 127),
          up = Math.floor(way / 2),
          s = (way - up * 2) * 2 - 1;
        return {
          at: [...p.subarray(i * 3, i * 3 + 3)],
          r: THIN.least * THIN.step ** Math.floor(k / 5),
          out: way < 0 ? N : [N[0] - N[2] * s, N[1] + up * 2 - 1, N[2] + N[0] * s],
        };
      });
    },
    tone = { tone: [0.1, 0.1, 0.1] },
    turn = [0.6, 0.8];
  for (const h of [
    [0.02, 1.4, 0.03], // a post
    [0.34, 0.045, 0.16], // the head of a street lamp
    [6, 0.03, 0.03], // a neon strip
  ]) {
    const g = new GeoCore({ tone: 3 }).box([5, 3, -7], h, turn, tone),
      least = Math.min(...h);
    read(g).forEach((c, i) => {
      assert.ok(Math.abs(c.r / least - 1) < 0.05, `${c.r} instead of ${least}`);
      if (Math.abs(g.nor[i * 3 + 1]) > 0.5) return; // a side that faces up or down only moves up or down
      // the same length along all three axes of the box, always away from its middle
      const d = c.at.map((v, q) => v - [5, 3, -7][q]);
      for (const a of [
        [turn[0], 0, turn[1]],
        [0, 1, 0],
        [-turn[1], 0, turn[0]],
      ]) {
        // prettier-ignore
        const dot = (v) => v[0] * a[0] + v[1] * a[1] + v[2] * a[2];
        assert.ok(dot(c.out) * Math.sign(dot(d)) > 0.97, `${h}: ${c.out} at ${d}`);
      }
    });
  }
  // the back of a road board stays behind the board, and a wall is no thin part
  for (const h of [[0.98, 0.31, 0.02], [0.05, 2, 1], [0.4, 0.4, 0.4]]) assert.ok(read(new GeoCore({ tone: 3 }).box([0, 0, 0], h, turn, tone)).every((c) => !c)); // prettier-ignore
  const wire = read(new GeoCore({ tone: 3 }).tube([[0, 5, 0, 0.012], [9, 4, 3, 0.012], [18, 5, 6, 0.05]], 3, tone)); // prettier-ignore
  assert.ok(wire.every((c, i) => Math.abs(c.r / (i < 8 ? 0.012 : 0.05) - 1) < 0.05));
  // only the plain material looks at that byte
  const wall = new GeoCore({ tone: 3 }).box([0, 0, 0], [0.02, 1, 0.02], turn, tone);
  assert.ok(packMesh('wall', wall).n.every((v, i) => i % 4 < 3 || !v));
});

test('a device that is far from 60 gets 30, evenly, with the whole picture', () => {
  const steps = [1, 0.92, 0.85, 0.78, 0.7, 0.62],
    // need(size): seconds that a picture takes. The screen shows one every 60th of a second, and never two before the goal allows it
    play = (s, seconds, need) => {
      const log = [];
      for (let t = 0; t < seconds;) {
        const dt = Math.max(Math.ceil(need(s.steps[s.at]) * 60 - 0.01), 60 / s.goal) / 60,
          v = s.drove(dt);
        t += dt;
        if (v) log.push([Math.round(t), s.goal, v]);
      }
      return log;
    },
    tablet = new Steady(steps);
  assert.deepEqual(
    play(tablet, 280, () => 0.031),
    [[6, 30, 1]],
    'after two looks, and it stays there',
  );
  play(tablet, 30, () => 0.031);
  assert.deepEqual([tablet.goal, tablet.at], [30, 0], 'the one short look at 60 after five minutes changes nothing');
  // hotter: now 30 does not hold either at full size
  const hot = play(tablet, 60, (k) => 0.012 + 0.028 * k * k);
  assert.ok(
    hot.length && hot.every((q) => q[1] === 30) && tablet.steps[tablet.at] < 1 && tablet.steps[tablet.at] > 0.7,
  );
  // and comes back within a minute when it was only a crowded corner
  play(tablet, 60, () => 0.031);
  assert.deepEqual([tablet.goal, tablet.at], [30, 0]);
  // it was only heat: once it has cooled down, 60 comes back
  const phone = new Steady(steps);
  play(phone, 20, () => 0.03);
  assert.equal(phone.goal, 30);
  play(phone, 330, () => 0.015);
  assert.deepEqual([phone.goal, phone.at], [60, 0]);
});

test('a hitch while streets arrive does not take 60 away', () => {
  const s = new Steady([1, 0.92, 0.85]);
  for (let round = 0; round < 5; round++) {
    for (let i = 0; i < 8; i++) s.drove(0.3); // two and a half seconds of standstill
    for (let i = 0; i < 400; i++) s.drove(1 / 60);
    assert.equal(s.goal, 60);
  }
});

test('three.js still lets one pass press its light together, and materials with an output of their own too', () => {
  // src/render/even.js: without this hook lamps would be lifted that were never pressed, and the picture would burn out
  const setup = String(THREE.NodeMaterial.prototype.setup);
  assert.match(setup, /context\.getOutput/);
  assert.ok(setup.indexOf('isCustomOutput') < setup.indexOf('context.getOutput'), 'also for the paint of the cars');
  assert.match(String(THREE.PassNode.prototype.updateBefore), /renderer\.contextNode = /);
  assert.match(String(THREE.PassNode.prototype.compileAsync), /renderer\.contextNode = /);
});

test('whatever adds light to the picture does it through adds()', () => {
  const own = new Set(['even.js', 'streaks.js' /* a picture of its own, in plain light */]),
    dir = new URL('../src/', import.meta.url),
    wrong = fs
      .readdirSync(dir, { recursive: true })
      .filter((f) => f.endsWith('.js') && !own.has(path.basename(f)))
      .filter((f) => fs.readFileSync(new URL(f, dir), 'utf8').includes('AdditiveBlending'));
  assert.deepEqual(wrong, []);
});
