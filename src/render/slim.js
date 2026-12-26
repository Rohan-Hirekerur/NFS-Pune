// The picture of the city and the mirror under the road keep a dot in 32 bits instead of 64. That is half the data the graphics chip has to carry about, four times over
// because of the smoothed edges, and 9 % of its time on the tablet (docs/history.md). The brightness of lamps still has its whole range; only the steps between two shades are
// coarser, 1.5 % (blue 3 %), and most chips round them down. A fine pattern that stands still on the screen goes in before, so that on average every shade is met and no bands show.
import * as THREE from 'three/webgpu';
import { interleavedGradientNoise, screenCoordinate, vec3, vec4, dFdx, dFdy, step, dot, uint } from 'three/tsl';
import { SLIM } from '../quality.js';
const FORMAT = 'rg11b10ufloat';
export const slim = (target) => {
  // not `format` and `type`: with those three.js leaves alpha out of the shaders too, and glass and smoke need it
  if (SLIM) target.texture.internalFormat = FORMAT;
  return target;
};
if (SLIM) {
  const setup = THREE.NodeMaterial.prototype.setupOutput;
  THREE.NodeMaterial.prototype.setupOutput = function (builder, node) {
    const out = setup.call(this, builder, node);
    if (builder.renderer.getRenderTarget()?.texture.internalFormat !== FORMAT) return out;
    const n = interleavedGradientNoise(screenCoordinate.xy),
      pattern = vec3(n, n.add(1 / 3), n.add(2 / 3)).fract();
    return vec4(out.rgb.mul(pattern.mul(vec3(1 / 88, 1 / 88, 1 / 44)).add(1)), out.a);
  };
}

// Which of the four points inside a dot a cut-out shape covers. The chip can work that out from alpha by itself, but not in this format, and it only counts how many points,
// not which ones. Here the picture the shape is cut from is looked at in each of the four places, so the edge of a leaf runs through the dot as it really does. To follow the
// slope of alpha from one lookup is not enough: leaves are so sharp that it is flat in most dots beside an edge. For a material that only writes depth
class Covered extends THREE.Node {
  static get type() {
    return 'Covered';
  }
  constructor(points) {
    super('vec4');
    this.points = points;
  }
  generate(builder) {
    const points = this.points.build(builder, 'uint');
    builder.addLineFlowCode(`output.${builder.getBuiltin('sample_mask', 'mask', 'u32', 'output')} = ${points}`, this);
    return 'vec4<f32>( 0.0, 0.0, 0.0, 1.0 )';
  }
}
// Where the four points lie, from the middle of the dot, as WebGPU lays them down
export const POINTS = [
  [-0.125, -0.375],
  [0.375, -0.125],
  [-0.375, 0.125],
  [0.125, 0.375],
];
// at: where the middle of the dot lies in the picture. alpha: a node from such a place, a step finer than for the whole dot. least: from which alpha on the shape is there
export function covered(at, alpha, least) {
  const x = dFdx(at).toVar(),
    y = dFdy(at).negate().toVar() /* three.js counts it upwards, the points are counted downwards */,
    four = POINTS.map((p) => alpha(at.add(x.mul(p[0])).add(y.mul(p[1]))));
  return new Covered(uint(dot(step(least, vec4(...four)), vec4(1, 2, 4, 8)).add(0.5)));
}
