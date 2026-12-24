// The wet ground: asphalt, footpaths and earth, and how they mirror the street.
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
  step,
  fract,
  abs,
  max,
  attribute,
  positionWorld,
  cameraPosition,
  normalLocal,
  transformNormalToView,
  Fn,
  textureSize,
  screenUV,
  renderGroup,
  log2,
} from 'three/tsl';
import { noise2 } from '../noise.js';
import { LIGHT, TOUCH } from '../../quality.js';
import { GRID, WINDOW } from './grid.js';
import { V, tex } from './materials.js';
// --- wet ground. Rough asphalt smears lights towards the viewer, so the mirror image is blurred vertically far more than sideways.
// The mirror image in wet ground: drawn out into long soft streaks, more the rougher the ground is. Real asphalt does this because every grain reflects a slightly different spot. Shifting the image by the grain itself, pixel by pixel,
// gives ragged blocks that change shape in every frame. So the shift comes from a coarse version of the grain, which only bends the streaks a little, and the samples lie so close that they melt into one.
const REACH = 0.18,
  TAPS = LIGHT ? 7 : TOUCH ? 11 : 18; // half the length of a streak on the roughest ground, as a share of the screen's height
const mirrored = (refl, bump, rough) =>
  Fn(() => {
    const at = refl.uvNode.add(bump.mul(0.03)),
      reach = rough.mul(REACH).toVar(),
      gap = reach.mul(2 / TAPS),
      level = log2(
        gap
          .mul(vec2(textureSize(refl, 0)).y)
          .mul(1.33 /* a step is three quarters of a texel, so the grid of the small pictures cancels out */)
          .max(1),
      ).toVar(),
      sum = vec3(0).toVar();
    let all = 0;
    for (let i = 0; i < TAPS; i++) {
      const t = ((i + 0.5) / TAPS) * 2 - 1,
        w = Math.exp(-((1.15 * t) ** 2));
      all += w;
      sum.addAssign(
        refl
          .sample(at.add(vec2(0, reach.mul(t + 0.25))))
          .level(level)
          .rgb.min(vec3(30))
          .mul(w),
      );
    }
    return sum.div(all);
  })();
