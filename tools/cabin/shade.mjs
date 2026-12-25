// The shade inside the car, worked out ahead for every corner: how much of the windscreen, of the windows on the left and right, of the dials and of the screen it sees, and how open it is.
// While driving, src/vehicle/cabin.js only multiplies these with what shines outside. The arms are baked as they hold the wheel.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { Vector3 } from 'three';
import { Driver } from '../../src/vehicle/driver.js';
import { Rays } from './kit.mjs';
const N = 72, // rays for a corner
  HANDS = 4, // so many workers at the same time
  CLOSE = 0.3; // what is nearer than that makes a corner dark, metres
const inside = (poly, x, y) => {
  let o = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = poly[i],
      [c, d] = poly[j];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) o = !o;
  }
  return o;
};
// Returns seven numbers for each corner: windscreen, left, right, open, dials, screen, all 0 to 1 but the last two, which are scaled in cabin.js
export async function shade(K, rig, car) {
  const n = K.P.length / 3,
    drv = new Driver(rig),
    P = new Float64Array(n * 3),
    D = new Float64Array(n * 3),
    p = new Vector3(),
    q = new Vector3();
  for (let i = 0; i < n; i++) {
    const s = new Vector3(),
      t = new Vector3();
    for (let k = 0; k < 4; k++) {
      const w = K.W[i * 4 + k];
      if (!w) continue;
      const m = drv.skin[K.J[i * 4 + k]];
      s.addScaledVector(p.fromArray(K.P, i * 3).applyMatrix4(m), w);
      t.addScaledVector(q.fromArray(K.N, i * 3).transformDirection(m), w);
    }
    s.toArray(P, i * 3);
    t.normalize().toArray(D, i * 3);
  }
  const out = new Float32Array(n * 6),
    y = Array.from({ length: 41 }, (_, i) => i * 0.05), // how far the panes are from the middle at every height, because a function cannot be sent
    { front, windows, glass } = car.glass,
    data = { P, D, I: K.I, n, eye: car.eye, cluster: car.cluster, screen: car.screen, front, windows, panes: y.map((q) => glass(q)) }; // prettier-ignore
  await Promise.all(
    Array.from({ length: HANDS }, (_, part) => new Promise((done, fail) => {
      const w = new Worker(new URL(import.meta.url), { workerData: { ...data, part } });
      w.on('error', fail);
      w.on('message', (mine) => {
        for (let i = part, k = 0; i < n; i += HANDS, k += 6) for (let q = 0; q < 6; q++) out[i * 6 + q] = mine[k + q];
        done();
      });
    })), // prettier-ignore
  );
  return out;
}
function work({ P, D, I, n, eye, cluster, screen, front, windows, panes, part }) {
  const glass = (y) => {
      const f = Math.max(0, Math.min(39.999, y / 0.05)),
        i = Math.floor(f);
      return panes[i] + (panes[i + 1] - panes[i]) * (f - i);
    },
    rays = new Rays(P, I),
    out = new Float32Array(Math.ceil((n - part) / HANDS) * 6), // front: x and y of the windscreen below and above, and half its width there
    [x0, y0, z0] = front[0],
    [x1, y1, z1] = front[1],
    fx = y1 - y0,
    fy = -(x1 - x0),
    // which window a ray leaves through: 0 the windscreen, 1 left, 2 right, -1 none
    leaves = (o, d) => {
      const side = d.z ? (Math.sign(d.z) * glass(o.y) - o.z) / d.z : 1e9,
        den = d.x * fx + d.y * fy,
        ahead = den > 1e-6 ? ((x0 - o.x) * fx + (y0 - o.y) * fy) / den : 1e9;
      if (ahead < 0) return -1;
      if (ahead < 1e8) {
        const y = o.y + d.y * ahead,
          t = (y - y0) / (y1 - y0);
        if (t >= 0 && t <= 1 && Math.abs(o.z + d.z * ahead) < z0 + (z1 - z0) * t) return 0;
      }
      if (side < 0 || side > 1e8) return -1;
      return windows.some((w) => inside(w, o.x + d.x * side, o.y + d.y * side)) ? (d.z < 0 ? 1 : 2) : -1;
    };
  // directions over a half sphere, close to the normal more often: their mean is the light that arrives
  const rose = Array.from({ length: N }, (_, i) => {
      const r = Math.sqrt((i + 0.5) / N),
        a = i * 2.399963;
      return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)];
    }),
    x = new Vector3(),
    y = new Vector3(),
    z = new Vector3(),
    o = new Vector3(),
    d = new Vector3(),
    done = new Map();
  const lights = [
    [cluster, 4],
    [screen, 5],
  ].map(([at, k]) => {
    // prettier-ignore
    const c = new Vector3(...at),
      to = new Vector3(...eye).sub(c).normalize();
    return { k, to, spots: [-0.07, 0, 0.07].map((w) => c.clone().addScaledVector(new Vector3(0, 0, 1), w).addScaledVector(to, 0.012)) }; // prettier-ignore
  });
  for (let i = part, at = 0; i < n; i += HANDS, at += 6) {
    z.fromArray(D, i * 3);
    o.fromArray(P, i * 3).addScaledVector(z, 0.0012);
    // what is outside, a mirror, stands in the open
    if (Math.abs(o.z) > glass(o.y) + 0.02) {
      const s = 0.45 + 0.35 * z.z * Math.sign(o.z);
      out.set([0.25 + 0.25 * z.x, o.z < 0 ? s : 0, o.z > 0 ? s : 0, 0.8, 0, 0], at);
      continue;
    }
    // corners that share a place and a direction share the shade
    const key = [...o.toArray().map((q) => Math.round(q * 2e3)), ...z.toArray().map((q) => Math.round(q * 8))].join();
    if (done.has(key)) {
      const from = done.get(key);
      out.copyWithin(at, from, from + 6);
      continue;
    }
    done.set(key, at);
    x.set(Math.abs(z.y) < 0.9 ? 0 : 1, Math.abs(z.y) < 0.9 ? 1 : 0, 0).cross(z).normalize(); // prettier-ignore
    y.copy(z).cross(x);
    const turn = (i * 0.618) % 1;
    let open = 0;
    for (const [a, b, c] of rose) {
      const s = Math.sin(turn * 6.283),
        t = Math.cos(turn * 6.283);
      d.set(0, 0, 0).addScaledVector(x, a * t - b * s).addScaledVector(y, a * s + b * t).addScaledVector(z, c); // prettier-ignore
      const h = rays.hit(o.x, o.y, o.z, d.x, d.y, d.z);
      open += Math.min(1, h / CLOSE);
      if (h < Infinity) continue;
      const w = leaves(o, d);
      if (w >= 0) out[at + w] += 1 / N;
    }
    out[at + 3] = open / N;
    for (const { k, to, spots } of lights)
      for (const s of spots) {
        d.copy(s).sub(o);
        const l = d.length();
        d.divideScalar(l);
        const a = Math.max(0, d.dot(z)) * Math.max(0, -d.dot(to));
        if (a > 0 && l > 0.01 && rays.hit(o.x, o.y, o.z, d.x, d.y, d.z, l - 0.02) === Infinity) out[at + k] += a / (3 * Math.max(l * l, 0.004)); // prettier-ignore
      }
  }
  return out;
}
if (!isMainThread) parentPort.postMessage(work(workerData));
