// Loads the car, merges it by material, and gives the paint long light streaks, as in the street racers of the early 2000s.
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  uniform,
  vec2,
  vec3,
  vec4,
  float,
  reflect,
  positionWorld,
  cameraPosition,
  normalWorld,
  normalWorldGeometry,
  smoothstep,
  fract,
  floor,
  hash,
  mix,
  step,
  abs,
  exp,
  max,
  attribute,
  texture,
  positionLocal,
  normalLocal,
  modelWorldMatrix,
  cameraViewMatrix,
  fwidth,
  dFdx,
  dFdy,
  length,
  time,
} from 'three/tsl';
import { plateTexture } from '../world/signs.js';
import { LIGHT } from '../quality.js';
import { tamed } from '../render/reflection.js';
import { lampsOf } from '../render/streaks.js';
const LENGTH = { concept: 4.45 },
  HEAD = { concept: [0.75, 0.88, 1], retro: [1, 0.84, 0.6] }; // cars not in LENGTH are stored at real size; the older car has yellower halogen lamps
// How far a value spreads within one pixel, squared. A reflection that jumps from pixel to pixel is drawn as wide and as dim as it is on average there; otherwise it flickers, and the glow makes a large blot of it.
const spread = (v) => dFdx(v).pow(2).add(dFdy(v).pow(2)).mul(0.25);
const duller = (rough, bend) => {
  const x = dFdx(normalWorldGeometry),
    y = dFdy(normalWorldGeometry);
  return float(rough ** 4)
    .add(x.dot(x).add(y.dot(y)).mul(0.5).add(bend).min(0.18))
    .pow(0.25);
}; // lacquer and glass on a curved panel; bend: the same for the drops on it
// Street lamps and shop signs reflected in paint, evaluated analytically so they slide with the car.
export const streaks = (U, N = normalWorldGeometry) => {
  const I = positionWorld.sub(cameraPosition).normalize(),
    R = reflect(I, N),
    rel = positionWorld.sub(U.pos),
    ty = float(7.6).sub(rel.y).div(max(R.y, 0.02)),
    hx = rel.xz.add(R.xz.mul(ty)),
    s = hx.dot(U.tan).add(U.s),
    l = hx.dot(U.right).add(U.lat);
  const c = s.div(13),
    id = floor(c.add(0.5)),
    ds = c.sub(id).mul(13),
    sg = step(0.5, fract(id.mul(0.5)))
      .mul(2)
      .sub(1),
    dl = l.sub(sg.mul(5.6));
  const vs = spread(s).add(0.909).min(27) /* no wider than the gap to the next lamp */,
    vl = spread(l).add(0.556),
    lamp = exp(ds.mul(ds).div(vs).add(dl.mul(dl).div(vl)).mul(-0.5))
      .mul(
        vs
          .mul(vl)
          .div(0.909 * 0.556)
          .inverseSqrt(),
      )
      .mul(step(0.02, R.y));
  const sd = R.dot(vec3(U.right.x, 0, U.right.y)),
    tl = float(14)
      .sub(U.lat.mul(sd.sign()))
      .div(max(abs(sd), 0.05)),
    hy = rel.y.add(R.y.mul(tl)),
    hs = rel.xz.add(R.xz.mul(tl)).dot(U.tan).add(U.s),
    cell = floor(hs.div(4.6)),
    h = hash(cell.add(sd.sign().mul(71)).add(900));
  const wy = spread(hy).sqrt(),
    wx = spread(hs).sqrt().div(4.6),
    sign = smoothstep(wy.negate().add(2.6), wy.add(3.1), hy)
      .mul(smoothstep(wy.add(4.7), wy.negate().add(4.2), hy))
      .mul(float(1.6).div(wy.add(1.6)))
      .mul(mix(step(0.08, fract(hs.div(4.6))), 0.92, wx.mul(4).clamp(0, 1)))
      .mul(step(0.3, h))
      .mul(smoothstep(0.05, 0.25, abs(sd)));
  const hue = fract(h.mul(7.3)),
    col = mix(mix(vec3(1, 0.12, 0.08), vec3(1, 0.7, 0.3), step(0.3, hue)), vec3(0.1, 0.55, 1), step(0.72, hue));
  return vec3(1, 0.72, 0.42).mul(lamp).mul(9).add(col.mul(sign).mul(2.2));
};
// Rain left on the car: beads everywhere, and on upright faces a few that run down. Drawn from the position on the car, so they stay where they are, and a little larger than life.
// A drop bends the reflection like a small lens only where it covers enough pixels to show one. From farther away that would be a spark jumping from pixel to pixel, so there it has a fixed bright and dark side instead, lit like the paint around it.
// normal: the direction of the wet surface in the world. shade: the bright (up to 1) and dark (down to -1) sides of far drops. bend: how much the direction changes within a pixel, squared.
export const rained = () => {
  const n = abs(normalLocal),
    top = step(max(n.x, n.z), n.y),
    side = float(1).sub(top).mul(step(n.x, n.z)),
    end = float(1).sub(top).sub(side),
    p = positionLocal,
    q = vec2(mix(p.x, p.z, end), mix(p.y, p.z, top)),
    px = length(fwidth(q)).mul(0.7).max(1e-5);
  // d: place within the drop, -1 to 1. r: its radius in pixels. Gives the slope, the shade and the bend.
  const drop = (d, r, there) => {
    const l = length(d),
      soft = r.reciprocal().mul(0.5),
      lens = smoothstep(2, 5, r),
      inside = there.mul(smoothstep(soft.add(1), float(1).sub(soft).clamp(0, 0.8), l));
    return vec4(
      d.mul(inside).mul(lens),
      d
        .dot(vec2(0.35, 0.94))
        .clamp(-1, 1)
        .mul(inside)
        .mul(float(1).sub(lens))
        .mul(smoothstep(0.4, 1, r)),
      inside.mul(lens).mul(r.pow(2).reciprocal()),
    );
  };
  const beads = (size, keep, seed) => {
    const c = q.div(size),
      id = floor(c).add(600),
      k = id.x.add(id.y.mul(1300)).add(seed),
      o = fract(c)
        .sub(0.5)
        .sub(
          vec2(hash(k), hash(k.add(7e6)))
            .sub(0.5)
            .mul(0.5),
        ),
      rad = hash(k.add(3e6)).mul(0.13).add(0.11);
    return drop(o.div(rad), rad.mul(size).div(px), step(keep, hash(k.add(5e6))));
  };
  const wide = 0.07,
    col = floor(q.x.div(wide)).add(600),
    h = hash(col.add(11)),
    x = fract(q.x.div(wide))
      .sub(0.5)
      .sub(h.sub(0.5).mul(0.6))
      .mul(wide)
      .add(q.y.mul(9).add(h.mul(40)).sin().mul(0.0025)),
    fall = fract(
      q.y
        .mul(0.9)
        .add(time.mul(h.mul(0.05).add(0.02)))
        .add(h.mul(9)),
    ),
    run = drop(
      vec2(x.div(0.0075), 0),
      float(0.0075).div(px),
      smoothstep(0, 0.04, fall)
        .mul(smoothstep(0.5, 0.1, fall))
        .mul(step(0.55, hash(col.add(70))))
        .mul(float(1).sub(top)),
    );
  const all = beads(0.062, 0.3, 0)
      .add(beads(0.029, 0.45, 2e6))
      .add(run)
      .toVar(),
    g = all.xy,
    local = vec3(mix(g.x, 0, end), mix(g.y, 0, top), 0).add(vec3(0, 0, 1).mul(mix(g.x.mul(end), g.y, top)));
  return {
    normal: normalWorldGeometry.add(modelWorldMatrix.mul(vec4(local, 0)).xyz).normalize(),
    shade: all.z,
    bend: all.w,
  };
};
export const streakUniforms = () => ({
  pos: uniform(new THREE.Vector3()),
  tan: uniform(new THREE.Vector2(1, 0)),
  right: uniform(new THREE.Vector2(0, 1)),
  s: uniform(0),
  lat: uniform(0),
});

