// The long streaks that lamps, neon and signals draw on a wet road, worked out from where each light is instead of taken from a picture of it.
// The mirror picture (reflection.js) is drawn afresh for every frame on a grid of pixels, and a small bright lamp sparkles as it moves across that grid. Here every light is a smooth curve: there is nothing to sparkle.
// The mirror shows lights only up to CAP, and the streaks add what is above it, so together they are as bright as the real thing. All streaks go into one small picture, which the ground reads once.
import * as THREE from 'three/webgpu';
import {
  Fn,
  attribute,
  positionGeometry,
  uniform,
  varying,
  vec2,
  vec3,
  vec4,
  float,
  abs,
  max,
  min,
  dot,
  exp,
  length,
  select,
  cameraProjectionMatrix,
  cameraViewMatrix,
} from 'three/tsl';
import { E, CAP } from '../world/city/emitters.js';
import { LIGHT } from '../quality.js';
const MOST = LIGHT ? 500 : 1000,
  BOXES = 24,
  TALL = 300,
  REACH = 165,
  LOOK = 10; // streaks and vehicles at once, height of the picture, how far lights reach, and in how many frames every light is checked for houses in between
export const LONG = uniform(0.05),
  THIN = uniform(0.006); // how far a streak runs and how soft its sides are, as a share of the screen's height
const over = (r, g, b) => {
  const m = Math.max(r, g, b);
  return m > CAP ? 1 - CAP / m : 0;
};
// Is there a house between this light and that point? 0 to 1, soft at corners. from: metres from the light where the look begins
export function clear(surface, x, z, X, Z, from = 2.5) {
  const dx = X - x,
    dz = Z - z,
    D = Math.hypot(dx, dz);
  let hit = 0;
  for (let s = from; s < D - 1 && hit < 2; s += 1.5) if (surface(x + (dx * s) / D, z + (dz * s) / D) === 3) hit++;
  return 1 - hit / 2;
}
// The colour of light number o / E in this list, now: signal lamps go on and off. Null when it is dark. The answer is used again by the next call
const now = [0, 0, 0],
  SIGNAL = [
    [1, 0.04, 0.02],
    [1, 0.42, 0.02],
    [0.04, 1, 0.42],
  ];
