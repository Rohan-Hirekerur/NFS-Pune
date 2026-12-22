// The mirror under the wet streets. Things on layer 1 are drawn by the main camera only.
import { reflector } from 'three/tsl';
import { LIGHT } from '../quality.js';
export function makeReflection(scene, camera) { const r = reflector({ resolutionScale: LIGHT ? 0.28 : 0.42, generateMipmaps: true, bounces: false }); r.target.rotateX(-Math.PI / 2); scene.add(r.target); camera.layers.enable(1); r.reflector.getVirtualCamera(camera).layers.set(0); return r; }
