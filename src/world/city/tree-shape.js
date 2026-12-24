// The shapes of the rain trees, and how each one stands. The game draws them (trees.js); the tools use them to keep crowns out of flyovers (tools/area/trees.mjs).
import * as THREE from 'three/webgpu';
import { GeoBuilder, rng } from '../geo.js';
export const UV = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];
export function makeTree(seed, LIGHT = false) {
  const r = rng(seed),
    wood = new GeoBuilder(),
    leaf = new GeoBuilder({ shade: 1 }),
    far = new GeoBuilder({ shade: 1 }),
    tips = [];
  const grow = (p, d, len, rad, depth) => {
    const pts = [[...p.toArray(), rad]],
      q = p.clone(),
      v = d.clone(),
      n = depth < 2 ? 4 : 3;
    for (let i = 1; i <= n; i++) {
      v.x += (r() - 0.5) * 0.34;
      v.z += (r() - 0.5) * 0.34;
      v.y += depth === 0 ? 0.12 : depth < 3 ? (0.32 - v.y) * 0.22 : (0.1 - v.y) * 0.3;
      v.normalize();
      q.addScaledVector(v, len / n);
      pts.push([...q.toArray(), rad * (1 - 0.42 * (i / n))]);
    }
    if (depth < 4 || !LIGHT) wood.tube(pts, depth < 2 ? 8 : depth < 3 ? 5 : 3);
    if (depth < 3)
      far.tube(
        pts.filter((_, i) => i % 2 === 0 || i === n),
        depth ? 3 : 5,
        { shade: -1 },
      );
    if (depth >= 5) {
      tips.push(q.clone());
      return;
    }
    if (depth >= 4) tips.push(q.clone());
    const k = depth === 0 ? 4 : r() < 0.45 ? 3 : 2,
      a0 = r() * 6.28;
    for (let i = 0; i < k; i++) {
      const a = a0 + (i / k) * 6.28 + (r() - 0.5) * 0.7,
        sp = depth === 0 ? 0.95 : 0.62 + r() * 0.3,
        side = new THREE.Vector3(Math.cos(a), depth === 0 ? 0.62 : depth === 1 ? 0.3 : 0.1, Math.sin(a));
      grow(
        q,
        v
          .clone()
          .lerp(side, sp * 0.72)
          .normalize(),
        len * (depth === 0 ? 0.92 : 0.7 + r() * 0.14),
        rad * 0.56,
        depth + 1,
      );
    }
  };
  const lean = r() * 0.22 + 0.08;
  grow(
    new THREE.Vector3(0, -0.3, 0),
    new THREE.Vector3(lean, 1, (r() - 0.5) * 0.25).normalize(),
    4.9 + r() * 0.9,
    0.44 + r() * 0.14,
    0,
  );
  const spray = (g, t, s, wide) => {
    const c = t.clone().add(new THREE.Vector3((r() - 0.5) * wide, (r() - 0.35) * 1.2, (r() - 0.5) * wide)),
      u = new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.5, r() - 0.5).normalize(),
      n = new THREE.Vector3((r() - 0.5) * 1.3, r() < 0.6 ? -1 : 1, (r() - 0.5) * 1.3).normalize(),
      w = n.clone().cross(u).normalize();
    u.crossVectors(w, n);
    const P = (a, b) => [c.x + (u.x * a + w.x * b) * s, c.y + (u.y * a + w.y * b) * s, c.z + (u.z * a + w.z * b) * s];
    g.quad(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), UV, { shade: 0.55 + r() * 0.6 }, n.toArray());
  };
  tips.forEach((t, i) => {
    for (let k = 0; k < (LIGHT ? 2 : 3); k++) spray(leaf, t, (1.15 + r() * 0.85) * (LIGHT ? 1.12 : 1), 2.5);
    if (i % 2 === 0) spray(far, t, 2.1 + r() * 0.9, 1.6);
  });
  return { wood: wood.build(), leaf: leaf.build(), far: far.build() };
}
// The tree that belongs to the number v (0 to 1) in the map: which shape, how far it is turned, how wide and how high it is
export const SEED = (shape) => shape * 13 + 21;
export function pose(v, shapes) {
  const k = Math.floor(v * 997) % 997,
    size = 0.8 + ((k * 7) % 100) / 250;
  return { shape: k % shapes, turn: v * 43, size, high: size * (0.9 + ((k * 3) % 20) / 100) };
}
