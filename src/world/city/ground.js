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
  min,
  int,
  hash,
  fwidth,
  varying,
  uniformArray,
  attribute,
  positionWorld,
  cameraPosition,
  normalLocal,
  transformNormalToView,
  Fn,
  If,
  textureSize,
  screenUV,
  renderGroup,
  log2,
} from 'three/tsl';
import { noise2 } from '../noise.js';
import { LIGHT, TOUCH } from '../../quality.js';
import { packed } from '../../render/pack.js';
import { rings } from '../../render/rain.js';
import { GRID, WINDOW } from './grid.js';
import { V, tex } from './materials.js';
import { LAYERS, ROADS, WALKS, SIDE, SLAB, FINE, TURNS, DECK, OLD, FRESH, STONY, CONCRETE, BLOCKS } from './paving.js';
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
// All roads and footpaths in two pictures with many layers: colour with roughness, and which way the surface leans. They arrive later than the materials, like every
// other picture, and are taken apart beside the page (layers.js)
function layers() {
  const make = () => {
      const t = new THREE.DataArrayTexture(null, SIDE, SIDE, LAYERS.length);
      return Object.assign(t, {
        wrapS: THREE.RepeatWrapping,
        wrapT: THREE.RepeatWrapping,
        magFilter: THREE.LinearFilter,
        minFilter: THREE.LinearMipmapLinearFilter,
        generateMipmaps: true,
        anisotropy: 8,
      });
    },
    colour = make(),
    lean = make();
  colour.colorSpace = THREE.SRGBColorSpace;
  const fill = (t, data, kind) => {
    t.image.data = data;
    t.onUpdate = () => {
      t.image.data = null; // the graphics chip has it now
    };
    t.needsUpdate = true;
    packed(t, kind);
  };
  (async () => {
    const got = await fetch('/tex/road_layers.webp');
    if (!got.ok) throw new Error('the picture of the roads is missing');
    const blob = await got.blob(),
      worker = new Worker(new URL('./layers.js', import.meta.url), { type: 'module' });
    try {
      const d = await new Promise((yes, no) => {
        worker.onmessage = ({ data }) => (data.error ? no(new Error(data.error)) : yes(data));
        worker.onerror = (e) => no(new Error(e.message));
        worker.postMessage({ blob, side: SIDE });
      });
      fill(colour, d.colour, 'alpha');
      fill(lean, d.lean, 'normal');
    } finally {
      worker.terminate();
    }
  })().catch((e) => console.error(e));
  return { colour, lean };
}
const PALE = 1.8, // how much brighter the light blocks among the others are
  DULL = LAYERS[OLD].rough, // on average. The other layers are made as rough as this, so that all streets shine alike
  // which layer, how much of its lean, and the colours that make it as bright as it should be. On average it is `colour`
  look = ({ layer, colour, light = colour, lean = 0.9 }) => {
    const l = LAYERS[layer],
      tint = (c) => c.map((v, k) => v / l.colour[k]);
    return [
      new THREE.Vector4(layer, l.along ? 1 / l.size : 0, lean, DULL / l.rough),
      new THREE.Vector4(...tint(colour), 0),
      new THREE.Vector4(...tint(light).map((v) => v / (light === colour ? 1 : PALE)), 0),
    ];
  },
  // the same for every corner of a piece of ground, so looked up there and not for every pixel
  table = (rows, n) => rows[0].map((_, k) => varying(uniformArray(rows.map((r) => r[k])).element(n.toInt())));
