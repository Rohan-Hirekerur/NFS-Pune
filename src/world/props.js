// Vehicles and street furniture from public/props (built by tools/build-models.mjs), drawn as instances with one shared material.
import * as THREE from 'three/webgpu';
import { attribute, texture, uv, vec3, vec4, mix, step, floor, mod, varying, clamp, max, dot } from 'three/tsl';
import { still } from '../render/still.js';
import { packed } from '../render/pack.js';
import { tamed } from '../render/reflection.js';
import { lampsOf } from '../render/streaks.js';
const hex = (l) => l.split(' ').map((h) => parseInt(h, 16));
// what a hue of 0..1 means: a car's paint, a two-wheeler's paint, and people's clothes (sRGB, repeated entries are more common)
const CARS = hex(
  'e8e8e4 e8e8e4 eceae4 e8e8e4 dfe0de a9adb0 b4b7b8 9b9fa3 a9adb0 5b5f64 6d7175 45494e 8e1414 a01b18 16345e 1d4a86 4a1016 541a1c 121315 17181a 8b7a5e 3e4a3f',
);
const NANO = hex('d9a514 d9a514 d9a514 8c1a12 a01b18 e8e8e4 dfe0de a9adb0 45494e 1d4a86 7d9a2e'); // sold in yellow above all
const BIKES = hex('17181a a81a14 8d9195 1b3a72 232528 e0dfd9 5a1218 5c6065 1a5a8c 141517 8f1512 c07a14 2c4a3a 4a4e54');
const CLOTH = hex('d9d6cd 6f93b8 2f4b72 8c2f2b c7a04a 4d5b4a 7a4a63 b9c4c9 2b2f36 b5633a 3f7a78 d8b9a0');
const TWO = /^(scooter|moped|pulsar|classic)/,
  pickOf = (l, h) => l[Math.min(l.length - 1, Math.max(0, Math.floor(h * l.length)))];

export async function loadProps(base = '/props/') {
  const [meta, bin] = await Promise.all([
      fetch(base + 'props.json').then((r) => r.json()),
      fetch(base + 'props.bin').then((r) => r.arrayBuffer()),
    ]),
    S = meta.size,
    data = new Uint8Array(S * S * 4 * meta.skins),
    g = Object.assign(document.createElement('canvas'), { width: S, height: S }).getContext('2d', {
      willReadFrequently: true,
    });
  const imgs = await Promise.all(
    Array.from({ length: meta.skins }, async (_, i) =>
      createImageBitmap(await (await fetch(`${base}skin-${String(i).padStart(2, '0')}.webp`)).blob(), {
        colorSpaceConversion: 'none',
      }),
    ),
  );
  imgs.forEach((m, i) => {
    g.clearRect(0, 0, S, S);
    g.drawImage(m, 0, 0, S, S);
    data.set(g.getImageData(0, 0, S, S).data, i * S * S * 4);
    m.close();
  });
  const t = new THREE.DataArrayTexture(data, S, S, meta.skins);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  t.onUpdate = () => {
    t.image.data = null;
  };
  packed(t, 'alpha'); // the GPU has it now
  return new Props(meta, bin, t);
}

function makeMaterial(skins) {
  const m = new THREE.MeshStandardNodeMaterial(),
    c = attribute('c', 'vec4'),
    k = attribute('m', 'vec4'),
    inst = attribute('inst', 'vec4');
  const rgb = (v) => {
      const q = vec3(floor(v.div(65536)), floor(mod(v.div(256), 256)), mod(v, 256)).div(255);
      return q.mul(q);
    },
    paint = varying(rgb(inst.x)),
    cloth = varying(rgb(inst.y)),
    lamp = varying(inst.zw);
  // the skin's alpha keeps badges, grilles and lamps out of the paint (128 = never painted)
  const s = texture(skins, uv()).depth(k.x.mul(255).add(0.5).toInt()),
    full = step(0.75, c.a),
    mask = step(0.25, c.a).mul(clamp(s.a.mul(2).sub(1), 0, 1)),
    base = s.rgb
      .mul(c.rgb.mul(c.rgb))
      .mul(mix(vec3(1), mix(cloth, paint, full), mask))
      .toVar();
  const ty = k.w.mul(255),
    is = (n) => step(n - 0.5, ty).mul(step(ty, n + 0.5)),
    l = max(dot(base, vec3(0.3, 0.6, 0.1)), base.r)
      .mul(0.7)
      .add(0.3);
  // real paint never returns more than about 60% of the light; without this white cars burn out in headlights
  m.colorNode = vec4(base.div(base.mul(0.7).add(1)), 1);
  m.roughnessNode = k.y;
  m.metalnessNode = k.z.mul(is(3).oneMinus());
  m.emissiveNode = tamed(
    vec3(7, 6.5, 5.5)
      .mul(is(1))
      .mul(l)
      .add(vec3(2.2, 0.05, 0.03).mul(lamp.y.mul(2.2).add(1)).mul(is(2)).mul(l))
      .mul(lamp.x)
      .add(base.mul(is(3)).mul(k.z).mul(3)),
  );
  return m;
}

