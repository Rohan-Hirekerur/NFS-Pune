// How the game spends less per frame. Two of these reach into three.js, and a new version of it may change what they rely on.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.self ??= globalThis;
const { still } = await import('../src/render/still.js'),
  { packed, Packer } = await import('../src/render/pack.js'),
  { Steady } = await import('../src/render/steady.js'),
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
  const t = { version: 3, name: 'x' },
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
  assert.deepEqual(drive(3, 1 / 30), [0.78], 'two steps at once when far behind');
  assert.deepEqual(drive(3, 1 / 30), ['stuck']);
  drive(12, 1 / 60);
  assert.equal(s.rest(), null, 'not yet');
  drive(15, 1 / 60);
  assert.equal(s.rest(), 0.85);
  assert.equal(s.rest(), null, 'one step at a time');
  drive(3, 1 / 30);
  assert.equal(s.steps[s.at], 0.78);
  drive(27, 1 / 60);
  assert.equal(s.rest(), null, 'it came back too soon, so it waits longer');
  drive(27, 1 / 60);
  assert.equal(s.rest(), 0.85);
});

test('a computer that is far too slow gets its size at once, not step by step', () => {
  const s = new Steady([1, 0.92, 0.85, 0.78, 0.7, 0.62, 0.54, 0.46]);
  let to = null,
    t = 0;
  while (!to && t < 9) {
    to = s.drove(1 / 18);
    t += 1 / 18;
  }
  assert.equal(to, 0.54);
  assert.ok(t < 3.2);
});
