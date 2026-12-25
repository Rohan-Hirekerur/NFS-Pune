// Works out beforehand how light falls in the city: what shades the lamps, how shops, boards and neon light the street, what bounces off walls and wet
// ground, and how much of the sky each place sees. Lamps themselves are still computed in the game, so they keep their sparkle and can go out.
// npm run light                 brings the light of all finished parts of the city up to date: public/map/pune-light.bin and public/areas/<id>/map-light.bin.
//                               Only squares that are different, or beside one that is, are worked out again. --for=100: stops after so many seconds, and the
//                               next run goes on from there. --at=x,z [--r=metres]: only the squares around one place, to try something out in the game.
//                               --all: every square, which also makes the files as small as they can be. --jobs=n: helpers at a time
// node tools/area/light.mjs --at=x,z [--r=metres] [--gain=shop:7,bounce:2] --png=folder      pictures of the squares around one place; the game keeps its light
// The city is cut into blocks of half a metre, each with how much it holds back from three sides and its colour. Rays walk from block to block.
// Every dot and every block has one place in the city, whichever square is being worked out, so squares fit together along their borders.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { Ground, buildTile, cityLights, KERB } from '../../src/world/city/tile.js';
import { emitters, E as PER } from '../../src/world/city/emitters.js';
import { panes, COLS, P as PANE } from '../../src/world/city/panes.js';
import { GRID, TILE, NEIGHBOUR, squareOf, ownerOf } from '../../src/world/city/grid.js';
import { SHAPES, makeTree } from '../../src/world/city/tree-shape.js';
import { treeAt } from '../../src/world/city/species.js';
import { within } from '../../src/game/survey.js';
import { Deck, deckAt, UP as ABOVE } from '../../src/game/deck.js';
import { LightFile, pack } from '../../src/world/city/light-file.js';
import { ROOT } from './world.mjs';
import { finished, lightFile, made, number, outdated, readMade, sumOf, writeMade } from './light-made.mjs';
export const SOFT = 128, // dots along a square for the soft light on the ground
  SHADE = 256, // and for how much of the lamps' light arrives there
  AIR = 64, // dots along a square for the light in the air
  HEIGHTS = [1, 4, 9, 16], // metres above the ground at which that is known; the root of the height is what counts, so they lie evenly
  MOST = 12, // the strongest soft light that can be written down
  MADE = 1; // one more whenever the same city gets another light than before, or the squares that are there already would stay as they are
const V = 0.5,
  ACROSS = TILE / V, // blocks along a square, 256. The rays count on it
  CO = ACROSS / 4, // and coarse blocks of 2 m, by which rays cross empty space
  TALL = 52, // metres above the highest ground of a square in which something can stand
  LOW = 0.3, // what is lower than this is kerbs and doorsteps: the ground itself, which shades nothing
  FAR = 28, // metres that a ray looks around; what is farther counts as sky
  REACH = 24, // metres that shops, boards and neon can light
  EDGE = 2, // dots around a square that are worked out too, so that smoothing knows what lies next door
  NEAREST = 3.5, // nothing is lit more strongly than this many metres from a lamp when it sends light back: one bright block would make a speck
  SKY = [0.0908, 0.1221, 0.2541].map((c) => (c * 1.55) / Math.PI), // as the lamp of the sky in main.js
  EARTH = [0.0513, 0.0296, 0.0137].map((c) => (c * 1.55) / Math.PI),
  KEPT = 2; // squares around the one being worked out that stay in memory
// How strong each kind of soft light is; the sky is always 1. Shops and boards are drawn darker than they would be beside a street lamp.
// bounce: what walls and ground send back of the lamps' light. --gain=shop:7,bounce:2 changes some of them
const GAIN = { shop: 7, board: 3, neon: 3, bounce: 2 };
export function tune(text = '') {
  for (const t of text.split(',').filter(Boolean)) {
    const [k, v] = t.split(':');
    if (!(k in GAIN) || !(Number(v) >= 0))
      throw new Error(`"${t}" is no gain: use ${Object.keys(GAIN).join(', ')}, as in shop:7`);
    GAIN[k] = Number(v);
  }
}
const GROUND = {
  0: [0.12, 0.11, 0.09],
  1: [0.2, 0.17, 0.14],
  2: [0.07, 0.07, 0.075],
  4: [0.06, 0.09, 0.04],
  5: [0.11, 0.1, 0.07],
};
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

// Things from the prop pack that shade, as boxes one above the other: [share held back, from, to (of its height), how wide]. No people or animals, and nothing small
const each = (kinds, box) => Object.fromEntries(kinds.split(' ').map((k) => [k, [box]])),
  HOLDS = {
    ...each('auto amby fiat retro sedan hatch nano mini truck bus', [0.85, 0.1, 1, 1]),
    ...each('scooter moped pulsar classic', [0.45, 0, 0.8, 1]),
    ...each('bhel busstop dpbox', [0.65, 0, 1, 1]),
    ...each('postbox pumpunit', [0.8, 0, 1, 1]),
    ...each('tank', [0.95, 0, 1, 1]),
    ...each('barrier', [0.5, 0, 1, 1]),
    stall: [[0.65, 0, 0.5, 1], [0.3, 0.5, 0.95, 1], [0.8, 0.95, 1, 1]], // prettier-ignore
    palm: [[0.9, 0, 0.75, 0.06], [0.35, 0.75, 1, 0.8]], // prettier-ignore
  },
  SIZES = JSON.parse(fs.readFileSync(new URL('public/props/props.json', ROOT))).kinds;

// what has a say in every square
const GENERAL = () => number(JSON.stringify([MADE, GAIN]), ...crowns.flatMap((c) => [c.wood, c.leaf]));

