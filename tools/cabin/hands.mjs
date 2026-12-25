// The hands: "generic-hand" of the WebXR Input Profiles (Amazon, MIT licence), a skin with 25 joints, in data/raw/hand_left.glb and hand_right.glb.
// https://www.npmjs.com/package/@webxr-input-profiles/assets, in the folder dist/profiles/generic-hand. Sleeves, watch and thread are made here,
// and so is how the fingers close round a thing: each one bends joint by joint until it touches.
import fs from 'node:fs';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { FINGERS, rotation } from '../../src/vehicle/driver.js';
import { TURN, clamp, lerp, move, smooth, spin, v } from './kit.mjs';
export const JOINTS = { thumb: ['meta', 'prox', 'dist'], index: ['meta', 'prox', 'inter', 'dist'] };
for (const f of ['middle', 'ring', 'pinky']) JOINTS[f] = JOINTS.index;
export const ARM = { upper: 0.285, fore: 0.262, wide: 0.19 }; // metres: shoulder to elbow, elbow to wrist, and half the width of the shoulders
const LONG = { meta: 'metacarpal', prox: 'phalanx-proximal', inter: 'phalanx-intermediate', dist: 'phalanx-distal' },
  THICK = { prox: 0.0098, inter: 0.0088, dist: 0.0078 }, // half of a finger
  root = new URL('../../data/raw/', import.meta.url);

// Skin and joints of one hand, in the frame of its wrist: -z to the finger tips, +y out of the back of the hand
export function readHand(side) {
  const b = fs.readFileSync(new URL(`hand_${side === 'L' ? 'left' : 'right'}.glb`, root)),
    jl = b.readUInt32LE(12),
    J = JSON.parse(b.subarray(20, 20 + jl)),
    read = (i) => {
      const a = J.accessors[i],
        w = J.bufferViews[a.bufferView],
        n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type],
        T = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType],
        o = b.byteOffset + 28 + jl + (w.byteOffset ?? 0) + (a.byteOffset ?? 0);
      return new T(b.buffer.slice(o, o + a.count * n * T.BYTES_PER_ELEMENT));
    },
    q = J.meshes[0].primitives[0],
    at = (n) => {
      const o = J.nodes.find((k) => k.name === n);
      return new Matrix4().compose(v(...o.translation), new Quaternion(...o.rotation), v(1, 1, 1));
    },
    wrist = at('wrist'),
    home = wrist.clone().invert(),
    rest = { hand: new Matrix4() };
  for (const f of FINGERS) {
    for (const j of JOINTS[f]) rest[`${f} ${j}`] = home.clone().multiply(at(`${f}-${f === 'thumb' ? '' : 'finger-'}${LONG[j]}`)); // prettier-ignore
    rest[`${f} tip`] = home.clone().multiply(at(`${f}-${f === 'thumb' ? '' : 'finger-'}tip`));
  }
  const joints = J.skins[0].joints.map((i) => J.nodes[i].name),
    named = joints.map((n) => {
      if (n === 'wrist') return 'hand';
      const f = FINGERS.find((k) => n.startsWith(k)),
        j = Object.keys(LONG).find((k) => n.endsWith(LONG[k]));
      return `${f} ${j ?? 'dist'}`; // the tip moves with the last joint
    });
  return { P: read(q.attributes.POSITION), N: read(q.attributes.NORMAL), J: read(q.attributes.JOINTS_0), W: read(q.attributes.WEIGHTS_0), I: read(q.indices), home, rest, named }; // prettier-ignore
}

