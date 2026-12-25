// The walls of the houses: painted, bare, brick, stone or tiles, with rain streaks; windows that sit back in it, and the rooms behind.
import * as THREE from 'three/webgpu';
import {
  texture,
  uv,
  vec2,
  vec3,
  vec4,
  float,
  mix,
  smoothstep,
  step,
  fract,
  fwidth,
  floor,
  abs,
  max,
  min,
  attribute,
  transformNormalToView,
  normalWorld,
  normalWorldGeometry,
  hash,
  sign as sgn,
  positionWorld,
  uniformArray,
  varying,
} from 'three/tsl';
import { LIGHT } from '../../quality.js';
import { FL } from './tile.js';
import { REP, V, sq } from './materials.js';
import { packed } from '../../render/pack.js';
import { unpack } from './walls-worker.js';
// The pictures of the walls: one square for each surface, made from photographs (tools/walls-texture.mjs, which also says what is in them)
export const SIZE = 512,
  SLOPE = 0.8, // the steepest slope they can hold
  LAYERS = ['plaster', 'peeling', 'mould', 'cement', 'concrete', 'brick', 'basalt', 'mosaic', 'ledge', 'slabs'];
// What walls are made of. on: which surface. wide: how many metres one picture of it covers. paint: how much of the colour of the house it takes. rough: how dull it is.
// bare: its own colour, which also shows where the paint has come off. stains: more or less of them than on an ordinary wall
export const KINDS = {
  fresh: { on: 'plaster', wide: 2.7, paint: 1, rough: 0.8, bare: [0.14, 0.13, 0.115], stains: -0.22 }, // painted last year
  faded: { on: 'plaster', wide: 3.5, paint: 0.82, rough: 0.9, bare: [0.18, 0.17, 0.145], stains: 0.04 },
  peeling: { on: 'peeling', wide: 2.6, paint: 1, rough: 0.9, bare: [0.135, 0.115, 0.09], stains: 0.02 },
  mould: { on: 'mould', wide: 2.4, paint: 0.85, rough: 0.88, bare: [0.13, 0.13, 0.115], stains: 0.16 }, // black from many monsoons
  cement: { on: 'cement', wide: 3.2, paint: 0, rough: 0.92, bare: [0.158, 0.15, 0.135], stains: 0.04 }, // plastered and never painted
  concrete: { on: 'concrete', wide: 2.7, paint: 0, rough: 0.9, bare: [0.165, 0.153, 0.125], stains: 0.08 }, // as it came out of the boards, about 1970
  brick: { on: 'brick', wide: 3, paint: 0, rough: 0.9, bare: [0.145, 0.074, 0.052], stains: 0 },
  limed: { on: 'brick', wide: 3, paint: 0.9, rough: 0.88, bare: [0.17, 0.16, 0.14], stains: 0 }, // brick that was painted over
  basalt: { on: 'basalt', wide: 2.1, paint: 0, rough: 0.8, bare: [0.078, 0.077, 0.078], stains: -0.2 }, // the black stone of the Deccan
  mosaic: { on: 'mosaic', wide: 2, paint: 0.7, rough: 0.35, bare: [0.17, 0.155, 0.13], stains: -0.25 },
  ledge: { on: 'ledge', wide: 2, paint: 0, rough: 0.85, bare: [0.19, 0.155, 0.11], stains: -0.25 }, // strips of split stone
  slabs: { on: 'slabs', wide: 2.4, paint: 0, rough: 0.55, bare: [0.2, 0.182, 0.155], stains: -0.25 },
  granite: { on: 'slabs', wide: 2.4, paint: 0, rough: 0.3, bare: [0.05, 0.045, 0.046], stains: -0.3 },
};
// Which house gets what, in rows of 32: the wall, or the wall / what is below it / up to how many metres, and how many of them. By the style of the house in tile.js
const MIX = [
  // the ordinary house
  { fresh: 6, 'fresh/basalt/0.8': 2, 'fresh/mosaic/1.2': 1, 'fresh/slabs/0.9': 1, faded: 5, 'faded/basalt/0.8': 2, 'faded/cement/1': 1, peeling: 3, 'peeling/basalt/0.7': 1, mould: 3, 'mould/basalt/0.8': 1, cement: 2, concrete: 1, brick: 1, limed: 1, mosaic: 1 }, // prettier-ignore
  // newer, with much glass
  { fresh: 9, 'fresh/granite/1.1': 5, slabs: 5, ledge: 5, mosaic: 4, concrete: 2, 'fresh/ledge/3.4': 2 }, // prettier-ignore
  // a wada
  { 'brick/basalt/1.1': 5, 'brick/basalt/3.3': 3, 'peeling/basalt/1.1': 6, 'peeling/basalt/3.3': 2, 'faded/basalt/1.1': 7, 'fresh/basalt/1.1': 3, 'fresh/basalt/3.3': 3, basalt: 3 }, // prettier-ignore
  // --- without storeys, so without windows: the wall round a compound
  { basalt: 6, 'faded/basalt/0.5': 6, 'fresh/basalt/0.5': 3, faded: 6, mould: 4, cement: 3, peeling: 3, brick: 1 }, // prettier-ignore
  // the edge of a balcony or a roof
  { fresh: 9, faded: 15, mould: 8 },
  // the wall of a college or a park
  { basalt: 32 },
].map((m) =>
  Object.entries(m).flatMap(([k, n]) => {
    const [up, low = up, high = 0] = k.split('/');
    return Array(n).fill({ up, low, high: Number(high) });
  }),
);
// The walls of a house. seed: from 0 to 1, style: 0 plain, 1 much glass, 2 wada, and three more without storeys. The shader does the same
export const wallsOf = (seed, style) => MIX[style][Math.floor(seed * 31.99 + 0.002)];
// Both pictures, unpacked beside the game. Until they are there everything is smooth plaster
function pictures() {
  const names = Object.keys(KINDS),
    make = (data, side, layers, srgb) => {
      const t = new THREE.DataArrayTexture(data, side, side, layers);
      t.wrapS = t.wrapT = REP;
      t.magFilter = THREE.LinearFilter;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.generateMipmaps = true;
      t.anisotropy = 4;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
      return t;
    },
    [look, form] = [
      ['look', 137, LAYERS.length, true], // 137: a quarter of full white
      ['form', 128, LAYERS.length + 1, false],
    ].map(([file, plain, layers, srgb]) => {
      const node = texture(make(new Uint8Array(layers * 4).fill(plain), 1, layers, srgb));
      brought(`/tex/wall_${file}.jpg`).then(
        (data) => {
          const old = node.value,
            t = make(data, SIZE, layers, srgb);
          t.onUpdate = () => {
            t.image.data = null; // the graphics chip has it now
          };
          node.value = packed(t);
          old.dispose();
        },
        (e) => console.warn(`The walls stay plain: ${e.message}`),
      );
      return node;
    });
  return {
    look,
    form,
    // two rows for each kind: which square, how often per metre, paint, roughness; colour, stains
    kinds: uniformArray(
      names.flatMap((k) => {
        const { on, wide, paint, rough, bare, stains } = KINDS[k];
        return [new THREE.Vector4(LAYERS.indexOf(on), 1 / wide, paint, rough), new THREE.Vector4(...bare, stains)];
      }),
      'vec4',
    ),
    houses: uniformArray(
      MIX.flat().map(({ up, low, high }) => new THREE.Vector4(names.indexOf(up), names.indexOf(low), high, 0)),
      'vec4',
    ),
    roof: names.indexOf('cement'),
  };
}
async function brought(file) {
  const got = await fetch(file);
  if (!got.ok) throw new Error(`${file} is missing`);
  const blob = await got.blob();
  let w;
  try {
    w = new Worker(new URL('./walls-worker.js', import.meta.url), { type: 'module' });
    return await new Promise((yes, no) => {
      w.onmessage = ({ data }) => (data.error ? no(new Error(data.error)) : yes(data.data));
      w.onerror = (e) => no(new Error(e.message));
      w.postMessage({ blob });
    });
  } catch {
    return unpack(blob); // no worker, or one that cannot paint
  } finally {
    w?.terminate();
  }
}
// --- walls with windows that sit back in them; the rooms behind shift as you drive past
export function wallMaterial() {
  const m = new THREE.MeshStandardNodeMaterial(),
    a = attribute('info', 'vec4'),
    tone = sq(attribute('tint', 'vec4').rgb),
    u = uv().x,
    y = uv().y,
    v = y.sub(0.35),
    seed = a.x,
    levels = a.y.mul(32),
    glassy = step(0.25, a.z).mul(step(a.z, 0.75)),
    wada = step(0.75, a.z),
    plain = float(1).sub(glassy).sub(wada),
    pick = (house, glass, old) => plain.mul(house).add(glassy.mul(glass)).add(wada.mul(old));
  // How large a dot of the screen is on the wall, in metres along and up. Every edge is as soft as that, and what is smaller fades, so nothing sparkles or crawls
  const px = max(fwidth(uv()), vec2(0.0005)).toVar(),
    dotted = max(px.x, px.y),
    edge = (d, size) => d.div(size).add(0.5).clamp(0, 1), // d: metres inside the edge
    line = (d, half, size) => edge(float(half).sub(d), size).mul(min(float(half * 2).div(size), 1)); // d: metres from the middle of the line
  // --- where the windows are
  const wB = pick(3.1, 2.3, 1.9),
    bay = floor(u.div(wB)),
    fl = floor(v.div(FL)),
    fu = u.sub(bay.mul(wB)),
    fv = v.sub(fl.mul(FL)),
    id = bay.mul(17.13).add(fl.mul(131.7)).add(seed.mul(977)),
    h = hash(id),
    small = step(0.8, hash(id.add(3.7))).mul(plain),
    x0 = pick(0.55, 0.1, 0.5).add(small.mul(0.6)),
    y0 = pick(0.95, 0.7, 0.75).add(small.mul(0.6)),
    y1 = pick(2.5, 2.95, 2.45),
    size = vec2(wB.sub(x0.mul(2)), y1.sub(y0)),
    w = vec2(fu.sub(x0), fv.sub(y0)).div(size),
    storey = step(-0.5, fl).mul(step(fl, levels.sub(0.5))),
    has = mix(float(1), step(0.45, h), step(fl, 0.5)).mul(storey);
  // how many metres a place lies inside the opening: from its sides, and from its top and bottom, which is an arch in a wada
  const inside = (p) => {
    const x = min(p.x, float(1).sub(p.x)).mul(size.x),
      up = min(p.y, float(1).sub(p.y)).mul(size.y),
      round = float(1)
        .sub(sq(p.y.sub(0.72).max(0).mul(3.4)))
        .sub(sq(p.x.mul(2).sub(1)))
        .mul(0.5);
    return vec2(x, min(up, mix(float(9), round, wada)));
  };
  // --- the window sits back in the wall: look along the ray to where it meets the pane. Along the street the view is held back a little, or no lit window would be left there
  const D = V(),
    N = normalWorldGeometry, // the wall itself: normalWorld has the relief in it already, and the windows would shift with every grain
    T = vec3(N.z, 0, N.x.negate()), // the way u runs
    facing = D.dot(N).negate(),
    slant = vec2(D.dot(T), D.y).toVar(),
    q = w.add(slant.mul(pick(0.16, 0.07, 0.13).div(max(facing, 0.3))).div(size)).toVar(),
    front = inside(w),
    behind = inside(q).toVar(),
    hole = edge(front.x, px.x).mul(edge(front.y, px.y)).mul(has).toVar(),
    pane = edge(behind.x, px.x).mul(edge(behind.y, px.y)),
    reveal = hole.mul(float(1).sub(pane)),
    side = step(behind.x, behind.y), // a side of the opening, not its top or bottom
    into = min(behind.x, behind.y);
  const some = (k) => fract(h.mul(k)), // more chance from the same number
    bars = (at, n, half, long, dot) => {
      const gap = long.div(n);
      return mix(
        line(abs(fract(at.mul(n)).sub(0.5)).mul(gap), half, dot),
        float(half * 2).div(gap),
        smoothstep(0.2, 0.5, dot.div(gap)),
      );
    },
    grille = max(bars(w.x, 6, 0.012, size.x, px.x), bars(w.y, 4, 0.012, size.y, px.y))
      .mul(step(0.4, some(61.7)))
      .mul(float(1).sub(glassy)), // in the face of the wall, so it moves against the pane
    shutter = wada.mul(step(0.3, abs(q.x.sub(0.5)))),
    frame = max(
      max(float(1).sub(edge(into.sub(0.05), dotted)), line(abs(q.x.sub(0.5)).mul(size.x), 0.03, px.x)),
      shutter,
    ),
    open = pane.mul(float(1).sub(frame)), // glass, seen from the street without the grille
    glass = hole.mul(open).mul(float(1).sub(grille)).toVar();
  // --- the rooms behind
  const r = w.add(slant.mul(float(1.6).div(max(facing, 0.22))).div(size)),
    on = step(float(1).sub(a.w), hash(id.add(1.4))),
    lampC = mix(
      mix(vec3(1, 0.62, 0.3), vec3(0.72, 0.88, 1), step(0.42, some(17.3))),
      vec3(0.25, 0.45, 1),
      step(0.93, some(37.9)),
    ),
    cloth = mix(vec3(1), mix(vec3(1, 0.55, 0.35), vec3(0.6, 0.85, 0.7), some(83.1)), step(0.55, some(29.3)).mul(0.8)),
    curtain = step(some(47.7).mul(0.55), fract(r.x.mul(0.5).add(0.25)))
      .mul(0.6)
      .add(0.4),
    tube = smoothstep(0.05, 0.0, abs(r.y.sub(0.93))).mul(step(abs(r.x.sub(0.5)), 0.24)),
    lamp = lampC.mul(cloth).mul(on).mul(some(71.9).mul(0.5).add(0.35)),
    room = lamp.mul(smoothstep(-0.4, 1.15, r.y).mul(0.75).add(0.25).mul(curtain).add(tube.mul(4)));
  // --- what the wall is made of
  const { look, form, kinds, houses, roof } = pictures(),
    shift = vec2(seed.mul(37.7), seed.mul(17.3)),
    low = step(levels, 0.5), // no house: a wall round something
    edging = low.mul(glassy),
    style = glassy.add(wada.mul(2)).add(low.mul(3)),
    walls = varying(houses.element(floor(seed.mul(31.99).add(0.002)).add(style.mul(32)).add(0.5).toInt())), // wallsOf
    flat = step(0.5, N.y),
    made = mix(mix(walls.x, walls.y, step(y, walls.z)), float(roof), flat)
      .add(0.5)
      .toInt()
      .mul(2)
      .toVar(),
    { x: layer, y: often, z: painted, w: rough } = kinds.element(made).toVar(),
    own = kinds.element(made.add(1)).toVar(),
    at = mix(uv(), positionWorld.xz, flat).mul(often).add(shift),
    seen = look.sample(at).depth(layer.add(0.5).toInt()).rgb.mul(4).toVar(), // the mean is 1
    shape = form.sample(at).depth(layer.add(0.5).toInt()).rgb.toVar(),
    cloud = (p) => form.sample(p.add(shift)).depth(LAYERS.length),
    runs = cloud(vec2(u.mul(0.25), y.mul(0.028))).toVar(), // clouds drawn out downwards: where water ran
    blot = LIGHT ? runs.g : cloud(uv().mul(0.125)).r.toVar(),
    below = y0.sub(0.07).sub(fv), // metres under the sill
    under = step(0, below).mul(has),
    beside = edge(
      size.x
        .mul(0.5)
        .add(0.08)
        .sub(abs(fu.sub(wB.mul(0.5)))),
      max(px.x, 0.05),
    ),
    sill = edge(float(0.035).sub(abs(below.add(0.035))), px.y)
      .mul(beside)
      .mul(has)
      .mul(float(1).sub(hole)),
    slab = float(FL - 0.13)
      .sub(fv)
      .add(step(fl, -0.5).mul(9)), // metres under the ledge of the next floor
    house = hash(seed.mul(977).add(50)),
    joint = floor(u.div(wB).add(0.5)),
    pipe = smoothstep(0.22, 0.02, abs(u.sub(joint.mul(wB)))).mul(
      step(0.8, hash(joint.mul(7.3).add(seed.mul(977)).add(400))),
    ), // the rainwater pipe leaks
    stain = smoothstep(
      0.5,
      0.95,
      runs.r
        .add(
          under
            .mul(beside)
            .mul(smoothstep(1.1, 0, below))
            .mul(0.22),
        )
        .add(smoothstep(1.3, 0, slab).mul(0.16))
        .add(pipe.mul(0.3))
        .add(blot.sub(0.5).mul(0.35))
        .add(fract(house.mul(13.3)).mul(0.16).sub(0.15))
        .add(own.w),
    ),
    damp = smoothstep(1.15, 0.1, y.add(blot.sub(0.5).mul(1.6))).mul(edging.oneMinus()),
    // shade in the corners that a lamp does not reach
    shade = float(1)
      .sub(
        under
          .mul(beside)
          .mul(smoothstep(0.28, 0, below))
          .mul(0.5),
      )
      .mul(float(1).sub(smoothstep(0.5, 0, slab).mul(0.45)))
      .mul(float(1).sub(smoothstep(0.35, 0.3, fv).mul(step(0.5, fl)).mul(0.25))),
    paint = mix(vec3(1.1, 1, 0.86), vec3(0.92, 1, 1.04), house).mul(fract(house.mul(7.7)).mul(0.3).add(0.85));
  // Paint comes off where water gets behind it: from the ground up, under sills and ledges, beside a pipe, and in a few places of its own. There the patches of the picture grow
  // together. Elsewhere it stays whole. So no two patches of a picture that repeats are the same
  const weak = float(0.36)
      .sub(blot)
      .mul(1.7)
      .add(fract(house.mul(5.3)).mul(0.25))
      .add(damp.mul(0.3))
      .add(
        under
          .mul(beside)
          .mul(smoothstep(0.7, 0, below))
          .mul(0.25),
      )
      .add(smoothstep(0.6, 0, slab).mul(0.15))
      .add(pipe.mul(0.3))
      .toVar(),
    loose = smoothstep(0.02, 0.22, weak).mul(0.5).add(weak.clamp(0, 1).mul(0.12)),
    holds = painted.mul(smoothstep(-0.02, 0.02, shape.b.sub(loose))),
    // a patch of the picture that still has its paint here must not be seen through it
    whole = holds.mul(smoothstep(0.58, 0.52, shape.b)).toVar(),
    base = mix(own.rgb, tone.mul(paint).mul(vec3(0.33, 0.305, 0.25)), holds)
      .mul(low.mul(flat.oneMinus()).mul(0.6).add(1))
      .toVar(),
    grain = mix(mix(seen, vec3(seen.dot(vec3(0.2126, 0.7152, 0.0722))), holds.mul(0.8)), vec3(1), whole); // paint covers the colours of what is under it
  const wall = base
      .mul(grain)
      .mul(blot.mul(0.4).add(0.8))
      .mul(mix(vec3(1), vec3(0.44, 0.45, 0.43), stain))
      .mul(shade)
      .mul(float(1).sub(damp.mul(0.5)))
      .mul(sill.mul(0.35).add(1)),
    cut = base.mul(0.82); // the sides of the opening
  // one behind the other, so that no plaster shines through where two of them share a dot
  const wood = mix(vec3(0.1, 0.085, 0.07), vec3(0.13, 0.05, 0.02), wada),
    opening = mix(mix(mix(cut, wood, pane), vec3(0.02, 0.025, 0.03), open), vec3(0.045, 0.04, 0.036), grille);
  m.colorNode = mix(wall, opening, hole);
  m.roughnessNode = mix(rough.sub(max(damp.mul(0.42), stain.mul(0.15))), float(0.16), glass).add(N.y.mul(0.4));
  m.metalnessNode = float(0);
  m.emissiveNode = room
    .mul(glass)
    .mul(smoothstep(0, 0.3, into).mul(0.4).add(0.6))
    .add(lamp.mul(reveal).mul(0.12)) // the room lights the sides of its window
    .mul(0.62);
  // --- slopes along and up
  const slope = shape.xy
      .mul(2)
      .sub(1)
      .mul(SLOPE)
      .mul(smoothstep(0.1, 0.02, dotted))
      .mul(whole.oneMinus())
      .add(vec2(0, sill.mul(0.9))),
    turned = mix(
      T.mul(float(0.5).sub(q.x).mul(2).mul(wada)).add(vec3(0, 1, 0).mul(sgn(float(0.5).sub(q.y)))), // an arch leans inwards
      T.mul(sgn(float(0.5).sub(q.x))),
      side,
    ),
    faced = N.add(T.mul(slope.x)).add(vec3(0, slope.y, 0));
  m.normalNode = transformNormalToView(mix(faced, mix(turned, N, pane.mul(0.75).add(0.25)), hole).normalize());
  return m;
}