// Calls put(x, y, z, area seen from x, from y, from z, q) for points spread evenly over triangles, in rows along the longest side.
// use(q): whether the triangle that begins at q counts. thin: what the area is multiplied by where a thing is narrower than a block, and so shows its
// front and its back in the same one; wide: elsewhere
function spread(p, ix, step, put, use, thin = 1, wide = 1) {
  for (let q = 0; q < ix.length; q += 3) {
    if (use && !use(q)) continue;
    let a = 0,
      long = -1;
    for (let k = 0; k < 3; k++) {
      const u = ix[q + k] * 3,
        v = ix[q + ((k + 1) % 3)] * 3,
        l = (p[u] - p[v]) ** 2 + (p[u + 1] - p[v + 1]) ** 2 + (p[u + 2] - p[v + 2]) ** 2;
      if (l > long) {
        long = l;
        a = k;
      }
    }
    const A = ix[q + a] * 3,
      B = ix[q + ((a + 1) % 3)] * 3,
      C = ix[q + ((a + 2) % 3)] * 3,
      ex = p[B] - p[A],
      ey = p[B + 1] - p[A + 1],
      ez = p[B + 2] - p[A + 2],
      fx = p[C] - p[A],
      fy = p[C + 1] - p[A + 1],
      fz = p[C + 2] - p[A + 2],
      nx = Math.abs(ey * fz - ez * fy),
      ny = Math.abs(ez * fx - ex * fz),
      nz = Math.abs(ex * fy - ey * fx),
      l = Math.sqrt(long) || 1e-6,
      high = Math.sqrt(nx * nx + ny * ny + nz * nz) / l,
      rows = Math.ceil(high / step) || 1,
      k = high < 0.4 ? thin : wide;
    for (let j = 0; j < rows; j++) {
      const v = (j + 0.5) / rows,
        n = Math.ceil(((1 - v) * l) / step) || 1,
        w = (k * (1 - v)) / (rows * n);
      for (let i = 0; i < n; i++) {
        const u = ((i + 0.5) / n) * (1 - v);
        put(p[A] + ex * u + fx * v, p[A + 1] + ey * u + fy * v, p[A + 2] + ez * u + fz * v, nx * w, ny * w, nz * w, q);
      }
    }
  }
}
// The trees as points, each with the area it stands for from three sides. Points close together become one
const crowns = SHAPES.map((_, i) => {
  const t = makeTree(i),
    out = {};
  for (const k of ['wood', 'leaf']) {
    const m = new Map();
    spread(t[k].attributes.position.array, t[k].index.array, 0.35, (x, y, z, ax, ay, az) => {
      const at = [x, y, z].map((v) => Math.floor(v / 0.45)).join(),
        w = ax + ay + az,
        s = m.get(at) ?? m.set(at, [0, 0, 0, 0, 0, 0]).get(at);
      [x * w, y * w, z * w, ax, ay, az].forEach((v, n) => (s[n] += v));
    });
    out[k] = Float64Array.from(
      [...m.values()].flatMap(([x, y, z, ax, ay, az]) => {
        const w = ax + ay + az;
        return [x / w, y / w, z / w, ax, ay, az];
      }),
    );
  }
  return out;
});
// the six sides of a box as triangles, for spread
const BOX = [
  0, 1, 3, 0, 3, 2, 4, 5, 7, 4, 7, 6, 0, 1, 5, 0, 5, 4, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 3, 7, 1, 7, 5,
];
// the boxes of a prop: { x, y, z, c, s (the way it faces), box, share }
const boxes = ([kind, x, y, z, h, size]) =>
  (HOLDS[kind] ?? []).map(([share, from, to, wide]) => {
    const [x0, y0, z0, x1, y1, z1] = SIZES[kind].box.map((v) => v * size),
      box = [x0 * wide, y0 + (y1 - y0) * from, z0 * wide, x1 * wide, y0 + (y1 - y0) * to, z1 * wide];
    return { x, y, z, c: Math.cos(h), s: Math.sin(h), box, share };
  });
const inside = (b, x, y, z, more) => {
  const dx = x - b.x,
    dz = z - b.z,
    u = dx * b.c + dz * b.s,
    w = dz * b.c - dx * b.s;
  return u > b.box[0] - more && u < b.box[3] + more && w > b.box[2] - more && w < b.box[5] + more && y > b.y + b.box[1] && y < b.y + b.box[4]; // prettier-ignore
};

// what of a tile stands in the way of light
const SHEETS = ['wall', 'shop', 'sign', 'board'],
  counts = (m) => SHEETS.includes(m.mat) || m.mat === 'tone0' || m.mat === 'tone1' || (m.mat === 'road' && m.ball);
// The blocks of one square of the city
class Square {
  constructor(i, j, height) {
    this.i = i;
    this.j = j;
    this.has = new Set(); // whose things are in it already
    this.deep = new Float32Array(ACROSS * ACROSS); // how high the ground is
    const x0 = GRID.x0 + i * TILE,
      z0 = GRID.z0 + j * TILE;
    let lo = 1e9,
      hi = -1e9;
    for (let r = 0; r < ACROSS; r++)
      for (let c = 0; c < ACROSS; c++) {
        const y = height(x0 + (c + 0.5) * V, z0 + (r + 0.5) * V);
        this.deep[r * ACROSS + c] = y;
        if (y < lo) lo = y;
        if (y > hi) hi = y;
      }
    this.low = Int16Array.from(this.deep, (y) => Math.floor(y / V)); // the first block above the ground
    this.base = Math.floor(lo / V / 4) - 1;
    this.rows = Math.ceil((hi + TALL) / V / 4) - this.base;
    // for each coarse block: 0 is empty, 1 only touches the ground, more is where its 64 small ones begin
    this.coarse = new Int32Array(CO * CO * this.rows);
    for (let r = 0; r < CO; r++)
      for (let c = 0; c < CO; c++) {
        let top = -1e9;
        for (let k = 0; k < 16; k++) top = Math.max(top, this.low[(r * 4 + (k >> 2)) * ACROSS + c * 4 + (k & 3)]);
        for (let y = 0; (y + this.base) * 4 < top; y++) this.coarse[(y * CO + r) * CO + c] = 1;
      }
    this.many = 2;
    this.cell = new Int32Array(64 * 4096);
    this.n = 1;
    this.d = new Float32Array(7 * 32768); // for each block: share held back from x, y, z, then colour and its weight
    // what the rays read, made by ready(). gap: how many coarse blocks around it are empty too, or 0 where something is. hold: for each small block the share held
    // back from x, y and z, in a byte each, of which 255 is twice: a ray that comes aslant must not slip through a wall. dye: its colour in the same way
    this.gap = new Uint8Array(this.coarse.length);
    this.hold = this.dye = null;
    this.stale = true;
    this.face = new Int32Array(0); // for the six sides of each cubic metre where in `lit` the light that falls on them is, or 0
    this.lit = new Float32Array(3 * 8192);
    this.known = 1;
    this.floor = new Float32Array(TILE * TILE * 3).fill(-1);
  }
  add(X, Y, Z, ax, ay, az, r, g, b) {
    const y = (Y >> 2) - this.base;
    if (y < 0 || y >= this.rows) return;
    const at = (y * CO + (Z >> 2)) * CO + (X >> 2);
    let c = this.coarse[at];
    this.stale = true;
    if (c < 2) {
      c = this.coarse[at] = this.many++;
      if (this.many * 64 > this.cell.length) this.cell = grown(this.cell);
    }
    const k = c * 64 + (Y & 3) * 16 + (Z & 3) * 4 + (X & 3);
    let id = this.cell[k];
    if (!id) {
      id = this.cell[k] = this.n++;
      if (this.n * 7 > this.d.length) this.d = grown(this.d);
    }
    const o = id * 7,
      w = ax + ay + az,
      d = this.d;
    d[o] += ax / (V * V);
    d[o + 1] += ay / (V * V);
    d[o + 2] += az / (V * V);
    d[o + 3] += r * w;
    d[o + 4] += g * w;
    d[o + 5] += b * w;
    d[o + 6] += w;
  }
  // To be called when everything is in
  ready() {
    if (!this.stale) return;
    this.stale = false;
    const { coarse, gap, rows, cell, d } = this,
      byte = (v, most) => Math.max(0, Math.min(255, Math.round((v / most) * 255)));
    this.hold = new Int32Array(this.many * 64);
    this.dye = new Int32Array(this.many * 64);
    for (let k = 128; k < this.hold.length; k++) {
      const o = cell[k] * 7;
      if (!o) continue;
      const w = d[o + 6] || 1;
      this.hold[k] = byte(d[o], 2) | (byte(d[o + 1], 2) << 8) | (byte(d[o + 2], 2) << 16) | (1 << 24);
      this.dye[k] = byte(d[o + 3], w) | (byte(d[o + 4], w) << 8) | (byte(d[o + 5], w) << 16);
    }
    // how far it is to the next block that is not empty, or to the edge of the square, along each way in turn
    for (let k = 0; k < gap.length; k++) gap[k] = coarse[k] ? 0 : 8;
    for (const [n, step] of [
      [CO, 1],
      [CO, CO],
      [rows, CO * CO],
    ])
      // prettier-ignore
      for (let k = 0; k < gap.length; k++) {
        if (Math.floor(k / step) % n) continue; // k: where a line begins
        spans(gap, k, step, n, step < CO * CO);
      }
  }
}
// One line of the search for empty space: how large a cube around each place stays empty, if `gap` says it for the ways done before. closed: whether the ends count as full
const line = new Uint8Array(4096);
function spans(gap, from, step, n, closed) {
  for (let i = 0; i < n; i++) line[i] = gap[from + i * step];
  for (let i = 0; i < n; i++) {
    let v = closed ? Math.min(line[i], i + 1, n - i) : line[i];
    // a neighbour q places away limits the cube to q, or to its own size where that is larger
    for (let q = 1; q < v; q++) {
      const a = i >= q ? line[i - q] : 8,
        b = i + q < n ? line[i + q] : 8,
        m = a < b ? a : b;
      if (m <= q) v = q;
      else if (m < v) v = m;
    }
    gap[from + i * step] = v;
  }
}
const grown = (a) => {
  const b = new a.constructor(a.length * 2);
  b.set(a);
  return b;
};
const NONE = [];

