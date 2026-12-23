// Smooth noise, roughly -1 to 1. Full quality computes it per pixel; Light reads the same kind of pattern from one small tiling texture.
import * as THREE from 'three/webgpu';
import { mx_noise_float, texture, vec2 } from 'three/tsl';
import { LIGHT } from '../quality.js';
const CELLS = 64,
  PX = 512;
function tile() {
  const g = new Float32Array(CELLS * CELLS * 2);
  let s = 9;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < CELLS * CELLS; i++) {
    const a = rnd() * 6.2832;
    g[i * 2] = Math.cos(a);
    g[i * 2 + 1] = Math.sin(a);
  }
  const d = new Uint8Array(PX * PX),
    k = CELLS / PX,
    f = (t) => t * t * t * (t * (t * 6 - 15) + 10),
    dot = (x, y, u, v) => {
      const i = ((y % CELLS) * CELLS + (x % CELLS)) * 2;
      return g[i] * u + g[i + 1] * v;
    };
  for (let j = 0; j < PX; j++)
    for (let i = 0; i < PX; i++) {
      const x = (i + 0.5) * k,
        y = (j + 0.5) * k,
        X = Math.floor(x),
        Y = Math.floor(y),
        u = x - X,
        v = y - Y,
        a = f(u),
        b = f(v),
        n =
          (dot(X, Y, u, v) * (1 - a) + dot(X + 1, Y, u - 1, v) * a) * (1 - b) +
          (dot(X, Y + 1, u, v - 1) * (1 - a) + dot(X + 1, Y + 1, u - 1, v - 1) * a) * b;
      d[j * PX + i] = Math.max(0, Math.min(255, Math.round((n * 1.45 * 0.5 + 0.5) * 255)));
    }
  const t = new THREE.DataTexture(d, PX, PX, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
const T = LIGHT ? tile() : null;
export const noise2 = LIGHT ? (p) => texture(T, p.div(CELLS)).r.mul(2).sub(1) : (p) => mx_noise_float(p);
export const noise3 = LIGHT ? (p) => noise2(p.xy.add(p.z.mul(vec2(0.37, 0.71)))) : (p) => mx_noise_float(p);
