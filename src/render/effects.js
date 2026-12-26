// Contact shadows, tyre marks, tail-light trails, tyre smoke, and what flies about in a crash: sparks, dust, splinters and glass. Three draws in total.
import * as THREE from 'three/webgpu';
import { attribute, uv, float, vec3, smoothstep, length } from 'three/tsl';
import { adds } from './even.js';
class Dyn {
  // a buffer of quads rewritten every frame
  constructor(max, mat) {
    this.max = max;
    this.p = new Float32Array(max * 12);
    this.c = new Float32Array(max * 16);
    const g = (this.g = new THREE.BufferGeometry()),
      i = new Uint32Array(max * 6);
    for (let k = 0; k < max; k++)
      i.set(
        [0, 1, 2, 0, 2, 3].map((v) => v + k * 4),
        k * 6,
      );
    this.pa = new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage);
    this.ca = new THREE.BufferAttribute(this.c, 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pa);
    g.setAttribute('tint', this.ca);
    g.setIndex(new THREE.BufferAttribute(i, 1));
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.layers.set(1);
    this.n = 0;
  }
  begin(keep = 0) {
    this.n = keep;
  }
  quad(a, b, c, d, ca, cb, cc, cd) {
    if (this.n >= this.max) return;
    const o = this.n * 12,
      q = this.n * 16;
    [a, b, c, d].forEach((v, k) => this.p.set(v, o + k * 3));
    [ca, cb, cc, cd].forEach((v, k) => this.c.set(v, q + k * 4));
    this.n++;
  }
  end() {
    this.g.setDrawRange(0, this.n * 6);
    this.mesh.visible = this.n > 0;
    this.pa.needsUpdate = this.ca.needsUpdate = true;
  }
}
// What flies about when something is hit, by what it is made of (`of` in src/world/give.js), for every m/s: sparks, dust and bits, and the colours of the bits
const FLIES = {
  wall: { sparks: 1.6, dust: 0.3, bits: 0.5, tint: [[0.2, 0.18, 0.16]] },
  pole: { sparks: 2.6, dust: 0.1 },
  sheet: { sparks: 1.5 },
  car: { sparks: 1.7, bits: 0.6, tint: [[0.5, 0.06, 0.03]] },
  bike: { sparks: 1.4, bits: 0.4, tint: [[0.28, 0.27, 0.26]] },
  glass: { sparks: 0.3, bits: 2.6, tint: [[0.3, 0.38, 0.42]] },
  wood: { dust: 0.3, bits: 1.8, tint: [[0.16, 0.09, 0.045]] },
  plastic: {
    bits: 1.6,
    tint: [
      [0.42, 0.4, 0.34],
      [0.05, 0.16, 0.08],
      [0.4, 0.1, 0.05],
      [0.06, 0.13, 0.3],
      [0.4, 0.3, 0.08],
    ],
  }, // what was in the bin
};
const BITS = 70,
  SPARKS = 90,
  MARKS = 640,
  WHEELS = [
    [1.3, -0.78],
    [1.3, 0.78],
    [-1.3, -0.78],
    [-1.3, 0.78],
  ] /* front pair, then rear pair: metres forwards and to the right */,
  OCT = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * 6.283 + 0.39;
    return [
      Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.5,
      Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.5,
    ];
  });
