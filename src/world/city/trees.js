// The rain trees over FC Road and JM Road, and everything planted in between. A few shapes, each with a close-up and a distant version.
// Only the trees in view are drawn, picked again as the camera moves.
import * as THREE from 'three/webgpu';
import {
  texture,
  uv,
  vec2,
  vec3,
  float,
  mix,
  positionLocal,
  positionWorld,
  attribute,
  step,
  max,
  context,
} from 'three/tsl';
import { tex } from './materials.js';
import { noise2 } from '../noise.js';
import { GeoBuilder, rng } from '../geo.js';
import { LIGHT } from '../../quality.js';
import { still } from '../../render/still.js';
import { packed } from '../../render/pack.js';
const SHAPES = LIGHT ? 3 : 4,
  NEAR = LIGHT ? 42 : 62,
  FAR = 400,
  BUSH_NEAR = 34,
  BUSH_FAR = LIGHT ? 90 : 150;
function leafTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d'),
    r = rng(5);
  g.scale(2, 2);
  g.lineCap = 'round';
  // sprays of small paired leaflets with gaps between them, as rain trees have; each leaflet is pointed, with a pale rib
  for (let k = 0; k < 50; k++) {
    const a = r() * 6.28,
      d = Math.sqrt(r()) * 200,
      x = 256 + Math.cos(a) * d,
      y = 256 + Math.sin(a) * d,
      t = a + (r() - 0.5) * 2.2,
      s0 = 62 + r() * 95,
      bend = (r() - 0.5) * 0.09;
    g.strokeStyle = '#3a2f1c';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(x - Math.cos(t) * 46, y - Math.sin(t) * 46);
    g.lineTo(x + Math.cos(t) * 46, y + Math.sin(t) * 46);
    g.stroke();
    for (let i = -7; i <= 7; i++)
      for (const sd of [-1, 1]) {
        const s = s0 + r() * 40,
          L = (17 - Math.abs(i) * 0.7) * (0.85 + r() * 0.3),
          W = L * 0.24;
        g.save();
        g.translate(x + Math.cos(t) * i * 6.4, y + Math.sin(t) * i * 6.4);
        g.rotate(t + sd * (1.0 + r() * 0.35) + bend * i);
        g.fillStyle = `rgb(${s * (0.6 + r() * 0.14)},${s},${s * 0.33})`;
        g.beginPath();
        g.moveTo(1, 0);
        g.quadraticCurveTo(L * 0.45, -W * 1.7, L, 0);
        g.quadraticCurveTo(L * 0.45, W * 1.7, 1, 0);
        g.fill();
        g.strokeStyle = `rgba(${s * 0.95},${s * 1.25},${s * 0.55},.55)`;
        g.lineWidth = 0.5;
        g.beginPath();
        g.moveTo(1, 0);
        g.lineTo(L * 0.9, 0);
        g.stroke();
        g.restore();
      }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return packed(t, 'alpha');
}
const UV = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];
function makeTree(seed) {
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
// garden shrubs that spill over compound walls; one version is a bougainvillea in flower
function makeBush(seed, flower) {
  const r = rng(seed),
    near = new GeoBuilder({ shade: 1 }),
    far = new GeoBuilder({ shade: 1 });
  const card = (g, s, k) => {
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
      { shade: (flower && r() < 0.62 ? 2 : 0) + 0.45 + r() * 0.5 * (1 + n[1]) },
      [n[0], n[1] + 0.5, n[2]],
    );
  };
  for (let i = 0; i < 30; i++) card(near, 0.36 + r() * 0.2, i);
  for (let i = 0; i < 9; i++) card(far, 0.62 + r() * 0.2, i);
  return { near: near.build(), far: far.build() };
}
export class CityTrees {
  constructor(scene, most = LIGHT ? 26 : 40, mostFar = 130) {
    const wm = new THREE.MeshLambertNodeMaterial(),
      y = positionLocal.y,
      bark = texture(tex('bark_diff', 1), uv().mul(vec2(2, 0.9))).rgb.mul(vec3(0.5, 0.46, 0.44));
    wm.colorNode = mix(
      mix(bark, vec3(0.62, 0.6, 0.55), step(y, 1.25)),
      vec3(0.42, 0.1, 0.05),
      step(y, 1.0).mul(step(0.72, y)),
    ); // trunks along Pune's roads are painted white with a red band
    const lm = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide, alphaTest: 0.36 }),
      lt = texture(leafTexture()),
      shade = attribute('shade', 'float'),
      wood = step(shade, 0),
      petal = step(1.7, shade),
      hue = noise2(positionWorld.xz.mul(0.045));
    lm.colorNode = mix(
      mix(lt.rgb.mul(shade), vec3(0.62, 0.05, 0.27).mul(lt.g.mul(1.5).add(0.25)).mul(shade.sub(2)).mul(1.6), petal).mul(
        mix(vec3(0.42, 0.5, 0.5), vec3(0.62, 0.52, 0.36), hue.mul(0.5).add(0.5)),
      ),
      vec3(0.075, 0.062, 0.052),
      wood,
    );
    lm.opacityNode = max(lt.a, wood);
    // Leaves overlap many times over, and lighting every layer cost more than all the buildings. So first only their outline goes into the depth buffer, and then the lamps light just the leaf that is seen.
    const cut = new THREE.MeshBasicNodeMaterial({
      side: THREE.DoubleSide,
      alphaTest: lm.alphaTest,
      colorWrite: false,
      fog: false,
    });
    cut.name = 'leaf outline';
    cut.opacityNode = lm.opacityNode;
    cut.alphaToCoverage = true;
    cut.contextNode = lm.contextNode = context({ invariant: true });
    /* both steps must find the very same position */ lm.opacityNode = null;
    lm.alphaTest = 0;
    lm.depthWrite = false;
    lm.depthFunc = THREE.EqualDepth;
    for (const m of [wm, lm, cut]) still(m);
    this.squares = new Map(); // square of the city -> its trees and bushes, and where they are
    this.sets = [];
    const mesh = (g, m, n, name) => {
      const o = new THREE.InstancedMesh(g, m, n);
      o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      o.frustumCulled = false;
      o.count = 0;
      o.name = name;
      o.layers.set(1);
      scene.add(o);
      if (m === lm) {
        const c = new THREE.InstancedMesh(g, cut, 0);
        c.instanceMatrix = o.instanceMatrix;
        c.frustumCulled = false;
        c.layers.set(1);
        c.name = `${name}, outline`;
        c.renderOrder = 0.4;
        o.renderOrder = 0.5;
        o.outline = c;
        scene.add(c);
      }
      return o;
    };
    for (let i = 0; i < SHAPES; i++) {
      const t = makeTree(i * 13 + 21),
        a = mesh(t.wood, wm, most, 'trunks'),
        b = mesh(t.leaf, lm, most, 'leaves'),
        f = mesh(t.far, lm, mostFar, 'far trees');
      b.instanceMatrix = a.instanceMatrix;
      if (b.outline) b.outline.instanceMatrix = a.instanceMatrix;
      this.sets.push({ near: [a, b], far: [f] });
    }
    this.bushes = [31, 47].map((s, i) => {
      const b = makeBush(s, i === 1);
      return { near: [mesh(b.near, lm, 60, 'bushes')], far: [mesh(b.far, lm, 160, 'far bushes')] };
    });
    this.tris = this.sets.map(({ near, far }) => [...near, ...far].map((o) => o.geometry.index.count / 3));
    this.F = new THREE.Frustum();
    this.M = new THREE.Matrix4();
    this.S = new THREE.Sphere(new THREE.Vector3(), 11);
    this.at = [1e9, 0, 0, 0, 0];
    this.dirty = true;
  }
  drop(key) {
    if (this.squares.delete(key)) this.dirty = true;
  }
  add(list, key) {
    if (!list.length) return;
    const Q = new THREE.Quaternion(),
      up = new THREE.Vector3(0, 1, 0),
      tall = [],
      low = [],
      mid = (k) => (Math.min(...list.map((t) => t[k])) + Math.max(...list.map((t) => t[k]))) / 2,
      x0 = mid(0),
      z0 = mid(2);
    this.squares.set(key, {
      tall,
      low,
      x: x0,
      z: z0,
      r: Math.max(...list.map((t) => Math.hypot(t[0] - x0, t[2] - z0))),
    });
    for (const [x, y, z, v, size, sort] of list) {
      if (size) {
        low.push({
          x,
          y,
          z,
          shape: sort - 1,
          m: new THREE.Matrix4().compose(
            new THREE.Vector3(x, y, z),
            Q.setFromAxisAngle(up, v * 43),
            new THREE.Vector3(size, size * (0.8 + v * 0.5), size),
          ).elements,
        });
        continue;
      }
      const k = Math.floor(v * 997) % 997,
        s = 0.8 + ((k * 7) % 100) / 250;
      tall.push({
        x,
        y,
        z,
        shape: k % SHAPES,
        m: new THREE.Matrix4().compose(
          new THREE.Vector3(x, y, z),
          Q.setFromAxisAngle(up, v * 43),
          new THREE.Vector3(s, s * (0.9 + ((k * 3) % 20) / 100), s),
        ).elements,
      });
    }
    this.dirty = true;
  }
  update(camera) {
    const p = camera.position,
      e = camera.matrixWorld.elements,
      A = this.at;
    if (
      !this.dirty &&
      Math.abs(p.x - A[0]) + Math.abs(p.y - A[1]) + Math.abs(p.z - A[2]) < 1.5 &&
      e[8] * A[3] + e[10] * A[4] > 0.9994
    )
      return;
    this.at = [p.x, p.y, p.z, e[8], e[10]];
    this.dirty = false;
    this.M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.F.setFromProjectionMatrix(this.M, camera.coordinateSystem);
    const all = [...this.sets, ...this.bushes];
    for (const s of all) s.near[0].count = s.far[0].count = 0;
    const put = (o, m) => {
      if (o.count < o.instanceMatrix.count) o.instanceMatrix.array.set(m, o.count++ * 16);
    };
    // nearest squares first, so that a full list drops the farthest trees
    const near = [...this.squares.values()];
    for (const s of near) s.d = Math.hypot(s.x - p.x, s.z - p.z) - s.r;
    near.sort((a, b) => a.d - b.d);
    for (const q of near) {
      if (q.d > FAR) break;
      for (const t of q.tall) {
        const d = Math.hypot(t.x - p.x, t.z - p.z);
        if (d > FAR) continue;
        this.S.center.set(t.x, t.y + 7, t.z);
        if (d > 12 && !this.F.intersectsSphere(this.S)) continue;
        const s = this.sets[t.shape];
        put(d < NEAR ? s.near[0] : s.far[0], t.m);
      }
    }
    this.S.radius = 1.6;
    for (const q of near) {
      if (q.d > BUSH_FAR) break;
      for (const t of q.low) {
        const dx = t.x - p.x,
          dz = t.z - p.z,
          d = dx * dx + dz * dz;
        if (d > BUSH_FAR * BUSH_FAR) continue;
        this.S.center.set(t.x, t.y + 0.8, t.z);
        if (!this.F.intersectsSphere(this.S)) continue;
        const s = this.bushes[t.shape];
        put(d < BUSH_NEAR * BUSH_NEAR ? s.near[0] : s.far[0], t.m);
      }
    }
    this.S.radius = 11;
    for (const s of all) {
      if (s.near[1]) s.near[1].count = s.near[0].count;
      for (const o of [s.near[0], s.far[0]]) {
        o.instanceMatrix.clearUpdateRanges();
        o.instanceMatrix.addUpdateRange(0, o.count * 16);
        o.instanceMatrix.needsUpdate = o.count > 0;
      }
      for (const o of [...s.near, ...s.far]) {
        o.visible = o.count > 0;
        if (o.outline) {
          o.outline.count = o.count;
          o.outline.visible = o.visible;
        }
      }
    }
  }
}