// All squares that are open at the moment, and the rays through them. ground: { height(x, z), kind(x, z) }, lamps: Near
export class Blocks {
  constructor(ground, lamps) {
    Object.assign(this, { ground, lamps, open: new Map(), near: new Array(9).fill(null), i: 0, j: 0 });
  }
  at(i, j) {
    const k = `${i},${j}`;
    if (!this.open.has(k)) this.open.set(k, new Square(i, j, this.ground.height));
    return this.open.get(k);
  }
  // Rays may go through this square and the eight around it from now on. What is far away is let go
  around(i, j) {
    for (const [k, s] of this.open) if (Math.max(Math.abs(s.i - i), Math.abs(s.j - j)) > KEPT) this.open.delete(k);
    Object.assign(this, { i, j });
    for (let k = 0; k < 9; k++) this.near[k] = this.at(i - 1 + (k % 3), j - 1 + Math.floor(k / 3));
  }
  // whether rays may go through the square of this name
  close(k) {
    const [i, j] = k.split(',');
    return Math.max(Math.abs(i - this.i), Math.abs(j - this.j)) < 2;
  }
  // Puts what stands on a tile into all squares that it reaches and that do not have it yet. name: of the tile, t: what buildTile gave.
  // Gives the names of the squares that it reaches
  put(name, t) {
    const miss = new Map();
    let last = null,
      li = 1e9,
      lj = 1e9;
    const add = (x, y, z, ax, ay, az, r, g, b) => {
      const X = Math.floor((x - GRID.x0) / V),
        Z = Math.floor((z - GRID.z0) / V),
        i = X >> 8,
        j = Z >> 8;
      if (i !== li || j !== lj) {
        li = i;
        lj = j;
        const k = `${i},${j}`;
        if (!miss.has(k)) {
          const near = Math.max(Math.abs(i - this.i), Math.abs(j - this.j)) <= KEPT,
            s = near ? this.at(i, j) : null;
          miss.set(k, s && !s.has.has(name) ? s : null);
        }
        last = miss.get(k);
      }
      if (!last || y < last.deep[(Z & 255) * ACROSS + (X & 255)] + LOW) return;
      last.add(X & 255, Math.floor(y / V), Z & 255, ax, ay, az, r, g, b);
    };
    for (const m of t.meshes) {
      const sheet = SHEETS.includes(m.mat),
        deck = m.mat === 'road' && m.ball; // the road of a flyover
      if (!counts(m)) continue;
      const { i: ix, c } = m,
        posts = (m.mat === 'tone1' && t.posts) || [],
        dye = deck ? GROUND[2] : [0.1, 0.1, 0.1];
      let [r, g, b] = dye,
        next = 0;
      const put = (x, y, z, ax, ay, az, q) => {
          if (c) {
            const v = ix[q] * 4;
            r = (c[v] / 255) ** 2;
            g = (c[v + 1] / 255) ** 2;
            b = (c[v + 2] / 255) ** 2;
          }
          add(x, y, z, ax, ay, az, r, g, b);
        },
        lay = (use, thin) => spread(m.p, ix, 0.4, put, use, thin, 1.6); // one point is enough to close a block: a wall must not have holes
      if (m.mat === 'wall' && m.a) {
        // the walls of a house have one side and say how many storeys there are. Garden walls, parapets and gate pillars are boxes, with a back as well
        const box = (q) => {
          const o = ix[q] * 4;
          return !m.a[o + 1] && (m.a[o + 2] > 0 || m.n[o + 1] < 64); // the rest are roofs
        };
        lay((q) => !box(q), 1);
        lay(box, 0.5);
      } else if (sheet) lay(null, 1);
      else if (deck) lay(null, 0.5);
      else
        lay((q) => {
          while (next < posts.length && q >= posts[next + 1]) next += 2;
          return !(q >= posts[next]) && !c[ix[q] * 4 + 3]; // a lamp's own post does not shade it, nor does what glows
        }, 0.5);
    }
    for (const p of t.props)
      for (const { x, y, z, c, s, box, share } of boxes(p)) {
        const v = [];
        for (let k = 0; k < 8; k++) {
          const a = box[k & 1 ? 3 : 0],
            b = box[k & 4 ? 5 : 2];
          v.push(x + a * c - b * s, y + box[k & 2 ? 4 : 1], z + a * s + b * c);
        }
        spread(v, BOX, 0.4, (x, y, z, ax, ay, az) => add(x, y, z, ax, ay, az, 0.2, 0.2, 0.2), null, 0.5 * share, share);
      }
    for (const [x, y, z, v, size] of t.trees) {
      if (size) continue;
      const { shape, turn, size: s, high } = treeAt(x, z, v),
        c = Math.cos(turn),
        q = Math.sin(turn),
        part = 0.5 * s * s;
      for (const [k, r, g, b] of [
        ['wood', 0.13, 0.1, 0.08],
        ['leaf', 0.05, 0.08, 0.025],
      ]) {
        const l = crowns[shape][k];
        for (let o = 0; o < l.length; o += 6) {
          const a = k === 'leaf' ? ((l[o + 3] + l[o + 4] + l[o + 5]) / 2.6) * part : 0; // leaves look the same from everywhere
          add(
            x + (l[o] * c + l[o + 2] * q) * s,
            y + l[o + 1] * high,
            z + (l[o + 2] * c - l[o] * q) * s,
            a || l[o + 3] * part,
            a || l[o + 4] * part,
            a || l[o + 5] * part,
            r,
            g,
            b,
          );
        }
      }
    }
    for (const k of miss.keys()) this.open.get(k)?.has.add(name);
    return [...miss.keys()];
  }
  // How much light comes through from a point along a way of the given length: 0 to 1. The block in which it begins does not count.
  // With out, also what one sees on that way: colours of what the lamps light there, and the sky behind. Adds it to out
  ray(x, y, z, dx, dy, dz, far, out) {
    const { near } = this,
      I = this.i - 1,
      J = this.j - 1,
      ox = (x - GRID.x0) / V,
      oy = y / V,
      oz = (z - GRID.z0) / V,
      end = far / V,
      sx = dx > 0 ? 1 : -1,
      sy = dy > 0 ? 1 : -1,
      sz = dz > 0 ? 1 : -1,
      wx = Math.abs(dx),
      wy = Math.abs(dy),
      wz = Math.abs(dz),
      ax = wx > 1e-9 ? 1 / wx : 1e9,
      ay = wy > 1e-9 ? 1 / wy : 1e9,
      az = wz > 1e-9 ? 1 / wz : 1e9;
    let X = Math.floor(ox) | 0,
      Y = Math.floor(oy) | 0,
      Z = Math.floor(oz) | 0,
      tx = (dx > 0 ? X + 1 - ox : ox - X) * ax,
      ty = (dy > 0 ? Y + 1 - oy : oy - Y) * ay,
      tz = (dz > 0 ? Z + 1 - oz : oz - Z) * az,
      left = 1,
      si = -1,
      sj = -1,
      S = null,
      gap = null,
      coarse = null,
      hold = null,
      low = null,
      base = 0,
      rows = 0;
    for (;;) {
      let t;
      if (tx < ty && tx < tz) {
        t = tx;
        X += sx;
        tx += ax;
      } else if (ty < tz) {
        t = ty;
        Y += sy;
        ty += ay;
      } else {
        t = tz;
        Z += sz;
        tz += az;
      }
      if (t > end) break;
      const i = (X >> 8) - I,
        j = (Z >> 8) - J;
      if (i !== si || j !== sj) {
        if (i < 0 || j < 0 || i > 2 || j > 2) break;
        si = i;
        sj = j;
        S = near[j * 3 + i];
        ({ gap, coarse, hold, low, base, rows } = S);
      }
      const cy = (Y >> 2) - base;
      let empty = 1,
        at = 0;
      if (cy >= rows) {
        if (sy > 0) break;
      } else if (cy < 0) empty = 0;
      else {
        at = (((cy << 6) | ((Z >> 2) & 63)) << 6) | ((X >> 2) & 63);
        empty = gap[at];
      }
      if (empty) {
        // nothing here: on to the last small block of what is empty
        const more = (empty - 1) << 2,
          rx = ((sx > 0 ? 3 - (X & 3) : X & 3) + more) | 0,
          ry = ((sy > 0 ? 3 - (Y & 3) : Y & 3) + more) | 0,
          rz = ((sz > 0 ? 3 - (Z & 3) : Z & 3) + more) | 0,
          ex = tx + ax * rx,
          ey = ty + ay * ry,
          ez = tz + az * rz,
          e = ex < ey ? (ex < ez ? ex : ez) : ey < ez ? ey : ez;
        if (e > end) break;
        if (tx < e) {
          const q = Math.ceil((e - tx) * wx) | 0,
            n = q < rx ? q : rx;
          X += sx > 0 ? n : -n;
          tx += ax * n;
        }
        if (ty < e) {
          const q = Math.ceil((e - ty) * wy) | 0,
            n = q < ry ? q : ry;
          Y += sy > 0 ? n : -n;
          ty += ay * n;
        }
        if (tz < e) {
          const q = Math.ceil((e - tz) * wz) | 0,
            n = q < rz ? q : rz;
          Z += sz > 0 ? n : -n;
          tz += az * n;
        }
        continue;
      }
      if (Y < low[((Z & 255) << 8) | (X & 255)]) {
        if (out) {
          const g = this.floor(S, X, Z),
            f = S.floor;
          out[0] += left * f[g];
          out[1] += left * f[g + 1];
          out[2] += left * f[g + 2];
        }
        return 0;
      }
      const c = coarse[at];
      if (c < 2) continue;
      const k = (c << 6) | ((Y & 3) << 4) | ((Z & 3) << 2) | (X & 3),
        h = hold[k];
      if (!h) continue;
      const hx = wx * (h & 255),
        hy = wy * ((h >> 8) & 255),
        hz = wz * ((h >> 16) & 255),
        sum = (hx + hy + hz) / 127.5,
        a = sum < 1 ? sum * left : left;
      if (out && a > 0) {
        // the side that one sees most of
        const f = hx > hy && hx > hz ? (sx > 0 ? 0 : 1) : hy > hz ? (sy > 0 ? 2 : 3) : sz > 0 ? 4 : 5,
          l = this.glow(S, c, X, Y, Z, f),
          { lit } = S,
          dye = S.dye[k],
          w = a / 255;
        out[0] += w * (dye & 255) * lit[l];
        out[1] += w * ((dye >> 8) & 255) * lit[l + 1];
        out[2] += w * ((dye >> 16) & 255) * lit[l + 2];
      }
      left -= a;
      if (left < 0.02) return 0;
    }
    if (out) {
      const s = (dy * 0.5 + 0.5) * left;
      for (let i = 0; i < 3; i++) out[i] += SKY[i] * s + EARTH[i] * (left - s);
    }
    return left;
  }
  // Light that falls on one side of what stands in a cubic metre, worked out when somebody looks at it for the first time. c: its coarse block
  glow(S, c, X, Y, Z, f) {
    const at = (c * 8 + (Y & 2) * 2 + (Z & 2) + ((X & 2) >> 1)) * 6 + f;
    if (at >= S.face.length) {
      const a = new Int32Array(S.many * 48);
      a.set(S.face);
      S.face = a;
    }
    if (S.face[at]) return S.face[at];
    const l = S.known++ * 3;
    if (l + 3 > S.lit.length) S.lit = grown(S.lit);
    S.face[at] = l;
    const e = [0, 0, 0],
      n = [0, 0, 0];
    n[f >> 1] = f & 1 ? 1 : -1;
    this.shine(
      GRID.x0 + (X | 1) * V + n[0] * 0.6,
      (Y | 1) * V + n[1] * 0.6,
      GRID.z0 + (Z | 1) * V + n[2] * 0.6,
      n[0],
      n[1],
      n[2],
      NEAREST,
      e,
    );
    for (let i = 0; i < 3; i++) S.lit[l + i] = (e[i] * GAIN.bounce) / Math.PI + (SKY[i] + EARTH[i]) * 0.25;
    return l;
  }
  // the same for a square metre of ground
  floor(S, X, Z) {
    const g = (((Z & 255) >> 1) * TILE + ((X & 255) >> 1)) * 3,
      f = S.floor;
    if (f[g] >= 0) return g;
    const x = GRID.x0 + (X >> 1) + 0.5,
      z = GRID.z0 + (Z >> 1) + 0.5,
      e = [0, 0, 0],
      dye = GROUND[this.ground.kind(x, z)] ?? GROUND[0];
    this.shine(x, this.ground.height(x, z) + LOW, z, 0, 1, 0, 0.8, e);
    for (let i = 0; i < 3; i++) f[g + i] = dye[i] * ((e[i] * GAIN.bounce) / Math.PI + SKY[i] * 0.5);
    return g;
  }
  // light of the lamps that falls on a surface facing nx, ny, nz, added to e
  shine(x, y, z, nx, ny, nz, nearest, e) {
    for (const l of this.lamps.at(x, z)) {
      const dx = l.x - x,
        dy = l.y - y,
        dz = l.z - z,
        d = Math.sqrt(dx * dx + dy * dy + dz * dz),
        cos = (dx * nx + dy * ny + dz * nz) / d;
      if (d >= l.range || cos <= 0) continue;
      const f = strength(l, Math.max(nearest, d)) * cos;
      if (f * (l.r + l.g + l.b) < 0.01) continue;
      const t = this.ray(x, y, z, dx / d, dy / d, dz / d, d - 0.9, null);
      e[0] += l.r * f * t;
      e[1] += l.g * f * t;
      e[2] += l.b * f * t;
    }
  }
  // whether a point lies in a block that is a wall: what is seen from there is neither the one side nor the other
  solid(x, y, z) {
    const X = Math.floor((x - GRID.x0) / V),
      Y = Math.floor(y / V),
      Z = Math.floor((z - GRID.z0) / V),
      S = this.near[((Z >> 8) - this.j + 1) * 3 + (X >> 8) - this.i + 1],
      c = S?.coarse[(((Y >> 2) - S.base) * CO + ((Z >> 2) & 63)) * CO + ((X >> 2) & 63)] ?? 0,
      h = c > 1 ? S.hold[c * 64 + (Y & 3) * 16 + (Z & 3) * 4 + (X & 3)] : 0;
    return Math.max(h & 255, (h >> 8) & 255, (h >> 16) & 255) > 115;
  }
}
// as three.js does it: getDistanceAttenuation
const strength = (l, d) => Math.max(0, 1 - (d / l.range) ** 4) ** 2 / Math.max(d ** l.decay, 0.01);
// what stands near a point, found by squares of 8 m
export class Near {
  constructor(list, reach) {
    this.m = new Map();
    for (const l of list) {
      const r = reach(l);
      for (let a = Math.floor((l.x - r) / 8); a <= Math.floor((l.x + r) / 8); a++)
        for (let b = Math.floor((l.z - r) / 8); b <= Math.floor((l.z + r) / 8); b++) {
          const k = a * 65536 + b;
          this.m.get(k)?.push(l) ?? this.m.set(k, [l]);
        }
    }
  }
  at(x, z) {
    return this.m.get(Math.floor(x / 8) * 65536 + Math.floor(z / 8)) ?? NONE;
  }
}
// Shops, boards and neon of a tile as points with an area, a colour and the side they face
function shining(t, map, lamps) {
  const out = [],
    p = panes(t.meshes, map),
    e = emitters(t.meshes);
  for (let o = 0; o < p.length; o += PANE) {
    const [x, y, z, dx, dz, l, h, side] = p.subarray(o, o + 8),
      shop = h > 1.1 && l > 1, // a board is flat, a shop is high
      k = shop ? GAIN.shop : GAIN.board,
      rows = shop ? [-0.45, 0.45] : [0],
      n = l < 0.8 ? 1 : l < 2 ? 2 : COLS;
    for (let i = 0; i < n; i++)
      for (const r of rows) {
        const s = ((i + 0.5) / n) * 2 - 1,
          c = o + 8 + Math.floor(((i + 0.5) / n) * COLS) * 3,
          a = (4 * l * h) / (n * rows.length);
        out.push({ x: x + dx * l * s, y: y + h * r, z: z + dz * l * s, nx: -dz * side, nz: dx * side, r: p[c] * a * k, g: p[c + 1] * a * k, b: p[c + 2] * a * k, a }); // prettier-ignore
      }
  }
  for (let o = 0; o < e.length; o += PER) {
    if (e[o + 14] >= 0) continue; // traffic signals change
    const x = (e[o] + e[o + 3]) / 2,
      y = (e[o + 1] + e[o + 4]) / 2,
      z = (e[o + 2] + e[o + 5]) / 2,
      a = (e[o + 9] / 4) * GAIN.neon;
    if (lamps.at(x, z).some((l) => Math.hypot(l.x - x, l.y - y, l.z - z) < 1.5)) continue; // the head of a lamp that the game computes
    out.push({ x, y, z, nx: 0, nz: 0, r: e[o + 10] * a, g: e[o + 11] * a, b: e[o + 12] * a, a });
  }
  for (const l of out) l.reach = Math.min(REACH, Math.sqrt(lum(l.r, l.g, l.b) / 0.008));
  return out.filter((l) => l.reach > 1);
}
// Four sets of directions, each spread evenly, over half or the whole of what is around. Four neighbouring dots take one each, and smoothing brings them together
const spiral = (n, whole) =>
  [0, 1, 2, 3].map((q) =>
    Float64Array.from(
      Array.from({ length: n }, (_, i) => {
        const u = (i + (q + 0.5) / 4) / n,
          a = (i + q * n) * 2.399963,
          y = whole ? 1 - 2 * u : Math.sqrt(1 - u),
          r = Math.sqrt(1 - y * y);
        return [r * Math.cos(a), y, r * Math.sin(a)];
      }).flat(),
    ),
  );