export class Effects {
  constructor(scene) {
    const dark = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
      }),
      t = attribute('tint', 'vec4');
    dark.colorNode = t.rgb;
    dark.opacityNode = t.a;
    const add = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    adds(add);
    add.colorNode = t.rgb;
    add.opacityNode = t.a;
    this.dark = new Dyn(MARKS + 840 + BITS, dark);
    this.glow = new Dyn(420, add);
    this.dark.mesh.renderOrder = 1;
    this.glow.mesh.renderOrder = 3;
    this.mark = 0;
    this.last = new Map();
    this.trails = new Map();
    this.sparks = [];
    this.bits = [];
    const sm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
    sm.colorNode = vec3(0.23, 0.19, 0.16);
    sm.opacityNode = smoothstep(0.5, 0.05, length(uv().sub(0.5))).mul(attribute('fade', 'float'));
    this.S = 56;
    const g = new THREE.PlaneGeometry(1, 1);
    this.fade = new THREE.InstancedBufferAttribute(new Float32Array(this.S), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('fade', this.fade);
    this.smoke = new THREE.InstancedMesh(g, sm, this.S);
    this.smoke.frustumCulled = false;
    this.smoke.layers.set(1);
    this.smoke.renderOrder = 4;
    this.puffs = Array.from({ length: this.S }, () => ({ t: 9, x: 0, y: -99, z: 0, vx: 0, vz: 0, s: 1, a: 0 }));
    this.pi = 0;
    scene.add(this.dark.mesh, this.glow.mesh, this.smoke);
  }
  clear() {
    this.last.clear();
    this.trails.clear();
    this.sparks = [];
    this.bits = [];
    this.dark.c.fill(0);
    this.mark = 0;
    this.puffs.forEach((p) => (p.t = 9));
  }
  // Something is hit at a place. y: the ground. v: how hard, in m/s. of: what it is made of. vx, vz: where everything is carried along to. up: how high it was hit
  burst(x, y, z, v, of, vx = 0, vz = 0, up = 0.4) {
    const f = FLIES[of] ?? FLIES.wall,
      many = (k = 0, most) => Math.min(most, Math.floor(v * k + Math.random())),
      fly = (fast) => {
        const a = Math.random() * 6.28,
          s = fast * (1 + Math.random() * v * 0.25);
        return { x, y: y + up, z, vx: vx + Math.cos(a) * s, vy: 1 + Math.random() * 3.6, vz: vz + Math.sin(a) * s };
      };
    for (let i = many(f.sparks, 24); i > 0 && this.sparks.length < SPARKS; i--)
      this.sparks.push({ ...fly(2), t: 0.25 + Math.random() * 0.45 });
    for (let i = many(f.bits, 26); i > 0 && this.bits.length < BITS; i--)
      this.bits.push({
        ...fly(0.9),
        floor: y + 0.03,
        a: Math.random() * 6.28,
        w: (Math.random() - 0.5) * 24,
        s: (of === 'glass' ? 0.4 : 0.8) * (0.02 + Math.random() * 0.04),
        long: of === 'wood' ? 4 : 1.4,
        glint: of === 'glass',
        t: 1.2 + Math.random() * 1.2,
        tint: f.tint[Math.floor(Math.random() * f.tint.length)],
      });
    for (let i = many(f.dust, 5); i > 0; i--)
      Object.assign(this.puffs[this.pi++ % this.S], {
        ...{ t: 0, x, y: y + up, z, s: 0.8, a: 0.12 + Math.random() * 0.12 },
        vx: vx * 0.4 + (Math.random() - 0.5) * 2.4,
        vz: vz * 0.4 + (Math.random() - 0.5) * 2.4,
      });
  }
  // bodies: [{x,y,z,h,l,w,phys?,id,dim?}]. dim: how dark its shadow is, 0 to 1
  update(dt, bodies, camera) {
    const D = this.dark,
      A = (a) => [0, 0, 0, a];
    for (const b of bodies) {
      const p = b.phys;
      if (!p) continue;
      const ch = Math.cos(b.h),
        sh = Math.sin(b.h),
        now = WHEELS.map(([o, s]) => [b.x + ch * o - sh * s, b.y + 0.022, b.z + sh * o + ch * s]),
        was = this.last.get(b.id),
        far = was && Math.hypot(now[2][0] - was[2][0], now[2][2] - was[2][2]) > 0.35;
      if (far)
        for (const i of [0, 1, 2, 3]) {
          const sl = p.skid[i >> 1];
          if (sl < 0.08) continue;
          const a = was[i],
            c = now[i],
            dx = c[0] - a[0],
            dz = c[2] - a[2],
            L = Math.hypot(dx, dz) || 1,
            nx = (-dz / L) * 0.12,
            nz = (dx / L) * 0.12,
            k = A(sl * 0.42);
          if (L < 4) {
            const keep = D.n;
            D.n = this.mark;
            D.quad(
              [a[0] - nx, a[1], a[2] - nz],
              [a[0] + nx, a[1], a[2] + nz],
              [c[0] + nx, c[1], c[2] + nz],
              [c[0] - nx, c[1], c[2] - nz],
              k,
              k,
              k,
              k,
            );
            D.n = keep;
            this.mark = (this.mark + 1) % MARKS;
          }
        }
      if (far || !was || Math.max(p.skid[0], p.skid[1]) < 0.08) this.last.set(b.id, now);
      for (const axle of [0, 1]) {
        const sl = p.skid[axle];
        if (sl < 0.3 || Math.random() > dt * 55 * sl) continue;
        const at = now[axle * 2 + (Math.random() < 0.5 ? 0 : 1)];
        Object.assign(this.puffs[this.pi++ % this.S], {
          t: 0,
          x: at[0],
          y: b.y + 0.25,
          z: at[2],
          vx: p.vx * 0.25 + (Math.random() - 0.5) * 2,
          vz: p.vz * 0.25 + (Math.random() - 0.5) * 2,
          s: 0.8,
          a: sl * 0.3,
        });
      }
    }
    D.begin(MARKS);
    for (const b of bodies) {
      const ch = Math.cos(b.h),
        sh = Math.sin(b.h),
        P = (k, m) => {
          const u = OCT[k % 8][0] * (b.l / 2) * m,
            v = OCT[k % 8][1] * (b.w / 2) * m;
          return [b.x + ch * u - sh * v, b.y + 0.03, b.z + sh * u + ch * v];
        },
        C = [b.x, b.y + 0.03, b.z],
        a = A(0.88 * (b.dim ?? 1)),
        e = A(0);
      for (let k = 0; k < 8; k += 2) D.quad(C, P(k, 0.86), P(k + 1, 0.86), P(k + 2, 0.86), a, a, a, a);
      for (let k = 0; k < 8; k++) D.quad(P(k, 0.86), P(k, 1.32), P(k + 1, 1.32), P(k + 1, 0.86), a, e, e, a);
    }
    this.bits = this.bits.filter((s) => (s.t -= dt) > 0);
    for (const s of this.bits) {
      s.vy -= 9.8 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      if (s.y < s.floor) {
        s.y = s.floor;
        s.vy = Math.abs(s.vy) > 1 ? -s.vy * 0.3 : 0;
        s.vx *= 0.55;
        s.vz *= 0.55;
        s.w *= 0.4;
      }
      s.a += s.w * dt;
      const ca = Math.cos(s.a),
        sa = Math.sin(s.a),
        tip = s.vy === 0 ? 0 : sa,
        [ux, uy, uz] = [ca * s.s * s.long, tip * s.s * s.long * 0.7, sa * s.s * s.long],
        [wx, wz] = [-sa * s.s, ca * s.s],
        lit = s.glint ? 0.35 + 2 * Math.abs(sa) ** 6 : 1, // glass catches the light once in every turn
        c = [...s.tint.map((v) => v * lit), Math.min(s.glint ? 0.75 : 0.9, s.t * 2.5)];
      D.quad(
        [s.x - ux - wx, s.y - uy, s.z - uz - wz],
        [s.x + ux - wx, s.y + uy, s.z + uz - wz],
        [s.x + ux + wx, s.y + uy, s.z + uz + wz],
        [s.x - ux + wx, s.y - uy, s.z - uz + wz],
        ...[c, c, c, c],
      );
    }
    D.end();
    const G = this.glow;
    G.begin();
    const cam = camera.position;
    for (const b of bodies) {
      const p = b.phys;
      if (!p) continue;
      let T = this.trails.get(b.id);
      if (!T) this.trails.set(b.id, (T = []));
      const ch = Math.cos(b.h),
        sh = Math.sin(b.h);
      T.unshift([b.x - ch * 2.1, b.y + 0.72, b.z - sh * 2.1, -sh, ch]);
      if (T.length > 13) T.pop();
      const k = Math.min(1, Math.max(0, p.speed - 30) / 34) * (p.boosting ? 1 : 0.45);
      if (k <= 0.02) continue;
      const col = p.boosting ? [0.7, 0.5, 2.6] : [2.6, 0.12, 0.07];
      for (let i = 0; i < T.length - 1; i++)
        for (const s of [-0.62, 0.62]) {
          const a = T[i],
            c = T[i + 1],
            f = (1 - i / 12) ** 2 * 0.34 * k,
            f2 = (1 - (i + 1) / 12) ** 2 * 0.34 * k,
            w = 0.05,
            Z = [0, 0, 0, 0];
          if (Math.hypot(a[0] - c[0], a[2] - c[2]) > 6) break;
          for (const e of [-w, w])
            G.quad(
              [a[0] + a[3] * s, a[1], a[2] + a[4] * s],
              [a[0] + a[3] * s, a[1] + e, a[2] + a[4] * s],
              [c[0] + c[3] * s, c[1] + e, c[2] + c[4] * s],
              [c[0] + c[3] * s, c[1], c[2] + c[4] * s],
              [...col, f],
              Z,
              Z,
              [...col, f2],
            );
        }
      if (p.boosting)
        for (const s of [-0.42, 0.42]) {
          const L = 0.5 + Math.random() * 0.5,
            x = b.x - ch * 2.2 - sh * s,
            z = b.z - sh * 2.2 + ch * s,
            y = b.y + 0.33,
            q = [0.5, 1.4, 5];
          G.quad(
            [x, y - 0.09, z],
            [x, y + 0.09, z],
            [x - ch * L, y + 0.01, z - sh * L],
            [x - ch * L, y - 0.01, z - sh * L],
            [...q, 0.9],
            [...q, 0.9],
            [...q, 0],
            [...q, 0],
          );
          G.quad(
            [x + sh * 0.09, y, z - ch * 0.09],
            [x - sh * 0.09, y, z + ch * 0.09],
            [x - ch * L, y, z - sh * L],
            [x - ch * L, y, z - sh * L],
            [...q, 0.9],
            [...q, 0.9],
            [...q, 0],
            [...q, 0],
          );
        }
    }
    this.sparks = this.sparks.filter((s) => (s.t -= dt) > 0);
    for (const s of this.sparks) {
      s.vy -= 12 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      const k = 0.045,
        c = [7, 3.2, 0.9, Math.min(1, s.t * 4)],
        e = [s.x - s.vx * k, s.y - s.vy * k, s.z - s.vz * k];
      G.quad(
        [s.x, s.y - 0.012, s.z],
        [s.x, s.y + 0.012, s.z],
        [e[0], e[1] + 0.006, e[2]],
        [e[0], e[1] - 0.006, e[2]],
        c,
        c,
        c,
        c,
      );
    }
    G.end();
    const M = new THREE.Matrix4(),
      q = camera.quaternion,
      v = new THREE.Vector3(),
      sc = new THREE.Vector3();
    this.puffs.forEach((p, i) => {
      p.t += dt;
      const L = p.t / 1.5;
      if (L < 1) {
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.y += 0.75 * dt;
      }
      const s = L < 1 ? 0.7 + L * 3.2 : 0.0001;
      M.compose(v.set(p.x, p.y, p.z), q, sc.set(s, s, s));
      this.smoke.setMatrixAt(i, M);
      this.fade.array[i] = L < 1 ? p.a * (1 - L) ** 1.4 : 0;
    });
    this.smoke.instanceMatrix.needsUpdate = this.fade.needsUpdate = true;
  }
}
