// Final image: temporal AA, bloom, speed blur, then a night grade with teal shadows and warm highlights.
import * as THREE from 'three/webgpu';
import { pass, mrt, output, velocity, uniform, uv, vec2, vec3, vec4, float, Fn, mix, smoothstep, renderOutput, interleavedGradientNoise, screenCoordinate, time, hash, max, dot, length } from 'three/tsl';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { taau } from 'three/addons/tsl/display/TAAUNode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { LIGHT, MSAA } from '../quality.js';
// scale < 1 renders the scene smaller and rebuilds full resolution from previous frames
export function makePipeline(renderer, scene, camera, scale = 1) {
  const U = { speed: uniform(0), boost: uniform(0), centre: uniform(new THREE.Vector2(0.5, 0.52)), exposure: uniform(1), fade: uniform(1) };
  // edges are smoothed either by 4x multisampling or by blending previous frames
  const sp = pass(scene, camera, MSAA ? { samples: 4, storeMultisampledColorBuffer: false, storeMultisampledDepthBuffer: false /* only the smoothed picture is needed afterwards */ } : {}); if (!MSAA) sp.setMRT(mrt({ output, velocity })); sp.setResolutionScale(scale);
  const col = sp.getTextureNode('output'), aa = MSAA ? col : (scale < 1 ? taau : traa)(col, sp.getTextureNode('depth'), sp.getTextureNode('velocity'), camera), aaTex = aa.getTextureNode ? aa.getTextureNode() : aa;
  // speed blur grows towards the edges and leaves the car sharp
  const blurred = Fn(() => { const p = uv(), d = p.sub(U.centre), r = length(d.mul(vec2(1.25, 1))), k = smoothstep(0.14, 0.75, r).mul(U.speed.mul(0.085).add(U.boost.mul(0.075))), n = interleavedGradientNoise(screenCoordinate.xy), acc = vec3(0).toVar(), N = LIGHT ? 5 : 9; for (let i = 0; i < N; i++) { const t = float(i).add(n).div(N); acc.addAssign(aaTex.sample(p.sub(d.mul(k).mul(t))).rgb); } return vec4(acc.div(N), 1); })();
  const glow = bloom(aaTex, 0.55, 0.62, 1.0); if (LIGHT) glow.setResolutionScale(0.3);
  const graded = Fn(() => {
    const p = uv(), d = p.sub(0.5), c = blurred.rgb.add(glow.rgb).mul(U.exposure).toVar(); const o = renderOutput(vec4(c, 1), THREE.ACESFilmicToneMapping, THREE.SRGBColorSpace).rgb.toVar();
    const l = dot(o, vec3(0.299, 0.587, 0.114)); o.assign(mix(vec3(l), o, 1.14)); o.addAssign(mix(vec3(-0.012, 0.012, 0.022), vec3(0.022, 0.008, -0.02), smoothstep(0.05, 0.6, l)));
    o.mulAssign(float(1).sub(dot(d, d).mul(0.95))); o.addAssign(hash(screenCoordinate.x.add(screenCoordinate.y.mul(1913)).add(time.mul(60).floor().mul(77))).sub(0.5).mul(0.022)); return vec4(max(o, 0).mul(U.fade), 1); })();
  const rp = new THREE.RenderPipeline(renderer); rp.outputColorTransform = false; rp.outputNode = graded; return { rp, U, scenePass: sp, glow };
}
