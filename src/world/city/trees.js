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
  positionGeometry,
  positionViewDirection,
  normalFlat,
  normalView,
  normalViewGeometry,
  normalWorld,
  diffuseColor,
  attribute,
  smoothstep,
  vertexStage,
  dot,
  sin,
  step,
  max,
  context,
} from 'three/tsl';
import { tex } from './materials.js';
import { noise2 } from '../noise.js';
import { GeoBuilder, rng } from '../geo.js';
import { UV, SEED, makeTree, pose } from './tree-shape.js';
import { LIGHT } from '../../quality.js';
import { still } from '../../render/still.js';
import { packed } from '../../render/pack.js';
const SHAPES = LIGHT ? 3 : 4,
  NEAR = LIGHT ? 42 : 62,
  FAR = 400,
  BUSH_NEAR = 34,
  BUSH_FAR = LIGHT ? 90 : 150;
// `?leaves=1` in the address: leaves and bark lit as at night, to compare with the old ones
const LEAVES = new URLSearchParams(globalThis.location?.search).get('leaves') === '1';
// Lamps cast no shadows, so how much light gets through the other leaves is worked out once for each shape: from every corner a few straight lines
// go out through the crown, and each spray on the way takes some light. What is left becomes one main direction, kept as the normal, and `gaps`:
// the light from all around on average, how much more comes from that direction, and the light from the sky.
// The leaves in `by` cast the shade, so the close and the distant version of a tree are equally bright.
const CUBE = 1.2, // metres
  RAYS = Array.from({ length: 26 }, (_, i) => {
    const y = 1 - (2 * i + 1) / 26,
      r = Math.sqrt(1 - y * y);
    return [Math.cos(i * 2.39996) * r, y, Math.sin(i * 2.39996) * r];
  });
