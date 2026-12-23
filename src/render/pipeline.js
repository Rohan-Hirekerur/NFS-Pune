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
  mix,
  smoothstep,
  renderOutput,
  interleavedGradientNoise,
  screenCoordinate,
  time,
  hash,
  max,
  dot,
  length,
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { LIGHT, TOUCH } from '../quality.js';
// scale: how large the city is drawn compared with the screen. Above 1 it is scaled down again, which smooths what multisampling does not.
export function makePipeline(renderer, scene, camera, scale = 1) {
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
  const graded = Fn(() => {
    const p = uv(),
      d = p.sub(0.5),
      c = blurred.rgb.add(glow.rgb).mul(U.exposure).toVar();
    const o = renderOutput(vec4(c, 1), THREE.ACESFilmicToneMapping, THREE.SRGBColorSpace).rgb.toVar();
    const l = dot(o, vec3(0.299, 0.587, 0.114));
    o.assign(mix(vec3(l), o, 1.14));
    o.addAssign(mix(vec3(-0.012, 0.012, 0.022), vec3(0.022, 0.008, -0.02), smoothstep(0.05, 0.6, l)));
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