const UP = spiral(24),
  ROUND = spiral(32, true);
// Fills places without a value. Those beside one that has it take what is there, so that a wall is right up to its face; farther in it only has to be even.
// d: n x n values of c numbers, ok: 1 where there is one
export function patch(d, ok, n, c) {
  const near = [];
  for (let r = 0; r < n; r++)
    for (let q = 0; q < n; q++) {
      if (ok[r * n + q]) continue;
      let k = 0;
      const s = new Array(c).fill(0);
      for (let a = Math.max(0, r - 1); a <= Math.min(n - 1, r + 1); a++)
        for (let b = Math.max(0, q - 1); b <= Math.min(n - 1, q + 1); b++) {
          if (!ok[a * n + b]) continue;
          const w = a === r || b === q ? 2 : 1;
          k += w;
          for (let i = 0; i < c; i++) s[i] += d[(a * n + b) * c + i] * w;
        }
      if (k) near.push([r * n + q, s.map((v) => v / k)]);
    }
  for (const [o, s] of near) {
    ok[o] = 1;
    d.set(s, o * c);
  }
  fill(d, ok, n, c);
}
// the rest from the same picture at half the size, and so on
function fill(d, ok, n, c) {
  if (n < 2 || ok.every((v) => v)) return;
  const m = Math.ceil(n / 2),
    e = new Float32Array(m * m * c),
    k = new Uint8Array(m * m);
  for (let r = 0; r < m; r++)
    for (let q = 0; q < m; q++) {
      let w = 0;
      for (let a = r * 2; a < Math.min(n, r * 2 + 2); a++)
        for (let b = q * 2; b < Math.min(n, q * 2 + 2); b++)
          if (ok[a * n + b]) {
            w++;
            for (let i = 0; i < c; i++) e[(r * m + q) * c + i] += d[(a * n + b) * c + i];
          }
      if (!w) continue;
      k[r * m + q] = 1;
      for (let i = 0; i < c; i++) e[(r * m + q) * c + i] /= w;
    }
  fill(e, k, m, c);
  const at = (v) => {
    const f = Math.max(0, Math.min(m - 1, v / 2 - 0.25)),
      a = Math.min(m - 1, Math.floor(f));
    return [a, Math.min(m - 1, a + 1), f - a];
  };
  for (let r = 0; r < n; r++)
    for (let q = 0; q < n; q++) {
      if (ok[r * n + q]) continue;
      const [a, b, v] = at(r),
        [g, h, u] = at(q);
      for (let i = 0; i < c; i++)
        d[(r * n + q) * c + i] =
          (e[(a * m + g) * c + i] * (1 - u) + e[(a * m + h) * c + i] * u) * (1 - v) +
          (e[(b * m + g) * c + i] * (1 - u) + e[(b * m + h) * c + i] * u) * v;
    }
}
// A little softer, without mixing in places that have no value. The weights 1 2 1 bring the four sets of directions together evenly
function smooth(d, ok, n, c) {
  const o = Float32Array.from(d);
  for (let r = 0; r < n; r++)
    for (let q = 0; q < n; q++) {
      if (!ok[r * n + q]) continue;
      let k = 0;
      const at = (r * n + q) * c;
      for (let i = 0; i < c; i++) d[at + i] = 0;
      for (let a = Math.max(0, r - 1); a <= Math.min(n - 1, r + 1); a++)
        for (let b = Math.max(0, q - 1); b <= Math.min(n - 1, q + 1); b++) {
          if (!ok[a * n + b]) continue;
          const w = (a === r ? 2 : 1) * (b === q ? 2 : 1);
          k += w;
          for (let i = 0; i < c; i++) d[at + i] += o[(a * n + b) * c + i] * w;
        }
      for (let i = 0; i < c; i++) d[at + i] /= k;
    }
}
// without the dots around the square
const cut = (d, n, c) => {
  const m = n + 2 * EDGE,
    o = new Float32Array(n * n * c);
  for (let r = 0; r < n; r++)
    o.set(d.subarray(((r + EDGE) * m + EDGE) * c, ((r + EDGE) * m + EDGE + n) * c), r * n * c);
  return o;
};
const byte = (v) => Math.min(255, Math.round(Math.sqrt(Math.max(0, v) / MOST) * 255)),
  part = (v) => Math.round(Math.max(0, Math.min(1, v)) * 255);