function shadeCrown(g, by = g, cube = CUBE) {
  // 64 cubes along each side with the foot of the tree in the middle, which leaves room for the longest line
  const thick = new Float32Array(64 ** 3),
    key = (x, y, z) =>
      ((Math.floor(x / cube) + 32) << 12) | ((Math.floor(y / cube) + 32) << 6) | (Math.floor(z / cube) + 32),
    { position: P, shade: S } = by.attributes;
  for (let i = 0; i < P.count;) {
    if (S.getX(i) < 0) {
      i++;
      continue;
    }
    // a spray has four corners. About half of it is holes, and it is seen from the side as often as from the front
    const at = (k, a) => P.getComponent(i + k, a),
      area = Math.hypot(at(1, 0) - at(0, 0), at(1, 1) - at(0, 1), at(1, 2) - at(0, 2)) ** 2;
    for (const [u, v] of [
      [0.25, 0.25],
      [0.75, 0.25],
      [0.25, 0.75],
      [0.75, 0.75],
    ]) {
      const c = [0, 1, 2].map((a) => at(0, a) + (at(1, a) - at(0, a)) * u + (at(3, a) - at(0, a)) * v);
      thick[key(...c)] += (area * 0.25 * 0.25) / cube ** 3;
    }
    i += 4;
  }
  const { position: p, shade, normal } = g.attributes,
    gaps = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    if (shade.getX(i) < 0) {
      gaps.set([0.6, 0, 0.3], i * 3); // branches of a distant tree
      continue;
    }
    let all = 0,
      sky = 0;
    const to = [0, 0, 0],
      x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    for (const d of RAYS) {
      let sum = 0;
      for (let s = 0.7; s < 12; s++) sum += thick[key(x + d[0] * s * cube, y + d[1] * s * cube, z + d[2] * s * cube)];
      const left = Math.exp(-sum * cube);
      all += left / RAYS.length;
      if (d[1] > 0) sky += (left * d[1] * 4) / RAYS.length;
      for (let a = 0; a < 3; a++) to[a] += (left * d[a] * 3) / RAYS.length;
    }
    const more = Math.hypot(...to);
    gaps.set([all, more, sky], i * 3);
    normal.setXYZ(i, ...(more > 1e-4 ? to.map((v) => v / more) : [0, -1, 0]));
  }
  g.setAttribute('gaps', new THREE.BufferAttribute(gaps, 3));
  return g;
}
// A thin leaf: it takes light on the side that is lit, and glows on the other side when the lamp is behind it
class LeafLight extends THREE.PhongLightingModel {
  constructor(gaps, leaf, glow) {
    super(false);
    Object.assign(this, { gaps, leaf, glow });
  }
  direct({ lightDirection: to, lightColor, reflectedLight }) {
    const side = dot(normalView, to).toVar(),
      reach = this.gaps.x.add(this.gaps.y.mul(dot(normalViewGeometry, to))).clamp(), // the shade of the other leaves
      behind = dot(positionViewDirection, to).negate().clamp(), // 1: we look straight at the lamp through the leaf
      through = side.negate().clamp().mul(behind.mul(behind).add(0.12)).mul(this.leaf);
    reflectedLight.directDiffuse.addAssign(
      lightColor
        .mul(mix(1, reach.mul(reach.mul(0.35).add(0.65)), this.leaf))
        .mul(diffuseColor.rgb.mul(side.clamp()).add(this.glow.mul(through)))
        .mul(1 / Math.PI),
    );
  }
}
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
// The leaves at night. No arithmetic for each lamp but what LeafLight does, and no picture but the one the leaves are cut from.
function nightLeaves(lm, leaf, shade, wood, petal) {
  const gaps = attribute('gaps', 'vec3'),
    // from spray to spray, and slowly from tree to tree
    spray = vertexStage(shade.mul(61.7).fract()),
    where = vertexStage(
      sin(positionWorld.x.mul(0.13)).add(sin(positionWorld.z.mul(0.11).add(positionWorld.x.mul(0.05)))),
    ),
    green = mix(vec3(0.34, 0.4, 0.42), vec3(0.52, 0.47, 0.28), spray.mul(0.7).add(where.mul(0.15)).add(0.15).clamp()),
    flower = vec3(0.62, 0.05, 0.27).mul(leaf.g.mul(1.5).add(0.25)).mul(shade.sub(2)),
    lit = leaf.mul(shade).mul(green);
  lm.colorNode = mix(mix(lit, flower, petal), vec3(0.075, 0.062, 0.052), wood);
  lm.normalNode = normalFlat; // the normal of the shape tells where light comes in, see shadeCrown
  lm.aoNode = gaps.z.mul(0.8).add(0.12);
  const glow = mix(leaf.g.mul(shade).mul(mix(vec3(0.55, 0.95, 0.1), vec3(0.68, 0.95, 0.08), spray)), flower, petal);
  lm.setupLightingModel = () => new LeafLight(gaps, wood.oneMinus(), glow);
  lm.shaded = true; // the crown's own shade is finer than the light that was worked out for the city (streetlights.js)
  // wet leaves mirror a little of the sky at a grazing angle
  const edge = dot(normalView, positionViewDirection).abs().oneMinus(),
    e2 = edge.mul(edge);
  lm.emissiveNode = vec3(0.02, 0.027, 0.04).mul(e2.mul(e2)).mul(gaps.z).mul(leaf.g.mul(4)).mul(wood.oneMinus());
}
// Trunks just after rain. Heights are measured on the tree itself, from its foot
function wetBark(wm) {
  const y = positionGeometry.y,
    raw = texture(tex('bark_diff', 1), uv().mul(vec2(2, 0.9))).rgb,
    // the rain comes from the south-west, and that side stays wet the longest
    damp = dot(normalWorld, vec3(-0.75, 0.1, 0.65))
      .mul(0.5)
      .add(0.5),
    moss = smoothstep(0.5, 4.5, y).oneMinus().mul(damp).mul(0.6),
    bark = raw
      .mul(vec3(0.46, 0.42, 0.4))
      .mul(mix(1, 0.55, smoothstep(0.35, 0.8, damp)))
      .mul(mix(1, 0.55, smoothstep(3, 11, y))),
    paint = mix(vec3(0.5, 0.47, 0.4), vec3(0.34, 0.075, 0.04), step(y, 1.0).mul(step(0.72, y))),
    // paint has come off the ridges, and mud has splashed up from below
    worn = step(y, 1.25).mul(smoothstep(0.02, 0.1, raw.g));
  wm.colorNode = mix(
    mix(bark, raw.g.mul(vec3(0.3, 0.42, 0.16)), moss),
    paint.mul(raw.g.mul(1.6).add(0.3)).mul(smoothstep(-0.3, 0.6, y).mul(0.7).add(0.3)),
    worn,
  );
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
    if (LEAVES) wetBark(wm);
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
    if (LEAVES) nightLeaves(lm, lt.rgb, shade, wood, petal);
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
      const t = makeTree(SEED(i), LIGHT);
      if (LEAVES) {
        shadeCrown(t.far, t.leaf);
        shadeCrown(t.leaf);
      }
      const a = mesh(t.wood, wm, most, 'trunks'),
        b = mesh(t.leaf, lm, most, 'leaves'),
        f = mesh(t.far, lm, mostFar, 'far trees');
      b.instanceMatrix = a.instanceMatrix;
      if (b.outline) b.outline.instanceMatrix = a.instanceMatrix;
      this.sets.push({ near: [a, b], far: [f] });
    }
    this.bushes = [31, 47].map((s, i) => {
      const b = makeBush(s, i === 1);
      if (LEAVES) {
        shadeCrown(b.far, b.near, 0.2);
        shadeCrown(b.near, b.near, 0.2);
      }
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
      const { shape, turn, size: s, high } = pose(v, SHAPES);
      tall.push({
        x,
        y,
        z,
        shape,
        m: new THREE.Matrix4().compose(
          new THREE.Vector3(x, y, z),
          Q.setFromAxisAngle(up, turn),
          new THREE.Vector3(s, high, s),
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
