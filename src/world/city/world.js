// Puts the city into the scene. Squares arrive from the worker nearest first, always well before they can be seen, and the farthest ones leave again
// when many are standing. So the city can be as large as it likes. Far squares show less.
import * as THREE from 'three/webgpu';
import { groundMaterials } from './ground.js';
import { waterMaterial } from './water.js';
import { wallMaterial } from './walls.js';
import { toneMaterial, shopMaterial, Sheet, hazeMaterial, shadeMaterial } from './materials.js';
import { CityTrees } from './trees.js';
import { still } from '../../render/still.js';
import { within } from '../../game/survey.js';
import { TILE, GRID, SPAN, WINDOW, placeOf, squareOf, waterLevel } from './grid.js';
import { Lit, LIT, AT_ONCE } from './lit.js';
import { E, emitters } from './emitters.js';
import { GIVES } from '../give.js';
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
const MIRRORED = new Set(['tone0', 'show', 'wall', 'shop', 'sign', 'board', 'sig']),
  REACH = { fine: 70, shade: 60, haze: 150, board: 170 },
  VIEW = 430,
  MIRROR = 150;
// In metres from the car: every square within BUILD is there, and none within KEEP is taken away. In bytes: more than ROOM never stands for long, and up to
// SPARE is filled with squares farther away, so that a jump across a small area finds its streets standing.
export const BUILD = 560,
  KEEP = 700,
  ROOM = 110e6,
  SPARE = 80e6,
  TOGETHER = 3; // parts of the city that can be open at the same time
const FEED = 6e5, // bytes that go to the graphics chip in one picture, so that a large square does not hold it up
  A_FEW = 3, // meshes that come or go in one picture. With several chores in one picture, twice as many were late on a warm phone
  STEP = 24; // metres between two looks at what is missing