// Where the joints of a hand are, for angles as the driver keeps them: three for each joint
export function posed(hand, angles) {
  const out = { hand: new Matrix4() };
  let k = 0;
  for (const f of FINGERS) {
    let up = 'hand';
    for (const j of [...JOINTS[f], 'tip']) {
      const n = `${f} ${j}`,
        m = out[up].clone().multiply(hand.rest[up].clone().invert()).multiply(hand.rest[n]);
      if (j !== 'tip') {
        m.multiply(rotation(v(angles[k], angles[k + 1], angles[k + 2])));
        k += 3;
      }
      out[(up = n)] = m;
    }
  }
  return out;
}
// Angles from a short description. p: { index: [spread, bend, bend, bend], ..., thumb: [[x, y, z], [x], [x]] }, degrees. Spread is away from the middle finger
export function angles(side, p) {
  const r = Math.PI / 180,
    out = [],
    s = side === 'L' ? 1 : -1;
  for (const f of FINGERS)
    if (f === 'thumb')
      for (const [x = 0, y = 0, z = 0] of p.thumb) out.push(-x * r, y * r * s, z * r * s); // prettier-ignore
    else {
      const [spread, a, b, c, meta = 0] = p[f];
      out.push(-meta * r, 0, 0, -a * r, spread * r * s, 0, -b * r, 0, 0, -c * r, 0, 0);
    }
  return out;
}
// Closes the fingers round a bar. bar: { p, d, r }: a point, its direction and its radius, in the frame of the wrist. most: how far each joint may bend, degrees.
// Returns the description that `angles` understands
export function close(hand, side, bar, { spread, thumb, most = [88, 100, 62], leave = {} }) {
  const p = { thumb };
  for (const f of ['index', 'middle', 'ring', 'pinky']) {
    p[f] = [spread[f] ?? 0, 0, 0, 0];
    if (leave[f]) {
      p[f] = leave[f];
      continue;
    }
    ['prox', 'inter', 'dist'].forEach((j, k) => {
      const next = { prox: 'inter', inter: 'dist', dist: 'tip' }[j];
      for (let a = 0; a <= most[k]; a++) {
        p[f][k + 1] = a;
        const all = Object.fromEntries(['index', 'middle', 'ring', 'pinky'].map((g) => [g, p[g] ?? [0, 0, 0, 0]])),
          M = posed(hand, angles(side, { ...all, thumb })),
          from = v().setFromMatrixPosition(M[`${f} ${j}`]),
          to = v().setFromMatrixPosition(M[`${f} ${next}`]);
        let near = 1e9;
        for (let t = 0.25; t <= 1; t += 0.125) {
          const o = from.clone().lerp(to, t).sub(bar.p);
          near = Math.min(near, o.addScaledVector(bar.d, -o.dot(bar.d)).length());
        }
        if (near < bar.r + THICK[j]) break;
      }
    });
  }
  return p;
}

