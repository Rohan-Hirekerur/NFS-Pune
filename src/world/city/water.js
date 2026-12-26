// The river: black water that carries the lamps of both banks, and rafts of water hyacinth along its edges.
// It has no mirror of its own. The picture in the wet road (reflection.js) is of the same things, only mirrored in another plane, some metres higher. So every pixel of water asks where the
// thing that it shows would stand in that picture: it follows its own reflected ray to something SCENE metres away and looks there. What is not in the picture fades into the glow of the sky.
import * as THREE from 'three/webgpu';
import {
  uniform,
  texture,
  vec2,
  vec3,
  vec4,
  float,
  mix,
  smoothstep,
  max,
  min,
  dot,
  Fn,
  positionWorld,
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  screenUV,
  textureSize,
  log2,
} from 'three/tsl';
import { noise2 } from '../noise.js';
import { LIGHT, TOUCH } from '../../quality.js';
import { time } from './materials.js';
const TAPS = LIGHT ? 3 : TOUCH ? 5 : 7, // looks into the picture for each pixel, one above the other: small waves draw every light out into a streak
  SCENE = 75, // metres from the water to what it shows: about the other bank
  PX = 128; // of the picture of the waves
export const flow = uniform(new THREE.Vector2(0.77, -0.64)); // the way it runs
// Small waves as slopes, the same on all four sides: a sum of sines whose lengths fit into the picture
function waves() {
  const d = new Uint8Array(PX * PX * 4),
    W = [];
  let s = 77;
  const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 26; i++) {
    const k = 2 + rnd() * 9,
      a = rnd() * 6.2832;
    W.push([Math.round(Math.cos(a) * k), Math.round(Math.sin(a) * k), rnd() * 6.2832, 1 / Math.max(2, k)]);
  }
  for (let j = 0; j < PX; j++)
    for (let i = 0; i < PX; i++) {
      let x = 0,
        z = 0;
      for (const [u, v, p, a] of W) {
        const c = Math.cos(((u * i + v * j) / PX) * 6.2832 + p) * a;
        x += c * u;
        z += c * v;
      }
      const o = (j * PX + i) * 4;
      d[o] = Math.max(0, Math.min(255, 128 + x * 14));
      d[o + 1] = Math.max(0, Math.min(255, 128 + z * 14));
      d[o + 3] = 255;
    }
  const t = new THREE.DataTexture(d, PX, PX);
  Object.assign(t, {
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    magFilter: THREE.LinearFilter,
    minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: true,
    anisotropy: 4,
    needsUpdate: true,
  });
  return t;
}
// refl: the mirror in the road. streaks: the long lights beside it, whose `plane` is the plane of that mirror. pond: those of the river itself
export function waterMaterial(refl, streaks, pond) {
  const m = new THREE.MeshBasicNodeMaterial(),
    map = waves(),
    xz = positionWorld.xz,
    slope = (size, speed, turn) =>
      texture(map, (turn ? vec2(xz.y.negate(), xz.x) : xz).div(size).sub(flow.mul(time.mul(speed / size)))).xy.sub(0.5);
  m.colorNode = Fn(() => {
    const ray = positionWorld.sub(cameraPosition).toVar(),
      far = ray.length().toVar(),
      view = ray.div(far).toVar(),
      // at a distance a pixel holds many waves: they no longer bend the picture, they only draw it out
      calm = smoothstep(140, 12, far).toVar(),
      ripple = slope(5.3, 0.35, false)
        .add(slope(13.7, 0.6, true).mul(0.8))
        .mul(mix(float(0.035), float(0.1), calm))
        .toVar(),
      n = vec3(ripple.x, 1, ripple.y).normalize().toVar(),
      r = view.sub(n.mul(dot(view, n).mul(2))).toVar(),
      up = max(r.y, 0.012).toVar(),
      // what it shows, as a place in the world, and where that place is in the picture of the wet road
      spot = positionWorld.add(vec3(r.x, up, r.z).mul(float(SCENE).div(max(r.xz.length(), 0.2)))).toVar(),
      plane = streaks.plane,
      above = max(dot(plane.xyz, spot).sub(plane.w), 0.25).toVar(),
      base = spot.sub(plane.xyz.mul(dot(plane.xyz, spot).sub(plane.w))).toVar(),
      clip = cameraProjectionMatrix
        .mul(cameraViewMatrix)
        .mul(vec4(base.sub(plane.xyz.mul(above)), 1))
        .toVar(),
      uv = clip.xy.div(max(clip.w, 0.1)).mul(vec2(0.5, -0.5)).add(0.5).toVar(),
      // from the side one sees the sky and the lamps in water, from above mostly the dark below
      flat = float(1).sub(max(view.y.negate(), 0)).toVar(),
      shine = mix(float(0.16), float(0.95), flat.mul(flat).mul(flat)).toVar(),
      reach = mix(float(0.05), float(0.014), calm).toVar(),
      gap = reach.mul(2 / TAPS),
      level = log2(
        gap
          .mul(vec2(textureSize(refl, 0)).y)
          .mul(1.33)
          .max(1),
      ).toVar(),
      sum = vec3(0).toVar();
    let all = 0;
    for (let i = 0; i < TAPS; i++) {
      const t = ((i + 0.5) / TAPS) * 2 - 1,
        w = Math.exp(-((1.15 * t) ** 2)),
        at = uv.add(vec2(0, reach.mul(t)));
      all += w;
      sum.addAssign(refl.sample(vec2(at.x.oneMinus(), at.y)).level(level).rgb.min(vec3(30)).mul(w));
    }
    const seen = min(uv.x, uv.x.oneMinus())
        .mul(9)
        .clamp(0, 1)
        .mul(min(uv.y, uv.y.oneMinus()).mul(9).clamp(0, 1))
        .toVar(),
      streak = texture(pond.texture, screenUV.add(ripple.mul(0.16))).rgb,
      sky = vec3(0.02, 0.0165, 0.016).mul(up.mul(0.8).add(0.5)), // the orange haze over the city
      picture = mix(sky, sum.div(all), seen).add(streak),
      // rafts of hyacinth, thicker in some reaches than in others. They lie still, and nothing shines in them
      raft = noise2(xz.mul(0.045)).add(noise2(xz.mul(0.31)).mul(0.35)),
      green = smoothstep(0.34, 0.42, raft).toVar(),
      leaf = noise2(xz.mul(2.3)).mul(0.5).add(0.5),
      weed = mix(vec3(0.004, 0.007, 0.0025), vec3(0.016, 0.027, 0.009), leaf);
    return mix(vec3(0.0035, 0.0045, 0.0042).add(picture.mul(shine)), weed, green);
  })();
  return m;
}