// the tint of a road, where it is known beforehand
const plain = (k) => vec3(...ROADS[k].colour.map((v, i) => v / LAYERS[k].colour[i]));
// edgeTex: how far each square metre of road is from its kerb, for the window around the car (grid.js)
export function groundMaterials(refl, edgeTex, streaks) {
  const L = layers(),
    W = tex('worn_diff', 1),
    S = tex('soil_diff', 1),
    xz = positionWorld.xz;
  const WORLD = 1 / LAYERS[OLD].size,
    // where the edge of something lies, d metres from here, as sharp as a pixel allows
    edge = (d, blur) => d.div(blur).add(0.5).clamp(0, 1),
    // a thin line of this half width: too thin for a pixel, it gets fainter and does not flicker
    line = (d, half, blur) => edge(float(half).sub(abs(d)), blur).mul(blur.reciprocal().mul(2 * half).min(1)); // prettier-ignore
  const wetSkin = (looks, wet, road) => {
    const m = new THREE.MeshStandardNodeMaterial(),
      uW = uniform(wet),
      pk = attribute('pk', 'vec4'),
      whole = (v) => v.add(0.5).floor(),
      // Worked out at the corners, because it is the same all over a piece of ground.
      // pk.z: from 128 on a piece that knows its street: what it is, and on roads its slab. Below that a mark on a road, or a floor without a street
      code = whole(pk.z.mul(255)),
      own = whole(pk.w.mul(255)),
      known = step(127.5, code),
      number = (
        road
          ? mix(mix(own, float(CONCRETE), step(DECK - 0.5, own)), code.sub(128).div(TURNS).floor(), known)
          : code.sub(128)
      ).clamp(0, looks.length - 1),
      [what, tint, light] = table(looks.map(look), number),
      street = own.mul(known).mul(step(own, DECK - 0.5)),
      turn = attribute('normal', 'vec4').w.mul(Math.PI),
      // way: where the street goes. pipe: how far from its middle a trench runs along it, 99 in most streets
      way = varying(vec2(turn.cos(), turn.sin())),
      place = varying(vec4(known, code.mod(TURNS), street, mix(float(99), hash(street.add(4096)).sub(0.5).mul(5), step(hash(street.add(8192)), 0.3)))), // prettier-ignore
      muddy = varying(
        hash(street.add(12288))
          .mul(0.6)
          .add(0.3)
          .mul(mix(float(1), float(0.4), step(abs(number.sub(FRESH)), 0.5))),
      ), // main roads are swept
      // along the street and across, where pk knows it
      along = pk.y.mul(255 / FINE),
      across = pk.x.mul(255 / FINE).sub(128 / FINE),
      blur = max(fwidth(along), fwidth(across)).max(0.004),
      paved = step(0.01, what.y).mul(step(0.5, place.x)),
      st = xz.mul(WORLD),
      wide = noise2(xz.mul(0.11)),
      hand = noise2(xz.mul(0.47)),
      away = positionWorld.distance(cameraPosition),
      near = smoothstep(45, 12, away);
    let e, // metres to the kerb
      gut = float(0),
      grain,
      layer = whole(what.x),
      detail;
    const bare = layer; // before repairs, because what stands in a Fn runs only when the shader is made
    if (road) {
      grain = noise2(xz.mul(2.3));
      // on a flyover the kerb of the street below does not count: the road brings the distance to its own (`road` in tile.js)
      const far = pk.w.mul(255);
      e = mix(
        texture(edgeTex, xz.sub(vec2(GRID.x0, GRID.z0)).div(WINDOW)).r.mul(7.97),
        far.sub(DECK).div(191).mul(7.97),
        step(40, far),
      );
      gut = smoothstep(1.5, 0.15, e);
      // Joints, repairs and cracks, only where they can be seen: how dark, whether it is a repair, and whether that is a trench
      detail = Fn(() => {
        const out = vec3(1, 0, 0).toVar(),
          // whatever is also used outside has to be worked out before the first `If`
          g = grain.toVar(),
          h = hand.toVar(),
          w = wide.toVar(),
          kerb = e.toVar(),
          b = blur.toVar(),
          a = along.toVar(),
          c = across.toVar(),
          kind = bare.toVar(),
          close = smoothstep(42, 28, away).mul(step(0.5, place.x)).toVar(),
          s = a.add(whole(place.y).mul(SLAB)).toVar(),
          // numbers from 0 to 1 that belong to a piece of this street. Several come out of one, by leaving out its first digits
          chance = (n, k) => hash(n.add(whole(place.z).mul(64)).add(k * 4096)).toVar(),
          more = (v, k) => fract(v.mul(2 ** (4 * k)));
        If(close.greaterThan(0).and(kind.lessThan(CONCRETE + 0.5)), () => {
          If(kind.greaterThan(STONY + 0.5), () => {
            // concrete: a joint every few metres and one in the middle, dirt beside them, and no slab quite like the next
            const slab = s.div(SLAB).floor().toVar(),
              j = abs(s.sub(slab.mul(SLAB)).sub(SLAB / 2)).sub(SLAB / 2),
              joint = max(line(j, 0.035, b), line(c, 0.025, b)),
              dirt = max(smoothstep(-0.3, 0, j), smoothstep(0.25, 0, abs(c))).mul(0.42);
            out.x.assign(
              chance(slab.mul(2).add(step(0, c)), 1)
                .mul(0.4)
                .add(0.8)
                .mul(joint.mul(0.85).oneMinus())
                .mul(dirt.oneMinus()),
            );
          }).Else(() => {
            // Asphalt: every 18 m there may be a long patch in the lane and a trench from kerb to kerb, and in some streets one runs along the whole street
            const part = s
                .div(SLAB * 4)
                .floor()
                .toVar(),
              t = s.sub(part.mul(SLAB * 4)).toVar(),
              ragged = g.mul(0.035).toVar(),
              p = chance(part, 1),
              q = chance(part, 2),
              long = min(
                more(p, 2)
                  .mul(5)
                  .add(2.5)
                  .sub(abs(t.sub(more(p, 1).mul(3).add(7.5)))),
                more(q, 3)
                  .mul(1.3)
                  .add(0.6)
                  .sub(abs(c.sub(more(p, 3).sub(0.5).mul(7)))),
              ),
              repair = edge(long.add(ragged), b).mul(step(p, 0.7)),
              cut = edge(
                more(q, 1)
                  .mul(0.2)
                  .add(0.22)
                  .sub(abs(t.sub(more(q, 2).mul(12).add(3))))
                  .add(ragged),
                b,
              ).mul(step(q, 0.4)),
              pipe = edge(
                float(0.27)
                  .sub(abs(c.sub(place.w)))
                  .add(ragged),
                b,
              ),
              trench = max(cut, pipe).toVar(),
              patch = max(repair, trench).toVar(),
              // A large crack wanders along the lane or runs across the road. It sways less than it goes on, so it never turns into a loop
              sway = h.mul(0.42).add(g.mul(0.07)),
              // cracks near the kerb, where the water stands, and here and there a large one
              crack = max(
                line(g.sub(0.05), 0.03, b.mul(2.5).max(0.01)).mul(smoothstep(1.9, 0.5, kerb.add(g.mul(0.5)))),
                // (the picture of old asphalt has its own)
                max(
                  line(c.sub(more(q, 4).sub(0.5).mul(6)).add(sway), 0.014, b),
                  line(t.sub(more(p, 4).mul(11).add(3.5)).add(c.mul(0.3)).add(sway), 0.012, b),
                )
                  .mul(smoothstep(-0.12, 0.1, w.add(g.mul(0.2))))
                  .mul(smoothstep(0, 1.5, min(t, float(SLAB * 4).sub(t))))
                  .mul(patch.oneMinus())
                  .mul(step(0.5, kind)),
              ),
              // the seam around a repair is closed with tar
              seam = patch.mul(patch.oneMinus()).mul(4 * 0.6);
            out.assign(
              vec3(
                mix(float(1), float(0.82), patch).mul(seam.oneMinus()).mul(crack.mul(0.65).oneMinus()),
                step(0.5, patch.mul(close)),
                step(0.5, trench),
              ),
            );
          });
          out.x.assign(mix(float(1), out.x, close));
        });
        return out;
      })().toVar();
      // on fresh asphalt a repair shows the old one, with its cracks, and the other way round
      layer = mix(
        layer,
        mix(mix(float(FRESH), float(OLD), step(abs(layer.sub(FRESH)), 0.5)), float(STONY), detail.z),
        detail.y,
      );
    }
    const skin = (at, n) => texture(L.colour, at).depth(whole(n).toInt()),
      // blocks and slabs follow the street, everything else lies as it likes
      uvs = mix(st, vec2(along, across).mul(what.y), paved),
      c = skin(uvs, layer).toVar(),
      // stains as wide as a room, so that nothing is seen to repeat
      stain = skin(xz.mul(0.053).add(0.37), float(CONCRETE)).g.div(LAYERS[CONCRETE].colour[1]).mul(0.5).add(0.45),
      // what a repair is made of has colours of its own
      dye = road
        ? mix(tint.rgb, mix(mix(plain(FRESH), plain(OLD), step(layer, 0.5)), plain(STONY), detail.z), detail.y)
        : mix(
            tint.rgb,
            light.rgb,
            smoothstep(LAYERS[BLOCKS].colour[1] * 1.25, LAYERS[BLOCKS].colour[1] * 1.55, c.g).mul(
              step(abs(layer.sub(BLOCKS)), 0.5),
            ),
          );
    let base = c.rgb.mul(dye).mul(stain),
      smoothTar = float(0);
    if (road) {
      const q = pk.xy,
        is = (n) => step(abs(pk.z.mul(255).sub(n)), 0.4),
        // red-brown mud that the rain has washed to the edge: more in some streets, and in heaps
        mud = smoothstep(1.7, 0.1, e.add(hand.mul(0.7)).sub(wide.mul(1.1))).mul(muddy);
      base = base.mul(detail.x);
      base = base.mul(mix(vec3(1), vec3(0.62, 0.55, 0.46), smoothstep(1.3, 0.1, e.add(hand.mul(0.5))).mul(0.6))); // grit and leaves gather by the kerb
      base = mix(base, vec3(0.085, 0.036, 0.018).mul(grain.mul(0.25).add(0.9)), mud);
      const wear = smoothstep(-0.6, 0.15, grain.add(c.r.sub(LAYERS[OLD].colour[0]))).mul(0.88);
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
      const inTar = tar.mul(step(abs(q.x.sub(0.5)), grain.mul(0.05).add(0.44)));
      base = mix(base, base.mul(0.42), inTar);
      smoothTar = max(inTar.mul(0.3), detail.y.mul(0.12));
      base = mix(
        base,
        mix(vec3(0.05), vec3(0.12), step(0.5, fract(q.x.mul(7))).mul(step(0.5, fract(q.y.mul(7))))),
        man.mul(step(r, 0.5)),
      );
    } else {
      // Yellow tiles with four bars for the blind, a little way from the kerb of main roads
      const kerb = pk.w.mul(255).sub(1).div(32),
        on = step(0.5, pk.w.mul(255)).mul(edge(float(0.15).sub(abs(kerb.sub(0.75))), blur)),
        bars = mix(
          float(0.7),
          step(0.45, fract(kerb.sub(0.6).div(0.075)))
            .mul(0.6)
            .add(0.4),
          smoothstep(0.05, 0.02, blur),
        ),
        gap = line(
          abs(fract(along.div(0.3)).sub(0.5))
            .sub(0.5)
            .mul(0.3),
          0.004,
          blur,
        );
      base = mix(base, vec3(0.26, 0.165, 0.018).mul(bars).mul(gap.mul(0.6).oneMinus()).mul(stain), on.mul(0.92));
    }
    const puddle = smoothstep(0.2, 0.62, wide.mul(0.75).add(hand.mul(0.3)).add(gut.mul(0.45)).add(0.06)).mul(uW),
      // no light comes back out of a joint or a crack, unless water stands in it
      gap = road ? max(smoothstep(0.1, 0.42, detail.x), puddle.mul(0.8)) : float(1),
      rg = mix(
        c.a
          .mul(what.w)
          .mul(0.3)
          .add(mix(float(0.42), float(0.1), uW))
          .sub(smoothTar.mul(0.4)),
        float(0.02),
        puddle,
      ),
      n = texture(L.lean, uvs).depth(whole(layer).toInt()).xy.mul(2).sub(1).mul(what.z),
      nt = mix(n, way.mul(n.x).add(vec2(way.y.negate(), way.x).mul(n.y)), paved),
      flat = float(1).sub(puddle.mul(0.96)),
      drops = rings?.(xz, away, V().y.negate()).mul(mix(float(0.6), float(1), puddle)); // where a drizzle falls (rain.js), no change at all without one
    m.colorNode = base.mul(mix(float(0.62), float(0.34), puddle));
    m.roughnessNode = mix(float(0.95), rg.max(0.13), gap);
    m.metalnessNode = float(0);
    m.normalNode = transformNormalToView(
      normalLocal
        .add(vec3(nt.x, 0, nt.y).mul(flat))
        .add(drops ? vec3(drops.x, 0, drops.y).mul(0.35) : 0)
        .normalize(),
    );
    /* the texture lies on the ground, so its two directions are east and south */ const up = V().y.negate(),
      F = float(0.05).add(float(0.95).mul(float(1).sub(up.clamp(0, 1)).pow(3.6))); // What bends and blurs a reflection must not change from pixel to pixel, or it crawls with the grain of the ground as the car moves: slopes as broad as a hand, the same on every surface, and one roughness for all dry ground.
    const wave = texture(L.lean, st)
        .depth(int(OLD))
        .level(Math.log2(SIDE / 32))
        .xy.mul(2)
        .sub(1)
        .mul(near)
        .mul(flat)
        .add(drops ?? 0)
        .toVar(),
      dull = mix(float(DULL * 0.3).add(mix(float(0.42), float(0.1), uW)), float(0.02), puddle);
    const streak = texture(streaks.texture, screenUV.add(wave.mul(0.012))).rgb.mul(mix(float(1), float(0.6), puddle));
    m.emissiveNode = mirrored(refl, wave, dull)
      .add(streak)
      .mul(
        F.mul(mix(shine.x, shine.y, puddle))
          .mul(uW)
          .mul(gap),
      );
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
    road: wetSkin(
      ROADS.map((r, k) => ({ ...r, layer: k })),
      1,
      true,
    ),
    walk: wetSkin(WALKS, 0.6, false),
    land,
  };
}
