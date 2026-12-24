// Every surface in the city. Few materials, because each one costs a compile on a phone's first visit.
import * as THREE from 'three/webgpu';
import {
  uniform,
  texture,
  uv,
  vec2,
  vec3,
  vec4,
  float,
  int,
  mix,
  smoothstep,
  step,
  fract,
  floor,
  abs,
  max,
  min,
  select,
  attribute,
  positionWorld,
  cameraPosition,
  normalLocal,
  transformNormalToView,
  normalWorld,
  Fn,
  hash,
  textureSize,
  screenUV,
  renderGroup,
  log2,
  sign as sgn,
} from 'three/tsl';
import { noise2, noise3 } from '../noise.js';
import { LIGHT, TOUCH } from '../../quality.js';
import { tamed } from '../../render/reflection.js';
import { packed } from '../../render/pack.js';
import { FL } from './tile.js';
import { GRID, WINDOW } from './grid.js';
const tl = new THREE.TextureLoader(),
  REP = THREE.RepeatWrapping;
const address = (f) => (f[0] === '/' ? f : /\./.test(f) ? `/tex/${f}` : `/tex/${f}.jpg`);
// done: called when the picture is there, or missing
export const tex = (f, srgb, aniso = 8, done) => {
  const t = tl.load(address(f), done, undefined, done);
  t.wrapS = t.wrapT = REP;
  t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return packed(t, /_nor$/.test(f) ? 'normal' : 'colour');
};
export const time = uniform(0);
const V = () => positionWorld.sub(cameraPosition).normalize(),
  sq = (n) => n.mul(n);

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

// --- plain coloured things, and anything that glows
export function toneMaterial() {
  const m = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide }),
    t = attribute('tint', 'vec4'),
    c = sq(t.rgb),
    lit = step(0.002, t.a);
  m.colorNode = c.mul(noise3(positionWorld.mul(1.3)).mul(0.32).add(0.86)).mul(lit.oneMinus());
  m.emissiveNode = tamed(c.mul(t.a.mul(24)));
  return m;
}

