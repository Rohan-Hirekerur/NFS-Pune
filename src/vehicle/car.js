// Loads the car, merges it by material, and gives the paint the lights of the street, sliding over it as in the street racers of the early 2000s.
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  uniform,
  vec3,
  vec4,
  float,
  positionWorld,
  cameraPosition,
  normalWorld,
  normalWorldGeometry,
  smoothstep,
  floor,
  mix,
  step,
  abs,
  max,
  attribute,
  texture,
  dFdx,
  dFdy,
  output,
  emissive,
  luminance,
} from 'three/tsl';
import { plateTexture } from '../world/signs.js';
import { carById } from './cars.js';
import { LIGHT } from '../quality.js';
import { tamed } from '../render/reflection.js';
import { lampsOf } from '../render/streaks.js';
// A reflection that jumps from pixel to pixel is drawn as wide and as dim as it is on average there; otherwise it flickers, and the glow makes a large blot of it.
const duller = (rough) => {
  const x = dFdx(normalWorldGeometry),
    y = dFdy(normalWorldGeometry);
  return float(rough ** 4)
    .add(x.dot(x).add(y.dot(y)).mul(0.5).min(0.18))
    .pow(0.25);
}; // lacquer and glass on a curved panel
const WINDOW = [0.0015, 0.0018, 0.0024, 0.72], // colour and darkness of the window glass
  RUNNING = 2.2, // how bright the tail lamps are while nobody brakes
  STOPPING = 1.6; // the lamps that only come on with the brake: how much of what lies above that they show
export const loadCar = async (id, onProgress) =>
  measure(id, await new GLTFLoader().loadAsync(`/car/${id}.glb`, onProgress));