export class Props {
  constructor(meta, bin, skins) {
    this.kinds = Object.keys(meta.kinds);
    this.box = Object.fromEntries(this.kinds.map((k) => [k, meta.kinds[k].box]));
    this.skins = skins;
    this.material = still(makeMaterial(skins));
    this.material.name = 'props';
    this.geo = this.kinds.map((k) =>
      meta.kinds[k].lods.map((L) => {
        const g = new THREE.BufferGeometry(),
          at = (A, a, n, norm) => new THREE.BufferAttribute(new A(bin, L[a][0], L[a][1]), n, norm);
        g.setAttribute('position', at(Float32Array, 'p', 3));
        g.setAttribute('normal', at(Int8Array, 'n', 4, true));
        g.setAttribute('uv', at(Float32Array, 'uv', 2));
        g.setAttribute('c', at(Uint8Array, 'c', 4, true));
        g.setAttribute('m', at(Uint8Array, 'm', 4, true));
        g.setIndex(at(L.i[2] === 4 ? Uint32Array : Uint16Array, 'i', 1));
        return g;
      }),
    );
  }
  // where a vehicle's lamps are, with their colours: braking or not
  lamps(kind, brake) {
    const L = ((this.lit ??= {})[kind] ??= (() => {
      const g = this.geometry(kind),
        k = g.attributes.m.array,
        l = lampsOf(g.attributes.position, g.index, (i) =>
          k[i * 4 + 3] === 1 || k[i * 4 + 3] === 2 ? k[i * 4 + 3] : 0,
        );
      return [1, 3.2].map((b) =>
        l.map((q) => ({ ...q, rgb: q.type === 1 ? [5.6, 5.2, 4.4] : [1.8 * b, 0.04 * b, 0.024 * b] })),
      );
    })());
    return L[brake ? 1 : 0];
  }
  geometry(kind, lod = 0) {
    return this.geo[this.kinds.indexOf(kind)][lod];
  }
  pool(o) {
    return new Pool(this, o);
  }
}

const CELL = 32,
  F = 8; // numbers kept per fixed prop: x y z heading scale paint cloth kind