// whether this lamp of a list, 8 numbers each, is the light of a thing
const lit = (l, k, { light: [x, z] }) => Math.abs(l[k] - x) < 0.3 && Math.abs(l[k + 2] - z) < 0.3;
// A stretch of the triangles of a mesh with nothing but their own corners, as buildTile gives a mesh. Whatever is drawn in one go has its corners side by side
const part = ({ attributes, index }, from, to) => {
  const l = index.array.subarray(from, to),
    a = l.reduce((m, v) => Math.min(m, v), Infinity),
    b = l.reduce((m, v) => Math.max(m, v), 0) + 1,
    out = { i: l.map((v) => v - a) };
  for (const [k, [name, n]] of Object.entries(ATTR)) if (attributes[name]) out[k] = attributes[name].array.slice(a * n, b * n); // prettier-ignore
  return out;
};
export class CityWorld {
  // builder: Builder. lamps: StreetLighting. surround: Surround, may be missing
  constructor({ scene, builder, refl, streaks, pond, surround, lamps, colliders, props }) {
    Object.assign(this, { scene, builder, streaks, surround, lamps, colliders, props });
    this.group = new THREE.Group();
    scene.add(this.group);
    this.parts = new Map(); // the parts of the city that are open: id -> { id, map, sheet }
    this.tiles = new Map(); // what stands. The key of a square is `part/number in its map`
    this.grounds = new Map(); // the lamps and kerbs of the squares around the car, over all parts: `i,j` -> what bakeSquare gives, and the kerbs
    this.lit = lamps.baked ? new Lit(lamps.baked, (i, j) => this._again(i, j)) : null; // the light that was worked out beforehand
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
    this.out = new Set(); // the things with a `light` that lie on the ground, so it is out
    this.stale = new Set(); // squares to be built again, because a barricade in them went or came
    this.took = { n: 0, ms: 0, worst: 0 }; // how long the worker needs, for tools/phonerun.mjs
    this.edge = new THREE.DataTexture(new Uint8Array(WINDOW * WINDOW), WINDOW, WINDOW, THREE.RedFormat);
    Object.assign(this.edge, {
      magFilter: THREE.LinearFilter,
      minFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      needsUpdate: true,
    });
    const plain = toneMaterial();
    this.sheets = Array.from({ length: TOGETHER }, () => new Sheet());
    this.mats = {
      ...groundMaterials(refl, this.edge, streaks),
      tone0: plain,
      tone1: plain,
      fine: plain,
      show: toneMaterial(true),
      wall: wallMaterial(),
      shop: shopMaterial(),
      haze: hazeMaterial(),
      shade: shadeMaterial(),
      water: waterMaterial(refl, streaks, pond),
    };
    for (const k of ['road', 'walk', 'land']) this.mats[k].ground = true; // where their light is looked up: src/render/light.js
    for (const [k, m] of Object.entries(this.mats)) if (k !== 'water') still(m); // the river moves
    for (const { mats } of this.sheets) [mats.sign, mats.board].forEach(still); // the signals count down, so they are the exception
    this.trees = new CityTrees(scene);
    builder.hear = (d) => this._hear(d);
  }
  get failed() {
    return this.builder.failed;
  }
  // A part of the city that the builder has opened: from now on its squares are built. area: its line in public/areas/index.json. Its boards may take longer:
  // the answer's `painted` says when they hang. strips: see Sheet
  add(area, map, strips) {
    const sheet = this.sheets.find((s) => !s.part);
    if (!sheet) throw new Error(`No more than ${TOGETHER} parts of the city can be open`);
    const p = { id: area.id, map, sheet };
    this.parts.set(p.id, p);
    p.painted = sheet.show(p.id, map, strips);
    this._forget(map.box);
    this._rebuild(map.play);
    if (this.mid[0] < 1e9 && !this.trips) this.request(...this.mid);
    p.light = this.lit
      ?.load(area, this.builder.worker, () => this.parts.get(p.id) === p)
      .then((ok) => {
        if (!ok) return;
        this.lit.forget((l) => CityWorld.meets(l, map.box));
        if (this.mid[0] < 1e9 && !this.trips) this.request(...this.mid);
      });
    return p;
  }
  close(id) {
    const p = this.parts.get(id);
    this.builder.close(id);
    if (!p) return;
    this.parts.delete(id);
    this.lit?.files.delete(id);
    this._rebuild(p.map.play);
    this.waiting = this.waiting.filter((t) => t.part !== id || ((this.bytes -= t.bytes), false));
    for (const [k, t] of this.tiles) if (t.part === id) this.drop(k);
    // the boards in the garage are the same on every sheet, at the same place from the top, but not every sheet is as high
    const other = this.parts.values().next().value;
    for (const t of this.tiles.values())
      if (t.sheet === p.sheet && other) {
        t.sheet = other.sheet;
        for (const o of t.meshes) if (other.sheet.mats[o.name]) o.material = other.sheet.mats[o.name];
        this._stretch(t, p.map.boards.size[1] / other.map.boards.size[1]);
      }
    p.sheet.clear();
  }
  // Fits the boards of a square to a sheet of another height. They become new meshes, because three.js does not look at the corners of a mesh that never moves again
  _stretch(t, k) {
    if (k === 1) return;
    t.meshes = t.meshes.map((o) => {
      if (o.name !== 'board') return o;
      const n = o.clone(),
        uv = (n.geometry = o.geometry.clone()).attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (1 - uv.getY(i)) * k);
      n.static = o.static;
      this.group.remove(o);
      this.gone.push(o);
      this.group.add(n);
      return n;
    });
  }
  // Around a part that came or went, lamps and kerbs are worked out again. What is there stays until the new ones arrive.
  _forget(box) {
    for (const [k, g] of this.grounds) if (CityWorld.meets(g, box)) this.grounds.delete(k);
    this.lit?.forget((l) => CityWorld.meets(l, box));
  }
  // whether a square lies in a box or beside it
  static meets({ i, j }, box) {
    const [i0, j0] = squareOf(box.x0, box.z0),
      [i1, j1] = squareOf(box.x1, box.z1);
    return i >= i0 - 1 && i <= i1 + 1 && j >= j0 - 1 && j <= j1 + 1;
  }
  // Squares with a barricade inside this outline are built again. The old ones stand until the new ones are there.
  _rebuild(play) {
    for (const { id, map } of this.parts.values())
      for (const b of map.bars)
        if (within(play, b.x, b.z)) {
          const k = map.tiles.findIndex((t) => b.x >= t.x && b.x < t.x + TILE && b.z >= t.z && b.z < t.z + TILE),
            key = `${id}/${k}`;
          this.waiting = this.waiting.filter((t) => t.key !== key || ((this.bytes -= t.bytes), false));
          if (this.tiles.has(key)) this.stale.add(key);
        }
  }
  // what the worker says
  _hear(d) {
    if (d.closed) {
      this._forget(d.closed);
      if (!this.trips) this.request(...this.mid);
    } else if (d.tile) {
      const t = d.tile;
      this.took.n++;
      this.took.ms += t.ms;
      this.took.worst = Math.max(this.took.worst, t.ms);
      t.key = `${t.part}/${t.index}`;
      if (!this.parts.has(t.part) || this._has(t.key) || this.waiting.some((w) => w.key === t.key)) return; // closed by now, or asked for twice
      this.stale.delete(t.key);
      this.bytes += t.bytes;
      this.waiting.push(t);
    } else if (d.ground) {
      const g = d.ground,
        k = `${g.i},${g.j}`;
      if (this.grounds.has(k)) return;
      g.x = GRID.x0 + g.i * TILE;
      g.z = GRID.z0 + g.j * TILE;
      this.grounds.set(k, g);
      if (!this.inside && CityWorld.near(g, ...this.mid, TILE) <= BUILD) this._lay([g]);
    } else if (d.light) this.lit?.hear(d.light);
    else if (d.error) {
      console.error(d.error);
      const [what, ...at] = d.job ?? [];
      if (what) this.bad.add(what === 'tile' ? at.join('/') : what === 'ground' ? at.join() : `${what} ${at}`); // not again
    } else if (d.done) this.request(...this.mid);
  }
  static near(t, x, z, s) {
    return Math.hypot(Math.max(t.x - x, 0, x - t.x - s), Math.max(t.z - z, 0, z - t.z - s));
  } // to the nearest edge of the square
  // Everything within r metres of a point: [distance, key, what to ask the worker for], the ground of a square just before what stands on it
  _around(x, z, r) {
    const l = [];
    for (const { id, map } of this.parts.values())
      map.tiles.forEach((t, k) => {
        const d = CityWorld.near(t, x, z, TILE);
        if (d <= r) l.push([d, `${id}/${k}`, ['tile', id, k]]);
      });
    const [i0, j0] = squareOf(x - BUILD, z - BUILD),
      [i1, j1] = squareOf(x + BUILD, z + BUILD);
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const d = CityWorld.near({ x: GRID.x0 + i * TILE, z: GRID.z0 + j * TILE }, x, z, TILE);
        if (d <= Math.min(r, BUILD)) l.push([d - 0.5, `${i},${j}`, ['ground', i, j]]);
        if (this.lit?.files.size && d <= (r < 1e9 ? AT_ONCE : LIT)) l.push([d - 0.25, `light ${i},${j}`, ['light', i, j]]); // prettier-ignore
      }
    return l.filter(([, k]) => !this.bad.has(k)).sort((a, b) => a[0] - b[0]);
  }
  _has(k) {
    if (k.startsWith('light ')) return this.lit.has(k.slice(6));
    return (this.tiles.has(k) && !this.stale.has(k)) || this.grounds.has(k);
  }
  // Asks for the squares around this point that are not there yet, nearest first, and for farther ones while there is room
  request(x, z) {
    this.mid = [x, z];
    for (const [k, g] of this.grounds) if (CityWorld.near(g, x, z, TILE) > KEEP) this.grounds.delete(k);
    this.lit?.tidy((l) => CityWorld.near({ x: GRID.x0 + l.i * TILE, z: GRID.z0 + l.j * TILE }, x, z, TILE) > LIT);
    const n = this.tiles.size + this.waiting.length,
      wait = new Set(this.waiting.map((t) => t.key));
    let spare = Math.floor((SPARE - this.bytes) / (n > 9 ? this.bytes / n : 6e5));
    const order = this._around(x, z, 1e9)
      .filter(([d, k, [what]]) => !this._has(k) && !wait.has(k) && (what === 'ground' || spare-- > 0 || d <= BUILD))
      .map((q) => q[2]);
    if (order.length) this.builder.order(order);
  }
  // Resolves when everything within r metres is standing
  async ready(x, z, r, onProgress) {
    this.trips++; // until the car is there, squares are not asked for around the place it leaves
    try {
      if (x !== this.mid[0] || z !== this.mid[1]) this.request(x, z);
      if (this.lit) {
        // a file that takes too long does not hold up the drive
        await Promise.race([
          Promise.all([...this.parts.values()].map((p) => p.light)),
          new Promise((ok) => setTimeout(ok, 3000)),
        ]);
        this.request(x, z);
      }
      const need = this._around(x, z, r).map((q) => q[1]),
        left = () => need.filter((k) => !this._has(k) && !this.bad.has(k)).length;
      for (;;) {
        while (this.waiting.length) this._add(this.waiting.shift());
        while (this.lit?.next());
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
    const { map, sheet } = this.parts.get(t.part),
      src = map.tiles[t.index];
    const old = this.tiles.get(t.key),
      things = this._things(t, old);
    if (old) {
      // built again: in sight the new one takes its place in the same picture
      if (CityWorld.near(old, ...this.mid, TILE) < VIEW + 20) gently = false;
      this.drop(t.key);
    }
    this.colliders.own = t.key;
    const whose = new Array(t.collide.length); // which thing a post belongs to
    for (const q of things) whose.fill(q, ...q.posts);
    t.collide.forEach((c, i) => (c.length === 5 ? this.colliders.segment(...c) : this.colliders.post(...c, whose[i])));
    this.colliders.own = null;
    this.trees.add(t.trees, t.key);
    this.stand(t.key, t, src.x, src.z, TILE, gently, sheet);
    this.tiles.get(t.key).things = things;
    for (const q of things) if (q.off) this._set(q);
  }
  // What gives way on a square, and people and dogs, who do so by themselves: { kind, x, y, z, h, off: it does not stand any more, and what src/world/give.js says about it }. When the square was built again,
  // these are the same objects, so what lay on the ground still does
  _things(t, old) {
    const l = t.things.map((q, n) => {
      const [, , , , , s = 1, hue = 0] = t.props[q.prop] ?? [];
      return Object.assign(old?.things[n] ?? { off: false }, q, GIVES[q.kind], { key: t.key, s, hue, ropes: [] });
    });
    for (const r of t.ropes) {
      const rope = { ...r, posts: r.posts.map((n) => l[n]) };
      for (const q of rope.posts) q.ropes.push(rope);
    }
    return l;
  }
  // Takes a thing out of its square, because a car has hit it. What the square has drawn there comes back as meshes of their own, around the foot of the thing and
  // with its lamps out: { meshes, ropes: [{ rope, meshes }] }, the ropes around their first end. What is in the shared pack of props has none. mend puts it back
  take(q) {
    const t = this.tiles.get(q.key),
      ropes = q.ropes.filter((r) => !r.posts.some((o) => o.off && o !== q)),
      made = {
        meshes: t ? this._pieces(t, q.tris, q.x, q.y, q.z) : [],
        ropes: t ? ropes.map((rope) => ({ rope, meshes: this._pieces(t, rope.tris, ...rope.a) })) : [],
      };
    q.off = true;
    this._set(q);
    return made;
  }
  mend(q) {
    if (!q.off) return;
    q.off = false;
    this._set(q);
  }
  // Hides a thing in its square and puts its light out, or brings both back, as its `off` says
  _set(q) {
    const t = this.tiles.get(q.key);
    if (t) {
      this._cut(t, q.tris, q.off);
      if (q.prop !== undefined) this.props?.hide(q.key, q.prop, q.off);
      for (const r of q.ropes) this._cut(t, r.tris, r.posts.some((o) => o.off)); // prettier-ignore
    }
    if (!q.light || this.out.has(q) === q.off) return;
    if (q.off) this.out.add(q);
    else this.out.delete(q);
    for (const g of this.places) if (g && this._lights(g).lights?.some((x, k, l) => k % 8 === 0 && lit(l, k, q))) this._again(g.i, g.j); // prettier-ignore
  }
  // The triangles of a thing shrink to nothing, and what glowed there no longer shows in the wet road or on the car. t.gaps keeps how it was
  _cut(t, tris, off) {
    for (const [name, [from, to]] of Object.entries(tris)) {
      const k = `${name} ${from}`,
        was = t.gaps.get(k);
      if (off === !!was) continue;
      const o = t.meshes.find((m) => m.name === name),
        ix = o.geometry.index;
      if (off) {
        t.gaps.set(k, { i: ix.array.slice(from, to), glow: this._glowing(t, o, from, to) });
        ix.array.fill(ix.array[from], from, to);
      } else {
        ix.array.set(was.i, from);
        t.gaps.delete(k);
      }
      for (const [at, l] of (was ?? t.gaps.get(k)).glow) off ? t.glow.fill(0, at, at + l.length) : t.glow.set(l, at);
      ix.addUpdateRange(from, to - from);
      ix.needsUpdate = true;
      o.static = false; // three.js never looks again at a mesh that is marked as static
    }
  }
  // Which lights of the square come from these triangles: [where their brightness begins in its list, those numbers]
  _glowing(t, o, from, to) {
    if (!t.glow?.length || !['tone0', 'tone1', 'sig'].includes(o.name)) return [];
    const { p, c, s, i } = part(o.geometry, from, to),
      mine = emitters([{ mat: o.name, p, c, s, i }]),
      out = [];
    for (let k = 0; k < mine.length; k += E)
      for (let q = 0; q < t.glow.length; q += E) {
        let far = 0;
        for (let n = 0; n < 6; n++) far += Math.abs(mine[k + n] - t.glow[q + n]);
        for (let n = 14; n < E; n++) far += Math.abs(mine[k + n] - t.glow[q + n]);
        if (far < 0.05) out.push([q + 6, t.glow.slice(q + 6, q + 13)]);
      }
    return out;
  }
  // The same triangles as meshes of their own, around a point. The lamps of a signal have no glass left
  _pieces(t, tris, x, y, z) {
    const by = new Map();
    for (const [name, [from, to]] of Object.entries(tris)) {
      const plain = this.mats[name] === this.mats.tone0;
      if (!plain && name !== 'board') continue;
      const { material, geometry } = t.meshes.find((m) => m.name === name),
        k = plain ? 'tone' : name;
      if (!by.has(k)) by.set(k, { material, parts: [] });
      by.get(k).parts.push(part(geometry, from, to));
    }
    return [...by.values()].map(({ material, parts }) => {
      const m = {},
        n = parts.reduce((s, q) => s + q.p.length / 3, 0);
      for (const k of Object.keys(parts[0]).filter((q) => q !== 'i')) {
        const A = parts[0][k].constructor;
        m[k] = new A(parts.reduce((s, q) => s + q[k].length, 0));
        parts.reduce((at, q) => (m[k].set(q[k], at), at + q[k].length), 0);
      }
      m.i = new (n > 65535 ? Uint32Array : Uint16Array)(parts.reduce((s, q) => s + q.i.length, 0));
      for (let q = 0, at = 0, v = 0; q < parts.length; v += parts[q].p.length / 3, at += parts[q++].i.length)
        m.i.set(parts[q].i.map((i) => i + v), at); // prettier-ignore
      for (let q = 0; q < m.p.length; q += 3) {
        m.p[q] -= x;
        m.p[q + 1] -= y;
        m.p[q + 2] -= z;
      }
      if (m.c) for (let q = 3; q < m.c.length; q += 4) m.c[q] = 0; // it does not glow any more
      const o = new THREE.Mesh(this._geo(m), material);
      o.matrixAutoUpdate = false;
      o.layers.set(1);
      return o;
    });
  }
  // Puts up one square: meshes, props and the lights that the road and the car mirror. The garage is one too, far outside the map.
  stand(key, t, x, z, s, gently, sheet = this.sheets[0]) {
    const own = {
      key,
      part: t.part,
      x,
      z,
      s,
      meshes: [],
      bytes: t.bytes ?? 0,
      sheet,
      glow: t.glow,
      gaps: new Map(),
      things: [],
      wet: t.meshes.some((m) => m.mat === 'water'),
    };
    for (const m of t.meshes) {
      const o = new THREE.Mesh(this._geo(m), this.mats[m.mat] ?? sheet.mats[m.mat]);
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
    this.surround?.add(key, t.glow, t.panes, x, z, s);
    this.tiles.set(key, own);
    this.at[0] = 1e9;
  }
  // The height of the river, or null when none of it is within r metres
  river(x, z, r = 170) {
    for (const t of this.tiles.values())
      if (t.wet && CityWorld.near(t, x, z, TILE) < r) return waterLevel(this.parts.get(t.part).map.river)(x, z);
    return null;
  }
  // Takes a square away for good
  drop(key) {
    const t = this.tiles.get(key);
    if (!t) return;
    for (const o of t.meshes) this.group.remove(o);
    this.gone.push(...t.meshes);
    this.fresh = this.fresh.filter((f) => f.own !== t);
    this.warm = this.warm.filter((f) => f.own !== t);
    this.props?.removeStatic(key);
    this.streaks.drop(key);
    this.surround?.drop(key);
    this.trees.drop(key);
    this.colliders.drop(key);
    for (const q of t.things) this.out.delete(q);
    this.tiles.delete(key);
    this.stale.delete(key);
    this.bytes -= t.bytes;
  }
  // The lamps and kerbs of these squares take their places in the window around the car
  _lay(ground) {
    for (const g of ground) {
      const p = placeOf(g.i, g.j);
      if (this.places[p] === g) continue;
      this.places[p] = g;
      this._shine(g);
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
    const want = this.inside ?? [...this.grounds.values()].filter((g) => CityWorld.near(g, ...this.mid, TILE) <= BUILD);
    // the lamps of a square far away would light the one here that has the same place, until its own come
    this.places.forEach((g, p) => {
      if (!g || want.includes(g) || (!this.inside && CityWorld.near(g, ...this.mid, TILE) <= KEEP)) return;
      this.places[p] = null;
      this.lamps.put(g.i, g.j);
    });
    this._lay(want);
  }
  // The lamps of one square: all of them, or only those that are needed beside the light that was worked out beforehand
  _shine(g) {
    const l = this._lights(g);
    let { lights } = l;
    if (!this.inside)
      for (const q of this.out)
        for (let k = 0; k < lights?.length; k += 8)
          if (lit(lights, k, q)) {
            if (lights === l.lights) lights = lights.slice();
            lights[k + 3] = 0; // it reaches nowhere
          }
    this.lamps.put(g.i, g.j, { ...l, lights });
  }
  _lights(g) {
    return (!this.inside && !this.dull && this.lit?.few(g.i, g.j)) || g;
  }
  _again(i, j) {
    const g = this.places[placeOf(i, j)];
    if (g?.i === i && g.j === j && !this.inside) this._shine(g);
  }
  // Turns the light that was worked out beforehand on and off, to compare
  bake(on) {
    this.dull = !on;
    for (const g of this.places) if (g) this._again(g.i, g.j);
  }
  // The garage has lamps of its own. They take the place of a street far away, while the picture is dark: ground is what bakeSquares gives, or null for the street
  indoors(ground) {
    this.inside = ground;
    this._claim();
  }
  // Frees what dropped squares took up on the graphics chip: a few meshes for each picture, or all of them while the picture is dark
  free(n = this.gone.length) {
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
        show: { c: u() },
        wall: { uv: z(6), c: u(), a: u() },
        shop: { uv: z(6), a: u() },
        sign: { uv: z(6), g: z(3) },
        board: { uv: z(6), g: z(3) },
        sig: { uv: z(6), s: z(12) },
        haze: { uv: z(6) },
        shade: { uv: z(6) },
        water: {},
      },
      G = new THREE.Group();
    for (const [k, e] of Object.entries(X))
      for (const m of this.mats[k] ? [this.mats[k]] : this.sheets.map((s) => s.mats[k])) {
        const o = new THREE.Mesh(this._geo({ ...tri, ...e }), m);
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
    // One chore for each picture: the light of a square, show new meshes to the graphics chip, put up a square, or throw one away
    const glow = !!this.lit?.next(),
      [feed, put, tidy] =
        glow || this.fresh.length ? [!glow && seen] : this.waiting.length ? [false, true] : [false, false, true];
    this.busy = glow || feed || put; // other work had better wait for the next picture
    if (put) this._add(this.waiting.shift(), seen);
    if (tidy) this.free(A_FEW);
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
