// The mirror under the wet streets. Things on layer 1 are drawn by the main camera only, things on layer REFLECTED by the mirror only.
import { reflector, uniform, renderGroup, max, float } from 'three/tsl';
import { LIGHT } from '../quality.js';
import { CAP } from '../world/city/emitters.js';
import { slim } from './slim.js';
import { apart } from './even.js';
export const REFLECTED = 2;
// A small lamp in the mirror picture sparkles while the car moves. So the mirror shows lights only up to CAP, and the streaks (streaks.js) add the rest.
const mirrors = new WeakSet(),
  limit = uniform(1e6)
    .setGroup(renderGroup)
    .onRenderUpdate(({ camera }) => (mirrors.has(camera) ? CAP : 1e6));
export const tamed = (glow) => {
  const g = glow.toVar();
  return g.mul(limit.div(max(g.r, g.g, g.b, float(1e-4))).min(1));
};
export function makeReflection(scene, camera) {
  const r = reflector({
    resolutionScale: LIGHT ? 0.28 : 0.42,
    generateMipmaps: true,
    bounces: false,
    samples: 4 /* thin lamps and signs would crawl in puddles without it */,
  });
  r.target.rotateX(-Math.PI / 2);
  scene.add(r.target);
  camera.layers.enable(1);
  const v = r.reflector.getVirtualCamera(camera);
  v.layers.set(0);
  v.layers.enable(REFLECTED);
  mirrors.add(v);
  apart(r.reflector);
  slim(r.reflector.getRenderTarget(v));
  return r;
}
