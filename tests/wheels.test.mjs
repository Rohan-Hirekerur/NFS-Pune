// All cars, from the models themselves: wheels straight ahead when nobody steers, round about the axle they roll on and down on the road, calipers where they are bolted on.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

globalThis.self ??= globalThis;
const { straighten, bolted, measure } = await import('../src/vehicle/car.js');

// The wheels of a .glb with the points of their parts, in the space of the model
function wheelsOf(id) {
  const b = fs.readFileSync(new URL(`../public/car/${id}.glb`, import.meta.url)),
    n = b.readUInt32LE(12),
    j = JSON.parse(b.subarray(20, 20 + n)),
    bin = b.subarray(28 + n),
    points = (a) => {
      const c = j.accessors[a],
        v = j.bufferViews[c.bufferView],
        o = (v.byteOffset ?? 0) + (c.byteOffset ?? 0),
        step = v.byteStride ?? 12;
      return Array.from(
        { length: c.count },
        (_, i) => new THREE.Vector3(...[0, 4, 8].map((k) => bin.readFloatLE(o + i * step + k))),
      );
    },
    wheels = [];
  const walk = (i, up, wheel) => {
    const q = j.nodes[i],
      own = q.matrix
        ? new THREE.Matrix4().fromArray(q.matrix)
        : new THREE.Matrix4().compose(
            new THREE.Vector3(...(q.translation ?? [0, 0, 0])),
            new THREE.Quaternion(...(q.rotation ?? [0, 0, 0, 1])),
            new THREE.Vector3(...(q.scale ?? [1, 1, 1])),
          ),
      matrixWorld = up.clone().multiply(own);
    if (/^Wheel(Front|Rear)[LR]$/.test(q.name ?? ''))
      wheels.push((wheel = { name: q.name, matrixWorld, tyre: [], pad: [], turning: [] }));
    for (const p of (wheel && q.mesh !== undefined && j.meshes[q.mesh].primitives) || []) {
      const m = j.materials[p.material]?.name ?? '',
        to = /^Tire/.test(m) ? wheel.tyre : /^Brake$/.test(m) ? wheel.pad : wheel.turning;
      to.push(...points(p.attributes.POSITION).map((v) => v.applyMatrix4(matrixWorld)));
    }
    for (const c of q.children ?? []) walk(c, matrixWorld, wheel);
  };
  for (const r of j.scenes[0].nodes) walk(r, new THREE.Matrix4(), null);
  return wheels;
}
const middle = (list) => new THREE.Box3().setFromPoints(list).getCenter(new THREE.Vector3());

for (const id of ['concept', 'retro', 'maval'])
  test(`${id}: every wheel points straight ahead and rolls about its own axle`, () => {
    const wheels = wheelsOf(id),
      front = middle(wheels.find((w) => w.name === 'WheelFrontL').tyre),
      // as in buildCar: the nose of the car along x
      toGame = new THREE.Matrix4().makeRotationY(Math.abs(front.z) > Math.abs(front.x) ? Math.PI / 2 : 0);
    assert.equal(wheels.length, 4);
    for (const w of wheels) {
      const hub = middle(w.tyre),
        turn = straighten(w, toGame).multiply(toGame),
        at = (list) => list.map((v) => v.clone().sub(hub).applyMatrix4(turn)),
        size = new THREE.Box3().setFromPoints(at(w.tyre)).getSize(new THREE.Vector3());
      // turned by 30 degrees, the tyre would be 0.8 m long and 0.6 m wide instead
      assert.ok(Math.abs(size.x - size.y) < 0.004, `${w.name} is as long as it is high: ${size.x}, ${size.y}`);
      assert.ok(size.z < 0.3, `${w.name} is ${size.z} m wide`);
      // rolling must not move any part of the tread sideways, so the widest circle stays in one plane
      const far = at(w.tyre).filter((v) => Math.hypot(v.x, v.y) > size.y / 2 - 0.004),
        low = Math.min(...far.map((v) => v.z)),
        lean = far.filter((v) => v.x > 0).reduce((a, v, _, l) => a + v.z / l.length, 0);
      assert.ok(far.length > 20 && low > -0.16 && Math.abs(lean) < 0.05, `${w.name} leans by ${lean}`);
      const pad = at(w.pad),
        fix = bolted(
          new THREE.BufferAttribute(new Float32Array(pad.flatMap((v) => v.toArray())), 3),
          /Front/.test(w.name),
        ),
        seat = pad.reduce((a, v) => a.add(v.clone().applyMatrix4(fix)), new THREE.Vector3()).divideScalar(pad.length);
      assert.ok(Math.abs(seat.y) < 0.002, `the caliper of ${w.name} sits level with the axle: ${seat.y}`);
      assert.ok(/Front/.test(w.name) ? seat.x < -0.08 : seat.x > 0.08, `the caliper of ${w.name}: ${seat.x}`);
      // the caliper stands still, so nothing that turns in front of it may reach back to it
      const out = Math.sign(hub.clone().applyMatrix4(toGame).z), // which side is the outside
        polar = (l) => at(l).map((v) => [Math.hypot(v.x, v.y), v.z * out]),
        held = polar(w.pad),
        lid = Math.max(...held.map((v) => v[1])),
        rim = Math.max(...held.map((v) => v[0])),
        over = polar(w.turning).filter(([r, z]) => r > 0.1 && r < rim && z > lid - 0.02);
      assert.ok(over.length > 100, `${w.name}: ${over.length} points of the spokes`);
      const gap = Math.min(...over.map((v) => v[1])) - lid;
      assert.ok(gap > 0.002, `${w.name}: the spokes pass the caliper at ${gap} m`);
    }
  });

for (const id of ['concept', 'retro', 'maval'])
  test(`${id}: stands on the road with all four wheels`, async () => {
    const b = fs.readFileSync(new URL(`../public/car/${id}.glb`, import.meta.url)),
      file = b.buffer.slice(b.byteOffset, b.byteOffset + b.length),
      { box, scale } = measure(id, await new GLTFLoader().parseAsync(file, ''));
    for (const w of wheelsOf(id)) {
      const gap = (Math.min(...w.tyre.map((v) => v.y)) - box.min.y) * scale;
      assert.ok(Math.abs(gap) < 0.01, `${w.name} hangs ${gap.toFixed(3)} m above the road`);
    }
  });
