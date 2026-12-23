import * as THREE from 'three/webgpu';
import { GeoCore } from './geo-core.js';
export { rng } from './geo-core.js';
// The same builder, able to turn itself into a BufferGeometry.
export class GeoBuilder extends GeoCore {
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    for (const k in this.extra) g.setAttribute(k, new THREE.Float32BufferAttribute(this.extra[k].d, this.extra[k].n));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}
