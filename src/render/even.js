// Smooth edges beside bright things. The chip averages the four points of a dot as plain light, where a lamp or a lit wall outweighs a dark leaf in front of it by far. The dot
// comes out nearly as bright as the wall, and the edge looks like stairs. So the city is drawn with its light pressed together, from 0 to 1, about as the screen will show it.
// The average is taken of that, and whoever reads the picture lifts it again. Light of strength 1 is pressed to a half: with less, lamps get a dark rim, with more the stairs come back.
import * as THREE from 'three/webgpu';
import { context, float, max, mix, smoothstep, vec4 } from 'three/tsl';
import { SLIM } from '../quality.js';
export const EVEN = SLIM && new URLSearchParams(globalThis.location?.search).get('even') !== '0'; // ?even=0 to compare
const HALF = 1 / 256, // half the finest step just below 1 in 32 bits (slim.js). Chips round down there, which would cost a strong lamp up to a third of its light
  most = (c) => max(c.r, c.g, c.b),
  up = (m) =>
    float(1).div(
      float(1 - HALF)
        .sub(m)
        .max(HALF),
    ); // by how much a dot is lifted
export const press = (c) => c.div(most(c).add(1));
export const lift = (c) => (EVEN ? c.mul(up(most(c))) : c);
// Four neighbouring dots, lifted for the glow. A dot that a lamp fills only in part has lost most of its light. If the one beside it lies on the lamp, it tells how strong that is
export function shine(four) {
  const m = four.map((c) => most(c).toVar()),
    lamp = up(max(...m)).toVar();
  return four.map((c, i) => c.mul(mix(up(m[i]), lamp, smoothstep(0.35, 0.75, m[i]))));
}
let plain;
// pass: the picture of the city
export function even(renderer, pass) {
  if (!EVEN) return;
  plain = renderer.contextNode;
  pass.contextNode = context({
    getOutput: (node, builder) => {
      if (node.type === 'Covered' || builder.renderer.getRenderTarget() !== pass.renderTarget) return node;
      const out = node.toVar();
      return builder.material.adds ? vec4(press(out.rgb.mul(out.a)), 1) : vec4(press(out.rgb), out.a);
    },
  });
}
// For a material that adds light to what is behind it, seen by the main camera only: the brighter it is there already, the less the same light changes
export function adds(m) {
  if (!EVEN) {
    m.blending = THREE.AdditiveBlending;
    return;
  }
  m.adds = true;
  m.blending = THREE.CustomBlending;
  m.blendSrc = THREE.OneMinusDstColorFactor;
  m.blendDst = THREE.OneFactor;
}
// The mirror is drawn in the middle of the picture, and stays plain light. Its shaders are kept apart by the context
export function apart(node) {
  if (!EVEN) return;
  const before = node.updateBefore;
  node.updateBefore = function (frame) {
    const r = frame.renderer,
      own = r.contextNode;
    r.contextNode = plain ?? own;
    try {
      return before.call(this, frame);
    } finally {
      r.contextNode = own;
    }
  };
}
