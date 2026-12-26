// Final image: the city with smoothed edges, bloom, speed blur, then a night grade with teal shadows and warm highlights.
import * as THREE from 'three/webgpu';
import {
  pass,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
  float,
  Fn,
  If,
  smoothstep,
  interleavedGradientNoise,
  screenCoordinate,
  screenSize,
  time,
  hash,
  max,
  dot,
  length,
  log2,
  texture3D,
  textureSize,
  mix,
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { LIGHT, TOUCH } from '../quality.js';
import { FOOT, PEAK, SIZE, chart } from './look.js';
import { slim } from './slim.js';
import { EVEN, even, lift, shine } from './even.js';
// For how much of the time between two pictures the shutter is open in the middle of the picture. 0: it stays sharp there at any speed. ?mid=0 to compare
const MID = LIGHT || new URLSearchParams(globalThis.location?.search).get('mid') === '0' ? 0 : 1;
// scale: how large the city is drawn compared with the screen. Above 1 it is scaled down again, which smooths what multisampling does not.
// How light becomes the colours of the screen (look.js), worked out once, beside the page
export function screenColours() {
  let w;
  return new Promise((yes, no) => {
    w = new Worker(new URL('./look-worker.js', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }) => yes(data);
    w.onerror = (e) => no(new Error(e.message));
    w.postMessage(0);
  })
    .catch(chart) // no worker
    .finally(() => w?.terminate());
}
export function makePipeline(renderer, scene, camera, colours, scale = 1) {
  const U = {
    speed: uniform(0),
    flow: uniform(0), // how far the car moves during one picture, in metres, as far as the middle of the picture shows it
    lens: uniform(new THREE.Vector2(1, 1)), // half the width and height of what the camera sees, one metre ahead
    car: uniform(new THREE.Vector4(0.5, 0.7, 0.1, 0.2)), // where the player's car is in the picture, and half its size
    boost: uniform(0),
    centre: uniform(new THREE.Vector2(0.5, 0.52)),
    exposure: uniform(1),
    fade: uniform(1),
  };
  // Edges are smoothed by 4x multisampling. Computers used to blend earlier frames instead; at speed that fell apart into dots.
  const sp = pass(scene, camera, {
      samples: 4,
      storeMultisampledColorBuffer: false,
      storeMultisampledDepthBuffer: false /* only the smoothed picture is needed afterwards */,
    }),
    seen = sp.getTextureNode('output');
  slim(sp.renderTarget);
  even(renderer, sp);
  sp.setResolutionScale(scale);
  // Speed blur grows towards the edges and leaves the car sharp. The samples lie close together, because gaps between them show as dots around bright lamps; the still middle of the picture needs only one.
  // In the middle, where it is shorter than FEW pixels, it follows what the car really moves in one picture past things that stand ASIDE metres beside its way (#76)
  const ASIDE = 8,
    FEW = 4,
    TAPS = LIGHT ? 6 : TOUCH ? 14 : 24,
    blurred = Fn(() => {
      const p = uv(),
        d = p.sub(U.centre),
        off = length(d.mul(vec2(1.25, 1))),
        k = smoothstep(0.14, 0.75, off)
          .mul(U.speed.mul(0.085).add(U.boost.mul(0.075)))
          .toVar(),
        clear = smoothstep(1, 1.35, length(p.sub(U.car.xy).div(U.car.zw))),
        px = length(d.mul(screenSize)),
        mid = U.flow
          .mul(length(d.mul(2).mul(U.lens)))
          .div(ASIDE)
          .min(float(FEW - 0.5).div(px.max(1)))
          .mul(smoothstep(0.4, 0.2, off)) // farther out the blur above takes over, as it always was
          .mul(clear)
          .toVar(),
        long = px.mul(max(k, mid)),
        sum = vec3(0).toVar();
      If(long.greaterThan(0.15).and(long.lessThan(FEW)), () => {
        const s = d.mul(max(k, mid)).div(FEW);
        for (let i = 0; i < FEW; i++) sum.addAssign(lift(seen.sample(p.sub(s.mul(i + 0.5))).level(0).rgb).min(vec3(6)));
        sum.divAssign(FEW);
      })
        .ElseIf(long.greaterThanEqual(FEW), () => {
          const n = interleavedGradientNoise(screenCoordinate.xy);
          for (let i = 0; i < TAPS; i++)
            sum.addAssign(lift(seen.sample(p.sub(d.mul(k).mul(float(i).add(n).div(TAPS)))).level(0).rgb).min(vec3(6)));
          sum.divAssign(TAPS);
        })
        .Else(() => {
          sum.assign(lift(seen.sample(p).level(0).rgb));
        });
      return vec4(sum, 1);
    })();
  // The glow is worked out on a smaller picture. Neighbouring dots are lifted before they are mixed there, or neon would hardly shine
  const shining = Fn(() => {
    if (!EVEN) return vec4(seen.rgb, 1);
    const size = vec2(textureSize(seen.level(0))).toVar(),
      p = uv().mul(size).sub(0.5).toVar(),
      f = p.fract().toVar(),
      at = (x, y) =>
        seen
          .sample(
            p
              .floor()
              .add(vec2(x + 0.5, y + 0.5))
              .div(size),
          )
          .level(0)
          .rgb.toVar(),
      [a, b, c, d] = shine([at(0, 0), at(1, 0), at(0, 1), at(1, 1)]);
    return vec4(mix(mix(a, b, f.x), mix(c, d, f.x), f.y), 1);
  })();
  const glow = bloom(shining, 0.55, 0.62, 1.0);
  if (LIGHT) glow.setResolutionScale(0.3);
  // The colours of the screen are only looked up here
  const table = new THREE.Data3DTexture(colours, SIZE, SIZE, SIZE);
  table.type = THREE.HalfFloatType;
  table.minFilter = table.magFilter = THREE.LinearFilter;
  table.needsUpdate = true;
  const graded = Fn(() => {
    const p = uv(),
      d = p.sub(0.5),
      c = blurred.rgb.add(glow.rgb).mul(U.exposure).toVar();
    const at = log2(c.clamp(0, PEAK).mul(FOOT).add(1)).div(Math.log2(1 + PEAK * FOOT)),
      o = texture3D(table, at.mul((SIZE - 1) / SIZE).add(0.5 / SIZE))
        .level(0)
        .rgb.toVar();
    o.mulAssign(float(1).sub(dot(d, d).mul(0.95)));
    o.addAssign(
      hash(screenCoordinate.x.add(screenCoordinate.y.mul(1913)).add(time.mul(60).floor().mul(77)))
        .sub(0.5)
        .mul(0.022),
    );
    return vec4(max(o, 0).mul(U.fade), 1);
  })();
  const rp = new THREE.RenderPipeline(renderer);
  rp.outputColorTransform = false;
  rp.outputNode = graded;
  return { rp, U, scenePass: sp, glow, mid: MID };
}