export async function loadCar(id = 'concept', onProgress) {
  const gltf = await new GLTFLoader().loadAsync(`/car/${id}.glb`, onProgress),
    src = gltf.scene;
  src.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(src),
    size = box.getSize(new THREE.Vector3()),
    scale = LENGTH[id] ? LENGTH[id] / Math.max(size.x, size.z) : 1,
    alongZ = size.z > size.x;
  const wheels = [];
  src.traverse((o) => {
    if (/^Wheel(Front|Rear|Back)[LR]$/.test(o.name)) wheels.push(o);
  });
  const owner = (o) => {
    for (let p = o; p; p = p.parent) if (wheels.includes(p)) return p;
    return null;
  };
  const parts = new Map();
  src.traverse((o) => {
    if (!o.isMesh) return;
    const w = owner(o),
      spin = w && !/BrakePad/.test(o.name) && !/BrakePad/.test(o.parent?.name ?? ''),
      k = `${w ? w.name : 'body'}|${spin ? 1 : 0}|${o.material.uuid}`;
    if (!parts.has(k)) parts.set(k, { w, spin, mat: o.material, list: [] });
    parts.get(k).list.push(o);
  });
  return { id, gltf, src, box, size, scale, alongZ, wheels, parts };
}
// How far a wheel is turned away from straight ahead in the model, as the rotation that undoes it. The Sahyadri was modelled with its front wheels steered by 30 degrees;
// steering and rolling on top of that made them wobble. The axle is the axis of the wheel that points most to the side. toGame: from the model to the game, where the car looks along x.
export function straighten(wheel, toGame) {
  const m = toGame.clone().multiply(wheel.matrixWorld),
    [axle] = [0, 1, 2]
      .map((k) => new THREE.Vector3().setFromMatrixColumn(m, k).normalize())
      .sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
  if (axle.z < 0) axle.negate();
  return new THREE.Matrix4().makeRotationFromQuaternion(
    new THREE.Quaternion().setFromUnitVectors(axle, new THREE.Vector3(0, 0, 1)),
  );
}
// The rotation round the axle that brings a brake caliper to where it is bolted on: behind the front axle, ahead of the rear one. The model has them wherever its wheels had rolled to.
export function bolted(points, front) {
  let x = 0,
    y = 0;
  for (let i = 0; i < points.count; i++) {
    x += points.getX(i);
    y += points.getY(i);
  }
  return new THREE.Matrix4().makeRotationZ((front ? Math.PI : 0) - Math.atan2(y, x));
}
export function buildCar(data, U, paint = {}) {
  const { id, box, scale, alongZ, parts, wheels } = data,
    root = new THREE.Group(),
    body = new THREE.Group();
  root.add(body);
  const centre = LENGTH[id] ? box.getCenter(new THREE.Vector3()) : new THREE.Vector3(),
    front = wheels.find((w) => /FrontL/.test(w.name)).getWorldPosition(new THREE.Vector3());
  // model space -> game space: +x forward, y up, wheels on the ground
  const ang = alongZ ? (front.z > centre.z ? Math.PI / 2 : -Math.PI / 2) : front.x > centre.x ? 0 : Math.PI;
  const M = new THREE.Matrix4()
    .makeRotationY(ang)
    .multiply(new THREE.Matrix4().makeScale(scale, scale, scale))
    .multiply(new THREE.Matrix4().makeTranslation(-centre.x, -box.min.y, -centre.z));
  const hubs = {},
    turns = {}; // from the car to the hub of a wheel that points straight ahead
  for (const w of wheels) {
    // the model's wheel nodes are not at the axle, so take the centre of the wheel itself
    const p = new THREE.Box3().setFromObject(w).getCenter(new THREE.Vector3()).applyMatrix4(M),
      steer = new THREE.Group(),
      spin = new THREE.Group();
    steer.position.copy(p);
    steer.add(spin);
    root.add(steer);
    hubs[w.name] = { steer, spin, p, front: /Front/.test(w.name) };
    turns[w.name] = straighten(w, M).multiply(new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z));
  }
  // Three materials cover the whole car; colour, roughness, metalness and lamp type travel with the vertices.
  const rain = LIGHT ? null : rained(),
    wet = rain?.normal,
    st = LIGHT
      ? streaks(U)
      : max(streaks(U, wet), streaks(U).mul(0.6)).mul(
          rain.shade.mul(0.6).add(1),
        ) /* a drop in a bright reflection dims it, but never leaves a black hole */,
    toView = (v) => cameraViewMatrix.mul(vec4(v, 0)).xyz.normalize(),
    V = cameraPosition.sub(positionWorld).normalize(),
    F = float(1).sub(normalWorld.dot(V).clamp(0, 1)).pow(5).mul(0.9).add(0.07),
    tone = attribute('tone', 'vec3'),
    rm = attribute('rm', 'vec3');
  const paintM = LIGHT
    ? new THREE.MeshStandardNodeMaterial({ metalness: 0.55, roughness: 0.24 })
    : new THREE.MeshPhysicalNodeMaterial({ metalness: 0.55, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.03 });
  const uPaint = uniform(new THREE.Color(paint.main ?? 0x1d4dff));
  paintM.colorNode = LIGHT
    ? mix(vec3(0.004, 0.0045, 0.006), uPaint, tone.x)
    : mix(vec3(0.004, 0.0045, 0.006), uPaint, tone.x)
        .mul(rain.shade.mul(0.7).add(1))
        .add(rain.shade.max(0).mul(0.08));
  paintM.emissiveNode = st.mul(F.add(0.05));
  if (!LIGHT) {
    paintM.clearcoatNormalNode = toView(wet);
    paintM.clearcoatRoughnessNode = duller(0.03, rain.bend);
  } // the lacquer carries the drops, the paint under it stays smooth
  const glassM = new THREE.MeshStandardNodeMaterial({
    color: 0x050608,
    roughness: 0.03,
    transparent: true,
    opacity: 0.72,
  });
  glassM.emissiveNode = st.mul(F);
  if (!LIGHT) {
    glassM.normalNode = toView(wet);
    glassM.roughnessNode = duller(0.03, rain.bend);
    glassM.colorNode = vec3(0.0015, 0.0018, 0.0024).add(rain.shade.max(0).mul(0.3));
  }
  const restM = new THREE.MeshStandardNodeMaterial();
  restM.colorNode = tone;
  restM.roughnessNode = rm.x;
  restM.metalnessNode = rm.y;
  const uHead = uniform(new THREE.Vector3(...(HEAD[id] ?? HEAD.concept)).multiplyScalar(14)); // lamp type is the whole number nearest rm.z; the remainder (±0.24) dims or brightens that spot of the lens
  const lampIs = (v) => step(abs(rm.z.sub(v)), 0.25);
  restM.emissiveNode = tamed(
    vec3(1, 0.03, 0.02)
      .mul(U.brake)
      .mul(lampIs(1))
      .add(uHead.mul(lampIs(2)))
      .add(vec3(1, 0.4, 0.05).mul(0.6).mul(lampIs(3)))
      .mul(
        rm.z
          .sub(floor(rm.z.add(0.5)))
          .div(0.24)
          .add(1),
      ),
  );
  const plateM = new THREE.MeshBasicNodeMaterial();
  plateM.colorNode = texture(plateTexture(paint.plate ?? 'MH 12 PU 2004')).rgb.mul(0.32);
  const lin = (h) => new THREE.Color(h).toArray(),
    LOOK = [
      [/^Paint 1|Panel Sides/, 'paint', [1, 0, 0]],
      [/^Paint 2/, 'paint', [0, 0, 0]],
      [/Glass/, 'glass'],
      [/License/, 'plate'],
      [/Brakelight/, 'rest', [0.03, 0, 0], [0.2, 0, 1]],
      [/Headlight/, 'rest', [0.5, 0.5, 0.5], [0.1, 0, 2]],
      [/Signallight/, 'rest', [0.3, 0.12, 0.01], [0.2, 0, 3]],
      [/Rim/, 'rest', lin(paint.rim ?? 0xb9bec8), [0.22, 1, 0]],
      [/^Spoke/, 'rest', lin(paint.spoke ?? 0xd9a648), [0.3, 1, 0]],
      [/^Chrome/, 'rest', [0.72, 0.73, 0.76], [0.12, 1, 0]],
      [/^Lens/, 'rest', [0.55, 0.55, 0.57], [0.08, 0.1, 0]],
      [/^Trim/, 'rest', [0.012, 0.012, 0.013], [0.5, 0, 0]],
      [/Tireside/, 'rest', [0.016, 0.016, 0.017], [0.72, 0, 0]],
      [/Tiretread/, 'rest', [0.01, 0.01, 0.01], [0.9, 0, 0]],
      [/^Disc/, 'rest', [0.35, 0.35, 0.36], [0.3, 1, 0]],
      [/^Brake$/, 'rest', [0.45, 0.02, 0.02], [0.4, 0.2, 0]],
      [/Mirror/, 'rest', [0.8, 0.8, 0.85], [0.03, 1, 0]],
      [/Interior 3/, 'rest', lin(paint.main ?? 0x1d4dff).map((v) => v * 0.25), [0.7, 0, 0]],
      [/Interior|Floormat|Dash/, 'rest', [0.02, 0.02, 0.022], [0.8, 0, 0]],
      [/./, 'rest', [0.03, 0.03, 0.034], [0.5, 0.6, 0]],
    ];
  const lookOf = (n) => LOOK.find(([re]) => re.test(n || 'x')),
    groups = new Map(),
    MATS = { paint: paintM, glass: glassM, rest: restM, plate: plateM };
  for (const { w, spin, mat, list } of parts.values()) {
    if (paint.rival && /Interior|Floormat|Dash|Mechanical|Hardware/.test(mat.name)) continue; // never seen inside a rival's dark glass
    const [, kind, col = [0, 0, 0], r3 = [0.3, 0, 0]] = lookOf(mat.name),
      hidden =
        kind === 'glass' ||
        kind === 'plate' ||
        /Interior|Floormat|Dash|Mechanical|Hardware|Brake$/.test(mat.name) ||
        (/^Disc/.test(mat.name) && !spin),
      k = `${w ? w.name : 'body'}|${spin ? 1 : 0}|${kind}|${hidden ? 1 : 0}`;
    if (!groups.has(k)) groups.set(k, { w, spin, kind, hidden, geos: [] });
    const inv = w ? turns[w.name] : new THREE.Matrix4();
    for (const o of list) {
      const shade = o.geometry.attributes.color;
      /* optional: rgb multiplies the part's colour, w is lamp brightness, 0 to 2 */ let g = o.geometry
        .clone()
        .applyMatrix4(inv.clone().multiply(M).multiply(o.matrixWorld));
      if (w && !spin) g.applyMatrix4(bolted(g.attributes.position, hubs[w.name].front));
      const keep = kind === 'plate' ? ['position', 'normal', 'uv'] : ['position', 'normal'];
      for (const q of Object.keys(g.attributes)) if (!keep.includes(q)) g.deleteAttribute(q);
      if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
      const n = g.attributes.position.count,
        T = new Float32Array(n * 3),
        R = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        T.set(col, i * 3);
        R.set(r3, i * 3);
        if (shade) {
          for (let c = 0; c < 3; c++) T[i * 3 + c] *= shade.getComponent(i, c);
          R[i * 3 + 2] += (Math.min(2, shade.getW(i)) - 1) * 0.24 * (r3[2] ? 1 : 0);
        }
      }
      if (kind !== 'plate' && kind !== 'glass') {
        g.setAttribute('tone', new THREE.BufferAttribute(T, 3));
        if (kind === 'rest') g.setAttribute('rm', new THREE.BufferAttribute(R, 3));
      }
      groups.get(k).geos.push(g);
    }
  }
  for (const { w, spin, kind, hidden, geos } of groups.values()) {
    const mesh = new THREE.Mesh(mergeGeometries(geos), MATS[kind]);
    mesh.name = `car ${kind}`;
    if (hidden) mesh.layers.set(1);
    (w ? (spin ? hubs[w.name].spin : hubs[w.name].steer) : body).add(mesh);
  }
  // its own lamps, for the streaks they draw on the road
  const lamps = body.children
    .filter((o) => o.name === 'car rest')
    .flatMap((o) => {
      const z = o.geometry.attributes.rm;
      return lampsOf(o.geometry.attributes.position, o.geometry.index, (i) => {
        const t = Math.floor(z.getZ(i) + 0.5);
        return t === 1 || t === 2 ? t : 0;
      });
    })
    .map((q) => ({ ...q, rgb: q.type === 2 ? uHead.value.toArray() : [1, 0.03, 0.02] }));
  lamps.glow = (v) => {
    for (const q of lamps)
      if (q.type === 1) {
        q.rgb[0] = v;
        q.rgb[1] = v * 0.03;
        q.rgb[2] = v * 0.02;
      }
    return lamps;
  };
  return {
    root,
    body,
    hubs,
    lamps,
    setPaint: (c) => uPaint.value.set(c),
    size: {
      L: LENGTH[id] ?? data.size.x * scale,
      W: (alongZ ? data.size.x : data.size.z) * scale,
      H: data.size.y * scale,
    },
  };
}
