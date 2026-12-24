// The walls of the houses: old plaster with rain streaks and cracks, windows that sit back in it, and the rooms behind.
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
} from 'three/tsl';
import { LIGHT } from '../../quality.js';
import { FL } from './tile.js';
import { REP, V, sq, tex } from './materials.js';
// Eight metres of old plaster, painted once while the game loads. Red and green: how it slopes along and up, from the trowel, from mended patches and from cracks.
// Blue: clouds, from which stains are made. Alpha: half is plain, more is a mended patch, less is a crack.
const SLOPE = 0.5; // the steepest slope it can hold
function plaster() {
  const N = 512,
    PX = 8 / N,
    high = new Float32Array(N * N),
    cloud = new Float32Array(N * N),
    mark = new Float32Array(N * N),
    at = (x, y) => (y & (N - 1)) * N + (x & (N - 1));
  let s = 11;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647,
    soft = (t) => t * t * (3 - 2 * t);
  // hills as wide as the picture divided by n
  const hills = (to, n, tall) => {
    const g = Float32Array.from({ length: n * n }, rnd),
      k = n / N;
    for (let j = 0; j < N; j++) {
      const Y = Math.floor(j * k),
        v = soft(j * k - Y),
        a = Y * n,
        b = ((Y + 1) % n) * n;
      for (let i = 0; i < N; i++) {
        const X = Math.floor(i * k),
          u = soft(i * k - X),
          X1 = (X + 1) % n,
          low = g[a + X] + (g[a + X1] - g[a + X]) * u,
          up = g[b + X] + (g[b + X1] - g[b + X]) * u;
        to[j * N + i] += (low + (up - low) * v - 0.5) * tall;
      }
    }
  };
  for (const [n, tall] of [[8, 0.05], [32, 0.016], [128, 0.005]]) hills(high, n, tall); // prettier-ignore
  for (const [n, tall] of [[4, 0.5], [16, 0.5], [64, 0.35]]) hills(cloud, n, tall); // prettier-ignore
  for (let k = 0; k < 7; k++) {
    const x = rnd() * N,
      y = rnd() * N,
      w = 14 + rnd() * 34,
      h = 10 + rnd() * 30,
      lean = rnd() - 0.5;
    for (let j = -60; j <= 60; j++)
      for (let i = -60; i <= 60; i++) {
        const o = at(Math.floor(x + i), Math.floor(y + j)),
          out = Math.max(Math.abs(i + j * lean * 0.5) - w, Math.abs(j - i * lean * 0.3) - h) + cloud[o] * 14,
          on = soft(Math.min(1, Math.max(0, 0.5 - out / 3)));
        high[o] += on * 0.006;
        mark[o] = Math.max(mark[o], on * 0.6);
      }
  }
  for (let k = 0; k < 7; k++) {
    let x = rnd() * N,
      y = rnd() * N,
      way = rnd() * 6.28;
    for (let n = 40 + rnd() * 90; n > 0; n--) {
      way += (rnd() - 0.5) * 0.6;
      x += Math.cos(way);
      y += Math.sin(way);
      const o = at(Math.floor(x), Math.floor(y));
      high[o] -= 0.004;
      mark[o] = -0.7;
    }
  }
  const d = new Uint8Array(N * N * 4),
    byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const o = j * N + i,
        slope = (a, b) => ((high[b] - high[a]) / (2 * PX) / SLOPE) * 0.5 + 0.5;
      d[o * 4] = byte(slope(at(i - 1, j), at(i + 1, j)));
      d[o * 4 + 1] = byte(slope(at(i, j - 1), at(i, j + 1)));
      d[o * 4 + 2] = byte(cloud[o] + 0.5);
      d[o * 4 + 3] = byte(mark[o] * 0.5 + 0.5);
    }
  const t = new THREE.DataTexture(d, N, N);
  t.wrapS = t.wrapT = REP;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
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
  // --- plaster
  const shift = vec2(seed.mul(37.7), seed.mul(17.3)),
    old = plaster(),
    skin = texture(old, uv().mul(0.125).add(shift)).toVar(),
    runs = texture(old, vec2(u.mul(0.25), y.mul(0.028)).add(shift)).b, // the same clouds drawn out downwards: where water ran
    mark = skin.a.mul(2).sub(1),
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
      runs
        .add(
          under
            .mul(beside)
            .mul(smoothstep(1.1, 0, below))
            .mul(0.22),
        )
        .add(smoothstep(1.3, 0, slab).mul(0.16))
        .add(pipe.mul(0.3))
        .add(skin.b.sub(0.5).mul(0.35))
        .add(fract(house.mul(13.3)).mul(0.26).sub(0.2)), // some were painted last year, some never
    ),
    damp = smoothstep(1.15, 0.1, y.add(skin.b.sub(0.5).mul(1.6))),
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
    brick = max(step(0.94, fract(y.mul(6.5))), step(0.965, fract(u.mul(2.6).add(floor(y.mul(6.5)).mul(0.5)))))
      .mul(step(0.86, seed))
      .mul(smoothstep(0.05, 0.015, dotted))
      .mul(0.35),
    paint = mix(vec3(1.1, 1, 0.86), vec3(0.92, 1, 1.04), house).mul(fract(house.mul(7.7)).mul(0.3).add(0.85));
  const wall = tone
      .mul(paint)
      .mul(vec3(0.33, 0.305, 0.25))
      .mul(skin.b.mul(0.4).add(0.85))
      .mul(mark.mul(0.35).add(1))
      .mul(mix(vec3(1), vec3(0.44, 0.45, 0.43), stain))
      .mul(shade)
      .mul(float(1).sub(damp.mul(0.5)))
      .mul(float(1).sub(brick))
      .mul(sill.mul(0.35).add(1)),
    cut = tone.mul(paint).mul(vec3(0.27, 0.25, 0.205)); // the sides of the opening
  // one behind the other, so that no plaster shines through where two of them share a dot
  const wood = mix(vec3(0.1, 0.085, 0.07), vec3(0.13, 0.05, 0.02), wada),
    opening = mix(mix(mix(cut, wood, pane), vec3(0.02, 0.025, 0.03), open), vec3(0.045, 0.04, 0.036), grille);
  m.colorNode = mix(wall, opening, hole);
  m.roughnessNode = mix(float(0.88).sub(max(damp.mul(0.42), stain.mul(0.15))), float(0.16), glass).add(N.y.mul(0.4));
  m.metalnessNode = float(0);
  m.emissiveNode = room
    .mul(glass)
    .mul(smoothstep(0, 0.3, into).mul(0.4).add(0.6))
    .add(lamp.mul(reveal).mul(0.12)) // the room lights the sides of its window
    .mul(0.62);
  // --- slopes along and up. The grit is the finest, so it fades first
  const broad = skin.xy
      .mul(2)
      .sub(1)
      .mul(SLOPE)
      .mul(smoothstep(0.14, 0.03, dotted)),
    grit = LIGHT
      ? vec2(0)
      : texture(tex('worn_nor'), uv().mul(0.27))
          .xy.mul(2)
          .sub(1)
          .mul(smoothstep(0.035, 0.008, dotted))
          .mul(0.36),
    slope = grit.sub(broad).add(vec2(0, sill.mul(0.9))),
    turned = mix(
      T.mul(float(0.5).sub(q.x).mul(2).mul(wada)).add(vec3(0, 1, 0).mul(sgn(float(0.5).sub(q.y)))), // an arch leans inwards
      T.mul(sgn(float(0.5).sub(q.x))),
      side,
    ),
    faced = N.add(T.mul(slope.x)).add(vec3(0, slope.y, 0));
  m.normalNode = transformNormalToView(mix(faced, mix(turned, N, pane.mul(0.75).add(0.25)), hole).normalize());
  return m;
}
