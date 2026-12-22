// The two places where the game reaches into three.js to spend less per frame. A new version of three.js may change what they rely on.
import test from 'node:test'; import assert from 'node:assert/strict';
globalThis.self ??= globalThis; const { still } = await import('../src/render/still.js'), { packed, Packer } = await import('../src/render/pack.js'), THREE = await import('three/webgpu');

const FULL = 2, target = {}, renderer = { getMRT: () => null, getRenderTarget: () => null, getOutputRenderTarget: () => null, getCanvasTarget: () => target };
const drawn = (observer, picture) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicNodeMaterial()); mesh.static = true; return { object: mesh, material: mesh.material, geometry: mesh.geometry, bundle: null, context: {}, scene: new THREE.Scene(), lightsNode: { getBuiltinLights: () => [] }, getBindings: () => [{ bindings: [{ isSampledTexture: true, texture: picture }] }], getVertexBuffers: () => [], getIndex: () => null, renderer, _geometries: { attributes: { has: () => true, disposeVersion: 0 } }, observer }; };

test('things that never change are prepared once, and again only when a picture changes', () => {
  const m = still(new THREE.MeshBasicNodeMaterial()); m.colorNode = null; const o = m.setupObserver({ material: m, object: new THREE.Mesh(), context: {}, renderer }), picture = new THREE.Texture(), things = [1, 2, 3].map(() => drawn(o, picture)); let id = 0;
  const frame = () => { id++; return things.map((t) => o.needsRefresh(t, { renderId: id, renderer })); };
  frame(); frame(); const calm = frame(); assert.equal(calm[0], FULL, 'the first one brings what all share up to date'); assert.deepEqual(calm.slice(1), [0, 0]);
  picture.version++; assert.deepEqual(frame(), [FULL, FULL, FULL]); assert.deepEqual(frame().slice(1), [0, 0]);
});

const chip = (features, fault = null) => { const log = [], any = () => ({ destroy: () => log.push('destroyed'), getBindGroupLayout: () => ({}), createView: () => ({}), finish: () => ({}), beginComputePass: () => ({ setPipeline() {}, setBindGroup() {}, dispatchWorkgroups() {}, end() {} }), copyBufferToTexture() {} }); return { log, features: new Set(features), createComputePipeline: any, createShaderModule: any, createBuffer: any, createBindGroup: any, createCommandEncoder: any, createTexture: (o) => ({ ...any(), ...o, packed: true }), queue: { writeBuffer() {}, submit() {} }, pushErrorScope() {}, popErrorScope: async () => fault }; };
async function pack(features, kind, fault) { globalThis.GPUTextureUsage ??= {}; globalThis.GPUBufferUsage ??= {}; const t = { version: 3, name: 'x' }, old = { width: 64, height: 32, depthOrArrayLayers: 1, mipLevelCount: 7, format: 'rgba8unorm-srgb', createView: () => ({}), destroy() { this.gone = true; } }, data = { texture: old, 'view-64-32-7-0': {} }, own = { initialized: true, version: 3, generation: 3 }, dev = chip(features, fault); packed(t, kind); const p = new Packer({ backend: { device: dev, get: () => data }, _textures: { get: () => own } }); await p.step(); return { t, old, data, own, p }; }

test('a packed picture takes the place of the old one, and is bound afresh', async () => {
  const { t, old, data, own } = await pack(['texture-compression-astc'], 'colour'); assert.equal(data.texture.format, 'astc-4x4-unorm-srgb'); assert.ok(old.gone); assert.equal(data['view-64-32-7-0'], undefined); assert.equal(t.version, 4); assert.equal(own.version, 4); assert.equal(own.generation, 4);
  assert.equal((await pack(['texture-compression-bc'], 'alpha')).data.texture.format, 'bc7-rgba-unorm-srgb');
});
test('pictures stay as they are where the chip cannot pack them', async () => {
  for (const [f, k, fault] of [[[], 'colour'], [['texture-compression-astc'], 'alpha'], [['texture-compression-astc'], 'colour', { message: 'no' }]]) { const { t, old, data } = await pack(f, k, fault); assert.equal(data.texture, old); assert.ok(!old.gone); assert.equal(t.version, 3); }
});
