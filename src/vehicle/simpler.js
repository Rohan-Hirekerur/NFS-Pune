// A car model has far more triangles than its picture has dots: nine for each dot on a tablet, and sixty in the mirror under the road (docs/history.md). So two simpler
// versions of it are worked out when it is loaded: one for the street, in which no corner is off by more than half a dot, and a coarse one that only the mirror sees.
// The full model stays for the garage, for the driver's seat, and for every screen that is fine enough to show the difference.
import * as THREE from 'three/webgpu';
import { REFLECTED } from '../render/reflection.js';
export const OFF = 0.0025, // metres that a corner may be off in the simpler car
  BLUR = 0.008; // and in the mirror
const SMALL = 1500; // triangles below which a part stays as it is
// Whether the simpler car will do. dot: how many metres one dot of the screen covers at the car. was: whether it is the simpler one now, so that it does not go to and fro
export const enough = (dot, was) => dot > OFF * (was ? 1.75 : 2);
// What a corner has besides its place, one after the other, and how much each of it counts beside a metre of distance. With normals at 0.5 the glint on a rim became smaller
function traitsOf(g) {
  const { normal, tone, rm } = g.attributes,
    n = normal.count,
    list = [[normal, 1], [tone, 1], [rm, 0.7]].filter(([a]) => a), // prettier-ignore
    wide = list.length * 3,
    traits = new Float32Array(n * wide);
  list.forEach(([a], k) => {
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) traits[i * wide + k * 3 + c] = a.array[i * 3 + c];
  });
  return { traits, wide, weights: (coarse) => list.flatMap(([a, w]) => Array(3).fill(a === normal ? w * coarse : w)) };
}
// Until it is done, or when there is no worker, the car is drawn as before
export async function simpler(car) {
  const parts = [];
  car.root.traverse((o) => {
    if (o.isMesh && o.layers.mask & 1 && o.geometry.index.count > SMALL * 3) parts.push(o);
  });
  const w = new Worker(new URL('./simpler-worker.js', import.meta.url), { type: 'module' });
  let got;
  try {
    got = await new Promise((yes, no) => {
      w.onmessage = ({ data }) => yes(data);
      w.onerror = (e) => no(new Error(e.message || 'the simpler car'));
      w.postMessage(
        parts.map(({ geometry: g }) => {
          const { traits, wide, weights } = traitsOf(g);
          return {
            position: g.attributes.position.array,
            traits,
            wide,
            index: Uint32Array.from(g.index.array),
            versions: [
              { error: OFF, weights: weights(1) },
              { error: BLUR, weights: weights(0.1) },
            ],
          };
        }),
      );
    });
  } finally {
    w.terminate();
  }
  const version = (o, index, layer) => {
    const g = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(o.geometry.attributes)) g.setAttribute(k, a);
    g.setIndex(new THREE.BufferAttribute(index, 1));
    const m = new THREE.Mesh(g, o.material);
    m.name = `${o.name}, simpler`;
    m.layers.set(layer);
    o.parent.add(m);
    return m;
  };
  const full = parts,
    plain = parts.map((o, k) => version(o, got[k][0], 1));
  parts.forEach((o, k) => {
    version(o, got[k][1], REFLECTED);
    o.layers.set(1); // the mirror has its own now
  });
  let now = null;
  // which one is seen
  car.plain = (on) => {
    if (on === now) return;
    now = on;
    for (const o of full) o.visible = !on;
    for (const o of plain) o.visible = on;
  };
  car.plain(false);
  car.isPlain = () => now;
}
