// Puts the city into the scene. Squares arrive from the worker nearest first, always well before they can be seen, and the farthest ones leave again
// when many are standing. So the city can be as large as it likes. Far squares show less.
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
import { TILE, SPAN, WINDOW, placeOf } from './grid.js';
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
// In metres from the car: every square within BUILD is there, and none within KEEP is taken away. In bytes: more than ROOM never stands for long, and up to
// SPARE is filled with squares farther away, so that a jump across a small area finds its streets standing.
export const BUILD = 560,
  KEEP = 700,
  ROOM = 110e6,
  SPARE = 80e6;
const FEED = 6e5, // bytes that go to the graphics chip in one picture, so that a large square does not hold it up
  A_FEW = 3, // meshes that come or go in one picture. With several chores in one picture, twice as many were late on a warm phone
  STEP = 24; // metres between two looks at what is missing
export class CityWorld {
  // lamps: StreetLighting
  constructor({ scene, map, bin, refl, streaks, lamps, colliders, props }) {
    Object.assign(this, { scene, map, streaks, lamps, colliders, props });
    this.group = new THREE.Group();
    scene.add(this.group);
    this.tiles = new Map();
    this.waiting = [];
    this.at = [1e9, 0]; // where the camera was when it was last decided what to show
    this.mid = [1e9, 0]; // where the car was when squares were last asked for
    this.bytes = 0; // of all squares standing or waiting
    this.fresh = []; // meshes that the graphics chip does not have yet
    this.warm = []; // the ones it is getting in this picture
    this.gone = []; // the ones it may forget
    this.places = []; // whose lamps and kerbs are in each place of the window (grid.js)
    this.inside = null;
    this.trips = 0;
    this.bad = new Set();
    this.took = { open: 0, n: 0, ms: 0, worst: 0 }; // how long the worker needs, for tools/phonelook.mjs
    this.edge = new THREE.DataTexture(new Uint8Array(WINDOW * WINDOW), WINDOW, WINDOW, THREE.RedFormat);
    Object.assign(this.edge, {
      magFilter: THREE.LinearFilter,
      minFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      needsUpdate: true,
    });
    const plain = toneMaterial(),
      boards = atlasMaterial(map.boards.file ?? 'boards.webp', 1.15),
      g = groundMaterials(refl, this.edge, streaks),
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
        if (d.open) {
          this.took.open = d.ms;
          ok();
        } else if (d.tile) {
          const t = d.tile;
          this.took.n++;
          this.took.ms += t.ms;
          this.took.worst = Math.max(this.took.worst, t.ms);
          if (this.tiles.has(t.index) || this.waiting.some((w) => w.index === t.index)) return; // asked for twice
          this.bytes += t.bytes;
          this.waiting.push(t);
        } else if (d.error) {
          console.error(d.error);
          this.failed = d.error;
          this.bad.add(d.index); // not again
        } else if (d.done) this.request(...this.mid);
      };
      this.worker.onerror = (e) => no(new Error(`The city builder stopped: ${e.message}`));
    });
    this.worker.postMessage({ map, bin });
  }
  static near(t, x, z, s) {
    return Math.hypot(Math.max(t.x - x, 0, x - t.x - s), Math.max(t.z - z, 0, z - t.z - s));
  } // to the nearest edge of the square
  // Asks for the squares around this point that are not there yet, nearest first, and for farther ones while there is room
  request(x, z) {
    this.mid = [x, z];
    const s = this.map.tile,
      n = this.tiles.size + this.waiting.length,
      order = this.map.tiles
        .map((t, k) => [k, CityWorld.near(t, x, z, s)])
        .filter(([k]) => !this.tiles.has(k) && !this.bad.has(k) && !this.waiting.some((w) => w.index === k))
        .sort((a, b) => a[1] - b[1]);
    let spare = Math.floor((SPARE - this.bytes) / (n > 9 ? this.bytes / n : 6e5));
    const want = order.filter(([, d]) => spare-- > 0 || d <= BUILD).map((q) => q[0]);
    if (want.length) this.worker.postMessage({ order: want });
  }
  // Resolves when everything within r metres is standing
  async ready(x, z, r, onProgress) {
    const s = this.map.tile,
      need = this.map.tiles
        .map((t, k) => [t, k])
        .filter(([t]) => CityWorld.near(t, x, z, s) <= r)
        .map((q) => q[1]),
      left = () => need.filter((k) => !this.tiles.has(k)).length;
    this.trips++; // until the car is there, squares are not asked for around the place it leaves
    try {
      if (x !== this.mid[0] || z !== this.mid[1]) this.request(x, z);
      for (;;) {
        while (this.waiting.length) this._add(this.waiting.shift());
        const n = left();
        onProgress?.(1 - n / need.length);
        if (!n) break;
        if (this.failed) throw new Error(this.failed);
        await new Promise((ok) => setTimeout(ok, 16));
      }
    } finally {
      this.trips--;
    }
    this._claim();
    this.at[0] = 1e9;
  }
  // gently: its meshes go to the graphics chip a few at a time
  _add(t, gently) {
    const src = this.map.tiles[t.index];
    this.colliders.own = t.index;
    for (const c of t.collide) c.length === 5 ? this.colliders.segment(...c) : this.colliders.post(...c);
    this.colliders.own = null;
    this.trees.add(t.trees, t.index);
    this.stand(t.index, t, src.x, src.z, this.map.tile, gently);
    if (!this.inside && CityWorld.near(src, ...this.mid, this.map.tile) <= BUILD) this._lay(t.ground);
  }
  // Puts up one square: meshes, props and the lights that draw streaks. The garage is one too, far outside the map.
  stand(key, t, x, z, s, gently) {
    const own = { key, x, z, s, meshes: [], ground: t.ground, bytes: t.bytes ?? 0 };
    for (const m of t.meshes) {
      const o = new THREE.Mesh(this._geo(m), this.mats[m.mat]);
      o.name = m.mat;
      o.matrixAutoUpdate = false;
      o.static = m.mat !== 'sig';
      o.layers.set(MIRRORED.has(m.mat) ? 0 : 1);
      if (m.mat === 'haze') o.renderOrder = 2;
      if (m.mat === 'shade') o.renderOrder = 1;
      this.group.add(o);
      own.meshes.push(o);
      if (gently) {
        o.visible = false;
        o.fresh = true;
        this.fresh.push({ o, own, bytes: Object.values(m).reduce((n, v) => n + (v?.byteLength ?? 0), 0) });
      }
    }
    this.props?.addStatic(t.props, key);
    this.streaks.add(t.glow, x, z, s, key);
    this.tiles.set(key, own);
    this.at[0] = 1e9;
  }
  // Takes a square away for good
  drop(key) {
    const t = this.tiles.get(key);
    if (!t) return;
    for (const o of t.meshes) this.group.remove(o);
    this.gone.push(...t.meshes);
    this.fresh = this.fresh.filter((f) => f.own !== t);
    this.warm = this.warm.filter((f) => f.own !== t);
    this.places = this.places.map((g) => (t.ground.includes(g) ? null : g));
    this.props?.removeStatic(key);
    this.streaks.drop(key);
    this.trees.drop(key);
    this.colliders.drop(key);
    this.tiles.delete(key);
    this.bytes -= t.bytes;
  }
  // The lamps and kerbs of a square take their place in the window around the car
  _lay(ground) {
    for (const g of ground) {
      const p = placeOf(g.i, g.j);
      if (this.places[p] === g) continue;
      this.places[p] = g;
      this.lamps.put(g.i, g.j, g);
      const at = Math.floor(p / SPAN) * TILE * WINDOW + (p % SPAN) * TILE,
        d = this.edge.image.data;
      for (let r = 0; r < TILE; r++) {
        const o = at + r * WINDOW;
        if (g.kerb) d.set(g.kerb.subarray(r * TILE, r * TILE + TILE), o);
        else d.fill(0, o, o + TILE);
      }
      this.edge.needsUpdate = true;
    }
  }
  _claim() {
    if (this.inside) return this._lay(this.inside);
    for (const t of this.tiles.values())
      if (t.ground && CityWorld.near(t, ...this.mid, t.s) <= BUILD) this._lay(t.ground);
  }
  // The garage has lamps of its own. They take the place of a street far away, while the picture is dark: ground is what bakeSquares gives, or null for the street
  indoors(ground) {
    this.inside = ground;
    this._claim();
  }
  // Frees what dropped squares took up on the graphics chip
  _free(n = this.gone.length) {
    for (const o of this.gone.splice(0, n)) {
      o.dispatchEvent({ type: 'dispose' }); // three.js keeps what it prepared for a mesh until the mesh itself says that it goes
      o.geometry.dispose();
    }
  }
  _geo(m) {
    const g = new THREE.BufferGeometry();
    for (const [k, [name, n, norm]] of Object.entries(ATTR))
      if (m[k]) g.setAttribute(name, new THREE.BufferAttribute(m[k], n, !!norm));
    g.setIndex(new THREE.BufferAttribute(m.i, 1));
    if (m.ball) g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...m.ball), m.ball[3]);
    else g.computeBoundingSphere();
    return g;
  }
  // One tiny piece of every material, so all shaders can be compiled before the first drive. It must never be disposed of: three.js throws a shader away with the
  // last thing that uses it, and squares come and go.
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
  _show(t, x, z) {
    const d = CityWorld.near(t, x, z, t.s);
    for (const o of t.meshes) {
      o.visible = !o.fresh && d < (REACH[o.name] ?? VIEW);
      if (MIRRORED.has(o.name)) o.layers.set(d < MIRROR ? 0 : 1);
    }
  }
  // Once for every picture. x, z: where the car is. seen: false while a screen covers the city, so that nothing is drawn
  update(camera, x, z, seen = true) {
    const c = camera.position;
    for (const { o, own } of this.warm) {
      o.frustumCulled = true;
      this._show(own, c.x, c.z);
    }
    this.warm = [];
    if (!this.trips && Math.hypot(x - this.mid[0], z - this.mid[1]) > STEP) {
      this.request(x, z);
      this._claim();
    }
    // One chore for each picture: show new meshes to the graphics chip, put up a square, or throw one away
    const [feed, put, tidy] = this.fresh.length ? [seen] : this.waiting.length ? [false, true] : [false, false, true];
    if (put) this._add(this.waiting.shift(), seen);
    if (tidy) this._free(A_FEW);
    // each new mesh is drawn once wherever the camera looks, because only then does the graphics chip get it
    for (let n = 0; feed && this.fresh.length && this.warm.length < A_FEW;) {
      if (n && n + this.fresh[0].bytes > FEED) break;
      const f = this.fresh.shift();
      n += f.bytes;
      f.o.fresh = false;
      f.o.visible = true;
      f.o.frustumCulled = false;
      if (CityWorld.near(f.own, c.x, c.z, f.own.s) >= MIRROR) f.o.layers.set(1);
      this.warm.push(f);
    }
    if (tidy && !this.gone.length && this.bytes > ROOM && !this.trips) {
      let far = null,
        most = KEEP;
      for (const t of this.tiles.values()) {
        const d = t.bytes ? CityWorld.near(t, ...this.mid, t.s) : 0;
        if (d > most) {
          most = d;
          far = t;
        }
      }
      if (far) this.drop(far.key);
    }
    this.trees.update(camera);
    if (Math.abs(c.x - this.at[0]) + Math.abs(c.z - this.at[1]) < 5) return;
    this.at = [c.x, c.z];
    for (const t of this.tiles.values()) this._show(t, c.x, c.z);
    for (const { o } of this.warm) o.visible = true;
  }
}