export const shine = uniform(new THREE.Vector2(0.48, 0.75)).setGroup(renderGroup); // how much of the mirror image shows: on wet asphalt, and in puddles
// edgeTex: how far each square metre of road is from its kerb, for the window around the car (grid.js)
export function groundMaterials(refl, edgeTex, streaks) {
  const A = [tex('asphalt_diff', 1), tex('asphalt_nor'), tex('asphalt_rough')],
    P = [tex('pavers_diff', 1), tex('pavers_nor'), tex('pavers_rough')],
    W = tex('worn_diff', 1),
    S = tex('soil_diff', 1),
    xz = positionWorld.xz;
  const wetSkin = ([diff, nor, rough], scale, tint, wet, road) => {
    const m = new THREE.MeshStandardNodeMaterial(),
      uT = uniform(new THREE.Vector3(...tint)),
      uS = uniform(scale),
      uW = uniform(wet),
      st = xz.mul(uS);
    let base = texture(diff, st)
        .rgb.mul(uT)
        .mul(noise2(xz.mul(0.035)).mul(0.18).add(0.92)),
      gut = float(0),
      smoothTar = float(0);
    if (road) {
      // on a flyover the kerb of the street below does not count: the road brings the distance to its own (`road` in tile.js)
      const own = attribute('pk', 'vec4').w.mul(255),
        e = mix(
          texture(edgeTex, xz.sub(vec2(GRID.x0, GRID.z0)).div(WINDOW)).r.mul(7.97),
          own.sub(64).div(191).mul(7.97),
          step(40, own),
        );
      gut = smoothstep(1.5, 0.15, e);
      base = base.mul(
        mix(vec3(1), vec3(0.62, 0.55, 0.46), smoothstep(1.3, 0.1, e.add(noise2(xz.mul(0.8)).mul(0.5))).mul(0.75)),
      ); // grit and leaves gather by the kerb
      const pk = attribute('pk', 'vec4'),
        k = pk.z.mul(255),
        q = pk.xy,
        is = (n) => step(abs(k.sub(n)), 0.4),
        wear = smoothstep(-0.6, 0.15, noise2(xz.mul(2.3)).add(texture(diff, st).r.sub(0.3))).mul(0.88);
      const white = is(1).add(
          is(6)
            .mul(
              max(
                step(abs(q.x.sub(0.5)), 0.09).mul(step(q.y, 0.62)),
                step(0.6, q.y).mul(step(abs(q.x.sub(0.5)), float(1).sub(q.y).mul(1.15))),
              ),
            )
            .clamp(0, 1),
        ),
        yellow = is(2),
        hump = is(3),
        tar = is(4),
        man = is(5),
        r = q.sub(0.5).length();
      base = mix(base, vec3(0.62), white.mul(wear));
      base = mix(base, vec3(0.62, 0.4, 0.04), yellow.mul(wear));
      base = mix(base, mix(vec3(0.03), vec3(0.6, 0.42, 0.03), step(0.5, fract(q.x.mul(2)))), hump.mul(wear));
      const inTar = tar.mul(step(abs(q.x.sub(0.5)), noise2(xz.mul(3)).mul(0.05).add(0.44)));
      base = mix(base, base.mul(0.42), inTar);
      smoothTar = inTar.mul(0.3);
      base = mix(
        base,
        mix(vec3(0.05), vec3(0.12), step(0.5, fract(q.x.mul(7))).mul(step(0.5, fract(q.y.mul(7))))),
        man.mul(step(r, 0.5)),
      );
    }
    const puddle = smoothstep(
        0.2,
        0.62,
        noise2(xz.mul(0.11))
          .mul(0.75)
          .add(noise2(xz.mul(0.47)).mul(0.3))
          .add(gut.mul(0.45))
          .add(0.06),
      ).mul(uW),
      rg = mix(
        texture(rough, st)
          .g.mul(0.3)
          .add(mix(float(0.42), float(0.1), uW))
          .sub(smoothTar.mul(0.4)),
        float(0.02),
        puddle,
      ),
      nt = texture(nor, st).xy.mul(2).sub(1),
      flat = float(1).sub(puddle.mul(0.96));
    m.colorNode = base.mul(mix(float(0.62), float(0.34), puddle));
    m.roughnessNode = rg.max(0.13);
    m.metalnessNode = float(0);
    m.normalNode = transformNormalToView(normalLocal.add(vec3(nt.x, 0, nt.y).mul(flat.mul(0.9))).normalize());
    /* the texture lies on the ground, so its two directions are east and south */ const up = V().y.negate(),
      F = float(0.05).add(float(0.95).mul(float(1).sub(up.clamp(0, 1)).pow(3.6))); // What bends and blurs a reflection must not change from pixel to pixel, or it crawls with the grain of the ground as the car moves: slopes as broad as a hand, and one roughness for all dry asphalt.
    const near = smoothstep(45, 12, positionWorld.distance(cameraPosition)),
      wave = texture(nor, st).level(5).xy.mul(2).sub(1).mul(near).mul(flat).toVar(),
      dull = mix(
        texture(rough, st)
          .level(12)
          .g.mul(0.3)
          .add(mix(float(0.42), float(0.1), uW)),
        float(0.02),
        puddle,
      );
    const streak = texture(streaks.texture, screenUV.add(wave.mul(0.012))).rgb.mul(mix(float(1), float(0.6), puddle));
    m.emissiveNode = mirrored(refl, wave, dull)
      .add(streak)
      .mul(F.mul(mix(shine.x, shine.y, puddle)).mul(uW));
    m.envNode = vec3(0.034, 0.026, 0.021);
    /* a plain glow: the sky photo has street lamps of its own, which showed up as white pools on wet roads. The mirror supplies the real reflections */ return m;
  };
  const land = new THREE.MeshLambertNodeMaterial(),
    pk = attribute('pk', 'vec4'),
    n = noise2(xz.mul(0.2)),
    n2 = noise2(xz.mul(1.7));
  const conc = texture(W, xz.mul(0.17)).rgb.mul(
      mix(vec3(0.62, 0.55, 0.47), vec3(0.46, 0.45, 0.41), n.mul(0.5).add(0.5)),
    ),
    soil = texture(S, xz.mul(0.3)).rgb,
    grass = mix(vec3(0.045, 0.088, 0.026), vec3(0.1, 0.14, 0.044), n2.mul(0.5).add(0.5)).mul(n.mul(0.3).add(0.9));
  land.colorNode = mix(
    mix(conc, soil.mul(0.6), max(pk.y, smoothstep(0.35, 0.6, n).mul(0.8))),
    mix(soil.mul(0.5), grass, smoothstep(-0.4, 0.2, n2.add(n))),
    pk.x,
  );
  return {
    road: wetSkin(A, 0.28, [0.5, 0.5, 0.53], 1, true),
    walk: wetSkin(P, 0.42, [0.62, 0.55, 0.5], 0.6, false),
    land,
  };
}