export function measure(id, gltf) {
  const src = gltf.scene;
  src.updateMatrixWorld(true);
  // measured point by point: the box round a wheel that had rolled in the model is larger than the wheel, and a car once hung 16 cm above the road
  const box = new THREE.Box3().setFromObject(src, true),
    size = box.getSize(new THREE.Vector3()),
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
  return { id, gltf, src, box, size, alongZ, wheels, parts };
}
// How far a wheel is turned away from straight ahead in the model, as the rotation that undoes it. A free model may come with its front wheels steered, one had 30 degrees;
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
// What the driver would have before their eyes: black panes and linings that the model has behind its dark windows, and whatever lies in one of the boxes `hide`, because the cabin brings a better one.
// room: from the cabin's file (cabin.js). kind: the material. Returns [the other triangles, these]
function lining(g, { windows, eye, hide }, kind) {
  const p = g.attributes.position,
    [[x0, y0], [x1, y1]] = windows.front,
    l = Math.hypot(x1 - x0, y1 - y0),
    [fx, fy] = [(y1 - y0) / l, (x0 - x1) / l], // out of the windscreen
    wide = Math.max(...windows.z) + 0.04,
    a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3(),
    out = [[], []];
  for (let i = 0; i < g.index.count; i += 3) {
    const t = [0, 1, 2].map((k) => g.index.getX(i + k));
    a.fromBufferAttribute(p, t[0]);
    b.fromBufferAttribute(p, t[1]);
    c.fromBufferAttribute(p, t[2]);
    const x = (a.x + b.x + c.x) / 3,
      y = (a.y + b.y + c.y) / 3,
      w = (a.z + b.z + c.z) / 3,
      n = b.sub(a).cross(c.sub(a)),
      inner = kind === 'rest' && (x - x0) * fx + (y - y0) * fy < 0.03 && y > y0 - 0.25 && Math.abs(w) < wide,
      seen = n.x * (eye[0] - x) + n.y * (eye[1] - y) + n.z * (eye[2] - w) > 0,
      box = hide?.some(([lo, hi]) => [x, y, Math.abs(w)].every((q, k) => q > lo[k] && q < hi[k]));
    out[box || (inner && seen) ? 1 : 0].push(...t);
  }
  return out.map((index) => {
    const q = g.clone();
    q.setIndex(index);
    return q;
  });
}
// U: { brake }, how bright the tail lamps are. around: what the car mirrors (src/render/surround.js)
export function buildCar(data, U, around, paint = {}, room) {
  const { id, box, alongZ, parts, wheels } = data,
    root = new THREE.Group(),
    body = new THREE.Group();
  root.add(body);
  const front = wheels.find((w) => /FrontL/.test(w.name)).getWorldPosition(new THREE.Vector3());
  // model space -> game space: +x forward, y up, wheels on the ground. The build tools store every car at its real size, with its middle at 0
  const ang = alongZ ? (front.z > 0 ? Math.PI / 2 : -Math.PI / 2) : front.x > 0 ? 0 : Math.PI;
  const M = new THREE.Matrix4().makeRotationY(ang).multiply(new THREE.Matrix4().makeTranslation(0, -box.min.y, 0));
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
  const st = around.seen(),
    // like film, the brightest lamps flatten out instead of burning to white
    gloss = (k) => {
      const l = st.mul(k).toVar();
      return l.div(max(l.r, l.g, l.b).mul(0.22).add(1));
    },
    V = cameraPosition.sub(positionWorld).normalize(),
    F = float(1).sub(normalWorld.dot(V).clamp(0, 1)).pow(5).mul(0.9).add(0.07),
    tone = attribute('tone', 'vec3'),
    rm = attribute('rm', 'vec3');
  const paintM = LIGHT
    ? new THREE.MeshStandardNodeMaterial({ metalness: 0.55, roughness: 0.24 })
    : new THREE.MeshPhysicalNodeMaterial({ metalness: 0.55, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.03 });
  const uPaint = uniform(new THREE.Color(paint.main ?? 0x1d4dff));
  paintM.colorNode = mix(vec3(0.004, 0.0045, 0.006), uPaint, tone.x);
  paintM.emissiveNode = gloss(F.add(0.05));
  // From the driver's seat the car itself is seen so flat that it mirrors the haze over the whole street: a black bonnet turned beige, black plastic gold, and every lamp blazed in the paint.
  // calm: 1 there, 0 leaves everything as it is. What is dark keeps a fifth of that haze, what is light keeps its own colour, and what is mirrored sharply (emissive) stays
  // At the edge of a triangle a colour of its corners can be a hair below 0, and one root of that turns the whole picture black through the bloom
  // The photo of the sky has a few street lamps in it, and lacquer and glass mirror them like suns: on a street that runs that way, one of them blazed on the roof all along.
  // What is brighter than 1 flattens out below 2, so it still shines. What the street really has to mirror is emissive and stays as it is
  const calm = uniform(0),
    tame = (c) => {
      const peak = max(c.r, c.g, c.b).toVar(),
        over = peak.sub(1).max(0);
      return c.mul(
        peak
          .min(1)
          .add(over.div(over.add(1)))
          .div(peak.max(0.001)),
      );
    },
    clear = (colour) =>
      tame(output.rgb.sub(emissive).max(0).toVar())
        .mul(mix(1, mix(0.2, 1, luminance(colour).max(0).sqrt()), calm))
        .add(emissive.min(output.rgb)),
    bonnet = clear(uPaint);
  paintM.outputNode = vec4(bonnet.div(max(bonnet.r, bonnet.g, bonnet.b).mul(calm).mul(1.3).add(1)), output.a);
  if (!LIGHT) paintM.clearcoatRoughnessNode = duller(0.03); // moving rain would bend clearcoatNormalNode here, and normalNode of the glass
  const glassM = new THREE.MeshStandardNodeMaterial({ roughness: 0.03, transparent: true });
  // How dark the glass is travels with the vertices too: the windows hide the cabin, the covers of the lamps are clear, red or amber. What the glass mirrors is equally bright on all of them.
  const veil = attribute('veil', 'vec4');
  glassM.colorNode = veil.xyz;
  glassM.opacityNode = veil.w;
  glassM.emissiveNode = gloss(F.mul(float(WINDOW[3]).div(veil.w)));
  if (!LIGHT) glassM.roughnessNode = duller(0.03);
  glassM.outputNode = vec4(tame(output.rgb.sub(emissive).max(0).toVar()).add(emissive.min(output.rgb)), output.a);
  const restM = new THREE.MeshStandardNodeMaterial();
  restM.colorNode = tone;
  restM.roughnessNode = rm.x;
  restM.metalnessNode = rm.y;
  const { lens, glow } = carById(id).lamp,
    uHead = uniform(new THREE.Vector3(...lens).multiplyScalar(glow)); // lamp type is the whole number nearest rm.z; the remainder (±0.24) dims or brightens that spot of the lens
  const lampIs = (v) => step(abs(rm.z.sub(v)), 0.25),
    stopping = (v) => max(v.sub(RUNNING), 0).mul(STOPPING);
  const shiny = tone.mul(rm.y).mul(smoothstep(0.5, 0.12, rm.x)); // rims, chrome and mirrors
  restM.emissiveNode = tamed(
    vec3(1, 0.03, 0.02)
      .mul(
        U.brake
          .min(RUNNING)
          .mul(lampIs(1))
          .add(stopping(U.brake).mul(lampIs(4))),
      )
      .add(uHead.mul(lampIs(2)))
      .add(vec3(1, 0.4, 0.05).mul(0.6).mul(lampIs(3)))
      .mul(
        rm.z
          .sub(floor(rm.z.add(0.5)))
          .div(0.24)
          .add(1),
      )
      .add(around.seen().mul(shiny)),
  );
  restM.outputNode = vec4(clear(tone), output.a);
  const plateM = new THREE.MeshBasicNodeMaterial();
  plateM.colorNode = texture(plateTexture(paint.plate ?? 'MH 12 PU 2004')).rgb.mul(0.32);
  const lin = (h) => new THREE.Color(h).toArray(),
    LOOK = [
      [/^Paint 1/, 'paint', [1, 0, 0]],
      [/^Paint 2/, 'paint', [0, 0, 0]],
      [/Glass/, 'glass', WINDOW],
      [/^Cover clear/, 'glass', [0.01, 0.011, 0.012, 0.14]],
      [/^Cover red/, 'glass', [0.16, 0.002, 0.002, 0.42]],
      [/^Cover amber/, 'glass', [0.3, 0.09, 0.004, 0.4]],
      [/^Cover yellow/, 'glass', [0.3, 0.17, 0.01, 0.4]],
      [/License/, 'plate'],
      [/Brakelight/, 'rest', [0.03, 0, 0], [0.2, 0, 1]],
      [/^Stoplight/, 'rest', [0.09, 0.002, 0.002], [0.2, 0, 4]],
      [/^Reflector/, 'rest', [0.66, 0.67, 0.7], [0.14, 1, 2]],
      [/Headlight/, 'rest', [0.5, 0.5, 0.5], [0.1, 0, 2]],
      [/Signallight/, 'rest', [0.3, 0.12, 0.01], [0.2, 0, 3]],
      [/Rim/, 'rest', lin(paint.rim ?? 0xb9bec8), [0.22, 1, 0]],
      [/^Spoke/, 'rest', lin(paint.spoke ?? 0xd9a648), [0.3, 1, 0]],
      [/^Chrome/, 'rest', [0.72, 0.73, 0.76], [0.12, 1, 0]],
      [/^Lens/, 'rest', [0.55, 0.55, 0.57], [0.08, 0.1, 0]],
      [/^Trim/, 'rest', [0.012, 0.012, 0.013], [0.5, 0, 0]],
      [/Tireside/, 'rest', [0.021, 0.021, 0.022], [0.62, 0, 0]],
      [/Tiretread/, 'rest', [0.017, 0.017, 0.0175], [0.85, 0, 0]],
      [/^Disc/, 'rest', [0.35, 0.35, 0.36], [0.3, 1, 0]],
      [/^Brake$/, 'rest', [0.45, 0.02, 0.02], [0.4, 0.2, 0]],
      [/Mirror/, 'rest', [0.8, 0.8, 0.85], [0.03, 1, 0]],
      [/Interior/, 'rest', [0.02, 0.02, 0.022], [0.8, 0, 0]],
      [/./, 'rest', [0.03, 0.03, 0.034], [0.5, 0.6, 0]],
    ];
  const lookOf = (n) => LOOK.find(([re]) => re.test(n || 'x')),
    groups = new Map(),
    MATS = { paint: paintM, glass: glassM, rest: restM, plate: plateM };
  for (const { w, spin, mat, list } of parts.values()) {
    if (paint.rival && /Interior|Mechanical/.test(mat.name)) continue; // never seen inside a rival's dark glass
    const [, kind, col = [0, 0, 0], r3 = [0.3, 0, 0]] = lookOf(mat.name),
      hidden =
        kind === 'glass' ||
        kind === 'plate' ||
        /Interior|Mechanical|Brake$/.test(mat.name) ||
        (/^Disc/.test(mat.name) && !spin),
      inside = !w && /Interior|Mechanical/.test(mat.name), // a mesh of its own: from the driver's seat another one is seen (cabin.js)
      group = (inside) => {
        const k = [w ? w.name : 'body', spin, kind, hidden || inside, inside].join('|');
        if (!groups.has(k)) groups.set(k, { w, spin, kind, hidden: hidden || inside, inside, geos: [] });
        return groups.get(k).geos;
      };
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
        T.set(col.slice(0, 3), i * 3);
        R.set(r3, i * 3);
        if (shade) {
          for (let c = 0; c < 3; c++) T[i * 3 + c] *= shade.getComponent(i, c);
          R[i * 3 + 2] += (Math.min(2, shade.getW(i)) - 1) * 0.24 * (r3[2] ? 1 : 0);
        }
      }
      if (kind === 'glass') {
        const V = new Float32Array(n * 4);
        for (let i = 0; i < n; i++) V.set(col, i * 4);
        g.setAttribute('veil', new THREE.BufferAttribute(V, 4));
      } else if (kind !== 'plate') {
        g.setAttribute('tone', new THREE.BufferAttribute(T, 3));
        if (kind === 'rest') g.setAttribute('rm', new THREE.BufferAttribute(R, 3));
      }
      if (room && !w && !inside) {
        const [rest, hides] = lining(g, room, kind);
        if (rest.index.count) group(false).push(rest);
        if (hides.index.count) group(true).push(hides);
      } else group(inside).push(g);
    }
  }
  const aside = []; // the inside as it is seen through the windows, the dark windows themselves and what `lining` found
  for (const { w, spin, kind, hidden, inside, geos } of groups.values()) {
    const mesh = new THREE.Mesh(mergeGeometries(geos), MATS[kind]);
    mesh.name = `car ${kind}`;
    if (inside || (!w && kind === 'glass')) aside.push(mesh);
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
        return t === 1 || t === 2 || t === 4 ? t : 0;
      });
    })
    .map((q) => ({ ...q, rgb: q.type === 2 ? uHead.value.toArray() : [1, 0.03, 0.02] }));
  // how bright the headlamps are, 1 is dipped
  lamps.head = (v) => {
    uHead.value.set(...lens).multiplyScalar(glow * v);
    for (const q of lamps) if (q.type === 2) uHead.value.toArray(q.rgb);
  };
  lamps.glow = (v) => {
    for (const q of lamps)
      if (q.type !== 2) {
        const k = q.type === 1 ? Math.min(v, RUNNING) : Math.max(0, v - RUNNING) * STOPPING;
        q.rgb[0] = k;
        q.rgb[1] = k * 0.03;
        q.rgb[2] = k * 0.02;
      }
    return lamps;
  };
  return {
    root,
    body,
    hubs,
    lamps,
    setPaint: (c) => uPaint.value.set(c),
    paint: uPaint,
    calm,
    aside, // away while somebody looks out of the car
    size: { L: alongZ ? data.size.z : data.size.x, W: alongZ ? data.size.x : data.size.z, H: data.size.y },
  };
}