// --- walls with windows; the rooms behind shift as you drive past
export function wallMaterial() {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.82 }),
    a = attribute('info', 'vec4'),
    tone = sq(attribute('tint', 'vec4').rgb),
    u = uv().x,
    v = uv().y.sub(0.35),
    seed = a.x,
    levels = a.y.mul(32),
    glassy = step(0.25, a.z).mul(step(a.z, 0.75)),
    wada = step(0.75, a.z);
  const wB = mix(mix(float(3.1), float(2.3), glassy), float(1.9), wada),
    bay = floor(u.div(wB)),
    fl = floor(v.div(FL)),
    fu = fract(u.div(wB)).mul(wB),
    fv = fract(v.div(FL)).mul(FL),
    id = bay.mul(17.13).add(fl.mul(131.7)).add(seed.mul(977)),
    h = hash(id),
    small = step(0.8, hash(id.add(3.7)))
      .mul(float(1).sub(glassy))
      .mul(float(1).sub(wada));
  const x0 = mix(mix(mix(float(0.55), float(1.15), small), float(0.1), glassy), float(0.5), wada),
    y0 = mix(mix(mix(float(0.95), float(1.55), small), float(0.7), glassy), float(0.75), wada),
    y1 = mix(mix(float(2.5), float(2.95), glassy), float(2.45), wada),
    sx = wB.sub(x0.mul(2)),
    wx = fu.sub(x0).div(sx),
    wy = fv.sub(y0).div(y1.sub(y0));
  const ground = step(fl, 0.5),
    has = mix(float(1), step(0.45, h), ground),
    arch = mix(
      float(1),
      step(
        wy
          .sub(0.72)
          .max(0)
          .mul(3.4)
          .pow(2)
          .add(abs(wx.sub(0.5)).mul(2).pow(2)),
        1,
      ),
      wada,
    ),
    win = step(0, wx)
      .mul(step(wx, 1))
      .mul(step(0, wy))
      .mul(step(wy, 1))
      .mul(step(-0.5, fl))
      .mul(step(fl, levels.sub(0.5)))
      .mul(has)
      .mul(arch);
  const grille = max(step(abs(fract(wx.mul(6)).sub(0.5)), 0.06), step(abs(fract(wy.mul(4)).sub(0.5)), 0.05))
      .mul(step(0.4, hash(id.add(8.3))))
      .mul(float(1).sub(glassy)),
    shutter = wada.mul(step(0.3, abs(wx.sub(0.5)))),
    frame = max(
      max(
        step(abs(wx.sub(0.5)), 0.018),
        max(step(wx, 0.035).add(step(0.965, wx)), step(wy, 0.04).add(step(0.955, wy))),
      ),
      max(grille, shutter),
    )
      .clamp(0, 1)
      .mul(win),
    glass = win.mul(float(1).sub(frame));
  const D = V(),
    T = vec3(normalWorld.z.negate(), 0, normalWorld.x),
    depth = float(1.6).div(max(D.dot(normalWorld).negate(), 0.22)),
    rx = wx.add(D.dot(T).mul(depth).div(sx)),
    ry = wy.add(D.y.mul(depth).div(y1.sub(y0)));
  const on = step(float(1).sub(a.w), hash(id.add(1.4))),
    cool = step(0.42, hash(id.add(5.3))),
    tv = step(0.93, hash(id.add(6.6))),
    curtain = step(hash(id.add(9.1)).mul(0.55), fract(rx.mul(0.5).add(0.25)))
      .mul(0.6)
      .add(0.4),
    roomTop = smoothstep(-0.4, 1.15, ry).mul(0.75).add(0.25),
    tube = smoothstep(0.05, 0.0, abs(ry.sub(0.93))).mul(step(abs(rx.sub(0.5)), 0.24));
  const lampC = mix(mix(vec3(1, 0.62, 0.3), vec3(0.72, 0.88, 1), cool), vec3(0.25, 0.45, 1), tv),
    cloth = mix(
      vec3(1),
      mix(vec3(1, 0.55, 0.35), vec3(0.6, 0.85, 0.7), hash(id.add(4.1))),
      step(0.55, hash(id.add(7.9))).mul(0.8),
    ),
    room = lampC
      .mul(cloth)
      .mul(
        roomTop
          .mul(curtain)
          .mul(hash(id.add(2.2)).mul(0.5).add(0.35))
          .add(tube.mul(2.4)),
      )
      .mul(on);
  const pl = texture(tex('plaster_diff', 1), uv().mul(0.24)).rgb,
    stain = smoothstep(
      0.1,
      0.75,
      noise3(vec3(u.mul(0.9), v.mul(0.13), seed.mul(40))).add(smoothstep(1.2, 0, float(FL).sub(fv)).mul(0.35)),
    ),
    damp = smoothstep(1.4, 0, uv().y).mul(0.5),
    band = step(fv, 0.32).mul(step(0.5, fl)).mul(0.28),
    brick = max(step(0.94, fract(uv().y.mul(6.5))), step(0.965, fract(u.mul(2.6).add(floor(uv().y.mul(6.5)).mul(0.5)))))
      .mul(step(0.86, seed))
      .mul(0.35);
  const base = tone
      .mul(pl.mul(1.5))
      .mul(mix(float(1), float(0.45), stain))
      .mul(float(1).sub(band))
      .mul(float(1).sub(damp))
      .mul(float(1).sub(brick)),
    wood = mix(vec3(0.1, 0.085, 0.07), vec3(0.13, 0.05, 0.02), wada);
  m.colorNode = mix(mix(base, vec3(0.02, 0.025, 0.03), glass), wood, frame);
  m.roughnessNode = mix(float(0.85), float(0.16), glass);
  m.metalnessNode = float(0);
  m.emissiveNode = room.mul(glass).mul(0.62);
  return m;
}

