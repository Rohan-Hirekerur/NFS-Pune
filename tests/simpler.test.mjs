// The simpler versions of the cars: far fewer triangles, on the same corners, and nobody sees two cars at once
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';

globalThis.self ??= globalThis;
globalThis.onmessage = null;
await import('../src/vehicle/simpler-worker.js');
const work = globalThis.onmessage;
// the worker, without a thread of its own
globalThis.Worker = class {
  postMessage(data) {
    globalThis.postMessage = (out) => this.onmessage({ data: out });
    work({ data }).catch((e) => this.onerror(e));
  }
  terminate() {}
};
const { simpler, enough, OFF } = await import('../src/vehicle/simpler.js');
const { REFLECTED } = await import('../src/render/reflection.js');

const car = () => {
  const root = new THREE.Group(),
    add = (g, layer) => {
      const n = g.attributes.position.count;
      g.setAttribute('tone', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.2), 3));
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial());
      m.name = 'car rest';
      m.layers.set(layer);
      root.add(m);
      return m;
    };
  return {
    root,
    shell: add(new THREE.SphereGeometry(0.4, 96, 64), 0),
    small: add(new THREE.BoxGeometry(1, 1, 1), 0),
    dark: add(new THREE.SphereGeometry(0.4, 96, 64), 1),
  };
};
const seen = (c, layer) => c.root.children.filter((o) => o.visible && o.layers.mask & (1 << layer));

test('a round part gets two simpler versions on its own corners', async () => {
  const c = car();
  await simpler(c);
  const [plain, mirror] = c.root.children.slice(3),
    full = c.shell.geometry.index.count;
  assert.equal(c.root.children.length, 5, 'small parts and what the mirror never sees stay as they are');
  assert.ok(plain.geometry.index.count < full * 0.6 && mirror.geometry.index.count < plain.geometry.index.count);
  for (const m of [plain, mirror]) {
    assert.equal(m.geometry.attributes.position, c.shell.geometry.attributes.position);
    const p = m.geometry.attributes.position,
      ix = m.geometry.index.array,
      mid = new THREE.Vector3(),
      v = new THREE.Vector3();
    let off = 0;
    for (let i = 0; i < ix.length; i += 3) {
      mid.set(0, 0, 0);
      for (let k = 0; k < 3; k++) mid.addScaledVector(v.fromBufferAttribute(p, ix[i + k]), 1 / 3);
      off = Math.max(off, 0.4 - mid.length());
    }
    assert.ok(off < 0.02, `${off} m into the ball`);
  }
});
test('the eye sees one of the two cars, the mirror always the coarse one', async () => {
  const c = car();
  await simpler(c);
  for (const on of [true, false, true]) {
    c.plain(on);
    assert.equal(c.isPlain(), on);
    assert.equal(seen(c, 1).filter((o) => o.geometry.index.count > 4500 || /simpler/.test(o.name)).length, 2); // the shell once, and the dark part
    assert.equal(seen(c, 1).includes(c.shell), !on);
    assert.deepEqual(
      seen(c, REFLECTED).map((o) => /simpler/.test(o.name)),
      [true],
    );
    assert.deepEqual(seen(c, 0), [c.small]);
  }
});
test('the simpler car is only for screens that cannot show the difference', () => {
  assert.ok(enough(0.0057, false), 'the tablet at 1264 x 790, seen from where the camera drives');
  assert.ok(!enough(0.0025, false), 'a large screen in 4K');
  const edge = OFF * 1.9;
  assert.ok(enough(edge, true) && !enough(edge, false), 'no going to and fro');
});
