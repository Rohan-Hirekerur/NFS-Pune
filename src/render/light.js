// The light that was worked out beforehand (tools/area/light.mjs), for a window of eight squares of the city around the car: what shops, boards, neon, the sky and lit
// walls give, and how much of the lamps' own light arrives. The lamps themselves are computed in streetlights.js. Only flat pictures, because phones read
// 3D textures slowly: one for the ground, and one with four layers for whatever stands up, at 1, 4, 9 and 16 m above the ground.
// Squares arrive ready from the worker (`light` in src/world/city/worker.js), and only the piece that is new goes to the graphics chip.
import * as THREE from 'three/webgpu';
import { If, texture, positionWorld, positionView, normalWorld, normalWorldGeometry, varying, vec2, vec4, float, int, mix } from 'three/tsl'; // prettier-ignore
import { GRID, TILE } from '../world/city/grid.js';
import { SHADE, AIR, LAYERS, LEVELS } from '../world/city/light-file.js';
export const BAKED = new URLSearchParams(globalThis.location?.search).get('light') !== '0'; // ?light=0 leaves it out, to compare
export const WIDE = 8; // squares along the window. Squares that share a place are 1,024 m apart, and one sees 430 m
const MOST = 12, // the strongest light that can be written down
  SPAN = WIDE * TILE,
  NEAR = 48, // metres up to which the light at two heights is always mixed
  LOW = 0.3, // how much of the light one metre up arrives at the very foot of a wall
  mod = (v) => ((v % WIDE) + WIDE) % WIDE;
export const placeOf = (i, j) => mod(j) * WIDE + mod(i); // where a square lies in the window
// Nothing is kept on this side: the graphics chip makes the picture empty, and write() fills it piece by piece
const empty = (t, minFilter) => {
  Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter }); // prettier-ignore
  t.source.dataReady = false;
  t.needsUpdate = true;
  return t;
};
export class BakedLight {
  constructor(renderer) {
    this.renderer = renderer;
    const G = WIDE * SHADE,
      A = WIDE * AIR;
    this.dots = new THREE.DataTexture(null, G, G);
    this.dots.mipmaps = Array.from({ length: LEVELS }, (_, l) => ({ data: null, width: G >> l, height: G >> l }));
    empty(this.dots, THREE.LinearMipmapLinearFilter);
    this.layers = empty(new THREE.DataArrayTexture(null, A, A, LAYERS), THREE.LinearFilter);
    this.high = empty(new THREE.DataTexture(null, A, A, THREE.RedFormat, THREE.HalfFloatType), THREE.LinearFilter);
  }
  // One square of the city takes its place in the window: ground, air and high as the worker gives them
  put(i, j, { ground, air, high }) {
    const [x, y] = [mod(i), mod(j)];
    ground.forEach((d, l) =>
      this.write(this.dots, (x * SHADE) >> l, (y * SHADE) >> l, 0, l, SHADE >> l, SHADE >> l, d),
    );
    this.write(this.layers, x * AIR, y * AIR, 0, 0, AIR, AIR, air, LAYERS);
    this.write(this.high, x * AIR, y * AIR, 0, 0, AIR, AIR, high);
  }
  // Writes a piece of a texture, w x h dots at x, y, on n layers from z. three.js only knows how to send all of it
  write(t, x, y, z, level, w, h, data, n = 1) {
    const { renderer } = this,
      B = renderer.backend;
    if (!B.get(t).textureGPU && !B.get(t).texture) renderer.initTexture(t);
    const d = B.get(t);
    if (B.device)
      return B.device.queue.writeTexture(
        { texture: d.texture, mipLevel: level, origin: [x, y, z] },
        data,
        { bytesPerRow: data.byteLength / (h * n), rowsPerImage: h },
        [w, h, n],
      );
    const { gl, state } = B;
    state.bindTexture(d.glTextureType, d.textureGPU);
    state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    state.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    if (t.isDataArrayTexture) gl.texSubImage3D(d.glTextureType, level, x, y, z, w, h, n, d.glFormat, d.glType, data);
    else gl.texSubImage2D(d.glTextureType, level, x, y, w, h, d.glFormat, d.glType, data);
    state.unbindTexture();
  }
  // --- in the shader: soft light (rgb) and the share of the lamps' light (a) at the place that is being drawn
  _place(p) {
    return p.xz.sub(vec2(GRID.x0, GRID.z0)).div(SPAN);
  }
  _above() {
    return positionWorld.y.sub(varying(texture(this.high, this._place(positionWorld)).level(0).r));
  }
  _light(v) {
    return vec4(v.rgb.mul(v.rgb).mul(MOST), v.a);
  }
  ground() {
    return this._light(texture(this.dots, this._place(positionWorld)));
  }
  // of the ground, what lies on a flyover has the light of the air there. ground: what ground() gave
  deck(ground) {
    const above = this._above().toVar();
    If(above.greaterThan(2), () => {
      ground.assign(this.air(above));
    });
    return ground;
  }
  // the light in the air, between the two layers beside this height
  air(above = this._above()) {
    // a step away from the wall, so that the dark inside of the house does not count
    const at = this._place(positionWorld.add(normalWorldGeometry.mul(1.2))).toVar(),
      t = above
        .add(normalWorld.y.mul(1.2))
        .max(0)
        .sqrt()
        .sub(1)
        .clamp(0, LAYERS - 1)
        .toVar(),
      low = t
        .floor()
        .min(LAYERS - 2)
        .toVar(),
      // The farther away, the narrower the strip between two heights in which both are read
      f = t.sub(low).sub(0.5).mul(positionView.z.negate().div(NEAR).max(1.15)).add(0.5).clamp(0, 1).toVar(),
      layer = (k) => texture(this.layers, at).depth(int(k)).level(0),
      v = layer(low.add(f.greaterThanEqual(1).select(1, 0))).toVar();
    If(f.greaterThan(0).and(f.lessThan(1)), () => {
      v.assign(mix(v, layer(low.add(1)), f));
    });
    const l = this._light(v).toVar();
    // what faces the sky gets a little more of it than what faces the ground. And the foot of a wall, or a kerb, sees mostly the dark road beside it
    const foot = mix(
      normalWorld.y
        .max(0)
        .mul(1 - LOW)
        .add(LOW),
      1,
      above.clamp(0, 1),
    );
    return vec4(l.rgb.mul(normalWorld.y.mul(0.25).add(float(0.95))).mul(foot), l.a);
  }
}
