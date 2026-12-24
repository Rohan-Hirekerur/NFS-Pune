// The light that was worked out beforehand (tools/area/light.mjs), for a window of eight squares of the city around the car: what shops, boards, neon, the sky and lit
// walls give, and how much of the lamps' own light arrives. The lamps themselves are computed in streetlights.js. Only flat pictures, because phones read
// 3D textures slowly: one for the ground, and one with four layers for whatever stands up, at 1, 4, 9 and 16 m above the ground.
import * as THREE from 'three/webgpu';
import {
  Fn,
  If,
  texture,
  uniform,
  renderGroup,
  positionWorld,
  normalWorld,
  normalWorldGeometry,
  varying,
  vec2,
  vec4,
  float,
  int,
  mix,
} from 'three/tsl';
import { GRID, TILE } from '../world/city/grid.js';
export const BAKED = new URLSearchParams(globalThis.location?.search).has('light'); // a trial: ?light=1
const WIDE = 8, // squares along the window. Squares that share a place are 1,024 m apart, and one sees 430 m
  SOFT = 128,
  SHADE = 256,
  AIR = 64,
  LAYERS = 4,
  MOST = 12,
  SPAN = WIDE * TILE,
  REP = THREE.RepeatWrapping,
  mod = (v) => ((v % WIDE) + WIDE) % WIDE,
  OPEN = [29, 35, 45]; // what an open field at night gets from the sky, as it is written down
export class BakedLight {
  constructor() {
    const G = WIDE * SHADE,
      A = WIDE * AIR,
      fill = (n) => {
        const d = new Uint8Array(n * 4);
        for (let i = 0; i < d.length; i += 4) d.set([...OPEN, 255], i);
        return d;
      };
    this.ground = Object.assign(new THREE.DataTexture(fill(G * G), G, G), {
      wrapS: REP,
      wrapT: REP,
      magFilter: THREE.LinearFilter,
      minFilter: THREE.LinearMipmapLinearFilter,
      generateMipmaps: true,
      needsUpdate: true,
    });
    this.air = Object.assign(new THREE.DataArrayTexture(fill(A * A * LAYERS), A, A, LAYERS), {
      wrapS: REP,
      wrapT: REP,
      magFilter: THREE.LinearFilter,
      minFilter: THREE.LinearFilter,
      needsUpdate: true,
    });
    this.high = Object.assign(
      new THREE.DataTexture(new Uint16Array(A * A), A, A, THREE.RedFormat, THREE.HalfFloatType),
      { wrapS: REP, wrapT: REP, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true },
    );
    const set = (v) => uniform(v).setGroup(renderGroup);
    this.on = set(1);
    this.gain = set(1.3); // how strong the soft light is
    this.city = set(1); // how much of the glow of the city around stays (the sky photo), where the place is open
    this.least = set(0.35); // what always arrives of a lamp: light that finds a way through leaves and round corners
  }
  // One square of the city takes its place in the window
  put(i, j, { soft, shade, air, high }) {
    const g = this.ground.image.data,
      G = WIDE * SHADE,
      A = WIDE * AIR,
      gx = mod(i) * SHADE,
      gz = mod(j) * SHADE;
    for (let r = 0; r < SHADE; r++)
      for (let c = 0; c < SHADE; c++) {
        // the soft light is known for every metre only: between two of its dots, a mix of both
        const o = ((gz + r) * G + gx + c) * 4,
          y = Math.max(0, Math.min(SOFT - 1.001, r / 2 - 0.25)),
          x = Math.max(0, Math.min(SOFT - 1.001, c / 2 - 0.25)),
          a = Math.floor(y),
          b = Math.floor(x),
          v = y - a,
          u = x - b,
          k = (a * SOFT + b) * 3;
        for (let q = 0; q < 3; q++)
          g[o + q] =
            (soft[k + q] * (1 - u) + soft[k + 3 + q] * u) * (1 - v) +
            (soft[k + SOFT * 3 + q] * (1 - u) + soft[k + SOFT * 3 + 3 + q] * u) * v;
        g[o + 3] = shade[r * SHADE + c];
      }
    for (let l = 0; l < LAYERS; l++)
      for (let r = 0; r < AIR; r++) {
        const from = (l * AIR + r) * AIR * 4;
        this.air.image.data.set(
          air.subarray(from, from + AIR * 4),
          (l * A * A + (mod(j) * AIR + r) * A + mod(i) * AIR) * 4,
        );
      }
    for (let r = 0; r < AIR; r++)
      for (let c = 0; c < AIR; c++)
        this.high.image.data[(mod(j) * AIR + r) * A + mod(i) * AIR + c] = THREE.DataUtils.toHalfFloat(
          high[r * AIR + c],
        );
    this.ground.needsUpdate = this.air.needsUpdate = this.high.needsUpdate = true;
  }
  async load(file) {
    const b = await (await fetch(file)).arrayBuffer(),
      { squares } = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 0, 4096)));
    let o = 4096;
    const take = (n) => new Uint8Array(b, (o += n) - n, n);
    for (const [i, j] of squares)
      this.put(i, j, {
        soft: take(SOFT * SOFT * 3),
        shade: take(SHADE * SHADE),
        air: take(AIR * AIR * LAYERS * 4),
        high: new Float32Array(take(AIR * AIR * 4).slice().buffer),
      });
    return squares.length;
  }
  // Soft light (rgb) and the share of the lamps' light (a) at the place that is being drawn. flat: it lies on the ground, or on a flyover
  here(flat) {
    const place = (p) => p.xz.sub(vec2(GRID.x0, GRID.z0)).div(SPAN),
      light = (v) => vec4(v.rgb.mul(v.rgb).mul(MOST), v.a),
      above = positionWorld.y.sub(varying(texture(this.high, place(positionWorld)).level(0).r));
    // the light in the air, between the two layers beside this height
    const air = () => {
      // a step away from the wall, so that the dark inside of the house does not count
      const at = positionWorld.add(normalWorldGeometry.mul(1.2)),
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
        layer = (k) =>
          texture(this.air, place(at))
            .depth(int(low.add(k)))
            .level(0),
        v = light(mix(layer(0), layer(1), t.sub(low))).toVar();
      // what faces the sky gets a little more of it than what faces the ground
      return vec4(v.rgb.mul(normalWorld.y.mul(0.25).add(float(0.95))), v.a);
    };
    return Fn(() => {
      if (!flat) return air();
      const v = light(texture(this.ground, place(positionWorld))).toVar();
      // with braces: what the function gives back would count as a return out of the shader
      If(above.greaterThan(2), () => {
        v.assign(air());
      });
      return v;
    })();
  }
}
