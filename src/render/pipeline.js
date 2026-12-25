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
  time,
  hash,
  max,
  dot,
  length,
  log2,
  texture3D,
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { LIGHT, TOUCH } from '../quality.js';
import { FOOT, PEAK, SIZE, chart } from './look.js';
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
  sp.setResolutionScale(scale);
  // Speed blur grows towards the edges and leaves the car sharp. The samples lie close together, because gaps between them show as dots around bright lamps; the still middle of the picture needs only one.
  const TAPS = LIGHT ? 6 : TOUCH ? 14 : 24,
    blurred = Fn(() => {
      const p = uv(),
        d = p.sub(U.centre),
        k = smoothstep(0.14, 0.75, length(d.mul(vec2(1.25, 1))))
          .mul(U.speed.mul(0.085).add(U.boost.mul(0.075)))
          .toVar(),
        sum = vec3(0).toVar();
      If(k.greaterThan(0.0004), () => {
        const n = interleavedGradientNoise(screenCoordinate.xy);
        for (let i = 0; i < TAPS; i++)
          sum.addAssign(
            seen
              .sample(p.sub(d.mul(k).mul(float(i).add(n).div(TAPS))))
              .level(0)
              .rgb.min(vec3(6)),
          );
        sum.divAssign(TAPS);
      }).Else(() => {
        sum.assign(seen.sample(p).level(0).rgb);
      });
      return vec4(sum, 1);
    })();
  const glow = bloom(seen, 0.55, 0.62, 1.0);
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
  return { rp, U, scenePass: sp, glow };
}