class Pool {
  constructor(props, { scene, max: cap = 160, near = 42, far = 230 }) {
    this.props = props;
    this.cap = cap;
    this.reach = far + 30;
    this.group = new THREE.Group();
    this.group.name = 'props';
    this.group.matrixAutoUpdate = false;
    this.chunks = new Map();
    this.cells = [];
    this.nearby = [];
    this.last = null;
    this.view = { fx: 1, fz: 0, c: 0, s: 1 };
    this.index = new Map(props.kinds.map((k, i) => [k, i]));
    this.shown = 0;
    this.kind = props.kinds.map((name, i) => {
      // small things vanish and simplify sooner
      const b = props.box[name],
        size = Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]),
        k = {
          size,
          far: far * Math.min(1, Math.max(0.32, size / 3.2)),
          near: near * Math.min(1, 0.45 + size * 0.14),
          list: TWO.test(name) ? BIKES : name === 'nano' ? NANO : CARS,
        };
      k.lods = props.geo[i].map((src, lod) => {
        const g = new THREE.BufferGeometry();
        g.setIndex(src.index);
        for (const a in src.attributes) g.setAttribute(a, src.attributes[a]);
        const inst = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
        g.setAttribute('inst', inst);
        const m = new THREE.InstancedMesh(g, props.material, cap);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.name = `${name} ${lod}`;
        m.frustumCulled = false;
        m.matrixAutoUpdate = false;
        m.count = 0;
        m.visible = false;
        this.group.add(m);
        return {
          m,
          inst,
          M: m.instanceMatrix,
          n: 0,
          fixed: 0,
          was: 0,
          ra: { start: 0, count: 0 },
          rb: { start: 0, count: 0 },
        };
      });
      return k;
    });
    scene.add(this.group);
  }
  // list of [kind, x, y, z, heading, scale, hue]
  setStatic(list) {
    this.chunks.clear();
    this.addStatic(list, 'all');
  }
  addStatic(list, key) {
    const by = new Map(),
      where = []; // number in the list -> its cell and its place there
    list.forEach((e, n) => {
      if (!this.index.has(e[0])) return;
      const q = `${Math.floor(e[1] / CELL)},${Math.floor(e[3] / CELL)}`;
      if (!by.has(q)) by.set(q, []);
      where[n] = [q, by.get(q).push(e) - 1];
    });
    const cells = new Map(
      [...by].map(([q, es]) => {
        const d = new Float32Array(es.length * F);
        let x0 = 1e9,
          x1 = -1e9,
          z0 = 1e9,
          z1 = -1e9;
        es.forEach(([kind, x, y, z, h = 0, s = 1, hue = 0], i) => {
          const k = this.index.get(kind);
          d.set([x, y, z, h, s, this.paint(k, hue), this.cloth(hue), k], i * F);
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          z0 = Math.min(z0, z);
          z1 = Math.max(z1, z);
        });
        return [q, { d, n: es.length, x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: Math.hypot(x1 - x0, z1 - z0) / 2, at: 0 }];
      }),
    );
    this.chunks.set(key, {
      cells: [...cells.values()],
      at: (n) => where[n] && [cells.get(where[n][0]).d, where[n][1] * F + 7],
    });
    this.relist();
  }
  // Hides number n of the list that was given with this key, or shows it again
  hide(key, n, on = true) {
    const [d, o] = this.chunks.get(key)?.at(n) ?? [];
    if (!d || d[o] < 0 === on) return;
    d[o] = -1 - d[o]; // its kind, turned round
    this.last = null;
  }
  removeStatic(key) {
    if (this.chunks.delete(key)) this.relist();
  }
  relist() {
    this.cells = [...this.chunks.values()].flatMap((c) => c.cells);
    this.last = null;
  }
  paint(k, hue) {
    return pickOf(this.kind[k].list, hue);
  }
  cloth(hue) {
    return pickOf(CLOTH, (hue * 7.919 + 0.37) % 1);
  }
  // is a circle inside the sideways view of the camera?
  sees(dx, dz, r) {
    const v = this.view;
    return Math.abs(dx * v.fz - dz * v.fx) * v.c - (dx * v.fx + dz * v.fz) * v.s < r;
  }
  // whole: all 16 numbers of its place, instead of x to s and pitch and roll
  put(k, x, y, z, h, s, paint, cloth, on, brake, pitch, roll, d, whole) {
    const K = this.kind[k],
      L = K.lods[d > K.near ? 1 : 0],
      i = L.n;
    if (i >= this.cap) return;
    L.n = i + 1;
    const a = L.M.array,
      o = i * 16,
      c = Math.cos(h),
      q = Math.sin(h),
      cp = Math.cos(pitch),
      sp = Math.sin(pitch),
      cr = Math.cos(roll),
      sr = Math.sin(roll); // turn, then pitch (nose up), then roll (lean right)
    a[o] = c * cp * s;
    a[o + 1] = sp * s;
    a[o + 2] = q * cp * s;
    a[o + 4] = (-c * sp * cr - q * sr) * s;
    a[o + 5] = cp * cr * s;
    a[o + 6] = (-q * sp * cr + c * sr) * s;
    a[o + 8] = (c * sp * sr - q * cr) * s;
    a[o + 9] = -cp * sr * s;
    a[o + 10] = (q * sp * sr + c * cr) * s;
    a[o + 12] = x;
    a[o + 13] = y;
    a[o + 14] = z;
    a[o + 15] = 1;
    a[o + 3] = a[o + 7] = a[o + 11] = 0;
    if (whole) a.set(whole, o);
    const b = L.inst.array,
      p = i * 4;
    b[p] = paint;
    b[p + 1] = cloth;
    b[p + 2] = on;
    b[p + 3] = brake;
  }
  // camera, and [{ kind, x, y, z, h, hue, s?, pitch?, roll?, brake?, dark?, whole? }] for whatever moves. dark: its lamps are off
  update(camera, moving) {
    const e = camera.matrixWorld.elements,
      cx = e[12],
      cz = e[14],
      l = Math.hypot(e[8], e[10]) || 1,
      v = this.view,
      fx = -e[8] / l,
      fz = -e[10] / l,
      half = Math.atan(Math.tan(((camera.fov ?? 60) * Math.PI) / 360) * (camera.aspect ?? 1.8)),
      P = this.last,
      redo =
        !P || (cx - P.x) ** 2 + (cz - P.z) ** 2 > 64 || fx * P.fx + fz * P.fz < 0.966 || Math.abs(half - P.half) > 0.06;
    v.fx = fx;
    v.fz = fz;
    if (redo) {
      const p = (this.last ??= { x: 0, z: 0, fx: 0, fz: 0, half: 0 });
      p.x = cx;
      p.z = cz;
      p.fx = fx;
      p.fz = fz;
      p.half = half;
      const a = Math.min(1.5, half + 0.33);
      v.c = Math.cos(a);
      v.s = Math.sin(a);
      for (const k of this.kind) for (const L of k.lods) L.n = 0;
      // only what is near gets sorted: of the 2,000 cells around the car hardly a tenth is, and this runs again with every square of the city that arrives
      const O = this.nearby;
      O.length = 0;
      for (const c of this.cells) {
        c.at = (c.x - cx) ** 2 + (c.z - cz) ** 2;
        if (c.at <= (this.reach + c.r) ** 2 && this.sees(c.x - cx, c.z - cz, c.r + 21)) O.push(c);
      }
      O.sort((a, b) => a.at - b.at); // nearest first, so a full pool drops the farthest
      for (const c of O) {
        const d = c.d;
        for (let i = 0, o = 0; i < c.n; i++, o += F) {
          const k = d[o + 7];
          if (k < 0) continue; // hidden
          const K = this.kind[k],
            dx = d[o] - cx,
            dz = d[o + 2] - cz,
            r = Math.hypot(dx, dz);
          if (r < K.far + 8 && this.sees(dx, dz, K.size + 9))
            this.put(k, d[o], d[o + 1], d[o + 2], d[o + 3], d[o + 4], d[o + 5], d[o + 6], 0, 0, 0, 0, r);
        }
      }
      for (const k of this.kind) for (const L of k.lods) L.fixed = L.n;
    } else for (const k of this.kind) for (const L of k.lods) L.n = L.fixed;
    if (moving) {
      const a = Math.min(1.5, half + 0.05);
      v.c = Math.cos(a);
      v.s = Math.sin(a);
      for (let i = 0; i < moving.length; i++) {
        const q = moving[i],
          k = this.index.get(q.kind);
        if (k === undefined) continue;
        const K = this.kind[k],
          dx = q.x - cx,
          dz = q.z - cz,
          r = Math.hypot(dx, dz);
        if (r < Math.max(K.far, 170) && this.sees(dx, dz, K.size + 1))
          this.put(
            k,
            q.x,
            q.y,
            q.z,
            q.h,
            q.s ?? 1,
            this.paint(k, q.hue ?? 0),
            this.cloth(q.hue ?? 0),
            q.dark ? 0 : 1,
            q.brake ? 1 : 0,
            q.pitch ?? 0,
            q.roll ?? 0,
            r,
            q.whole,
          );
      }
    }
    this.shown = 0;
    for (const k of this.kind)
      for (const L of k.lods) {
        const n = L.n,
          m = L.m;
        this.shown += n;
        if (n && (redo || n > L.fixed || n !== L.was)) {
          send(L.M, L.ra, n * 16);
          send(L.inst, L.rb, n * 4);
        }
        L.was = n;
        m.count = n;
        m.visible = n > 0;
      }
  }
  dispose() {
    this.group.removeFromParent();
    for (const k of this.kind) for (const L of k.lods) L.m.dispose();
  }
}
function send(a, range, n) {
  range.count = n;
  a.updateRanges.length = 0;
  a.updateRanges.push(range);
  a.needsUpdate = true;
}
