// The sky as an object of its own, painted after everything solid. three.js would paint its background first, across the whole screen, and the city then covers most of it.
import * as THREE from 'three/webgpu';
import { vec4, positionLocal, modelViewMatrix, cameraProjectionMatrix } from 'three/tsl';
import { still } from './still.js';
export function skyMesh(colour) {
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }),
    at = cameraProjectionMatrix.mul(vec4(modelViewMatrix.mul(vec4(positionLocal, 0)).xyz, 1)); // stays around the camera
  m.name = 'sky';
  m.colorNode = colour;
  m.vertexNode = at.setZ(at.w); // as far away as anything can be
  const o = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 32), still(m));
  o.name = 'sky';
  o.frustumCulled = false;
  o.matrixAutoUpdate = false;
  o.renderOrder = 1;
  return o;
}
