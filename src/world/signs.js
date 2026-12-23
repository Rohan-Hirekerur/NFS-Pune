// Number plates drawn at run time. Shop signs and road boards are pictures made by tools/build-signs.mjs.
import * as THREE from 'three/webgpu';
const canvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
};
const done = (c) => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.flipY = false;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
};
export function plateTexture(text) {
  const [c, g] = canvas(512, 128);
  g.fillStyle = '#f4f4ee';
  g.fillRect(0, 0, 512, 128);
  g.strokeStyle = '#111';
  g.lineWidth = 8;
  g.strokeRect(6, 6, 500, 116);
  g.fillStyle = '#111';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '800 74px "DIN Condensed","Arial Narrow",Arial';
  g.fillText(text, 256, 70, 452);
  return done(c);
}