export class Baker {
  // One part of the city, or a list of parts that touch: { map, bin, G }, those that give way to others first (as in src/world/city/worker.js).
  // A part may bring its own build(tile) and lights, which the tests do.
  constructor(map, bin, G) {
    this.parts = Array.isArray(map) ? map : [{ map, bin, G }];
    this.tiles = new Map(); // square of the city -> what the parts have there. Every part numbers its own squares, so only x and z count
    this.parts.forEach((p, n) =>
      p.map.tiles.forEach((t, k) => {
        const at = squareOf(t.x + 1, t.z + 1).join();
        if (!this.tiles.has(at)) this.tiles.set(at, []);
        this.tiles.get(at).push({ name: `${n}:${k}`, p, t, at: at.split(',').map(Number), glows: null });
      }),
    );
    this.decks = this.parts.flatMap((p) => p.map.decks ?? []).map((d) => new Deck(d));
    for (const p of this.parts) p.lights ??= cityLights(p.map, p.G);
    const lamps = this.parts.flatMap((p) => p.lights).filter((l) => !l.shop);
    for (const l of lamps) l.lum = lum(l.r, l.g, l.b);
    this.lamps = new Near(lamps, (l) => l.range);
    this.blocks = new Blocks({ height: (x, z) => ownerOf(this.parts, x, z).G.y(x, z), kind: (x, z) => this.kind(x, z) }, this.lamps); // prettier-ignore
  }
  kind(x, z) {
    const k = ownerOf(this.parts, x, z).G.kind(x, z);
    return k === NEIGHBOUR ? 0 : k;
  }
  _build({ p, t }) {
    if (p.build) return p.build(t);
    return buildTile(p.map, p.bin, t, p.G, (x, z) => this.parts.some((o) => o !== p && within(o.map.play, x, z)));
  }
  // everything that stands on a square and around it, into the blocks
  _open(i, j) {
    const B = this.blocks,
      list = [];
    for (let b = j - 1; b <= j + 1; b++)
      for (let a = i - 1; a <= i + 1; a++) list.push(...(this.tiles.get(`${a},${b}`) ?? []));
    B.around(i, j);
    for (const l of this.tiles.values())
      for (const s of l)
        if (s.glows && Math.max(Math.abs(s.at[0] - i), Math.abs(s.at[1] - j)) > KEPT) s.glows = s.boxes = null;
    for (const s of list) {
      if (s.glows && s.reach.every((k) => B.open.get(k)?.has.has(s.name) ?? !B.close(k))) continue;
      const t = this._build(s);
      s.reach = B.put(s.name, t);
      s.glows = shining(t, s.p.map, this.lamps);
      s.boxes = t.props.flatMap(boxes);
    }
    for (const s of B.near) s.ready();
    return {
      glows: new Near(list.flatMap((s) => s.glows), (l) => l.reach), // prettier-ignore
      bodies: new Near(list.flatMap((s) => s.boxes), () => 6), // prettier-ignore
    };
  }
  // A number over what stands on a square and shines there, as far as it matters here: the same as long as nobody changes it
  print(i, j) {
    const list = [];
    for (const { p, t } of this.tiles.get(`${i},${j}`) ?? []) {
      const q = this._build({ p, t });
      for (const m of q.meshes) if (counts(m)) list.push(m.mat, m.p, m.i, m.c ?? '');
      list.push(
        panes(q.meshes, p.map),
        emitters(q.meshes),
        JSON.stringify([
          q.posts ?? [],
          q.props.filter((p) => p[0] !== 'bin').map(boxes), // the bins came later and shade nothing
          q.trees.map((t) => [t, t[4] ? 0 : { ...treeAt(t[0], t[2], t[3]), flowers: undefined }]),
        ]), // which kind of tree stands there is up to species.js. Flowers shade nothing
        JSON.stringify(p.lights.filter((l) => squareOf(l.x, l.z).join() === `${i},${j}`)), // prettier-ignore
      );
    }
    const ground = new Float32Array(TILE * TILE * 2);
    for (let k = 0; k < TILE * TILE; k++) {
      const x = GRID.x0 + i * TILE + (k % TILE) + 0.5,
        z = GRID.z0 + j * TILE + Math.floor(k / TILE) + 0.5;
      ground[k * 2] = this.kind(x, z);
      ground[k * 2 + 1] = this.blocks.ground.height(x, z);
    }
    return number(ground, ...list);
  }
  // One square of the city: { soft, shade, air }, as bytes
  square(i, j) {
    const B = this.blocks,
      { lamps } = this,
      X = GRID.x0 + i * TILE,
      Z = GRID.z0 + j * TILE,
      { glows, bodies } = this._open(i, j),
      height = (x, z) => {
        const k = this.kind(x, z);
        return B.ground.height(x, z) + (k === 2 ? 0 : KERB);
      };
    // shops, boards and neon at a point; flat: on level ground. A dot stands for some space around it, so nothing is nearer than `wide`
    const shops = (x, y, z, flat, wide, e) => {
      for (const l of glows.at(x, z)) {
        const dx = l.x - x,
          dy = l.y - y,
          dz = l.z - z,
          d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > l.reach * l.reach || (flat && dy <= 0)) continue;
        const d = Math.sqrt(d2) || 0.01,
          out = l.nx || l.nz ? -(dx * l.nx + dz * l.nz) / d : 1;
        if (out <= 0.01) continue;
        // it ends softly where it is given up, or a line would be seen there
        const f = ((out * (flat ? dy / d : 0.5)) / (d2 + l.a / 3 + wide)) * (1 - (d2 / (l.reach * l.reach)) ** 2);
        if (f * (l.r + l.g + l.b) < 0.002) continue;
        const t = B.ray(x, y, z, dx / d, dy / d, dz / d, d - 0.8, null);
        e[0] += l.r * f * t;
        e[1] += l.g * f * t;
        e[2] += l.b * f * t;
      }
    };
    // which share of the lamps' light arrives at a point. u, v: which side of the lamp it looks at, so that edges are soft
    const power = new Float64Array(256),
      share = (x, y, z, u, v, flat) => {
        const list = lamps.at(x, z);
        let all = 0,
          seen = 0,
          sum = 0;
        for (let k = 0; k < list.length; k++) {
          const l = list[k],
            dx = l.x + u - x,
            dy = l.y - y,
            dz = l.z + v - z,
            d = Math.sqrt(dx * dx + dy * dy + dz * dz);
          power[k] =
            d >= l.range || (flat && dy <= 0) ? 0 : strength(l, Math.max(d, 0.8)) * l.lum * (flat ? dy / d : 1);
          all += power[k];
        }
        if (all < 0.003) return 1;
        for (let k = 0; k < list.length; k++) {
          if (power[k] < all * 0.02) continue; // too weak beside the others to be seen
          const l = list[k],
            dx = l.x + u - x,
            dy = l.y - y,
            dz = l.z + v - z,
            d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.01;
          sum += power[k];
          seen += power[k] * B.ray(x, y, z, dx / d, dy / d, dz / d, d - 0.9, null);
        }
        return seen / sum;
      };
    // what comes from all sides to a dot
    const looks = (dirs, x, y, z, e, k) => {
      for (let o = 0; o < dirs.length; o += 3) {
        const a = dirs[o],
          b = dirs[o + 1],
          c = dirs[o + 2];
        B.ray(x, y, z, a, b, c, FAR / Math.sqrt(a * a + c * c + 1e-4), e);
      }
      for (let q = 0; q < 3; q++) e[q] *= (k * 3) / dirs.length;
    };
    // calls dot(x, z, number, which of four) for every dot of a square with n along it, and those around it
    const dots = (n, dot) => {
      const s = TILE / n,
        m = n + 2 * EDGE;
      for (let r = 0; r < m; r++)
        for (let c = 0; c < m; c++)
          dot(X + (c - EDGE + 0.5) * s, Z + (r - EDGE + 0.5) * s, r * m + c, (r & 1) * 2 + (c & 1));
      return m;
    };
    // --- the ground
    const fields = (n, c) => [new Float32Array((n + 2 * EDGE) ** 2 * c), new Uint8Array((n + 2 * EDGE) ** 2)],
      [soft, ok] = fields(SOFT, 3),
      [bounce] = fields(SOFT, 3);
    const m = dots(SOFT, (x, z, o, q) => {
      if (this.kind(x, z) === 3) return;
      const y = height(x, z) + 0.12,
        e = [0, 0, 0],
        g = [0, 0, 0];
      if (B.solid(x, y, z)) return;
      ok[o] = 1;
      looks(UP[q], x, y, z, e, Math.PI);
      bounce.set(e, o * 3);
      shops(x, y, z, true, 0.3, g);
      soft.set(g, o * 3);
    });
    smooth(bounce, ok, m, 3);
    for (let k = 0; k < soft.length; k++) soft[k] += bounce[k];
    patch(soft, ok, m, 3);
    const [shade, ok2] = fields(SHADE, 1),
      // four looks for each dot, at four places of it and at four sides of the lamp. The first is enough where all is the same around it
      four = [[-0.14, -0.08, 0.25, 0.1], [0.14, 0.08, -0.25, -0.1], [0.08, -0.14, -0.1, 0.25], [-0.08, 0.14, 0.1, -0.25]], // prettier-ignore
      look = (x, z, [a, b, u, v]) => share(x + a, height(x, z) + 0.12, z + b, u, v, true),
      n = dots(SHADE, (x, z, o, q) => {
        if (this.kind(x, z) === 3 || B.solid(x, height(x, z) + 0.12, z)) return;
        ok2[o] = 1;
        shade[o] = look(x, z, four[q]);
      }),
      first = Float32Array.from(shade);
    dots(SHADE, (x, z, o, q) => {
      const r = Math.floor(o / n),
        c = o % n;
      if (!ok2[o] || !r || !c || r === n - 1 || c === n - 1) return;
      let lo = 1,
        hi = 0;
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++) {
          const k = o + a * n + b;
          if (!ok2[k]) continue;
          if (first[k] < lo) lo = first[k];
          if (first[k] > hi) hi = first[k];
        }
      if (hi - lo < 0.02) return;
      let s = first[o];
      for (let k = 1; k < 4; k++) s += look(x, z, four[(q + k) & 3]);
      shade[o] = s / 4;
    });
    patch(shade, ok2, n, 1);
    // --- the air, for everything that stands up
    const air = new Uint8Array(AIR * AIR * 4 * HEIGHTS.length);
    HEIGHTS.forEach((h, layer) => {
      const [d, ok] = fields(AIR, 4),
        m = dots(AIR, (x, z, o, q) => {
          const g = height(x, z),
            up = deckAt(this.decks, x, z, ABOVE),
            top = up ? up.y - g : -1,
            // The road of a flyover reads the two heights around it, so both belong to what is above it. Below it the lower ones are left
            y = g + (up && h >= (HEIGHTS.findLast((v) => v <= top) ?? 0) ? Math.max(h, top + 1) : h),
            e = [0, 0, 0];
          // in a house, in a wall, or in a car or stall, which would then stand in its own shade
          if (this.kind(x, z) === 3 && B.ray(x, y, z, 0, 1, 0, 60, null) < 0.1) return;
          if (B.solid(x, y, z) || bodies.at(x, z).some((b) => inside(b, x, y, z, 0.3))) return;
          ok[o] = 1;
          looks(ROUND[q], x, y, z, e, (4 * Math.PI) / 3);
          shops(x, y, z, false, 1, e);
          let s = 0;
          for (let k = 0; k < 4; k++) s += share(x + (k & 1 ? 0.5 : -0.5), y, z + (k & 2 ? 0.5 : -0.5), 0, 0, false);
          d.set([...e, s / 4], o * 4);
        });
      smooth(d, ok, m, 4);
      patch(d, ok, m, 4);
      const f = cut(d, AIR, 4),
        at = layer * AIR * AIR * 4;
      for (let o = 0; o < f.length; o++) air[at + o] = (o & 3) === 3 ? part(f[o]) : byte(f[o]);
    });
    return {
      i,
      j,
      soft: Uint8Array.from(cut(soft, SOFT, 3), byte),
      shade: Uint8Array.from(cut(shade, SHADE, 1), part),
      air,
    };
  }
}

