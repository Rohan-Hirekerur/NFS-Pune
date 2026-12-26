// The rain trees over FC Road and JM Road, the other trees of Pune (species.js), and the bushes. A few shapes, each with a close-up and a distant version.
// Only the trees in view are drawn, picked again as the camera moves.
import * as THREE from 'three/webgpu';
import {
  texture,
  uv,
  vec2,
  vec3,
  float,
  mix,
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
import { FILE, unpack } from './tree-file.js';
import { BLOOM, MANY, KINDS, leafAt, treeAt } from './species.js';
import { LIGHT, WEBGL } from '../../quality.js';
import { still } from '../../render/still.js';
import { covered } from '../../render/slim.js';
import { packed } from '../../render/pack.js';
const NEAR = LIGHT ? 42 : 62,
  FAR = 400,
  BUSH_NEAR = 34,
  BUSH_FAR = LIGHT ? 90 : 150;
// The shapes with the shade in their crowns, worked out ahead (tools/build-trees.mjs). Asked for at once, so that they are there long before the first street
const shapes = fetch(FILE).then(async (r) => {
  if (!r.ok) throw new Error(`${FILE} is missing`);
  return unpack(await r.arrayBuffer(), LIGHT);
});
shapes.catch(() => {}); // whoever plants them hears of it
const geometry = (m) => {
  const g = new THREE.BufferGeometry();
  for (const [k, n] of Object.entries({ position: 3, normal: 3, uv: 2, gaps: 3, shade: 1 }))
    if (m[k]) g.setAttribute(k, new THREE.BufferAttribute(m[k], n));
  g.setIndex(new THREE.BufferAttribute(m.index, 1));
  return g;
};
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
// All leaves on one sheet, and all barks on another, so that every kind is drawn with the same two materials
function leafSheet() {
  const t = new THREE.TextureLoader().load('/tex/tree_leaves.webp');
  t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = THREE.LinearMipmapNearestFilter; // four quick lookups for the outline (slim.js) are worth more than one thorough one, which took 10 ms more on the tablet
  return packed(t, 'alpha');
}
// The leaves at night. No arithmetic for each lamp but what LeafLight does, and no picture but the one the leaves are cut from.
// limb: how light the branches of this tree are
function nightLeaves(lm, leaf, shade, wood, petal, limb) {
  const gaps = attribute('gaps', 'vec3'),
    // from spray to spray, and slowly from tree to tree
    spray = vertexStage(shade.mul(61.7).fract()),
    where = vertexStage(
      sin(positionWorld.x.mul(0.13)).add(sin(positionWorld.z.mul(0.11).add(positionWorld.x.mul(0.05)))),
    ),
    green = mix(vec3(0.34, 0.4, 0.42), vec3(0.52, 0.47, 0.28), spray.mul(0.7).add(where.mul(0.15)).add(0.15).clamp()),
    flower = vec3(0.62, 0.05, 0.27).mul(leaf.g.mul(1.5).add(0.25)).mul(shade),
    lit = leaf.mul(shade).mul(green);
  lm.colorNode = mix(mix(lit, flower, petal), vec3(0.075, 0.062, 0.052).mul(limb), wood);
  lm.normalNode = normalFlat; // the normal of the shape tells where light comes in, see shadeCrown
  lm.aoNode = gaps.z.mul(0.8).add(0.12);
  // what shines through has the colour of the leaf or flower itself, a little yellower
  const glow = mix(leaf.mul(shade).mul(mix(vec3(1.35, 0.95, 1.1), vec3(1.65, 0.95, 0.9), spray)), flower, petal);
  lm.setupLightingModel = () => new LeafLight(gaps, wood.oneMinus(), glow);
  lm.shaded = true; // the crown's own shade is finer than the light that was worked out for the city (streetlights.js)
  // wet leaves mirror a little of the sky at a grazing angle
  const edge = dot(normalView, positionViewDirection).abs().oneMinus(),
    e2 = edge.mul(edge);
  lm.emissiveNode = vec3(0.02, 0.027, 0.04).mul(e2.mul(e2)).mul(gaps.z).mul(leaf.g.mul(4)).mul(wood.oneMinus());
}
// Trunks just after rain. Along Pune's roads they are painted white with a red band. Heights are measured on the tree itself, from its foot
// skin, for each tree: which bark, and whether it is painted
function wetBark(wm) {
  const y = positionGeometry.y,
    skin = attribute('skin', 'vec2'),
    raw = texture(
      tex('tree_bark.webp', 1),
      vec2(uv().x.mul(0.249).add(0.0005).add(skin.x.mul(0.25)), uv().y.mul(0.9)),
    ).rgb,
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
    worn = step(y, 1.25)
      .mul(smoothstep(0.02, 0.1, raw.g))
      .mul(skin.y);
  wm.colorNode = mix(
    mix(bark, raw.g.mul(vec3(0.3, 0.42, 0.16)), moss),
    paint.mul(raw.g.mul(1.6).add(0.3)).mul(smoothstep(-0.3, 0.6, y).mul(0.7).add(0.3)),
    worn,
  );
}
const OWN = Object.fromEntries(Object.entries(KINDS).map(([k, { leaf, limb }]) => [k, [...leafAt(leaf), limb]])),
  // what grows over walls: green ones, and bougainvillea, whose marked bunches are bracts
  GREEN = [0, 0, 8, 4].map((i) => [...leafAt(i), 0]),
  FLOWER = [...leafAt(11), 1];
export class CityTrees {
  constructor(scene, most = LIGHT ? 26 : 40, mostFar = 220) {
    const wm = new THREE.MeshLambertNodeMaterial(),
      lm = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide, alphaTest: 0.36 }),
      // for each tree: where its leaves are on the sheet, how large they are there, and how light its branches are. For a bush: whether it is in flower.
      // A tree in flower has a sixteenth of the sheet, so in place of that size stands, below 0, how many of its bunches have flowers
      own = attribute('own', 'vec4'),
      raw = attribute('shade', 'float'),
      bloom = step(own.z.add(1), raw.mul(37.3).fract()),
      at = vertexStage(
        uv()
          .mul(mix(own.z, 0.25, step(own.z, 0)))
          .add(own.xy)
          .add(mix(vec2(...BLOOM), vec2(...MANY), step(own.z, -0.5)).mul(bloom)),
      ),
      lt = texture(leafSheet(), at),
      marked = step(1.7, raw), // only on bushes
      shade = raw.sub(marked.mul(2)),
      wood = step(shade, 0),
      petal = marked.mul(own.w);
    wetBark(wm);
    nightLeaves(lm, lt.rgb, shade, wood, petal, vertexStage(own.w));
    lm.opacityNode = max(lt.a, wood);
    // Leaves overlap many times over, and lighting every layer cost more than all the buildings. So first only their outline goes into the depth buffer, and then the lamps light just the leaf that is seen.
    const cut = new THREE.MeshBasicNodeMaterial({
      side: THREE.DoubleSide,
      alphaTest: lm.alphaTest,
      colorWrite: false,
      fog: false,
    });
    cut.name = 'leaf outline';
    if (WEBGL) {
      cut.opacityNode = lm.opacityNode;
      cut.alphaToCoverage = true;
    } else {
      cut.outputNode = covered(at, (p) => max(lt.sample(p).bias(-1).a, wood), lm.alphaTest);
      cut.alphaTest = 0;
    }
    cut.contextNode = lm.contextNode = context({ invariant: true });
    /* both steps must find the very same position */ lm.opacityNode = null;
    lm.alphaTest = 0;
    lm.depthWrite = false;
    lm.depthFunc = THREE.EqualDepth;
    for (const m of [wm, lm, cut]) still(m);
    this.squares = new Map(); // square of the city -> its trees and bushes, and where they are
    this.sets = [];
    this.bush = null;
    // name of the values that each tree has of its own, and how many
    const mesh = (m, mat, n, name, own, k) => {
      const g = geometry(m),
        o = new THREE.InstancedMesh(g, mat, n);
      o.own = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(own, o.own);
      o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      o.frustumCulled = false;
      o.count = 0;
      o.visible = false;
      o.name = name;
      o.layers.set(1);
      scene.add(o);
      if (mat === lm) {
        const c = new THREE.InstancedMesh(g, cut, 0);
        c.instanceMatrix = o.instanceMatrix;
        c.frustumCulled = false;
        c.visible = false;
        c.layers.set(1);
        c.name = `${name}, outline`;
        c.renderOrder = 0.4;
        o.renderOrder = 0.5;
        o.outline = c;
        scene.add(c);
      }
      return o;
    };
    // resolves when all shapes are there. Trees may be added before
    this.there = shapes.then((all) => {
      for (let i = 0; all[`wood${i}`]; i++) {
        const a = mesh(all[`wood${i}`], wm, most, 'trunks', 'skin', 2),
          b = mesh(all[`leaf${i}`], lm, most, 'leaves', 'own', 4);
        b.instanceMatrix = b.outline.instanceMatrix = a.instanceMatrix;
        this.sets.push({ near: [a, b], far: [mesh(all[`far${i}`], lm, mostFar, 'far trees', 'own', 4)] });
      }
      this.bush = {
        near: [mesh(all.bush, lm, 120, 'bushes', 'own', 4)],
        far: [mesh(all.farbush, lm, 320, 'far bushes', 'own', 4)],
      };
      this.dirty = true;
    });
    this.there.catch((e) => {
      if (typeof window !== 'undefined') console.error(e);
    });
    this.F = new THREE.Frustum();
    this.M = new THREE.Matrix4();
    this.S = new THREE.Sphere(new THREE.Vector3(), 11);
    this.at = [1e9, 0, 0, 0, 0];
    this.dirty = true;
  }
  drop(key) {
    if (this.squares.delete(key)) this.dirty = true;
  }
  // Whether a tree stands within r metres of a point
  near(x, z, r) {
    for (const s of this.squares.values())
      if (Math.hypot(s.x - x, s.z - z) < s.r + r && s.tall.some((t) => Math.hypot(t.x - x, t.z - z) < r)) return true;
    return false;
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
          own: sort === 2 ? FLOWER : GREEN[Math.floor(v * 997) % GREEN.length],
          m: new THREE.Matrix4().compose(
            new THREE.Vector3(x, y, z),
            Q.setFromAxisAngle(up, v * 43),
            new THREE.Vector3(size, size * (0.8 + v * 0.5), size),
          ).elements,
        });
        continue;
      }
      const { kind, shape, turn, size: s, high, flowers } = treeAt(x, z, v),
        { bark, paint } = KINDS[kind],
        [left, top, wide, limb] = OWN[kind];
      tall.push({
        x,
        y,
        z,
        shape,
        own: flowers ? [left, top, -flowers, limb] : OWN[kind],
        skin: [bark, (v * 61) % 1 < paint ? 1 : 0],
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
    if (!this.sets.length) return;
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
    const all = [...this.sets, this.bush];
    for (const s of all) s.near[0].count = s.far[0].count = 0;
    const put = ([o, leaves], t) => {
      const i = o.count;
      if (i === o.instanceMatrix.count) return;
      o.count++;
      o.instanceMatrix.array.set(t.m, i * 16);
      if (leaves) {
        o.own.array.set(t.skin, i * 2);
        leaves.own.array.set(t.own, i * 4);
      } else o.own.array.set(t.own, i * 4);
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
        put(d < NEAR ? s.near : s.far, t);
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
        put(d < BUSH_NEAR * BUSH_NEAR ? this.bush.near : this.bush.far, t);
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
        o.own.clearUpdateRanges();
        o.own.addUpdateRange(0, o.count * o.own.itemSize);
        o.own.needsUpdate = o.count > 0;
        o.visible = o.count > 0;
        if (o.outline) {
          o.outline.count = o.count;
          o.outline.visible = o.visible;
        }
      }
    }
  }
}
