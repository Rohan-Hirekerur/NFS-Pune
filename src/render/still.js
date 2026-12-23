// Less work per frame for what never changes. three.js expects anything with a node material to change on every frame, and prepares all of it again
// each time: matrices, buffers, pictures. Streets and buildings only need what the whole picture shares, such as the camera and the headlights.
// For materials whose own values stay the same; a value that changes over time belongs in renderGroup. Pictures may still arrive late or change size.
import * as THREE from 'three/webgpu';
const FULL = 2; // RenderObjectRefreshType.FULL, which three.js does not export
class StillObserver extends THREE.NodeMaterialObserver {
  constructor(builder) {
    super(builder);
    this.hasNode = false;
    this.round = 0;
    this.pictures = [];
    this.first = false;
  }
  hasDynamicInstancing() {
    return false;
  } // the version of the instances tells when they change
  // true when a picture has loaded or was made again in another size since the last look
  changed(object) {
    let n = 0,
      any = false;
    for (const g of object.getBindings())
      for (const b of g.bindings)
        if (b.isSampledTexture) {
          const t = b.textureNode?.value ?? b.texture,
            v = t.version + this.getTextureData(t)._version,
            p = (this.pictures[n++] ??= {});
          if (p.t !== t || p.v !== v) {
            p.t = t;
            p.v = v;
            any = true;
          }
        }
    return any;
  }
  needsRefresh(object, frame) {
    if (this.renderId !== frame.renderId) {
      super.needsRefresh(object, frame);
      this.first = true;
      return FULL;
    } // the first one brings everything shared up to date, the mirror picture included
    if (this.first) {
      this.first = false;
      if (this.changed(object)) this.round++;
    }
    const type = super.needsRefresh(object, frame),
      d = this.getRenderObjectData(object);
    if (d.round === this.round) return type;
    d.round = this.round;
    return FULL;
  }
}
export const still = (material) => {
  material.setupObserver = (builder) => new StillObserver(builder);
  return material;
};