// All finished parts of the city, read from disk, in the order in which the Baker wants them
export function readParts() {
  const file = (f) => new URL(`public/${f}`, ROOT),
    json = (f) => JSON.parse(fs.readFileSync(file(f)));
  return finished()
    .sort((a, b) => b.rank - a.rank)
    .map((a) => {
      const map = { ...json(`${a.map}.json`), boards: json(a.boards) },
        raw = fs.readFileSync(file(`${a.map}.bin`)),
        bin = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length);
      return { id: a.id, map, bin, G: new Ground(map, bin) };
    });
}
// The squares on which something of these maps can be seen, in rows that go back and forth, so that what stands on them is mostly there already for the next one
export function squares(maps, near = () => true) {
  const l = maps.flatMap((m) => m.tiles.filter((t) => t.g.some((g) => g.i[1]) && near(t)));
  return [...new Set(l.map((t) => squareOf(t.x + 1, t.z + 1).join()))]
    .map((k) => k.split(',').map(Number))
    .sort(([a, b], [c, d]) => a - c || (a & 1 ? d - b : b - d));
}
// Asks several helpers, each of which reads the city for itself, about these squares. what: a method of the Baker, 'print' or 'square'.
// done(answer, i, j) is called for each as it comes. until: when no more are begun, in ms
export async function ask(what, list, jobs, done, { gain, until = Infinity } = {}) {
  const RUN = Math.max(1, Math.min(8, Math.ceil(list.length / jobs / 2))), // squares in a row for the same helper
    runs = [];
  for (let k = 0; k < list.length; k += RUN) runs.push(list.slice(k, k + RUN));
  await Promise.all(
    Array.from(
      { length: Math.min(jobs, runs.length) },
      () =>
        new Promise((ok, no) => {
          const w = new Worker(import.meta.filename, { workerData: { bake: what, gain } }),
            next = () => (runs.length && Date.now() < until ? w.postMessage(runs.shift()) : w.terminate().then(ok));
          w.on('message', (m) => (m ? done(...m) : next()));
          w.on('error', no);
          next();
        }),
    ),
  );
}
const seconds = (ms) => (ms < 90e3 ? `${Math.round(ms / 1000)} s` : `${(ms / 60e3).toFixed(1)} minutes`);
// Brings the light of all finished parts up to date: only what is different from last time is worked out again. until: when to stop, the next run goes on from there.
// near(t): only these squares are looked at, and the others stay as they are
async function update({ jobs, until, all, near }) {
  const areas = finished(),
    was = readMade(),
    key = made(),
    t0 = Date.now();
  if (!all && !near && !outdated()) return console.log('The light of the city is up to date.');
  const own = areas.map((a) => {
      const map = JSON.parse(fs.readFileSync(new URL(`public/${a.map}.json`, ROOT)));
      let old = null;
      if (!all && was.files[a.id] && was.files[a.id] === sumOf(a))
        try {
          old = new LightFile(fs.readFileSync(lightFile(a)));
        } catch (e) {
          console.log(`${a.id}: ${e.message}`); // written by another version: all of it again
        }
      return { a, old, keys: squares([map]).map((q) => q.join()), map };
    }),
    list = squares(own.map((o) => o.map)),
    look = near ? squares(own.map((o) => o.map), near) : list, // prettier-ignore
    beside = (q) => look.some((l) => Math.max(Math.abs(q[0] - l[0]), Math.abs(q[1] - l[1])) < 2),
    prints = new Map();
  // what stands on every square, and from that what each was made from: itself and the eight around it
  await ask('print', near ? list.filter(beside) : list, jobs, (p, i, j) => prints.set(`${i},${j}`, p));
  const stamps = { ...was.squares };
  for (const [i, j] of look)
    stamps[`${i},${j}`] = number(GENERAL(), ...[-1, 0, 1].flatMap((a) => [-1, 0, 1].map((b) => prints.get(`${i + a},${j + b}`) ?? '-'))); // prettier-ignore
  const good = (o, k) => o.old?.squares.has(k) && was.squares[k] === stamps[k],
    todo = look.filter(([i, j]) => own.some((o) => o.keys.includes(`${i},${j}`) && !good(o, `${i},${j}`)));
  console.log(`${todo.length} of ${list.length} squares have to be worked out (${seconds(Date.now() - t0)} to look)`);
  const fresh = new Map(),
    t1 = Date.now();
  let told = 0;
  await ask(
    'square',
    todo,
    jobs,
    (s) => {
      fresh.set(`${s.i},${s.j}`, s);
      if (Date.now() - told < 15e3 || fresh.size < jobs * 2) return;
      told = Date.now();
      console.log(`${fresh.size} of ${todo.length}, about ${seconds(((told - t1) / fresh.size) * (todo.length - fresh.size))} to go`); // prettier-ignore
    },
    { until },
  );
  if (fresh.size) console.log(`${fresh.size} squares in ${seconds(Date.now() - t1)}, ${jobs} at a time`);
  const baker = new Baker(readParts()),
    whole = !near && fresh.size === todo.length,
    files = {},
    have = new Set();
  let bytes = 0;
  for (const o of own) {
    const add = o.keys.flatMap((k) => (!good(o, k) && fresh.get(k)) || []),
      keep = o.keys.filter((k) => good(o, k)),
      same = !add.length && o.old && keep.length === o.old.squares.size;
    if (!same) {
      if (o.old) o.old.squares = new Map(keep.map((k) => [k, o.old.squares.get(k)]));
      const file = pack(add, { kept: o.old, hidden: (x, z) => baker.kind(x, z) === 3 });
      fs.writeFileSync(lightFile(o.a), file);
    }
    for (const k of [...keep, ...add.map((s) => `${s.i},${s.j}`)]) have.add(k);
    files[o.a.id] = sumOf(o.a);
    const { size } = fs.statSync(lightFile(o.a));
    bytes += size;
    console.log(`${o.a.id}: ${(size / 1e6).toFixed(2)} MB, ${keep.length + add.length} of ${o.keys.length} squares`);
  }
  writeMade({ made: whole ? key : '', files, squares: Object.fromEntries(list.map((q) => q.join()).filter((k) => have.has(k)).map((k) => [k, stamps[k]])) }); // prettier-ignore
  console.log(`${(bytes / 1e6).toFixed(2)} MB in all, ${seconds(Date.now() - t0)}${whole ? '' : '. Not finished: run it again to go on'}`); // prettier-ignore
}

