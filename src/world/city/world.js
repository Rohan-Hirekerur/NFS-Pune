// Puts the city into the scene: squares arrive from the worker nearest first and stay. Far ones show less.
import * as THREE from 'three/webgpu';
import {
  groundMaterials,
  toneMaterial,
  wallMaterial,
  shopMaterial,
  atlasMaterial,
  signalMaterial,
  hazeMaterial,
  shadeMaterial,
} from './materials.js';
import { CityTrees } from './trees.js';
import { still } from '../../render/still.js';
const ATTR = {
  p: ['position', 3],
  n: ['normal', 4, true],
  c: ['tint', 4, true],
  a: ['info', 4, true],
  pk: ['pk', 4, true],
  g: ['glow', 1],
  s: ['sg', 4],
  uv: ['uv', 2],
};
const MIRRORED = new Set(['tone0', 'wall', 'shop', 'sign', 'board', 'sig']),
  REACH = { fine: 70, shade: 60, haze: 150, board: 170 },
  VIEW = 430,
  MIRROR = 150;
export class CityWorld {
  constructor({ scene, map, bin, refl, streaks, colliders, props }) {
    Object.assign(this, { scene, map, streaks, colliders, props });
    this.group = new THREE.Group();
    scene.add(this.group);
    this.tiles = new Map();
    this.waiting = [];
    this.lights = null;
    this.at = [1e9, 0];
    const w = map.box.x1 - map.box.x0,
      h = map.box.z1 - map.box.z0;
    this.edge = new THREE.DataTexture(new Uint8Array(w * h), w, h, THREE.RedFormat);
    Object.assign(this.edge, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });
    const plain = toneMaterial(),
      boards = atlasMaterial(map.boards.file ?? 'boards.webp', 1.15),
      g = groundMaterials(refl, map, this.edge, streaks),
      B = map.boards;
    this.mats = {
      ...g,
      tone0: plain,
      tone1: plain,
      fine: plain,
      wall: wallMaterial(),
      shop: shopMaterial(),
      sign: atlasMaterial(map.signs ?? 'signs.webp', 1.7),
      board: boards,
      sig: signalMaterial(boards.userData.map, B.items.timer && { r: B.items.timer, size: B.size }),
      haze: hazeMaterial(),
      shade: shadeMaterial(),
    };
    for (const [k, m] of Object.entries(this.mats))
      if (k !== 'sig') still(m); /* the signals count down, so they are the exception */
    this.trees = new CityTrees(scene);
    this.worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    this.first = new Promise((ok, no) => {
      this.worker.onmessage = ({ data: d }) => {
        if (d.edges) {
          this.edge.image.data = d.edges;
          this.edge.needsUpdate = true;
          this.lights = d.lights;
          ok();
        } else if (d.tile) this.waiting.push(d.tile);
        else if (d.error) {
          console.error(d.error);
          this.failed = d.error;
        } else if (d.done) this.complete = true;
      };
      this.worker.onerror = (e) => no(new Error(`The city builder stopped: ${e.message}`));
    });
    this.worker.postMessage({ map, bin });
  }
  static near(t, x, z, s) {
    return Math.hypot(Math.max(t.x - x, 0, x - t.x - s), Math.max(t.z - z, 0, z - t.z - s));
  } // to the nearest edge of the square
  // Ask for every square not built yet, nearest to this point first
  request(x, z) {
    const s = this.map.tile,
      o = this.map.tiles
        .map((t, k) => [k, CityWorld.near(t, x, z, s)])
        .filter(([k]) => !this.tiles.has(k) && !this.waiting.some((w) => w.index === k))
        .sort((a, b) => a[1] - b[1]);
    this.worker.postMessage({ order: o.map((q) => q[0]) });
  }
  // Resolves when everything within r metres is standing
  async ready(x, z, r, onProgress) {
    const s = this.map.tile,
      need = this.map.tiles
        .map((t, k) => [t, k])
        .filter(([t]) => CityWorld.near(t, x, z, s) <= r)
        .map((q) => q[1]),
      left = () => need.filter((k) => !this.tiles.has(k)).length;
    for (;;) {
      while (this.waiting.length) this._add(this.waiting.shift());
      const n = left();
      onProgress?.(1 - n / need.length);
      if (!n) break;
      if (this.failed) throw new Error(this.failed);
      await new Promise((ok) => setTimeout(ok, 16));
    }
    this.at[0] = 1e9;
  }
  _add(t) {
    const src = this.map.tiles[t.index];
    for (const c of t.collide) c.length === 5 ? this.colliders.segment(...c) : this.colliders.post(...c);
    this.trees.add(t.trees);
    this.stand(t.index, t, src.x, src.z, this.map.tile);
  }
  // Puts up one square: meshes, props and the lights that draw streaks. The garage is one too, far outside the map.
  stand(key, t, x, z, s) {
    const meshes = [];
    for (const m of t.meshes) {
      const o = new THREE.Mesh(this._geo(m), this.mats[m.mat]);
      o.name = m.mat;
      o.matrixAutoUpdate = false;
      o.static = m.mat !== 'sig';
      o.layers.set(MIRRORED.has(m.mat) ? 0 : 1);
      if (m.mat === 'haze') o.renderOrder = 2;
      if (m.mat === 'shade') o.renderOrder = 1;
      this.group.add(o);
      meshes.push(o);
    }
    this.props?.addStatic(t.props, t.key ?? key);
    this.streaks.add(t.glow, x, z, s);
    this.tiles.set(key, { x, z, s, meshes });
    this.at[0] = 1e9;
  }
  _geo(m) {
    const g = new THREE.BufferGeometry();
    for (const [k, [name, n, norm]] of Object.entries(ATTR))
      if (m[k]) g.setAttribute(name, new THREE.BufferAttribute(m[k], n, !!norm));
    g.setIndex(new THREE.BufferAttribute(m.i, 1));
    g.computeBoundingSphere();
    return g;
  }
  // One tiny piece of every material, so all shaders can be compiled before the first drive
  probe() {
    const z = (n) => new Float32Array(n),
      tri = {
        p: Float32Array.from([0, 0, 0, 0.001, 0, 0, 0, 0.001, 0]),
        n: new Int8Array(12).fill(64),
        i: Uint16Array.from([0, 1, 2]),
      },
      u = () => new Uint8Array(12),
      X = {
        road: { pk: u() },
        walk: { pk: u() },
        land: { pk: u() },
        tone0: { c: u() },
        wall: { uv: z(6), c: u(), a: u() },
        shop: { uv: z(6), a: u() },
        sign: { uv: z(6), g: z(3) },
        board: { uv: z(6), g: z(3) },
        sig: { uv: z(6), s: z(12) },
        haze: { uv: z(6) },
        shade: { uv: z(6) },
      },
      G = new THREE.Group();
    for (const [k, e] of Object.entries(X)) {
      const o = new THREE.Mesh(this._geo({ ...tri, ...e }), this.mats[k]);
      o.layers.set(MIRRORED.has(k) ? 0 : 1);
      o.frustumCulled = false;
      G.add(o);
    }
    this.scene.add(G);
    return G;
  }
  update(camera) {
    if (this.waiting.length) this._add(this.waiting.shift());
    this.trees.update(camera);
    const { x, z } = camera.position;
    if (Math.abs(x - this.at[0]) + Math.abs(z - this.at[1]) < 5) return;
    this.at = [x, z];
    for (const t of this.tiles.values()) {
      const d = CityWorld.near(t, x, z, t.s);
      for (const o of t.meshes) {
        o.visible = d < (REACH[o.name] ?? VIEW);
        if (MIRRORED.has(o.name)) o.layers.set(d < MIRROR ? 0 : 1);
      }
    }
  }
}