// --- shops: each window looks into a box-shaped room whose back wall is a picture
export function shopMaterial() {
  const m = new THREE.MeshLambertNodeMaterial(),
    a = attribute('info', 'vec4'),
    rooms = tex('rooms.webp', 1, 4),
    W = a.w.mul(8),
    H = float(2.65),
    DP = float(3.1),
    p = vec3(uv().x.mul(W), uv().y.mul(H), 0),
    D = V(),
    T = vec3(normalWorld.z, 0, normalWorld.x.negate()),
    dx = D.dot(T),
    dy = D.y,
    dz = max(D.dot(normalWorld).negate(), 0.05);
  const ad = max(abs(dx), 0.0001),
    ay = max(abs(dy), 0.0001),
    tb = DP.div(dz),
    ts = select(dx.greaterThan(0), W.sub(p.x), p.x).div(ad),
    tv = select(dy.greaterThan(0), H.sub(p.y), p.y).div(ay),
    t = min(tb, min(ts, tv)),
    hit = p.add(vec3(dx, dy, dz).mul(t)),
    hx = hit.x.div(W),
    hy = hit.y.div(H).clamp(0, 1),
    hz = hit.z.div(DP).clamp(0, 1),
    back = step(tb, min(ts, tv)),
    side = step(ts, min(tb, tv)),
    up = step(0, dy);
  const cell = floor(a.x.mul(16)),
    cx = cell.mod(4),
    cy = floor(cell.div(4)),
    crop = min(float(1), W.div(H.mul(2))),
    ub = hx.sub(0.5).mul(crop).add(0.5),
    us = mix(hz.mul(0.24), float(1).sub(hz.mul(0.24)), step(0, dx)),
    uu = select(back.greaterThan(0.5), ub, us).clamp(0.004, 0.996),
    lod = log2(positionWorld.distance(cameraPosition).add(t).mul(0.34)).max(0),
    at = (x, y) => texture(rooms, vec2(cx.add(x).div(4), float(1).sub(cy.add(float(1).sub(y)).div(4)))).level(lod).rgb;
  const pic = at(uu, hy.clamp(0.01, 0.99)).mul(mix(float(0.62), float(1), back)),
    tube = step(abs(fract(hit.x.div(1.5)).sub(0.5)), 0.05)
      .mul(step(0.15, hz))
      .mul(step(hz, 0.85)),
    ceil = vec3(0.5, 0.52, 0.52).add(vec3(3.2, 3.5, 3.6).mul(tube)),
    tile = step(0.03, fract(hit.x.mul(1.6)))
      .mul(step(0.03, fract(hit.z.mul(1.6))))
      .mul(0.25)
      .add(0.75),
    floorC = at(ub, float(0.12))
      .mul(0.3)
      .add(vec3(0.16, 0.15, 0.13).mul(tile)),
    flatC = mix(floorC, ceil, up),
    room = mix(flatC, pic, max(back, side)).mul(mix(float(1.05), float(0.85), hz));
  const s = a.z,
    g = step(0.45, s),
    mull = max(
      step(abs(fract(uv().x.mul(3)).sub(0.5)), 0.49).oneMinus(),
      max(step(uv().y, 0.03), step(0.965, uv().y)),
    ).mul(g),
    sheen = pow5(float(1).sub(dz)).mul(g).mul(0.16);
  const cor = abs(fract(p.y.mul(9)).sub(0.5)).mul(2),
    rust = smoothstep(0.1, 0.7, noise2(p.xy.mul(1.7).add(s.mul(90)))),
    shut = mix(
      mix(mix(vec3(0.3, 0.31, 0.32), vec3(0.06, 0.14, 0.24), step(0.4, s)), vec3(0.1, 0.2, 0.12), step(0.75, s)),
      vec3(0.16, 0.07, 0.03),
      rust.mul(0.5),
    ).mul(cor.mul(0.55).add(0.45)),
    open = step(0.5, a.y);
  m.colorNode = mix(shut, vec3(0.02), open);
  m.emissiveNode = mix(
    room
      .mul(float(1).sub(mull.mul(0.86)))
      .mul(1.12)
      .add(vec3(0.3, 0.4, 0.6).mul(sheen)),
    vec3(0),
    open.oneMinus(),
  );
  return m;
}
const pow5 = (n) => n.clamp(0, 1).pow(5);
function atlasMaterial(picture, gain) {
  const m = new THREE.MeshLambertNodeMaterial(),
    k = picture.sample(uv()).rgb;
  m.colorNode = k.mul(0.5);
  m.emissiveNode = k.mul(attribute('glow', 'float')).mul(gain);
  return m;
}
// The boards of one part of the city: over its shops, on its roads and houses, and its traffic lights, whose numbers are painted on the same sheet as the road boards.
// Every part that is loaded has its own pictures. There are as many sheets as parts can be loaded at once, all made at the start, because hanging up a picture is
// quick and compiling a shader is not.
// Filtered like a real picture, or three.js would compile the shaders again for one
const dot = () => {
  const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  return Object.assign(t, {
    wrapS: REP,
    wrapT: REP,
    magFilter: THREE.LinearFilter,
    minFilter: THREE.LinearMipmapLinearFilter,
    colorSpace: THREE.SRGBColorSpace,
    generateMipmaps: true,
    anisotropy: 8,
    needsUpdate: true,
  });
};
// The pictures of all sheets. Several parts of the city can have the same one, which is then loaded once: file -> { users, there: promise of the texture }
const pictures = new Map();
let last = Promise.resolve(); // one at a time, because each takes 130 MB until it is packed
// strips: how to bring a picture while the player drives (src/render/pack.js), given its address and a texture to put it in. Without it: in one go, while nobody looks
const picture = (file, strips) => {
  let p = pictures.get(file);
  if (!p) {
    const load = () => new Promise((ok) => { const t = tex(file, 1, 8, () => ok(t)); }), // prettier-ignore
      gently = async () => {
        const t = dot(),
          turn = last;
        let done;
        last = new Promise((r) => (done = r));
        await turn;
        try {
          if (await strips(address(file), t)) return t;
        } finally {
          done();
        }
        t.dispose();
        return load();
      };
    p = { users: 0, there: strips ? gently().catch(load) : load() };
    pictures.set(file, p);
  }
  p.users++;
  return p;
};
const leave = async (file) => {
  const p = pictures.get(file);
  if (--p.users) return;
  const t = await p.there;
  if (p.users || pictures.get(file) !== p) return; // somebody has asked for it in the meantime
  pictures.delete(file);
  t.dispose();
};
export class Sheet {
  constructor() {
    this.blank = dot();
    this.part = null; // whose it is
    this.files = [];
    this.signs = texture(this.blank);
    this.boards = texture(this.blank);
    this.timer = uniform(new THREE.Vector4()); // where the numbers are, as shares of the sheet
    this.mats = {
      sign: atlasMaterial(this.signs, 1.7),
      board: atlasMaterial(this.boards, 1.15),
      sig: signalMaterial(this.boards, this.timer),
    };
  }
  // map: a part of the city with its boards. Resolves when the pictures hang
  show(part, map, strips) {
    this.part = part;
    const { file, items, size } = map.boards,
      r = items.timer;
    if (r) this.timer.value.set(r[0] / size[0], 1 - r[1] / size[1], r[2] / size[0], r[3] / size[1]);
    else this.timer.value.set(0, 0, 0, 0);
    this.files = [map.signs ?? 'signs.webp', file ?? 'boards.webp'];
    return Promise.all(
      [this.signs, this.boards].map(async (node, i) => {
        const t = await picture(this.files[i], strips).there;
        if (this.part === part) node.value = t;
      }),
    );
  }
  clear() {
    this.part = null;
    this.signs.value = this.boards.value = this.blank;
    for (const f of this.files.splice(0)) leave(f);
  }
}