if (!isMainThread && workerData?.bake) {
  tune(workerData.gain);
  const b = new Baker(readParts());
  parentPort.on('message', (run) => {
    for (const [i, j] of run) parentPort.postMessage([b[workerData.bake](i, j), i, j]);
    parentPort.postMessage(null);
  });
} else if (isMainThread && process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const args = process.argv.slice(2);
  if (args.some((a) => a !== '--all' && !/^--(for|jobs|at|r|png|gain)=./.test(a))) {
    // how it is used is said at the top of this file. It must not begin with hours of work because of a slip of the hand
    const top = fs.readFileSync(import.meta.filename, 'utf8').split('\n');
    console.log(top.slice(0, top.findIndex((l) => !l.startsWith('//'))).join('\n').replace(/^\/\/ ?/gm, '')); // prettier-ignore
    process.exit(1);
  }
  const of = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d,
    jobs = Number(of('jobs', Math.max(1, Math.min(3, Math.floor(os.availableParallelism() / 2) - 2)))), // half of what a processor counts are not cores of their own
    done = [];
  const [x, z] = of('at', '0,0').split(',').map(Number),
    R = Number(of('r', 100)),
    near = of('at') && ((t) => Math.hypot(Math.max(t.x - x, 0, x - t.x - TILE), Math.max(t.z - z, 0, z - t.z - TILE)) < R); // prettier-ignore
  if (!of('png')) {
    if (of('gain')) throw new Error('Gains can be tried out in pictures only: --at=x,z --png=folder');
    await update({
      jobs,
      until: Date.now() + Number(of('for', 1e9)) * 1000,
      all: !near && args.includes('--all'),
      near,
    });
  } else {
    if (!near) throw new Error('Say of which place: --at=x,z');
    await ask('square', squares(readParts().map((p) => p.map), near), jobs, (s) => done.push(s), { gain: of('gain') }); // prettier-ignore
    console.log(`${done.length} squares around ${x},${z}; nothing is written but the pictures`);
  }
  if (of('png') && done.length) {
    const { PNG } = await import('pngjs'),
      I = done.map((s) => s.i),
      J = done.map((s) => s.j),
      i0 = Math.min(...I),
      j0 = Math.min(...J),
      W = (Math.max(...I) - i0 + 1) * SHADE,
      Hh = (Math.max(...J) - j0 + 1) * SHADE;
    fs.mkdirSync(of('png'), { recursive: true });
    const pic = (name, at) => {
      const p = new PNG({ width: W, height: Hh });
      p.data.fill(255);
      for (const s of done)
        for (let r = 0; r < SHADE; r++)
          for (let c = 0; c < SHADE; c++) {
            const o = (((s.j - j0) * SHADE + r) * W + (s.i - i0) * SHADE + c) * 4,
              v = at(s, r, c);
            for (let k = 0; k < 3; k++) p.data[o + k] = Math.min(255, v[k]);
          }
      fs.writeFileSync(path.join(of('png'), `${name}.png`), PNG.sync.write(p));
    };
    pic('shade', (s, r, c) => [0, 1, 2].map(() => s.shade[r * SHADE + c]));
    pic('soft', (s, r, c) => [0, 1, 2].map((k) => s.soft[((r >> 1) * SOFT + (c >> 1)) * 3 + k] * 1.6));
    HEIGHTS.forEach((h, l) => {
      const at = (r, c) => (l * AIR * AIR + (r >> 2) * AIR + (c >> 2)) * 4;
      pic(`air${h}`, (s, r, c) => [0, 1, 2].map((k) => s.air[at(r, c) + k] * 1.6));
      pic(`share${h}`, (s, r, c) => [0, 1, 2].map(() => s.air[at(r, c) + 3]));
    });
  }
}