export function lit(L, o, time) {
  const kind = L[o + 14];
  for (let k = 0; k < 3; k++) now[k] = L[o + 10 + k];
  if (kind < 0) return now;
  const cyc = L[o + 16] * 11.5,
    u = (((time + L[o + 17]) % cyc) + cyc) % cyc,
    f = L[o + 15] * 11.5,
    green = u >= f && u < f + 9,
    amber = u >= f + 9 && u < f + 11.5;
  if (!(kind < 0.5 ? !green && !amber : kind < 1.5 ? amber : green)) return null;
  const r = now[0];
  for (let k = 0; k < 3; k++) now[k] = SIGNAL[Math.round(kind)][k] * r * 0.75;
  return now;
}
export class Streaks {
  // surface(x, z): 3 where a house stands. For the river there is a second one: of: the first, whose lights it shows too, long: how much farther they run
  constructor(surface, { of = null, long = 1 } = {}) {
    this.surface = surface;
    this.of = of;
    this.squares = [];
    this.scene = new THREE.Scene();
    this.target = new THREE.RenderTarget(TALL * 2, TALL, { type: THREE.HalfFloatType, samples: 4 });
    this.texture = this.target.texture;
    this.texture.name = 'streaks';
    this.plane = uniform(new THREE.Vector4(0, 1, 0, 0));
    this.aspect = uniform(2);
    this.turn = 0;
    this.n = this.boxes = 0;
    const LONGER = LONG.mul(long),
      inst = (n, k) => new THREE.InstancedBufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage),
      mirror = (p) => p.sub(this.plane.xyz.mul(dot(this.plane.xyz, p).sub(this.plane.w).mul(2)));
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(Float32Array.from([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.A = inst(MOST, 4);
    this.B = inst(MOST, 3);
    this.C = inst(MOST, 3);
    g.setAttribute('endA', this.A);
    g.setAttribute('endB', this.B);
    g.setAttribute('tint', this.C);
    // the two ends of a light in the mirror, then a soft band along the line between them; all lengths are shares of the screen's height
    const m = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
      VP = cameraProjectionMatrix.mul(cameraViewMatrix),
      here = varying(vec2(0)),
      across = varying(float(0)),
      lean = varying(float(0)),
      reach = varying(float(1)),
      light = varying(vec3(0));
    m.vertexNode = Fn(() => {
      const endA = attribute('endA', 'vec4'),
        a = VP.mul(vec4(mirror(endA.xyz), 1)).toVar(),
        b = VP.mul(vec4(mirror(attribute('endB', 'vec3')), 1)).toVar(),
        size = vec2(this.aspect, 1).mul(0.5),
        pa = a.xy.div(a.w).mul(size),
        pb = b.xy.div(b.w).mul(size),
        d = pb.sub(pa).toVar(),
        k = cameraProjectionMatrix.element(1).element(1).div(a.w.add(b.w)).toVar(),
        thick = endA.w.mul(k).toVar();
      const slope = d.y
          .mul(d.x)
          .div(d.x.mul(d.x).add(THIN.mul(THIN)))
          .toVar(),
        rest = abs(d.y)
          .sub(abs(slope.mul(d.x)))
          .mul(0.5),
        L = LONGER.mul(LONGER).add(rest.mul(rest)).add(thick.mul(thick).mul(0.25)).sqrt().toVar(),
        w = max(abs(d.x), THIN.mul(0.4)).toVar();
      const q = positionGeometry.xy
        .mul(vec2(w.mul(0.5).add(THIN.mul(2.4)), abs(slope.mul(d.x)).mul(0.5).add(L.mul(4.4))))
        .toVar();
      here.assign(q);
      across.assign(w);
      lean.assign(slope);
      reach.assign(L);
      light.assign(attribute('tint', 'vec3').mul(thick.mul(max(length(d), thick)).div(L.mul(1.772).mul(w))));
      return select(
        min(a.w, b.w).greaterThan(0.3),
        vec4(
          pa
            .add(pb)
            .mul(0.5)
            .add(q)
            .sub(vec2(0, LONGER.mul(0.3)))
            .div(size),
          a.z.div(a.w).add(b.z.div(b.w)).mul(0.5),
          1,
        ),
        vec4(2, 2, 2, 1),
      );
    })();
    const side = (x) => float(1).div(exp(x.mul(-2.4).div(THIN)).add(1)),
      v = here.y.sub(lean.mul(here.x)).div(reach);
    m.colorNode = light.mul(side(here.x.add(across.mul(0.5))).sub(side(here.x.sub(across.mul(0.5))))).mul(
      exp(v.mul(v).negate())
        .mul(0.72)
        .add(exp(v.mul(v).mul(-0.2066)).mul(0.127)),
    );
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.name = 'streaks';
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    // vehicles stand between the road and the lights: plain black boxes, upside down
    const box = new THREE.InstancedBufferGeometry().copy(new THREE.BoxGeometry(2, 2, 2));
    this.P = inst(BOXES, 4);
    this.Q = inst(BOXES, 3);
    box.setAttribute('spot', this.P);
    box.setAttribute('extent', this.Q);
    const dark = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false }),
      s = attribute('spot', 'vec4'),
      o = positionGeometry.mul(attribute('extent', 'vec3')),
      ch = s.w.cos(),
      sh = s.w.sin();
    dark.colorNode = vec3(0);
    dark.vertexNode = VP.mul(
      vec4(mirror(s.xyz.add(vec3(ch.mul(o.x).sub(sh.mul(o.z)), o.y, sh.mul(o.x).add(ch.mul(o.z))))), 1),
    );
    this.solid = new THREE.Mesh(box, dark);
    this.solid.name = 'vehicles in front of streaks';
    this.solid.frustumCulled = false;
    this.solid.renderOrder = -1;
    this.scene.add(this.solid);
  }
  add(list, x, z, s, key) {
    if (list?.length)
      this.squares.push({
        key,
        list,
        x: x + s / 2,
        z: z + s / 2,
        r: s * 0.71,
        n: list.length / E,
        seen: new Float32Array(list.length / E).fill(-1),
        d: 0,
      });
  }
  drop(key) {
    this.squares = this.squares.filter((s) => s.key !== key);
  }
  open(x, z) {
    return clear(this.surface, x, z, this.cx, this.cz);
  }
  put(ax, ay, az, bx, by, bz, area, r, g, b) {
    const n = this.n,
      mx = (ax + bx) / 2 - this.cx,
      my = (ay + by) / 2 - this.cy,
      mz = (az + bz) / 2 - this.cz;
    if (n >= MOST || mx * this.fx + my * this.fy + mz * this.fz < 0.5) return;
    const D2 = mx * mx + my * my + mz * mz;
    if (Math.max(r, g, b) * area < D2 * 4e-6) return; // too faint to see
    const l = Math.max(Math.hypot(bx - ax, by - ay, bz - az), Math.sqrt(area)),
      A = this.A.array,
      B = this.B.array,
      C = this.C.array;
    A[n * 4] = ax;
    A[n * 4 + 1] = ay;
    A[n * 4 + 2] = az;
    A[n * 4 + 3] = area / l;
    B[n * 3] = bx;
    B[n * 3 + 1] = by;
    B[n * 3 + 2] = bz;
    C[n * 3] = r;
    C[n * 3 + 1] = g;
    C[n * 3 + 2] = b;
    this.n = n + 1;
  }
  // ground: the mirror's plane; the river's streaks come after those of the road. time: the clock of the signals. fog: how thick the air is
  begin(camera, ground, dt, time, fog) {
    const e = camera.matrixWorld.elements,
      q = (this.normal ??= new THREE.Vector3()).set(0, 0, 1).applyQuaternion(ground.quaternion),
      w = q.dot(ground.position);
    this.plane.value.set(q.x, q.y, q.z, w);
    this.cx = e[12];
    this.cy = e[13];
    this.cz = e[14];
    this.fx = -e[8];
    this.fy = -e[9];
    this.fz = -e[10];
    this.n = this.boxes = 0;
    this.turn = (this.turn + 1) % LOOK;
    this.fog = fog;
    const up = 2 * (this.cx * q.x + this.cy * q.y + this.cz * q.z - w),
      X = this.cx - q.x * up,
      Y = this.cy - q.y * up,
      Z = this.cz - q.z * up,
      ease = Math.min(1, dt * 7);
    this.under = [X, Y, Z];
    const { squares } = this.of ?? this;
    if (!this.of) {
      for (const s of squares) s.d = Math.hypot(s.x - this.cx, s.z - this.cz) - s.r;
      squares.sort((a, b) => a.d - b.d); // nearest first, so that a full list drops the farthest
    }
    for (const s of squares) {
      if (s.d > REACH) break;
      const L = s.list,
        S = s.seen;
      for (let i = 0, o = 0; i < s.n; i++, o += E) {
        const x = (L[o] + L[o + 3]) / 2,
          y = (L[o + 1] + L[o + 4]) / 2,
          z = (L[o + 2] + L[o + 5]) / 2,
          dx = x - this.cx,
          dy = y - this.cy,
          dz = z - this.cz,
          d = Math.hypot(dx, dy, dz);
        if (d > REACH || dx * this.fx + dy * this.fy + dz * this.fz < 0.5 || x * q.x + y * q.y + z * q.z - w < 0.1)
          continue;
        if (S[i] < 0) S[i] = this.open(x, z);
        else if ((i + this.turn) % LOOK === 0) {
          const to = this.open(x, z);
          S[i] += (to - S[i]) * Math.min(1, ease * LOOK * 0.5);
          if (Math.abs(to - S[i]) < 0.02) S[i] = to;
        }
        if (S[i] < 0.01) continue;
        const c = lit(L, o, time);
        if (!c) continue;
        const [r, g, b] = c;
        const vx = X - x,
          vy = Y - y,
          vz = Z - z,
          v = Math.hypot(vx, vy, vz),
          face = (L[o + 6] * vx + L[o + 7] * vy + L[o + 8] * vz) / v,
          area =
            (L[o + 13] ? Math.abs(face) : Math.max(0, face)) +
            (L[o + 9] - Math.hypot(L[o + 6], L[o + 7], L[o + 8])) / 4,
          far = Math.min(1, (REACH - d) / 45),
          on = S[i] * far * Math.exp(-((d * fog) ** 2));
        if (area > 1e-5) this.put(L[o], L[o + 1], L[o + 2], L[o + 3], L[o + 4], L[o + 5], area, r * on, g * on, b * on);
      }
    }
  }
  // a vehicle and its lamps: { x, y, z, h }, half its length, height and width, and [{ x, y, z0, z1, area, dir, rgb }] in its own directions
  vehicle(v, l, t, w, lamps) {
    if (this.boxes < BOXES) {
      const i = this.boxes++;
      this.P.array.set([v.x, v.y + t, v.z, v.h], i * 4);
      this.Q.array.set([l, t, w], i * 3);
    }
    const c = Math.cos(v.h),
      s = Math.sin(v.h),
      [X, , Z] = this.under;
    for (const q of lamps) {
      const x = q.x + q.dir * 0.12,
        ax = v.x + c * x - s * q.z0,
        az = v.z + s * x + c * q.z0,
        bx = v.x + c * x - s * q.z1,
        bz = v.z + s * x + c * q.z1,
        dx = X - ax,
        dz = Z - az,
        D = Math.hypot(dx, dz) || 1,
        face = ((dx * c + dz * s) / D) * q.dir;
      if (face < 0.05 || D > 130) continue;
      const k = over(...q.rgb) * face * Math.min(1, (130 - D) / 40) * Math.exp(-((D * this.fog) ** 2));
      if (k > 0) this.put(ax, v.y + q.y, az, bx, v.y + q.y, bz, q.area, q.rgb[0] * k, q.rgb[1] * k, q.rgb[2] * k);
    }
  }
  draw(renderer, camera) {
    this.aspect.value = camera.aspect;
    const W = Math.round(Math.min(2.4, camera.aspect) * TALL);
    if (this.target.width !== W) this.target.setSize(W, TALL);
    this.mesh.geometry.instanceCount = this.n;
    this.solid.geometry.instanceCount = this.boxes;
    this.solid.visible = this.boxes > 0;
    this.mesh.visible = this.n > 0;
    for (const [a, n] of [
      [this.A, this.n * 4],
      [this.B, this.n * 3],
      [this.C, this.n * 3],
      [this.P, this.boxes * 4],
      [this.Q, this.boxes * 3],
    ]) {
      a.clearUpdateRanges();
      if (n) {
        a.addUpdateRange(0, n);
        a.needsUpdate = true;
      }
    }
    const old = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, camera);
    renderer.setRenderTarget(old);
  }
}
// The lamps of a vehicle, from its triangles: type(i) says what corner i belongs to (1 or 2 lamps, 0 anything else). Left and right are kept apart.
export function lampsOf(position, index, type) {
  const by = new Map();
  for (let i = 0; i < index.count; i += 3) {
    const v = [0, 1, 2].map((k) => index.getX(i + k)),
      t = type(v[0]);
    if (!t) continue;
    const P = v.map((k) => [position.getX(k), position.getY(k), position.getZ(k)]),
      a = P[1].map((q, k) => q - P[0][k]),
      b = P[2].map((q, k) => q - P[0][k]),
      n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      z = (P[0][2] + P[1][2] + P[2][2]) / 3,
      x = (P[0][0] + P[1][0] + P[2][0]) / 3,
      key = `${t}${Math.abs(z) < 0.14 ? 0 : Math.sign(z)}${Math.sign(x)}`,
      l = by.get(key) ?? { t, S: 0, x: 0, y: 0, z0: 1e9, z1: -1e9 },
      S = Math.abs(n[0]) / 2;
    l.S += S;
    l.x += x * S;
    l.y += ((P[0][1] + P[1][1] + P[2][1]) / 3) * S;
    for (const q of P) {
      l.z0 = Math.min(l.z0, q[2]);
      l.z1 = Math.max(l.z1, q[2]);
    }
    by.set(key, l);
  }
  return [...by.values()]
    .filter((l) => l.S > 1e-4)
    .map((l) => ({
      type: l.t,
      x: l.x / l.S,
      y: l.y / l.S,
      z0: l.z0,
      z1: l.z1,
      area: Math.min(l.S, (l.z1 - l.z0) * 0.3 + 0.01),
      dir: Math.sign(l.x),
    }));
}