// Puts one arm with its hand into the kit, stretched out along -z, with its bones. look: { skin, sleeve, watch, thread }
export function arm(K, side, hand, look) {
  const { upper, fore } = ARM,
    base = move(0, -3, side === 'L' ? -1 : 1), // it rests away from the car; only the difference to where it goes counts
    wrist = base.clone().multiply(move(0, 0, -upper - fore)),
    B = {};
  const add = (n, parent, m) => (B[n] = K.bone(`${side} ${n}`, parent, m));
  add('upper', null, base);
  add('fore', null, base.clone().multiply(move(0, 0, -upper)));
  add('cuff', null, wrist);
  add('hand', null, wrist);
  for (const f of FINGERS) JOINTS[f].forEach((j, i) => add(`${f} ${j}`, `${side} ${i ? `${f} ${JOINTS[f][i - 1]}` : 'hand'}`, wrist.clone().multiply(hand.rest[`${f} ${j}`]))); // prettier-ignore
  // the skin, a little darker in the folds of the palm and lighter there than on the back
  K.at(wrist.clone().multiply(hand.home), () =>
    K.use({ rough: 0.52, metal: 0 }, () => {
      const at = K.P.length / 3;
      for (let i = 0; i < hand.P.length; i += 3) {
        const n = v(hand.N[i], hand.N[i + 1], hand.N[i + 2]),
          k = i / 3,
          palm = clamp(n.x * (side === 'L' ? 1 : -1) * 0.8 + 0.1),
          on = [0, 1, 2, 3].map((q) => [B[hand.named[hand.J[k * 4 + q]]], hand.W[k * 4 + q]]).filter((q) => q[1] > 0),
          sum = on.reduce((s, q) => s + q[1], 0);
        K.corner(v(hand.P[i], hand.P[i + 1], hand.P[i + 2]), n, {
          c: look.skin.map((c, a) => c * (1 + palm * [0.45, 0.62, 0.72][a])),
          on: on.map(([b, w]) => [b, w / sum]),
        });
      }
      for (const i of hand.I) K.I.push(at + i);
    }),
  );
  // the sleeve: folds at the elbow and above the cuff
  const end = -upper - fore + 0.007,
    top = 0.07,
    wave = (z, a) => Math.sin(z * 88 + Math.sin(a * 2 + z * 30) * 1.3) * Math.sin(a + z * 9);
  K.at(base, () => {
    const on = (z) => {
        const bend = smooth(-upper + 0.07, -upper - 0.07, z),
          twist = smooth(-upper - 0.05, end, z);
        return [[B.upper, 1 - bend], [B.fore, bend * (1 - twist)], [B.cuff, bend * twist]].filter((q) => q[1] > 0.001); // prettier-ignore
      },
      sleeve = (u) => lerp(top, end, u),
      wide = (z, a) => {
        const t = (top - z) / (top - end),
          elbow = Math.exp(-(((z + upper) / 0.07) ** 2)),
          low = Math.exp(-(((z - end - 0.05) / 0.045) ** 2));
        return lerp(0.062, 0.0355, t ** 0.85) + wave(z, a) * (0.0012 + elbow * 0.0042 + low * 0.0022) + elbow * 0.004;
      };
    K.use({ c: look.sleeve, rough: 0.86 }, () => {
      K.surf(40, 18, (u, w) => {
        const z = sleeve(u),
          a = w * TURN,
          r = wide(z, a);
        return v(Math.cos(a) * r, Math.sin(a) * r * 0.92, z);
      }, { rv: true, flip: false, more: (u) => ({ on: on(sleeve(u)) }) }); // prettier-ignore
      // the cuff, a double seam and its inside
      const ring = [[0.0355, end + 0.036], [0.0392, end + 0.034], [0.0388, end - 0.004], [0.0375, end - 0.0065], [0.0352, end - 0.0055], [0.0335, end + 0.012]]; // prettier-ignore
      K.surf(ring.length - 1, 20, (u, w) => {
        const [r, z] = ring[Math.round(u * (ring.length - 1))],
          a = w * TURN;
        return v(Math.cos(a) * r, Math.sin(a) * r * 0.93, z);
      }, { rv: true, more: () => ({ c: look.cuff ?? look.sleeve.map((c) => c * 0.72), on: [[B.cuff, 1]] }) }); // prettier-ignore
    });
  });
  // on the wrist: a steel watch on the left, a red and yellow thread on the right, as many people wear it after a puja
  K.at(wrist, () => {
    const loop = (z, r, g, seg, c, extra) => K.use(c, () => K.tube(Array.from({ length: seg }, (_, i) => {
      const a = (i / seg) * TURN;
      return v(Math.cos(a) * 0.0298, Math.sin(a) * 0.0235 - 0.001, z);
    }), r, g, { closed: true, ...extra })); // prettier-ignore
    if (side === 'L')
      K.hang('L hand', () => {
        for (let i = -1; i <= 1; i++) loop(-0.01 + i * 0.0052, 0.0027, 6, 30, { c: [0.5, 0.5, 0.52], rough: 0.32, metal: 1 }); // prettier-ignore
        K.at(move(0, 0.0245, -0.01).multiply(spin('x', -Math.PI / 2)), () => {
          K.use({ c: [0.58, 0.58, 0.6], rough: 0.2, metal: 1 }, () => K.lathe([[0.0172, -0.004], [0.0178, 0.003], [0.0165, 0.0052], [0.0148, 0.0046]], 28)); // prettier-ignore
          K.use({ c: [0.012, 0.014, 0.022], rough: 0.12 }, () =>
            K.lathe(
              [
                [0.0149, 0.0046],
                [0, 0.0046],
              ],
              24,
            ),
          );
          K.use({ c: [0.75, 0.72, 0.6], rough: 0.4 }, () => {
            for (const [a, l, w] of [
              [0.7, 0.0085, 0.0012],
              [-1.9, 0.012, 0.0009],
            ])
              K.at(spin('z', a).multiply(move(0, l / 2, 0.0051)), () => K.brick(w, l, 0.0006));
          });
        });
      });
    else
      K.hang('R hand', () => {
        for (let i = 0; i < 4; i++) loop(-0.013 + i * 0.0026 + (i % 2) * 0.0004, 0.00165, 5, 26, { c: i % 3 === 1 ? [0.75, 0.42, 0.03] : [0.5, 0.012, 0.015], rough: 0.85 }); // prettier-ignore
        K.use({ c: [0.5, 0.012, 0.015], rough: 0.85 }, () => K.tube([[0.012, 0.0225, -0.004], [0.019, 0.027, -0.012], [0.021, 0.0245, -0.024]], 0.0012, 5)); // prettier-ignore
      });
  });
}
export { Vector3 };