// --- traffic lights work themselves out from the clock, with the same rule the traffic uses
function signalMaterial(boards, timer) {
  const m = new THREE.MeshBasicNodeMaterial(),
    a = attribute('sg', 'vec4'),
    kind = a.x,
    cyc = a.z.mul(11.5),
    u = time.add(a.w).mod(cyc),
    from = a.y.mul(11.5),
    green = step(from, u).mul(step(u, from.add(9))),
    amber = step(from.add(9), u).mul(step(u, from.add(11.5))),
    red = float(1).sub(max(green, amber)),
    is = (n) => step(abs(kind.sub(n)), 0.3);
  const on = is(0).mul(red).add(is(1).mul(amber)).add(is(2).mul(green)),
    hue = vec3(1, 0.04, 0.02)
      .mul(is(0))
      .add(vec3(1, 0.42, 0.02).mul(is(1)))
      .add(vec3(0.04, 1, 0.42).mul(is(2))),
    dots = smoothstep(1.15, 0.2, uv().x).mul(0.6).add(0.4),
    lamp = hue.mul(on.mul(7).mul(dots).add(0.035));
  const left = green
      .mul(from.add(9).sub(u))
      .add(amber.mul(from.add(11.5).sub(u)))
      .add(red.mul(from.sub(u).add(cyc).mod(cyc)))
      .ceil(),
    d = select(kind.lessThan(3.5), floor(left.div(10)), left.mod(10)),
    st = vec2(
      timer.x.add(d.add(uv().x.mul(0.96).add(0.02)).mul(timer.z).div(10)),
      timer.y.sub(float(1).sub(uv().y).mul(timer.w)),
    ),
    lum = boards.sample(st).level(0).rgb.length(),
    digit = mix(vec3(1, 0.06, 0.03), vec3(0.05, 1, 0.4), green).mul(lum.mul(3.4));
  m.colorNode = tamed(mix(lamp, digit, step(2.5, kind)));
  return m;
}
export function hazeMaterial() {
  const m = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
    }),
    // u from 0 to 1 is across the cone, and the whole number in front of it says which colour it has (LAMPS in mood.js)
    across = fract(uv().x),
    kind = floor(uv().x),
    e = smoothstep(0, 0.5, across).mul(smoothstep(1, 0.5, across)),
    tint = mix(
      mix(vec3(1, 0.62, 0.3), vec3(0.6, 0.69, 0.77), step(0.5, kind)),
      mix(vec3(0.92, 0.65, 0.34), vec3(0.5, 0.75, 0.55), step(2.5, kind)),
      step(1.5, kind),
    ),
    far = positionWorld.distance(cameraPosition),
    near = smoothstep(150, 60, far).mul(smoothstep(7, 26, far));
  m.colorNode = tint.mul(0.034);
  m.opacityNode = e.mul(uv().y.pow(2.2)).mul(near);
  return m;
}
export function shadeMaterial() {
  const m = new THREE.MeshBasicNodeMaterial({
      color: 0x000000,
      transparent: true,
      depthWrite: false,
      fog: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    }),
    e = uv().sub(0.5).mul(2),
    k = max(abs(e.x), abs(e.y)).mul(0.5).add(e.length().mul(0.5));
  m.opacityNode = smoothstep(1, 0.35, k).mul(0.72);
  return m;
}
