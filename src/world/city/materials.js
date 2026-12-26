// Every surface in the city that is not a wall (walls.js) or the ground (ground.js). Few materials, because each one costs a compile on a phone's first visit.
import * as THREE from 'three/webgpu';
import {
  uniform,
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
  floor,
  abs,
  max,
  min,
  select,
  attribute,
  positionWorld,
  cameraPosition,
  normalWorld,
  log2,
  positionGeometry,
  modelViewMatrix,
  renderGroup,
  varying,
} from 'three/tsl';
import { THIN } from '../geo-core.js';
import { noise2, noise3 } from '../noise.js';
import { tamed } from '../../render/reflection.js';
import { packed } from '../../render/pack.js';
import { adds } from '../../render/even.js';
import { SHOWS, playing } from './shows.js';
const tl = new THREE.TextureLoader();
export const REP = THREE.RepeatWrapping;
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
export const V = () => positionWorld.sub(cameraPosition).normalize(),
  sq = (n) => n.mul(n);

// --- plain coloured things, and anything that glows
const sharp = new URLSearchParams(globalThis.location?.search).get('thin') === '0';
// Thin parts never get thinner than this many pixels, and as much dimmer as they got wider, so their light stays the same: what glows, and what does not. 0: as they are (?thin=0)
export const thin = uniform(new THREE.Vector2(...(sharp ? [0, 0] : [1.2, 0.75]))).setGroup(renderGroup);
const pixel = uniform(0) // half the width of a pixel, one metre from the eye
  .setGroup(renderGroup)
  .onRenderUpdate(({ camera, renderer }) => {
    const h = renderer.getRenderTarget()?.height ?? renderer.getDrawingBufferSize(size).y;
    return 1 / (camera.projectionMatrix.elements[5] * h);
  });
const size = new THREE.Vector2();
// Light that changes its colour (shows.js). In the place of its colour stands how bright it is, which show it belongs to, and where in it, from 0 to 1
const shared = (v) => uniform(v).setGroup(renderGroup);
function played(c) {
  const now = SHOWS.map((s) => {
      const U = { from: shared(new THREE.Vector3()), to: shared(new THREE.Vector3()), far: shared(0) };
      U.far.onRenderUpdate(() => {
        const p = playing(s, time.value);
        U.from.value.set(...p.from);
        U.to.value.set(...p.to);
        return p.far;
      });
      return U;
    }),
    k = max(c.r, 0.01),
    which = step(0.5, c.g.div(k)),
    at = c.b.div(k),
    [a, b] = now.map((U) => mix(U.from, U.to, smoothstep(at, at.add(0.2), U.far.mul(1.2))));
  return mix(a, b, which).mul(c.r);
}
// changing: for light that changes its colour
export function toneMaterial(changing = false) {
  const m = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide }),
    t = attribute('tint', 'vec4'),
    c = sq(t.rgb),
    lit = step(0.002, t.a);
  // thinness() in src/world/geo-core.js says what the fourth byte of the normal means
  const n = attribute('normal', 'vec4'),
    b = n.w.mul(127).round(),
    k = b.add(step(b, -0.5).mul(251)).sub(1).toVar(),
    is = step(0, k),
    r = floor(k.div(5)).mul(Math.log2(THIN.step)).exp2().mul(THIN.least).toVar(),
    way = k.mod(5).sub(1).toVar(),
    up = floor(way.div(2)),
    out = n.xyz.add(vec3(n.z.negate(), 0, n.x).mul(way.sub(up.mul(2)).mul(2).sub(1)).add(vec3(0, up.mul(2).sub(1), 0)).mul(step(0, way))), // prettier-ignore
    far = modelViewMatrix.mul(vec4(positionGeometry, 1)).z.negate(),
    // what does not glow gets three times as thick at most, or a far railing with its many bars would close up
    more = far.mul(pixel).mul(mix(thin.y, thin.x, lit)).sub(r).clamp(0, r.mul(mix(float(2), float(1e3), lit))).mul(is).toVar(); // prettier-ignore
  m.positionNode = positionGeometry.add(out.mul(more));
  const dim = varying(r.div(r.add(more)));
  m.colorNode = c
    .mul(noise3(positionWorld.mul(1.3)).mul(0.32).add(0.86))
    .mul(lit.oneMinus())
    .mul(dim);
  m.emissiveNode = tamed((changing ? played(c) : c).mul(t.a.mul(24))).mul(dim);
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
  adds(m);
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
