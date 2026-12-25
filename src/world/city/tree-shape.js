// The shapes of the trees and bushes. tools/build-trees.mjs works them out ahead and stores them for the game (tree-file.js); the tools use them to keep crowns
// out of flyovers (tools/area/trees.mjs) and to see what shades the lamps (tools/area/light.mjs). Which tree has which shape: species.js.
import * as THREE from 'three/webgpu';
import { GeoBuilder, rng } from '../geo.js';
export const UV = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];
// Remembers what it was made of, so that the file needs neither the triangles nor the uv: { tubes: [sides, rings] of each, then `quads` }
class Parts extends GeoBuilder {
  constructor(extra) {
    super(extra);
    this.tubes = [];
    this.quads = 0;
  }
  tube(pts, sides, ex) {
    if (this.quads) throw new Error('tubes come first');
    this.tubes.push([sides, pts.length]);
    return super.tube(pts, sides, ex);
  }
  quad(...a) {
    this.quads++;
    return super.quad(...a);
  }
  build() {
    return Object.assign(super.build(), { tubes: this.tubes, quads: this.quads });
  }
}
// How a tree grows. trunk, thick: length and radius of the trunk, each with how much it may have more. lean: at least and more. aim, pull: how steep the large
// and the small branches want to be, and how much they turn that way. limbs: how many leave the trunk, how much of its length they have (first) and how far
// they bend out (out). rise: how steep the first, second and later branches leave. spray: size of a bunch of leaves, how much more, how far from
// the twig, up and down, and how much it is tilted. bunches: at each twig
const RAIN = {
  trunk: [4.9, 0.9], thick: [0.44, 0.14], lean: [0.08, 0.22], aim: [0.32, 0.1], pull: [0.22, 0.3], limbs: 4, first: 0.92, out: 0.95, rise: [0.62, 0.3, 0.1],
  spray: [1.15, 0.85, 2.5, 1.2, 1.3], bunches: 3,
}; // prettier-ignore
export const SHAPES = [
  { name: 'rain, tall', seed: 21, ...RAIN },
  { name: 'rain, low', seed: 47, ...RAIN },
  // an old banyan: many stems grown into one, limbs that leave low, and roots that hang from them
  {
    name: 'banyan', seed: 5, trunk: [2.7, 0.5], thick: [0.62, 0.1], lean: [0.02, 0.1], aim: [0.42, 0.14], pull: [0.24, 0.3], limbs: 4, first: 1.5, out: 0.9, rise: [0.7, 0.34, 0.12],
    spray: [1.2, 0.8, 2.2, 1.6, 1.9], bunches: 3, roots: 34,
  },
  // a full round crown on a short trunk: neem, mango, peepal
  {
    name: 'round', seed: 13, trunk: [2.3, 0.4], thick: [0.29, 0.06], lean: [0.02, 0.14], aim: [0.9, 0.5], pull: [0.16, 0.24], limbs: 5, first: 1, out: 0.82, rise: [0.8, 0.5, 0.2],
    spray: [0.95, 0.6, 1.9, 1.7, 2.6], bunches: 3,
  },
  // a flat, thin umbrella on bare forked limbs: gulmohar, copper pod
  {
    name: 'flat', seed: 34, trunk: [2.6, 0.5], thick: [0.27, 0.06], lean: [0.1, 0.2], aim: [0.5, 0.04], pull: [0.26, 0.42], limbs: 4, first: 1.22, out: 0.8, rise: [0.95, 0.34, 0.05],
    spray: [1.05, 0.7, 2.1, 0.7, 0.8], bunches: 2,
  },
  { name: 'column', seed: 8, column: 10.6 },
]; // prettier-ignore
export function makeTree(shape) {
  const S = SHAPES[shape],
    r = rng(S.seed),
    tubes = [], // [points, sides, how fine]
    bunches = [[], [], []],
    far = new Parts({ shade: 1 }),
    tips = [],
    boughs = []; // where roots may hang
  const spray = (put, c, u, n, s, more) => {
    const w = n.clone().cross(u).normalize();
    u.crossVectors(w, n);
    const P = (a, b) => [c.x + (u.x * a + w.x * b) * s, c.y + (u.y * a + w.y * b) * s, c.z + (u.z * a + w.z * b) * s];
    put(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), UV, { shade: more }, n.toArray());
  };
  const near =
      (k) =>
      (...a) =>
        bunches[k].push(a),
    away = (...a) => far.quad(...a);
  if (S.column) {
    // Ashoka: long leaves hang down all around a straight stem, from near the ground to the tip
    const H = S.column,
      wide = (t) => 0.22 + 0.72 * Math.pow(1 - t, 0.6) * Math.min(1, 0.55 + t * 4),
      ring = (put, n, s, k0) => {
        for (let i = 0; i < n; i++) {
          const t = (i + r()) / n,
            a = i * 2.39996 + r() * 0.5,
            y = 1.7 + (H - 1.9) * t,
            R = wide(t) * (0.45 + r() * 0.4),
            q = 0.25 + r() * 0.35,
            out = new THREE.Vector3(Math.cos(a), q, Math.sin(a)).normalize(),
            c = new THREE.Vector3(Math.cos(a) * R, y - 0.2, Math.sin(a) * R),
            side = new THREE.Vector3(-Math.sin(a), (r() - 0.5) * 0.3, Math.cos(a));
          spray(k0 === undefined ? put : near((i + k0) % 3), c, side, out, s * (0.62 + 0.5 * (1 - t)) * (0.85 + r() * 0.3), 0.55 + r() * 0.6); // prettier-ignore
        }
      },
      stem = (n) => Array.from({ length: n }, (_, i) => [Math.sin(i * 1.7) * 0.05, -0.3 + ((H + 0.1) * i) / (n - 1), Math.cos(i * 2.3) * 0.05, 0.15 * (1 - (0.85 * i) / (n - 1))]); // prettier-ignore
    tubes.push([stem(6), 7, 0]);
    far.tube(stem(3), 4, { shade: -1 });
    ring(null, 240, 0.8, 0);
    ring(away, 46, 1.45);
  } else {
    const grow = (p, d, len, rad, depth) => {
      const pts = [[...p.toArray(), rad]],
        q = p.clone(),
        v = d.clone(),
        n = depth < 2 ? 4 : 3,
        big = depth < 3 ? 0 : 1;
      for (let i = 1; i <= n; i++) {
        v.x += (r() - 0.5) * 0.34;
        v.z += (r() - 0.5) * 0.34;
        v.y += depth === 0 ? 0.12 : (S.aim[big] - v.y) * S.pull[big];
        v.normalize();
        q.addScaledVector(v, len / n);
        pts.push([...q.toArray(), rad * (1 - 0.42 * (i / n))]);
      }
      tubes.push([pts, depth < 2 ? 8 : depth < 3 ? 5 : 3, depth]);
      if (depth > 0 && depth < 4) boughs.push(...pts.slice(1));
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
      const k = depth === 0 ? S.limbs : r() < 0.45 ? 3 : 2,
        a0 = r() * 6.28;
      for (let i = 0; i < k; i++) {
        const a = a0 + (i / k) * 6.28 + (r() - 0.5) * 0.7,
          sp = depth === 0 ? S.out : 0.62 + r() * 0.3,
          side = new THREE.Vector3(Math.cos(a), S.rise[Math.min(depth, 2)], Math.sin(a));
        grow(
          q,
          v
            .clone()
            .lerp(side, sp * 0.72)
            .normalize(),
          len * (depth === 0 ? S.first : 0.7 + r() * 0.14),
          rad * 0.56,
          depth + 1,
        );
      }
    };
    const lean = r() * S.lean[1] + S.lean[0];
    grow(
      new THREE.Vector3(0, -0.3, 0),
      new THREE.Vector3(lean, 1, (r() - 0.5) * 0.25).normalize(),
      S.trunk[0] + r() * S.trunk[1],
      S.thick[0] + r() * S.thick[1],
      0,
    );
    const [size, more, wide, deep, tilt] = S.spray,
      bunch = (put, t, s, w) => {
        const c = t.clone().add(new THREE.Vector3((r() - 0.5) * w, (r() - 0.35) * deep, (r() - 0.5) * w)),
          u = new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.5, r() - 0.5).normalize(),
          n = new THREE.Vector3((r() - 0.5) * tilt, r() < 0.6 ? -1 : 1, (r() - 0.5) * tilt).normalize();
        spray(put, c, u, n, s, 0.55 + r() * 0.6);
      };
    tips.forEach((t, i) => {
      for (let k = 0; k < S.bunches; k++) bunch(near(k), t, size + r() * more, wide);
      if (i % 2 === 0) bunch(away, t, (size * 2.1) / 1.15 + r() * more * 1.06, wide * 0.64);
    });
    if (S.roots) {
      const [, y0] = tubes[0][0].at(-1);
      // stems around the first one, which they have grown into
      for (let i = 0; i < 8; i++) {
        const a = i * 0.785 + r() * 0.5,
          R = 0.62 + r() * 0.24,
          thick = 0.13 + r() * 0.12,
          at = (y, k) => [Math.cos(a) * R * k, y, Math.sin(a) * R * k, thick * (y < 0 ? 1.5 : 1)];
        tubes.push([[at(-0.3, 1.15), at(0.5, 0.86), at(y0 * 0.55, 0.7), at(y0 * 1.05, 0.62)], 5, 1]);
      }
      // Hanging roots: low beside the trunk, and high above the road farther out
      for (let i = 0; i < S.roots; i++) {
        const [x, y, z] = boughs[Math.floor(r() * boughs.length)],
          out = Math.hypot(x, z),
          foot = out < 1.5 ? 1.5 : Math.max(4.6, y * (0.42 + r() * 0.3));
        if (y - foot < 0.8) continue;
        for (let k = 0; k < 2; k++) {
          const dx = (r() - 0.5) * 0.5,
            dz = (r() - 0.5) * 0.5,
            end = foot + r() * 0.9,
            thin = 0.016 + r() * 0.022;
          tubes.push([[[x, y, z, thin], [x + dx, (y + end) / 2, z + dz, thin], [x + dx * 1.1, end, z + dz * 1.1, thin * 0.5]], 3, k ? 4 : 2]); // prettier-ignore
        }
      }
    }
  }
  // the thick branches first, and one bunch at every twig before the second: light graphics take the beginning of both
  const wood = new Parts(),
    leaf = new Parts({ shade: 1 });
  for (const [pts, sides] of [...tubes.filter((t) => t[2] < 4), ...tubes.filter((t) => t[2] >= 4)])
    wood.tube(pts, sides);
  for (const b of bunches) for (const a of b) leaf.quad(...a);
  const light = {
    tubes: tubes.filter((t) => t[2] < 4).length,
    quads: S.bunches === 2 ? leaf.quads : bunches[0].length + bunches[1].length,
    grow: S.bunches === 2 ? 1 : 1.12, // times as large then
  };
  return { wood: wood.build(), leaf: leaf.build(), far: far.build(), light };
}
// Garden shrubs that spill over compound walls. Six in ten of the bunches are marked (shade over 2): they are bracts where the bush is a bougainvillea
export function makeBush() {
  const r = rng(47),
    near = new Parts({ shade: 1 }),
    far = new Parts({ shade: 1 });
  const card = (g, s) => {
    const a = r() * 6.28,
      e = r() * 1.4 - 0.25,
      R = 0.62 * (0.55 + r() * 0.45),
      n = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)],
      c = [n[0] * R, 0.85 + n[1] * R * 0.85, n[2] * R],
      t = r() * 6.28,
      N = new THREE.Vector3(...n),
      U = new THREE.Vector3(0, 1, 0).cross(N).normalize(),
      W = N.clone().cross(U),
      u = U.clone().multiplyScalar(Math.cos(t)).addScaledVector(W, Math.sin(t)),
      w = N.clone().cross(u),
      P = (x, y) => [c[0] + (u.x * x + w.x * y) * s, c[1] + (u.y * x + w.y * y) * s, c[2] + (u.z * x + w.z * y) * s];
    g.quad(
      P(-1, -1),
      P(1, -1),
      P(1, 1),
      P(-1, 1),
      UV,
      { shade: (r() < 0.62 ? 2 : 0) + 0.45 + r() * 0.5 * (1 + n[1]) },
      [n[0], n[1] + 0.5, n[2]],
    );
  };
  for (let i = 0; i < 30; i++) card(near, 0.36 + r() * 0.2);
  for (let i = 0; i < 9; i++) card(far, 0.62 + r() * 0.2);
  return { near: near.build(), far: far.build() };
}
